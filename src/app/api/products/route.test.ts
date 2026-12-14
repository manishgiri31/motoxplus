import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getCallerRole = vi.fn();
const findMany = vi.fn();
const count = vi.fn();
const findUnique = vi.fn();
const resolveCatalogVehicleProductFilter = vi.fn();

vi.mock("@/lib/auth/caller-role", () => ({ getCallerRole: (...a: unknown[]) => getCallerRole(...a) }));
vi.mock("@/lib/catalog/segment-filter", () => ({
  resolveCatalogVehicleProductFilter: (...a: unknown[]) => resolveCatalogVehicleProductFilter(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    product: {
      findMany: (...a: unknown[]) => findMany(...a),
      count: (...a: unknown[]) => count(...a),
      findUnique: (...a: unknown[]) => findUnique(...a),
    },
  },
}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/r2", () => ({ deleteFromR2: vi.fn() }));

const listRoute = await import("./route");
const detailRoute = await import("./[id]/route");

const sampleProduct = (over: Record<string, unknown> = {}) => ({
  id: "prod_1",
  name: "Brake Pad",
  sku: "BP-001",
  partNumber: "PN-001",
  price: 150,
  mrp: 299,
  isActive: true,
  category: { id: "c1", name: "Brakes", slug: "brakes" },
  productImages: [],
  variants: [{ id: "var_1", productId: "prod_1", label: "Front", price: 150, mrp: 299, isActive: true }],
  ...over,
});

describe("Products catalog API for B2C CUSTOMER and B2B DEALER", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([sampleProduct()]);
    count.mockResolvedValue(1);
    findUnique.mockResolvedValue(sampleProduct());
    resolveCatalogVehicleProductFilter.mockResolvedValue({ where: {}, segmentKey: null });
  });

  it("GET /api/products allows CUSTOMER and includes active variants and mrp", async () => {
    getCallerRole.mockResolvedValue("CUSTOMER");
    const res = await listRoute.GET(new NextRequest("http://localhost/api/products"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.products).toHaveLength(1);
    expect(json.products[0].mrp).toBe(299);
    expect(json.products[0].variants[0].mrp).toBe(299);
    expect(findMany.mock.calls[0][0].where).toMatchObject({ isActive: true });
    expect(findMany.mock.calls[0][0].include.variants).toMatchObject({ where: { isActive: true } });
  });

  it("GET /api/products allows DEALER and rejects anonymous or VENDOR", async () => {
    getCallerRole.mockResolvedValue("DEALER");
    expect((await listRoute.GET(new NextRequest("http://localhost/api/products"))).status).toBe(200);

    getCallerRole.mockResolvedValue(null);
    expect((await listRoute.GET(new NextRequest("http://localhost/api/products"))).status).toBe(401);

    getCallerRole.mockResolvedValue("VENDOR");
    expect((await listRoute.GET(new NextRequest("http://localhost/api/products"))).status).toBe(401);
  });

  it("GET /api/products/[id] allows CUSTOMER for active products and hides inactive products", async () => {
    getCallerRole.mockResolvedValue("CUSTOMER");
    const res = await detailRoute.GET(new NextRequest("http://localhost/api/products/prod_1"), {
      params: Promise.resolve({ id: "prod_1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.mrp).toBe(299);
    expect(json.variants).toHaveLength(1);

    findUnique.mockResolvedValue(sampleProduct({ isActive: false }));
    const inactiveRes = await detailRoute.GET(new NextRequest("http://localhost/api/products/prod_1"), {
      params: Promise.resolve({ id: "prod_1" }),
    });
    expect(inactiveRes.status).toBe(404);
  });

  it("GET /api/products forwards segment, brand, and vehicle filters to the DB filter resolver", async () => {
    getCallerRole.mockResolvedValue("CUSTOMER");
    resolveCatalogVehicleProductFilter.mockResolvedValueOnce({
      where: { id: { in: ["prod_1"] } },
      segmentKey: "two-wheeler",
    });

    const res = await listRoute.GET(
      new NextRequest("http://localhost/api/products?segment=two-wheeler&brand=hero&vehicle=splendor-plus")
    );
    expect(res.status).toBe(200);
    expect(resolveCatalogVehicleProductFilter).toHaveBeenCalledWith({
      segment: "two-wheeler",
      brand: "hero",
      vehicle: "splendor-plus",
      variant: null,
      section: null,
    });
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      isActive: true,
      id: { in: ["prod_1"] },
    });
  });

  it("GET /api/products applies brand_asc and category_asc sorting and echoes sort", async () => {
    getCallerRole.mockResolvedValue("DEALER");

    const brandRes = await listRoute.GET(
      new NextRequest("http://localhost/api/products?sort=brand_asc")
    );
    expect(brandRes.status).toBe(200);
    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { brand: "asc" },
      { category: { name: "asc" } },
      { name: "asc" },
    ]);
    const brandBody = await brandRes.json();
    expect(brandBody.sort).toBe("brand_asc");

    findMany.mockClear();

    const categoryRes = await listRoute.GET(
      new NextRequest("http://localhost/api/products?sort=category_asc")
    );
    expect(categoryRes.status).toBe(200);
    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { category: { name: "asc" } },
      { brand: "asc" },
      { name: "asc" },
    ]);
    const categoryBody = await categoryRes.json();
    expect(categoryBody.sort).toBe("category_asc");
  });
});
