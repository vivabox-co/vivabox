"use client"

import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import Script from "next/script"
import { Suspense, useState, useEffect } from "react"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { formatPrice } from "@/utils/formatPrice"
import { whatsappLink } from "@/utils/whatsappLink"
import CheckoutProgress from "../../CheckoutProgress"
import VivaboxLoader from "@/components/ui/VivaboxLoader"
import { useMinDisplayTime } from "@/components/ui/useMinDisplayTime"
import ManualPaymentPanel from "../../components/ManualPaymentPanel"
import { Lock, AlertCircle, MessageCircle, QrCode, CreditCard, ArrowLeft } from "lucide-react"

// Modo "integrado": en vez del widget flotante, la página de pago alojada de
// Wompi (checkout.wompi.co/p/) se muestra en una iframe dentro del marco del
// checkout. Se activa con NEXT_PUBLIC_WOMPI_EMBED=true; sin ella, widget
// flotante. La página de retorno sale de la iframe (ver pago/retorno).
const EMBED = process.env.NEXT_PUBLIC_WOMPI_EMBED === "true"

function PageLoader() {
  return (
    <div className="min-h-screen vb-surface-base flex items-center justify-center">
      <VivaboxLoader size={72} />
    </div>
  )
}

export default function PagoPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <PagoPageContent />
    </Suspense>
  )
}

function PagoPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // ======================
  // STORE (SELECTORS CLEAN)
  // ======================
  const box = useCheckoutStore(s => s.box)
  const quantity = useCheckoutStore(s => s.quantity)

  const deliveryMethod = useCheckoutStore(s => s.deliveryMethod)

  const ventaId = useCheckoutStore(s => s.ventaId)
  const pricing = useCheckoutStore(s => s.pricing)
  const hasHydrated = useCheckoutStore(s => s.hasHydrated)

  const [loading, setLoading] = useState(false)
  const [widgetReady, setWidgetReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // true una vez que el cliente cerró el widget sin pagar → pantalla de reintento
  const [dismissed, setDismissed] = useState(false)
  const [embedUrl, setEmbedUrl] = useState<string | null>(null)
  const [embedLoaded, setEmbedLoaded] = useState(false)
  // Pago directo por QR / llave Bre-B (sin Wompi): el equipo lo verifica a mano.
  // ?qr=1 (desde la pantalla de pago rechazado) abre este panel de entrada.
  const [qrOpen, setQrOpen] = useState(() => searchParams.get("qr") === "1")
  const [reporting, setReporting] = useState(false)

  // ======================
  // GUARDS
  // ======================
  useEffect(() => {
    if (!hasHydrated) return

    if (!box || !ventaId) {
      router.replace("/cajas")
    }
  }, [hasHydrated, box, ventaId, router])

  // ======================
  // QR DIRECTO — el cliente avisa que ya pagó; el equipo verifica en Bancolombia
  // ======================
  async function handleReportQrPayment() {
    if (reporting || !ventaId) return

    setReporting(true)
    setError(null)

    try {
      const res = await fetch("/api/checkout/manual-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ventaId, action: "report" }),
      })

      const data = await res.json()

      if (!data.ok) {
        setError("No pudimos registrar tu aviso. Inténtalo de nuevo o escríbenos por WhatsApp.")
        setReporting(false)
        return
      }

      // El cliente no espera la verificación en una pantalla muerta: pasa
      // directo al paso "Listo" (modo "verificando") y puede escribir su mensaje.
      const slug = box?.slug ? `&slug=${encodeURIComponent(box.slug)}` : ""
      router.push(`/checkout/success?ventaId=${ventaId}&pending=1${slug}`)
    } catch {
      setError("No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.")
      setReporting(false)
    }
  }

  // ======================
  // PAY — abre el Widget Wompi (motor real de pago; el Widget conserva su
  // propia UI nativa de selección de método, no la clonamos aquí)
  // ======================
  async function handlePayment() {
    if (loading) return

    if (!ventaId) {
      setError("Error interno: falta la referencia de tu pedido.")
      return
    }

    if (!EMBED && (!widgetReady || !window.WidgetCheckout)) {
      setError("El módulo de pago todavía se está cargando, intenta de nuevo en un momento.")
      setDismissed(true)
      return
    }

    setLoading(true)
    setError(null)
    setDismissed(false)

    try {
      const res = await fetch("/api/checkout/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ventaId }),
      })

      const data = await res.json()

      if (!data.ok) {
        if (data.error === "RESERVATION_EXPIRED") {
          setError("Tu reserva expiró. Vuelve a elegir tu Vivabox.")
          setLoading(false)
          setDismissed(true)
          setTimeout(() => router.replace("/cajas"), 1500)
          return
        }

        if (data.error === "ALREADY_PAID") {
          const urlDeliveryType = deliveryMethod === "digital" ? "digital" : "physical"
          router.replace(
            `/checkout/success?ventaId=${ventaId}&quantity=${quantity}&deliveryType=${urlDeliveryType}`
          )
          return
        }

        setError("No pudimos procesar tu pago. Puedes intentarlo de nuevo.")
        setLoading(false)
        setDismissed(true)
        return
      }

      const { publicKey, currency, amountInCents, reference, signature, redirectUrl } = data.wompi

      if (EMBED) {
        const params = new URLSearchParams({
          "public-key": publicKey,
          currency,
          "amount-in-cents": String(amountInCents),
          reference,
          "signature:integrity": signature,
          "redirect-url": redirectUrl,
        })
        setEmbedLoaded(false)
        setEmbedUrl(`https://checkout.wompi.co/p/?${params.toString()}`)
        setLoading(false)
        return
      }

      if (!window.WidgetCheckout) {
        setError("El módulo de pago todavía se está cargando, intenta de nuevo en un momento.")
        setLoading(false)
        setDismissed(true)
        return
      }

      const checkout = new window.WidgetCheckout({
        currency,
        amountInCents,
        reference,
        publicKey,
        redirectUrl,
        signature: { integrity: signature },
      })

      checkout.open((result) => {
        setLoading(false)

        // El usuario cerró el widget sin completar el pago (ej. Nequi/PSE
        // en curso o abandonado) — se queda en esta pantalla para reintentar,
        // la reserva (ventaId) sigue viva.
        if (!result?.transaction) {
          setDismissed(true)
          return
        }

        router.replace(
          `/checkout/pago/retorno?ventaId=${ventaId}&id=${result.transaction.id}`
        )
      })

    } catch (err) {
      console.error("Payment error:", err)
      setError("No pudimos conectar con el servidor de pago. Revisa tu conexión e intenta de nuevo.")
      setLoading(false)
      setDismissed(true)
    }
  }

  // El cliente elige cómo pagar: QR directo (Bre-B, sin Wompi) o Wompi (tarjeta, Nequi, PSE).
  const ready = hasHydrated && !!box && !!ventaId && !!pricing && (EMBED || widgetReady)

  // Guarantees the loader stays mounted at least one full fill lap (~950ms)
  // even if the store hydrates almost instantly — otherwise it gets swapped
  // out after only the first color or two has appeared.
  const minVisible = useMinDisplayTime(hasHydrated && !!box && !!ventaId, 1130)

  if (!hasHydrated || !box || !ventaId || !minVisible) {
    return <PageLoader />
  }

  // 🔥 TS SAFE
  const safeBox = box

  // 🔴 NO FALLBACK → backend only
  if (!pricing) {
    return <div className="min-h-screen vb-surface-base flex items-center justify-center text-[#6B6B6B]">Cargando precio...</div>
  }

  const { subtotal, delivery, total } = pricing

  // ======================
  // LABEL
  // ======================
  function getDeliveryLabel() {
    if (deliveryMethod === "digital") return "Digital"
    if (deliveryMethod === "retiro") return "Retiro"
    return "Domicilio"
  }

  // ======================
  // UI
  // ======================
  return (
    <>
      {!EMBED && (
        <Script
          src="https://checkout.wompi.co/widget.js"
          strategy="afterInteractive"
          onLoad={() => setWidgetReady(true)}
        />
      )}

      <CheckoutProgress current="pagar" hrefs={{ elegir: `/checkout/${safeBox.slug}` }} />

      {embedUrl && (
        <div className="py-6 checkout-container">
          <div className="vb-card p-2 sm:p-4 max-w-[760px] mx-auto relative overflow-hidden">
            {!embedLoaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <VivaboxLoader size={72} />
              </div>
            )}
            <iframe
              src={embedUrl}
              title="Pago seguro con Wompi"
              allow="payment *"
              onLoad={() => {
                setEmbedLoaded(true)
                // Wompi da foco dentro de la iframe y el navegador desplaza la
                // página hasta ella: volvemos arriba para ver la barra de pasos.
                window.scrollTo({ top: 0 })
                setTimeout(() => window.scrollTo({ top: 0 }), 300)
              }}
              className="w-full block rounded-[14px] border-0"
              style={{ height: "min(760px, calc(100vh - 300px))", minHeight: 560 }}
            />
          </div>

          <div className="max-w-[760px] mx-auto mt-4 flex flex-col items-center gap-2">
            <Link
              href={`/checkout/${safeBox.slug}`}
              className="text-xs text-[#6B6B6B] underline underline-offset-2"
            >
              Volver a mi pedido
            </Link>
            <a
              href={whatsappLink(`Hola Vivabox, necesito ayuda con mi pago (pedido ${ventaId.slice(0, 6).toUpperCase()}).`)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs text-[#6B6B6B] underline underline-offset-2"
            >
              <MessageCircle size={14} strokeWidth={2} />
              ¿Necesitas ayuda? Escríbenos por WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* Mientras el widget Wompi se abre / está abierto, solo el loader de
          Vivabox: el widget ya muestra el monto, así que la tarjeta detrás
          sería un doble. La tarjeta (elección de método) aparece al llegar
          y de nuevo si se cierra sin pagar. */}
      {embedUrl ? null : loading ? (
        <div className="min-h-screen vb-surface-base flex items-center justify-center">
          <VivaboxLoader size={72} />
        </div>
      ) : (
      <div className="min-h-screen vb-surface-base py-10 checkout-container">

        <div className="vb-card p-6 space-y-5 max-w-[440px] mx-auto">

          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-ink flex items-center gap-2">
              <Lock size={16} strokeWidth={2} className="text-primary shrink-0" />
              Pago seguro
            </h2>
            <span className="text-xs text-[#6B6B6B]">Wompi</span>
          </div>

          {/* RESUMEN COMPACTO */}
          <div className="space-y-3">
            <div className="flex justify-between text-sm text-[#6B6B6B]">
              <span>{safeBox.name} x{quantity}</span>
              <span>${formatPrice(subtotal)}</span>
            </div>

            {deliveryMethod === "digital" ? (
              <div className="flex justify-between text-sm text-[#6B6B6B]">
                <span>Formato</span>
                <span>Digital</span>
              </div>
            ) : (
              <div className="flex justify-between text-sm text-[#6B6B6B]">
                <span>Envío ({getDeliveryLabel()})</span>
                <span>{delivery === 0 ? "Gratis" : `+$${formatPrice(delivery)}`}</span>
              </div>
            )}

            <div className="pt-3 vb-divider-top flex justify-between font-semibold text-lg text-ink">
              <span>Total</span>
              <span>${formatPrice(total)}</span>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-sm text-accent-red bg-accent-red/10 rounded-[14px] p-3">
              <AlertCircle size={16} strokeWidth={2} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!error && dismissed && (
            <p className="text-sm text-[#6B6B6B] text-center">
              Tu pago no se completó. Tu pedido sigue reservado.
            </p>
          )}

          {qrOpen ? (
            <div className="space-y-4">
              <ManualPaymentPanel ventaId={ventaId} total={total} />

              <button
                onClick={handleReportQrPayment}
                disabled={reporting}
                className="vb-btn-primary w-full h-12 disabled:opacity-60"
              >
                {reporting ? "Enviando..." : "Ya hice el pago"}
              </button>

              <button
                onClick={() => setQrOpen(false)}
                className="flex w-full items-center justify-center gap-1.5 text-sm text-[#6B6B6B] underline underline-offset-2"
              >
                <ArrowLeft size={14} strokeWidth={2} />
                Elegir otro medio de pago
              </button>
            </div>
          ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium text-ink text-center">¿Cómo quieres pagar?</p>

            <button
              onClick={() => { setError(null); setQrOpen(true) }}
              className="vb-btn-primary w-full h-12 relative"
            >
              <QrCode size={18} strokeWidth={2} />
              Pagar por QR o Bre-B
              <span className="absolute -top-2.5 right-3 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-primary shadow-sm">
                Recomendado
              </span>
            </button>

            <button
              onClick={handlePayment}
              disabled={!ready}
              className="vb-btn-neutral w-full h-12"
            >
              <CreditCard size={18} strokeWidth={2} />
              Pagar con tarjeta, Nequi o PSE
            </button>
          </div>
          )}

          <a
            href={whatsappLink(`Hola Vivabox, necesito ayuda con mi pago (pedido ${ventaId.slice(0, 6).toUpperCase()}).`)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 text-xs text-[#6B6B6B] underline underline-offset-2"
          >
            <MessageCircle size={14} strokeWidth={2} />
            ¿Necesitas ayuda? Escríbenos por WhatsApp
          </a>

          {!qrOpen && (
            <p className="text-xs text-[#6B6B6B] text-center">
              Pago seguro con Wompi
            </p>
          )}

          <p className="text-[11px] text-[#6B6B6B] text-center leading-relaxed">
            Al pagar aceptas los{" "}
            <Link href="/terminos-y-condiciones" target="_blank" className="underline underline-offset-2 hover:text-ink">
              Términos y condiciones
            </Link>{" "}
            y reconoces nuestra{" "}
            <Link href="/politica-de-datos" target="_blank" className="underline underline-offset-2 hover:text-ink">
              Política de tratamiento de datos
            </Link>
            .
          </p>

        </div>

      </div>
      )}
    </>
  )
}
