import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import {
  MESSAGE_MAX_LENGTH,
  PARA_MAX_LENGTH,
  SIGNATURE_MAX_LENGTH,
  cajasSummaryText,
  type CajaMensaje,
} from "@/features/checkout/personalMessage"

// Ventas où le message peut s'écrire : payées, OU en cours de vérification
// Bre-B (reserved/expired + payment_method 'transfer', ou déjà signalé puis
// écarté par "No llegó" : transfer_reported_at reste).
const WRITABLE = "status.in.(paid,completed),and(status.in.(reserved,expired),or(payment_method.eq.transfer,transfer_reported_at.not.is.null))"

// La page de confirmation a besoin du nombre de boîtes pour proposer un message
// par boîte. Le panier local est vidé après le paiement et le lien du correo
// Bre-B ouvre la page sans panier : le nombre vient donc d'ici. Aucun texte de
// message n'est renvoyé.
export async function GET(req: Request) {
  try {
    const ventaId = new URL(req.url).searchParams.get("ventaId")
    if (!ventaId) return NextResponse.json({ ok: false, error: "MISSING_VENTA_ID" })

    const { data: venta, error } = await getSupabase()
      .from("ventas")
      .select("quantity")
      .eq("id", ventaId)
      .maybeSingle()

    if (error) {
      console.error("MESSAGE INFO ERROR:", error)
      return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
    }
    if (!venta) return NextResponse.json({ ok: false, error: "NOT_FOUND" })

    return NextResponse.json({ ok: true, quantity: venta.quantity })
  } catch (error) {
    console.error("MESSAGE INFO ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

// Le message personnel s'écrit une seule fois : la ligne n'est mise à jour que
// tant que message_mensaje est NULL. Un envoi sans texte ("Continuar sin
// mensaje") écrit une chaîne vide, ce qui verrouille aussi. Le message reste
// sur la venta quand elle passe à 'paid' (aucune transition ne touche message_*).
//
// Deux formes :
// - { mensaje, de } : un seul message pour toutes les boîtes (comme avant).
// - { cajas: [{ para, mensaje, de }] } : un message par boîte, une entrée par
//   boîte de la commande, « para » obligatoire. Rangé dans message_cajas, avec
//   un texte lisible de toutes les boîtes dans message_mensaje.
export async function POST(req: Request) {
  try {
    const { ventaId, mensaje, de, cajas } = await req.json()

    if (!ventaId || typeof ventaId !== "string") {
      return NextResponse.json({ ok: false, error: "MISSING_VENTA_ID" })
    }

    const supabase = getSupabase()
    let payload: Record<string, unknown>

    if (cajas !== undefined) {
      if (!Array.isArray(cajas) || cajas.length < 2) {
        return NextResponse.json({ ok: false, error: "INVALID_CAJAS" })
      }

      const list: CajaMensaje[] = cajas.map((caja: Record<string, unknown> | null) => {
        const text = clean(caja?.mensaje, MESSAGE_MAX_LENGTH)
        return {
          para: clean(caja?.para, PARA_MAX_LENGTH),
          mensaje: text,
          de: text ? clean(caja?.de, SIGNATURE_MAX_LENGTH + 2) : "",
        }
      })

      if (list.some(caja => !caja.para)) {
        return NextResponse.json({ ok: false, error: "MISSING_PARA" })
      }

      const { data: venta, error: readError } = await supabase
        .from("ventas")
        .select("quantity")
        .eq("id", ventaId)
        .maybeSingle()

      if (readError) {
        console.error("MESSAGE SAVE ERROR:", readError)
        return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
      }
      if (!venta) return NextResponse.json({ ok: false, error: "NOT_FOUND" })
      if (venta.quantity !== list.length) {
        return NextResponse.json({ ok: false, error: "INVALID_CAJAS" })
      }

      payload = { message_mensaje: cajasSummaryText(list), message_de: "", message_cajas: list }
    } else {
      const text = clean(mensaje, MESSAGE_MAX_LENGTH)
      payload = { message_mensaje: text, message_de: text ? clean(de, SIGNATURE_MAX_LENGTH + 2) : "" }
    }

    const { data: updated, error } = await supabase
      .from("ventas")
      .update(payload)
      .eq("id", ventaId)
      .or(WRITABLE)
      .is("message_mensaje", null)
      .select("id")

    if (error) {
      console.error("MESSAGE SAVE ERROR:", error)
      return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
    }

    if (!updated?.length) {
      const { data: existing } = await supabase
        .from("ventas")
        .select("status, message_mensaje")
        .eq("id", ventaId)
        .maybeSingle()

      if (!existing) return NextResponse.json({ ok: false, error: "NOT_FOUND" })
      if (existing.message_mensaje !== null) return NextResponse.json({ ok: false, error: "ALREADY_SET" })
      return NextResponse.json({ ok: false, error: "NOT_PAID" })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("MESSAGE ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}
