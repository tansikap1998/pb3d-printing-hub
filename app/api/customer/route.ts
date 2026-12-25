import { NextResponse } from "next/server"
import { customerEmail, CUSTOMER_COOKIE } from "@/lib/customerAuth"

export const dynamic = "force-dynamic"

// GET → { email } of the signed-in customer (null when signed out)
export async function GET() {
  return NextResponse.json({ email: customerEmail() }, { headers: { "Cache-Control": "no-store" } })
}
// DELETE → sign out
export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(CUSTOMER_COOKIE, "", { path: "/", maxAge: 0 })
  return res
}
