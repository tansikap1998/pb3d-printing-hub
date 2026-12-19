// Sales documents (ใบเสนอราคา / ใบเสร็จรับเงิน) made in admin → "เอกสารขาย".
// Pure helpers shared by the admin UI and the API routes. Rows live in the
// "Documents" tab of the Google Sheet; the shop's settings in Settings → key "salesDocs".

export type DocType = "QT" | "RE"
export interface DocItem { d: string; q: number; p: number }
export interface DocOpts { rights: boolean; defect: boolean; ship: "" | "excl" | "free" }
export interface SalesDoc {
  id: string            // the document number, e.g. QT2569-0001 ("" until saved)
  type: DocType
  date: string          // YYYY-MM-DD
  status: string
  ref: string           // receipt → the quotation it belongs to
  cust: { name: string; addr: string; tax: string; tel: string }
  items: DocItem[]
  disc: number
  note: string
  valid: number         // quotation: days the price holds
  pay: string           // receipt: payment method
  opts: DocOpts
  created_at?: string
  updated_at?: string
}
export interface SalesDocSettings {
  name: string; addr: string; tel: string; tax: string; bank: string; signer: string
  qp: string; rp: string; vat: string; qt: string; re: string
}

/** A row of the "Documents" tab (see integrations/google-sheets/Code.gs). */
export interface DocRow {
  id: string; type: string; date: string; status: string; ref: string
  customer_name: string; customer_address: string; customer_tax: string; customer_tel: string
  items: string; discount: number | null; total: number | null; valid_days: number | null
  pay_method: string; note: string; opts: string; created_at: string; updated_at: string
}

export const SETTINGS_KEY = "salesDocs"
export const STATUSES: Record<DocType, string[]> = {
  QT: ["รอตอบรับ", "ตอบรับแล้ว", "ไม่ตอบรับ", "ยกเลิก"],
  RE: ["ชำระแล้ว", "ยกเลิก"],
}
export const DOC_NAME: Record<DocType, [string, string]> = { QT: ["ใบเสนอราคา", "QUOTATION"], RE: ["ใบเสร็จรับเงิน", "RECEIPT"] }
export const PAY_METHODS = ["โอนเงิน", "เงินสด", "พร้อมเพย์", "เช็ค"]
export const OPT_TEXT = {
  rights: "ไฟล์และสิทธิ์ในงานออกแบบโอนให้ผู้ว่าจ้างเมื่อชำระครบแล้วเท่านั้น",
  defect: "ผู้ว่าจ้างแจ้งชิ้นงานชำรุดได้ภายใน 7 วันหลังรับของ",
  excl: "ราคายังไม่รวมค่าจัดส่ง",
  free: "จัดส่งฟรี ไม่มีค่าใช้จ่ายเพิ่ม",
} as const

export const DEFAULT_SETTINGS: SalesDocSettings = {
  name: "PB3D", addr: "", tel: "", tax: "", bank: "", signer: "", qp: "QT", rp: "RE",
  vat: "ร้านไม่ได้จดทะเบียนภาษีมูลค่าเพิ่ม (VAT) ราคานี้ไม่มี VAT และไม่สามารถออกใบกำกับภาษีได้",
  qt: "1. ชำระมัดจำ 50% ก่อนเริ่มงาน ส่วนที่เหลือชำระก่อนจัดส่ง\n2. หากยกเลิกหลังร้านเริ่มงานแล้ว ร้านไม่คืนเงินมัดจำ",
  re: "ได้รับเงินตามรายการข้างต้นเรียบร้อยแล้ว",
}

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v : v == null ? "" : String(v)).slice(0, max)
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
export const cleanPrefix = (v: unknown, fallback: string) => str(v, 20).replace(/[^A-Za-z0-9]/g, "").slice(0, 6) || fallback

export function sanitizeSettings(v: any): SalesDocSettings {
  const s = { ...DEFAULT_SETTINGS }
  if (v && typeof v === "object") for (const k of Object.keys(s) as (keyof SalesDocSettings)[]) if (k in v) s[k] = str(v[k], 4000)
  s.qp = cleanPrefix(s.qp, "QT"); s.rp = cleanPrefix(s.rp, "RE")
  return s
}

export const todayBangkok = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d)

export function blankDoc(type: DocType, s: SalesDocSettings = DEFAULT_SETTINGS): SalesDoc {
  return {
    id: "", type, date: todayBangkok(), status: STATUSES[type][0], ref: "",
    cust: { name: "", addr: "", tax: "", tel: "" }, items: [{ d: "", q: 1, p: 0 }], disc: 0,
    note: type === "QT" ? s.qt : s.re, valid: 30, pay: "โอนเงิน", opts: { rights: false, defect: false, ship: "" },
  }
}

/** Validate a document sent by the browser. Returns an error text or the clean document. */
export function sanitizeDoc(v: any): { ok: true; doc: SalesDoc } | { ok: false; error: string } {
  if (!v || typeof v !== "object") return { ok: false, error: "ข้อมูลเอกสารไม่ถูกต้อง" }
  const type: DocType = v.type === "RE" ? "RE" : v.type === "QT" ? "QT" : (null as any)
  if (!type) return { ok: false, error: "ประเภทเอกสารไม่ถูกต้อง" }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(v.date)) ? String(v.date) : todayBangkok()
  const status = STATUSES[type].includes(v.status) ? v.status : STATUSES[type][0]
  const items: DocItem[] = (Array.isArray(v.items) ? v.items : []).slice(0, 100)
    .map((i: any) => ({ d: str(i?.d, 1000), q: Math.max(0, num(i?.q)), p: Math.max(0, num(i?.p)) }))
    .filter((i: DocItem) => i.d.trim() || i.p)
  const c = v.cust || {}
  const o = v.opts || {}
  return {
    ok: true,
    doc: {
      id: str(v.id, 40), type, date, status, ref: str(v.ref, 40),
      cust: { name: str(c.name, 300), addr: str(c.addr, 1000), tax: str(c.tax, 40), tel: str(c.tel, 60) },
      items: items.length ? items : [{ d: "", q: 1, p: 0 }],
      disc: Math.max(0, num(v.disc)), note: str(v.note, 5000),
      valid: Math.min(365, Math.max(1, Math.round(num(v.valid)) || 30)),
      pay: PAY_METHODS.includes(v.pay) ? v.pay : "โอนเงิน",
      opts: { rights: o.rights === true, defect: o.defect === true, ship: o.ship === "excl" || o.ship === "free" ? o.ship : "" },
    },
  }
}

export const subtotal = (d: Pick<SalesDoc, "items">) => d.items.reduce((a, i) => a + (Number(i.q) || 0) * (Number(i.p) || 0), 0)
export const netTotal = (d: Pick<SalesDoc, "items" | "disc">) => Math.max(0, Math.round((subtotal(d) - (Number(d.disc) || 0)) * 100) / 100)

/** Buddhist-era year of a YYYY-MM-DD date. */
export const beYear = (date: string) => Number(date.slice(0, 4)) + 543
/** Number prefix for a new document: QT2569- (the sheet adds the 4-digit sequence). */
export const numberPrefix = (type: DocType, date: string, s: SalesDocSettings) => `${type === "QT" ? s.qp : s.rp}${beYear(date)}-`

export function toRow(d: SalesDoc): Omit<DocRow, "created_at" | "updated_at"> {
  return {
    id: d.id, type: d.type, date: d.date, status: d.status, ref: d.ref,
    customer_name: d.cust.name, customer_address: d.cust.addr, customer_tax: d.cust.tax, customer_tel: d.cust.tel,
    items: JSON.stringify(d.items), discount: d.disc, total: netTotal(d), valid_days: d.valid,
    pay_method: d.pay, note: d.note, opts: JSON.stringify(d.opts),
  }
}
export function fromRow(r: DocRow): SalesDoc {
  const parse = (s: string, f: any) => { try { return s ? JSON.parse(s) : f } catch { return f } }
  const clean = sanitizeDoc({
    id: r.id, type: r.type, date: String(r.date).slice(0, 10), status: r.status, ref: r.ref,
    cust: { name: r.customer_name, addr: r.customer_address, tax: r.customer_tax, tel: r.customer_tel },
    items: parse(r.items, []), disc: r.discount, note: r.note, valid: r.valid_days, pay: r.pay_method, opts: parse(r.opts, {}),
  })
  const doc = clean.ok ? clean.doc : blankDoc("QT")
  return { ...doc, id: r.id, created_at: r.created_at, updated_at: r.updated_at }
}

/** Notes + the optional terms the admin ticked, numbered after the notes' own numbering. */
export function termsText(d: Pick<SalesDoc, "type" | "note" | "opts">) {
  const note = (d.note || "").replace(/\s+$/, "")
  if (d.type !== "QT") return note
  const o = d.opts || ({} as DocOpts)
  const extra = [o.rights && OPT_TEXT.rights, o.defect && OPT_TEXT.defect, o.ship && OPT_TEXT[o.ship]].filter(Boolean) as string[]
  const n = (note.match(/^\s*\d+\./gm) || []).length
  return [note, ...extra.map((t, i) => (n ? `${n + i + 1}. ` : "• ") + t)].filter(Boolean).join("\n")
}

function readNum(s: string): string {
  s = s.replace(/^0+/, "")
  if (!s) return ""
  if (s.length > 6) return readNum(s.slice(0, -6)) + "ล้าน" + readNum(s.slice(-6))
  const N = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"], P = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"]
  let out = ""
  for (let i = 0; i < s.length; i++) {
    const d = +s[i], p = s.length - i - 1
    if (!d) continue
    if (p === 1 && d === 1) out += "สิบ"
    else if (p === 1 && d === 2) out += "ยี่สิบ"
    else if (p === 0 && d === 1 && s.length > 1) out += "เอ็ด"
    else out += N[d] + P[p]
  }
  return out
}
/** 1234.5 → "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์" */
export function bahtText(n: number): string {
  n = Math.round((Number(n) || 0) * 100) / 100
  if (n < 0) return "ลบ" + bahtText(-n)
  const [i, s] = n.toFixed(2).split(".")
  const b = (readNum(i) || "ศูนย์") + "บาท"
  return s === "00" ? b + "ถ้วน" : b + readNum(s) + "สตางค์"
}

export const money = (n: number) => (Number(n) || 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const thaiDate = (date: string) => {
  const [y, m, d] = (date || todayBangkok()).split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" })
}
export const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + (Number(n) || 0)))
  return t.toISOString().slice(0, 10)
}

/** Backup file from the first version (a Claude artifact): { settings, docs } with docs in the same shape. */
export function importBackup(j: any): { settings: SalesDocSettings | null; docs: SalesDoc[] } {
  const docs: SalesDoc[] = []
  for (const raw of Array.isArray(j?.docs) ? j.docs : []) {
    const id = str(raw?.no || raw?.id, 40)
    if (!/^[A-Za-z0-9]{1,6}\d{4}-\d{4}$/.test(id)) continue
    const c = sanitizeDoc(raw)
    if (c.ok) docs.push({ ...c.doc, id })
  }
  return { settings: j?.settings ? sanitizeSettings(j.settings) : null, docs }
}

// ─── Shopee product list for picking document items ─────────────────────────
// Imported from a Shopee Seller Centre export (.xlsx/.csv) and kept in Settings → key "salesDocsCatalog".

export interface CatalogItem { n: string; v: string; p: number }
export const CATALOG_KEY = "salesDocsCatalog"
export const CATALOG_MAX = 1500
/** A Sheets cell holds at most 50,000 characters, so a long list is split over keys salesDocsCatalog, salesDocsCatalog_2, … */
export const CATALOG_CHUNK_CHARS = 45000
export const CATALOG_MAX_CHUNKS = 6
export const catalogKey = (i: number) => (i ? `${CATALOG_KEY}_${i + 1}` : CATALOG_KEY)
export function splitChunks(json: string): string[] {
  const out: string[] = []
  for (let i = 0; i < json.length; i += CATALOG_CHUNK_CHARS) out.push(json.slice(i, i + CATALOG_CHUNK_CHARS))
  return out.length ? out : [""]
}

export function sanitizeCatalog(list: unknown): CatalogItem[] {
  const out: CatalogItem[] = []
  const seen = new Set<string>()
  for (const x of Array.isArray(list) ? list : []) {
    const n = str((x as any)?.n, 200).trim(), v = str((x as any)?.v, 80).trim()
    if (!n) continue
    const k = n + "|" + v
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ n, v, p: Math.max(0, Math.round(num((x as any)?.p) * 100) / 100) })
    if (out.length >= CATALOG_MAX) break
  }
  return out
}

/**
 * Product rows of one Shopee export sheet. Finds the header row (ชื่อสินค้า / Product Name, and ราคา / Price
 * when the file has prices), carries the product name down to its variation rows.
 * The "ข้อมูลพื้นฐาน" (basic info) export has names only: those come back with price 0.
 */
export function parseCatalogRows(rows: string[][]): CatalogItem[] {
  const NM = /ชื่อสินค้า|product[\s_]*name|^name$|^ชื่อ$/i, PR = /ราคา|price/i, VR = /ชื่อตัวเลือก|variation[\s_]*name|ตัวเลือก/i
  for (let h = 0; h < Math.min(rows.length, 12); h++) {
    const r = (rows[h] || []).map(c => String(c ?? "").trim())
    const ni = r.findIndex(c => NM.test(c))
    if (ni < 0 || /^et_/.test(r[ni])) continue
    const pi = r.findIndex(c => PR.test(c) && !/ส่วนลด|discount|ทุน|cost|et_/i.test(c))
    // the option's name, never its id column ("รหัสตัวเลือกสินค้า" / variation id)
    const isVar = (c: string, i: number) => i !== ni && VR.test(c) && !/et_|รหัส|\bid\b|sku/i.test(c)
    const vi = r.findIndex((c, i) => isVar(c, i) && /ชื่อ|name/i.test(c)) >= 0
      ? r.findIndex((c, i) => isVar(c, i) && /ชื่อ|name/i.test(c)) : r.findIndex(isVar)
    const out: CatalogItem[] = []
    let last = ""
    for (const row of rows.slice(h + 1)) {
      const own = String(row[ni] ?? "").trim()
      const n = own || last
      if (own) last = own
      const p = pi < 0 ? 0 : Number(String(row[pi] ?? "").replace(/[^0-9.]/g, ""))
      if (!n || NM.test(n) || (pi >= 0 && !p)) continue
      out.push({ n, v: vi >= 0 ? String(row[vi] ?? "").trim() : "", p: p || 0 })
    }
    if (out.length) return sanitizeCatalog(out)
  }
  return []
}

/** Adds the imported rows: same name + option → takes the new price (unless the new file has none). */
export function mergeCatalog(cur: CatalogItem[], incoming: CatalogItem[]): CatalogItem[] {
  const map = new Map(cur.map(i => [i.n + "|" + i.v, i]))
  for (const i of incoming) {
    const k = i.n + "|" + i.v
    const old = map.get(k)
    map.set(k, { ...i, p: i.p || old?.p || 0 })
    // a priced variation replaces the name-only placeholder of the same product
    if (i.v && i.p) { const ph = map.get(i.n + "|"); if (ph && !ph.p) map.delete(i.n + "|") }
  }
  return sanitizeCatalog(Array.from(map.values()))
}

export const catalogLabel = (i: CatalogItem) => `${i.n}${i.v ? ` (${i.v})` : ""}${i.p ? ` — ${money(i.p)} ฿` : ""}`

/**
 * Items typed or pasted one per line: "name", "name | 120" or "name<TAB>120".
 * "…ตัวเลือกสินค้า: 2,ดำ" at the end of a line becomes the option.
 */
export function parsePastedCatalog(text: string): CatalogItem[] {
  const out: CatalogItem[] = []
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim()
    if (!line) continue
    let p = 0
    const m = line.match(/^(.*?)\s*(?:\||\t)\s*฿?\s*([\d,]+(?:\.\d+)?)\s*(?:บาท|฿)?\s*$/)
    if (m) { line = m[1].trim(); p = Number(m[2].replace(/,/g, "")) || 0 }
    let v = ""
    const o = line.match(/^(.*?)\s*ตัวเลือกสินค้า\s*:\s*(.+)$/)
    if (o) { line = o[1].trim(); v = o[2].trim() }
    if (line) out.push({ n: line, v, p })
  }
  return sanitizeCatalog(out)
}

const normKey = (i: CatalogItem) => (i.n + "|" + i.v).toLowerCase().replace(/\s+/g, " ").trim()
/** Adds only items that are not in the list yet (same name and option, ignoring case and spacing). */
export function addNewCatalog(cur: CatalogItem[], incoming: CatalogItem[]): { items: CatalogItem[]; added: CatalogItem[]; skipped: CatalogItem[] } {
  const have = new Set(cur.map(normKey))
  const added: CatalogItem[] = [], skipped: CatalogItem[] = []
  for (const i of incoming) {
    const k = normKey(i)
    if (have.has(k)) skipped.push(i)
    else { have.add(k); added.push(i) }
  }
  return { items: sanitizeCatalog([...cur, ...added]), added, skipped }
}
