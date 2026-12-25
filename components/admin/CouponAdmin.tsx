"use client"

import { useEffect, useState } from "react"
import { Loader2, Plus, Trash2, Save, TicketPercent } from "lucide-react"
import { IKEA_BOARD_ITEM_ID, type Coupon } from "@/lib/coupons"

type Product = { id: string; name: string; url: string }
const itemIdOf = (url: string) => String(url || "").match(/(\d{5,20})\/?$/)?.[1] ?? ""

// The form shows Bangkok time; the list stores ISO (UTC).
const toLocal = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16)
const fromLocal = (v: string) => new Date(Date.parse(`${v}:00+07:00`)).toISOString()

const blank = (): Coupon => ({
  code: "", pct: 10, maxBaht: 100, minSpend: 0, expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
  active: true, banner: false, scope: "all", excludeItemIds: [IKEA_BOARD_ITEM_ID], note: "",
})

/** Admin: discount codes and promotions shown on the website. */
export default function CouponAdmin() {
  const [list, setList] = useState<Coupon[] | null>(null)
  const [used, setUsed] = useState<Record<string, number>>({})
  const [products, setProducts] = useState<Product[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  const load = async () => {
    const r = await fetch("/api/admin/coupons", { cache: "no-store" }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    if (r?.ok) { setList(d.coupons); setUsed(d.used || {}) } else setMsg(d?.error || "โหลดไม่สำเร็จ")
  }
  useEffect(() => {
    load()
    fetch("/api/shopee-products?all=1").then(r => (r.ok ? r.json() : { products: [] })).then(d => setProducts(d.products || [])).catch(() => {})
  }, [])

  const edit = (i: number, patch: Partial<Coupon>) => setList(l => l!.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const save = async () => {
    setBusy(true); setMsg("")
    const r = await fetch("/api/admin/coupons", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coupons: list }) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (r?.ok) { setList(d.coupons); setMsg("บันทึกแล้ว") } else setMsg(d?.error || "บันทึกไม่สำเร็จ")
  }

  const input = "bg-foreground/[0.04] border border-foreground/10 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-400/50"
  if (!list) return <p className="text-sm text-foreground/50 flex items-center gap-2"><Loader2 size={14} className="animate-spin" />กำลังโหลด… {msg}</p>
  return (
    <div className="space-y-5" data-testid="coupon-admin">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2"><TicketPercent size={18} />โค้ดส่วนลด / โปรโมชัน</h2>
          <p className="text-sm text-foreground/50">ลูกค้าต้องเข้าสู่ระบบด้วยอีเมลก่อนใช้โค้ด 1 บัญชีใช้แต่ละโค้ดได้ 1 ครั้ง (ออเดอร์ที่ยกเลิกไม่นับ) · เปิด &quot;แสดงบนเว็บ&quot; เพื่อโชว์เป็นโปรโมชันพร้อมปุ่มคัดลอกโค้ด</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setList(l => [...l!, blank()])} className="px-3 py-2 rounded-lg border border-foreground/15 text-sm flex items-center gap-1" data-testid="coupon-add"><Plus size={14} />เพิ่มโค้ด</button>
          <button type="button" onClick={save} disabled={busy} className="px-4 py-2 rounded-lg bg-foreground text-background text-sm font-medium flex items-center gap-1 disabled:opacity-40" data-testid="coupon-save">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}บันทึก</button>
        </div>
      </div>
      {msg && <p className="text-sm" role="status" data-testid="coupon-msg">{msg}</p>}
      {list.length === 0 && <p className="text-sm text-foreground/50">ยังไม่มีโค้ด กด &quot;เพิ่มโค้ด&quot;</p>}

      {list.map((c, i) => {
        const expired = Date.parse(c.expiresAt) <= Date.now()
        return (
          <div key={i} className="rounded-2xl border border-foreground/10 p-4 space-y-3" data-testid="coupon-row">
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1"><span className="block text-xs text-foreground/50">โค้ด</span>
                <input className={`${input} uppercase font-mono w-40`} value={c.code} maxLength={30} data-testid="coupon-code"
                  onChange={e => edit(i, { code: e.target.value.toUpperCase().replace(/\s/g, "") })} placeholder="NEWYEAR25" /></label>
              <label className="space-y-1"><span className="block text-xs text-foreground/50">ลด (%)</span>
                <input className={`${input} w-20`} type="number" min={1} max={100} value={c.pct} data-testid="coupon-pct" onChange={e => edit(i, { pct: Number(e.target.value) })} /></label>
              <label className="space-y-1"><span className="block text-xs text-foreground/50">ลดสูงสุด (บาท, 0 = ไม่จำกัด)</span>
                <input className={`${input} w-28`} type="number" min={0} value={c.maxBaht} data-testid="coupon-max" onChange={e => edit(i, { maxBaht: Number(e.target.value) })} /></label>
              <label className="space-y-1"><span className="block text-xs text-foreground/50">ยอดขั้นต่ำ (บาท)</span>
                <input className={`${input} w-24`} type="number" min={0} value={c.minSpend} onChange={e => edit(i, { minSpend: Number(e.target.value) })} /></label>
              <label className="space-y-1"><span className="block text-xs text-foreground/50">หมดอายุ (เวลาไทย)</span>
                <input className={input} type="datetime-local" value={toLocal(c.expiresAt)} data-testid="coupon-expires"
                  onChange={e => e.target.value && edit(i, { expiresAt: fromLocal(e.target.value) })} /></label>
              <label className="space-y-1"><span className="block text-xs text-foreground/50">ใช้กับ</span>
                <select className={input} value={c.scope} onChange={e => edit(i, { scope: e.target.value as Coupon["scope"] })}>
                  <option value="all">ทุกอย่าง</option><option value="shop">สินค้าพร้อมขาย</option><option value="print">งานรับพิมพ์ 3D</option>
                </select></label>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={c.active} onChange={e => edit(i, { active: e.target.checked })} />เปิดใช้</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={c.banner} data-testid="coupon-banner" onChange={e => edit(i, { banner: e.target.checked })} />แสดงบนเว็บ (โปรโมชัน)</label>
              <input className={`${input} flex-1 min-w-[10rem]`} value={c.note} maxLength={80} onChange={e => edit(i, { note: e.target.value })} placeholder="ข้อความโปร เช่น โปรปีใหม่" />
              <span className={expired ? "text-red-400" : c.active ? "text-emerald-500" : "text-foreground/40"}>{expired ? "หมดอายุแล้ว" : c.active ? "ใช้ได้อยู่" : "ปิดอยู่"}</span>
              <span className="text-foreground/50" data-testid="coupon-used">ใช้แล้ว {used[c.code] || 0} ออเดอร์</span>
              <button type="button" onClick={() => confirm(`ลบโค้ด ${c.code || "นี้"}?`) && setList(l => l!.filter((_, j) => j !== i))} className="text-red-400 flex items-center gap-1"><Trash2 size={14} />ลบ</button>
            </div>
            {c.scope !== "print" && (
              <details className="text-sm">
                <summary className="cursor-pointer text-foreground/60">สินค้าที่ไม่ร่วมรายการ ({c.excludeItemIds.length})</summary>
                <div className="mt-2 max-h-56 overflow-auto grid sm:grid-cols-2 gap-1 pr-2">
                  {products.map(p => {
                    const id = itemIdOf(p.url)
                    if (!id) return null
                    const on = c.excludeItemIds.includes(id)
                    return (
                      <label key={p.id} className="flex items-start gap-2 py-0.5">
                        <input type="checkbox" checked={on} className="mt-1" data-testid={`coupon-exclude-${id}`}
                          onChange={e => edit(i, { excludeItemIds: e.target.checked ? [...c.excludeItemIds, id] : c.excludeItemIds.filter(x => x !== id) })} />
                        <span className={on ? "" : "text-foreground/60"}>{p.name}</span>
                      </label>
                    )
                  })}
                </div>
              </details>
            )}
          </div>
        )
      })}
    </div>
  )
}
