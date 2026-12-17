"use client"

import { useLayoutEffect, useRef } from "react"
import { AlertCircle, Gift, PenLine, UsersRound } from "lucide-react"
import Corazon from "./Corazon"
import { MESSAGE_MAX_LENGTH, SIGNATURE_MAX_LENGTH, messageOverflow } from "@/features/checkout/personalMessage"

type Props = {
  mensaje: string
  firma: string
  corazon: boolean
  onMensajeChange: (value: string) => void
  onFirmaChange: (value: string) => void
  onCorazonChange: (value: boolean) => void
  // Commande de plusieurs boîtes : le message va dans toutes les cartes, et
  // l'acheteur peut passer à un message par boîte.
  quantity?: number
  onPersonalize?: () => void
  // Venta digital: se habla de regalos, no de cajas ni tarjetas.
  digital?: boolean
}

// Shared text metrics between the textarea and its highlight layer: both must
// wrap the exact same way for the pink highlight to sit under the right words.
const TEXT_METRICS = "px-4 py-3 text-[0.9375rem] leading-normal whitespace-pre-wrap break-words border border-transparent"

export default function PersonalMessageForm({
  mensaje,
  firma,
  corazon,
  onMensajeChange,
  onFirmaChange,
  onCorazonChange,
  quantity = 1,
  onPersonalize,
  digital = false,
}: Props) {
  const several = quantity > 1
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const overflow = messageOverflow(mensaje)
  const tooLong = overflow > 0
  const atLimit = mensaje.length === MESSAGE_MAX_LENGTH

  // The textarea grows with its content instead of scrolling, so the highlight
  // layer behind it never has to follow a scroll position.
  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight + 2}px`
  }, [mensaje])

  return (
    <div className="vb-card p-5 space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="shrink-0 w-9 h-9 rounded-full bg-black/[0.04] flex items-center justify-center">
            <PenLine size={17} strokeWidth={2} className="text-primary" />
          </span>
          <p className="font-semibold text-ink">Dale tu toque personal</p>
        </div>
        <p className="text-sm text-[#6B6B6B]">
          {digital
            ? "Escribe el mensaje que aparecerá al abrir el regalo. Este es el único momento para escribirlo."
            : several
            ? "Escribe el mensaje para las tarjetas que van dentro de las cajas. Este es el único momento para escribirlo."
            : "Escribe un mensaje para la tarjeta que va dentro de la caja. Este es el único momento para escribirlo."}
        </p>
        {several && (
          <p className="flex items-center gap-2 rounded-[14px] bg-accent-tint px-3.5 py-2.5 text-[13px] text-[#7A3A00]">
            <Gift size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
            <span>Este mensaje irá en <strong>{digital ? `los ${quantity} regalos` : `las ${quantity} tarjetas`}</strong>.</span>
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="mensaje" className="text-[13px] text-[#6B6B6B]">Tu mensaje</label>
        <div className="relative rounded-[18px] bg-card">
          <div
            aria-hidden="true"
            className={`absolute inset-0 overflow-hidden rounded-[18px] text-transparent pointer-events-none ${TEXT_METRICS}`}
          >
            {mensaje.slice(0, MESSAGE_MAX_LENGTH)}
            {tooLong && (
              <mark className="bg-accent-red/20 text-transparent rounded-[3px]">{mensaje.slice(MESSAGE_MAX_LENGTH)}</mark>
            )}
            {/* keeps a trailing line break measurable */}
            {" "}
          </div>
          <textarea
            ref={textareaRef}
            id="mensaje"
            placeholder="Escribe tu mensaje"
            value={mensaje}
            onChange={(e) => onMensajeChange(e.target.value)}
            rows={4}
            aria-invalid={tooLong}
            aria-describedby="mensaje-contador"
            className={`vb-input relative block resize-none overflow-hidden !bg-transparent ${TEXT_METRICS} ${
              tooLong ? "!border-accent-red focus:!border-accent-red" : ""
            }`}
          />
        </div>
        <div id="mensaje-contador" className="flex justify-between gap-3 text-xs text-[#6B6B6B]" aria-live="polite">
          <span className="text-accent-red flex items-start gap-1">
            {tooLong ? (
              <>
                <AlertCircle size={14} strokeWidth={2} className="shrink-0 mt-px" aria-hidden="true" />
                Te sobran {overflow} {overflow === 1 ? "carácter" : "caracteres"}. Acórtalo para que quepa en la tarjeta.
              </>
            ) : atLimit ? (
              "Llegaste al límite"
            ) : (
              ""
            )}
          </span>
          <span className={`shrink-0 tabular-nums ${tooLong || atLimit ? "text-accent-red" : ""} ${tooLong ? "font-semibold" : ""}`}>
            {mensaje.length} / {MESSAGE_MAX_LENGTH}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="firma" className="text-[13px] text-[#6B6B6B]">De parte de</label>
        <input
          id="firma"
          value={firma}
          onChange={(e) => onFirmaChange(e.target.value)}
          maxLength={SIGNATURE_MAX_LENGTH}
          className="vb-input"
        />
      </div>

      <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={corazon}
          onChange={(e) => onCorazonChange(e.target.checked)}
          className="size-[18px] accent-primary"
        />
        Añadir un corazón junto a tu firma
        <Corazon className="text-[19px] text-primary" />
      </label>

      {several && onPersonalize && (
        <button type="button" onClick={onPersonalize} className="vb-btn-soft w-full min-h-[56px] px-4 py-3 !justify-start text-left">
          <UsersRound size={20} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
          <span className="flex flex-col">
            <span className="text-[15px]">{digital ? "Personalizar cada regalo" : "Personalizar cada caja"}</span>
            <span className="text-[13px] font-normal text-[#6B6B6B]">Un mensaje y una firma distintos para cada persona.</span>
          </span>
        </button>
      )}
    </div>
  )
}
