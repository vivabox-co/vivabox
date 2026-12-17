import { createHmac } from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"
import { normalizeCode } from "@/utils/normalizeCode"

// Vivabox digital: un código de activación y un link de regalo
// (app.vivabox.com.co/r/<id>, tabla `regalos`) por cada box de la venta.
//
// ensureDigitalGifts es idempotente y la llaman todos los caminos por los que
// una venta digital queda pagada o se muestra: pago Wompi, correo « paid »
// (es el que dispara Raoul al confirmar una transferencia) y la página de
// éxito. Códigos e ids se derivan de la venta con un HMAC: dos llamadas
// simultáneas calculan los mismos valores y chocan con la clave única en vez
// de crear duplicados.

const APP_URL = "https://app.vivabox.com.co"
const VALIDITY_DAYS = 180 // 6 meses desde el pago (docs/01_product.md)

// Alfabeto de los códigos: sin 0/O/1/I.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
// Debe cumplir el check de `regalos.id` y REGALO_ID_PATTERN en vivabox-app.
const ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"

function derive(label: string, alphabet: string, length: number) {
  const secret = process.env.GIFT_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error("GIFT_LINK_SECRET or SUPABASE_SERVICE_ROLE_KEY is required")
  const bytes = createHmac("sha256", secret).update(label).digest()
  return Array.from({ length }, (_, i) => alphabet[bytes[i] % alphabet.length]).join("")
}

export type GiftLink = { url: string; para: string }

export type DigitalGifts =
  | { ok: false; error: "NOT_FOUND" | "SERVER_ERROR" }
  | { ok: true; digital: boolean; paid: boolean; quantity: number; links: GiftLink[] }

type Venta = {
  id: string
  status: string
  delivery_type: string
  quantity: number
  buyer_name: string
  paid_at: string | null
  message_para: string | null
  message_cajas: unknown
}

function namesFor(venta: Venta): string[] {
  if (Array.isArray(venta.message_cajas)) {
    return venta.message_cajas.map(caja =>
      caja && typeof caja === "object" && typeof caja.para === "string" ? caja.para : ""
    )
  }
  return venta.quantity === 1 ? [venta.message_para ?? ""] : []
}

export async function ensureDigitalGifts(supabase: SupabaseClient, ventaId: string): Promise<DigitalGifts> {
  const { data: venta, error } = await supabase
    .from("ventas")
    .select("id, status, delivery_type, quantity, buyer_name, paid_at, message_para, message_cajas")
    .eq("id", ventaId)
    .maybeSingle<Venta>()

  if (error) {
    console.error("DIGITAL GIFTS VENTA ERROR:", error)
    return { ok: false, error: "SERVER_ERROR" }
  }
  if (!venta) return { ok: false, error: "NOT_FOUND" }

  const digital = venta.delivery_type === "digital"
  const paid = venta.status === "paid" || venta.status === "completed"
  const quantity = venta.quantity
  if (!digital || !paid) return { ok: true, digital, paid, quantity, links: [] }

  const { data: existing, error: codesError } = await supabase
    .from("activation_codes")
    .select("code_normalized")
    .eq("venta_id", ventaId)

  if (codesError || !existing) {
    console.error("DIGITAL GIFTS CODES ERROR:", codesError)
    return { ok: false, error: "SERVER_ERROR" }
  }

  const codes = existing.map(row => row.code_normalized as string)

  if (codes.length < quantity) {
    const paidAt = venta.paid_at ? new Date(venta.paid_at).getTime() : Date.now()
    const expiresAt = new Date(paidAt + VALIDITY_DAYS * 24 * 60 * 60 * 1000).toISOString()
    const rows = []
    for (let i = codes.length; i < quantity; i++) {
      const code = `VIVA-${derive(`code:${ventaId}:${i}`, CODE_ALPHABET, 8)}`
      rows.push({ venta_id: ventaId, code, code_normalized: normalizeCode(code), expires_at: expiresAt })
    }

    const { error: insertError } = await supabase
      .from("activation_codes")
      .upsert(rows, { onConflict: "code_normalized", ignoreDuplicates: true })

    if (insertError) {
      console.error("DIGITAL GIFTS CODE INSERT ERROR:", insertError)
      return { ok: false, error: "SERVER_ERROR" }
    }
    codes.push(...rows.map(row => row.code_normalized))
  }

  const { data: regalos, error: regalosError } = await supabase
    .from("regalos")
    .select("id, code_normalized")
    .in("code_normalized", codes)

  if (regalosError || !regalos) {
    console.error("DIGITAL GIFTS LINKS ERROR:", regalosError)
    return { ok: false, error: "SERVER_ERROR" }
  }

  const ids = regalos.map(row => row.id as string)
  const linked = new Set(regalos.map(row => row.code_normalized))

  if (ids.length < quantity) {
    const rows = codes
      .filter(code => !linked.has(code))
      .sort()
      .slice(0, quantity - ids.length)
      .map(code => ({
        id: derive(`regalo:${code}`, ID_ALPHABET, 8),
        code_normalized: code,
        // El nombre de quien recibe se escribe después del pago, con el
        // mensaje: la página /r/<id> lo lee de la venta.
        recipient_name: "",
        sender_name: venta.buyer_name,
      }))

    const { error: insertError } = await supabase
      .from("regalos")
      .upsert(rows, { onConflict: "id", ignoreDuplicates: true })

    if (insertError) {
      console.error("DIGITAL GIFTS LINK INSERT ERROR:", insertError)
      return { ok: false, error: "SERVER_ERROR" }
    }
    ids.push(...rows.map(row => row.id))
  }

  // Mismo orden que usa vivabox-app para saber qué mensaje le toca a cada link.
  const names = namesFor(venta)
  const links = ids.sort().map((id, i) => ({ url: `${APP_URL}/r/${id}`, para: names[i] ?? "" }))

  return { ok: true, digital, paid, quantity, links }
}
