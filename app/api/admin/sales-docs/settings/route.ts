import { NextRequest, NextResponse } from "next/server"
import { isAdminRequest } from "@/lib/adminSession"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { SETTINGS_KEY, sanitizeSettings } from "@/lib/salesDocs"

export const dynamic = "force-dynamic"

// PUT { settings } → saved in the Settings tab (key "salesDocs")
export async function PUT(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const body = await req.json().catch(() => null)
  const settings = sanitizeSettings(body?.settings)
  try {
    await db.settings.set(SETTINGS_KEY, JSON.stringify(settings))
    return NextResponse.json({ settings })
  } catch (e) {
    return backendErrorResponse(e, "sales-docs settings")
  }
}
