import { isLogoVenta } from "@/features/checkout/delivery"
import { formatExactDay } from "@/features/checkout/exactDay"
import { Resend } from "resend"

let client: Resend | null = null

export function getResend(): Resend {
  if (!client) {
    client = new Resend(process.env.RESEND_API_KEY!)
  }
  return client
}

const NOTIFY_TO = "contact@vivabox.com.co"
// Domaine vivabox.com.co pas encore vérifié dans Resend — bascule vers une
// adresse @vivabox.com.co (ex: notificaciones@vivabox.com.co) une fois la
// vérification DNS faite dans le dashboard Resend.
const FROM = "Vivabox <onboarding@resend.dev>"

type OrderReadyEmailParams = {
  ventaId: string
  boxSlug: string
  quantity: number
  buyerName: string
  buyerEmail: string
  deliveryType: string
  // null pour une box physique : l'équipe rattache un code du stock à
  // l'emballage (Pedidos → Por preparar), il n'existe pas encore ici.
  activationCode: string | null
  recipientName?: string | null
  recipientContact?: string | null
  address?: string | null
  city?: string | null
  addressExtra?: string | null
}

// Le code d'activation est une clé au porteur valable 180 jours (activer ne
// vérifie que nom+email saisis sur place, pas l'identité du destinataire) —
// on ne le fait jamais transiter en clair par email/logs Resend. L'email
// sert juste à dire "cette commande est prête" ; le code complet se récupère
// à la préparation via `scripts/orders.mjs pending`, en direct depuis Supabase.
function maskCode(code: string): string {
  const dashIndex = code.indexOf("-")
  if (dashIndex === -1) return code

  const prefix = code.slice(0, dashIndex + 1)
  const suffix = code.slice(dashIndex + 1)
  const visible = suffix.slice(-4)
  const masked = "*".repeat(Math.max(suffix.length - 4, 0))

  return `${prefix}${masked}${visible}`
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

// Best-effort : ne doit jamais faire échouer le checkout si Resend est down
// ou mal configuré. L'équipe peut toujours retrouver la commande via
// `scripts/orders.mjs pending` si l'email n'arrive pas.
export async function sendOrderReadyEmail(params: OrderReadyEmailParams) {
  const {
    ventaId, boxSlug, quantity, buyerName, buyerEmail, deliveryType,
    activationCode, recipientName, recipientContact, address, city, addressExtra,
  } = params
  const withLogo = isLogoVenta({ delivery_detalles: addressExtra })

  const isPhysical = deliveryType === "physical"
  const maskedCode = activationCode ? maskCode(activationCode) : null

  const codeBlock = maskedCode
    ? `<p style="font-size:20px"><strong>Código: ${escapeHtml(maskedCode)}</strong></p>
    <p style="color:#888;font-size:13px">Código completo al empacar: <code>node scripts/orders.mjs pending</code></p>`
    : `<p style="font-size:20px"><strong>Código: por asignar</strong></p>
    <p style="color:#888;font-size:13px">Al empacar, ingresa el código del sticker de la caja en el back-office (Pedidos → Por preparar).</p>`

  const html = `
    <h2>Nueva Vivabox lista para preparar</h2>
    ${codeBlock}
    <ul>
      <li><strong>Caja:</strong> ${escapeHtml(boxSlug)} x${quantity}${withLogo ? " — CON LOGO (pedir el logo al comprador)" : ""}</li>
      <li><strong>Comprador:</strong> ${escapeHtml(buyerName)} (${escapeHtml(buyerEmail)})</li>
      <li><strong>Entrega:</strong> ${isPhysical ? "Física" : "Digital"}</li>
      ${recipientName ? `<li><strong>Destinatario:</strong> ${escapeHtml(recipientName)}${recipientContact ? ` (${escapeHtml(recipientContact)})` : ""}</li>` : ""}
      ${isPhysical && address ? `<li><strong>Dirección:</strong> ${escapeHtml(address)}, ${escapeHtml(city || "")}${addressExtra ? ` — ${escapeHtml(addressExtra)}` : ""}</li>` : ""}
    </ul>
    <p style="color:#888;font-size:12px">Venta ID: ${ventaId}</p>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `Nueva Vivabox para preparar — ${maskedCode ?? "código por asignar"}`,
      html,
    })
  } catch (error) {
    console.error("ORDER READY EMAIL ERROR:", error)
  }
}

type ManualPaymentEmailParams = {
  ventaId: string
  reference: string
  total: number
  boxSlug: string
  quantity: number
  withLogo?: boolean
  buyerName: string
  buyerEmail: string
  buyerPhone?: string | null
  payerName?: string | null
  receiptNumber?: string | null
}

// Alerte "el cliente dice que pagó" — le paiement Bre-B se vérifie à la main
// dans l'app Bancolombia, puis se confirme dans le back-office (Pedidos →
// Pagos). Best-effort : la venta reste visible dans le back-office même si
// l'email n'arrive pas.
export async function sendManualPaymentReportEmail(params: ManualPaymentEmailParams) {
  const { ventaId, reference, total, boxSlug, quantity, withLogo, buyerName, buyerEmail, buyerPhone, payerName, receiptNumber } = params
  const amount = `$${total.toLocaleString("es-CO")}`

  const html = `
    <h2>Pago por verificar</h2>
    <p style="font-size:20px"><strong>${escapeHtml(reference)} · ${escapeHtml(amount)} COP</strong></p>
    <p>El cliente indica que ya pagó por Bre-B. Verifica en Bancolombia que llegó el monto exacto y confirma el pago en el back-office (Pedidos → Pagos).</p>
    <ul>
      <li><strong>Caja:</strong> ${escapeHtml(boxSlug)} x${quantity}${withLogo ? " — CON LOGO (pedir el logo al comprador)" : ""}</li>
      <li><strong>Comprador:</strong> ${escapeHtml(buyerName)} (${escapeHtml(buyerEmail)}${buyerPhone ? `, ${escapeHtml(buyerPhone)}` : ""})</li>
      <li><strong>Transferencia a nombre de:</strong> ${payerName ? escapeHtml(payerName) : "no indicado"}</li>
      <li><strong>Nº de aprobación del comprobante:</strong> ${receiptNumber ? escapeHtml(receiptNumber) : "no indicado"}</li>
    </ul>
    <p style="color:#888;font-size:12px">Venta ID: ${ventaId}</p>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `💸 Verificar pago ${reference} · ${amount}`,
      html,
    })
  } catch (error) {
    console.error("MANUAL PAYMENT EMAIL ERROR:", error)
  }
}

type PartnerLeadEmailParams = {
  leadId: string
  name: string
  company: string
  location: string
  whatsapp?: string | null
  email?: string | null
  category: string
  experienceName: string
  experienceDescription?: string | null
  websiteOrInstagram?: string | null
}

// Best-effort, igual que sendOrderReadyEmail: una propuesta de aliado
// siempre queda guardada en Supabase aunque el email falle o Resend esté
// caído, así que nunca debe bloquear la respuesta al formulario.
export async function sendPartnerLeadEmail(params: PartnerLeadEmailParams) {
  const {
    leadId, name, company, location, whatsapp, email, category,
    experienceName, experienceDescription, websiteOrInstagram,
  } = params

  const html = `
    <h2>Nueva propuesta de experiencia</h2>
    <p style="font-size:18px"><strong>${escapeHtml(experienceName)}</strong> — ${escapeHtml(category)}</p>
    ${experienceDescription ? `<p style="white-space:pre-wrap">${escapeHtml(experienceDescription)}</p>` : ""}
    <ul>
      <li><strong>Nombre:</strong> ${escapeHtml(name)}</li>
      <li><strong>Empresa/marca:</strong> ${escapeHtml(company)}</li>
      <li><strong>Ubicación:</strong> ${escapeHtml(location)}</li>
      ${whatsapp ? `<li><strong>WhatsApp:</strong> ${escapeHtml(whatsapp)}</li>` : ""}
      ${email ? `<li><strong>Email:</strong> ${escapeHtml(email)}</li>` : ""}
      ${websiteOrInstagram ? `<li><strong>Instagram/web:</strong> ${escapeHtml(websiteOrInstagram)}</li>` : ""}
    </ul>
    <p style="color:#888;font-size:12px">Lead ID: ${leadId}</p>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `Nueva propuesta de aliado — ${experienceName}`,
      html,
    })
  } catch (error) {
    console.error("PARTNER LEAD EMAIL ERROR:", error)
  }
}

type SameDayAlertParams = {
  ventaId: string
  outcome: "on_time" | "grace" | "missed"
  paidAt: string
  buyerName: string
  buyerPhone?: string | null
  recipientName?: string | null
  recipientContact?: string | null
  address?: string | null
  city?: string | null
  addressExtra?: string | null
  quantity: number
  surcharge: number
  // Ruta gratis que sale hoy (sin suplemento).
  freeRun?: boolean
}

// Alerte interne pour un envío « mismo día » payé : l'équipe doit agir tout de
// suite (la box part dans la journée). Best-effort, comme les autres emails —
// la commande reste de toute façon visible dans vivabox-operativo avec
// delivery_speed = 'same_day'. Le sujet porte l'urgence pour sauter aux yeux
// dans la boîte de réception.
export async function sendSameDayAlertEmail(params: SameDayAlertParams) {
  const {
    ventaId, outcome, paidAt, buyerName, buyerPhone, recipientName, recipientContact,
    address, city, addressExtra, quantity, surcharge, freeRun,
  } = params

  const paidLabel = new Date(paidAt).toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
  })

  const headline =
    outcome === "missed"
      ? "NO LLEGA HOY — pago fuera de hora"
      : outcome === "grace"
        ? "ENVÍO HOY — URGENTE (pago pasadas las 11:00 a. m., se entrega hoy igual)"
        : freeRun
          ? "ENVÍO HOY — ruta gratis"
          : "ENVÍO HOY — entregar antes de las 8:00 p. m."

  const color = outcome === "missed" ? "#B3261E" : "#E67705"

  const action =
    outcome === "missed"
      ? `El cliente pagó fuera de la hora límite. Decidan: entregarla hoy de todas formas, o enviarla en la próxima ruta gratis y reembolsar los $${surcharge.toLocaleString("es-CO")} del envío el mismo día. Avisen al cliente.`
      : "Preparar la caja y entregarla al mensajero de inmediato."

  const html = `
    <div style="border:3px solid ${color};border-radius:12px;padding:16px;font-family:Arial,sans-serif">
      <h1 style="margin:0 0 8px;font-size:22px;color:${color}">${escapeHtml(headline)}</h1>
      <p style="margin:0 0 12px;font-size:15px"><strong>${escapeHtml(action)}</strong></p>
      <ul style="font-size:14px;line-height:1.6">
        <li><strong>Pagado:</strong> ${escapeHtml(paidLabel)} (hora de Bogotá)</li>
        <li><strong>Cajas:</strong> ${quantity}</li>
        <li><strong>Comprador:</strong> ${escapeHtml(buyerName)}${buyerPhone ? ` — ${escapeHtml(buyerPhone)}` : ""}</li>
        <li><strong>Recibe:</strong> ${escapeHtml(recipientName || buyerName)}${recipientContact ? ` — ${escapeHtml(recipientContact)}` : ""}</li>
        <li><strong>Dirección:</strong> ${escapeHtml(address || "—")}, ${escapeHtml(city || "—")}${addressExtra ? ` (${escapeHtml(addressExtra)})` : ""}</li>
      </ul>
      <p style="color:#888;font-size:12px">Venta ID: ${ventaId} · ${freeRun ? "envío gratis de ruta" : "delivery_speed = same_day"}</p>
    </div>
  `

  const subjectPrefix = outcome === "missed" ? "🚨 NO LLEGA HOY" : outcome === "grace" ? "🚨 ENVÍO HOY URGENTE" : "⚡ ENVÍO HOY"

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `${subjectPrefix} — ${buyerName} (${city || "Bogotá"})`,
      html,
    })
  } catch (error) {
    console.error("SAME DAY ALERT EMAIL ERROR:", error)
  }
}

type ExactDayAlertParams = Omit<SameDayAlertParams, "outcome" | "paidAt" | "surcharge"> & {
  date: string | null
  missed: boolean
}

// Alerte interne pour un envío « día exacto » payé : l'équipe doit le planifier.
export async function sendExactDayAlertEmail(params: ExactDayAlertParams) {
  const {
    ventaId, date, missed, buyerName, buyerPhone, recipientName, recipientContact,
    address, city, addressExtra, quantity,
  } = params

  const day = date ? formatExactDay(date) : "fecha no encontrada"
  const headline = missed ? `FECHA VENCIDA — pidieron ${day}` : `ENTREGA EL ${day.toUpperCase()}`
  const action = missed
    ? "El pago llegó el día elegido o después. Escriban al cliente para acordar la entrega."
    : "Programar la entrega para ese día."

  const html = `
    <div style="border:3px solid #E67705;border-radius:12px;padding:16px;font-family:Arial,sans-serif">
      <h1 style="margin:0 0 8px;font-size:22px;color:#E67705">${escapeHtml(headline)}</h1>
      <p style="margin:0 0 12px;font-size:15px"><strong>${escapeHtml(action)}</strong></p>
      <ul style="font-size:14px;line-height:1.6">
        <li><strong>Cajas:</strong> ${quantity}</li>
        <li><strong>Comprador:</strong> ${escapeHtml(buyerName)}${buyerPhone ? ` — ${escapeHtml(buyerPhone)}` : ""}</li>
        <li><strong>Recibe:</strong> ${escapeHtml(recipientName || buyerName)}${recipientContact ? ` — ${escapeHtml(recipientContact)}` : ""}</li>
        <li><strong>Dirección:</strong> ${escapeHtml(address || "—")}, ${escapeHtml(city || "—")}${addressExtra ? ` (${escapeHtml(addressExtra)})` : ""}</li>
      </ul>
      <p style="color:#888;font-size:12px">Venta ID: ${ventaId} · delivery_speed = exact_day · delivery_date = ${escapeHtml(date || "—")}</p>
    </div>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `📅 ${headline} — ${buyerName} (${city || "—"})`,
      html,
    })
  } catch (error) {
    console.error("EXACT DAY ALERT EMAIL ERROR:", error)
  }
}

type NotArrivedAlertParams = {
  ventaId: string
  reference: string
  dueText: string
  shippedAt: string | null
  buyerName: string
  buyerPhone?: string | null
  recipientName?: string | null
  recipientContact?: string | null
  address?: string | null
  city?: string | null
  addressExtra?: string | null
}

// « Todavía no ha llegado », tocado por el comprador en /pedido/[id]. No es
// best-effort: devuelve si el correo salió, y la página se lo dice al comprador.
export async function sendNotArrivedAlertEmail(params: NotArrivedAlertParams): Promise<boolean> {
  const { ventaId, reference, dueText, shippedAt, buyerName, buyerPhone, recipientName, recipientContact, address, city, addressExtra } = params

  const shipped = shippedAt
    ? new Date(shippedAt).toLocaleString("es-CO", { timeZone: "America/Bogota", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })
    : "sin marcar como enviada"

  const html = `
    <div style="border:3px solid #B3261E;border-radius:12px;padding:16px;font-family:Arial,sans-serif">
      <h1 style="margin:0 0 8px;font-size:22px;color:#B3261E">El comprador dice que no ha llegado</h1>
      <p style="margin:0 0 12px;font-size:15px"><strong>Revisen con el mensajero y escríbanle al comprador. Si sí llegó, márquenla como recibida.</strong></p>
      <ul style="font-size:14px;line-height:1.6">
        <li><strong>Pedido:</strong> ${escapeHtml(reference)}</li>
        <li><strong>Debía llegar a más tardar el:</strong> ${escapeHtml(dueText)}</li>
        <li><strong>Salida:</strong> ${escapeHtml(shipped)}</li>
        <li><strong>Comprador:</strong> ${escapeHtml(buyerName)}${buyerPhone ? ` — ${escapeHtml(buyerPhone)}` : ""}</li>
        <li><strong>Recibe:</strong> ${escapeHtml(recipientName || buyerName)}${recipientContact ? ` — ${escapeHtml(recipientContact)}` : ""}</li>
        <li><strong>Dirección:</strong> ${escapeHtml(address || "—")}, ${escapeHtml(city || "—")}${addressExtra ? ` (${escapeHtml(addressExtra)})` : ""}</li>
      </ul>
      <p style="color:#888;font-size:12px">Venta ID: ${ventaId} · aviso desde la página del pedido</p>
    </div>
  `

  try {
    const { error } = await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `🚨 No ha llegado · ${reference} — ${buyerName} (${city || "—"})`,
      html,
    })
    if (error) console.error("NOT ARRIVED ALERT EMAIL ERROR:", error)
    return !error
  } catch (error) {
    console.error("NOT ARRIVED ALERT EMAIL ERROR:", error)
    return false
  }
}

type PaymentFailedAlertParams = {
  reference: string
  status: string
  statusMessage?: string | null
  amountInCents: number
  buyerEmail?: string | null
  paymentMethod?: string | null
  transactionId?: string | null
}

// Alerte interne quand Wompi signale un paiement refusé/en erreur : l'acheteur
// a voulu payer mais ça n'a pas marché, l'équipe peut le relancer. Best-effort,
// comme les autres emails — le webhook ne doit jamais échouer à cause de ça.
export async function sendPaymentFailedAlertEmail(params: PaymentFailedAlertParams) {
  const { reference, status, statusMessage, amountInCents, buyerEmail, paymentMethod, transactionId } = params
  const amount = `$${Math.round(amountInCents / 100).toLocaleString("es-CO")}`

  const html = `
    <h2>Pago no completado</h2>
    <p style="font-size:20px"><strong>${escapeHtml(reference)} · ${escapeHtml(amount)} COP</strong></p>
    <p>Un cliente intentó pagar con Wompi y no funcionó. Puede que ya lo haya reintentado; revisa si la venta quedó pagada, y si no, escríbele.</p>
    <ul>
      <li><strong>Estado:</strong> ${escapeHtml(status)}</li>
      ${statusMessage ? `<li><strong>Motivo:</strong> ${escapeHtml(statusMessage)}</li>` : ""}
      <li><strong>Comprador:</strong> ${buyerEmail ? escapeHtml(buyerEmail) : "no indicado"}</li>
      ${paymentMethod ? `<li><strong>Medio de pago:</strong> ${escapeHtml(paymentMethod)}</li>` : ""}
    </ul>
    <p style="color:#888;font-size:12px">Transacción Wompi: ${transactionId ? escapeHtml(transactionId) : "—"}</p>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `Pago ${status === "DECLINED" ? "rechazado" : "con error"} — ${reference} — ${amount}`,
      html,
    })
  } catch (error) {
    console.error("PAYMENT FAILED EMAIL ERROR:", error)
  }
}

export type SecurityAlertEnv = "prod" | "preview" | "dev"

type SecurityAlertParams = {
  app: string
  env: SecurityAlertEnv
  kind: string
  eventId: string
  at: Date
}

const SECURITY_KIND_LABELS: Record<string, string> = {
  bait_promo_code: "code promo appât",
  trap_route: "route piège",
}

// Alerte « piège déclenché » (honeypot), volontairement MINIMALE : l'app,
// l'environnement, le type, l'heure et un identifiant. L'IP, le user-agent et
// le code/chemin exact — tout ce que l'attaquant contrôle — restent dans la
// table security_events (retrouver la ligne avec l'identifiant), pas dans une
// boîte mail. Le sujet n'est composé que de valeurs du code, jamais d'une
// entrée utilisateur. Best-effort, comme les autres emails.
export async function sendSecurityAlertEmail(params: SecurityAlertParams) {
  const { app, env, kind, eventId, at } = params

  const kindLabel = SECURITY_KIND_LABELS[kind] ?? "piège"
  const tag = env === "prod" ? app.toUpperCase() : `${app.toUpperCase()}·${env.toUpperCase()}`
  const when = at.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "medium" })

  const html = `
    <h2>🚨 Piège déclenché — ${escapeHtml(app.toUpperCase())}</h2>
    <ul>
      <li><strong>App :</strong> ${escapeHtml(app)}</li>
      <li><strong>Environnement :</strong> ${escapeHtml(env)}</li>
      <li><strong>Type :</strong> ${escapeHtml(kindLabel)}</li>
      <li><strong>Heure (Bogotá) :</strong> ${escapeHtml(when)}</li>
      <li><strong>ID :</strong> ${escapeHtml(eventId)}</li>
    </ul>
    <p style="color:#888;font-size:12px">Détails (IP, user-agent, code ou chemin) dans Supabase → security_events, ligne dont l'id commence par ${escapeHtml(eventId)}. Un seul email par IP et par heure.</p>
  `

  try {
    await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `🚨 [${tag}] Piège — ${kindLabel}`,
      html,
    })
  } catch (error) {
    console.error("SECURITY ALERT EMAIL ERROR:", error)
  }
}

export type BuyerEmailFailureReason = "unauthorized" | "lookup" | "address" | "send"

const BUYER_EMAIL_FAILURE_LABELS: Record<BuyerEmailFailureReason, string> = {
  unauthorized: "El sitio rechazó la llamada: INTERNAL_API_SECRET es distinto en la app que pidió el envío.",
  lookup: "El sitio no pudo leer la venta.",
  address: "El email del comprador no es válido.",
  send: "Resend no aceptó el envío.",
}

const BUYER_EMAIL_KIND_LABELS: Record<string, string> = {
  verifying: "Estamos verificando tu pago",
  not_found: "Aún no vemos tu pago",
  paid: "Pago confirmado",
  shipped: "Tu Vivabox ya salió",
  received: "Tu Vivabox ya llegó",
}

// Aviso al equipo: un correo al comprador no salió. Best-effort.
export async function sendBuyerEmailFailureEmail(params: {
  reference: string
  kind: string
  reason: BuyerEmailFailureReason
}) {
  const { reference, kind, reason } = params

  try {
    const { error } = await getResend().emails.send({
      from: FROM,
      to: NOTIFY_TO,
      subject: `⚠️ No salió un correo al comprador · ${reference}`,
      html: `
        <h2>Un correo al comprador no salió</h2>
        <ul>
          <li><strong>Pedido:</strong> ${escapeHtml(reference)}</li>
          <li><strong>Correo:</strong> ${escapeHtml(BUYER_EMAIL_KIND_LABELS[kind] ?? kind)}</li>
          <li><strong>Motivo:</strong> ${escapeHtml(BUYER_EMAIL_FAILURE_LABELS[reason])}</li>
        </ul>
        <p>El comprador no lo recibió. Revisa el pedido y avísale.</p>
      `,
    })
    if (error) console.error("BUYER EMAIL FAILURE ALERT ERROR:", error)
  } catch (error) {
    console.error("BUYER EMAIL FAILURE ALERT ERROR:", error)
  }
}
