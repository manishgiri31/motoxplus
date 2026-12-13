import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getCurrentUserId = vi.fn();
const getAuthUser = vi.fn();
const checkIPRateLimit = vi.fn();
const revokeSession = vi.fn();
const establishWebSession = vi.fn();
const setWebSessionCookies = vi.fn();
const isVendorProfilePending = vi.fn();
const userFindUnique = vi.fn();
const userUpdate = vi.fn();

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUserId: (...a: unknown[]) => getCurrentUserId(...a) }));
vi.mock("@/lib/auth/middleware", () => ({
  getAuthUser: (...a: unknown[]) => getAuthUser(...a),
  getClientIP: () => "127.0.0.1",
  getDeviceInfo: () => "test-device",
}));
vi.mock("@/lib/auth/rate-limit", () => ({ checkIPRateLimit: (...a: unknown[]) => checkIPRateLimit(...a) }));
vi.mock("@/lib/auth/session", () => ({ revokeSession: (...a: unknown[]) => revokeSession(...a) }));
vi.mock("@/lib/auth/web-session", () => ({
  establishWebSession: (...a: unknown[]) => establishWebSession(...a),
  setWebSessionCookies: (...a: unknown[]) => setWebSessionCookies(...a),
}));
vi.mock("@/lib/auth/vendor-profile", () => ({ isVendorProfilePending: (...a: unknown[]) => isVendorProfilePending(...a) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: (...a: unknown[]) => userFindUnique(...a),
      update: (...a: unknown[]) => userUpdate(...a),
    },
  },
}));

const { POST } = await import("./route");

const post = (body: Record<string, unknown>) =>
  POST(
    new NextRequest("http://localhost/api/auth/switch-workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer old-access" },
      body: JSON.stringify(body),
    })
  );

const dualUser = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "Asha",
  email: "asha@example.com",
  role: "CUSTOMER",
  isActive: true,
  emailVerified: new Date("2026-01-01T00:00:00Z"),
  mobileVerified: true,
  dealer: { id: "d1", status: "ACTIVE" },
  customer: { id: "c1" },
  vendor: null,
  admin: null,
  ...over,
});

describe("POST /api/auth/switch-workspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkIPRateLimit.mockResolvedValue(true);
    getCurrentUserId.mockResolvedValue("u1");
    getAuthUser.mockResolvedValue({ userId: "u1", sessionId: "sess_old" });
    revokeSession.mockResolvedValue(undefined);
    establishWebSession.mockResolvedValue({
      accessToken: "new-access",
      refreshToken: "new-refresh",
      nextAuthToken: "new-nextauth",
    });
    isVendorProfilePending.mockResolvedValue(false);
  });

  it("returns tokens, activeMode, workspaces, and user in JSON while still setting web cookies", async () => {
    userFindUnique.mockResolvedValue(dualUser({ role: "CUSTOMER" }));
    userUpdate.mockResolvedValue(dualUser({ role: "DEALER" }));

    const res = await post({ workspace: "DEALER" });
    expect(res.status).toBe(200);
    expect(revokeSession).toHaveBeenCalledWith("sess_old");
    expect(setWebSessionCookies).toHaveBeenCalledTimes(1);

    const json = await res.json();
    expect(json).toMatchObject({
      workspace: "DEALER",
      redirectTo: "/dealer/dashboard",
      accessToken: "new-access",
      refreshToken: "new-refresh",
      activeMode: "B2B",
      workspaces: ["DEALER", "CUSTOMER"],
      user: {
        id: "u1",
        role: "DEALER",
        dealerStatus: "ACTIVE",
        workspaces: ["DEALER", "CUSTOMER"],
      },
    });
  });

  it("returns B2C activeMode when switching back to CUSTOMER", async () => {
    userFindUnique.mockResolvedValue(dualUser({ role: "DEALER" }));
    userUpdate.mockResolvedValue(dualUser({ role: "CUSTOMER" }));

    const res = await post({ workspace: "CUSTOMER" });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.activeMode).toBe("B2C");
    expect(json.workspace).toBe("CUSTOMER");
    expect(json.accessToken).toBe("new-access");
    expect(json.refreshToken).toBe("new-refresh");
  });

  it("blocks switching to DEALER when dealer profile is still PENDING", async () => {
    userFindUnique.mockResolvedValue(dualUser({ role: "CUSTOMER", dealer: { id: "d1", status: "PENDING" } }));

    const res = await post({ workspace: "DEALER" });
    expect(res.status).toBe(403);
    expect(userUpdate).not.toHaveBeenCalled();
    expect(establishWebSession).not.toHaveBeenCalled();
  });
});
