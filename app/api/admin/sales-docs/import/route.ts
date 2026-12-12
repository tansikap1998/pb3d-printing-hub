import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { isOldScript, OLD_SCRIPT_NOTE } from "@/lib/salesDocsServer"
import { SETTINGS_KEY, importBackup, toRow } from "@/lib/salesDocs"

export const dynamic = "force-dynamic"

// POST { backup, withSettings } → adds documents whose number is new; optionally replaces the settings
export async function POST(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json().catch(() => null)
  const { settings, docs } = importBackup(body?.backup)
  if (!docs.length && !settings) return NextResponse.json({ error: "ไม่พบเอกสารในไฟล์" }, { status: 400 })
  try {
    const added = docs.length ? await db.docs.import(docs.slice(0, 2000).map(toRow)) : 0
    if (settings && body?.withSettings) await db.settings.set(SETTINGS_KEY, JSON.stringify(settings))
    return NextResponse.json({ added, total: docs.length, settings: settings && body?.withSettings ? settings : null })
  } catch (e) {
    if (isOldScript(e)) return NextResponse.json({ error: OLD_SCRIPT_NOTE }, { status: 503 })
    return backendErrorResponse(e, "sales-docs import")
  }
}
