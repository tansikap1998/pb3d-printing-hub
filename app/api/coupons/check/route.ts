import { NextRequest, NextResponse } from "next/server"
import { applyCoupon, getCoupons } from "@/lib/couponServer"
import { normalizeCode } from "@/lib/coupons"
import { getQuoteConfig } from "@/lib/quoteConfigServer"
import { readWanted, priceLines, eligibleAmount } from "@/lib/shopPricing"
import { backendErrorResponse } from "@/lib/sheetsDb"

export const dynamic = "force-dynamic"

// POST { code, kind: "shop", items } or { code, kind: "print", amount } → { discount, label }
// A preview for the cart / quote page; the order routes check the code again.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const kind = b?.kind === "print" ? "print" : "shop"
  try {
    let eligible = 0
    if (kind === "shop") {
      const { cfg } = await getQuoteConfig()
      const priced = await priceLines(readWanted(b?.items), cfg)
      if ("missing" in priced) return NextResponse.json({ error: "มีสินค้าในตะกร้าที่ไม่ได้ขายแล้ว", errorEn: "Some items are no longer sold" }, { status: 409 })
      const c = (await getCoupons()).find(x => x.code === normalizeCode(b?.code))
      eligible = eligibleAmount(priced.lines, c?.excludeItemIds ?? [])
    } else {
      eligible = Math.max(0, Number(b?.amount) || 0)
    }
    const r = await applyCoupon(b?.code, kind, eligible)
    if (!r.ok) return NextResponse.json({ error: r.error, errorEn: r.errorEn, needLogin: r.needLogin }, { status: r.status })
    return NextResponse.json({ ok: true, code: r.coupon.code, discount: r.discount, label: r.item.detail, excludeItemIds: r.coupon.excludeItemIds, email: r.email })
  } catch (e) {
    return backendErrorResponse(e, "coupon check")
  }
}
