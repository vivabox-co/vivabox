"use client"

import { use, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { CheckCircle2, Loader2, AlertCircle, ArrowRight } from "lucide-react"
import PerBoxMessageForm, { resolveCaja, type CajaDraft } from "@/app/checkout/components/PerBoxMessageForm"
import MessageCardPreview from "@/app/checkout/components/MessageCardPreview"
import { MESSAGE_MAX_LENGTH, messageOverflow, signatureText } from "@/features/checkout/personalMessage"

// Page privée envoyée par lien à une cliente dont la commande (plusieurs box)
// est déjà verrouillée : un message par box, comme « Personalizar cada caja »
// du checkout. Le jeton est à usage unique (voir /api/mensajes/[token]).

type Phase = "loading" | "writing" | "saved" | "error"
type Initial = { para: string; mensaje: string; firma: string; corazon: boolean }

const ERRORS: Record<string, string> = {
  INVALID_TOKEN: "Este enlace no es válido. Escríbenos y te mandamos uno nuevo.",
  ALREADY_USED: "Este enlace ya se usó: tus mensajes quedaron guardados. Si quieres cambiar algo, escríbenos.",
  EXPIRED: "Este enlace venció. Escríbenos y te mandamos uno nuevo.",
}

const NO_COMMON = { mensaje: "", firma: "", corazon: false }

export default function MensajesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)

  const [phase, setPhase] = useState<Phase>("loading")
  const [errorText, setErrorText] = useState("")
  const [buyerName, setBuyerName] = useState("")
  const [cajas, setCajas] = useState<CajaDraft[]>([])
  const [previewIndex, setPreviewIndex] = useState(0)
  const [showErrors, setShowErrors] = useState(false)
  const [loading, setLoading] = useState(false)
  const submitting = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/mensajes/${encodeURIComponent(token)}`)
      .then(res => res.json())
      .then(data => {
        if (cancelled) return
        if (!data.ok) {
          setErrorText(ERRORS[data.error] ?? "No pudimos abrir esta página. Intenta de nuevo en un momento.")
          setPhase("error")
          return
        }
        const initial: Initial = data.initial
        setBuyerName(data.buyerName)
        // Une entrée par box ; ce qu'elle avait déjà écrit remplit la première.
        setCajas(
          Array.from({ length: data.quantity }, (_, i) =>
            i === 0
              ? { para: initial.para, mensaje: initial.mensaje, firma: initial.firma, corazon: initial.corazon }
              : { para: "", mensaje: "", firma: initial.firma, corazon: initial.corazon },
          ),
        )
        setPhase("writing")
      })
      .catch(() => {
        if (cancelled) return
        setErrorText("No pudimos abrir esta página. Intenta de nuevo en un momento.")
        setPhase("error")
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const boxes = cajas.map(caja => resolveCaja(caja, NO_COMMON))
  const missingPara = cajas.some(caja => !caja.para.trim())
  const tooLong = boxes.some(box => messageOverflow(box.mensaje) > 0)

  async function save() {
    if (submitting.current) return
    if (missingPara) {
      setShowErrors(true)
      document.getElementById(`para-${cajas.findIndex(caja => !caja.para.trim()) + 1}`)?.focus()
      return
    }
    if (tooLong) return

    submitting.current = true
    setLoading(true)
    try {
      const res = await fetch(`/api/mensajes/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cajas: boxes.map(box => ({
            para: box.para.trim(),
            mensaje: box.mensaje.trim(),
            de: box.mensaje.trim() ? signatureText(box.firma, box.corazon) : "",
          })),
        }),
      })
      const data = await res.json()
      if (data.ok) {
        setPhase("saved")
      } else if (ERRORS[data.error]) {
        setErrorText(ERRORS[data.error])
        setPhase("error")
      } else {
        alert("No pudimos guardar tus mensajes. Intenta de nuevo.")
      }
    } catch {
      alert("No pudimos guardar tus mensajes. Intenta de nuevo.")
    } finally {
      setLoading(false)
      submitting.current = false
    }
  }

  if (phase === "loading") {
    return (
      <main className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={28} aria-label="Cargando" />
      </main>
    )
  }

  if (phase === "error") {
    return (
      <main className="max-w-[520px] mx-auto px-4 py-16 space-y-5 text-center">
        <AlertCircle className="mx-auto text-primary" size={32} strokeWidth={1.8} aria-hidden="true" />
        <p className="text-ink">{errorText}</p>
        <Link href="/" className="vb-btn-primary w-full h-12">Ir al inicio</Link>
      </main>
    )
  }

  if (phase === "saved") {
    return (
      <main className="max-w-[520px] mx-auto px-4 py-16 space-y-5">
        <div className="text-center space-y-2">
          <CheckCircle2 className="mx-auto text-primary" size={36} strokeWidth={1.8} aria-hidden="true" />
          <h1 className="text-2xl font-semibold text-ink">¡Listo, quedaron guardados!</h1>
          <p className="text-sm text-[#6B6B6B]">
            Los imprimiremos en las tarjetas y marcaremos cada caja con su nombre. Te enviamos un correo con el resumen.
          </p>
        </div>
        <ol className="vb-card p-5 divide-y divide-black/[0.06]">
          {boxes.map((box, i) => (
            <li key={i} className="py-2.5 space-y-0.5 first:pt-0 last:pb-0">
              <p className="text-sm font-semibold text-ink">Caja {i + 1} · Para {box.para.trim()}</p>
              <p className="text-sm text-[#6B6B6B] line-clamp-2">
                {box.mensaje.trim() || "Sin mensaje: esta caja va sin tarjeta."}
              </p>
            </li>
          ))}
        </ol>
        <Link href="/" className="vb-btn-primary w-full h-12">
          Ir al inicio
          <ArrowRight size={18} strokeWidth={2} className="vb-cta-icon" />
        </Link>
      </main>
    )
  }

  const shown = boxes[Math.min(previewIndex, boxes.length - 1)]
  const firstName = buyerName.trim().split(/\s+/)[0]

  const actions = (
    <div className="space-y-2">
      <button
        type="button"
        onClick={save}
        disabled={loading || tooLong}
        className="vb-btn-primary w-full h-12 disabled:opacity-50"
      >
        {loading ? <Loader2 className="animate-spin" size={18} aria-hidden="true" /> : "Guardar mensajes"}
      </button>
      {tooLong && (
        <p className="text-xs text-accent-red text-center">Un mensaje no cabe en su tarjeta: acórtalo un poco.</p>
      )}
    </div>
  )

  return (
    <>
      <main className="max-w-[1000px] mx-auto px-4 py-10 pb-32 lg:pb-12 space-y-6">
        <header className="space-y-2 text-center lg:text-left">
          <h1 className="text-2xl lg:text-3xl font-semibold text-ink">
            {firstName ? `${firstName}, ` : ""}escribe el mensaje de cada caja
          </h1>
          <p className="text-sm text-[#6B6B6B]">
            Gracias por tu paciencia. Aquí puedes dedicar una tarjeta distinta a cada caja (hasta {MESSAGE_MAX_LENGTH} caracteres cada una).
          </p>
        </header>

        <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="space-y-4">
            <PerBoxMessageForm
              standalone
              cajas={cajas}
              common={NO_COMMON}
              showErrors={showErrors}
              onChange={(i, patch) => setCajas(prev => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)))}
            />
            <div className="hidden lg:block">{actions}</div>
          </div>

          <div className="space-y-3 lg:sticky lg:top-24">
            <p className="text-xs text-[#6B6B6B] text-center">Ver la tarjeta de:</p>
            <div className="flex flex-wrap justify-center gap-2">
              {boxes.map((box, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPreviewIndex(i)}
                  aria-pressed={i === previewIndex}
                  className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-semibold border transition ${
                    i === previewIndex ? "bg-ink text-white border-ink" : "bg-card text-ink border-black/10 hover:border-black/25"
                  }`}
                >
                  {box.para.trim() ? `${i + 1} · ${box.para.trim()}` : `Caja ${i + 1}`}
                </button>
              ))}
            </div>
            <MessageCardPreview
              para={shown.para}
              mensaje={shown.mensaje.slice(0, MESSAGE_MAX_LENGTH)}
              firma={shown.firma}
              corazon={shown.corazon}
            />
            <p className="text-xs text-[#6B6B6B] text-center">
              Vista aproximada: la letra se ajusta al largo de tu mensaje.
            </p>
          </div>
        </div>
      </main>

      <div
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 vb-sticky-bar px-4 pt-3"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <div className="max-w-[520px] mx-auto">{actions}</div>
      </div>
    </>
  )
}
