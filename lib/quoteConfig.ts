// Customer-quote settings: rates, materials, colours, add-ons, rush, lead time and
// payment details. Stored as JSON in the Google Sheet "Settings" tab (key
// "quoteConfig") and edited from the admin page, so prices change without code.

import type { Material } from "./priceCalculator"

export interface MaterialCfg {
  id: Material
  name: string
  /** what it is good for, shown to customers */
  desc: string
  enabled: boolean
  /** ฿ per gram for the first `bulkFromG` grams of the order, then `bulkPerG` */
  perG: number
  bulkPerG: number
  bulkFromG: number
  /** ฿ per hour of printing (0 = priced by weight only) */
  machinePerHour: number
  /** colour ids this material comes in ([] = every colour the shop has on) */
  colors: string[]
}

export interface ColorCfg { id: string; name: string; hex: string; enabled: boolean }

export interface FinishAddon {
  enabled: boolean
  label: string
  desc: string
  /** % of the print price … */
  pct: number
  /** … but at least this much per piece */
  minPerPiece: number
  /** extra working days */
  extraDays: number
}

export interface QuoteConfig {
  materials: MaterialCfg[]
  colors: ColorCfg[]
  infillOptions: number[]
  defaultInfill: number
  /** smallest order (print price) in ฿ */
  minOrder: number
  /** shortest job in hours: below this the quantity is raised automatically (0 = off) */
  minPrintHours: number
  addons: {
    sanding: FinishAddon
    painting: FinishAddon
    multiColor: { enabled: boolean; label: string; desc: string; perExtraColor: number }
  }
  rush: { enabled: boolean; label: string; pct: number; maxPrintHours: number }
  leadTime: { reviewDays: number; printHoursPerDay: number; postalDays: number }
  /** freeOver: parcels ship free when the order (before shipping) reaches this many ฿ (0 = never) */
  shipping: { postal: number; freeOver: number }
  payment: {
    promptpayId: string
    bankName: string
    bankAccount: string
    accountName: string
    shopeeEnabled: boolean
    shopeeUrl: string
    shopeeUnitPrice: number
  }
  /** shopEmail: one or more addresses, comma-separated; each gets the shop notifications */
  contact: { shopEmail: string; lineUrl: string }
  /** ready-made products (the Shopee list) sold on the website: price = Shopee price − webDiscountPct % */
  shop: { enabled: boolean; webDiscountPct: number; printDays: number }
}

export const DEFAULT_QUOTE_CONFIG: QuoteConfig = {
  materials: [
    { id: "PLA", name: "PLA", desc: "ใช้งานทั่วไป ของตกแต่ง โมเดล ต้นแบบ · พิมพ์ง่าย สีสวย ไม่ทนร้อน", enabled: true,
      perG: 3, bulkPerG: 1.5, bulkFromG: 250, machinePerHour: 0, colors: [] },
    { id: "PLAMatte", name: "PLA Matte (ผิวด้าน)", desc: "PLA ผิวด้านเนียน ไม่เงา สีพาสเทลสวย เห็นเส้นชั้นน้อย สำหรับของตกแต่ง ของขวัญ โมเดล", enabled: true,
      perG: 3, bulkPerG: 1.5, bulkFromG: 250, machinePerHour: 0, colors: ["pink", "orange", "yellow", "sky", "lightblue", "white", "cream"] },
    { id: "PETG", name: "PETG", desc: "ชิ้นส่วนใช้งานจริง ทนแรงกระแทก ทนความชื้นและความร้อนกว่า PLA", enabled: true,
      perG: 3, bulkPerG: 1.5, bulkFromG: 250, machinePerHour: 0, colors: [] },
    { id: "TPU", name: "TPU (ยืดหยุ่น)", desc: "ยางยืดหยุ่น ซีล กันกระแทก เคสมือถือ สายรัด", enabled: true,
      perG: 3.6, bulkPerG: 3.6, bulkFromG: 0, machinePerHour: 40.5, colors: ["neongreen", "white", "black", "emerald", "lightpink"] },
    // ── special materials ──
    { id: "TPU85A", name: "TPU 85A (นิ่มพิเศษ)", desc: "ยางนิ่มกว่า TPU ปกติ ยืดและงอได้มาก เช่น ปลอกจับ ซีล ยางรอง ของเล่นนิ่ม · พิมพ์ช้ากว่า", enabled: true,
      perG: 4.5, bulkPerG: 4.5, bulkFromG: 0, machinePerHour: 40.5, colors: [] },
    { id: "ASA", name: "ASA", desc: "ทนแดดและ UV ไม่ซีดไม่กรอบ สำหรับงานกลางแจ้ง ชิ้นส่วนรถ", enabled: true,
      perG: 3.6, bulkPerG: 3.6, bulkFromG: 0, machinePerHour: 40.5, colors: ["black", "blue"] },
    { id: "Nylon", name: "PA (Nylon)", desc: "เหนียว ทนสึก ลื่น สำหรับเฟือง บูช ข้อต่อที่ขยับบ่อย", enabled: true,
      perG: 5, bulkPerG: 5, bulkFromG: 0, machinePerHour: 40.5, colors: ["clear"] },
    { id: "PACF", name: "PA-CF (ไนลอนผสมคาร์บอน)", desc: "แข็งแรงที่สุด ทนร้อน ไม่บิด ผิวดำด้าน สำหรับชิ้นส่วนรับแรง ขายึด อะไหล่", enabled: true,
      perG: 6, bulkPerG: 6, bulkFromG: 0, machinePerHour: 40.5, colors: ["black"] },   // filament ฿4,500/kg + failed prints
    { id: "CarbonFiber", name: "Carbon Fiber (PLA-CF)", desc: "แข็ง เบา ผิวดำด้านสวย สำหรับงานโชว์และชิ้นส่วนที่ต้องแข็ง ไม่ต้องทนร้อนมาก", enabled: true,
      perG: 4.5, bulkPerG: 4.5, bulkFromG: 0, machinePerHour: 40.5, colors: ["black"] },
    { id: "PETGCF", name: "PETG-CF", desc: "แข็งกว่า PETG ทนความชื้น ผิวด้าน สำหรับชิ้นส่วนใช้งานจริง", enabled: false,
      perG: 4.5, bulkPerG: 4.5, bulkFromG: 0, machinePerHour: 40.5, colors: ["black"] },
    { id: "PC", name: "PC (Polycarbonate)", desc: "ทนร้อนสูงและทนแรงกระแทกมาก สำหรับงานวิศวกรรม", enabled: false,
      perG: 5, bulkPerG: 5, bulkFromG: 0, machinePerHour: 40.5, colors: [] },
    { id: "ABS", name: "ABS", desc: "ทนร้อน ใช้ในรถหรือใกล้ความร้อน", enabled: false,
      perG: 2.7, bulkPerG: 2.7, bulkFromG: 0, machinePerHour: 40.5, colors: [] },
  ],
  colors: [
    { id: "white", name: "ขาว", hex: "#ffffff", enabled: true },
    { id: "black", name: "ดำ", hex: "#1f1f1f", enabled: true },
    { id: "grey", name: "เทา", hex: "#808080", enabled: true },
    { id: "red", name: "แดง", hex: "#ef4444", enabled: true },
    { id: "blue", name: "น้ำเงิน", hex: "#3b82f6", enabled: true },
    { id: "green", name: "เขียว", hex: "#22c55e", enabled: true },
    { id: "yellow", name: "เหลือง", hex: "#eab308", enabled: true },
    { id: "orange", name: "ส้ม", hex: "#f97316", enabled: true },
    { id: "purple", name: "ม่วง", hex: "#a855f7", enabled: true },
    { id: "silver", name: "เงิน", hex: "#c0c0c0", enabled: true },
    { id: "neongreen", name: "เขียวนีออน", hex: "#7cff3a", enabled: true },
    { id: "emerald", name: "เขียวมรกต", hex: "#059669", enabled: true },
    { id: "pink", name: "ชมพู", hex: "#f472b6", enabled: true },
    { id: "lightpink", name: "ชมพูอ่อน", hex: "#fbcfe8", enabled: true },
    { id: "sky", name: "ฟ้า", hex: "#38bdf8", enabled: true },
    { id: "lightblue", name: "ฟ้าอ่อน", hex: "#bae6fd", enabled: true },
    { id: "cream", name: "ครีม", hex: "#f5ecd7", enabled: true },
    { id: "clear", name: "ใส", hex: "#e8eef2", enabled: true },
  ],
  infillOptions: [15, 30, 50, 100],
  defaultInfill: 15,
  minOrder: 59,
  minPrintHours: 1,
  addons: {
    sanding: { enabled: false, label: "ขัดผิว", desc: "ขัดเส้นชั้นพิมพ์ให้เรียบขึ้น", pct: 30, minPerPiece: 50, extraDays: 1 },
    painting: { enabled: false, label: "ทำสี", desc: "พ่นหรือทาสีตามที่ตกลง (แจ้งรายละเอียดในหมายเหตุ)", pct: 60, minPerPiece: 100, extraDays: 2 },
    multiColor: { enabled: true, label: "หลายสี", desc: "เลือกหลายสีในชิ้นงานเดียว", perExtraColor: 20 },
  },
  rush: { enabled: true, label: "งานด่วน (ได้ภายใน 1 วัน)", pct: 50, maxPrintHours: 16 },
  leadTime: { reviewDays: 1, printHoursPerDay: 16, postalDays: 2 },
  shipping: { postal: 45, freeOver: 200 },
  payment: {
    promptpayId: "",
    bankName: "กรุงศรีอยุธยา (Krungsri)",
    bankAccount: "5981153600",
    accountName: "รัชณีย์กร บุญหล้า",
    shopeeEnabled: true,
    shopeeUrl: "https://shopee.co.th/product/9883965/24267343976",
    shopeeUnitPrice: 59,
  },
  contact: { shopEmail: "", lineUrl: "https://lin.ee/R8Vd7q5" },
  shop: { enabled: true, webDiscountPct: 5, printDays: 2 },
}

/** "a@x.com, b@y.com" → valid, de-duplicated addresses (at most 10). */
export function shopEmailList(v: string): string[] {
  const out: string[] = []
  for (const e of String(v || "").split(/[\s,;]+/)) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !out.some(x => x.toLowerCase() === e.toLowerCase())) out.push(e)
  }
  return out.slice(0, 10)
}

const n = (v: unknown, d: number, lo = 0, hi = 1e9) => {
  const x = typeof v === "number" ? v : Number(v)
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d
}
const s = (v: unknown, d: string, max = 300) => (typeof v === "string" ? v.slice(0, max) : d)
const b = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d)
const obj = (v: unknown) => (v && typeof v === "object" ? (v as any) : {})

/** Merge saved settings over the defaults, clamping every value. Unknown materials are dropped. */
export function sanitizeQuoteConfig(input: unknown): QuoteConfig {
  const i = obj(input), D = DEFAULT_QUOTE_CONFIG
  const savedMats: any[] = Array.isArray(i.materials) ? i.materials : []
  const materials = D.materials.map(dm => {
    const m = obj(savedMats.find(x => x?.id === dm.id))
    return {
      id: dm.id, name: s(m.name, dm.name, 60), desc: s(m.desc, dm.desc), enabled: b(m.enabled, dm.enabled),
      perG: n(m.perG, dm.perG, 0, 1000), bulkPerG: n(m.bulkPerG, dm.bulkPerG, 0, 1000),
      bulkFromG: n(m.bulkFromG, dm.bulkFromG, 0, 1e6), machinePerHour: n(m.machinePerHour, dm.machinePerHour, 0, 10000),
      colors: Array.isArray(m.colors) ? Array.from(new Set((m.colors as unknown[]).filter((x): x is string => typeof x === "string" && /^[\w-]{1,30}$/.test(x)))).slice(0, 40) : dm.colors,
    }
  })
  if (!materials.some(m => m.enabled)) materials[0].enabled = true

  const savedColors: any[] = Array.isArray(i.colors) ? i.colors : []
  const colors = (savedColors.length ? savedColors : D.colors).slice(0, 40).map((c: any, k: number) => ({
    id: s(c?.id, `c${k}`, 30).replace(/[^\w-]/g, "") || `c${k}`,
    name: s(c?.name, `สี ${k + 1}`, 40),
    hex: /^#[0-9a-f]{6}$/i.test(c?.hex) ? c.hex : "#cccccc",
    enabled: b(c?.enabled, true),
  }))
  if (!colors.some(c => c.enabled)) colors[0].enabled = true

  const infill = Array.from(new Set<number>((Array.isArray(i.infillOptions) ? i.infillOptions : D.infillOptions)
    .map((x: unknown) => Math.round(n(x, -1, -1, 100))).filter((x: number) => x >= 5)))
    .sort((a, c) => a - c)
  const infillOptions = infill.length ? infill.slice(0, 8) : D.infillOptions
  const defaultInfill = infillOptions.includes(Math.round(n(i.defaultInfill, D.defaultInfill)))
    ? Math.round(n(i.defaultInfill, D.defaultInfill)) : infillOptions[0]

  const a = obj(i.addons)
  const finish = (v: any, d: FinishAddon): FinishAddon => ({
    enabled: b(v.enabled, d.enabled), label: s(v.label, d.label, 60), desc: s(v.desc, d.desc),
    pct: n(v.pct, d.pct, 0, 1000), minPerPiece: n(v.minPerPiece, d.minPerPiece, 0, 1e6), extraDays: Math.round(n(v.extraDays, d.extraDays, 0, 60)),
  })
  const mc = obj(a.multiColor), r = obj(i.rush), lt = obj(i.leadTime), sh = obj(i.shipping), p = obj(i.payment), c = obj(i.contact)
  const shopEmail = shopEmailList(s(c.shopEmail, D.contact.shopEmail, 1000)).join(", ")
  const url = (v: unknown, d: string) => { const t = s(v, d, 500).trim(); return /^https:\/\//.test(t) ? t : t ? d : "" }
  return {
    materials, colors, infillOptions, defaultInfill,
    minOrder: n(i.minOrder, D.minOrder, 0, 1e6),
    minPrintHours: n(i.minPrintHours, D.minPrintHours, 0, 48),
    addons: {
      sanding: finish(obj(a.sanding), D.addons.sanding),
      painting: finish(obj(a.painting), D.addons.painting),
      multiColor: { enabled: b(mc.enabled, D.addons.multiColor.enabled), label: s(mc.label, D.addons.multiColor.label, 60),
        desc: s(mc.desc, D.addons.multiColor.desc), perExtraColor: n(mc.perExtraColor, D.addons.multiColor.perExtraColor, 0, 1e6) },
    },
    rush: { enabled: b(r.enabled, D.rush.enabled), label: s(r.label, D.rush.label, 80), pct: n(r.pct, D.rush.pct, 0, 1000),
      maxPrintHours: n(r.maxPrintHours, D.rush.maxPrintHours, 0, 1000) },
    leadTime: { reviewDays: Math.round(n(lt.reviewDays, D.leadTime.reviewDays, 0, 60)),
      printHoursPerDay: n(lt.printHoursPerDay, D.leadTime.printHoursPerDay, 1, 24),
      postalDays: Math.round(n(lt.postalDays, D.leadTime.postalDays, 0, 60)) },
    shipping: { postal: n(sh.postal, D.shipping.postal, 0, 1e5), freeOver: n(sh.freeOver, D.shipping.freeOver, 0, 1e6) },
    payment: {
      promptpayId: s(p.promptpayId, D.payment.promptpayId, 20).replace(/[^\d]/g, ""),
      bankName: s(p.bankName, D.payment.bankName, 80), bankAccount: s(p.bankAccount, D.payment.bankAccount, 30),
      accountName: s(p.accountName, D.payment.accountName, 100),
      shopeeEnabled: b(p.shopeeEnabled, D.payment.shopeeEnabled), shopeeUrl: url(p.shopeeUrl, D.payment.shopeeUrl),
      shopeeUnitPrice: n(p.shopeeUnitPrice, D.payment.shopeeUnitPrice, 1, 1e5),
    },
    contact: { shopEmail, lineUrl: url(c.lineUrl, D.contact.lineUrl) },
    shop: { enabled: b(obj(i.shop).enabled, D.shop.enabled), webDiscountPct: n(obj(i.shop).webDiscountPct, D.shop.webDiscountPct, 0, 90),
      printDays: Math.round(n(obj(i.shop).printDays, D.shop.printDays, 0, 60)) },
  }
}

/** The shop's colours (turned on) that a material comes in; all of them when the material has no list. */
export function colorsForMaterial(cfg: QuoteConfig, materialId: string): ColorCfg[] {
  const on = cfg.colors.filter(c => c.enabled)
  const allowed = cfg.materials.find(m => m.id === materialId)?.colors ?? []
  const list = allowed.length ? on.filter(c => allowed.includes(c.id)) : on
  return list.length ? list : on
}

/** Website price of a ready-made product: the Shopee price less the web discount, whole baht. */
export function webPrice(shopeePrice: number | null | undefined, cfg: QuoteConfig): number | null {
  if (!(Number(shopeePrice) > 0)) return null
  return Math.max(1, Math.floor(Number(shopeePrice) * (1 - cfg.shop.webDiscountPct / 100)))
}
