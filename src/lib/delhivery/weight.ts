// Pure shipping-weight rules (no DB or network), so they can be tested without Prisma.
// Units: packageWeight / weight in kg; packageLength / packageWidth / packageHeight in cm.

/** Delhivery's volumetric divisor: volumetric kg = L × W × H (cm) ÷ 5000. */
export const VOLUMETRIC_DIVISOR = 5000;
/** Per-unit fallback (50g) when a product has neither packageWeight nor weight set. */
export const UNKNOWN_ITEM_WEIGHT_KG = 0.05;
/** Order-level minimum chargeable weight (500g surface slab), never applied per item. */
export const MIN_ORDER_WEIGHT_KG = 0.5;

export interface ShippingDimensionsInput {
  packageWeight?: number | null;
  weight?: number | null;
  packageLength?: number | null;
  packageWidth?: number | null;
  packageHeight?: number | null;
}

/**
 * Chargeable weight of ONE unit, as Delhivery bills it: the bigger of actual weight (kg) and
 * volumetric weight (L × W × H cm ÷ 5000). Size is only used when all three sides are set.
 */
export function itemChargeableWeightKg(product: ShippingDimensionsInput): number {
  const actual = product.packageWeight ?? product.weight ?? UNKNOWN_ITEM_WEIGHT_KG;
  const { packageLength: l, packageWidth: w, packageHeight: h } = product;
  if (l && w && h) {
    const volumetric = (l * w * h) / VOLUMETRIC_DIVISOR;
    return Math.max(actual, volumetric);
  }
  return actual;
}

export function resolveItemDimensions(item: {
  product: ShippingDimensionsInput;
  variant?: ShippingDimensionsInput | null;
}): ShippingDimensionsInput {
  if (!item.variant) return item.product;
  return {
    packageWeight: item.variant.packageWeight ?? item.product.packageWeight,
    weight: item.variant.weight ?? item.product.weight,
    packageLength: item.variant.packageLength ?? item.product.packageLength,
    packageWidth: item.variant.packageWidth ?? item.product.packageWidth,
    packageHeight: item.variant.packageHeight ?? item.product.packageHeight,
  };
}

export function calculateOrderWeight(
  items: Array<{
    quantity: number;
    product: ShippingDimensionsInput;
    variant?: ShippingDimensionsInput | null;
  }>
): number {
  let total = 0;
  for (const item of items) {
    total += itemChargeableWeightKg(resolveItemDimensions(item)) * item.quantity;
  }
  return Math.max(MIN_ORDER_WEIGHT_KG, total);
}
