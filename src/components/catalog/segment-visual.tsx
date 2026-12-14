"use client";

import { useState } from "react";
import Image from "next/image";
import type { StorefrontSegmentKey } from "@/lib/catalog/storefront-segments";
import { SegmentIcon } from "@/components/catalog/segment-icon";
import { cn } from "@/lib/utils";

export function segmentPlaceholderSrc(segment: StorefrontSegmentKey): string {
  return `/images/segments/${segment}.svg`;
}

export function SegmentVisual({
  segment,
  heroImage,
  alt,
  className,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw",
}: {
  segment: StorefrontSegmentKey;
  heroImage?: string | null;
  alt: string;
  className?: string;
  sizes?: string;
}) {
  const placeholder = segmentPlaceholderSrc(segment);
  const [src, setSrc] = useState<string>(heroImage || placeholder);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center bg-[#F5F5F7]", className)}>
        <SegmentIcon segment={segment} size={44} className="text-mx-black/75" />
      </div>
    );
  }

  const isSvgPlaceholder = src === placeholder;

  return (
    <Image
      src={src}
      alt={alt}
      fill
      unoptimized
      sizes={sizes}
      onError={() => {
        if (src !== placeholder) {
          setSrc(placeholder);
        } else {
          setFailed(true);
        }
      }}
      className={cn(
        isSvgPlaceholder ? "object-contain p-2" : "object-cover",
        "transition-transform duration-300 group-hover:scale-105",
        className
      )}
    />
  );
}
