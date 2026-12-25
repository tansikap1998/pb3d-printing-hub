"use client"

import ThemeToggle from '@/components/ThemeToggle'
import React, { useState, useRef, useEffect, useCallback, Suspense } from "react"
import * as THREE from "three"
// @ts-ignore
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader'
// @ts-ignore
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader'
import { load3MF } from '@/lib/threeMf'
import { objectStats, geometryStats, fileWarnings } from '@/lib/meshStats'
import { uploadModelFile, MAX_FILE_BYTES } from '@/lib/fileUpload'
import { Canvas, useLoader } from "@react-three/fiber"
import { OrbitControls, Stage, Center } from "@react-three/drei"
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useOrderStore } from '@/lib/store'
import ShopeeOrderHint from '@/components/ShopeeOrderHint'
import { useLang, LangToggle, itemLabel, detailText, materialText, colorName as colorNameT, cfgLabel, displayDate, warningText } from '@/lib/i18n'
import { formatTimeFull, fitsInBuildVolume, BUILD_MAX, calculate } from '@/lib/priceCalculator'
import { DEFAULT_QUOTE_CONFIG, colorsForMaterial, type QuoteConfig } from '@/lib/quoteConfig'
import { computeQuote, thaiDate, quantitiesForMinimum, type Quote } from '@/lib/quotePricing'
import type { Shipping, Material, InfillLevel, LayerHeight } from '@/lib/priceCalculator'
import {
  UploadCloud, X, FileText, Plus, Minus, ChevronRight, ChevronLeft,
  Check, AlertTriangle, Loader2, Truck, Store, ZoomIn, ZoomOut, Lock, Unlock,
} from 'lucide-react'

// ─── Design tokens ────────────────────────────────────────────────────────────

const T = {
  // Theme-aware: these resolve to the CSS variables in app/globals.css
  bg:        'rgb(var(--background))',
  surface:   'rgb(var(--card))',
  surface2:  'rgb(var(--muted))',
  border:    'rgb(var(--foreground) / 0.08)',
  accent:    'rgb(var(--accent))',
  accentDim: 'rgb(var(--accent) / 0.14)',
  text:      'rgb(var(--foreground))',
  muted:     'rgb(var(--foreground) / 0.5)',
  green:     'rgb(var(--success))',
  overlay:   'rgb(var(--background) / 0.7)',
} as const

// ─── Constants ────────────────────────────────────────────────────────────────

const MATERIAL_DOTS: Record<string, string> = {
  PLA: '#3b82f6', PLAMatte: '#f9a8d4', PETG: '#8b5cf6', ABS: '#f59e0b', ASA: '#10b981', TPU: '#ec4899', TPU85A: '#f472b6', CarbonFiber: '#94a3b8',
  Nylon: '#f97316', PACF: '#64748b', PETGCF: '#a78bfa', PC: '#06b6d4',
}
const INFILL_LABELS: Record<number, string> = { 10: 'เบา', 15: 'มาตรฐาน ★', 20: 'มาตรฐาน', 25: 'แข็งแรง', 30: 'แข็งแรง', 50: 'แข็งแรงมาก', 80: 'แข็งมาก', 100: 'ตัน 100%' }
const INFILL_LABELS_EN: Record<number, string> = { 10: 'Light', 15: 'Standard ★', 20: 'Standard', 25: 'Strong', 30: 'Strong', 50: 'Very strong', 80: 'Very strong', 100: 'Solid 100%' }

const MATERIALS: { id: Material; label: string; hint: string; dot: string }[] = [
  { id: 'PLA',         label: 'PLA',          hint: 'โปรโตไทป์',    dot: '#3b82f6' },
  { id: 'PETG',        label: 'PETG',         hint: 'ยืดหยุ่น',      dot: '#8b5cf6' },
  { id: 'ABS',         label: 'ABS',          hint: 'ทนความร้อน',   dot: '#f59e0b' },
  { id: 'ASA',         label: 'ASA',          hint: 'กันแดด UV',    dot: '#10b981' },
  { id: 'TPU',         label: 'TPU',          hint: 'ยางยืด',        dot: '#ec4899' },
  { id: 'CarbonFiber', label: 'Carbon Fiber', hint: 'แข็งแรงสูงสุด', dot: '#94a3b8' },
]

const COLOR_SWATCHES = [
  { id: 'white',  hex: '#ffffff' },
  { id: 'black',  hex: '#1f1f1f' },
  { id: 'grey',   hex: '#808080' },
  { id: 'red',    hex: '#ef4444' },
  { id: 'blue',   hex: '#3b82f6' },
  { id: 'green',  hex: '#22c55e' },
  { id: 'yellow', hex: '#eab308' },
  { id: 'orange', hex: '#f97316' },
  { id: 'purple', hex: '#a855f7' },
  { id: 'silver', hex: '#c0c0c0' },
]

const INFILL_OPTIONS: { v: InfillLevel; label: string; pct: string }[] = [
  { v: 15, label: 'Standard (แนะนำ)', pct: '15%' },   // the shop's default, same as Bambu Studio
  { v: 10, label: 'Light',      pct: '10%' },
  { v: 25, label: 'Normal',     pct: '25%' },
  { v: 50, label: 'Strong',     pct: '50%' },
  { v: 80, label: 'Very Strong', pct: '80%' },
]

// The shop prints at a single layer height: 0.4 mm
const LAYER_OPTIONS: { v: LayerHeight; label: string; desc: string }[] = [
  { v: 0.4, label: 'Standard', desc: '0.4 mm' },
]

const STEPS = ['อัปโหลด & ตั้งค่า', 'จัดส่ง & ยืนยัน']
const STEPS_EN = ['Upload & settings', 'Delivery & confirm']

// ─── Types ────────────────────────────────────────────────────────────────────

interface SubPiece {
  id: string
  childIndex: number
  volumeCm3: number          // bounding box (fallback)
  dimensions: { x: number; y: number; z: number }
  meshVolumeCm3?: number     // real solid volume
  surfaceCm2?: number
}

interface ModelFile {
  id: string
  name: string
  url: string
  previewUrl?: string  // converted STL blob URL for STEP files
  s3Key?: string
  originalDimensions: { x: number; y: number; z: number }
  originalVolumeCm3: number   // bounding box (fallback)
  /** real solid volume and surface area: weight is estimated like a slicer does */
  meshVolumeCm3?: number
  surfaceCm2?: number
  quantity: number
  uploading: boolean
  error?: boolean
  /** sending the original file to the shop's Google Drive */
  fileUpload?: 'uploading' | 'done' | 'error' | 'toolarge'
  uploadPct?: number
  driveFileId?: string
  /** automatic file check: possible inch units, open mesh… */
  warnings?: string[]
  /** colours chosen for this file (several = multi-colour); empty = the order's main colour */
  colorIds?: string[]
  /** why reading the file failed, shown under the file name */
  errorMsg?: string
  subPieces?: SubPiece[]
  autoSplit?: boolean
}

interface CustomDims { x: number; y: number; z: number }

const AUTO_SPLIT_THRESHOLD = 250 // mm

// ─── Three.js sub-components ──────────────────────────────────────────────────

function ModelSTL({ url, scale, color }: { url: string; scale: [number, number, number]; color: string }) {
  const geo = useLoader(STLLoader, url)
  return (
    <mesh geometry={geo} castShadow receiveShadow scale={scale}>
      <meshStandardMaterial color={color} metalness={0.25} roughness={0.55} />
    </mesh>
  )
}

// Our reader handles Bambu/Orca/Prusa "production" 3MF files; three's loader is the fallback.
const threeMfCache = new Map<string, Promise<THREE.Group>>()
function read3MF(url: string): Promise<THREE.Group> {
  if (!threeMfCache.has(url)) {
    threeMfCache.set(url, load3MF(url).catch(err => {
      console.warn('3MF reader failed, trying three.js loader:', err)
      return new Promise<THREE.Group>((res, rej) => new (ThreeMFLoader as any)().load(url, res, undefined, () => rej(err)))
    }))
  }
  return threeMfCache.get(url)!
}

function Model3MF({ url, scale, color, activeChildIndices }: { url: string; scale: [number, number, number]; color: string; activeChildIndices?: number[] }) {
  const [group, setGroup] = useState<THREE.Group | null>(null)
  useEffect(() => {
    let alive = true
    read3MF(url).then(g => { if (alive) setGroup(g.clone()) }).catch(() => {})
    return () => { alive = false }
  }, [url])
  useEffect(() => {
    if (!group) return
    group.children.forEach((child: THREE.Object3D, i: number) => {
      child.visible = activeChildIndices ? activeChildIndices.includes(i) : true
    })
    // show the model in the colour the customer picked
    group.traverse((obj: THREE.Object3D) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach(m => { (m as THREE.MeshStandardMaterial).color?.set(color); m.needsUpdate = true })
    })
  }, [group, color, activeChildIndices?.join(',')])  // eslint-disable-line react-hooks/exhaustive-deps
  if (!group) return null
  return <primitive object={group} scale={scale} />
}

function AxesLabels({ size }: { size: number }) {
  return (
    <group>
      <primitive object={new THREE.AxesHelper(size)} />
    </group>
  )
}

/**
 * Keeps a 3D preview failure from taking down the whole page.
 * drei's <Stage environment="city"> downloads an HDR from a CDN; if that fails we
 * retry with local lights only, and if WebGL itself fails we show `fallback`.
 */
class PreviewBoundary extends React.Component<
  { onError?: () => void; fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err: unknown) { console.warn('3D preview error:', err); this.props.onError?.() }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function FallbackLights() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[100, 150, 100]} intensity={1.2} />
      <directionalLight position={[-120, 60, -80]} intensity={0.4} />
    </>
  )
}


// ─── Main Page ────────────────────────────────────────────────────────────────

export default function WizardPage() {
  const router = useRouter()
  const { lang, tr } = useLang()
  const setEstimateData = useOrderStore(s => s.setEstimateData)
  const orbitRef = useRef<any>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [step,            setStep]           = useState(1)
  const [maxStep,         setMaxStep]        = useState(1)
  const [models,          setModels]         = useState<ModelFile[]>([])
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null)
  const [isDragging,      setIsDragging]     = useState(false)
  const [envFailed,       setEnvFailed]      = useState(false)

  // Preview height: drag the handle under the preview (or use ↑/↓); remembered in this browser
  const PREVIEW_MIN = 220
  const previewRef = useRef<HTMLDivElement>(null)
  const [previewH, setPreviewH] = useState<number | null>(null)
  useEffect(() => {
    try { const v = Number(localStorage.getItem('pb3d_preview_h')); if (v >= PREVIEW_MIN) setPreviewH(v) } catch {}
  }, [])
  const clampPreview = (h: number) => Math.round(Math.min(Math.max(h, PREVIEW_MIN), Math.max(PREVIEW_MIN + 100, window.innerHeight * 1.5)))
  const savePreviewH = (h: number | null) => {
    setPreviewH(h)
    try { h ? localStorage.setItem('pb3d_preview_h', String(h)) : localStorage.removeItem('pb3d_preview_h') } catch {}
  }
  const startPreviewResize = (e: React.PointerEvent) => {
    e.preventDefault()
    const startY = e.clientY, startH = previewRef.current?.offsetHeight ?? 400
    let last = startH
    const move = (ev: PointerEvent) => { last = clampPreview(startH + ev.clientY - startY); setPreviewH(last) }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); savePreviewH(last) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // Print settings
  // Rates, materials, colours, add-ons… are set by the shop in the admin page
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const [infillTouched, setInfillTouched] = useState(false)
  useEffect(() => {
    fetch('/api/quote-config').then(r => r.ok ? r.json() : null).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
  }, [])
  const materialOptions = cfg.materials.filter(m => m.enabled)
  // colours the chosen material comes in (e.g. ASA: black and blue only)
  const colorOptionsFor = (mat: string) => colorsForMaterial(cfg, mat)

  const [material,    setMaterial]    = useState<Material>('PLA')
  const [colorId,     setColorId]     = useState('white')
  const colorOptions = colorOptionsFor(material)
  const [infill,      setInfill]      = useState<InfillLevel>(15)
  const [sanding,  setSanding]  = useState(false)
  const [painting, setPainting] = useState(false)
  const [rush,     setRush]     = useState(false)
  // keep choices valid when the shop's settings arrive or change
  useEffect(() => {
    if (!materialOptions.some(m => m.id === material) && materialOptions[0]) setMaterial(materialOptions[0].id)
    if (!colorOptions.some(c => c.id === colorId) && colorOptions[0]) setColorId(colorOptions[0].id)
    if (!infillTouched && cfg.infillOptions.includes(cfg.defaultInfill)) setInfill(cfg.defaultInfill)
    else if (!cfg.infillOptions.includes(infill)) setInfill(cfg.defaultInfill)
  }, [cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  // a colour the new material does not come in is swapped for one it does
  useEffect(() => {
    const ok = colorOptions.map(c => c.id)
    if (!ok.length) return
    if (!ok.includes(colorId)) setColorId(ok[0])
    setModels(prev => prev.some(m => m.colorIds?.some(c => !ok.includes(c)))
      ? prev.map(m => { const keep = (m.colorIds ?? []).filter(c => ok.includes(c)); return { ...m, colorIds: keep.length ? keep : undefined } })
      : prev)
  }, [material, cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  const colorHex = (id: string) => cfg.colors.find(c => c.id === id)?.hex ?? '#b0b4c0'
  const colorName = (id: string) => cfg.colors.find(c => c.id === id)?.name ?? id   // stored with the order (Thai)
  const colorLabel = (id: string) => { const c = cfg.colors.find(x => x.id === id); return c ? colorNameT(c, lang) : id }
  const colorsOf = (m: { colorIds?: string[] }) => (m.colorIds && m.colorIds.length ? m.colorIds : [colorId])
  const [layerHeight, setLayerHeight] = useState<LayerHeight>(0.4)
  const [shipping,    setShipping]    = useState<Shipping>('pickup')

  // Dimension / scale state
  const [customDims, setCustomDims] = useState<CustomDims>({ x: 0, y: 0, z: 0 })
  const [dimsOwner, setDimsOwner] = useState<string | null>(null) // which file the size inputs belong to
  const [lockRatio,  setLockRatio]  = useState(true)

  // Reset customDims when primary model changes
  const primary = models.find(m => m.id === selectedModelId) ?? models[0]
  useEffect(() => {
    if (primary?.originalDimensions && primary.originalDimensions.x > 0) {
      setCustomDims({ ...primary.originalDimensions }); setDimsOwner(primary.id)
    }
  // re-run when id changes OR when dims arrive (async after parse)
  }, [primary?.id, primary?.originalDimensions?.x])  // eslint-disable-line react-hooks/exhaustive-deps

  // ── Scale factors (non-uniform allowed) ────────────────────────────────────
  const orig = primary?.originalDimensions ?? { x: 1, y: 1, z: 1 }
  // until the size inputs are filled in (one render after a file loads) the scale is 1, not 0
  const dimsReady = dimsOwner === primary?.id
  const sx = dimsReady && orig.x > 0 && customDims.x > 0 ? customDims.x / orig.x : 1
  const sy = dimsReady && orig.y > 0 && customDims.y > 0 ? customDims.y / orig.y : 1
  const sz = dimsReady && orig.z > 0 && customDims.z > 0 ? customDims.z / orig.z : 1
  const meshScale: [number, number, number] = [sx, sy, sz]
  const modelColor = colorHex(primary ? colorsOf(primary)[0] : colorId)

  const scaledVolume = (primary?.meshVolumeCm3 || primary?.originalVolumeCm3 || 0) * sx * sy * sz
  const totalQty     = models.reduce((a, m) => a + m.quantity, 0)
  // Auto-split models are not oversize — pieces are estimated individually
  const isOversize   = primary?.autoSplit ? false : !fitsInBuildVolume(customDims)

  // Every model is priced on its own geometry; only the selected (primary) model
  // is affected by the XYZ resize inputs. Shipping is charged once per order.
  const otherOversize = models.some(m =>
    m.id !== primary?.id && !m.autoSplit && !m.uploading && !m.error &&
    m.originalDimensions.x > 0 && !fitsInBuildVolume(m.originalDimensions))

  const estimate = (() => {
    if (!primary || isOversize || otherOversize) return null
    if (models.some(m => m.uploading || m.error || !(m.originalVolumeCm3 > 0))) return null
    try {
      // weight and print time of ONE piece of each file (sum of its parts), then the itemised quote
      const quoteParts = models.map(m => {
        const [kx, ky, kz] = m.id === primary.id ? [sx, sy, sz] : [1, 1, 1]
        const k = kx * ky * kz
        const ka = Math.pow(k, 2 / 3) // area grows with the square of the scale
        const parts = m.autoSplit && m.subPieces && m.subPieces.length > 0
          ? m.subPieces.map(p => ({ v: p.volumeCm3 * k, d: { x: p.dimensions.x * kx, y: p.dimensions.y * ky, z: p.dimensions.z * kz },
              mv: (p.meshVolumeCm3 ?? 0) * k, sa: (p.surfaceCm2 ?? 0) * ka }))
          : [{ v: m.originalVolumeCm3 * k, d: { x: m.originalDimensions.x * kx, y: m.originalDimensions.y * ky, z: m.originalDimensions.z * kz },
              mv: (m.meshVolumeCm3 ?? 0) * k, sa: (m.surfaceCm2 ?? 0) * ka }]
        let w = 0, min = 0
        for (const part of parts) {
          const e = calculate({
            volumeCm3: part.v, dimensions: part.d, meshVolumeCm3: part.mv, surfaceCm2: part.sa,
            technology: 'FDM', material, infill, layerHeight, quantity: 1, shipping: 'pickup',
          })
          w += e.weightG; min += e.printTimeSec / 60
        }
        return { name: m.name, weightG: w, printMin: min, quantity: m.quantity, colors: colorsOf(m).length }
      })
      const quote: Quote = computeQuote({ material, parts: quoteParts, sanding, painting, rush, shipping }, cfg)
      return {
        quote, parts: quoteParts,
        weightG: quote.totalWeightG, totalWeightG: quote.totalWeightG,
        printTimeSec: quote.totalPrintMin * 60, printTimeMin: quote.totalPrintMin,
        materialCost: quote.printPrice, machineCost: 0,
        pricePerPc: totalQty > 0 ? Math.round(quote.subtotal / totalQty) : 0,
        subtotal: quote.subtotal, shippingCost: quote.shipping, totalPrice: quote.total,
        shopeeUnits: quote.shopeeUnits, ratePerGram: null as number | null,
      }
    } catch { return null }
  })()
  // parcels ship free once the order (before shipping) reaches the shop's amount
  const postalFree = !!estimate && cfg.shipping.freeOver > 0 && estimate.subtotal >= cfg.shipping.freeOver

  // Minimum job length (e.g. 1 hour): short orders get more pieces automatically
  const [minNotice, setMinNotice] = useState('')
  const partsSig = estimate ? estimate.parts.map(p => `${p.printMin.toFixed(3)}x${p.quantity}`).join('|') : ''
  useEffect(() => {
    if (!estimate || !(cfg.minPrintHours > 0) || estimate.parts.some(p => !(p.printMin > 0))) return
    const next = quantitiesForMinimum(estimate.parts, cfg.minPrintHours * 60)
    const changed = next.findIndex((q, i) => q !== estimate.parts[i].quantity)
    if (changed < 0) return
    setModels(prev => prev.map((m, i) => (next[i] !== undefined ? { ...m, quantity: next[i] } : m)))
    setMinNotice(tr(`งานขั้นต่ำ ${cfg.minPrintHours} ชม. ระบบเพิ่ม ${estimate.parts[changed].name} เป็น ${next[changed]} ชิ้นให้แล้ว`,
      `Minimum job is ${cfg.minPrintHours} h, so ${estimate.parts[changed].name} was raised to ${next[changed]} pcs`))
  }, [partsSig, cfg.minPrintHours]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMinNotice('') }, [models.length])

  const canProceed = step === 1
    ? models.length > 0 && !models.some(m => m.uploading || m.error || m.fileUpload === 'uploading') && !isOversize && !otherOversize && !!estimate
    : true

  // ── Dimension input handler ─────────────────────────────────────────────────
  const handleDimChange = (axis: 'x' | 'y' | 'z', val: number) => {
    const v = Math.max(0.1, val)
    if (lockRatio && orig[axis] > 0) {
      const ratio = v / orig[axis]
      setCustomDims({ x: orig.x * ratio, y: orig.y * ratio, z: orig.z * ratio })
    } else {
      setCustomDims(prev => ({ ...prev, [axis]: v }))
    }
  }

  // ── Sub-piece delete ────────────────────────────────────────────────────────
  const deleteSubPiece = (pieceId: string) => {
    setModels(prev => {
      const updated = prev.map(m => m.id === primary?.id
        ? { ...m, subPieces: (m.subPieces ?? []).filter(p => p.id !== pieceId) }
        : m
      )
      // ลบหมดทุกชิ้น → ลบโมเดลออกจาก list
      const updatedPrimary = updated.find(m => m.id === primary?.id)
      if (updatedPrimary?.autoSplit && (updatedPrimary.subPieces ?? []).length === 0) {
        const remaining = updated.filter(m => m.id !== primary?.id)
        setSelectedModelId(remaining[0]?.id ?? null)
        return remaining
      }
      return updated
    })
  }

  const activeChildIndices = primary?.autoSplit && primary.subPieces
    ? primary.subPieces.map(p => p.childIndex)
    : undefined

  // ── Zoom controls ───────────────────────────────────────────────────────────
  // OrbitControls' dollyIn/dollyOut became private in three r16x, so move the
  // camera along its line to the target instead (factor < 1 = closer).
  const zoomBy = (factor: number) => {
    const controls = orbitRef.current
    if (!controls?.object || !controls?.target) return
    const cam = controls.object as THREE.Camera
    cam.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
  }
  const zoomIn  = useCallback(() => {
    zoomBy(0.75)
  }, [])
  const zoomOut = useCallback(() => {
    zoomBy(1.33)
  }, [])

  // ── Navigation ──────────────────────────────────────────────────────────────
  const goToStep = (n: number) => { if (n <= maxStep) setStep(n) }
  const nextStep = () => {
    if (!canProceed) return
    const next = Math.min(2, step + 1)
    setStep(next); setMaxStep(p => Math.max(p, next))
  }
  const prevStep  = () => setStep(s => Math.max(1, s - 1))
  const handleOrder = () => {
    if (!estimate) return
    // Stamp the chosen material/colour onto every model so the quote page,
    // the order record and the admin dashboard all show what was selected.
    const orderModels = models.map(m => ({ ...m, material, colorId: colorsOf(m)[0], colors: colorsOf(m).map(colorName) }))
    setEstimateData({
      models: orderModels, technology: 'FDM', infill, layerHeight, shipping, result: estimate,
      options: { sanding, painting, rush: !!estimate.quote.rushApplied },
    })
    router.push('/quote')
  }

  // ── File upload ─────────────────────────────────────────────────────────────
  const handleFileUpload = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter(f => /\.(stl|3mf|step|stp)$/i.test(f.name))
    if (fileArray.length === 0) return
    const newModels: ModelFile[] = fileArray.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name, url: URL.createObjectURL(file),
      originalDimensions: { x: 0, y: 0, z: 0 },
      originalVolumeCm3: 0, quantity: 1, uploading: true,
    }))
    setModels(prev => [...prev, ...newModels])
    // send the original files to the shop (Google Drive) while the customer sets up the order
    fileArray.forEach((file, idx) => sendToShop(newModels[idx].id, file))
    // select first newly added model if none selected
    setSelectedModelId(prev => prev ?? newModels[0]?.id ?? null)

    await Promise.all(fileArray.map(async (file, idx) => {
      const modelId = newModels[idx].id
      try {
        const blobUrl = URL.createObjectURL(file)
        const is3mf   = file.name.toLowerCase().endsWith('.3mf')
        let volumeCm3 = 0, dims = { x: 0, y: 0, z: 0 }
        let stats: { volumeCm3: number; surfaceCm2: number; openEdges: number } | null = null

        if (is3mf) {
          const group = await read3MF(blobUrl)
          const totalSize = new THREE.Vector3()
          new THREE.Box3().setFromObject(group).getSize(totalSize)
          volumeCm3 = Math.abs(totalSize.x * totalSize.y * totalSize.z) / 1000
          dims = { x: totalSize.x, y: totalSize.y, z: totalSize.z }
          stats = objectStats(group)

          // Auto-split: if total BB exceeds threshold and the 3MF has multiple objects
          // ThreeMFLoader wraps each <object> as a child of the root Group
          // Strategy: use direct children first; fallback to traverse for Mesh nodes
          let candidates: THREE.Object3D[] = group.children.filter(child => {
            const sz = new THREE.Vector3()
            new THREE.Box3().setFromObject(child).getSize(sz)
            return sz.x > 0 || sz.y > 0 || sz.z > 0
          })
          if (candidates.length <= 1) {
            // fallback: find individual Mesh nodes at any depth
            const meshNodes: THREE.Object3D[] = []
            group.traverse(obj => {
              if (obj !== group && (obj.type === 'Mesh' || (obj as any).isMesh)) meshNodes.push(obj)
            })
            if (meshNodes.length > candidates.length) candidates = meshNodes
          }

          if (
            candidates.length > 1 &&
            (totalSize.x > AUTO_SPLIT_THRESHOLD || totalSize.y > AUTO_SPLIT_THRESHOLD || totalSize.z > AUTO_SPLIT_THRESHOLD)
          ) {
            const subPieces: SubPiece[] = candidates
              .map((obj, i) => {
                const sz = new THREE.Vector3()
                new THREE.Box3().setFromObject(obj).getSize(sz)
                const vol = Math.abs(sz.x * sz.y * sz.z) / 1000
                const st = objectStats(obj)
                return { id: `piece-${i}`, childIndex: i, volumeCm3: vol, dimensions: { x: sz.x, y: sz.y, z: sz.z },
                  meshVolumeCm3: st.volumeCm3, surfaceCm2: st.surfaceCm2 }
              })
              .filter(p => p.volumeCm3 > 0)

            if (subPieces.length > 0) {
              const totalVol = subPieces.reduce((a, p) => a + p.volumeCm3, 0)
              // Use largest piece as representative dims for the primary entry
              const largest = subPieces.reduce((a, b) => b.volumeCm3 > a.volumeCm3 ? b : a)
              setModels(prev => prev.map(m => m.id === modelId ? {
                ...m,
                originalDimensions: largest.dimensions,
                originalVolumeCm3: totalVol,
                warnings: fileWarnings(dims, stats),
                meshVolumeCm3: subPieces.reduce((a, p) => a + (p.meshVolumeCm3 ?? 0), 0),
                surfaceCm2: subPieces.reduce((a, p) => a + (p.surfaceCm2 ?? 0), 0),
                s3Key: undefined, uploading: false,
                subPieces, autoSplit: true,
              } : m))
              // upload file in background still (no s3 upload needed for split display, skip s3 for now)
              return
            }
          }
        } else if (/\.(step|stp)$/i.test(file.name)) {
          // STEP: convert server-side → get dims + STL binary for preview
          const fd = new FormData(); fd.append('file', file)
          const res = await fetch('/api/convert/step', { method: 'POST', body: fd })
          if (!res.ok) throw new Error('STEP conversion failed')
          const data = await res.json()
          dims = data.dims
          volumeCm3 = data.volumeCm3

          // Decode base64 STL → blob URL for Three.js rendering
          const stlBytes = Uint8Array.from(atob(data.stlBase64), c => c.charCodeAt(0))
          const previewUrl = URL.createObjectURL(new Blob([stlBytes], { type: 'application/octet-stream' }))

          setModels(prev => prev.map(m => m.id === modelId
            ? { ...m, originalDimensions: dims, originalVolumeCm3: volumeCm3, previewUrl, uploading: false }
            : m
          ))
          return  // skip S3 upload for now (STEP files use server-converted STL for preview)
        } else {
          const geo = await new Promise<THREE.BufferGeometry>((res, rej) =>
            new STLLoader().load(blobUrl, res, undefined, rej)
          )
          if (!geo.attributes.position || geo.attributes.position.count === 0) throw new Error('Empty STL')
          geo.computeBoundingBox()
          const size = new THREE.Vector3(); geo.boundingBox!.getSize(size)
          if (![size.x, size.y, size.z].every(Number.isFinite)) throw new Error('Invalid STL')
          volumeCm3 = Math.abs(size.x * size.y * size.z) / 1000
          dims = { x: size.x, y: size.y, z: size.z }
          stats = geometryStats(geo)
        }

        if (!(volumeCm3 > 0)) throw new Error('Empty model')

        setModels(prev => prev.map(m => m.id === modelId
          ? { ...m, originalDimensions: dims, originalVolumeCm3: volumeCm3, uploading: false, warnings: fileWarnings(dims, stats),
              ...(stats && stats.volumeCm3 > 0 ? { meshVolumeCm3: stats.volumeCm3, surfaceCm2: stats.surfaceCm2 } : {}) }
          : m
        ))
      } catch (err) {
        console.error('Reading model failed:', file.name, err)
        const raw = err instanceof Error ? err.message : String(err)
        const errorMsg = /[\u0E00-\u0E7F]/.test(raw) ? raw          // our own Thai messages
          : raw === 'Empty model' ? tr('ไม่พบชิ้นงานในไฟล์', 'No part found in the file')
          : /zip|inflate|compression|invalid/i.test(raw) ? tr('เปิดไฟล์ไม่ได้ (ไฟล์อาจเสียหรือบีบอัดแบบที่ไม่รองรับ)', 'Cannot open the file (it may be damaged or use an unsupported compression)')
          : raw.slice(0, 120)
        setModels(prev => prev.map(m => m.id === modelId ? { ...m, uploading: false, error: true, errorMsg } : m))
      }
    }))
  }

  const removeModel = (id: string) => setModels(prev => prev.filter(m => m.id !== id))

  // ── Send the original file to the shop's Google Drive (in 3 MB pieces) ──────
  const filesById = useRef(new Map<string, File>())
  const patchModel = (id: string, patch: Partial<ModelFile>) => setModels(prev => prev.map(m => (m.id === id ? { ...m, ...patch } : m)))
  const sendToShop = async (id: string, file: File) => {
    filesById.current.set(id, file)
    if (file.size > MAX_FILE_BYTES) { patchModel(id, { fileUpload: 'toolarge' }); return }
    patchModel(id, { fileUpload: 'uploading', uploadPct: 0 })
    try {
      const fileId = await uploadModelFile(file, p => patchModel(id, { uploadPct: p }))
      patchModel(id, { fileUpload: 'done', driveFileId: fileId, uploadPct: 1 })
    } catch (e) {
      console.warn('sending file to the shop failed:', e)
      patchModel(id, { fileUpload: 'error' })
    }
  }
  const retrySend = (id: string) => { const f = filesById.current.get(id); if (f) sendToShop(id, f) }
  // per-file colours: several colours on one file = multi-colour (charged per extra colour)
  const toggleModelColor = (id: string, color: string) => setModels(prev => prev.map(m => {
    if (m.id !== id) return m
    if (!cfg.addons.multiColor.enabled) return { ...m, colorIds: [color] }
    const cur = colorsOf(m)
    const next = cur.includes(color) ? cur.filter(c => c !== color) : [...cur, color]
    return { ...m, colorIds: next.length ? next : cur }
  }))
  const updateQty   = (id: string, qty: number) =>
    setModels(prev => prev.map(m => m.id === id ? { ...m, quantity: Math.max(1, qty) } : m))

  // ── Render ──────────────────────────────────────────────────────────────────

  // Axis size for helper — 30% of longest dimension
  const axisSize = primary
    ? Math.max(orig.x, orig.y, orig.z) * 0.4
    : 40

  return (
    <div
      className="min-h-screen"
      style={{ background: T.bg, color: T.text, fontFamily: 'inherit' }}
      onDragOver={e  => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false) }}
      onDrop={e      => { e.preventDefault(); setIsDragging(false); handleFileUpload(e.dataTransfer.files) }}
    >
      <style>{`
        .wb-range{-webkit-appearance:none;appearance:none;width:100%;height:4px;border-radius:2px;outline:none;cursor:pointer;background:${T.surface2}}
        .wb-range::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:${T.accent};border:2px solid ${T.surface};box-shadow:0 0 0 3px ${T.accent}33;cursor:pointer}
        .wb-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:${T.accent};border:2px solid ${T.surface};cursor:pointer}
        input[type=number]::-webkit-outer-spin-button,input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none}
        .dim-input{width:100%;text-align:center;font-size:13px;font-weight:600;padding:5px 4px;border-radius:8px;outline:none;background:${T.surface2};border:1px solid ${T.border};color:${T.text};transition:border-color .15s}
        .dim-input:focus{border-color:${T.accent}}
        .wb-btn{transition:opacity .15s,transform .1s}.wb-btn:active{transform:scale(.97)}
      `}</style>

      {/* ── Top bar ── */}
      <header className="flex items-center justify-between px-6 py-4 sticky top-0 z-50"
        style={{ background: T.surface, borderBottom: `1px solid ${T.border}` }}>
        <Link href="/" className="text-xl font-semibold tracking-tight select-none">
          PB3D<span style={{ color: T.accent }}>HUB</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/no-file" className="hidden sm:inline text-base hover:opacity-60" style={{ color: T.muted }}>{tr('ไม่มีไฟล์ 3D?', 'No 3D file?')}</Link>
          <a href={cfg.contact.lineUrl || 'https://lin.ee/R8Vd7q5'} target="_blank" rel="noopener noreferrer"
            className="text-base font-medium px-3 py-1.5 rounded-lg" style={{ background: '#06C755', color: '#fff' }}>{tr('ทัก LINE', 'LINE chat')}</a>
          <LangToggle />
          <ThemeToggle />
          <Link href="/" className="flex items-center gap-1.5 text-base hover:opacity-60 transition-opacity"
            style={{ color: T.muted }}>
            <X size={14} /> {tr('ออก', 'Exit')}
          </Link>
        </div>
      </header>

      {/* ── Progress ── */}
      <div className="px-6 py-4" style={{ background: T.surface, borderBottom: `1px solid ${T.border}` }}>
        <div className="flex items-center max-w-[480px] mx-auto">
          {(lang === 'EN' ? STEPS_EN : STEPS).map((label, i) => {
            const n = i + 1, done = n < step, curr = n === step
            return (
              <div key={n} className="flex items-center" style={{ flex: i < STEPS.length - 1 ? 1 : 'none' }}>
                <button onClick={() => goToStep(n)} className="flex items-center gap-2.5 wb-btn"
                  style={{ opacity: n <= maxStep ? 1 : 0.35, cursor: n <= maxStep ? 'pointer' : 'default' }}>
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold shrink-0"
                    style={{ background: done ? T.green : curr ? T.accent : T.surface2, color: '#fff' }}>
                    {done ? <Check size={13} strokeWidth={2.5} /> : n}
                  </div>
                  <span className="text-base hidden sm:block"
                    style={{ color: curr ? T.text : T.muted, fontWeight: curr ? 500 : 400 }}>
                    {label}
                  </span>
                </button>
                {i < STEPS.length - 1 && <div className="flex-1 h-px mx-4" style={{ background: T.border }} />}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-col lg:flex-row gap-0 max-w-[1400px] mx-auto" style={{ minHeight: 'calc(100vh - 112px)' }}>

        {/* ════════════════ STEP 1 ════════════════ */}
        {step === 1 && (
          <>
            {/* ── Left: Preview + Upload ── */}
            <div className="flex-1 min-w-0 p-4 sm:p-5 space-y-4 lg:border-r" style={{ borderColor: T.border }}>

              {/* 3D Preview — large */}
              <div ref={previewRef} data-testid="preview-box" className={`relative rounded-2xl overflow-hidden ${previewH ? '' : 'h-[280px] sm:h-[400px]'}`}
                style={{ background: 'linear-gradient(135deg,rgb(var(--preview-from)) 0%,rgb(var(--preview-to)) 100%)', border: `1px solid ${T.border}`, ...(previewH ? { height: previewH } : {}) }}>

                {primary && !primary.uploading && !primary.error && (primary.url || primary.previewUrl) ? (
                  <>
                    <PreviewBoundary key={`main-${envFailed}`} onError={() => setEnvFailed(true)}
                      fallback={<div className="absolute inset-0 flex items-center justify-center text-sm" style={{ color: T.muted }}>{tr('ไม่สามารถแสดงตัวอย่าง 3D ได้ — ยังสั่งพิมพ์ได้ตามปกติ', 'The 3D preview cannot be shown — you can still order as usual')}</div>}>
                    <Canvas shadows camera={{ position: [120, 100, 120], fov: 40 }}>
                      {envFailed && <FallbackLights />}
                      <Suspense fallback={null}>
                        <Stage intensity={0.5} environment={envFailed ? null : "city"} adjustCamera>
                          <Center>
                            {primary.name.toLowerCase().endsWith('.3mf')
                              ? <Model3MF url={primary.url} scale={meshScale} color={modelColor} activeChildIndices={activeChildIndices} />
                              : <ModelSTL url={primary.previewUrl ?? primary.url} scale={meshScale} color={modelColor} />}
                          </Center>
                        </Stage>
                        <AxesLabels size={axisSize} />
                      </Suspense>
                      <OrbitControls ref={orbitRef} makeDefault autoRotate autoRotateSpeed={0.8} enablePan enableZoom />
                    </Canvas>
                    </PreviewBoundary>

                    {/* Zoom buttons */}
                    <div className="absolute top-3 right-3 flex flex-col gap-1.5">
                      <button onClick={zoomIn}
                        className="w-9 h-9 rounded-xl flex items-center justify-center wb-btn hover:opacity-80"
                        style={{ background: T.overlay, backdropFilter: 'blur(8px)', border: `1px solid ${T.border}`, color: T.text }}>
                        <ZoomIn size={16} />
                      </button>
                      <button onClick={zoomOut}
                        className="w-9 h-9 rounded-xl flex items-center justify-center wb-btn hover:opacity-80"
                        style={{ background: T.overlay, backdropFilter: 'blur(8px)', border: `1px solid ${T.border}`, color: T.text }}>
                        <ZoomOut size={16} />
                      </button>
                    </div>

                    {/* Axes legend */}
                    <div className="absolute top-3 left-3 flex flex-col gap-1 px-2.5 py-2 rounded-xl"
                      style={{ background: T.overlay, backdropFilter: 'blur(8px)', border: `1px solid ${T.border}` }}>
                      {[['X', '#ef4444'], ['Y', '#22c55e'], ['Z', '#3b82f6']].map(([ax, col]) => (
                        <div key={ax} className="flex items-center gap-1.5">
                          <div className="w-3 h-0.5 rounded-full" style={{ background: col }} />
                          <span className="text-xs font-bold" style={{ color: col }}>{ax}</span>
                        </div>
                      ))}
                    </div>

                    {/* Bottom info bar */}
                    <div className="absolute bottom-0 left-0 right-0 px-4 py-2.5 flex items-center justify-between"
                      style={{ background: T.overlay, backdropFilter: 'blur(8px)' }}>
                      <p className="text-sm font-medium truncate max-w-[60%]" style={{ color: T.muted }}>
                        {primary.name}
                      </p>
                      <p className="text-sm font-semibold" style={{ color: T.accent }}>
                        {customDims.x.toFixed(1)} × {customDims.y.toFixed(1)} × {customDims.z.toFixed(1)} mm
                      </p>
                    </div>

                    {/* Oversize warning */}
                    {isOversize && (
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-2.5 rounded-xl flex items-center gap-2"
                        style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.4)' }}>
                        <AlertTriangle size={14} style={{ color: '#f59e0b' }} />
                        <p className="text-sm font-semibold" style={{ color: '#f59e0b' }}>
                          {tr('เกินขนาด Build Volume', 'Larger than the build volume')} {BUILD_MAX.x}×{BUILD_MAX.y}×{BUILD_MAX.z} mm
                        </p>
                      </div>
                    )}

                    {/* Auto-split badge */}
                    {primary?.autoSplit && primary.subPieces && (
                      <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
                        style={{ background: 'rgb(var(--accent) / 0.18)', border: '1px solid rgb(var(--accent) / 0.4)', color: T.accent }}>
                        <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
                          <path d="M7 1v5M7 8v5M1 7h5M8 7h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                        </svg>
                        <span className="text-sm font-semibold" style={{ color: T.accent }}>
                          {tr(`แบ่งอัตโนมัติ ${primary.subPieces.length} ชิ้น`, `Auto-split into ${primary.subPieces.length} pieces`)}
                        </span>
                      </div>
                    )}
                  </>
                ) : primary?.uploading ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    <Loader2 size={32} className="animate-spin" style={{ color: T.accent }} />
                    <p className="text-base" style={{ color: T.muted }}>{tr('กำลังวิเคราะห์โมเดล…', 'Analysing the model…')}</p>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    {/* Placeholder 3D box visual */}
                    <svg width="72" height="72" viewBox="0 0 72 72" fill="none" opacity={0.2}>
                      <path d="M36 8 L64 22 L64 50 L36 64 L8 50 L8 22 Z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                      <path d="M36 8 L36 36 M64 22 L36 36 M8 22 L36 36 M36 36 L36 64" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3"/>
                    </svg>
                    <p className="text-base" style={{ color: T.muted }}>{tr('อัปโหลดไฟล์เพื่อดูตัวอย่างโมเดล', 'Upload a file to preview the model')}</p>
                  </div>
                )}
              </div>
              {/* drag to change the preview height; double-click resets */}
              <div role="separator" aria-orientation="horizontal" tabIndex={0} data-testid="preview-resize"
                aria-label={tr('ลากเพื่อปรับความสูงกล่องตัวอย่าง', 'Drag to change the preview height')}
                title={tr('ลากขึ้น/ลงเพื่อปรับความสูง · ดับเบิลคลิกเพื่อคืนค่าเดิม', 'Drag up/down to resize · double-click to reset')}
                onPointerDown={startPreviewResize}
                onDoubleClick={() => savePreviewH(null)}
                onKeyDown={e => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  savePreviewH(clampPreview((previewRef.current?.offsetHeight ?? 400) + (e.key === 'ArrowDown' ? 40 : -40)))
                }}
                className="h-6 flex items-center justify-center gap-2 cursor-row-resize select-none group outline-none"
                style={{ touchAction: 'none', marginTop: 2 }}>
                <span className="h-1.5 w-14 rounded-full transition-colors group-hover:opacity-100 group-focus-visible:opacity-100 opacity-60" style={{ background: T.muted }} />
                <span className="text-xs hidden group-hover:inline group-focus-visible:inline" style={{ color: T.muted }}>{tr('ลากเพื่อปรับความสูง', 'Drag to resize')}</span>
              </div>

              {/* Model thumbnails — shown when 2+ models uploaded */}
              {models.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                  {models.map(model => {
                    const isSel = (selectedModelId ?? models[0]?.id) === model.id
                    return (
                      <button key={model.id}
                        onClick={() => { setSelectedModelId(model.id) }}
                        className="shrink-0 flex flex-col items-start gap-1.5 p-2.5 rounded-xl wb-btn transition-all"
                        style={{
                          background: isSel ? T.accentDim : T.surface,
                          border:     isSel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                          width: 130,
                        }}>
                        {/* mini canvas or placeholder */}
                        <div className="w-full rounded-lg overflow-hidden relative"
                          style={{ height: 80, background: T.surface2, border: `1px solid ${T.border}` }}>
                          {model.uploading ? (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <Loader2 size={16} className="animate-spin" style={{ color: T.accent }} />
                            </div>
                          ) : model.error ? (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <AlertTriangle size={16} style={{ color: '#ef4444' }} />
                            </div>
                          ) : model.url ? (
                            <PreviewBoundary key={`thumb-${envFailed}`} onError={() => setEnvFailed(true)}
                              fallback={<div className="absolute inset-0 flex items-center justify-center"><FileText size={16} style={{ color: T.muted }} /></div>}>
                            <Canvas camera={{ position: [80, 60, 80], fov: 50 }}>
                              {envFailed && <FallbackLights />}
                              <Suspense fallback={null}>
                                <Stage intensity={0.5} environment={envFailed ? null : "city"} adjustCamera>
                                  <Center>
                                    {model.name.toLowerCase().endsWith('.3mf')
                                      ? <Model3MF url={model.url} scale={[1,1,1]} color={modelColor} />
                                      : <ModelSTL url={model.previewUrl ?? model.url} scale={[1,1,1]} color={modelColor} />}
                                  </Center>
                                </Stage>
                              </Suspense>
                              <OrbitControls makeDefault autoRotate autoRotateSpeed={1.5} enableZoom={false} enablePan={false} />
                            </Canvas>
                            </PreviewBoundary>
                          ) : null}
                        </div>
                        <p className="text-xs font-semibold leading-tight truncate w-full"
                          style={{ color: isSel ? T.accent : T.text }}>
                          {model.name}
                        </p>
                        {!model.uploading && !model.error && (
                          <p className="text-xs leading-tight" style={{ color: T.muted }}>
                            {model.originalDimensions.x.toFixed(0)}×{model.originalDimensions.y.toFixed(0)}×{model.originalDimensions.z.toFixed(0)} mm
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* XYZ Dimension inputs + Infill + Layer Height — same row */}
              {primary && !primary.uploading && !primary.error && primary.originalDimensions.x > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr] gap-2.5 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">

                  {/* Dims card */}
                  <div className="rounded-xl p-3" style={{ background: T.surface, border: `1px solid ${T.border}`, minWidth: 0 }}>
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-sm font-semibold tracking-wide" style={{ color: T.muted }}>
                        {tr('ปรับขนาด (mm)', 'Resize (mm)')}
                      </p>
                      <button onClick={() => setLockRatio(p => !p)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg wb-btn text-xs font-medium transition-all"
                        style={{
                          background: lockRatio ? T.accentDim : T.surface2,
                          border:     lockRatio ? `1px solid ${T.accent}` : `1px solid ${T.border}`,
                          color:      lockRatio ? T.accent : T.muted,
                        }}>
                        {lockRatio ? <Lock size={10} /> : <Unlock size={10} />}
                        {lockRatio ? tr('ล็อก', 'Locked') : tr('อิสระ', 'Free')}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(['x', 'y', 'z'] as const).map((ax, i) => {
                        const colors = ['#ef4444', '#22c55e', '#3b82f6']
                        const labels = ['X', 'Y', 'Z']
                        return (
                          <div key={ax} className="space-y-1.5">
                            <div className="flex items-center gap-1">
                              <div className="w-2 h-2 rounded-full" style={{ background: colors[i] }} />
                              <p className="text-xs font-semibold" style={{ color: colors[i] }}>{labels[i]}</p>
                            </div>
                            <input
                              type="number"
                              className="dim-input"
                              min={0.1} step={0.1}
                              value={customDims[ax].toFixed(1)}
                              onChange={e => handleDimChange(ax, parseFloat(e.target.value) || 0.1)}
                            />
                            <p className="text-xs text-center" style={{ color: T.muted }}>
                              {primary.originalDimensions[ax].toFixed(1)}
                            </p>
                          </div>
                        )
                      })}
                    </div>

                    <div className="flex justify-center mt-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                        style={{ background: T.accentDim, color: T.accent, border: `1px solid ${T.accent}33` }}>
                        {((sx + sy + sz) / 3 * 100).toFixed(0)}%{sx === sy && sy === sz ? '' : ' ≠'}
                      </span>
                    </div>
                  </div>

                  {/* Infill card */}
                  <div className="rounded-xl p-3" style={{ background: T.surface, border: `1px solid ${T.border}`, minWidth: 0 }}>
                    <p className="text-xs font-semibold tracking-wide mb-2" style={{ color: T.muted }}>{tr('ความทึบ (Infill)', 'Infill')}</p>
                    <div className="grid grid-cols-2 gap-1">
                      {cfg.infillOptions.map(v => ({ v, label: (lang === 'EN' ? INFILL_LABELS_EN : INFILL_LABELS)[v] ?? `${v}%`, pct: `${v}%` })).map(opt => {
                        const sel = infill === opt.v
                        return (
                          <button key={opt.v} onClick={() => { setInfill(opt.v); setInfillTouched(true) }} data-testid={`infill-${opt.v}`}
                            className="py-1.5 px-1 rounded-lg text-center wb-btn"
                            style={{
                              background: sel ? T.accentDim : T.surface2,
                              border:     sel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                            }}>
                            <p className="text-xs font-semibold leading-tight truncate">{opt.label}</p>
                            <p className="text-xs mt-0.5" style={{ color: T.muted }}>{opt.pct}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Layer Height card */}
                  <div className="rounded-xl p-3" style={{ background: T.surface, border: `1px solid ${T.border}`, minWidth: 0 }}>
                    <p className="text-xs font-semibold tracking-wide mb-2" style={{ color: T.muted }}>{tr('ความละเอียด', 'Layer height')}</p>
                    <div className="flex flex-col gap-1">
                      {LAYER_OPTIONS.map(opt => {
                        const sel = layerHeight === opt.v
                        return (
                          <button key={opt.v} onClick={() => setLayerHeight(opt.v)}
                            className="py-1.5 px-2 rounded-lg flex items-center justify-between wb-btn"
                            style={{
                              background: sel ? T.accentDim : T.surface2,
                              border:     sel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                            }}>
                            <p className="text-xs font-semibold">{opt.label}</p>
                            <p className="text-xs" style={{ color: T.muted }}>{opt.desc}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                </div>
              )}

              {/* Auto-split sub-pieces breakdown */}
              {primary?.autoSplit && primary.subPieces && primary.subPieces.length > 0 && (
                <div className="rounded-xl p-4 space-y-2.5" style={{ background: T.surface, border: `1px solid rgb(var(--accent) / 0.3)` }}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <svg width="13" height="13" viewBox="0 0 14 14" fill="none" style={{ color: T.accent }}>
                        <path d="M7 1v5M7 8v5M1 7h5M8 7h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                      </svg>
                      <p className="text-sm font-semibold tracking-wide" style={{ color: T.accent }}>
                        {tr(`แบ่งอัตโนมัติ — ${primary.subPieces.length} ชิ้น`, `Auto-split — ${primary.subPieces.length} pieces`)}
                      </p>
                    </div>
                    <p className="text-xs" style={{ color: T.muted }}>{tr('กดลบเพื่อตัดออกจากการสั่ง', 'Remove a piece to leave it out of the order')}</p>
                  </div>
                  <div className="space-y-1.5">
                    {primary.subPieces.map((p, i) => {
                      let pieceEst: ReturnType<typeof calculate> | null = null
                      try {
                        pieceEst = calculate({
                          volumeCm3: p.volumeCm3 * sx * sy * sz,
                          meshVolumeCm3: (p.meshVolumeCm3 ?? 0) * sx * sy * sz,
                          surfaceCm2: (p.surfaceCm2 ?? 0) * Math.pow(sx * sy * sz, 2 / 3),
                          dimensions: { x: p.dimensions.x * sx, y: p.dimensions.y * sy, z: p.dimensions.z * sz },
                          technology: 'FDM', material, infill, layerHeight,
                          quantity: 1, shipping: 'pickup',
                        })
                      } catch { /* ignore */ }
                      return (
                        <div key={p.id} className="flex items-center gap-2 px-3 py-2 rounded-lg"
                          style={{ background: T.surface2, border: `1px solid ${T.border}` }}>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold">{tr('ชิ้นที่', 'Piece')} {i + 1}</p>
                            <p className="text-xs mt-0.5" style={{ color: T.muted }}>
                              {(p.dimensions.x * sx).toFixed(0)}×{(p.dimensions.y * sy).toFixed(0)}×{(p.dimensions.z * sz).toFixed(0)} mm
                              &nbsp;·&nbsp;{((p.meshVolumeCm3 || p.volumeCm3) * sx * sy * sz).toFixed(2)} cm³
                            </p>
                          </div>
                          <p className="text-sm font-bold shrink-0" style={{ color: T.accent }}>
                            {pieceEst ? `฿${pieceEst.pricePerPc.toFixed(0)}` : '—'}
                          </p>
                          <button onClick={() => deleteSubPiece(p.id)}
                            className="shrink-0 w-6 h-6 rounded-lg flex items-center justify-center wb-btn transition-all"
                            style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}
                            title={tr('ลบออกจากการสั่ง', 'Remove from the order')}>
                            <X size={11} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Drop zone */}
              <button type="button" onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed text-left transition-all wb-btn"
                style={{ borderColor: isDragging ? T.accent : T.border, background: isDragging ? T.accentDim : T.surface }}>
                <div className="flex items-center gap-4 px-5 py-4">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: T.surface2, border: `1px solid ${T.border}` }}>
                    <UploadCloud size={18} style={{ color: isDragging ? T.accent : T.muted }} />
                  </div>
                  <div className="flex-1">
                    <p className="text-base font-medium" style={{ color: isDragging ? T.accent : T.text }}>
                      {isDragging ? tr('วางไฟล์ที่นี่', 'Drop the file here') : tr('ลากไฟล์มาวาง หรือคลิกเพื่อเลือก', 'Drag a file here, or click to choose')}
                    </p>
                    <div className="flex gap-1.5 mt-1.5 flex-wrap">
                      {['STL', '3MF', 'STEP', 'MAX 100MB'].map(f => (
                        <span key={f} className="px-2 py-0.5 rounded-full text-xs font-medium tracking-wide"
                          style={{ background: T.surface2, color: T.muted, border: `1px solid ${T.border}` }}>
                          {f}
                        </span>
                      ))}
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                        style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.2)' }}>
                        MAX {BUILD_MAX.x}×{BUILD_MAX.y}×{BUILD_MAX.z}MM
                      </span>
                    </div>
                  </div>
                </div>
                <input ref={fileInputRef} type="file" multiple accept=".stl,.3mf,.step,.stp"
                  onChange={e => e.target.files && handleFileUpload(e.target.files)} className="hidden" />
              </button>

              {/* File cards */}
              <div className="space-y-2">
                {models.map(model => (
                  <div key={model.id} className="rounded-xl p-3.5 flex items-center gap-3"
                    style={{ background: T.surface, border: `1px solid ${T.border}` }}>
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: T.surface2, border: `1px solid ${T.border}` }}>
                      {model.uploading ? <Loader2 size={16} className="animate-spin" style={{ color: T.accent }} />
                       : model.error   ? <AlertTriangle size={16} style={{ color: '#ef4444' }} />
                       : <FileText size={16} style={{ color: T.muted }} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-medium truncate">{model.name}</p>
                      <p className="text-sm mt-0.5" style={{ color: model.error ? '#ef4444' : T.muted }}>
                        {model.error ? `${tr('อัปโหลดล้มเหลว', 'Upload failed')}${model.errorMsg ? `: ${model.errorMsg}` : ''}`
                         : model.uploading ? tr('กำลังวิเคราะห์…', 'Analysing…')
                         : `${model.originalDimensions.x.toFixed(0)}×${model.originalDimensions.y.toFixed(0)}×${model.originalDimensions.z.toFixed(0)} mm · ${(model.meshVolumeCm3 || model.originalVolumeCm3).toFixed(1)} cm³`}
                      </p>
                      {!model.uploading && !model.error && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2" data-testid="file-colors">
                          <span className="text-xs mr-0.5" style={{ color: T.muted }}>
                            {tr('สี', 'Colour')}{cfg.addons.multiColor.enabled ? tr(' (เลือกได้หลายสี)', ' (choose several)') : ''}:
                          </span>
                          {colorOptions.map(c => {
                            const chosen = colorsOf(model).includes(c.id)
                            return (
                              <button key={c.id} title={colorNameT(c, lang)} aria-label={`${model.name} สี${c.name}`} aria-pressed={chosen}
                                onClick={() => toggleModelColor(model.id, c.id)}
                                className="w-4 h-4 rounded-full wb-btn"
                                style={{ background: c.hex, border: chosen ? `2px solid ${T.accent}` : `1px solid ${T.border}`,
                                  boxShadow: chosen ? `0 0 0 1.5px ${T.surface}, 0 0 0 3px ${T.accent}` : 'none' }} />
                            )
                          })}
                          <span className="text-xs" style={{ color: T.muted }}>{colorsOf(model).map(colorLabel).join(' + ')}</span>
                        </div>
                      )}
                      {!model.error && model.fileUpload && (
                        <p className="text-xs mt-1.5 flex items-center gap-1.5" data-testid="file-send"
                          style={{ color: model.fileUpload === 'done' ? 'rgb(22 163 74)' : model.fileUpload === 'uploading' ? T.muted : '#d97706' }}>
                          {model.fileUpload === 'uploading' && <><Loader2 size={11} className="animate-spin" />{tr('กำลังส่งไฟล์ให้ร้าน', 'Sending the file to the shop')} {Math.round((model.uploadPct ?? 0) * 100)}%</>}
                          {model.fileUpload === 'done' && <><Check size={11} />{tr('ส่งไฟล์ให้ร้านแล้ว', 'File sent to the shop')}</>}
                          {model.fileUpload === 'error' && <><AlertTriangle size={11} />{tr('ส่งไฟล์ให้ร้านไม่สำเร็จ', 'Could not send the file to the shop')}
                            <button className="underline" onClick={() => retrySend(model.id)} data-testid="file-send-retry">{tr('ลองใหม่', 'Retry')}</button></>}
                          {model.fileUpload === 'toolarge' && <><AlertTriangle size={11} />{tr(`ไฟล์ใหญ่เกิน ${Math.floor(MAX_FILE_BYTES / 1024 / 1024)} MB ส่งทางเว็บไม่ได้ ร้านจะขอไฟล์ทาง LINE`, `File is over ${Math.floor(MAX_FILE_BYTES / 1024 / 1024)} MB and cannot be sent here; the shop will ask for it on LINE`)}</>}
                        </p>
                      )}
                      {(model.warnings ?? []).map(w => (
                        <p key={w} className="text-xs mt-1.5 flex items-start gap-1" style={{ color: '#d97706' }} data-testid="file-warning">
                          <AlertTriangle size={11} className="shrink-0 mt-px" />{warningText(w, lang)}
                          {/นิ้ว/.test(w) && model.id === primary?.id && (
                            <button className="ml-1 underline" data-testid="convert-inch"
                              onClick={() => setCustomDims({ x: orig.x * 25.4, y: orig.y * 25.4, z: orig.z * 25.4 })}>{tr('แปลงเป็น mm (×25.4)', 'Convert to mm (×25.4)')}</button>
                          )}
                        </p>
                      ))}
                    </div>
                    {!model.uploading && !model.error && (
                      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg"
                        style={{ background: T.surface2, border: `1px solid ${T.border}` }}>
                        <button onClick={() => updateQty(model.id, model.quantity - 1)}
                          className="w-5 h-5 flex items-center justify-center" style={{ color: T.muted }}>
                          <Minus size={11} />
                        </button>
                        <span className="w-5 text-center text-base font-semibold">{model.quantity}</span>
                        <button onClick={() => updateQty(model.id, model.quantity + 1)}
                          className="w-5 h-5 flex items-center justify-center" style={{ color: T.muted }}>
                          <Plus size={11} />
                        </button>
                      </div>
                    )}
                    <button onClick={() => removeModel(model.id)}
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:opacity-60 transition-opacity"
                      style={{ color: T.muted }}>
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>

              {models.length > 0 && (
                <button onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 rounded-xl border-dashed border text-sm font-medium flex items-center justify-center gap-2 hover:opacity-60 transition-opacity wb-btn"
                  style={{ borderColor: T.border, color: T.muted }}>
                  <Plus size={13} /> {tr('เพิ่มไฟล์อีก', 'Add another file')}
                </button>
              )}
            </div>

            {/* ── Right: Settings + Quote ── */}
            <div className="w-full lg:w-[380px] shrink-0 flex flex-col border-t lg:border-t-0 lg:border-l"
              style={{ borderColor: T.border, background: T.surface }}>

              {/* Settings area — no scroll, tight spacing */}
              <div className="p-4 space-y-3">

                {/* Material */}
                <div>
                  <p className="text-xs font-semibold tracking-wide mb-2" style={{ color: T.muted }}>{tr('วัสดุ', 'Material')}</p>
                  <div className="grid gap-1.5">
                    {materialOptions.map(m => {
                      const sel = material === m.id
                      return (
                        <button key={m.id} onClick={() => setMaterial(m.id)} data-testid={`material-${m.id}`}
                          className="p-2.5 rounded-xl text-left wb-btn flex items-start gap-2"
                          style={{
                            background: sel ? T.accentDim : T.surface2,
                            border:     sel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                          }}>
                          <div className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ background: MATERIAL_DOTS[m.id] ?? '#94a3b8' }} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-tight">{materialText(m, lang).name}</p>
                            <p className="text-xs mt-0.5 leading-snug" style={{ color: T.muted }}>{materialText(m, lang).desc}</p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Color */}
                <div>
                  <p className="text-xs font-semibold tracking-wide mb-2" style={{ color: T.muted }}>
                    {tr('สีหลัก', 'Main colour')} <span className="normal-case tracking-normal font-normal">· {colorLabel(colorId)}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {colorOptions.map(c => (
                      <button key={c.id} onClick={() => setColorId(c.id)} title={colorNameT(c, lang)} aria-label={`สี${c.name}`}
                        className="w-6 h-6 rounded-full transition-transform wb-btn"
                        style={{
                          background: c.hex,
                          border:     colorId === c.id ? `2px solid ${T.accent}` : `1.5px solid ${T.border}`,
                          boxShadow:  colorId === c.id ? `0 0 0 2px ${T.surface}, 0 0 0 3.5px ${T.accent}` : 'none',
                          transform:  colorId === c.id ? 'scale(1.2)' : 'scale(1)',
                        }} />
                    ))}
                  </div>
                </div>

                {/* Qty row — compact inline */}
                {models.length > 0 && (
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-wide" style={{ color: T.muted }}>{tr('จำนวน', 'Quantity')}</p>
                    <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg"
                      style={{ background: T.surface2, border: `1px solid ${T.border}` }}>
                      <button onClick={() => models[0] && updateQty(models[0].id, models[0].quantity - 1)}
                        className="w-5 h-5 flex items-center justify-center" style={{ color: T.muted }}>
                        <Minus size={11} />
                      </button>
                      <span className="w-5 text-center text-base font-bold">{totalQty}</span>
                      <button onClick={() => models[0] && updateQty(models[0].id, models[0].quantity + 1)}
                        className="w-5 h-5 flex items-center justify-center" style={{ color: T.muted }}>
                        <Plus size={11} />
                      </button>
                      <span className="text-xs" style={{ color: T.muted }}>{tr('ชิ้น', 'pcs')}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Add-ons + rush */}
              <div className="px-4 pb-4 space-y-2" data-testid="addons">
                <p className="text-xs font-semibold tracking-wide" style={{ color: T.muted }}>{tr('บริการเสริม', 'Extras')}</p>
                {([
                  ['sanding', sanding, setSanding] as const,
                  ['painting', painting, setPainting] as const,
                ]).filter(([k]) => cfg.addons[k].enabled).map(([k, on, set]) => (
                  <label key={k} className="flex items-start gap-2 text-sm cursor-pointer select-none">
                    <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} className="mt-0.5 accent-blue-500" data-testid={`addon-${k}`} />
                    <span><b>{cfg.addons[k].label}</b> <span style={{ color: T.muted }}>· {cfg.addons[k].desc} (+{cfg.addons[k].pct}%)</span></span>
                  </label>
                ))}
                {cfg.rush.enabled && (
                  <label className={`flex items-start gap-2 text-sm select-none ${estimate && !estimate.quote.rushAvailable ? 'opacity-50' : 'cursor-pointer'}`}>
                    <input type="checkbox" checked={rush && !!estimate?.quote.rushAvailable} disabled={!!estimate && !estimate.quote.rushAvailable}
                      onChange={e => setRush(e.target.checked)} className="mt-0.5 accent-blue-500" data-testid="addon-rush" />
                    <span>
                      <b>{cfgLabel(cfg.rush.label, DEFAULT_QUOTE_CONFIG.rush.label, 'Rush (within 1 day)', lang)}</b> <span style={{ color: T.muted }}>+{cfg.rush.pct}%</span>
                      {estimate && !estimate.quote.rushAvailable && (
                        <span className="block" style={{ color: T.muted }} data-testid="rush-unavailable">
                          {tr(`งานนี้พิมพ์นานเกิน ${cfg.rush.maxPrintHours} ชม. ทำด่วนภายใน 1 วันไม่ทัน`, `This job prints longer than ${cfg.rush.maxPrintHours} h, too long for 1-day rush`)}
                        </span>
                      )}
                    </span>
                  </label>
                )}
                {cfg.addons.multiColor.enabled && (
                  <p className="text-xs" style={{ color: T.muted }}>
                    {tr(`หลายสี: เลือกสีเพิ่มในแต่ละไฟล์ด้านซ้าย (+฿${cfg.addons.multiColor.perExtraColor}/สี/ชิ้น) หรือเขียนรายละเอียดในหมายเหตุตอนสั่งซื้อ`, `Multi-colour: pick extra colours on each file on the left (+฿${cfg.addons.multiColor.perExtraColor}/colour/pc) or describe it in the order note`)}
                  </p>
                )}
              </div>

              {/* Quote card + nav — pinned to bottom */}
              <div className="p-4 space-y-3" style={{ borderTop: `1px solid ${T.border}` }}>

                {/* Stats mini row */}
                {estimate && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { l: tr('ปริมาตร', 'Volume'), v: `${scaledVolume.toFixed(0)}`, u: 'cm³' },
                      { l: tr('น้ำหนัก', 'Weight'), v: `${estimate.weightG.toFixed(0)}`, u: 'g' },
                      { l: tr('เวลาพิมพ์', 'Print time'), v: formatTimeFull(estimate.printTimeSec), u: '' },
                    ].map(s => (
                      <div key={s.l} className="rounded-lg p-2 text-center" style={{ background: T.surface2 }}>
                        <p className="text-sm font-bold leading-tight">{s.v}<span className="text-xs ml-0.5" style={{ color: T.muted }}>{s.u}</span></p>
                        <p className="text-xs tracking-wide mt-0.5" style={{ color: T.muted }}>{s.l}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* White quote card */}
                <div className="rounded-xl p-4" style={{ background: T.text, color: T.bg }}>
                  <p className="text-xs font-semibold tracking-wide mb-1" style={{ color: 'rgb(var(--background) / 0.5)' }}>{tr('ราคาประมาณ', 'Estimated price')}</p>
                  <p className="text-4xl font-bold leading-none tracking-tight mb-3">
                    {estimate ? `฿${estimate.totalPrice.toLocaleString()}` : '—'}
                  </p>
                  <div className="space-y-1.5 pt-2 border-t border-background/10 text-sm" data-testid="live-items">
                    {(estimate ? estimate.quote.items : []).map(it => (
                      <div key={it.key} className="flex justify-between gap-2" title={detailText(it.detail, lang)}>
                        <span style={{ color: 'rgb(var(--background) / 0.55)' }}>{itemLabel(it, lang)}</span>
                        <span className="font-semibold" style={it.key === 'shipping' && it.amount === 0 ? { color: 'rgb(22 163 74)' } : undefined}>{it.key === 'shipping' && it.amount === 0 ? tr('ฟรี', 'Free') : `฿${it.amount.toLocaleString()}`}</span>
                      </div>
                    ))}
                    {estimate && shipping === 'pickup' && (
                      <div className="flex justify-between"><span style={{ color: 'rgb(var(--background) / 0.55)' }}>{tr('จัดส่ง', 'Delivery')}</span><span className="font-semibold" style={{ color: 'rgb(22 163 74)' }}>{tr('ฟรี (รับเอง)', 'Free (pickup)')}</span></div>
                    )}
                    {estimate && (
                      <p className="pt-1.5" style={{ color: 'rgb(var(--background) / 0.55)' }} data-testid="expected-date">
                        {tr('คาดว่าได้รับ', 'Expected')} {displayDate(estimate.quote.expectedDate, lang)} ({tr(`ประมาณ ${estimate.quote.expectedDays} วัน`, `about ${estimate.quote.expectedDays} days`)})
                      </p>
                    )}
                    <p className="pt-1 text-xs" style={{ color: 'rgb(var(--background) / 0.45)' }}>{tr('ราคาประมาณการ ร้านจะตรวจไฟล์และยืนยันราคาก่อนชำระเงิน', 'Estimated price. The shop checks your file and confirms the price before you pay.')}</p>
                  </div>
                </div>

                {estimate && cfg.payment.shopeeEnabled && (
                  <ShopeeOrderHint compact price={estimate.subtotal} unitPrice={cfg.payment.shopeeUnitPrice} url={cfg.payment.shopeeUrl} />
                )}

                {minNotice && (
                  <p className="text-sm rounded-lg px-3 py-2" style={{ background: T.accentDim, color: T.text }} data-testid="min-hours-notice">
                    {minNotice}
                  </p>
                )}

                {/* Next button */}
                <button onClick={nextStep} disabled={!canProceed}
                  className="w-full py-3 rounded-xl font-semibold text-base flex items-center justify-center gap-2 wb-btn hover:opacity-90 disabled:opacity-35"
                  style={{ background: T.accent, color: '#fff' }}>
                  {tr('ถัดไป', 'Next')} <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}

        {/* ════════════════ STEP 2: Delivery & Confirm ════════════════ */}
        {step === 2 && (
          <div className="flex-1 p-6 space-y-5 max-w-[640px]">
            <h2 className="text-xl font-semibold tracking-tight">{tr('จัดส่ง & ยืนยัน', 'Delivery & confirm')}</h2>

            {/* Delivery */}
            <div>
              <p className="text-sm font-semibold tracking-wide mb-3" style={{ color: T.muted }}>{tr('วิธีรับสินค้า', 'How to receive it')}</p>
              <div className="grid grid-cols-2 gap-3">
                {([
                  { id: 'pickup' as Shipping, Icon: Store,  label: tr('รับเอง', 'Pickup'),       sub: tr('ฟรี', 'Free'),   sc: T.green },
                  { id: 'postal' as Shipping, Icon: Truck,  label: tr('ส่งไปรษณีย์', 'Post'), sub: postalFree ? tr(`ฟรี (สั่งครบ ฿${cfg.shipping.freeOver})`, `Free (order of ฿${cfg.shipping.freeOver}+)`) : `+฿${cfg.shipping.postal}${cfg.shipping.freeOver > 0 ? tr(` · ส่งฟรีเมื่อสั่งครบ ฿${cfg.shipping.freeOver}`, ` · free from ฿${cfg.shipping.freeOver}`) : ''}`, sc: postalFree ? T.green : T.muted },
                ]).map(opt => {
                  const sel = shipping === opt.id
                  return (
                    <button key={opt.id} onClick={() => setShipping(opt.id)}
                      className="p-5 rounded-xl text-left wb-btn"
                      style={{
                        background: sel ? T.accentDim : T.surface,
                        border:     sel ? `1.5px solid ${T.accent}` : `1px solid ${T.border}`,
                      }}>
                      <opt.Icon size={22} className="mb-3" style={{ color: sel ? T.accent : T.muted }} />
                      <p className="font-semibold text-lg">{opt.label}</p>
                      <p className="text-base mt-1" style={{ color: opt.sc }}>{opt.sub}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-xl p-5" style={{ background: T.surface, border: `1px solid ${T.border}` }}>
              <p className="text-sm font-semibold tracking-wide mb-4" style={{ color: T.muted }}>{tr('สรุปคำสั่งซื้อ', 'Order summary')}</p>
              {[
                { l: tr('จำนวน', 'Quantity'),       v: `${totalQty} ${tr('ชิ้น', 'pcs')}` },
                { l: tr('วัสดุ', 'Material'),       v: (() => { const m = cfg.materials.find(x => x.id === material); return m ? materialText(m, lang).name : material })() },
                { l: 'Infill',      v: `${infill}%` },
                { l: 'Layer',       v: `${layerHeight} mm` },
                { l: tr('ขนาด', 'Size'),        v: `${customDims.x.toFixed(0)}×${customDims.y.toFixed(0)}×${customDims.z.toFixed(0)} mm` },
                { l: tr('จัดส่ง', 'Delivery'),      v: shipping === 'pickup' ? tr('รับเอง (ฟรี)', 'Pickup (free)') : postalFree ? tr('ไปรษณีย์ (ส่งฟรี)', 'Post (free)') : `${tr('ไปรษณีย์', 'Post')} (+฿${cfg.shipping.postal})` },
                ...(estimate ? estimate.quote.items.filter(it => it.key !== 'shipping').map(it => ({ l: itemLabel(it, lang), v: `฿${it.amount.toLocaleString()}` })) : []),
                { l: tr('ราคารวม (ประมาณการ)', 'Total (estimate)'), v: estimate ? `฿${estimate.totalPrice.toLocaleString()}` : '—' },
                { l: tr('คาดว่าได้รับ', 'Expected'), v: estimate ? displayDate(estimate.quote.expectedDate, lang) : '—' },
              ].map((row, i, arr) => (
                <div key={row.l} className="flex justify-between py-3"
                  style={{ borderBottom: i < arr.length - 1 ? `1px solid ${T.border}` : 'none' }}>
                  <span className="text-base" style={{ color: T.muted }}>{row.l}</span>
                  <span className="text-base font-semibold">{row.v}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button onClick={prevStep}
                className="flex-1 py-4 rounded-xl font-medium text-base flex items-center justify-center gap-2 wb-btn hover:opacity-70"
                style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.muted }}>
                <ChevronLeft size={16} /> {tr('ย้อนกลับ', 'Back')}
              </button>
              <button onClick={handleOrder} disabled={!estimate}
                className="flex-1 py-4 rounded-xl font-semibold text-lg wb-btn hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed"
                style={{ background: T.accent, color: '#fff' }}>
                {tr('ยืนยันสั่งซื้อ', 'Place order')} →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
