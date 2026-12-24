"use client"
// Site-wide language (Thai / English) for customer pages. Thai is the default; the
// choice is remembered in localStorage and shared by every page.

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { Globe } from "lucide-react"
import type { Language } from "./translations"
import { STATUS_LABELS, type OrderStatus } from "./orderInput"
import { DEFAULT_QUOTE_CONFIG } from "./quoteConfig"

export type { Language }
export const LANG_STORAGE_KEY = "pb3d_lang"

type Ctx = { lang: Language; setLang: (l: Language) => void; toggle: () => void; tr: (th: string, en: string) => string }
const LangCtx = createContext<Ctx>({ lang: "TH", setLang: () => {}, toggle: () => {}, tr: th => th })

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("TH")
  useEffect(() => {
    try { if (localStorage.getItem(LANG_STORAGE_KEY) === "EN") setLangState("EN") } catch {}
  }, [])
  useEffect(() => { document.documentElement.lang = lang === "EN" ? "en" : "th" }, [lang])
  const setLang = useCallback((l: Language) => {
    setLangState(l)
    try { localStorage.setItem(LANG_STORAGE_KEY, l) } catch {}
  }, [])
  const toggle = useCallback(() => setLang(lang === "TH" ? "EN" : "TH"), [lang, setLang])
  const tr = useCallback((th: string, en: string) => (lang === "EN" ? en : th), [lang])
  return <LangCtx.Provider value={{ lang, setLang, toggle, tr }}>{children}</LangCtx.Provider>
}

export const useLang = () => useContext(LangCtx)

/** "EN" / "TH" switch for page headers. */
export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, toggle } = useLang()
  return (
    <button type="button" onClick={toggle} data-testid="lang-toggle"
      aria-label={lang === "TH" ? "Switch to English" : "เปลี่ยนเป็นภาษาไทย"}
      className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-foreground/10 text-sm font-medium text-foreground/70 hover:text-foreground hover:border-foreground/25 transition-colors ${className}`}>
      <Globe size={15} />{lang === "TH" ? "EN" : "ไทย"}
    </button>
  )
}

// ── order and quote text ─────────────────────────────────────────────────────

export const STATUS_LABELS_EN: Record<OrderStatus, string> = {
  reviewing: "Shop is checking your file and price",
  pending: "Price confirmed, waiting for payment",
  awaiting_verification: "Payment proof received, being checked",
  confirmed: "Paid, waiting to print",
  printing: "Printing",
  finishing: "Finishing",
  shipped: "Shipped / ready for pickup",
  delivered: "Received",
  cancelled: "Cancelled",
}
export const statusLabel = (s: string, lang: Language) =>
  (lang === "EN" ? STATUS_LABELS_EN : STATUS_LABELS)[s as OrderStatus] ?? s

// Words in the generated price details ("71.4 g × 3 ฿ (ขั้นต่ำ ฿59)") and stored labels.
const DETAIL_EN: [RegExp, string][] = [
  [/ของค่าพิมพ์/g, "of the print price"], [/ขั้นต่ำ/g, "min."], [/สีเพิ่ม (\d+) สี/g, "$1 extra colour(s)"],
  [/ชม\./g, "h"], [/ชิ้น/g, "pcs"], [/ของ/g, "of"], [/^พัสดุ$/, "Parcel"],
  [/ร้านปรับเพิ่ม/g, "raised by the shop"], [/ร้านปรับลด/g, "lowered by the shop"],
]
/** Translate a generated price-detail string; anything typed by the shop stays as written. */
export function detailText(s: string | undefined, lang: Language) {
  if (!s || lang !== "EN") return s ?? ""
  return DETAIL_EN.reduce((t, [re, en]) => t.replace(re, en), s)
}
/** Label of a quote line, by its key (labels are stored in Thai). */
export function itemLabel(item: { key?: string; label: string }, lang: Language) {
  if (lang !== "EN") return item.label
  const D = DEFAULT_QUOTE_CONFIG
  switch (item.key) {
    case "print": return item.label.replace(/^ค่าพิมพ์/, "Printing")
    case "shipping": return "Shipping"
    case "adjust": return "Price adjusted after file check"
    case "rush": return item.label === D.rush.label ? "Rush (within 1 day)" : item.label
    case "multiColor": return item.label === D.addons.multiColor.label ? "Multi-colour" : item.label
    case "sanding": return item.label === D.addons.sanding.label ? "Sanding" : item.label
    case "painting": return item.label === D.addons.painting.label ? "Painting" : item.label
  }
  return item.label
}

// Default shop texts in English; a text the shop changed is shown as the shop wrote it.
const MATERIAL_DESC_EN: Record<string, string> = {
  PLA: "General use, decor, models, prototypes · easy to print, nice colours, not heat resistant",
  PETG: "Functional parts, impact resistant, handles moisture and heat better than PLA",
  TPU: "Flexible rubber: seals, bumpers, phone cases, straps",
  ABS: "Heat resistant, for cars or near heat",
  ASA: "Sun and UV resistant, for outdoor use",
  CarbonFiber: "Strong and light, for load-bearing parts",
}
const MATERIAL_NAME_EN: Record<string, string> = { TPU: "TPU (flexible)" }
const COLOR_EN: Record<string, string> = {
  white: "White", black: "Black", grey: "Grey", red: "Red", blue: "Blue", green: "Green",
  yellow: "Yellow", orange: "Orange", purple: "Purple", silver: "Silver",
}
export function materialText(m: { id: string; name: string; desc: string }, lang: Language) {
  if (lang !== "EN") return { name: m.name, desc: m.desc }
  const d = DEFAULT_QUOTE_CONFIG.materials.find(x => x.id === m.id)
  return {
    name: d && m.name === d.name ? (MATERIAL_NAME_EN[m.id] ?? m.name) : m.name,
    desc: d && m.desc === d.desc ? (MATERIAL_DESC_EN[m.id] ?? m.desc) : m.desc,
  }
}
export function colorName(c: { id: string; name: string }, lang: Language) {
  if (lang !== "EN") return c.name
  const d = DEFAULT_QUOTE_CONFIG.colors.find(x => x.id === c.id)
  return d && d.name === c.name ? (COLOR_EN[c.id] ?? c.name) : c.name
}
/** Shop-configurable labels (rush, multi-colour) in English when still the default. */
export function cfgLabel(th: string, defaultTh: string, en: string, lang: Language) {
  return lang === "EN" && th === defaultTh ? en : th
}
/** "28 พ.ย. 2569" / "28 Nov 2026" */
export function displayDate(ymd: string, lang: Language) {
  const [y, m, d] = String(ymd || "").split("-").map(Number)
  if (!y || !m || !d) return ymd
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === "EN" ? "en-GB" : "th-TH",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
}

// File-check warnings are stored in Thai for the shop; shown in English when asked.
export function warningText(w: string, lang: Language) {
  if (lang !== "EN") return w
  return w
    .replace(/^ชิ้นงานเล็กมาก \((.+?)\) ไฟล์อาจเป็นหน่วยนิ้ว$/, "Very small part ($1): the file may be in inches")
    .replace(/^โมเดลไม่ปิดสนิท \(ขอบเปิด (.+?) จุด\) ราคาอาจคลาดเคลื่อน ร้านจะตรวจให้$/, "The model is not closed ($1 open edges); the price may be off, the shop will check it")
    .replace(/^พื้นผิวโมเดลอาจซ้อนกันหรือหันผิดด้าน ร้านจะตรวจให้$/, "Some surfaces may overlap or face the wrong way; the shop will check it")
}

/** Colour / add-on names stored with an order (Thai defaults) shown in English. */
export function storedText(s: string | undefined | null, lang: Language) {
  const t = String(s ?? "")
  if (lang !== "EN" || !t) return t
  const D = DEFAULT_QUOTE_CONFIG
  let out = t
  for (const c of D.colors) out = out.replace(new RegExp(`(^|[\\s,+·/(])${c.name}(?=$|[\\s,+·/)])`, "g"), `$1${COLOR_EN[c.id] ?? c.name}`)
  return out
    .replace(D.rush.label, "Rush (within 1 day)").replace(/งานด่วน/g, "Rush")
    .replace(new RegExp(D.addons.multiColor.label, "g"), "Multi-colour")
    .replace(/ขัดผิว/g, "Sanding").replace(/ทำสี/g, "Painting")
}
