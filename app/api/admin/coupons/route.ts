import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { getCoupons, saveCoupons } from "@/lib/couponServer"
import { sanitizeCoupons, normalizeCode } from "@/lib/coupons"
import { db, backendErrorResponse } from "@/lib/sheetsDb"

export const dynamic = "force-dynamic"

/** How many orders (not cancelled) used each code. */
async function usage(): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const o of await db.orders.list()) {
    if (o.status === "cancelled") continue
    try { for (const i of JSON.parse(o.price_items || "[]")) if (i?.key === "discount" && i?.code) out[i.code] = (out[i.code] || 0) + 1 } catch {}
  }
  return out
}

export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const [coupons, used] = await Promise.all([getCoupons({ fresh: true }), usage()])
    return NextResponse.json({ coupons, used }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    return backendErrorResponse(e, "coupons GET")
  }
}

// PUT { coupons } → the whole list, cleaned
export async function PUT(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const b = await req.json().catch(() => null)
  const raw = Array.isArray(b?.coupons) ? b.coupons : null
  if (!raw) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 })
  const coupons = sanitizeCoupons(raw)
  const bad = raw.filter((c: any) => !coupons.some(x => x.code === normalizeCode(c?.code)))
  if (bad.length) return NextResponse.json({ error: `โค้ด "${String(bad[0]?.code ?? "")}" ไม่ถูกต้อง (ใช้ A–Z 0–9 - _ ยาว 3–30 ตัว และต้องมีวันหมดอายุ ไม่ซ้ำกัน)` }, { status: 400 })
  try {
    await saveCoupons(coupons)
    return NextResponse.json({ ok: true, coupons })
  } catch (e) {
    return backendErrorResponse(e, "coupons PUT")
  }
}
