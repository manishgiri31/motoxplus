import { resolveGstStateInfo } from "./state-codes";

export const DEFAULT_SELLER_LEGAL_NAME = "MOTOXPLUS INDIA PRIVATE LIMITED";
export const DEFAULT_SELLER_GSTIN = "07AAUCM5765B1Z4";
export const DEFAULT_SELLER_ADDRESS =
  "Ground Floor, RSR-11, Kh.No. 443, Main Nasirpur Road, Palam Village, New Delhi, Delhi - 110045";
export const DEFAULT_SELLER_STATE = "Delhi";
export const DEFAULT_SELLER_STATE_CODE = "07";
export const DEFAULT_SELLER_REGISTRATION_TYPE = "Regular";
export const DEFAULT_SELLER_WEBSITE = "https://motoxplus.com";
export const DEFAULT_SELLER_SUPPORT_EMAIL = "support@motoxplus.com";

export interface SellerInvoiceInfo {
  legalName: string;
  gstin: string;
  address: string;
  stateName: string;
  stateCode: string;
  registrationType: string;
  website: string;
  supportEmail: string;
}

/**
 * Client-safe seller configuration built from NEXT_PUBLIC_* env vars with
 * Form GST REG-06 defaults. Server components can call `getSellerInvoiceInfo()`
 * from `@/lib/tax/seller-state` to also include server-side `SELLER_STATE_CODE`
 * and DB `Setting` overrides.
 */
export function getFallbackSellerInfo(sellerStateOverride?: string | null): SellerInvoiceInfo {
  const legalName =
    process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME?.trim() || DEFAULT_SELLER_LEGAL_NAME;
  const gstin =
    process.env.NEXT_PUBLIC_COMPANY_GSTIN?.trim() ||
    process.env.NEXT_PUBLIC_COMPANY_GST?.trim() ||
    DEFAULT_SELLER_GSTIN;
  const address =
    process.env.NEXT_PUBLIC_COMPANY_ADDRESS?.trim() || DEFAULT_SELLER_ADDRESS;

  const stateInfo = resolveGstStateInfo(
    sellerStateOverride?.trim() || DEFAULT_SELLER_STATE_CODE,
    gstin
  );

  const rawWebsite =
    process.env.NEXT_PUBLIC_COMPANY_WEBSITE?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    DEFAULT_SELLER_WEBSITE;
  const website = /^https?:\/\//i.test(rawWebsite)
    ? rawWebsite
    : `https://${rawWebsite}`;

  const supportEmail =
    process.env.NEXT_PUBLIC_COMPANY_SUPPORT_EMAIL?.trim() ||
    DEFAULT_SELLER_SUPPORT_EMAIL;

  return {
    legalName,
    gstin,
    address,
    stateName: stateInfo.stateName,
    stateCode: stateInfo.stateCode || DEFAULT_SELLER_STATE_CODE,
    registrationType: DEFAULT_SELLER_REGISTRATION_TYPE,
    website,
    supportEmail,
  };
}
