import type { SupabaseClient } from "@supabase/supabase-js"
import { ensureDigitalGifts } from "@/features/checkout/digitalGifts"
import type { HojaRegalo } from "./regaloPdf"

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

// Los datos de cada hoja, en el orden de los links (ensureDigitalGifts): el
// n-ésimo link lleva el n-ésimo mensaje, igual que la página /r/<id>.
// null: la venta no existe, no es digital o aún no está pagada.
export async function getHojasRegalo(supabase: SupabaseClient, ventaId: string): Promise<HojaRegalo[] | null> {
  const gifts = await ensureDigitalGifts(supabase, ventaId)
  if (!gifts.ok) {
    if (gifts.error === "NOT_FOUND") return null
    throw new Error("digital gifts unavailable")
  }
  if (!gifts.links.length) return null

  const ids = gifts.links.map(link => link.url.split("/").pop()!)
  const [ventaResult, regalosResult, codesResult] = await Promise.all([
    supabase.from("ventas").select("buyer_name, message_de, message_mensaje, message_cajas").eq("id", ventaId).maybeSingle(),
    supabase.from("regalos").select("id, code_normalized").in("id", ids),
    supabase.from("activation_codes").select("code_normalized, expires_at").eq("venta_id", ventaId),
  ])
  const error = ventaResult.error ?? regalosResult.error ?? codesResult.error
  if (error || !ventaResult.data) throw error ?? new Error("venta not found")

  const venta = ventaResult.data
  const codeOf = new Map((regalosResult.data ?? []).map(row => [row.id, row.code_normalized as string]))
  const expiryOf = new Map((codesResult.data ?? []).map(row => [row.code_normalized, row.expires_at as string | null]))
  const cajas = Array.isArray(venta.message_cajas) ? venta.message_cajas : null

  return gifts.links.map((link, i) => {
    const code = codeOf.get(ids[i])
    if (!code) throw new Error("gift without code")
    const mensaje = text(cajas ? cajas[i]?.mensaje : venta.message_mensaje)
    return {
      para: link.para.trim(),
      mensaje,
      de: mensaje ? text(cajas ? cajas[i]?.de : venta.message_de) : text(venta.buyer_name),
      code,
      url: link.url,
      expiresAt: expiryOf.get(code) ?? null,
    }
  })
}
