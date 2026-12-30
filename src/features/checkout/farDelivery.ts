// Envío fuera de los anillos cercanos: el resto de Cundinamarca y el resto del
// país. Precio en COP; `null` = zona cerrada: no se puede pagar en línea (ni el
// checkout ni el servidor la aceptan) y se coordina por WhatsApp.
// Para abrir una zona basta con poner su precio aquí. Abrir « cundinamarca »
// antes que « nacional », o las dos a la vez.
export type FarZone = "cundinamarca" | "nacional"

export const FAR_DELIVERY_PRICE_COP: Record<FarZone, number | null> = {
  cundinamarca: 19900,
  nacional: null,
}
