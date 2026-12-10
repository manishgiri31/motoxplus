import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { uniqueProductSlug } from "@/lib/slug";
import { roundToCharmPrice } from "@/lib/pricing/charm-price";

const VALID_GST = [0, 5, 12, 18, 28];
const VALID_WARRANTY = ["No Warranty", "3 Months", "6 Months", "12 Months"];

type ProductStockStatus = "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";

const STOCK_STATUS_ALIASES: Record<string, ProductStockStatus> = {
  "in stock": "IN_STOCK",
  "in_stock": "IN_STOCK",
  "few left": "FEW_LEFT",
  "few_left": "FEW_LEFT",
  "out of stock": "OUT_OF_STOCK",
  "out_of_stock": "OUT_OF_STOCK",
};

// Blank cell defaults to IN_STOCK; an unrecognized value is a validation error
// (same treatment as GST Rate/Warranty) rather than a silent default.
function parseStockStatus(raw: string): ProductStockStatus | null {
  if (!raw) return "IN_STOCK";
  return STOCK_STATUS_ALIASES[raw.trim().toLowerCase()] ?? null;
}

const CATEGORY_HSN: Record<string, string> = {
  "brake parts":        "87149400",
  "engine parts":       "84099900",
  "suspension parts":   "87141090",
  "electrical parts":   "85122000",
  "transmission parts": "87141090",
  "body parts":         "87141090",
  "bearings":           "84821000",
  "brake shoes":        "87149400",
  "clutch plates":      "87141090",
  "halogen bulbs":      "85392200",
  "horns":              "85122000",
  "indicators":         "85122000",
  "ball racer":         "84821000",
  "mudguard":           "87149090",
  "head light visor":   "87149090",
};

export interface FailedRow {
  rowNumber: number;
  sku: string;
  productName: string;
  error: string;
}

export interface ImportWarning {
  rowNumber: number;
  sku: string;
  productName: string;
  warning: string;
}

export interface ImportReport {
  totalRows: number;
  created: number;
  updated: number;
  failed: number;
  failedRows: FailedRow[];
  warnings: ImportWarning[];
}

interface ValidatedRow {
  rowNum: number;
  sku: string;
  productName: string;
  partNumber: string;
  imageUrls: string[];
  missingWeight: boolean;
  data: {
    name: string;
    sku: string;
    partNumber: string;
    description?: string;
    categoryId: string;
    price: number;
    mrp: number;
    gstRate: number;
    hsnCode: string;
    moq: number;
    stockStatus: ProductStockStatus;
    weight?: number;
    packageWeight?: number;
    packageLength?: number;
    packageWidth?: number;
    packageHeight?: number;
    brand: string;
    warranty: string;
    countryOfOrigin: string;
    compatibility: string[];
  };
}

function str(row: Record<string, unknown>, key: string): string {
  const v = row[key];
  if (v == null) return "";
  return String(v).trim();
}

function toNum(row: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = row[k];
    if (v != null && v !== "") {
      const n = parseFloat(String(v));
      if (!isNaN(n)) return n;
    }
  }
  return null;
}

function toInt(row: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = row[k];
    if (v != null && v !== "") {
      const n = parseInt(String(v));
      if (!isNaN(n)) return n;
    }
  }
  return null;
}

export async function processImport(buffer: ArrayBuffer): Promise<ImportReport> {
  // ── Phase 1: Parse Excel (synchronous, no DB) ──────────────────────────
  const wb = XLSX.read(Buffer.from(buffer), { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });

  const report: ImportReport = {
    totalRows: rows.length,
    created: 0,
    updated: 0,
    failed: 0,
    failedRows: [],
    warnings: [],
  };

  if (rows.length === 0) return report;

  // ── Phase 2: One DB call — fetch categories ────────────────────────────
  const categories = await prisma.category.findMany({ where: { isActive: true } });
  const catMap = new Map(categories.map((c) => [c.name.toLowerCase().trim(), c.id]));

  // ── Phase 3: Validate all rows (no further DB calls) ───────────────────
  const validRows: ValidatedRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;
    const sku = str(row, "SKU");
    const productName = str(row, "Product Name");
    const errors: string[] = [];

    if (!productName) errors.push("Product Name required");
    if (!sku) errors.push("SKU required");

    const catName = str(row, "Category");
    const categoryId = catMap.get(catName.toLowerCase());
    if (!catName) errors.push("Category required");
    else if (!categoryId) errors.push(`Category "${catName}" not found`);

    const partNumber = str(row, "Part Number");
    if (!partNumber) errors.push("Part Number required");

    const mrp = toNum(row, "MRP");
    if (mrp === null || mrp < 0) errors.push("MRP required and must be >= 0");

    // Wholesale price is always 70% off MRP (auto-calculated)
    const price = mrp !== null ? roundToCharmPrice(mrp * 0.30) : null;

    const gstRate = toNum(row, "GST Rate");
    if (gstRate === null) errors.push("GST Rate required");
    else if (!VALID_GST.includes(gstRate)) errors.push("GST Rate must be one of: 0, 5, 12, 18, 28");

    const hsnCode = CATEGORY_HSN[catName.toLowerCase()] ?? str(row, "HSN Code");
    if (!hsnCode) errors.push("HSN Code required — category not recognized for auto-fill");
    else if (!/^\d{8}$/.test(hsnCode)) errors.push("HSN Code must be exactly 8 digits");

    const moq = toInt(row, "MOQ") ?? 10;
    if (moq <= 0) errors.push("MOQ must be > 0");

    const stockStatus = parseStockStatus(str(row, "Stock Status"));
    if (!stockStatus) errors.push("Stock Status must be one of: In Stock, Few Left, Out of Stock");

    const optionalPositive = (label: string, ...keys: string[]): number | undefined => {
      const hasRaw = keys.some((k) => row[k] != null && String(row[k]).trim() !== "");
      if (!hasRaw) return undefined;
      const n = toNum(row, ...keys);
      if (n === null || n <= 0) {
        errors.push(`${label} must be > 0`);
        return undefined;
      }
      return n;
    };

    const weight = optionalPositive("Weight (kg)", "Weight (kg)", "Weight", "weight");
    const packageWeight = optionalPositive("Package Weight (kg)", "Package Weight (kg)", "Package Weight", "packageWeight");
    const packageLength = optionalPositive("Length (cm)", "Length (cm)", "Package Length (cm)", "Package Length", "packageLength");
    const packageWidth = optionalPositive("Width (cm)", "Width (cm)", "Package Width (cm)", "Package Width", "packageWidth");
    const packageHeight = optionalPositive("Height (cm)", "Height (cm)", "Package Height (cm)", "Package Height", "packageHeight");

    if (errors.length > 0) {
      report.failed++;
      report.failedRows.push({ rowNumber: rowNum, sku, productName, error: errors.join("; ") });
      continue;
    }

    const warrantyRaw = str(row, "Warranty");
    const compatRaw = str(row, "Compatible Vehicles");
    const imgRaw = str(row, "Image URLs");

    validRows.push({
      rowNum,
      sku,
      productName,
      partNumber,
      imageUrls: imgRaw ? imgRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
      missingWeight: weight === undefined && packageWeight === undefined,
      data: {
        name: productName,
        sku,
        partNumber,
        description: str(row, "Description") || undefined,
        categoryId: categoryId!,
        price: price!,
        mrp: mrp!,
        gstRate: gstRate!,
        hsnCode,
        moq,
        stockStatus: stockStatus!,
        ...(weight !== undefined ? { weight } : {}),
        ...(packageWeight !== undefined ? { packageWeight } : {}),
        ...(packageLength !== undefined ? { packageLength } : {}),
        ...(packageWidth !== undefined ? { packageWidth } : {}),
        ...(packageHeight !== undefined ? { packageHeight } : {}),
        brand: str(row, "Brand") || "MOTOXPLUS",
        warranty: VALID_WARRANTY.includes(warrantyRaw) ? warrantyRaw : "No Warranty",
        countryOfOrigin: str(row, "Country of Origin") || "India",
        compatibility: compatRaw ? compatRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
      },
    });
  }

  if (validRows.length === 0) return report;

  // ── Phase 3b: Detect duplicates within the batch itself ───────────────
  const batchSkuSeen = new Map<string, number>();
  const batchPartSeen = new Map<string, number>();
  const dedupedRows: ValidatedRow[] = [];
  for (const row of validRows) {
    const skuConflict = batchSkuSeen.get(row.sku);
    const partConflict = batchPartSeen.get(row.partNumber);
    if (skuConflict !== undefined) {
      report.failed++;
      report.failedRows.push({
        rowNumber: row.rowNum,
        sku: row.sku,
        productName: row.productName,
        error: `Duplicate SKU in this file: "${row.sku}" first appeared on row ${skuConflict}`,
      });
    } else if (partConflict !== undefined) {
      report.failed++;
      report.failedRows.push({
        rowNumber: row.rowNum,
        sku: row.sku,
        productName: row.productName,
        error: `Duplicate Part Number in this file: "${row.partNumber}" first appeared on row ${partConflict}`,
      });
    } else {
      batchSkuSeen.set(row.sku, row.rowNum);
      batchPartSeen.set(row.partNumber, row.rowNum);
      dedupedRows.push(row);
    }
  }

  if (dedupedRows.length === 0) return report;

  // ── Phase 4: One DB call — fetch all existing SKUs at once ────────────
  const allSkus = dedupedRows.map((r) => r.sku);
  const existingProducts = await prisma.product.findMany({
    where: { sku: { in: allSkus } },
    select: { id: true, sku: true },
  });
  const existingMap = new Map(existingProducts.map((p) => [p.sku, p.id]));

  // ── Phase 5: Process creates and updates sequentially ─────────────────
  for (const row of dedupedRows) {
    try {
      const existingId = existingMap.get(row.sku);

      if (existingId) {
        await prisma.product.update({ where: { sku: row.sku }, data: row.data });
        if (row.imageUrls.length > 0) {
          await prisma.productImage.deleteMany({ where: { productId: existingId } });
          await prisma.productImage.createMany({
            data: row.imageUrls.map((url, idx) => ({
              productId: existingId,
              imageUrl: url,
              isPrimary: idx === 0,
              sortOrder: idx,
            })),
          });
        }
        report.updated++;
      } else {
        // slug is added here, not on `row.data` itself — that object is shared
        // with the `update` branch above, and slug should stay stable across
        // re-imports of an existing SKU, not be recomputed on every update.
        const created = await prisma.product.create({
          // This importer is the admin bulk-add path for our own catalog (vendor
          // submissions and the eAuto migration go through separate paths) — tag
          // it explicitly rather than leaning on the schema default so it stays
          // correct even if that default ever changes.
          data: { ...row.data, source: "MOTOXPLUS", slug: await uniqueProductSlug(row.data.name) },
        });
        if (row.imageUrls.length > 0) {
          await prisma.productImage.createMany({
            data: row.imageUrls.map((url, idx) => ({
              productId: created.id,
              imageUrl: url,
              isPrimary: idx === 0,
              sortOrder: idx,
            })),
          });
        }
        report.created++;
      }

      if (row.missingWeight) {
        report.warnings.push({
          rowNumber: row.rowNum,
          sku: row.sku,
          productName: row.productName,
          warning: "Weight and Package Weight are blank — shipping quotes will fall back to 50g/unit until updated",
        });
      }
    } catch (err: unknown) {
      report.failed++;
      let msg = err instanceof Error ? err.message : "Unknown error";
      if (msg.includes("Unique constraint") || msg.includes("P2002")) {
        if (msg.toLowerCase().includes("partnumber") || msg.toLowerCase().includes("part_number")) {
          msg = `Duplicate Part Number: "${row.partNumber}" is already used by another product`;
        } else if (msg.toLowerCase().includes("sku")) {
          msg = `Duplicate SKU: "${row.sku}" is already used by another product`;
        } else {
          msg = `Duplicate value: SKU "${row.sku}" or Part Number "${row.partNumber}" already exists`;
        }
      }
      report.failedRows.push({
        rowNumber: row.rowNum,
        sku: row.sku,
        productName: row.productName,
        error: msg,
      });
    }
  }

  return report;
}

export function generateTemplate(): Buffer {
  const headers = [
    "Product Name",
    "Category",
    "SKU",
    "Part Number",
    "Description",
    "MRP",
    "GST Rate",
    "HSN Code",
    "MOQ",
    "Stock Status",
    "Weight (kg)",
    "Package Weight (kg)",
    "Length (cm)",
    "Width (cm)",
    "Height (cm)",
    "Brand",
    "Warranty",
    "Country of Origin",
    "Compatible Vehicles",
    "Image URLs",
  ];

  const sample = [
    "Front Brake Pad Set",
    "Brake Parts",
    "BRK-FP-001",
    "BRK-FP-001-PN",
    "OEM-compatible front brake pad set engineered for reliable stopping power on Honda Activa scooters. Friction compound formulated for consistent performance across temperature ranges. Direct bolt-on fitment, no modifications required.",
    "850",
    "18",
    "87149400",
    "10",
    "In Stock",
    "0.25",
    "0.30",
    "15",
    "10",
    "5",
    "MOTOXPLUS",
    "6 Months",
    "India",
    "Honda Activa, TVS Jupiter, Hero Splendor",
    "https://example.com/img1.jpg",
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
  ws["!cols"] = headers.map((h) => ({ wch: Math.max(h.length + 4, 22) }));
  XLSX.utils.book_append_sheet(wb, ws, "Products");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
