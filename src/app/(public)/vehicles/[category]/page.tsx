import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { categoryBySlug } from "@/lib/vehicle-categories";
import { VehicleGrid } from "@/components/vehicles/vehicle-grid";
import { getVehiclesByCategory } from "@/lib/catalog/queries";

export async function generateMetadata(
  props: {
    params: Promise<{ category: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const cat = categoryBySlug(params.category);
  if (!cat) return { title: "Not Found" };
  return { title: `${cat.label} spare parts`, description: `${cat.tagline}. Browse supported ${cat.label.toLowerCase()} and find parts that fit.` };
}

export default async function VehicleCategoryPage(props: { params: Promise<{ category: string }> }) {
  const params = await props.params;
  const cat = categoryBySlug(params.category);
  if (!cat) notFound();

  const vehicles = await getVehiclesByCategory(cat.value);

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <section className="py-14 px-4 md:px-8 border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <Link href="/vehicles" className="text-[var(--muted)] hover:text-[var(--red)] text-xs font-semibold">
            ← All Vehicles
          </Link>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight mt-4">
            {cat.label}<span className="text-[var(--red)]">.</span>
          </h1>
          <p className="text-[var(--muted)] mt-3 max-w-xl">
            {cat.tagline}.{" "}
            {vehicles.length > 0
              ? `${vehicles.length} model${vehicles.length === 1 ? "" : "s"} supported. Select yours to see compatible parts.`
              : "We're adding models and parts for this segment now."}
          </p>
        </div>
      </section>

      <section className="py-16 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          {vehicles.length === 0 ? (
            <div className="max-w-md">
              <p className="text-[var(--ink)] font-semibold">No {cat.label.toLowerCase()} listed yet.</p>
              <p className="text-[var(--text-muted)] text-sm mt-2">
                Dealers and fleet owners can still ask for parts: tell us the model and we&apos;ll source them.
              </p>
              <Link href="/contact" className="inline-block mt-5 text-sm font-semibold text-[var(--red)] hover:underline">
                Request parts →
              </Link>
            </div>
          ) : (
            <VehicleGrid vehicles={JSON.parse(JSON.stringify(vehicles))} categorySlug={cat.slug} />
          )}
        </div>
      </section>
    </div>
  );
}
