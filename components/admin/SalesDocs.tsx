"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Loader2, Plus, Printer, Save, Copy, ArrowLeft, Settings, Upload, AlertCircle, Trash2, Receipt } from "lucide-react"
import {
  type SalesDoc, type SalesDocSettings, type DocType, type DocItem,
  DEFAULT_SETTINGS, STATUSES, DOC_NAME, PAY_METHODS, OPT_TEXT,
  blankDoc, netTotal, subtotal, termsText, bahtText, money, thaiDate, addDays, todayBangkok,
  type CatalogItem, parseCatalogRows, mergeCatalog, parsePastedCatalog, addNewCatalog,
} from "@/lib/salesDocs"

const inputCls =
  "w-full bg-foreground/[0.04] border border-foreground/10 rounded-xl px-3 py-2.5 text-base sm:text-sm text-foreground placeholder:text-foreground/30 outline-none focus:border-blue-400/50"
const card = "bg-foreground/[0.025] border border-foreground/8 rounded-3xl p-5"
const btn = "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium border border-foreground/10 hover:border-foreground/25 transition-all disabled:opacity-40"
const btnPri = "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium bg-foreground text-background disabled:opacity-40"

interface Product { id: string; name: string; price: number | null }

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className="text-xs text-foreground/50 mb-1.5 block">{label}</span>{children}</label>
}

/** Amount already received for a quotation (receipts that are not cancelled). */
const paidFor = (docs: SalesDoc[], no: string, exceptId = "") =>
  docs.filter(d => d.type === "RE" && d.ref === no && d.status !== "ยกเลิก" && d.id !== exceptId).reduce((a, d) => a + netTotal(d), 0)

// ─── The A4 paper (screen preview and print) ────────────────────────────────
function Signatures({ d, s }: { d: SalesDoc; s: SalesDocSettings }) {
  return (
    <div className="sg">
      {d.type === "QT" ? <>
        <div>ผู้เสนอราคา{s.signer && <><br />({s.signer})</>}<br />วันที่ ............................</div>
        <div>ผู้อนุมัติสั่งงาน (ลูกค้า)<br />(..........................................)<br />วันที่ ............................</div>
      </> : <>
        <div>ผู้จ่ายเงิน<br />(..........................................)<br />วันที่ ............................</div>
        <div>ผู้รับเงิน{s.signer && <><br />({s.signer})</>}<br />วันที่ {thaiDate(d.date)}</div>
      </>}
    </div>
  )
}

/** Screen preview: one A4 sheet with the signatures at the bottom. */
function Paper({ d, s }: { d: SalesDoc; s: SalesDocSettings }) {
  return <div className="sdoc-page"><PaperBody d={d} s={s} /><Signatures d={d} s={s} /></div>
}

/**
 * Print: the body flows over as many A4 pages as it needs, and the signature block is
 * repeated at the bottom of every page (position:fixed repeats on each printed page;
 * the tfoot spacer keeps that strip clear of the body on every page).
 */
function PrintPaper({ d, s }: { d: SalesDoc; s: SalesDocSettings }) {
  return (
    <div className="sdoc-page sdoc-printpage">
      <table className="pt">
        <tbody><tr><td><PaperBody d={d} s={s} /></td></tr></tbody>
        <tfoot><tr><td><div className="pf-space" /></td></tr></tfoot>
      </table>
      <div className="pf"><Signatures d={d} s={s} /></div>
    </div>
  )
}

function PaperBody({ d, s }: { d: SalesDoc; s: SalesDocSettings }) {
  const [th, en] = DOC_NAME[d.type]
  const items = d.items.filter(i => i.d.trim() || i.p)
  const terms = termsText(d)
  const shopLine = [s.tel && `โทร ${s.tel}`, s.tax && `เลขผู้เสียภาษี ${s.tax}`].filter(Boolean).join(" · ")
  const meta: [string, string][] = [["เลขที่", d.id || "—"], ["วันที่", thaiDate(d.date)]]
  if (d.type === "QT") meta.push(["ยืนราคาถึง", thaiDate(addDays(d.date, d.valid))])
  if (d.type === "RE") { if (d.ref) meta.push(["อ้างอิง", d.ref]); meta.push(["ชำระโดย", d.pay]) }
  return (
    <div className="body">
      <div className="hd">
        <div className="shop"><b>{s.name}</b>{s.addr && <div className="pre">{s.addr}</div>}{shopLine && <div>{shopLine}</div>}</div>
        <div className="ttl">
          <b>{th}</b><small>{en}</small>
          <div className="meta">{meta.map(([a, b]) => <div key={a}>{a} <strong>{b}</strong></div>)}</div>
          {d.status === "ยกเลิก" && <div className="stamp">ยกเลิก</div>}
        </div>
      </div>
      <div className="cu">
        <div className="lbl">{d.type === "RE" ? "ได้รับเงินจาก" : "เสนอราคาถึง"}</div>
        <b>{d.cust.name || "—"}</b>
        {d.cust.addr && <div className="pre">{d.cust.addr}</div>}
        {d.cust.tax && <div>เลขผู้เสียภาษี/บัตรประชาชน {d.cust.tax}</div>}
        {d.cust.tel && <div>โทร {d.cust.tel}</div>}
      </div>
      <table className="items">
        <thead><tr><th style={{ width: 36 }}>#</th><th>รายการ</th><th className="r" style={{ width: 70 }}>จำนวน</th><th className="r" style={{ width: 110 }}>ราคา/หน่วย</th><th className="r" style={{ width: 120 }}>จำนวนเงิน</th></tr></thead>
        <tbody>
          {items.length ? items.map((i, n) => (
            <tr key={n}><td>{n + 1}</td><td className="pre">{i.d}</td><td className="r">{(Number(i.q) || 0).toLocaleString("th-TH")}</td><td className="r">{money(i.p)}</td><td className="r">{money((Number(i.q) || 0) * (Number(i.p) || 0))}</td></tr>
          )) : <tr><td /><td style={{ color: "#999" }}>ยังไม่มีรายการ</td><td /><td /><td /></tr>}
        </tbody>
      </table>
      <div className="tt">
        <div><div className="words">({bahtText(netTotal(d))})</div><div className="vat">{s.vat}</div></div>
        <table>
          <tbody>
            <tr><td>รวมเป็นเงิน</td><td className="r">{money(subtotal(d))}</td></tr>
            {!!d.disc && <tr><td>ส่วนลด</td><td className="r">-{money(d.disc)}</td></tr>}
            <tr className="n"><td>ยอดสุทธิ</td><td className="r">{money(netTotal(d))}</td></tr>
          </tbody>
        </table>
      </div>
      {terms && <div className="nt"><b>{d.type === "RE" ? "หมายเหตุ" : "เงื่อนไข"}</b><div className="pre">{terms}</div></div>}
      {d.type === "QT" && s.bank && <div className="nt"><b>ช่องทางชำระเงิน</b><div className="pre">{s.bank}</div></div>}
    </div>
  )
}

const PAPER_CSS = `
.sdoc-page{width:794px;min-height:1123px;background:#fff;color:#111;font:14px/1.5 "Noto Sans Thai","Sarabun",system-ui,sans-serif;padding:56px 60px;display:flex;flex-direction:column;gap:18px;box-sizing:border-box}
.sdoc-page .pre{white-space:pre-line}
.sdoc-page .body{display:flex;flex-direction:column;gap:18px}
.sdoc-page .hd{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #111;padding-bottom:14px}
.sdoc-page .shop{font-size:13px}.sdoc-page .shop b{display:block;font-size:24px;line-height:1.2}
.sdoc-page .ttl{text-align:right}.sdoc-page .ttl b{display:block;font-size:26px;line-height:1.15;color:#c8371e}
.sdoc-page .ttl small{display:block;font-size:12px;letter-spacing:.5px;color:#555}.sdoc-page .meta{margin-top:8px;font-size:13px}
.sdoc-page .cu{font-size:13px}.sdoc-page .cu .lbl{color:#555}.sdoc-page .cu b{font-size:15px}
.sdoc-page table{width:100%;border-collapse:collapse;font-size:13.5px}
.sdoc-page .items th{background:#111;color:#fff;font-weight:600;padding:7px 8px;text-align:left}
.sdoc-page .items td{padding:7px 8px;border-bottom:1px solid #ddd;vertical-align:top}
.sdoc-page .r{text-align:right!important;font-variant-numeric:tabular-nums;white-space:nowrap}
.sdoc-page .tt{display:grid;grid-template-columns:1fr 260px;gap:20px;align-items:start}
.sdoc-page .tt td{padding:3px 8px}.sdoc-page .tt .n td{border-top:2px solid #111;font-weight:700;font-size:16px;padding-top:7px}
.sdoc-page .words{background:#f3f1ee;padding:8px 10px;font-weight:600}.sdoc-page .vat{font-size:12px;color:#555;margin-top:6px}
.sdoc-page .nt{font-size:12.5px}.sdoc-page .nt b{font-size:13.5px}
.sdoc-page .sg{margin-top:auto;break-inside:avoid;display:grid;grid-template-columns:1fr 1fr;gap:40px;text-align:center;font-size:13px;padding-top:30px}
.sdoc-page .sg>div{border-top:1px solid #111;padding-top:6px}
.sdoc-page .stamp{color:#c8371e;border:3px solid #c8371e;display:inline-block;padding:2px 14px;font-weight:700;font-size:20px;transform:rotate(-8deg);margin-top:6px}
.sdoc-print{display:none}
@media print{
  @page{size:A4;margin:14mm 16mm 0 16mm}
  :root,html.dark,html.light{color-scheme:light!important;background:#fff!important}
  html,body{background:#fff!important;color:#111!important;transition:none!important;height:auto!important;min-height:0!important;overflow:visible!important}
  body>*:not(.sdoc-print){display:none!important}
  .sdoc-print{display:block!important;position:static}
  .sdoc-print .sdoc-printpage{width:auto;min-height:0;padding:0;display:block}
  .sdoc-print .pt{width:100%;border-collapse:collapse}
  .sdoc-print .pt>tbody>tr>td,.sdoc-print .pt>tfoot>tr>td{padding:0}
  .sdoc-print .pf-space{height:42mm}
  .sdoc-print .pf{position:fixed;left:0;right:0;bottom:12mm;background:#fff}
  .sdoc-print .pf .sg{margin:0;padding-top:0}
  .sdoc-print .items tr,.sdoc-print .tt,.sdoc-print .nt,.sdoc-print .cu{break-inside:avoid}
  .sdoc-print .items thead{display:table-header-group}
}`

/** Scales the 794px paper down to the width it is given. */
function Preview({ d, s }: { d: SalesDoc; s: SalesDocSettings }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  const [h, setH] = useState(1123)
  useEffect(() => {
    const fit = () => {
      if (!box.current || !inner.current) return
      setScale(Math.min(1, box.current.clientWidth / 794))
      setH(inner.current.offsetHeight)
    }
    fit()
    const ro = new ResizeObserver(fit)
    if (box.current) ro.observe(box.current)
    if (inner.current) ro.observe(inner.current)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: h * scale }}>
      <div ref={inner} style={{ width: 794, transform: `scale(${scale})`, transformOrigin: "top left" }}><Paper d={d} s={s} /></div>
    </div>
  )
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function SalesDocs() {
  const [docs, setDocs] = useState<SalesDoc[]>([])
  const [settings, setSettings] = useState<SalesDocSettings>(DEFAULT_SETTINGS)
  const [products, setProducts] = useState<Product[]>([])
  const [catalog, setCatalog] = useState<CatalogItem[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<"list" | "edit" | "settings">("list")
  const [cur, setCur] = useState<SalesDoc>(() => blankDoc("QT"))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [q, setQ] = useState("")
  const [ft, setFt] = useState<"" | DocType>("")
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch("/api/admin/sales-docs", { cache: "no-store" })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      setDocs(d.docs); setSettings(d.settings); setCatalog(d.catalog || []); setNotes(d.notes || [])
    } catch (e: any) { setNotes([`โหลดเอกสารไม่สำเร็จ: ${e.message}`]) }
    setLoading(false)
    fetch("/api/shopee-products?all=1", { cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(d => d && setProducts((d.products || []).map((p: any) => ({ id: p.id, name: p.name, price: p.price }))))
      .catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])

  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); if (ok) setTimeout(() => setMsg(m => (m?.text === text ? null : m)), 3500) }
  const open = (d: SalesDoc, isDirty = false) => { setCur(structuredClone(d)); setDirty(isDirty); setMsg(null); setView("edit"); window.scrollTo({ top: 0 }) }
  const up = (f: (d: SalesDoc) => void) => { setCur(c => { const n = structuredClone(c); f(n); return n }); setDirty(true) }
  const setItem = (i: number, k: keyof DocItem, v: string) => up(d => { (d.items[i] as any)[k] = k === "d" ? v : v === "" ? 0 : Number(v) })

  const quotes = useMemo(() => docs.filter(d => d.type === "QT" && d.status !== "ยกเลิก"), [docs])
  const refQuote = cur.type === "RE" && cur.ref ? docs.find(d => d.type === "QT" && d.id === cur.ref) : undefined
  // items to pick: the imported Shopee list first, then website products not already in it
  const pickList = useMemo(() => {
    const names = new Set(catalog.map(c => c.n))
    return [
      ...catalog.map(c => ({ n: c.n, v: c.v, d: c.n + (c.v ? ` (${c.v})` : ""), p: c.p })),
      ...products.filter(p => !names.has(p.name)).map(p => ({ n: p.name, v: "", d: p.name, p: Number(p.price) || 0 })),
    ]
  }, [catalog, products])

  const save = async () => {
    setBusy(true); setMsg(null)
    try {
      const isNew = !cur.id
      const r = await fetch(isNew ? "/api/admin/sales-docs" : `/api/admin/sales-docs/${encodeURIComponent(cur.id)}`, {
        method: isNew ? "POST" : "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ doc: cur }),
      })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      setCur(d.doc); setDirty(false)
      setDocs(list => [d.doc, ...list.filter(x => x.id !== d.doc.id)])
      flash(true, `บันทึก ${d.doc.id} แล้ว`)
    } catch (e: any) { flash(false, `บันทึกไม่สำเร็จ: ${e.message}`) }
    setBusy(false)
  }

  const print = () => {
    const t = document.title
    document.title = cur.id || DOC_NAME[cur.type][0]   // the browser's "Save as PDF" uses this as the file name
    const restore = () => { document.title = t; window.removeEventListener("afterprint", restore) }
    window.addEventListener("afterprint", restore)
    window.print()
  }

  const quick = (k: "dep" | "rest" | "all") => {
    if (!refQuote) return
    const total = netTotal(refQuote), paid = paidFor(docs, refQuote.id, cur.id)
    up(d => {
      if (k === "all") { d.items = structuredClone(refQuote.items); d.disc = refQuote.disc; return }
      d.disc = 0
      d.items = [k === "dep"
        ? { d: `มัดจำ 50% ตามใบเสนอราคาเลขที่ ${refQuote.id}`, q: 1, p: Math.round(total / 2 * 100) / 100 }
        : { d: `ชำระส่วนที่เหลือตามใบเสนอราคาเลขที่ ${refQuote.id}`, q: 1, p: Math.round((total - paid) * 100) / 100 }]
    })
  }

  const onPick = (p: PickItem) => {
    up(d => {
      const it = { d: p.d, q: 1, p: p.p }
      const last = d.items[d.items.length - 1]
      if (last && !last.d.trim() && !last.p) d.items[d.items.length - 1] = it; else d.items.push(it)
    })
  }

  // ── list ──
  const rows = docs
    .filter(d => (!ft || d.type === ft) && (!q || [d.id, d.cust.name, ...d.items.map(i => i.d)].join(" ").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  const month = todayBangkok().slice(0, 7)
  const openQt = docs.filter(d => d.type === "QT" && d.status === "รอตอบรับ")
  const gotMonth = docs.filter(d => d.type === "RE" && d.status !== "ยกเลิก" && d.date.slice(0, 7) === month)

  return (
    <div className="space-y-6" data-testid="sales-docs">
      <style>{PAPER_CSS}</style>
      {mounted && createPortal(<div className="sdoc-print" aria-hidden><PrintPaper d={cur} s={settings} /></div>, document.body)}

      {notes.map(n => (
        <div key={n} className="flex gap-2 items-start rounded-2xl border border-amber-400/30 bg-amber-400/10 text-amber-500 px-4 py-3 text-sm"><AlertCircle size={16} className="mt-0.5 shrink-0" />{n}</div>
      ))}

      {view === "list" && <>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-semibold tracking-tight text-[clamp(1.6rem,4vw,2.5rem)] leading-none">เอกสารขาย</h1>
            <p className="text-sm text-foreground/45 mt-2">ใบเสนอราคาและใบเสร็จรับเงิน เลขที่รันอัตโนมัติ บันทึกในแท็บ Documents ของ Google Sheet</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={btnPri} onClick={() => open(blankDoc("QT", settings))} data-testid="new-qt"><Plus size={15} />ใบเสนอราคา</button>
            <button className={btn} onClick={() => open(blankDoc("RE", settings))} data-testid="new-re"><Receipt size={15} />ใบเสร็จ</button>
            <button className={btn} onClick={() => { setMsg(null); setView("settings") }}><Settings size={15} />ตั้งค่าเอกสาร</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            ["รับเงินเดือนนี้", `${money(gotMonth.reduce((a, d) => a + netTotal(d), 0))} ฿`],
            ["ใบเสนอราคารอตอบรับ", `${openQt.length} ใบ · ${money(openQt.reduce((a, d) => a + netTotal(d), 0))} ฿`],
            ["เอกสารทั้งหมด", `${docs.length} ใบ`],
          ].map(([a, b]) => <div key={a} className={card}><p className="text-xs text-foreground/45">{a}</p><p className="text-2xl font-semibold mt-1">{b}</p></div>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="ค้นหาเลขที่ ลูกค้า หรือรายการ" value={q} onChange={e => setQ(e.target.value)} aria-label="ค้นหาเอกสาร" />
          <select className={`${inputCls} w-auto`} value={ft} onChange={e => setFt(e.target.value as any)} aria-label="ประเภท">
            <option value="">ทุกประเภท</option><option value="QT">ใบเสนอราคา</option><option value="RE">ใบเสร็จรับเงิน</option>
          </select>
        </div>
        {loading ? <div className="flex items-center gap-2 text-foreground/45 text-sm py-10 justify-center"><Loader2 size={16} className="animate-spin" />กำลังโหลด…</div>
        : !rows.length ? <div className={`${card} text-center text-foreground/45 text-sm py-10`}>{docs.length ? "ไม่พบเอกสารที่ค้นหา" : "ยังไม่มีเอกสาร กด “ใบเสนอราคา” เพื่อเริ่ม"}</div>
        : <div className="space-y-2">
          {rows.map(d => {
            const paid = d.type === "QT" ? paidFor(docs, d.id) : 0
            return (
              <button key={d.id} onClick={() => open(d)} data-testid={`doc-${d.id}`}
                className="w-full text-left rounded-2xl border border-foreground/8 bg-foreground/[0.02] hover:border-foreground/20 px-4 py-3 grid grid-cols-2 sm:grid-cols-[150px_1fr_120px_130px] gap-x-4 gap-y-1 items-center">
                <span className={`font-semibold ${d.status === "ยกเลิก" ? "line-through text-foreground/35" : ""}`}>{d.id}</span>
                <span className="text-right sm:text-left text-xs text-foreground/50 sm:order-3">{thaiDate(d.date)}</span>
                <span className="truncate text-sm sm:order-2">{DOC_NAME[d.type][0]} · {d.cust.name || "—"}</span>
                <span className="text-right text-sm sm:order-4">
                  <span className="font-medium">{money(netTotal(d))}</span>
                  <span className="block text-xs text-foreground/45">{d.status}{paid ? ` · รับแล้ว ${money(paid)}` : ""}{d.ref ? ` · ${d.ref}` : ""}</span>
                </span>
              </button>
            )
          })}
        </div>}
      </>}

      {view === "edit" && <>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} onClick={() => { if (dirty && !confirmLeave()) return; setView("list") }}><ArrowLeft size={15} />กลับ</button>
          <h2 className="text-xl font-semibold mr-auto">{DOC_NAME[cur.type][0]} <span className="text-foreground/45 font-normal text-base">{cur.id || "(ออกเลขเมื่อบันทึก)"}</span></h2>
          <button className={btnPri} onClick={save} disabled={busy} data-testid="doc-save">{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}บันทึก</button>
          <button className={btn} onClick={print} disabled={!cur.id || dirty} title={dirty ? "บันทึกก่อนพิมพ์" : ""}><Printer size={15} />พิมพ์ / PDF</button>
          {cur.type === "QT" && cur.id && <button className={btn} onClick={() => {
            const r = blankDoc("RE", settings); r.ref = cur.id; r.cust = { ...cur.cust }; r.items = structuredClone(cur.items); r.disc = cur.disc; open(r, true)
          }}><Receipt size={15} />ออกใบเสร็จ</button>}
          {cur.id && <button className={btn} onClick={() => open({ ...structuredClone(cur), id: "", date: todayBangkok(), status: STATUSES[cur.type][0] }, true)}><Copy size={15} />ทำสำเนา</button>}
        </div>
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-500" : "text-red-400"}`} role="status">{msg.text}</p>}

        <div className="grid grid-cols-1 xl:grid-cols-[440px_1fr] gap-6 items-start">
          <div className={`${card} space-y-4`}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={cur.type === "RE" ? "วันที่รับเงิน" : "วันที่"}><input type="date" className={inputCls} value={cur.date} onChange={e => up(d => { d.date = e.target.value || todayBangkok() })} /></Field>
              <Field label="สถานะ"><select className={inputCls} value={cur.status} onChange={e => up(d => { d.status = e.target.value })}>{STATUSES[cur.type].map(s => <option key={s}>{s}</option>)}</select></Field>
              {cur.type === "QT"
                ? <Field label="ยืนราคา (วัน)"><input type="number" min={1} className={inputCls} value={cur.valid} onChange={e => up(d => { d.valid = Number(e.target.value) || 30 })} /></Field>
                : <>
                  <Field label="อ้างอิงใบเสนอราคา"><select className={inputCls} value={cur.ref} onChange={e => up(d => {
                    d.ref = e.target.value
                    const qd = docs.find(x => x.id === d.ref)
                    if (qd && !d.cust.name) d.cust = { ...qd.cust }
                  })}><option value="">ไม่อ้างอิง</option>{quotes.map(x => <option key={x.id} value={x.id}>{x.id} · {x.cust.name}</option>)}</select></Field>
                  <Field label="ชำระโดย"><select className={inputCls} value={cur.pay} onChange={e => up(d => { d.pay = e.target.value })}>{PAY_METHODS.map(p => <option key={p}>{p}</option>)}</select></Field>
                </>}
            </div>

            <p className="text-sm font-semibold border-t border-foreground/8 pt-4">ลูกค้า</p>
            <Field label="ชื่อลูกค้า / บริษัท">
              <input className={inputCls} list="sdoc-cust" value={cur.cust.name} onChange={e => up(d => {
                d.cust.name = e.target.value
                const prev = docs.find(x => x.cust.name === d.cust.name)
                if (prev && !d.cust.addr && !d.cust.tax) d.cust = { ...prev.cust }
              })} data-testid="cust-name" />
              <datalist id="sdoc-cust">{Array.from(new Set(docs.map(x => x.cust.name).filter(Boolean))).map(n => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label="ที่อยู่"><textarea rows={2} className={inputCls} value={cur.cust.addr} onChange={e => up(d => { d.cust.addr = e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="เลขผู้เสียภาษี / บัตรประชาชน"><input className={inputCls} inputMode="numeric" value={cur.cust.tax} onChange={e => up(d => { d.cust.tax = e.target.value })} /></Field>
              <Field label="โทร"><input type="tel" className={inputCls} value={cur.cust.tel} onChange={e => up(d => { d.cust.tel = e.target.value })} /></Field>
            </div>

            <p className="text-sm font-semibold border-t border-foreground/8 pt-4">รายการ</p>
            <ProductPicker items={pickList} onPick={onPick} />
            {refQuote && <div className="space-y-2">
              <p className="text-xs text-foreground/50">{refQuote.id} ยอด {money(netTotal(refQuote))} · รับแล้ว {money(paidFor(docs, refQuote.id, cur.id))}</p>
              <div className="flex flex-wrap gap-2">
                <button className={btn} onClick={() => quick("dep")}>มัดจำ 50%</button>
                <button className={btn} onClick={() => quick("rest")}>ส่วนที่เหลือ</button>
                <button className={btn} onClick={() => quick("all")}>เต็มจำนวนตามรายการ</button>
              </div>
            </div>}
            <div className="space-y-2">
              {cur.items.map((it, i) => (
                <div key={i} className="grid grid-cols-[1fr_64px_96px_40px] gap-2 items-start">
                  <textarea rows={1} className={inputCls} placeholder="รายการ" value={it.d} onChange={e => setItem(i, "d", e.target.value)} aria-label={`รายการที่ ${i + 1}`} data-testid={`item-d-${i}`} />
                  <input type="number" min={0} step="any" className={inputCls} value={it.q} onChange={e => setItem(i, "q", e.target.value)} aria-label="จำนวน" />
                  <input type="number" min={0} step="0.01" className={inputCls} value={it.p} onChange={e => setItem(i, "p", e.target.value)} aria-label="ราคาต่อหน่วย" data-testid={`item-p-${i}`} />
                  <button className="min-h-[44px] text-red-400 hover:text-red-300" aria-label="ลบรายการ" onClick={() => up(d => { d.items.splice(i, 1); if (!d.items.length) d.items.push({ d: "", q: 1, p: 0 }) })}><Trash2 size={15} className="mx-auto" /></button>
                </div>
              ))}
              <button className={btn} onClick={() => up(d => { d.items.push({ d: "", q: 1, p: 0 }) })}><Plus size={15} />เพิ่มรายการ</button>
            </div>
            <div className="grid grid-cols-2 gap-3 items-end">
              <Field label="ส่วนลด (บาท)"><input type="number" min={0} step="0.01" className={inputCls} value={cur.disc || ""} onChange={e => up(d => { d.disc = Number(e.target.value) || 0 })} /></Field>
              <div className="text-right pb-2"><span className="text-xs text-foreground/50 block">ยอดสุทธิ</span><span className="text-xl font-semibold" data-testid="doc-total">{money(netTotal(cur))}</span></div>
            </div>
            <Field label={cur.type === "RE" ? "หมายเหตุ" : "หมายเหตุ / เงื่อนไข"}><textarea rows={5} className={inputCls} value={cur.note} onChange={e => up(d => { d.note = e.target.value })} /></Field>
            {cur.type === "QT" && <div className="space-y-1">
              <span className="text-xs text-foreground/50 block">เงื่อนไขเพิ่มเติม (แสดงเฉพาะข้อที่เลือก)</span>
              <div className="rounded-xl border border-foreground/10 px-3 py-1">
                {(["rights", "defect"] as const).map(k => (
                  <label key={k} className="flex gap-3 items-start py-2 text-sm cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 mt-0.5 accent-blue-500" checked={cur.opts[k]} onChange={e => up(d => { d.opts[k] = e.target.checked })} />{OPT_TEXT[k]}
                  </label>
                ))}
                <span className="text-xs text-foreground/45 block pt-2">ค่าจัดส่ง</span>
                {([["", "ไม่ระบุ"], ["excl", OPT_TEXT.excl], ["free", "จัดส่งฟรี"]] as const).map(([v, l]) => (
                  <label key={v || "none"} className="flex gap-3 items-start py-2 text-sm cursor-pointer">
                    <input type="radio" name="sdoc-ship" className="w-4 h-4 mt-0.5 accent-blue-500" checked={cur.opts.ship === v} onChange={() => up(d => { d.opts.ship = v })} />{l}
                  </label>
                ))}
              </div>
            </div>}
          </div>
          <div className="rounded-3xl bg-foreground/[0.06] p-3 sm:p-4"><Preview d={cur} s={settings} /></div>
        </div>
      </>}

      {view === "settings" && <SettingsPanel settings={settings} docsCount={docs.length} catalog={catalog} setCatalog={setCatalog}
        onBack={() => setView("list")}
        onSaved={s => { setSettings(s); flash(true, "บันทึกการตั้งค่าแล้ว") }}
        onImported={() => load()} msg={msg} flash={flash} />}
    </div>
  )

  function confirmLeave() { return window.confirm("ยังไม่ได้บันทึก ออกจากหน้านี้เลยไหม?") }
}

interface PickItem { n: string; v: string; d: string; p: number }

/**
 * Searchable product list that shows every name in full (a native <datalist> cuts long
 * Shopee titles off): one block per product, its options and prices underneath.
 */
function ProductPicker({ items, onPick }: { items: PickItem[]; onPick: (p: PickItem) => void }) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])

  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const map = new Map<string, PickItem[]>()
    for (const it of items) {
      const hay = (it.n + " " + it.v).toLowerCase()
      if (words.every(w => hay.includes(w))) map.set(it.n, [...(map.get(it.n) || []), it])
    }
    return Array.from(map.entries())
  }, [items, q])
  const shown = groups.slice(0, 40)
  const pick = (it: PickItem) => { onPick(it); setQ(""); setOpen(false) }

  return (
    <div ref={box} className="relative">
      <Field label="เลือกสินค้าจาก Shopee">
        <input className={inputCls} value={q} disabled={!items.length} data-testid="pick-product"
          placeholder={items.length ? `พิมพ์ชื่อสินค้าเพื่อค้นหา (${items.length} รายการ)` : "ยังไม่มีรายการสินค้า: นำเข้าไฟล์จาก Shopee ที่ ตั้งค่าเอกสาร"}
          onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setOpen(true) }}
          onKeyDown={e => {
            if (e.key === "Escape") setOpen(false)
            if (e.key === "ArrowDown") { e.preventDefault(); box.current?.querySelector<HTMLButtonElement>("[data-pick]")?.focus() }
          }} />
      </Field>
      {open && items.length > 0 && (
        <div className="absolute z-30 left-0 right-0 mt-1 max-h-[60vh] overflow-y-auto rounded-2xl border border-foreground/15 bg-background shadow-xl p-2 space-y-2"
          role="listbox" data-testid="pick-list"
          onKeyDown={e => {
            const btns = Array.from(box.current?.querySelectorAll<HTMLButtonElement>("[data-pick]") || [])
            const i = btns.indexOf(document.activeElement as HTMLButtonElement)
            if (e.key === "ArrowDown") { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)]?.focus() }
            if (e.key === "ArrowUp") { e.preventDefault(); i <= 0 ? box.current?.querySelector("input")?.focus() : btns[i - 1]?.focus() }
            if (e.key === "Escape") setOpen(false)
          }}>
          {!shown.length && <p className="text-sm text-foreground/45 px-2 py-3">ไม่พบสินค้าที่ค้นหา</p>}
          {shown.map(([name, opts]) => (
            <div key={name} className="rounded-xl bg-foreground/[0.03] p-2">
              {opts.length === 1 && !opts[0].v ? (
                <button type="button" data-pick role="option" aria-selected={false} onClick={() => pick(opts[0])}
                  className="w-full text-left rounded-lg px-2 py-2 hover:bg-foreground/[0.06] focus:bg-foreground/[0.08] outline-none flex justify-between gap-3">
                  <span className="text-sm leading-snug whitespace-normal break-words">{name}</span>
                  <span className="text-sm font-medium shrink-0">{opts[0].p ? `${money(opts[0].p)} ฿` : "—"}</span>
                </button>
              ) : <>
                <p className="text-sm font-medium leading-snug whitespace-normal break-words px-2 pt-1 pb-1.5">{name}</p>
                <div className="grid gap-1">
                  {opts.map(o => (
                    <button key={o.v} type="button" data-pick role="option" aria-selected={false} onClick={() => pick(o)}
                      className="w-full text-left rounded-lg px-3 py-2 min-h-[40px] border border-foreground/8 hover:border-foreground/25 hover:bg-foreground/[0.06] focus:bg-foreground/[0.08] outline-none flex justify-between gap-3">
                      <span className="text-sm leading-snug whitespace-normal break-words">{o.v || "ไม่มีตัวเลือก"}</span>
                      <span className="text-sm font-medium shrink-0">{o.p ? `${money(o.p)} ฿` : "—"}</span>
                    </button>
                  ))}
                </div>
              </>}
            </div>
          ))}
          {groups.length > shown.length && <p className="text-xs text-foreground/45 px-2 py-1">แสดง {shown.length} จาก {groups.length} สินค้า พิมพ์คำค้นเพิ่มเพื่อหาให้แคบลง</p>}
        </div>
      )}
    </div>
  )
}

function SettingsPanel({ settings, onBack, onSaved, onImported, msg, flash, catalog, setCatalog }: {
  settings: SalesDocSettings; docsCount: number; onBack: () => void; onSaved: (s: SalesDocSettings) => void; onImported: () => void
  catalog: CatalogItem[]; setCatalog: (c: CatalogItem[]) => void
  msg: { ok: boolean; text: string } | null; flash: (ok: boolean, t: string) => void
}) {
  const [s, setS] = useState(settings)
  const [busy, setBusy] = useState(false)
  const [withSettings, setWithSettings] = useState(true)
  const set = (k: keyof SalesDocSettings, v: string) => setS(x => ({ ...x, [k]: v }))
  const F = (k: keyof SalesDocSettings, label: string, rows = 0) => (
    <Field label={label}>{rows ? <textarea rows={rows} className={inputCls} value={s[k]} onChange={e => set(k, e.target.value)} />
      : <input className={inputCls} value={s[k]} onChange={e => set(k, e.target.value)} />}</Field>
  )
  const save = async () => {
    setBusy(true)
    try {
      const r = await fetch("/api/admin/sales-docs/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: s }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      setS(d.settings); onSaved(d.settings)
    } catch (e: any) { flash(false, `บันทึกไม่สำเร็จ: ${e.message}`) }
    setBusy(false)
  }
  const importFile = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      const backup = JSON.parse(await f.text())
      const r = await fetch("/api/admin/sales-docs/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ backup, withSettings }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      if (d.settings) setS(d.settings)
      flash(true, `นำเข้า ${d.added} จาก ${d.total} เอกสาร (ข้ามเลขที่ที่มีอยู่แล้ว)${d.settings ? " และตั้งค่าร้าน" : ""}`)
      onImported()
    } catch (e: any) { flash(false, `นำเข้าไม่สำเร็จ: ${e.message}`) }
    setBusy(false)
  }
  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-2">
        <button className={btn} onClick={onBack}><ArrowLeft size={15} />กลับ</button>
        <h2 className="text-xl font-semibold mr-auto">ตั้งค่าเอกสาร</h2>
        <button className={btnPri} onClick={save} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}บันทึก</button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-500" : "text-red-400"}`} role="status">{msg.text}</p>}
      <div className={`${card} space-y-4`}>
        {F("name", "ชื่อร้าน")}{F("addr", "ที่อยู่ร้าน", 2)}
        <div className="grid sm:grid-cols-2 gap-3">{F("tel", "โทร / LINE")}{F("tax", "เลขผู้เสียภาษี / บัตรประชาชน")}</div>
        {F("bank", "บัญชีรับเงิน (แสดงในใบเสนอราคา)", 2)}{F("signer", "ชื่อผู้ลงนาม")}
        <div className="grid sm:grid-cols-2 gap-3">{F("qp", "ตัวนำเลขใบเสนอราคา")}{F("rp", "ตัวนำเลขใบเสร็จ")}</div>
        <p className="text-xs text-foreground/45">เลขที่ = ตัวนำ + ปี พ.ศ. + ลำดับ 4 หลัก เช่น QT2569-0001 เริ่มนับใหม่ทุกปี (ตัวอักษรอังกฤษและตัวเลขเท่านั้น)</p>
        {F("vat", "หมายเหตุภาษี", 2)}{F("qt", "เงื่อนไขมาตรฐานของใบเสนอราคา", 5)}{F("re", "หมายเหตุใบเสร็จ", 2)}
      </div>
      <CatalogPanel catalog={catalog} setCatalog={setCatalog} flash={flash} />
      <div className={`${card} space-y-3`}>
        <p className="text-sm font-semibold flex items-center gap-2"><Upload size={15} />นำเข้าไฟล์สำรอง</p>
        <p className="text-xs text-foreground/45">ไฟล์ .json ที่ดาวน์โหลดจากระบบเอกสารเดิม เอกสารที่เลขที่ซ้ำกับที่มีอยู่จะถูกข้าม</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4 accent-blue-500" checked={withSettings} onChange={e => setWithSettings(e.target.checked)} />นำเข้าการตั้งค่าร้านจากไฟล์ด้วย</label>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={e => { importFile(e.target.files?.[0]); e.target.value = "" }} className="text-sm" data-testid="doc-import" />
      </div>
    </div>
  )
}

function CatalogPanel({ catalog, setCatalog, flash }: { catalog: CatalogItem[]; setCatalog: (c: CatalogItem[]) => void; flash: (ok: boolean, t: string) => void }) {
  const [list, setList] = useState(catalog)
  const [q, setQ] = useState("")
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(false)
  const [paste, setPaste] = useState("")
  useEffect(() => { setList(catalog); setChanged(false) }, [catalog])
  const addPasted = async () => {
    const incoming = parsePastedCatalog(paste)
    if (!incoming.length) return
    const { items, added, skipped } = addNewCatalog(list, incoming)
    if (!added.length) { flash(true, `ทุกรายการมีอยู่แล้ว (${skipped.length})`); return }
    await save(items, `เพิ่ม ${added.length} รายการ${skipped.length ? ` · ข้าม ${skipped.length} ที่มีอยู่แล้ว` : ""}`)
    setPaste("")
  }

  const save = async (items: CatalogItem[], okText: string) => {
    setBusy(true)
    try {
      const r = await fetch("/api/admin/sales-docs/catalog", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
      setCatalog(d.items); flash(true, okText)
    } catch (e: any) { flash(false, `บันทึกรายการสินค้าไม่สำเร็จ: ${e.message}`) }
    setBusy(false)
  }
  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      let sheets: string[][][]
      if (/\.csv$/i.test(f.name)) { const { readCsvRows } = await import("@/lib/xlsxRows"); sheets = [readCsvRows(await f.text())] }
      else { const { readXlsxRows } = await import("@/lib/xlsxRows"); sheets = readXlsxRows(await f.arrayBuffer()) }
      let rows: CatalogItem[] = []
      for (const sh of sheets) { rows = parseCatalogRows(sh); if (rows.length) break }
      if (!rows.length) { flash(false, "ไม่พบคอลัมน์ชื่อสินค้าในไฟล์ (ใช้ไฟล์ที่ดาวน์โหลดจาก Shopee Seller Centre)"); return }
      const priced = rows.filter(r => r.p).length
      await save(mergeCatalog(list, rows), `นำเข้า ${rows.length} รายการ${priced ? ` (มีราคา ${priced})` : " (ไฟล์นี้ไม่มีราคา ใส่ราคาเองได้ด้านล่าง)"}`)
    } catch { flash(false, "อ่านไฟล์ไม่ได้ ใช้ไฟล์ .xlsx หรือ .csv") }
  }
  const shown = list.map((it, i) => ({ it, i })).filter(({ it }) => !q || (it.n + " " + it.v).toLowerCase().includes(q.toLowerCase()))

  return (
    <div className={`${card} space-y-3`}>
      <p className="text-sm font-semibold flex items-center gap-2"><Upload size={15} />สินค้า Shopee สำหรับเลือกเป็นรายการในเอกสาร</p>
      <p className="text-xs text-foreground/45">Shopee Seller Centre → สินค้าของฉัน → แก้ไขสินค้าแบบชุด → เลือก “ข้อมูลการขาย” (มีราคาและตัวเลือกสินค้า) → ดาวน์โหลด แล้วนำไฟล์ .xlsx มาใส่ที่นี่ สินค้าเดิมจะอัปเดตราคาให้</p>
      <input type="file" accept=".xlsx,.csv" disabled={busy} onChange={e => { importFile(e.target.files?.[0]); e.target.value = "" }} className="text-sm" data-testid="catalog-import" />
      <Field label="หรือเพิ่มเอง: วางรายการ บรรทัดละ 1 รายการ ใส่ราคาด้วยได้แบบ “ชื่อสินค้า | 120” (รายการที่มีอยู่แล้วจะไม่ซ้ำ)">
        <textarea rows={4} className={inputCls} value={paste} onChange={e => setPaste(e.target.value)} placeholder={"Epson 003 Box BK | 250\nค่าบริการซ่อม"} data-testid="catalog-paste" />
      </Field>
      <button className={btn} disabled={busy || !paste.trim()} onClick={addPasted} data-testid="catalog-add"><Plus size={15} />เพิ่มรายการ</button>
      {list.length > 0 && <>
        <div className="flex flex-wrap gap-2 items-center">
          <input className={`${inputCls} flex-1 min-w-[180px]`} placeholder={`ค้นหาใน ${list.length} รายการ`} value={q} onChange={e => setQ(e.target.value)} aria-label="ค้นหาสินค้า" />
          <button className={btnPri} disabled={busy || !changed} onClick={() => save(list, "บันทึกรายการสินค้าแล้ว")}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}บันทึกราคา</button>
        </div>
        <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
          {shown.slice(0, 200).map(({ it, i }) => (
            <div key={it.n + "|" + it.v} className="grid grid-cols-[1fr_96px_40px] gap-2 items-center">
              <span className="text-sm leading-snug">{it.n}{it.v && <span className="text-foreground/50"> ({it.v})</span>}</span>
              <input type="number" min={0} step="0.01" className={inputCls} value={it.p || ""} placeholder="ราคา" aria-label="ราคา"
                onChange={e => { const n = [...list]; n[i] = { ...it, p: Number(e.target.value) || 0 }; setList(n); setChanged(true) }} />
              <button className="min-h-[44px] text-red-400 hover:text-red-300" aria-label="ลบสินค้า" onClick={() => { setList(list.filter((_, j) => j !== i)); setChanged(true) }}><Trash2 size={15} className="mx-auto" /></button>
            </div>
          ))}
        </div>
      </>}
    </div>
  )
}
