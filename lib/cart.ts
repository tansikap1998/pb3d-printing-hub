"use client"
// Shopping cart for ready-made products, kept in this browser (localStorage).
import { useCallback, useEffect, useState } from "react"

export interface CartLine { id: string; variant: string; qty: number; note: string }
export const lineKey = (l: { id: string; variant?: string }) => `${l.id}|${l.variant ?? ""}`
const KEY = "pb3d_cart"
const EVENT = "pb3d-cart"

function read(): CartLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]")
    return Array.isArray(v) ? v.filter(l => l && typeof l.id === "string" && l.qty >= 1).map(l => ({ id: l.id, variant: String(l.variant || "").slice(0, 100), qty: Math.min(999, Math.trunc(l.qty)), note: String(l.note || "").slice(0, 200) })) : []
  } catch { return [] }
}
function write(lines: CartLine[]) {
  try { localStorage.setItem(KEY, JSON.stringify(lines)) } catch {}
  window.dispatchEvent(new Event(EVENT))
}

export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([])
  useEffect(() => {
    const sync = () => setLines(read())
    sync()
    window.addEventListener(EVENT, sync)
    window.addEventListener("storage", sync)
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync) }
  }, [])
  const add = useCallback((id: string, variant = "", qty = 1) => {
    const cur = read(), i = cur.findIndex(l => lineKey(l) === lineKey({ id, variant }))
    if (i >= 0) cur[i].qty = Math.min(999, cur[i].qty + qty); else cur.push({ id, variant, qty, note: "" })
    write(cur)
  }, [])
  /** key: lineKey(line) */
  const update = useCallback((key: string, patch: Partial<CartLine>) => {
    write(read().map(l => (lineKey(l) === key ? { ...l, ...patch, qty: Math.max(1, Math.min(999, Math.trunc(patch.qty ?? l.qty))) } : l)))
  }, [])
  const remove = useCallback((key: string) => write(read().filter(l => lineKey(l) !== key)), [])
  const clear = useCallback(() => write([]), [])
  const count = lines.reduce((s, l) => s + l.qty, 0)
  return { lines, count, add, update, remove, clear }
}
