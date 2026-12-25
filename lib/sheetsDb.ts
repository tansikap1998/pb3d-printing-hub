import { NextResponse } from "next/server"
import type { DocRow } from "./salesDocs"

// Server-only data access. Everything (orders, payment slips, Shopee products,
// cookie consent) lives in a Google Sheet behind a Google Apps Script web app
// (integrations/google-sheets/Code.gs). The browser never talks to it directly.
//
//   GOOGLE_SHEETS_WEBHOOK_URL + GOOGLE_SHEETS_WEBHOOK_SECRET → the real sheet
//   SHEETS_EMULATOR_FILE (dev/tests only)                    → local emulator
//   neither                                                  → SheetsNotConfigured (routes answer 503)

export class SheetsNotConfigured extends Error {
  constructor() { super("Google Sheets backend is not configured") }
}
export class SheetsError extends Error {}

export interface Order {
  id: string; created_at: string; updated_at: string; status: string
  customer_name: string; customer_phone: string; customer_email: string; customer_address: string
  file_name: string; technology: string; material: string; color: string
  quantity: number | null; infill: number | null; layer_height: number | null; notes: string
  volume_cm3: number | null; weight_g: number | null; print_time_min: number | null
  base_price: number | null; total_price: number | null
  tracking_number: string; slip_file_id: string
  estimate_price: number | null; price_items: string; shop_note: string; expected_date: string
  rush: boolean; addons: string; shipping_method: string; payment_method: string; shopee_ref: string
  file_warnings: string; model_files: string
}

export interface ProductRow {
  id: string; created_at: string; name: string; url: string; price: number | null
  image_url: string; description: string; active: boolean; sort_order: number | null
}

// The shop's Apps Script deployments, newest first: the one deployed by pb3dhub@gmail.com
// (e-mails go out from that address), then the earlier one. Each has its own secret; the
// website uses whichever one accepts GOOGLE_SHEETS_WEBHOOK_SECRET.
export const PB3DHUB_WEBHOOK_URL =
  "https://script.google.com/macros/s/AKfycbyCdnqsfXlSfWeDx5yYeN_TNrY_rYHKGPbxPYsvxqgaE9VSKGHIknB04PFDGVSTU5BMyw/exec"
export const DEFAULT_WEBHOOK_URL =
  "https://script.google.com/macros/s/AKfycbyX6z6-dQqbHJRO0vTOaZUPdTUOgKfkswFMCnI145kCLhleKSXOIJPvtdRJ3bqGZdjy/exec"
export const KNOWN_WEBHOOK_URLS = [PB3DHUB_WEBHOOK_URL, DEFAULT_WEBHOOK_URL]
let workingUrl: string | null = null // the deployment that last accepted the secret
export const currentWebhookUrl = () => workingUrl

const cfg = () => ({
  // The shop's deployed Apps Script web app. Not a secret (anyone can open it);
  // the WEBHOOK_SECRET is what protects it. Override with GOOGLE_SHEETS_WEBHOOK_URL.
  url: process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || DEFAULT_WEBHOOK_URL,
  // tolerate copy-paste slips in the Vercel dashboard: spaces, newlines, quotes
  secret: (process.env.GOOGLE_SHEETS_WEBHOOK_SECRET || "").trim().replace(/^["']|["']$/g, "").trim(),
  emulator: process.env.SHEETS_EMULATOR_FILE || "",
})

export function backendMode(): "apps-script" | "emulator" | null {
  const c = cfg()
  if (c.url && c.secret) return "apps-script"
  // never on Vercel: its disk is temporary, so emulator data would silently disappear
  if (c.emulator && !process.env.VERCEL) return "emulator"
  return null
}
export const isConfigured = () => backendMode() !== null

/** "2026-11-12T14:03:22+07:00" — readable in the sheet and still valid ISO 8601. */
export function nowBangkok(d: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(d)
  const g = (t: string) => p.find(x => x.type === t)?.value ?? "00"
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}:${g("second")}+07:00`
}

/** Call one action of the Apps Script backend. Throws on any failure. */
export async function rpc<T = any>(
  action: string,
  payload: Record<string, unknown> = {},
  { fetchImpl = fetch, timeoutMs = 15000 }: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<T> {
  const mode = backendMode()
  if (!mode) throw new SheetsNotConfigured()
  const c = cfg()
  const body = { ...payload, action, now: nowBangkok() }

  let data: any
  if (mode === "emulator") {
    const { emulatorPost } = await import("./sheetsEmulator")
    data = emulatorPost(c.emulator, "emulator-secret", { ...body, secret: "emulator-secret" })
  } else {
    // a URL set in Vercel first, then the known deployments; stay with the one that answers
    const urls = Array.from(new Set([workingUrl, process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim(), ...KNOWN_WEBHOOK_URLS].filter(Boolean))) as string[]
    for (const url of urls) {
      data = await post(url, { ...body, secret: c.secret }, fetchImpl, timeoutMs)
      if (data?.error === "unauthorized" && url !== urls[urls.length - 1]) continue
      if (data?.ok === true) workingUrl = url
      break
    }
  }
  if (!data || data.ok !== true) throw new SheetsError(`Google Sheets error: ${data?.error ?? "invalid reply"}`)
  return data as T
}

async function post(url: string, body: Record<string, unknown>, fetchImpl: typeof fetch, timeoutMs: number): Promise<any> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      redirect: "follow", // Apps Script answers through a redirect to googleusercontent.com
      cache: "no-store",
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) throw new SheetsError(`Google Sheets HTTP ${res.status}`)
    return data
  } catch (e) {
    if (e instanceof SheetsError) throw e
    throw new SheetsError((e as Error)?.name === "AbortError" ? "Google Sheets timeout" : `Google Sheets unreachable: ${e}`)
  } finally {
    clearTimeout(timer)
  }
}

export const db = {
  orders: {
    create: (order: Partial<Order> & { id: string }) => rpc<{ order: Order }>("orders.create", { order }).then(r => r.order),
    get: (id: string) => rpc<{ order: Order | null }>("orders.get", { id }).then(r => r.order),
    list: () => rpc<{ orders: Order[] }>("orders.list").then(r => r.orders),
    update: (id: string, patch: Partial<Order>, ifStatusIn?: string[]) =>
      rpc<{ order: Order | null; conflict?: boolean }>("orders.update", { id, patch, ifStatusIn }),
    submitSlip: (id: string, file: { base64: string; mimeType: string; ext: string }) =>
      rpc<{ order: Order | null; conflict?: boolean }>("orders.submitSlip", { id, ...file }, { timeoutMs: 30000 }),
    slip: (orderId: string) =>
      rpc<{ slip: { mimeType: string; name: string; base64: string } | null }>("slips.get", { orderId }, { timeoutMs: 30000 }).then(r => r.slip),
    import: (orders: Partial<Order>[]) => rpc<{ rows: number[] }>("orders.import", { orders }, { timeoutMs: 60000 }),
  },
  products: {
    list: (activeOnly = false) => rpc<{ products: ProductRow[] }>("products.list", { activeOnly }).then(r => r.products),
    create: (product: ProductRow) => rpc<{ product: ProductRow }>("products.create", { product }).then(r => r.product),
    update: (id: string, patch: Partial<ProductRow>) =>
      rpc<{ product: ProductRow | null }>("products.update", { id, patch }).then(r => r.product),
    delete: (id: string) => rpc<{ deleted: boolean }>("products.delete", { id }).then(r => r.deleted),
  },
  admins: {
    verify: (email: string, password: string) =>
      rpc<{ admin: { email: string; name: string } | null; locked?: boolean }>("admins.verify", { email, password }),
  },
  settings: {
    get: (key: string) => rpc<{ value: string | null }>("settings.get", { key }).then(r => r.value),
    set: (key: string, value: string) => rpc("settings.set", { key, value }),
  },
  market: {
    list: () => rpc<{ rows: any[] }>("market.list").then(r => r.rows),
    seed: (rows: any[]) => rpc<{ seeded: number }>("market.seed", { rows }).then(r => r.seeded),
    append: (rows: any[]) => rpc<{ added: number }>("market.append", { rows }).then(r => r.added),
  },
  catalog: {
    save: (product: Record<string, unknown>) => rpc<{ updated: boolean }>("catalog.save", { product }).then(r => r.updated),
  },
  requests: {
    create: (request: Record<string, unknown>, photos: { base64: string; mimeType: string; ext: string }[]) =>
      rpc<{ request: Record<string, unknown> }>("requests.create", { request, photos }, { timeoutMs: 60000 }).then(r => r.request),
  },
  files: {
    chunk: (uploadId: string, index: number, base64: string) => rpc("files.chunk", { uploadId, index, base64 }, { timeoutMs: 60000 }),
    finish: (uploadId: string, total: number, name: string) =>
      rpc<{ fileId: string }>("files.finish", { uploadId, total, name }, { timeoutMs: 60000 }).then(r => r.fileId),
  },
  mail: {
    send: (m: { to: string; subject: string; html: string; replyTo?: string; attachmentIds?: string[] }) =>
      rpc<{ sent: boolean; attached?: string[] }>("mail.send", m, { timeoutMs: 45000 }),
  },
  docs: {
    list: () => rpc<{ docs: DocRow[] }>("docs.list").then(r => r.docs),
    create: (prefix: string, doc: Partial<DocRow>) => rpc<{ doc: DocRow }>("docs.create", { prefix, doc }).then(r => r.doc),
    update: (id: string, patch: Partial<DocRow>) => rpc<{ doc: DocRow | null }>("docs.update", { id, patch }).then(r => r.doc),
    import: (docs: Partial<DocRow>[]) => rpc<{ added: number }>("docs.import", { docs }, { timeoutMs: 60000 }).then(r => r.added),
  },
  consent: {
    add: (entry: { necessary: boolean; analytics: boolean; marketing: boolean; user_agent: string }) =>
      rpc("consent.add", { entry: { ...entry, created_at: nowBangkok() } }),
  },
}

/** Standard JSON error for a backend failure (503 when not set up, 502 when the sheet failed). */
export function backendErrorResponse(e: unknown, label: string) {
  if (e instanceof SheetsNotConfigured)
    return NextResponse.json({ error: "ยังไม่ได้ตั้งค่า Google Sheets (GOOGLE_SHEETS_WEBHOOK_SECRET)" }, { status: 503 })
  console.error(label, e)
  return NextResponse.json({ error: "ระบบหลังบ้าน (Google Sheets) ไม่ตอบสนอง กรุณาลองใหม่" }, { status: 502 })
}
