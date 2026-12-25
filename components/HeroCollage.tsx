"use client"

import { motion } from "framer-motion"

/** One real print from the shop, clean and straight. */
export default function HeroCollage({ lang }: { lang: string }) {
  return (
    <motion.figure initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}
      className="hidden lg:block" data-testid="hero-collage">
      <div className="overflow-hidden rounded-3xl border border-border bg-neutral-900 aspect-[4/5] max-h-[620px] ml-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/showcase/showcase_1.webp" alt={lang === "TH" ? "นาฬิกาจานเบรก พิมพ์ 3D โดย PB3D" : "Brake-disc clock, 3D printed by PB3D"}
          className="w-full h-full object-cover" />
      </div>
      <figcaption className="mt-3 text-sm text-muted-foreground text-right">
        {lang === "TH" ? "นาฬิกาจานเบรก · PLA หลายสี · พิมพ์ที่ร้าน PB3D" : "Brake-disc clock · multi-colour PLA · printed at PB3D"}
      </figcaption>
    </motion.figure>
  )
}
