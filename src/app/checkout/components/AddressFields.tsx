"use client"

import { useState } from "react"

import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { EMPTY_STREET, STREET_TYPES, composeStreet, parseStreet, splitStreet, standardizeAddress, type StreetParts, type StreetType } from "@/features/checkout/address"
import { resolveCity } from "@/features/checkout/location"

function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80 min-w-0">
      {label}
      <input className="vb-input font-normal" {...input} />
    </label>
  )
}

// Dirección colombiana en cuatro campos (« Calle 26 # 19B-95 »). Guarda una sola línea,
// igual que el campo libre: el resto del checkout y la operación no cambian.
function StreetFields({ address, onAddress, onFree }: { address: string; onAddress: (value: string) => void; onFree: () => void }) {
  const [parts, setParts] = useState<StreetParts>(() => splitStreet(address) ?? EMPTY_STREET)
  const [seen, setSeen] = useState(address)

  // La dirección cambió desde fuera (borrador, campo ciudad, reinicio): se vuelve a mostrar.
  if (address !== seen) {
    setSeen(address)
    if (address !== (composeStreet(parts) ?? "")) {
      const next = splitStreet(address)
      if (next) setParts(next)
      else setParts((p) => ({ ...EMPTY_STREET, via: p.via }))
    }
  }

  function update(next: StreetParts) {
    setParts(next)
    const line = composeStreet(next) ?? ""
    setSeen(line)
    onAddress(line)
  }

  function changeFirst(value: string) {
    // Una dirección completa pegada en el primer campo se reparte sola.
    if (/#|\d.*[-–].*\d/.test(value)) {
      const full = splitStreet(value) ?? splitStreet(`${parts.via} ${value}`)
      if (full) return update(full)
    }
    update({ ...parts, first: value })
  }

  // Al salir de un campo se normaliza (« 19b » → « 19B »).
  function tidy() {
    const line = composeStreet(parts)
    const next = line ? splitStreet(line) : null
    if (next) setParts(next)
  }

  const complete = composeStreet(parts)
  const filled = parts.first.trim() && parts.cross.trim() && parts.plate.trim()

  return (
    <div role="group" aria-labelledby="address-legend" className="space-y-1.5">
      <p id="address-legend" className="text-[13px] font-semibold text-ink/80">Dirección</p>
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-2">
        <select
          aria-label="Tipo de vía"
          className="vb-input font-normal"
          value={parts.via}
          onChange={(e) => update({ ...parts, via: e.target.value as StreetType })}
        >
          {STREET_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <input
          aria-label="Número de la vía"
          className="vb-input font-normal"
          placeholder="26"
          autoComplete="off"
          maxLength={30}
          value={parts.first}
          onChange={(e) => changeFirst(e.target.value)}
          onBlur={tidy}
        />
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <span aria-hidden className="text-lg font-semibold text-ink/70">#</span>
        <input
          aria-label="Número del cruce"
          className="vb-input font-normal"
          placeholder="19B"
          autoComplete="off"
          maxLength={15}
          value={parts.cross}
          onChange={(e) => update({ ...parts, cross: e.target.value })}
          onBlur={tidy}
        />
        <span aria-hidden className="text-lg font-semibold text-ink/70">-</span>
        <input
          aria-label="Placa"
          className="vb-input font-normal"
          placeholder="95"
          autoComplete="off"
          maxLength={15}
          value={parts.plate}
          onChange={(e) => update({ ...parts, plate: e.target.value })}
          onBlur={tidy}
        />
      </div>
      <div aria-live="polite" className="text-xs leading-relaxed text-[#6B6B6B]">
        {complete && <p>Enviaremos a: <span className="font-semibold text-ink">{complete}</span></p>}
        {!complete && filled && (
          <p className="text-accent-red">Revisa los números (por ejemplo 26 # 19B-95) o usa «Mi dirección es otra».</p>
        )}
      </div>
      <button type="button" onClick={onFree} className="text-xs font-semibold text-ink underline underline-offset-2">
        Mi dirección es otra (vereda, finca, conjunto…)
      </button>
    </div>
  )
}

export default function AddressFields() {
  const address = useCheckoutStore((s) => s.address)
  const city = useCheckoutStore((s) => s.city)
  const notes = useCheckoutStore((s) => s.addressExtra)
  const complement = useCheckoutStore((s) => s.addressComplement)
  const barrio = useCheckoutStore((s) => s.addressBarrio)
  const setArea = useCheckoutStore((s) => s.setAddressArea)
  const setAddressInfo = useCheckoutStore((s) => s.setAddressInfo)
  const [freeChosen, setFree] = useState(false)
  // Fuera de Bogotá muchas direcciones no tienen número (vereda, finca): un solo
  // campo libre. Sin ciudad reconocida se mantiene el formato de Bogotá.
  const resolved = resolveCity(city)
  const outsideBogota = resolved.status === "found" && resolved.place.zone !== "bogota"
  // En los cuatro campos solo se guarda una línea completa: lo demás es texto libre
  // (borrador viejo, dirección pegada desde el campo ciudad).
  const free = freeChosen || (!!address.trim() && !splitStreet(address))

  function standardize() {
    // Fuera de Bogotá todo se queda en el campo: solo se ordena una dirección sin nada más.
    if (outsideBogota && parseStreet(address)?.rest) return
    const next = standardizeAddress(address, complement)
    if (next.address !== address) setAddressInfo({ address: next.address, city, addressExtra: notes })
    if (next.complement !== complement) setArea({ complement: next.complement, barrio })
  }

  function backToFormat() {
    if (!splitStreet(address)) setAddressInfo({ address: "", city, addressExtra: notes })
    setFree(false)
  }

  return (
    <>
      {outsideBogota || free ? (
        <div className="space-y-1.5">
          <Field
            label="Dirección"
            placeholder={outsideBogota ? "Ej: Calle 5 # 4-20, o vereda y finca" : "Ej: Vereda La Balsa, finca El Roble"}
            autoComplete="street-address"
            maxLength={200}
            value={address}
            onChange={(e) => setAddressInfo({ address: e.target.value, city, addressExtra: notes })}
            onBlur={standardize}
          />
          {!outsideBogota && (!address.trim() || parseStreet(address)) && (
            <button type="button" onClick={backToFormat} className="text-xs font-semibold text-ink underline underline-offset-2">
              Usar el formato Calle / Carrera
            </button>
          )}
        </div>
      ) : (
        <StreetFields
          address={address}
          onAddress={(value) => setAddressInfo({ address: value, city, addressExtra: notes })}
          onFree={() => setFree(true)}
        />
      )}
      {/* Fuera de Bogotá solo aparecen si ya traen algo: nunca se envía un dato que no se ve. */}
      {(!outsideBogota || barrio) && (
        <Field
          label="Barrio (opcional)"
          autoComplete="address-level3"
          maxLength={50}
          value={barrio}
          onChange={(e) => setArea({ complement, barrio: e.target.value })}
        />
      )}
      {(!outsideBogota || complement) && (
        <Field
          label="Apartamento / Casa (opcional)"
          placeholder="Ej: Torre 2, apto 301"
          autoComplete="address-line2"
          maxLength={75}
          value={complement}
          onChange={(e) => setArea({ complement: e.target.value, barrio })}
        />
      )}
      <Field
        label={outsideBogota ? "¿Cómo llegar? (opcional)" : "Indicaciones para la entrega (opcional)"}
        placeholder={outsideBogota ? "Ej: 200 m después de la escuela, portón verde" : "Ej: dejar en portería"}
        // El servidor guarda 200 caracteres para barrio, apartamento e indicaciones juntos.
        maxLength={outsideBogota && !barrio && !complement ? 150 : 60}
        value={notes}
        onChange={(e) => setAddressInfo({ address, city, addressExtra: e.target.value })}
      />
    </>
  )
}
