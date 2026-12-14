import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { backendErrorResponse } from "@/lib/sheetsDb"
import { CATALOG_CHUNK_CHARS, CATALOG_MAX_CHUNKS, sanitizeCatalog } from "@/lib/salesDocs"
import { writeCatalog } from "@/lib/salesDocsServer"

export const dynamic = "force-dynamic"

// PUT { items } → the whole product list for picking document items (Settings → keys "salesDocsCatalog…")
export async function PUT(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json().catch(() => null)
  const items = sanitizeCatalog(body?.items)
  if (JSON.stringify(items).length > CATALOG_CHUNK_CHARS * CATALOG_MAX_CHUNKS)
    return NextResponse.json({ error: `รายการสินค้ายาวเกินไป (${items.length} รายการ) ลองลบรายการที่ไม่ใช้ออก` }, { status: 413 })
  try {
    await writeCatalog(items)
    return NextResponse.json({ items })
  } catch (e) {
    return backendErrorResponse(e, "sales-docs catalog")
  }
}
