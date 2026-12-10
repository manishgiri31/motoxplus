import { z } from "zod";

/**
 * GSTIN syntax checks, shared by registration forms and routes.
 * Same rules as backend-java gst/Gstin.java.
 *
 * Passing isWellFormedGstin() only means the number is well-formed. It does
 * NOT mean the GSTIN is registered or active; that needs the live registry
 * check in ./verify-gstin.ts.
 */

const GSTIN_FORMAT = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeGstin(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s/g, "").toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

/** GSTN's check-digit algorithm (Luhn mod 36 over the first 14 characters). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARSET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

/** Pattern, state code (01-38, 97, 99) and check digit. */
export function isWellFormedGstin(gstin: string | null | undefined): boolean {
  if (typeof gstin !== "string" || !GSTIN_FORMAT.test(gstin)) return false;
  const state = Number(gstin.slice(0, 2));
  if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) return false;
  return gstinCheckChar(gstin.slice(0, 14)) === gstin[14];
}

/** Allows null, undefined, or blank/whitespace; validates format & checksum only when non-empty. */
export function isValidOptionalGstin(raw: string | null | undefined): boolean {
  const normalized = normalizeGstin(raw);
  return normalized === null || isWellFormedGstin(normalized);
}

/** Zod schema for an optional GSTIN: normalizes null/undefined/blank to null, validates non-empty values. */
export const optionalGstinSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((val) => normalizeGstin(val))
  .refine((val) => val === null || isWellFormedGstin(val), {
    message: "Invalid GST number",
  });
