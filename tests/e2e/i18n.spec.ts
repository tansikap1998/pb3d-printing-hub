import { test, expect, Page } from "@playwright/test"
import { boxStl, isolateNetwork, resetDb, createOrder, sentMail } from "../helpers"

// Thai text that may legitimately appear in English mode: the shop's bank and account
// name (from settings) and data typed by a customer.
const ALLOWED = [/กรุงศรีอยุธยา/g, /รัชณีย์กร บุญหล้า/g, /ลูกค้า ทดสอบ/g, /฿/g, /^ไทย$/gm, /^ภาษาไทย$/gm] // ฿ sits in the Thai block; "ไทย" is the switch back

async function thaiLeft(page: Page) {
  const text = await page.evaluate(() => document.body.innerText)
  const rest = ALLOWED.reduce((t, re) => t.replace(re, ""), text)
  return Array.from(new Set(rest.split("\n").filter(l => /[\u0E00-\u0E7F]/.test(l)).map(l => l.trim())))
}
const english = async (page: Page) => expect(await thaiLeft(page)).toEqual([])

test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

test("the language switch is remembered across pages", async ({ page }) => {
  await page.goto("/track")
  await expect(page.getByRole("heading", { name: "เช็กสถานะงาน" })).toBeVisible()
  await page.getByTestId("lang-toggle").click()
  await expect(page.getByRole("heading", { name: "Track your order" })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en")
  await page.goto("/no-file")
  await expect(page.getByRole("heading", { name: "No 3D file?" })).toBeVisible()
  await english(page)
  await page.getByTestId("lang-toggle").click()
  await expect(page.getByRole("heading", { name: "ไม่มีไฟล์ 3D?" })).toBeVisible()
  await page.goto("/track")
  await expect(page.getByRole("heading", { name: "เช็กสถานะงาน" })).toBeVisible()
})

test.describe("English mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("pb3d_lang", "EN"))
  })

  test("simple pages have no Thai left", async ({ page }) => {
    for (const path of ["/", "/track", "/no-file", "/privacy", "/admin/login"]) {
      await page.goto(path)
      await page.waitForTimeout(400)
      expect({ path, thai: await thaiLeft(page) }).toEqual({ path, thai: [] })
    }
  })

  test("upload → quote → status page, all in English", async ({ page }) => {
    await page.goto("/upload")
    await page.locator('input[type="file"]').setInputFiles({ name: "cube60.stl", mimeType: "model/stl", buffer: boxStl(60, 60, 60) })
    await expect(page.getByText("60×60×60 mm · 216.0 cm³")).toBeVisible()
    await page.getByTestId("addon-rush").check()
    await expect(page.getByTestId("live-items")).toContainText("Rush")
    await expect(page.getByTestId("expected-date")).toContainText("Expected")
    await english(page)

    await page.getByRole("button", { name: /Next/ }).click()
    await expect(page.getByRole("heading", { name: "Delivery & confirm" })).toBeVisible()
    await english(page)
    await page.getByRole("button", { name: /Place order/ }).click()

    await expect(page).toHaveURL(/\/quote$/)
    await expect(page.getByRole("heading", { name: "Quote" })).toBeVisible()
    await expect(page.getByTestId("quote-items")).toContainText("Printing PLA")
    await expect(page.getByTestId("quote-sentence")).toContainText("baht")
    await english(page)
    await page.emulateMedia({ media: "print" })
    await expect(page.getByTestId("printable-quote")).toContainText("Total (estimate)")
    await page.emulateMedia({ media: "screen" })

    await page.getByPlaceholder("e.g. Somchai Jaidee").fill("Test Customer")
    await page.getByPlaceholder("08x-xxx-xxxx").fill("0812345678")
    await page.getByRole("button", { name: /Send to the shop for checking/ }).filter({ visible: true }).first().click()
    await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/)
    await expect(page.getByTestId("order-status")).toContainText("Shop is checking your file and price")
    await expect(page.getByTestId("awaiting-review")).toBeVisible()
    await english(page)
  })

  test("payment page in English", async ({ page, request }) => {
    const id = await createOrder(request)
    await page.goto(`/checkout/${id}`)
    await expect(page.getByTestId("order-status")).toContainText("Price confirmed, waiting for payment")
    await expect(page.getByRole("heading", { name: "Attach your slip" })).toBeVisible()
    await english(page)
    await page.getByTestId("pay-shopee").click()
    await expect(page.getByTestId("shopee-payment")).toContainText("Order the product")
    await english(page)
  })
})

test("customer e-mails are in Thai and English", async ({ page, request }) => {
  const id = await createOrder(request, { customer: { name: "Test", phone: "0812345678", address: "Bangkok", email: "cust@example.com" } })
  const placed = sentMail().filter(m => m.to === "cust@example.com")
  expect(placed).toHaveLength(1)
  expect(placed[0].subject).toMatch(/รอร้านตรวจไฟล์และยืนยันราคา \/ Shop is checking your file and price$/)
  for (const t of ["ร้านได้รับไฟล์แล้ว", "The shop has your file", "ดูสถานะคำสั่งซื้อ / View order", "This e-mail was sent automatically"])
    expect(placed[0].html).toContain(t)
  expect(placed[0].html).toContain(`/checkout/${id}`)

  // no-file request confirmation
  await page.goto("/no-file")
  await page.getByTestId("nf-name").fill("Test")
  await page.getByTestId("nf-email").fill("nf@example.com")
  await page.getByTestId("nf-description").fill("A new knob, black")
  await page.getByTestId("nf-submit").click()
  await expect(page.getByTestId("no-file-done")).toBeVisible()
  const nf = sentMail().find(m => m.to === "nf@example.com")!
  expect(nf.subject).toContain("/ Quote request received")
  expect(nf.html).toContain("ร้านได้รับรายละเอียดงานแล้ว")
  expect(nf.html).toContain("The shop has your request")
})
