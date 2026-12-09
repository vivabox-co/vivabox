import { escapeHtml, getResend } from "@/services/email"
import { cajasSummaryText, type CajaMensaje } from "@/features/checkout/personalMessage"

// Après qu'une cliente a écrit ses messages par caja via /mensajes/[jeton] :
// un récapitulatif à l'équipe, et une confirmation à la cliente. Best-effort :
// les messages sont déjà dans la base, un email perdu ne doit rien bloquer.
const NOTIFY_TO = "contact@vivabox.com.co"
const TEAM_FROM = "Vivabox <onboarding@resend.dev>"
const BUYER_FROM = process.env.BUYER_EMAIL_FROM || "Vivabox <notificaciones@notify.vivabox.com.co>"
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Params = { ventaId: string; buyerName: string; buyerEmail: string; cajas: CajaMensaje[] }

function cajasHtml(cajas: CajaMensaje[]): string {
  return cajas
    .map((caja, i) => {
      const body = caja.mensaje
        ? `<div style="white-space:pre-wrap">${escapeHtml(caja.mensaje)}</div>${caja.de ? `<div style="color:#6B6B6B">— ${escapeHtml(caja.de)}</div>` : ""}`
        : `<div style="color:#6B6B6B">(sin tarjeta)</div>`
      return `<li style="margin-bottom:12px"><strong>Caja ${i + 1} · Para ${escapeHtml(caja.para)}</strong>${body}</li>`
    })
    .join("")
}

export async function sendCajasMessagesEmails({ ventaId, buyerName, buyerEmail, cajas }: Params) {
  try {
    await getResend().emails.send({
      from: TEAM_FROM,
      to: NOTIFY_TO,
      subject: `Mensajes por caja recibidos — ${buyerName} (${cajas.length} cajas)`,
      html: `<div style="font-family:Arial,sans-serif"><p><strong>${escapeHtml(buyerName)}</strong> escribió los mensajes de sus ${cajas.length} cajas desde su enlace especial.</p><ol style="padding-left:18px">${cajasHtml(cajas)}</ol><p style="color:#888;font-size:12px">Venta ID: ${ventaId} · guardado en ventas.message_cajas</p></div>`,
      text: `${buyerName} escribió los mensajes de sus ${cajas.length} cajas.\n\n${cajasSummaryText(cajas)}\n\nVenta ID: ${ventaId}`,
    })
  } catch (error) {
    console.error("CAJAS MESSAGES TEAM EMAIL ERROR:", error)
  }

  const to = buyerEmail.trim()
  if (!EMAIL_RE.test(to)) return
  const first = buyerName.trim().split(/\s+/)[0]

  try {
    await getResend().emails.send({
      from: BUYER_FROM,
      to,
      replyTo: NOTIFY_TO,
      subject: "Recibimos los mensajes de tus cajas",
      html: `<div style="font-family:Arial,sans-serif;max-width:520px"><p>Hola${first ? ` ${escapeHtml(first)}` : ""},</p><p>Ya guardamos los mensajes de tus ${cajas.length} cajas. Los imprimiremos en las tarjetas y marcaremos cada caja con su nombre:</p><ol style="padding-left:18px">${cajasHtml(cajas)}</ol><p>Si quieres cambiar algo, respóndenos a este correo.</p><p>Con cariño,<br>Vivabox</p></div>`,
      text: `Hola${first ? ` ${first}` : ""},\n\nYa guardamos los mensajes de tus ${cajas.length} cajas:\n\n${cajasSummaryText(cajas)}\n\nSi quieres cambiar algo, respóndenos a este correo.\n\nCon cariño,\nVivabox`,
    }, { idempotencyKey: `cajas-messages-${ventaId}` })
  } catch (error) {
    console.error("CAJAS MESSAGES BUYER EMAIL ERROR:", error)
  }
}
