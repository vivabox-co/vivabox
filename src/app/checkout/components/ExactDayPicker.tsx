"use client"

import { useState } from "react"

import { formatExactDay } from "@/features/checkout/exactDay"
import { formatDayName, formatShortDay } from "@/features/checkout/deliveryDates"

const QUICK_DATES = 5

type Props = {
  dates: string[]
  value: string
  onChange: (date: string) => void
}

const chip = (selected: boolean) =>
  `rounded-[10px] border px-2 py-2 text-[13px] font-semibold transition-colors ${
    selected ? "border-primary bg-primary text-white" : "border-ink/15 text-ink hover:bg-primary/10"
  }`

// Las próximas fechas a un toque ; « Otra fecha » abre la lista completa.
export default function ExactDayPicker({ dates, value, onChange }: Props) {
  const quick = dates.slice(0, QUICK_DATES)
  const later = value !== "" && !quick.includes(value)
  const [open, setOpen] = useState(false)
  const showList = open || later

  return (
    <div className="space-y-2 px-0.5">
      <div role="group" aria-label="Fechas disponibles" className="grid grid-cols-3 gap-1.5">
        {quick.map((date) => (
          <button
            key={date}
            type="button"
            aria-label={formatDayName(date)}
            aria-pressed={value === date}
            onClick={() => {
              setOpen(false)
              onChange(date)
            }}
            className={chip(value === date)}
          >
            {formatShortDay(date)}
          </button>
        ))}
        <button type="button" aria-expanded={showList} onClick={() => setOpen(true)} className={chip(later)}>
          Otra fecha
        </button>
      </div>

      {showList && (
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80">
          Día de entrega
          <select className="vb-input font-normal" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Elige una fecha</option>
            {dates.map((date) => (
              <option key={date} value={date}>{formatExactDay(date)}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
