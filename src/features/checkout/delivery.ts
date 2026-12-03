// Envío a domicilio: Bogotá y dos anillos de municipios cercanos de
// Cundinamarca. Fuente única de verdad: el checkout (visualización) y el
// servidor (api/checkout/start) la importan. La zona se deduce de la ciudad
// escrita (ver location.ts).

export type DeliveryZone = "bogota" | "cercana" | "alejada"

// Precio del envío estándar, en COP.
export const DELIVERY_PRICE_COP: Record<DeliveryZone, number> = {
  bogota: 9900,
  cercana: 14900,
  alejada: 19900,
}

// Municipios de Cundinamarca con pago en línea (nombres de data/municipios.ts).
// Los demás se coordinan por WhatsApp.
export const ZONE_MUNICIPIOS: Record<Exclude<DeliveryZone, "bogota">, readonly string[]> = {
  cercana: ["Chía", "Soacha", "Cota", "Funza", "Mosquera", "La Calera"],
  alejada: [
    "Sopó", "Cajicá", "Tenjo", "Madrid", "Tabio", "Zipaquirá",
    "Tocancipá", "Gachancipá", "Sibaté", "Bojacá", "Facatativá",
  ],
}

export const DELIVERY_ESTIMATE = "2–4 días hábiles"

// El envío estándar es gratis desde esta cantidad de cajas (una sola dirección
// por pedido). Los suplementos (mismo día, día exacto) se siguen cobrando.
export const FREE_DELIVERY_MIN_QUANTITY = 2
export const FREE_DELIVERY_HINT = "Envío estándar gratis desde 2 cajas a la misma dirección."

export const OUT_OF_ZONE_MESSAGE = "Por ahora solo enviamos en Bogotá y algunos municipios cercanos."

export function hasFreeDelivery(quantity: number): boolean {
  return quantity >= FREE_DELIVERY_MIN_QUANTITY
}

// Precio del envío estándar de un pedido.
export function deliveryPriceFor(zone: DeliveryZone, quantity: number): number {
  return hasFreeDelivery(quantity) ? 0 : DELIVERY_PRICE_COP[zone]
}
