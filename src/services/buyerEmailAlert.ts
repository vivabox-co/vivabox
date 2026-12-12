import type { SupabaseClient } from "@supabase/supabase-js"
import { sendBuyerEmailFailureEmail, type BuyerEmailFailureReason } from "@/services/email"
import { paymentReference } from "@/services/manualPayment"
import { checkRateLimits } from "@/utils/rateLimit"

const ALERT_WINDOW_MINUTES = 60
// Tope global: la ruta interna es pública, alguien que la martille con un
// secreto falso no debe llenar el buzón del equipo.
const ALERT_MAX_PER_WINDOW = 10

// Un correo al comprador no salió: se avisa al equipo, si no nadie se entera.
// Best-effort: nunca lanza.
export async function reportBuyerEmailFailure(
  supabase: SupabaseClient,
  ventaId: string,
  kind: string,
  reason: BuyerEmailFailureReason,
  callerIp?: string
): Promise<void> {
  try {
    const allowed = await checkRateLimits(supabase, "buyer_email_alert", [
      // Primero el límite por IP: un extraño con ids inventados no debe agotar
      // el tope global y callar las alertas reales.
      ...(callerIp ? [{ identifier: `ip:${callerIp}`, maxAttempts: 3, windowMinutes: ALERT_WINDOW_MINUTES }] : []),
      { identifier: `${reason}:${ventaId}:${kind}`, maxAttempts: 1, windowMinutes: ALERT_WINDOW_MINUTES },
      { identifier: "global", maxAttempts: ALERT_MAX_PER_WINDOW, windowMinutes: ALERT_WINDOW_MINUTES },
    ])
    if (!allowed) return

    await sendBuyerEmailFailureEmail({ reference: paymentReference(ventaId), kind, reason })
  } catch (error) {
    console.error("BUYER EMAIL ALERT ERROR:", error)
  }
}
