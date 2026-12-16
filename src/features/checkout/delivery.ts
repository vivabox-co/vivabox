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

export const OUT_OF_ZONE_MESSAGE = "Por ahora solo enviamos en Bogotá y algunos municipios cercanos."

// Precio del envío estándar de un pedido.
export function deliveryPriceFor(zone: DeliveryZone): number {
  return DELIVERY_PRICE_COP[zone]
}
