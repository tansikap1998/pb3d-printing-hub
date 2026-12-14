import { db } from "./sheetsDb"
import { SETTINGS_KEY, DEFAULT_SETTINGS, sanitizeSettings, type SalesDocSettings, CATALOG_MAX_CHUNKS, catalogKey, sanitizeCatalog, splitChunks, type CatalogItem } from "./salesDocs"

// Older Code.gs deployments don't know the docs.* actions yet
export const isOldScript = (e: unknown) => /unknown action/.test(String((e as Error)?.message ?? ""))
export const OLD_SCRIPT_NOTE = "Apps Script ยังเป็นเวอร์ชันเก่า: วาง Code.gs ใหม่แล้ว Deploy → New version เพื่อใช้เอกสารขาย"

export async function readSettings(): Promise<SalesDocSettings> {
  const raw = await db.settings.get(SETTINGS_KEY)
  if (!raw) return DEFAULT_SETTINGS
  try { return sanitizeSettings(JSON.parse(raw)) } catch { return DEFAULT_SETTINGS }
}

export async function readCatalog(): Promise<CatalogItem[]> {
  let json = ""
  for (let i = 0; i < CATALOG_MAX_CHUNKS; i++) {
    const part = await db.settings.get(catalogKey(i))
    if (!part) break
    json += part
  }
  if (!json) return []
  try { return sanitizeCatalog(JSON.parse(json)) } catch { return [] }
}

/** Writes the list over as many Settings keys as it needs and empties the ones left over. */
export async function writeCatalog(items: CatalogItem[]): Promise<void> {
  const chunks = splitChunks(JSON.stringify(items))
  if (chunks.length > CATALOG_MAX_CHUNKS) throw new Error("catalog too long")
  for (let i = 0; i < CATALOG_MAX_CHUNKS; i++) {
    const v = chunks[i] ?? ""
    if (v || i < chunks.length || (await db.settings.get(catalogKey(i)))) await db.settings.set(catalogKey(i), v)
    if (!v && i >= chunks.length) break
  }
}
