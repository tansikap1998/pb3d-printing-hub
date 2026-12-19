import { test, expect } from "@playwright/test"
import { mkdtempSync, existsSync, readFileSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { emulatorPost } from "../../lib/sheetsEmulator"
import {
  bahtText, termsText, sanitizeDoc, sanitizeSettings, netTotal, toRow, fromRow, numberPrefix,
  importBackup, blankDoc, DEFAULT_SETTINGS, addDays, parseCatalogRows, mergeCatalog, catalogLabel, parsePastedCatalog, addNewCatalog,
} from "../../lib/salesDocs"
import { readXlsxRows, readCsvRows } from "../../lib/xlsxRows"

function sheet() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "pb3d-docs-")), "db.json")
  const call = (action: string, body: Record<string, unknown> = {}) =>
    emulatorPost(file, "s3cret", { secret: "s3cret", action, now: "2026-12-12T10:00:00+07:00", ...body })
  return { call }
}

test("baht text", () => {
  expect(bahtText(0)).toBe("ศูนย์บาทถ้วน")
  expect(bahtText(21)).toBe("ยี่สิบเอ็ดบาทถ้วน")
  expect(bahtText(101)).toBe("หนึ่งร้อยเอ็ดบาทถ้วน")
  expect(bahtText(9300)).toBe("เก้าพันสามร้อยบาทถ้วน")
  expect(bahtText(1234567.5)).toBe("หนึ่งล้านสองแสนสามหมื่นสี่พันห้าร้อยหกสิบเจ็ดบาทห้าสิบสตางค์")
})

test("optional terms are numbered after the notes and only when ticked", () => {
  const d = { type: "QT" as const, note: "1. มัดจำ\n2. ไม่คืนมัดจำ", opts: { rights: true, defect: false, ship: "free" as const } }
  expect(termsText(d)).toBe("1. มัดจำ\n2. ไม่คืนมัดจำ\n3. ไฟล์และสิทธิ์ในงานออกแบบโอนให้ผู้ว่าจ้างเมื่อชำระครบแล้วเท่านั้น\n4. จัดส่งฟรี ไม่มีค่าใช้จ่ายเพิ่ม")
  expect(termsText({ ...d, opts: { rights: false, defect: false, ship: "" } })).toBe("1. มัดจำ\n2. ไม่คืนมัดจำ")
  expect(termsText({ type: "RE", note: "ok", opts: { rights: true, defect: true, ship: "excl" } })).toBe("ok")
})

test("documents are cleaned before saving", () => {
  expect(sanitizeDoc({ type: "XX" }).ok).toBe(false)
  const r = sanitizeDoc({ type: "QT", status: "hacked", items: [{ d: "a", q: "2", p: "150.5" }, { d: "", p: 0 }], disc: -5, opts: { ship: "nope" } })
  expect(r.ok).toBe(true)
  if (!r.ok) return
  expect(r.doc.status).toBe("รอตอบรับ")
  expect(r.doc.items).toEqual([{ d: "a", q: 2, p: 150.5 }])
  expect(r.doc.disc).toBe(0)
  expect(r.doc.opts).toEqual({ rights: false, defect: false, ship: "" })
  expect(netTotal({ items: [{ d: "a", q: 2, p: 100 }], disc: 30 })).toBe(170)
  expect(sanitizeSettings({ qp: "Q-T!", rp: "" })).toMatchObject({ qp: "QT", rp: "RE" })
  expect(numberPrefix("QT", "2026-12-12", DEFAULT_SETTINGS)).toBe("QT2569-")
  expect(addDays("2026-12-12", 30)).toBe("2027-01-11")
})

test("sheet: running numbers per prefix, update keeps number and type, import skips existing", () => {
  const s = sheet()
  const qt = blankDoc("QT"); qt.date = "2026-12-12"; qt.cust.name = "แบรนด์ A"; qt.items = [{ d: "ปั้นโมเดล", q: 1, p: 8500 }]
  const { id: _a, ...row } = toRow(qt)
  const a = s.call("docs.create", { prefix: "QT2569-", doc: row })
  const b = s.call("docs.create", { prefix: "QT2569-", doc: row })
  const c = s.call("docs.create", { prefix: "RE2569-", doc: { ...row, type: "RE" } })
  expect([a.doc.id, b.doc.id, c.doc.id]).toEqual(["QT2569-0001", "QT2569-0002", "RE2569-0001"])
  expect(s.call("docs.create", { prefix: "x'; DROP", doc: row })).toMatchObject({ ok: false, error: "bad prefix" })

  const upd = s.call("docs.update", { id: "QT2569-0001", patch: { id: "QT2569-9999", type: "RE", status: "ตอบรับแล้ว" } }).doc
  expect(upd).toMatchObject({ id: "QT2569-0001", type: "QT", status: "ตอบรับแล้ว" })

  const back = fromRow(s.call("docs.list").docs.find((d: any) => d.id === "QT2569-0001"))
  expect(back).toMatchObject({ id: "QT2569-0001", type: "QT", cust: { name: "แบรนด์ A" }, items: [{ d: "ปั้นโมเดล", q: 1, p: 8500 }] })
  expect(netTotal(back)).toBe(8500)

  // import: the old backup's QT2569-0001 is skipped, QT2569-0005 is added, and numbering continues after it
  const { docs } = importBackup({ docs: [{ ...qt, no: "QT2569-0001" }, { ...qt, no: "QT2569-0005" }, { ...qt, no: "bad" }] })
  expect(docs.map(d => d.id)).toEqual(["QT2569-0001", "QT2569-0005"])
  expect(s.call("docs.import", { docs: docs.map(toRow) }).added).toBe(1)
  expect(s.call("docs.create", { prefix: "QT2569-", doc: row }).doc.id).toBe("QT2569-0006")
})

test("shopee export → product list (names only, then priced variations replace the placeholder)", () => {
  // header rows as in Seller Centre exports: internal keys, then Thai labels
  const basic = [["et_title_product_id", "et_title_product_name"], ["รหัสสินค้า", "ชื่อสินค้า"], ["", ""], ["1", "ที่วางเมาส์ SKÅDIS"], ["2", "พวงกุญแจ Squid Game"]]
  const a = parseCatalogRows(basic)
  expect(a).toEqual([{ n: "ที่วางเมาส์ SKÅDIS", v: "", p: 0 }, { n: "พวงกุญแจ Squid Game", v: "", p: 0 }])
  // as in the real sales-info export: the option's id column comes before its name column
  const sales = [["et_title_product_name", "et_title_variation_id", "et_title_variation_name", "et_title_variation_price"],
    ["ชื่อสินค้า", "รหัสตัวเลือกสินค้า", "ชื่อตัวเลือกสินค้า", "ราคา"],
    ["ที่วางเมาส์ SKÅDIS", "416479878708", "ขาว", "129"], ["", "416479878709", "ดำ", "139"]]
  const b = parseCatalogRows(sales)
  expect(b).toEqual([{ n: "ที่วางเมาส์ SKÅDIS", v: "ขาว", p: 129 }, { n: "ที่วางเมาส์ SKÅDIS", v: "ดำ", p: 139 }])
  const m = mergeCatalog(a, b)
  expect(m.map(catalogLabel)).toEqual(["พวงกุญแจ Squid Game", "ที่วางเมาส์ SKÅDIS (ขาว) — 129.00 ฿", "ที่วางเมาส์ SKÅDIS (ดำ) — 139.00 ฿"])
  // a names-only file later never wipes prices
  expect(mergeCatalog(m, a).find(i => i.v === "ขาว")?.p).toBe(129)
  expect(readCsvRows('ชื่อสินค้า,ราคา\n"กล่อง, ใหญ่",59\r\n')).toEqual([["ชื่อสินค้า", "ราคา"], ["กล่อง, ใหญ่", "59"]])
})

test("reads a real Shopee basic-info .xlsx export", () => {
  const file = "/tmp/shopee_basic.xlsx"
  test.skip(!existsSync(file), "fixture not on this machine")
  const sheets = readXlsxRows(readFileSync(file))
  const items = sheets.map(parseCatalogRows).find(x => x.length) || []
  expect(items.length).toBeGreaterThan(50)
  expect(items.every(i => i.n && !i.p)).toBe(true)
})

test("pasted items: prices, options, no duplicates", () => {
  const got = parsePastedCatalog("ขาตั้ง สกัวดิส ตัวเลือกสินค้า: 2,ดำ\n\nEpson 003 Box BK | 250\nค่าบริการซ่อม\t1,200\nCanon 790 BK Box")
  expect(got).toEqual([
    { n: "ขาตั้ง สกัวดิส", v: "2,ดำ", p: 0 }, { n: "Epson 003 Box BK", v: "", p: 250 },
    { n: "ค่าบริการซ่อม", v: "", p: 1200 }, { n: "Canon 790 BK Box", v: "", p: 0 },
  ])
  const r = addNewCatalog([{ n: "canon 790  BK Box", v: "", p: 300 }], got)
  expect(r.added.map(i => i.n)).toEqual(["ขาตั้ง สกัวดิส", "Epson 003 Box BK", "ค่าบริการซ่อม"])
  expect(r.skipped.map(i => i.n)).toEqual(["Canon 790 BK Box"])
  expect(r.items[0].p).toBe(300)
})
