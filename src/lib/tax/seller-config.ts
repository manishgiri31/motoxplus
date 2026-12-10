import { resolveGstStateInfo } from "./state-codes";

export const DEFAULT_SELLER_LEGAL_NAME = "MOTOXPLUS India Private Limited";
export const DEFAULT_SELLER_GSTIN = "07AAUCM5765B1Z4";
export const DEFAULT_SELLER_ADDRESS =
  "Ground Floor, RSR-11, Kh.No.443, Main Nasirpur Road, Palam Village, New Delhi, Delhi, 110045";
export const DEFAULT_SELLER_STATE = "Delhi";
export const DEFAULT_SELLER_STATE_CODE = "07";
export const DEFAULT_SELLER_REGISTRATION_TYPE = "Regular";
export const DEFAULT_SELLER_PHONE = "+91 88168 12379";
export const DEFAULT_SELLER_WHATSAPP = "91 88168 12379";
export const DEFAULT_SELLER_EMAIL = "info@motoxplus.com";
export const DEFAULT_SELLER_WEBSITE = "https://www.motoxplus.com";

export interface SellerInvoiceInfo {
  legalName: string;
  gstin: string;
  address: string;
  stateName: string;
  stateCode: string;
  registrationType: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
}

export function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_SELLER_WEBSITE;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Client-safe seller configuration built from the existing `NEXT_PUBLIC_COMPANY_*`
 * env vars with MOTOXPLUS India Private Limited fallbacks. Server components
 * should prefer `getSellerInvoiceInfo()` from `@/lib/tax/seller-state` so
 * runtime `.env` values (`COMPANY_GST`, `NEXT_PUBLIC_COMPANY_*`, `SELLER_STATE_CODE`,
 * and DB `Setting` overrides) always apply without build-time inlining.
 */
export function getFallbackSellerInfo(sellerStateOverride?: string | null): SellerInvoiceInfo {
  const legalName =
    process.env.NEXT_PUBLIC_COMPANY_NAME?.trim() || DEFAULT_SELLER_LEGAL_NAME;
  const gstin =
    process.env.NEXT_PUBLIC_COMPANY_GST?.trim() || DEFAULT_SELLER_GSTIN;
  const address =
    process.env.NEXT_PUBLIC_COMPANY_ADDRESS?.trim() || DEFAULT_SELLER_ADDRESS;

  const stateInfo = resolveGstStateInfo(
    sellerStateOverride?.trim() || DEFAULT_SELLER_STATE_CODE,
    gstin
  );

  const phone =
    process.env.NEXT_PUBLIC_COMPANY_PHONE?.trim() || DEFAULT_SELLER_PHONE;
  const whatsapp =
    process.env.NEXT_PUBLIC_COMPANY_WHATSAPP?.trim() || DEFAULT_SELLER_WHATSAPP;
  const email =
    process.env.NEXT_PUBLIC_COMPANY_EMAIL?.trim() || DEFAULT_SELLER_EMAIL;
  const website = normalizeWebsiteUrl(
    process.env.NEXT_PUBLIC_COMPANY_WEBSITE?.trim() || DEFAULT_SELLER_WEBSITE
  );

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
