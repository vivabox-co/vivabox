"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Package, CheckCircle2, Truck, Mail, PenLine, Send, Loader2, ArrowRight, MessageCircle, Clock, AlertCircle } from "lucide-react"
import CheckoutProgress from "../CheckoutProgress"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { MESSAGE_MAX_LENGTH, SIGNATURE_MAX_LENGTH, messageOverflow, signatureText } from "@/features/checkout/personalMessage"
import { paymentReference } from "@/services/manualPayment"
import { whatsappLink } from "@/utils/whatsappLink"
import { orderPath } from "@/features/order-tracking/orderLink"
import PersonalMessageForm from "../components/PersonalMessageForm"
import PerBoxMessageForm, { resolveCaja, type CajaDraft } from "../components/PerBoxMessageForm"
import MessageCardPreview from "../components/MessageCardPreview"
import GiftReady, { GiftList } from "../components/GiftLinks"
import GiftLetterPreview from "../components/GiftLetterPreview"
import DigitalMessageForm, { GiftPills } from "../components/DigitalMessageForm"
import type { GiftLink } from "@/features/checkout/digitalGifts"

type OrderSnapshot = {
  isGift: boolean
  isPhysical: boolean
  destinationName: string
  destinationContact: string
  address: string
  city: string
  quantity: number
}

type SavedCard = { para?: string; mensaje: string; firma: string; corazon: boolean }

// writing: form open · saved / already: message locked in · skipped: left empty
type MessagePhase = "writing" | "saved" | "already" | "skipped"

// paid: pago confirmado · verifying: pago Bre-B avisado, el equipo lo revisa en
// Bancolombia · rejected: el equipo no lo encontró ("No llegó")
type PaymentPhase = "paid" | "verifying" | "rejected"

const STATUS_POLL_INTERVAL_MS = 5000
const LINKS_TIMEOUT_MS = 15000
// Lo que tarda el sobre en cerrarse, con un instante para verlo cerrado.
const ENVELOPE_CLOSE_MS = 2000

export default function SuccessPage() {
  return (
    <Suspense fallback={null}>
      <SuccessPageContent />
    </Suspense>
  )
}

function SuccessPageContent() {
  const searchParams = useSearchParams()
  const ventaId = searchParams.get("ventaId") || ""
  const pending = searchParams.get("pending") === "1"
  const slug = searchParams.get("slug") || ""
  // Botón "Copiar link" del correo: los links se muestran aunque el mensaje
  // aún no esté escrito.
  const fromEmailLinks = searchParams.get("enviar") === "1"

  // En modo pending el cliente llega apenas toca "Ya hice el pago": escribe su
  // mensaje mientras el equipo verifica, y esta página detecta la confirmación.
  const [payment, setPayment] = useState<PaymentPhase>(pending ? "verifying" : "paid")

  const hasHydrated = useCheckoutStore(s => s.hasHydrated)
  const reset = useCheckoutStore(s => s.reset)
  // reset() devuelve hasHydrated a false: lo que pide datos de la venta se
  // queda con el primer true, o se cancelaría al vaciar el carrito.
  const [ready, setReady] = useState(hasHydrated)
  if (hasHydrated && !ready) setReady(true)

  // Snapshot taken once the store has hydrated and right before it is reset,
  // so the nav cart badge clears while this page keeps its recap.
  const [order, setOrder] = useState<OrderSnapshot | null>(null)
  const startedRef = useRef(false)

  const [phase, setPhase] = useState<MessagePhase>("writing")
  const [mensaje, setMensaje] = useState("")
  const [firma, setFirma] = useState("")
  const [corazon, setCorazon] = useState(false)
  // Une entrée par carte enregistrée (une seule en message commun).
  const [savedCards, setSavedCards] = useState<SavedCard[] | null>(null)

  // Plusieurs boîtes : un message pour toutes par défaut, ou un par boîte.
  const [serverQuantity, setServerQuantity] = useState<number | null>(null)
  const [perBox, setPerBox] = useState(false)
  const [cajas, setCajas] = useState<CajaDraft[]>([])
  const [showErrors, setShowErrors] = useState(false)
  const [previewIndex, setPreviewIndex] = useState(0)

  const [loading, setLoading] = useState(false)
  const isSubmittingRef = useRef(false)

  // Venta digital: el formato y los links de regalo vienen del servidor (la
  // página también se abre en frío desde el correo). Los links solo llegan
  // con el pago confirmado, y se vuelven a pedir al guardar el mensaje para
  // traer el nombre de quien recibe.
  const [gifts, setGifts] = useState<{ digital: boolean; links: GiftLink[] } | null>(null)
  const [para, setPara] = useState("")

  // Se reintenta mientras no haya respuesta (red, servidor) o falten los links
  // de una venta pagada. Cada intento espera al anterior: uno lento no se pisa.
  useEffect(() => {
    if (!ready || !ventaId) return
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined

    async function load() {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), LINKS_TIMEOUT_MS)
      let done = false
      try {
        const res = await fetch(`/api/checkout/regalos?ventaId=${encodeURIComponent(ventaId)}`, { signal: controller.signal })
        const data = await res.json()
        if (cancelled) return
        if (data.ok && Array.isArray(data.links)) {
          setGifts({ digital: data.digital === true, links: data.links })
          done = data.digital !== true || data.links.length > 0 || payment !== "paid"
        }
      } catch {
        // El siguiente intento lo reintenta.
      } finally {
        clearTimeout(timeout)
      }
      if (!cancelled && !done) retry = setTimeout(load, STATUS_POLL_INTERVAL_MS)
    }

    load()
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [ready, ventaId, payment, phase])

  // Snapshot of the order, taken once after hydration and always before the
  // store is reset (that happens only once the payment is confirmed).
  useEffect(() => {
    if (!hasHydrated || startedRef.current) return
    startedRef.current = true

    const s = useCheckoutStore.getState()
    const isGift = s.deliveryDestination === "recipient"

    setOrder({
      isGift,
      isPhysical: s.deliveryMethod !== "digital",
      destinationName: isGift ? s.recipientName : s.buyerName,
      destinationContact: isGift ? s.recipientPhone : s.buyerPhone,
      address: s.address,
      city: s.city,
      quantity: s.ventaId === ventaId ? s.quantity : 1,
    })
    setFirma((s.buyerName || "").slice(0, SIGNATURE_MAX_LENGTH))
  }, [hasHydrated, ventaId])

  // The number of boxes comes from the order itself: the cart is emptied once
  // the payment is confirmed, and the Bre-B email link opens this page cold.
  useEffect(() => {
    if (!ready || !ventaId) return
    let cancelled = false

    fetch(`/api/checkout/message?ventaId=${encodeURIComponent(ventaId)}`)
      .then(res => res.json())
      .then(data => {
        if (cancelled || !data.ok) return
        if (Number.isInteger(data.quantity) && data.quantity > 0) setServerQuantity(data.quantity)
        // Página reabierta con el mensaje ya guardado: nada que escribir.
        if (data.written === true) setPhase(current => (current === "writing" ? "already" : current))
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [ready, ventaId])

  // The payment already completes the venta on its own; this call is only a
  // safety net (idempotent), then the checkout store is cleared. It waits for
  // a confirmed payment: a Bre-B venta under review must stay reserved.
  const completedRef = useRef(false)
  useEffect(() => {
    if (!hasHydrated || !ventaId || payment !== "paid" || completedRef.current) return
    completedRef.current = true

    fetch("/api/checkout/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ventaId }),
    })
      .then(res => res.json())
      .then(data => { if (data.ok) reset() })
      .catch(() => {})
  }, [hasHydrated, ventaId, payment, reset])

  // Bre-B: ask every few seconds whether the team confirmed (or couldn't find)
  // the payment. Stops as soon as it is paid.
  useEffect(() => {
    if (!pending || !ventaId || payment === "paid") return

    let cancelled = false

    async function check() {
      try {
        const res = await fetch("/api/checkout/manual-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ventaId, action: "status" }),
        })
        const data = await res.json()
        if (cancelled || !data.ok) return

        if (data.status === "paid") setPayment("paid")
        else if (data.status === "rejected") setPayment("rejected")
        else setPayment("verifying")
      } catch {
        // Sin conexión un momento: el siguiente intento lo reintenta.
      }
    }

    check()
    const interval = setInterval(check, STATUS_POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [pending, ventaId, payment])

  const quantity = serverQuantity ?? order?.quantity ?? 1
  const common = { mensaje, firma, corazon }
  const boxes = cajas.map(caja => resolveCaja(caja, common))
  const drafts: CajaDraft[] = Array.from({ length: quantity }, (_, i) => cajas[i] ?? { para: "", mensaje: null, firma: null, corazon: null })
  const missingPara = perBox && drafts.some(caja => !caja.para.trim())

  function personalize() {
    // Keep what was already typed per box if the buyer comes back to it.
    setCajas(prev =>
      Array.from({ length: quantity }, (_, i) => prev[i] ?? { para: "", mensaje: null, firma: null, corazon: null }),
    )
    setPreviewIndex(0)
    setPerBox(true)
  }

  function updateCaja(index: number, patch: Partial<CajaDraft>) {
    setCajas(prev =>
      Array.from({ length: Math.max(quantity, prev.length) }, (_, i) => {
        const caja = prev[i] ?? { para: "", mensaje: null, firma: null, corazon: null }
        return i === index ? { ...caja, ...patch } : caja
      }),
    )
  }

  const digital = gifts?.digital ?? (order ? !order.isPhysical : false)

  // Digital con mensaje recién guardado: se ve el sobre cerrarse y después
  // llega la página de los links.
  const [envelopeClosed, setEnvelopeClosed] = useState(false)
  const closingEnvelope = digital && phase === "saved" && !envelopeClosed
  const envelopeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!closingEnvelope) return
    envelopeRef.current?.scrollIntoView?.({ block: "center", behavior: "smooth" })
    const timer = setTimeout(() => setEnvelopeClosed(true), ENVELOPE_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [closingEnvelope])

  const giftReady = digital && phase !== "writing" && !closingEnvelope && !!ventaId && payment !== "rejected"
  useEffect(() => {
    if (giftReady) window.scrollTo(0, 0)
  }, [giftReady])

  // The message can only be written now, once: saving or skipping both lock it.
  async function handleMessage(withMessage: boolean) {
    if (isSubmittingRef.current || !ventaId) return
    const sendBoxes = withMessage && perBox
    if (sendBoxes) {
      if (missingPara) {
        setShowErrors(true)
        const first = drafts.findIndex(caja => !caja.para.trim())
        setPreviewIndex(first)
        document.getElementById(digital ? "para" : `para-${first + 1}`)?.focus()
        return
      }
      if (boxes.some(box => messageOverflow(box.mensaje) > 0)) return
    } else if (withMessage && messageOverflow(mensaje) > 0) return

    isSubmittingRef.current = true
    setLoading(true)

    try {
      const text = withMessage && !perBox ? mensaje.trim() : ""
      // Digital, mismo mensaje para varios: con al menos un nombre escrito, se
      // guarda una entrada por regalo para que cada link lleve su nombre.
      const sendNamed = digital && !perBox && quantity > 1 && !!text && drafts.some(caja => caja.para.trim())
      const cards: SavedCard[] = sendBoxes
        ? boxes.map(box => ({ para: box.para.trim(), mensaje: box.mensaje.trim(), firma: box.firma.trim(), corazon: box.corazon }))
        : sendNamed
          ? drafts.map(caja => ({ para: caja.para.trim(), mensaje: text, firma: firma.trim(), corazon }))
          : text
            ? [{ mensaje: text, firma: firma.trim(), corazon, ...(digital && quantity === 1 && { para: para.trim() }) }]
            : []

      const body = sendBoxes || sendNamed
        ? {
            ventaId,
            cajas: cards.map(card => ({
              para: card.para,
              mensaje: card.mensaje,
              de: card.mensaje ? signatureText(card.firma, card.corazon) : "",
            })),
          }
        : {
            ventaId,
            mensaje: text,
            de: text ? signatureText(firma, corazon) : "",
            ...(digital && withMessage && para.trim() && { para: para.trim() }),
          }

      const res = await fetch("/api/checkout/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()

      if (data.ok) {
        if (cards.some(card => card.mensaje)) {
          setSavedCards(cards)
          setPreviewIndex(sendBoxes ? Math.max(0, cards.findIndex(card => card.mensaje)) : 0)
          setPhase("saved")
        } else {
          setPhase("skipped")
        }
      } else if (data.error === "ALREADY_SET") {
        setPhase("already")
      } else {
        alert(data.error || "Error")
      }
    } catch {
      alert("Error")
    } finally {
      setLoading(false)
      isSubmittingRef.current = false
    }
  }

  const isGift = digital || (order?.isGift ?? false)
  const writing = phase === "writing" && !!ventaId
  const showCard = writing || savedCards !== null
  const reference = ventaId ? paymentReference(ventaId) : ""
  const comprobanteLink = whatsappLink(`Hola Vivabox, ya hice mi pago. Referencia ${reference}. Te envío el comprobante.`)
  const payHref = slug && useCheckoutStore.getState().ventaId === ventaId ? `/checkout/${slug}/pago` : "/cajas"

  // Card shown in the preview: while writing, the common message or the chosen
  // box; once saved, the saved card (or the chosen box).
  const savedPerBox = (savedCards?.length ?? 0) > 1
  const previewCards: SavedCard[] = writing
    ? perBox
      ? boxes
      : [common]
    : savedCards ?? []
  const shownIndex = Math.min(previewIndex, Math.max(0, previewCards.length - 1))
  const shownCard = previewCards[shownIndex] ?? { mensaje: "", firma: "", corazon: false }
  const previewChoices = previewCards.length > 1
    ? previewCards.map((card, i) => card.para?.trim() || `Caja ${i + 1}`)
    : []

  // Vivabox digital: la carta que verá quien recibe, mientras se escribe y ya guardada.
  const giftIndex = Math.min(previewIndex, quantity - 1)
  const giftCard: SavedCard | null = !digital
    ? null
    : writing
      ? quantity > 1
        ? perBox
          ? resolveCaja(drafts[giftIndex], common)
          : { ...common, para: drafts[giftIndex].para }
        : { ...common, para }
      : savedCards?.[Math.min(previewIndex, savedCards.length - 1)] ?? null
  const giftChoices: CajaDraft[] = writing
    ? quantity > 1 && (perBox || drafts.some(caja => caja.para.trim())) ? drafts : []
    : savedPerBox && savedCards
      ? savedCards.map(card => ({ para: card.para ?? "", mensaje: null, firma: null, corazon: null }))
      : []
  const waitingLink = writing && (
    <p className="text-[13px] text-[#6B6B6B] text-center pt-1">
      {payment === "paid"
        ? quantity > 1 ? "Tus links de regalo aparecen apenas guardes tu mensaje." : "Tu link de regalo aparece apenas guardes tu mensaje."
        : "Tu link de regalo aparece apenas confirmemos tu pago."}
    </p>
  )
  // Los links solo aparecen con el mensaje guardado (o saltado): así nadie
  // envía su regalo sin el mensaje. Salvo si viene a buscarlos desde el correo.
  const readyLinks = payment === "paid" && gifts && gifts.links.length > 0 ? gifts.links : null
  const linksBlock = readyLinks && writing && fromEmailLinks && (
    <section aria-labelledby="gift-links-title" className="space-y-3">
      <div className="px-1 space-y-1">
        <h2 id="gift-links-title" className="font-semibold text-ink">
          {readyLinks.length > 1 ? "Tus links de regalo" : "Tu link de regalo"}
        </h2>
        <p className="text-sm text-[#6B6B6B]">Te recomendamos escribir tu mensaje antes de enviarlo.</p>
      </div>
      <GiftList ventaId={ventaId} quantity={quantity} links={readyLinks} />
    </section>
  )
  const closing = (
    <>
      <p className="text-center text-sm text-[#6B6B6B]">
        Gracias por elegir Vivabox. Ahora empieza la mejor parte.
      </p>

      <Link href="/" className="vb-btn-primary w-full h-12">
        Seguir comprando
        <ArrowRight size={18} strokeWidth={2} className="vb-cta-icon" />
      </Link>
    </>
  )

  const tooLong = perBox
    ? boxes.some(box => messageOverflow(box.mensaje) > 0)
    : messageOverflow(mensaje) > 0

  const messageActions = (
    <div className="space-y-1">
      <button
        onClick={() => handleMessage(true)}
        disabled={loading || (!perBox && !mensaje.trim()) || tooLong}
        className="vb-btn-primary w-full h-12 disabled:opacity-60"
      >
        {loading ? (
          <>
            Guardando...
            <Loader2 size={18} strokeWidth={2} className="animate-spin" />
          </>
        ) : (
          <>
            {perBox ? "Guardar mensajes" : "Guardar mensaje"}
            <ArrowRight size={18} strokeWidth={2} className="vb-cta-icon" />
          </>
        )}
      </button>

      {tooLong && (
        <p className="text-xs text-accent-red text-center pt-1 lg:hidden">
          {perBox ? "Un mensaje no cabe en su tarjeta: acórtalo un poco." : "Tu mensaje no cabe en la tarjeta: acórtalo un poco."}
        </p>
      )}

      {showErrors && missingPara && (
        <p className="text-xs text-accent-red text-center pt-1">Falta escribir para quién es alguna caja.</p>
      )}

      <button
        onClick={() => handleMessage(false)}
        disabled={loading}
        className="w-full text-sm text-[#6B6B6B] py-1.5 hover:text-ink transition"
      >
        {perBox ? "Continuar sin mensajes" : "Continuar sin mensaje"}
      </button>
    </div>
  )

  if (giftReady) {
    return (
      <>
        <CheckoutProgress current="enviar" completed={payment === "paid"} />
        <GiftReady paid={payment === "paid"} reference={reference} ventaId={ventaId} quantity={quantity} links={readyLinks} messages={savedCards} />
      </>
    )
  }

  return (
    <>
      <CheckoutProgress current="enviar" completed={!writing && payment === "paid"} />

      <div className={`${(digital ? writing || !!giftCard : showCard) ? "max-w-[1040px]" : "max-w-[520px]"} mx-auto py-8 px-4 space-y-6 ${writing ? "pb-32 lg:pb-12" : "pb-12"}`}>

        {/* HEADER */}
        {payment === "paid" && (
          <div className="text-center space-y-3">
            <div className="mx-auto w-14 h-14 rounded-full bg-green-50 flex items-center justify-center animate-check-pop">
              <CheckCircle2 size={30} strokeWidth={2} className="text-green-700" />
            </div>
            <div className="space-y-1">
              <p className="text-sm text-green-700 font-semibold uppercase tracking-wide">Pago confirmado</p>
              <h1 className="text-2xl font-semibold text-ink flex items-center justify-center gap-2">
                <Package size={20} strokeWidth={1.75} className="text-primary" />
                {isGift ? "Tu regalo está listo" : "Tu Vivabox está lista"}
              </h1>
            </div>
          </div>
        )}

        {payment === "verifying" && (
          <div className="text-center space-y-3">
            <div className="mx-auto w-14 h-14 rounded-full bg-black/[0.04] flex items-center justify-center">
              <Clock size={28} strokeWidth={2} className="text-primary" />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm text-primary font-semibold uppercase tracking-wide">Verificando tu pago</p>
              <h1 className="text-2xl font-semibold text-ink">Ya casi está tu Vivabox</h1>
              <p className="text-sm text-[#6B6B6B] max-w-md mx-auto">
                Lo confirmamos nosotros mismos en Bancolombia. Mientras tanto, escribe tu mensaje personal: no tienes que esperar. Te escribimos por correo apenas lo veamos.
              </p>
            </div>
            <div className="vb-panel inline-block !px-5 !py-2.5 text-sm text-ink">
              Referencia <span className="font-semibold tabular-nums">{reference}</span>
            </div>
          </div>
        )}

        {payment === "rejected" && (
          <div className="vb-card p-5 space-y-3 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-black/[0.04] flex items-center justify-center">
              <AlertCircle size={26} strokeWidth={2} className="text-primary" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold text-ink">Aún no vemos tu pago</h1>
              <p className="text-sm text-[#6B6B6B] max-w-md mx-auto">
                Revisamos Bancolombia y no lo encontramos todavía. A veces el banco tarda en reflejarlo, o el monto no coincide. Tu pedido sigue reservado y tu mensaje queda guardado.
              </p>
              <p className="text-xs text-[#6B6B6B]">Referencia <span className="font-semibold tabular-nums">{reference}</span></p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <a
                href={comprobanteLink}
                target="_blank"
                rel="noopener noreferrer"
                className="vb-btn-primary h-11 px-5 text-sm inline-flex items-center gap-2"
              >
                <MessageCircle size={16} strokeWidth={2} />
                Enviar comprobante por WhatsApp
              </a>
              <Link href={payHref} className="vb-btn-soft h-11 px-5 text-sm inline-flex items-center">
                Volver al pago
              </Link>
            </div>
          </div>
        )}

        {/* Desktop: rows share the same two columns, so each left block has its
            right-hand neighbour at the same level (cards stretch to equal height). */}
        <div className={`grid gap-6 ${(digital ? writing || !!giftCard : showCard) ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-8" : ""}`}>

          {/* ROW 1 — links de regalo y confirmación | destination */}
          <div className="space-y-6">
          {linksBlock}
          <div className="vb-card p-5 space-y-3">
            {payment === "paid" ? (
              <>
                <div className="flex items-center gap-2 text-sm text-ink/80">
                  <Mail size={16} strokeWidth={2} className="text-primary shrink-0" />
                  Te enviamos la confirmación por correo
                </div>
                <div className="flex items-center gap-2 text-sm text-ink/80">
                  {!digital
                    ? <Package size={16} strokeWidth={2} className="text-primary shrink-0" />
                    : writing
                      ? <PenLine size={16} strokeWidth={2} className="text-primary shrink-0" />
                      : <Send size={16} strokeWidth={2} className="text-primary shrink-0" />}
                  {!digital ? "Estamos preparando tu Vivabox" : writing ? "Escribe tu mensaje y después lo envías por WhatsApp" : "Ya la puedes enviar por WhatsApp"}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm text-ink/80">
                  <Mail size={16} strokeWidth={2} className="text-primary shrink-0" />
                  Te enviamos un correo con tu referencia
                </div>
                <div className="flex items-center gap-2 text-sm text-ink/80">
                  <Clock size={16} strokeWidth={2} className="text-primary shrink-0" />
                  {payment === "verifying" ? "Estamos verificando tu pago" : "Revisando tu pago con el banco"}
                </div>
              </>
            )}
            {payment === "paid" && order?.isPhysical && !digital && (
              <div className="flex items-center gap-2 text-sm text-ink/80">
                <Truck size={16} strokeWidth={2} className="text-primary shrink-0" />
                Te avisaremos con las novedades del envío
              </div>
            )}
            {/* `gifts` viene del servidor: solo una venta física confirmada tiene seguimiento. */}
            {payment === "paid" && gifts?.digital === false && (
              <Link href={orderPath(ventaId)} className="vb-btn-soft w-full h-11 text-sm">
                Seguir mi pedido
              </Link>
            )}
          </div>
          </div>

          {order && order.destinationName && !digital ? (
            <div className="vb-card p-5 space-y-1.5">
              <p className="font-semibold text-sm text-ink">Se envía a</p>
              <p className="text-sm text-[#6B6B6B]">
                {order.destinationName}{order.destinationContact ? ` · ${order.destinationContact}` : ""}
              </p>
              {order.isPhysical && (
                <p className="text-sm text-[#6B6B6B]">{order.address}{order.city ? `, ${order.city}` : ""}</p>
              )}
            </div>
          ) : (
            <div className="hidden lg:block" />
          )}

          {/* ROW 2 — message form | card preview */}
          <div className="space-y-6">
            {writing && (
              <>
                {digital ? (
                  <DigitalMessageForm
                    quantity={quantity}
                    perBox={perBox}
                    onModeChange={each => (each ? personalize() : setPerBox(false))}
                    common={common}
                    onCommonChange={patch => {
                      if (patch.mensaje !== undefined) setMensaje(patch.mensaje)
                      if (patch.firma !== undefined) setFirma(patch.firma)
                      if (patch.corazon !== undefined) setCorazon(patch.corazon)
                    }}
                    para={para}
                    onParaChange={setPara}
                    cajas={drafts}
                    onCajaChange={updateCaja}
                    selected={giftIndex}
                    onSelect={setPreviewIndex}
                    showErrors={showErrors}
                  />
                ) : perBox ? (
                  <PerBoxMessageForm
                    cajas={cajas}
                    common={common}
                    showErrors={showErrors}
                    onChange={updateCaja}
                    onBackToCommon={() => setPerBox(false)}
                  />
                ) : (
                  <PersonalMessageForm
                    mensaje={mensaje}
                    firma={firma}
                    corazon={corazon}
                    onMensajeChange={setMensaje}
                    onFirmaChange={setFirma}
                    onCorazonChange={setCorazon}
                    quantity={quantity}
                    onPersonalize={personalize}
                  />
                )}
                <div className="hidden lg:block">
                  {messageActions}
                  {digital && waitingLink}
                </div>
              </>
            )}

            {(phase === "already" || (phase === "saved" && !digital)) && (
              <div className="vb-card p-5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="shrink-0 w-9 h-9 rounded-full bg-black/[0.04] flex items-center justify-center">
                    <MessageCircle size={17} strokeWidth={2} className="text-primary" />
                  </span>
                  <p className="font-semibold text-ink">{savedPerBox ? "Tus mensajes" : "Tu mensaje personal"}</p>
                </div>
                <p className="text-sm text-[#6B6B6B]">
                  {digital
                    ? "Quedó guardado. Lo verán al abrir su regalo."
                    : phase === "already"
                    ? "Tu mensaje ya estaba guardado. Lo imprimiremos en la tarjeta que va dentro de la caja."
                    : savedPerBox
                      ? "Quedaron guardados. Los imprimiremos en las tarjetas y marcaremos cada caja con su nombre."
                      : quantity > 1
                        ? `Quedó guardado. Lo imprimiremos en las ${quantity} tarjetas, una dentro de cada caja.`
                        : "Quedó guardado. Lo imprimiremos en la tarjeta que va dentro de la caja."}
                </p>
                {savedPerBox && savedCards && (
                  <ol className="divide-y divide-black/[0.06] pt-1">
                    {savedCards.map((card, i) => (
                      <li key={i} className="py-2.5 space-y-0.5">
                        <p className="text-sm font-semibold text-ink">{digital ? "Regalo" : "Caja"} {i + 1} · Para {card.para}</p>
                        <p className="text-sm text-[#6B6B6B] line-clamp-2">
                          {card.mensaje ? card.mensaje : digital ? "Sin mensaje." : "Sin mensaje: esta caja va sin tarjeta."}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {/* Con la carta a la vista (digital), el cierre va debajo de ella en móvil. */}
            {!writing && !closingEnvelope && (giftCard ? <div className="hidden lg:block space-y-6">{closing}</div> : closing)}
          </div>

          {giftCard && (
            <div ref={envelopeRef} className="space-y-3 self-start lg:sticky lg:top-24">
              {giftChoices.length > 1 && <GiftPills cajas={giftChoices} selected={Math.min(previewIndex, giftChoices.length - 1)} onSelect={setPreviewIndex} />}
              <p className="text-xs text-[#6B6B6B] text-center">
                {writing ? "Así lo va a ver al abrir su regalo" : "Mensaje guardado. Así lo va a recibir."}
              </p>
              <GiftLetterPreview
                para={giftCard.para ?? ""}
                mensaje={giftCard.mensaje.slice(0, MESSAGE_MAX_LENGTH)}
                firma={signatureText(giftCard.firma, giftCard.corazon)}
                animate={phase === "saved"}
              />
              {writing && <div className="lg:hidden">{waitingLink}</div>}
              {!writing && !closingEnvelope && <div className="lg:hidden space-y-6 pt-3">{closing}</div>}
            </div>
          )}

          {showCard && !digital && (
            <div className="space-y-3 self-start">
              {previewChoices.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs text-[#6B6B6B] text-center">Ver la tarjeta de:</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {previewChoices.map((label, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPreviewIndex(i)}
                        aria-pressed={i === shownIndex}
                        className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-semibold border transition ${
                          i === shownIndex
                            ? "bg-ink text-white border-ink"
                            : "bg-card text-ink border-black/10 hover:border-black/25"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <MessageCardPreview
                para={shownCard.para}
                mensaje={shownCard.mensaje.slice(0, MESSAGE_MAX_LENGTH)}
                firma={shownCard.firma}
                corazon={shownCard.corazon}
              />
              <p className="text-xs text-[#6B6B6B] text-center">
                {writing
                  ? "Así se verá tu tarjeta. Vista aproximada: la letra se ajusta al largo de tu mensaje."
                  : "Tu tarjeta"}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* STICKY CTA (mobile) — siempre alcanzable mientras el mensaje está abierto */}
      {writing && (
        <div
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 vb-sticky-bar px-4 pt-3"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
        >
          <div className="max-w-[520px] mx-auto">{messageActions}</div>
        </div>
      )}
    </>
  )
}
