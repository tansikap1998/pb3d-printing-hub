"use client"

import ThemeToggle from '@/components/ThemeToggle'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Upload, CheckCircle, Copy, Loader2, Clock, ShoppingBag, QrCode, ExternalLink, MessageCircle, CalendarDays, XCircle } from 'lucide-react'
import { MAX_SLIP_BYTES, SLIP_TYPES, validateSlip, STATUS_LABELS, TIMELINE, type OrderStatus } from '@/lib/orderInput'
import { DEFAULT_QUOTE_CONFIG, type QuoteConfig } from '@/lib/quoteConfig'
import { useLang, LangToggle, statusLabel, itemLabel, displayDate, storedText } from '@/lib/i18n'

const baht = (n: unknown) => `${Number(n) < 0 ? '−' : ''}฿${Math.abs(Number(n || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Order status page: progress, the confirmed quote, and payment once the shop has confirmed the price. */
export default function CheckoutPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const { lang, tr } = useLang()
  const [order, setOrder] = useState<any>(null)
  const [cfg, setCfg] = useState<QuoteConfig>(DEFAULT_QUOTE_CONFIG)
  const [loading, setLoading] = useState(true)
  const [method, setMethod] = useState<'promptpay' | 'shopee'>('promptpay')
  const [qr, setQr] = useState<string | null>(null)
  const [slipFile, setSlipFile] = useState<File | null>(null)
  const [slipPreview, setSlipPreview] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [slipError, setSlipError] = useState('')
  const [shopeeRef, setShopeeRef] = useState('')
  const [shopeeMsg, setShopeeMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Same rules as the server (/api/orders/[id]/slip) so the picker never accepts a file the upload will reject
  const SLIP_ACCEPT = Object.keys(SLIP_TYPES).join(',')
  const isPdf = slipFile?.type === 'application/pdf'

  const fetchOrder = useCallback(async (first = false) => {
    try {
      const res = await fetch(`/api/orders/${params.id}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const o = (await res.json()).order
      if (o) setOrder(o)
      else if (first) router.push('/')
    } catch (error) {
      console.error('Error fetching order', error)
      if (first) router.push('/')
    } finally {
      if (first) setLoading(false)
    }
  }, [params.id, router])

  useEffect(() => {
    fetchOrder(true)
    fetch('/api/quote-config').then(r => r.ok ? r.json() : null).then(d => { if (d?.config) setCfg(d.config) }).catch(() => {})
    // keep the status fresh while the customer waits for the shop
    const t = setInterval(() => fetchOrder(false), 30_000)
    return () => clearInterval(t)
  }, [fetchOrder])

  const status: OrderStatus | undefined = order?.status
  const canPay = status === 'pending' || status === 'awaiting_verification'

  useEffect(() => {
    if (!canPay || !cfg.payment.promptpayId) { setQr(null); return }
    fetch(`/api/orders/${params.id}/promptpay`).then(r => r.ok ? r.json() : null).then(d => setQr(d?.svg ?? null)).catch(() => setQr(null))
  }, [canPay, cfg.payment.promptpayId, params.id, order?.total_price])

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(field)
    setTimeout(() => setCopiedField(null), 2000)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow choosing the same file again after delete
    if (!file) return
    const check = validateSlip(file)
    if (!check.ok) {
      setSlipError(file.size > MAX_SLIP_BYTES ? tr('ไฟล์ใหญ่เกิน 4MB กรุณาเลือกไฟล์ใหม่', 'File is over 4 MB, please choose another') : tr('รองรับเฉพาะไฟล์ JPG, PNG, WEBP, HEIC หรือ PDF', 'Only JPG, PNG, WEBP, HEIC or PDF files'))
      return
    }
    setSlipError('')
    setSlipFile(file)
    const reader = new FileReader()
    reader.onloadend = () => setSlipPreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const handleSubmitSlip = async () => {
    if (!slipFile) return
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('file', slipFile)
      const res = await fetch(`/api/orders/${params.id}/slip`, { method: 'POST', body: fd })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || `HTTP ${res.status}`)
      }
      router.push(`/checkout/${params.id}/success`)
    } catch (error: any) {
      setSlipError(error?.message && error.message !== 'Failed to fetch' ? `${tr('อัปโหลดสลิปไม่สำเร็จ', 'Slip upload failed')}: ${error.message}` : tr('อัปโหลดสลิปไม่สำเร็จ กรุณาลองใหม่', 'Slip upload failed, please try again'))
    } finally {
      setSubmitting(false)
    }
  }

  const [receivedError, setReceivedError] = useState('')
  const confirmReceived = async () => {
    if (!confirm(tr('ยืนยันว่าได้รับงานแล้ว?', 'Confirm that you have received your order?'))) return
    setSubmitting(true); setReceivedError('')
    try {
      const res = await fetch(`/api/orders/${params.id}/received`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`)
      await fetchOrder(false)
    } catch (e: any) { setReceivedError(e.message) }
    setSubmitting(false)
  }

  const handleShopee = async () => {
    setSubmitting(true); setShopeeMsg(null)
    try {
      const res = await fetch(`/api/orders/${params.id}/shopee`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shopeeRef }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`)
      router.push(`/checkout/${params.id}/success`)
    } catch (e: any) { setShopeeMsg({ ok: false, text: e.message }) }
    setSubmitting(false)
  }

  if (loading) return <div className="min-h-screen bg-background text-foreground flex items-center justify-center">{tr('กำลังโหลด…', 'Loading…')}</div>
  if (!order) return null

  const amount = Number(order.total_price ?? 0)
  let items: { key?: string; label: string; detail?: string; amount: number }[] = []
  try { items = JSON.parse(order.price_items || '[]') } catch {}
  // Shopee charges its own delivery fee, so the shop's shipping line is left out of the Shopee units
  const shipping = Number(items.find(i => i.key === 'shipping' || (!i.key && i.label === 'ค่าจัดส่ง'))?.amount ?? 0)
  const shopeeAmount = Math.max(0, amount - shipping)
  const shopeeUnits = Math.max(1, Math.ceil(shopeeAmount / cfg.payment.shopeeUnitPrice))
  const stepIdx = status === 'cancelled' ? -1 : TIMELINE.indexOf(status as OrderStatus)
  const no = params.id.split('-')[0].toUpperCase()

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-foreground/20 pb-32">
      <nav className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl px-5 sm:px-8 py-6 sm:py-8 flex items-center justify-between border-b border-foreground/5">
        <Link href="/" className="font-header text-4xl tracking-tighter uppercase leading-none">
          PB3D<span className="text-foreground/20">HUB</span>
        </Link>
        <div className="flex items-center gap-2"><LangToggle /><ThemeToggle /></div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-base text-foreground/45">{tr('คำสั่งซื้อ', 'Order')}</p>
            <h1 className="font-semibold tracking-tight text-3xl sm:text-4xl">#{no}</h1>
            <p className="text-base text-foreground/45 mt-1">{tr('เก็บลิงก์หน้านี้ไว้ดูสถานะ หรือค้นหาจากเลขคำสั่งซื้อ + เบอร์โทรที่', 'Keep this link to check the status, or look it up by order number + phone on the')} <Link href="/track" className="underline">{tr('หน้าเช็กสถานะ', 'tracking page')}</Link></p>
            {order.customer_email_masked && (
              <p className="text-base text-foreground/45 mt-1" data-testid="email-spam-hint">
                {tr('ร้านจะแจ้งสถานะทางอีเมล', 'Status updates go to')} {order.customer_email_masked} · {tr('ไม่เห็นอีเมล? ลองดูในโฟลเดอร์สแปม แท็บโปรโมชัน หรือถังขยะ', 'No e-mail? Check your spam, promotions tab or trash')}
              </p>
            )}
          </div>
          <div className="sm:text-right" data-testid="order-status">
            <p className="text-sm text-foreground/45">{tr('สถานะ', 'Status')}</p>
            <p className={`text-xl font-semibold ${status === 'cancelled' ? 'text-red-400' : 'text-blue-500'}`}>{statusLabel(String(status), lang)}</p>
          </div>
        </div>

        {/* Timeline */}
        {status !== 'cancelled' ? (
          <ol className="grid grid-cols-8 gap-1.5 sm:gap-2" data-testid="status-timeline">
            {TIMELINE.map((s, i) => (
              <li key={s} className="flex flex-col gap-1.5" aria-current={i === stepIdx ? 'step' : undefined}>
                <div className={`h-1.5 rounded-full ${i < stepIdx ? 'bg-foreground/40' : i === stepIdx ? 'bg-blue-500' : 'bg-foreground/10'}`} />
                <span className={`hidden sm:block text-sm leading-tight ${i === stepIdx ? 'text-blue-500 font-semibold' : i < stepIdx ? 'text-foreground/55' : 'text-foreground/30'}`}>{statusLabel(s, lang)}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {status !== 'cancelled' && stepIdx >= 0 && (
          <p className="sm:hidden -mt-5 text-sm text-foreground/55">{tr(`ขั้นที่ ${stepIdx + 1} จาก ${TIMELINE.length}`, `Step ${stepIdx + 1} of ${TIMELINE.length}`)}</p>
        )}
        {status === 'cancelled' && (
          <p className="flex items-center gap-2 text-red-400"><XCircle size={16} />{tr('คำสั่งซื้อนี้ถูกยกเลิก หากมีคำถามติดต่อร้านทาง LINE', 'This order was cancelled. Questions? Contact the shop on LINE')}</p>
        )}

        {order.expected_date && status !== 'delivered' && status !== 'cancelled' && (
          <p className="flex items-center gap-2 text-base text-emerald-500" data-testid="status-expected-date">
            <CalendarDays size={15} />{tr('คาดว่าจะได้รับ', 'Expected')} {displayDate(order.expected_date, lang)}{order.rush ? tr(' (งานด่วน)', ' (rush)') : ''}
          </p>
        )}
        {order.tracking_number && (
          <p className="text-base" data-testid="status-tracking">{tr('เลขพัสดุ', 'Tracking number')}: <b className="font-mono">{order.tracking_number}</b></p>
        )}
        {status === 'shipped' && (
          <section className="rounded-[2rem] border border-emerald-500/30 bg-emerald-500/[0.06] p-6 space-y-3" data-testid="confirm-received">
            <p className="font-semibold">{order.shipping_method === 'pickup' ? tr('งานพร้อมให้มารับที่ร้านแล้ว', 'Your order is ready for pickup') : tr('ร้านจัดส่งงานแล้ว', 'Your order has been shipped')}</p>
            <p className="text-base text-foreground/60">{tr('ได้รับงานเรียบร้อยแล้ว กดยืนยันด้านล่างได้เลย ร้านจะได้ปิดออเดอร์นี้', 'Got it? Confirm below so the shop can close this order')}</p>
            <button onClick={confirmReceived} disabled={submitting} data-testid="received-button"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-base font-semibold disabled:opacity-40">
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle size={15} />}{tr('ได้รับสินค้าแล้ว', 'I received it')}
            </button>
            {receivedError && <p role="alert" className="text-sm text-red-400">{receivedError}</p>}
          </section>
        )}
        {status === 'delivered' && (
          <p className="text-base text-emerald-500 flex items-center gap-2" data-testid="received-done"><CheckCircle size={15} />{tr('ได้รับงานแล้ว ขอบคุณที่ใช้บริการ PB3D', 'Received. Thank you for choosing PB3D')}</p>
        )}
        {order.shop_note && (
          <p className="text-base bg-blue-500/10 border border-blue-500/20 rounded-2xl px-4 py-3" data-testid="shop-note">{tr('ข้อความจากร้าน', 'Message from the shop')}: {order.shop_note}</p>
        )}

        {/* Order summary */}
        <section data-testid="order-summary" className="rounded-[2rem] border border-foreground/10 bg-foreground/[0.03] p-6 sm:p-8">
          <h2 className="font-semibold tracking-tight text-2xl mb-5">{tr('สรุปคำสั่งซื้อ', 'Order summary')}</h2>
          <dl className="grid md:grid-cols-2 gap-x-10 text-base">
            {[
              [tr('ผู้สั่งซื้อ', 'Customer'), order.customer_name],
              [tr('เบอร์โทร', 'Phone'), order.customer_phone_masked],
              [tr('ไฟล์', 'File'), order.file_name],
              [tr('วัสดุ / สี', 'Material / colour'), [order.material, storedText(order.color, lang)].filter(Boolean).join(' · ')],
              [tr('จำนวน', 'Quantity'), order.quantity ? `${order.quantity} ${tr('ชิ้น', 'pcs')}` : ''],
              ['Infill / Layer', order.infill !== undefined && order.infill !== null ? `${order.infill}% · ${Number(order.layer_height).toFixed(2)} mm` : ''],
              [tr('บริการเสริม', 'Extras'), storedText(order.addons, lang)],
              [tr('รับสินค้า', 'Delivery'), order.shipping_method === 'postal' ? tr('จัดส่งพัสดุ', 'By post') : order.shipping_method === 'pickup' ? tr('รับที่ร้าน', 'Pickup at the shop') : ''],
            ].filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-foreground/10 py-3">
                <dt className="text-foreground/50 shrink-0">{k}</dt>
                <dd className="font-medium text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
          {items.length > 0 && (
            <div className="mt-5 space-y-1.5 text-base" data-testid="status-items">
              {items.map((it, i) => (
                <div key={i} className="flex justify-between gap-4">
                  <span className="text-foreground/60">{itemLabel(it, lang)}</span><span>{baht(it.amount)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-5 flex justify-between items-baseline">
            <span className="text-foreground/50 text-base">{status === 'reviewing' ? tr('ราคาประมาณการ', 'Estimated price') : tr('ยอดชำระ', 'Amount to pay')}</span>
            <span className="font-semibold text-2xl" data-testid="status-total">{baht(amount)}</span>
          </div>
        </section>

        {/* Waiting for the shop */}
        {status === 'reviewing' && (
          <section className="rounded-[2rem] border border-sky-400/30 bg-sky-400/[0.06] p-6 sm:p-8 space-y-3" data-testid="awaiting-review">
            <p className="flex items-center gap-2 font-semibold text-xl"><Clock size={18} />{tr('ร้านกำลังตรวจไฟล์และยืนยันราคา', 'The shop is checking your file and price')}</p>
            <p className="text-base text-foreground/60">
              {tr('ราคาที่เห็นเป็นราคาประมาณการจากไฟล์ ร้านจะตรวจไฟล์แล้วยืนยันราคาจริงก่อน เมื่อยืนยันแล้วจะแจ้งทางอีเมล (ถ้าให้อีเมลไว้ ถ้าไม่เห็นให้ลองดูในสแปม) และหน้านี้จะเปิดให้ชำระเงิน',
                'This price is an estimate from your file. The shop checks the file and confirms the final price first; you will get an e-mail (if you left one — check spam too) and this page will open for payment.')}
            </p>
            {cfg.contact.lineUrl && (
              <a href={cfg.contact.lineUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-base text-emerald-500 border border-emerald-500/40 rounded-xl px-4 py-2">
                <MessageCircle size={14} />{tr('ทักร้านทาง LINE', 'Chat with the shop on LINE')}
              </a>
            )}
          </section>
        )}

        {/* Payment */}
        {canPay && (
          <section className="space-y-5" data-testid="payment">
            <div className="flex flex-wrap gap-2" role="tablist">
              <button role="tab" aria-selected={method === 'promptpay'} onClick={() => setMethod('promptpay')} data-testid="pay-promptpay"
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl border text-base font-medium ${method === 'promptpay' ? 'bg-foreground text-background border-foreground' : 'border-foreground/15 text-foreground/60'}`}>
                <QrCode size={15} />{tr('PromptPay / โอนเงิน', 'PromptPay / bank transfer')}
              </button>
              {cfg.payment.shopeeEnabled && order.technology !== 'SHOP' && (
                <button role="tab" aria-selected={method === 'shopee'} onClick={() => setMethod('shopee')} data-testid="pay-shopee"
                  className={`flex items-center gap-2 px-5 py-3 rounded-2xl border text-base font-medium ${method === 'shopee' ? 'bg-orange-500 text-white border-orange-500' : 'border-foreground/15 text-foreground/60'}`}>
                  <ShoppingBag size={15} />{tr('สั่งผ่าน Shopee', 'Pay via Shopee')}
                </button>
              )}
            </div>

            {method === 'promptpay' ? (
              <div className="grid lg:grid-cols-2 gap-8">
                <div className="bg-foreground/5 border border-foreground/10 rounded-[2rem] p-6 sm:p-10 space-y-6">
                  <p className="font-header text-4xl sm:text-5xl font-bold tracking-tighter break-all">{baht(amount)}</p>
                  {qr && (
                    <div className="flex flex-col items-center gap-2" data-testid="promptpay-qr">
                      <div className="bg-white p-3 rounded-2xl w-60 h-60 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qr }} />
                      <p className="text-sm text-foreground/50">{tr('สแกนด้วยแอปธนาคารได้เลย ยอดเงินใส่ไว้ให้แล้ว', 'Scan with your banking app; the amount is filled in')}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-4 font-medium">
                    <div className="flex items-center justify-between py-3 border-b border-foreground/10">
                      <p className="text-base text-foreground/60">{tr('ธนาคาร', 'Bank')}</p><p className="text-lg font-semibold">{cfg.payment.bankName}</p>
                    </div>
                    <div className="flex items-center justify-between py-3 border-b border-foreground/10">
                      <p className="text-base text-foreground/60">{tr('ชื่อบัญชี', 'Account name')}</p><p className="text-lg font-semibold">{cfg.payment.accountName}</p>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <p className="text-base text-foreground/60">{tr('เลขที่บัญชี', 'Account number')}</p>
                      <div className="flex items-center gap-3">
                        <p className="text-xl font-bold tracking-widest">{cfg.payment.bankAccount}</p>
                        <button onClick={() => copyToClipboard(cfg.payment.bankAccount, 'account')} aria-label={tr('คัดลอกเลขบัญชี', 'Copy account number')}
                          className="p-2 hover:bg-foreground/10 rounded-lg text-foreground/40 hover:text-foreground">
                          {copiedField === 'account' ? <CheckCircle className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Slip Upload */}
                <div className="bg-foreground/[0.02] border border-foreground/10 rounded-[2rem] p-6 sm:p-10 flex flex-col">
                  <h2 className="font-semibold tracking-tight text-2xl mb-2">{tr('แนบสลิป', 'Attach your slip')}</h2>
                  <p className="text-sm text-foreground/40 mb-6">JPG, PNG, WEBP, HEIC, PDF • {tr('ไม่เกิน 4MB', 'max 4 MB')}</p>
                  <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-foreground/10 rounded-[2rem] p-8 relative overflow-hidden group hover:border-foreground/30 transition-all">
                    <input ref={fileInputRef} data-testid="slip-input" type="file" accept={SLIP_ACCEPT} onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer z-20" />
                    {slipPreview ? (
                      <div className="absolute inset-0 bg-neutral-900">
                        {isPdf ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-foreground/70">
                            <Upload className="w-10 h-10" /><span className="text-base break-all px-6 text-center">{slipFile?.name}</span>
                          </div>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={slipPreview} alt="Slip preview" className="w-full h-full object-contain" />
                        )}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 z-30">
                          <button onClick={(e) => { e.preventDefault(); fileInputRef.current?.click() }} className="text-base bg-foreground text-background px-5 py-2.5 rounded-xl">{tr('เปลี่ยน', 'Replace')}</button>
                          <button onClick={(e) => { e.preventDefault(); setSlipFile(null); setSlipPreview(null) }} className="text-base bg-red-500 text-white px-5 py-2.5 rounded-xl">{tr('ลบ', 'Delete')}</button>
                        </div>
                        <div className="absolute top-4 right-4 bg-green-500 rounded-full p-1"><CheckCircle className="w-4 h-4 text-white" /></div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center text-foreground/30 group-hover:text-foreground/60">
                        <Upload className="w-10 h-10 mb-3" /><span className="text-sm">{tr('คลิกหรือลากรูปสลิปมาวาง', 'Click or drag your slip here')}</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-auto pt-6">
                    {slipError && <p role="alert" className="text-red-400 text-sm mb-4">{slipError}</p>}
                    {status === 'awaiting_verification' && (
                      <p className="text-emerald-400 text-sm mb-4">{tr('ได้รับหลักฐานการชำระแล้ว รอร้านตรวจสอบ อัปโหลดใหม่ได้หากต้องการเปลี่ยน', 'Payment proof received, the shop is checking it. You can upload a new one to replace it.')}</p>
                    )}
                    <button onClick={handleSubmitSlip} disabled={!slipPreview || submitting}
                      className={`w-full py-5 rounded-xl text-lg font-semibold flex items-center justify-center gap-4 ${
                        !slipPreview || submitting ? 'bg-foreground/10 text-foreground/40 cursor-not-allowed' : 'bg-foreground text-background hover:bg-foreground/80 font-semibold'}`}>
                      {submitting ? <><Loader2 className="w-5 h-5 animate-spin" />{tr('กำลังส่ง…', 'Sending…')}</> : tr('ยืนยันการชำระเงิน', 'Confirm payment')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[2rem] border border-orange-400/30 bg-orange-500/[0.06] p-6 sm:p-10 space-y-4 max-w-2xl" data-testid="shopee-payment">
                <p className="text-xl">{tr('กดสั่งสินค้า', 'Order the product')} <b>“{tr('บริการพิมพ์ 3D ชิ้นละ', '3D printing service, per unit')} ฿{cfg.payment.shopeeUnitPrice}”</b> {tr('จำนวน', 'quantity')} <b className="text-orange-500 text-2xl" data-testid="shopee-pay-units">{shopeeUnits} {tr('ชิ้น', 'units')}</b></p>
                <p className="text-base text-foreground/55" data-testid="shopee-pay-calc">
                  {shipping > 0 ? <>{baht(amount)} − {tr('ค่าส่ง', 'shipping')} {baht(shipping)} = {baht(shopeeAmount)} → </> : <>{baht(shopeeAmount)} → </>}
                  ÷ {cfg.payment.shopeeUnitPrice} = {shopeeUnits} {tr('ชิ้น', 'units')} ({tr('ยอดใน Shopee', 'Shopee total')} ฿{(shopeeUnits * cfg.payment.shopeeUnitPrice).toLocaleString()} + {tr('ค่าส่งตามที่ Shopee คิด', "Shopee's own shipping fee")}
                  {shipping > 0 ? tr(' แทนค่าส่งของร้าน', " instead of the shop's") : ''})
                </p>
                {cfg.payment.shopeeUrl && (
                  <a href={cfg.payment.shopeeUrl} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-base font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-xl px-5 py-3">
                    {tr('ไปที่ Shopee', 'Go to Shopee')} <ExternalLink size={14} />
                  </a>
                )}
                <div className="pt-2 space-y-2">
                  <label className="text-base text-foreground/60 block" htmlFor="shopee-ref">{tr('สั่งแล้ว ใส่เลขคำสั่งซื้อ Shopee เพื่อให้ร้านจับคู่กับงานนี้', 'Ordered? Enter the Shopee order number so the shop can match it to this job')}</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input id="shopee-ref" value={shopeeRef} onChange={e => setShopeeRef(e.target.value)} placeholder={tr('เช่น 2611280ABCDEF', 'e.g. 2611280ABCDEF')} data-testid="shopee-ref"
                      className="flex-1 bg-foreground/[0.04] border border-foreground/10 rounded-xl px-4 py-3 text-base outline-none focus:border-orange-400/60" />
                    <button onClick={handleShopee} disabled={shopeeRef.trim().length < 4 || submitting} data-testid="shopee-submit"
                      className="px-5 py-3 rounded-xl bg-foreground text-background text-base font-medium disabled:opacity-40">
                      {submitting ? tr('กำลังส่ง…', 'Sending…') : tr('แจ้งร้านว่าสั่งแล้ว', 'Tell the shop')}
                    </button>
                  </div>
                  {shopeeMsg && <p className={`text-sm ${shopeeMsg.ok ? 'text-emerald-400' : 'text-red-400'}`} role="alert">{shopeeMsg.text}</p>}
                  {order.payment_method === 'shopee' && order.shopee_ref && <p className="text-sm text-emerald-400">{tr('แจ้งเลข Shopee แล้ว', 'Shopee number sent')}: {order.shopee_ref}</p>}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
