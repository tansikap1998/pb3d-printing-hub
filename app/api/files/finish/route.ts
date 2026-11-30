import { NextRequest, NextResponse } from "next/server"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { MAX_PARTS, MODEL_EXT, UPLOAD_ID } from "@/lib/fileUpload"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// POST /api/files/finish { uploadId, total, name } → { fileId } — joins the pieces into one private Drive file
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const uploadId = String(b?.uploadId ?? ""), total = Number(b?.total), name = String(b?.name ?? "").slice(0, 150)
  if (!UPLOAD_ID.test(uploadId) || !Number.isInteger(total) || total < 1 || total > MAX_PARTS)
    return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  if (!MODEL_EXT.test(name)) return NextResponse.json({ error: "รองรับไฟล์ STL, 3MF, STEP เท่านั้น" }, { status: 400 })
  try {
    const fileId = await db.files.finish(uploadId, total, name)
    return NextResponse.json({ fileId })
  } catch (e) {
    return backendErrorResponse(e, "file finish")
  }
}
