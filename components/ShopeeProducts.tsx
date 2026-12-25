"use client"
import { useEffect, useState } from "react"
import { ShoppingCart, ExternalLink, Package, Search, Plus, Check } from "lucide-react"
import Link from "next/link"
import { useCart } from "@/lib/cart"
import { DEFAULT_QUOTE_CONFIG, webPrice, type QuoteConfig } from "@/lib/quoteConfig"
import { matchesSearch } from "@/lib/search"
import type { ShopeeProduct } from "@/lib/shopee"

const SHOP_URL = "https://shopee.co.th/shop/9883965"

export default function ShopeeProducts({ lang }: { lang: "TH" | "EN" }) {
  const [products, setProducts] = useState<ShopeeProduct[] | null>(null)
  const th = lang === "TH"
  const [q, setQ] = useState("")
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const cart = useCart()
  const [added, setAdded] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/quote-config").then(r => (r.ok ? r.json() : null)).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
  }, [])
  const addToCart = (id: string) => { cart.add(id); setAdded(id); setTimeout(() => setAdded(a => (a === id ? null : a)), 1500) }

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
  const shown = products.filter(p => matchesSearch(q, [p.name, p.description, p.price]))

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
          {shown.map(p => (
            <article key={p.id} data-testid="shopee-product-card"
              className="group flex flex-col bg-card border border-border rounded-2xl overflow-hidden hover:border-muted-foreground/40 transition-colors">
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="block aspect-square bg-muted overflow-hidden" tabIndex={-1} aria-hidden="true">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none" }} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <Package className="w-10 h-10" />
                  </div>
                )}
              </a>
              <div className="flex flex-col flex-1 p-5">
                <h3 className="font-semibold tracking-tight leading-snug mb-1 line-clamp-2">{p.name}</h3>
                {p.description && <p className="text-base text-muted-foreground line-clamp-2 mb-3">{p.description}</p>}
                {(() => {
                  const web = cfg.shop.enabled ? webPrice(p.price, cfg) : null
                  return (
                    <div className="mt-auto pt-3 space-y-3">
                      <div className="flex items-baseline gap-2 flex-wrap" data-testid="product-price">
                        {web !== null ? (
                          <>
                            <span className="text-xl font-semibold">฿{web.toLocaleString()}</span>
                            {web < (p.price ?? 0) && <span className="text-sm text-muted-foreground line-through">฿{p.price!.toLocaleString()}</span>}
                            {web < (p.price ?? 0) && <span className="text-xs font-medium text-emerald-500">{th ? "ซื้อบนเว็บถูกกว่า" : "cheaper on our site"}</span>}
                          </>
                        ) : <span className="text-xl font-semibold">{p.price !== null ? `฿${p.price.toLocaleString()}` : ""}</span>}
                      </div>
                      <div className="flex gap-2">
                        {web !== null && (
                          <button type="button" onClick={() => addToCart(p.id)} data-testid="add-to-cart"
                            aria-label={`${th ? "ใส่ตะกร้า" : "Add to cart"} ${p.name}`}
                            className="flex-1 whitespace-nowrap inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-foreground text-background rounded-lg text-base font-medium hover:opacity-90 transition-opacity">
                            {added === p.id ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                            {added === p.id ? (th ? "ใส่แล้ว" : "Added") : (th ? "ใส่ตะกร้า" : "Add to cart")}
                          </button>
                        )}
                        <a href={p.url} target="_blank" rel="noopener noreferrer"
                          data-testid="shopee-buy"
                          aria-label={`${th ? "สั่งซื้อ" : "Buy"} ${p.name} ${th ? "บน Shopee" : "on Shopee"}`}
                          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-base font-medium hover:opacity-90 transition-opacity ${web !== null ? "border border-[#EE4D2D]/50 text-[#EE4D2D]" : "flex-1 bg-[#EE4D2D] text-white"}`}>
                          <ShoppingCart className="w-4 h-4" />
                          {web !== null ? "Shopee" : (th ? "สั่งซื้อ" : "Buy now")}
                        </a>
                      </div>
                    </div>
                  )
                })()}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
