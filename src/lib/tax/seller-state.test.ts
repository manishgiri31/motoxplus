import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const prismaMock = { setting: { findUnique: vi.fn() } };
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

describe("getSellerState", () => {
  const originalEnv = process.env.SELLER_STATE;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    delete process.env.SELLER_STATE;
  });

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.SELLER_STATE;
    else process.env.SELLER_STATE = originalEnv;
  });

  it("reads the Setting row when present", async () => {
    prismaMock.setting.findUnique.mockResolvedValue({ value: "Maharashtra" });
    const { getSellerState } = await import("./seller-state");
    expect(await getSellerState()).toBe("Maharashtra");
  });

  it("falls back to SELLER_STATE env when the Setting row is missing", async () => {
    prismaMock.setting.findUnique.mockResolvedValue(null);
    process.env.SELLER_STATE = "Karnataka";
    const { getSellerState } = await import("./seller-state");
    expect(await getSellerState()).toBe("Karnataka");
  });

  it("falls back to the hardcoded default when neither the Setting row nor the env var exist", async () => {
    prismaMock.setting.findUnique.mockResolvedValue(null);
    const { getSellerState } = await import("./seller-state");
    expect(await getSellerState()).toBe("Delhi");
  });

  it("caches the value — a second call within the TTL doesn't hit the DB again", async () => {
    prismaMock.setting.findUnique.mockResolvedValue({ value: "Gujarat" });
    const { getSellerState } = await import("./seller-state");
    await getSellerState();
    await getSellerState();
    expect(prismaMock.setting.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe("getSellerInvoiceInfo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the configured .env company keys at runtime", async () => {
    prismaMock.setting.findUnique.mockResolvedValue({ value: "Delhi" });
    vi.stubEnv("NEXT_PUBLIC_COMPANY_NAME", "MOTOXPLUS India Private Limited");
    vi.stubEnv("COMPANY_GST", "07AAUCM5765B1Z4");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ADDRESS", "Ground Floor, RSR-11, Palam Village, New Delhi");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_PHONE", "+91 88168 12379");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_WHATSAPP", "91 88168 12379");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_EMAIL", "info@motoxplus.com");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_WEBSITE", "https://www.motoxplus.com");

    const { getSellerInvoiceInfo } = await import("./seller-state");
    expect(await getSellerInvoiceInfo()).toEqual({
      legalName: "MOTOXPLUS India Private Limited",
      gstin: "07AAUCM5765B1Z4",
      address: "Ground Floor, RSR-11, Palam Village, New Delhi",
      stateName: "Delhi",
      stateCode: "07",
      registrationType: "Regular",
      phone: "+91 88168 12379",
      whatsapp: "91 88168 12379",
      email: "info@motoxplus.com",
      website: "https://www.motoxplus.com",
    });
  });

  it("falls back safely to MOTOXPLUS India Private Limited defaults when env vars are unset", async () => {
    prismaMock.setting.findUnique.mockResolvedValue({ value: "Delhi" });
    vi.stubEnv("COMPANY_GST", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_GST", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_NAME", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_ADDRESS", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_PHONE", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_WHATSAPP", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_EMAIL", "");
    vi.stubEnv("NEXT_PUBLIC_COMPANY_WEBSITE", "");

    const { getSellerInvoiceInfo } = await import("./seller-state");
    const info = await getSellerInvoiceInfo();
    expect(info.gstin).toBe("07AAUCM5765B1Z4");
    expect(info.stateCode).toBe("07");
    expect(info.stateName).toBe("Delhi");
    expect(info.legalName).toBe("MOTOXPLUS India Private Limited");
    expect(info.phone).toBe("+91 88168 12379");
    expect(info.email).toBe("info@motoxplus.com");
    expect(info.website).toBe("https://www.motoxplus.com");
  });
});
