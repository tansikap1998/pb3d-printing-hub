"use client"

import { useMemo, useState } from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls, ContactShadows } from "@react-three/drei"
import * as THREE from "three"

/** A twisted vase with visible layer lines, built in code (no file to load). */
function useVaseGeometry() {
  return useMemo(() => {
    const layers = 140, seg = 160, height = 2.4
    const pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= layers; i++) {
      const t = i / layers, y = t * height - height / 2
      const base = 0.62 + 0.28 * Math.sin(t * Math.PI * 1.1 + 0.4) - 0.1 * t
      const ridge = 0.012 * (i % 2 ? 1 : -1) // layer lines
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2
        const r = base + 0.07 * Math.sin(8 * a + t * 5.2) + ridge
        pos.push(Math.cos(a) * r, y, Math.sin(a) * r)
      }
    }
    for (let i = 0; i < layers; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }, [])
}

const FINISHES = [
  { id: "white", th: "PLA ขาว", en: "White PLA", color: "#eceae6", rough: 0.55, metal: 0, clear: false },
  { id: "black", th: "PLA ดำ", en: "Black PLA", color: "#1d1d1f", rough: 0.45, metal: 0, clear: false },
  { id: "red", th: "PLA แดง", en: "Red PLA", color: "#c8262b", rough: 0.45, metal: 0, clear: false },
  { id: "silk", th: "Silk ทอง", en: "Silk gold", color: "#c9a24a", rough: 0.28, metal: 0.65, clear: false },
  { id: "clear", th: "PETG ใส", en: "Clear PETG", color: "#cfe3ee", rough: 0.12, metal: 0, clear: true },
]

function Vase({ f }: { f: typeof FINISHES[number] }) {
  const geo = useVaseGeometry()
  return (
    <mesh geometry={geo} castShadow>
      <meshPhysicalMaterial color={f.color} roughness={f.rough} metalness={f.metal} side={THREE.DoubleSide}
        transmission={f.clear ? 0.9 : 0} thickness={f.clear ? 0.4 : 0} ior={1.5} clearcoat={f.metal ? 0.6 : 0.1} />
    </mesh>
  )
}

/** Home hero: a 3D print customers can spin and recolour. */
export default function HeroModel({ lang }: { lang: string }) {
  const [f, setF] = useState(FINISHES[0])
  const th = lang === "TH"
  return (
    <div className="relative hidden lg:flex flex-col items-center h-[600px]" data-testid="hero-model">
      <div className="pointer-events-none absolute inset-x-10 top-10 bottom-24 rounded-full bg-[radial-gradient(circle,rgba(200,210,225,0.16),transparent_65%)]" />
      <div className="relative w-full flex-1 cursor-grab active:cursor-grabbing">
        <Canvas camera={{ position: [0, 0.7, 5.8], fov: 36 }} dpr={[1, 2]} shadows gl={{ antialias: true, alpha: true }}>
          <ambientLight intensity={0.45} />
          <directionalLight position={[3, 4, 3]} intensity={1.6} castShadow />
          <directionalLight position={[-4, 2, -3]} intensity={1.1} color="#cfe0ff" />
          <pointLight position={[0, 3, -3]} intensity={6} color="#ffffff" />
          <Vase f={f} />
          <ContactShadows position={[0, -1.25, 0]} opacity={0.45} scale={6} blur={2.6} far={2} />
          <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={1.4}
            minPolarAngle={Math.PI / 3} maxPolarAngle={Math.PI / 1.9} />
        </Canvas>
      </div>
      <div className="relative z-10 flex flex-wrap justify-center gap-2" role="radiogroup" aria-label={th ? "เลือกวัสดุ" : "Pick a finish"}>
        {FINISHES.map(x => (
          <button key={x.id} type="button" role="radio" aria-checked={f.id === x.id} onClick={() => setF(x)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm backdrop-blur-xl transition-colors ${f.id === x.id ? "border-foreground/60 bg-foreground/10" : "border-foreground/10 bg-foreground/[0.03] text-muted-foreground hover:text-foreground"}`}>
            <span className="w-3.5 h-3.5 rounded-full border border-foreground/20" style={{ background: x.color }} />
            {th ? x.th : x.en}
          </button>
        ))}
      </div>
      <p className="relative z-10 mt-3 text-xs text-muted-foreground">{th ? "ลากเพื่อหมุน · ตัวอย่างงานพิมพ์ 3D" : "Drag to spin · a 3D print preview"}</p>
    </div>
  )
}
