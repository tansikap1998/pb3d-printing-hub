"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Minus, Plus, Trash2, Loader2, ShoppingCart, Store, Truck, Package } from "lucide-react"
import ThemeToggle from "@/components/ThemeToggle"
import { useLang, LangToggle } from "@/lib/i18n"
import { useCart, lineKey } from "@/lib/cart"
import { DEFAULT_QUOTE_CONFIG, webPrice, type QuoteConfig } from "@/lib/quoteConfig"
import type { ShopeeProduct } from "@/lib/shopee"
import CouponBox, { type AppliedDiscount } from "@/components/CouponBox"
import PromoBanner from "@/components/PromoBanner"

/** Cart + checkout for ready-made products. The server works out the prices again. */
export default function CartPage() {
  const router = useRouter()
  const { tr } = useLang()
  const cart = useCart()
  const [products, setProducts] = useState<ShopeeProduct[] | null>(null)
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const [shipping, setShipping] = useState<"pickup" | "postal">("pickup")
  const [customer, setCustomer] = useState({ name: "", phone: "", email: "", address: "" })
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [coupon, setCoupon] = useState<AppliedDiscount | null>(null)

  useEffect(() => {
    fetch("/api/shopee-products").then(r => (r.ok ? r.json() : { products: [] })).then(d => setProducts(d.products || [])).catch(() => setProducts([]))
    fetch("/api/quote-config").then(r => (r.ok ? r.json() : null)).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
  }, [])

  const rows = cart.lines.map(l => {
    const p = products?.find(x => x.id === l.id)
    const opt = p?.variants?.length ? p.variants.find(v => v.n === l.variant) : undefined
    const unit = p && cfg.shop.enabled && (!p.variants?.length || opt) ? webPrice(opt ? opt.p : p.price, cfg) : null
    return { ...l, key: lineKey(l), product: p, unit }
  })
  const missing = products !== null ? rows.filter(r => !r.product || r.unit === null) : []
  const subtotal = rows.reduce((s, r) => s + (r.unit ?? 0) * r.qty, 0)
  const free = shipping === "postal" && cfg.shipping.freeOver > 0 && subtotal >= cfg.shipping.freeOver
  const shipCost = shipping === "postal" && !free ? cfg.shipping.postal : 0
  const discount = coupon?.discount ?? 0
  const total = subtotal - discount + shipCost
  const couponPayload = { items: rows.map(r => ({ id: r.id, variant: r.variant, qty: r.qty })) }
  const valid = rows.length > 0 && !missing.length && customer.name.trim() && customer.phone.trim() && (shipping === "pickup" || customer.address.trim())

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true); setError("")
    try {
      const r = await fetch("/api/shop-orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: rows.map(r => ({ id: r.id, variant: r.variant, qty: r.qty, note: r.note })), customer, shippingMethod: shipping, notes, coupon: coupon?.code }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      cart.clear()
      router.push(`/checkout/${d.id}`)
    } catch (err: any) {
      setError(err?.message && err.message !== "Failed to fetch" ? err.message : tr("ส่งคำสั่งซื้อไม่สำเร็จ กรุณาลองใหม่", "Could not send the order, please try again"))
      setBusy(false)
    }
  }

  const input = "w-full bg-foreground/[0.04] border border-foreground/10 rounded-xl px-4 py-3 text-base outline-none focus:border-blue-400/50"
  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <nav className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl px-5 sm:px-8 py-6 flex items-center justify-between border-b border-foreground/5">
        <Link href="/" className="font-header text-3xl tracking-tighter uppercase leading-none">PB3D<span className="text-foreground/20">HUB</span></Link>
        <div className="flex items-center gap-2"><LangToggle /><ThemeToggle /></div>
      </nav>
      <main className="max-w-5xl mx-auto px-5 pt-10">
        <h1 className="font-semibold tracking-tight text-3xl mb-2 flex items-center gap-3"><ShoppingCart size={26} />{tr("ตะกร้าสินค้า", "Your cart")}</h1>
        <PromoBanner className="mb-6" />
        <p className="text-base text-foreground/50 mb-8">{tr("สินค้าพร้อมขาย ร้านพิมพ์ให้หลังได้รับเงิน", "Ready-made products, printed for you once the payment is in")}</p>

        {rows.length === 0 ? (
          <div className="rounded-3xl border border-foreground/10 p-10 text-center space-y-4" data-testid="cart-empty">
            <Package size={36} className="mx-auto text-foreground/25" />
            <p className="text-lg">{tr("ยังไม่มีสินค้าในตะกร้า", "Your cart is empty")}</p>
            <Link href="/#shop" className="inline-flex px-5 py-3 rounded-xl bg-foreground text-background text-base font-medium">{tr("เลือกสินค้า", "Browse products")}</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="grid lg:grid-cols-[1fr_380px] gap-8">
            <div className="space-y-6">
              <section className="space-y-3" data-testid="cart-lines">
                {rows.map(r => (
                  <div key={r.key} className="rounded-2xl border border-foreground/10 p-4 flex gap-4" data-testid="cart-line">
                    <div className="w-20 h-20 rounded-xl bg-foreground/5 overflow-hidden shrink-0 flex items-center justify-center">
                      {r.product?.imageUrl
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={r.product.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        : <Package size={24} className="text-foreground/25" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex justify-between gap-3">
                        <p className="font-medium leading-snug">{r.product?.name ?? tr("สินค้านี้ไม่ได้ขายแล้ว", "No longer available")}</p>
                        <p className="font-semibold shrink-0">{r.unit !== null ? `฿${(r.unit * r.qty).toLocaleString()}` : "—"}</p>
                      </div>
                      {r.variant && <p className="text-sm" data-testid="cart-variant">{tr("ตัวเลือก", "Option")}: {r.variant}</p>}
                      {r.unit !== null && <p className="text-sm text-foreground/50">฿{r.unit.toLocaleString()} {tr("ต่อชิ้น", "each")}</p>}
                      <input className={`${input} py-2 text-sm`} value={r.note} maxLength={200} data-testid="cart-note"
                        onChange={e => cart.update(r.key, { note: e.target.value })}
                        placeholder={tr("สี / รายละเอียดที่ต้องการ (ถ้ามี)", "Colour / details you want (optional)")} />
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 rounded-xl border border-foreground/10 px-2 py-1">
                          <button type="button" aria-label={tr("ลดจำนวน", "Less")} onClick={() => cart.update(r.key, { qty: r.qty - 1 })} className="p-1"><Minus size={14} /></button>
                          <span className="w-8 text-center font-semibold" data-testid="cart-qty">{r.qty}</span>
                          <button type="button" aria-label={tr("เพิ่มจำนวน", "More")} onClick={() => cart.update(r.key, { qty: r.qty + 1 })} className="p-1"><Plus size={14} /></button>
                        </div>
                        <button type="button" onClick={() => cart.remove(r.key)} className="text-sm text-red-400 flex items-center gap-1"><Trash2 size={14} />{tr("ลบ", "Remove")}</button>
                      </div>
                    </div>
                  </div>
                ))}
                {missing.length > 0 && <p role="alert" className="text-sm text-red-400">{tr("มีสินค้าที่ไม่ได้ขายแล้วในตะกร้า กรุณาลบออกก่อนสั่ง", "Some items are no longer sold; remove them first")}</p>}
              </section>

              <section className="space-y-3">
                <p className="text-sm font-medium text-foreground/50">{tr("วิธีรับสินค้า", "How to receive it")}</p>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    { id: "pickup" as const, Icon: Store, label: tr("รับเองที่ร้าน", "Pickup"), sub: tr("ฟรี", "Free") },
                    { id: "postal" as const, Icon: Truck, label: tr("ส่งไปรษณีย์", "Post"),
                      sub: free ? tr(`ฟรี (สั่งครบ ฿${cfg.shipping.freeOver})`, `Free (order of ฿${cfg.shipping.freeOver}+)`)
                        : `+฿${cfg.shipping.postal}${cfg.shipping.freeOver > 0 ? tr(` · ส่งฟรีเมื่อสั่งครบ ฿${cfg.shipping.freeOver}`, ` · free from ฿${cfg.shipping.freeOver}`) : ""}` },
                  ]).map(o => (
                    <button key={o.id} type="button" onClick={() => setShipping(o.id)} data-testid={`cart-ship-${o.id}`}
                      className={`p-4 rounded-2xl border text-left ${shipping === o.id ? "border-blue-400 bg-blue-400/10" : "border-foreground/10"}`}>
                      <o.Icon size={20} className="mb-2" /><p className="font-semibold">{o.label}</p><p className="text-sm text-foreground/55">{o.sub}</p>
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <p className="text-sm font-medium text-foreground/50">{tr("ข้อมูลผู้สั่ง", "Your details")}</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input className={input} required value={customer.name} onChange={e => setCustomer(c => ({ ...c, name: e.target.value }))} placeholder={tr("ชื่อ-นามสกุล *", "Full name *")} data-testid="cart-name" />
                  <input className={input} required type="tel" value={customer.phone} onChange={e => setCustomer(c => ({ ...c, phone: e.target.value }))} placeholder={tr("เบอร์โทร *", "Phone *")} data-testid="cart-phone" />
                </div>
                <input className={input} type="email" value={customer.email} onChange={e => setCustomer(c => ({ ...c, email: e.target.value }))} placeholder={tr("อีเมล (รับแจ้งสถานะ ไม่บังคับ)", "E-mail (status updates, optional)")} data-testid="cart-email" />
                {shipping === "postal" && (
                  <textarea className={input} rows={3} required value={customer.address} onChange={e => setCustomer(c => ({ ...c, address: e.target.value }))} data-testid="cart-address"
                    placeholder={tr("ที่อยู่จัดส่ง *", "Delivery address *")} />
                )}
                <textarea className={input} rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder={tr("หมายเหตุถึงร้าน (ถ้ามี)", "Note for the shop (optional)")} />
              </section>
            </div>

            <aside className="lg:sticky lg:top-28 h-fit rounded-3xl bg-foreground text-background p-6 space-y-3" data-testid="cart-summary">
              <p className="text-sm text-background/50">{tr("สรุปยอด", "Summary")}</p>
              <div className="flex justify-between text-base"><span className="text-background/60">{tr("สินค้า", "Products")}</span><span>฿{subtotal.toLocaleString()}</span></div>
              {discount > 0 && <div className="flex justify-between text-base text-emerald-600" data-testid="cart-discount"><span>{tr("ส่วนลด", "Discount")} {coupon?.code}</span><span>−฿{discount.toLocaleString()}</span></div>}
              <div className="flex justify-between text-base"><span className="text-background/60">{tr("ค่าจัดส่ง", "Shipping")}</span>
                <span className={shipCost === 0 ? "text-emerald-600" : ""}>{shipCost === 0 ? tr("ฟรี", "Free") : `฿${shipCost}`}</span></div>
              <div className="pt-1"><CouponBox kind="shop" dark payload={couponPayload} onChange={setCoupon} /></div>
              <div className="flex justify-between text-2xl font-semibold pt-2 border-t border-background/10"><span>{tr("รวม", "Total")}</span><span data-testid="cart-total">฿{total.toLocaleString()}</span></div>
              <p className="text-sm text-background/50">{tr("ชำระผ่าน PromptPay / โอนเงิน แล้วแนบสลิปในหน้าถัดไป", "Pay by PromptPay / bank transfer and attach the slip on the next page")}</p>
              {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
              <button type="submit" disabled={!valid || busy} data-testid="cart-submit"
                className="w-full py-4 rounded-2xl bg-background text-foreground text-lg font-semibold disabled:opacity-30 flex items-center justify-center gap-2">
                {busy && <Loader2 size={16} className="animate-spin" />}{tr("สั่งซื้อและชำระเงิน", "Order and pay")}
              </button>
              {!valid && !busy && <p className="text-center text-sm text-background/40">{tr("กรอกชื่อและเบอร์โทร", "Enter your name and phone")}{shipping === "postal" ? tr(" และที่อยู่", " and address") : ""}</p>}
            </aside>
          </form>
        )}
      </main>
    </div>
  )
}
