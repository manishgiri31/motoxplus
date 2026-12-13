import { delhiveryFetch } from "./client";
import { DelhiveryConfigError } from "./errors";
import { prisma } from "@/lib/prisma";
import type { DelhiveryRateResponse, RateInput, RateResult } from "./types";

const RATE_CACHE_TTL_MS = 5 * 60 * 1000;
const RATE_CACHE_MAX_ENTRIES = 500;
const rateCache = new Map<string, { expiresAt: number; result: RateResult }>();

export function clearDelhiveryRateCache(): void {
  rateCache.clear();
}

export interface B2cRateInput {
  originPincode?: string;
  destinationPincode: string;
  weightKg?: number;
  actualWeightGrams?: number;
  volumetricWeightGrams?: number;
  paymentMode: "Prepaid" | "COD";
  codAmount?: number;
  md?: "S" | "E";
}

/**
 * DB rate_slab fallback is disallowed in production by default so a broken
 * Delhivery config/API fails closed with 503 rather than silently charging
 * stale slab estimates. Override explicitly with ALLOW_RATE_SLAB_FALLBACK.
 */
export function isRateSlabFallbackAllowed(): boolean {
  const flag = process.env.ALLOW_RATE_SLAB_FALLBACK?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export async function calculateShippingRate(input: RateInput): Promise<RateResult> {
  // 1. Try Delhivery live rate API
  try {
    const result = await fetchDelhiveryB2cRate(input);
    if (result) return result;
    console.error(
      `[Delhivery rates] Empty/zero rate returned (${input.originPincode} -> ${input.destinationPincode}, ${input.weightKg}kg, ${input.paymentMode})`
    );
  } catch (err) {
    const kind = err instanceof DelhiveryConfigError ? "Config error" : "API error";
    const msg = err instanceof Error ? err.message : String(err);
    console.error(
      `[Delhivery rates] ${kind} (${input.originPincode} -> ${input.destinationPincode}, ${input.weightKg}kg, ${input.paymentMode}): ${msg}`
    );
  }

  // 2. Fall back to DB rate slabs only when allowed (off in production by default)
  if (isRateSlabFallbackAllowed()) {
    try {
      const result = await calculateFromSlabs(input);
      if (result) return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Delhivery rates] DB slab fallback error: ${msg}`);
    }
  } else {
    console.error(
      `[Delhivery rates] Rate slab fallback blocked (NODE_ENV=${process.env.NODE_ENV}, ALLOW_RATE_SLAB_FALLBACK=${process.env.ALLOW_RATE_SLAB_FALLBACK ?? "unset"}) — returning unavailable`
    );
  }

  // 3. Nothing could price this shipment. Callers treat source "default" as
  // "unavailable" and never charge the amount, so no fake flat rate is shown.
  return { shippingCost: 0, source: "default" };
}

function extractDelhiveryChargeAmount(data: Partial<DelhiveryRateResponse> | undefined): number | null {
  if (!data) return null;
  if (typeof data.total_amount === "number" && Number.isFinite(data.total_amount) && data.total_amount > 0) {
    return data.total_amount;
  }
  const freight = typeof data.charge_DL === "number" && Number.isFinite(data.charge_DL) ? data.charge_DL : 0;
  const cod = typeof data.charge_COD === "number" && Number.isFinite(data.charge_COD) ? data.charge_COD : 0;
  const fsc = typeof data.charge_FSC === "number" && Number.isFinite(data.charge_FSC) ? data.charge_FSC : 0;
  const sgst = typeof data.tax_data?.SGST === "number" && Number.isFinite(data.tax_data.SGST) ? data.tax_data.SGST : 0;
  const cgst = typeof data.tax_data?.CGST === "number" && Number.isFinite(data.tax_data.CGST) ? data.tax_data.CGST : 0;
  const igst = typeof data.tax_data?.IGST === "number" && Number.isFinite(data.tax_data.IGST) ? data.tax_data.IGST : 0;
  const sum = freight + cod + fsc + sgst + cgst + igst;
  return Number.isFinite(sum) && sum > 0 ? sum : null;
}

/**
 * Fetches a live Delhivery B2C parcel shipping charge via
 * GET /api/kinko/v1/invoice/charges/.json and caches identical quotes in memory for 5 minutes.
 */
export async function fetchDelhiveryB2cRate(input: B2cRateInput): Promise<RateResult | null> {
  const originPincode = input.originPincode?.trim() || process.env.DELHIVERY_ORIGIN_PINCODE?.trim() || "";
  if (!/^\d{6}$/.test(originPincode)) {
    throw new DelhiveryConfigError("DELHIVERY_ORIGIN_PINCODE is missing or invalid");
  }
  const destinationPincode = input.destinationPincode.trim();
  if (!/^\d{6}$/.test(destinationPincode)) {
    return null;
  }

  const rawGrams =
    input.actualWeightGrams !== undefined || input.volumetricWeightGrams !== undefined
      ? Math.max(input.actualWeightGrams ?? 0, input.volumetricWeightGrams ?? 0)
      : (input.weightKg ?? 0) * 1000;
  const chargeableGrams = Math.max(500, Math.round(rawGrams));
  const md = input.md ?? (process.env.DELHIVERY_B2C_MODE?.trim().toUpperCase() === "E" ? "E" : "S");
  const codRounded = input.paymentMode === "COD" && input.codAmount && input.codAmount > 0
    ? Math.round(input.codAmount)
    : 0;

  const cacheKey = `${md}|${originPincode}|${destinationPincode}|${chargeableGrams}|${input.paymentMode}|${codRounded}`;
  const now = Date.now();
  const cachedEntry = rateCache.get(cacheKey);
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry.result;
  }
  if (cachedEntry) rateCache.delete(cacheKey);

  const params = new URLSearchParams({
    md,
    ss: "Delivered",
    o_pin: originPincode,
    d_pin: destinationPincode,
    cgm: String(chargeableGrams),
    pt: input.paymentMode === "COD" ? "COD" : "Pre-paid",
    ...(codRounded > 0 ? { cod: String(codRounded) } : {}),
  });

  const rows = await delhiveryFetch<DelhiveryRateResponse[]>(
    `/api/kinko/v1/invoice/charges/.json?${params.toString()}`
  );

  const data = Array.isArray(rows)
    ? rows[0]
    : rows && typeof rows === "object"
      ? (rows as Partial<DelhiveryRateResponse>)
      : undefined;
  const amount = extractDelhiveryChargeAmount(data);
  if (amount === null) return null;

  const result: RateResult = {
    shippingCost: Math.round(amount),
    source: "delhivery_api",
    breakdown: {
      freight: data?.charge_DL ?? 0,
      codCharges: data?.charge_COD,
      fuelSurcharge: data?.charge_FSC,
    },
  };

  if (rateCache.size >= RATE_CACHE_MAX_ENTRIES) {
    const oldestKey = rateCache.keys().next().value;
    if (oldestKey) rateCache.delete(oldestKey);
  }
  rateCache.set(cacheKey, { expiresAt: now + RATE_CACHE_TTL_MS, result });

  return result;
}

export async function calculateFromSlabs(input: Pick<RateInput, "weightKg">): Promise<RateResult | null> {
  const slabs = await prisma.shippingRate.findMany({
    where: {
      isActive: true,
      minWeight: { lte: input.weightKg },
      maxWeight: { gte: input.weightKg },
    },
    orderBy: { minWeight: "asc" },
  });

  if (slabs.length === 0) return null;

  const slab = slabs[0];
  const extraWeight = Math.max(0, input.weightKg - slab.baseWeight);
  const cost = slab.baseRate + extraWeight * slab.perKgRate;

  return {
    shippingCost: Math.round(cost),
    source: "rate_slab",
  };
}

import { calculateOrderWeight } from "./weight";
export {
  calculateOrderWeight,
  itemChargeableWeightKg,
  VOLUMETRIC_DIVISOR,
  UNKNOWN_ITEM_WEIGHT_KG,
  MIN_ORDER_WEIGHT_KG,
  type ShippingDimensionsInput,
} from "./weight";
