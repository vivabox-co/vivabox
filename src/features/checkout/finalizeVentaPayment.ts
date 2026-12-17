import type { SupabaseClient } from "@supabase/supabase-js"
import { ensureDigitalGifts } from "@/features/checkout/digitalGifts"
import { sendBuyerEmail } from "@/services/buyerEmail"
import { sendExactDayAlertEmail, sendSameDayAlertEmail } from "@/services/email"
import { completeVenta } from "@/features/checkout/completeVenta"
import { EXACT_DAY_SPEED, exactDayMissed } from "@/features/checkout/exactDay"
import { FREE_RUN_SPEED, freeRunDateForPayment, isFreeRunToday, isFreeRunVenta } from "@/features/checkout/freeDelivery"
import { SAME_DAY_SPEED, sameDayOutcome } from "@/features/checkout/sameDay"

// activationCode est null pour une box physique : aucun code n'est créé à la
// vente, c'est l'équipe qui rattache un code du stock (celui du sticker de la
// box qu'elle emballe) depuis le back-office, à l'étape "Por preparar".
export type FinalizeResult =
  | { ok: true; activationCode: string | null }
  | { ok: false; error: "NOT_FOUND" | "SERVER_ERROR" | "AMOUNT_MISMATCH" }

// Ce que Wompi dit avoir réellement encaissé pour cette venta.
export type ReceivedPayment = {
  amountInCents: number
  currency: string
}

// Appelée à la fois par le webhook Wompi et par la route de vérification
// après redirection — les deux peuvent arriver en même temps pour la même
// venta, donc la transition 'reserved'/'expired' -> 'paid' est atomique
// (WHERE status IN (...)) : un seul appelant "gagne" la course, l'autre
// retombe simplement sur l'état déjà écrit (idempotent, jamais d'erreur).
//
// Un code d'activation n'est créé ici que pour une livraison "digital" (pas
// de box physique dont on puisse coller un code du stock). Pour "physical",
// on ne crée rien : voir le commentaire de FinalizeResult.
export async function finalizeVentaPayment(
  supabase: SupabaseClient,
  ventaId: string,
  received: ReceivedPayment
): Promise<FinalizeResult> {
  // Défense en profondeur : la signature d'intégrité Wompi lie déjà montant et
  // reference, mais on ne marque jamais payée une venta dont le montant ou la
  // devise encaissés ne correspondent pas à son total.
  const { data: expected, error: fetchError } = await supabase
    .from("ventas")
    .select("total")
    .eq("id", ventaId)
    .maybeSingle()

  if (fetchError) {
    console.error("FINALIZE VENTA FETCH ERROR:", fetchError)
    return { ok: false, error: "SERVER_ERROR" }
  }

  if (!expected) return { ok: false, error: "NOT_FOUND" }

  if (received.currency !== "COP" || received.amountInCents !== expected.total * 100) {
    console.error(
      `FINALIZE VENTA AMOUNT MISMATCH: venta=${ventaId} expected=${expected.total * 100} COP got=${received.amountInCents} ${received.currency}`
    )
    return { ok: false, error: "AMOUNT_MISMATCH" }
  }

  const { data: updatedRows, error: updateError } = await supabase
    .from("ventas")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", ventaId)
    .in("status", ["reserved", "expired"])
    .select("id, promo_code_input, buyer_email, delivery_type, delivery_speed, delivery_price, paid_at, quantity, buyer_name, buyer_phone, recipient_name, recipient_contact, delivery_direccion, delivery_ciudad, delivery_detalles")

  if (updateError) {
    console.error("FINALIZE VENTA UPDATE ERROR:", updateError)
    return { ok: false, error: "SERVER_ERROR" }
  }

  const wonRace = (updatedRows?.length ?? 0) > 0

  if (!wonRace) {
    // Soit la venta n'existe pas, soit un autre appelant vient déjà de la
    // marquer payée (ou complétée) — dans ce dernier cas on renvoie son code
    // s'il en a un (digital, ou déjà rattaché par l'équipe), sinon null.
    const { data: venta } = await supabase
      .from("ventas")
      .select("id, status")
      .eq("id", ventaId)
      .maybeSingle()

    if (!venta) return { ok: false, error: "NOT_FOUND" }
    if (venta.status !== "paid" && venta.status !== "completed") {
      return { ok: false, error: "SERVER_ERROR" }
    }

    const { data: existing } = await supabase
      .from("activation_codes")
      .select("code")
      .eq("venta_id", ventaId)
      .order("code")
      .limit(1)

    return { ok: true, activationCode: existing?.[0]?.code ?? null }
  }

  const venta = updatedRows![0]

  // Consomme le code promo choisi à `start`, s'il y en a un. Best-effort :
  // si le code n'est plus valide (rare course avec `start`, ex. plafond
  // atteint entretemps), on logue mais on ne bloque jamais un paiement
  // déjà marqué payé.
  if (venta.promo_code_input) {
    const { data: redeemed, error: redeemError } = await supabase.rpc("redeem_promo_code", {
      p_code: venta.promo_code_input,
      p_venta_id: ventaId,
      p_buyer_email: venta.buyer_email,
    })

    if (redeemError) {
      console.error("PROMO REDEEM ERROR:", redeemError)
    } else if (!redeemed) {
      console.warn(`PROMO REDEEM FAILED (no longer valid): venta=${ventaId} code=${venta.promo_code_input}`)
    }
  }

  // Alerte équipe pour un envío « mismo día » : décidée sur l'heure réelle du
  // paiement (tolérance jusqu'à 11h30, voir sameDay.ts). Best-effort, avant le
  // mail acheteur pour que l'équipe soit prévenue en premier.
  if (venta.delivery_speed === SAME_DAY_SPEED) {
    await sendSameDayAlertEmail({
      ventaId,
      outcome: sameDayOutcome(new Date(venta.paid_at)),
      paidAt: venta.paid_at,
      buyerName: venta.buyer_name,
      buyerPhone: venta.buyer_phone,
      recipientName: venta.recipient_name,
      recipientContact: venta.recipient_contact,
      address: venta.delivery_direccion,
      city: venta.delivery_ciudad,
      addressExtra: venta.delivery_detalles,
      quantity: venta.quantity,
      // En Bogotá la ruta siguiente es gratis: se reembolsa todo el envío.
      surcharge: venta.delivery_price,
    })
  }

  const freeRun = isFreeRunVenta(venta)

  // Ruta gratis : la fecha de la ruta queda escrita en la venta (trazabilidad,
  // Raoul la muestra ; el correo la lee). Best-effort : nunca bloquea un pago.
  if (freeRun) {
    const { error: freeRunError } = await supabase
      .from("ventas")
      .update({ delivery_speed: FREE_RUN_SPEED, delivery_date: freeRunDateForPayment(new Date(venta.paid_at)) })
      .eq("id", ventaId)

    if (freeRunError) console.error("FREE RUN DATE UPDATE ERROR:", freeRunError)
  }

  // Pedido gratis de Bogotá pagado a tiempo un día de ruta: sale hoy, y sin
  // este aviso nada lo distinguiría de los que esperan la ruta siguiente.
  if (freeRun && isFreeRunToday(new Date(venta.paid_at))) {
    await sendSameDayAlertEmail({
      ventaId,
      outcome: "on_time",
      freeRun: true,
      paidAt: venta.paid_at,
      buyerName: venta.buyer_name,
      buyerPhone: venta.buyer_phone,
      recipientName: venta.recipient_name,
      recipientContact: venta.recipient_contact,
      address: venta.delivery_direccion,
      city: venta.delivery_ciudad,
      addressExtra: venta.delivery_detalles,
      quantity: venta.quantity,
      surcharge: 0,
    })
  }

  // Alerte équipe pour un « día exacto » : la date doit être planifiée. Lue à
  // part pour que les autres paiements ne dépendent pas de la colonne.
  if (venta.delivery_speed === EXACT_DAY_SPEED) {
    const { data: schedule, error: scheduleError } = await supabase
      .from("ventas")
      .select("delivery_date")
      .eq("id", ventaId)
      .maybeSingle()

    if (scheduleError) console.error("DELIVERY DATE FETCH ERROR:", scheduleError)

    const date: string | null = schedule?.delivery_date ?? null
    await sendExactDayAlertEmail({
      ventaId,
      date,
      missed: !!date && exactDayMissed(date, new Date(venta.paid_at)),
      buyerName: venta.buyer_name,
      buyerPhone: venta.buyer_phone,
      recipientName: venta.recipient_name,
      recipientContact: venta.recipient_contact,
      address: venta.delivery_direccion,
      city: venta.delivery_ciudad,
      addressExtra: venta.delivery_detalles,
      quantity: venta.quantity,
    })
  }

  // Confirmation à l'acheteur — seulement ici, pour l'appelant qui a gagné la
  // course (les autres retournent plus haut), donc jamais en double. Best-
  // effort : ne bloque ni le paiement ni la création du code ci-dessous.
  await sendBuyerEmail(supabase, ventaId, "paid")

  if (venta.delivery_type !== "digital") {
    // Plus d'étape "Continuar" à attendre du client : la venta passe tout de
    // suite en 'completed', ce qui prévient l'équipe (Por preparar + push).
    await completeVenta(supabase, ventaId)
    return { ok: true, activationCode: null }
  }

  // Un código y un link de regalo por box (ver digitalGifts.ts).
  const gifts = await ensureDigitalGifts(supabase, ventaId)
  if (!gifts.ok) return { ok: false, error: "SERVER_ERROR" }

  await completeVenta(supabase, ventaId)

  const { data: codes } = await supabase
    .from("activation_codes")
    .select("code")
    .eq("venta_id", ventaId)
    .order("code")
    .limit(1)

  return { ok: true, activationCode: codes?.[0]?.code ?? null }
}
