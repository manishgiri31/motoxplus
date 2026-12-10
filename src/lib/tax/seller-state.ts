import { prisma } from "@/lib/prisma";
import { getGstStateNameByCode, resolveGstStateInfo } from "./state-codes";
import {
  DEFAULT_SELLER_ADDRESS,
  DEFAULT_SELLER_EMAIL,
  DEFAULT_SELLER_GSTIN,
  DEFAULT_SELLER_LEGAL_NAME,
  DEFAULT_SELLER_PHONE,
  DEFAULT_SELLER_REGISTRATION_TYPE,
  DEFAULT_SELLER_STATE,
  DEFAULT_SELLER_STATE_CODE,
  DEFAULT_SELLER_WEBSITE,
  DEFAULT_SELLER_WHATSAPP,
  normalizeWebsiteUrl,
  type SellerInvoiceInfo,
} from "./seller-config";

/** Generic Setting key/value row — same pattern as cancellation-policy.ts's CARRIER_STALE_DAYS_SETTING_KEY. */
export const SELLER_STATE_SETTING_KEY = "seller.state";

const CACHE_TTL_MS = 5 * 60 * 1000;
let cache: { value: string; expiresAt: number } | null = null;

/**
 * The seller's registered GST state — used as one side of the same-state-vs-
 * inter-state comparison in lib/tax/gst-split.ts. Sourced from the Setting
 * table (admin-editable via PUT /api/admin/settings, key "seller.state")
 * rather than an env var: this is a business/registration fact, not deploy
 * config, and changing it (e.g. a new GST registration state) shouldn't need
 * a redeploy. Falls back to SELLER_STATE / SELLER_STATE_CODE env, then a
 * hardcoded default — an order must never fail to place just because this
 * setting was never seeded. Cached in-process for CACHE_TTL_MS so this isn't
 * a DB round-trip on every order; a change made in the admin UI takes effect
 * within that window.
 */
export async function getSellerState(): Promise<string> {
  if (cache && cache.expiresAt > Date.now()) return cache.value;

  const row = await prisma.setting.findUnique({ where: { key: SELLER_STATE_SETTING_KEY } });
  let value = row?.value?.trim();
  if (!value) {
    console.warn(
      `[GST] Setting "${SELLER_STATE_SETTING_KEY}" not found — falling back to SELLER_STATE env / default. ` +
        `Set it via PUT /api/admin/settings to silence this.`
    );
    const codeState = process.env.SELLER_STATE_CODE?.trim()
      ? getGstStateNameByCode(process.env.SELLER_STATE_CODE)
      : null;
    value = process.env.SELLER_STATE?.trim() || codeState || DEFAULT_SELLER_STATE;
  }

  cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

function readRuntimeEnv(key: string): string | undefined {
  // Dynamic lookup via bracket notation avoids Next.js build-time inlining of
  // NEXT_PUBLIC_* so runtime .env values always apply on the server.
  const env: Record<string, string | undefined> = process.env;
  const val = env[key]?.trim();
  return val || undefined;
}

/**
 * Server-side seller identity for invoices, reading the exact `.env` keys
 * (`NEXT_PUBLIC_COMPANY_NAME`, `COMPANY_GST`, `NEXT_PUBLIC_COMPANY_GST`,
 * `NEXT_PUBLIC_COMPANY_ADDRESS`, `NEXT_PUBLIC_COMPANY_PHONE`,
 * `NEXT_PUBLIC_COMPANY_WHATSAPP`, `NEXT_PUBLIC_COMPANY_EMAIL`,
 * `NEXT_PUBLIC_COMPANY_WEBSITE`) at runtime with safe MOTOXPLUS India Private
 * Limited fallbacks (`07AAUCM5765B1Z4`, Delhi `07`).
 */
export async function getSellerInvoiceInfo(): Promise<SellerInvoiceInfo> {
  const gstin =
    readRuntimeEnv("COMPANY_GST") ||
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_GST") ||
    DEFAULT_SELLER_GSTIN;
  const legalName =
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_NAME") || DEFAULT_SELLER_LEGAL_NAME;
  const address =
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_ADDRESS") || DEFAULT_SELLER_ADDRESS;
  const phone =
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_PHONE") || DEFAULT_SELLER_PHONE;
  const whatsapp =
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_WHATSAPP") || DEFAULT_SELLER_WHATSAPP;
  const email =
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_EMAIL") || DEFAULT_SELLER_EMAIL;
  const website = normalizeWebsiteUrl(
    readRuntimeEnv("NEXT_PUBLIC_COMPANY_WEBSITE") || DEFAULT_SELLER_WEBSITE
  );

  const envStateCode = readRuntimeEnv("SELLER_STATE_CODE");
  const sellerState = envStateCode || (await getSellerState());
  const stateInfo = resolveGstStateInfo(sellerState, gstin);

  return {
    legalName,
    gstin,
    address,
    stateName: stateInfo.stateName,
    stateCode: stateInfo.stateCode || DEFAULT_SELLER_STATE_CODE,
    registrationType: DEFAULT_SELLER_REGISTRATION_TYPE,
    phone,
    whatsapp,
    email,
    website,
  };
}
