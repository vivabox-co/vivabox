"use client"

import { AlertCircle, Heart, RotateCcw } from "lucide-react"
import { MESSAGE_MAX_LENGTH, PARA_MAX_LENGTH, SIGNATURE_MAX_LENGTH, messageOverflow } from "@/features/checkout/personalMessage"

// Une boîte en cours d'écriture. null = suit le message commun (ou la
// signature commune) : tant que l'acheteur ne touche pas à une boîte, elle
// garde ce qu'il a écrit pour toutes.
export type CajaDraft = {
  para: string
  mensaje: string | null
  firma: string | null
  corazon: boolean | null
}

export type CommonMessage = { mensaje: string; firma: string; corazon: boolean }

export function resolveCaja(caja: CajaDraft, common: CommonMessage) {
  return {
    para: caja.para,
    mensaje: caja.mensaje ?? common.mensaje,
    firma: caja.firma ?? common.firma,
    corazon: caja.corazon ?? common.corazon,
  }
}

type Props = {
  cajas: CajaDraft[]
  common: CommonMessage
  showErrors: boolean
  onChange: (index: number, patch: Partial<CajaDraft>) => void
  onBackToCommon?: () => void
  // Page spéciale (/mensajes) : pas de message commun, texte d'intro propre.
  standalone?: boolean
  // Venta digital: se habla de regalos, no de cajas ni tarjetas.
  digital?: boolean
}

export default function PerBoxMessageForm({ cajas, common, showErrors, onChange, onBackToCommon, standalone = false, digital = false }: Props) {
  return (
    <div className="space-y-4">
      <div className="vb-card p-5 space-y-2">
        <p className="font-semibold text-ink">Dale tu toque personal</p>
        <p className="text-sm text-[#6B6B6B]">
          {digital
            ? `Cada regalo lleva su propio mensaje. Ya pusimos el tuyo en los ${cajas.length}: cambia solo los que quieras. Este es el único momento para escribirlos.`
            : standalone
            ? `Cada caja lleva su propia tarjeta: escribe para quién es y qué quieres decirle. Tienes ${cajas.length} cajas. Este es el único momento para escribirlos.`
            : `Cada caja lleva su propia tarjeta. Ya pusimos tu mensaje en las ${cajas.length}: cambia solo las que quieras. Este es el único momento para escribirlos.`}
        </p>
        {!standalone && onBackToCommon && (
          <button
            type="button"
            onClick={onBackToCommon}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[#A84A00] hover:text-ink transition"
          >
            <RotateCcw size={15} strokeWidth={2.2} aria-hidden="true" />
            Volver a un solo mensaje para todas
          </button>
        )}
      </div>

      {cajas.map((caja, i) => {
        const value = resolveCaja(caja, common)
        const custom = caja.mensaje !== null
        const overflow = messageOverflow(value.mensaje)
        const missingPara = showErrors && !caja.para.trim()
        const n = i + 1

        return (
          <div key={i} className="vb-card p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="shrink-0 w-8 h-8 rounded-full bg-ink text-white text-[13px] font-bold flex items-center justify-center">{n}</span>
              <p className="font-semibold text-ink">{digital ? "Regalo" : "Caja"} {n}</p>
              {!standalone && (
                <span
                  className={`ml-auto px-2.5 py-1 rounded-full text-xs font-semibold ${
                    custom ? "bg-[#EAF3D8] text-[#3F6309]" : "bg-black/[0.05] text-[#6B6B6B]"
                  }`}
                >
                  {custom ? "Personalizado" : "Mensaje común"}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`para-${n}`} className="text-[13px] text-[#6B6B6B]">Para *</label>
              <input
                id={`para-${n}`}
                value={caja.para}
                onChange={e => onChange(i, { para: e.target.value })}
                maxLength={PARA_MAX_LENGTH}
                aria-required="true"
                aria-invalid={missingPara}
                aria-describedby={missingPara ? `para-${n}-error` : undefined}
                className={`vb-input ${missingPara ? "!border-accent-red" : ""}`}
              />
              {missingPara && (
                <p id={`para-${n}-error`} className="text-xs text-accent-red flex items-center gap-1">
                  <AlertCircle size={14} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                  {digital ? "Escribe para quién es este regalo." : "Escribe para quién es esta caja."}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`mensaje-${n}`} className="text-[13px] text-[#6B6B6B]">Mensaje</label>
              <textarea
                id={`mensaje-${n}`}
                value={value.mensaje}
                onChange={e => onChange(i, { mensaje: e.target.value })}
                rows={3}
                aria-invalid={overflow > 0}
                aria-describedby={`mensaje-${n}-info`}
                className={`vb-input resize-none ${overflow > 0 ? "!border-accent-red" : ""}`}
              />
              <div id={`mensaje-${n}-info`} className="flex justify-between gap-3 text-xs text-[#6B6B6B]" aria-live="polite">
                <span>
                  {overflow > 0 ? (
                    <span className="text-accent-red">
                      Te sobran {overflow} {overflow === 1 ? "carácter" : "caracteres"}.
                    </span>
                  ) : !value.mensaje.trim() ? (
                    digital ? "Sin mensaje." : "Sin mensaje, esta caja va sin tarjeta."
                  ) : custom && !standalone ? (
                    <button
                      type="button"
                      onClick={() => onChange(i, { mensaje: null })}
                      className="font-semibold text-[#A84A00] hover:text-ink transition"
                    >
                      Volver al mensaje común
                    </button>
                  ) : null}
                </span>
                <span className={`shrink-0 tabular-nums ${overflow > 0 ? "text-accent-red font-semibold" : ""}`}>
                  {value.mensaje.length} / {MESSAGE_MAX_LENGTH}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`firma-${n}`} className="text-[13px] text-[#6B6B6B]">De parte de</label>
              <div className="flex gap-2.5">
                <input
                  id={`firma-${n}`}
                  value={value.firma}
                  onChange={e => onChange(i, { firma: e.target.value })}
                  maxLength={SIGNATURE_MAX_LENGTH}
                  className="vb-input"
                />
                <button
                  type="button"
                  onClick={() => onChange(i, { corazon: !value.corazon })}
                  aria-pressed={value.corazon}
                  aria-label="Añadir un corazón junto a la firma"
                  className="vb-btn-soft shrink-0 !w-12 !h-12 !p-0 flex items-center justify-center"
                >
                  <Heart
                    size={20}
                    strokeWidth={1.9}
                    className={value.corazon ? "text-primary fill-primary" : "text-[#6B6B6B]"}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
