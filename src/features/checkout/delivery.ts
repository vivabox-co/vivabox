// Envío a domicilio: solo Bogotá y el resto de Cundinamarca. Se cobra una vez
// por pedido, sin importar la cantidad de cajas. Fuente única de verdad: el
// checkout (visualización) y el servidor (api/checkout/start) la importan.
// La zona se deduce de la ciudad escrita (ver location.ts).

export type DeliveryZone = "bogota" | "cundinamarca"

// Precio del envío estándar, en COP.
export const DELIVERY_PRICE_COP: Record<DeliveryZone, number> = {
  bogota: 10000,
  cundinamarca: 12000,
}

export const OUT_OF_ZONE_MESSAGE = "Por ahora solo enviamos en Bogotá y Cundinamarca."

export function deliveryPriceFor(zone: DeliveryZone): number {
  return DELIVERY_PRICE_COP[zone]
}
