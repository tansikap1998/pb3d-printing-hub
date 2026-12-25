import { NextRequest, NextResponse } from "next/server"
import { EMAIL_RE, normalizeEmail, verifyCode, sessionCookie } from "@/lib/customerAuth"
import { backendErrorResponse } from "@/lib/sheetsDb"

export const dynamic = "force-dynamic"

// POST { email, code } → signed in (cookie) when the code is right
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const email = normalizeEmail(b?.email), code = String(b?.code ?? "").trim()
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "อีเมลไม่ถูกต้อง", errorEn: "Invalid e-mail" }, { status: 400 })
  try {
    const r = await verifyCode(email, code)
    if (r !== "ok") {
      const msg = {
        wrong: ["รหัสไม่ถูกต้อง", "Wrong code"],
        expired: ["รหัสหมดอายุ กรุณาขอรหัสใหม่", "The code has expired; ask for a new one"],
        locked: ["ใส่รหัสผิดหลายครั้ง กรุณาขอรหัสใหม่", "Too many wrong tries; ask for a new code"],
      }[r]
      return NextResponse.json({ error: msg[0], errorEn: msg[1] }, { status: 401 })
    }
    const res = NextResponse.json({ ok: true, email })
    res.cookies.set(sessionCookie(email))
    return res
  } catch (e) {
    return backendErrorResponse(e, "customer verify")
  }
}
