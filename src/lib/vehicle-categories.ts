import type { Powertrain, VehicleCategory } from "@prisma/client";

/**
 * Vehicle segments — what a vehicle IS. Order here is display order everywhere (admin form, /vehicles, sitemap,
 * supplier picker). Must match the Prisma/Flyway `VehicleCategory` enum (V8). What drives the vehicle is a separate
 * axis: see POWERTRAINS.
 */
export const VEHICLE_CATEGORIES: {
  value: VehicleCategory;
  slug: string;
  label: string;
  tagline: string;
}[] = [
  { value: "MOTORCYCLE", slug: "motorcycle", label: "Motorcycles", tagline: "Commuter, sport and cruiser bikes" },
  { value: "SCOOTER", slug: "scooter", label: "Scooters", tagline: "Automatic and geared scooters" },
  { value: "THREE_WHEELER_PASSENGER", slug: "passenger-three-wheeler", label: "Passenger three-wheelers", tagline: "Auto-rickshaws and e-rickshaws" },
  { value: "THREE_WHEELER_CARGO", slug: "cargo-three-wheeler", label: "Cargo three-wheelers", tagline: "Three-wheel loaders and delivery vehicles" },
  { value: "SMALL_COMMERCIAL", slug: "small-commercial-vehicle", label: "Small commercial vehicles", tagline: "Mini-trucks and pickups up to 3.5 tonnes" },
  { value: "LIGHT_TRUCK", slug: "light-truck", label: "Light trucks", tagline: "Goods carriers from 3.5 to 7.5 tonnes" },
  { value: "HEAVY_TRUCK", slug: "truck", label: "Trucks", tagline: "Intermediate, medium and heavy trucks above 7.5 tonnes" },
  { value: "BUS", slug: "bus", label: "Buses", tagline: "School, staff and route buses" },
];

export type VehicleCategoryInfo = (typeof VEHICLE_CATEGORIES)[number];

/** Segments grouped the way buyers think about them; drives the /vehicles page sections. */
export const VEHICLE_GROUPS: { key: string; label: string; categories: VehicleCategory[] }[] = [
  { key: "two-wheelers", label: "Two-wheelers", categories: ["MOTORCYCLE", "SCOOTER"] },
  { key: "three-wheelers", label: "Three-wheelers", categories: ["THREE_WHEELER_PASSENGER", "THREE_WHEELER_CARGO"] },
  { key: "commercial", label: "Commercial vehicles", categories: ["SMALL_COMMERCIAL", "LIGHT_TRUCK", "HEAVY_TRUCK", "BUS"] },
];

/** What drives a vehicle. Electric is a filter across every segment, not a segment of its own. */
export const POWERTRAINS: { value: Powertrain; label: string }[] = [
  { value: "PETROL", label: "Petrol" },
  { value: "DIESEL", label: "Diesel" },
  { value: "CNG", label: "CNG" },
  { value: "LPG", label: "LPG" },
  { value: "ELECTRIC", label: "Electric" },
];

const CATEGORY_VALUES = new Set<string>(VEHICLE_CATEGORIES.map((c) => c.value));
const POWERTRAIN_VALUES = new Set<string>(POWERTRAINS.map((p) => p.value));

export function isVehicleCategory(v: unknown): v is VehicleCategory {
  return typeof v === "string" && CATEGORY_VALUES.has(v);
}

export function isPowertrain(v: unknown): v is Powertrain {
  return typeof v === "string" && POWERTRAIN_VALUES.has(v);
}

export function categoryBySlug(slug: string) {
  return VEHICLE_CATEGORIES.find((c) => c.slug === slug.toLowerCase());
}

export function categoryByValue(value: string) {
  return VEHICLE_CATEGORIES.find((c) => c.value === value);
}

export function powertrainLabel(value: string): string {
  return POWERTRAINS.find((p) => p.value === value)?.label ?? value;
}
