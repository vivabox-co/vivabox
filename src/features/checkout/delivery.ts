// Envío a domicilio: Bogotá, dos anillos de municipios cercanos de Cundinamarca
// y dos zonas lejanas (precios y apertura en farDelivery.ts). Fuente única de verdad: el checkout (visualización) y el
// servidor (api/checkout/start) la importan. La zona se deduce de la ciudad
// escrita (ver location.ts).

import { FAR_DELIVERY_PRICE_COP, type FarZone } from "./farDelivery"

type NearZone = "bogota" | "cercana" | "alejada"
export type DeliveryZone = NearZone | FarZone

// Precio del envío estándar, en COP.
export const DELIVERY_PRICE_COP: Record<NearZone, number> = {
  bogota: 9900,
  cercana: 14900,
  alejada: 19900,
}

export function isFarZone(zone: DeliveryZone | null): zone is FarZone {
  return zone === "cundinamarca" || zone === "nacional"
}

// Sin precio, la zona no permite pagar en línea.
export function isZoneOpen(zone: DeliveryZone): boolean {
  return !isFarZone(zone) || FAR_DELIVERY_PRICE_COP[zone] !== null
}

// Municipios de los dos anillos cercanos (nombres de data/municipios.ts).
export const ZONE_MUNICIPIOS: Record<Exclude<NearZone, "bogota">, readonly string[]> = {
  cercana: ["Chía", "Soacha", "Cota", "Funza", "Mosquera", "La Calera"],
  alejada: [
    "Sopó", "Cajicá", "Tenjo", "Madrid", "Tabio", "Zipaquirá",
    "Tocancipá", "Gachancipá", "Sibaté", "Bojacá", "Facatativá",
  ],
}

// Plazo del envío estándar, en días hábiles. En las zonas lejanas no se ofrece
// fecha exacta.
export function deliveryDays(zone: DeliveryZone | null): { min: number; max: number } {
  return isFarZone(zone) ? { min: 3, max: 6 } : { min: 2, max: 4 }
}

export function deliveryEstimate(zone: DeliveryZone | null): string {
  const { min, max } = deliveryDays(zone)
  return `${min}–${max} días hábiles`
}

// Se cobra un solo envío estándar por pedido (una sola dirección), sea cual
// sea la cantidad de cajas. Los suplementos (mismo día, día
// exacto) se cobran una vez por pedido.
export const SHARED_DELIVERY_HINT = "Pagas un solo envío, lleves las cajas que lleves a la misma dirección."

// Pedidos grandes: en Bogotá el envío es gratis; fuera de Bogotá se coordina
// por WhatsApp (depende del municipio), sin pago en línea.
export const FREE_DELIVERY_MIN_BOXES = 5
export const BULK_DELIVERY_HINT = `Desde ${FREE_DELIVERY_MIN_BOXES} cajas, el envío en Bogotá es gratis.`
// « Hoy mismo » y « Otra fecha » solo hasta esta cantidad.
export const EXPRESS_MAX_BOXES = 10
// Por encima, no van en la ruta de martes y viernes: se anuncia este plazo.
export const LARGE_ORDER_ESTIMATE = "3–4 días"

// Con logo hay que producirlo: ni ruta gratis, ni « hoy mismo », ni otra fecha.
export const LOGO_ORDER_ESTIMATE = "máximo 10 días"

// Sin columna propia en `ventas`: el pedido con logo se marca al inicio de
// delivery_detalles, que el equipo ya ve en sus correos y herramientas.
export const LOGO_MARK = "[CON LOGO]"

export function isLogoVenta(venta: { delivery_detalles?: string | null }): boolean {
  return !!venta.delivery_detalles?.startsWith(LOGO_MARK)
}

export function logoDetails(details: string, withLogo: boolean): string {
  const clean = details.replaceAll(LOGO_MARK, "").trim()
  return withLogo ? `${LOGO_MARK} ${clean}`.trim() : clean
}

export function isLargeOrder(quantity: number): boolean {
  return quantity > EXPRESS_MAX_BOXES
}

export function isBulkOrder(quantity: number): boolean {
  return quantity >= FREE_DELIVERY_MIN_BOXES
}

export function needsDeliveryQuote(zone: DeliveryZone | null, quantity: number): boolean {
  return isBulkOrder(quantity) && zone !== null && zone !== "bogota"
}

// Textos que cambian solos al abrir una zona lejana.
export const DELIVERY_AREA_LABEL = isZoneOpen("nacional")
  ? "Toda Colombia"
  : isZoneOpen("cundinamarca")
    ? "Bogotá y Cundinamarca"
    : "Bogotá y alrededores"

export const OUT_OF_ZONE_MESSAGE = isZoneOpen("nacional")
  ? "No reconocemos esa ciudad."
  : isZoneOpen("cundinamarca")
    ? "Por ahora solo enviamos en Bogotá y Cundinamarca."
    : "Por ahora solo enviamos en Bogotá y algunos municipios cercanos."

// Precio del envío estándar de un pedido.
export function deliveryPriceFor(zone: DeliveryZone): number {
  if (!isFarZone(zone)) return DELIVERY_PRICE_COP[zone]
  const price = FAR_DELIVERY_PRICE_COP[zone]
  // Nunca un envío « gratis » por falta de precio.
  if (price === null) throw new Error(`Zona de envío sin precio: ${zone}`)
  return price
}
