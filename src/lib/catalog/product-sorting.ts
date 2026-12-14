import type { Prisma } from "@prisma/client";

export type ProductSortKey = "popular" | "brand_asc" | "category_asc" | "price_asc" | "price_desc";

export const PRODUCT_SORT_OPTIONS: readonly { value: ProductSortKey; label: string }[] = [
  { value: "popular", label: "Popular" },
  { value: "brand_asc", label: "Brand A–Z" },
  { value: "category_asc", label: "Part Category" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
] as const;

const VALID_SORTS = new Set<string>(PRODUCT_SORT_OPTIONS.map((o) => o.value));

export function parseProductSort(value: unknown): ProductSortKey {
  if (typeof value !== "string") return "popular";
  const normalized = value.trim().toLowerCase();
  return VALID_SORTS.has(normalized) ? (normalized as ProductSortKey) : "popular";
}

export function buildProductOrderBy(sort: ProductSortKey): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case "brand_asc":
      return [{ brand: "asc" }, { category: { name: "asc" } }, { name: "asc" }];
    case "category_asc":
      return [{ category: { name: "asc" } }, { brand: "asc" }, { name: "asc" }];
    case "price_asc":
      return [{ price: "asc" }, { name: "asc" }];
    case "price_desc":
      return [{ price: "desc" }, { name: "asc" }];
    case "popular":
    default:
      return [{ source: "asc" }, { stockStatus: "asc" }, { createdAt: "desc" }];
  }
}
