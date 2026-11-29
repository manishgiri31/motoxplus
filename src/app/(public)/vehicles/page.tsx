import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import type { VehicleCategory } from "@prisma/client";
import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Bus,
  CarTaxiFront,
  Container,
  PackageOpen,
  Truck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { VEHICLE_GROUPS, categoryByValue } from "@/lib/vehicle-categories";
import { Eyebrow } from "@/components/ui/technical";

export const metadata: Metadata = {
  title: "Select Your Vehicle",
  description:
    "Spare parts for motorcycles, scooters, three-wheelers, trucks and buses. Choose your vehicle to see only the parts that fit.",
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
  const [counts, electricCount, sampleVehicles, vehicleTypes] =
    await Promise.all([
      prisma.vehicle.groupBy({
        by: ["category"],
        where: { isActive: true },
        _count: { _all: true },
      }),
      prisma.vehicle.count({
        where: { isActive: true, powertrain: "ELECTRIC" },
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
  const imageBySegment: Partial<
    Record<VehicleCategory, { heroImage: string; name: string }>
  > = {};
  for (const v of sampleVehicles) {
    if (!imageBySegment[v.category] && v.heroImage)
      imageBySegment[v.category] = { heroImage: v.heroImage, name: v.name };
  }
  // A curated segment-card image (set in admin) always wins over a sample vehicle's hero image.
  for (const t of vehicleTypes) {
    if (t.heroImage)
      imageBySegment[t.category] = {
        heroImage: t.heroImage,
        name: imageBySegment[t.category]?.name ?? "",
      };
  }

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <section className="py-14 px-4 md:px-8 border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <Eyebrow className="mb-4">Vehicle Explorer</Eyebrow>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight">
            Select your vehicle.
          </h1>
          <p className="text-[var(--muted)] mt-3 max-w-xl">
            Two-wheelers, three-wheelers and commercial vehicles. Choose yours
            and we&apos;ll show only the parts that fit.
          </p>
          <ElectricLink count={electricCount} />
        </div>
      </section>

      <div className="px-4 md:px-8 py-12 md:py-16">
        <div className="max-w-7xl mx-auto space-y-14 md:space-y-20">
          {VEHICLE_GROUPS.map((group) => {
            const live = group.categories.filter(
              (c) => (countBySegment[c] ?? 0) > 0,
            );
            const upcoming = group.categories.filter((c) => !countBySegment[c]);
            const total = live.reduce(
              (n, c) => n + (countBySegment[c] ?? 0),
              0,
            );

            return (
              <section
                key={group.key}
                id={group.key}
                aria-labelledby={`${group.key}-title`}
                className="scroll-mt-24"
              >
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] pb-3 mb-6">
                  <h2
                    id={`${group.key}-title`}
                    className="font-display text-xl md:text-2xl font-bold text-[var(--ink)] tracking-tight"
                  >
                    {group.label}
                  </h2>
                  <span className="text-xs text-[var(--muted)] tnum shrink-0">
                    {total > 0
                      ? `${total} model${total === 1 ? "" : "s"}`
                      : "Coming soon"}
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
                        <li
                          key={value}
                          className="bg-[var(--card)] p-5 flex flex-col gap-4"
                        >
                          <Icon
                            aria-hidden
                            size={22}
                            strokeWidth={1.5}
                            className="text-[var(--muted)]"
                          />
                          <div>
                            <p className="font-bold text-[var(--ink)] leading-snug">
                              {cat.label}
                            </p>
                            <p className="text-xs text-[var(--muted)] mt-1">
                              {cat.tagline}
                            </p>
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

function ElectricLink({ count }: { count: number }) {
  if (count === 0) {
    return (
      <p className="mt-6 inline-flex items-center gap-2 text-sm text-[var(--muted)]">
        <Zap aria-hidden size={16} className="text-[var(--muted)]" />
        Electric vehicle parts are coming soon.
      </p>
    );
  }
  return (
    <Link
      href="/vehicles/electric"
      className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink)] hover:text-[var(--red)] transition-colors"
    >
      <Zap aria-hidden size={16} className="text-[var(--red)]" />
      Electric only: {count} model{count === 1 ? "" : "s"} across every segment
      <ArrowRight
        aria-hidden
        size={14}
        className="transition-transform group-hover:translate-x-0.5"
      />
    </Link>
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
      className="group relative overflow-hidden block h-[280px] md:h-[340px] border border-[var(--line)] bg-zinc-900"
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
          size={220}
          strokeWidth={0.6}
          className="absolute -right-8 -bottom-8 text-white/[0.07] transition-transform duration-700 ease-out group-hover:scale-105"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/5"
      />

      <div className="relative z-10 h-full flex flex-col justify-between p-6 md:p-8">
        <div className="flex items-center justify-between">
          <Icon aria-hidden size={22} className="text-white/80" />
          <span className="w-10 h-10 flex items-center justify-center border border-white/25 text-white group-hover:bg-[var(--red)] group-hover:border-[var(--red)] transition-colors">
            <ArrowUpRight aria-hidden size={18} />
          </span>
        </div>
        <div>
          <h3 className="text-[clamp(26px,3.4vw,36px)] leading-[1.1] font-black text-white tracking-tight mb-2">
            {cat.label}
          </h3>
          <p className="text-white/70 text-sm max-w-xs">{cat.tagline}</p>
          <p className="mt-4 text-xs font-semibold text-white/90 tnum">
            {count} model{count === 1 ? "" : "s"} supported
          </p>
        </div>
      </div>
      <div
        aria-hidden
        className="absolute bottom-0 left-0 h-[3px] w-0 group-hover:w-full bg-[var(--red)] transition-all duration-500"
      />
    </Link>
  );
}
