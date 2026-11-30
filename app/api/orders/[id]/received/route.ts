import { NextRequest, NextResponse } from "next/server"
import { isUuid } from "@/lib/orderInput"
import { db, nowBangkok, backendErrorResponse } from "@/lib/sheetsDb"
import { notifyCustomer, notifyShop, orderNo, requestOrigin } from "@/lib/notify"

export const dynamic = "force-dynamic"

// POST /api/orders/:id/received — the customer confirms they got the work (only after it was shipped)
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isUuid(params.id)) return NextResponse.json({ error: "Not found" }, { status: 404 })
  try {
    const r = await db.orders.update(params.id, { status: "delivered", updated_at: nowBangkok() }, ["shipped"])
    if (r.conflict) return NextResponse.json({ error: "ยังกดรับสินค้าไม่ได้ ร้านยังไม่ได้จัดส่ง" }, { status: 409 })
    if (!r.order) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const origin = requestOrigin(req)
    await Promise.all([
      notifyCustomer(r.order, origin),
      notifyShop(`ลูกค้ายืนยันรับสินค้าแล้ว #${orderNo(params.id)}`, `<p>${String(r.order.customer_name).replace(/[<>&]/g, "")} กดยืนยันว่าได้รับงานแล้ว</p>`,
        { href: `${origin}/admin`, label: "เปิดหน้าแอดมิน" }),
    ])
    return NextResponse.json({ ok: true })
  } catch (e) {
    return backendErrorResponse(e, "order received")
  }
}
