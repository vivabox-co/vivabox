import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import { computeIntegritySignature, getWompiPublicKey, sandboxPaymentsBlocked } from "@/services/wompi"
import { checkRateLimit, getClientIp } from "@/utils/rateLimit"

const RESERVATION_TTL_MS = 30 * 60 * 1000 // 30 min

export async function POST(req: Request) {
  try {
    // Chaque appel signe un montant : on borne par IP (un acheteur réel en
    // fait très peu) pour éviter le martèlement de la base et de la signature.
    const allowed = await checkRateLimit(getSupabase(), `ip:${getClientIp(req)}`, "checkout_pay", 30, 15)
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "TOO_MANY_ATTEMPTS" }, { status: 429 })
    }

    const body = await req.json()
    const { ventaId } = body

    if (!ventaId) {
      return NextResponse.json({ ok: false, error: "MISSING_VENTA_ID" })
    }

    if (sandboxPaymentsBlocked()) {
      console.error("PAY: Wompi sandbox key refused (shared production database)")
      return NextResponse.json({ ok: false, error: "PAYMENTS_UNAVAILABLE" })
    }

    const supabase = getSupabase()

    const { data: venta, error: fetchError } = await supabase
      .from("ventas")
      .select("id, status, created_at, total")
      .eq("id", ventaId)
      .single()

    if (fetchError || !venta) {
      return NextResponse.json({ ok: false, error: "NOT_FOUND" })
    }

    if (venta.status === "paid" || venta.status === "completed") {
      return NextResponse.json({ ok: false, error: "ALREADY_PAID" })
    }

    if (venta.status === "expired") {
      return NextResponse.json({ ok: false, error: "RESERVATION_EXPIRED" })
    }

    const age = Date.now() - new Date(venta.created_at).getTime()

    if (age > RESERVATION_TTL_MS) {
      await supabase.from("ventas").update({ status: "expired" }).eq("id", ventaId)
      return NextResponse.json({ ok: false, error: "RESERVATION_EXPIRED" })
    }

    // La reference Wompi est réutilisée à chaque tentative pour une même
    // venta : Wompi l'autorise tant que la tentative précédente n'est pas
    // APPROVED (déclinée/annulée/en attente n'empêche pas de réessayer).
    const reference = venta.id
    const currency = "COP"
    const amountInCents = venta.total * 100

    const signature = computeIntegritySignature({ reference, amountInCents, currency })

    const origin = new URL(req.url).origin
    const redirectUrl = `${origin}/checkout/pago/retorno?ventaId=${venta.id}`

    return NextResponse.json({
      ok: true,
      wompi: {
        publicKey: getWompiPublicKey(),
        currency,
        amountInCents,
        reference,
        signature,
        redirectUrl,
      },
    })

  } catch (error) {
    console.error("PAY ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}
