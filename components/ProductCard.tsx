"use client"
import { useState } from "react"
import { ShoppingCart, Package, Plus, Check } from "lucide-react"
import { useCart } from "@/lib/cart"
import { webPrice, type QuoteConfig } from "@/lib/quoteConfig"
import type { ShopeeProduct } from "@/lib/shopee"

/** One ready-made product: picture, web price, option picker, add to cart, Shopee link. */
export default function ProductCard({ p, th, cfg, featured = false }: { p: ShopeeProduct; th: boolean; cfg: QuoteConfig; featured?: boolean }) {
  const cart = useCart()
  const [added, setAdded] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const addToCart = (id: string, variant = "") => { cart.add(id, variant); setAdded(id); setTimeout(() => setAdded(a => (a === id ? null : a)), 1500) }
  return (
    <article data-testid="shopee-product-card"
      className="group relative flex flex-col bg-card border border-border rounded-2xl overflow-hidden hover:border-muted-foreground/40 transition-colors">
      {featured && (
        <span data-testid="featured-badge" className="absolute left-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-foreground text-background px-2.5 py-1 text-xs font-medium shadow">
          ★ {th ? "สินค้าแนะนำ" : "Recommended"}
        </span>
      )}
      <a href={p.url} target="_blank" rel="noopener noreferrer" className={`block bg-muted overflow-hidden ${p.imageUrl ? "aspect-square" : "h-28"}`} tabIndex={-1} aria-hidden="true">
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
          const opts = p.variants ?? []
          const opt = opts.find(v => v.n === chosen[p.id]) ?? opts[0]
          const shopee = opt ? opt.p : p.price
          const web = cfg.shop.enabled ? webPrice(shopee, cfg) : null
          const range = opts.length > 1 && Math.min(...opts.map(v => v.p)) !== Math.max(...opts.map(v => v.p))
          return (
            <div className="mt-auto pt-3 space-y-3">
              <div className="flex items-baseline gap-2 flex-wrap" data-testid="product-price">
                {web !== null ? (
                  <>
                    <span className="text-xl font-semibold">฿{web.toLocaleString()}</span>
                    {web < (shopee ?? 0) && <span className="text-sm text-muted-foreground line-through">฿{shopee!.toLocaleString()}</span>}
                    {web < (shopee ?? 0) && <span className="text-xs font-medium text-emerald-500">{th ? "ซื้อบนเว็บถูกกว่า" : "cheaper on our site"}</span>}
                  </>
                ) : <span className="text-xl font-semibold">{p.price !== null ? `฿${p.price.toLocaleString()}` : ""}</span>}
              </div>
              {opts.length > 1 && (
                <select value={opt?.n ?? ""} onChange={e => setChosen(c => ({ ...c, [p.id]: e.target.value }))} data-testid="product-variant"
                  aria-label={th ? `ตัวเลือกของ ${p.name}` : `Option for ${p.name}`}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm">
                  {opts.map(v => <option key={v.n} value={v.n}>{v.n || "-"}{range ? ` · ฿${(cfg.shop.enabled ? webPrice(v.p, cfg) : v.p)?.toLocaleString()}` : ""}</option>)}
                </select>
              )}
              <div className="flex gap-2">
                {web !== null && (
                  <button type="button" onClick={() => addToCart(p.id, opt?.n ?? "")} data-testid="add-to-cart"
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
  )
}
