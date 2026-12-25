import { NextResponse } from "next/server"
import { backendMode, rpc, currentWebhookUrl, PB3DHUB_WEBHOOK_URL } from "@/lib/sheetsDb"

export const dynamic = "force-dynamic"

// GET /api/health → is the Google Sheets backend reachable, and with which settings?
// Shows only non-secret facts: which URL is used and how long the secret is,
// never the secret itself.
export async function GET() {
  const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL
  const rawSecret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET ?? ""
  const usedSecret = rawSecret.trim().replace(/^["']|["']$/g, "").trim()

  let ping: { ok: boolean; error?: string }
  try {
    await rpc("ping", {}, { timeoutMs: 10000 })
    ping = { ok: true }
  } catch (e) {
    ping = { ok: false, error: String((e as Error)?.message ?? e).slice(0, 200) }
  }

  const url = currentWebhookUrl() ?? envUrl ?? ""
  const deploymentId = url.match(/\/macros\/s\/([^/]+)\/exec/)?.[1] ?? ""
  // Is the deployed Code.gs recent?
  let script: "latest" | "old: paste the new Code.gs and Deploy → New version" | "unknown" = "unknown"
  if (ping.ok) {
    // files.finish (newest action) with a bad id is refused before touching anything
    try { await rpc("files.finish", { uploadId: "x", total: 0 }, { timeoutMs: 10000 }) }
    catch (e) {
      const m = String((e as Error)?.message)
      if (/bad upload/.test(m)) script = "latest"
      else if (/unknown action/.test(m)) script = "old: paste the new Code.gs and Deploy → New version"
    }
  }

  return NextResponse.json({
    backend: backendMode(),
    webhookUrl: {
      source: envUrl !== undefined ? "GOOGLE_SHEETS_WEBHOOK_URL (Vercel), then the known deployments" : "known deployments in code",
      deployment: deploymentId ? `${deploymentId.slice(0, 10)}…${deploymentId.slice(-6)}` : "(none accepted the secret)",
      sender: url === PB3DHUB_WEBHOOK_URL ? "pb3dhub@gmail.com" : url ? "earlier account" : "unknown",
    },
    secret: {
      set: usedSecret.length > 0,
      length: usedSecret.length,
      trimmedFromLength: rawSecret.length !== usedSecret.length ? rawSecret.length : undefined,
      looksLikeUrl: /^https?:\/\//.test(usedSecret) || undefined, // the URL was pasted in the secret field
    },
    adminPasswordSet: !!process.env.ADMIN_PASSWORD,
    ping,
    script,
  }, { headers: { "Cache-Control": "no-store" } })
}
