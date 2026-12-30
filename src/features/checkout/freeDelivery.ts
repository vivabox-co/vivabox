// Envío gratis en Bogotá: dos rutas por semana, martes y viernes. Reemplaza al
// envío estándar de pago en Bogotá. Fuente única de verdad: checkout,
// api/checkout/start y los correos. Reglas en docs/09_checkout.md.

import { deliveryPriceFor, isBulkOrder, isLargeOrder, isLogoVenta, type DeliveryZone } from "./delivery"
import { EXACT_DAY_EXTRA_COP, EXACT_DAY_SPEED } from "./exactDay"
import { SAME_DAY_EXTRA_COP, SAME_DAY_SPEED, bogotaClock, isSameDayAvailable, isWorkingDay } from "./sameDay"

export const FREE_DAYS_LABEL = "martes y viernes"

// Valor guardado en ventas.delivery_speed cuando el comprador elige la ruta
// gratis ; la fecha de la ruta se escribe en ventas.delivery_date al pago
// (Raoul la lee).
export const FREE_RUN_SPEED = "free_run"

// Hora límite para entrar en la ruta del mismo día ; un pago confirmado puede
// llegar hasta las 11:30 (misma tolerancia que « mismo día »).
const CUTOFF_MINUTES = 11 * 60
export const FREE_RUN_PAID_CUTOFF_MINUTES = 11 * 60 + 30

// Minutos extra sobre la hora límite en fechas puntuales: el 24 y el 31 de
// diciembre se recibe hasta mediodía (pago confirmado hasta las 12:30).
const LATE_CUTOFF_MINUTES: Record<string, number> = { "2026-12-24": 60, "2026-12-31": 60 }

const TUESDAY = 2
const THURSDAY = 4
const FRIDAY = 5
const DAY_MS = 86400000

// 17:00Z = mediodía en Bogotá.
const noon = (iso: string) => new Date(`${iso}T17:00:00Z`)
const addDays = (iso: string, days: number) =>
  new Date(noon(iso).getTime() + days * DAY_MS).toISOString().slice(0, 10)
const isWorking = (iso: string) => isWorkingDay(bogotaClock(noon(iso)))

// Martes y viernes. Un viernes festivo adelanta la ruta al jueves ; un martes
// festivo no tiene ruta (se pasa a la siguiente).
export function isFreeRunDate(date: string): boolean {
  const weekday = noon(date).getUTCDay()
  const runDay =
    weekday === TUESDAY || weekday === FRIDAY || (weekday === THURSDAY && !isWorking(addDays(date, 1)))
  return runDay && isWorking(date)
}

function bogotaToday(now: Date): string {
  const { year, month, day } = bogotaClock(now)
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

// Fecha de la próxima ruta gratis para un pedido hecho (o pagado) en `now`.
export function nextFreeRun(now: Date = new Date(), cutoffMinutes = CUTOFF_MINUTES): string {
  const today = bogotaToday(now)
  const cutoff = cutoffMinutes + (LATE_CUTOFF_MINUTES[today] ?? 0)
  let date = bogotaClock(now).minutes < cutoff ? today : addDays(today, 1)
  while (!isFreeRunDate(date)) date = addDays(date, 1)
  return date
}

// ¿El pago entró a tiempo para la ruta de ese mismo día?
export function isFreeRunToday(paidAt: Date): boolean {
  return nextFreeRun(paidAt, FREE_RUN_PAID_CUTOFF_MINUTES) === bogotaToday(paidAt)
}

// « Hoy mismo » de pago: no se ofrece cuando la ruta gratis ya llega hoy.
export function isPaidSameDayAvailable(now: Date = new Date()): boolean {
  return isSameDayAvailable("Bogotá", now) && nextFreeRun(now) !== bogotaToday(now)
}

type QuoteInput = {
  zone: DeliveryZone
  quantity: number
  speed?: string | null
  date?: string | null
}

// `base`: envío estándar (lo cubre un código promo). `extra`: suplemento.
export function deliveryQuote({ zone, quantity, speed, date }: QuoteInput): { base: number; extra: number } {
  // Pedido grande en Bogotá: sin envío base, y « otra fecha » también gratis.
  const bulk = zone === "bogota" && isBulkOrder(quantity)
  const free =
    zone === "bogota" &&
    speed !== SAME_DAY_SPEED &&
    (bulk || speed !== EXACT_DAY_SPEED || (!!date && isFreeRunDate(date)))

  if (free) return { base: 0, extra: 0 }

  return {
    base: bulk ? 0 : deliveryPriceFor(zone),
    extra: speed === SAME_DAY_SPEED ? SAME_DAY_EXTRA_COP : speed === EXACT_DAY_SPEED ? EXACT_DAY_EXTRA_COP : 0,
  }
}

type FreeRunVenta = {
  delivery_type: string | null
  delivery_speed: string | null
  delivery_price?: number | null
  delivery_ciudad: string | null
  quantity?: number | null
  delivery_detalles?: string | null
}

// ¿La venta va en la ruta gratis ? `free_run` desde que se guarda la opción ;
// antes, la ruta se reconocía por un envío sin velocidad, gratis, en Bogotá.
export function isFreeRunVenta(venta: FreeRunVenta): boolean {
  if (venta.delivery_type !== "physical") return false
  // Los pedidos muy grandes tienen su propio plazo, aunque el envío sea gratis.
  if (isLargeOrder(venta.quantity ?? 1) || isLogoVenta(venta)) return false
  if (venta.delivery_speed === FREE_RUN_SPEED) return true
  return !venta.delivery_speed && venta.delivery_price === 0 && venta.delivery_ciudad === "Bogotá"
}

// Fecha de la ruta para un pago confirmado en `paidAt` (la que se guarda).
export function freeRunDateForPayment(paidAt: Date): string {
  return nextFreeRun(paidAt, FREE_RUN_PAID_CUTOFF_MINUTES)
}
