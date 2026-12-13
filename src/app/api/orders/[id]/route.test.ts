import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getCurrentUserId = vi.fn();
const userFindUnique = vi.fn();
const dealerFindUnique = vi.fn();
const customerFindUnique = vi.fn();
const orderFindUnique = vi.fn();
const orderCount = vi.fn();
const orderUpdateMany = vi.fn();
const orderCancellationCreate = vi.fn();
const orderCancellationFindUnique = vi.fn();
const orderEventCreate = vi.fn();
const buildCancellationQuote = vi.fn();
const loadGateOrder = vi.fn();
const resolveDealerGate = vi.fn();
const getCancellationPolicy = vi.fn();

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUserId: (...a: unknown[]) => getCurrentUserId(...a) }));
vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/auth/rate-limit-budgets", () => ({
  enforceRateLimit: vi.fn().mockResolvedValue(null),
  rejectOversizedBody: vi.fn().mockReturnValue(null),
}));
vi.mock("@/lib/razorpay", () => ({ refundPayment: vi.fn() }));
vi.mock("@/lib/orders/stock", () => ({ restockItems: vi.fn() }));
vi.mock("@/lib/delhivery", () => ({
  cancelDelhiveryShipment: vi.fn(),
  fetchLiveTracking: vi.fn().mockResolvedValue(null),
  syncTrackingToDb: vi.fn(),
  B2B_CARRIER_ACTION_UNSUPPORTED_MESSAGE: "B2B unsupported",
}));
vi.mock("@/lib/delhivery/carrier-cancellation", () => ({ classifyCarrierTier: vi.fn() }));
vi.mock("@/lib/push/order-notifications", () => ({ notifyOrderEvent: vi.fn() }));
vi.mock("@/lib/orders/cancellation-policy", () => ({
  getCancellationPolicy: (...a: unknown[]) => getCancellationPolicy(...a),
}));
vi.mock("@/lib/orders/cancellation-gate", () => ({
  resolveDealerGate: (...a: unknown[]) => resolveDealerGate(...a),
  buildCancellationQuote: (...a: unknown[]) => buildCancellationQuote(...a),
  loadGateOrder: (...a: unknown[]) => loadGateOrder(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: (...a: unknown[]) => userFindUnique(...a) },
    dealer: { findUnique: (...a: unknown[]) => dealerFindUnique(...a) },
    customer: { findUnique: (...a: unknown[]) => customerFindUnique(...a) },
    order: {
      findUnique: (...a: unknown[]) => orderFindUnique(...a),
      count: (...a: unknown[]) => orderCount(...a),
      updateMany: (...a: unknown[]) => orderUpdateMany(...a),
    },
    orderCancellation: {
      findUnique: (...a: unknown[]) => orderCancellationFindUnique(...a),
    },
    shipment: {
      findUnique: vi.fn().mockResolvedValue({
        id: "ship_1",
        waybill: "WB123",
        status: "IN_TRANSIT",
        updatedAt: new Date(),
        expectedDelivery: null,
        trackingUrl: "https://track.example/WB123",
        events: [],
      }),
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        order: { updateMany: (...a: unknown[]) => orderUpdateMany(...a) },
        orderCancellation: { create: (...a: unknown[]) => orderCancellationCreate(...a) },
        orderEvent: { create: (...a: unknown[]) => orderEventCreate(...a) },
      }),
  },
}));

const orderRoute = await import("./route");
const previewRoute = await import("./cancellation-preview/route");
const cancelRoute = await import("./cancel/route");
const trackingRoute = await import("./tracking/route");

const b2cOrder = (over: Record<string, unknown> = {}) => ({
  id: "ord_1",
  orderNumber: "MX-1001",
  channel: "B2C",
  customerId: "cust_1",
  dealerId: null,
  status: "CONFIRMED",
  paymentType: "COD",
  grandTotal: 500,
  amountPaid: 0,
  stockReserved: false,
  items: [],
  payments: [],
  shipment: null,
  schemeRedemption: null,
  ...over,
});

describe("Orders [id] routes for CUSTOMER", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUserId.mockResolvedValue("user_cust_1");
    userFindUnique.mockResolvedValue({ role: "CUSTOMER", department: null });
    customerFindUnique.mockResolvedValue({ id: "cust_1" });
    dealerFindUnique.mockResolvedValue(null);
    orderFindUnique.mockResolvedValue(b2cOrder());
    loadGateOrder.mockResolvedValue(b2cOrder());
    orderCount.mockResolvedValue(1);
    buildCancellationQuote.mockResolvedValue({ allowed: true, stage: "PRE_SHIP", chargePercent: 2, chargeAmount: 0, refundAmount: 0 });
    resolveDealerGate.mockResolvedValue(null);
    getCancellationPolicy.mockResolvedValue({ preShipChargePercent: 2, postShipChargePercent: 20 });
    orderUpdateMany.mockResolvedValue({ count: 1 });
    orderCancellationCreate.mockResolvedValue({});
    orderCancellationFindUnique.mockResolvedValue({ refundStatus: "NOT_APPLICABLE" });
    orderEventCreate.mockResolvedValue({});
  });

  it("GET /api/orders/[id] allows CUSTOMER to read own order and rejects other customer's order", async () => {
    const okRes = await orderRoute.GET(new NextRequest("http://localhost/api/orders/ord_1"), {
      params: Promise.resolve({ id: "ord_1" }),
    });
    expect(okRes.status).toBe(200);

    customerFindUnique.mockResolvedValue({ id: "cust_other" });
    const forbiddenRes = await orderRoute.GET(new NextRequest("http://localhost/api/orders/ord_1"), {
      params: Promise.resolve({ id: "ord_1" }),
    });
    expect(forbiddenRes.status).toBe(403);
  });

  it("GET /api/orders/[id]/cancellation-preview allows CUSTOMER for own order", async () => {
    const res = await previewRoute.GET(new NextRequest("http://localhost/api/orders/ord_1/cancellation-preview"), {
      params: Promise.resolve({ id: "ord_1" }),
    });
    expect(res.status).toBe(200);
    expect(buildCancellationQuote).toHaveBeenCalledWith(expect.objectContaining({ id: "ord_1" }), true);
  });

  it("POST /api/orders/[id]/cancel allows CUSTOMER to cancel own B2C order", async () => {
    const res = await cancelRoute.POST(
      new NextRequest("http://localhost/api/orders/ord_1/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reasonCode: "CHANGED_MIND" }),
      }),
      { params: Promise.resolve({ id: "ord_1" }) }
    );
    expect(res.status).toBe(200);
    expect(orderEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ actorRole: "CUSTOMER", actorId: "user_cust_1" }),
      })
    );
  });

  it("GET /api/orders/[id]/tracking allows CUSTOMER for own B2C shipment", async () => {
    orderFindUnique.mockResolvedValue(
      b2cOrder({
        shipment: {
          id: "ship_1",
          waybill: "WB123",
          status: "IN_TRANSIT",
          updatedAt: new Date(),
          expectedDelivery: null,
          trackingUrl: "https://track.example/WB123",
          events: [],
        },
      })
    );
    const res = await trackingRoute.GET(new NextRequest("http://localhost/api/orders/ord_1/tracking"), {
      params: Promise.resolve({ id: "ord_1" }),
    });
    expect(res.status).toBe(200);
    expect((await res.json()).waybill).toBe("WB123");
  });
});
