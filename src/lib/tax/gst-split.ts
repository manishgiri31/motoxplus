import { roundToPaise } from "@/lib/utils";
import { getGstStateNameByCode, resolveGstStateCode } from "./state-codes";

export interface GstSplitInput {
  /** Delivery/billing state — determines the place of supply when GSTIN is absent or as primary source. */
  placeOfSupply: string | null | undefined;
  /** Optional buyer GSTIN fallback if placeOfSupply state is missing. */
  buyerGstin?: string | null;
  /** The seller's registered state (see lib/tax/seller-state.ts). */
  sellerState: string;
  gstAmount: number;
}

export interface GstSplitResult {
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
}

/**
 * Thrown instead of guessing when a state can't be resolved to a GST code —
 * silently defaulting either way here means charging the wrong tax head,
 * which is exactly the failure mode worth failing loudly for instead.
 */
export class UnrecognizedStateError extends Error {
  constructor(public readonly state: string) {
    super(`Unrecognized state for GST place-of-supply: "${state}"`);
    this.name = "UnrecognizedStateError";
  }
}

function resolveStateOrCode(input: string | null | undefined): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const byName = resolveGstStateCode(input);
  if (byName) return byName;
  if (getGstStateNameByCode(input)) {
    return input.trim().padStart(2, "0");
  }
  return null;
}

function resolveSupplyCode(placeOfSupply: string | null | undefined, buyerGstin?: string | null): string | null {
  const fromState = resolveStateOrCode(placeOfSupply);
  if (fromState) return fromState;
  const gstPrefix = typeof buyerGstin === "string" ? buyerGstin.trim().slice(0, 2) : "";
  if (/^\d{2}$/.test(gstPrefix) && getGstStateNameByCode(gstPrefix)) {
    return gstPrefix;
  }
  return null;
}

/**
 * Same state as the seller -> CGST + SGST, split evenly. Different state ->
 * IGST, all of it. cgstAmount + sgstAmount is derived as gstAmount minus the
 * other half (not independently rounded) so the two always sum to exactly
 * gstAmount even when gstAmount has an odd paisa — same reconciliation
 * discipline as lib/pricing/compute.ts's order-level gstAmount fix.
 */
export function computeGstSplit(params: GstSplitInput): GstSplitResult {
  const supplyCode = resolveSupplyCode(params.placeOfSupply, params.buyerGstin);
  if (!supplyCode) throw new UnrecognizedStateError(params.placeOfSupply ?? "");

  const sellerCode = resolveStateOrCode(params.sellerState);
  if (!sellerCode) throw new UnrecognizedStateError(params.sellerState);

  if (supplyCode === sellerCode) {
    const cgstAmount = roundToPaise(params.gstAmount / 2);
    const sgstAmount = roundToPaise(params.gstAmount - cgstAmount);
    return { cgstAmount, sgstAmount, igstAmount: 0 };
  }

  return { cgstAmount: 0, sgstAmount: 0, igstAmount: roundToPaise(params.gstAmount) };
}

/**
 * Determines whether a stored invoice/order tax split represents an intra-state
 * supply (CGST + SGST) or inter-state supply (IGST), falling back to a state-code
 * comparison when GST amount is zero.
 */
export function isIntraStateTaxSplit(params: {
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  placeOfSupply?: string | null;
  sellerState?: string | null;
}): boolean {
  if (params.igstAmount > 0) return false;
  if (params.cgstAmount > 0 || params.sgstAmount > 0) return true;
  if (params.placeOfSupply && params.sellerState) {
    const supplyCode = resolveStateOrCode(params.placeOfSupply);
    const sellerCode = resolveStateOrCode(params.sellerState);
    if (supplyCode && sellerCode) {
      return supplyCode === sellerCode;
    }
  }
  return true;
}
