"use client"

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useLang } from '@/lib/i18n'

interface ConsentState {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
}

export default function CookieBanner() {
  const { tr } = useLang()
  const [show, setShow] = useState(false)
  const [showPreferences, setShowPreferences] = useState(false)
  const [preferences, setPreferences] = useState<ConsentState>({
    necessary: true, // Always true
    analytics: false,
    marketing: false
  })

  useEffect(() => {
    // Check if consent has already been given
    const consent = localStorage.getItem('pb3d_cookie_consent')
    if (!consent) {
      setShow(true)
    }
  }, [])

  const saveConsent = async (state: ConsentState) => {
    localStorage.setItem('pb3d_cookie_consent', JSON.stringify(state))
    setShow(false)

    try {
      await fetch('/api/consent', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state),
      })
    } catch (e) {
      console.error("Failed to log consent", e)
    }
  }

  const handleAcceptAll = () => {
    saveConsent({ necessary: true, analytics: true, marketing: true })
  }

  const handleRejectAll = () => {
    saveConsent({ necessary: true, analytics: false, marketing: false })
  }

  const handleSavePreferences = () => {
    saveConsent(preferences)
  }

  // While the banner is open, publish its height so the floating LINE button can sit above it.
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = document.documentElement
    const el = boxRef.current
    if (!show || !el) { root.style.removeProperty('--cookie-h'); return }
    const set = () => root.style.setProperty('--cookie-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => { ro.disconnect(); root.style.removeProperty('--cookie-h') }
  }, [show, showPreferences])

  if (!show) return null

  return (
    <div ref={boxRef} data-testid="cookie-banner" className="fixed bottom-0 left-0 right-0 z-[999] p-4 md:p-6 animate-in slide-in-from-bottom-full duration-500">
      <div className="max-w-6xl mx-auto bg-card border border-foreground/10 rounded-[2rem] shadow-2xl p-6 md:p-8 flex flex-col md:flex-row gap-8 items-center">
        
        {!showPreferences ? (
          <>
            <div className="flex-1">
              <h3 className="font-semibold tracking-tight text-xl text-foreground mb-2">🍪 {tr('เว็บนี้ใช้คุกกี้', 'This site uses cookies')}</h3>
              <p className="font-body text-sm text-foreground/60 leading-relaxed max-w-3xl">
                {tr('เราใช้คุกกี้เพื่อให้เว็บทำงานได้ดีขึ้น วิเคราะห์การใช้งาน และแสดงเนื้อหาที่ตรงกับคุณ กด "ยอมรับทั้งหมด" เพื่ออนุญาตการใช้คุกกี้ อ่านเพิ่มเติมได้ที่',
                  'We use cookies to make the site work better, understand how it is used and show content that suits you. Click "Accept all" to allow cookies. Read more in our')}{' '}
                <Link href="/privacy" className="text-foreground underline hover:text-foreground/80">{tr('นโยบายความเป็นส่วนตัว', 'Privacy Policy')}</Link>
              </p>
            </div>
            
            <div className="flex flex-wrap md:flex-nowrap gap-3 w-full md:w-auto shrink-0">
              <button onClick={() => setShowPreferences(true)} className="flex-1 md:flex-none px-6 py-3 border border-foreground/20 rounded-xl text-sm font-medium hover:bg-foreground/10 transition-colors">
                {tr('ตั้งค่า', 'Settings')}
              </button>
              <button onClick={handleRejectAll} className="flex-1 md:flex-none px-6 py-3 border border-foreground/20 rounded-xl text-sm font-medium hover:bg-foreground/10 transition-colors">
                {tr('ปฏิเสธทั้งหมด', 'Reject all')}
              </button>
              <button onClick={handleAcceptAll} className="basis-full md:basis-auto flex-1 md:flex-none px-8 py-3 bg-foreground text-background rounded-xl text-sm font-medium hover:bg-foreground/90 transition-colors">
                {tr('ยอมรับทั้งหมด', 'Accept all')}
              </button>
            </div>
          </>
        ) : (
          <div className="w-full flex flex-col">
            <h3 className="font-semibold tracking-tight text-xl text-foreground mb-6 border-b border-foreground/10 pb-4">{tr('ตั้งค่าคุกกี้', 'Cookie settings')}</h3>
            
            <div className="space-y-4 mb-8">
              <div className="flex items-center justify-between p-4 bg-foreground/5 rounded-xl">
                <div>
                  <h4 className="font-semibold text-sm">{tr('จำเป็น', 'Necessary')}</h4>
                  <p className="font-body text-xs text-foreground/50 mt-1">{tr('ต้องใช้เพื่อให้เว็บทำงานได้ตามปกติ', 'Needed for the site to work')}</p>
                </div>
                <div className="w-12 h-6 bg-foreground/20 rounded-full relative cursor-not-allowed opacity-50">
                  <div className="w-4 h-4 bg-foreground rounded-full absolute right-1 top-1"></div>
                </div>
              </div>
              
              <div className="flex items-center justify-between p-4 bg-foreground/5 rounded-xl cursor-pointer" onClick={() => setPreferences(p => ({...p, analytics: !p.analytics}))}>
                <div>
                  <h4 className="font-semibold text-sm">{tr('วิเคราะห์การใช้งาน', 'Analytics')}</h4>
                  <p className="font-body text-xs text-foreground/50 mt-1">{tr('ช่วยให้ร้านรู้ว่าผู้เข้าชมใช้งานเว็บอย่างไร', 'Helps the shop see how visitors use the site')}</p>
                </div>
                <div className={`w-12 h-6 rounded-full relative transition-colors ${preferences.analytics ? 'bg-foreground' : 'bg-foreground/20'}`}>
                  <div className={`w-4 h-4 bg-background rounded-full absolute top-1 transition-transform ${preferences.analytics ? 'translate-x-7' : 'translate-x-1'}`}></div>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-foreground/5 rounded-xl cursor-pointer" onClick={() => setPreferences(p => ({...p, marketing: !p.marketing}))}>
                <div>
                  <h4 className="font-semibold text-sm">{tr('การตลาด', 'Marketing')}</h4>
                  <p className="font-body text-xs text-foreground/50 mt-1">{tr('ใช้แสดงโฆษณาที่ตรงกับความสนใจของคุณ', 'Used to show ads that match your interests')}</p>
                </div>
                <div className={`w-12 h-6 rounded-full relative transition-colors ${preferences.marketing ? 'bg-foreground' : 'bg-foreground/20'}`}>
                  <div className={`w-4 h-4 bg-background rounded-full absolute top-1 transition-transform ${preferences.marketing ? 'translate-x-7' : 'translate-x-1'}`}></div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-foreground/10 pt-6">
              <button onClick={() => setShowPreferences(false)} className="px-6 py-3 border border-foreground/20 rounded-xl text-sm font-medium hover:bg-foreground/10 transition-colors">
                {tr('ย้อนกลับ', 'Back')}
              </button>
              <button onClick={handleSavePreferences} className="px-8 py-3 bg-foreground text-background rounded-xl text-sm font-medium hover:bg-foreground/90 transition-colors">
                {tr('บันทึก', 'Save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
