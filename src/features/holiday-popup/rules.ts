// Pop-up de Navidad 2026: qué mensaje mostrar, y dónde.

export type HolidayPhase = "delivery" | "virtual"

// Hora de Bogotá (UTC-5). Hasta el 24 a mediodía: envío gratis ; después, y
// hasta el final del 25: la box virtual. Luego la pop-up desaparece sola.
const DELIVERY_ENDS = Date.parse("2026-12-24T12:00:00-05:00")
const VIRTUAL_ENDS = Date.parse("2026-12-26T00:00:00-05:00")

// Nunca durante una compra, en los mensajes ni en las páginas legales.
const HIDDEN_PATHS = [
  "/checkout",
  "/mensajes",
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

export function isPopupPath(pathname: string): boolean {
  return !HIDDEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
