/**
 * Vehicle segments a supplier makes parts for. Values mirror the Prisma `VehicleSegment` enum (Flyway V8): every
 * catalogue segment, in catalogue order, plus two the catalogue does not list. Kept free of runtime imports so the
 * same list can be used by client components and the Java mirror (SuppliedCategoriesService.SEGMENTS).
 */
export const VEHICLE_SEGMENTS = [
  { value: "MOTORCYCLE", label: "Motorcycles" },
  { value: "SCOOTER", label: "Scooters" },
  { value: "THREE_WHEELER_PASSENGER", label: "Passenger three-wheelers" },
  { value: "THREE_WHEELER_CARGO", label: "Cargo three-wheelers" },
  { value: "SMALL_COMMERCIAL", label: "Small commercial vehicles" },
  { value: "LIGHT_TRUCK", label: "Light trucks" },
  { value: "HEAVY_TRUCK", label: "Trucks" },
  { value: "BUS", label: "Buses" },
  { value: "PASSENGER_CAR", label: "Passenger cars" },
  { value: "OTHER", label: "Other vehicles" },
] as const;

export type VehicleSegmentValue = (typeof VEHICLE_SEGMENTS)[number]["value"];

export const VEHICLE_SEGMENT_VALUES = VEHICLE_SEGMENTS.map((s) => s.value) as [VehicleSegmentValue, ...VehicleSegmentValue[]];

export function vehicleSegmentLabel(value: string): string {
  return VEHICLE_SEGMENTS.find((s) => s.value === value)?.label ?? value;
}
