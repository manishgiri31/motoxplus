"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Lock, Package, ChevronLeft, ChevronRight, X, Clock, Zap, Heart, Eye, Scale, Check, Palette, LayoutGrid, Layers } from "lucide-react";
import { productStockLabel } from "@/lib/stock-status";
import { getExGstFromInclusive } from "@/lib/pricing/compute";
import { STOREFRONT_SEGMENTS, type StorefrontSegmentKey } from "@/lib/catalog/storefront-segments";
import { PRODUCT_SORT_OPTIONS, type ProductSortKey } from "@/lib/catalog/product-sorting";
import type { FilterTaxonomyVehicle } from "@/lib/catalog/queries";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import {
  BrandLogo,
  PartThumbnail,
  groupProductsBy,
  resolveProductThumb,
  type ProductGroupMode,
} from "@/components/catalog/visual-cards";
import { VehicleImage } from "@/components/vehicles/vehicle-image";

const RECENT_KEY = "motox_recent_searches";
const WISHLIST_KEY = "motox_wishlist";
const MAX_RECENT = 5;
const MAX_COMPARE = 4;

interface ProductImage { id: string; imageUrl: string; isPrimary: boolean; sortOrder: number; }

interface Product {
  id: string;
  slug: string;
  name: string;
  brand?: string | null;
  sku: string;
  partNumber: string;
  description: string | null;
  images: string[];
  productImages?: ProductImage[];
  variants?: { color: string | null; imageUrl?: string | null; images?: { imageUrl?: string | null }[] }[];
  compatibility: string[];
  price: number;
  mrp?: number | null;
  gstRate: number;
  moq: number;
  stockStatus: "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";
  category: { name: string; slug: string };
}

function colorCount(product: Product): number {
  if (!product.variants || product.variants.length === 0) return 0;
  return new Set(product.variants.map((v) => v.color).filter(Boolean)).size;
}

function getWishlist(): string[] {
  try {
    return JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
  } catch { return []; }
}

function toggleWishlist(id: string): string[] {
  const current = getWishlist();
  const next = current.includes(id) ? current.filter((w) => w !== id) : [...current, id];
  try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

function productThumb(product: Product): string | undefined {
  return resolveProductThumb(product) ?? undefined;
}

interface Category { id: string; name: string; slug: string; image?: string | null; }

interface Suggestion {
  id: string;
  slug: string;
  name: string;
  partNumber: string;
  brand: string;
  categoryName: string;
  imageUrl?: string;
  matchType: "name" | "partNumber" | "compatibility" | "brand";
}

interface Props {
  products: Product[];
  categories: Category[];
  taxonomy?: FilterTaxonomyVehicle[];
  totalProducts: number;
  currentPage: number;
  pageSize: number;
  currentCategory?: string;
  currentSearch?: string;
  currentSort?: ProductSortKey;
  currentSegment?: StorefrontSegmentKey;
  currentBrand?: string;
  currentVehicle?: string;
  currentVariant?: string;
  currentSection?: string;
}

function highlight(text: string, query: string) {
  if (!query) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-red-500/20 text-red-300 rounded px-0.5">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

function getRecentSearches(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch { return []; }
}

function saveRecentSearch(term: string) {
  try {
    const recent = getRecentSearches().filter((r) => r !== term);
    recent.unshift(term);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
  } catch { /* ignore */ }
}

function removeRecentSearch(term: string) {
  try {
    const recent = getRecentSearches().filter((r) => r !== term);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch { /* ignore */ }
}

const POPULAR_SEARCHES = [
  "Hero Splendor",
  "Honda Activa",
  "Brake Shoe",
  "Head Light Visor",
  "Mudguard",
  "Indicator",
];

const MATCH_LABELS: Record<string, string> = {
  compatibility: "Compatible vehicle",
  partNumber: "Part no.",
  brand: "Brand",
  name: "",
};

export function ProductCatalog({
  products,
  categories,
  taxonomy = [],
  totalProducts,
  currentPage,
  pageSize,
  currentCategory,
  currentSearch,
  currentSort = "popular",
  currentSegment,
  currentBrand,
  currentVehicle,
  currentVariant,
  currentSection,
}: Props) {
  const { data: session } = useSession();
  const router = useRouter();
  const totalPages = Math.ceil(totalProducts / pageSize);
  const isDealer = session?.user?.role === "DEALER";
  // B2C-EXPANSION-PLAN.md Phase 2: a logged-in retail customer sees one
  // GST-inclusive number (MRP) — no Dealer Price, no strikethrough/%-off, no
  // MOQ badge (B2C ignores MOQ entirely). Guest/dealer/admin views are
  // untouched (commit 7ec1eb6 — showing wholesale to guests is deliberate).
  const isCustomer = session?.user?.role === "CUSTOMER";

  // Preserves active segment/brand/vehicle/variant/section/sort filters across search,
  // category, pagination, and into product detail pages. Keys explicitly set in
  // `extra` (including undefined) override the current value.
  const buildParams = useCallback((extra: Record<string, string | undefined>) => {
    const state: Record<string, string | undefined> = {
      segment: currentSegment,
      brand: currentBrand,
      vehicle: currentVehicle,
      variant: currentVariant,
      section: currentSection,
      sort: currentSort && currentSort !== "popular" ? currentSort : undefined,
      ...extra,
    };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(state)) {
      if (value) params.set(key, value);
    }
    return params;
  }, [currentSegment, currentBrand, currentVehicle, currentVariant, currentSection, currentSort]);

  const brandsInSegment = useMemo(() => {
    const scoped = currentSegment ? taxonomy.filter((v) => v.segment === currentSegment) : taxonomy;
    const map = new Map<
      string,
      { slug: string; name: string; logo: string | null; modelCount: number; partCount: number }
    >();
    for (const v of scoped) {
      const existing = map.get(v.brandSlug);
      if (existing) {
        existing.modelCount += 1;
        existing.partCount += v.partCount ?? 0;
        if (!existing.logo && v.brandLogo) existing.logo = v.brandLogo;
      } else {
        map.set(v.brandSlug, {
          slug: v.brandSlug,
          name: v.brandName,
          logo: v.brandLogo ?? null,
          modelCount: 1,
          partCount: v.partCount ?? 0,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.partCount - a.partCount || a.name.localeCompare(b.name)
    );
  }, [taxonomy, currentSegment]);

  const modelsInScope = useMemo(() => {
    return taxonomy.filter((v) => {
      if (currentSegment && v.segment !== currentSegment) return false;
      if (currentBrand && v.brandSlug !== currentBrand) return false;
      return true;
    });
  }, [taxonomy, currentSegment, currentBrand]);

  const handleSegmentChange = (nextSegment: StorefrontSegmentKey | undefined) => {
    const scoped = nextSegment ? taxonomy.filter((v) => v.segment === nextSegment) : taxonomy;
    const nextBrand =
      currentBrand && scoped.some((v) => v.brandSlug === currentBrand) ? currentBrand : undefined;
    const nextVehicle =
      currentVehicle &&
      scoped.some((v) => v.slug === currentVehicle && (!nextBrand || v.brandSlug === nextBrand))
        ? currentVehicle
        : undefined;
    const vehicleChanged = nextVehicle !== currentVehicle;

    const params = buildParams({
      segment: nextSegment,
      brand: nextBrand,
      vehicle: nextVehicle,
      variant: vehicleChanged ? undefined : currentVariant,
      section: vehicleChanged ? undefined : currentSection,
      category: currentCategory,
      search: currentSearch,
    });
    const qs = params.toString();
    router.push(qs ? `/products?${qs}` : "/products");
  };

  const handleBrandChange = (nextBrand: string | undefined) => {
    const nextVehicle =
      currentVehicle &&
      taxonomy.some(
        (v) =>
          v.slug === currentVehicle &&
          (!currentSegment || v.segment === currentSegment) &&
          (!nextBrand || v.brandSlug === nextBrand)
      )
        ? currentVehicle
        : undefined;
    const vehicleChanged = nextVehicle !== currentVehicle;

    const params = buildParams({
      brand: nextBrand,
      vehicle: nextVehicle,
      variant: vehicleChanged ? undefined : currentVariant,
      section: vehicleChanged ? undefined : currentSection,
      category: currentCategory,
      search: currentSearch,
    });
    const qs = params.toString();
    router.push(qs ? `/products?${qs}` : "/products");
  };

  const handleVehicleChange = (nextVehicle: string | undefined) => {
    const picked = nextVehicle ? taxonomy.find((v) => v.slug === nextVehicle) : undefined;
    const nextBrand = picked ? picked.brandSlug : currentBrand;
    const nextSegment = currentSegment ?? picked?.segment;

    const params = buildParams({
      segment: nextSegment,
      brand: nextBrand,
      vehicle: nextVehicle,
      variant: undefined,
      section: undefined,
      category: currentCategory,
      search: currentSearch,
    });
    const qs = params.toString();
    router.push(qs ? `/products?${qs}` : "/products");
  };

  const handleClearVehicleFilters = () => {
    const params = buildParams({
      segment: undefined,
      brand: undefined,
      vehicle: undefined,
      variant: undefined,
      section: undefined,
      category: currentCategory,
      search: currentSearch,
    });
    const qs = params.toString();
    router.push(qs ? `/products?${qs}` : "/products");
  };

  const detailHref = useCallback((id: string) => {
    const qs = buildParams({}).toString();
    return `/products/${id}${qs ? `?${qs}` : ""}`;
  }, [buildParams]);

  const pageHref = useCallback((p: number) => {
    const params = buildParams({ category: currentCategory, search: currentSearch });
    params.set("page", String(p));
    return `/products?${params.toString()}`;
  }, [buildParams, currentCategory, currentSearch]);

  const [search, setSearch] = useState(currentSearch || "");
  const [inputFocused, setInputFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [groupMode, setGroupMode] = useState<ProductGroupMode>("none");

  const handleSortChange = (nextSort: ProductSortKey) => {
    const params = buildParams({
      category: currentCategory,
      search: currentSearch,
      sort: nextSort === "popular" ? undefined : nextSort,
    });
    const qs = params.toString();
    router.push(qs ? `/products?${qs}` : "/products");
  };

  const productGroups = useMemo(
    () => groupProductsBy(products, groupMode),
    [products, groupMode]
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Load recent searches + wishlist on mount
  useEffect(() => {
    setRecentSearches(getRecentSearches());
    setWishlist(getWishlist());
  }, []);

  const handleToggleWishlist = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setWishlist(toggleWishlist(id));
  }, []);

  const handleToggleCompare = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : prev.length < MAX_COMPARE ? [...prev, id] : prev
    );
  }, []);

  const handleQuickView = useCallback((e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickView(product);
  }, []);

  const compareProducts = products.filter((p) => compareIds.includes(p.id));

  // Fetch autocomplete suggestions. Guards against out-of-order responses
  // (a slower earlier request resolving after a faster later one) by only
  // applying the result if it's still the most recent request in flight.
  const fetchSuggestions = useCallback(async (q: string) => {
    if (q.length < 2) { setSuggestions([]); return; }
    const requestId = ++requestIdRef.current;
    setSuggestionsLoading(true);
    try {
      const res = await fetch(`/api/products/search?q=${encodeURIComponent(q)}`);
      if (requestId !== requestIdRef.current) return;
      if (res.ok) {
        const data = await res.json();
        if (requestId !== requestIdRef.current) return;
        setSuggestions(data.suggestions || []);
      }
    } catch { /* ignore */ }
    finally {
      if (requestId === requestIdRef.current) setSuggestionsLoading(false);
    }
  }, []);

  // Debounce autocomplete fetch
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!inputFocused || !search) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(() => fetchSuggestions(search), 200);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search, inputFocused, fetchSuggestions]);

  // Debounce auto-submit search to URL
  const doSearch = useCallback((term: string) => {
    const params = buildParams({ search: term, category: currentCategory });
    if (term) saveRecentSearch(term);
    setRecentSearches(getRecentSearches());
    router.push(`/products?${params.toString()}`);
  }, [currentCategory, buildParams, router]);

  const handleInputChange = (value: string) => {
    setSearch(value);
    setActiveSuggestion(-1);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (!value) {
      // Immediate clear
      doSearch("");
      return;
    }
    searchDebounceRef.current = setTimeout(() => doSearch(value), 500);
  };

  const handleSuggestionClick = (suggestion: Suggestion) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSuggestions([]);
    setInputFocused(false);
    setSearch(suggestion.name);
    saveRecentSearch(suggestion.name);
    setRecentSearches(getRecentSearches());
    router.push(detailHref(suggestion.slug));
  };

  const handleRecentClick = (term: string) => {
    setSearch(term);
    setSuggestions([]);
    doSearch(term);
  };

  const handleRemoveRecent = (e: React.MouseEvent, term: string) => {
    e.stopPropagation();
    removeRecentSearch(term);
    setRecentSearches(getRecentSearches());
  };

  const handleClear = () => {
    setSearch("");
    setSuggestions([]);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    doSearch("");
    inputRef.current?.focus();
  };

  const showingRecent = search.length === 0 && recentSearches.length > 0;
  const showingPopular = search.length === 0 && recentSearches.length === 0;
  const navigableCount = suggestions.length > 0
    ? suggestions.length
    : showingRecent
      ? recentSearches.length
      : showingPopular
        ? POPULAR_SEARCHES.length
        : 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestion((i) => Math.min(i + 1, navigableCount - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestion((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (suggestions.length > 0 && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
        handleSuggestionClick(suggestions[activeSuggestion]);
      } else if (showingRecent && activeSuggestion >= 0 && recentSearches[activeSuggestion]) {
        handleRecentClick(recentSearches[activeSuggestion]);
      } else if (showingPopular && activeSuggestion >= 0 && POPULAR_SEARCHES[activeSuggestion]) {
        handleRecentClick(POPULAR_SEARCHES[activeSuggestion]);
      } else {
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        doSearch(search);
        setSuggestions([]);
        setInputFocused(false);
      }
    } else if (e.key === "Escape") {
      setSuggestions([]);
      setInputFocused(false);
      inputRef.current?.blur();
    }
  };

  const handleCategory = (slug: string | null) => {
    const params = buildParams({ category: slug ?? undefined, search: search || undefined });
    router.push(`/products?${params.toString()}`);
  };

  // "/" focuses the search input, unless the user is already typing somewhere
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      const target = e.target as HTMLElement;
      const isTyping = ["INPUT", "TEXTAREA"].includes(target.tagName) || target.isContentEditable;
      if (isTyping) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        !inputRef.current?.contains(e.target as Node) &&
        !dropdownRef.current?.contains(e.target as Node)
      ) {
        setSuggestions([]);
        setInputFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const showDropdown = inputFocused && (
    suggestions.length > 0 ||
    suggestionsLoading ||
    search.length === 0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-5 md:py-10">
      {/* 4-Segment Selector Bar + Cascading Company & Vehicle Model Filters */}
      <div className="mb-5 md:mb-7 rounded-sm border border-[var(--line)] bg-white p-3.5 md:p-4">
        <div
          role="tablist"
          aria-label="Filter catalog by vehicle segment"
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-[var(--line)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!currentSegment}
            onClick={() => handleSegmentChange(undefined)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition-colors ${
              !currentSegment
                ? "border-mx-black bg-mx-black text-white"
                : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)] hover:text-[var(--red)]"
            }`}
          >
            <LayoutGrid size={14} aria-hidden className={!currentSegment ? "text-[var(--red)]" : "text-[var(--muted)]"} />
            <span>All</span>
          </button>
          {STOREFRONT_SEGMENTS.map((seg) => {
            const active = currentSegment === seg.key;
            return (
              <button
                key={seg.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSegmentChange(seg.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "border-mx-black bg-mx-black text-white"
                    : "border-[var(--line)] bg-white text-mx-black hover:border-[var(--red)] hover:text-[var(--red)]"
                }`}
              >
                <SegmentIcon
                  segment={seg.key}
                  size={14}
                  className={active ? "text-[var(--red)]" : "text-[var(--muted)]"}
                />
                <span>{seg.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:items-center lg:gap-3">
          <div className="flex-1">
            <label htmlFor="catalog-brand-filter" className="sr-only">
              Company (Brand)
            </label>
            <select
              id="catalog-brand-filter"
              value={currentBrand ?? ""}
              onChange={(e) => handleBrandChange(e.target.value || undefined)}
              disabled={brandsInSegment.length === 0}
              className="h-10 w-full rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-3 text-xs font-semibold text-mx-black focus:border-[var(--red)] focus:outline-none disabled:opacity-50"
            >
              <option value="">
                {brandsInSegment.length === 0
                  ? "No companies in this segment yet"
                  : currentSegment
                    ? `All companies in ${STOREFRONT_SEGMENTS.find((s) => s.key === currentSegment)?.label}`
                    : "All vehicle companies"}
              </option>
              {brandsInSegment.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1">
            <label htmlFor="catalog-vehicle-filter" className="sr-only">
              Vehicle Model
            </label>
            <select
              id="catalog-vehicle-filter"
              value={currentVehicle ?? ""}
              onChange={(e) => handleVehicleChange(e.target.value || undefined)}
              disabled={modelsInScope.length === 0}
              className="h-10 w-full rounded-sm border border-[var(--line)] bg-[#FAFAFB] px-3 text-xs font-semibold text-mx-black focus:border-[var(--red)] focus:outline-none disabled:opacity-50"
            >
              <option value="">
                {modelsInScope.length === 0 ? "No vehicle models available" : "All vehicle models"}
              </option>
              {modelsInScope.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {currentBrand ? m.name : `${m.brandName} ${m.name}`}
                </option>
              ))}
            </select>
          </div>

          {(currentSegment || currentBrand || currentVehicle) && (
            <button
              type="button"
              onClick={handleClearVehicleFilters}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-sm border border-[var(--line)] px-3.5 text-xs font-bold text-[var(--red)] hover:border-[var(--red)] hover:bg-[var(--red-soft)] transition-colors"
            >
              <X size={13} aria-hidden />
              Reset vehicle
            </button>
          )}
        </div>

        {/* Visual Company (Brand) Logo Strip */}
        {brandsInSegment.length > 0 && (
          <div className="mt-3.5 border-t border-[var(--line)] pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
              <span>Companies ({brandsInSegment.length})</span>
              {currentBrand && (
                <button
                  type="button"
                  onClick={() => handleBrandChange(undefined)}
                  className="text-[var(--red)] hover:underline"
                >
                  All companies
                </button>
              )}
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {brandsInSegment.map((b) => {
                const active = currentBrand === b.slug;
                return (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => handleBrandChange(active ? undefined : b.slug)}
                    className={`group flex shrink-0 items-center gap-2 rounded-sm border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? "border-[var(--red)] bg-[var(--red-soft)] text-mx-black ring-1 ring-[var(--red)]"
                        : "border-[var(--line)] bg-[#FAFAFB] text-mx-black hover:border-[var(--red)] hover:bg-white"
                    }`}
                  >
                    <BrandLogo name={b.name} logo={b.logo} size="xs" active={active} />
                    <span className="text-xs font-bold whitespace-nowrap">{b.name}</span>
                    <span className="text-[10px] font-semibold text-[var(--muted)] tnum">
                      ({b.partCount || b.modelCount})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Visual Vehicle Models Strip when Segment or Brand is selected */}
        {(currentSegment || currentBrand) && modelsInScope.length > 0 && (
          <div className="mt-3 border-t border-[var(--line)] pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
              <span>Vehicle Models ({modelsInScope.length})</span>
              {currentVehicle && (
                <button
                  type="button"
                  onClick={() => handleVehicleChange(undefined)}
                  className="text-[var(--red)] hover:underline"
                >
                  All models
                </button>
              )}
            </div>
            <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {modelsInScope.slice(0, 16).map((m) => {
                const active = currentVehicle === m.slug;
                return (
                  <button
                    key={m.slug}
                    type="button"
                    onClick={() => handleVehicleChange(active ? undefined : m.slug)}
                    className={`group flex w-36 shrink-0 flex-col overflow-hidden rounded-sm border text-left transition-colors ${
                      active
                        ? "border-[var(--red)] bg-[var(--red-soft)] ring-1 ring-[var(--red)]"
                        : "border-[var(--line)] bg-white hover:border-[var(--red)]"
                    }`}
                  >
                    <div className="relative h-20 w-full overflow-hidden border-b border-[var(--line)] bg-[#F5F5F7]">
                      <VehicleImage
                        src={m.heroImage}
                        alt={`${m.brandName} ${m.name}`}
                        logId={`strip-${m.slug}`}
                        sizes="144px"
                        className="p-1.5 transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute left-1.5 top-1.5">
                        <BrandLogo name={m.brandName} logo={m.brandLogo} size="xs" active={active} />
                      </div>
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[10px] font-semibold uppercase text-[var(--muted)]">
                        {m.brandName}
                      </div>
                      <div className="truncate text-xs font-bold text-mx-black group-hover:text-[var(--red)]">
                        {m.name}
                      </div>
                      <div className="mt-0.5 text-[10px] font-semibold text-[var(--red)] tnum">
                        {m.partCount} {m.partCount === 1 ? "part" : "parts"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Search — large, prominent, full-width */}
      <div className="w-full relative mb-4 md:mb-6">
        <div className="relative">
          <Search
            size={22}
            className={`absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${
              inputFocused ? "text-red-400" : "text-[var(--text-muted)]"
            }`}
          />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => { setInputFocused(true); setActiveSuggestion(-1); }}
            onKeyDown={handleKeyDown}
            placeholder="Search part, number or vehicle"
            className={`w-full themed-input border rounded-lg pl-12 pr-12 md:pl-14 md:pr-14 py-3.5 md:py-5 text-base md:text-lg font-medium transition-all duration-200 ${
              inputFocused
                ? "border-[var(--red)]/60 shadow-[0_0_0_3px_var(--accent-ring)]"
                : ""
            }`}
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            aria-controls="product-search-listbox"
            aria-activedescendant={activeSuggestion >= 0 ? `product-search-option-${activeSuggestion}` : undefined}
          />
          {search ? (
            <button
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 w-9 h-9 md:w-7 md:h-7 flex items-center justify-center rounded-full bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all"
            >
              <X size={15} />
            </button>
          ) : (
            !inputFocused && (
              <kbd className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 items-center justify-center w-6 h-6 rounded-md border border-[var(--border-color)] text-[var(--text-muted)] text-xs font-mono bg-[var(--bg-card)] pointer-events-none">
                /
              </kbd>
            )
          )}
        </div>

        {/* Dropdown */}
        {showDropdown && (
          <div
            ref={dropdownRef}
            id="product-search-listbox"
            role="listbox"
            className="absolute top-full left-0 right-0 mt-1.5 bg-[var(--card)] border border-[var(--line)] rounded-lg shadow-[var(--elev-3)] z-50 overflow-x-hidden overflow-y-auto animate-dropdown-in max-h-[70vh]"
          >
              {/* Loading */}
              {suggestionsLoading && suggestions.length === 0 && search.length >= 2 && (
                <div className="py-2">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="skeleton w-8 h-8 rounded-lg flex-shrink-0" />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="skeleton h-3 w-3/5 rounded" />
                        <div className="skeleton h-2.5 w-1/4 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Suggestions (kept visible, stale-while-revalidate, during background refetch) */}
              {suggestions.length > 0 && (
                <div>
                  <div className="px-4 pt-3 pb-1.5 flex items-center gap-2 text-[var(--text-muted)] text-12 font-semibold">
                    Products
                    {suggestionsLoading && (
                      <div className="w-2.5 h-2.5 border border-[var(--text-muted)] border-t-red-400 rounded-full animate-spin" />
                    )}
                  </div>
                  {suggestions.map((s, i) => (
                    <button
                      key={s.id}
                      id={`product-search-option-${i}`}
                      role="option"
                      aria-selected={i === activeSuggestion}
                      onClick={() => handleSuggestionClick(s)}
                      onMouseEnter={() => {
                        setActiveSuggestion(i);
                        // Suggestion rows are buttons (role="option" inside a combobox
                        // listbox), not <Link>, so they don't get Next's automatic
                        // hover-prefetch — trigger it manually instead.
                        router.prefetch(detailHref(s.slug));
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        i === activeSuggestion
                          ? "bg-red-600/10 border-l-2 border-[var(--accent)]"
                          : "hover:bg-[var(--bg-card-hover)] border-l-2 border-transparent"
                      }`}
                    >
                      {/* Thumb */}
                      <div className="w-8 h-8 rounded-sm bg-[var(--line)] flex-shrink-0 overflow-hidden">
                        {s.imageUrl ? (
                          <img src={s.imageUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-red-900/40 font-black text-xs">◈</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[var(--text-primary)] text-sm font-semibold truncate">
                          {highlight(s.name, search)}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[var(--text-muted)] text-12 font-mono">
                            {highlight(s.partNumber, search)}
                          </span>
                          {MATCH_LABELS[s.matchType] && (
                            <span className="text-red-400/70 text-12 font-semibold">
                              via {MATCH_LABELS[s.matchType]}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[var(--text-muted)] text-12 flex-shrink-0">{s.categoryName}</span>
                    </button>
                  ))}
                  <div className="border-t border-[var(--border-color)] px-4 py-2">
                    <button
                      onClick={() => { setSuggestions([]); setInputFocused(false); doSearch(search); }}
                      className="text-red-400 text-xs font-semibold hover:text-red-300 flex items-center gap-1.5"
                    >
                      <Search size={11} />
                      See all results for &ldquo;{search}&rdquo;
                    </button>
                  </div>
                </div>
              )}

              {/* No suggestions */}
              {!suggestionsLoading && suggestions.length === 0 && search.length >= 2 && (
                <div className="px-4 py-6 text-center">
                  <div className="w-9 h-9 bg-[var(--bg-card)] rounded-xl flex items-center justify-center mx-auto mb-2.5">
                    <Search size={15} className="text-[var(--text-muted)]" />
                  </div>
                  <p className="text-[var(--text-primary)] text-sm font-semibold">No matches for &ldquo;{search}&rdquo;</p>
                  <p className="text-[var(--text-muted)] text-xs mt-1">Try a vehicle name, part number, or category</p>
                </div>
              )}

              {/* Recent searches */}
              {search.length === 0 && recentSearches.length > 0 && (
                <div>
                  <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
                    <span className="text-[var(--text-muted)] text-12 font-semibold">Recent</span>
                    <button
                      onClick={() => { localStorage.removeItem(RECENT_KEY); setRecentSearches([]); }}
                      className="text-[var(--text-muted)] text-12 hover:text-red-400 transition-colors"
                    >
                      Clear all
                    </button>
                  </div>
                  {recentSearches.map((term, i) => (
                    <button
                      key={term}
                      id={`product-search-option-${i}`}
                      role="option"
                      aria-selected={i === activeSuggestion}
                      onClick={() => handleRecentClick(term)}
                      onMouseEnter={() => setActiveSuggestion(i)}
                      className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors group ${
                        i === activeSuggestion
                          ? "bg-red-600/10"
                          : "hover:bg-[var(--bg-card-hover)]"
                      }`}
                    >
                      <Clock size={13} className="text-[var(--text-muted)] flex-shrink-0" />
                      <span className="flex-1 text-[var(--text-secondary)] text-sm">{term}</span>
                      <button
                        onClick={(e) => handleRemoveRecent(e, term)}
                        className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-red-400 transition-all"
                      >
                        <X size={12} />
                      </button>
                    </button>
                  ))}
                </div>
              )}

              {/* Popular searches — shown when there's no query and no search history yet */}
              {showingPopular && (
                <div>
                  <div className="px-4 pt-3 pb-1.5">
                    <span className="text-[var(--text-muted)] text-12 font-semibold">Popular Searches</span>
                  </div>
                  {POPULAR_SEARCHES.map((term, i) => (
                    <button
                      key={term}
                      id={`product-search-option-${i}`}
                      role="option"
                      aria-selected={i === activeSuggestion}
                      onClick={() => handleRecentClick(term)}
                      onMouseEnter={() => setActiveSuggestion(i)}
                      className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                        i === activeSuggestion
                          ? "bg-red-600/10"
                          : "hover:bg-[var(--bg-card-hover)]"
                      }`}
                    >
                      <Zap size={13} className="text-red-500/70 flex-shrink-0" />
                      <span className="flex-1 text-[var(--text-secondary)] text-sm">{term}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

      {/* Category filter chips */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:mb-6 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            onClick={() => handleCategory(null)}
            className={`flex-shrink-0 whitespace-nowrap px-4 py-2 md:py-1.5 rounded-full text-xs font-bold transition-colors duration-200 ${
              !currentCategory
                ? "bg-[var(--red)] text-white"
                : "border border-[var(--line)] bg-white text-[var(--muted)] hover:border-[var(--red)]/50 hover:text-[var(--ink)]"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => handleCategory(cat.slug)}
              className={`inline-flex items-center gap-2 flex-shrink-0 whitespace-nowrap px-3.5 py-2 md:py-1.5 rounded-full text-xs font-bold transition-colors duration-200 ${
                currentCategory === cat.slug
                  ? "bg-[var(--red)] text-white"
                  : "border border-[var(--line)] bg-white text-[var(--muted)] hover:border-[var(--red)]/50 hover:text-[var(--ink)]"
              }`}
            >
              {cat.image && (
                <Image
                  src={cat.image}
                  alt=""
                  width={18}
                  height={18}
                  unoptimized
                  className="h-4 w-4 rounded-full bg-white object-contain"
                />
              )}
              <span>{cat.name}</span>
            </button>
          ))}
      </div>

      {/* Results count + active search + Sort & Group toolbar */}
      <div className="mb-4 md:mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[var(--text-muted)] text-sm">
            Showing <span className="text-[var(--text-primary)] font-semibold">{products.length}</span> of{" "}
            <span className="text-[var(--text-primary)] font-semibold">{totalProducts}</span> products
            {currentCategory && (
              <span className="text-red-500"> in &quot;{currentCategory}&quot;</span>
            )}
          </span>
          {currentSearch && (
            <div className="flex items-center gap-2 glass border border-red-500/30 rounded-full px-3 py-1">
              <Zap size={10} className="text-red-500" />
              <span className="text-red-500 text-xs font-semibold">&quot;{currentSearch}&quot;</span>
              <button
                onClick={handleClear}
                className="text-[var(--text-muted)] hover:text-red-400 transition-colors ml-1"
              >
                <X size={11} />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
            <span>Sort:</span>
            <select
              aria-label="Sort products"
              value={currentSort}
              onChange={(e) => handleSortChange(e.target.value as ProductSortKey)}
              className="h-8 rounded-sm border border-[var(--line)] bg-white px-2.5 text-xs font-bold text-mx-black focus:border-[var(--red)] focus:outline-none"
            >
              {PRODUCT_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div
            className="inline-flex items-center overflow-hidden rounded-sm border border-[var(--line)] bg-white"
            role="group"
            aria-label="Group products"
          >
            <span className="inline-flex items-center gap-1 border-r border-[var(--line)] px-2 py-1 text-[11px] font-semibold text-[var(--muted)]">
              <Layers size={12} aria-hidden /> Group:
            </span>
            {(
              [
                { id: "none", label: "Flat" },
                { id: "brand", label: "Brand" },
                { id: "category", label: "Category" },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setGroupMode(mode.id)}
                className={`px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  groupMode === mode.id
                    ? "bg-mx-black text-white"
                    : "text-mx-black hover:bg-[#F5F5F7]"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {products.length === 0 ? (
        <div className="text-center py-20">
          <div className="w-16 h-16 border border-[var(--border-color)] flex items-center justify-center mx-auto mb-4">
            <Package size={28} className="text-[var(--text-muted)]" />
          </div>
          <h3 className="text-[var(--text-primary)] font-bold text-xl mb-2">No products found</h3>
          {currentSearch ? (
            <>
              <p className="text-[var(--text-muted)] mb-4">
                No results for &quot;<span className="text-[var(--text-primary)]">{currentSearch}</span>&quot;
              </p>
              <p className="text-[var(--text-muted)] text-sm mb-6">
                Try searching by vehicle name (e.g. &quot;Hero Splendor&quot;), part number, brand, or category.
              </p>
              <button
                onClick={handleClear}
                className="text-red-400 hover:text-red-300 text-sm font-semibold transition-colors"
              >
                Clear search
              </button>
            </>
          ) : (
            <p className="text-[var(--text-muted)]">Try adjusting your search or filter criteria.</p>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {productGroups.map((group) => (
            <div key={group.key}>
              {group.label && (
                <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-mx-black">
                    {group.label}
                  </h2>
                  <span className="text-xs font-semibold text-[var(--muted)] tnum">
                    {group.items.length} {group.items.length === 1 ? "part" : "parts"}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                {group.items.map((product) => {
                  const thumb = productThumb(product);
                  const discountPct = product.mrp && product.mrp > product.price
                    ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
                    : null;
                  const isWishlisted = wishlist.includes(product.id);
                  const isComparing = compareIds.includes(product.id);
                  const outOfStock = product.stockStatus === "OUT_OF_STOCK";
                  const fewLeft = product.stockStatus === "FEW_LEFT";
                  const colors = colorCount(product);

                  return (
                    <Link
                      key={product.id}
                      href={detailHref(product.slug)}
                      className="group relative bg-[var(--card)] border border-[var(--line)] hover:border-[var(--red)]/40 overflow-hidden transition-colors duration-200 block"
                    >
                      {/* Image */}
                      <div className="relative border-b border-[var(--line)] bg-[#F5F5F7]">
                        <PartThumbnail
                          src={thumb}
                          alt={product.name}
                          className="h-44 sm:h-48 rounded-none"
                        />

                        {/* Top-left badges */}
                        <div className="absolute top-2 left-2 md:top-3 md:left-3 flex flex-col gap-1 md:gap-1.5 items-start max-w-[calc(100%-3rem)]">
                          <span className="bg-[var(--red)] text-white text-12 font-bold uppercase px-2 md:px-2.5 py-0.5 md:py-1 rounded-full max-w-full truncate">
                            {product.category.name}
                          </span>
                          {discountPct && discountPct > 0 && (
                            <span className="bg-[var(--sig-ok-fg)] text-white text-12 font-bold uppercase px-2.5 py-1 rounded-full">
                              {discountPct}% OFF
                            </span>
                          )}
                          {outOfStock && (
                            <span className="bg-[rgb(var(--carbon-950))] text-white/80 text-12 font-bold uppercase px-2.5 py-1 rounded-full">
                              Out of Stock
                            </span>
                          )}
                          {fewLeft && (
                            <span className="bg-[var(--sig-warn-fg)] text-white text-12 font-bold uppercase px-2.5 py-1 rounded-full">
                              Few Left
                            </span>
                          )}
                        </div>

                        {/* Top-right quick actions */}
                        <div className="absolute top-2 right-2 md:top-3 md:right-3 flex flex-col gap-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:translate-x-2 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:translate-x-0 transition-all duration-300">
                          <button
                            onClick={(e) => handleToggleWishlist(e, product.id)}
                            aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                            className={`w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                              isWishlisted
                                ? "bg-[var(--red)] border-[var(--red)] text-white"
                                : "bg-black/40 border-white/20 text-white hover:bg-[var(--red)] hover:border-[var(--red)]"
                            }`}
                          >
                            <Heart size={13} className={isWishlisted ? "fill-current" : ""} />
                          </button>
                          <button
                            onClick={(e) => handleQuickView(e, product)}
                            aria-label="Quick view"
                            className="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border bg-black/40 border-white/20 text-white hover:bg-[var(--red)] hover:border-[var(--red)] transition-colors [@media(hover:none)]:hidden"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={(e) => handleToggleCompare(e, product.id)}
                            aria-label={isComparing ? "Remove from compare" : "Add to compare"}
                            className={`w-9 h-9 md:w-8 md:h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                              isComparing
                                ? "bg-[var(--red)] border-[var(--red)] text-white"
                                : "bg-black/40 border-white/20 text-white hover:bg-[var(--red)] hover:border-[var(--red)]"
                            }`}
                          >
                            {isComparing ? <Check size={13} /> : <Scale size={13} />}
                          </button>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="p-3 md:p-4">
                        <div className="mb-1 flex items-center justify-between gap-2 text-12">
                          <span className="font-bold uppercase tracking-wide text-[var(--red)] truncate">
                            {product.brand || "MOTOXPLUS"}
                          </span>
                          <span className="text-[var(--text-muted)] font-mono opacity-75 truncate">
                            {currentSearch ? highlight(product.partNumber, currentSearch) : product.partNumber}
                          </span>
                        </div>
                        <h3 className="text-[var(--text-primary)] font-bold text-sm mb-2 line-clamp-2 group-hover:text-red-600 transition-colors">
                          {currentSearch ? highlight(product.name, currentSearch) : product.name}
                        </h3>
                  {product.description && (
                    <div className="hidden md:block mb-2">
                      <p className="text-[var(--text-muted)] text-xs leading-relaxed line-clamp-2">
                        {product.description}
                      </p>
                    </div>
                  )}
                  {product.compatibility.length > 0 && (
                    <div className="hidden md:block text-[var(--text-muted)] text-xs mb-3 opacity-70">
                      Fits: {product.compatibility.slice(0, 2).join(", ")}
                      {product.compatibility.length > 2 && " +more"}
                    </div>
                  )}
                  <div className="pt-2 md:pt-3 border-t border-[var(--border-color)]">
                    {isCustomer ? (
                      <div>
                        <div className="text-[var(--text-muted)] text-12 font-bold mb-0.5">Price (excl. GST)</div>
                        {product.mrp ? (
                          <>
                            <div className="text-[var(--red)] font-black text-lg md:text-xl leading-tight tracking-tight">
                              ₹{getExGstFromInclusive(product.mrp, product.gstRate).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </div>
                            <div className="text-[var(--text-muted)] text-12 font-semibold mt-0.5">+ {product.gstRate}% GST</div>
                            <div className="text-[var(--text-muted)] text-12 mt-0.5">(₹{product.mrp.toLocaleString("en-IN", { maximumFractionDigits: 2 })} incl. GST)</div>
                          </>
                        ) : (
                          <div className="text-[var(--text-muted)] text-sm font-semibold">Not available for retail</div>
                        )}
                      </div>
                    ) : isDealer ? (
                      <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1.5">
                        <div>
                          <div className="text-[var(--text-muted)] text-12 font-bold mb-0.5">Dealer Price</div>
                          <div className="text-[var(--red)] font-black text-lg md:text-xl leading-tight tracking-tight">
                            ₹{product.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </div>
                          {product.mrp && product.mrp > product.price && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[var(--text-muted)] text-12 line-through">MRP ₹{product.mrp.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                        </div>
                        <span className="text-[var(--text-muted)] text-12 font-bold border border-[var(--border-color)] rounded-full px-2 py-1 flex-shrink-0">
                          MOQ {product.moq}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1.5">
                        <div>
                          <div className="text-[var(--text-muted)] text-12 font-bold mb-0.5">Dealer Price (excl. GST)</div>
                          <div className="text-[var(--red)] font-black text-lg md:text-xl leading-tight tracking-tight">
                            ₹{product.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </div>
                          <div className="text-[var(--text-muted)] text-12 font-semibold mt-0.5">+ {product.gstRate}% GST</div>
                          <div className="text-[var(--text-muted)] text-12 mt-0.5">
                            (₹{(product.price * (1 + product.gstRate / 100)).toLocaleString("en-IN", { maximumFractionDigits: 2 })} incl. GST)
                          </div>
                          {product.mrp && product.mrp > product.price && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[var(--text-muted)] text-12 line-through">MRP ₹{product.mrp.toLocaleString("en-IN")}</span>
                            </div>
                          )}
                        </div>
                        <span className="text-[var(--text-muted)] text-12 font-bold border border-[var(--border-color)] rounded-full px-2 py-1 flex-shrink-0">
                          MOQ {product.moq}
                        </span>
                      </div>
                    )}
                    {colors > 0 && (
                      <div className="mt-2 flex items-center gap-1.5 text-[var(--text-muted)] text-12 font-semibold">
                        <Palette size={11} className="text-[var(--red)]/80" />
                        {colors} colour{colors === 1 ? "" : "s"} available
                      </div>
                    )}
                    {!isDealer && !isCustomer && (
                      <div className="mt-2 flex items-center gap-1.5 border border-[var(--red)]/25 bg-[var(--red-soft)] rounded-full px-2.5 py-1 w-fit">
                        <Lock size={9} className="text-[var(--red)]" />
                        <span className="text-[var(--red)] text-12 font-bold">Login to Order</span>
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

      {/* Floating compare bar */}
      <AnimatePresence>
        {compareIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md justify-between md:w-auto md:max-w-none md:justify-start bg-[var(--card)] border border-[var(--line)] shadow-[var(--elev-3)] px-4 md:px-5 py-3 md:py-3.5 flex items-center gap-4"
          >
            <div className="flex items-center gap-2">
              <Scale size={15} className="text-[var(--red)]" />
              <span className="text-[var(--text-primary)] text-sm font-semibold">
                {compareIds.length} product{compareIds.length === 1 ? "" : "s"} selected
              </span>
            </div>
            <button
              onClick={() => setShowCompare(true)}
              disabled={compareIds.length < 2}
              className="bg-[var(--red)] hover:bg-[var(--red-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-normal uppercase px-4 py-2 rounded-pill transition-colors"
            >
              Compare
            </button>
            <button
              onClick={() => setCompareIds([])}
              aria-label="Clear compare selection"
              className="text-[var(--text-muted)] hover:text-[var(--red)] transition-colors"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick view modal */}
      <AnimatePresence>
        {quickView && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setQuickView(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[var(--card)] border border-[var(--line)] shadow-[var(--elev-4)] max-w-2xl w-full max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
                <div className="relative h-64 md:h-full bg-[var(--bg-secondary)] flex items-center justify-center overflow-hidden">
                  {productThumb(quickView) ? (
                    <Image src={productThumb(quickView)!} alt={quickView.name} fill className="object-cover" unoptimized />
                  ) : (
                    <div className="text-6xl text-red-500/20 font-black">◈</div>
                  )}
                  <button
                    onClick={() => setQuickView(null)}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 flex items-center justify-center text-white md:hidden"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-6 relative">
                  <button
                    onClick={() => setQuickView(null)}
                    className="hidden md:flex absolute top-4 right-4 w-8 h-8 rounded-full bg-[var(--card)] border border-[var(--line)] items-center justify-center text-[var(--text-muted)] hover:text-[var(--red)] transition-colors"
                  >
                    <X size={16} />
                  </button>
                  <span className="bg-[var(--red)] text-white text-12 font-bold uppercase px-2.5 py-1 rounded-full">
                    {quickView.category.name}
                  </span>
                  <h3 className="text-[var(--text-primary)] font-black text-xl mt-3 mb-1">{quickView.name}</h3>
                  <div className="text-[var(--text-muted)] text-xs font-mono mb-4">{quickView.partNumber}</div>
                  {quickView.description && (
                    <p className="text-[var(--text-muted)] text-sm leading-relaxed mb-4 line-clamp-4">
                      {quickView.description}
                    </p>
                  )}
                  {isCustomer ? (
                    <div className="mb-4">
                      <div className="text-[var(--text-muted)] text-12 font-bold mb-1">Price (excl. GST)</div>
                      {quickView.mrp ? (
                        <>
                          <span className="text-[var(--red)] font-black text-2xl">
                            ₹{getExGstFromInclusive(quickView.mrp, quickView.gstRate).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </span>
                          <div className="text-[var(--text-muted)] text-12 font-semibold mt-0.5">+ {quickView.gstRate}% GST</div>
                          <div className="text-[var(--text-muted)] text-12 mt-0.5">(₹{quickView.mrp.toLocaleString("en-IN", { maximumFractionDigits: 2 })} incl. GST)</div>
                        </>
                      ) : (
                        <span className="text-[var(--text-muted)] text-sm font-semibold">Not available for retail</span>
                      )}
                    </div>
                  ) : isDealer ? (
                    <div className="mb-4">
                      <div className="text-[var(--text-muted)] text-12 font-bold mb-1">Dealer Price</div>
                      <span className="text-[var(--red)] font-black text-2xl">
                        ₹{quickView.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                      </span>
                      {quickView.mrp && quickView.mrp > quickView.price && (
                        <span className="text-[var(--text-muted)] text-sm line-through mb-1 ml-2">
                          MRP ₹{quickView.mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mb-4">
                      <div className="text-[var(--text-muted)] text-12 font-bold mb-1">Dealer Price (excl. GST)</div>
                      <span className="text-[var(--red)] font-black text-2xl">
                        ₹{quickView.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                      </span>
                      <div className="text-[var(--text-muted)] text-12 font-semibold mt-0.5">+ {quickView.gstRate}% GST</div>
                      <div className="text-[var(--text-muted)] text-12 mt-0.5">
                        (₹{(quickView.price * (1 + quickView.gstRate / 100)).toLocaleString("en-IN", { maximumFractionDigits: 2 })} incl. GST)
                      </div>
                      {quickView.mrp && quickView.mrp > quickView.price && (
                        <span className="text-[var(--text-muted)] text-sm line-through mb-1">
                          MRP ₹{quickView.mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-2 mb-6">
                    {!isCustomer && (
                      <span className="text-[var(--text-muted)] text-12 font-bold border border-[var(--border-color)] rounded-full px-2.5 py-1">
                        MOQ {quickView.moq}
                      </span>
                    )}
                    <span className={`text-12 uppercase font-bold rounded-full px-2.5 py-1 ${quickView.stockStatus !== "OUT_OF_STOCK" ? "text-[var(--sig-ok-fg)] bg-[var(--sig-ok-bg)]" : "text-[var(--text-muted)] bg-[var(--bg-secondary)]"}`}>
                      {productStockLabel(quickView.stockStatus)}
                    </span>
                  </div>
                  <Link
                    href={detailHref(quickView.slug)}
                    className="flex items-center justify-center gap-2 bg-[var(--red)] hover:bg-[var(--red-hover)] text-white font-bold py-3 rounded-sm transition-colors text-sm"
                  >
                    View Full Details
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compare modal */}
      <AnimatePresence>
        {showCompare && compareProducts.length >= 2 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowCompare(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="bg-[var(--card)] border border-[var(--line)] shadow-[var(--elev-4)] max-w-4xl w-full max-h-[85vh] overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[var(--text-primary)] font-black text-xl">Compare Products</h3>
                  <button
                    onClick={() => setShowCompare(false)}
                    className="w-8 h-8 rounded-full bg-[var(--paper)] border border-[var(--line)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--red)] transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[500px]">
                    <tbody>
                      <tr>
                        <td className="py-2 pr-4 text-[var(--text-muted)] text-xs font-semibold align-top w-28">Image</td>
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-2 px-3">
                            <div className="relative h-24 w-24 overflow-hidden bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                              {productThumb(p) && (
                                <Image src={productThumb(p)!} alt={p.name} fill className="object-cover" unoptimized />
                              )}
                            </div>
                          </td>
                        ))}
                      </tr>
                      {[
                        { label: "Name", render: (p: Product) => p.name },
                        { label: "Part No.", render: (p: Product) => p.partNumber },
                        { label: "Category", render: (p: Product) => p.category.name },
                        isCustomer
                          ? {
                              label: "Price (excl. GST)",
                              render: (p: Product) =>
                                p.mrp ? `₹${getExGstFromInclusive(p.mrp, p.gstRate).toLocaleString("en-IN")} + ${p.gstRate}% GST` : "—",
                            }
                          : {
                              label: "Dealer Price (excl. GST)",
                              render: (p: Product) => `₹${p.price.toLocaleString("en-IN")} + ${p.gstRate}% GST`,
                            },
                        { label: "MRP, incl. GST", render: (p: Product) => (p.mrp ? `₹${p.mrp.toLocaleString("en-IN")}` : "—") },
                        { label: "MOQ", render: (p: Product) => String(p.moq) },
                        { label: "Stock", render: (p: Product) => productStockLabel(p.stockStatus) },
                      ].map((row) => (
                        <tr key={row.label} className="border-t border-[var(--border-color)]">
                          <td className="py-3 pr-4 text-[var(--text-muted)] text-xs font-semibold align-top">
                            {row.label}
                          </td>
                          {compareProducts.map((p) => (
                            <td key={p.id} className="py-3 px-3 text-[var(--text-primary)] font-medium align-top">
                              {row.render(p)}
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr className="border-t border-[var(--border-color)]">
                        <td className="py-3 pr-4" />
                        {compareProducts.map((p) => (
                          <td key={p.id} className="py-3 px-3">
                            <Link
                              href={detailHref(p.slug)}
                              className="inline-flex items-center justify-center bg-[var(--red)] hover:bg-[var(--red-hover)] text-white text-xs font-normal px-3 py-2 rounded-pill transition-colors uppercase"
                            >
                              View
                            </Link>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-12">
          {currentPage > 1 && (
            <Link
              href={pageHref(currentPage - 1)}
              className="w-9 h-9 flex items-center justify-center rounded-sm border border-[var(--border-color)] text-[var(--text-muted)] hover:border-[var(--red)]/50 hover:text-[var(--text-primary)] transition-colors"
            >
              <ChevronLeft size={16} />
            </Link>
          )}
          {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
            // Show pages around current
            const mid = Math.min(Math.max(currentPage, 4), totalPages - 3);
            const start = Math.max(1, mid - 3);
            const end = Math.min(totalPages, start + 6);
            return start + i <= end ? start + i : null;
          })
            .filter(Boolean)
            .map((p) => (
              <Link
                key={p}
                href={pageHref(p as number)}
                className={`w-9 h-9 flex items-center justify-center rounded-sm text-sm font-bold transition-colors ${
                  p === currentPage
                    ? "bg-[var(--red)] text-white"
                    : "border border-[var(--border-color)] text-[var(--text-muted)] hover:border-[var(--red)]/50 hover:text-[var(--text-primary)]"
                }`}
              >
                {p}
              </Link>
            ))}
          {currentPage < totalPages && (
            <Link
              href={pageHref(currentPage + 1)}
              className="w-9 h-9 flex items-center justify-center rounded-sm border border-[var(--border-color)] text-[var(--text-muted)] hover:border-[var(--red)]/50 hover:text-[var(--text-primary)] transition-colors"
            >
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
