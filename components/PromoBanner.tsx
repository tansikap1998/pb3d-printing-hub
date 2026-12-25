"use client"

import { useEffect, useState } from "react"
import { Copy, Check, TicketPercent } from "lucide-react"
import { useLang } from "@/lib/i18n"
import { couponSummary, couponSummaryEn, type PublicCoupon } from "@/lib/coupons"

const until = (iso: string, lang: string) => {
  // "ใช้ได้ถึง" shows the last moment the code works, in Bangkok time
  const d = new Date(Date.parse(iso) - 60_000)
  return d.toLocaleString(lang === "EN" ? "en-GB" : "th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** Promotions the shop chose to show: the code with a copy button. */
export default function PromoBanner({ className = "" }: { className?: string }) {
  const { tr, lang } = useLang()
  const [list, setList] = useState<PublicCoupon[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [copied, setCopied] = useState("")

  useEffect(() => {
    fetch("/api/coupons").then(r => (r.ok ? r.json() : { coupons: [] })).then(d => {
      const live = (d.coupons || []).filter((c: PublicCoupon) => Date.parse(c.expiresAt) > Date.now())
      setList(live)
      if (live.some((c: PublicCoupon) => c.excludeItemIds.length))
        fetch("/api/shopee-products").then(r => (r.ok ? r.json() : { products: [] })).then(p => {
          const m: Record<string, string> = {}
          for (const x of p.products || []) { const id = String(x.url || "").match(/(\d{5,20})\/?$/)?.[1]; if (id) m[id] = x.name }
          setNames(m)
        }).catch(() => {})
    }).catch(() => {})
  }, [])
  if (!list.length) return null

  const copy = async (code: string) => {
    try { sessionStorage.setItem("pb3d_coupon", code) } catch {}
    try { await navigator.clipboard.writeText(code) } catch {}
    setCopied(code); setTimeout(() => setCopied(""), 2500)
  }
  return (
    <div className={`space-y-3 ${className}`} data-testid="promo-banner">
      {list.map(c => {
        const excluded = c.excludeItemIds.map(id => names[id]).filter(Boolean)
        return (
          <div key={c.code} className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <TicketPercent size={20} className="text-emerald-500 shrink-0" />
            <div className="flex-1 min-w-[12rem] text-sm leading-snug">
              <p className="font-semibold text-base">
                {c.note && lang !== "EN" ? `${c.note} · ` : ""}{lang === "EN" ? couponSummaryEn(c) : couponSummary(c)}
                {c.scope === "shop" ? tr(" สินค้าพร้อมขาย", " on ready-made products") : c.scope === "print" ? tr(" งานรับพิมพ์ 3D", " on 3D printing") : tr(" ทุกรายการ", " on everything")}
              </p>
              <p className="text-foreground/60">
                {tr("ใช้ได้ถึง", "Valid until")} {until(c.expiresAt, lang)} · {tr("เข้าสู่ระบบด้วยอีเมล ใช้ได้บัญชีละ 1 ครั้ง", "sign in with your e-mail, once per account")}
                {c.minSpend > 0 && ` · ${tr("ขั้นต่ำ", "min.")} ฿${c.minSpend.toLocaleString()}`}
                {(excluded.length > 0 || c.excludeItemIds.length > 0) && ` · ${tr("ยกเว้น", "except")} ${excluded.length ? excluded.map(n => n.split(" ").slice(0, 4).join(" ")).join(", ") : tr("บางรายการ", "some items")}`}
              </p>
            </div>
            <button type="button" onClick={() => copy(c.code)} data-testid="promo-copy"
              className="shrink-0 flex items-center gap-2 rounded-xl border-2 border-dashed border-emerald-500/60 px-3 py-2 font-mono font-bold tracking-wider hover:bg-emerald-500/10">
              {c.code}{copied === c.code ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
              <span className="sr-only">{tr("คัดลอกโค้ด", "Copy code")}</span>
            </button>
            {copied === c.code && <span className="text-sm text-emerald-600 w-full sm:w-auto" role="status">{tr("คัดลอกแล้ว นำไปวางในตะกร้าหรือใบเสนอราคา", "Copied — paste it in the cart or on the quote")}</span>}
          </div>
        )
      })}
    </div>
  )
}
