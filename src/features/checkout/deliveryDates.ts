// Fechas que el checkout muestra al comprador: la ventana del envío estándar y
// los nombres cortos de los días. Las reglas de « día exacto » están en
// exactDay.ts.

import { bogotaClock, isSameDayAvailable, isWorkingDay } from "./sameDay"

type WorkingDays = { min: number; max: number }

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const SHORT_WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"]
const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

const parse = (date: string) => new Date(`${date}T12:00:00Z`)

// « sábado 5 »
export function formatDayName(date: string): string {
  const d = parse(date)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}`
}

// « sáb 5 »
export function formatShortDay(date: string): string {
  const d = parse(date)
  return `${SHORT_WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}`
}

// Entrega estándar: `days` días hábiles (ver deliveryDays) desde el despacho. Se despacha hoy si el
// pedido entra antes de la hora límite de un día hábil; si no, el siguiente.
export function standardWindow(now: Date, days: WorkingDays): { from: string; to: string } {
  const { year, month, day } = bogotaClock(now)
  // 17:00Z = mediodía en Bogotá.
  const at = (offset: number) => new Date(Date.UTC(year, month, day + offset, 17))
  const isWorking = (offset: number) => isWorkingDay(bogotaClock(at(offset)))

  let offset = 0
  if (!isSameDayAvailable("Bogotá", now)) {
    do offset++
    while (!isWorking(offset))
  }

  const delivery: string[] = []
  while (delivery.length < days.max) {
    offset++
    if (isWorking(offset)) delivery.push(at(offset).toISOString().slice(0, 10))
  }
  return { from: delivery[days.min - 1], to: delivery[days.max - 1] }
}

// « Llega entre sáb 5 y mié 9 de diciembre »
export function formatStandardWindow(now: Date, days: WorkingDays): string {
  const { from, to } = standardWindow(now, days)
  return `Llega entre ${formatShortDay(from)} y ${formatShortDay(to)} de ${MONTHS[parse(to).getUTCMonth()]}`
}
