"use client"

import Image from "next/image"
import Link from "next/link"
import { Check, MapPin, MessageCircle } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import CheckoutBox3D from "@/app/checkout/components/CheckoutBox3D"
import BrandDots from "@/components/ui/BrandDots"
import BrandRibbon from "@/components/ui/BrandRibbon"
import type { TrackingStep, TrackingView } from "@/features/order-tracking/orderTracking"
import { GOOGLE_REVIEW_URL } from "@/utils/googleReview"
import { whatsappLink } from "@/utils/whatsappLink"

// Mismo lenguaje que el seguimiento de la reserva en la app del beneficiario:
// tarjeta resumen, línea de tiempo y bloque « ¿Qué sigue? ».

const BOX_PHOTO = "/images/box-includes/vivabox-caja-frente.webp"

const PILL =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-[18px] text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
const PILL_DARK = `${PILL} border-[#152F40] bg-[#152F40] text-white hover:bg-[#1E4057]`
const PILL_LIGHT = `${PILL} border-[#CFC7BA] text-[#333333] hover:bg-black/[0.03]`

// El aviso queda en este navegador: al volver, la página sigue « en revisión ».
// Pasados tres días sin entrega, se puede avisar otra vez.
const REPORT_KEEP_MS = 3 * 24 * 60 * 60 * 1000
const reportKey = (ventaId: string) => `vivabox-aviso-${ventaId}`

function wasReported(ventaId: string): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(reportKey(ventaId)) ?? 0) < REPORT_KEEP_MS
  } catch {
    return false
  }
}

type Props = { ventaId: string; reference: string; view: TrackingView; reportedView: TrackingView }

export default function PedidoView({ ventaId, reference, view: current, reportedView }: Props) {
  const [reported, setReported] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el navegador
    if (wasReported(ventaId)) setReported(true)
  }, [ventaId])

  const view = current.canReport && reported ? reportedView : current

  async function report() {
    if (sending) return
    setSending(true)
    setFailed(false)
    try {
      const res = await fetch(`/api/pedido/${ventaId}/aviso`, { method: "POST" })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      try {
        localStorage.setItem(reportKey(ventaId), String(Date.now()))
      } catch {
        // Sin almacenamiento, el aviso igual quedó enviado.
      }
      setReported(true)
      // El título cambia arriba: que se vea y se lea.
      window.scrollTo({ top: 0, behavior: "smooth" })
      titleRef.current?.focus({ preventScroll: true })
    } catch {
      setFailed(true)
    } finally {
      setSending(false)
    }
  }

  const reportAction = view.canReport && (
    <div className="mt-3 space-y-2">
      <button type="button" onClick={report} disabled={sending} className={PILL_DARK}>
        {sending ? "Enviando..." : "Todavía no ha llegado"}
      </button>
      <p role="alert" className="text-sm text-accent-red empty:hidden">
        {failed ? "No pudimos enviar tu aviso. Intenta de nuevo o escríbenos por WhatsApp." : ""}
      </p>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#111111]">
      <BrandRibbon />
      <header className="px-4 pt-3.5 lg:px-16 lg:pt-5">
        <Link href="/" aria-label="Vivabox, ir al inicio" className="inline-flex items-center gap-1.5">
          <Image src="/icons/logo.webp" alt="" width={34} height={30} className="h-[30px] w-[34px] object-contain" />
          <Image src="/icons/vivabox.webp" alt="" width={92} height={24} className="h-6 w-[92px] object-contain" />
        </Link>
      </header>

      <main className="mx-auto flex max-w-[1040px] flex-col gap-[26px] px-4 pb-8 pt-[18px] lg:gap-9 lg:px-6 lg:pb-[72px] lg:pt-11">
        <div className="space-y-1.5">
          <h1 ref={titleRef} tabIndex={-1} className="text-balance text-[25px] font-semibold leading-[1.2] tracking-[-0.01em] outline-none lg:text-[38px]">
            {view.title}
          </h1>
          <p className="text-[15px] leading-normal text-[#666666]">{view.subtitle}</p>
        </div>

        {/* En celular: tarjeta, etapas, bloque. En computador: las etapas van a la derecha. */}
        <div className="flex flex-col gap-[26px] lg:grid lg:grid-cols-[minmax(0,1.17fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-6">
          <SummaryCard card={view.card} />
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Timeline steps={view.steps} action={reportAction} />
          </div>
          <NextBlock next={view.next} reference={reference} />
        </div>

        <p className="text-center text-[13px] text-muted">Referencia: {reference}</p>
      </main>
    </div>
  )
}

function SummaryCard({ card }: { card: TrackingView["card"] }) {
  return (
    <section aria-label="Resumen del pedido" className="flex items-center rounded-[22px] bg-white shadow-[0_6px_22px_rgba(0,0,0,.05)]">
      <div className="shrink-0 py-1 pl-1 lg:py-2 lg:pl-2">
        <CheckoutBox3D photo={BOX_PHOTO} className="w-[146px] sm:w-[176px] lg:w-[216px]" />
      </div>
      {/* relative: queda por encima del lienzo 3D, más grande que la caja en computador */}
      <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col justify-center gap-[5px] px-4 py-[15px]">
        <h2 className="text-lg font-semibold leading-[1.22] text-[#1A1A1A]">{card.name}</h2>
        <p className="flex items-start gap-[5px] text-sm text-muted">
          <MapPin size={14} aria-hidden="true" className="mt-[3px] shrink-0" />
          <span className="min-w-0 break-words">{card.meta}</span>
        </p>
        <p className={`flex items-center gap-[7px] text-sm font-semibold ${card.delivered ? "text-[#1F7A4D]" : "text-[#555555]"}`}>
          <span aria-hidden="true" className={`h-[7px] w-[7px] shrink-0 rounded-full ${card.delivered ? "bg-[#1F7A4D]" : "bg-[#C9971C]"}`} />
          {card.badge}
        </p>
        {card.when && (
          <p className="mt-[5px] flex flex-col gap-0.5">
            <span className="text-[13px] text-[#666666]">{card.when.label}</span>
            <strong className="text-balance text-base font-bold leading-[1.35]">{card.when.value}</strong>
          </p>
        )}
      </div>
    </section>
  )
}

function Timeline({ steps, action }: { steps: TrackingStep[]; action: ReactNode }) {
  return (
    <section className="space-y-5">
      <div className="flex items-center gap-2.5">
        <h2 className="text-lg font-semibold">Así va tu pedido</h2>
        <BrandDots className="!mb-0" />
      </div>
      <ol>
        {steps.map((step, i) => {
          const reached = step.state !== "todo"
          const next = steps[i + 1]
          return (
            <li key={step.label} aria-current={step.state === "current" ? "step" : undefined} className="flex gap-3.5">
              <span aria-hidden="true" className="flex w-[22px] shrink-0 flex-col items-center">
                <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${reached ? "bg-primary" : "bg-[#E8E3DC]"}`}>
                  {step.state === "done" && <Check size={13} strokeWidth={3} className="text-white" />}
                  {step.state === "current" && <span className="h-2 w-2 rounded-full bg-white" />}
                </span>
                {next && <span className={`my-0.5 min-h-6 w-0.5 flex-1 ${next.state !== "todo" ? "bg-primary" : "bg-[#E8E3DC]"}`} />}
              </span>
              <div className={`min-w-0 flex-1 ${next ? "pb-[26px]" : ""}`}>
                <p className={`text-base leading-[1.35] ${step.state === "current" ? "font-semibold" : reached ? "font-medium" : "text-[#77716A]"}`}>
                  {step.label}
                </p>
                <p className={`mt-[3px] text-sm leading-[1.45] ${reached ? "text-[#666666]" : "text-[#77716A]"}`}>{step.detail}</p>
                {step.state === "current" && action}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function NextBlock({ next, reference }: { next: TrackingView["next"]; reference: string }) {
  return (
    <section className="self-start rounded-3xl bg-[#F6F2EC] p-[22px] shadow-[0_8px_24px_rgba(0,0,0,.04)] max-lg:w-full lg:w-full">
      <h2 className="text-[17px] font-semibold">{next.title}</h2>
      <p className="mb-4 mt-2 text-[15px] leading-normal text-[#555555]">{next.text}</p>
      <div className="flex flex-wrap gap-2.5">
        {next.review && (
          <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" className={PILL_DARK}>
            Dejar mi reseña en Google
          </a>
        )}
        <a
          href={whatsappLink(`Hola, tengo una pregunta sobre mi pedido ${reference}.`)}
          target="_blank"
          rel="noopener noreferrer"
          className={PILL_LIGHT}
        >
          <MessageCircle size={17} aria-hidden="true" />
          Escribir por WhatsApp
        </a>
      </div>
    </section>
  )
}
