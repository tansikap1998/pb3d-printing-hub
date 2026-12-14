import { db } from "./sheetsDb"
import { SETTINGS_KEY, DEFAULT_SETTINGS, sanitizeSettings, type SalesDocSettings, CATALOG_KEY, sanitizeCatalog, type CatalogItem } from "./salesDocs"

// Older Code.gs deployments don't know the docs.* actions yet
export const isOldScript = (e: unknown) => /unknown action/.test(String((e as Error)?.message ?? ""))
export const OLD_SCRIPT_NOTE = "Apps Script ยังเป็นเวอร์ชันเก่า: วาง Code.gs ใหม่แล้ว Deploy → New version เพื่อใช้เอกสารขาย"

export async function readSettings(): Promise<SalesDocSettings> {
  const raw = await db.settings.get(SETTINGS_KEY)
  if (!raw) return DEFAULT_SETTINGS
  try { return sanitizeSettings(JSON.parse(raw)) } catch { return DEFAULT_SETTINGS }
}

export async function readCatalog(): Promise<CatalogItem[]> {
  const raw = await db.settings.get(CATALOG_KEY)
  if (!raw) return []
  try { return sanitizeCatalog(JSON.parse(raw)) } catch { return [] }
}
