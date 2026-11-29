import Link from "next/link";
import Image from "next/image";
import { Plus, Bike, Factory, LayoutGrid, ScanSearch, Image as ImageIcon } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { VEHICLE_GROUPS, categoryByValue, isVehicleCategory, powertrainLabel } from "@/lib/vehicle-categories";

export default async function AdminVehiclesPage(
  props: {
    searchParams: Promise<{ search?: string; category?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const search = searchParams.search?.trim();
  const category = isVehicleCategory(searchParams.category) ? searchParams.category : undefined;

  const vehicles = await prisma.vehicle.findMany({
    where: {
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
      ...(category ? { category } : {}),
    },
    include: {
      manufacturer: { select: { name: true, logo: true } },
      _count: { select: { generations: true, variants: true, compatibilities: true } },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div>
      <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">Vehicle Catalog</h1>
          <p className="text-[var(--text-muted)] mt-1">{vehicles.length} models — the central compatibility engine for every product.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Link href="/admin/vehicles/manufacturers" className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-red-900/40">
            <Factory size={14} /> Manufacturers
          </Link>
          <Link href="/admin/vehicles/sections" className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-red-900/40">
            <LayoutGrid size={14} /> Part Sections
          </Link>
          <Link href="/admin/vehicles/types" className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-red-900/40">
            <ImageIcon size={14} /> Vehicle Types
          </Link>
          <Link href="/admin/vehicles/detection-log" className="flex items-center gap-2 glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl transition-colors text-sm hover:border-red-900/40">
            <ScanSearch size={14} /> Detection Log
          </Link>
          <Link href="/admin/vehicles/new" className="flex items-center gap-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-normal px-4 py-2.5 rounded-pill transition-colors text-sm">
            <Plus size={16} /> Add Vehicle
          </Link>
        </div>
      </div>

      <form method="GET" action="/admin/vehicles" className="mb-6 flex max-w-2xl flex-col gap-3 sm:flex-row">
        <input
          name="search"
          defaultValue={search}
          placeholder="Search vehicle name…"
          aria-label="Search vehicle name"
          className="w-full flex-1 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] placeholder:text-[var(--text-muted)]"
        />
        <select
          name="category"
          defaultValue={category ?? ""}
          aria-label="Filter by segment"
          className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] sm:w-60"
        >
          <option value="">All segments</option>
          {VEHICLE_GROUPS.map((g) => (
            <optgroup key={g.key} label={g.label}>
              {g.categories.map((c) => (
                <option key={c} value={c}>{categoryByValue(c)?.label ?? c}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="submit" className="glass border border-[var(--border-color)] text-[var(--text-secondary)] font-bold px-4 py-2.5 rounded-xl text-sm hover:border-red-900/40">
          Filter
        </button>
      </form>

      <div className="glass border border-[var(--border-color)] rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--border-color)]">
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)]">Vehicle</th>
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)] hidden md:table-cell">Segment</th>
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)] hidden lg:table-cell">Generations</th>
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)] hidden lg:table-cell">Variants</th>
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)] hidden sm:table-cell">Fitments</th>
              <th className="px-4 py-3 text-left text-xs text-[var(--text-muted)]">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {vehicles.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-16 text-center text-[var(--text-muted)]">
                  No vehicles found{search && ` matching "${search}"`}
                </td>
              </tr>
            ) : (
              vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-white/2 transition-colors">
                  <td className="px-4 py-4">
                    <Link href={`/admin/vehicles/${v.id}/edit`} className="flex items-center gap-3 group">
                      <div className="relative w-10 h-10 bg-zinc-900 rounded-xl flex-shrink-0 overflow-hidden flex items-center justify-center">
                        {v.heroImage ? (
                          <Image src={v.heroImage} alt={v.name} fill className="object-cover" sizes="40px" unoptimized />
                        ) : (
                          <Bike size={16} className="text-gray-600" />
                        )}
                      </div>
                      <div>
                        <div className="text-[var(--text-primary)] font-bold text-sm group-hover:text-red-500 transition-colors">{v.name}</div>
                        <div className="text-[var(--text-muted)] text-xs">{v.manufacturer.name}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-4 py-4 hidden md:table-cell">
                    <span className="text-[var(--text-muted)] text-xs">
                      {categoryByValue(v.category)?.label ?? v.category}
                      {v.powertrain !== "PETROL" && <> · {powertrainLabel(v.powertrain)}</>}
                    </span>
                  </td>
                  <td className="px-4 py-4 hidden lg:table-cell">
                    <span className="text-[var(--text-muted)] text-xs">{v._count.generations}</span>
                  </td>
                  <td className="px-4 py-4 hidden lg:table-cell">
                    <span className="text-[var(--text-muted)] text-xs">{v._count.variants}</span>
                  </td>
                  <td className="px-4 py-4 hidden sm:table-cell">
                    <span className="text-[var(--text-muted)] text-xs">{v._count.compatibilities}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`text-xs font-semibold uppercase px-2 py-1 rounded-xl ${v.isActive ? "bg-green-900/20 text-green-400" : "bg-red-900/20 text-red-400"}`}>
                      {v.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
