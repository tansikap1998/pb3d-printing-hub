// Prices of ready-made products in a cart, worked out on the server from the product list.
import { listProducts } from "./shopeeStore"
import { withVariants, itemIdOf } from "./shopVariants"
import { webPrice, type QuoteConfig } from "./quoteConfig"

export type WantedLine = { id: string; variant: string; qty: number; note: string }
export type PricedLine = { name: string; qty: number; unit: number; note: string; itemId: string | null }

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")
export const readWanted = (items: unknown): WantedLine[] => (Array.isArray(items) ? items : []).slice(0, 30)
  .map((it: any) => ({ id: str(it?.id, 100), variant: str(it?.variant, 100), qty: Math.trunc(Number(it?.qty)), note: str(it?.note, 200) }))
  .filter(it => it.id && it.qty >= 1 && it.qty <= 999)

/** Lines with prices, or the id of a product that is not sold (or an option that does not exist). */
export async function priceLines(wanted: WantedLine[], cfg: QuoteConfig): Promise<{ lines: PricedLine[] } | { missing: string }> {
  const products = new Map((await withVariants(await listProducts({ activeOnly: true }))).map(p => [p.id, p]))
  const lines: PricedLine[] = []
  for (const it of wanted) {
    const p = products.get(it.id)
    // a product with options is priced by the option chosen
    const opt = p?.variants?.length ? p.variants.find(v => v.n === it.variant) : undefined
    const unit = p && (!p.variants?.length || opt) ? webPrice(opt ? opt.p : p.price, cfg) : null
    if (!p || unit === null) return { missing: it.id }
    lines.push({ name: opt?.n ? `${p.name} (${opt.n})` : p.name, qty: it.qty, unit, note: it.note, itemId: itemIdOf(p.url) })
  }
  return { lines }
}

/** Amount a discount code applies to: products not excluded by the code. */
export const eligibleAmount = (lines: PricedLine[], excludeItemIds: string[]) =>
  lines.filter(l => !l.itemId || !excludeItemIds.includes(l.itemId)).reduce((s, l) => s + l.qty * l.unit, 0)
