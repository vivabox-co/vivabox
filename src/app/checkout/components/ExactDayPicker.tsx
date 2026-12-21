"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { formatDayName } from "@/features/checkout/deliveryDates"

const WEEK_DAYS = ["L", "M", "M", "J", "V", "S", "D"]

type Props = {
  dates: string[]
  value: string
  onChange: (date: string) => void
  // Fechas sin costo de envío (rutas gratis en Bogotá).
  isFree?: (date: string) => boolean
}

// « 2026-12 » → celdas del mes, empezando en lunes (null = hueco).
function monthCells(month: string): (string | null)[] {
  const [year, index] = month.split("-").map(Number)
  const blanks = (new Date(Date.UTC(year, index - 1, 1)).getUTCDay() + 6) % 7
  const length = new Date(Date.UTC(year, index, 0)).getUTCDate()
  return [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ]
}

const monthTitle = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString("es-CO", { timeZone: "UTC", month: "long", year: "numeric" })

const navButton = "grid place-items-center w-9 h-9 rounded-[10px] border border-ink/15 text-ink disabled:opacity-30"

// Calendario desplegado bajo « Otra fecha »: solo se pueden tocar las fechas
// disponibles ; las gratuitas van en verde.
export default function ExactDayPicker({ dates, value, onChange, isFree }: Props) {
  const months = [...new Set(dates.map((date) => date.slice(0, 7)))]
  const [chosenMonth, setMonth] = useState(value.slice(0, 7))
  const index = Math.max(months.indexOf(chosenMonth), 0)
  const month = months[index]

  if (!month) return null

  return (
    <div role="group" aria-label="Fechas disponibles" className="rounded-[14px] border border-ink/10 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <button type="button" className={navButton} aria-label="Mes anterior" disabled={index === 0} onClick={() => setMonth(months[index - 1])}>
          <ChevronLeft size={18} />
        </button>
        <span className="text-sm font-bold text-ink first-letter:uppercase">{monthTitle(month)}</span>
        <button type="button" className={navButton} aria-label="Mes siguiente" disabled={index === months.length - 1} onClick={() => setMonth(months[index + 1])}>
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK_DAYS.map((day, i) => (
          <span key={i} aria-hidden="true" className="text-xs text-[#6B6B6B]">{day}</span>
        ))}
        {monthCells(month).map((date, i) => {
          if (!date) return <span key={`hueco-${i}`} />
          const day = Number(date.slice(8))
          if (!dates.includes(date)) {
            return <span key={date} className="h-10 grid place-items-center text-[13px] text-ink/25">{day}</span>
          }
          const free = isFree?.(date)
          return (
            <button
              key={date}
              type="button"
              aria-label={free ? `${formatDayName(date)}, gratis` : formatDayName(date)}
              aria-pressed={value === date}
              onClick={() => onChange(date)}
              className={`h-10 rounded-[10px] text-[13px] font-semibold transition-colors ${
                value === date
                  ? free
                    ? "bg-green-700 text-white"
                    : "bg-primary text-white"
                  : free
                    ? "bg-green-100 text-green-800 hover:bg-green-200"
                    : "border border-ink/10 text-ink hover:bg-primary/10"
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>

      {isFree && (
        <p className="flex items-center gap-1.5 text-xs text-[#6B6B6B]">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[3px] bg-green-500" />
          Envío gratis en Bogotá
        </p>
      )}
    </div>
  )
}
