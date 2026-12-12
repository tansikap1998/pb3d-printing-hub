import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { isOldScript, OLD_SCRIPT_NOTE } from "@/lib/salesDocsServer"
import { sanitizeDoc, toRow, fromRow } from "@/lib/salesDocs"

export const dynamic = "force-dynamic"

// PUT { doc } → save changes. The number and the type never change.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!/^[A-Za-z0-9]{1,6}\d{4}-\d{4}$/.test(params.id)) return NextResponse.json({ error: "เลขที่เอกสารไม่ถูกต้อง" }, { status: 400 })
  const body = await req.json().catch(() => null)
  const v = sanitizeDoc(body?.doc)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  try {
    const { id: _i, type: _t, ...patch } = toRow(v.doc)
    const saved = await db.docs.update(params.id, patch)
    if (!saved) return NextResponse.json({ error: "ไม่พบเอกสาร" }, { status: 404 })
    return NextResponse.json({ doc: fromRow(saved) })
  } catch (e) {
    if (isOldScript(e)) return NextResponse.json({ error: OLD_SCRIPT_NOTE }, { status: 503 })
    return backendErrorResponse(e, "sales-docs PUT")
  }
}
