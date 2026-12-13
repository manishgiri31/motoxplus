import { prisma } from "@/lib/prisma";
import { roundToPaise } from "@/lib/utils";
import { computeOrderPricing, type OrderPricing, type PricingItemInput } from "@/lib/pricing/compute";
import { resolveUnitPrice } from "@/lib/pricing/resolve";
import {
  calculateShippingRate,
  calculateFromSlabs,
  calculateOrderWeight,
  fetchDelhiveryB2cRate,
} from "@/lib/delhivery/rates";
import { isServiceable } from "@/lib/delhivery/serviceability";
import { resolveCheckoutPickup, type CheckoutPickupCode } from "@/lib/delhivery/pickup-location";
import type { RateResult } from "@/lib/delhivery/types";
import { FREE_DELIVERY_THRESHOLD } from "./quote";

/**
 * B2C checkout pricing + shipping, shared by POST /api/orders (what the customer is charged) and
 * POST /api/shipping/checkout-quote (what the checkout page shows). Both call these two functions with
 * the same cart, so the displayed total and the charged total cannot drift apart.
 */

/** A B2C cart line as loaded by `prisma.cart.findUnique({ include: { items: { include: { product: true, variant: true } } } })`. */
export interface B2CCartLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  product: {
    isActive: boolean;
    stockStatus: string;
    mrp: number | null;
    price: number;
    gstRate: number;
    source: string;
    vendorId: string | null;
    packageLength?: number | null;
    packageWidth?: number | null;
    packageHeight?: number | null;
    weight?: number | null;
    packageWeight?: number | null;
  };
  variant: {
    isActive: boolean;
    stock: number;
    label: string;
    mrp: number | null;
    price: number;
    sku?: string | null;
    packageLength?: number | null;
    packageWidth?: number | null;
    packageHeight?: number | null;
    weight?: number | null;
    packageWeight?: number | null;
  } | null;
}

export type B2CCheckoutError = {
  ok: false;
  status: 400 | 409 | 503;
  code?:
    | CheckoutPickupCode
    | "ITEMS_UNAVAILABLE"
    | "ITEMS_UNPRICED"
    | "SHIPPING_RATE_UNAVAILABLE"
    | "PINCODE_NOT_SERVICEABLE"
    | "COD_NOT_SERVICEABLE";
  error: string;
  productIds?: string[];
};

export type B2CCartPricing = {
  ok: true;
  items: PricingItemInput[];
  pricing: OrderPricing;
  /** subtotal + GST, rounded — the figure the free-delivery threshold is measured against. */
  orderTotal: number;
};

/**
 * Re-checks availability and re-resolves every line's retail price (Product.mrp / variant.mrp) right now.
 * Never trusts the cart to have snapshotted a price, and never falls back to the wholesale rate.
 */
export function priceB2CCart(lines: B2CCartLine[]): B2CCartPricing | B2CCheckoutError {
  // Cart items can sit for a long time between add-to-cart and checkout.
  const unavailable = lines.filter((item) => {
    if (!item.product.isActive) return true;
    if (item.variant) return !item.variant.isActive || item.variant.stock < item.quantity;
    return item.product.stockStatus === "OUT_OF_STOCK";
  });
  if (unavailable.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "ITEMS_UNAVAILABLE",
      error: "Some items in your cart are no longer available in the requested quantity. Please update your cart.",
      productIds: unavailable.map((i) => i.productId),
    };
  }

  const unpriced: string[] = [];
  const items: PricingItemInput[] = lines.map((item) => {
    const unitPrice = resolveUnitPrice({ channel: "B2C", product: item.product, variant: item.variant });
    if (unitPrice === null) unpriced.push(item.productId);
    return {
      productId: item.productId,
      variantId: item.variantId,
      variantLabel: item.variant?.label ?? null,
      variantSku: item.variant?.sku ?? null,
      quantity: item.quantity,
      unitPrice: unitPrice ?? 0,
      gstRate: item.product.gstRate,
    };
  });
  if (unpriced.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "ITEMS_UNPRICED",
      error: "Some items in your cart are no longer available for retail purchase. Please remove them.",
      productIds: unpriced,
    };
  }

  const pricing = computeOrderPricing({ channel: "B2C", items });
  return { ok: true, items, pricing, orderTotal: roundToPaise(pricing.subtotal + pricing.gstAmount) };
}

/**
 * The pin a shipment is collected from: the pickup warehouse's own pin, or DELHIVERY_ORIGIN_PINCODE for the
 * configured MotoXPlus location (pickupLocationName null, or a name with no DelhiveryWarehouse row). There is
 * deliberately no hardcoded fallback — null means "not configured" and the caller must refuse to quote.
 */
export async function resolveOriginPincode(pickupLocationName: string | null): Promise<string | null> {
  const warehouse = pickupLocationName
    ? await prisma.delhiveryWarehouse.findFirst({ where: { delhiveryName: pickupLocationName }, select: { pin: true } })
    : null;
  return warehouse?.pin || process.env.DELHIVERY_ORIGIN_PINCODE?.trim() || null;
}

export type B2CShippingQuote = {
  ok: true;
  /** Order.pickupLocationName — null means the configured MotoXPlus location. */
  pickupLocationName: string | null;
  originPincode: string | null;
  weightKg: number;
  orderTotal: number;
  shippingCost: number;
  grandTotal: number;
  freeDelivery: boolean;
  /** Where shippingCost came from. "free" = at/above FREE_DELIVERY_THRESHOLD, no rate was fetched. */
  source: "free" | "delhivery_live" | "fallback" | Exclude<RateResult["source"], "default">;
};

const B2C_FALLBACK_BASE_RATE = 79;
const B2C_FALLBACK_PER_500G = 35;
const B2C_FALLBACK_COD_FEE = 40;

async function computeB2cFallbackShippingCost(weightKg: number, paymentMode: "Prepaid" | "COD"): Promise<number> {
  try {
    const slab = await calculateFromSlabs({ weightKg });
    if (slab && slab.shippingCost > 0) {
      return roundToPaise(slab.shippingCost + (paymentMode === "COD" ? B2C_FALLBACK_COD_FEE : 0));
    }
  } catch (err) {
    console.warn("[B2C shipping] DB slab fallback failed, using weight-slab estimate:", err instanceof Error ? err.message : err);
  }
  const extraHalfKgs = Math.ceil(Math.max(0, weightKg - 0.5) / 0.5);
  const freight = B2C_FALLBACK_BASE_RATE + extraHalfKgs * B2C_FALLBACK_PER_500G;
  return roundToPaise(freight + (paymentMode === "COD" ? B2C_FALLBACK_COD_FEE : 0));
}

/**
 * Shipping for a B2C order: checks pincode serviceability and fetches the live Delhivery B2C parcel rate
 * from the pickup warehouse's pin (fallback DELHIVERY_ORIGIN_PINCODE) to the customer's pin, free at/above
 * FREE_DELIVERY_THRESHOLD on the order total (incl. GST). Falls back safely to weight-slab/fixed estimate if
 * Delhivery is unconfigured or returns a network/5xx error.
 *
 * B2B dealer orders (`channel === "B2B"`) keep their existing rate-engine behavior untouched.
 */
export async function quoteB2CShipping(params: {
  lines: Array<B2CCartLine>;
  orderTotal: number;
  deliveryPincode: string;
  paymentMode: "Prepaid" | "COD";
  /** Amount collected by courier on delivery (defaults to orderTotal when COD; 80% for ADVANCE_20). */
  codAmount?: number;
  /** Dealer (B2B) orders use the same per-order Delhivery quote; defaults to B2C. */
  channel?: "B2C" | "B2B";
}): Promise<B2CShippingQuote | B2CCheckoutError> {
  const { lines, orderTotal, deliveryPincode, paymentMode, codAmount, channel = "B2C" } = params;

  // One order = one Delhivery shipment = one pickup location (vendor items need that vendor's ACTIVE warehouse).
  const pickup = await resolveCheckoutPickup(channel, lines);
  if (!pickup.ok) {
    return { ok: false, status: 409, code: pickup.code, error: pickup.error, productIds: pickup.productIds };
  }

  const weightKg = calculateOrderWeight(lines);
  const base = { pickupLocationName: pickup.pickupLocationName, weightKg, orderTotal };

  if (orderTotal >= FREE_DELIVERY_THRESHOLD) {
    return { ok: true, ...base, originPincode: null, shippingCost: 0, grandTotal: orderTotal, freeDelivery: true, source: "free" };
  }

  // Keep B2B dealer shipping behavior completely untouched.
  if (channel === "B2B") {
    const originPincode = await resolveOriginPincode(pickup.pickupLocationName);
    if (!originPincode) {
      return { ok: false, status: 503, code: "SHIPPING_RATE_UNAVAILABLE", error: "Pickup pincode is not configured" };
    }

    const rate = await calculateShippingRate({
      originPincode,
      destinationPincode: deliveryPincode,
      weightKg,
      paymentMode,
      codAmount: paymentMode === "COD" ? (codAmount ?? orderTotal) : 0,
    });
    if (rate.source === "default") {
      return {
        ok: false,
        status: 503,
        code: "SHIPPING_RATE_UNAVAILABLE",
        error: "Delivery charge could not be calculated right now. Please try again in a few minutes.",
      };
    }

    const shippingCost = roundToPaise(rate.shippingCost);
    return {
      ok: true,
      ...base,
      originPincode,
      shippingCost,
      grandTotal: roundToPaise(orderTotal + shippingCost),
      freeDelivery: false,
      source: rate.source,
    };
  }

  // B2C: Check pincode serviceability first; if Delhivery is unconfigured or errors/times out, proceed to fallback.
  try {
    const capability = await isServiceable(deliveryPincode);
    if (!capability || !capability.serviceable) {
      return {
        ok: false,
        status: 409,
        code: "PINCODE_NOT_SERVICEABLE",
        error: "Delivery is not available to this pincode.",
      };
    }
    if (paymentMode === "COD" && !capability.cod) {
      return {
        ok: false,
        status: 409,
        code: "COD_NOT_SERVICEABLE",
        error: "Cash on Delivery is not available for this pincode.",
      };
    }
  } catch (err) {
    console.warn("[B2C shipping] Serviceability check failed, continuing to rate quote:", err instanceof Error ? err.message : err);
  }

  const originPincode = await resolveOriginPincode(pickup.pickupLocationName);
  if (originPincode) {
    try {
      const liveRate = await fetchDelhiveryB2cRate({
        originPincode,
        destinationPincode: deliveryPincode,
        weightKg,
        paymentMode,
        codAmount: paymentMode === "COD" ? (codAmount ?? orderTotal) : 0,
      });
      if (liveRate && liveRate.shippingCost > 0) {
        const shippingCost = roundToPaise(liveRate.shippingCost);
        return {
          ok: true,
          ...base,
          originPincode,
          shippingCost,
          grandTotal: roundToPaise(orderTotal + shippingCost),
          freeDelivery: false,
          source: "delhivery_live",
        };
      }
    } catch (err) {
      console.warn("[B2C shipping] Live Delhivery rate failed, falling back:", err instanceof Error ? err.message : err);
    }
  } else {
    console.warn("[B2C shipping] Origin pincode not configured, falling back to weight-slab estimate");
  }

  const fallbackCost = await computeB2cFallbackShippingCost(weightKg, paymentMode);
  return {
    ok: true,
    ...base,
    originPincode,
    shippingCost: fallbackCost,
    grandTotal: roundToPaise(orderTotal + fallbackCost),
    freeDelivery: false,
    source: "fallback",
  };
}
