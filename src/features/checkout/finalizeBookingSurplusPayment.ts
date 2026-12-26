import type { SupabaseClient } from "@supabase/supabase-js"

export type FinalizeSurplusResult =
  | { ok: true }
  | { ok: false; error: "NOT_FOUND" | "AMOUNT_MISMATCH" | "SERVER_ERROR" }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const BOOKING_SURPLUS_PREFIX = "booking-surplus-"

// Pendant de finalizeVentaPayment.ts pour le paiement des "personas extra"
// d'une réservation. `requestId` est l'id d'une ligne de
// public.booking_extra_payments (une par demande de paiement). Toutes les
// règles sont dans la fonction SQL extra_payment_settle (dépôt raoul,
// migration 20270122000000) : montant comparé, idempotente, met à jour la
// réservation. Appelée par le webhook Wompi et par /api/checkout/surplus.
export async function finalizeBookingSurplusPayment(
  supabase: SupabaseClient,
  requestId: string,
  payment: { amountInCents: number; currency: string; transactionId: string }
): Promise<FinalizeSurplusResult> {
  if (!UUID_RE.test(requestId)) return { ok: false, error: "NOT_FOUND" }
  if (payment.currency !== "COP" || !Number.isInteger(payment.amountInCents / 100)) {
    console.error(`FINALIZE BOOKING SURPLUS: unexpected amount/currency request=${requestId}`)
    return { ok: false, error: "AMOUNT_MISMATCH" }
  }

  const { data, error } = await supabase.rpc("extra_payment_settle", {
    p_id: requestId,
    p_method: "wompi",
    p_amount: payment.amountInCents / 100,
    p_transaction: payment.transactionId,
  })

  if (error) {
    console.error("FINALIZE BOOKING SURPLUS ERROR:", error)
    return { ok: false, error: "SERVER_ERROR" }
  }
  if (data === "ok" || data === "already") return { ok: true }

  console.error(`FINALIZE BOOKING SURPLUS: ${data} request=${requestId} tx=${payment.transactionId}`)
  return { ok: false, error: data === "amount_mismatch" ? "AMOUNT_MISMATCH" : "NOT_FOUND" }
}
