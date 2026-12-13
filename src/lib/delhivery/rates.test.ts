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

import {
  calculateShippingRate,
  clearDelhiveryRateCache,
  fetchDelhiveryB2cRate,
  isRateSlabFallbackAllowed,
} from "./rates";

const BASE_INPUT = {
  originPincode: "110045",
  destinationPincode: "411001",
  weightKg: 0.5,
  paymentMode: "Prepaid" as const,
};

const savedEnv = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  clearDelhiveryRateCache();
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

describe("fetchDelhiveryB2cRate", () => {
  it("queries kinko charges with Prepaid pt=Pre-paid, minimum 500g, and caches identical quotes", async () => {
    delhiveryFetchMock.mockResolvedValueOnce([{ total_amount: 84.4, charge_DL: 71.5, charge_COD: 0, charge_FSC: 0 }]);

    const first = await fetchDelhiveryB2cRate({
      originPincode: "110045",
      destinationPincode: "560001",
      actualWeightGrams: 200,
      volumetricWeightGrams: 350,
      paymentMode: "Prepaid",
    });
    expect(first).toEqual({
      shippingCost: 84,
      source: "delhivery_api",
      breakdown: { freight: 71.5, codCharges: 0, fuelSurcharge: 0 },
    });
    const calledPath = delhiveryFetchMock.mock.calls[0][0] as string;
    expect(calledPath).toContain("/api/kinko/v1/invoice/charges/.json?");
    expect(calledPath).toContain("md=S");
    expect(calledPath).toContain("ss=Delivered");
    expect(calledPath).toContain("o_pin=110045");
    expect(calledPath).toContain("d_pin=560001");
    expect(calledPath).toContain("cgm=500");
    expect(calledPath).toContain("pt=Pre-paid");

    // Second identical call should hit in-memory cache without calling delhiveryFetch again.
    const second = await fetchDelhiveryB2cRate({
      originPincode: "110045",
      destinationPincode: "560001",
      actualWeightGrams: 200,
      volumetricWeightGrams: 350,
      paymentMode: "Prepaid",
    });
    expect(second).toEqual(first);
    expect(delhiveryFetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses volumetric weight when larger than actual weight and sums components if total_amount is absent", async () => {
    delhiveryFetchMock.mockResolvedValueOnce([
      {
        charge_DL: 110,
        charge_COD: 40,
        charge_FSC: 12,
        tax_data: { CGST: 14.58, SGST: 14.58, IGST: 0 },
      },
    ]);

    const res = await fetchDelhiveryB2cRate({
      originPincode: "110045",
      destinationPincode: "411001",
      actualWeightGrams: 400,
      volumetricWeightGrams: 2400,
      paymentMode: "COD",
      codAmount: 1800,
    });

    expect(res?.shippingCost).toBe(191);
    const calledPath = delhiveryFetchMock.mock.calls[0][0] as string;
    expect(calledPath).toContain("cgm=2400");
    expect(calledPath).toContain("pt=COD");
  });
});
