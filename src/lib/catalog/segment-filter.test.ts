import { beforeEach, describe, expect, it, vi } from "vitest";
import { vehicleMatchesSegment, type StorefrontSegmentKey } from "./storefront-segments";

// In-memory fixture covering all 4 segments: Two Wheeler, Four Wheeler, Commercial, E-Vehicle.
const db = vi.hoisted(() => ({
  manufacturers: [
    { id: "m_hero", slug: "hero", name: "Hero", isActive: true },
    { id: "m_maruti", slug: "maruti", name: "Maruti", isActive: true },
    { id: "m_tata", slug: "tata", name: "Tata", isActive: true },
    { id: "m_ather", slug: "ather", name: "Ather", isActive: true },
  ],
  vehicles: [
    {
      id: "v_splendor",
      slug: "splendor-plus",
      name: "Splendor Plus",
      category: "MOTORCYCLE",
      powertrain: "PETROL",
      searchAliases: ["Hero Splendor"],
      manufacturerId: "m_hero",
      isActive: true,
    },
    {
      id: "v_swift",
      slug: "swift",
      name: "Swift",
      category: "SMALL_COMMERCIAL",
      powertrain: "PETROL",
      searchAliases: ["four-wheeler", "Maruti Swift"],
      manufacturerId: "m_maruti",
      isActive: true,
    },
    {
      id: "v_ace",
      slug: "tata-ace",
      name: "Tata Ace",
      category: "SMALL_COMMERCIAL",
      powertrain: "DIESEL",
      searchAliases: ["Chota Hathi"],
      manufacturerId: "m_tata",
      isActive: true,
    },
    {
      id: "v_ather",
      slug: "ather-450x",
      name: "Ather 450X",
      category: "SCOOTER",
      powertrain: "ELECTRIC",
      searchAliases: ["Ather 450"],
      manufacturerId: "m_ather",
      isActive: true,
    },
  ],
  compatibilities: [
    { productId: "p_2w", vehicleId: "v_splendor", isActive: true, confidence: "VERIFIED" },
    { productId: "p_4w", vehicleId: "v_swift", isActive: true, confidence: "VERIFIED" },
    { productId: "p_cv", vehicleId: "v_ace", isActive: true, confidence: "VERIFIED" },
    { productId: "p_ev", vehicleId: "v_ather", isActive: true, confidence: "VERIFIED" },
  ],
  products: [
    { id: "p_2w", isActive: true, compatibility: [] as string[] },
    { id: "p_4w", isActive: true, compatibility: [] as string[] },
    { id: "p_cv", isActive: true, compatibility: [] as string[] },
    { id: "p_ev", isActive: true, compatibility: [] as string[] },
    // Unmapped product with no ProductCompatibility rows — must not trigger slow ILIKE scans
    { id: "p_unmapped", isActive: true, compatibility: ["Hero Splendor"] },
  ],
}));

function matchesVehicleWhere(v: (typeof db.vehicles)[number], where: Record<string, unknown>): boolean {
  if (where.isActive !== undefined && v.isActive !== where.isActive) return false;
  if (where.powertrain) {
    if (typeof where.powertrain === "string" && v.powertrain !== where.powertrain) return false;
    if (typeof where.powertrain === "object" && (where.powertrain as { not?: string }).not === v.powertrain) return false;
  }
  if (where.category && typeof where.category === "object") {
    const inList = (where.category as { in?: string[] }).in;
    if (inList && !inList.includes(v.category)) return false;
  }
  if (where.searchAliases && typeof where.searchAliases === "object") {
    const hasSome = (where.searchAliases as { hasSome?: string[] }).hasSome ?? [];
    if (!v.searchAliases.some((a) => hasSome.includes(a))) return false;
  }
  if (where.NOT && typeof where.NOT === "object") {
    if (matchesVehicleWhere(v, where.NOT as Record<string, unknown>)) return false;
  }
  if (where.manufacturer && typeof where.manufacturer === "object") {
    const mFilter = where.manufacturer as { slug?: string; isActive?: boolean };
    const m = db.manufacturers.find((x) => x.id === v.manufacturerId);
    if (!m || (mFilter.slug && m.slug !== mFilter.slug) || (mFilter.isActive && !m.isActive)) return false;
  }
  return true;
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    vehicle: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => {
        const v = db.vehicles.find((x) => x.slug === where.slug);
        if (!v) return null;
        return {
          ...v,
          manufacturer: db.manufacturers.find((m) => m.id === v.manufacturerId),
        };
      }),
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        db.vehicles.filter((v) => matchesVehicleWhere(v, where))
      ),
    },
    vehicleManufacturer: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) =>
        db.manufacturers.find((m) => m.slug === where.slug) ?? null
      ),
    },
    vehicleVariant: { findFirst: vi.fn(async () => null) },
    vehiclePartSection: { findFirst: vi.fn(async () => null) },
    productCompatibility: {
      findMany: vi.fn(async ({ where }: { where: { vehicleId?: { in: string[] } } }) => {
        const ids = where.vehicleId?.in ?? [];
        return db.compatibilities.filter((c) => ids.includes(c.vehicleId));
      }),
    },
    product: {
      findMany: vi.fn(async ({ where }: { where: { id?: { in: string[] } } }) => {
        const ids = where.id?.in ?? [];
        return db.products.filter(
          (p) => ids.includes(p.id) && !db.compatibilities.some((c) => c.productId === p.id && c.isActive)
        );
      }),
    },
  },
}));

vi.mock("@/lib/product-search", () => ({
  buildVehicleCompatibilityWhere: vi.fn(async (terms: string[]) => {
    const matched = db.products
      .filter((p) => p.compatibility.some((c) => terms.some((t) => c.toLowerCase().includes(t.toLowerCase()))))
      .map((p) => p.id);
    return { id: { in: matched } };
  }),
}));

vi.mock("@/lib/vehicle/compatibility", () => ({
  getCompatibleProductIds: vi.fn(async ({ vehicleId }: { vehicleId: string }) => {
    const v = db.vehicles.find((x) => x.id === vehicleId);
    const matrixIds = db.compatibilities.filter((c) => c.vehicleId === vehicleId).map((c) => c.productId);
    const legacyIds = v
      ? db.products
          .filter((p) => p.compatibility.some((c) => [v.name, ...v.searchAliases].includes(c)))
          .map((p) => p.id)
      : [];
    return Array.from(new Set([...matrixIds, ...legacyIds]));
  }),
}));

const { buildVehicleCompatibilityWhere } = await import("@/lib/product-search");
const { resolveCatalogVehicleProductFilter } = await import("./segment-filter");

function resolveMatchingProductIds(where: Record<string, unknown>): string[] {
  if (where.id && typeof where.id === "object") {
    return (where.id as { in?: string[] }).in ?? [];
  }
  const branches = (where.OR as Array<Record<string, unknown>> | undefined) ?? [where];
  const matchedIds = new Set<string>();
  for (const branch of branches) {
    const some = (branch.compatibilities as { some?: { vehicleId?: { in?: string[] } } } | undefined)?.some;
    const vehicleIds = some?.vehicleId?.in ?? [];
    if (vehicleIds.length > 0) {
      for (const compat of db.compatibilities) {
        if (compat.isActive && compat.confidence !== "INCOMPATIBLE" && vehicleIds.includes(compat.vehicleId)) {
          matchedIds.add(compat.productId);
        }
      }
    }
  }
  return Array.from(matchedIds);
}

describe("resolveCatalogVehicleProductFilter — strict 4-segment isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const cases: Array<{ segment: StorefrontSegmentKey; expectedIds: string[]; wrongBrand: string }> = [
    { segment: "two-wheeler", expectedIds: ["p_2w"], wrongBrand: "tata" },
    { segment: "four-wheeler", expectedIds: ["p_4w"], wrongBrand: "hero" },
    { segment: "commercial", expectedIds: ["p_cv"], wrongBrand: "ather" },
    { segment: "e-vehicle", expectedIds: ["p_ev"], wrongBrand: "hero" },
  ];

  it.each(cases)(
    "isolates products strictly for segment=$segment via indexed ProductCompatibility and rejects brands from other segments",
    async ({ segment, expectedIds, wrongBrand }) => {
      const segResult = await resolveCatalogVehicleProductFilter({ segment });
      const resolvedIds = resolveMatchingProductIds(segResult.where as Record<string, unknown>);
      expect(resolvedIds.sort()).toEqual([...expectedIds].sort());
      expect(buildVehicleCompatibilityWhere).not.toHaveBeenCalled();

      // Cross-segment brand must yield 0 products
      const crossBrand = await resolveCatalogVehicleProductFilter({ segment, brand: wrongBrand });
      expect(crossBrand.where).toEqual({ id: { in: [] } });
    }
  );

  it("blocks cross-segment vehicle selection (e.g. Two Wheeler vehicle requested under Commercial segment)", async () => {
    expect(vehicleMatchesSegment(db.vehicles[0], "two-wheeler")).toBe(true);
    const res = await resolveCatalogVehicleProductFilter({
      segment: "commercial",
      vehicle: "splendor-plus",
    });
    expect(res.where).toEqual({ id: { in: [] } });
  });

  it("blocks brand + vehicle mismatch (e.g. Tata brand + Splendor Plus)", async () => {
    const res = await resolveCatalogVehicleProductFilter({
      segment: "two-wheeler",
      brand: "tata",
      vehicle: "splendor-plus",
    });
    expect(res.where).toEqual({ id: { in: [] } });
  });

  it("returns compatible products when segment, brand, and vehicle all match", async () => {
    const res = await resolveCatalogVehicleProductFilter({
      segment: "e-vehicle",
      brand: "ather",
      vehicle: "ather-450x",
    });
    expect(res.vehicleName).toBe("Ather 450X");
    expect(res.where).toEqual({ id: { in: ["p_ev"] } });
  });
});
