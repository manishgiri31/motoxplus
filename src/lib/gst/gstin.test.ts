import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  gstinCheckChar,
  isValidOptionalGstin,
  isWellFormedGstin,
  normalizeGstin,
  optionalGstinSchema,
} from "./gstin";

describe("isWellFormedGstin", () => {
  it("accepts GSTINs with a correct check digit", () => {
    // Publicly listed GSTINs (well-known examples of the format).
    expect(isWellFormedGstin("27AAPFU0939F1ZV")).toBe(true);
    expect(isWellFormedGstin("29AAGCB7383J1Z4")).toBe(true);
  });

  it("rejects a GSTIN that matches the pattern but has the wrong check digit", () => {
    // Same as above with the last character changed: the regex alone would pass this.
    expect(isWellFormedGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(isWellFormedGstin("22AAAAA0000A1Z6")).toBe(false);
  });

  it("rejects bad state codes, lowercase and wrong shapes", () => {
    const base = "AAPFU0939F1Z";
    const withState = (s: string) => s + base + gstinCheckChar(s + base);
    expect(isWellFormedGstin(withState("27"))).toBe(true);
    expect(isWellFormedGstin(withState("00"))).toBe(false);
    expect(isWellFormedGstin(withState("45"))).toBe(false);
    expect(isWellFormedGstin("27aapfu0939f1zv")).toBe(false);
    expect(isWellFormedGstin("27AAPFU0939F1Z")).toBe(false);
    expect(isWellFormedGstin("")).toBe(false);
    expect(isWellFormedGstin(null)).toBe(false);
    expect(isWellFormedGstin(undefined)).toBe(false);
  });

  it("normalizes spacing and case, and maps blank/null/undefined to null", () => {
    expect(normalizeGstin(" 27aapfu 0939f1zv ")).toBe("27AAPFU0939F1ZV");
    expect(normalizeGstin("")).toBeNull();
    expect(normalizeGstin("   ")).toBeNull();
    expect(normalizeGstin(null)).toBeNull();
    expect(normalizeGstin(undefined)).toBeNull();
  });

  it("validates optional GSTINs only when non-empty", () => {
    expect(isValidOptionalGstin(null)).toBe(true);
    expect(isValidOptionalGstin(undefined)).toBe(true);
    expect(isValidOptionalGstin("")).toBe(true);
    expect(isValidOptionalGstin("   ")).toBe(true);
    expect(isValidOptionalGstin(" 27aapfu0939f1zv ")).toBe(true);
    expect(isValidOptionalGstin("27AAPFU0939F1ZW")).toBe(false);
    expect(isValidOptionalGstin("INVALID")).toBe(false);
  });

  it("parses optionalGstinSchema to null on empty/null/undefined/omitted and validates non-empty values", () => {
    expect(optionalGstinSchema.parse(null)).toBeNull();
    expect(optionalGstinSchema.parse(undefined)).toBeNull();
    expect(optionalGstinSchema.parse("")).toBeNull();
    expect(optionalGstinSchema.parse("   ")).toBeNull();
    expect(optionalGstinSchema.parse(" 27aapfu 0939f1zv ")).toBe("27AAPFU0939F1ZV");
    expect(optionalGstinSchema.safeParse("27AAPFU0939F1ZW").success).toBe(false);
    const objSchema = z.object({ gst: optionalGstinSchema });
    expect(objSchema.parse({}).gst).toBeNull();
    expect(objSchema.parse({ gst: null }).gst).toBeNull();
    expect(objSchema.parse({ gst: "  " }).gst).toBeNull();
  });
});
