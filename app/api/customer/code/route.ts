import { NextRequest, NextResponse } from "next/server"
import { EMAIL_RE, normalizeEmail, issueCode } from "@/lib/customerAuth"
import { sendMail } from "@/lib/notify"
import { backendErrorResponse } from "@/lib/sheetsDb"

export const dynamic = "force-dynamic"

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!))

// POST { email } → a 6-digit sign-in code is e-mailed to that address
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const email = normalizeEmail(b?.email)
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "อีเมลไม่ถูกต้อง", errorEn: "Invalid e-mail" }, { status: 400 })
  try {
    const code = await issueCode(email)
    if (!code) return NextResponse.json({ error: "เพิ่งส่งรหัสไปแล้ว รอ 1 นาทีแล้วลองใหม่", errorEn: "A code was just sent; wait a minute and try again" }, { status: 429 })
    const sent = await sendMail(email, `รหัสเข้าสู่ระบบ PB3D: ${code} / Your PB3D sign-in code`,
      `<div style="font-family:sans-serif;font-size:15px;line-height:1.6">
<p>รหัสเข้าสู่ระบบ PB3D Hub ของคุณคือ</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0">${esc(code)}</p>
<p>ใช้ได้ภายใน 10 นาที ถ้าคุณไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร</p>
<hr style="border:none;border-top:1px solid #ddd;margin:16px 0">
<p>Your PB3D Hub sign-in code is <b>${esc(code)}</b>. It works for 10 minutes. If you did not ask for it, you can ignore this e-mail.</p></div>`)
    if (!sent) return NextResponse.json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่", errorEn: "Could not send the e-mail, please try again" }, { status: 502 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return backendErrorResponse(e, "customer code")
  }
}
