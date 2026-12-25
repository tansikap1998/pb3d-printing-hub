// Product options (from the Shopee export), kept as JSON in the Settings tab under
// "shopVariants": { "<Shopee item id>": [{ n: "Black (สีดำ)", p: 99 }, …] }.
import { db } from "./sheetsDb"
import { parseShopeeIds, type ProductVariant, type ShopeeProduct } from "./shopee"
import { bundledImageFor } from "./productImages"

export const SHOP_VARIANTS_KEY = "shopVariants"
let cache: { at: number; map: Record<string, ProductVariant[]> } | null = null

export async function getVariantMap({ fresh = false } = {}): Promise<Record<string, ProductVariant[]>> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.map
  let map: Record<string, ProductVariant[]> = {}
  try { const raw = await db.settings.get(SHOP_VARIANTS_KEY); if (raw) map = JSON.parse(raw) || {} } catch { /* none yet */ }
  cache = { at: Date.now(), map }
  return map
}
export async function saveVariantMap(map: Record<string, ProductVariant[]>) {
  await db.settings.set(SHOP_VARIANTS_KEY, JSON.stringify(map))
  cache = { at: Date.now(), map }
}
export const itemIdOf = (url: string) => parseShopeeIds(url)?.itemId ?? null

/** Products with their options attached (only real choices: 2+ options, or one with a name)
 *  and the shop's own photo when none was set in the admin page. */
export async function withVariants(products: ShopeeProduct[]): Promise<ShopeeProduct[]> {
  const map = await getVariantMap()
  return products.map(p => {
    const id = itemIdOf(p.url)
    const v = (id && map[id]) || []
    const q = p.imageUrl ? p : { ...p, imageUrl: bundledImageFor(id) }
    return v.length > 1 || (v.length === 1 && v[0].n) ? { ...q, variants: v } : q
  })
}
