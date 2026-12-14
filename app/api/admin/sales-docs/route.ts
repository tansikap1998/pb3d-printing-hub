import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { db, SheetsNotConfigured, backendErrorResponse } from "@/lib/sheetsDb"
import { DEFAULT_SETTINGS, sanitizeDoc, toRow, fromRow, numberPrefix } from "@/lib/salesDocs"
import { isOldScript, OLD_SCRIPT_NOTE, readSettings, readCatalog } from "@/lib/salesDocsServer"

export const dynamic = "force-dynamic"

// GET → { docs, settings, notes }
export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const [settings, catalog] = await Promise.all([readSettings(), readCatalog()])
    try {
      const docs = (await db.docs.list()).map(fromRow)
      return NextResponse.json({ docs, settings, catalog, notes: [] })
    } catch (e) {
      if (isOldScript(e)) return NextResponse.json({ docs: [], settings, catalog, notes: [OLD_SCRIPT_NOTE], oldScript: true })
      throw e
    }
  } catch (e) {
    if (e instanceof SheetsNotConfigured)
      return NextResponse.json({ docs: [], settings: DEFAULT_SETTINGS, notes: ["ยังไม่ได้ตั้งค่า Google Sheets: บันทึกเอกสารไม่ได้"] })
    return backendErrorResponse(e, "sales-docs GET")
  }
}

// POST { doc } → a new document with the next running number
export async function POST(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json().catch(() => null)
  const v = sanitizeDoc(body?.doc)
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 })
  try {
    const settings = await readSettings()
    const { id: _ignored, ...row } = toRow(v.doc)
    const saved = await db.docs.create(numberPrefix(v.doc.type, v.doc.date, settings), row)
    return NextResponse.json({ doc: fromRow(saved) }, { status: 201 })
  } catch (e) {
    if (isOldScript(e)) return NextResponse.json({ error: OLD_SCRIPT_NOTE }, { status: 503 })
    return backendErrorResponse(e, "sales-docs POST")
  }
}
