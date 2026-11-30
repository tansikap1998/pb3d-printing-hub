import { NextRequest, NextResponse } from "next/server"
import { db, backendErrorResponse } from "@/lib/sheetsDb"
import { CHUNK_BYTES, MAX_PARTS, UPLOAD_ID } from "@/lib/fileUpload"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// POST /api/files/chunk?uploadId=…&index=… (raw bytes, ≤ 3 MB) — one piece of a customer's 3D file
export async function POST(req: NextRequest) {
  const uploadId = req.nextUrl.searchParams.get("uploadId") ?? ""
  const index = Number(req.nextUrl.searchParams.get("index"))
  if (!UPLOAD_ID.test(uploadId) || !Number.isInteger(index) || index < 0 || index >= MAX_PARTS)
    return NextResponse.json({ error: "Invalid chunk" }, { status: 400 })
  const bytes = Buffer.from(await req.arrayBuffer())
  if (bytes.length === 0 || bytes.length > CHUNK_BYTES) return NextResponse.json({ error: "Invalid chunk size" }, { status: 400 })
  try {
    await db.files.chunk(uploadId, index, bytes.toString("base64"))
    return NextResponse.json({ ok: true })
  } catch (e) {
    return backendErrorResponse(e, "file chunk")
  }
}
