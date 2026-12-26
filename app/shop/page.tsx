"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Search, ShoppingCart, SlidersHorizontal, X, Package } from "lucide-react"
import ThemeToggle from "@/components/ThemeToggle"
import ProductCard from "@/components/ProductCard"
import PromoBanner from "@/components/PromoBanner"
import { useLang, LangToggle } from "@/lib/i18n"
import { useCart } from "@/lib/cart"
import { matchesSearch } from "@/lib/search"
import { CATEGORIES, OTHER, categoryOf, forSkadis, featuredRank, type CategoryId } from "@/lib/productCategories"
import { DEFAULT_QUOTE_CONFIG, webPrice, type QuoteConfig } from "@/lib/quoteConfig"
import type { ShopeeProduct } from "@/lib/shopee"

type Sort = "featured" | "price-asc" | "price-desc" | "name"
const PRICES = [
  { id: "all", th: "ทุกราคา", en: "Any price", min: 0, max: Infinity },
  { id: "u100", th: "ต่ำกว่า ฿100", en: "Under ฿100", min: 0, max: 99.99 },
  { id: "100-300", th: "฿100–300", en: "฿100–300", min: 100, max: 300 },
  { id: "o300", th: "มากกว่า ฿300", en: "Over ฿300", min: 300.01, max: Infinity },
] as const

/** All ready-made products: search, categories, price, sort. Filters are kept in the URL. */
export default function ShopPage() {
  const { tr, lang } = useLang()
  const cart = useCart()
  const [products, setProducts] = useState<ShopeeProduct[] | null>(null)
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const [q, setQ] = useState("")
  const [cat, setCat] = useState<CategoryId | "all">("all")
  const [price, setPrice] = useState<typeof PRICES[number]["id"]>("all")
  const [skadis, setSkadis] = useState(false)
  const [sort, setSort] = useState<Sort>("featured")

  useEffect(() => {
    const u = new URLSearchParams(window.location.search)
    setQ(u.get("q") ?? "")
    const c = u.get("cat"); if (c && [...CATEGORIES.map(x => x.id), "other"].includes(c)) setCat(c as CategoryId)
    const p = u.get("price"); if (p && PRICES.some(x => x.id === p)) setPrice(p as any)
    if (u.get("skadis") === "1") setSkadis(true)
    const s = u.get("sort"); if (s === "price-asc" || s === "price-desc" || s === "name") setSort(s)
    fetch("/api/shopee-products").then(r => (r.ok ? r.json() : { products: [] })).then(d => setProducts(d.products || [])).catch(() => setProducts([]))
    fetch("/api/quote-config").then(r => (r.ok ? r.json() : null)).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
  }, [])
  // keep the filters in the address, so a link or the back button shows the same list
  useEffect(() => {
    const u = new URLSearchParams()
    if (q.trim()) u.set("q", q.trim())
    if (cat !== "all") u.set("cat", cat)
    if (price !== "all") u.set("price", price)
    if (skadis) u.set("skadis", "1")
    if (sort !== "featured") u.set("sort", sort)
    const s = u.toString()
    window.history.replaceState(null, "", s ? `/shop?${s}` : "/shop")
  }, [q, cat, price, skadis, sort])

  const priceOf = (p: ShopeeProduct) => {
    const lo = p.variants?.length ? Math.min(...p.variants.map(v => v.p)) : p.price ?? 0
    return (cfg.shop.enabled ? webPrice(lo, cfg) : null) ?? lo
  }
  const withCat = useMemo(() => (products ?? []).map(p => ({ p, cat: categoryOf(p.name) })), [products])
  const searched = withCat.filter(({ p }) => matchesSearch(q, [p.name, p.description, ...(p.variants ?? []).map(v => v.n)]))
  const range = PRICES.find(x => x.id === price)!
  const filtered = searched.filter(({ p, cat: c }) =>
    (cat === "all" || c === cat) && (!skadis || forSkadis(p.name)) && priceOf(p) >= range.min && priceOf(p) <= range.max)
  const list = [...filtered].sort((a, b) =>
    sort === "price-asc" ? priceOf(a.p) - priceOf(b.p) : sort === "price-desc" ? priceOf(b.p) - priceOf(a.p)
      : sort === "name" ? a.p.name.localeCompare(b.p.name, "th")
      : featuredRank(b.p.name) - featuredRank(a.p.name)) // featured: pegboards and SKÅDIS add-ons first
  const count = (id: CategoryId | "all") => searched.filter(x => id === "all" || x.cat === id).length
  const cats = [...CATEGORIES.filter(c => withCat.some(x => x.cat === c.id)), ...(withCat.some(x => x.cat === "other") ? [OTHER] : [])]
  const filtersOn = cat !== "all" || price !== "all" || skadis || q.trim() !== ""
  const reset = () => { setQ(""); setCat("all"); setPrice("all"); setSkadis(false); setSort("featured") }

  const chip = (on: boolean) => `shrink-0 rounded-full border px-4 py-2 text-sm transition-colors ${on ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground/50"}`
  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      <nav className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl px-5 sm:px-8 py-5 flex items-center justify-between border-b border-foreground/5">
        <div className="flex items-center gap-8">
          <Link href="/" className="font-header text-3xl tracking-tighter uppercase leading-none">PB3D<span className="text-foreground/20">HUB</span></Link>
          <div className="hidden md:flex items-center gap-6 text-base text-muted-foreground">
            <Link href="/" className="hover:text-foreground">{tr("หน้าแรก", "Home")}</Link>
            <span className="text-foreground font-medium">{tr("สินค้า", "Shop")}</span>
            <Link href="/upload" className="hover:text-foreground">{tr("สั่งพิมพ์จากไฟล์", "Print your file")}</Link>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LangToggle /><ThemeToggle />
          <Link href="/cart" data-testid="shop-cart" className="ml-1 inline-flex items-center gap-2 rounded-xl bg-foreground text-background px-4 py-2.5 text-sm font-medium">
            <ShoppingCart className="w-4 h-4" />{cart.count > 0 ? tr(`ตะกร้า (${cart.count})`, `Cart (${cart.count})`) : tr("ตะกร้า", "Cart")}
          </Link>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 pt-10">
        <PromoBanner compact className="mb-8" />
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">{tr("สินค้าพร้อมขาย", "Ready-made products")}</h1>
            <p className="text-muted-foreground text-lg mt-2">{tr("พิมพ์ให้หลังได้รับเงิน ราคาบนเว็บถูกกว่าใน Shopee", "Printed for you once paid, cheaper here than on Shopee")}</p>
          </div>
          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} data-testid="shop-search" autoFocus
              aria-label={tr("ค้นหาสินค้า", "Search products")}
              placeholder={tr(`ค้นหา เช่น หูฟัง, กล่อง, สีดำ`, `Search, e.g. headphone, box, black`)}
              className="w-full bg-card border border-border rounded-xl pl-11 pr-10 py-3 text-base outline-none focus:border-muted-foreground/50" />
            {q && <button type="button" onClick={() => setQ("")} aria-label={tr("ล้างคำค้นหา", "Clear search")} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"><X className="w-4 h-4" /></button>}
          </div>
        </div>

        {/* categories */}
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-5 px-5 sm:mx-0 sm:px-0 sm:flex-wrap" role="tablist" aria-label={tr("หมวดหมู่", "Categories")} data-testid="shop-categories">
          <button type="button" role="tab" aria-selected={cat === "all"} onClick={() => setCat("all")} className={chip(cat === "all")}>
            {tr("ทั้งหมด", "All")} <span className="opacity-60">{count("all")}</span>
          </button>
          {cats.map(c => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={chip(cat === c.id)} data-testid={`shop-cat-${c.id}`}>
              {lang === "EN" ? c.en : c.th} <span className="opacity-60">{count(c.id)}</span>
            </button>
          ))}
        </div>

        {/* filters + sort */}
        <div className="mt-4 mb-8 flex flex-wrap items-center gap-3 text-sm">
          <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
          <select value={price} onChange={e => setPrice(e.target.value as any)} data-testid="shop-price" aria-label={tr("ช่วงราคา", "Price range")}
            className="bg-card border border-border rounded-lg px-3 py-2">
            {PRICES.map(x => <option key={x.id} value={x.id}>{lang === "EN" ? x.en : x.th}</option>)}
          </select>
          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 cursor-pointer">
            <input type="checkbox" checked={skadis} onChange={e => setSkadis(e.target.checked)} data-testid="shop-skadis" />
            {tr("ใช้กับ IKEA SKÅDIS", "Fits IKEA SKÅDIS")}
          </label>
          <select value={sort} onChange={e => setSort(e.target.value as Sort)} data-testid="shop-sort" aria-label={tr("เรียงตาม", "Sort by")}
            className="bg-card border border-border rounded-lg px-3 py-2 sm:ml-auto">
            <option value="featured">{tr("แนะนำ", "Featured")}</option>
            <option value="price-asc">{tr("ราคาต่ำไปสูง", "Price: low to high")}</option>
            <option value="price-desc">{tr("ราคาสูงไปต่ำ", "Price: high to low")}</option>
            <option value="name">{tr("ชื่อ ก–ฮ", "Name A–Z")}</option>
          </select>
          <span className="text-muted-foreground" data-testid="shop-count">{tr(`${list.length} รายการ`, `${list.length} items`)}</span>
          {filtersOn && <button type="button" onClick={reset} className="text-muted-foreground underline hover:text-foreground" data-testid="shop-reset">{tr("ล้างตัวกรอง", "Clear filters")}</button>}
        </div>

        {products === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-96 rounded-2xl bg-muted animate-pulse" />)}
          </div>
        ) : list.length === 0 ? (
          <div className="rounded-3xl border border-border p-10 text-center space-y-4" data-testid="shop-empty">
            <Package size={36} className="mx-auto text-muted-foreground" />
            <p className="text-lg">{q.trim() ? tr(`ไม่พบสินค้าที่ตรงกับ “${q.trim()}”`, `No product matches “${q.trim()}”`) : tr("ไม่มีสินค้าในตัวกรองนี้", "Nothing matches these filters")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              {filtersOn && <button type="button" onClick={reset} className="px-5 py-3 rounded-xl border border-border">{tr("ดูสินค้าทั้งหมด", "See all products")}</button>}
              <Link href="/upload" className="px-5 py-3 rounded-xl bg-foreground text-background font-medium">{tr("สั่งพิมพ์จากไฟล์ของคุณ", "Print your own file")}</Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" data-testid="shop-grid">
            {list.map(({ p }) => <ProductCard key={p.id} p={p} th={lang !== "EN"} cfg={cfg} featured={forSkadis(p.name)} />)}
          </div>
        )}
      </main>
    </div>
  )
}
