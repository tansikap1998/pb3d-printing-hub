"use client"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ShoppingCart } from "lucide-react"
import { useCart } from "@/lib/cart"
import { useLang } from "@/lib/i18n"

/** Floating cart button (bottom-left) once something is in the cart. */
export default function CartButton() {
  const path = usePathname() || "/"
  const { count } = useCart()
  const { tr } = useLang()
  if (!count || /^\/(admin|upload|quote|checkout|cart)/.test(path)) return null
  return (
    <Link href="/cart" data-testid="cart-float"
      className="fixed z-[90] left-4 sm:left-6 bottom-[calc(var(--cookie-h,0px)+1rem)] sm:bottom-[calc(var(--cookie-h,0px)+1.5rem)] flex items-center gap-2 rounded-full bg-foreground text-background shadow-xl px-4 py-3 text-sm font-semibold hover:opacity-90 print:hidden">
      <ShoppingCart size={18} />{tr("ตะกร้า", "Cart")}
      <span className="min-w-6 h-6 px-1.5 rounded-full bg-background text-foreground text-xs flex items-center justify-center">{count}</span>
    </Link>
  )
}
