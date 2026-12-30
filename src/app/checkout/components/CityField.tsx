"use client"

import { useState } from "react"
import { MessageCircle } from "lucide-react"

import { FREE_DELIVERY_MIN_BOXES, OUT_OF_ZONE_MESSAGE, deliveryEstimate, deliveryPriceFor, isBulkOrder, isFarZone, needsDeliveryQuote } from "@/features/checkout/delivery"
import { FREE_DAYS_LABEL } from "@/features/checkout/freeDelivery"
import { looksLikeAddress, resolveCity, splitAddressFromCity, suggestPlaces, type Place } from "@/features/checkout/location"
import { formatPrice } from "@/utils/formatPrice"
import { whatsappLink } from "@/utils/whatsappLink"

type Props = {
  value: string
  quantity: number
  // Dirección ya escrita en su campo; si está vacío, una dirección puesta aquí se le pasa.
  address?: string
  onChange: (value: string) => void
  onMoveAddress?: (address: string, city: string) => void
}

function HelpLink({ message }: { message: string }) {
  return (
    <a
      href={whatsappLink(message)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 font-semibold text-ink underline underline-offset-2"
    >
      <MessageCircle size={14} strokeWidth={2} />
      Escríbenos por WhatsApp
    </a>
  )
}

export default function CityField({ value, quantity, address = "", onChange, onMoveAddress }: Props) {
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [active, setActive] = useState(-1)
  const [moved, setMoved] = useState(false)

  const result = resolveCity(value)
  const place = result.status === "found" ? result.place : null
  const suggestions = suggestPlaces(value)
  // Nada que sugerir cuando el texto ya es exactamente la única opción.
  const settled = suggestions.length === 1 && suggestions[0].label === value
  const isAddress = looksLikeAddress(value)
  const open = focused && !dismissed && suggestions.length > 0 && !settled

  function choose(next: Place) {
    onChange(next.label)
    setDismissed(true)
    setActive(-1)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open) return
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const step = e.key === "ArrowDown" ? 1 : -1
      setActive((i) => (Math.max(i, step > 0 ? -1 : 0) + step + suggestions.length) % suggestions.length)
    } else if (e.key === "Enter" && suggestions[active]) {
      e.preventDefault()
      choose(suggestions[active])
    } else if (e.key === "Escape") {
      setDismissed(true)
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80">
        Ciudad o municipio
        <input
          className="vb-input font-normal"
          role="combobox"
          aria-expanded={open}
          aria-controls="city-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `city-option-${active}` : undefined}
          autoComplete="off"
          placeholder="Bogotá, Chía, Soacha…"
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            setDismissed(false)
            setActive(-1)
            setMoved(false)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            if (isAddress && onMoveAddress && !address.trim()) {
              const split = splitAddressFromCity(value)
              onMoveAddress(split.address, split.city)
              setMoved(true)
              return
            }
            if (place && place.label !== value) onChange(place.label)
          }}
          onKeyDown={handleKeyDown}
        />
      </label>

      {open && (
        <ul id="city-suggestions" role="listbox" aria-label="Ciudades" className="vb-card p-1.5">
          {suggestions.map((s, i) => (
            <li
              key={s.label}
              id={`city-option-${i}`}
              role="option"
              aria-selected={i === active}
              // preventDefault: el campo no pierde el foco antes del clic.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(s)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 rounded-[10px] px-3 py-2.5 text-sm hover:bg-primary/10 ${i === active ? "bg-primary/10" : ""}`}
            >
              <span className="font-semibold text-ink">{s.name}</span>
              <span className="text-xs text-[#6B6B6B] text-right">{s.department}</span>
            </li>
          ))}
        </ul>
      )}

      <div role="status" className="text-xs leading-relaxed text-[#6B6B6B] empty:hidden">
        {place && place.zone !== "outside" && needsDeliveryQuote(place.zone, quantity) && (
          <p>
            Desde {FREE_DELIVERY_MIN_BOXES} cajas, el envío a {place.name} lo coordinamos contigo.{" "}
            <HelpLink
              message={`Hola Vivabox, quiero ${quantity} Vivabox con envío a ${place.name} (${place.department}). ¿Me ayudan con el envío y el precio?`}
            />
          </p>
        )}
        {place && place.zone !== "outside" && !needsDeliveryQuote(place.zone, quantity) && (
          <p>
            Envío {place.zone === "bogota" ? "en Bogotá" : `a ${place.name}`}:{" "}
            {place.zone === "bogota"
              ? isBulkOrder(quantity)
                ? `gratis desde ${FREE_DELIVERY_MIN_BOXES} cajas`
                : `gratis los ${FREE_DAYS_LABEL}`
              : `$${formatPrice(deliveryPriceFor(place.zone))}${isFarZone(place.zone) ? ` · ${deliveryEstimate(place.zone)}` : ""}`}
          </p>
        )}
        {place?.zone === "outside" && (
          <div className="space-y-1">
            <p className="text-accent-red">{OUT_OF_ZONE_MESSAGE}</p>
            <p>
              ¿Necesitas enviarla a {place.name}?{" "}
              <HelpLink
                message={`Hola Vivabox, quiero ${quantity} Vivabox con envío a ${place.name} (${place.department}), fuera de la zona de envío en línea. ¿Me ayudan con el envío y el precio?`}
              />
            </p>
          </div>
        )}
        {!open && result.status === "ambiguous" && (
          <p className="text-accent-red">Hay varios lugares con ese nombre. Vuelve al campo y elige el tuyo en la lista.</p>
        )}
        {moved && !value.trim() && (
          <p>
            Esa es tu dirección: ya la pasamos al campo «Dirección». ¿En qué ciudad queda?{" "}
            <button
              type="button"
              onClick={() => { onChange("Bogotá"); setMoved(false) }}
              className="font-semibold text-ink underline underline-offset-2"
            >
              Es en Bogotá
            </button>
          </p>
        )}
        {!open && isAddress && result.status !== "found" && (
          <p>
            Parece una dirección. Aquí va solo la ciudad (por ejemplo, Bogotá); la dirección va en el campo de abajo.
          </p>
        )}
        {!open && !isAddress && result.status === "unknown" && (
          <div className="space-y-1">
            <p className="text-accent-red">No reconocemos esa ciudad. Revisa cómo está escrita y elígela en la lista.</p>
            <p>
              ¿No aparece?{" "}
              <HelpLink
                message={`Hola Vivabox, quiero ${quantity} Vivabox con envío a «${value.trim()}» y no encuentro ese lugar en la lista. ¿Me ayudan?`}
              />
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
