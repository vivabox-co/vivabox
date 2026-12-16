"use client"

import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { standardizeAddress } from "@/features/checkout/address"

function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80 min-w-0">
      {label}
      <input className="vb-input font-normal" {...input} />
    </label>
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

  function standardize() {
    const next = standardizeAddress(address, complement)
    if (next.address !== address) setAddressInfo({ address: next.address, city, addressExtra: notes })
    if (next.complement !== complement) setArea({ complement: next.complement, barrio })
  }

  return (
    <>
      <Field
        label="Dirección"
        placeholder="Ej: Carrera 71D # 1-14 Sur"
        autoComplete="street-address"
        maxLength={200}
        value={address}
        onChange={(e) => setAddressInfo({ address: e.target.value, city, addressExtra: notes })}
        onBlur={standardize}
      />
      <Field
        label="Barrio (opcional)"
        autoComplete="address-level3"
        maxLength={50}
        value={barrio}
        onChange={(e) => setArea({ complement, barrio: e.target.value })}
      />
      <Field
        label="Apartamento / Casa (opcional)"
        placeholder="Ej: Torre 2, apto 301"
        autoComplete="address-line2"
        maxLength={75}
        value={complement}
        onChange={(e) => setArea({ complement: e.target.value, barrio })}
      />
      <Field
        label="Indicaciones para la entrega (opcional)"
        placeholder="Ej: dejar en portería"
        maxLength={60}
        value={notes}
        onChange={(e) => setAddressInfo({ address, city, addressExtra: e.target.value })}
      />
    </>
  )
}
