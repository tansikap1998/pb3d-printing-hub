import { NextResponse } from "next/server"
import { getCoupons } from "@/lib/couponServer"
import { isLive, publicCoupon } from "@/lib/coupons"

export const dynamic = "force-dynamic"

// GET → promotions the shop chose to show on the website (live codes with "banner" on)
export async function GET() {
  try {
    const list = (await getCoupons()).filter(c => c.banner && isLive(c)).map(publicCoupon)
    return NextResponse.json({ coupons: list }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } })
  } catch {
    return NextResponse.json({ coupons: [] })
  }
}
