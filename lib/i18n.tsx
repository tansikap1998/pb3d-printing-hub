"use client"
// Site-wide language (Thai / English) for customer pages. Thai is the default; the
// choice is remembered in localStorage and shared by every page.

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { Globe } from "lucide-react"
import type { Language } from "./translations"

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

export * from "./i18nText"
