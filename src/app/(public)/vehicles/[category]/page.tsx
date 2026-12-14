import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { categoryBySlug } from "@/lib/vehicle-categories";
import {
  STOREFRONT_SEGMENTS,
  isStorefrontSegmentSlug,
  segmentForLegacyCategory,
  storefrontSegmentByKey,
} from "@/lib/catalog/storefront-segments";
import { VehicleGrid } from "@/components/vehicles/vehicle-grid";
import { SegmentExplorer } from "@/components/vehicles/segment-explorer";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import { getSegmentExplorerData, getVehiclesByCategory } from "@/lib/catalog/queries";
import { parsePageParam } from "@/lib/query-limits";
import { buildMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ category: string }>;
  searchParams: Promise<{
    brand?: string;
    vehicle?: string;
    category?: string;
    sort?: string;
    page?: string;
  }>;
}

export async function generateMetadata(props: CategoryPageProps): Promise<Metadata> {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams]);

  const segmentKey = isStorefrontSegmentSlug(params.category);
  if (segmentKey) {
    const seg = storefrontSegmentByKey(segmentKey);
    const data = await getSegmentExplorerData({
      segmentKey,
      brandSlug: searchParams.brand ?? null,
      vehicleSlug: searchParams.vehicle ?? null,
      categorySlug: searchParams.category ?? null,
      page: 1,
    });
    const title = data.selectedVehicle
      ? `${data.selectedVehicle.manufacturerName} ${data.selectedVehicle.name} Spare Parts | ${seg.label}`
      : data.selectedBrand
        ? `${data.selectedBrand.name} ${seg.label} Spare Parts & Models`
        : `${seg.label} Spare Parts & Vehicles`;
    const description = data.selectedVehicle
      ? `Browse verified spare parts compatible with ${data.selectedVehicle.manufacturerName} ${data.selectedVehicle.name} in ${seg.label}.`
      : data.selectedBrand
        ? `Browse ${data.selectedBrand.name} ${seg.label.toLowerCase()} models and compatible OEM-fit spare parts.`
        : seg.description;

    return buildMetadata({
      title,
      description,
      path: `/vehicles/${seg.key}`,
    });
  }

  const cat = categoryBySlug(params.category);
  if (!cat) return { title: "Not Found" };
  return buildMetadata({
    title: `${cat.label} Spare Parts`,
    description: `${cat.tagline}. Browse supported ${cat.label.toLowerCase()} and find parts that fit.`,
    path: `/vehicles/${cat.slug}`,
  });
}

export default async function VehicleCategoryPage(props: CategoryPageProps) {
  const [params, searchParams] = await Promise.all([props.params, props.searchParams]);

  const segmentKey = isStorefrontSegmentSlug(params.category);
  if (segmentKey) {
    const seg = storefrontSegmentByKey(segmentKey);
    const page = parsePageParam(searchParams.page);
    const [data, session] = await Promise.all([
      getSegmentExplorerData({
        segmentKey,
        brandSlug: searchParams.brand ?? null,
        vehicleSlug: searchParams.vehicle ?? null,
        categorySlug: searchParams.category ?? null,
        sort: searchParams.sort ?? null,
        page,
      }),
      getServerSession(authOptions),
    ]);

    return (
      <SegmentExplorer
        activeSegment={seg}
        brands={JSON.parse(JSON.stringify(data.brands))}
        vehicles={JSON.parse(JSON.stringify(data.vehicles))}
        selectedBrand={JSON.parse(JSON.stringify(data.selectedBrand))}
        selectedVehicle={JSON.parse(JSON.stringify(data.selectedVehicle))}
        categories={JSON.parse(JSON.stringify(data.categories))}
        currentCategory={searchParams.category ?? null}
        currentSort={data.sort}
        products={JSON.parse(JSON.stringify(data.products))}
        totalProducts={data.totalProducts}
        currentPage={data.page}
        pageSize={data.pageSize}
        isCustomer={session?.user?.role === "CUSTOMER"}
      />
    );
  }

  const cat = categoryBySlug(params.category);
  if (!cat) notFound();

  const vehicles = await getVehiclesByCategory(cat.value);
  const parentSegmentKey = segmentForLegacyCategory(cat.value);

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      {/* Sticky Segment Switcher bar */}
      <div className="sticky top-14 z-30 border-b border-[var(--line)] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2.5 md:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {STOREFRONT_SEGMENTS.map((seg) => {
            const isCurrent = seg.key === parentSegmentKey;
            return (
              <Link
                key={seg.key}
                href={`/vehicles/${seg.key}`}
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
        </div>
      </div>

      <section className="py-12 px-4 md:px-8 border-b border-[var(--line)] bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <Link href="/vehicles" className="hover:text-[var(--red)]">All Vehicles</Link>
            <span aria-hidden>/</span>
            <Link href={`/vehicles/${parentSegmentKey}`} className="hover:text-[var(--red)]">
              {storefrontSegmentByKey(parentSegmentKey).label}
            </Link>
            <span aria-hidden>/</span>
            <span className="text-mx-black">{cat.label}</span>
          </div>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight mt-3">
            {cat.label}<span className="text-[var(--red)]">.</span>
          </h1>
          <p className="text-[var(--muted)] mt-3 max-w-xl">
            {cat.tagline}.{" "}
            {vehicles.length > 0
              ? `${vehicles.length} model${vehicles.length === 1 ? "" : "s"} supported. Select yours to see compatible parts.`
              : "We're adding models and parts for this segment now."}
          </p>
        </div>
      </section>

      <section className="py-12 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          {vehicles.length === 0 ? (
            <div className="max-w-md">
              <p className="text-[var(--ink)] font-semibold">No {cat.label.toLowerCase()} listed yet.</p>
              <p className="text-[var(--text-muted)] text-sm mt-2">
                Dealers and fleet owners can still ask for parts: tell us the model and we&apos;ll source them.
              </p>
              <Link href="/contact" className="inline-block mt-5 text-sm font-semibold text-[var(--red)] hover:underline">
                Request parts →
              </Link>
            </div>
          ) : (
            <VehicleGrid vehicles={JSON.parse(JSON.stringify(vehicles))} categorySlug={cat.slug} />
          )}
        </div>
      </section>
    </div>
  );
}
