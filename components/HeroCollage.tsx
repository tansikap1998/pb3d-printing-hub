"use client"

import { motion } from "framer-motion"

/** A real print floating on the page: no box, a soft glow behind and a shadow under it. */
export default function HeroCollage({ lang }: { lang: string }) {
  return (
    <motion.figure initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15 }}
      className="relative hidden lg:flex flex-col items-center justify-center h-[600px]" data-testid="hero-collage">
      {/* glow */}
      <div className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.28),rgba(56,189,248,0.12)_45%,transparent_70%)] blur-2xl" />
      <div className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 w-[440px] h-[440px] rounded-full border border-foreground/[0.06]" />
      <div className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full border border-dashed border-foreground/[0.05]" />
      <motion.div animate={{ y: [0, -12, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} className="relative z-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/showcase/cut_1.webp" alt={lang === "TH" ? "นาฬิกาจานเบรก พิมพ์ 3D โดย PB3D" : "Brake-disc clock, 3D printed by PB3D"}
          className="w-[440px] max-w-full h-auto drop-shadow-[0_30px_40px_rgba(0,0,0,0.45)]" />
      </motion.div>
      {/* shadow on the floor */}
      <motion.div animate={{ scaleX: [1, 0.85, 1], opacity: [0.5, 0.3, 0.5] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        className="mt-2 w-72 h-6 rounded-[50%] bg-black/40 blur-xl" />
      <figcaption className="mt-5 text-sm text-muted-foreground">
        {lang === "TH" ? "นาฬิกาจานเบรก · PLA หลายสี · พิมพ์ที่ร้าน PB3D" : "Brake-disc clock · multi-colour PLA · printed at PB3D"}
      </figcaption>
    </motion.figure>
  )
}
