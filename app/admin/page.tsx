"use client"
import ThemeToggle from '@/components/ThemeToggle'
import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSession, signOut } from "next-auth/react"
import ShopeeAdmin, { type ShopeeDraft } from "@/components/admin/ShopeeAdmin"
import CouponAdmin from "@/components/admin/CouponAdmin"
import SellPricing from "@/components/admin/SellPricing"
import QuoteSettings from "@/components/admin/QuoteSettings"
import SalesDocs from "@/components/admin/SalesDocs"
import { matchesSearch } from "@/lib/search"
import {
  RefreshCw, LogOut, Package, Clock, Printer, Truck,
  CheckCircle2, XCircle, ChevronDown, Mail, Phone,
  MapPin, FileText, Layers, Weight, AlertCircle,
  TrendingUp, User, Hash, Send, Search, ShoppingBag, Receipt, Calculator, SlidersHorizontal, FileSignature,
  TicketPercent,
} from "lucide-react"

// ─── Types & Config ──────────────────────────────────────────────────────────

interface Order {
  id: string; createdAt: string; status: string
  customer: { name: string; email: string; phone: string; address: string }
  items: { fileName: string; material: string; technology: string; color: string; infill: number; layerHeight: number; quantity: number; notes: string }
  pricing: { total: number; weightG: number; printTimeMin: number }
  delivery: { trackingNumber: string | null; method: string; expectedDate: string }
  hasSlip?: boolean
  /** customers' 3D files in the shop's Google Drive */
  files: { name: string; url: string }[]
  review: { estimate: number | null; items: { label: string; detail?: string; amount: number }[]; shopNote: string; addons: string; rush: boolean; warnings: string; payment: string; shopeeRef: string }
}

const STATUS: Record<string, { label: string; th: string; color: string; bg: string; border: string; dot: string }> = {
  reviewing: { label: "Review",    th: "รอตรวจไฟล์/ยืนยันราคา", color: "text-sky-400", bg: "bg-sky-400/10", border: "border-sky-400/25", dot: "bg-sky-400" },
  pending:   { label: "Pending",   th: "รอชำระเงิน",    color: "text-amber-400",  bg: "bg-amber-400/10",  border: "border-amber-400/25",  dot: "bg-amber-400"  },
  awaiting_verification: { label: "Slip", th: "รอตรวจสลิป", color: "text-yellow-300", bg: "bg-yellow-300/10", border: "border-yellow-300/25", dot: "bg-yellow-300" },
  confirmed: { label: "Confirmed", th: "ยืนยันแล้ว",  color: "text-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/25",   dot: "bg-blue-400"   },
  printing:  { label: "Printing",  th: "กำลังพิมพ์",  color: "text-purple-400", bg: "bg-purple-400/10", border: "border-purple-400/25", dot: "bg-purple-400" },
  finishing: { label: "Finishing", th: "กำลังเก็บงาน", color: "text-fuchsia-400", bg: "bg-fuchsia-400/10", border: "border-fuchsia-400/25", dot: "bg-fuchsia-400" },
  shipped:   { label: "Shipped",   th: "จัดส่งแล้ว",  color: "text-orange-400", bg: "bg-orange-400/10", border: "border-orange-400/25", dot: "bg-orange-400" },
  delivered: { label: "Delivered", th: "ส่งถึงแล้ว",  color: "text-emerald-400",bg: "bg-emerald-400/10",border: "border-emerald-400/25",dot: "bg-emerald-400"},
  cancelled: { label: "Cancelled", th: "ยกเลิก",      color: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/25",    dot: "bg-red-400"    },
}
const STATUS_FLOW = ["reviewing","pending","confirmed","printing","finishing","shipped","delivered"]
// awaiting_verification sits between pending and confirmed in the progress bar
const flowIndex = (status: string) => status === "awaiting_verification" ? 1 : STATUS_FLOW.indexOf(status)


function formatDate(iso: string) {
  return new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" })
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatCard({ label, value, color, active, onClick }: { label: string; value: number; color: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={`rounded-2xl p-5 text-left border transition-all duration-200 hover:scale-[1.02] ${active ? 'bg-foreground text-background border-foreground shadow-lg' : 'bg-foreground/[0.03] border-foreground/8 hover:border-foreground/15'}`}>
      <p className={`font-header text-3xl tracking-tighter mb-1 ${active ? 'text-background' : color}`}>{value}</p>
      <p className={`text-xs font-medium tracking-wide ${active ? 'text-background/50' : 'text-foreground/35'}`}>{label}</p>
    </button>
  )
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] || STATUS.pending
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${s.color} ${s.bg} ${s.border}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.th}
    </span>
  )
}

function InfoRow({ label, value, href }: { label: string; value: string; href?: string }) {
  if (!value) href = undefined
  value = value || "—"
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-foreground/6 last:border-0">
      <span className="text-xs text-foreground/35 shrink-0 w-28">{label}</span>
      {href
        ? <a href={href} className="text-sm text-blue-400 hover:text-blue-300 transition-colors text-right break-all">{value}</a>
        : <span className="text-sm text-foreground/80 text-right break-all whitespace-pre-line">{value}</span>
      }
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AdminPage() {
  const { data: session } = useSession()
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState("all")
  const [orderQuery, setOrderQuery] = useState("")
  const [expanded, setExpanded] = useState<string | null>(null)
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({})
  const [lastRefresh, setLastRefresh] = useState("")
  const [refreshing, setRefreshing] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [tab, setTab] = useState<"orders" | "docs" | "shopee" | "coupons" | "pricing" | "quote">("orders")
  const [shopeeDraft, setShopeeDraft] = useState<ShopeeDraft | null>(null)
  const clearShopeeDraft = useCallback(() => setShopeeDraft(null), [])
  const [savedTrackingId, setSavedTrackingId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState("")

  const loadOrders = useCallback(async () => {
    setRefreshing(true)
    try {
      const res = await fetch('/api/admin/orders', { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
      const data: any[] = body.orders
      setOrders(data.map(o => ({
        id: o.id, createdAt: o.created_at, status: o.status,
        customer: { name: o.customer_name, email: o.customer_email || '', phone: o.customer_phone || '', address: o.customer_address || '' },
        items: { fileName: o.file_name, material: o.material, technology: o.technology, color: o.color, infill: o.infill, layerHeight: o.layer_height, quantity: o.quantity, notes: o.notes || '' },
        pricing: { total: Number(o.total_price) || 0, weightG: Number(o.weight_g) || 0, printTimeMin: o.print_time_min || 0 },
        delivery: { trackingNumber: o.tracking_number || null, method: o.shipping_method || '', expectedDate: o.expected_date || '' },
        hasSlip: !!o.has_slip,
        files: String(o.model_files || '').split('\n').map((l: string) => {
          const m = l.match(/^(.*): (https:\/\/drive\.google\.com\/\S+)$/)
          return m ? { name: m[1], url: m[2] } : null
        }).filter(Boolean) as { name: string; url: string }[],
        review: {
          estimate: o.estimate_price === '' || o.estimate_price == null ? null : Number(o.estimate_price),
          items: (() => { try { return JSON.parse(o.price_items || '[]') } catch { return [] } })(),
          shopNote: o.shop_note || '', addons: o.addons || '', rush: o.rush === true || o.rush === 'TRUE',
          warnings: o.file_warnings || '', payment: o.payment_method || '', shopeeRef: o.shopee_ref || '',
        },
      })))
      setLoadError("")
    } catch (e: any) { console.error(e); setLoadError(e?.message || "โหลดคำสั่งซื้อไม่สำเร็จ") }
    setLastRefresh(new Date().toLocaleTimeString("th-TH"))
    setRefreshing(false)
  }, [])

  useEffect(() => {
    loadOrders()
    const t = setInterval(loadOrders, 15000)
    return () => clearInterval(t)
  }, [loadOrders])

  /** Admin writes go through the server (admin session check), never straight to the sheet. */
  const adminPatch = async (id: string, body: { status?: string; trackingNumber?: string | null; totalPrice?: number; shopNote?: string; expectedDate?: string; notify?: "payment" | "message" }) => {
    const r = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      throw new Error(d.error || `HTTP ${r.status}`)
    }
  }

  const saveTracking = async (id: string) => {
    const value = (trackingInputs[id] ?? "").trim() || null
    try {
      await adminPatch(id, { trackingNumber: value })
      await loadOrders()
      setSavedTrackingId(id)
      setTimeout(() => setSavedTrackingId(p => p === id ? null : p), 2000)
    } catch (e: any) { console.error(e); alert("บันทึกเลขพัสดุไม่สำเร็จ: " + (e?.message || "")) }
  }

  // contact the customer: copy their status-page link, ask again to pay, send a message
  const [msgInputs, setMsgInputs] = useState<Record<string, string>>({})
  const [contactDone, setContactDone] = useState<Record<string, string>>({})
  const flash = (id: string, text: string) => {
    setContactDone(p => ({ ...p, [id]: text }))
    setTimeout(() => setContactDone(p => (p[id] === text ? { ...p, [id]: "" } : p)), 4000)
  }
  const customerLink = (id: string) => `${window.location.origin}/checkout/${id}`
  const copyCustomerLink = async (id: string) => {
    try { await navigator.clipboard.writeText(customerLink(id)); flash(id, "✓ คัดลอกลิงก์แล้ว ส่งให้ลูกค้าทาง LINE ได้เลย") }
    catch { window.prompt("คัดลอกลิงก์นี้ไปส่งให้ลูกค้า:", customerLink(id)) }
  }
  const sendPaymentReminder = async (order: Order) => {
    if (!confirm(`ส่งอีเมลขอให้ชำระเงิน ฿${order.pricing.total.toLocaleString()} ไปที่ ${order.customer.email}?`)) return
    setUpdatingId(order.id)
    try { await adminPatch(order.id, { notify: "payment" }); flash(order.id, "✓ ส่งอีเมลขอให้ชำระเงินแล้ว") }
    catch (e: any) { alert("ส่งอีเมลไม่สำเร็จ: " + (e?.message || "")) }
    setUpdatingId(null)
  }
  const sendMessage = async (order: Order) => {
    const text = (msgInputs[order.id] ?? order.review.shopNote).trim()
    if (!text) { alert("พิมพ์ข้อความถึงลูกค้าก่อน"); return }
    setUpdatingId(order.id)
    try {
      await adminPatch(order.id, { shopNote: text, ...(order.customer.email ? { notify: "message" as const } : {}) })
      await loadOrders()
      flash(order.id, order.customer.email ? "✓ บันทึกและส่งอีเมลถึงลูกค้าแล้ว" : "✓ บันทึกแล้ว (ลูกค้าไม่มีอีเมล ข้อความขึ้นในหน้าสถานะ) คัดลอกลิงก์ส่งทาง LINE ด้วย")
    } catch (e: any) { alert("ส่งข้อความไม่สำเร็จ: " + (e?.message || "")) }
    setUpdatingId(null)
  }

  // review a new order: confirm (or correct) the price → the customer is e-mailed a payment link
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({})
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({})
  const confirmPrice = async (order: Order) => {
    const price = Number(priceInputs[order.id] ?? order.pricing.total)
    if (!(price > 0)) { alert("กรุณากรอกราคา"); return }
    setUpdatingId(order.id)
    try {
      await adminPatch(order.id, { status: "pending", totalPrice: price, shopNote: noteInputs[order.id] ?? order.review.shopNote })
      await loadOrders()
    } catch (e: any) { alert("ยืนยันราคาไม่สำเร็จ: " + (e?.message || "")) }
    setUpdatingId(null)
  }

  const updateStatus = async (id: string, newStatus: string) => {
    const current = orders.find(o => o.id === id)
    const tracking = newStatus === "shipped"
      ? ((trackingInputs[id] ?? current?.delivery.trackingNumber ?? "").trim() || null)
      : null
    if (newStatus === "shipped" && !tracking && current?.delivery.method !== "pickup") { alert("กรุณากรอกเลขพัสดุก่อน"); return }
    if (newStatus === "cancelled" && !confirm("ยืนยันการยกเลิกคำสั่งซื้อนี้?")) return
    // confirming — or skipping ahead to printing/shipping — marks an unpaid order as paid
    const unpaid = current && ["reviewing", "pending", "awaiting_verification"].includes(current.status)
    if (unpaid && current && newStatus !== "cancelled") {
      // marking an order paid e-mails the customer "ชำระเงินแล้ว": make sure the money is really in
      const amount = `฿${Number(current.pricing.total || 0).toLocaleString()}`
      const proof = current.review.shopeeRef ? `เลขคำสั่งซื้อ Shopee ${current.review.shopeeRef}` : current.hasSlip ? "สลิปโอนเงิน" : ""
      const msg = proof
        ? `ลูกค้าส่ง${proof}มาแล้ว\nตรวจแล้วว่าเงิน ${amount} เข้าบัญชี / Shopee จริงใช่ไหม?\n\nระบบจะส่งอีเมลบอกลูกค้าว่า "ชำระเงินแล้ว"`
        : `⚠ ลูกค้ายังไม่ได้ส่งสลิปหรือเลขคำสั่งซื้อ Shopee\nได้รับเงิน ${amount} แล้วจริงใช่ไหม (เช่น โอนมาทาง LINE)?\n\nระบบจะส่งอีเมลบอกลูกค้าว่า "ชำระเงินแล้ว"`
      if (!confirm(msg)) return
    }
    setUpdatingId(id)
    try {
      await adminPatch(id, { status: newStatus, ...(tracking ? { trackingNumber: tracking } : {}) })
      await loadOrders()  // the server e-mails the customer about the new status
    } catch (e: any) { console.error(e); alert("อัปเดตสถานะไม่สำเร็จ: " + (e?.message || "")) }
    setUpdatingId(null)
  }

  const counts = orders.reduce((acc, o) => { acc[o.status] = (acc[o.status] || 0) + 1; return acc }, {} as Record<string, number>)
  const filtered = (filter === "all" ? orders : orders.filter(o => o.status === filter)).filter(o => matchesSearch(orderQuery, [
    o.id.split("-")[0], o.customer.name, o.customer.phone, o.customer.email, o.customer.address,
    o.items.fileName, o.items.material, o.items.color, o.items.notes,
    o.delivery.trackingNumber, o.review.shopeeRef, o.review.shopNote, STATUS[o.status]?.th, STATUS[o.status]?.label,
  ]))
  const totalRevenue = orders.filter(o => o.status !== "cancelled").reduce((s, o) => s + o.pricing.total, 0)
  const pendingCount = counts["awaiting_verification"] || 0

  return (
    <div className="min-h-screen bg-background text-foreground font-body">

      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 h-16 px-6 md:px-10 flex items-center justify-between bg-background/90 backdrop-blur-xl border-b border-foreground/[0.06]">
        <Link href="/" className="font-header text-xl tracking-tighter uppercase">
          PB3D<span className="text-foreground/15">HUB</span>
          <span className="ml-2 text-2xs font-header tracking-[0.4em] text-blue-400/70 uppercase">Admin</span>
        </Link>

        <div className="flex items-center gap-3">
          <span className="hidden md:block text-xs text-foreground/25">
            {session?.user?.email}
          </span>
          <span className="hidden md:block text-2xs text-foreground/15 font-header tracking-widest uppercase">
            synced {lastRefresh}
          </span>
          <ThemeToggle />
          <button onClick={loadOrders} disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-foreground/10 text-xs text-foreground/40 hover:text-foreground/70 hover:border-foreground/20 transition-all">
            <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button onClick={() => signOut({ callbackUrl: "/admin/login" })}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/20 text-xs text-red-400 hover:bg-red-500/10 transition-all">
            <LogOut size={12} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 md:px-8 pt-24 pb-16">

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 pt-6" role="tablist">
          {([
            { id: "orders", label: "คำสั่งซื้อ", Icon: Package },
            { id: "docs", label: "เอกสารขาย", Icon: FileSignature },
            { id: "shopee", label: "สินค้า Shopee", Icon: ShoppingBag },
            { id: "coupons", label: "โค้ดส่วนลด", Icon: TicketPercent },
            { id: "pricing", label: "คำนวณราคาขาย", Icon: Calculator },
            { id: "quote", label: "ตั้งค่าราคาลูกค้า", Icon: SlidersHorizontal },
          ] as const).map(t => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border transition-all ${tab === t.id ? "bg-foreground text-background border-foreground" : "border-foreground/10 text-foreground/45 hover:text-foreground/80"}`}>
              <t.Icon size={13} />{t.label}
            </button>
          ))}
        </div>

        {tab === "docs" ? <div className="pt-8"><SalesDocs /></div>
        : tab === "quote" ? <div className="pt-8"><QuoteSettings /></div>
        : tab === "coupons" ? <div className="pt-8"><CouponAdmin /></div>
        : tab === "pricing" ? <div className="pt-8"><SellPricing onSendToShopee={d => { setShopeeDraft(d); setTab("shopee"); window.scrollTo({ top: 0 }) }} /></div>
        : tab === "shopee" ? <div className="pt-8"><ShopeeAdmin draft={shopeeDraft} onDraftUsed={clearShopeeDraft} /></div> : <>
        {/* Header */}
        <div className="py-8 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-semibold tracking-tight text-[clamp(1.6rem,4vw,2.5rem)] leading-none">Order Dashboard</h1>
            <p className="text-foreground/35 text-sm mt-1">จัดการคำสั่งซื้อ · อัปเดต real-time ทุก 15 วินาที</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-foreground/30 mb-1 flex items-center gap-1.5 justify-end"><TrendingUp size={11} />Total Revenue</p>
            <p className="font-header text-3xl tracking-tighter">฿{totalRevenue.toLocaleString()}</p>
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-3 mb-6">
          <StatCard label="All Orders" value={orders.length}        color="text-foreground"          active={filter==="all"}       onClick={()=>setFilter("all")} />
          <StatCard label="รอตรวจไฟล์" value={counts.reviewing||0}  color="text-sky-400"        active={filter==="reviewing"}  onClick={()=>setFilter("reviewing")} />
          <StatCard label="Pending"    value={counts.pending||0}    color="text-amber-400"      active={filter==="pending"}    onClick={()=>setFilter("pending")} />
          <StatCard label="Slip Sent"  value={counts.awaiting_verification||0} color="text-yellow-300" active={filter==="awaiting_verification"} onClick={()=>setFilter("awaiting_verification")} />
          <StatCard label="Confirmed"  value={counts.confirmed||0}  color="text-blue-400"       active={filter==="confirmed"}  onClick={()=>setFilter("confirmed")} />
          <StatCard label="Printing"   value={counts.printing||0}   color="text-purple-400"     active={filter==="printing"}   onClick={()=>setFilter("printing")} />
          <StatCard label="Shipped"    value={counts.shipped||0}    color="text-orange-400"     active={filter==="shipped"}    onClick={()=>setFilter("shipped")} />
          <StatCard label="Delivered"  value={counts.delivered||0}  color="text-emerald-400"    active={filter==="delivered"}  onClick={()=>setFilter("delivered")} />
          <StatCard label="Cancelled"  value={counts.cancelled||0}  color="text-red-400"        active={filter==="cancelled"}  onClick={()=>setFilter("cancelled")} />
        </div>

        {loadError && (
          <div role="alert" className="flex items-center gap-3 px-5 py-3.5 bg-red-500/8 border border-red-500/25 rounded-2xl mb-6">
            <AlertCircle size={15} className="text-red-400 shrink-0" />
            <p className="text-sm text-red-400">โหลดคำสั่งซื้อไม่สำเร็จ: {loadError}</p>
          </div>
        )}

        {/* Pending alert */}
        {(counts.reviewing || 0) > 0 && (
          <div className="flex items-center gap-3 px-5 py-3.5 bg-sky-400/8 border border-sky-400/25 rounded-2xl mb-3">
            <AlertCircle size={15} className="text-sky-400 shrink-0" />
            <p className="text-sm text-sky-400 font-medium">{counts.reviewing} คำสั่งซื้อรอตรวจไฟล์และยืนยันราคา</p>
          </div>
        )}
        {pendingCount > 0 && (
          <div className="flex items-center gap-3 px-5 py-3.5 bg-amber-400/8 border border-amber-400/25 rounded-2xl mb-6">
            <AlertCircle size={15} className="text-amber-400 shrink-0" />
            <p className="text-sm text-amber-400 font-medium">{pendingCount} คำสั่งซื้อส่งสลิปแล้ว รอตรวจสอบ</p>
          </div>
        )}

        {/* Search */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/35" />
            <input type="search" value={orderQuery} onChange={e => setOrderQuery(e.target.value)} data-testid="order-search"
              aria-label="ค้นหาคำสั่งซื้อ" placeholder="ค้นหาเลขคำสั่งซื้อ ชื่อ เบอร์โทร อีเมล ไฟล์ เลขพัสดุ หรือเลข Shopee"
              className="w-full bg-foreground/[0.04] border border-foreground/10 rounded-xl pl-10 pr-4 py-3 text-sm outline-none focus:border-blue-400/40" />
          </div>
          {(orderQuery.trim() || filter !== "all") && (
            <p className="text-sm text-foreground/45" data-testid="order-search-count">
              พบ {filtered.length} จาก {orders.length} รายการ
              {(orderQuery || filter !== "all") && <button className="ml-2 underline" onClick={() => { setOrderQuery(""); setFilter("all") }}>ล้าง</button>}
            </p>
          )}
        </div>

        {/* Order list */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-32 bg-foreground/[0.02] border border-foreground/6 rounded-3xl">
              <Package size={40} className="text-foreground/10 mb-4" />
              <p className="text-foreground/25 font-header tracking-wider uppercase text-sm">No orders found</p>
              {orderQuery.trim() && <p className="text-foreground/40 text-sm mt-2">ไม่พบคำสั่งซื้อที่ตรงกับ “{orderQuery.trim()}”</p>}
            </div>
          ) : filtered.map(order => {
            const statusIdx = flowIndex(order.status)
            const isCancelled = order.status === "cancelled"
            const isOpen = expanded === order.id
            const isUpdating = updatingId === order.id

            return (
              <div key={order.id} className={`border rounded-3xl overflow-hidden transition-all duration-300 ${isOpen ? 'border-foreground/15 bg-foreground/[0.03]' : 'border-foreground/6 bg-foreground/[0.02] hover:border-foreground/10'}`}>

                {/* Row header */}
                <div className="px-6 py-5 flex flex-wrap sm:flex-nowrap items-center gap-4 cursor-pointer" onClick={() => setExpanded(isOpen ? null : order.id)}>
                  <span className="text-xs font-mono text-foreground/25 shrink-0">#{order.id.slice(-6).toUpperCase()}</span>

                  <div className="flex-1 min-w-0">
                    <p className="font-header text-base tracking-tight truncate">{order.customer.name}</p>
                    <p className="text-xs text-foreground/30 truncate">{order.customer.email || order.items.fileName}</p>
                  </div>

                  <StatusBadge status={order.status} />

                  <div className="text-right shrink-0">
                    <p className="font-header text-xl tracking-tighter">฿{order.pricing.total.toLocaleString()}</p>
                    <p className="text-2xs text-foreground/25">{formatDate(order.createdAt)}</p>
                  </div>

                  <ChevronDown size={15} className={`text-foreground/25 shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div className="border-t border-foreground/6 p-6 space-y-6">

                    {/* Status progress bar */}
                    <div className="flex items-center gap-1">
                      {STATUS_FLOW.map((s, i) => {
                        const done = statusIdx >= i
                        const active = statusIdx === i
                        return (
                          <div key={s} className="flex-1 flex flex-col items-center gap-1.5">
                            <div className={`w-full h-1.5 rounded-full transition-all ${done ? (active ? 'bg-blue-400' : 'bg-foreground/30') : 'bg-foreground/8'}`} />
                            <span className={`text-2xs font-header tracking-wider uppercase ${active ? 'text-blue-400' : done ? 'text-foreground/40' : 'text-foreground/15'}`}>
                              {STATUS[s]?.label}
                            </span>
                          </div>
                        )
                      })}
                    </div>

                    {/* Two-col detail */}
                    <div className="grid md:grid-cols-2 gap-6">
                      {/* Order details */}
                      <div className="bg-foreground/[0.025] border border-foreground/6 rounded-2xl p-5 space-y-1">
                        <p className="text-xs font-medium text-foreground/35 flex items-center gap-2 mb-3">
                          <FileText size={12} />Order Details
                        </p>
                        <InfoRow label="ชื่อไฟล์" value={order.items.fileName} />
                        <div className="flex items-start justify-between gap-4 py-2.5" data-testid="order-files">
                          <span className="text-xs text-foreground/35 shrink-0 w-28">ไฟล์งาน</span>
                          {order.files.length ? (
                            <div className="flex flex-col items-end gap-1">
                              {order.files.map(f => (
                                <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" data-testid="order-file-link"
                                  className="text-sm text-blue-400 hover:text-blue-300 break-all text-right">⬇ {f.name}</a>
                              ))}
                              <span className="text-[11px] text-foreground/30">เปิดใน Google Drive แล้วกดดาวน์โหลด → เปิดใน Bambu Studio</span>
                            </div>
                          ) : (
                            <span className="text-sm text-amber-400 text-right">ไม่มีไฟล์ในระบบ ขอไฟล์จากลูกค้าทาง LINE</span>
                          )}
                        </div>
                        <InfoRow label="วัสดุ" value={`${order.items.material} (${order.items.technology})`} />
                        <InfoRow label="สี" value={order.items.color} />
                        <InfoRow label="Layer / Infill" value={`${order.items.layerHeight}mm / ${order.items.infill}%`} />
                        <InfoRow label="จำนวน" value={`${order.items.quantity} ชิ้น`} />
                        {order.items.notes && <InfoRow label="หมายเหตุ" value={order.items.notes} />}
                        <div className="pt-3 mt-1 border-t border-foreground/6 flex justify-between items-center">
                          <span className="text-xs text-foreground/35">ยอดรวม</span>
                          <span className="font-header text-2xl tracking-tighter">฿{order.pricing.total.toLocaleString()}</span>
                        </div>
                      </div>

                      {/* Customer info */}
                      <div className="bg-foreground/[0.025] border border-foreground/6 rounded-2xl p-5 space-y-1">
                        <p className="text-xs font-medium text-foreground/35 flex items-center gap-2 mb-3">
                          <User size={12} />Customer Info
                        </p>
                        <InfoRow label="ชื่อ" value={order.customer.name} />
                        <InfoRow label="อีเมล์" value={order.customer.email} href={`mailto:${order.customer.email}`} />
                        <InfoRow label="โทร" value={order.customer.phone} href={`tel:${order.customer.phone}`} />
                        <InfoRow label="ที่อยู่" value={order.customer.address} />
                        {order.delivery.trackingNumber && (
                          <InfoRow label="เลขพัสดุ" value={order.delivery.trackingNumber} />
                        )}
                        {order.hasSlip && (
                          <div className="flex items-start justify-between gap-4 py-2.5">
                            <span className="text-xs text-foreground/35 shrink-0 w-28 flex items-center gap-1.5"><Receipt size={11} />สลิปโอนเงิน</span>
                            <a href={`/api/admin/orders/${order.id}/slip`} target="_blank" rel="noopener noreferrer" data-testid="slip-link"
                              className="text-sm text-blue-400 hover:text-blue-300">ดูสลิป →</a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Review & confirm price */}
                    {(order.status === "reviewing" || order.review.items.length > 0) && (
                      <div className="bg-sky-400/[0.04] border border-sky-400/20 rounded-2xl p-5 space-y-3" data-testid="review-panel">
                        <p className="text-xs font-medium text-sky-400">ใบเสนอราคา (ประมาณการจากไฟล์){order.review.rush ? " · งานด่วน" : ""}</p>
                        {order.review.items.map((it, i) => (
                          <div key={i} className="flex justify-between gap-3 text-sm">
                            <span className="text-foreground/60">{it.label}{it.detail ? <span className="text-foreground/35 text-xs"> · {it.detail}</span> : null}</span>
                            <span>{Number(it.amount) < 0 ? "−" : ""}฿{Math.abs(Number(it.amount)).toLocaleString()}</span>
                          </div>
                        ))}
                        {order.review.warnings && <p className="text-xs text-amber-400 whitespace-pre-line">⚠ {order.review.warnings}</p>}
                        {order.delivery.expectedDate && <p className="text-xs text-foreground/45">ลูกค้าเห็นวันที่ได้รับ: {order.delivery.expectedDate} · {order.delivery.method === "pickup" ? "รับที่ร้าน" : "จัดส่งพัสดุ"}</p>}
                        {order.review.payment && <p className="text-xs text-foreground/60">ชำระผ่าน: {order.review.payment === "shopee" ? `Shopee (${order.review.shopeeRef})` : "PromptPay / โอน"}</p>}
                        {order.status === "reviewing" && (
                          <div className="grid sm:grid-cols-[160px_1fr_auto] gap-2 pt-2">
                            <input type="number" min={1} step="1" data-testid="review-price"
                              value={priceInputs[order.id] ?? String(order.pricing.total)}
                              onChange={e => setPriceInputs(p => ({ ...p, [order.id]: e.target.value }))}
                              className="bg-foreground/[0.04] border border-foreground/10 rounded-xl px-3 py-2.5 text-sm" aria-label="ราคาจริง" />
                            <input type="text" data-testid="review-note" placeholder="ข้อความถึงลูกค้า (ถ้ามี) เช่น ปรับราคาเพราะต้องใช้ support เยอะ"
                              value={noteInputs[order.id] ?? order.review.shopNote}
                              onChange={e => setNoteInputs(p => ({ ...p, [order.id]: e.target.value }))}
                              className="bg-foreground/[0.04] border border-foreground/10 rounded-xl px-3 py-2.5 text-sm" />
                            <button onClick={() => confirmPrice(order)} disabled={isUpdating} data-testid="review-confirm"
                              className="px-5 py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium disabled:opacity-40">
                              {isUpdating ? "..." : "ยืนยันราคา → แจ้งลูกค้าชำระเงิน"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tracking input */}
                    <div className="bg-foreground/[0.02] border border-foreground/6 rounded-2xl p-5">
                      <p className="text-xs font-medium text-foreground/35 flex items-center gap-2 mb-3">
                        <Truck size={12} />เลขพัสดุ (สำหรับสถานะ Shipped)
                      </p>
                      <div className="flex gap-3">
                        <input
                          type="text"
                          value={trackingInputs[order.id] ?? (order.delivery.trackingNumber || "")}
                          onChange={e => setTrackingInputs(p => ({ ...p, [order.id]: e.target.value }))}
                          placeholder="กรอกเลขพัสดุ..."
                          className="flex-1 min-w-0 bg-foreground/[0.04] border border-foreground/10 rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/20 outline-none focus:border-blue-400/40 transition-all"
                        />
                        <button
                          onClick={() => saveTracking(order.id)}
                          className="px-5 py-3 bg-foreground/10 border border-foreground/15 rounded-xl text-xs font-medium text-foreground/60 hover:bg-foreground/15 hover:text-foreground transition-all"
                        >
                          {savedTrackingId === order.id ? "✓ บันทึกแล้ว" : "บันทึก"}
                        </button>
                      </div>
                    </div>

                    {/* Contact the customer */}
                    {!isCancelled && (
                      <div className="bg-emerald-400/[0.04] border border-emerald-400/20 rounded-2xl p-5 space-y-3" data-testid="contact-panel">
                        <p className="text-xs font-medium text-emerald-400 flex items-center gap-2"><Send size={12} />ติดต่อลูกค้า</p>
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => copyCustomerLink(order.id)} data-testid="copy-link"
                            className="px-4 py-2.5 rounded-xl border border-emerald-400/30 text-sm text-emerald-400 hover:bg-emerald-400/10">
                            คัดลอกลิงก์ให้ลูกค้า (ชำระเงิน / สถานะ)
                          </button>
                          {(order.status === "pending" || order.status === "awaiting_verification") && (
                            <button onClick={() => sendPaymentReminder(order)} disabled={!order.customer.email || isUpdating} data-testid="remind-pay"
                              title={order.customer.email ? "" : "ลูกค้าไม่ได้ให้อีเมล"}
                              className="px-4 py-2.5 rounded-xl border border-emerald-400/30 text-sm text-emerald-400 hover:bg-emerald-400/10 disabled:opacity-30 disabled:cursor-not-allowed">
                              ส่งอีเมลขอให้ชำระเงิน
                            </button>
                          )}
                        </div>
                        {order.status !== "reviewing" && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <textarea rows={2} data-testid="customer-message" placeholder="ข้อความถึงลูกค้า เช่น ขอขนาดชิ้นงานจริง หรือขอให้ส่งไฟล์ใหม่ทาง LINE"
                              value={msgInputs[order.id] ?? order.review.shopNote}
                              onChange={e => setMsgInputs(p => ({ ...p, [order.id]: e.target.value }))}
                              className="flex-1 bg-foreground/[0.04] border border-foreground/10 rounded-xl px-3 py-2.5 text-sm" />
                            <button onClick={() => sendMessage(order)} disabled={isUpdating} data-testid="send-message"
                              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium disabled:opacity-40 sm:self-start">
                              {order.customer.email ? "บันทึก + ส่งอีเมลถึงลูกค้า" : "บันทึก (แสดงในหน้าสถานะ)"}
                            </button>
                          </div>
                        )}
                        <p className="text-xs text-foreground/40">
                          {order.customer.email ? `อีเมลลูกค้า: ${order.customer.email}` : "ลูกค้าไม่ได้ให้อีเมล ส่งลิงก์ทาง LINE หรือ SMS แทน"} · ข้อความจากร้านจะขึ้นในหน้าสถานะของลูกค้าด้วย
                        </p>
                        {contactDone[order.id] && <p className="text-sm text-emerald-400" data-testid="contact-done">{contactDone[order.id]}</p>}
                      </div>
                    )}

                    {/* Action buttons */}
                    {(order.status === "pending" || order.status === "awaiting_verification") && (
                      <p data-testid="payment-proof" className={`text-sm ${order.hasSlip || order.review.shopeeRef ? "text-emerald-400" : "text-amber-400"}`}>
                        {order.review.shopeeRef ? `หลักฐานการชำระ: Shopee ${order.review.shopeeRef} · ตรวจในแอป Shopee Seller ก่อนกดยืนยันรับเงิน`
                          : order.hasSlip ? "หลักฐานการชำระ: มีสลิปแล้ว · เช็กยอดเงินเข้าบัญชีก่อนกดยืนยันรับเงิน"
                          : "ยังไม่มีหลักฐานการชำระ · รอลูกค้าแนบสลิปหรือแจ้งเลข Shopee"}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2.5">
                      {[
                        { s: "confirmed", label: "✓ ยืนยันรับเงินแล้ว",   cls: "border-blue-400/25 text-blue-400 hover:bg-blue-400",    idx: 0 },
                        { s: "printing",  label: "⬡ Printing",  cls: "border-purple-400/25 text-purple-400 hover:bg-purple-400", idx: 1 },
                        { s: "finishing", label: "✦ เก็บงาน",   cls: "border-fuchsia-400/25 text-fuchsia-400 hover:bg-fuchsia-400", idx: 2 },
                        { s: "shipped",   label: "→ Ship",      cls: "border-orange-400/25 text-orange-400 hover:bg-orange-400", idx: 2 },
                        { s: "delivered", label: "✓ Delivered", cls: "border-emerald-400/25 text-emerald-400 hover:bg-emerald-400", idx: 3 },
                      ].map(btn => (
                        <button key={btn.s}
                          disabled={isCancelled || order.status === "reviewing" || statusIdx >= STATUS_FLOW.indexOf(btn.s) || isUpdating}
                          onClick={() => updateStatus(order.id, btn.s)}
                          className={`px-5 py-2.5 rounded-xl border text-xs font-medium uppercase tracking-wider transition-all hover:text-black disabled:opacity-20 disabled:cursor-not-allowed ${btn.cls}`}>
                          {isUpdating ? "..." : btn.label}
                        </button>
                      ))}
                      <button
                        disabled={isCancelled || order.status === "delivered" || isUpdating}
                        onClick={() => updateStatus(order.id, "cancelled")}
                        className="px-5 py-2.5 rounded-xl border border-red-400/25 text-red-400 text-xs font-medium uppercase tracking-wider hover:bg-red-400 hover:text-black transition-all disabled:opacity-20 disabled:cursor-not-allowed ml-auto">
                        ✕ Cancel
                      </button>
                      {order.customer.email && <a href={`mailto:${order.customer.email}`}
                        className="px-5 py-2.5 rounded-xl border border-foreground/10 text-foreground/40 text-xs font-medium flex items-center gap-1.5 hover:border-foreground/20 hover:text-foreground/70 transition-all">
                        <Send size={11} /> Email
                      </a>}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        </>}
      </main>
    </div>
  )
}
