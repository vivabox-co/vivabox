// Opción « Día exacto » : el comprador elige la fecha de entrega, desde el
// segundo día hábil después de hoy y hasta 30 días. Hábil = lunes a sábado sin
// festivos. Fuente única de verdad: checkout, api/checkout/start y los correos.

import { bogotaClock, isWorkingDay } from "./sameDay"

// Suplemento sobre el envío estándar, en COP (ni los códigos ni el envío
// gratis lo reducen).
export const EXACT_DAY_EXTRA_COP = 5900

// Valor guardado en ventas.delivery_speed ; la fecha va en ventas.delivery_date.
export const EXACT_DAY_SPEED = "exact_day"

const MIN_WORKING_DAYS = 2
const MAX_CALENDAR_DAYS = 30

const isoOf = (date: Date) => date.toISOString().slice(0, 10)

function bogotaDate(now: Date): string {
  const { year, month, day } = bogotaClock(now)
  return isoOf(new Date(Date.UTC(year, month, day)))
}

// Fechas disponibles ("YYYY-MM-DD"), en orden.
export function exactDayOptions(now: Date = new Date()): string[] {
  const { year, month, day } = bogotaClock(now)
  const options: string[] = []
  let workingDays = 0
  for (let offset = 1; offset <= MAX_CALENDAR_DAYS; offset++) {
    // 17:00Z = mediodía en Bogotá.
    const date = new Date(Date.UTC(year, month, day + offset, 17))
    if (!isWorkingDay(bogotaClock(date))) continue
    workingDays++
    if (workingDays >= MIN_WORKING_DAYS) options.push(isoOf(date))
  }
  return options
}

export function isExactDayAvailable(date: unknown, now: Date = new Date()): date is string {
  return typeof date === "string" && exactDayOptions(now).includes(date)
}

// El pago entró el mismo día elegido o después: el equipo decide y escribe.
export function exactDayMissed(date: string, paidAt: Date): boolean {
  return bogotaDate(paidAt) >= date
}

// « jueves, 10 de diciembre »
export function formatExactDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-CO", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  })
}
