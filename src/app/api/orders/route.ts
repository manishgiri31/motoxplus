import { NextRequest, NextResponse } from "next/server";
import { parsePageParam } from "@/lib/query-limits";
import { prisma } from "@/lib/prisma";
import { generateOrderNumber, roundToPaise } from "@/lib/utils";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { resolveOrderActor, ACCOUNT_NOT_VERIFIED_MESSAGE } from "@/lib/auth/verified-account";
import { enforceRateLimit, rejectOversizedBody } from "@/lib/auth/rate-limit-budgets";
import { computeOrderPricing } from "@/lib/pricing/compute";
import { quoteDealerShipping } from "@/lib/shipping/dealer-checkout";
import { priceB2CCart, quoteB2CShipping, type B2CCheckoutError } from "@/lib/shipping/b2c-checkout";
import { validateSchemeSelection, type SchemeItemCandidate } from "@/lib/schemes/cart-validation";
import { computeGstSplit, UnrecognizedStateError } from "@/lib/tax/gst-split";
import { getSellerState } from "@/lib/tax/seller-state";
import { confirmCodOrder, isCodAvailable, COD_UNAVAILABLE_MESSAGE } from "@/lib/orders/cod";
import { InsufficientStockError } from "@/lib/orders/stock";
import { resolveCheckoutPickup } from "@/lib/delhivery/pickup-location";
import { isIdempotencyKeyConflict, readIdempotencyKey, replayedOrderResponse } from "@/lib/orders/idempotency";

export async function GET(req: NextRequest) {
  // Accepts either the web NextAuth session or the mobile/plain-login JWT
  // (cookie or Bearer) via getCurrentUserId — see lib/auth/current-user.ts.
  const userId = await getCurrentUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const authUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const page = parsePageParam(searchParams.get("page"));
  const pageSize = 10;

  if (authUser.role === "DEALER") {
    const dealer = await prisma.dealer.findUnique({ where: { userId } });
    if (!dealer) return NextResponse.json({ error: "Dealer not found" }, { status: 404 });

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where: { dealerId: dealer.id },
        include: { items: { include: { product: true } }, invoice: true, shipment: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.order.count({ where: { dealerId: dealer.id } }),
    ]);

    return NextResponse.json({ orders, total, page, pageSize });
  }

  if (authUser.role === "CUSTOMER") {
    const customer = await prisma.customer.findUnique({ where: { userId } });
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where: { customerId: customer.id },
        include: { items: { include: { product: true } }, invoice: true, shipment: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.order.count({ where: { customerId: customer.id } }),
    ]);

    return NextResponse.json({ orders, total, page, pageSize });
  }

  if (authUser.role === "ADMIN" || authUser.role === "SUPER_ADMIN") {
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        include: {
          dealer: { include: { user: true } },
          customer: { include: { user: true } },
          items: { include: { product: true } },
          invoice: true,
          shipment: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.order.count(),
    ]);

    return NextResponse.json({ orders, total, page, pageSize });
  }

  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function POST(req: NextRequest) {
  const oversized = rejectOversizedBody(req, 8 * 1024);
  if (oversized) return oversized;

  const userId = await getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const idem = readIdempotencyKey(req);
  if (idem.error) return idem.error;
  const idempotencyKey = idem.key;

  const {
    paymentType,
    notes,
    deliveryName,
    deliveryPhone,
    deliveryAddress,
    deliveryCity,
    deliveryState,
    deliveryPincode,
  } = await req.json();

  if (!deliveryPincode || !/^\d{6}$/.test(deliveryPincode)) {
    return NextResponse.json({ error: "Valid delivery pincode is required" }, { status: 400 });
  }

  // Single lookup instead of a role check + getVerifiedDealer/getVerifiedCustomer
  // pair (B2C-EXPANSION-PLAN.md Phase 2 — "role check bikhra hua nahi").
  const actor = await resolveOrderActor(userId);
  if (!actor) return NextResponse.json({ error: ACCOUNT_NOT_VERIFIED_MESSAGE }, { status: 403 });

  // A retry of a request that already created its order gets that order
  // back, before rate limiting or any cart/stock work — nothing is created,
  // reserved or cleared a second time. See lib/orders/idempotency.ts.
  const owner = actor.channel === "B2C" ? { customerId: actor.customer.id } : { dealerId: actor.dealer.id };
  if (idempotencyKey) {
    const existing = await prisma.order.findFirst({ where: { ...owner, idempotencyKey } });
    if (existing) return replayedOrderResponse(existing);
  }

  const limited = await enforceRateLimit(req, "ORDER_CREATE", actor.channel === "B2C" ? actor.customer.id : actor.dealer.id);
  if (limited) return limited;

  if (actor.channel === "B2C") {
    return createB2COrder(actor.customer.id, idempotencyKey, {
      paymentType,
      notes,
      deliveryName,
      deliveryPhone,
      deliveryAddress,
      deliveryCity,
      deliveryState,
      deliveryPincode,
    });
  }

  const dealer = actor.dealer;

  const cart = await prisma.cart.findUnique({
    where: { dealerId: dealer.id },
    include: { items: { include: { product: { include: { category: true } }, variant: true } } },
  });

  if (!cart || cart.items.length === 0) {
    return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
  }

  // Cart items can sit for a long time between add-to-cart and checkout —
  // re-check availability now rather than trusting whatever was true when the
  // item was added. Price is always read fresh from product/variant below
  // (the cart never snapshots a price), so that part can't go stale; stock
  // and active status can, and previously were never re-checked here.
  const unavailable = cart.items.filter((item) => {
    if (!item.product.isActive) return true;
    if (item.variant) return !item.variant.isActive || item.variant.stock < item.quantity;
    return item.product.stockStatus === "OUT_OF_STOCK";
  });
  if (unavailable.length > 0) {
    return NextResponse.json(
      {
        error: "Some items in your cart are no longer available in the requested quantity. Please update your cart.",
        unavailableProductIds: unavailable.map((i) => i.productId),
      },
      { status: 409 }
    );
  }

  // Which Delhivery warehouse collects this order. A vendor's products need that vendor's ACTIVE warehouse;
  // one order is one shipment, so items from different warehouses must be ordered separately.
  const pickup = await resolveCheckoutPickup("B2B", cart.items);
  if (!pickup.ok) {
    return NextResponse.json(
      { error: pickup.error, code: pickup.code, unavailableProductIds: pickup.productIds },
      { status: 409 }
    );
  }

  // Pure COD (nothing paid upfront) was removed 2026-09-13 — every new B2B
  // order is either paid in full now or via a 20% advance now with the
  // remaining 80% collected as cash/COD by the courier at delivery (see
  // lib/delhivery/shipment.ts's codAmount/paymentMode derivation, which
  // already keys off amountDue rather than this label). Historical orders
  // with paymentType COD still exist and are handled read-only everywhere
  // else (cancellation, shipment, invoices) — only creation is blocked here.
  if (!paymentType || !["ADVANCE_20", "FULL_100"].includes(paymentType)) {
    return NextResponse.json({ error: "Invalid payment type" }, { status: 400 });
  }

  // B2C-EXPANSION-PLAN.md Phase 0 — channel seam. This branch only ever
  // creates B2B dealer orders, so "B2B" is passed explicitly rather than left
  // to Order.channel's schema default. computeOrderPricing/computeShippingQuote
  // are pure (no DB) — see src/lib/pricing/compute.ts and
  // src/lib/shipping/quote.ts, and their golden test
  // (src/lib/__tests__/golden-b2b-order.test.ts) for the exact numbers this
  // must keep producing.
  const channel = "B2B" as const;

  // Scheme freebie lines are priced/taxed separately below (full rate +
  // 100% "Scheme Discount", never mixed into the regular pricing math) —
  // see lib/schemes/pricing.ts / OrderItem.schemeDiscountAmount doc comment.
  const regularItems = cart.items.filter((item) => !item.isSchemeItem);
  const schemeCartItems = cart.items.filter((item) => item.isSchemeItem);

  const pricing = computeOrderPricing({
    channel,
    items: regularItems.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      variantLabel: item.variant?.label ?? null,
      variantSku: (item.variant as any)?.sku ?? null,
      quantity: item.quantity,
      unitPrice: item.variant?.price ?? item.product.price,
      gstRate: item.product.gstRate,
    })),
  });

  // Re-validate the applied scheme from scratch — never trust that it was
  // still valid when it was set on the cart. Client-supplied benefit is
  // never trusted; see lib/schemes/cart-validation.ts.
  let schemeValidation: Awaited<ReturnType<typeof validateSchemeSelection>> | null = null;
  if (cart.schemeId) {
    const schemeItems: SchemeItemCandidate[] = schemeCartItems.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      dealerPrice: item.variant?.price ?? item.product.price,
      categoryId: item.product.categoryId,
      stockStatus: item.product.stockStatus,
      variantStock: item.variant?.stock ?? null,
    }));
    schemeValidation = await validateSchemeSelection({
      schemeId: cart.schemeId,
      regularItems: regularItems.map((item) => ({
        unitPrice: item.variant?.price ?? item.product.price,
        quantity: item.quantity,
      })),
      schemeItems,
    });
    if (!schemeValidation.ok) {
      return NextResponse.json(
        {
          error: `Your GST Benefit selection is no longer valid: ${schemeValidation.reason}. Please review the free items in your cart before placing the order.`,
          code: "SCHEME_INVALID",
        },
        { status: 409 }
      );
    }
  }

  const schemeLines = schemeCartItems.map((item) => {
    const dealerPrice = item.variant?.price ?? item.product.price;
    const lineValue = roundToPaise(dealerPrice * item.quantity);
    return {
      productId: item.productId,
      variantId: item.variantId,
      variantLabel: item.variant?.label ?? null,
      variantSku: (item.variant as any)?.sku ?? null,
      quantity: item.quantity,
      unitPrice: dealerPrice,
      gstRate: item.product.gstRate,
      gstAmount: 0,
      total: 0,
      isSchemeItem: true,
      schemeDiscountAmount: lineValue,
      dealerPriceAtOrder: dealerPrice,
    };
  });

  // Real Delhivery charge for the whole order (quantity included), same as the dealer checkout shows.
  const shipping = await quoteDealerShipping({ items: cart.items, deliveryPincode, paymentType });
  if (!shipping.ok) {
    return NextResponse.json(
      { error: shipping.error, code: shipping.code, unavailableProductIds: shipping.productIds },
      { status: shipping.status }
    );
  }
  const orderTotal = shipping.orderTotal;
  const shippingCost = shipping.shippingCost;
  const grandTotal = shipping.grandTotal;

  const amountDue = roundToPaise(
    paymentType === "ADVANCE_20" ? grandTotal * 0.2 : grandTotal
  );

  // GST split (CGST+SGST vs IGST) — computed once here from the order's own
  // delivery state, persisted on the Order, and mirrored onto the Invoice at
  // invoice-creation time (see lib/invoicing/create-invoice.ts) rather than
  // re-derived there, same "compute once, carry forward" discipline as
  // Order.channel. Place of supply is the delivery address's state, not the
  // dealer's registered state — a dealer can ship to a different state than
  // their own registration.
  const placeOfSupply = (typeof deliveryState === "string" && deliveryState.trim()) || dealer.state;
  const sellerState = await getSellerState();
  let gstSplit;
  try {
    gstSplit = computeGstSplit({
      placeOfSupply,
      buyerGstin: dealer.gstNumber,
      sellerState,
      gstAmount: pricing.gstAmount,
    });
  } catch (err) {
    if (err instanceof UnrecognizedStateError) {
      return NextResponse.json(
        { error: `Could not determine GST for delivery state "${err.state}". Please check the delivery address.` },
        { status: 400 }
      );
    }
    throw err;
  }

  // Every order (ADVANCE_20 or FULL_100) is now born PENDING/unreserved —
  // stock is only decremented and the invoice only generated at payment
  // finalization (lib/payments/finalize.ts for Razorpay, admin/payments/[id]/
  // verify for manual UPI). This used to branch on isCOD (COD orders were
  // created pre-CONFIRMED with stock reserved immediately); that branch was
  // removed with pure COD itself on 2026-09-13 — see the PaymentType.COD
  // doc comment in prisma/schema.prisma.
  let order;
  try {
    order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          dealerId: dealer.id,
          idempotencyKey,
          channel,
          pickupLocationName: pickup.pickupLocationName,
          subtotal: pricing.subtotal,
          gstAmount: pricing.gstAmount,
          shippingCost,
          grandTotal,
          paymentType,
          amountDue,
          amountPaid: 0,
          notes,
          status: "PENDING",
          paymentStatus: "PENDING",
          stockReserved: false,
          schemeBenefitValue: schemeValidation?.ok ? schemeValidation.itemsValue : 0,
          cgstAmount: gstSplit.cgstAmount,
          sgstAmount: gstSplit.sgstAmount,
          igstAmount: gstSplit.igstAmount,
          placeOfSupply,
          shippingAddress: deliveryAddress,
          deliveryName: deliveryName || dealer.ownerName,
          deliveryPhone: deliveryPhone || dealer.phone,
          deliveryCity: deliveryCity || dealer.city,
          deliveryState: deliveryState || dealer.state,
          deliveryPincode,
          items: { create: [...pricing.lines, ...schemeLines] },
          events: {
            create: {
              type: "SHIPPING_QUOTED",
              reason: `source=${shipping.source};cost=${shippingCost};weightKg=${shipping.weightKg ?? "?"};origin=${shipping.originPincode ?? "n/a"};dest=${deliveryPincode}`,
            },
          },
        },
      });

      if (schemeValidation?.ok) {
        await tx.schemeRedemption.create({
          data: {
            orderId: created.id,
            schemeId: schemeValidation.scheme.id,
            benefitValue: schemeValidation.benefit,
            itemsValue: schemeValidation.itemsValue,
          },
        });
      }

      return created;
    });
  } catch (err) {
    // A concurrent retry with the same key won the race and created the
    // order; this transaction rolled back (no scheme redemption either).
    if (idempotencyKey && isIdempotencyKeyConflict(err)) {
      const existing = await prisma.order.findFirst({ where: { dealerId: dealer.id, idempotencyKey } });
      if (existing) return replayedOrderResponse(existing);
    }
    throw err;
  }

  // Clear cart (regular + scheme items, and the scheme selection itself).
  await prisma.$transaction([
    prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
    prisma.cart.update({ where: { id: cart.id }, data: { schemeId: null } }),
  ]);

  return NextResponse.json({ order });
}

// B2C order creation (B2C-EXPANSION-PLAN.md Phase 2). Split out from the B2B
// path above rather than threading a channel branch through every step of
// it — B2C has no scheme/dues concepts, no MOQ, a single payment type, and no
// dealer-profile fallback for delivery fields (a customer's own address is
// the only address there is), so the two flows share only the pure pricing/
// shipping/tax modules, not the order-creation code itself.
async function createB2COrder(
  customerId: string,
  idempotencyKey: string | null,
  params: {
    paymentType: unknown;
    notes: unknown;
    deliveryName: unknown;
    deliveryPhone: unknown;
    deliveryAddress: unknown;
    deliveryCity: unknown;
    deliveryState: unknown;
    deliveryPincode: string;
  }
) {
  const { paymentType, notes, deliveryName, deliveryPhone, deliveryAddress, deliveryCity, deliveryState, deliveryPincode } = params;

  // Retail orders are either paid online in full (FULL_100, Razorpay) or Cash
  // on Delivery. No 20% advance — that's a B2B credit arrangement. COD is
  // created as FULL_100/PENDING like any other order and flipped to a confirmed
  // COD order below by confirmCodOrder.
  if (paymentType !== "FULL_100" && paymentType !== "COD") {
    return NextResponse.json({ error: "Invalid payment type" }, { status: 400 });
  }
  const isCod = paymentType === "COD";
  if (isCod && !(await isCodAvailable(deliveryPincode))) {
    return NextResponse.json({ error: COD_UNAVAILABLE_MESSAGE, code: "COD_UNAVAILABLE" }, { status: 400 });
  }
  if (
    typeof deliveryName !== "string" || !deliveryName.trim() ||
    typeof deliveryPhone !== "string" || !deliveryPhone.trim() ||
    typeof deliveryAddress !== "string" || !deliveryAddress.trim() ||
    typeof deliveryCity !== "string" || !deliveryCity.trim() ||
    typeof deliveryState !== "string" || !deliveryState.trim()
  ) {
    return NextResponse.json({ error: "Full delivery address is required" }, { status: 400 });
  }

  const cart = await prisma.cart.findUnique({
    where: { customerId },
    include: { items: { include: { product: true, variant: true } } },
  });
  if (!cart || cart.items.length === 0) {
    return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
  }

  // Same two steps POST /api/shipping/checkout-quote runs for the checkout page, so the total shown there is
  // the total charged here (lib/shipping/b2c-checkout.ts): fresh retail prices + availability, then the
  // pickup warehouse and the real Delhivery rate from its pin (free at ₹25,000+).
  const priced = priceB2CCart(cart.items);
  if (!priced.ok) return checkoutErrorResponse(priced);
  const { pricing, orderTotal } = priced;

  const quote = await quoteB2CShipping({
    lines: cart.items,
    orderTotal,
    deliveryPincode,
    paymentMode: isCod ? "COD" : "Prepaid",
  });
  if (!quote.ok) return checkoutErrorResponse(quote);

  const channel = "B2C" as const;
  const { pickupLocationName, shippingCost, grandTotal } = quote;
  const amountDue = grandTotal; // FULL_100 now; a COD order still owes the whole total at delivery

  const placeOfSupply = deliveryState;
  const sellerState = await getSellerState();
  let gstSplit;
  try {
    gstSplit = computeGstSplit({ placeOfSupply, sellerState, gstAmount: pricing.gstAmount });
  } catch (err) {
    if (err instanceof UnrecognizedStateError) {
      return NextResponse.json(
        { error: `Could not determine GST for delivery state "${err.state}". Please check the delivery address.` },
        { status: 400 }
      );
    }
    throw err;
  }

  let order;
  try {
    order = await prisma.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        customerId,
        idempotencyKey,
        channel,
        pickupLocationName,
        subtotal: pricing.subtotal,
        gstAmount: pricing.gstAmount,
        shippingCost,
        grandTotal,
        paymentType: "FULL_100",
        amountDue,
        amountPaid: 0,
        notes: typeof notes === "string" ? notes : null,
        status: "PENDING",
        paymentStatus: "PENDING",
        stockReserved: false,
        cgstAmount: gstSplit.cgstAmount,
        sgstAmount: gstSplit.sgstAmount,
        igstAmount: gstSplit.igstAmount,
        placeOfSupply,
        shippingAddress: deliveryAddress,
        deliveryName,
        deliveryPhone,
        deliveryCity,
        deliveryState,
        deliveryPincode,
        items: { create: pricing.lines },
        events: {
          create: {
            type: "SHIPPING_QUOTED",
            reason: `source=${quote.source};cost=${shippingCost};weightKg=${quote.weightKg ?? "?"};origin=${quote.originPincode ?? "n/a"};dest=${deliveryPincode}`,
          },
        },
      },
    });
  } catch (err) {
    // Concurrent retry with the same key already created the order — return
    // it rather than running COD confirmation (stock reservation) again.
    if (idempotencyKey && isIdempotencyKeyConflict(err)) {
      const existing = await prisma.order.findFirst({ where: { customerId, idempotencyKey } });
      if (existing) return replayedOrderResponse(existing);
    }
    throw err;
  }

  if (isCod) {
    try {
      await confirmCodOrder(order.id);
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        // Nothing was reserved or invoiced (the transaction rolled back) — close
        // the order out and leave the cart intact so the customer can adjust it.
        // Release the idempotency key too: this attempt answered 409, so a
        // retry with the same key (after the customer fixes the cart) must
        // run again rather than replay this cancelled order as a 200.
        await prisma.order.update({
          where: { id: order.id },
          data: { status: "CANCELLED", amountDue: 0, idempotencyKey: null },
        });
        return NextResponse.json(
          { error: "Some items in your cart are no longer available in the requested quantity. Please update your cart." },
          { status: 409 }
        );
      }
      throw err;
    }
  }

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

  // Keep the B2C customer's latest delivery address on their account (name and
  // mobile already live on User). Best-effort: the order itself is the record
  // of where this shipment goes, so a failure here must not fail checkout.
  await prisma.customer
    .update({
      where: { id: customerId },
      data: {
        deliveryAddress: deliveryAddress.trim(),
        deliveryCity: deliveryCity.trim(),
        deliveryState: deliveryState.trim(),
        deliveryPincode,
      },
    })
    .catch((err) => console.error("[Orders] Could not save customer delivery address:", err));

  return NextResponse.json({ order: isCod ? await prisma.order.findUnique({ where: { id: order.id } }) : order });
}

function checkoutErrorResponse(err: B2CCheckoutError) {
  return NextResponse.json(
    { error: err.error, code: err.code, ...(err.productIds ? { unavailableProductIds: err.productIds } : {}) },
    { status: err.status }
  );
}
