import { Bike, Car, Truck, Zap, type LucideIcon } from "lucide-react";
import type { StorefrontSegmentKey } from "@/lib/catalog/storefront-segments";

export const STOREFRONT_SEGMENT_ICONS: Record<StorefrontSegmentKey, LucideIcon> = {
  "two-wheeler": Bike,
  "four-wheeler": Car,
  "commercial": Truck,
  "e-vehicle": Zap,
};

export function SegmentIcon({
  segment,
  className,
  size = 20,
}: {
  segment: StorefrontSegmentKey;
  className?: string;
  size?: number;
}) {
  const Icon = STOREFRONT_SEGMENT_ICONS[segment];
  return <Icon aria-hidden size={size} className={className} />;
}
