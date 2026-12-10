const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit > 0 ? `${TENS[ten]}-${ONES[unit]}` : TENS[ten];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return "";
  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));
  return parts.join(" ");
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";

  const parts: string[] = [];
  const crores = Math.floor(num / 10_000_000);
  const lakhs = Math.floor((num % 10_000_000) / 100_000);
  const thousands = Math.floor((num % 100_000) / 1_000);
  const rest = num % 1_000;

  if (crores > 0) {
    parts.push(`${crores >= 100 ? integerToIndianWords(crores) : twoDigitsToWords(crores)} Crore`);
  }
  if (lakhs > 0) {
    parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
  }
  if (thousands > 0) {
    parts.push(`${twoDigitsToWords(thousands)} Thousand`);
  }
  if (rest > 0) {
    parts.push(threeDigitsToWords(rest));
  }

  return parts.join(" ");
}

/**
 * Converts a monetary INR amount into Indian numbering-system words, e.g.
 * `3647` -> `"INR Three Thousand Six Hundred Forty-Seven Only"`.
 */
export function amountInWordsINR(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "INR Zero Only";
  const roundedPaise = Math.round(amount * 100);
  const rupees = Math.floor(roundedPaise / 100);
  const paise = roundedPaise % 100;

  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `INR ${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `INR ${rupeeWords} Only`;
}
