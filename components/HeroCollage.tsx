"use client"

import { motion } from "framer-motion"

/**
 * A real print on a studio stage: a soft spotlight behind it, rim light, and its reflection
 * on the floor. No box around it; cool neutral greys only.
 */
export default function HeroCollage({ lang }: { lang: string }) {
  const src = "/showcase/cut_1.webp"
  return (
    <motion.figure initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15 }}
      className="relative hidden lg:flex flex-col items-center justify-center h-[620px]" data-testid="hero-collage">
      {/* spotlight from behind */}
      <div className="pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 w-[620px] h-[620px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.22),rgba(200,210,225,0.08)_40%,transparent_68%)] dark:bg-[radial-gradient(circle,rgba(220,228,240,0.20),rgba(140,155,175,0.07)_40%,transparent_68%)]" />
      {/* floor */}
      <div className="pointer-events-none absolute left-1/2 bottom-[86px] -translate-x-1/2 w-[560px] h-px bg-gradient-to-r from-transparent via-foreground/20 to-transparent" />
      <div className="pointer-events-none absolute left-1/2 bottom-[86px] -translate-x-1/2 w-[520px] h-24 bg-[radial-gradient(ellipse_at_top,rgba(127,140,160,0.18),transparent_70%)]" />

      <div className="relative z-10 flex flex-col items-center">
        <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={lang === "TH" ? "นาฬิกาจานเบรก พิมพ์ 3D โดย PB3D" : "Brake-disc clock, 3D printed by PB3D"}
            className="w-[400px] h-auto [filter:drop-shadow(0_0_1px_rgba(255,255,255,0.5))_drop-shadow(0_28px_36px_rgba(0,0,0,0.45))]" />
        </motion.div>
        {/* reflection on the floor */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" aria-hidden="true"
          className="w-[400px] h-auto -mt-2 scale-y-[-1] opacity-[0.18] blur-[1px] [mask-image:linear-gradient(to_top,rgba(0,0,0,0.9),transparent_35%)] max-h-[140px] object-cover object-bottom" />
      </div>
      <figcaption className="relative z-10 -mt-6 text-sm text-muted-foreground">
        {lang === "TH" ? "นาฬิกาจานเบรก · PLA หลายสี · พิมพ์ที่ร้าน PB3D" : "Brake-disc clock · multi-colour PLA · printed at PB3D"}
      </figcaption>
    </motion.figure>
  )
}
