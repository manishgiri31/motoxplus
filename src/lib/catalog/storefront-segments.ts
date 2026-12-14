import type { Prisma, VehicleCategory } from "@prisma/client";

export type StorefrontSegmentKey = "two-wheeler" | "four-wheeler" | "commercial" | "e-vehicle";

export interface StorefrontSegmentMeta {
  key: StorefrontSegmentKey;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  categories: readonly VehicleCategory[];
}

export const TWO_WHEELER_CATEGORIES: readonly VehicleCategory[] = ["MOTORCYCLE", "SCOOTER"];

export const COMMERCIAL_CATEGORIES: readonly VehicleCategory[] = [
  "THREE_WHEELER_PASSENGER",
  "THREE_WHEELER_CARGO",
  "SMALL_COMMERCIAL",
  "LIGHT_TRUCK",
  "HEAVY_TRUCK",
  "BUS",
];

/** Tags in Vehicle.searchAliases that explicitly classify a vehicle under Four Wheeler. */
export const FOUR_WHEELER_TAGS = ["four-wheeler", "passenger-car"];

export const STOREFRONT_SEGMENTS: readonly StorefrontSegmentMeta[] = [
  {
    key: "two-wheeler",
    label: "Two Wheeler",
    shortLabel: "Two Wheeler",
    tagline: "Motorcycles & scooters — commuter, sport and cruiser spares",
    description: "OEM-fit spare parts for motorcycles and scooters across Hero, Honda, TVS, Bajaj, Yamaha, Suzuki and Royal Enfield.",
    categories: TWO_WHEELER_CATEGORIES,
  },
  {
    key: "four-wheeler",
    label: "Four Wheeler",
    shortLabel: "Four Wheeler",
    tagline: "Passenger cars & SUVs — precision aftermarket parts",
    description: "Replacement parts and components for passenger cars, hatchbacks, sedans and SUVs.",
    categories: [],
  },
  {
    key: "commercial",
    label: "Commercial",
    shortLabel: "Commercial",
    tagline: "Three-wheelers, pickups, light & heavy trucks, and buses",
    description: "Heavy-duty spares for three-wheelers, mini-trucks, commercial pickups, trucks and buses.",
    categories: COMMERCIAL_CATEGORIES,
  },
  {
    key: "e-vehicle",
    label: "E-Vehicle",
    shortLabel: "E-Vehicle",
    tagline: "Electric scooters, bikes, e-rickshaws & EV cargo loaders",
    description: "Dedicated spare parts for electric two-wheelers, e-rickshaws, electric cargo loaders and EVs.",
    categories: [],
  },
] as const;

const SEGMENT_ALIAS_MAP: Record<string, StorefrontSegmentKey> = {
  "two-wheeler": "two-wheeler",
  "two-wheelers": "two-wheeler",
  "two_wheeler": "two-wheeler",
  "2w": "two-wheeler",
  "four-wheeler": "four-wheeler",
  "four-wheelers": "four-wheeler",
  "four_wheeler": "four-wheeler",
  "passenger-car": "four-wheeler",
  "passenger_car": "four-wheeler",
  "4w": "four-wheeler",
  "commercial": "commercial",
  "commercial-vehicles": "commercial",
  "commercial_vehicle": "commercial",
  "cv": "commercial",
  "e-vehicle": "e-vehicle",
  "e-vehicles": "e-vehicle",
  "e_vehicle": "e-vehicle",
  "electric": "e-vehicle",
  "ev": "e-vehicle",
};

export function parseStorefrontSegment(value: unknown): StorefrontSegmentKey | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === "all") return null;
  return SEGMENT_ALIAS_MAP[normalized] ?? null;
}

export function storefrontSegmentByKey(key: StorefrontSegmentKey): StorefrontSegmentMeta {
  return STOREFRONT_SEGMENTS.find((s) => s.key === key)!;
}

export function isStorefrontSegmentSlug(slug: string): StorefrontSegmentKey | null {
  const lower = slug.trim().toLowerCase();
  return STOREFRONT_SEGMENTS.some((s) => s.key === lower) ? (lower as StorefrontSegmentKey) : null;
}

/**
 * Assigns every active Vehicle into exactly one of the 4 mutually-exclusive storefront segments:
 *   1. powertrain === "ELECTRIC" -> "e-vehicle"
 *   2. searchAliases has four-wheeler / passenger-car tag -> "four-wheeler"
 *   3. MOTORCYCLE | SCOOTER -> "two-wheeler"
 *   4. THREE_WHEELER_* | SMALL_COMMERCIAL | LIGHT_TRUCK | HEAVY_TRUCK | BUS -> "commercial"
 */
export function vehicleSegmentKey(vehicle: {
  category: string;
  powertrain: string;
  searchAliases?: readonly string[] | null;
}): StorefrontSegmentKey {
  if (vehicle.powertrain === "ELECTRIC") return "e-vehicle";
  const aliases = vehicle.searchAliases ?? [];
  if (aliases.some((a) => FOUR_WHEELER_TAGS.includes(a.toLowerCase()))) {
    return "four-wheeler";
  }
  if ((TWO_WHEELER_CATEGORIES as readonly string[]).includes(vehicle.category)) {
    return "two-wheeler";
  }
  return "commercial";
}

export function vehicleMatchesSegment(
  vehicle: { category: string; powertrain: string; searchAliases?: readonly string[] | null },
  segment: StorefrontSegmentKey
): boolean {
  return vehicleSegmentKey(vehicle) === segment;
}

/**
 * Prisma VehicleWhereInput for each storefront segment.
 * Mutually exclusive across all 4 segments and uses only valid Postgres VehicleCategory enum values.
 */
export function buildSegmentVehicleWhere(segment: StorefrontSegmentKey): Prisma.VehicleWhereInput {
  switch (segment) {
    case "e-vehicle":
      return { isActive: true, powertrain: "ELECTRIC" };
    case "four-wheeler":
      return {
        isActive: true,
        powertrain: { not: "ELECTRIC" },
        searchAliases: { hasSome: FOUR_WHEELER_TAGS },
      };
    case "two-wheeler":
      return {
        isActive: true,
        category: { in: [...TWO_WHEELER_CATEGORIES] },
        powertrain: { not: "ELECTRIC" },
        NOT: { searchAliases: { hasSome: FOUR_WHEELER_TAGS } },
      };
    case "commercial":
      return {
        isActive: true,
        category: { in: [...COMMERCIAL_CATEGORIES] },
        powertrain: { not: "ELECTRIC" },
        NOT: { searchAliases: { hasSome: FOUR_WHEELER_TAGS } },
      };
  }
}

export function segmentForLegacyCategory(category: VehicleCategory): StorefrontSegmentKey {
  if ((TWO_WHEELER_CATEGORIES as readonly string[]).includes(category)) return "two-wheeler";
  return "commercial";
}
