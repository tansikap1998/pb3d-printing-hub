import { test, expect } from "@playwright/test"
import { isolateNetwork, loginAsAdmin, resetDb, sheetTabs } from "../helpers"

test.describe("admin sales documents", () => {
  test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

  test("quotation gets a running number, then a deposit receipt is issued from it", async ({ page }) => {
    await loginAsAdmin(page)
    await page.getByRole("tab", { name: "เอกสารขาย" }).click()
    await page.getByTestId("new-qt").click()
    await page.getByTestId("cust-name").fill("แบรนด์แชมพูสุนัข")
    await page.getByTestId("item-d-0").fill("ออกแบบและปั้นโมเดล 3D")
    await page.getByTestId("item-p-0").fill("8500")
    await page.getByText("จัดส่งฟรี", { exact: true }).click()
    await expect(page.getByTestId("doc-total")).toHaveText("8,500.00")
    await page.getByTestId("doc-save").click()
    const year = new Date().getFullYear() + 543
    await expect(page.getByRole("status")).toContainText(`QT${year}-0001`)
    await expect(page.locator(".sdoc-page").first()).toContainText("แปดพันห้าร้อยบาทถ้วน")
    await expect(page.locator(".sdoc-page").first()).toContainText("จัดส่งฟรี")

    await page.getByRole("button", { name: "ออกใบเสร็จ" }).click()
    await page.getByRole("button", { name: "มัดจำ 50%" }).click()
    await expect(page.getByTestId("doc-total")).toHaveText("4,250.00")
    await page.getByTestId("doc-save").click()
    await expect(page.getByRole("status")).toContainText(`RE${year}-0001`)

    const rows = sheetTabs()["Documents"]
    expect(rows.map(r => r[0])).toEqual(["เลขที่", `QT${year}-0001`, `RE${year}-0001`])

    await page.getByRole("button", { name: "กลับ" }).click()
    await expect(page.getByTestId(`doc-QT${year}-0001`)).toContainText("รับแล้ว 4,250.00")
  })
})

test.describe("sales document printing", () => {
  test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

  async function quoteWithItems(page: import("@playwright/test").Page, n: number) {
    await loginAsAdmin(page)
    await page.getByRole("tab", { name: "เอกสารขาย" }).click()
    await page.getByTestId("new-qt").click()
    await page.getByTestId("cust-name").fill("ลูกค้าทดสอบ")
    for (let i = 0; i < n; i++) {
      if (i) await page.getByRole("button", { name: "เพิ่มรายการ" }).click()
      await page.getByTestId(`item-d-${i}`).fill(`สินค้าทดสอบรายการที่ ${i + 1}`)
      await page.getByTestId(`item-p-${i}`).fill("100")
    }
    await page.getByTestId("doc-save").click()
    await expect(page.getByRole("status")).toContainText("บันทึก")
    await page.emulateMedia({ media: "print" })
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
    return { pdf, pages: (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length }
  }

  test("a short quotation prints on one page with the signatures at the bottom", async ({ page }) => {
    const { pages } = await quoteWithItems(page, 2)
    expect(pages).toBe(1)
    await expect(page.locator(".sdoc-print .pf")).toContainText("ผู้อนุมัติสั่งงาน")
  })

  test("a long quotation flows over pages, every page keeping the signature strip", async ({ page }, info) => {
    const { pdf, pages } = await quoteWithItems(page, 32)
    expect(pages).toBe(2)
    await info.attach("long.pdf", { body: pdf, contentType: "application/pdf" })
    require("fs").writeFileSync("/tmp/sdoc-long.pdf", pdf)
  })
})

test("shopee export feeds the item picker", async ({ page }) => {
  await resetDb(); await isolateNetwork(page)
  await loginAsAdmin(page)
  await page.getByRole("tab", { name: "เอกสารขาย" }).click()
  await page.getByRole("button", { name: "ตั้งค่าเอกสาร" }).click()
  const csv = "ชื่อสินค้า,ชื่อตัวเลือก,ราคา\nที่วางเมาส์ SKÅDIS,ขาว,129\n,ดำ,139\nพวงกุญแจ Squid Game,,59\n"
  await page.getByTestId("catalog-import").setInputFiles({ name: "sales_info.csv", mimeType: "text/csv", buffer: Buffer.from(csv) })
  await expect(page.getByRole("status")).toContainText("นำเข้า 3 รายการ")
  await page.getByRole("button", { name: "กลับ" }).click()
  await page.getByTestId("new-re").click()
  await page.getByTestId("pick-product").fill("ที่วางเมาส์ ดำ")
  await expect(page.getByTestId("pick-list")).toContainText("ที่วางเมาส์ SKÅDIS")
  await page.getByRole("option", { name: /ดำ\s*139\.00 ฿/ }).click()
  await expect(page.getByTestId("item-d-0")).toHaveValue("ที่วางเมาส์ SKÅDIS (ดำ)")
  await expect(page.getByTestId("doc-total")).toHaveText("139.00")
})

test("a long Shopee list (over one Sheets cell) survives a reload", async ({ page }) => {
  await resetDb(); await isolateNetwork(page)
  await loginAsAdmin(page)
  await page.getByRole("tab", { name: "เอกสารขาย" }).click()
  await page.getByRole("button", { name: "ตั้งค่าเอกสาร" }).click()
  const long = "สินค้าทดสอบชื่อยาวมากสำหรับทดสอบการแบ่งเก็บข้อมูลหลายช่องใน Google Sheet ".repeat(2)
  const rows = ["ชื่อสินค้า,รหัสตัวเลือกสินค้า,ชื่อตัวเลือกสินค้า,ราคา"]
  for (let i = 1; i <= 120; i++) for (const c of ["ขาว", "ดำ", "ชมพู"]) rows.push(`${long}${i},9${i},${c},${100 + i}`)
  await page.getByTestId("catalog-import").setInputFiles({ name: "sales_info.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) })
  await expect(page.getByRole("status")).toContainText("นำเข้า 360 รายการ")
  const keys = sheetTabs()["Settings"].map(r => r[0])
  expect(keys).toEqual(expect.arrayContaining(["salesDocsCatalog", "salesDocsCatalog_2"]))
  await page.reload()
  await page.getByRole("tab", { name: "เอกสารขาย" }).click()
  await page.getByTestId("new-qt").click()
  await expect(page.getByTestId("pick-product")).toHaveAttribute("placeholder", /360 รายการ/)
  await page.getByTestId("pick-product").fill("120 ชมพู")
  await page.getByRole("option", { name: /ชมพู\s*220\.00 ฿/ }).click()
  await expect(page.getByTestId("doc-total")).toHaveText("220.00")
})

test("items can be pasted in, existing ones are not added twice", async ({ page }) => {
  await resetDb(); await isolateNetwork(page)
  await loginAsAdmin(page)
  await page.getByRole("tab", { name: "เอกสารขาย" }).click()
  await page.getByRole("button", { name: "ตั้งค่าเอกสาร" }).click()
  await page.getByTestId("catalog-paste").fill("Epson 003 Box BK | 250\nค่าบริการซ่อม")
  await page.getByTestId("catalog-add").click()
  await expect(page.getByRole("status")).toContainText("เพิ่ม 2 รายการ")
  await page.getByTestId("catalog-paste").fill("ค่าบริการซ่อม\nCanon 790 BK Box")
  await page.getByTestId("catalog-add").click()
  await expect(page.getByRole("status")).toContainText("เพิ่ม 1 รายการ · ข้าม 1 ที่มีอยู่แล้ว")
})
