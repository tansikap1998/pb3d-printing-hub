import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { db, nowBangkok, backendErrorResponse } from "@/lib/sheetsDb"
import { listProducts } from "@/lib/shopeeStore"
import { withVariants } from "@/lib/shopVariants"
import { getQuoteConfig } from "@/lib/quoteConfigServer"
import { webPrice } from "@/lib/quoteConfig"
import { addDaysBangkok } from "@/lib/quotePricing"
import { notifyCustomer, notifyShop, orderSummaryHtml, orderNo, requestOrigin } from "@/lib/notify"

export const dynamic = "force-dynamic"

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")

// POST /api/shop-orders { items: [{ id, qty, note? }], customer, shippingMethod, notes } → { id }
// Ready-made products (the shop's Shopee list) bought on the website. Prices come from the
// product list on the server, never from the browser. The price is fixed, so the order goes
// straight to "waiting for payment".
export async function POST(req: NextRequest) {
  let b: any
  try { b = await req.json() } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) }
  const name = str(b?.customer?.name, 200), phone = str(b?.customer?.phone, 50), email = str(b?.customer?.email, 200)
  const shippingMethod = b?.shippingMethod === "postal" ? "postal" : "pickup"
  const address = str(b?.customer?.address, 1000) || (shippingMethod === "pickup" ? "รับที่ร้าน" : "")
  if (!name || !phone || !address)
    return NextResponse.json({ error: shippingMethod === "postal" ? "กรุณากรอกชื่อ เบอร์โทร และที่อยู่จัดส่ง" : "กรุณากรอกชื่อและเบอร์โทร" }, { status: 400 })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "อีเมลไม่ถูกต้อง" }, { status: 400 })
  const wanted = (Array.isArray(b?.items) ? b.items : []).slice(0, 30)
    .map((it: any) => ({ id: str(it?.id, 100), variant: str(it?.variant, 100), qty: Math.trunc(Number(it?.qty)), note: str(it?.note, 200) }))
    .filter((it: any) => it.id && it.qty >= 1 && it.qty <= 999)
  if (!wanted.length) return NextResponse.json({ error: "ตะกร้าว่าง" }, { status: 400 })

  try {
    const { cfg } = await getQuoteConfig()
    if (!cfg.shop.enabled) return NextResponse.json({ error: "ตอนนี้ร้านปิดการขายสินค้าบนเว็บ กรุณาสั่งผ่าน Shopee" }, { status: 409 })
    const products = new Map((await withVariants(await listProducts({ activeOnly: true }))).map(p => [p.id, p]))
    const lines: { name: string; qty: number; unit: number; note: string }[] = []
    for (const it of wanted) {
      const p = products.get(it.id)
      // a product with options is priced by the option chosen
      const opt = p?.variants?.length ? p.variants.find(v => v.n === it.variant) : undefined
      const unit = p && (!p.variants?.length || opt) ? webPrice(opt ? opt.p : p.price, cfg) : null
      if (!p || unit === null) return NextResponse.json({ error: "มีสินค้าในตะกร้าที่ไม่ได้ขายแล้ว กรุณาลบออกแล้วลองใหม่", missing: it.id }, { status: 409 })
      lines.push({ name: opt?.n ? `${p.name} (${opt.n})` : p.name, qty: it.qty, unit, note: it.note })
    }
    const items: { key: string; label: string; detail: string; amount: number }[] = lines.map(l => ({
      key: "product", label: l.name.slice(0, 80), detail: `${l.qty} × ฿${l.unit.toLocaleString()}${l.note ? ` · ${l.note}` : ""}`.slice(0, 160), amount: l.qty * l.unit,
    }))
    const subtotal = items.reduce((s, it) => s + it.amount, 0)
    const freeShipping = shippingMethod === "postal" && cfg.shipping.freeOver > 0 && subtotal >= cfg.shipping.freeOver
    const shipping = shippingMethod === "postal" && !freeShipping ? cfg.shipping.postal : 0
    if (shippingMethod === "postal")
      items.push({ key: "shipping", label: "ค่าจัดส่ง", detail: freeShipping ? `ส่งฟรี (สั่งครบ ฿${cfg.shipping.freeOver.toLocaleString()})` : "พัสดุ", amount: shipping })
    const total = subtotal + shipping
    const days = cfg.leadTime.reviewDays + cfg.shop.printDays + (shippingMethod === "postal" ? cfg.leadTime.postalDays : 0)
    const notes = [
      "สินค้าพร้อมขายจากหน้าเว็บ:",
      ...lines.map(l => `• ${l.name} × ${l.qty}${l.note ? ` (${l.note})` : ""}`),
      str(b?.notes, 500) && `หมายเหตุลูกค้า: ${str(b?.notes, 500)}`,
    ].filter(Boolean).join("\n")

    const order = await db.orders.create({
      id: randomUUID(), created_at: nowBangkok(), status: "pending",
      customer_name: name, customer_email: email || null, customer_phone: phone, customer_address: address,
      file_name: lines.map(l => `${l.name} × ${l.qty}`).join(", ").slice(0, 255),
      technology: "SHOP", material: "สินค้าพร้อมขาย", color: lines.map(l => l.note).filter(Boolean).join(", ").slice(0, 255) || "-",
      quantity: lines.reduce((s, l) => s + l.qty, 0), infill: null, layer_height: null, notes,
      base_price: subtotal, total_price: total, estimate_price: total, price_items: JSON.stringify(items),
      expected_date: addDaysBangkok(new Date(), days), shipping_method: shippingMethod,
    } as any)
    const origin = requestOrigin(req)
    await Promise.all([
      notifyCustomer(order, origin),
      notifyShop(`ออเดอร์สินค้าพร้อมขาย #${orderNo(order.id)} รอชำระเงิน`, orderSummaryHtml(order), { href: `${origin}/admin`, label: "เปิดหน้าแอดมิน" }),
    ])
    return NextResponse.json({ id: order.id }, { status: 201 })
  } catch (e) {
    return backendErrorResponse(e, "create shop order")
  }
}
