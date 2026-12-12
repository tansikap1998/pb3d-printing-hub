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
