// Customers' 3D files go to the shop's private Google Drive folder through the Apps
// Script backend. Vercel accepts at most 4.5 MB per request, so files travel in
// 3 MB pieces (a multiple of 3 bytes, so the base64 of each piece joins cleanly).

export const CHUNK_BYTES = 3 * 1024 * 1024
export const MAX_PARTS = 14
export const MAX_FILE_BYTES = CHUNK_BYTES * MAX_PARTS // ≈ 42 MB
export const MODEL_EXT = /\.(stl|3mf|step|stp|obj)$/i
export const UPLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const DRIVE_ID = /^[\w-]{10,100}$/

export const driveUrl = (id: string) => `https://drive.google.com/file/d/${id}/view`

/** Upload one file in pieces; calls onProgress(0..1). Returns the Drive file id. */
export async function uploadModelFile(file: File, onProgress?: (p: number) => void): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`ไฟล์ใหญ่เกิน ${Math.floor(MAX_FILE_BYTES / 1024 / 1024)} MB`)
  const uploadId = crypto.randomUUID()
  const total = Math.max(1, Math.ceil(file.size / CHUNK_BYTES))
  for (let i = 0; i < total; i++) {
    const part = file.slice(i * CHUNK_BYTES, Math.min(file.size, (i + 1) * CHUNK_BYTES))
    let tries = 0
    for (;;) {
      const r = await fetch(`/api/files/chunk?uploadId=${uploadId}&index=${i}`, {
        method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: part,
      }).catch(() => null)
      if (r?.ok) break
      if (++tries >= 3) throw new Error("ส่งไฟล์ไม่สำเร็จ")
      await new Promise(res => setTimeout(res, 800 * tries))
    }
    onProgress?.((i + 1) / (total + 1))
  }
  const r = await fetch("/api/files/finish", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadId, total, name: file.name }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.fileId) throw new Error(d.error || "ส่งไฟล์ไม่สำเร็จ")
  onProgress?.(1)
  return d.fileId
}
