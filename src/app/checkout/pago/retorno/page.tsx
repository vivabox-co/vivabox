"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import CheckoutProgress from "../../CheckoutProgress"
import VivaboxLoader from "@/components/ui/VivaboxLoader"
import { MessageCircle, QrCode, XCircle } from "lucide-react"
import { whatsappLink } from "@/utils/whatsappLink"

const POLL_INTERVAL_MS = 3000
const MAX_POLL_ATTEMPTS = 10 // ~30s — cubre la mayoría de confirmaciones PSE/Nequi

export default function RetornoPage() {
  return (
    <Suspense fallback={null}>
      <RetornoPageContent />
    </Suspense>
  )
}

function RetornoPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const ventaId = searchParams.get("ventaId") || ""
  const transactionId = searchParams.get("id") || ""

  const box = useCheckoutStore(s => s.box)
  const storeVentaId = useCheckoutStore(s => s.ventaId)
  const quantity = useCheckoutStore(s => s.quantity)
  const deliveryMethod = useCheckoutStore(s => s.deliveryMethod)

  const missingParams = !ventaId || !transactionId

  const [status, setStatus] = useState<"checking" | "pending" | "declined" | "error">(
    missingParams ? "error" : "checking"
  )
  const attemptsRef = useRef(0)

  // Modo integrado: Wompi redirige DENTRO de la iframe del checkout. Salimos
  // de ella para mostrar la confirmación en página completa.
  const inFrame = typeof window !== "undefined" && window.self !== window.top

  useEffect(() => {
    if (inFrame) {
      try {
        window.top!.location.replace(window.location.href)
      } catch {
        window.open(window.location.href, "_top")
      }
    }
  }, [inFrame])

  useEffect(() => {
    if (missingParams || inFrame) return

    let cancelled = false

    async function check() {
      try {
        const res = await fetch("/api/checkout/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ventaId, transactionId }),
        })

        const data = await res.json()
        if (cancelled) return

        if (!data.ok) {
          setStatus("error")
          return
        }

        if (data.status === "approved") {
          const urlDeliveryType = deliveryMethod === "digital" ? "digital" : "physical"
          router.replace(
            `/checkout/success?ventaId=${ventaId}&quantity=${quantity}&deliveryType=${urlDeliveryType}`
          )
          return
        }

        if (data.status === "declined") {
          setStatus("declined")
          return
        }

        // "pending" — reintenta unas veces, la confirmación puede tardar
        // unos segundos en métodos como PSE.
        attemptsRef.current += 1
        if (attemptsRef.current >= MAX_POLL_ATTEMPTS) {
          setStatus("pending")
          return
        }

        setTimeout(check, POLL_INTERVAL_MS)

      } catch (error) {
        console.error("Verify error:", error)
        if (!cancelled) setStatus("error")
      }
    }

    check()

    return () => {
      cancelled = true
    }
  }, [missingParams, inFrame, ventaId, transactionId, quantity, deliveryMethod, router])

  const pagoHref = box ? `/checkout/${box.slug}/pago` : "/cajas"

  if (status === "checking") {
    return (
      <>
        <CheckoutProgress current="pagar" />
        <div className="min-h-screen vb-surface-base flex flex-col items-center justify-center gap-4 text-center px-6">
          <VivaboxLoader size={72} />
          <p className="text-[#6B6B6B]">Confirmando tu pago...</p>
        </div>
      </>
    )
  }

  if (status === "pending") {
    return (
      <>
        <CheckoutProgress current="pagar" />
        <div className="min-h-screen vb-surface-base flex flex-col items-center justify-center gap-3 text-center px-6">
          <VivaboxLoader size={72} />
          <p className="text-ink font-medium">Tu pago sigue en proceso</p>
          <p className="text-[#6B6B6B] text-sm max-w-sm">
            Te enviaremos la confirmación por correo apenas se complete. Puedes cerrar esta ventana.
          </p>
        </div>
      </>
    )
  }

  if (status === "declined") {
    // La página de pago paga el pedido guardado en este navegador: si es otro
    // (o no hay ninguno, p. ej. retorno en otro dispositivo), no se ofrece pagar.
    const canRetry = !!box && storeVentaId === ventaId

    return (
      <>
        <CheckoutProgress current="pagar" />
        <div className="min-h-screen vb-surface-base flex flex-col items-center justify-center gap-4 text-center px-6 py-10">
          <XCircle size={48} strokeWidth={2} className="text-[#6B6B6B]" />
          <h1 className="text-xl font-semibold text-ink">Tu pago fue rechazado</h1>
          <p className="text-[#6B6B6B] text-sm max-w-sm">
            Tu pedido sigue reservado. A veces el banco bloquea un pago por seguridad, sobre todo en montos altos.
          </p>

          {/* Enlaces de pago con <a> y no <Link>: la carga completa vuelve a cargar el widget de Wompi. */}
          <div className="w-full max-w-[320px] space-y-3 mt-2">
            {canRetry ? (
              <>
                <a href={`${pagoHref}?qr=1`} className="vb-btn-primary w-full h-12">
                  <QrCode size={18} strokeWidth={2} />
                  Pagar por QR o Bre-B
                </a>
                <a href={pagoHref} className="vb-btn-neutral w-full h-12">
                  Intentar con otro medio
                </a>
              </>
            ) : (
              <Link href="/cajas" className="vb-btn-primary w-full h-12">
                Volver a las Vivabox
              </Link>
            )}
          </div>

          <a
            href={whatsappLink(`Hola Vivabox, necesito ayuda con mi pago (pedido ${ventaId.slice(0, 6).toUpperCase()}).`)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 text-xs text-[#6B6B6B] underline underline-offset-2 mt-2"
          >
            <MessageCircle size={14} strokeWidth={2} />
            ¿Necesitas ayuda? Escríbenos por WhatsApp
          </a>
        </div>
      </>
    )
  }

  return (
    <>
      <CheckoutProgress current="pagar" />
      <div className="min-h-screen vb-surface-base flex flex-col items-center justify-center gap-4 text-center px-6">
        <XCircle size={48} strokeWidth={2} className="text-[#6B6B6B]" />
        <p className="text-ink font-medium max-w-sm">
          Algo salió mal al confirmar tu pago.
        </p>
        <a href={pagoHref} className="vb-btn-primary h-12 px-6 inline-flex items-center">
          Volver a intentar
        </a>
      </div>
    </>
  )
}
