// Discount codes on the server: the list in the Settings tab, and the one-use-per-account check.
import { db } from "./sheetsDb"
import { COUPONS_KEY, DEFAULT_COUPONS, sanitizeCoupons, checkCoupon, discountItem, normalizeCode, type Coupon } from "./coupons"
import { customerEmail } from "./customerAuth"

let cache: { at: number; list: Coupon[] } | null = null

export async function getCoupons({ fresh = false } = {}): Promise<Coupon[]> {
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.list
  let list = DEFAULT_COUPONS
  try {
    const raw = await db.settings.get(COUPONS_KEY)
    if (raw) list = sanitizeCoupons(JSON.parse(raw))
  } catch { /* not saved yet: the default list */ }
  cache = { at: Date.now(), list }
  return list
}
export async function saveCoupons(list: Coupon[]) {
  await db.settings.set(COUPONS_KEY, JSON.stringify(list))
  cache = { at: Date.now(), list }
}

/** Has this e-mail already used the code on an order that was not cancelled? */
export async function codeUsedBy(email: string, code: string): Promise<boolean> {
  const orders = await db.orders.list()
  return orders.some(o => {
    if (String(o.customer_email || "").toLowerCase() !== email || o.status === "cancelled") return false
    try { return (JSON.parse(o.price_items || "[]") as any[]).some(i => i?.key === "discount" && i?.code === code) }
    catch { return false }
  })
}

export type AppliedCoupon =
  | { ok: true; email: string; discount: number; item: ReturnType<typeof discountItem>; coupon: Coupon }
  | { ok: false; status: number; error: string; errorEn: string; needLogin?: boolean }

/** Check a code for the signed-in customer and work out the discount. */
export async function applyCoupon(rawCode: unknown, kind: "shop" | "print", eligible: number): Promise<AppliedCoupon> {
  const email = customerEmail()
  if (!email) return { ok: false, status: 401, needLogin: true, error: "กรุณาเข้าสู่ระบบด้วยอีเมลก่อนใช้โค้ดส่วนลด", errorEn: "Please sign in with your e-mail to use a discount code" }
  const r = checkCoupon(await getCoupons(), rawCode, kind, eligible)
  if (!r.ok) return { ok: false, status: 409, error: r.error, errorEn: r.errorEn }
  if (await codeUsedBy(email, r.coupon.code))
    return { ok: false, status: 409, error: "บัญชีนี้ใช้โค้ดนี้ไปแล้ว", errorEn: "This account has already used this code" }
  return { ok: true, email, discount: r.discount, item: discountItem(r.coupon, r.discount), coupon: r.coupon }
}

export const hasCode = (v: unknown) => normalizeCode(v).length > 0
