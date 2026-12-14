"use client";

import { useState } from "react";
import { Package } from "lucide-react";

export type ProductGroupMode = "none" | "brand" | "category";

export interface ThumbVariantLike {
  imageUrl?: string | null;
  images?: { imageUrl?: string | null }[];
}

export interface ThumbProductLike {
  images?: string[] | null;
  productImages?: { imageUrl?: string | null; isPrimary?: boolean }[] | null;
  variants?: ThumbVariantLike[] | null;
}

/**
 * Resolve the cleanest outer thumbnail URL for a spare part card:
 * primary product image -> legacy images[] -> active variant image.
 */
export function resolveProductThumb(product: ThumbProductLike): string | null {
  const primaryImg = product.productImages?.find((img) => img.isPrimary)?.imageUrl;
  if (primaryImg) return primaryImg;
  const firstProductImg = product.productImages?.[0]?.imageUrl;
  if (firstProductImg) return firstProductImg;
  if (Array.isArray(product.images) && product.images.length > 0 && product.images[0]) {
    return product.images[0];
  }
  for (const variant of product.variants ?? []) {
    if (variant.imageUrl) return variant.imageUrl;
    const varImg = variant.images?.[0]?.imageUrl;
    if (varImg) return varImg;
  }
  return null;
}

function initialsForName(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "MX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function BrandLogo({
  name,
  logo,
  size = "md",
  active = false,
  className = "",
}: {
  name: string;
  logo?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  active?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  const boxSize =
    size === "xs"
      ? "h-6 w-6 text-[10px]"
      : size === "sm"
      ? "h-8 w-8 text-[11px]"
      : size === "lg"
      ? "h-14 w-14 text-base"
      : "h-11 w-11 text-xs";

  if (logo && !failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border ${
          active ? "border-red-300 bg-white" : "border-[var(--line)] bg-white"
        } p-1 ${boxSize} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logo}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border font-bold tracking-wider transition-colors ${
        active
          ? "border-white/30 bg-white text-[var(--red)]"
          : "border-[var(--line)] bg-[#111214] text-white group-hover:bg-[var(--red)]"
      } ${boxSize} ${className}`}
      aria-hidden="true"
    >
      {initialsForName(name)}
    </span>
  );
}

export function PartThumbnail({
  src,
  alt,
  className = "h-44",
  iconSize = 36,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  iconSize?: number;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-lg bg-[#F5F5F7] p-2.5 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] bg-[#F5F5F7] text-[var(--ink-3)] ${className}`}
    >
      <Package size={iconSize} strokeWidth={1.5} />
      <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-3)]">
        Spare Part
      </span>
    </div>
  );
}

export interface GroupableProduct {
  brand?: string | null;
  category?: { name: string; slug?: string | null } | null;
}

export interface ProductGroup<T> {
  key: string;
  label: string;
  items: T[];
}

export function groupProductsBy<T extends GroupableProduct>(
  products: readonly T[],
  mode: ProductGroupMode
): ProductGroup<T>[] {
  if (mode === "none") {
    return [{ key: "__all", label: "", items: [...products] }];
  }

  const buckets = new Map<string, T[]>();
  for (const product of products) {
    const label =
      mode === "brand"
        ? product.brand?.trim() || "MOTOXPLUS"
        : product.category?.name?.trim() || "Uncategorized";
    const list = buckets.get(label);
    if (list) {
      list.push(product);
    } else {
      buckets.set(label, [product]);
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, items]) => ({
      key: `${mode}:${label.toLowerCase()}`,
      label,
      items,
    }));
}
