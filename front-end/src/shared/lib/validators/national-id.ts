// Iranian national ID (کد ملی) checksum. Note: this is NOT Luhn (Luhn is for bank cards);
// the national ID uses a weighted mod-11 check.
const fa = "۰۱۲۳۴۵۶۷۸۹", ar = "٠١٢٣٤٥٦٧٨٩";
export const normalizeDigits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (c) => String(fa.includes(c) ? fa.indexOf(c) : ar.indexOf(c)));

export function isValidNationalId(input: string): boolean {
  const id = normalizeDigits(input.trim());
  if (!/^\d{10}$/.test(id) || /^(\d)\1{9}$/.test(id)) return false;
  const sum = [...id.slice(0, 9)].reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = sum % 11;
  return Number(id[9]) === (r < 2 ? r : 11 - r);
}
