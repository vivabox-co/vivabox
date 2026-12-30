// Pop-up de fin de año 2026: qué mensaje mostrar, y dónde.

export type HolidayPhase = "delivery" | "virtual"

// Hora de Bogotá (UTC-5). Hasta el 31 a mediodía: envío gratis ; después, y
// hasta el final del 1 de enero: la box virtual. Luego la pop-up desaparece sola.
const DELIVERY_ENDS = Date.parse("2026-12-31T12:00:00-05:00")
const VIRTUAL_ENDS = Date.parse("2027-01-02T00:00:00-05:00")

// Nunca durante una compra, en los mensajes ni en las páginas legales.
const HIDDEN_PATHS = [
  "/checkout",
  "/mensajes",
  "/pedido",
  "/proximamente",
  "/terminos-y-condiciones",
  "/politica-de-datos",
  "/cambios-y-devoluciones",
]

export function holidayPhase(now: Date): HolidayPhase | null {
  const time = now.getTime()
  if (time < DELIVERY_ENDS) return "delivery"
  return time < VIRTUAL_ENDS ? "virtual" : null
}

// Cerrada, vuelve a las 12 horas: un clic reflejo o un olvido no la pierden.
const REOPEN_AFTER_MS = 12 * 60 * 60 * 1000

// `closedAt` es lo guardado en el navegador (milisegundos). El antiguo valor "1"
// cuenta como cerrada hace mucho.
export function canReopen(closedAt: string | null, now: Date): boolean {
  if (!closedAt) return true
  return now.getTime() - Number(closedAt) >= REOPEN_AFTER_MS
}

export function isPopupPath(pathname: string): boolean {
  return !HIDDEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
