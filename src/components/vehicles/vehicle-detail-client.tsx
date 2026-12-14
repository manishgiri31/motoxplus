"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, Lock, CheckCircle2, AlertTriangle, HelpCircle, ChevronRight, X, Expand,
  Star, ChevronDown, MessageCircle, Phone, PackageSearch, Wrench, Search, Layers,
} from "lucide-react";
import { VariantSelector } from "@/components/vehicles/variant-selector";
import { SectionNav } from "@/components/vehicles/section-nav";
import { PartsDiagram } from "@/components/vehicles/parts-diagram";
import { Spin360Viewer } from "@/components/vehicles/spin-360-viewer";
import { VehicleImage } from "@/components/vehicles/vehicle-image";
import { PartThumbnail, groupProductsBy, resolveProductThumb } from "@/components/catalog/visual-cards";
import { categoryBySlug } from "@/lib/vehicle-categories";
import { Button } from "@/components/ui/button";

interface OemColorData {
  id: string;
  name: string;
  paintCode: string | null;
  colorCode: string | null;
  finish: string | null;
}

interface VehicleColorData {
  id: string;
  name: string;
  hex: string;
  image: string | null;
  oemColor: OemColorData | null;
}

interface VehicleGalleryImage {
  id: string;
  imageUrl: string;
}

interface VariantData {
  id: string;
  slug: string;
  name: string;
  generationId: string | null;
  emissionStandard: string | null;
  brakeType: string | null;
  startType: string | null;
  yearFrom: number | null;
  yearTo: number | null;
}

interface GenerationData {
  id: string;
  name: string;
  yearFrom: number;
  yearTo: number | null;
  variants: VariantData[];
}

interface DiagramHotspotData {
  id: string;
  x: number;
  y: number;
  label: string;
  calloutNumber: number | null;
  productId: string | null;
}

interface DiagramData {
  id: string;
  name: string;
  imageUrl: string;
  hotspots: DiagramHotspotData[];
}

interface SpinData {
  id: string;
  variantId: string | null;
  colorId: string | null;
  frameUrls: string[];
}

interface SectionData {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
}

interface VehicleData {
  id: string;
  name: string;
  slug: string;
  engineCc: number | null;
  launchYear: number | null;
  yearFrom: number | null;
  yearTo: number | null;
  heroImage: string | null;
  power: string | null;
  torque: string | null;
  mileage: string | null;
  weight: string | null;
  fuelTank: string | null;
  manufacturer: { name: string; logo: string | null };
  colors: VehicleColorData[];
  gallery: VehicleGalleryImage[];
  generations: GenerationData[];
  variants: VariantData[];
  diagrams: DiagramData[];
  spins: SpinData[];
}

interface FitmentData {
  confidence: "VERIFIED" | "LIKELY" | "UNVERIFIED" | "INCOMPATIBLE";
  confidenceScore: number | null;
  sectionId: string | null;
  fitmentNote: string | null;
}

interface CompatibleProduct {
  id: string;
  slug: string;
  name: string;
  brand?: string | null;
  partNumber: string;
  price: number;
  mrp: number | null;
  moq: number;
  images: string[];
  productImages?: { imageUrl: string; isPrimary: boolean }[];
  variants?: { imageUrl?: string | null; images?: { imageUrl?: string | null }[] }[];
  category: { name: string; slug?: string };
  fitment?: FitmentData;
}

interface SelectionState {
  generationId: string | null;
  variantSlug: string | null;
  year: number | null;
  sectionSlug: string | null;
}

interface ReviewData {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
  user: { name: string | null };
}

interface LinkedProductData {
  id: string;
  slug: string;
  name: string;
  partNumber: string;
  price: number;
  mrp?: number | null;
  stockStatus: "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";
  category: { name: string };
  productImages: { imageUrl: string }[];
}

interface AccessoryData {
  id: string;
  product: LinkedProductData;
}

interface RecommendationData {
  id: string;
  product: LinkedProductData;
}

interface FAQData {
  id: string;
  question: string;
  answer: string;
}

interface RelatedVehicleData {
  id: string;
  name: string;
  slug: string;
  category: string;
  heroImage: string | null;
  engineCc: number | null;
  manufacturer: { name: string; logo: string | null };
}

const CONFIDENCE_BADGE: Record<
  FitmentData["confidence"],
  { label: string; className: string; Icon: typeof CheckCircle2 }
> = {
  VERIFIED: { label: "Verified Fit", className: "bg-[var(--sig-ok-bg)] border-[var(--sig-ok-bd)] text-[var(--sig-ok-fg)]", Icon: CheckCircle2 },
  LIKELY: { label: "Likely Fit", className: "bg-[var(--sig-warn-bg)] border-[var(--sig-warn-bd)] text-[var(--sig-warn-fg)]", Icon: AlertTriangle },
  UNVERIFIED: { label: "Unverified", className: "bg-[var(--sig-neutral-bg)] border-[var(--sig-neutral-bd)] text-[var(--sig-neutral-fg)]", Icon: HelpCircle },
  INCOMPATIBLE: { label: "Not Compatible", className: "bg-[var(--sig-danger-bg)] border-[var(--sig-danger-bd)] text-[var(--sig-danger-fg)]", Icon: AlertTriangle },
};

export function VehicleDetailClient({
  vehicle,
  categorySlug,
  sections,
  compatibleProducts,
  compatibleCount,
  reviews,
  accessories,
  recommendations,
  faqs,
  relatedVehicles,
  selection,
}: {
  vehicle: VehicleData;
  categorySlug: string;
  sections: SectionData[];
  compatibleProducts: CompatibleProduct[];
  compatibleCount: number;
  reviews: ReviewData[];
  accessories: AccessoryData[];
  recommendations: RecommendationData[];
  faqs: FAQData[];
  relatedVehicles: RelatedVehicleData[];
  selection: SelectionState;
}) {
  const { data: session } = useSession();
  const isDealer = session?.user?.role === "DEALER";
  // B2C-EXPANSION-PLAN.md Phase 2: a logged-in retail customer sees MRP
  // (GST-inclusive) here too, not the wholesale Dealer Price.
  const isCustomer = session?.user?.role === "CUSTOMER";
  const [selectedColorId, setSelectedColorId] = useState<string | null>(vehicle.colors[0]?.id ?? null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [partQuery, setPartQuery] = useState("");
  const [selectedCategoryName, setSelectedCategoryName] = useState<string | null>(null);
  const [groupByCategory, setGroupByCategory] = useState(true);
  const categoryLabel = categoryBySlug(categorySlug)?.label ?? categorySlug;
  const touchStartX = useRef<number | null>(null);

  const partCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of compatibleProducts) {
      const cname = p.category?.name || "Other Parts";
      counts.set(cname, (counts.get(cname) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [compatibleProducts]);

  const filteredCompatibleProducts = useMemo(() => {
    const q = partQuery.trim().toLowerCase();
    return compatibleProducts.filter((p) => {
      if (selectedCategoryName && (p.category?.name || "Other Parts") !== selectedCategoryName) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.partNumber.toLowerCase().includes(q) ||
        (p.brand ?? "").toLowerCase().includes(q) ||
        (p.category?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [compatibleProducts, selectedCategoryName, partQuery]);

  const partGroups = useMemo(
    () => groupProductsBy(filteredCompatibleProducts, groupByCategory ? "category" : "none"),
    [filteredCompatibleProducts, groupByCategory]
  );

  const galleryLength = vehicle.gallery.length;
  const showNextImage = () => setLightboxIndex((i) => (i === null ? null : (i + 1) % galleryLength));
  const showPrevImage = () => setLightboxIndex((i) => (i === null ? null : (i - 1 + galleryLength) % galleryLength));

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") showNextImage();
      else if (e.key === "ArrowLeft") showPrevImage();
      else if (e.key === "Escape") setLightboxIndex(null);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxIndex, galleryLength]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 50) {
      if (delta < 0) showNextImage();
      else showPrevImage();
    }
    touchStartX.current = null;
  };

  const selectedColor = vehicle.colors.find((c) => c.id === selectedColorId) ?? null;
  const heroSrc = selectedColor?.image || vehicle.heroImage;

  const allVariants = useMemo(
    () => [...vehicle.generations.flatMap((g) => g.variants), ...vehicle.variants],
    [vehicle.generations, vehicle.variants]
  );
  const selectedVariant = selection.variantSlug
    ? allVariants.find((v) => v.slug === selection.variantSlug) ?? null
    : null;

  const activeSpin = useMemo(() => {
    const candidates = vehicle.spins.filter(
      (s) =>
        (!s.variantId || s.variantId === selectedVariant?.id) &&
        (!s.colorId || s.colorId === selectedColorId)
    );
    return candidates.sort((a, b) => (b.colorId ? 1 : 0) - (a.colorId ? 1 : 0))[0] ?? null;
  }, [vehicle.spins, selectedVariant, selectedColorId]);

  const specs = useMemo(
    () =>
      [
        { label: "Engine", value: vehicle.engineCc ? `${vehicle.engineCc}cc` : null },
        { label: "Power", value: vehicle.power },
        { label: "Torque", value: vehicle.torque },
        { label: "Mileage", value: vehicle.mileage },
        { label: "Weight", value: vehicle.weight },
        { label: "Fuel Tank", value: vehicle.fuelTank },
        { label: "Launch Year", value: vehicle.launchYear ? String(vehicle.launchYear) : null },
        {
          label: "Compatible Years",
          value: vehicle.yearFrom ? `${vehicle.yearFrom}–${vehicle.yearTo ?? "present"}` : null,
        },
      ].filter((s) => s.value),
    [vehicle]
  );

  return (
    <div className="min-h-screen bg-[var(--paper)]">
      {/* Hero */}
      <section className="relative border-b border-[var(--line)]">
        <div className="relative h-[46vh] min-h-[320px] bg-[var(--card)] flex items-center justify-center overflow-hidden">
          <VehicleImage src={heroSrc} alt={vehicle.name} priority logId={vehicle.slug} className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--paper)] via-transparent to-transparent" />
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 -mt-16 relative z-10 pb-8">
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs font-semibold mb-4">
            <Link href="/" className="text-[var(--muted)] hover:text-[var(--red)] transition-colors">
              Home
            </Link>
            <ChevronRight size={12} className="text-[var(--muted)]/50 flex-shrink-0" />
            <Link href="/vehicles" className="text-[var(--muted)] hover:text-[var(--red)] transition-colors">
              Vehicles
            </Link>
            <ChevronRight size={12} className="text-[var(--muted)]/50 flex-shrink-0" />
            <Link href={`/vehicles/${categorySlug}`} className="text-[var(--muted)] hover:text-[var(--red)] transition-colors">
              {categoryLabel}
            </Link>
            <ChevronRight size={12} className="text-[var(--muted)]/50 flex-shrink-0" />
            <span className="text-[var(--red)]">{vehicle.name}</span>
          </nav>
          <div className="flex items-center gap-3 mb-2">
            {vehicle.manufacturer.logo && (
              <Image
                src={vehicle.manufacturer.logo}
                alt={vehicle.manufacturer.name}
                width={64}
                height={24}
                className="object-contain h-6 w-auto bg-white/90 border border-[var(--line)] px-1.5 py-1"
                unoptimized
              />
            )}
            <span className="text-[var(--muted)] text-xs font-semibold">
              {vehicle.manufacturer.name}
            </span>
          </div>
          <h1 className="font-display text-[clamp(36px,5.5vw,56px)] leading-[1.08] font-bold text-[var(--ink)] tracking-tight">
            {vehicle.name}
          </h1>
        </div>
      </section>

      {/* Generation / Variant / Year selector */}
      {(vehicle.generations.length > 0 || vehicle.variants.length > 0) && (
        <section className="py-8 px-4 md:px-8 border-b border-[var(--line)]">
          <div className="max-w-7xl mx-auto">
            <VariantSelector
              generations={vehicle.generations}
              ungroupedVariants={vehicle.variants}
              selectedGenerationId={selection.generationId}
              selectedVariantSlug={selection.variantSlug}
              selectedYear={selection.year}
            />
          </div>
        </section>
      )}

      {/* Specs */}
      {specs.length > 0 && (
        <section className="py-12 px-4 md:px-8 border-b border-[var(--line)]">
          <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4">
            {specs.map((s) => (
              <div key={s.label} className="bg-[var(--card)] p-4">
                <div className="text-[var(--muted)] text-12 mb-1">{s.label}</div>
                <div className="tnum text-[var(--ink)] font-bold text-lg">{s.value}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Colors: hidden until the vehicle has some, rather than a "coming soon" placeholder */}
      {vehicle.colors.length > 0 && (
      <section className="py-12 px-4 md:px-8 border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-5">Available Colors</h2>
            <div className="flex flex-wrap gap-4">
              {vehicle.colors.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedColorId(c.id)}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span
                    className={`w-12 h-12 rounded-full border-2 transition-colors ${
                      selectedColorId === c.id ? "border-[var(--red)]" : "border-[var(--line)]"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                  <span
                    className={`text-xs font-semibold ${
                      selectedColorId === c.id ? "text-[var(--red)]" : "text-[var(--muted)]"
                    }`}
                  >
                    {c.name}
                  </span>
                  {c.oemColor?.paintCode && (
                    <span className="text-12 text-[var(--muted)] font-mono">{c.oemColor.paintCode}</span>
                  )}
                </button>
              ))}
            </div>
        </div>
      </section>
      )}

      {/* Gallery: hidden until there are images */}
      {vehicle.gallery.length > 0 && (
      <section className="py-12 px-4 md:px-8 border-b border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-5">Gallery</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {vehicle.gallery.map((g, i) => (
                <button
                  key={g.id}
                  onClick={() => setLightboxIndex(i)}
                  className="group relative h-40 overflow-hidden bg-[var(--card)]"
                >
                  <Image
                    src={g.imageUrl}
                    alt={`${vehicle.name} — photo ${i + 1}`}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    unoptimized
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors duration-300 flex items-center justify-center">
                    <Expand size={20} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </button>
              ))}
            </div>
        </div>
      </section>
      )}

      {/* Gallery lightbox */}
      <AnimatePresence>
        {lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 md:p-12"
            onClick={() => setLightboxIndex(null)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <button
              onClick={() => setLightboxIndex(null)}
              aria-label="Close gallery"
              className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X size={20} />
            </button>
            {vehicle.gallery.length > 1 && (
              <>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    showPrevImage();
                  }}
                  aria-label="Previous photo"
                  className="hidden md:flex absolute left-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
                >
                  <ChevronRight size={20} className="rotate-180" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    showNextImage();
                  }}
                  aria-label="Next photo"
                  className="hidden md:flex absolute right-5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
            <motion.div
              key={lightboxIndex}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-4xl h-[70vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <Image
                src={vehicle.gallery[lightboxIndex].imageUrl}
                alt={`${vehicle.name} — photo ${lightboxIndex + 1}`}
                fill
                className="object-contain"
                unoptimized
              />
            </motion.div>
            {vehicle.gallery.length > 1 && (
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2">
                {vehicle.gallery.map((_, i) => (
                  <button
                    key={i}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIndex(i);
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      i === lightboxIndex ? "w-6 bg-[var(--red)]" : "w-1.5 bg-white/30 hover:bg-white/50"
                    }`}
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 360° spin viewer. Hidden entirely when the vehicle has no spin set;
          the Gallery section above already covers the "show real photos" case. */}
      {activeSpin && (
        <section className="py-12 px-4 md:px-8 border-b border-[var(--line)]">
          <div className="max-w-7xl mx-auto">
            <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-5">360° View</h2>
            <Spin360Viewer frameUrls={activeSpin.frameUrls} />
          </div>
        </section>
      )}

      {/* Interactive parts diagram */}
      {vehicle.diagrams.length > 0 && (
        <section className="py-12 px-4 md:px-8 border-b border-[var(--line)]">
          <div className="max-w-7xl mx-auto">
            <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-5">Interactive Parts Diagram</h2>
            <PartsDiagram diagrams={vehicle.diagrams} />
          </div>
        </section>
      )}

      {/* Compatible Parts */}
      <section id="compatible-parts" className="py-12 px-4 md:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="sticky top-[72px] md:top-[88px] z-30 -mx-4 md:-mx-8 px-4 md:px-8 py-4 bg-[var(--paper)]/92 backdrop-blur-xl border-b border-[var(--line)] mb-6">
            <div className="flex items-center justify-between mb-3 gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Compatible Parts ({compatibleCount})
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Organized by vehicle section &amp; part type for {vehicle.manufacturer.name} {vehicle.name}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                  <input
                    type="search"
                    value={partQuery}
                    onChange={(e) => setPartQuery(e.target.value)}
                    placeholder="Filter this vehicle's parts…"
                    aria-label="Filter compatible parts"
                    className="h-8 w-52 rounded-sm border border-[var(--line)] bg-white pl-8 pr-3 text-xs text-[var(--ink)] focus:border-[var(--red)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setGroupByCategory((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-bold transition-colors ${
                    groupByCategory
                      ? "border-mx-black bg-mx-black text-white"
                      : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--red)]"
                  }`}
                >
                  <Layers size={13} />
                  {groupByCategory ? "Grouped by Type" : "Group by Type"}
                </button>
                {compatibleCount > 0 && (
                  <Link
                    href={`/products?vehicle=${vehicle.slug}${selection.variantSlug ? `&variant=${selection.variantSlug}` : ""}${selection.sectionSlug ? `&section=${selection.sectionSlug}` : ""}`}
                    className="group flex items-center gap-1.5 text-[var(--red)] hover:text-[var(--red-hover)] font-semibold text-xs transition-colors"
                  >
                    Open all {compatibleCount} in Catalog
                    <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                  </Link>
                )}
              </div>
            </div>

            {sections.length > 0 && (
              <div className="mb-2.5">
                <SectionNav sections={sections} selectedSectionSlug={selection.sectionSlug} />
              </div>
            )}

            {partCategories.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryName(null)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                    !selectedCategoryName
                      ? "border-[var(--red)] bg-[var(--red)] text-white"
                      : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--red)]"
                  }`}
                >
                  All Types ({compatibleProducts.length})
                </button>
                {partCategories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() =>
                      setSelectedCategoryName((prev) => (prev === cat.name ? null : cat.name))
                    }
                    className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                      selectedCategoryName === cat.name
                        ? "border-[var(--red)] bg-[var(--red)] text-white"
                        : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--red)]"
                    }`}
                  >
                    {cat.name} ({cat.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredCompatibleProducts.length === 0 ? (
            <p className="text-[var(--muted)] text-sm">
              {compatibleProducts.length === 0
                ? "No compatible parts found yet for this model."
                : "No parts match the selected category/search filter."}
            </p>
          ) : (
            <div className="space-y-8">
              {partGroups.map((group) => (
                <div key={group.key}>
                  {group.label && (
                    <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-2">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--ink)]">
                        {group.label}
                      </h3>
                      <span className="text-xs font-semibold text-[var(--muted)] tnum">
                        {group.items.length} {group.items.length === 1 ? "part" : "parts"}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                    {group.items.map((p) => {
                      const thumb = resolveProductThumb(p);
                      const badge = p.fitment ? CONFIDENCE_BADGE[p.fitment.confidence] : null;
                      return (
                        <Link
                          key={p.id}
                          href={`/products/${p.slug || p.id}?vehicle=${vehicle.slug}`}
                          className="group bg-[var(--card)] border border-[var(--line)] hover:border-[var(--red)]/50 transition-colors flex flex-col overflow-hidden"
                        >
                          <div className="relative border-b border-[var(--line)] bg-[#F5F5F7]">
                            <PartThumbnail src={thumb} alt={p.name} className="h-40 rounded-none" />
                            <div className="absolute top-2 left-2">
                              <span className="rounded-full bg-mx-black/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                                {p.category.name}
                              </span>
                            </div>
                          </div>
                          <div className="p-3.5 flex flex-1 flex-col">
                            <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                              <span className="font-bold uppercase text-[var(--red)] truncate">
                                {p.brand || "MOTOXPLUS"}
                              </span>
                              <span className="font-mono text-[var(--muted)] truncate">
                                {p.partNumber}
                              </span>
                            </div>
                            <h4 className="text-[var(--ink)] font-bold text-sm mb-2 line-clamp-2 group-hover:text-[var(--red)] transition-colors">
                              {p.name}
                            </h4>
                            {badge && (
                              <div
                                className={`inline-flex w-fit items-center gap-1 mb-2 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badge.className}`}
                              >
                                <badge.Icon size={10} />
                                {badge.label}
                              </div>
                            )}
                            <div className="mt-auto pt-3 border-t border-[var(--line)] flex items-end justify-between">
                              {isCustomer ? (
                                <div>
                                  <div className="text-[var(--muted)] text-12 font-bold mb-0.5">MRP</div>
                                  {p.mrp ? (
                                    <div className="tnum text-[var(--red)] font-black text-base leading-tight">
                                      ₹{p.mrp.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                    </div>
                                  ) : (
                                    <span className="tnum text-[var(--muted)] text-xs">Not available for retail</span>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <div className="text-[var(--muted)] text-12 font-bold mb-0.5">Dealer Price</div>
                                  <div className="tnum text-[var(--red)] font-black text-base leading-tight">
                                    ₹{p.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                  </div>
                                  {p.mrp && p.mrp > p.price && (
                                    <span className="tnum text-[var(--muted)] text-12 line-through">
                                      MRP ₹{p.mrp.toLocaleString("en-IN")}
                                    </span>
                                  )}
                                </div>
                              )}
                              {!isDealer && !isCustomer && (
                                <div className="flex items-center gap-1.5 border border-[var(--red)]/20 rounded-sm px-2 py-1">
                                  <Lock size={9} className="text-[var(--red)]" />
                                  <span className="text-[var(--red)] text-12 font-bold">Login</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recommended consumables */}
      <section className="py-12 px-4 md:px-8 border-t border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-6">Recommended For This Vehicle</h2>
          {recommendations.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-sm p-8 text-center">
              <PackageSearch size={24} className="text-[var(--muted)] mx-auto mb-3" />
              <p className="text-[var(--muted)] text-sm">
                No recommended products have been mapped to this vehicle yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {recommendations.map((r) => (
                <LinkedProductCard key={r.id} product={r.product} isDealer={isDealer} isCustomer={isCustomer} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Compatible accessories */}
      <section className="py-12 px-4 md:px-8 border-t border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-6">Compatible Accessories</h2>
          {accessories.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-sm p-8 text-center">
              <Wrench size={24} className="text-[var(--muted)] mx-auto mb-3" />
              <p className="text-[var(--muted)] text-sm">
                Compatible accessories will appear here once available.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {accessories.map((a) => (
                <LinkedProductCard key={a.id} product={a.product} isDealer={isDealer} isCustomer={isCustomer} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Reviews */}
      <section className="py-12 px-4 md:px-8 border-t border-[var(--line)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-6">Customer Reviews</h2>
          {reviews.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--line)] rounded-sm p-10 text-center">
              <Star size={24} className="text-[var(--muted)] mx-auto mb-3" />
              <p className="text-[var(--ink)] font-semibold mb-1">No customer reviews yet</p>
              <p className="text-[var(--muted)] text-sm">Be the first to share your experience.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((r) => (
                <div key={r.id} className="bg-[var(--card)] p-6">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} size={13} className={i < r.rating ? "fill-[var(--red)] text-[var(--red)]" : "text-[var(--line)]"} />
                      ))}
                    </div>
                    {r.verifiedPurchase && (
                      <span className="flex items-center gap-1 text-12 font-bold uppercase text-[var(--sig-ok-fg)] bg-[var(--sig-ok-bg)] border border-[var(--sig-ok-bd)] rounded-full px-2 py-0.5">
                        <CheckCircle2 size={10} /> Verified
                      </span>
                    )}
                  </div>
                  {r.title && <h3 className="text-[var(--ink)] font-bold text-sm mb-1.5">{r.title}</h3>}
                  <p className="text-[var(--ink)]/80 text-sm leading-relaxed mb-3">{r.body}</p>
                  <div className="text-[var(--muted)] text-xs">
                    {r.user.name || "Anonymous"} · {new Date(r.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      {faqs.length > 0 && (
        <section className="py-12 px-4 md:px-8 border-t border-[var(--line)]">
          <div className="max-w-4xl mx-auto">
            <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-6">Frequently Asked Questions</h2>
            <div className="divide-y divide-[var(--line)] border border-[var(--line)]">
              {faqs.map((f) => (
                <div key={f.id} className="bg-[var(--card)]">
                  <button
                    onClick={() => setOpenFaqId((id) => (id === f.id ? null : f.id))}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-[var(--ink)] font-semibold text-sm">{f.question}</span>
                    <ChevronDown
                      size={16}
                      className={`flex-shrink-0 text-[var(--muted)] transition-transform ${openFaqId === f.id ? "rotate-180" : ""}`}
                    />
                  </button>
                  <AnimatePresence>
                    {openFaqId === f.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-[var(--muted)] text-sm leading-relaxed">{f.answer}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Related vehicles */}
      {relatedVehicles.length > 0 && (
        <section className="py-12 px-4 md:px-8 border-t border-[var(--line)]">
          <div className="max-w-7xl mx-auto">
            <h2 className="font-display text-xl font-bold text-[var(--ink)] mb-6">Related Vehicles</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {relatedVehicles.map((v) => (
                <Link
                  key={v.id}
                  href={`/vehicles/${categorySlug}/${v.slug}`}
                  className="group bg-[var(--card)] hover:bg-[var(--paper)] transition-colors block"
                >
                  <div className="relative h-32 bg-[var(--paper)] border-b border-[var(--line)]">
                    <VehicleImage src={v.heroImage} alt={v.name} logId={v.slug} />
                  </div>
                  <div className="p-3">
                    <div className="text-[var(--muted)] text-12 font-semibold">{v.manufacturer.name}</div>
                    <h3 className="text-[var(--ink)] font-bold text-sm group-hover:text-[var(--red)] transition-colors truncate">{v.name}</h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Contact CTA */}
      <section className="py-14 px-4 md:px-8 border-t border-[var(--line)] bg-[var(--card)]">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-[var(--ink)] mb-3">
            Need help finding parts for your {vehicle.name}?
          </h2>
          <p className="text-[var(--muted)] mb-8">Our team can help you identify the exact parts you need.</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={`https://wa.me/${(process.env.NEXT_PUBLIC_COMPANY_WHATSAPP || "").replace(/\D/g, "")}?text=${encodeURIComponent(`Hi, I need help finding parts for my ${vehicle.name}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[var(--sig-ok-fg)] hover:opacity-90 text-white font-bold px-6 py-3 rounded-sm transition-opacity text-sm"
            >
              <MessageCircle size={16} /> WhatsApp Us
            </a>
            <Button asChild variant="ghost" size="lg">
              <a href={`tel:${process.env.NEXT_PUBLIC_COMPANY_PHONE || ""}`}>
                <Phone size={16} /> Call Now
              </a>
            </Button>
            <Button asChild variant="brand" size="lg">
              <Link href="/contact">Contact Dealer</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function LinkedProductCard({ product, isDealer, isCustomer }: { product: LinkedProductData; isDealer: boolean; isCustomer: boolean }) {
  const thumb = product.productImages[0]?.imageUrl;
  return (
    <Link
      href={`/products/${product.id}`}
      className="group bg-[var(--card)] hover:bg-[var(--paper)] transition-colors block"
    >
      <div className="relative h-36 bg-[var(--paper)] border-b border-[var(--line)] flex items-center justify-center overflow-hidden">
        {thumb ? (
          <Image src={thumb} alt={product.name} fill className="object-cover group-hover:scale-105 transition-transform duration-500" sizes="240px" unoptimized />
        ) : (
          <div className="text-4xl text-[var(--line)] font-black">◈</div>
        )}
      </div>
      <div className="p-3.5">
        <div className="text-[var(--muted)] text-12 mb-1 font-mono opacity-70">{product.partNumber}</div>
        <h3 className="text-[var(--ink)] font-bold text-sm mb-2 line-clamp-2 group-hover:text-[var(--red)] transition-colors">{product.name}</h3>
        <div className="text-[var(--muted)] text-12 font-bold mb-0.5">{isCustomer ? "MRP" : "Dealer Price"}</div>
        <div className="flex items-center justify-between">
          {isCustomer ? (
            product.mrp ? (
              <span className="tnum text-[var(--red)] font-black text-sm">₹{product.mrp.toLocaleString("en-IN")}</span>
            ) : (
              <span className="tnum text-[var(--muted)] text-xs">Not available for retail</span>
            )
          ) : (
            <span className="tnum text-[var(--red)] font-black text-sm">₹{product.price.toLocaleString("en-IN")}</span>
          )}
          {!isDealer && !isCustomer && (
            <div className="flex items-center gap-1 border border-[var(--red)]/20 rounded-sm px-2 py-0.5">
              <Lock size={8} className="text-[var(--red)]" />
              <span className="text-[var(--red)] text-12 font-bold">Login</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
