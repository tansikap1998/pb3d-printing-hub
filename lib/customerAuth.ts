// Customer sign-in with a one-time code sent by e-mail. Needed for discount codes, so one
// e-mail address (one account) can use each code once. Server only.
import { createHash, createHmac, randomInt, timingSafeEqual } from "crypto"
import { cookies } from "next/headers"
import { AUTH_SECRET } from "./authSecret"
import { db } from "./sheetsDb"

export const CUSTOMER_COOKIE = "pb3d_customer"
const SESSION_DAYS = 30
const CODE_MINUTES = 10
const MAX_TRIES = 5
const RESEND_SECONDS = 60

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const normalizeEmail = (v: unknown) => String(v ?? "").trim().toLowerCase().slice(0, 200)

const hmac = (s: string) => createHmac("sha256", AUTH_SECRET).update(s).digest("base64url")
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Signed cookie value: base64url(JSON {e, exp}) + "." + HMAC. */
export function sessionValue(email: string, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ e: email, exp: now + SESSION_DAYS * 86400_000 })).toString("base64url")
  return `${body}.${hmac(`customer:${body}`)}`
}
export function readSession(value: string | undefined | null, now = Date.now()): string | null {
  if (!value) return null
  const [body, sig] = value.split(".")
  if (!body || !sig || !same(sig, hmac(`customer:${body}`))) return null
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString())
    return typeof s?.e === "string" && Number(s?.exp) > now && EMAIL_RE.test(s.e) ? s.e : null
  } catch { return null }
}
export const sessionCookie = (email: string) => ({
  name: CUSTOMER_COOKIE, value: sessionValue(email), httpOnly: true, sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86400,
})

/** E-mail of the signed-in customer, or null. */
export function customerEmail(): string | null {
  return readSession(cookies().get(CUSTOMER_COOKIE)?.value)
}

// The pending code lives in the Settings tab under a hash of the address (no address in the key).
const otpKey = (email: string) => `otp:${createHash("sha256").update(email).digest("hex").slice(0, 32)}`
const codeHash = (email: string, code: string) => hmac(`otp:${email}:${code}`)

/** Make a new code for this address. Returns the code, or null if one was sent less than a minute ago. */
export async function issueCode(email: string, now = Date.now()): Promise<string | null> {
  const key = otpKey(email)
  try {
    const prev = JSON.parse((await db.settings.get(key)) || "null")
    if (prev && now - Number(prev.sent) < RESEND_SECONDS * 1000) return null
  } catch { /* none yet */ }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
  await db.settings.set(key, JSON.stringify({ h: codeHash(email, code), exp: now + CODE_MINUTES * 60_000, tries: 0, sent: now }))
  return code
}

export type VerifyResult = "ok" | "wrong" | "expired" | "locked"
export async function verifyCode(email: string, code: string, now = Date.now()): Promise<VerifyResult> {
  const key = otpKey(email)
  let rec: any = null
  try { rec = JSON.parse((await db.settings.get(key)) || "null") } catch { /* none */ }
  if (!rec || !rec.h || Number(rec.exp) <= now) return "expired"
  if (Number(rec.tries) >= MAX_TRIES) return "locked"
  if (/^\d{6}$/.test(code) && same(rec.h, codeHash(email, code))) {
    await db.settings.set(key, JSON.stringify({ sent: rec.sent, used: now })) // one use only
    return "ok"
  }
  await db.settings.set(key, JSON.stringify({ ...rec, tries: Number(rec.tries) + 1 }))
  return Number(rec.tries) + 1 >= MAX_TRIES ? "locked" : "wrong"
}
