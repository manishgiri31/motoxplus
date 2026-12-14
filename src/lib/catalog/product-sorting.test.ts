import { describe, expect, it } from "vitest";
import { buildProductOrderBy, parseProductSort } from "./product-sorting";

describe("parseProductSort", () => {
  it("accepts all supported sort keys and falls back to popular", () => {
    expect(parseProductSort("brand_asc")).toBe("brand_asc");
    expect(parseProductSort("category_asc")).toBe("category_asc");
    expect(parseProductSort("price_asc")).toBe("price_asc");
    expect(parseProductSort("price_desc")).toBe("price_desc");
    expect(parseProductSort("popular")).toBe("popular");
    expect(parseProductSort(undefined)).toBe("popular");
    expect(parseProductSort("invalid_key")).toBe("popular");
  });
});

describe("buildProductOrderBy", () => {
  it("sorts by brand A-Z, then category A-Z, then name A-Z for brand_asc", () => {
    expect(buildProductOrderBy("brand_asc")).toEqual([
      { brand: "asc" },
      { category: { name: "asc" } },
      { name: "asc" },
    ]);
  });

  it("sorts by category A-Z, then brand A-Z, then name A-Z for category_asc", () => {
    expect(buildProductOrderBy("category_asc")).toEqual([
      { category: { name: "asc" } },
      { brand: "asc" },
      { name: "asc" },
    ]);
  });

  it("supports price_asc, price_desc, and default popular ordering", () => {
    expect(buildProductOrderBy("price_asc")).toEqual([
      { price: "asc" },
      { name: "asc" },
    ]);
    expect(buildProductOrderBy("price_desc")).toEqual([
      { price: "desc" },
      { name: "asc" },
    ]);
    expect(buildProductOrderBy("popular")).toEqual([
      { source: "asc" },
      { stockStatus: "asc" },
      { createdAt: "desc" },
    ]);
  });
});
