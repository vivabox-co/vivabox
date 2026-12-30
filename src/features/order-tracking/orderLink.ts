// Link privado del comprador: /pedido/<id completo de la venta>. El id no se
// puede adivinar y ya viaja en los demás links que recibe el comprador. Nunca
// la referencia corta (VB-XXXXXX). Raoul arma el mismo link en sus WhatsApp:
// no cambiar el formato sin avisar.
const VENTA_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isVentaId = (id: string): boolean => VENTA_ID_RE.test(id)
export const orderPath = (ventaId: string): string => `/pedido/${ventaId}`
