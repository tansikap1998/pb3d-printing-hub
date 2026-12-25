import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { validateNewOrder } from "@/lib/orderInput"
import { db, nowBangkok, backendErrorResponse } from "@/lib/sheetsDb"
import { applyCoupon, hasCode } from "@/lib/couponServer"
import { notifyCustomer, notifyShop, orderSummaryHtml, orderNo, requestOrigin, orderFileIds } from "@/lib/notify"

export const dynamic = "force-dynamic"
export const maxDuration = 60 // e-mailing the shop with the customer's files attached

// POST /api/orders → { id }. The order id (a random UUID) is only ever returned to
// the customer who created it; it is what lets them open /checkout/<id> later.
export async function POST(req: NextRequest) {
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const v = validateNewOrder(body)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  try {
    const row: any = { ...v.row }
    // discount code: off the quote without shipping; the shop may still adjust the final price
    if (hasCode((body as any)?.coupon)) {
      let items: any[] = []
      try { items = JSON.parse(row.price_items || "[]") } catch {}
      const ship = items.filter(i => i?.key === "shipping").reduce((s, i) => s + Number(i.amount || 0), 0)
      const r = await applyCoupon((body as any).coupon, "print", Number(row.total_price) - ship)
      if (!r.ok) return NextResponse.json({ error: r.error, errorEn: r.errorEn, needLogin: r.needLogin }, { status: r.status })
      items.push(r.item)
      row.price_items = JSON.stringify(items)
      row.total_price = Math.round((Number(row.total_price) - r.discount) * 100) / 100
      row.estimate_price = row.total_price
      row.customer_email = r.email
    }
    const order = await db.orders.create({ ...row, id: randomUUID(), created_at: nowBangkok() })
    const origin = requestOrigin(req)
    await Promise.all([
      notifyCustomer(order, origin),
      notifyShop(`ออเดอร์ใหม่ #${orderNo(order.id)} รอตรวจไฟล์`, orderSummaryHtml(order), { href: `${origin}/admin`, label: "เปิดหน้าแอดมิน" }, orderFileIds(order)),
    ])
    return NextResponse.json({ id: order.id }, { status: 201 })
  } catch (e) {
    return backendErrorResponse(e, "create order")
  }
}
