// Shop categories, worked out from the product name (the Shopee export has no category).
// The first rule that matches wins; anything else goes to "other".

export type CategoryId = "board" | "gaming" | "audio" | "desk" | "kitchen" | "gift" | "tools" | "other"

/** Shown in this order. */
export const CATEGORIES: { id: CategoryId; th: string; en: string }[] = [
  { id: "board", th: "Pegboard & ขาตั้ง", en: "Pegboards & stands" },
  { id: "desk", th: "จัดโต๊ะ & เก็บของ", en: "Desk & storage" },
  { id: "audio", th: "หูฟัง & ที่ชาร์จ", en: "Headphones & chargers" },
  { id: "gaming", th: "เกม & จอย", en: "Gaming" },
  { id: "kitchen", th: "กาแฟ & ครัว", en: "Coffee & kitchen" },
  { id: "gift", th: "ของขวัญ & ของเล่น", en: "Gifts & toys" },
  { id: "tools", th: "งานช่าง & DIY", en: "Tools & DIY" },
]
export const OTHER = { id: "other" as const, th: "อื่นๆ", en: "Other" }

const RULES: [CategoryId, RegExp][] = [
  ["gaming", /จอย|xbox|ps5|playstation|nintendo|joy-?con|controller/i],
  ["board", /pegboard\s*(?:ของแท้|ตั้งโต๊ะ|\d+x\d+)|mini pegboard|บอร์ดจัดระเบียบ|ขาตั้ง/i],
  ["kitchen", /กาแฟ|coffee|nespresso|มัทฉะ|matcha|chasen/i],
  ["gift", /squid|หมากเก็บ|gonggi|เหรียญ|coin|ยาดม|ของขวัญ|พวงกุญแจ/i],
  ["desk", /ตะขอ|หมุด/],
  ["audio", /หูฟัง|headphone|usb|smartwatch|แท่นชาร์จ|นาฬิกาข้อมือ/i],
  ["tools", /สว่าน|drill|คีม|กล่องใส่น็อต|ถ่าน|battery/i],
  ["desk", /กล่อง|คลิป|ปากกา|ชั้นวาง|เมาส์|คีย์บอร์ด|โมเดล|นาฬิกา/],
]

export function categoryOf(name: string): CategoryId {
  return RULES.find(([, re]) => re.test(name))?.[0] ?? "other"
}
/** Made for IKEA SKÅDIS pegboards (hooks, holders and boards that fit them). */
export const forSkadis = (name: string) => /sk[åa]dis|pegboard/i.test(name)
/** Order for "recommended": pegboards and stands first, then other SKÅDIS add-ons, then the rest. */
export const featuredRank = (name: string) => (categoryOf(name) === "board" ? 2 : forSkadis(name) ? 1 : 0)
