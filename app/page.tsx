"use client" 

import { useLang, materialText } from '@/lib/i18n'
import { DEFAULT_QUOTE_CONFIG } from '@/lib/quoteConfig'
import ThemeToggle from '@/components/ThemeToggle'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { translations, Language } from '@/lib/translations'
import { motion, AnimatePresence } from 'framer-motion'
import ShopeeProducts from '@/components/ShopeeProducts'
import PromoBanner from '@/components/PromoBanner'
import HeroCollage from '@/components/HeroCollage'
import HeroBento from '@/components/HeroBento'
import dynamic from 'next/dynamic'
const HeroModel = dynamic(() => import('@/components/HeroModel'), { ssr: false })
import { ArrowRight, Globe, Menu, X, Star, Zap, Shield, Clock, Package, ExternalLink } from 'lucide-react'

// Particle Background
const ParticleBackground = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    
    let animationFrameId: number
    let particles: Particle[] = []
    const mouse = { x: 0, y: 0 }
    
    class Particle {
      x: number
      y: number
      size: number
      speedX: number
      speedY: number
      opacity: number
      
      constructor(c: HTMLCanvasElement) {
        this.x = Math.random() * c.width
        this.y = Math.random() * c.height
        this.size = Math.random() * 1.2 + 0.3
        this.speedX = Math.random() * 0.2 - 0.1
        this.speedY = Math.random() * 0.2 - 0.1
        this.opacity = Math.random() * 0.15 + 0.05
      }
      
      update(c: HTMLCanvasElement) {
        this.x += this.speedX
        this.y += this.speedY
        if (this.x > c.width) this.x = 0
        else if (this.x < 0) this.x = c.width
        if (this.y > c.height) this.y = 0
        else if (this.y < 0) this.y = c.height
        
        const dx = mouse.x - this.x
        const dy = mouse.y - this.y
        const distance = Math.sqrt(dx * dx + dy * dy)
        if (distance < 150) {
          this.x -= dx * 0.008
          this.y -= dy * 0.008
        }
      }
      
      draw(ctx: CanvasRenderingContext2D, rgb: string) {
        ctx.fillStyle = `rgba(${rgb}, ${this.opacity})`
        ctx.beginPath()
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    
    const handleResize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    
    const init = () => {
      particles = []
      for (let i = 0; i < 80; i++) {
        particles.push(new Particle(canvas))
      }
    }
    
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      // follow the theme: particles use the current foreground colour
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--foreground').trim().split(/\s+/).join(',') || '255,255,255'
      particles.forEach(p => {
        p.update(canvas)
        p.draw(ctx, rgb)
      })
      animationFrameId = requestAnimationFrame(animate)
    }
    
    window.addEventListener('resize', handleResize)
    const handleMouse = (e: MouseEvent) => {
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    window.addEventListener('mousemove', handleMouse)
    
    handleResize()
    init()
    animate()
    
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('mousemove', handleMouse)
      cancelAnimationFrame(animationFrameId)
    }
  }, [])
  
  return <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />
}

// Feature Card Component
const FeatureCard = ({ step, title, description, icon: Icon }: { step: string, title: string, description: string, icon: React.ComponentType<{ className?: string }> }) => (
  <motion.div 
    className="group relative p-8 rounded-2xl premium-card overflow-hidden"
    whileHover={{ y: -4 }}
    transition={{ duration: 0.2 }}
  >
    <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-muted/30 to-transparent rounded-bl-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
    <div className="relative z-10">
      <div className="flex items-center justify-between mb-6">
        <span className="text-sm font-medium text-muted-foreground tracking-widest">{step}</span>
        <Icon className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
      </div>
      <h3 className="text-xl font-semibold mb-3 tracking-tight">{title}</h3>
      <p className="text-base text-muted-foreground leading-relaxed">{description}</p>
    </div>
  </motion.div>
)

// Material Card Component  
const MaterialCard = ({ material, isSelected, onClick, index }: { 
  material: { id: string, name: string, desc: string, price: string }, 
  isSelected: boolean, 
  onClick: () => void,
  index: number 
}) => (
  <motion.button
    onClick={onClick}
    className={`group relative p-6 rounded-xl border text-left transition-all duration-300 ${
      isSelected 
        ? 'bg-foreground text-background border-foreground' 
        : 'bg-card border-border hover:border-muted-foreground/50'
    }`}
    whileHover={{ scale: 1.02 }}
    whileTap={{ scale: 0.98 }}
  >
    <div className="flex items-start justify-between mb-4">
      <span className={`text-sm font-mono ${isSelected ? 'text-background/60' : 'text-muted-foreground'}`}>
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className={`text-sm font-medium ${isSelected ? 'text-background/80' : 'text-muted-foreground'}`}>
        {material.price}
      </span>
    </div>
    <h4 className="text-xl font-semibold mb-1 tracking-tight">{material.name}</h4>
    <p className={`text-sm ${isSelected ? 'text-background/70' : 'text-muted-foreground'}`}>{material.desc}</p>
  </motion.button>
)

// Review Card Component
const ReviewCard = ({ review, rating = 5 }: { review: string, rating?: number }) => (
  <div className="bg-card border border-border rounded-2xl p-8 hover:border-muted-foreground/30 transition-colors">
    <div className="flex gap-1 mb-4">
      {[...Array(rating)].map((_, i) => (
        <Star key={i} className="w-4 h-4 fill-warning text-warning" />
      ))}
    </div>
    <p className="text-muted-foreground leading-relaxed font-serif italic text-xl">&ldquo;{review}&rdquo;</p>
  </div>
)

export default function Home() {
  const { lang, setLang } = useLang()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [showFindFiles, setShowFindFiles] = useState(false)
  // draft: compare hero designs with ?hero=3d or ?hero=bento
  const [heroVariant, setHeroVariant] = useState<'photo' | '3d' | 'bento'>('photo')
  useEffect(() => { const v = new URLSearchParams(window.location.search).get('hero'); if (v === '3d' || v === 'bento') setHeroVariant(v) }, [])
  const [selectedMat, setSelectedMat] = useState<string>('PLA')
  const [scrolled, setScrolled] = useState(false)
  
  const t = translations[lang]
  const tTH = translations['TH']

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // materials, names, rates and on/off come from the shop's quote settings (admin → ตั้งค่าราคาลูกค้า)
  const SHORT: Record<string, [string, string]> = {
    PLA: ['มาตรฐาน · แม่นยำสูง', 'Standard · High Detail'], PLAMatte: ['ผิวด้าน · สีพาสเทล', 'Matte · Pastel colours'], PETG: ['ทนทาน · กันน้ำ', 'Durable · Waterproof'],
    ABS: ['ทนร้อน · เหนียว', 'Heat Resistant'], ASA: ['ทน UV · กลางแจ้ง', 'UV Resistant'], TPU: ['ยืดหยุ่น · นุ่ม', 'Flexible'],
    TPU85A: ['นิ่มพิเศษ · ยืดมาก', 'Extra soft · Stretchy'], CarbonFiber: ['แข็งแรง · น้ำหนักเบา', 'Strong · Lightweight'],
    Nylon: ['เหนียว · ทนสึก', 'Tough · Wear resistant'], PACF: ['แข็งแรงที่สุด · ทนร้อน', 'Strongest · Heat resistant'],
    PETGCF: ['แข็ง · ทนความชื้น', 'Stiff · Moisture resistant'], PC: ['ทนร้อน · ทนกระแทก', 'Heat & impact resistant'],
  }
  const [cfgMaterials, setCfgMaterials] = useState<{ id: string; name: string; desc: string; enabled: boolean; perG: number }[] | null>(null)
  useEffect(() => {
    fetch('/api/quote-config').then(r => r.ok ? r.json() : null).then(d => { if (d?.config) setCfgMaterials(d.config.materials) }).catch(() => {})
  }, [])
  const items = t.materials.items as Record<string, { details: string; bestFor: string }>
  const SHOWN = (cfgMaterials ?? DEFAULT_QUOTE_CONFIG.materials).filter(m => m.enabled).map(m => {
    const txt = materialText(m, lang)
    return {
      id: m.id, name: txt.name.replace(/\s*\(.*\)$/, ''),
      desc: SHORT[m.id] ? SHORT[m.id][lang === 'TH' ? 0 : 1] : txt.desc,
      price: `${lang === 'TH' ? 'เริ่ม ' : 'from '}฿${m.perG}/g`,
      details: items[m.id]?.details ?? txt.desc, bestFor: items[m.id]?.bestFor ?? '',
    }
  })
  const MATERIALS = SHOWN
  const selectedMaterial = SHOWN.find(m => m.id === selectedMat) || SHOWN[0] || MATERIALS[0]

  // Real prints, warm wood tone. The first one is the big tile.
  const SHOWCASE = [
    { src: "/showcase/cut_1.webp", th: "นาฬิกาจานเบรก", en: "Brake-disc clock", mat: "PLA · หลายสี", matEn: "PLA · multi-colour" },
    { src: "/showcase/cut_2.webp", th: "หมากเก็บ Squid Game", en: "Squid Game gonggi set", mat: "PLA · 6 สี", matEn: "PLA · 6 colours" },
    { src: "/showcase/cut_3.webp", th: "ชิ้นส่วนกลไกต่อกัน", en: "Interlocking parts", mat: "PETG", matEn: "PETG" },
    { src: "/showcase/cut_4.webp", th: "กล่องอุปกรณ์มีฝา", en: "Enclosure with lid", mat: "PLA ดำ", matEn: "black PLA" },
    { src: "/showcase/cut_5.webp", th: "ชิ้นส่วนใส", en: "Clear parts", mat: "PETG ใส", matEn: "clear PETG" },
  ]
  const MODEL_LIBRARIES = [
    { name: "Thingiverse", url: "https://www.thingiverse.com" },
    { name: "Printables", url: "https://www.printables.com" },
    { name: "Cults3D", url: "https://cults3d.com" },
    { name: "MakerWorld", url: "https://makerworld.com" },
    { name: "MyMiniFactory", url: "https://www.myminifactory.com" },
    { name: "Yeggi", url: "https://www.yeggi.com" }
  ]

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-foreground/10 overflow-x-hidden">
      
      {/* Navigation */}
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'bg-background/80 backdrop-blur-xl border-b border-border' : ''
      }`}>
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-foreground rounded-lg flex items-center justify-center">
              <span className="text-background font-bold text-base">P3</span>
            </div>
            <span className="font-semibold tracking-tight">PB3D Hub</span>
          </Link>
          
          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-8">
            <a href="#how-it-works" className="text-base text-muted-foreground hover:text-foreground transition-colors">
              {t.nav.howItWorks}
            </a>
            <a href="#materials" className="text-base text-muted-foreground hover:text-foreground transition-colors">
              {t.nav.materials}
            </a>
            <a href="#showcase" className="text-base text-muted-foreground hover:text-foreground transition-colors">
              {lang === 'TH' ? 'ผลงาน' : 'Showcase'}
            </a>
            <button 
              onClick={() => setLang(lang === 'TH' ? 'EN' : 'TH')}
              className="flex items-center gap-2 text-base text-muted-foreground hover:text-foreground transition-colors"
            >
              <Globe className="w-4 h-4" />
              {lang === 'TH' ? 'EN' : 'TH'}
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-3">
            <ThemeToggle />
            <button 
              onClick={() => setShowFindFiles(true)}
              className="text-base px-4 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              {t.hero.ctaSearch}
            </button>
            <Link 
              href="/upload" 
              className="flex items-center gap-2 text-base px-5 py-2.5 bg-foreground text-background rounded-lg font-medium hover:opacity-90 transition-opacity"
            >
              {t.nav.start}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Mobile: theme + menu toggle */}
          <div className="lg:hidden flex items-center gap-2 -mr-2">
            <ThemeToggle />
            <button 
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Menu"
              className="p-2"
            >
              {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden bg-background border-t border-border"
            >
              <div className="px-6 py-6 space-y-4">
                <a href="#how-it-works" onClick={() => setIsMenuOpen(false)} className="block text-base py-2 text-muted-foreground hover:text-foreground">{t.nav.howItWorks}</a>
                <a href="#materials" onClick={() => setIsMenuOpen(false)} className="block text-base py-2 text-muted-foreground hover:text-foreground">{t.nav.materials}</a>
                <a href="#showcase" onClick={() => setIsMenuOpen(false)} className="block text-base py-2 text-muted-foreground hover:text-foreground">{lang === 'TH' ? 'ผลงาน' : 'Showcase'}</a>
                <button onClick={() => { setLang(lang === 'TH' ? 'EN' : 'TH'); setIsMenuOpen(false); }} className="flex items-center gap-2 text-base py-2 text-muted-foreground">
                  <Globe className="w-4 h-4" />
                  {lang === 'TH' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
                </button>
                <div className="pt-4 border-t border-border space-y-3">
                  <button onClick={() => { setShowFindFiles(true); setIsMenuOpen(false); }} className="w-full text-base py-3 border border-border rounded-lg text-muted-foreground">
                    {t.hero.ctaSearch}
                  </button>
                  <Link href="/upload" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-center gap-2 w-full text-base py-3 bg-foreground text-background rounded-lg font-medium">
                    {t.nav.start}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Find Files Modal */}
      <AnimatePresence>
        {showFindFiles && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          >
            <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setShowFindFiles(false)} />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-card border border-border rounded-2xl p-8 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            >
              <button 
                onClick={() => setShowFindFiles(false)}
                className="absolute top-4 right-4 p-2 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              
              <div className="mb-8">
                <h3 className="text-xl font-semibold mb-2">{t.findFiles.popular}</h3>
                <p className="text-base text-muted-foreground">{t.findFiles.subtitle}</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
                {MODEL_LIBRARIES.map(site => (
                  <a 
                    key={site.name}
                    href={site.url} 
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between p-4 rounded-xl border border-border hover:border-muted-foreground/50 hover:bg-muted/50 transition-all"
                  >
                    <span className="text-base font-medium">{site.name}</span>
                    <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </a>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-muted/50 border border-border mb-6">
                <p className="text-base text-muted-foreground">
                  <span className="font-medium text-foreground">{lang === 'TH' ? 'คำแนะนำ:' : 'Tip:'}</span> {t.findFiles.hint}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-warning/10 border border-warning/20">
                <p className="text-base text-warning">
                  <span className="font-medium">{t.findFiles.licenseTitle}</span>
                  <br />
                  <span className="opacity-80">{t.findFiles.licenseDesc}</span>
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main>
        {/* Hero Section */}
        <section className="relative min-h-screen flex flex-col justify-center pt-20 pb-16 overflow-hidden">
          <div className="absolute inset-0 z-0">
            <ParticleBackground />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/50 to-background" />
          </div>
          
          <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
            <PromoBanner className="mb-8" />
            <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-12 xl:gap-16 items-center">
            <div>
            {/* Status Badge */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="flex items-center gap-3 mb-8"
            >
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-success/10 border border-success/20">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                <span className="text-sm font-medium text-success">{lang === 'TH' ? 'เปิดรับงาน' : 'Online'}</span>
              </div>
              <span className="text-base text-muted-foreground">{lang === 'TH' ? 'จัดส่งภายใน 48 ชม.' : 'Ships in 48 hours'}</span>
            </motion.div>

            {/* Main Headline */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="mb-8"
            >
              <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-[3.6rem] xl:text-7xl font-semibold tracking-tight leading-[1.15] mb-6 text-balance lg:[&>span]:whitespace-nowrap">
                {lang === 'TH' ? (
                  <>
                    <span>เปลี่ยนไอเดียของคุณ</span>
                    <br />
                    <span className="text-muted-foreground">ให้เป็นจริง</span>
                  </>
                ) : (
                  <>
                    Transform your ideas
                    <br />
                    <span className="text-muted-foreground">into reality</span>
                  </>
                )}
              </h1>
              <p className="text-xl md:text-xl text-muted-foreground max-w-2xl leading-relaxed">
                {t.hero.desc}
              </p>
            </motion.div>

            {/* CTA Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="flex flex-col sm:flex-row sm:flex-wrap gap-3 mb-16"
            >
              <Link 
                href="/upload"
                className="inline-flex items-center justify-center gap-3 px-6 py-4 bg-foreground text-background rounded-xl font-medium text-lg hover:opacity-90 transition-all glow"
              >
                {t.hero.cta}
                <ArrowRight className="w-5 h-5" />
              </Link>
              <button 
                onClick={() => setShowFindFiles(true)}
                className="inline-flex items-center justify-center gap-3 px-6 py-4 border border-border rounded-xl font-medium text-lg hover:bg-muted transition-colors"
              >
                {t.hero.ctaSearch}
              </button>
              <Link href="/no-file" data-testid="cta-no-file"
                className="inline-flex items-center justify-center gap-3 px-6 py-4 border border-border rounded-xl font-medium text-lg hover:bg-muted transition-colors">
                {lang === 'TH' ? 'ไม่มีไฟล์ 3D' : 'No 3D file?'}
              </Link>
            </motion.div>
            <p className="-mt-12 mb-16 text-base text-muted-foreground">
              {lang === 'TH' ? 'สั่งไปแล้ว?' : 'Already ordered?'} <Link href="/track" className="underline hover:text-foreground" data-testid="cta-track">{lang === 'TH' ? 'เช็กสถานะงาน' : 'Track your order'}</Link>
            </p>

            {/* Trust Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="grid grid-cols-3 gap-4 max-w-xl"
            >
              <div className="text-center p-4 rounded-xl bg-card border border-border">
                <div className="text-2xl md:text-3xl font-semibold mb-1">4.9</div>
                <div className="text-sm text-muted-foreground">{lang === 'TH' ? 'คะแนนรีวิว' : 'Rating'}</div>
              </div>
              <div className="text-center p-4 rounded-xl bg-card border border-border">
                <div className="text-2xl md:text-3xl font-semibold mb-1">5+</div>
                <div className="text-sm text-muted-foreground">{lang === 'TH' ? 'ปีประสบการณ์' : 'Years'}</div>
              </div>
              <div className="text-center p-4 rounded-xl bg-card border border-border">
                <div className="text-2xl md:text-3xl font-semibold mb-1">1K+</div>
                <div className="text-sm text-muted-foreground">{lang === 'TH' ? 'ลูกค้า' : 'Clients'}</div>
              </div>
            </motion.div>
            </div>
            {heroVariant === '3d' ? <HeroModel lang={lang} /> : heroVariant === 'bento' ? <HeroBento lang={lang} /> : <HeroCollage lang={lang} />}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="py-24 px-6">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-2xl mb-16">
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-4">
                {t.howItWorks.title}
              </h2>
              <p className="text-muted-foreground text-xl">
                {t.howItWorks.subtitle}
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
              <FeatureCard 
                step="01"
                title={t.howItWorks.step1Title}
                description={t.howItWorks.step1Desc}
                icon={Package}
              />
              <FeatureCard 
                step="02"
                title={t.howItWorks.step2Title}
                description={t.howItWorks.step2Desc}
                icon={Zap}
              />
              <FeatureCard 
                step="03"
                title={t.howItWorks.step3Title}
                description={t.howItWorks.step3Desc}
                icon={Shield}
              />
              <FeatureCard 
                step="04"
                title={t.howItWorks.step4Title}
                description={t.howItWorks.step4Desc}
                icon={Clock}
              />
            </div>
          </div>
        </section>

        {/* Social Proof Section */}
        <section className="py-24 px-6 border-y border-border">
          <div className="max-w-7xl mx-auto">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border text-sm font-medium mb-6">
                  <Star className="w-3.5 h-3.5 fill-warning text-warning" />
                  {lang === 'TH' ? 'รีวิวจริงจาก Shopee' : 'Verified Shopee Reviews'}
                </div>
                <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-4">
                  {t.shopee.title}
                </h2>
                <p className="text-muted-foreground text-xl mb-8 leading-relaxed">
                  {t.shopee.desc}
                </p>
                <div className="flex flex-wrap gap-3">
                  <a 
                    href="https://shopee.co.th/shop/9883965" 
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#EE4D2D] text-white rounded-lg text-base font-medium hover:opacity-90 transition-opacity"
                  >
                    {t.trust.shopeeCta}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <a 
                    href="https://www.facebook.com/share/1JPnWMk3md/?mibextid=wwXIfr" 
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1877F2] text-white rounded-lg text-base font-medium hover:opacity-90 transition-opacity"
                  >
                    {t.trust.facebookCta}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              <div className="relative h-[500px] overflow-hidden rounded-2xl">
                <div className="absolute top-0 left-0 right-0 h-20 bg-gradient-to-b from-background to-transparent z-10 pointer-events-none" />
                <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-background to-transparent z-10 pointer-events-none" />
                <div className="flex flex-col gap-4 animate-marquee-vertical group">
                  {[...t.shopee.reviews, ...t.shopee.reviews].map((review, i) => (
                    <ReviewCard key={i} review={review} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Materials Section */}
        <section id="materials" className="py-24 px-6">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-2xl mb-16">
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-4">
                {t.materials.title}
              </h2>
              <p className="text-muted-foreground text-xl">
                {t.materials.subtitle}
              </p>
            </div>

            <div className="grid lg:grid-cols-2 gap-8">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {SHOWN.map((m, i) => (
                  <MaterialCard 
                    key={m.id}
                    material={m}
                    isSelected={selectedMat === m.id}
                    onClick={() => setSelectedMat(m.id)}
                    index={i}
                  />
                ))}
              </div>

              <motion.div 
                key={selectedMat}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="bg-card border border-border rounded-2xl p-8 flex flex-col"
              >
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-14 h-14 bg-foreground text-background rounded-xl flex items-center justify-center text-xl font-semibold">
                    {selectedMaterial.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="text-2xl font-semibold">{selectedMaterial.name}</h3>
                    <p className="text-base text-muted-foreground">{selectedMaterial.price}</p>
                  </div>
                </div>

                <div className="space-y-6 flex-1">
                  <div>
                    <h4 className="text-sm uppercase tracking-widest text-muted-foreground mb-3">{t.materials.details}</h4>
                    <p className="text-muted-foreground leading-relaxed">{selectedMaterial.details}</p>
                  </div>
                  <div>
                    <h4 className="text-sm uppercase tracking-widest text-muted-foreground mb-3">{t.materials.suitable}</h4>
                    <p className="font-medium">{selectedMaterial.bestFor}</p>
                  </div>
                </div>

                <Link 
                  href="/upload"
                  className="mt-8 flex items-center justify-center gap-2 py-4 bg-foreground text-background rounded-xl font-medium hover:opacity-90 transition-opacity"
                >
                  {t.materials.cta}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Shopee products with order button */}
        <ShopeeProducts lang={lang} />

        {/* Showcase Gallery */}
        <section id="showcase" className="py-24 border-t border-border overflow-hidden">
          <div className="max-w-7xl mx-auto px-6 mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-4">
              {lang === 'TH' ? 'ผลงานของเรา' : 'Showcase'}
            </h2>
            <p className="text-muted-foreground text-xl">
              {lang === 'TH' ? 'ตัวอย่างผลงานที่ผ่านมา' : 'Recent projects from our production'}
            </p>
          </div>

          <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 md:grid-rows-2 gap-4 md:h-[640px]" data-testid="showcase-grid">
            {SHOWCASE.map((w, i) => (
              <figure key={w.src}
                className={`group relative overflow-hidden rounded-3xl border border-foreground/10 bg-gradient-to-b from-foreground/[0.02] to-foreground/[0.06] backdrop-blur-xl ${i === 0 ? "col-span-2 row-span-2 aspect-[4/5] md:aspect-auto" : "aspect-square md:aspect-auto"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_55%,rgba(210,220,235,0.16),transparent_62%)] opacity-70 group-hover:opacity-100 transition-opacity duration-700" />
                <img src={w.src} alt={lang === 'TH' ? w.th : w.en} loading="lazy"
                  className={`absolute inset-0 w-full h-full object-contain drop-shadow-[0_20px_25px_rgba(0,0,0,0.35)] transition-transform duration-700 group-hover:scale-105 group-hover:-translate-y-1 ${i === 0 ? "p-10 pt-20" : "p-6 pt-14"}`} />
                <figcaption className="absolute left-4 right-4 top-4">
                  <span className="block font-semibold text-base md:text-lg leading-tight">{lang === 'TH' ? w.th : w.en}</span>
                  <span className="block text-xs md:text-sm text-muted-foreground">{lang === 'TH' ? w.mat : w.matEn}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="py-24 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight mb-8 text-balance">
              {lang === 'TH' ? 'พร้อมเริ่มโปรเจกต์แล้วหรือยัง?' : 'Ready to start your project?'}
            </h2>
            <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              {lang === 'TH' 
                ? 'อัปโหลดไฟล์ 3D ของคุณและรับใบเสนอราคาทันที' 
                : 'Upload your 3D file and get an instant quote'
              }
            </p>
            <Link 
              href="/upload"
              className="inline-flex items-center justify-center gap-3 px-10 py-5 bg-foreground text-background rounded-xl font-medium text-xl hover:opacity-90 transition-all glow"
            >
              {t.nav.start}
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-12 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-foreground rounded-lg flex items-center justify-center">
                <span className="text-background font-bold text-base">P3</span>
              </div>
              <span className="font-semibold tracking-tight">PB3D Hub</span>
            </div>

            <div className="flex flex-wrap justify-center gap-6 text-base text-muted-foreground">
              <a href="https://shopee.co.th/shop/9883965" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Shopee</a>
              <a href="https://www.facebook.com/share/1JPnWMk3md/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Facebook</a>
              <a href="https://lin.ee/R8Vd7q5" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">LINE</a>
              <Link href="/admin" className="hover:text-foreground transition-colors">{lang === 'TH' ? 'สำหรับร้าน' : 'Admin'}</Link>
            </div>

            <p className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} PB3D Hub. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

    </div>
  )
}
