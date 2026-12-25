import { test, expect } from "@playwright/test"
import { checkCoupon, sanitizeCoupons, DEFAULT_COUPONS, discountItem } from "../../lib/coupons"
import { readSession, sessionValue } from "../../lib/customerAuth"

const NY = DEFAULT_COUPONS
const before = Date.parse("2027-01-29T23:59:00+07:00"), after = Date.parse("2027-01-30T00:00:00+07:00")

test("NEWYEAR25: 25% off, at most ฿100 per order, until 30 Jan 2027 00:00 Bangkok", () => {
  expect(checkCoupon(NY, "newyear25", "shop", 200, before)).toMatchObject({ ok: true, discount: 50 })
  expect(checkCoupon(NY, " NEWYEAR25 ", "print", 1000, before)).toMatchObject({ ok: true, discount: 100 }) // capped
  expect(checkCoupon(NY, "NEWYEAR25", "shop", 39, before)).toMatchObject({ ok: true, discount: 9 })       // rounded down
  expect(checkCoupon(NY, "NEWYEAR25", "shop", 200, after)).toMatchObject({ ok: false, error: "โค้ดนี้หมดอายุแล้ว" })
  expect(checkCoupon(NY, "NOPE", "shop", 200, before)).toMatchObject({ ok: false })
  expect(checkCoupon(NY, "NEWYEAR25", "shop", 0, before)).toMatchObject({ ok: false })
  expect(NY[0].excludeItemIds).toContain("44460540134") // genuine IKEA SKÅDIS board, every option
})

test("scope, minimum spend, switched off and the order line", () => {
  const list = sanitizeCoupons([
    { code: "shop10", pct: 10, maxBaht: 0, minSpend: 300, expiresAt: "2030-01-01T00:00:00Z", scope: "shop" },
    { code: "OFF", pct: 50, expiresAt: "2030-01-01T00:00:00Z", active: false },
    { code: "x", pct: 5, expiresAt: "2030-01-01" },          // too short
    { code: "NODATE", pct: 5 },                               // no expiry
    { code: "SHOP10", pct: 99, expiresAt: "2030-01-01" },     // duplicate
  ])
  expect(list.map(c => c.code)).toEqual(["SHOP10", "OFF"])
  expect(checkCoupon(list, "SHOP10", "print", 1000)).toMatchObject({ ok: false })
  expect(checkCoupon(list, "SHOP10", "shop", 299)).toMatchObject({ ok: false })
  expect(checkCoupon(list, "SHOP10", "shop", 5000)).toMatchObject({ ok: true, discount: 500 })
  expect(checkCoupon(list, "OFF", "shop", 1000)).toMatchObject({ ok: false })
  expect(discountItem(NY[0], 50)).toEqual({ key: "discount", label: "ส่วนลด NEWYEAR25", detail: "ลด 25% สูงสุด ฿100", amount: -50, code: "NEWYEAR25" })
})

test("customer session cookie is signed and expires", () => {
  const v = sessionValue("a@b.co", 1000)
  expect(readSession(v, 2000)).toBe("a@b.co")
  expect(readSession(v, 1000 + 31 * 86400_000)).toBeNull()
  const [body] = v.split(".")
  const forged = Buffer.from(JSON.stringify({ e: "x@y.co", exp: 9e15 })).toString("base64url")
  expect(readSession(`${forged}.${v.split(".")[1]}`, 2000)).toBeNull()
  expect(readSession(`${body}.bad`, 2000)).toBeNull()
})
