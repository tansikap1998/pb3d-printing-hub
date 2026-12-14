import { unzipSync, strFromU8 } from "three/examples/jsm/libs/fflate.module.js"

// Minimal .xlsx reader for Shopee Seller Centre exports: every worksheet as rows of cell text.
// (No formulas, styles or dates — those files hold plain text and numbers.)

const unescape = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
const texts = (xml: string) => Array.from(xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)).map(m => unescape(m[1])).join("")
const colIndex = (ref: string) => {
  const letters = (ref.match(/^[A-Z]+/) || ["A"])[0]
  let n = 0
  for (const ch of letters.split("")) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export function readXlsxRows(data: ArrayBuffer | Uint8Array): string[][][] {
  const zip = unzipSync(data instanceof Uint8Array ? data : new Uint8Array(data))
  const shared = zip["xl/sharedStrings.xml"]
    ? Array.from(strFromU8(zip["xl/sharedStrings.xml"]).matchAll(/<si>([\s\S]*?)<\/si>/g)).map(m => texts(m[1]))
    : []
  const sheetNames = Object.keys(zip).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")))
  return sheetNames.map(name => {
    const xml = strFromU8(zip[name])
    const rows: string[][] = []
    for (const r of Array.from(xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g))) {
      const row: string[] = []
      for (const c of Array.from((r[1] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g))) {
        const attrs = c[1], body = c[2] || ""
        const ref = (attrs.match(/\br="([A-Z]+)\d+"/) || [])[1]
        const t = (attrs.match(/\bt="(\w+)"/) || [])[1]
        const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1]
        let text = ""
        if (t === "s") text = shared[Number(v)] ?? ""
        else if (t === "inlineStr") text = texts(body)
        else if (v !== undefined) text = unescape(v)
        row[ref ? colIndex(ref) : row.length] = text
      }
      rows.push(Array.from(row, x => x ?? ""))
    }
    return rows
  })
}

/** Rows of a .csv file (quoted fields, commas, CRLF). */
export function readCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = "", q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ",") { row.push(cell); cell = "" }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(cell); rows.push(row); row = []; cell = ""
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}
