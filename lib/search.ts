// Simple search used by the admin lists and the home page: every word typed must appear in
// one of the fields (case-insensitive). Phone numbers match with or without dashes/spaces.

const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFC")
const digits = (s: string) => s.replace(/[\s\-().+]/g, "")

export function matchesSearch(query: string, fields: unknown[]): boolean {
  const words = norm(query).trim().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = fields.map(norm).join(" \u0001 ")
  const hayDigits = digits(hay)
  return words.every(w => hay.includes(w) || (/^[\d\s\-().+]+$/.test(w) && hayDigits.includes(digits(w))))
}
