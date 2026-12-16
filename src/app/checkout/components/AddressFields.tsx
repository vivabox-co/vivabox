"use client"

import { useEffect, useState } from "react"

import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { EMPTY_STREET, VIA_TYPES, draftFromText, parseStreet, streetLine, type StreetDraft } from "@/features/checkout/address"

const LABEL = "flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80 min-w-0"
const SWITCH = "text-xs font-semibold text-ink underline underline-offset-2 text-left"

function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={LABEL}>
      {label}
      <input className="vb-input font-normal" {...input} />
    </label>
  )
}

// Texto que no es un número de vía: trae la dirección entera u otro formato.
const LOOKS_WHOLE = /#|^(calle|cll?|carrera|cra|crr|kra?|diagonal|transversal|avenida|av|ak|ac)\b|\b(km|kil[oó]metro|vereda|manzana|mz)\b/i

export default function AddressFields() {
  const address = useCheckoutStore((s) => s.address)
  const stored = useCheckoutStore((s) => s.street)
  const setStreet = useCheckoutStore((s) => s.setStreet)
  const complement = useCheckoutStore((s) => s.addressComplement)
  const barrio = useCheckoutStore((s) => s.addressBarrio)
  const setArea = useCheckoutStore((s) => s.setAddressArea)
  const notes = useCheckoutStore((s) => s.addressExtra)
  const city = useCheckoutStore((s) => s.city)
  const setAddressInfo = useCheckoutStore((s) => s.setAddressInfo)

  // Solo al cambiar de modo aquí: una página recién abierta no roba el foco.
  const [switched, setSwitched] = useState(false)

  // Una compra guardada antes de los campos guiados solo trae el texto: se
  // reparte y se reescribe, para que lo mostrado sea lo que se envía.
  const legacy = stored === EMPTY_STREET && address !== ""
  useEffect(() => {
    if (legacy) setStreet(draftFromText(address))
  }, [legacy, address, setStreet])

  const street = stored
  const line = streetLine(street)
  const patch = (next: Partial<StreetDraft>) => setStreet({ ...street, ...next })

  // Pegar o autocompletar llega de golpe: se reparte en las casillas. Al teclear
  // (un carácter a la vez) nunca se mueve nada.
  function handleNumber(value: string) {
    if (value.length - street.numero.length > 1) {
      const parsed = parseStreet(value)
      if (parsed) {
        const { rest, ...parts } = parsed
        patch(parts)
        if (rest && !complement) setArea({ complement: rest, barrio })
        return
      }
      if (LOOKS_WHOLE.test(value.trim())) {
        setSwitched(true)
        return patch({ free: true, text: value })
      }
    }
    patch({ numero: value })
  }

  // « 15-39 » escrito entero en la casilla del cruce.
  function splitCross() {
    const match = /^\s*#?\s*([^-–]+?)\s*[-–]\s*(\d+[a-z]?)\s*$/i.exec(street.cruce)
    if (match && !street.placa) patch({ cruce: match[1], placa: match[2] })
  }

  function writeFreely() {
    const partial = [street.via, street.numero, street.cruce && `# ${street.cruce}`, street.placa && `- ${street.placa}`]
      .filter(Boolean)
      .join(" ")
    setSwitched(true)
    patch({ free: true, text: line || partial || street.text })
  }

  function useGuidedFields() {
    const draft = draftFromText(street.text)
    setStreet(draft.free ? { ...EMPTY_STREET, text: street.text } : draft)
  }

  return (
    <>
      {street.free ? (
        <div className="space-y-1.5">
          <Field
            label="Dirección"
            placeholder="Vereda, kilómetro, manzana y casa…"
            autoComplete="street-address"
            autoFocus={switched}
            maxLength={200}
            value={street.text}
            onChange={(e) => patch({ text: e.target.value })}
          />
          <button type="button" className={SWITCH} onClick={useGuidedFields}>
            Volver a los campos de calle y carrera
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>
              Vía
              <select className="vb-input font-normal" value={street.via} onChange={(e) => patch({ via: e.target.value })}>
                <option value="">Elige</option>
                {VIA_TYPES.map((via) => (
                  <option key={via} value={via}>{via}</option>
                ))}
              </select>
            </label>
            <Field
              label="Número o nombre"
              placeholder="93A"
              autoComplete="address-line1"
              maxLength={200}
              value={street.numero}
              onChange={(e) => handleNumber(e.target.value)}
            />
            <Field
              label="Después del #"
              placeholder="47"
              maxLength={20}
              value={street.cruce}
              onChange={(e) => patch({ cruce: e.target.value })}
              onBlur={splitCross}
            />
            <Field
              label="Después del -"
              placeholder="15"
              maxLength={20}
              value={street.placa}
              onChange={(e) => patch({ placa: e.target.value })}
            />
          </div>
          {line && (
            <p aria-live="polite" className="text-xs text-[#6B6B6B]">
              ✓ Quedará así: <span className="font-semibold text-ink">{line}</span>
              {city && `, ${city}`}
            </p>
          )}
          <button type="button" className={SWITCH} onClick={writeFreely}>
            Mi dirección es diferente (vereda, kilómetro, manzana…)
          </button>
        </div>
      )}

      <Field
        label="Conjunto, torre, apto (opcional)"
        placeholder="Torre 2, apto 301"
        autoComplete="address-line2"
        maxLength={75}
        value={complement}
        onChange={(e) => setArea({ complement: e.target.value, barrio })}
      />
      <Field
        label="Barrio (opcional)"
        placeholder="Chicó"
        autoComplete="address-level3"
        maxLength={50}
        value={barrio}
        onChange={(e) => setArea({ complement, barrio: e.target.value })}
      />
      <Field
        label="Indicaciones (opcional)"
        placeholder="Portería, horario"
        maxLength={60}
        value={notes}
        onChange={(e) => setAddressInfo({ address, city, addressExtra: e.target.value })}
      />
    </>
  )
}
