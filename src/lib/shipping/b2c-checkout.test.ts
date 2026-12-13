import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const db = vi.hoisted(() => ({ warehouses: [] as Array<{ delhiveryName: string; pin: string }> }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    delhiveryWarehouse: {
      findFirst: vi.fn(async ({ where }: { where: { delhiveryName: string } }) => {
        const w = db.warehouses.find((x) => x.delhiveryName === where.delhiveryName);
        return w ? { pin: w.pin } : null;
      }),
    },
  },
}));
vi.mock("@/lib/delhivery/rates", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/delhivery/rates")>()),
  calculateShippingRate: vi.fn(),
  fetchDelhiveryB2cRate: vi.fn(),
  calculateFromSlabs: vi.fn(),
}));
vi.mock("@/lib/delhivery/serviceability", () => ({
  isServiceable: vi.fn(),
}));
vi.mock("@/lib/delhivery/pickup-location", () => ({ resolveCheckoutPickup: vi.fn() }));

import { priceB2CCart, quoteB2CShipping, type B2CCartLine } from "./b2c-checkout";
import { FREE_DELIVERY_THRESHOLD } from "./quote";
import { calculateFromSlabs, calculateShippingRate, fetchDelhiveryB2cRate } from "@/lib/delhivery/rates";
import { isServiceable } from "@/lib/delhivery/serviceability";
import { resolveCheckoutPickup } from "@/lib/delhivery/pickup-location";

const b2bRate = vi.mocked(calculateShippingRate);
const b2cLiveRate = vi.mocked(fetchDelhiveryB2cRate);
const slabs = vi.mocked(calculateFromSlabs);
const serviceable = vi.mocked(isServiceable);
const pickup = vi.mocked(resolveCheckoutPickup);

function line(overrides: Partial<B2CCartLine["product"]> = {}, quantity = 1): B2CCartLine {
  return {
    productId: "prod_1",
    variantId: null,
    quantity,
    variant: null,
    product: {
      isActive: true,
      stockStatus: "IN_STOCK",
      mrp: 1180,
      price: 800,
      gstRate: 18,
      source: "MOTOXPLUS",
      vendorId: null,
      weight: 2,
      packageWeight: null,
      ...overrides,
    },
  };
}

const savedOrigin = process.env.DELHIVERY_ORIGIN_PINCODE;

beforeEach(() => {
  vi.clearAllMocks();
  db.warehouses = [{ delhiveryName: "MOTOXPLUS-MAIN", pin: "110045" }];
  process.env.DELHIVERY_ORIGIN_PINCODE = "110046";
  pickup.mockResolvedValue({ ok: true, pickupLocationName: "MOTOXPLUS-MAIN" });
  serviceable.mockResolvedValue({
    pincode: "135001",
    serviceable: true,
    prepaid: true,
    cod: true,
    pickup: true,
    cashOnPickup: true,
    replacement: false,
    isOda: false,
    city: "Yamuna Nagar",
    district: "Yamuna Nagar",
  });
  b2cLiveRate.mockResolvedValue({ shippingCost: 87.4, source: "delhivery_api" });
  b2bRate.mockResolvedValue({ shippingCost: 87.4, source: "delhivery_api" });
  slabs.mockResolvedValue(null);
});
afterEach(() => {
  if (savedOrigin === undefined) delete process.env.DELHIVERY_ORIGIN_PINCODE;
  else process.env.DELHIVERY_ORIGIN_PINCODE = savedOrigin;
});

describe("priceB2CCart", () => {
  it("prices at MRP (GST-inclusive) and reports the rounded order total", () => {
    const priced = priceB2CCart([line({}, 2)]);
    expect(priced.ok).toBe(true);
    if (!priced.ok) return;
    expect(priced.orderTotal).toBeCloseTo(2360, 2);
    expect(priced.items[0].unitPrice).toBe(1180);
  });

  it("refuses inactive / out-of-stock lines", () => {
    const priced = priceB2CCart([line({ stockStatus: "OUT_OF_STOCK" })]);
    expect(priced).toMatchObject({ ok: false, status: 409, code: "ITEMS_UNAVAILABLE", productIds: ["prod_1"] });
  });

  it("refuses lines with no retail price instead of falling back to the dealer price", () => {
    const priced = priceB2CCart([line({ mrp: null })]);
    expect(priced).toMatchObject({ ok: false, status: 409, code: "ITEMS_UNPRICED", productIds: ["prod_1"] });
  });
});

describe("quoteB2CShipping", () => {
  const quote = (orderTotal: number, paymentMode: "Prepaid" | "COD" = "Prepaid", lines = [line({}, 3)]) =>
    quoteB2CShipping({ lines, orderTotal, deliveryPincode: "135001", paymentMode });

  it("is free at exactly ₹25,000 (order total incl. GST) and does not call Delhivery", async () => {
    expect(FREE_DELIVERY_THRESHOLD).toBe(25000);
    const q = await quote(25000);
    expect(q).toEqual({
      ok: true,
      pickupLocationName: "MOTOXPLUS-MAIN",
      originPincode: null,
      weightKg: 6,
      orderTotal: 25000,
      shippingCost: 0,
      grandTotal: 25000,
      freeDelivery: true,
      source: "free",
    });
    expect(b2cLiveRate).not.toHaveBeenCalled();
  });

  it("charges the live Delhivery B2C Prepaid rate and computes volumetric weight from L×W×H", async () => {
    // 0.2 kg actual, 40×30×20 = 24000 cm³ -> 4.8 kg volumetric per unit × 2 = 9.6 kg
    const bulkyLine = line({ weight: 0.2, packageLength: 40, packageWidth: 30, packageHeight: 20 }, 2);
    const q = await quote(2000, "Prepaid", [bulkyLine]);
    expect(q).toEqual({
      ok: true,
      pickupLocationName: "MOTOXPLUS-MAIN",
      originPincode: "110045",
      weightKg: 9.6,
      orderTotal: 2000,
      shippingCost: 87.4,
      grandTotal: 2087.4,
      freeDelivery: false,
      source: "delhivery_live",
    });
    expect(serviceable).toHaveBeenCalledWith("135001");
    expect(b2cLiveRate).toHaveBeenCalledWith({
      originPincode: "110045",
      destinationPincode: "135001",
      weightKg: 9.6,
      paymentMode: "Prepaid",
      codAmount: 0,
    });
  });

  it("passes COD and orderTotal for live B2C COD quotes", async () => {
    b2cLiveRate.mockResolvedValue({ shippingCost: 135, source: "delhivery_api" });
    const q = await quote(1500, "COD");
    expect(q).toMatchObject({ ok: true, shippingCost: 135, grandTotal: 1635, source: "delhivery_live" });
    expect(b2cLiveRate).toHaveBeenCalledWith(expect.objectContaining({ paymentMode: "COD", codAmount: 1500 }));
  });

  it("rejects unserviceable pincodes or COD-unsupported pincodes when Delhivery responds definitively", async () => {
    serviceable.mockResolvedValueOnce(null);
    const unserviceable = await quote(1000, "Prepaid");
    expect(unserviceable).toMatchObject({ ok: false, status: 409, code: "PINCODE_NOT_SERVICEABLE" });

    serviceable.mockResolvedValueOnce({
      pincode: "135001",
      serviceable: true,
      prepaid: true,
      cod: false,
      pickup: true,
      cashOnPickup: false,
      replacement: false,
      isOda: false,
      city: "Yamuna Nagar",
      district: "Yamuna Nagar",
    });
    const noCod = await quote(1000, "COD");
    expect(noCod).toMatchObject({ ok: false, status: 409, code: "COD_NOT_SERVICEABLE" });
  });

  it("falls back safely to DB weight slab / fixed weight estimate when Delhivery API times out or is unconfigured", async () => {
    serviceable.mockRejectedValue(new Error("timeout"));
    b2cLiveRate.mockRejectedValue(new Error("Delhivery API timeout"));

    // Fixed weight-slab fallback when no DB slab matches: 6 kg = 0.5 kg + 11 × 0.5 kg -> 79 + 11*35 = 464 (Prepaid)
    const prepaidFallback = await quote(1000, "Prepaid");
    expect(prepaidFallback).toMatchObject({ ok: true, shippingCost: 464, grandTotal: 1464, source: "fallback" });

    // COD adds ₹40 COD fee -> 504
    const codFallback = await quote(1000, "COD");
    expect(codFallback).toMatchObject({ ok: true, shippingCost: 504, grandTotal: 1504, source: "fallback" });

    // When DB slab exists, uses DB slab + COD fee if COD
    slabs.mockResolvedValueOnce({ shippingCost: 120, source: "rate_slab" });
    const slabFallback = await quote(1000, "Prepaid");
    expect(slabFallback).toMatchObject({ ok: true, shippingCost: 120, grandTotal: 1120, source: "fallback" });
  });

  it("falls back when origin pincode is unconfigured for B2C", async () => {
    pickup.mockResolvedValue({ ok: true, pickupLocationName: null });
    delete process.env.DELHIVERY_ORIGIN_PINCODE;
    const q = await quote(1000, "Prepaid");
    expect(q).toMatchObject({ ok: true, source: "fallback" });
    expect(b2cLiveRate).not.toHaveBeenCalled();
  });

  it("keeps B2B dealer shipping behavior untouched (uses calculateShippingRate and returns 503 on default)", async () => {
    b2bRate.mockResolvedValueOnce({ shippingCost: 100, source: "default" });
    const q = await quoteB2CShipping({
      channel: "B2B",
      lines: [line({}, 3)],
      orderTotal: 1000,
      deliveryPincode: "135001",
      paymentMode: "Prepaid",
    });
    expect(q).toMatchObject({ ok: false, status: 503, code: "SHIPPING_RATE_UNAVAILABLE" });
    expect(serviceable).not.toHaveBeenCalled();
  });
});
