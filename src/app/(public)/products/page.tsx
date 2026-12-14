import type { Metadata } from "next";
import { parsePageParam, clampSearch } from "@/lib/query-limits";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ProductCatalog } from "@/components/products/product-catalog";
import { getCatalogList, getVehicleFilterTaxonomy } from "@/lib/catalog/queries";
import { parseStorefrontSegment, storefrontSegmentByKey } from "@/lib/catalog/storefront-segments";
import { Eyebrow } from "@/components/ui/technical";

export const metadata: Metadata = {
  title: "Products",
  description: "Browse MotoXPlus India's complete range of spare parts across Two Wheeler, Four Wheeler, Commercial and E-Vehicle segments.",
};

export default async function ProductsPage(
  props: {
    searchParams: Promise<{
      category?: string;
      search?: string;
      page?: string;
      sort?: string;
      segment?: string;
      brand?: string;
      vehicle?: string;
      variant?: string;
      section?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const page = parsePageParam(searchParams.page);
  const search = clampSearch(searchParams.search); // bounded: it is also the cache key
  const currentSegment = parseStorefrontSegment(searchParams.segment) ?? undefined;
  const currentBrand = searchParams.brand?.trim() || undefined;
  // Session is used ONLY for this page's header copy below — never for the
  // catalog data itself. Product rows (price + mrp) are identical for every
  // viewer regardless of role (see lib/pricing/channel.ts displayChannel()),
  // so getCatalogList() below is safe to cache without a role in its key;
  // this isCustomer check stays outside that cache and re-evaluates fresh
  // on every request.
  const [session, catalog, taxonomy] = await Promise.all([
    getServerSession(authOptions),
    getCatalogList({
      category: searchParams.category,
      search,
      page,
      sort: searchParams.sort,
      segment: currentSegment,
      brand: currentBrand,
      vehicle: searchParams.vehicle,
      variant: searchParams.variant,
      section: searchParams.section,
    }),
    getVehicleFilterTaxonomy(),
  ]);
  const isCustomer = session?.user?.role === "CUSTOMER";
  const { products, categories, totalProducts, vehicleName, brandName, pageSize } = catalog;
  const segmentMeta = currentSegment ? storefrontSegmentByKey(currentSegment) : null;

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      {/* Header */}
      <section className="py-12 px-4 md:px-8 border-b border-[var(--line)] bg-white">
        <div className="max-w-7xl mx-auto">
          <Eyebrow className="mb-3">Product Catalog</Eyebrow>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight">
            {vehicleName
              ? `${vehicleName} spare parts`
              : brandName && segmentMeta
                ? `${brandName} · ${segmentMeta.label} parts`
                : segmentMeta
                  ? `${segmentMeta.label} spare parts`
                  : "Premium spare parts"}
            <span className="text-[var(--red)]">.</span>
          </h1>
          <p className="text-[var(--muted)] mt-2.5 max-w-2xl">
            {vehicleName ? (
              <>Showing {totalProducts} part{totalProducts === 1 ? "" : "s"} compatible with <span className="text-[var(--ink)] font-semibold">{vehicleName}</span>.</>
            ) : segmentMeta ? (
              <>Showing {totalProducts} part{totalProducts === 1 ? "" : "s"} in <span className="text-[var(--ink)] font-semibold">{segmentMeta.label}</span>{brandName ? ` for ${brandName}` : ""}.</>
            ) : isCustomer ? (
              <>{totalProducts}+ products across all segments. Prices shown are MRP, inclusive of all taxes.</>
            ) : (
              <>{totalProducts}+ products across all segments. Dealer prices and MRP shown below — sign in as a dealer to place orders.</>
            )}
          </p>
        </div>
      </section>

      <ProductCatalog
        products={JSON.parse(JSON.stringify(products))}
        categories={JSON.parse(JSON.stringify(categories))}
        taxonomy={JSON.parse(JSON.stringify(taxonomy))}
        totalProducts={totalProducts}
        currentPage={page}
        pageSize={pageSize}
        currentCategory={searchParams.category}
        currentSearch={search}
        currentSort={catalog.sort}
        currentSegment={currentSegment}
        currentBrand={currentBrand}
        currentVehicle={searchParams.vehicle}
        currentVariant={searchParams.variant}
        currentSection={searchParams.section}
      />
    </div>
  );
}
