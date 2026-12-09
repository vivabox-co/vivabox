import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import { sendCajasMessagesEmails } from "@/services/cajasMessageEmail"
import { cajasSummaryText, cleanCajas, splitSignature, type CajaMensaje } from "@/features/checkout/personalMessage"

// Lien secret /mensajes/[jeton] : permet à une cliente dont la commande est
// déjà verrouillée (message déjà écrit ou ignoré) d'écrire un message par boîte.
// Le jeton est créé à la main (scripts/mensajes-link.mts), à usage unique.

type Venta = {
  id: string
  quantity: number
  buyer_name: string
  buyer_email: string
  message_mensaje: string | null
  message_de: string | null
  message_cajas: CajaMensaje[] | null
  message_token_expires_at: string | null
  message_token_used_at: string | null
}

const COLUMNS = "id, quantity, buyer_name, buyer_email, message_mensaje, message_de, message_cajas, message_token_expires_at, message_token_used_at"

async function findVenta(token: string): Promise<{ venta?: Venta; error?: string }> {
  // Un jeton généré par le script fait 43 caractères ; on écarte le reste sans
  // toucher à la base.
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { error: "INVALID_TOKEN" }

  const { data, error } = await getSupabase().from("ventas").select(COLUMNS).eq("message_token", token).maybeSingle<Venta>()
  if (error) {
    console.error("MENSAJES LOOKUP ERROR:", error)
    return { error: "SERVER_ERROR" }
  }
  if (!data) return { error: "INVALID_TOKEN" }
  if (data.message_token_used_at) return { error: "ALREADY_USED" }
  if (!data.message_token_expires_at || new Date(data.message_token_expires_at) <= new Date()) return { error: "EXPIRED" }
  return { venta: data }
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const { venta, error } = await findVenta(token)
  if (!venta) return NextResponse.json({ ok: false, error })

  // Pré-remplissage : ce qu'elle avait déjà écrit (un message commun ou une
  // liste par boîte) va dans la première boîte.
  const first = venta.message_cajas?.[0]
  const initial = first
    ? { para: first.para, mensaje: first.mensaje, ...splitSignature(first.de) }
    : { para: "", mensaje: venta.message_mensaje ?? "", ...splitSignature(venta.message_de ?? "") }

  return NextResponse.json({ ok: true, quantity: venta.quantity, buyerName: venta.buyer_name, initial })
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const { venta, error } = await findVenta(token)
    if (!venta) return NextResponse.json({ ok: false, error })

    const { cajas } = await req.json()
    if (!Array.isArray(cajas) || cajas.length !== venta.quantity) {
      return NextResponse.json({ ok: false, error: "INVALID_CAJAS" })
    }

    const list = cleanCajas(cajas)
    if (list.some(caja => !caja.para)) return NextResponse.json({ ok: false, error: "MISSING_PARA" })

    // Écriture atomique : seule la première requête avec ce jeton passe.
    const now = new Date().toISOString()
    const { data: updated, error: updateError } = await getSupabase()
      .from("ventas")
      .update({
        message_mensaje: cajasSummaryText(list),
        message_de: "",
        message_cajas: list,
        message_token_used_at: now,
      })
      .eq("id", venta.id)
      .eq("message_token", token)
      .is("message_token_used_at", null)
      .gt("message_token_expires_at", now)
      .select("id")

    if (updateError) {
      console.error("MENSAJES SAVE ERROR:", updateError)
      return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
    }
    if (!updated?.length) return NextResponse.json({ ok: false, error: "ALREADY_USED" })

    await sendCajasMessagesEmails({ ventaId: venta.id, buyerName: venta.buyer_name, buyerEmail: venta.buyer_email, cajas: list })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("MENSAJES ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}
