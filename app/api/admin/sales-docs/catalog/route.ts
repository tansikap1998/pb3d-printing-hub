import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { CATALOG_KEY, CATALOG_MAX_CHARS, sanitizeCatalog } from "@/lib/salesDocs"

export const dynamic = "force-dynamic"

// PUT { items } → the whole product list for picking document items (Settings → key "salesDocsCatalog")
export async function PUT(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json().catch(() => null)
  const items = sanitizeCatalog(body?.items)
  const json = JSON.stringify(items)
  if (json.length > CATALOG_MAX_CHARS)
    return NextResponse.json({ error: `รายการสินค้ายาวเกินที่ Google Sheet เก็บได้ในช่องเดียว (${items.length} รายการ) ลองลบรายการที่ไม่ใช้ออก` }, { status: 413 })
  try {
    await db.settings.set(CATALOG_KEY, json)
    return NextResponse.json({ items })
  } catch (e) {
    return backendErrorResponse(e, "sales-docs catalog")
  }
}
