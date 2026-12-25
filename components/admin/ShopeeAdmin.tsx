"use client"
import { useCallback, useEffect, useState } from "react"
import {
  Plus, Trash2, Pencil, ExternalLink, Eye, EyeOff, Loader2, AlertCircle, Link2, X, Save, Package, Search,
} from "lucide-react"
import { matchesSearch } from "@/lib/search"
import { parseShopeeSalesInfo } from "@/lib/shopee"
import {
  guessNameFromUrl, normalizeShopeeUrl, parseShopeeIds, isSellerCentreUrl, SELLER_CENTRE_ERROR, type ShopeeProduct,
} from "@/lib/shopee"

/** Product details handed over from the AI copywriter (คำนวณราคาขาย tab). */
export type ShopeeDraft = { name: string; price: number | null; description: string }

type Form = { url: string; name: string; price: string; imageUrl: string; description: string; sortOrder: string }
const EMPTY: Form = { url: "", name: "", price: "", imageUrl: "", description: "", sortOrder: "0" }

const inputCls =
  "w-full bg-foreground/[0.04] border border-foreground/10 rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/20 outline-none focus:border-blue-400/40 transition-all"

export default function ShopeeAdmin({ draft, onDraftUsed }: { draft?: ShopeeDraft | null; onDraftUsed?: () => void } = {}) {
  const [products, setProducts] = useState<ShopeeProduct[]>([])
  const [q, setQ] = useState("")
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const importFile = async (f: File | undefined) => {
    if (!f) return
    setImporting(true); setImportMsg(null)
    try {
      const { readXlsxRows, readCsvRows } = await import("@/lib/xlsxRows")
      const sheets = /\.csv$/i.test(f.name) ? [readCsvRows(await f.text())] : readXlsxRows(await f.arrayBuffer())
      const items = sheets.flatMap(rows => parseShopeeSalesInfo(rows))
      if (!items.length) throw new Error("ไม่พบสินค้าในไฟล์ ใช้ไฟล์ “mass update sales info” ที่ดาวน์โหลดจาก Shopee Seller Centre")
      const r = await fetch("/api/admin/shopee-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ products: items }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      setImportMsg({ ok: true, text: `นำเข้าแล้ว: เพิ่มใหม่ ${d.added} · อัปเดต ${d.updated} รายการ (รวมตัวเลือก ${items.reduce((s, x) => s + x.variants.length, 0)} แบบ)` })
      await load()
    } catch (e: any) { setImportMsg({ ok: false, text: e.message }) }
    setImporting(false)
  }
  const [storage, setStorage] = useState<string>("")
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<Form>(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch("/api/shopee-products?all=1", { cache: "no-store" })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "โหลดไม่สำเร็จ")
      setProducts(d.products); setStorage(d.storage)
    } catch (e: any) { setError(e.message) }
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  // Prefill from the AI copywriter; keep whatever link was already typed
  useEffect(() => {
    if (!draft) return
    setEditingId(null); setError("")
    setForm(f => ({
      ...EMPTY, url: f.url,
      name: draft.name.slice(0, 200),
      price: draft.price === null ? "" : String(draft.price),
      description: draft.description.slice(0, 500),
    }))
    setNotice("เติมชื่อ ราคา และคำอธิบายจาก AI แล้ว: วางลิงก์สินค้า Shopee และลิงก์รูป แล้วกดเพิ่มสินค้า")
    onDraftUsed?.()
  }, [draft, onDraftUsed])

  const sellerLink = !!form.url && isSellerCentreUrl(form.url)
  const urlValid = !form.url || (normalizeShopeeUrl(form.url) !== null && !sellerLink)
  const ids = form.url ? parseShopeeIds(form.url) : null

  const onUrlChange = (url: string) => {
    setForm(f => {
      // replace the name only while it is still the one guessed from the previous link
      const autoName = !f.name || f.name === guessNameFromUrl(f.url)
      return { ...f, url, name: autoName ? guessNameFromUrl(url) : f.name }
    })
    setError("")
  }

  const reset = () => { setForm(EMPTY); setEditingId(null); setError("") }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError(""); setNotice("")
    try {
      const body = {
        url: form.url, name: form.name,
        price: form.price === "" ? null : form.price,
        imageUrl: form.imageUrl || null, description: form.description || null,
        sortOrder: Number(form.sortOrder) || 0,
      }
      const r = await fetch(editingId ? `/api/shopee-products/${editingId}` : "/api/shopee-products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || "บันทึกไม่สำเร็จ")
      setNotice(editingId ? "อัปเดตสินค้าแล้ว" : "เพิ่มสินค้าแล้ว")
      reset(); await load()
    } catch (e: any) { setError(e.message) }
    setSaving(false)
  }

  const edit = (p: ShopeeProduct) => {
    setEditingId(p.id)
    setForm({
      url: p.url, name: p.name, price: p.price === null ? "" : String(p.price),
      imageUrl: p.imageUrl || "", description: p.description || "", sortOrder: String(p.sortOrder),
    })
    setNotice(""); setError("")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const toggle = async (p: ShopeeProduct) => {
    setBusyId(p.id)
    const r = await fetch(`/api/shopee-products/${p.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: !p.active }),
    })
    if (!r.ok) setError((await r.json()).error || "อัปเดตไม่สำเร็จ")
    await load(); setBusyId(null)
  }

  const remove = async (p: ShopeeProduct) => {
    if (!confirm(`ลบ "${p.name}" ?`)) return
    setBusyId(p.id)
    const r = await fetch(`/api/shopee-products/${p.id}`, { method: "DELETE" })
    if (!r.ok) setError((await r.json()).error || "ลบไม่สำเร็จ")
    if (editingId === p.id) reset()
    await load(); setBusyId(null)
  }

  const shown = products.filter(p => matchesSearch(q, [p.name, p.description, p.price, p.price !== null ? `฿${p.price}` : ""]))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold tracking-tight text-2xl">Shopee Products</h2>
        <p className="text-foreground/35 text-sm mt-1">
          วางลิงก์สินค้าจาก Shopee → แสดงบนหน้าแรกพร้อมปุ่ม “สั่งซื้อ” ที่พาลูกค้าไปหน้าสินค้าใน Shopee
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-foreground/15 text-sm cursor-pointer hover:bg-foreground/5 ${importing ? "opacity-50 pointer-events-none" : ""}`}>
            {importing ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}นำเข้าจากไฟล์ Shopee (mass update sales info)
            <input type="file" accept=".xlsx,.csv" className="hidden" data-testid="shopee-import-file" onChange={e => { importFile(e.target.files?.[0]); e.target.value = "" }} />
          </label>
          <span className="text-xs text-foreground/40">ได้ชื่อ ตัวเลือก และราคาทุกตัวเลือก · สินค้าที่มีอยู่แล้วจะอัปเดตชื่อและราคา · รูปใส่ทีหลังได้</span>
        </div>
        {importMsg && <p role="status" data-testid="shopee-import-msg" className={`text-sm mt-2 ${importMsg.ok ? "text-emerald-400" : "text-red-400"}`}>{importMsg.text}</p>}
        {storage === "emulator" && (
          <p className="text-xs text-amber-400/80 mt-2">
            โหมดทดสอบ: ใช้ Google Sheets จำลองในเครื่อง — สำหรับเว็บจริงให้ตั้งค่า GOOGLE_SHEETS_WEBHOOK_URL และ GOOGLE_SHEETS_WEBHOOK_SECRET
          </p>
        )}
      </div>

      {/* Form */}
      <form onSubmit={submit} data-testid="shopee-form" className="bg-foreground/[0.025] border border-foreground/8 rounded-3xl p-6 space-y-4">
        <p className="text-xs font-medium text-foreground/40 flex items-center gap-2">
          {editingId ? <><Pencil size={12} />แก้ไขสินค้า</> : <><Plus size={12} />เพิ่มสินค้าใหม่</>}
        </p>
        <div>
          <label className="text-xs text-foreground/40 mb-1.5 block">ลิงก์สินค้า Shopee *</label>
          <div className="relative">
            <Link2 size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/25" />
            <input name="url" value={form.url} onChange={e => onUrlChange(e.target.value)} required
              placeholder="https://shopee.co.th/ชื่อสินค้า-i.9883965.123456789"
              className={`${inputCls} pl-10 ${!urlValid ? "border-red-400/50" : ""}`} />
          </div>
          {sellerLink
            ? <p className="text-xs text-red-400 mt-1.5" data-testid="seller-link-warning">{SELLER_CENTRE_ERROR}</p>
            : !urlValid && <p className="text-xs text-red-400 mt-1.5">ต้องเป็นลิงก์จาก shopee.co.th หรือ shp.ee</p>}
          {urlValid && ids && <p className="text-xs text-foreground/30 mt-1.5">Shop ID {ids.shopId} · Item ID {ids.itemId}</p>}
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs text-foreground/40 mb-1.5 block">ชื่อสินค้า *</label>
            <input name="name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required
              placeholder="เช่น ขาตั้งโทรศัพท์ 3D Print" className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-foreground/40 mb-1.5 block">ราคา (บาท)</label>
            <input name="price" type="number" min="0" step="0.01" value={form.price}
              onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="199" className={inputCls} />
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs text-foreground/40 mb-1.5 block">ลิงก์รูปภาพ (คลิกขวารูปใน Shopee → คัดลอกที่อยู่รูปภาพ)</label>
            <input name="imageUrl" value={form.imageUrl} onChange={e => setForm(f => ({ ...f, imageUrl: e.target.value }))}
              placeholder="https://down-th.img.susercontent.com/file/..." className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-foreground/40 mb-1.5 block">ลำดับการแสดง</label>
            <input name="sortOrder" type="number" value={form.sortOrder}
              onChange={e => setForm(f => ({ ...f, sortOrder: e.target.value }))} className={inputCls} />
          </div>
        </div>
        <div>
          <label className="text-xs text-foreground/40 mb-1.5 block">คำอธิบายสั้น</label>
          <input name="description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="วัสดุ PLA · หลายสี" className={inputCls} />
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2.5 px-4 py-3 bg-red-500/8 border border-red-500/25 rounded-xl">
            <AlertCircle size={14} className="text-red-400 shrink-0" />
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}
        {notice && <p className="text-sm text-emerald-400">{notice}</p>}

        <div className="flex gap-2.5">
          <button type="submit" disabled={saving || !urlValid || !form.url || !form.name}
            className="px-5 py-2.5 rounded-xl bg-foreground text-background text-xs font-medium uppercase tracking-wider flex items-center gap-2 disabled:opacity-30">
            {saving ? <Loader2 size={12} className="animate-spin" /> : editingId ? <Save size={12} /> : <Plus size={12} />}
            {editingId ? "บันทึกการแก้ไข" : "เพิ่มสินค้า"}
          </button>
          {editingId && (
            <button type="button" onClick={reset}
              className="px-5 py-2.5 rounded-xl border border-foreground/10 text-foreground/50 text-xs flex items-center gap-2 hover:text-foreground/80">
              <X size={12} />ยกเลิก
            </button>
          )}
        </div>
      </form>

      {/* List */}
      {products.length > 0 && (
        <div className="relative">
          <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/35" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} data-testid="shopee-admin-search" aria-label="ค้นหาสินค้า"
            placeholder={`ค้นหาสินค้าใน ${products.length} รายการ (ชื่อ ราคา รายละเอียด)`}
            className="w-full bg-foreground/[0.04] border border-foreground/10 rounded-xl pl-10 pr-4 py-3 text-sm outline-none focus:border-blue-400/40" />
        </div>
      )}
      <div className="space-y-2.5" data-testid="shopee-admin-list">
        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 size={20} className="animate-spin text-foreground/30" /></div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-foreground/[0.02] border border-foreground/6 rounded-3xl">
            <Package size={36} className="text-foreground/10 mb-3" />
            <p className="text-foreground/25 text-sm">ยังไม่มีสินค้า — วางลิงก์ Shopee ด้านบนเพื่อเริ่ม</p>
          </div>
        ) : shown.length === 0 ? (
          <p className="text-sm text-foreground/45 text-center py-10">ไม่พบสินค้าที่ตรงกับ “{q.trim()}”</p>
        ) : shown.map(p => (
          <div key={p.id} data-testid="shopee-admin-row"
            className={`flex items-center gap-4 p-4 border rounded-2xl ${p.active ? "border-foreground/8 bg-foreground/[0.02]" : "border-foreground/5 bg-foreground/[0.01] opacity-50"}`}>
            <div className="w-14 h-14 rounded-xl bg-foreground/5 overflow-hidden shrink-0 flex items-center justify-center">
              {p.imageUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={p.imageUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                : <Package size={18} className="text-foreground/20" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{p.name}</p>
              <p className="text-xs text-foreground/30 truncate">{p.url}</p>
            </div>
            <span className="font-header text-lg tracking-tighter shrink-0">{p.price !== null ? `฿${p.price.toLocaleString()}` : "—"}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <a href={p.url} target="_blank" rel="noopener noreferrer" title="เปิดใน Shopee"
                className="p-2 rounded-lg border border-foreground/10 text-foreground/40 hover:text-foreground"><ExternalLink size={13} /></a>
              <button onClick={() => toggle(p)} disabled={busyId === p.id} title={p.active ? "ซ่อน" : "แสดง"}
                aria-label={p.active ? "ซ่อนสินค้า" : "แสดงสินค้า"}
                className="p-2 rounded-lg border border-foreground/10 text-foreground/40 hover:text-foreground">
                {p.active ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <button onClick={() => edit(p)} title="แก้ไข" aria-label="แก้ไขสินค้า"
                className="p-2 rounded-lg border border-foreground/10 text-foreground/40 hover:text-foreground"><Pencil size={13} /></button>
              <button onClick={() => remove(p)} disabled={busyId === p.id} title="ลบ" aria-label="ลบสินค้า"
                className="p-2 rounded-lg border border-red-400/20 text-red-400/70 hover:text-red-400"><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
