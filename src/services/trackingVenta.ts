import { isVentaId } from "@/features/order-tracking/orderLink"
import type { TrackingVenta } from "@/features/order-tracking/orderTracking"
import { getSupabase } from "@/services/supabase"

// Solo lo que la página necesita: ni dirección, ni teléfono, ni código.
const COLUMNS =
  "id, status, quantity, buyer_name, recipient_name, delivery_type, delivery_speed, delivery_date, delivery_price, delivery_ciudad, delivery_detalles, paid_at, prepared_at, shipped_at, received_at, received_status, cancelled_at"

// null: el link no corresponde a ninguna venta. Un fallo de la base sí lanza,
// para no decirle al comprador que su pedido no existe.
export async function findTrackingVenta(id: string): Promise<TrackingVenta | null> {
  if (!isVentaId(id)) return null
  const { data, error } = await getSupabase().from("ventas").select(COLUMNS).eq("id", id).maybeSingle<TrackingVenta>()
  if (error) throw new Error(`TRACKING LOOKUP ERROR: ${error.message}`)
  return data
}
