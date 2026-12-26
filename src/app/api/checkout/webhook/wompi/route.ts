import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import { checksumMatches, computeEventChecksum, sandboxPaymentsBlocked } from "@/services/wompi"
import { finalizeVentaPayment } from "@/features/checkout/finalizeVentaPayment"
import { sendPaymentFailedAlertEmail } from "@/services/email"
import { BOOKING_SURPLUS_PREFIX, finalizeBookingSurplusPayment } from "@/features/checkout/finalizeBookingSurplusPayment"

// Reference des paiements de "personas extra" démarrés depuis vivabox-appben
// (autre repo, même comercio Wompi — un seul events URL possible par
// comercio, donc ce webhook doit distinguer les deux cas). Voir
// vivabox-appben/lib/utils/bookingSurplusReference.ts.
// Certains outils (dont, semble-t-il, le formulaire "URL de Eventos" du
// Dashboard Wompi) font un GET de vérification avant d'enregistrer l'URL —
// sans ce handler, Next.js répond 405 et l'enregistrement échoue côté Wompi.
export async function GET() {
  return NextResponse.json({ ok: true })
}

// Source de vérité des paiements (docs Wompi : "Do not use the redirection
// as a validation method, ... Wompi will inform you using an Event").
// Configurée dans le Dashboard Wompi comme URL d'événements du comercio.
export async function POST(req: Request) {
  try {
    // Body vide/non-JSON : c'est le cas d'une requête de vérification (Wompi
    // ou autre) plutôt que d'un vrai événement — on ignore sans faire 500,
    // sinon le Dashboard Wompi refuse d'enregistrer l'URL d'événements.
    const body = await req.json().catch(() => null)
    const { event, data, signature, timestamp } = body || {}

    if (
      event !== "transaction.updated" ||
      !data?.transaction ||
      !signature?.properties ||
      !signature?.checksum ||
      typeof timestamp !== "number"
    ) {
      // Événement inconnu ou payload malformé : on répond 200 pour éviter
      // que Wompi ne le retente indéfiniment, mais on ne fait rien.
      return NextResponse.json({ ok: true, ignored: true })
    }

    const expectedChecksum = computeEventChecksum({
      properties: signature.properties,
      data,
      timestamp,
    })

    if (!checksumMatches(expectedChecksum, signature.checksum)) {
      console.error("WOMPI WEBHOOK: checksum invalide")
      return NextResponse.json({ ok: false, error: "INVALID_SIGNATURE" }, { status: 401 })
    }

    // Événement sandbox (ou clé de test configurée) : jamais de finalisation
    // ni d'alerte sur la base de production partagée (voir sandboxPaymentsBlocked).
    if (sandboxPaymentsBlocked(body.environment)) {
      console.warn("WOMPI WEBHOOK: sandbox event ignored")
      return NextResponse.json({ ok: true, ignored: true })
    }

    const transaction = data.transaction
    const reference = transaction.reference

    if (transaction.status !== "APPROVED") {
      // DECLINED / VOIDED / ERROR / PENDING : rien à faire pour une venta
      // (reste 'reserved', peut être retentée / expirera via le TTL habituel)
      // ni pour un supplément de réservation (reste 'pending', réessayable).
      // On alerte quand même l'équipe pour les échecs définitifs (pas PENDING,
      // qui passe souvent à APPROVED ensuite).
      if (transaction.status === "DECLINED" || transaction.status === "ERROR") {
        await sendPaymentFailedAlertEmail({
          reference,
          status: transaction.status,
          statusMessage: transaction.status_message,
          amountInCents: transaction.amount_in_cents,
          buyerEmail: transaction.customer_email,
          paymentMethod: transaction.payment_method_type,
          transactionId: transaction.id,
        })
      }
      return NextResponse.json({ ok: true })
    }

    const supabase = getSupabase()

    if (reference.startsWith(BOOKING_SURPLUS_PREFIX)) {
      const requestId = reference.slice(BOOKING_SURPLUS_PREFIX.length)
      const result = await finalizeBookingSurplusPayment(supabase, requestId, {
        amountInCents: transaction.amount_in_cents,
        currency: transaction.currency,
        transactionId: transaction.id,
      })

      if (!result.ok && result.error !== "SERVER_ERROR") {
        // Définitif (demande inconnue, montant différent) : déjà logué, un
        // nouvel essai de Wompi n'y changerait rien.
        return NextResponse.json({ ok: true, ignored: true })
      }

      if (!result.ok) {
        console.error(`WOMPI WEBHOOK: booking surplus finalize failed for request=${requestId}`, result.error)
        return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
      }

      return NextResponse.json({ ok: true })
    }

    const result = await finalizeVentaPayment(supabase, reference, {
      amountInCents: transaction.amount_in_cents,
      currency: transaction.currency,
    })

    if (!result.ok && result.error === "AMOUNT_MISMATCH") {
      // Définitif : un nouvel essai de Wompi n'y changerait rien. 200 pour
      // stopper les retries ; l'écart est logué par finalizeVentaPayment.
      return NextResponse.json({ ok: true, ignored: true })
    }

    if (!result.ok) {
      console.error(`WOMPI WEBHOOK: finalize failed for venta=${reference}`, result.error)
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }

    return NextResponse.json({ ok: true })

  } catch (error) {
    console.error("WOMPI WEBHOOK ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" }, { status: 500 })
  }
}
