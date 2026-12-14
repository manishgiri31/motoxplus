import { describe, expect, it } from "vitest";
import {
  STOREFRONT_SEGMENTS,
  buildSegmentVehicleWhere,
  parseStorefrontSegment,
  vehicleMatchesSegment,
  vehicleSegmentKey,
} from "./storefront-segments";

describe("storefront-segments", () => {
  it("parses all 4 segment slugs and aliases", () => {
    expect(parseStorefrontSegment("two-wheeler")).toBe("two-wheeler");
    expect(parseStorefrontSegment("four-wheeler")).toBe("four-wheeler");
    expect(parseStorefrontSegment("commercial")).toBe("commercial");
    expect(parseStorefrontSegment("e-vehicle")).toBe("e-vehicle");
    expect(parseStorefrontSegment("electric")).toBe("e-vehicle");
    expect(parseStorefrontSegment("all")).toBeNull();
    expect(parseStorefrontSegment("")).toBeNull();
    expect(parseStorefrontSegment("invalid")).toBeNull();
  });

  it("assigns every vehicle into exactly one mutually exclusive segment", () => {
    const twoWheeler = { category: "MOTORCYCLE", powertrain: "PETROL", searchAliases: ["Splendor"] };
    const fourWheeler = { category: "SMALL_COMMERCIAL", powertrain: "PETROL", searchAliases: ["four-wheeler", "Swift"] };
    const commercial = { category: "HEAVY_TRUCK", powertrain: "DIESEL", searchAliases: ["Prima"] };
    const evScooter = { category: "SCOOTER", powertrain: "ELECTRIC", searchAliases: ["Ather 450X"] };

    expect(vehicleSegmentKey(twoWheeler)).toBe("two-wheeler");
    expect(vehicleSegmentKey(fourWheeler)).toBe("four-wheeler");
    expect(vehicleSegmentKey(commercial)).toBe("commercial");
    expect(vehicleSegmentKey(evScooter)).toBe("e-vehicle");

    for (const seg of STOREFRONT_SEGMENTS) {
      expect(vehicleMatchesSegment(twoWheeler, seg.key)).toBe(seg.key === "two-wheeler");
      expect(vehicleMatchesSegment(fourWheeler, seg.key)).toBe(seg.key === "four-wheeler");
      expect(vehicleMatchesSegment(commercial, seg.key)).toBe(seg.key === "commercial");
      expect(vehicleMatchesSegment(evScooter, seg.key)).toBe(seg.key === "e-vehicle");
    }
  });

  it("builds Prisma where clauses using only valid VehicleCategory enum values", () => {
    expect(buildSegmentVehicleWhere("two-wheeler")).toMatchObject({
      isActive: true,
      category: { in: ["MOTORCYCLE", "SCOOTER"] },
      powertrain: { not: "ELECTRIC" },
    });
    expect(buildSegmentVehicleWhere("e-vehicle")).toEqual({
      isActive: true,
      powertrain: "ELECTRIC",
    });
    expect(buildSegmentVehicleWhere("commercial")).toMatchObject({
      isActive: true,
      powertrain: { not: "ELECTRIC" },
    });
    expect(buildSegmentVehicleWhere("four-wheeler")).toMatchObject({
      isActive: true,
      powertrain: { not: "ELECTRIC" },
    });
  });
});
