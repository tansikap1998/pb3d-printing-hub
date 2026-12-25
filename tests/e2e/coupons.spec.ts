import { test, expect, type Page } from "@playwright/test"
import { isolateNetwork, loginAsAdmin, resetDb, sentMail, sampleOrder } from "../helpers"

test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

async function addProducts(page: Page) {
  await loginAsAdmin(page)
  const products = [
    { itemId: "56422907355", name: "ตลับใส่เหรียญ ดอกซากุระ", variants: [{ n: "4 ช่อง", p: 129 }, { n: "6 ช่อง", p: 169 }] },
    { itemId: "44460540134", name: "IKEA SKÅDIS Pegboard ของแท้", variants: [{ n: "36x56", p: 899 }, { n: "56x56", p: 1159 }] },
  ]
  expect((await page.request.post("/api/admin/shopee-import", { data: { products } })).ok()).toBe(true)
  return (await (await page.request.get("/api/shopee-products")).json()).products as any[]
}
/** Sign in through the API with the code from the e-mail. */
async function signIn(page: Page, email: string) {
  expect((await page.request.post("/api/customer/code", { data: { email } })).ok()).toBe(true)
  const mail = sentMail().filter(m => m.to === email).pop()!
  const code = mail.subject.match(/(\d{6})/)![1]
  expect((await page.request.post("/api/customer/verify", { data: { email, code } })).ok()).toBe(true)
}

test("promotion banner, sign-in by e-mail code, 25% off capped at ฿100, IKEA board excluded, once per account", async ({ page }) => {
  const products = await addProducts(page)
  const coin = products.find(p => p.name.includes("ซากุระ")), ikea = products.find(p => p.name.includes("IKEA"))

  // the promotion with a copy button on the home page
  await page.goto("/")
  const banner = page.getByTestId("promo-banner")
  await expect(banner).toContainText("NEWYEAR25")
  await expect(banner).toContainText("ลด 25% สูงสุด ฿100")
  await expect(banner).toContainText("ยกเว้นบางรายการ") // the short strip on the home page
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await banner.getByTestId("promo-copy").click()
  await expect(banner).toContainText("คัดลอกแล้ว")

  // cart: one coin box (6 ช่อง ฿160 on the web) + one IKEA board (not discounted)
  await page.evaluate(([a, b]) => localStorage.setItem("pb3d_cart", JSON.stringify([
    { id: a, variant: "6 ช่อง", qty: 2, note: "" }, { id: b, variant: "36x56", qty: 1, note: "" }])), [coin.id, ikea.id])
  await page.goto("/cart")
  await expect(page.getByTestId("promo-banner")).toContainText("IKEA") // the cart names what is left out
  const summary = page.getByTestId("cart-summary")
  await expect(summary.getByTestId("coupon-input")).toHaveValue("NEWYEAR25") // pasted from the banner
  await summary.getByTestId("coupon-apply").click()
  await expect(summary.getByTestId("coupon-error")).toContainText("เข้าสู่ระบบ")
  await summary.getByTestId("signin-email").fill("buyer@example.com")
  await summary.getByTestId("signin-send").click()
  await expect(summary.getByTestId("signin-msg")).toContainText("ส่งรหัส")
  const code = sentMail().filter(m => m.to === "buyer@example.com").pop()!.subject.match(/(\d{6})/)![1]
  await summary.getByTestId("signin-code").fill(code)
  await summary.getByTestId("signin-verify").click()
  // 25% of 2 × ฿160 = ฿80 (the IKEA board does not count)
  await expect(summary.getByTestId("coupon-applied")).toContainText("−฿80")
  await expect(summary.getByTestId("cart-discount")).toContainText("−฿80")
  const ikeaWeb = Math.floor(899 * 0.95)
  await expect(page.getByTestId("cart-total")).toHaveText(`฿${(320 + ikeaWeb - 80).toLocaleString()}`)
  // more coins: still at most ฿100
  await page.getByTestId("cart-line").first().getByLabel("เพิ่มจำนวน").click()
  await expect(summary.getByTestId("coupon-applied")).toContainText("−฿100")

  await page.getByTestId("cart-name").fill("ลูกค้า ทดสอบ")
  await page.getByTestId("cart-phone").fill("0812345678")
  await page.getByTestId("cart-submit").click()
  await expect(page).toHaveURL(/\/checkout\//)
  await expect(page.getByTestId("status-items")).toContainText("ส่วนลด NEWYEAR25")
  await expect(page.getByTestId("status-total")).toContainText(`${(480 + ikeaWeb - 100).toLocaleString()}`)

  // the same account cannot use it again
  const again = await page.request.post("/api/coupons/check", { data: { code: "NEWYEAR25", kind: "shop", items: [{ id: coin.id, variant: "4 ช่อง", qty: 1 }] } })
  expect(again.status()).toBe(409)
  expect((await again.json()).error).toContain("ใช้โค้ดนี้ไปแล้ว")
  const order2 = await page.request.post("/api/shop-orders", { data: { items: [{ id: coin.id, variant: "4 ช่อง", qty: 1 }], customer: { name: "x", phone: "1" }, coupon: "NEWYEAR25" } })
  expect(order2.status()).toBe(409)
  // an order of only the IKEA board gets nothing
  await signIn(page, "other@example.com")
  const onlyIkea = await page.request.post("/api/coupons/check", { data: { code: "NEWYEAR25", kind: "shop", items: [{ id: ikea.id, variant: "56x56", qty: 1 }] } })
  expect(onlyIkea.status()).toBe(409)
})

test("print orders: the discount comes off the quote; codes need sign-in; a forged discount line is ignored", async ({ page }) => {
  const noLogin = await page.request.post("/api/orders", { data: sampleOrder({ coupon: "NEWYEAR25" }) })
  expect(noLogin.status()).toBe(401)
  await signIn(page, "maker@example.com")
  const r = await page.request.post("/api/orders", { data: sampleOrder({
    coupon: "NEWYEAR25", totalPrice: 245, subtotal: 200,
    priceItems: [{ key: "print", label: "ค่าพิมพ์", detail: "", amount: 200 }, { key: "shipping", label: "ค่าจัดส่ง", detail: "", amount: 45 },
      { key: "discount", label: "ส่วนลดปลอม", detail: "", amount: -999 }],
  }) })
  expect(r.status()).toBe(201)
  await page.goto(`/checkout/${(await r.json()).id}`)
  await expect(page.getByTestId("status-items")).toContainText("ส่วนลด NEWYEAR25")
  await expect(page.getByTestId("status-items")).not.toContainText("ปลอม")
  await expect(page.getByTestId("status-total")).toContainText("195") // 245 − 25% of 200
})

test("admin creates a promotion code with its own limits", async ({ page }) => {
  await loginAsAdmin(page)
  await page.goto("/admin")
  await page.getByRole("tab", { name: "โค้ดส่วนลด" }).click()
  await expect(page.getByTestId("coupon-row")).toHaveCount(1)
  await expect(page.getByTestId("coupon-code").first()).toHaveValue("NEWYEAR25")
  await page.getByTestId("coupon-add").click()
  const row = page.getByTestId("coupon-row").nth(1)
  await row.getByTestId("coupon-code").fill("summer10")
  await row.getByTestId("coupon-pct").fill("10")
  await row.getByTestId("coupon-max").fill("50")
  await row.getByTestId("coupon-expires").fill("2030-06-01T00:00")
  await row.getByTestId("coupon-banner").check()
  await page.getByTestId("coupon-save").click()
  await expect(page.getByTestId("coupon-msg")).toHaveText("บันทึกแล้ว")
  const saved = (await (await page.request.get("/api/admin/coupons")).json()).coupons
  expect(saved[1]).toMatchObject({ code: "SUMMER10", pct: 10, maxBaht: 50, banner: true, expiresAt: "2030-05-31T17:00:00.000Z", excludeItemIds: ["44460540134"] })
  expect((await (await page.request.get("/api/coupons")).json()).coupons.map((c: any) => c.code)).toEqual(["NEWYEAR25", "SUMMER10"])
  // bad codes are refused
  const bad = await page.request.put("/api/admin/coupons", { data: { coupons: [{ code: "a b", pct: 5, expiresAt: "2030-01-01" }] } })
  expect(bad.status()).toBe(400)
  // public cannot change the list
  await page.context().clearCookies()
  expect((await page.request.put("/api/admin/coupons", { data: { coupons: [] } })).status()).toBe(401)
})
