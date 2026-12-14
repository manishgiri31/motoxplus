import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import type { VehicleCategory } from "@prisma/client";
import {
  ArrowUpRight,
  Bike,
  Bus,
  CarTaxiFront,
  Container,
  PackageOpen,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getHomepageSegmentShowcase } from "@/lib/catalog/queries";
import { VEHICLE_GROUPS, categoryByValue } from "@/lib/vehicle-categories";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import { Eyebrow } from "@/components/ui/technical";

export const metadata: Metadata = {
  title: "Select Your Vehicle",
  description:
    "Spare parts for two-wheelers, four-wheelers, commercial vehicles and EVs. Choose your segment and vehicle to see only the parts that fit.",
};

const SEGMENT_ICON: Record<VehicleCategory, LucideIcon> = {
  MOTORCYCLE: Bike,
  SCOOTER: Bike,
  THREE_WHEELER_PASSENGER: CarTaxiFront,
  THREE_WHEELER_CARGO: PackageOpen,
  SMALL_COMMERCIAL: Truck,
  LIGHT_TRUCK: Truck,
  HEAVY_TRUCK: Container,
  BUS: Bus,
};

export default async function VehiclesPage() {
  const [segments, counts, sampleVehicles, vehicleTypes] = await Promise.all([
    getHomepageSegmentShowcase(),
    prisma.vehicle.groupBy({
      by: ["category"],
      where: { isActive: true },
      _count: { _all: true },
    }),
    prisma.vehicle.findMany({
      where: { isActive: true, heroImage: { not: null } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { category: true, heroImage: true, name: true },
    }),
    prisma.vehicleType.findMany({ where: { heroImage: { not: null } } }),
  ]);

  const countBySegment: Partial<Record<VehicleCategory, number>> =
    Object.fromEntries(counts.map((c) => [c.category, c._count._all]));
  const imageBySegment: Partial<Record<VehicleCategory, { heroImage: string; name: string }>> = {};
  for (const v of sampleVehicles) {
    if (!imageBySegment[v.category] && v.heroImage) {
      imageBySegment[v.category] = { heroImage: v.heroImage, name: v.name };
    }
  }
  for (const t of vehicleTypes) {
    if (t.heroImage) {
      imageBySegment[t.category] = {
        heroImage: t.heroImage,
        name: imageBySegment[t.category]?.name ?? "",
      };
    }
  }

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <section className="py-12 px-4 md:px-8 border-b border-[var(--line)] bg-white">
        <div className="max-w-7xl mx-auto">
          <Eyebrow className="mb-3">Vehicle Explorer</Eyebrow>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight">
            Select your vehicle segment<span className="text-[var(--red)]">.</span>
          </h1>
          <p className="text-[var(--muted)] mt-2.5 max-w-xl">
            Choose Two Wheeler, Four Wheeler, Commercial, or E-Vehicle to drill down by company, model and verified parts.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {segments.map((seg) => (
              <Link
                key={seg.key}
                href={`/vehicles/${seg.key}`}
                className="group relative flex min-h-[176px] flex-col justify-between overflow-hidden rounded-sm border border-[var(--line)] bg-[var(--paper)] p-5 transition-all hover:border-[var(--red)] hover:bg-white"
              >
                <div className="flex items-start justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-sm bg-mx-black text-white transition-colors group-hover:bg-[var(--red)]">
                    <SegmentIcon segment={seg.key} size={20} />
                  </span>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[var(--line)] bg-white text-mx-black transition-colors group-hover:border-[var(--red)] group-hover:bg-[var(--red)] group-hover:text-white">
                    <ArrowUpRight size={15} aria-hidden />
                  </span>
                </div>
                <div className="mt-4">
                  <h2 className="font-display text-lg font-bold text-mx-black group-hover:text-[var(--red)] transition-colors">
                    {seg.label}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">{seg.tagline}</p>
                  <p className="mt-3 text-xs font-semibold text-mx-black tnum">
                    {seg.brandCount} {seg.brandCount === 1 ? "brand" : "brands"} · {seg.vehicleCount} {seg.vehicleCount === 1 ? "model" : "models"} ·{" "}
                    <span className="text-[var(--red)]">{seg.productCount} parts</span>
                  </p>
                </div>
                <div aria-hidden className="absolute bottom-0 left-0 h-[3px] w-0 bg-[var(--red)] transition-all duration-300 group-hover:w-full" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="px-4 md:px-8 py-12 md:py-16">
        <div className="max-w-7xl mx-auto space-y-14">
          {VEHICLE_GROUPS.map((group) => {
            const live = group.categories.filter((c) => (countBySegment[c] ?? 0) > 0);
            const upcoming = group.categories.filter((c) => !countBySegment[c]);
            const total = live.reduce((n, c) => n + (countBySegment[c] ?? 0), 0);

            return (
              <section key={group.key} id={group.key} aria-labelledby={`${group.key}-title`} className="scroll-mt-24">
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] pb-3 mb-6">
                  <h2 id={`${group.key}-title`} className="font-display text-xl md:text-2xl font-bold text-[var(--ink)] tracking-tight">
                    {group.label}
                  </h2>
                  <span className="text-xs text-[var(--muted)] tnum shrink-0">
                    {total > 0 ? `${total} model${total === 1 ? "" : "s"}` : "Coming soon"}
                  </span>
                </div>

                {live.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
                    {live.map((value) => (
                      <SegmentCard
                        key={value}
                        value={value}
                        count={countBySegment[value] ?? 0}
                        image={imageBySegment[value]}
                      />
                    ))}
                  </div>
                )}

                {upcoming.length > 0 && (
                  <ul
                    className={`grid grid-cols-2 ${upcoming.length > 2 ? "lg:grid-cols-4" : ""} gap-px bg-[var(--line)] border border-[var(--line)] ${live.length > 0 ? "mt-4 md:mt-6" : ""}`}
                  >
                    {upcoming.map((value) => {
                      const cat = categoryByValue(value)!;
                      const Icon = SEGMENT_ICON[value];
                      return (
                        <li key={value} className="bg-[var(--card)] p-5 flex flex-col gap-4">
                          <Icon aria-hidden size={22} strokeWidth={1.5} className="text-[var(--muted)]" />
                          <div>
                            <p className="font-bold text-[var(--ink)] leading-snug">{cat.label}</p>
                            <p className="text-xs text-[var(--muted)] mt-1">{cat.tagline}</p>
                          </div>
                          <p className="mt-auto text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                            Parts coming soon
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SegmentCard({
  value,
  count,
  image,
}: {
  value: VehicleCategory;
  count: number;
  image?: { heroImage: string; name: string };
}) {
  const cat = categoryByValue(value)!;
  const Icon = SEGMENT_ICON[value];

  return (
    <Link
      href={`/vehicles/${cat.slug}`}
      className="group relative overflow-hidden block h-[240px] md:h-[280px] border border-[var(--line)] bg-zinc-900"
    >
      {image ? (
        <Image
          src={image.heroImage}
          alt={image.name ? `${cat.label}: ${image.name}` : cat.label}
          fill
          unoptimized
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          sizes="(min-width: 640px) 50vw, 100vw"
        />
      ) : (
        <Icon
          aria-hidden
          size={200}
          strokeWidth={0.6}
          className="absolute -right-8 -bottom-8 text-white/[0.07] transition-transform duration-700 ease-out group-hover:scale-105"
        />
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/5" />

      <div className="relative z-10 h-full flex flex-col justify-between p-6">
        <div className="flex items-center justify-between">
          <Icon aria-hidden size={22} className="text-white/80" />
          <span className="w-9 h-9 flex items-center justify-center border border-white/25 text-white group-hover:bg-[var(--red)] group-hover:border-[var(--red)] transition-colors">
            <ArrowUpRight aria-hidden size={16} />
          </span>
        </div>
        <div>
          <h3 className="text-[clamp(22px,3vw,30px)] leading-[1.1] font-black text-white tracking-tight mb-1.5">
            {cat.label}
          </h3>
          <p className="text-white/70 text-xs max-w-xs">{cat.tagline}</p>
          <p className="mt-3 text-xs font-semibold text-white/90 tnum">
            {count} model{count === 1 ? "" : "s"} supported
          </p>
        </div>
      </div>
      <div aria-hidden className="absolute bottom-0 left-0 h-[3px] w-0 group-hover:w-full bg-[var(--red)] transition-all duration-500" />
    </Link>
  );
}
