/**
 * Official GST state/UT codes (the first two digits of a GSTIN). Used to
 * decide same-state (CGST+SGST) vs. inter-state (IGST) — comparing on the
 * code, not the raw string, because delivery addresses are free text
 * ("Haryana", "HARYANA", "HR", "delhi ", "NCT of Delhi" all mean the same
 * thing) and a naive string match would silently mis-tax an order whose
 * state was typed differently than the seller's. Andhra Pradesh/Telangana
 * use their current post-2017 codes (37/36); the legacy "28" pre-bifurcation
 * AP code is deliberately not mapped here — it's a taxpayer-record artifact,
 * not a current addressable state.
 */
export const GST_STATE_CODES: Record<string, string> = {
  "JAMMU AND KASHMIR": "01",
  "HIMACHAL PRADESH": "02",
  PUNJAB: "03",
  CHANDIGARH: "04",
  UTTARAKHAND: "05",
  HARYANA: "06",
  DELHI: "07",
  RAJASTHAN: "08",
  "UTTAR PRADESH": "09",
  BIHAR: "10",
  SIKKIM: "11",
  "ARUNACHAL PRADESH": "12",
  NAGALAND: "13",
  MANIPUR: "14",
  MIZORAM: "15",
  TRIPURA: "16",
  MEGHALAYA: "17",
  ASSAM: "18",
  "WEST BENGAL": "19",
  JHARKHAND: "20",
  ODISHA: "21",
  CHHATTISGARH: "22",
  "MADHYA PRADESH": "23",
  GUJARAT: "24",
  "DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "26",
  MAHARASHTRA: "27",
  KARNATAKA: "29",
  GOA: "30",
  LAKSHADWEEP: "31",
  KERALA: "32",
  "TAMIL NADU": "33",
  PUDUCHERRY: "34",
  "ANDAMAN AND NICOBAR ISLANDS": "35",
  TELANGANA: "36",
  "ANDHRA PRADESH": "37",
  LADAKH: "38",
};

/** Alternate spellings/abbreviations/old names, normalized to a canonical key above. */
const ALIASES: Record<string, string> = {
  "J AND K": "JAMMU AND KASHMIR",
  JK: "JAMMU AND KASHMIR",
  HP: "HIMACHAL PRADESH",
  PB: "PUNJAB",
  CH: "CHANDIGARH",
  UK: "UTTARAKHAND",
  UA: "UTTARAKHAND",
  UTTARANCHAL: "UTTARAKHAND",
  HR: "HARYANA",
  DL: "DELHI",
  "NCT OF DELHI": "DELHI",
  "NEW DELHI": "DELHI",
  "NATIONAL CAPITAL TERRITORY OF DELHI": "DELHI",
  RJ: "RAJASTHAN",
  UP: "UTTAR PRADESH",
  BR: "BIHAR",
  SK: "SIKKIM",
  AR: "ARUNACHAL PRADESH",
  NL: "NAGALAND",
  MN: "MANIPUR",
  MZ: "MIZORAM",
  TR: "TRIPURA",
  ML: "MEGHALAYA",
  AS: "ASSAM",
  WB: "WEST BENGAL",
  JH: "JHARKHAND",
  OD: "ODISHA",
  OR: "ODISHA",
  ORISSA: "ODISHA",
  CG: "CHHATTISGARH",
  CT: "CHHATTISGARH",
  MP: "MADHYA PRADESH",
  GJ: "GUJARAT",
  DNH: "DADRA AND NAGAR HAVELI AND DAMAN AND DIU",
  DD: "DADRA AND NAGAR HAVELI AND DAMAN AND DIU",
  "DADRA AND NAGAR HAVELI": "DADRA AND NAGAR HAVELI AND DAMAN AND DIU",
  "DAMAN AND DIU": "DADRA AND NAGAR HAVELI AND DAMAN AND DIU",
  MH: "MAHARASHTRA",
  KA: "KARNATAKA",
  GA: "GOA",
  LD: "LAKSHADWEEP",
  KL: "KERALA",
  TN: "TAMIL NADU",
  PY: "PUDUCHERRY",
  PONDICHERRY: "PUDUCHERRY",
  AN: "ANDAMAN AND NICOBAR ISLANDS",
  "ANDAMAN AND NICOBAR": "ANDAMAN AND NICOBAR ISLANDS",
  TS: "TELANGANA",
  TG: "TELANGANA",
  AP: "ANDHRA PRADESH",
  LA: "LADAKH",
};

function normalizeKey(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/&/g, "AND")
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ");
}

/** Canonical display names keyed by 2-digit GST state/UT code. */
export const GST_STATE_NAMES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

/** Resolves a 2-digit GST state code (e.g. "07" or "7") to its canonical state name, or null. */
export function getGstStateNameByCode(code: string): string | null {
  const trimmed = code.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const padded = trimmed.padStart(2, "0");
  return GST_STATE_NAMES[padded] ?? null;
}

/** Resolves free-text state input to its 2-digit GST state code, or null if unrecognized. */
export function resolveGstStateCode(input: string | null | undefined): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const key = normalizeKey(input);
  if (GST_STATE_CODES[key]) return GST_STATE_CODES[key];
  const aliased = ALIASES[key];
  if (aliased) return GST_STATE_CODES[aliased] ?? null;
  return null;
}

export interface ResolvedGstStateInfo {
  stateName: string;
  stateCode: string | null;
  formatted: string;
}

/**
 * Resolves a state name/code (and optional GSTIN prefix fallback) into a
 * display-ready state name, 2-digit code, and `"<State> (<Code>)"` label.
 */
export function resolveGstStateInfo(
  stateOrCode?: string | null,
  gstin?: string | null
): ResolvedGstStateInfo {
  const raw = stateOrCode?.trim() ?? "";
  let stateCode: string | null = null;
  let stateName = raw;

  if (raw) {
    const codeFromName = resolveGstStateCode(raw);
    if (codeFromName) {
      stateCode = codeFromName;
      stateName = GST_STATE_NAMES[codeFromName] ?? raw;
    } else if (/^\d{1,2}$/.test(raw)) {
      const padded = raw.padStart(2, "0");
      const nameFromCode = GST_STATE_NAMES[padded];
      if (nameFromCode) {
        stateCode = padded;
        stateName = nameFromCode;
      }
    }
  }

  if (!stateCode && gstin) {
    const gstPrefix = gstin.trim().slice(0, 2);
    if (/^\d{2}$/.test(gstPrefix) && GST_STATE_NAMES[gstPrefix]) {
      stateCode = gstPrefix;
      if (!stateName) {
        stateName = GST_STATE_NAMES[gstPrefix];
      }
    }
  }

  const formatted =
    stateName && stateCode
      ? `${stateName} (${stateCode})`
      : stateName || (stateCode ? `State Code ${stateCode}` : "—");

  return { stateName: stateName || "—", stateCode, formatted };
}
