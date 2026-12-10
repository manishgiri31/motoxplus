import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DelhiveryConfigError } from "./errors";

const delhiveryFetchMock = vi.fn();
const slabFindManyMock = vi.fn();

vi.mock("./client", () => ({
  delhiveryFetch: (...args: unknown[]) => delhiveryFetchMock(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    shippingRate: {
      findMany: (...args: unknown[]) => slabFindManyMock(...args),
    },
  },
}));

import { calculateShippingRate, isRateSlabFallbackAllowed } from "./rates";

const BASE_INPUT = {
  originPincode: "110045",
  destinationPincode: "411001",
  weightKg: 0.5,
  paymentMode: "Prepaid" as const,
};

const savedEnv = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ALLOW_RATE_SLAB_FALLBACK;
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  slabFindManyMock.mockResolvedValue([
    { minWeight: 0, maxWeight: 5, baseWeight: 0.5, baseRate: 90, perKgRate: 40, isActive: true },
  ]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...savedEnv };
});

describe("calculateShippingRate", () => {
  it("logs Config error separately from API error when Delhivery fails", async () => {
    delhiveryFetchMock.mockRejectedValueOnce(new DelhiveryConfigError("placeholder token"));
    await calculateShippingRate(BASE_INPUT);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("[Delhivery rates] Config error"));

    vi.clearAllMocks();
    delhiveryFetchMock.mockRejectedValueOnce(new Error("HTTP 500"));
    await calculateShippingRate(BASE_INPUT);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("[Delhivery rates] API error"));
  });

  it("blocks DB rate_slab fallback in production by default so callers return 503", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delhiveryFetchMock.mockRejectedValueOnce(new DelhiveryConfigError("missing token"));

    const res = await calculateShippingRate(BASE_INPUT);
    expect(res).toEqual({ shippingCost: 0, source: "default" });
    expect(slabFindManyMock).not.toHaveBeenCalled();
  });

  it("allows rate_slab fallback only when ALLOW_RATE_SLAB_FALLBACK=true in production", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.ALLOW_RATE_SLAB_FALLBACK = "true";
    delhiveryFetchMock.mockRejectedValueOnce(new Error("timeout"));

    const res = await calculateShippingRate(BASE_INPUT);
    expect(res).toEqual({ shippingCost: 90, source: "rate_slab" });
    expect(isRateSlabFallbackAllowed()).toBe(true);
  });

  it("blocks rate_slab fallback when ALLOW_RATE_SLAB_FALLBACK=false even outside production", async () => {
    process.env.ALLOW_RATE_SLAB_FALLBACK = "false";
    delhiveryFetchMock.mockRejectedValueOnce(new Error("timeout"));

    const res = await calculateShippingRate(BASE_INPUT);
    expect(res).toEqual({ shippingCost: 0, source: "default" });
    expect(slabFindManyMock).not.toHaveBeenCalled();
  });

  it("sends the cod query param when paymentMode is COD with a positive codAmount", async () => {
    delhiveryFetchMock.mockResolvedValueOnce([{ total_amount: 531.14, charge_DL: 44, charge_COD: 400, charge_FSC: 0 }]);

    const res = await calculateShippingRate({
      ...BASE_INPUT,
      paymentMode: "COD",
      codAmount: 20000,
    });
    expect(res).toEqual({
      shippingCost: 531,
      source: "delhivery_api",
      breakdown: { freight: 44, codCharges: 400, fuelSurcharge: 0 },
    });
    expect(delhiveryFetchMock).toHaveBeenCalledWith(expect.stringContaining("pt=COD&cod=20000"));
  });
});
