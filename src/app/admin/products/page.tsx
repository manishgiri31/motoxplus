import { prisma } from "@/lib/prisma";
import { parsePageParam } from "@/lib/query-limits";
import Link from "next/link";
import { Plus, Truck, FileSpreadsheet, GitMerge, Search } from "lucide-react";
import { ProductsTable } from "@/components/admin/products-table";
import { buildSearchWhere } from "@/lib/product-search";

const SORT_OPTIONS = [
  { value: "newest",   label: "Newest First",      orderBy: [{ createdAt: "desc" as const }] },
  { value: "type_asc", label: "Part Type & Brand", orderBy: [{ category: { sortOrder: "asc" as const } }, { category: { name: "asc" as const } }, { brand: "asc" as const }, { name: "asc" as const }] },
  { value: "brand_asc",label: "Brand A→Z",         orderBy: [{ brand: "asc" as const }, { category: { name: "asc" as const } }, { name: "asc" as const }] },
  { value: "part_asc", label: "Part No. A→Z",      orderBy: [{ partNumber: "asc"  as const }] },
  { value: "part_desc",label: "Part No. Z→A",      orderBy: [{ partNumber: "desc" as const }] },
  { value: "sku_asc",  label: "SKU A→Z",           orderBy: [{ sku: "asc"  as const }] },
  { value: "sku_desc", label: "SKU Z→A",           orderBy: [{ sku: "desc" as const }] },
];

export default async function AdminProductsPage(
  props: {
    searchParams: Promise<{ page?: string; category?: string; vehicle?: string; vendor?: string; search?: string; sort?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const page = parsePageParam(searchParams.page);
  const pageSize = 20;
  const search = searchParams.search?.trim();
  const sortKey = searchParams.sort || "newest";
  const sortOption = SORT_OPTIONS.find(s => s.value === sortKey) ?? SORT_OPTIONS[0];

  const searchWhere = search ? await buildSearchWhere(search, false) : {};

  const where: Record<string, unknown> = { ...searchWhere };
  if (searchParams.category) where.categoryId = searchParams.category;
  if (searchParams.vehicle) {
    where.compatibilities = { some: { vehicleId: searchParams.vehicle, isActive: true } };
  }
  if (searchParams.vendor === "pending") { where.vendorId = { not: null }; where.isActive = false; }
  else if (searchParams.vendor === "all") { where.vendorId = { not: null }; }

  const adminHref = (overrides: Record<string, string | number | null | undefined>) => {
    const state: Record<string, string | undefined> = {
      category: searchParams.category,
      vehicle: searchParams.vehicle,
      vendor: searchParams.vendor,
      search,
      sort: sortKey !== "newest" ? sortKey : undefined,
    };
    for (const [k, v] of Object.entries(overrides)) {
      state[k] = v == null || v === "" ? undefined : String(v);
    }
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) {
      if (v) sp.set(k, v);
    }
    const qs = sp.toString();
    return qs ? `/admin/products?${qs}` : "/admin/products";
  };

  const [products, categories, vehicles, total, pendingVendorCount] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: true,
        productImages: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        vendor: { select: { companyName: true } },
      },
      orderBy: sortOption.orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.category.findMany({
      where: { products: { some: {} } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.vehicle.findMany({
      where: { isActive: true, compatibilities: { some: { isActive: true } } },
      select: {
        id: true,
        name: true,
        manufacturer: { select: { name: true } },
        _count: { select: { compatibilities: { where: { isActive: true } } } },
      },
      orderBy: [{ manufacturer: { sortOrder: "asc" } }, { name: "asc" }],
    }),
    prisma.product.count({ where }),
    prisma.product.count({ where: { vendorId: { not: null }, isActive: false } }),
  ]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">Products</h1>
          <p className="text-[var(--text-muted)] mt-1">{total} products{search && ` matching "${search}"`}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {pendingVendorCount > 0 && (
            <Link
              href="/admin/products?vendor=pending"
              className="flex items-center gap-2 glass border border-yellow-900/40 text-yellow-400 font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-yellow-600/60"
            >
              <Truck size={14} />
              {pendingVendorCount} Vendor Pending
            </Link>
          )}
          <Link
            href="/admin/products/consolidate"
            className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-purple-600/50 hover:text-purple-400"
          >
            <GitMerge size={14} />
            Consolidate
          </Link>
          <Link
            href="/admin/products/import"
            className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-red-900/40"
          >
            <FileSpreadsheet size={14} />
            Bulk Import
          </Link>
          <Link
            href="/admin/products/new"
            className="flex items-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-normal px-4 py-2.5 rounded-pill transition-colors text-sm"
          >
            <Plus size={16} />
            Add Product
          </Link>
        </div>
      </div>

      {/* Search bar */}
      <form method="GET" action="/admin/products" className="mb-5">
        {searchParams.category && <input type="hidden" name="category" value={searchParams.category} />}
        {searchParams.vehicle && <input type="hidden" name="vehicle" value={searchParams.vehicle} />}
        {searchParams.vendor && <input type="hidden" name="vendor" value={searchParams.vendor} />}
        {sortKey !== "newest" && <input type="hidden" name="sort" value={sortKey} />}
        <div className="relative max-w-md">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            name="search"
            defaultValue={search}
            placeholder="Search by name, part number, SKU, brand, vehicle..."
            className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] placeholder:text-[var(--text-muted)]"
            autoComplete="off"
          />
          {search && (
            <Link
              href="/admin/products"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-red-400 text-xs"
            >
              ✕
            </Link>
          )}
        </div>
      </form>

      {/* Vendor filter tabs */}
      <div className="flex gap-2 mb-4">
        <Link href={adminHref({ vendor: null, page: null })} className={`px-3 py-1.5 rounded-pill text-xs font-normal uppercase transition-colors ${!searchParams.vendor ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)]"}`}>All</Link>
        <Link href={adminHref({ vendor: "all", page: null })} className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors ${searchParams.vendor === "all" ? "bg-amber-600 text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)]"}`}>Vendor Products</Link>
        <Link href={adminHref({ vendor: "pending", page: null })} className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors ${searchParams.vendor === "pending" ? "bg-yellow-600 text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)]"}`}>
          Pending Review {pendingVendorCount > 0 && <span className="ml-1 bg-yellow-500 text-black rounded-full px-1.5 text-12">{pendingVendorCount}</span>}
        </Link>
      </div>

      {/* Category (Part Type) filter */}
      <div className="flex flex-wrap gap-2 mb-4">
        <Link
          href={adminHref({ category: null, page: null })}
          className={`px-3 py-2 rounded-pill text-xs font-semibold uppercase transition-colors ${!searchParams.category ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50"}`}
        >
          All Types
        </Link>
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={adminHref({ category: cat.id, page: null })}
            className={`px-3 py-2 rounded-pill text-xs font-semibold uppercase transition-colors ${searchParams.category === cat.id ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50"}`}
          >
            {cat.name}
          </Link>
        ))}
      </div>

      {/* Vehicle Model filter */}
      {vehicles.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="text-[var(--text-muted)] text-xs font-semibold shrink-0">Model:</span>
          <Link
            href={adminHref({ vehicle: null, page: null })}
            className={`shrink-0 px-3 py-1.5 rounded-pill text-xs font-semibold transition-colors ${!searchParams.vehicle ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50"}`}
          >
            All Models
          </Link>
          {vehicles.map((v) => (
            <Link
              key={v.id}
              href={adminHref({ vehicle: searchParams.vehicle === v.id ? null : v.id, page: null })}
              className={`shrink-0 px-3 py-1.5 rounded-pill text-xs font-semibold transition-colors ${searchParams.vehicle === v.id ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50"}`}
            >
              {v.manufacturer.name} {v.name} ({v._count.compatibilities})
            </Link>
          ))}
        </div>
      )}

      {/* Sort selector */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <span className="text-[var(--text-muted)] text-xs font-semibold">Sort:</span>
        {SORT_OPTIONS.map((opt) => (
          <Link
            key={opt.value}
            href={adminHref({ sort: opt.value === "newest" ? null : opt.value, page: null })}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${sortKey === opt.value ? "bg-zinc-700 text-white border border-zinc-500" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-zinc-500"}`}
          >
            {opt.label}
          </Link>
        ))}
      </div>

      <ProductsTable products={products as any} search={search} />

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-8">
          {page > 1 && (
            <Link
              href={adminHref({ page: page - 1 })}
              className="w-10 h-10 flex items-center justify-center rounded-xl glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50 hover:text-white transition-colors"
            >
              ‹
            </Link>
          )}
          {(() => {
            const delta = 3;
            const start = Math.max(1, Math.min(page - delta, totalPages - delta * 2));
            const end = Math.min(totalPages, start + delta * 2);
            return Array.from({ length: end - start + 1 }, (_, i) => start + i).map((p) => (
              <Link
                key={p}
                href={adminHref({ page: p })}
                className={`w-10 h-10 flex items-center justify-center rounded-xl text-sm font-bold transition-colors ${p === page ? "bg-[var(--accent)] text-white" : "glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50 hover:text-white"}`}
              >
                {p}
              </Link>
            ));
          })()}
          {page < totalPages && (
            <Link
              href={adminHref({ page: page + 1 })}
              className="w-10 h-10 flex items-center justify-center rounded-xl glass border border-[var(--border-color)] text-[var(--text-muted)] hover:border-red-600/50 hover:text-white transition-colors"
            >
              ›
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
