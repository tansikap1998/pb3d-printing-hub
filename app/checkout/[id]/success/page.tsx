"use client"

import ThemeToggle from '@/components/ThemeToggle'
import Link from 'next/link'
import { CheckCircle } from 'lucide-react'
import { useLang, LangToggle } from '@/lib/i18n'

export default function CheckoutSuccessPage({ params }: { params: { id: string } }) {
  const { tr } = useLang()
  return (
    <div className="relative min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
      <div className="absolute top-5 right-5 flex items-center gap-2"><LangToggle /><ThemeToggle /></div>
      <div className="relative mb-12">
        <div className="absolute inset-0 bg-green-500 blur-3xl opacity-20 animate-pulse" />
        <CheckCircle className="w-32 h-32 text-green-500 relative z-10" />
      </div>
      <h1 className="font-semibold tracking-tight text-4xl sm:text-5xl mb-6">{tr('ได้รับหลักฐานการชำระเงินแล้ว', 'Payment proof received')}</h1>
      <div className="max-w-md space-y-4 mb-16">
        <p className="font-serif italic text-2xl text-foreground/80">
          &ldquo;{tr('ขอบคุณครับ ร้านจะตรวจสอบการชำระเงินและแจ้งสถานะทางอีเมล', 'Thank you. The shop will check your payment and send status updates by e-mail.')}&rdquo;
        </p>
        <p className="font-body text-base text-foreground/40 uppercase tracking-[0.2em]">
          {tr('เลขคำสั่งซื้อ', 'Order no.')} #{params.id.split('-')[0]}
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-6">
        <Link href={`/checkout/${params.id}`} className="px-12 py-5 border border-foreground/20 text-foreground font-header text-sm tracking-[0.3em] uppercase rounded-2xl hover:bg-foreground/10 transition-all">
          {tr('ดูสถานะคำสั่งซื้อ', 'View order status')}
        </Link>
        <Link href="/" className="px-12 py-5 bg-foreground text-background font-header text-sm tracking-[0.3em] uppercase rounded-2xl hover:bg-foreground/90 transition-all shadow-2xl">
          {tr('กลับหน้าแรก', 'Back to home')}
        </Link>
        <a href="https://lin.ee/R8Vd7q5" target="_blank" className="px-12 py-5 border border-foreground/20 text-foreground font-header text-sm tracking-[0.3em] uppercase rounded-2xl hover:bg-foreground/10 transition-all">
          {tr('ติดต่อร้านทาง LINE', 'Contact the shop on LINE')}
        </a>
      </div>
    </div>
  )
}
