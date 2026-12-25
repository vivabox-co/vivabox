"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, Clock, Copy, Gift, Loader2, Mail, Printer } from "lucide-react"
import type { GiftLink } from "@/features/checkout/digitalGifts"
import { giftPrintPath, giftShareHref } from "@/features/checkout/giftShare"
import { MESSAGE_MAX_LENGTH, signatureText } from "@/features/checkout/personalMessage"
import GiftLetterPreview from "./GiftLetterPreview"

// Mensaje guardado en esta sesión; al reabrir la página no lo tenemos.
export type GiftMessage = { para?: string; mensaje: string; firma: string; corazon: boolean }

// Logo de WhatsApp (Tabler Icons, MIT): lucide no trae logos de marcas.
function WhatsAppIcon() {
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
      <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
    </svg>
  )
}

type ListProps = {
  ventaId: string
  quantity: number
  // null: todavía no existen (pago en revisión) o no han llegado.
  links: GiftLink[] | null
  messages?: GiftMessage[] | null
}

// Una fila por regalo: para quién, su mensaje, imprimir, copiar y enviar.
export function GiftList({ ventaId, quantity, links, messages }: ListProps) {
  const [copied, setCopied] = useState<string | null>(null)
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
    } catch {
      window.prompt("Copia tu link:", url)
    }
  }

  const count = links?.length || quantity
  const round = "w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition"

  return (
    <ul className="space-y-2.5">
      {Array.from({ length: count }, (_, i) => {
        const link = links?.[i]
        const card = messages?.length === 1 ? messages[0] : messages?.[i]
        const person = link?.para.trim() || card?.para?.trim() || ""
        const name = person || (count > 1 ? `Regalo ${i + 1}` : "Tu Vivabox")
        const open = openIndex === i
        return (
          <li key={link?.url ?? i} className="vb-card p-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="w-11 h-11 shrink-0 rounded-full bg-[#FFE4C7] text-[#8A4300] flex items-center justify-center font-semibold" aria-hidden="true">
                {person ? Array.from(person)[0].toLocaleUpperCase("es") : <Gift size={19} strokeWidth={2} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-ink leading-tight break-words">{name}</p>
                {card?.mensaje.trim() && (
                  <button
                    type="button"
                    onClick={() => setOpenIndex(open ? null : i)}
                    aria-expanded={open}
                    className="text-[13px] font-semibold text-[#C95F15] py-1.5 -mb-1.5"
                  >
                    {open ? "Cerrar" : "Ver mensaje"}
                  </button>
                )}
              </div>
              {link ? (
                <>
                  <a
                    href={giftPrintPath(ventaId, i)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Imprimir: ${name}`}
                    title="Imprimir"
                    className={`${round} bg-[#FFF4EC] text-[#152F40] hover:bg-[#FFE8D5]`}
                  >
                    <Printer size={19} strokeWidth={2} />
                  </a>
                  <button
                    type="button"
                    onClick={() => copy(link.url)}
                    aria-label={copied === link.url ? `Link de ${name} copiado` : `Copiar link de ${name}`}
                    title="Copiar link"
                    className={`${round} bg-[#FFF4EC] text-[#152F40] hover:bg-[#FFE8D5]`}
                  >
                    {copied === link.url ? <Check size={19} strokeWidth={2} /> : <Copy size={19} strokeWidth={2} />}
                  </button>
                  <a
                    href={giftShareHref(link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Enviar por WhatsApp: ${name}`}
                    title="Enviar por WhatsApp"
                    className={`${round} bg-[#152F40] text-white hover:opacity-90`}
                  >
                    <WhatsAppIcon />
                  </a>
                </>
              ) : (
                <>
                  <button type="button" disabled aria-label={`Imprimir: ${name}`} className={`${round} bg-[#FFF4EC] text-[#152F40] opacity-40 cursor-not-allowed`}>
                    <Printer size={19} strokeWidth={2} />
                  </button>
                  <button type="button" disabled aria-label={`Copiar link de ${name}`} className={`${round} bg-[#FFF4EC] text-[#152F40] opacity-40 cursor-not-allowed`}>
                    <Copy size={19} strokeWidth={2} />
                  </button>
                  <button type="button" disabled aria-label={`Enviar por WhatsApp: ${name}`} className={`${round} bg-[#152F40] text-white opacity-40 cursor-not-allowed`}>
                    <WhatsAppIcon />
                  </button>
                </>
              )}
            </div>
            {open && card && (
              <div className="pt-3">
                <GiftLetterPreview
                  para={person}
                  mensaje={card.mensaje.slice(0, MESSAGE_MAX_LENGTH)}
                  firma={signatureText(card.firma, card.corazon)}
                />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// La página a la que se llega con el mensaje guardado (o saltado).
export default function GiftReady({ paid, reference, ...list }: ListProps & { paid: boolean; reference: string }) {
  const several = (list.links?.length || list.quantity) > 1
  const links = paid ? list.links : null
  return (
    <div className="max-w-[480px] mx-auto py-10 px-4 space-y-7">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-semibold text-ink">
          {paid
            ? several ? "Tus regalos están listos" : "Tu regalo está listo"
            : several ? "Ya casi están tus regalos" : "Ya casi está tu regalo"}
        </h1>
        {!paid ? (
          <>
            <p className="text-sm text-[#6B6B6B]" role="status">
              <Clock size={15} strokeWidth={2} className="inline -mt-0.5 mr-1.5 text-primary" aria-hidden="true" />
              Estamos verificando tu pago. {several ? "Tus links se activan" : "Tu link se activa"} aquí, sin que hagas nada.
            </p>
            <p className="text-xs text-[#6B6B6B]">
              Referencia <span className="font-semibold tabular-nums">{reference}</span>
            </p>
          </>
        ) : links ? (
          <p className="text-sm text-[#6B6B6B]">
            {several ? "Envía cada link a su persona o imprime cada regalo." : "Envíalo por WhatsApp, copia el link o imprímelo."}
          </p>
        ) : (
          <p className="text-sm text-[#6B6B6B]" role="status">
            <Loader2 size={15} strokeWidth={2} className="inline -mt-0.5 mr-1.5 text-primary animate-spin" aria-hidden="true" />
            {several ? "Preparando tus links..." : "Preparando tu link..."}
          </p>
        )}
      </div>

      <GiftList {...list} links={links} />

      <p className="flex items-center justify-center gap-2 text-xs text-[#6B6B6B]">
        <Mail size={15} strokeWidth={2} aria-hidden="true" />
        {paid
          ? several ? "También los tienes en tu correo" : "También lo tienes en tu correo"
          : "Te escribimos por correo apenas lo confirmemos"}
      </p>

      <Link href="/" className="vb-btn-primary w-full h-12">
        Seguir comprando
        <ArrowRight size={18} strokeWidth={2} className="vb-cta-icon" />
      </Link>
    </div>
  )
}
