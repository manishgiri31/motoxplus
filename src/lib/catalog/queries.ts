import type { Powertrain, VehicleCategory } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { BROWSABLE_CATEGORY_WHERE, productCategorySlugWhere } from "@/lib/catalog/storefront-categories";
import { resolveCatalogVehicleProductFilter } from "@/lib/catalog/segment-filter";
import { buildProductOrderBy, parseProductSort } from "@/lib/catalog/product-sorting";
import {
  FOUR_WHEELER_TAGS,
  STOREFRONT_SEGMENTS,
  vehicleSegmentKey,
  type StorefrontSegmentKey,
} from "@/lib/catalog/storefront-segments";
import { prisma } from "@/lib/prisma";
import { buildSearchWhere } from "@/lib/product-search";
import { getCompatibleProducts, getCompatibilityCount, getVehicleSections, type CompatibilityFilter } from "@/lib/vehicle/compatibility";
import { categoryBySlug, categoryByValue } from "@/lib/vehicle-categories";

/**
 * Cached reads for the public storefront (catalog list, product detail,
 * vehicle browsing). Every function here is a pure DB read with no
 * session/role dependency — price and MRP are the same Product columns for
 * every visitor (see displayChannel() in lib/pricing/channel.ts), role only
 * decides which of the two gets *rendered*, and that branch always runs
 * fresh in the page component, outside of these caches. Never add
 * getServerSession/cookies()/headers() inside a function wrapped here.
 *
 * Invalidated by revalidateTag("products" | "categories" | "vehicles" | "reviews")
 * from the admin/dealer/vendor mutation routes that change this data.
 */
const CATALOG_REVALIDATE = 300;

// ── Product catalog list (/products) ────────────────────────────────────

export interface CatalogListParams {
  category?: string;
  search?: string;
  page: number;
  sort?: string;
  segment?: string;
  brand?: string;
  vehicle?: string;
  variant?: string;
  section?: string;
}

async function fetchCatalogList(params: CatalogListParams) {
  const pageSize = 12;
  const { page, search, category, segment, brand, vehicle, variant, section } = params;
  const sort = parseProductSort(params.sort);

  const [searchWhere, vehicleFilter] = await Promise.all([
    search ? buildSearchWhere(search, true) : Promise.resolve({}),
    resolveCatalogVehicleProductFilter({ segment, brand, vehicle, variant, section }),
  ]);

  const baseWhere = {
    isActive: true,
    ...(category && productCategorySlugWhere(category)),
    ...searchWhere,
    ...vehicleFilter.where,
  };

  const [products, categories, totalProducts] = await Promise.all([
    (prisma.product as any).findMany({
      where: baseWhere,
      include: {
        category: true,
        productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        variants: {
          where: { isActive: true },
          select: {
            color: true,
            imageUrl: true,
            images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { imageUrl: true } },
          },
          take: 6,
        },
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: buildProductOrderBy(sort),
    }),
    prisma.category.findMany({
      where: BROWSABLE_CATEGORY_WHERE,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.product.count({ where: baseWhere }),
  ]);

  return {
    products,
    categories,
    totalProducts,
    vehicleName: vehicleFilter.vehicleName,
    brandName: vehicleFilter.brandName,
    segmentKey: vehicleFilter.segmentKey,
    sort,
    pageSize,
  };
}

export const getCatalogList = unstable_cache(fetchCatalogList, ["catalog-list-v4"], {
  revalidate: CATALOG_REVALIDATE,
  // "vehicles" too: the ?segment=/?brand=/?vehicle=/?variant=/?section= filter path resolves
  // vehicle/variant/section data fresh on a cache miss, so a stale hit could keep
  // serving a product-id list computed against an edited vehicle/variant/section.
  tags: ["products", "categories", "vehicles"],
});

// ── Product detail (/products/[slug]) ───────────────────────────────────

export interface ProductBySlugResult {
  product: any | null;
  legacySlug: string | null;
}

async function fetchProductBySlugOrLegacyId(value: string): Promise<ProductBySlugResult> {
  const bySlug = await (prisma.product as any).findUnique({
    where: { slug: value, isActive: true },
    include: {
      category: true,
      productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] } },
      },
    },
  });
  if (bySlug) return { product: bySlug, legacySlug: null };

  const byId = await prisma.product.findUnique({ where: { id: value }, select: { slug: true } });
  return { product: null, legacySlug: byId?.slug ?? null };
}

export const getProductBySlugOrLegacyId = unstable_cache(
  fetchProductBySlugOrLegacyId,
  ["product-detail-v1"],
  { revalidate: CATALOG_REVALIDATE, tags: ["products"] }
);

async function fetchRelatedByCompatibleIds(compatibleIds: string[]) {
  return (prisma.product as any).findMany({
    where: { id: { in: compatibleIds }, isActive: true },
    include: {
      category: true,
      productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
    },
    take: 8,
    orderBy: [{ stockStatus: "asc" }, { createdAt: "desc" }],
  });
}

export const getRelatedByCompatibleIds = unstable_cache(
  fetchRelatedByCompatibleIds,
  ["related-by-compat-v1"],
  { revalidate: CATALOG_REVALIDATE, tags: ["products"] }
);

async function fetchRelatedByCategory(categoryId: string, excludeProductId: string) {
  return (prisma.product as any).findMany({
    where: { categoryId, id: { not: excludeProductId }, isActive: true },
    take: 4,
    include: {
      category: true,
      productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
    },
  });
}

export const getRelatedByCategory = unstable_cache(
  fetchRelatedByCategory,
  ["related-by-category-v1"],
  { revalidate: CATALOG_REVALIDATE, tags: ["products"] }
);

async function fetchReviewStats(productId: string) {
  return prisma.review.aggregate({
    where: { productId, isApproved: true },
    _avg: { rating: true },
    _count: { rating: true },
  });
}

export const getReviewStats = unstable_cache(fetchReviewStats, ["review-stats-v1"], {
  revalidate: CATALOG_REVALIDATE,
  tags: ["products", "reviews"],
});

// ── Vehicle browsing (/vehicles/[category], /vehicles/[category]/[slug]) ─

async function fetchVehiclesByCategory(categoryValue: VehicleCategory) {
  return prisma.vehicle.findMany({
    where: {
      category: categoryValue,
      isActive: true,
      powertrain: { not: "ELECTRIC" },
      NOT: { searchAliases: { hasSome: [...FOUR_WHEELER_TAGS] } },
    },
    include: { manufacturer: { select: { name: true, logo: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export const getVehiclesByCategory = unstable_cache(
  fetchVehiclesByCategory,
  ["vehicles-by-category-v2"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles"] }
);

/** Every active vehicle with one powertrain, across all segments (/vehicles/electric). */
async function fetchVehiclesByPowertrain(powertrain: Powertrain) {
  return prisma.vehicle.findMany({
    where: { powertrain, isActive: true },
    include: { manufacturer: { select: { name: true, logo: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export const getVehiclesByPowertrain = unstable_cache(
  fetchVehiclesByPowertrain,
  ["vehicles-by-powertrain-v1"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles"] }
);

export interface VehicleDetailFetchParams {
  categorySlug: string;
  vehicleSlug: string;
  variantSlug?: string | null;
  generationId?: string | null;
  year?: number | null;
  sectionSlug?: string | null;
}

async function fetchVehicleDetail(params: VehicleDetailFetchParams) {
  const cat = categoryBySlug(params.categorySlug);
  if (!cat) return null;

  const vehicle = await prisma.vehicle.findUnique({
    where: { slug: params.vehicleSlug, isActive: true },
    include: {
      manufacturer: true,
      colors: { orderBy: { sortOrder: "asc" }, include: { oemColor: true } },
      gallery: { orderBy: { sortOrder: "asc" } },
      generations: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: { variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } },
      },
      variants: {
        where: { isActive: true, generationId: null },
        orderBy: { sortOrder: "asc" },
      },
      diagrams: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: { hotspots: { orderBy: { sortOrder: "asc" } } },
      },
      spins: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!vehicle || vehicle.category !== cat.value) return null;

  const allVariants = [...vehicle.generations.flatMap((g) => g.variants), ...vehicle.variants];
  const selectedVariant = params.variantSlug
    ? allVariants.find((v) => v.slug === params.variantSlug) ?? null
    : null;
  const selectedGeneration = params.generationId
    ? vehicle.generations.find((g) => g.id === params.generationId) ?? null
    : selectedVariant?.generationId
      ? vehicle.generations.find((g) => g.id === selectedVariant.generationId) ?? null
      : null;
  const selectedYear = params.year ?? null;

  const sections = await getVehicleSections(vehicle.id);
  const selectedSection = params.sectionSlug
    ? sections.find((s) => s.slug === params.sectionSlug) ?? null
    : null;

  const filter: CompatibilityFilter = {
    vehicleId: vehicle.id,
    generationId: selectedGeneration?.id ?? null,
    variantId: selectedVariant?.id ?? null,
    year: selectedYear,
    sectionId: selectedSection?.id ?? null,
  };

  const [compatibleProducts, compatibleCount, reviews, accessories, recommendations, faqs, relatedVehicles] =
    await Promise.all([
      getCompatibleProducts(filter, { take: 240 }),
      getCompatibilityCount(filter),
      prisma.review.findMany({
        where: { vehicleId: vehicle.id, isApproved: true },
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true } } },
      }),
      prisma.vehicleAccessory.findMany({
        where: { vehicleId: vehicle.id },
        orderBy: { sortOrder: "asc" },
        include: {
          product: {
            include: { category: true, productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 } },
          },
        },
      }),
      prisma.vehicleProductRecommendation.findMany({
        where: { vehicleId: vehicle.id },
        orderBy: { priority: "asc" },
        include: {
          product: {
            include: { category: true, productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 } },
          },
        },
      }),
      prisma.vehicleFAQ.findMany({
        where: { vehicleId: vehicle.id, isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.vehicle.findMany({
        where: {
          id: { not: vehicle.id },
          isActive: true,
          OR: [{ manufacturerId: vehicle.manufacturerId }, { category: vehicle.category }],
        },
        include: { manufacturer: { select: { name: true, logo: true } } },
        orderBy: { sortOrder: "asc" },
        take: 8,
      }),
    ]);

  return {
    vehicle,
    sections,
    compatibleProducts,
    compatibleCount,
    reviews,
    accessories,
    recommendations,
    faqs,
    relatedVehicles,
    selection: {
      generationId: selectedGeneration?.id ?? null,
      variantSlug: selectedVariant?.slug ?? null,
      year: selectedYear,
      sectionSlug: selectedSection?.slug ?? null,
    },
  };
}

export const getVehicleDetail = unstable_cache(fetchVehicleDetail, ["vehicle-detail-v2"], {
  revalidate: CATALOG_REVALIDATE,
  tags: ["vehicles", "products", "reviews"],
});

// ── Brand/vehicle/category landing (/[brand]/[vehicle]/[category]) ──────

export interface BrandVehicleCategoryParams {
  brand: string;
  vehicle: string;
  category: string;
}

async function fetchBrandVehicleCategory(params: BrandVehicleCategoryParams) {
  const manufacturer = await prisma.vehicleManufacturer.findUnique({ where: { slug: params.brand } });
  if (!manufacturer) return null;

  const vehicle = await prisma.vehicle.findUnique({ where: { slug: params.vehicle } });
  if (!vehicle || vehicle.manufacturerId !== manufacturer.id || !vehicle.isActive) return null;

  const category = await prisma.category.findUnique({ where: { slug: params.category } });
  if (!category || !category.isActive) return null;

  const allCompatible = await getCompatibleProducts({ vehicleId: vehicle.id }, { take: 60 });
  const products = allCompatible.filter((p) => p.categoryId === category.id);
  if (products.length === 0) return null;

  const vehicleCategory = categoryByValue(vehicle.category);

  return { manufacturer, vehicle, category, products, vehicleCategory };
}

export const getBrandVehicleCategoryData = unstable_cache(
  fetchBrandVehicleCategory,
  ["brand-vehicle-category-v1"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles", "products", "categories"] }
);

// ── Storefront Segment Taxonomy, Homepage Showcase & Segment Drill-Down ──

export interface FilterTaxonomyVehicle {
  slug: string;
  name: string;
  segment: StorefrontSegmentKey;
  categorySlug: string;
  brandSlug: string;
  brandName: string;
  brandLogo: string | null;
  heroImage: string | null;
  engineCc: number | null;
  powertrain: string;
  partCount: number;
}

async function fetchVehicleFilterTaxonomy(): Promise<FilterTaxonomyVehicle[]> {
  const vehicles = await prisma.vehicle.findMany({
    where: { isActive: true, manufacturer: { isActive: true } },
    orderBy: [{ manufacturer: { sortOrder: "asc" } }, { manufacturer: { name: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
    select: {
      slug: true,
      name: true,
      category: true,
      powertrain: true,
      engineCc: true,
      heroImage: true,
      searchAliases: true,
      gallery: { orderBy: { sortOrder: "asc" }, take: 1, select: { imageUrl: true } },
      manufacturer: { select: { slug: true, name: true, logo: true } },
      _count: { select: { compatibilities: { where: { isActive: true, product: { isActive: true } } } } },
    },
  });

  return vehicles.map((v) => ({
    slug: v.slug,
    name: v.name,
    segment: vehicleSegmentKey(v),
    categorySlug: categoryByValue(v.category)?.slug ?? "motorcycle",
    brandSlug: v.manufacturer.slug,
    brandName: v.manufacturer.name,
    brandLogo: v.manufacturer.logo,
    heroImage: v.heroImage ?? v.gallery[0]?.imageUrl ?? null,
    engineCc: v.engineCc,
    powertrain: v.powertrain,
    partCount: v._count.compatibilities,
  }));
}

export const getVehicleFilterTaxonomy = unstable_cache(
  fetchVehicleFilterTaxonomy,
  ["vehicle-filter-taxonomy-v3"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles", "products"] }
);

export interface SegmentBrandSummary {
  slug: string;
  name: string;
  logo: string | null;
  vehicleCount: number;
  partCount: number;
}

export interface HomepageSegmentModelSummary {
  slug: string;
  name: string;
  heroImage: string | null;
  engineCc: number | null;
  powertrain: string;
  yearFrom: number | null;
  yearTo: number | null;
  categorySlug: string;
  partCount: number;
  manufacturer: { name: string; slug: string; logo: string | null };
}

export interface HomepageSegmentData {
  key: StorefrontSegmentKey;
  label: string;
  tagline: string;
  description: string;
  heroImage: string | null;
  brandCount: number;
  vehicleCount: number;
  productCount: number;
  brands: SegmentBrandSummary[];
  models: HomepageSegmentModelSummary[];
  featuredProducts: any[];
}

async function fetchHomepageSegmentShowcase(): Promise<HomepageSegmentData[]> {
  const [vehicles, vehicleTypes] = await Promise.all([
    prisma.vehicle.findMany({
      where: { isActive: true, manufacturer: { isActive: true } },
      orderBy: [{ manufacturer: { sortOrder: "asc" } }, { manufacturer: { name: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        category: true,
        powertrain: true,
        engineCc: true,
        yearFrom: true,
        yearTo: true,
        searchAliases: true,
        heroImage: true,
        sortOrder: true,
        gallery: { orderBy: { sortOrder: "asc" }, take: 1, select: { imageUrl: true } },
        manufacturer: { select: { slug: true, name: true, logo: true, sortOrder: true } },
        _count: { select: { compatibilities: { where: { isActive: true, product: { isActive: true } } } } },
      },
    }),
    prisma.vehicleType.findMany({ where: { heroImage: { not: null } } }),
  ]);

  const typeImageByCategory = new Map(vehicleTypes.map((t) => [t.category, t.heroImage]));

  const results = await Promise.all(
    STOREFRONT_SEGMENTS.map(async (seg) => {
      const segVehicles = vehicles.filter((v) => vehicleSegmentKey(v) === seg.key);
      const brandMap = new Map<string, SegmentBrandSummary & { sortOrder: number }>();
      let heroImage: string | null = null;

      for (const cat of seg.categories) {
        const curated = typeImageByCategory.get(cat);
        if (curated) {
          heroImage = curated;
          break;
        }
      }

      for (const v of segVehicles) {
        const img = v.heroImage ?? v.gallery[0]?.imageUrl ?? null;
        if (!heroImage && img) heroImage = img;
        const prev = brandMap.get(v.manufacturer.slug);
        if (prev) {
          prev.vehicleCount += 1;
          prev.partCount += v._count.compatibilities;
        } else {
          brandMap.set(v.manufacturer.slug, {
            slug: v.manufacturer.slug,
            name: v.manufacturer.name,
            logo: v.manufacturer.logo,
            vehicleCount: 1,
            partCount: v._count.compatibilities,
            sortOrder: v.manufacturer.sortOrder,
          });
        }
      }

      const brands = Array.from(brandMap.values())
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder ||
            b.partCount - a.partCount ||
            b.vehicleCount - a.vehicleCount ||
            a.name.localeCompare(b.name)
        )
        .map(({ sortOrder: _so, ...b }) => b);

      const models: HomepageSegmentModelSummary[] = [...segVehicles]
        .sort(
          (a, b) =>
            b._count.compatibilities - a._count.compatibilities ||
            a.sortOrder - b.sortOrder ||
            a.name.localeCompare(b.name)
        )
        .slice(0, 8)
        .map((v) => ({
          slug: v.slug,
          name: v.name,
          heroImage: v.heroImage ?? v.gallery[0]?.imageUrl ?? null,
          engineCc: v.engineCc,
          powertrain: v.powertrain,
          yearFrom: v.yearFrom,
          yearTo: v.yearTo,
          categorySlug: categoryByValue(v.category)?.slug ?? "motorcycle",
          partCount: v._count.compatibilities,
          manufacturer: {
            name: v.manufacturer.name,
            slug: v.manufacturer.slug,
            logo: v.manufacturer.logo,
          },
        }));

      const productFilter = await resolveCatalogVehicleProductFilter({ segment: seg.key });
      const where = { isActive: true, ...productFilter.where };

      const [productCount, featuredProducts] = await Promise.all([
        prisma.product.count({ where }),
        (prisma.product as any).findMany({
          where,
          include: {
            category: true,
            productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
            variants: {
              where: { isActive: true },
              select: {
                imageUrl: true,
                images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { imageUrl: true } },
              },
              take: 2,
            },
          },
          take: 8,
          orderBy: buildProductOrderBy("popular"),
        }),
      ]);

      return {
        key: seg.key,
        label: seg.label,
        tagline: seg.tagline,
        description: seg.description,
        heroImage,
        brandCount: brands.length,
        vehicleCount: segVehicles.length,
        productCount,
        brands: brands.slice(0, 8),
        models,
        featuredProducts,
      };
    })
  );

  return results;
}

export const getHomepageSegmentShowcase = unstable_cache(
  fetchHomepageSegmentShowcase,
  ["homepage-segment-showcase-v4"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles", "products", "categories"] }
);

export interface SegmentExplorerParams {
  segmentKey: StorefrontSegmentKey;
  brandSlug?: string | null;
  vehicleSlug?: string | null;
  categorySlug?: string | null;
  sort?: string | null;
  page?: number;
}

async function fetchSegmentExplorerData(params: SegmentExplorerParams) {
  const pageSize = 12;
  const page = Math.max(1, params.page ?? 1);
  const sort = parseProductSort(params.sort);
  const { segmentKey, brandSlug, vehicleSlug, categorySlug } = params;

  const allVehicles = await prisma.vehicle.findMany({
    where: { isActive: true, manufacturer: { isActive: true } },
    include: {
      manufacturer: { select: { name: true, slug: true, logo: true, sortOrder: true } },
      gallery: { orderBy: { sortOrder: "asc" }, take: 1, select: { imageUrl: true } },
      _count: { select: { compatibilities: { where: { isActive: true, product: { isActive: true } } } } },
    },
    orderBy: [{ manufacturer: { sortOrder: "asc" } }, { manufacturer: { name: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
  });

  const segmentVehicles = allVehicles.filter((v) => vehicleSegmentKey(v) === segmentKey);

  const brandMap = new Map<string, SegmentBrandSummary & { sortOrder: number }>();
  for (const v of segmentVehicles) {
    const prev = brandMap.get(v.manufacturer.slug);
    if (prev) {
      prev.vehicleCount += 1;
      prev.partCount += v._count.compatibilities;
    } else {
      brandMap.set(v.manufacturer.slug, {
        slug: v.manufacturer.slug,
        name: v.manufacturer.name,
        logo: v.manufacturer.logo,
        vehicleCount: 1,
        partCount: v._count.compatibilities,
        sortOrder: v.manufacturer.sortOrder,
      });
    }
  }
  const brands: SegmentBrandSummary[] = Array.from(brandMap.values())
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        b.partCount - a.partCount ||
        b.vehicleCount - a.vehicleCount ||
        a.name.localeCompare(b.name)
    )
    .map(({ sortOrder: _so, ...b }) => b);

  const selectedBrand = brandSlug ? brands.find((b) => b.slug === brandSlug) ?? null : null;
  const effectiveBrandSlug = selectedBrand?.slug ?? (brandSlug ? brandSlug : null);

  const filteredVehicles = (effectiveBrandSlug
    ? segmentVehicles.filter((v) => v.manufacturer.slug === effectiveBrandSlug)
    : segmentVehicles
  ).sort(
    (a, b) =>
      a.manufacturer.name.localeCompare(b.manufacturer.name) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name)
  );

  const selectedVehicle = vehicleSlug
    ? filteredVehicles.find((v) => v.slug === vehicleSlug) ?? null
    : null;

  const productFilter = await resolveCatalogVehicleProductFilter({
    segment: segmentKey,
    brand: effectiveBrandSlug,
    vehicle: selectedVehicle?.slug ?? (vehicleSlug || null),
  });

  const baseWhere = { isActive: true, ...productFilter.where };
  const where = {
    ...baseWhere,
    ...(categorySlug ? productCategorySlugWhere(categorySlug) : {}),
  };
  const [products, totalProducts, categories] = await Promise.all([
    (prisma.product as any).findMany({
      where,
      include: {
        category: true,
        productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        variants: {
          where: { isActive: true },
          select: {
            color: true,
            imageUrl: true,
            images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1, select: { imageUrl: true } },
          },
          take: 6,
        },
      },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: buildProductOrderBy(sort),
    }),
    prisma.product.count({ where }),
    prisma.category.findMany({
      where: {
        isActive: true,
        OR: [
          { products: { some: baseWhere } },
          { children: { some: { isActive: true, products: { some: baseWhere } } } },
        ],
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, image: true },
    }),
  ]);

  return {
    brands,
    vehicles: filteredVehicles.map((v) => {
      const cat = categoryByValue(v.category);
      return {
        id: v.id,
        slug: v.slug,
        name: v.name,
        engineCc: v.engineCc,
        yearFrom: v.yearFrom,
        yearTo: v.yearTo,
        heroImage: v.heroImage ?? v.gallery[0]?.imageUrl ?? null,
        powertrain: v.powertrain,
        partCount: v._count.compatibilities,
        manufacturer: { name: v.manufacturer.name, slug: v.manufacturer.slug, logo: v.manufacturer.logo },
        segment: cat ? { slug: cat.slug, label: cat.label } : undefined,
      };
    }),
    selectedBrand,
    selectedVehicle: selectedVehicle
      ? {
          slug: selectedVehicle.slug,
          name: selectedVehicle.name,
          categorySlug: categoryByValue(selectedVehicle.category)?.slug ?? "motorcycle",
          manufacturerName: selectedVehicle.manufacturer.name,
        }
      : null,
    categories,
    products,
    totalProducts,
    sort,
    page,
    pageSize,
  };
}

export const getSegmentExplorerData = unstable_cache(
  fetchSegmentExplorerData,
  ["segment-explorer-v4"],
  { revalidate: CATALOG_REVALIDATE, tags: ["vehicles", "products", "categories"] }
);
