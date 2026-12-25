"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { UploadCloud, Clock, Layers, ShoppingBag, ArrowUpRight } from "lucide-react"

const SWATCHES = ["#eceae6", "#1d1d1f", "#c8262b", "#3b82f6", "#22c55e", "#f472b6", "#eab308", "#c9a24a", "#cfe3ee"]

/** Home hero, right side: short facts as a grid of glass cards. */
export default function HeroBento({ lang }: { lang: string }) {
  const th = lang === "TH"
  const card = "relative overflow-hidden rounded-3xl border border-foreground/10 bg-foreground/[0.03] backdrop-blur-xl p-6"
  const item = (i: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay: 0.1 + i * 0.07 } })
  return (
    <div className="hidden lg:grid grid-cols-2 grid-rows-[auto_auto_auto] gap-4" data-testid="hero-bento">
      <motion.div {...item(0)} className={`${card} col-span-2`}>
        <Link href="/upload" className="group block">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-2xl font-semibold tracking-tight">{th ? "อัปโหลดไฟล์ รู้ราคาทันที" : "Upload, get a price now"}</p>
              <p className="text-sm text-muted-foreground mt-1">{th ? "ร้านตรวจไฟล์ให้ก่อนพิมพ์ทุกงาน" : "We check every file before printing"}</p>
            </div>
            <ArrowUpRight className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
          </div>
          <div className="mt-5 rounded-2xl border border-dashed border-foreground/20 py-6 flex items-center justify-center gap-3 text-muted-foreground group-hover:border-foreground/40 transition-colors">
            <UploadCloud className="w-6 h-6" />
            <span className="text-sm">STL · 3MF · OBJ</span>
          </div>
        </Link>
      </motion.div>

      <motion.div {...item(1)} className={card}>
        <Layers className="w-5 h-5 text-muted-foreground" />
        <p className="mt-4 text-4xl font-semibold tracking-tight">9</p>
        <p className="text-sm text-muted-foreground">{th ? "วัสดุ PLA ถึง PA-CF" : "materials, PLA to PA-CF"}</p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {SWATCHES.map(c => <span key={c} className="w-5 h-5 rounded-full border border-foreground/15" style={{ background: c }} />)}
        </div>
      </motion.div>

      <motion.div {...item(2)} className={card}>
        <Clock className="w-5 h-5 text-muted-foreground" />
        <p className="mt-4 text-4xl font-semibold tracking-tight">48<span className="text-2xl text-muted-foreground"> {th ? "ชม." : "h"}</span></p>
        <p className="text-sm text-muted-foreground">{th ? "พิมพ์และจัดส่ง งานด่วนได้ใน 1 วัน" : "to print and ship, rush in 1 day"}</p>
        <p className="mt-4 text-sm"><span className="text-muted-foreground">{th ? "เริ่มต้น" : "From"}</span> <span className="font-semibold">฿59</span></p>
      </motion.div>

      <motion.div {...item(3)} className={`${card} col-span-2 flex items-center gap-6`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/showcase/cut_2.webp" alt="" className="w-28 h-28 object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,0.35)]" />
        <div className="flex-1">
          <p className="text-lg font-semibold flex items-center gap-2"><ShoppingBag className="w-4 h-4" />{th ? "สินค้าพร้อมขาย 53 รายการ" : "53 ready-made products"}</p>
          <p className="text-sm text-muted-foreground">{th ? "อุปกรณ์ IKEA SKÅDIS ของจัดโต๊ะ ของขวัญ · ถูกกว่า Shopee" : "IKEA SKÅDIS add-ons, desk gear, gifts · cheaper than Shopee"}</p>
        </div>
        <a href="#shop" className="shrink-0 rounded-full border border-foreground/15 px-4 py-2 text-sm hover:bg-foreground/5">{th ? "ดูสินค้า" : "Shop"}</a>
      </motion.div>
    </div>
  )
}
