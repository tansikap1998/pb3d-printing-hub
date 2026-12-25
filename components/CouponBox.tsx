"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, TicketPercent, X, Mail, LogOut } from "lucide-react"
import { useLang } from "@/lib/i18n"

export type AppliedDiscount = { code: string; discount: number; label: string }

/** Sign-in with a code sent by e-mail. Calls onDone with the address once signed in. */
export function EmailSignIn({ onDone, dark = false }: { onDone: (email: string) => void; dark?: boolean }) {
  const { tr, lang } = useLang()
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const say = (d: any, fallback: [string, string]) => setMsg((lang === "EN" ? d?.errorEn : d?.error) || tr(...fallback))
  const box = `w-full rounded-xl px-3 py-2.5 text-base outline-none border ${dark ? "bg-background/10 border-background/20 text-background placeholder:text-background/40" : "bg-foreground/[0.04] border-foreground/10"}`

  const send = async () => {
    setBusy(true); setMsg("")
    const r = await fetch("/api/customer/code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (r?.ok) { setSent(true); setMsg(tr("ส่งรหัส 6 หลักไปที่อีเมลแล้ว (ดูในกล่องสแปมด้วย)", "We e-mailed you a 6-digit code (check spam too)")) }
    else say(d, ["ส่งรหัสไม่สำเร็จ", "Could not send the code"])
  }
  const verify = async () => {
    setBusy(true); setMsg("")
    const r = await fetch("/api/customer/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code }) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (r?.ok) onDone(d.email)
    else say(d, ["รหัสไม่ถูกต้อง", "Wrong code"])
  }
  return (
    <div className="space-y-2" data-testid="signin">
      <p className={`text-sm ${dark ? "text-background/60" : "text-foreground/60"}`}>
        {tr("เข้าสู่ระบบด้วยอีเมลเพื่อใช้โค้ด (1 บัญชีใช้ได้ 1 ครั้ง)", "Sign in with your e-mail to use the code (once per account)")}
      </p>
      <div className="flex gap-2">
        <input className={box} type="email" value={email} onChange={e => { setEmail(e.target.value); setSent(false) }} placeholder={tr("อีเมล", "E-mail")} data-testid="signin-email" />
        <button type="button" onClick={send} disabled={busy || !email.includes("@")} data-testid="signin-send"
          className={`shrink-0 px-3 rounded-xl text-sm font-medium disabled:opacity-40 flex items-center gap-1 ${dark ? "bg-background text-foreground" : "bg-foreground text-background"}`}>
          <Mail size={14} />{sent ? tr("ส่งอีกครั้ง", "Resend") : tr("ขอรหัส", "Get code")}
        </button>
      </div>
      {sent && (
        <div className="flex gap-2">
          <input className={box} inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} placeholder={tr("รหัส 6 หลัก", "6-digit code")} data-testid="signin-code" />
          <button type="button" onClick={verify} disabled={busy || code.length !== 6} data-testid="signin-verify"
            className={`shrink-0 px-3 rounded-xl text-sm font-medium disabled:opacity-40 ${dark ? "bg-background text-foreground" : "bg-foreground text-background"}`}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : tr("ยืนยัน", "Confirm")}
          </button>
        </div>
      )}
      {msg && <p className={`text-sm ${dark ? "text-background/70" : "text-foreground/70"}`} data-testid="signin-msg">{msg}</p>}
    </div>
  )
}

/**
 * Discount code field. `payload` is what the server needs to price the order
 * ({ items } for the cart, { amount } for a print quote); when it changes, the code is checked again.
 */
export default function CouponBox({ kind, payload, onChange, dark = false }: {
  kind: "shop" | "print"; payload: Record<string, unknown>; onChange: (d: AppliedDiscount | null) => void; dark?: boolean
}) {
  const { tr, lang } = useLang()
  const [code, setCode] = useState("")
  const [applied, setApplied] = useState<AppliedDiscount | null>(null)
  const [needLogin, setNeedLogin] = useState(false)
  const [email, setEmail] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const key = JSON.stringify(payload)
  const cb = useRef(onChange); cb.current = onChange

  useEffect(() => { fetch("/api/customer").then(r => r.json()).then(d => setEmail(d.email ?? null)).catch(() => {}) }, [])
  // a code pasted from the promotion banner
  useEffect(() => { try { const c = sessionStorage.getItem("pb3d_coupon"); if (c) setCode(c) } catch {} }, [])

  const check = async (c = code) => {
    if (!c.trim()) return
    setBusy(true); setError("")
    const r = await fetch("/api/coupons/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: c, kind, ...payload }) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (r?.ok) {
      const a = { code: d.code, discount: d.discount, label: d.label }
      setApplied(a); setNeedLogin(false); cb.current(a)
    } else {
      setApplied(null); cb.current(null)
      setNeedLogin(!!d?.needLogin)
      setError((lang === "EN" ? d?.errorEn : d?.error) || tr("ใช้โค้ดไม่ได้", "Could not use the code"))
    }
  }
  // the cart or quote changed: price the code again
  useEffect(() => { if (applied) check(applied.code) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const remove = () => { setApplied(null); setError(""); cb.current(null); try { sessionStorage.removeItem("pb3d_coupon") } catch {} }
  const signOut = async () => { await fetch("/api/customer", { method: "DELETE" }).catch(() => {}); setEmail(null); remove() }
  const muted = dark ? "text-background/55" : "text-foreground/55"
  const box = `flex-1 min-w-0 rounded-xl px-3 py-2.5 text-base uppercase outline-none border ${dark ? "bg-background/10 border-background/20 text-background placeholder:text-background/40 placeholder:normal-case" : "bg-foreground/[0.04] border-foreground/10 placeholder:normal-case"}`

  return (
    <div className="space-y-2" data-testid="coupon-box">
      <p className={`text-sm flex items-center gap-1.5 ${muted}`}><TicketPercent size={14} />{tr("โค้ดส่วนลด", "Discount code")}</p>
      {applied ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2" data-testid="coupon-applied">
          <span className="text-sm"><b>{applied.code}</b> · {lang === "EN" ? applied.label.replace(/^ลด (\d+)%(?: สูงสุด (฿[\d,]+))?$/, (_, p, m) => `${p}% off${m ? `, up to ${m}` : ""}`) : applied.label} · −฿{applied.discount.toLocaleString()}</span>
          <button type="button" onClick={remove} aria-label={tr("เอาโค้ดออก", "Remove code")} className="p-1"><X size={14} /></button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input className={box} value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={30}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); check() } }}
            placeholder={tr("ใส่โค้ด เช่น NEWYEAR25", "Enter a code, e.g. NEWYEAR25")} data-testid="coupon-input" />
          <button type="button" onClick={() => check()} disabled={busy || !code.trim()} data-testid="coupon-apply"
            className={`shrink-0 px-4 rounded-xl text-sm font-medium disabled:opacity-40 ${dark ? "bg-background text-foreground" : "bg-foreground text-background"}`}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : tr("ใช้โค้ด", "Apply")}
          </button>
        </div>
      )}
      {error && !applied && <p role="alert" className="text-sm text-red-500" data-testid="coupon-error">{error}</p>}
      {needLogin && !email && <EmailSignIn dark={dark} onDone={e => { setEmail(e); setNeedLogin(false); check() }} />}
      {email && (
        <p className={`text-xs flex items-center gap-2 ${muted}`} data-testid="signed-in">
          {tr("เข้าสู่ระบบเป็น", "Signed in as")} {email}
          <button type="button" onClick={signOut} className="underline flex items-center gap-1"><LogOut size={11} />{tr("ออก", "Sign out")}</button>
        </p>
      )}
    </div>
  )
}
