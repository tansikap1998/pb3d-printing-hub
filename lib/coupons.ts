// Discount codes and promotions (pure functions, usable on the server and in the browser).
// The shop manages them in the admin page; they are kept as JSON in the Settings tab under "coupons".

export type CouponScope = "all" | "shop" | "print"

export interface Coupon {
  code: string            // what the customer types, upper case, A–Z 0–9 - _
  pct: number             // percent off, 1–100
  maxBaht: number         // most it can take off one order, 0 = no cap
  minSpend: number        // order (eligible items) must reach this, 0 = any
  expiresAt: string       // ISO time; the code stops working at this moment
  active: boolean         // the shop can switch a code off without deleting it
  banner: boolean         // show it on the website as a promotion with a copy button
  scope: CouponScope      // ready-made products, 3D printing orders, or both
  excludeItemIds: string[] // Shopee item ids of ready-made products that never get the discount
  note: string            // short text for customers, e.g. "โปรปีใหม่"
}

export const COUPONS_KEY = "coupons"
export const IKEA_BOARD_ITEM_ID = "44460540134" // IKEA SKÅDIS Pegboard (genuine), all options

/** Used until the shop saves its own list: the new-year code. Ends 30 Jan 2027 00:00 Bangkok time. */
export const DEFAULT_COUPONS: Coupon[] = [{
  code: "NEWYEAR25", pct: 25, maxBaht: 100, minSpend: 0, expiresAt: "2027-01-29T17:00:00.000Z",
  active: true, banner: true, scope: "all", excludeItemIds: [IKEA_BOARD_ITEM_ID], note: "โปรปีใหม่",
}]

export const normalizeCode = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, "")
const CODE_RE = /^[A-Z0-9_-]{3,30}$/
const num = (v: unknown, min: number, max: number, dflt: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : dflt
}

export function sanitizeCoupon(c: any): Coupon | null {
  const code = normalizeCode(c?.code)
  if (!CODE_RE.test(code)) return null
  const t = Date.parse(String(c?.expiresAt ?? ""))
  if (!Number.isFinite(t)) return null
  return {
    code,
    pct: num(c?.pct, 1, 100, 10),
    maxBaht: num(c?.maxBaht, 0, 100000, 0),
    minSpend: num(c?.minSpend, 0, 1000000, 0),
    expiresAt: new Date(t).toISOString(),
    active: c?.active !== false,
    banner: c?.banner === true,
    scope: c?.scope === "shop" || c?.scope === "print" ? c.scope : "all",
    excludeItemIds: (Array.isArray(c?.excludeItemIds) ? c.excludeItemIds : [])
      .map((x: unknown) => String(x).trim()).filter((x: string) => /^\d{5,20}$/.test(x)).slice(0, 200),
    note: String(c?.note ?? "").trim().slice(0, 80),
  }
}

/** Clean a list from the admin page or the sheet; later duplicates of a code are dropped. */
export function sanitizeCoupons(list: unknown): Coupon[] {
  const out: Coupon[] = []
  for (const c of Array.isArray(list) ? list.slice(0, 100) : []) {
    const s = sanitizeCoupon(c)
    if (s && !out.some(o => o.code === s.code)) out.push(s)
  }
  return out
}

export const isLive = (c: Coupon, now = Date.now()) => c.active && Date.parse(c.expiresAt) > now

export type CouponCheck =
  | { ok: true; coupon: Coupon; discount: number; eligible: number }
  | { ok: false; error: string; errorEn: string }

/**
 * Work out the discount for one order. `eligible` is the amount the discount applies to
 * (products not excluded, without shipping). The discount is rounded down to whole baht.
 */
export function checkCoupon(coupons: Coupon[], rawCode: unknown, kind: "shop" | "print", eligible: number, now = Date.now()): CouponCheck {
  const code = normalizeCode(rawCode)
  const c = coupons.find(x => x.code === code)
  if (!c || !c.active) return { ok: false, error: "ไม่พบโค้ดส่วนลดนี้", errorEn: "This code does not exist" }
  if (Date.parse(c.expiresAt) <= now) return { ok: false, error: "โค้ดนี้หมดอายุแล้ว", errorEn: "This code has expired" }
  if (c.scope !== "all" && c.scope !== kind)
    return c.scope === "shop"
      ? { ok: false, error: "โค้ดนี้ใช้กับสินค้าพร้อมขายเท่านั้น", errorEn: "This code is for ready-made products only" }
      : { ok: false, error: "โค้ดนี้ใช้กับงานรับพิมพ์ 3D เท่านั้น", errorEn: "This code is for 3D printing orders only" }
  const base = Math.max(0, Math.round(eligible * 100) / 100)
  if (base <= 0) return { ok: false, error: "สินค้าในตะกร้าไม่ร่วมรายการกับโค้ดนี้", errorEn: "Nothing in this order can use this code" }
  if (c.minSpend > 0 && base < c.minSpend)
    return { ok: false, error: `ต้องสั่งสินค้าที่ร่วมรายการครบ ฿${c.minSpend.toLocaleString()}`, errorEn: `Spend ฿${c.minSpend.toLocaleString()} or more on eligible items` }
  let d = Math.floor(base * c.pct / 100)
  if (c.maxBaht > 0) d = Math.min(d, c.maxBaht)
  d = Math.min(d, Math.floor(base))
  if (d <= 0) return { ok: false, error: "ยอดสั่งน้อยเกินไปสำหรับโค้ดนี้", errorEn: "The order is too small for this code" }
  return { ok: true, coupon: c, discount: d, eligible: base }
}

export const couponSummary = (c: Pick<Coupon, "pct" | "maxBaht">) =>
  `ลด ${c.pct}%${c.maxBaht > 0 ? ` สูงสุด ฿${c.maxBaht.toLocaleString()}` : ""}`
export const couponSummaryEn = (c: Pick<Coupon, "pct" | "maxBaht">) =>
  `${c.pct}% off${c.maxBaht > 0 ? `, up to ฿${c.maxBaht.toLocaleString()}` : ""}`

/** The order line for a discount; `code` marks which code the order used (one use per account). */
export const discountItem = (c: Coupon, amount: number) => ({
  key: "discount", label: `ส่วนลด ${c.code}`, detail: couponSummary(c), amount: -amount, code: c.code,
})

/** Public view of a coupon, for the promotion banner. */
export const publicCoupon = (c: Coupon) => ({
  code: c.code, pct: c.pct, maxBaht: c.maxBaht, minSpend: c.minSpend, expiresAt: c.expiresAt, scope: c.scope,
  note: c.note, excludeItemIds: c.excludeItemIds,
})
export type PublicCoupon = ReturnType<typeof publicCoupon>
