import { db, type Order } from "./sheetsDb"
import { getQuoteConfig } from "./quoteConfigServer"
import { shopEmailList } from "./quoteConfig"
import { type OrderStatus } from "./orderInput"
import { statusLabel, itemLabel, displayDate } from "./i18nText"

// E-mail notifications, sent by the Apps Script backend from the Google account
// that owns the sheet (MailApp). A failed e-mail never fails the request.

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!))
const baht = (n: unknown) => `${Number(n) < 0 ? "−" : ""}฿${Math.abs(Number(n || 0)).toLocaleString("en-US", { maximumFractionDigits: 2 })}`
export const orderNo = (id: string) => id.split("-")[0].toUpperCase()

export async function sendMail(to: string | undefined | null, subject: string, html: string, attachmentIds?: string[]) {
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false
  try { await db.mail.send({ to, subject, html, ...(attachmentIds?.length ? { attachmentIds } : {}) }); return true }
  catch (e) { console.error("mail failed:", subject, e); return false }
}

function layout(title: string, body: string, link?: { href: string; label: string }) {
  return `<div style="font-family:-apple-system,'Segoe UI',Tahoma,sans-serif;max-width:560px;margin:auto;color:#111">
  <p style="font-size:20px;font-weight:700;margin:0 0 4px">PB3D HUB</p>
  <h2 style="font-size:18px;margin:16px 0 8px">${esc(title)}</h2>
  ${body}
  ${link ? `<p style="margin:24px 0"><a href="${esc(link.href)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;display:inline-block">${esc(link.label)}</a></p>` : ""}
  <p style="color:#888;font-size:12px;margin-top:24px">อีเมลนี้ส่งอัตโนมัติจาก PB3D Hub · เพิ่มอีเมลนี้ในรายชื่อติดต่อ เพื่อไม่ให้อีเมลแจ้งสถานะครั้งต่อไปตกไปอยู่ในสแปม</p></div>`
}

function itemsTable(o: Partial<Order>) {
  let items: { label: string; amount: number }[] = []
  try { items = JSON.parse(o.price_items || "[]") } catch {}
  const rows = items.map(i => `<tr><td style="padding:4px 0">${esc(i.label)}</td><td style="text-align:right">${baht(i.amount)}</td></tr>`).join("")
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
    <tr><td style="padding:8px 0;border-top:1px solid #ddd;font-weight:700">ยอดรวม</td><td style="text-align:right;border-top:1px solid #ddd;font-weight:700">${baht(o.total_price)}</td></tr></table>`
}

/** Customer e-mails carry both languages: Thai first, then English. */
function layoutBilingual(th: { title: string; body: string }, en: { title: string; body: string }, shared: string, link?: { href: string; label: string }) {
  return `<div style="font-family:-apple-system,'Segoe UI',Tahoma,sans-serif;max-width:560px;margin:auto;color:#111">
  <p style="font-size:20px;font-weight:700;margin:0 0 4px">PB3D HUB</p>
  <h2 style="font-size:18px;margin:16px 0 8px">${esc(th.title)}</h2>
  ${th.body}
  <div style="border-top:1px solid #e5e5e5;margin:18px 0 0;padding-top:4px" lang="en">
  <h2 style="font-size:16px;margin:12px 0 8px;color:#333">${esc(en.title)}</h2>
  <div style="color:#333">${en.body}</div></div>
  ${shared}
  ${link ? `<p style="margin:24px 0"><a href="${esc(link.href)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;display:inline-block">${esc(link.label)}</a></p>` : ""}
  <p style="color:#888;font-size:12px;margin-top:24px">อีเมลนี้ส่งอัตโนมัติจาก PB3D Hub · เพิ่มอีเมลนี้ในรายชื่อติดต่อ เพื่อไม่ให้อีเมลแจ้งสถานะครั้งต่อไปตกไปอยู่ในสแปม<br>
  This e-mail was sent automatically by PB3D Hub. Add this address to your contacts so the next status e-mail does not land in spam.</p></div>`
}

function itemsTableBilingual(o: Partial<Order>) {
  let items: { key?: string; label: string; amount: number }[] = []
  try { items = JSON.parse(o.price_items || "[]") } catch {}
  const rows = items.map(i => {
    const en = itemLabel(i, "EN")
    return `<tr><td style="padding:4px 0">${esc(i.label)}${en !== i.label ? `<br><span style="color:#777;font-size:12px">${esc(en)}</span>` : ""}</td><td style="text-align:right;vertical-align:top">${baht(i.amount)}</td></tr>`
  }).join("")
  return `<table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:14px">${rows}
    <tr><td style="padding:8px 0;border-top:1px solid #ddd;font-weight:700">ยอดรวม / Total</td><td style="text-align:right;border-top:1px solid #ddd;font-weight:700">${baht(o.total_price)}</td></tr></table>`
}

/** Customer: the order's status changed (or it was just placed). Sent in Thai and English. */
export async function notifyCustomer(o: Order, origin: string, kind: "status" | "payment" | "message" = "status") {
  const status = o.status as OrderStatus
  const no = orderNo(o.id)
  const href = `${origin}/checkout/${o.id}`
  const stTh = statusLabel(status, "TH"), stEn = statusLabel(status, "EN")
  const th: string[] = [`<p>สถานะคำสั่งซื้อ <b>#${no}</b>: <b>${esc(stTh)}</b></p>`]
  const en: string[] = [`<p>Order <b>#${no}</b> status: <b>${esc(stEn)}</b></p>`]
  if (kind === "payment") {
    th.push(`<p><b>ร้านยังไม่ได้รับการชำระเงินสำหรับคำสั่งซื้อนี้</b> กรุณาชำระและแนบสลิป (หรือแจ้งเลขคำสั่งซื้อ Shopee) ที่ลิงก์ด้านล่าง ร้านจะเริ่มพิมพ์เมื่อได้รับเงินแล้ว</p>`)
    en.push(`<p><b>The shop has not received payment for this order yet.</b> Please pay and attach your slip (or enter your Shopee order number) at the link below. Printing starts once the payment is in.</p>`)
  }
  if (status === "reviewing") {
    th.push(`<p>ร้านได้รับไฟล์แล้ว จะตรวจไฟล์และยืนยันราคาให้เร็วที่สุด ราคาประมาณการ ${baht(o.total_price)}</p>`)
    en.push(`<p>The shop has your file and will check it and confirm the price as soon as possible. Estimated price ${baht(o.total_price)}.</p>`)
  }
  if (status === "pending") {
    th.push(`<p>ร้านยืนยันราคาแล้ว กรุณาชำระเงินผ่าน PromptPay/โอน หรือสั่งผ่าน Shopee ได้ที่ลิงก์ด้านล่าง</p>`)
    en.push(`<p>The shop has confirmed the price. Please pay by PromptPay / bank transfer, or order via Shopee, at the link below.</p>`)
  }
  if (status === "shipped" && o.tracking_number) {
    th.push(`<p>เลขพัสดุ: <b>${esc(o.tracking_number)}</b></p>`)
    en.push(`<p>Tracking number: <b>${esc(o.tracking_number)}</b></p>`)
  }
  if (o.expected_date && !["delivered", "cancelled"].includes(status)) {
    th.push(`<p>คาดว่าจะได้รับ: ${esc(displayDate(o.expected_date, "TH"))}</p>`)
    en.push(`<p>Expected: ${esc(displayDate(o.expected_date, "EN"))}</p>`)
  }
  const shared = [
    status === "pending" ? itemsTableBilingual(o) : "",
    o.shop_note ? `<p style="background:#f5f5f5;padding:10px;border-radius:8px;margin-top:14px">ข้อความจากร้าน / Message from the shop:<br>${esc(o.shop_note)}</p>` : "",
  ].join("")
  const titleTh = kind === "payment" ? "แจ้งชำระเงิน" : kind === "message" ? "ข้อความจากร้าน" : stTh
  const titleEn = kind === "payment" ? "Payment reminder" : kind === "message" ? "Message from the shop" : stEn
  const amount = kind === "payment" ? ` ยอด ${baht(o.total_price)}` : ""
  const subject = `[PB3D] #${no} ${titleTh}${amount} / ${titleEn}`
  return sendMail(o.customer_email, subject,
    layoutBilingual({ title: titleTh, body: th.join("") }, { title: titleEn, body: en.join("") }, shared,
      { href, label: status === "pending" ? "ชำระเงิน / Pay now" : "ดูสถานะคำสั่งซื้อ / View order" }))
}

/** Customer: their no-file quote request arrived. */
export function requestReceivedMail(name: string, no: string, summaryHtml: string) {
  return {
    subject: `[PB3D] ได้รับคำขอใบเสนอราคา #${no} / Quote request received`,
    html: layoutBilingual(
      { title: "ได้รับคำขอใบเสนอราคาแล้ว", body: `<p>สวัสดีคุณ ${esc(name)}</p><p>ร้านได้รับรายละเอียดงานแล้ว จะติดต่อกลับพร้อมใบเสนอราคาเร็ว ๆ นี้</p>` },
      { title: "Quote request received", body: `<p>Hi ${esc(name)},</p><p>The shop has your request and will get back to you with a quote soon.</p>` },
      `<div style="margin-top:14px;padding:10px;border:1px solid #eee;border-radius:8px">${summaryHtml}</div>`),
  }
}

/** Shop: something needs attention (new order, payment, no-file request). One e-mail per shop address. */
export async function notifyShop(subject: string, bodyHtml: string, link?: { href: string; label: string }, attachmentIds?: string[]) {
  const { cfg } = await getQuoteConfig()
  const html = layout(subject, bodyHtml, link)
  const sent = await Promise.all(shopEmailList(cfg.contact.shopEmail).map(to => sendMail(to, `[PB3D ร้าน] ${subject}`, html, attachmentIds)))
  return sent.some(Boolean)
}

/** Drive file ids from an order's "name: link" lines (customers' 3D files). */
export function orderFileIds(o: Partial<Order>): string[] {
  return String(o.model_files || "").split("\n").map(l => l.match(/\/file\/d\/([\w-]+)\//)?.[1]).filter((x): x is string => !!x)
}

export function orderSummaryHtml(o: Partial<Order>) {
  return `<p><b>${esc(o.customer_name)}</b> · ${esc(o.customer_phone)}${o.customer_email ? ` · ${esc(o.customer_email)}` : ""}</p>
  <p>${o.technology === "SHOP" ? `${esc(o.material)}: ${esc(o.file_name)}` : `${esc(o.file_name)} · ${esc(o.material)} · ${esc(o.color)} · ${esc(o.quantity)} ชิ้น · infill ${esc(o.infill)}%`}</p>
  ${o.addons ? `<p>บริการเสริม: ${esc(o.addons)}${String(o.rush) === "true" || o.rush === true ? " · งานด่วน" : ""}</p>` : ""}
  ${o.file_warnings ? `<p style="color:#b45309">คำเตือนไฟล์: ${esc(o.file_warnings)}</p>` : ""}
  ${o.model_files ? `<p><b>ไฟล์งาน</b> (แนบมากับอีเมลนี้ ถ้าไม่เกิน 24 MB · หรือเปิดจาก Google Drive):<br>${String(o.model_files).split("\n")
    .map(l => { const m = l.match(/^(.*): (https:\S+)$/); return m ? `<a href="${esc(m[2])}">${esc(m[1])}</a>` : esc(l) }).join("<br>")}</p>` : ""}
  ${itemsTable(o)}`
}

export const requestOrigin = (req: { nextUrl: URL; headers: Headers }) =>
  process.env.PUBLIC_SITE_URL || req.nextUrl.origin
