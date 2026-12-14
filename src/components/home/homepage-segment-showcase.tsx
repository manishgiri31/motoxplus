"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Package, Search } from "lucide-react";
import type { HomepageSegmentData } from "@/lib/catalog/queries";
import type { StorefrontSegmentKey } from "@/lib/catalog/storefront-segments";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import { SegmentVisual } from "@/components/catalog/segment-visual";
import {
  BrandLogo,
  PartThumbnail,
  resolveProductThumb,
} from "@/components/catalog/visual-cards";
import { VehicleImage } from "@/components/vehicles/vehicle-image";
import { getExGstFromInclusive } from "@/lib/pricing/compute";
import { cn } from "@/lib/utils";

interface Props {
  segments: HomepageSegmentData[];
  isCustomer: boolean;
}

export function HomepageSegmentShowcase({ segments, isCustomer }: Props) {
  const defaultTab =
    segments.find((s) => s.productCount > 0 || s.vehicleCount > 0)?.key ?? segments[0]?.key ?? "two-wheeler";
  const [activeKey, setActiveKey] = useState<StorefrontSegmentKey>(defaultTab);

  const active = segments.find((s) => s.key === activeKey) ?? segments[0];

  return (
    <div className="bg-white text-mx-black">
      {/* Compact Hero + Search Header Band */}
      <section className="border-b border-[var(--line)] bg-[#FAFAFB] px-4 py-7 md:px-8 md:py-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 border border-mx-black/15 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-mx-black">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--red)]" aria-hidden />
                MOTOXPLUS INDIA · OEM-FIT AFTERMARKET
              </div>
              <h1 className="mt-3 font-display text-[clamp(26px,3.8vw,44px)] font-bold leading-[1.08] tracking-tight text-mx-black">
                Spare parts engineered by vehicle segment<span className="text-[var(--red)]">.</span>
              </h1>
              <p className="mt-2 text-sm text-[var(--muted)] md:text-base">
                Pick your segment below to explore compatible companies, vehicle models and verified parts.
              </p>
            </div>

            <form
              action="/products"
              method="GET"
              className="flex w-full max-w-xl items-stretch gap-2"
              role="search"
              aria-label="Search spare parts and vehicles"
            >
              <div className="relative flex-1">
                <Search
                  size={17}
                  aria-hidden
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                />
                <input
                  type="search"
                  name="search"
                  placeholder="Search part name, SKU, part no. or vehicle…"
                  aria-label="Search part name, SKU, part number or vehicle"
                  className="h-11 w-full rounded-sm border border-[var(--line)] bg-white pl-10 pr-3 text-sm text-mx-black placeholder:text-[var(--muted)] focus:border-[var(--red)] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-11 shrink-0 items-center justify-center rounded-sm bg-[var(--red)] px-5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[var(--red-hover)]"
              >
                Search
              </button>
            </form>
          </div>

          {/* Above-the-fold 4 Vehicle Segment Cards */}
          <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4" aria-label="Vehicle segments">
            {segments.map((seg) => {
              const hasLiveCatalog = seg.vehicleCount > 0 || seg.productCount > 0;
              return (
                <Link
                  key={seg.key}
                  href={`/vehicles/${seg.key}`}
                  className="group relative flex flex-col overflow-hidden rounded-sm border border-[var(--line)] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--red)] hover:shadow-[0_10px_28px_-14px_rgba(10,10,11,0.28)]"
                >
                  <div className="relative h-32 sm:h-36 w-full overflow-hidden border-b border-[var(--line)] bg-[#F5F5F7]">
                    <SegmentVisual
                      segment={seg.key}
                      heroImage={seg.heroImage}
                      alt={seg.label}
                    />
                    <span className="absolute right-2.5 top-2.5 z-10 inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[var(--line)] bg-white/95 text-mx-black transition-colors group-hover:border-[var(--red)] group-hover:bg-[var(--red)] group-hover:text-white">
                      <ArrowUpRight size={15} aria-hidden />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h2 className="font-display text-lg font-bold tracking-tight text-mx-black transition-colors group-hover:text-[var(--red)]">
                        {seg.label}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">
                        {seg.tagline}
                      </p>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-3 text-xs font-semibold tnum">
                      {hasLiveCatalog ? (
                        <>
                          <span className="text-mx-black">
                            {seg.brandCount} {seg.brandCount === 1 ? "Brand" : "Brands"}
                          </span>
                          <span aria-hidden className="text-[var(--muted)]">·</span>
                          <span className="text-mx-black">
                            {seg.vehicleCount} {seg.vehicleCount === 1 ? "Model" : "Models"}
                          </span>
                          <span aria-hidden className="text-[var(--muted)]">·</span>
                          <span className="text-[var(--red)]">
                            {seg.productCount} {seg.productCount === 1 ? "Part" : "Parts"}
                          </span>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--muted)]">
                          Catalog expanding · View segment
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    aria-hidden
                    className="absolute bottom-0 left-0 h-[3px] w-0 bg-[var(--red)] transition-all duration-300 group-hover:w-full"
                  />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quick Segment Preview Tabs: Brands + Featured Parts strictly filtered to active segment */}
      {active && (
        <section aria-labelledby="segment-preview-heading" className="px-4 py-10 md:px-8 md:py-14">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-col gap-4 border-b border-[var(--line)] pb-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--red)]">
                  Instant Segment Preview
                </p>
                <h2 id="segment-preview-heading" className="mt-1 font-display text-2xl font-bold tracking-tight text-mx-black md:text-3xl">
                  {active.label} brands &amp; featured parts
                </h2>
              </div>

              {/* Segment Tab Switcher */}
              <div
                role="tablist"
                aria-label="Preview segment"
                className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {segments.map((seg) => {
                  const selected = seg.key === active.key;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveKey(seg.key)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-2 rounded-sm border px-3.5 py-2 text-xs font-bold transition-colors",
                        selected
                          ? "border-mx-black bg-mx-black text-white"
                          : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)] hover:text-[var(--red)]"
                      )}
                    >
                      <SegmentIcon segment={seg.key} size={15} className={selected ? "text-[var(--red)]" : ""} />
                      <span>{seg.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] tnum",
                          selected ? "bg-white/15 text-white" : "bg-[#F4F4F6] text-[var(--muted)]"
                        )}
                      >
                        {seg.productCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Segment Top Vehicle Brands */}
            <div className="mt-6">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                  Top {active.label} Companies
                </h3>
                <Link
                  href={`/vehicles/${active.key}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] hover:underline"
                >
                  All {active.label} models <ArrowRight size={13} aria-hidden />
                </Link>
              </div>

              {active.brands.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                  {active.brands.map((brand) => (
                    <Link
                      key={brand.slug}
                      href={`/vehicles/${active.key}?brand=${encodeURIComponent(brand.slug)}`}
                      className="group flex flex-col items-center justify-center gap-2 rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-3 py-3 text-center transition-colors hover:border-[var(--red)] hover:bg-white"
                    >
                      <BrandLogo name={brand.name} logo={brand.logo} size="md" />
                      <div className="min-w-0 w-full">
                        <div className="truncate text-xs font-bold text-mx-black group-hover:text-[var(--red)]">
                          {brand.name}
                        </div>
                        <div className="mt-0.5 text-[10px] font-medium text-[var(--muted)] tnum">
                          {brand.vehicleCount} {brand.vehicleCount === 1 ? "model" : "models"} · {brand.partCount}{" "}
                          {brand.partCount === 1 ? "part" : "parts"}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-sm border border-dashed border-[var(--line)] bg-[#FAFAFB] p-5 text-sm text-[var(--muted)]">
                  Vehicle companies for {active.label} are being onboarded.{" "}
                  <Link href="/contact" className="font-semibold text-[var(--red)] hover:underline">
                    Request parts for your {active.label.toLowerCase()} →
                  </Link>
                </div>
              )}
            </div>

            {/* Active Segment Popular Vehicle Models */}
            {active.models.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                    Popular {active.label} Models
                  </h3>
                  <Link
                    href={`/products?segment=${active.key}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] hover:underline"
                  >
                    Filter parts by model <ArrowRight size={13} aria-hidden />
                  </Link>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {active.models.map((model) => (
                    <Link
                      key={model.slug}
                      href={`/vehicles/${active.key}?brand=${encodeURIComponent(model.manufacturer.slug)}&vehicle=${encodeURIComponent(model.slug)}`}
                      className="group flex flex-col overflow-hidden rounded-sm border border-[var(--line)] bg-white transition-colors hover:border-[var(--red)]"
                    >
                      <div className="relative h-28 sm:h-32 w-full overflow-hidden border-b border-[var(--line)] bg-[#F5F5F7]">
                        <VehicleImage
                          src={model.heroImage}
                          alt={`${model.manufacturer.name} ${model.name}`}
                          logId={`home-${model.slug}`}
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="p-2.5 transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute left-2 top-2">
                          <BrandLogo
                            name={model.manufacturer.name}
                            logo={model.manufacturer.logo}
                            size="xs"
                          />
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-3">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                          {model.manufacturer.name}
                        </span>
                        <h4 className="mt-0.5 line-clamp-1 text-sm font-bold text-mx-black transition-colors group-hover:text-[var(--red)]">
                          {model.name}
                        </h4>
                        <div className="mt-auto flex items-center justify-between pt-2 text-[11px] font-semibold text-[var(--muted)] tnum">
                          <span>
                            {model.powertrain === "ELECTRIC"
                              ? "EV"
                              : model.engineCc
                                ? `${model.engineCc}cc`
                                : "Model"}
                          </span>
                          <span className="text-[var(--red)]">
                            {model.partCount} {model.partCount === 1 ? "part" : "parts"}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Active Segment Featured Spare Parts */}
            <div className="mt-8">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted)]">
                  Featured {active.label} Spare Parts
                </h3>
                <Link
                  href={`/products?segment=${active.key}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] hover:underline"
                >
                  Shop all {active.label} parts <ArrowRight size={13} aria-hidden />
                </Link>
              </div>

              {active.featuredProducts.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4">
                  {active.featuredProducts.map((product) => {
                    const thumb = resolveProductThumb(product);
                    return (
                      <Link
                        key={product.id}
                        href={`/products/${product.slug}?segment=${active.key}`}
                        className="group flex flex-col overflow-hidden rounded-sm border border-[var(--line)] bg-white transition-colors hover:border-[var(--red)]"
                      >
                        <div className="relative border-b border-[var(--line)] bg-[#F5F5F7]">
                          <PartThumbnail
                            src={thumb}
                            alt={product.name}
                            className="h-44 sm:h-48 rounded-none"
                          />
                          <span className="absolute left-2 top-2 rounded-full bg-mx-black/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                            {product.category?.name ?? "Part"}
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
                          <h4 className="mt-1 line-clamp-2 text-sm font-bold text-mx-black group-hover:text-[var(--red)] transition-colors">
                            {product.name}
                          </h4>
                          <div className="mt-auto pt-3 border-t border-[var(--line)] flex items-baseline justify-between gap-2">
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
                            <span className="text-[11px] font-semibold text-mx-black group-hover:text-[var(--red)]">
                              View →
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-3 flex flex-col items-center justify-center rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-6 py-12 text-center">
                  <Package size={28} aria-hidden className="text-[var(--muted)]" />
                  <p className="mt-3 text-sm font-bold text-mx-black">
                    {active.label} parts catalog coming soon
                  </p>
                  <p className="mt-1 max-w-md text-xs text-[var(--muted)]">
                    Looking for specific {active.label.toLowerCase()} spares? Share your requirement and our team will source them.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Link
                      href={`/vehicles/${active.key}`}
                      className="rounded-sm border border-mx-black px-4 py-2 text-xs font-bold text-mx-black hover:bg-mx-black hover:text-white transition-colors"
                    >
                      Open {active.label} Explorer
                    </Link>
                    <Link
                      href="/contact"
                      className="rounded-sm bg-[var(--red)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--red-hover)] transition-colors"
                    >
                      Request Parts
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* High-contrast B2B / Dealer CTA */}
      <section aria-labelledby="dealers" className="bg-mx-black px-4 py-14 text-center text-white md:px-8 md:py-20">
        <div className="mx-auto max-w-4xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--red)]">
            B2B Dealer Network
          </p>
          <h2 id="dealers" className="mt-2 font-display text-[clamp(26px,3.6vw,40px)] font-bold leading-[1.1] tracking-tight">
            Stock MOTOXPLUS in your workshop or store.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/75 md:text-base">
            Join 500+ dealers across India for wholesale GST billing, priority dispatch, and segment-wide spare part coverage.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/become-dealer"
              className="inline-flex items-center justify-center rounded-sm bg-[var(--red)] px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[var(--red-hover)]"
            >
              Become a Dealer
            </Link>
            <Link
              href="/products"
              className="inline-flex items-center justify-center rounded-sm border border-white/25 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-white"
            >
              Browse Full Catalog
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
