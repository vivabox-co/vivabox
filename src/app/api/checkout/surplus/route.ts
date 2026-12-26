import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import { computeIntegritySignature, fetchWompiTransaction, getWompiPublicKey, sandboxPaymentsBlocked } from "@/services/wompi"
import { BOOKING_SURPLUS_PREFIX, finalizeBookingSurplusPayment } from "@/features/checkout/finalizeBookingSurplusPayment"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Paiement Wompi des "personas extra", appelé par le serveur de
// vivabox-appben (app/api/extra-payment/[token]) : les clés Wompi restent ici,
// au même endroit que le webhook. Comme /api/checkout/pay avec ventaId, l'id
// (UUID non devinable) suffit, et le montant vient TOUJOURS de la base.
//
// - start  : paramètres signés du widget pour une demande encore à payer.
// - verify : relit la transaction chez Wompi et finalise en secours du webhook.
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))

    if (sandboxPaymentsBlocked()) {
      console.error("SURPLUS: Wompi sandbox key refused (shared production database)")
      return NextResponse.json({ ok: false, error: "PAYMENTS_UNAVAILABLE" })
    }

    const supabase = getSupabase()

    if (body.action === "start") {
      if (typeof body.requestId !== "string" || !UUID_RE.test(body.requestId)) {
        return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400 })
      }

      const { data: request, error } = await supabase
        .from("booking_extra_payments")
        .select("id, amount, status")
        .eq("id", body.requestId)
        .maybeSingle<{ id: string; amount: number; status: string }>()

      if (error) {
        console.error("SURPLUS FETCH ERROR:", error)
        return NextResponse.json({ ok: false, error: "SERVER_ERROR" }, { status: 500 })
      }
      if (!request || request.status !== "pending") {
        return NextResponse.json({ ok: false, error: "NOT_PENDING" })
      }

      const reference = `${BOOKING_SURPLUS_PREFIX}${request.id}`
      const currency = "COP"
      const amountInCents = request.amount * 100

      return NextResponse.json({
        ok: true,
        wompi: {
          publicKey: getWompiPublicKey(),
          currency,
          amountInCents,
          reference,
          signature: computeIntegritySignature({ reference, amountInCents, currency }),
        },
      })
    }

    if (body.action === "verify") {
      if (typeof body.transactionId !== "string" || !/^[\w-]{5,100}$/.test(body.transactionId)) {
        return NextResponse.json({ ok: false, error: "INVALID_REQUEST" }, { status: 400 })
      }

      const transaction = await fetchWompiTransaction(body.transactionId, getWompiPublicKey())
      if (!transaction) return NextResponse.json({ ok: false, error: "TRANSACTION_NOT_FOUND" })
      if (!transaction.reference.startsWith(BOOKING_SURPLUS_PREFIX)) {
        return NextResponse.json({ ok: false, error: "REFERENCE_MISMATCH" })
      }
      if (transaction.status === "PENDING") return NextResponse.json({ ok: true, status: "pending" })
      if (transaction.status !== "APPROVED") return NextResponse.json({ ok: true, status: "declined" })

      const result = await finalizeBookingSurplusPayment(supabase, transaction.reference.slice(BOOKING_SURPLUS_PREFIX.length), {
        amountInCents: transaction.amount_in_cents,
        currency: transaction.currency,
        transactionId: transaction.id,
      })
      return NextResponse.json(result.ok ? { ok: true, status: "approved" } : { ok: false, error: result.error })
    }

    return NextResponse.json({ ok: false, error: "INVALID_ACTION" }, { status: 400 })
  } catch (error) {
    console.error("SURPLUS ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" }, { status: 500 })
  }
}
