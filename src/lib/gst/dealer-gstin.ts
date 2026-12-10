import type { Prisma } from "@prisma/client";
import { isWellFormedGstin, normalizeGstin } from "./gstin";
import { verifyGstin } from "./verify-gstin";

/**
 * Optional GSTIN handling for dealer registration and conversion:
 * - When null/undefined/blank, normalizes `gstNumber` to `null` (safe for PostgreSQL `@unique`)
 *   with verification fields reset.
 * - When provided, validates syntax + checksum and runs the live GST registry check.
 *
 * Messages mention "GST" so form error mappers place them on the GSTIN field.
 */
export type DealerGstinResult =
  | { ok: true; gstin: string | null; dealerFields: Pick<Prisma.DealerUncheckedCreateInput, DealerGstinField> }
  | { ok: false; error: string; status: number };

type DealerGstinField =
  | "gstNumber"
  | "gstVerified"
  | "gstVerifiedAt"
  | "gstVerificationStatus"
  | "gstVerificationSource"
  | "gstLegalName"
  | "gstTradeName"
  | "gstRegistrationStatus"
  | "gstPrincipalAddress"
  | "gstLastCheckedAt"
  | "gstCheckAttempts";

const EMPTY_DEALER_GST_FIELDS: Pick<Prisma.DealerUncheckedCreateInput, DealerGstinField> = {
  gstNumber: null,
  gstVerified: false,
  gstVerifiedAt: null,
  gstVerificationStatus: null,
  gstVerificationSource: null,
  gstLegalName: null,
  gstTradeName: null,
  gstRegistrationStatus: null,
  gstPrincipalAddress: null,
  gstLastCheckedAt: null,
  gstCheckAttempts: 0,
};

export async function checkDealerGstin(
  raw: string | null | undefined,
  verify = verifyGstin
): Promise<DealerGstinResult> {
  const gstin = normalizeGstin(raw);
  if (!gstin) {
    return { ok: true, gstin: null, dealerFields: { ...EMPTY_DEALER_GST_FIELDS } };
  }
  if (!isWellFormedGstin(gstin)) return { ok: false, error: "Invalid GST number", status: 400 };

  const check = await verify(gstin);
  if (check.status === "INVALID") {
    return { ok: false, error: "This GST number is not registered on the GST portal. Please check it.", status: 400 };
  }
  if (check.status === "INACTIVE") {
    const state = check.registrationStatus ? check.registrationStatus.toLowerCase() : "not active";
    return {
      ok: false,
      error: `This GST number is ${state} on the GST portal. Only an active GST registration can open a dealer account.`,
      status: 400,
    };
  }

  const verified = check.status === "VERIFIED";
  const now = new Date();
  return {
    ok: true,
    gstin,
    dealerFields: {
      gstNumber: gstin,
      gstVerified: verified,
      gstVerifiedAt: verified ? now : null,
      // PENDING = registry unreachable right now; backend-java GstinRecheckJob retries.
      gstVerificationStatus: check.status,
      gstVerificationSource: verified ? "GST_API" : null,
      gstLegalName: check.legalName,
      gstTradeName: check.tradeName,
      gstRegistrationStatus: check.registrationStatus,
      gstPrincipalAddress: check.principalAddress,
      gstLastCheckedAt: verified ? now : null,
      gstCheckAttempts: verified ? 1 : 0,
    },
  };
}
