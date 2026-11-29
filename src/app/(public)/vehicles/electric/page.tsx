import type { Metadata } from "next";
import Link from "next/link";
import { VehicleGrid } from "@/components/vehicles/vehicle-grid";
import type { VehicleCardData } from "@/components/vehicles/vehicle-card";
import { getVehiclesByPowertrain } from "@/lib/catalog/queries";
import { VEHICLE_CATEGORIES, categoryByValue } from "@/lib/vehicle-categories";

export const metadata: Metadata = {
  title: "Electric vehicle spare parts",
  description: "Parts for electric scooters, motorcycles, e-rickshaws, electric loaders and other EVs. Choose your model to see what fits.",
};

/**
 * Electric is a powertrain, not a segment: this page lists every active electric vehicle across all segments.
 * Each card links to the vehicle's own segment page (/vehicles/<segment>/<slug>).
 */
export default async function ElectricVehiclesPage() {
  const vehicles = await getVehiclesByPowertrain("ELECTRIC");
  const order = new Map(VEHICLE_CATEGORIES.map((c, i) => [c.value, i]));
  const cards: VehicleCardData[] = vehicles
    .slice()
    .sort((a, b) => (order.get(a.category) ?? 0) - (order.get(b.category) ?? 0))
    .map((v) => {
      const seg = categoryByValue(v.category)!;
      return {
        slug: v.slug,
        name: v.name,
        engineCc: v.engineCc,
        yearFrom: v.yearFrom,
        yearTo: v.yearTo,
        heroImage: v.heroImage,
        manufacturer: v.manufacturer,
        powertrain: v.powertrain,
        segment: { slug: seg.slug, label: seg.label },
      };
    });

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      <section className="py-14 px-4 md:px-8 border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <Link href="/vehicles" className="text-[var(--muted)] hover:text-[var(--red)] text-xs font-semibold">
            ← All Vehicles
          </Link>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-bold text-[var(--ink)] tracking-tight mt-4">
            Electric<span className="text-[var(--red)]">.</span>
          </h1>
          <p className="text-[var(--muted)] mt-3 max-w-xl">
            EV scooters, motorcycles, e-rickshaws and electric loaders.{" "}
            {cards.length > 0
              ? `${cards.length} model${cards.length === 1 ? "" : "s"} supported. Select yours to see compatible parts.`
              : "We're adding models and parts now."}
          </p>
        </div>
      </section>

      <section className="py-16 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          {cards.length === 0 ? (
            <div className="max-w-md">
              <p className="text-[var(--ink)] font-semibold">No electric vehicles listed yet.</p>
              <p className="text-[var(--text-muted)] text-sm mt-2">
                Need batteries, controllers, motors or chargers? Tell us the model and we&apos;ll source them.
              </p>
              <Link href="/contact" className="inline-block mt-5 text-sm font-semibold text-[var(--red)] hover:underline">
                Request parts →
              </Link>
            </div>
          ) : (
            <VehicleGrid vehicles={cards} />
          )}
        </div>
      </section>
    </div>
  );
}
