import { test, expect } from "@playwright/test"
import { isolateNetwork, loginAsAdmin, resetDb } from "../helpers"

test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

test("shop page: all products, search, categories, price filter, sort, and a link from home", async ({ page }) => {
  await loginAsAdmin(page)
  const names = [
    ["40001", "PB3D ขาแขวนหูฟังติด IKEA SKÅDIS Pegboard", 79], ["40002", "PB3D ที่ใส่กล่องกาแฟแคปซูล Nespresso", 75],
    ["40003", "PB3D แท่นวางจอย Xbox แบบตั้งโต๊ะ", 39], ["40004", "IKEA SKÅDIS Pegboard ของแท้ 36x56", 899],
    ["40005", "PB3D กล่องใส่ปากกาติด IKEA SKÅDIS", 109], ["40006", "ตลับใส่เหรียญ ดอกซากุระ", 129],
    ["40007", "PB3D คลิปหนีบเอกสารติด IKEA SKÅDIS", 39], ["40008", "PB3D ชั้นวางโมเดลติด IKEA SKÅDIS", 99],
    ["40009", "PB3D ที่วางแปรงมัทฉะ Chasen Holder", 99],
  ] as const
  const products = names.map(([itemId, name, p]) => ({ itemId: `${itemId}000`, name, variants: [{ n: "", p }] }))
  expect((await page.request.post("/api/admin/shopee-import", { data: { products } })).ok()).toBe(true)
  await page.context().clearCookies()

  // more than 8 on home → the button opens the shop page
  await page.goto("/")
  await page.getByTestId("shopee-products-more").click()
  await expect(page).toHaveURL(/\/shop$/)
  const cards = page.getByTestId("shop-grid").getByTestId("shopee-product-card")
  await expect(cards).toHaveCount(9)
  // pegboards and SKÅDIS add-ons come first, with a "recommended" badge
  await expect(cards.first()).toContainText("SKÅDIS")
  await expect(cards.first().getByTestId("featured-badge")).toHaveText(/สินค้าแนะนำ/)
  await expect(cards.filter({ hasText: "Nespresso" }).getByTestId("featured-badge")).toHaveCount(0)

  await page.getByTestId("shop-cat-kitchen").click()
  await expect(cards).toHaveCount(2)
  await expect(page).toHaveURL(/cat=kitchen/)
  await page.getByRole("tab", { name: /ทั้งหมด/ }).click()

  await page.getByTestId("shop-search").fill("หูฟัง")
  await expect(cards).toHaveCount(1)
  await page.getByTestId("shop-search").fill("")

  await page.getByTestId("shop-price").selectOption("o300")
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toContainText("IKEA SKÅDIS Pegboard ของแท้")
  await page.getByTestId("shop-price").selectOption("all")

  await page.getByTestId("shop-skadis").check()
  await expect(cards).toHaveCount(5)
  await page.getByTestId("shop-skadis").uncheck()

  await page.getByTestId("shop-sort").selectOption("price-asc")
  await expect(cards.first()).toContainText(/จอย Xbox|คลิปหนีบ/)
  await page.getByTestId("shop-sort").selectOption("price-desc")
  await expect(cards.first()).toContainText("ของแท้")

  await page.getByTestId("shop-search").fill("หุ่นยนต์")
  await expect(page.getByTestId("shop-empty")).toBeVisible()
  await page.getByTestId("shop-reset").click()
  await expect(cards).toHaveCount(9)

  // a link with filters opens the same list; the home menu has the shop
  await page.goto("/shop?cat=gaming")
  await expect(cards).toHaveCount(1)
  await page.goto("/")
  await expect(page.getByTestId("nav-shop")).toHaveAttribute("href", "/shop")
  // add to cart from the shop page
  await page.goto("/shop")
  await cards.filter({ hasText: "มัทฉะ" }).getByTestId("add-to-cart").click()
  await expect(page.getByTestId("shop-cart")).toContainText("1")
})
