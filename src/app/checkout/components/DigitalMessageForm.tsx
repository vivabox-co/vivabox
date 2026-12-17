"use client"

import { AlertCircle, PenLine } from "lucide-react"
import Corazon from "./Corazon"
import { MESSAGE_MAX_LENGTH, PARA_MAX_LENGTH, SIGNATURE_MAX_LENGTH, messageOverflow } from "@/features/checkout/personalMessage"
import { resolveCaja, type CajaDraft, type CommonMessage } from "./PerBoxMessageForm"

type Props = {
  quantity: number
  perBox: boolean
  onModeChange: (perBox: boolean) => void
  common: CommonMessage
  onCommonChange: (patch: Partial<CommonMessage>) => void
  // Nombre de quien recibe cuando es un solo regalo.
  para: string
  onParaChange: (value: string) => void
  // Con varios regalos: un borrador por regalo (nombre y, si se personaliza, mensaje).
  cajas: CajaDraft[]
  onCajaChange: (index: number, patch: Partial<CajaDraft>) => void
  selected: number
  onSelect: (index: number) => void
  showErrors: boolean
}

export function GiftPills({ cajas, selected, onSelect }: { cajas: CajaDraft[]; selected: number; onSelect: (index: number) => void }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {cajas.map((caja, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onSelect(i)}
          aria-pressed={i === selected}
          className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-semibold border transition ${
            i === selected ? "bg-ink text-white border-ink" : "bg-card text-ink border-black/10 hover:border-black/25"
          }`}
        >
          {caja.para?.trim() || `Regalo ${i + 1}`}
        </button>
      ))}
    </div>
  )
}

export default function DigitalMessageForm({
  quantity, perBox, onModeChange, common, onCommonChange, para, onParaChange,
  cajas, onCajaChange, selected, onSelect, showErrors,
}: Props) {
  const several = quantity > 1
  const each = several && perBox
  const value = each ? resolveCaja(cajas[selected], common) : common
  const change = (patch: Partial<CommonMessage>) => (each ? onCajaChange(selected, patch) : onCommonChange(patch))
  const overflow = messageOverflow(value.mensaje)
  const missingPara = each && showErrors && !cajas[selected].para.trim()

  const choice = (active: boolean) =>
    `min-h-[58px] px-2 py-2 rounded-[18px] border-[1.5px] text-[13.5px] font-semibold leading-tight transition ${
      active ? "border-primary bg-accent-tint text-[#7A3A00]" : "border-black/10 bg-card text-ink hover:border-black/25"
    }`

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
          Escribe el mensaje que aparecerá al abrir el regalo. Este es el único momento para escribirlo.
        </p>
      </div>

      {several && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!perBox} onClick={() => onModeChange(false)} className={choice(!perBox)}>
            El mismo mensaje para los {quantity}
          </button>
          <button type="button" aria-pressed={perBox} onClick={() => onModeChange(true)} className={choice(perBox)}>
            Un mensaje distinto para cada uno
          </button>
        </div>
      )}

      {each && (
        <div className="space-y-2">
          <p className="text-[13px] text-[#6B6B6B] text-center">¿Para quién estás escribiendo?</p>
          <GiftPills cajas={cajas} selected={selected} onSelect={onSelect} />
        </div>
      )}

      {several && !perBox && (
        <fieldset className="space-y-2">
          <legend className="text-[13px] text-[#6B6B6B] mb-1.5">¿Para quiénes son? (opcional)</legend>
          {cajas.map((caja, i) => (
            <input
              key={i}
              value={caja.para}
              onChange={e => {
                onSelect(i)
                onCajaChange(i, { para: e.target.value })
              }}
              onFocus={() => onSelect(i)}
              maxLength={PARA_MAX_LENGTH}
              placeholder={`Nombre ${i + 1}`}
              aria-label={`Nombre ${i + 1}`}
              className="vb-input"
            />
          ))}
        </fieldset>
      )}

      {(!several || each) && (
        <div className="space-y-1.5">
          <label htmlFor="para" className="text-[13px] text-[#6B6B6B]">{each ? "¿Para quién es? *" : "¿Para quién es?"}</label>
          <input
            id="para"
            value={each ? cajas[selected].para : para}
            onChange={e => (each ? onCajaChange(selected, { para: e.target.value }) : onParaChange(e.target.value))}
            maxLength={each ? PARA_MAX_LENGTH : 60}
            placeholder="Su nombre"
            aria-invalid={missingPara}
            className={`vb-input ${missingPara ? "!border-accent-red" : ""}`}
          />
          {missingPara && (
            <p className="text-xs text-accent-red flex items-center gap-1">
              <AlertCircle size={14} strokeWidth={2} className="shrink-0" aria-hidden="true" />
              Escribe para quién es este regalo.
            </p>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="mensaje" className="text-[13px] text-[#6B6B6B]">Tu mensaje</label>
        <textarea
          id="mensaje"
          placeholder="Escribe tu mensaje"
          value={value.mensaje}
          onChange={e => change({ mensaje: e.target.value })}
          rows={4}
          aria-invalid={overflow > 0}
          aria-describedby="mensaje-contador"
          className={`vb-input block resize-none ${overflow > 0 ? "!border-accent-red" : ""}`}
        />
        <div id="mensaje-contador" className="flex justify-between gap-3 text-xs text-[#6B6B6B]" aria-live="polite">
          <span className="text-accent-red">
            {overflow > 0 && `Te sobran ${overflow} ${overflow === 1 ? "carácter" : "caracteres"}. Acórtalo un poco.`}
          </span>
          <span className={`shrink-0 tabular-nums ${overflow > 0 ? "text-accent-red font-semibold" : ""}`}>
            {value.mensaje.length} / {MESSAGE_MAX_LENGTH}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="firma" className="text-[13px] text-[#6B6B6B]">De parte de</label>
        <input
          id="firma"
          value={value.firma}
          onChange={e => change({ firma: e.target.value })}
          maxLength={SIGNATURE_MAX_LENGTH}
          className="vb-input"
        />
      </div>

      <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={value.corazon}
          onChange={e => change({ corazon: e.target.checked })}
          className="size-[18px] accent-primary"
        />
        Añadir un corazón junto a tu firma
        <Corazon className="text-[19px] text-primary" />
      </label>
    </div>
  )
}
