"use client"
import { useEffect, useState } from "react"
import { ShoppingCart, ExternalLink, Search, ArrowRight } from "lucide-react"
import ProductCard from "@/components/ProductCard"
import { forSkadis, featuredRank } from "@/lib/productCategories"
import Link from "next/link"
import { useCart } from "@/lib/cart"
import { DEFAULT_QUOTE_CONFIG, type QuoteConfig } from "@/lib/quoteConfig"
import { matchesSearch } from "@/lib/search"
import type { ShopeeProduct } from "@/lib/shopee"

const SHOP_URL = "https://shopee.co.th/shop/9883965"

export default function ShopeeProducts({ lang }: { lang: "TH" | "EN" }) {
  const [products, setProducts] = useState<ShopeeProduct[] | null>(null)
  const th = lang === "TH"
  const [q, setQ] = useState("")
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const cart = useCart()
  useEffect(() => {
    fetch("/api/quote-config").then(r => (r.ok ? r.json() : null)).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch("/api/shopee-products")
      .then(r => (r.ok ? r.json() : { products: [] }))
      .then(d => { if (!cancelled) setProducts(d.products || []) })
      .catch(() => { if (!cancelled) setProducts([]) })
    return () => { cancelled = true }
  }, [])

  // Nothing to show → keep the home page clean
  if (!products || products.length === 0) return null
  // pegboards and SKÅDIS add-ons first (the shop's main line), the rest keep their order
  const ordered = [...products].sort((a, b) => featuredRank(b.name) - featuredRank(a.name))
  const shown = ordered.filter(p => matchesSearch(q, [p.name, p.description, p.price, ...(p.variants ?? []).map(v => v.n)]))

  return (
    <section id="shop" data-testid="shopee-products" className="py-24 px-6 border-t border-border">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight mb-4">
              {th ? "สินค้าพร้อมขาย" : "Ready-made products"}
            </h2>
            <p className="text-muted-foreground text-xl">
              {th ? "สั่งบนเว็บได้เลย ราคาถูกกว่าใน Shopee หรือจะกดไปสั่งในร้าน PB-3D บน Shopee ก็ได้" : "Order here on our site for less than on Shopee, or buy from our Shopee store."}
            </p>
          </div>
          <a href={SHOP_URL} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-base text-muted-foreground hover:text-foreground transition-colors">
            {th ? "ดูสินค้าทั้งหมดในร้าน" : "See the whole store"} <ExternalLink className="w-4 h-4" />
          </a>
          {cart.count > 0 && (
            <Link href="/cart" data-testid="cart-link-section"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-foreground text-background text-base font-medium">
              <ShoppingCart className="w-4 h-4" />{th ? `ตะกร้า (${cart.count})` : `Cart (${cart.count})`}
            </Link>
          )}
        </div>

        {products.length > 4 && (
          <div className="relative max-w-md mb-8">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} data-testid="shopee-products-search"
              onKeyDown={e => { if (e.key === "Enter" && q.trim()) window.location.href = `/shop?q=${encodeURIComponent(q.trim())}` }}
              aria-label={th ? "ค้นหาสินค้าพร้อมส่ง" : "Search ready-made products"}
              placeholder={th ? `ค้นหาสินค้า ${products.length} รายการ` : `Search ${products.length} products`}
              className="w-full bg-card border border-border rounded-xl pl-11 pr-4 py-3 text-base outline-none focus:border-muted-foreground/50" />
          </div>
        )}
        {shown.length === 0 && (
          <p className="text-muted-foreground text-base mb-8" data-testid="shopee-products-none">
            {th ? `ไม่พบสินค้าที่ตรงกับ “${q.trim()}” ลองดูในร้าน Shopee หรือสั่งพิมพ์จากไฟล์ของคุณ` : `No product matches “${q.trim()}”. Try the Shopee store, or print from your own file.`}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {(q.trim() ? shown : shown.slice(0, 8)).map(p => (
            <ProductCard key={p.id} p={p} th={th} cfg={cfg} featured={forSkadis(p.name)} />
          ))}
        </div>
        {!q.trim() && products.length > 8 && (
          <div className="mt-8 text-center">
            <Link href="/shop" data-testid="shopee-products-more"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-border text-base font-medium hover:bg-muted">
              {th ? `ดูสินค้าทั้งหมด (${products.length})` : `See all products (${products.length})`}<ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </section>
  )
}
