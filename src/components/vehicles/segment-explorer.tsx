"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronLeft, ChevronRight, ExternalLink, Layers, Package, Search, X } from "lucide-react";
import {
  STOREFRONT_SEGMENTS,
  type StorefrontSegmentMeta,
} from "@/lib/catalog/storefront-segments";
import type { SegmentBrandSummary } from "@/lib/catalog/queries";
import {
  PRODUCT_SORT_OPTIONS,
  type ProductSortKey,
} from "@/lib/catalog/product-sorting";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import {
  BrandLogo,
  PartThumbnail,
  groupProductsBy,
  resolveProductThumb,
  type ProductGroupMode,
} from "@/components/catalog/visual-cards";
import { VehicleImage } from "@/components/vehicles/vehicle-image";
import { getExGstFromInclusive } from "@/lib/pricing/compute";
import { cn } from "@/lib/utils";

export interface SegmentExplorerVehicle {
  id: string;
  slug: string;
  name: string;
  engineCc: number | null;
  yearFrom: number | null;
  yearTo: number | null;
  heroImage: string | null;
  powertrain: string;
  partCount?: number;
  manufacturer: { name: string; slug: string; logo: string | null };
  segment?: { slug: string; label: string };
}

export interface SegmentExplorerCategory {
  id: string;
  name: string;
  slug: string;
  image: string | null;
}

export interface SegmentExplorerProduct {
  id: string;
  slug: string;
  name: string;
  brand?: string | null;
  partNumber: string;
  price: number;
  mrp?: number | null;
  gstRate: number;
  moq: number;
  stockStatus: "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";
  images: string[];
  productImages?: { imageUrl: string; isPrimary: boolean }[];
  variants?: { imageUrl?: string | null; images?: { imageUrl?: string | null }[] }[];
  category: { name: string; slug: string };
}

interface Props {
  activeSegment: StorefrontSegmentMeta;
  brands: SegmentBrandSummary[];
  vehicles: SegmentExplorerVehicle[];
  selectedBrand: SegmentBrandSummary | null;
  selectedVehicle: {
    slug: string;
    name: string;
    categorySlug: string;
    manufacturerName: string;
  } | null;
  categories?: SegmentExplorerCategory[];
  currentCategory?: string | null;
  currentSort?: ProductSortKey;
  products: SegmentExplorerProduct[];
  totalProducts: number;
  currentPage: number;
  pageSize: number;
  isCustomer: boolean;
  basePath?: string;
}

function buildSegmentHref(
  basePath: string,
  params: {
    brand?: string | null;
    vehicle?: string | null;
    category?: string | null;
    sort?: ProductSortKey | null;
    page?: number | null;
  }
): string {
  const sp = new URLSearchParams();
  if (params.brand) sp.set("brand", params.brand);
  if (params.vehicle) sp.set("vehicle", params.vehicle);
  if (params.category) sp.set("category", params.category);
  if (params.sort && params.sort !== "popular") sp.set("sort", params.sort);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function SegmentExplorer({
  activeSegment,
  brands,
  vehicles,
  selectedBrand,
  selectedVehicle,
  categories = [],
  currentCategory = null,
  currentSort = "popular",
  products,
  totalProducts,
  currentPage,
  pageSize,
  isCustomer,
  basePath = `/vehicles/${activeSegment.key}`,
}: Props) {
  const router = useRouter();
  const [modelQuery, setModelQuery] = useState("");
  const [groupMode, setGroupMode] = useState<ProductGroupMode>(selectedVehicle ? "category" : "none");
  const totalPages = Math.max(1, Math.ceil(totalProducts / pageSize));

  const visibleVehicles = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter(
      (v) => v.name.toLowerCase().includes(q) || v.manufacturer.name.toLowerCase().includes(q)
    );
  }, [vehicles, modelQuery]);

  const catalogUrl = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("segment", activeSegment.key);
    if (selectedBrand) sp.set("brand", selectedBrand.slug);
    if (selectedVehicle) sp.set("vehicle", selectedVehicle.slug);
    if (currentCategory) sp.set("category", currentCategory);
    if (currentSort !== "popular") sp.set("sort", currentSort);
    return `/products?${sp.toString()}`;
  }, [activeSegment.key, selectedBrand, selectedVehicle, currentCategory, currentSort]);

  const productGroups = useMemo(
    () => groupProductsBy(products, groupMode),
    [products, groupMode]
  );

  const renderProductCard = (product: SegmentExplorerProduct) => {
    const thumb = resolveProductThumb(product);
    const detailQuery = new URLSearchParams();
    detailQuery.set("segment", activeSegment.key);
    if (selectedBrand) detailQuery.set("brand", selectedBrand.slug);
    if (selectedVehicle) detailQuery.set("vehicle", selectedVehicle.slug);

    return (
      <Link
        key={product.id}
        href={`/products/${product.slug}?${detailQuery.toString()}`}
        className="group flex flex-col overflow-hidden rounded-sm border border-[var(--line)] bg-white transition-colors hover:border-[var(--red)]"
      >
        <div className="relative border-b border-[var(--line)] bg-[#F5F5F7]">
          <PartThumbnail
            src={thumb}
            alt={product.name}
            className="h-44 sm:h-48 rounded-none"
          />
          <span className="absolute left-2 top-2 rounded-full bg-mx-black/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
            {product.category.name}
          </span>
        </div>

        <div className="flex flex-1 flex-col p-3.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold uppercase tracking-wide text-[var(--red)] truncate">
              {product.brand || "MOTOXPLUS"}
            </span>
            <span className="font-mono text-[var(--muted)] truncate">
              {product.partNumber}
            </span>
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-bold text-mx-black group-hover:text-[var(--red)] transition-colors">
            {product.name}
          </h3>
          <div className="mt-auto border-t border-[var(--line)] pt-2.5 flex items-baseline justify-between gap-2">
            {isCustomer ? (
              product.mrp ? (
                <div>
                  <div className="text-base font-bold text-[var(--red)] tnum">
                    ₹{getExGstFromInclusive(product.mrp, product.gstRate).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">
                    MRP ₹{product.mrp.toLocaleString("en-IN")} incl. GST
                  </div>
                </div>
              ) : (
                <span className="text-xs font-semibold text-[var(--muted)]">Retail unavailable</span>
              )
            ) : (
              <div>
                <div className="text-base font-bold text-[var(--red)] tnum">
                  ₹{Number(product.price).toLocaleString("en-IN")}
                </div>
                {product.mrp && product.mrp > product.price && (
                  <div className="text-[11px] text-[var(--muted)] line-through">
                    MRP ₹{Number(product.mrp).toLocaleString("en-IN")}
                  </div>
                )}
              </div>
            )}
            {!isCustomer && (
              <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[10px] font-bold text-[var(--muted)]">
                MOQ {product.moq}
              </span>
            )}
          </div>
        </div>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      {/* Top Sticky Segment Switcher Bar */}
      <div className="sticky top-14 z-30 border-b border-[var(--line)] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 md:px-8">
          <nav aria-label="Vehicle segments" className="-mx-2 flex flex-1 items-center gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {STOREFRONT_SEGMENTS.map((seg) => {
              const isCurrent = seg.key === activeSegment.key;
              return (
                <Link
                  key={seg.key}
                  href={`/vehicles/${seg.key}`}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-sm border px-3.5 py-2 text-xs font-bold transition-colors",
                    isCurrent
                      ? "border-mx-black bg-mx-black text-white"
                      : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)] hover:text-[var(--red)]"
                  )}
                >
                  <SegmentIcon
                    segment={seg.key}
                    size={15}
                    className={isCurrent ? "text-[var(--red)]" : "text-[var(--muted)]"}
                  />
                  <span>{seg.label}</span>
                </Link>
              );
            })}
          </nav>

          <Link
            href={catalogUrl}
            className="hidden shrink-0 items-center gap-1.5 rounded-sm bg-[var(--red)] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--red-hover)] md:inline-flex"
          >
            Open in Catalog <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
      </div>

      {/* Header */}
      <section className="border-b border-[var(--line)] bg-white px-4 py-10 md:px-8 md:py-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <Link href="/" className="hover:text-[var(--red)]">Home</Link>
            <span aria-hidden>/</span>
            <Link href="/vehicles" className="hover:text-[var(--red)]">Vehicles</Link>
            <span aria-hidden>/</span>
            <Link href={basePath} className={selectedBrand ? "hover:text-[var(--red)]" : "text-mx-black"}>
              {activeSegment.label}
            </Link>
            {selectedBrand && (
              <>
                <span aria-hidden>/</span>
                <span className="text-mx-black">{selectedBrand.name}</span>
              </>
            )}
            {selectedVehicle && (
              <>
                <span aria-hidden>/</span>
                <span className="text-[var(--red)]">{selectedVehicle.name}</span>
              </>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="font-display text-[clamp(28px,4vw,42px)] font-bold leading-[1.08] tracking-tight text-mx-black">
                {selectedVehicle
                  ? `${selectedVehicle.manufacturerName} ${selectedVehicle.name}`
                  : selectedBrand
                    ? `${selectedBrand.name} · ${activeSegment.label}`
                    : activeSegment.label}
                <span className="text-[var(--red)]">.</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--muted)] md:text-base">
                {activeSegment.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tnum">
              <span className="rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-3 py-1.5 text-mx-black">
                {brands.length} {brands.length === 1 ? "Company" : "Companies"}
              </span>
              <span className="rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-3 py-1.5 text-mx-black">
                {vehicles.length} {vehicles.length === 1 ? "Model" : "Models"}
              </span>
              <span className="rounded-sm border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-1.5 text-[var(--red)]">
                {totalProducts} {totalProducts === 1 ? "Part" : "Parts"}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 md:px-8 md:py-12">
        {/* Step 1: Vehicle Companies (Brands) strictly in this segment */}
        <section aria-labelledby="segment-brands-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] pb-3">
            <h2 id="segment-brands-heading" className="font-display text-lg font-bold text-mx-black md:text-xl">
              1. Select {activeSegment.label} Company
            </h2>
            {selectedBrand && (
              <Link href={basePath} className="text-xs font-semibold text-[var(--red)] hover:underline">
                Show all {activeSegment.label} companies
              </Link>
            )}
          </div>

          {brands.length === 0 ? (
            <div className="mt-4 rounded-sm border border-dashed border-[var(--line)] bg-white p-6 text-sm text-[var(--muted)]">
              No vehicle companies are listed under {activeSegment.label} yet.{" "}
              <Link href="/contact" className="font-semibold text-[var(--red)] hover:underline">
                Contact us for {activeSegment.label.toLowerCase()} parts →
              </Link>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              <Link
                href={basePath}
                className={cn(
                  "flex flex-col justify-between rounded-sm border p-3.5 transition-colors",
                  !selectedBrand
                    ? "border-mx-black bg-mx-black text-white"
                    : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                )}
              >
                <span className="text-sm font-bold">All Companies</span>
                <span className={cn("mt-2 text-xs tnum", !selectedBrand ? "text-white/75" : "text-[var(--muted)]")}>
                  {brands.reduce((sum, b) => sum + b.vehicleCount, 0)} models
                </span>
              </Link>

              {brands.map((brand) => {
                const active = selectedBrand?.slug === brand.slug;
                return (
                  <Link
                    key={brand.slug}
                    href={buildSegmentHref(basePath, {
                      brand: brand.slug,
                      category: currentCategory,
                      sort: currentSort,
                    })}
                    className={cn(
                      "group flex items-center gap-3 rounded-sm border p-3 transition-colors",
                      active
                        ? "border-[var(--red)] bg-[var(--red-soft)] text-mx-black ring-1 ring-[var(--red)]"
                        : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                    )}
                  >
                    <BrandLogo name={brand.name} logo={brand.logo} size="sm" active={active} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold">{brand.name}</span>
                        {active && <Check size={13} className="shrink-0 text-[var(--red)]" aria-hidden />}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--muted)] tnum">
                        {brand.vehicleCount} {brand.vehicleCount === 1 ? "model" : "models"} · {brand.partCount}{" "}
                        {brand.partCount === 1 ? "part" : "parts"}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2: Vehicle Models strictly in this segment + selected company */}
        {vehicles.length > 0 && (
          <section aria-labelledby="segment-models-heading">
            <div className="flex flex-col gap-3 border-b border-[var(--line)] pb-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 id="segment-models-heading" className="font-display text-lg font-bold text-mx-black md:text-xl">
                2. Select {selectedBrand ? selectedBrand.name : activeSegment.label} Model
              </h2>
              <div className="relative w-full sm:max-w-xs">
                <Search size={15} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="text"
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                  placeholder="Filter models…"
                  aria-label="Filter vehicle models"
                  className="h-9 w-full rounded-sm border border-[var(--line)] bg-white pl-9 pr-8 text-xs text-mx-black placeholder:text-[var(--muted)] focus:border-[var(--red)] focus:outline-none"
                />
                {modelQuery && (
                  <button
                    type="button"
                    onClick={() => setModelQuery("")}
                    aria-label="Clear model filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--red)]"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {visibleVehicles.length === 0 ? (
              <p className="mt-6 text-sm text-[var(--muted)]">No models match &ldquo;{modelQuery}&rdquo;.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleVehicles.map((v) => {
                  const isSelected = selectedVehicle?.slug === v.slug;
                  const catSlug = v.segment?.slug ?? "motorcycle";
                  const filterHref = `${buildSegmentHref(basePath, {
                    brand: selectedBrand?.slug ?? v.manufacturer.slug,
                    vehicle: isSelected ? null : v.slug,
                    category: currentCategory,
                    sort: currentSort,
                  })}#parts`;
                  const years =
                    v.yearFrom && v.yearTo
                      ? `${v.yearFrom}–${v.yearTo}`
                      : v.yearFrom
                        ? `${v.yearFrom}–present`
                        : null;

                  return (
                    <div
                      key={v.slug}
                      className={cn(
                        "flex flex-col overflow-hidden rounded-sm border bg-white transition-colors",
                        isSelected
                          ? "border-[var(--red)] ring-1 ring-[var(--red)]"
                          : "border-[var(--line)] hover:border-[var(--red)]/50"
                      )}
                    >
                      <Link href={filterHref} className="group block flex-1">
                        <div className="relative flex h-40 items-center justify-center overflow-hidden border-b border-[var(--line)] bg-[var(--paper)]">
                          <VehicleImage
                            src={v.heroImage}
                            alt={v.name}
                            logId={`${catSlug}/${v.slug}`}
                            sizes="(max-width: 768px) 100vw, 25vw"
                            className="p-3 transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <div className="absolute left-2.5 top-2.5">
                            <BrandLogo
                              name={v.manufacturer.name}
                              logo={v.manufacturer.logo}
                              size="xs"
                            />
                          </div>
                          {isSelected && (
                            <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--red)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                              <Check size={10} aria-hidden /> Selected
                            </span>
                          )}
                        </div>
                        <div className="p-4 pb-3">
                          <div className="font-mono text-[11px] text-[var(--muted)]">{v.manufacturer.name}</div>
                          <h3 className="mt-0.5 text-base font-bold text-mx-black group-hover:text-[var(--red)] transition-colors">
                            {v.name}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                            {v.segment && <span>{v.segment.label}</span>}
                            {v.powertrain === "ELECTRIC" ? (
                              <span>Electric</span>
                            ) : v.engineCc ? (
                              <span>{v.engineCc}cc</span>
                            ) : null}
                            {years && <span>{years}</span>}
                            {typeof v.partCount === "number" && (
                              <span className="ml-auto font-semibold text-[var(--red)] tnum">
                                {v.partCount} {v.partCount === 1 ? "part" : "parts"}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                      <div className="flex items-center justify-between border-t border-[var(--line)] bg-[#FAFAFB] px-4 py-2 text-[11px] font-semibold">
                        <Link href={filterHref} className="text-[var(--red)] hover:underline">
                          {isSelected ? "Clear model filter" : "Filter parts below ↓"}
                        </Link>
                        <Link
                          href={`/vehicles/${catSlug}/${v.slug}#compatible-parts`}
                          className="inline-flex items-center gap-1 text-mx-black hover:text-[var(--red)]"
                        >
                          All Parts by Section <ExternalLink size={11} aria-hidden />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Step 3: Strictly Segment-Filtered Spare Parts */}
        <section id="parts" aria-labelledby="segment-parts-heading" className="scroll-mt-32">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div>
              <h2 id="segment-parts-heading" className="font-display text-lg font-bold text-mx-black md:text-xl">
                3.{" "}
                {selectedVehicle
                  ? `${selectedVehicle.manufacturerName} ${selectedVehicle.name} Spare Parts`
                  : selectedBrand
                    ? `${selectedBrand.name} ${activeSegment.label} Spare Parts`
                    : `${activeSegment.label} Spare Parts`}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Showing {products.length} of {totalProducts} verified {activeSegment.label.toLowerCase()} part
                {totalProducts === 1 ? "" : "s"}
                {selectedBrand ? ` · ${selectedBrand.name}` : ""}
                {selectedVehicle ? ` · ${selectedVehicle.name}` : ""}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
                <span>Sort:</span>
                <select
                  aria-label="Sort spare parts"
                  value={currentSort}
                  onChange={(e) => {
                    const nextSort = e.target.value as ProductSortKey;
                    const href = buildSegmentHref(basePath, {
                      brand: selectedBrand?.slug,
                      vehicle: selectedVehicle?.slug,
                      category: currentCategory,
                      sort: nextSort,
                    });
                    router.push(`${href}#parts`);
                  }}
                  className="h-8 rounded-sm border border-[var(--line)] bg-white px-2.5 text-xs font-bold text-mx-black focus:border-[var(--red)] focus:outline-none"
                >
                  {PRODUCT_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <div
                className="inline-flex items-center overflow-hidden rounded-sm border border-[var(--line)] bg-white"
                role="group"
                aria-label="Group spare parts"
              >
                <span className="inline-flex items-center gap-1 border-r border-[var(--line)] px-2 py-1 text-[11px] font-semibold text-[var(--muted)]">
                  <Layers size={12} aria-hidden /> Group:
                </span>
                {(
                  [
                    { id: "none", label: "Flat" },
                    { id: "brand", label: "Brand" },
                    { id: "category", label: "Category" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setGroupMode(mode.id)}
                    className={cn(
                      "px-2.5 py-1 text-[11px] font-bold transition-colors",
                      groupMode === mode.id
                        ? "bg-mx-black text-white"
                        : "text-mx-black hover:bg-[#F5F5F7]"
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {selectedVehicle && (
                <Link
                  href={`/vehicles/${selectedVehicle.categorySlug}/${selectedVehicle.slug}`}
                  className="inline-flex items-center gap-1 rounded-sm border border-mx-black px-3 py-1.5 text-xs font-bold text-mx-black hover:bg-mx-black hover:text-white transition-colors"
                >
                  Vehicle Diagrams &amp; Specs <ArrowRight size={12} aria-hidden />
                </Link>
              )}
              <Link
                href={catalogUrl}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] hover:underline"
              >
                Open full filtered catalog <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Link
                href={`${buildSegmentHref(basePath, {
                  brand: selectedBrand?.slug,
                  vehicle: selectedVehicle?.slug,
                  category: null,
                  sort: currentSort,
                })}#parts`}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors",
                  !currentCategory
                    ? "border-mx-black bg-mx-black text-white"
                    : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                )}
              >
                All Categories
              </Link>
              {categories.map((cat) => {
                const active = currentCategory === cat.slug;
                return (
                  <Link
                    key={cat.id}
                    href={`${buildSegmentHref(basePath, {
                      brand: selectedBrand?.slug,
                      vehicle: selectedVehicle?.slug,
                      category: active ? null : cat.slug,
                      sort: currentSort,
                    })}#parts`}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                      active
                        ? "border-[var(--red)] bg-[var(--red)] text-white"
                        : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                    )}
                  >
                    {cat.image && (
                      <Image
                        src={cat.image}
                        alt=""
                        width={18}
                        height={18}
                        unoptimized
                        className="h-4 w-4 rounded-full object-contain bg-white"
                      />
                    )}
                    <span>{cat.name}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {products.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-sm border border-[var(--line)] bg-white px-6 py-14 text-center">
              <Package size={28} aria-hidden className="text-[var(--muted)]" />
              <p className="mt-3 text-sm font-bold text-mx-black">No spare parts matched this selection yet</p>
              <p className="mt-1 max-w-md text-xs text-[var(--muted)]">
                Try clearing the model/company filter or contact our sourcing desk for specific {activeSegment.label.toLowerCase()} parts.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                {(selectedBrand || selectedVehicle || currentCategory) && (
                  <Link
                    href={basePath}
                    className="rounded-sm border border-mx-black px-4 py-2 text-xs font-bold text-mx-black hover:bg-mx-black hover:text-white transition-colors"
                  >
                    Reset filters
                  </Link>
                )}
                <Link
                  href="/contact"
                  className="rounded-sm bg-[var(--red)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--red-hover)] transition-colors"
                >
                  Request Parts
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5 space-y-8">
                {productGroups.map((group) => (
                  <div key={group.key}>
                    {group.label && (
                      <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-2">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-mx-black">
                          {group.label}
                        </h3>
                        <span className="text-xs font-semibold text-[var(--muted)] tnum">
                          {group.items.length} {group.items.length === 1 ? "part" : "parts"}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4 md:gap-4">
                      {group.items.map(renderProductCard)}
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  {currentPage > 1 && (
                    <Link
                      href={`${buildSegmentHref(basePath, {
                        brand: selectedBrand?.slug,
                        vehicle: selectedVehicle?.slug,
                        category: currentCategory,
                        sort: currentSort,
                        page: currentPage - 1,
                      })}#parts`}
                      className="flex h-9 w-9 items-center justify-center rounded-sm border border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={16} />
                    </Link>
                  )}
                  <span className="px-3 text-xs font-semibold text-[var(--muted)] tnum">
                    Page {currentPage} of {totalPages}
                  </span>
                  {currentPage < totalPages && (
                    <Link
                      href={`${buildSegmentHref(basePath, {
                        brand: selectedBrand?.slug,
                        vehicle: selectedVehicle?.slug,
                        category: currentCategory,
                        sort: currentSort,
                        page: currentPage + 1,
                      })}#parts`}
                      className="flex h-9 w-9 items-center justify-center rounded-sm border border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)]"
                      aria-label="Next page"
                    >
                      <ChevronRight size={16} />
                    </Link>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
