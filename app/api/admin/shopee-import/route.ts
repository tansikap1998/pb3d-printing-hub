import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { listProducts, createProduct, updateProduct } from "@/lib/shopeeStore"
import { getVariantMap, saveVariantMap, itemIdOf } from "@/lib/shopVariants"
import { backendErrorResponse } from "@/lib/sheetsDb"
import type { ProductVariant } from "@/lib/shopee"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const SHOP_ID = "9883965"
// the "3D printing service" listings are paid in units for custom prints, not products
const SERVICE = /บริการรับพิมพ์|3D Printing Service/i

// POST /api/admin/shopee-import { products: [{ itemId, name, variants: [{ n, p }] }] }
// From the Shopee "mass update sales info" export (read in the browser). New items are added,
// existing ones (same Shopee item id) get the new name and price; pictures, descriptions and
// on/off stay as the shop set them. Options and their prices go to the Settings tab.
export async function POST(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const b = await req.json().catch(() => null)
  const items = (Array.isArray(b?.products) ? b.products : []).slice(0, 500).map((x: any) => ({
    itemId: String(x?.itemId ?? "").trim(), name: String(x?.name ?? "").trim().slice(0, 200),
    variants: (Array.isArray(x?.variants) ? x.variants : []).slice(0, 100)
      .map((v: any) => ({ n: String(v?.n ?? "").trim().slice(0, 100), p: Math.round(Number(v?.p) * 100) / 100 }))
      .filter((v: ProductVariant) => v.p > 0 && v.p <= 500000),
  })).filter((x: any) => /^\d{5,20}$/.test(x.itemId) && x.name && x.variants.length)
  if (!items.length) return NextResponse.json({ error: "ไม่พบสินค้าในไฟล์ (ใช้ไฟล์ mass update sales info จาก Shopee)" }, { status: 400 })
  try {
    const existing = new Map((await listProducts()).map(p => [itemIdOf(p.url), p]))
    const map = await getVariantMap({ fresh: true })
    let added = 0, updated = 0
    for (const [i, it] of items.entries()) {
      const price = Math.min(...it.variants.map((v: ProductVariant) => v.p))
      const cur = existing.get(it.itemId)
      if (cur) { await updateProduct(cur.id, { name: it.name, price }); updated++ }
      else {
        await createProduct({ name: it.name, url: `https://shopee.co.th/product/${SHOP_ID}/${it.itemId}`, price,
          active: !SERVICE.test(it.name), sortOrder: i + 1 })
        added++
      }
      map[it.itemId] = it.variants
    }
    await saveVariantMap(map)
    return NextResponse.json({ ok: true, added, updated })
  } catch (e) {
    return backendErrorResponse(e, "shopee import")
  }
}
