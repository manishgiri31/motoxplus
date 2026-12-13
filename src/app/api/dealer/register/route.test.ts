import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getCurrentUserId = vi.fn();
const checkIPRateLimit = vi.fn();
const checkDealerGstin = vi.fn();
const userFindUnique = vi.fn();
const dealerFindUnique = vi.fn();
const dealerCreate = vi.fn();

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUserId: (...a: unknown[]) => getCurrentUserId(...a) }));
vi.mock("@/lib/auth/rate-limit", () => ({ checkIPRateLimit: (...a: unknown[]) => checkIPRateLimit(...a) }));
vi.mock("@/lib/auth/middleware", () => ({ getClientIP: () => "127.0.0.1" }));
vi.mock("@/lib/gst/dealer-gstin", () => ({ checkDealerGstin: (...a: unknown[]) => checkDealerGstin(...a) }));
vi.mock("@/lib/crypto/encryption", () => ({ encrypt: (s: string) => `enc:${s}` }));
vi.mock("@/lib/auth/otp", () => ({ createOTP: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(), verifyEmailTemplate: vi.fn(), welcomeTemplate: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: (...a: unknown[]) => userFindUnique(...a) },
    dealer: {
      findUnique: (...a: unknown[]) => dealerFindUnique(...a),
      create: (...a: unknown[]) => dealerCreate(...a),
    },
  },
}));

const { POST } = await import("./route");

const postAttach = (body: Record<string, unknown>) =>
  POST(
    new NextRequest("http://localhost/api/dealer/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer tok" },
      body: JSON.stringify({ attach: true, ...body }),
    })
  );

describe("POST /api/dealer/register (attach dealer profile)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkIPRateLimit.mockResolvedValue(true);
    getCurrentUserId.mockResolvedValue("u1");
    checkDealerGstin.mockResolvedValue({ ok: true, gstin: null, dealerFields: { gstNumber: null } });
    dealerFindUnique.mockResolvedValue(null);
    dealerCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "d_new",
      status: data.status,
    }));
  });

  it("allows an active CUSTOMER (B2C) user to submit a PENDING dealer application", async () => {
    userFindUnique.mockResolvedValue({
      id: "u1",
      name: "Asha",
      email: "asha@example.com",
      role: "CUSTOMER",
      isActive: true,
      mobileNumber: "+919876543210",
      dealer: null,
    });

    const res = await postAttach({
      companyName: "Asha Spares",
      ownerName: "Asha",
      phone: "9876543210",
      address: "12 MG Road",
      state: "Karnataka",
      city: "Bengaluru",
      pincode: "560001",
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ success: true, dealerId: "d_new", status: "PENDING" });
    expect(dealerCreate.mock.calls[0][0].data).toMatchObject({
      userId: "u1",
      companyName: "Asha Spares",
      address: "12 MG Road",
      status: "PENDING",
    });
  });

  it("keeps VENDOR attach creating an ACTIVE dealer profile", async () => {
    userFindUnique.mockResolvedValue({
      id: "u2",
      name: "Ravi",
      email: "ravi@example.com",
      role: "VENDOR",
      isActive: true,
      mobileNumber: "+919876543211",
      dealer: null,
    });

    const res = await postAttach({
      companyName: "Ravi Auto",
      state: "Maharashtra",
      city: "Pune",
    });

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ACTIVE");
  });

  it("rejects non-CUSTOMER/non-VENDOR roles with 403", async () => {
    userFindUnique.mockResolvedValue({
      id: "u3",
      role: "STAFF",
      isActive: true,
      dealer: null,
    });
    expect((await postAttach({ companyName: "Test", state: "Delhi", city: "Delhi" })).status).toBe(403);
  });
});
