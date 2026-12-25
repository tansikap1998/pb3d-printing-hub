import { test, expect } from "@playwright/test"
import { isolateNetwork, resetDb, createOrder } from "../helpers"

test.beforeEach(async ({ page }) => { await resetDb(); await isolateNetwork(page) })

// The site header stays at the top of the window while the page scrolls, on every page.
test("the header stays in place when scrolling, on every page", async ({ page }) => {
  const id = await createOrder(page.request)
  await page.setViewportSize({ width: 1280, height: 320 })
  for (const path of ["/", "/upload", "/cart", "/track", "/no-file", "/privacy", `/checkout/${id}`]) {
    await page.goto(path)
    await page.waitForTimeout(300)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(400)
    const header = page.locator("nav, header").first()
    const box = await header.boundingBox()
    expect({ path, scrolled: await page.evaluate(() => window.scrollY > 50), top: Math.round(box?.y ?? -1) }).toEqual({ path, scrolled: true, top: 0 })
  }
})
