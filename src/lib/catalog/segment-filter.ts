import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildVehicleCompatibilityWhere } from "@/lib/product-search";
import { getCompatibleProductIds, type CompatibilityFilter } from "@/lib/vehicle/compatibility";
import {
  buildSegmentVehicleWhere,
  parseStorefrontSegment,
  vehicleMatchesSegment,
  type StorefrontSegmentKey,
} from "./storefront-segments";

export interface CatalogVehicleFilterParams {
  segment?: string | null;
  brand?: string | null;
  vehicle?: string | null;
  variant?: string | null;
  section?: string | null;
}

export interface CatalogVehicleFilterResult {
  where: Prisma.ProductWhereInput;
  segmentKey: StorefrontSegmentKey | null;
  vehicleName?: string;
  brandName?: string;
}

/**
 * Resolves strict DB ProductWhereInput for segment, brand (VehicleManufacturer slug),
 * vehicle model, variant, and section filters. Shared by /api/products and /products SSR.
 */
export async function resolveCatalogVehicleProductFilter(
  params: CatalogVehicleFilterParams
): Promise<CatalogVehicleFilterResult> {
  const segmentKey = parseStorefrontSegment(params.segment);
  const brandSlug = params.brand?.trim() || null;
  const vehicleSlug = params.vehicle?.trim() || null;
  const variantSlug = params.variant?.trim() || null;
  const sectionSlug = params.section?.trim() || null;

  if (!segmentKey && !brandSlug && !vehicleSlug) {
    return { where: {}, segmentKey: null };
  }

  if (vehicleSlug) {
    const v = await prisma.vehicle.findUnique({
      where: { slug: vehicleSlug },
      include: { manufacturer: { select: { name: true, slug: true, isActive: true } } },
    });
    if (!v || !v.isActive || !v.manufacturer.isActive) {
      return { where: { id: { in: [] } }, segmentKey };
    }
    if (segmentKey && !vehicleMatchesSegment(v, segmentKey)) {
      return { where: { id: { in: [] } }, segmentKey };
    }
    if (brandSlug && v.manufacturer.slug !== brandSlug) {
      return { where: { id: { in: [] } }, segmentKey };
    }

    const [selectedVariant, selectedSection] = await Promise.all([
      variantSlug
        ? prisma.vehicleVariant.findFirst({ where: { vehicleId: v.id, slug: variantSlug } })
        : Promise.resolve(null),
      sectionSlug
        ? prisma.vehiclePartSection.findFirst({ where: { slug: sectionSlug } })
        : Promise.resolve(null),
    ]);
    const filter: CompatibilityFilter = {
      vehicleId: v.id,
      variantId: selectedVariant?.id ?? null,
      generationId: selectedVariant?.generationId ?? null,
      sectionId: selectedSection?.id ?? null,
    };
    const productIds = await getCompatibleProductIds(filter);
    return {
      where: { id: { in: productIds } },
      segmentKey,
      vehicleName: v.name,
      brandName: v.manufacturer.name,
    };
  }

  const vehicleWhere: Prisma.VehicleWhereInput = {
    ...(segmentKey ? buildSegmentVehicleWhere(segmentKey) : { isActive: true }),
    ...(brandSlug ? { manufacturer: { slug: brandSlug, isActive: true } } : {}),
  };

  const [matchedVehicles, selectedSection, matchedBrand] = await Promise.all([
    prisma.vehicle.findMany({
      where: vehicleWhere,
      select: { id: true, name: true, searchAliases: true },
    }),
    sectionSlug
      ? prisma.vehiclePartSection.findFirst({ where: { slug: sectionSlug }, select: { id: true } })
      : Promise.resolve(null),
    brandSlug
      ? prisma.vehicleManufacturer.findUnique({ where: { slug: brandSlug }, select: { name: true, isActive: true } })
      : Promise.resolve(null),
  ]);

  const brandName = matchedBrand?.isActive ? matchedBrand.name : undefined;

  if (matchedVehicles.length === 0) {
    if (segmentKey === "four-wheeler" && !brandSlug && !selectedSection) {
      return {
        where: {
          compatibilities: { none: { isActive: true } },
          vendor: { vehicleSegments: { has: "PASSENGER_CAR" } },
        },
        segmentKey,
        brandName,
      };
    }
    return { where: { id: { in: [] } }, segmentKey, brandName };
  }

  const vehicleIds = matchedVehicles.map((v) => v.id);
  const terms = Array.from(
    new Set(matchedVehicles.flatMap((v) => [v.name, ...(v.searchAliases ?? [])]).filter(Boolean))
  );

  const matrixRows = await prisma.productCompatibility.findMany({
    where: {
      isActive: true,
      vehicleId: { in: vehicleIds },
      NOT: { confidence: "INCOMPATIBLE" },
      ...(selectedSection ? { OR: [{ sectionId: null }, { sectionId: selectedSection.id }] } : {}),
    },
    select: { productId: true },
  });
  const matrixIds = Array.from(new Set(matrixRows.map((r) => r.productId)));

  let legacyIds: string[] = [];
  if (!selectedSection && terms.length > 0) {
    const legacyWhere = await buildVehicleCompatibilityWhere(terms, true);
    const legacyProducts = await prisma.product.findMany({
      where: {
        ...legacyWhere,
        compatibilities: { none: { isActive: true } },
      },
      select: { id: true },
    });
    legacyIds = legacyProducts.map((p) => p.id);
  }

  const combinedIds = Array.from(new Set([...matrixIds, ...legacyIds]));

  if (segmentKey === "four-wheeler" && !brandSlug && !selectedSection) {
    return {
      where: {
        OR: [
          { id: { in: combinedIds } },
          {
            compatibilities: { none: { isActive: true } },
            vendor: { vehicleSegments: { has: "PASSENGER_CAR" } },
          },
        ],
      },
      segmentKey,
      brandName,
    };
  }

  return {
    where: { id: { in: combinedIds } },
    segmentKey,
    brandName,
  };
}
