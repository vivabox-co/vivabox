import type { SupabaseClient } from "@supabase/supabase-js"
import { boxes } from "@/data/boxes"
import { escapeHtml, getResend } from "@/services/email"
import { reportBuyerEmailFailure } from "@/services/buyerEmailAlert"
import { GOOGLE_REVIEW_URL } from "@/utils/googleReview"
import { whatsappLink } from "@/utils/whatsappLink"
import { orderPath } from "@/features/order-tracking/orderLink"
import { SAME_DAY_SPEED, SAME_DAY_PROMISE, sameDayOutcome } from "@/features/checkout/sameDay"
import { EXACT_DAY_SPEED, exactDayMissed, formatExactDay } from "@/features/checkout/exactDay"
import { FREE_RUN_SPEED, freeRunDateForPayment, isFreeRunVenta } from "@/features/checkout/freeDelivery"
import { LARGE_ORDER_ESTIMATE, LOGO_ORDER_ESTIMATE, isLargeOrder, isLogoVenta, logoDetails } from "@/features/checkout/delivery"
import { paymentReference } from "@/services/manualPayment"
import { ensureDigitalGifts, type GiftLink } from "@/features/checkout/digitalGifts"
import { giftLabel, giftPrintPath, giftShareHref } from "@/features/checkout/giftShare"

// Emails transactionnels envoyés à l'ACHETEUR (ceux de services/email.ts vont
// à l'équipe). Moments du parcours :
//   verifying  — paiement Bre-B signalé, l'équipe le vérifie (manual-payment)
//   not_found  — l'équipe n'a pas retrouvé le paiement ("No llegó", back-office)
//   paid       — paiement confirmé (webhook/verify Wompi, ou équipe pour Bre-B)
//   shipped    — box remise au transportista (back-office)
//   received   — l'équipe a marqué la box « reçue » (back-office) : demande d'avis Google
//
// Envoyés depuis le sous-domaine vérifié dans Resend : le domaine racine
// vivabox.com.co ne l'est pas (403 "domain is not verified"), et contact@ reste
// sur Google Workspace, d'où le Reply-To.
const FROM = process.env.BUYER_EMAIL_FROM || "Vivabox <notificaciones@notify.vivabox.com.co>"
const REPLY_TO = "contact@vivabox.com.co"

// Les clients mail ne lisent ni le SVG ni (partout) le webp : le logo est un PNG
// servi par le site (public/images/email/), en 2x pour les écrans retina. URL
// absolue obligatoire — l'image doit être déployée pour s'afficher.
//
// Le logo est noir : posé à nu sur la carte, il disparaît quand Gmail passe
// l'email en mode sombre (il inverse les fonds mais jamais les images). D'où
// la pastille crème (#FFFCF9, comme la carte) cuite dans le PNG : invisible en
// mode clair, elle garde le logo lisible en mode sombre. Le PNG contient le
// logo complet (icône cadeau + "v!vabox"), 438px de large = 219px affichés.
// Changer le nom du fichier si l'image change — Gmail met les images en cache
// par URL.
const SITE_URL = "https://www.vivabox.com.co"
const LOGO_URL = `${SITE_URL}/images/email/vivabox-logo-full.png`

export type BuyerEmailKind = "verifying" | "not_found" | "paid" | "shipped" | "received"

type Venta = {
  id: string
  status: string
  box_slug: string
  quantity: number
  buyer_name: string
  buyer_email: string
  total: number
  delivery_type: string
  recipient_name: string | null
  delivery_ciudad: string | null
  delivery_direccion?: string | null
  delivery_detalles?: string | null
  shipped_at: string | null
  delivery_speed: string | null
  delivery_price?: number | null
  delivery_date?: string | null
  received_status?: string | null
  paid_at: string | null
  payment_method: string | null
  transfer_reported_at: string | null
}

type Content = {
  subject: string
  title: string
  paragraphs: string[]
  rows: [label: string, value: string][]
  cta?: { label: string; href: string }
  // Links de regalo, cada uno con sus botones "Enviar por WhatsApp", "Copiar link" e "Imprimir".
  gifts?: { label: string; url: string; shareHref: string; copyHref: string; printHref: string }[]
  // Dernière ligne, sous le bouton ; remplace alors le pied « ¿Dudas? ».
  closing?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || ""
}

function summaryRows(venta: Venta): Content["rows"] {
  const box = boxes.find(b => b.slug === venta.box_slug)

  return [
    ["Tu regalo", `${box?.name ?? "Vivabox"} × ${venta.quantity}`],
    ["Total", `$${venta.total.toLocaleString("es-CO")} COP`],
  ]
}

function buildContent(kind: BuyerEmailKind, venta: Venta, links: GiftLink[] = []): Content {
  const isPhysical = venta.delivery_type === "physical"
  // Adresse complète dans « paid » et « shipped » : l'acheteur peut signaler
  // une erreur. Sans rue enregistrée, on garde la ville seule.
  const destination = [venta.delivery_direccion, logoDetails(venta.delivery_detalles ?? "", false), venta.delivery_ciudad]
    .map(part => part?.trim())
    .filter(Boolean)
    .join(", ")
  const recipient = venta.recipient_name?.trim()
  const isGift = !!recipient && recipient !== venta.buyer_name.trim()

  // Misma página que ve el cliente al tocar "Ya hice el pago": muestra el
  // estado de la verificación y deja escribir el mensaje personal.
  const orderUrl = `${SITE_URL}/checkout/success?ventaId=${venta.id}&pending=1`
  const reference = paymentReference(venta.id)
  // Página de seguimiento de una venta física pagada.
  const tracking = { label: "Seguir mi pedido", href: `${SITE_URL}${orderPath(venta.id)}` }

  if (kind === "verifying") {
    return {
      subject: "Estamos verificando tu pago — Vivabox",
      title: "Estamos verificando tu pago",
      paragraphs: [
        "Recibimos tu aviso de pago por Bre-B. Lo confirmamos nosotros mismos en Bancolombia y, apenas lo veamos, te escribimos por aquí.",
        "Mientras tanto, puedes escribir el mensaje personal de tu regalo. No tienes que esperar.",
      ],
      rows: [...summaryRows(venta), ["Referencia", reference]],
      cta: { label: "Escribir mi mensaje", href: orderUrl },
    }
  }

  if (kind === "not_found") {
    return {
      subject: "Aún no vemos tu pago — Vivabox",
      title: "Aún no vemos tu pago",
      paragraphs: [
        `Revisamos Bancolombia y todavía no encontramos tu pago de $${venta.total.toLocaleString("es-CO")}. A veces el banco tarda en reflejarlo, o el monto no coincide.`,
        "Respóndenos a este correo con tu comprobante, o escríbenos por WhatsApp, y lo resolvemos enseguida. Tu pedido sigue reservado.",
      ],
      rows: [...summaryRows(venta), ["Referencia", reference]],
      cta: { label: "Ver mi pedido", href: orderUrl },
    }
  }

  if (kind === "paid") {
    const sameDay = venta.delivery_speed === SAME_DAY_SPEED && venta.paid_at
    const outcome = sameDay ? sameDayOutcome(new Date(venta.paid_at!)) : null

    // Solo prometemos "hoy" si el pago entró a tiempo; si no, el equipo decide
    // y escribe al cliente.
    const sameDayParagraph =
      outcome === "missed"
        ? "Tu pago llegó después de la hora límite del envío el mismo día. Te escribimos enseguida para confirmarte la entrega."
        : outcome
          ? `Elegiste envío el mismo día: ${SAME_DAY_PROMISE.charAt(0).toLowerCase()}${SAME_DAY_PROMISE.slice(1)}`
          : null

    const date = venta.delivery_speed === EXACT_DAY_SPEED ? venta.delivery_date : null
    const exactDayParagraph = !date
      ? null
      : venta.paid_at && exactDayMissed(date, new Date(venta.paid_at))
        ? "Tu pago llegó muy cerca del día de entrega que elegiste. Te escribimos enseguida para acordar la fecha."
        : `Elegiste el día de entrega: ${formatExactDay(date)}.`

    // Ruta gratis de Bogotá: la fecha guardada al pago ; si falta, la misma
    // regla (hora real del pago).
    const freeRunDate =
      isFreeRunVenta(venta) && venta.paid_at
        ? (venta.delivery_speed === FREE_RUN_SPEED && venta.delivery_date) || freeRunDateForPayment(new Date(venta.paid_at))
        : null
    const freeRunParagraph = freeRunDate ? `Tu envío gratis llega el ${formatExactDay(freeRunDate)}.` : null

    const largeOrderParagraph = !isPhysical
      ? null
      : isLogoVenta(venta)
        ? `Envíanos tu logo por WhatsApp. Tu pedido llega en ${LOGO_ORDER_ESTIMATE}.`
        : !venta.delivery_speed && isLargeOrder(venta.quantity)
          ? `Tu pedido llega en ${LARGE_ORDER_ESTIMATE}.`
          : null

    if (!isPhysical) {
      const several = venta.quantity > 1
      return {
        subject: "Pago confirmado — tu Vivabox digital está lista",
        title: "¡Tu regalo está listo!",
        paragraphs: [
          "Tu compra quedó confirmada. Gracias por elegir Vivabox para regalar.",
          several
            ? "Cada Vivabox tiene su propio link. Escribe tu mensaje y envía cada link por WhatsApp a quien quieras sorprender."
            : "Escribe tu mensaje y envía el link por WhatsApp a quien quieras sorprender.",
          "No abras ni actives el link tú: es para quien recibe el regalo.",
          `¿Prefieres entregarla en la mano? Guarda primero tu mensaje y después toca «Imprimir»: ${several ? "cada hoja sale" : "la hoja sale"} con tu mensaje, el código y el QR.`,
        ],
        gifts: links.map((link, i) => ({
          label: giftLabel(link, i, links.length),
          url: link.url,
          shareHref: giftShareHref(link),
          // Un correo no puede copiar al portapapeles: la página tiene el botón.
          copyHref: `${SITE_URL}/checkout/success?ventaId=${venta.id}&enviar=1`,
          // PDF generado al abrirlo: lleva el nombre y el mensaje ya guardados.
          printHref: `${SITE_URL}${giftPrintPath(venta.id, i)}`,
        })),
        rows: summaryRows(venta),
        cta: { label: "Escribir mi mensaje y enviar", href: `${SITE_URL}/checkout/success?ventaId=${venta.id}` },
      }
    }

    return {
      subject: "Pago confirmado — gracias por regalar una Vivabox",
      title: "¡Pago confirmado!",
      paragraphs: [
        "Tu compra quedó confirmada. Gracias por elegir Vivabox para regalar.",
        `Ahora preparamos tu Vivabox con cuidado y te escribimos por aquí cuando salga${destination ? ` hacia ${destination}` : ""}. Nosotros coordinamos todo.`,
        ...(sameDayParagraph ? [sameDayParagraph] : []),
        ...(exactDayParagraph ? [exactDayParagraph] : []),
        ...(freeRunParagraph ? [freeRunParagraph] : []),
        ...(largeOrderParagraph ? [largeOrderParagraph] : []),
      ],
      rows: summaryRows(venta),
      cta: tracking,
    }
  }

  if (kind === "received") {
    return {
      subject: "Tu Vivabox ya llegó",
      title: "Tu Vivabox ya llegó",
      paragraphs: [
        isGift ? `El regalo para ${recipient} ya fue entregado.` : "Tu Vivabox ya fue entregada.",
        "¿Cómo te fue comprando con nosotros? Tu opinión nos ayuda muchísimo.",
      ],
      rows: [],
      cta: { label: "Dejar mi reseña en Google", href: GOOGLE_REVIEW_URL },
      closing: "¿Algo no salió bien? Respóndenos a este correo y lo resolvemos.",
    }
  }

  return {
    subject: "Tu Vivabox ya salió",
    title: "Tu Vivabox va en camino",
    paragraphs: [
      `${isGift ? `El regalo para ${recipient}` : "Tu Vivabox"} ya salió de nuestras manos${destination ? ` hacia ${destination}` : ""}.`,
      "Si tienes cualquier duda con la entrega, respóndenos a este correo o escríbenos por WhatsApp.",
    ],
    rows: summaryRows(venta),
    ...(isPhysical && { cta: tracking }),
  }
}

function renderHtml(greeting: string, content: Content) {
  const paragraphs = content.paragraphs
    .map(p => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1C1C1C">${escapeHtml(p)}</p>`)
    .join("")

  const rows = content.rows
    .map(([label, value]) => `
      <tr>
        <td style="padding:6px 0;font-size:13px;color:#6B6B6B">${escapeHtml(label)}</td>
        <td style="padding:6px 0;font-size:14px;color:#18140F;text-align:right"><strong>${escapeHtml(value)}</strong></td>
      </tr>`)
    .join("")

  const help = whatsappLink("Hola, tengo una pregunta sobre mi pedido de Vivabox.")

  const cta = content.cta
    ? `<p style="margin:0 0 20px"><a href="${escapeHtml(content.cta.href)}" style="display:inline-block;background:#FF8406;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:12px 22px;border-radius:999px">${escapeHtml(content.cta.label)}</a></p>`
    : ""

  const button = (href: string, label: string, colors: string) =>
    `<a href="${escapeHtml(href)}" style="display:block;${colors};text-decoration:none;text-align:center;font-size:15px;font-weight:600;padding:12px 16px;border-radius:999px;margin-top:10px">${label}</a>`

  const gifts = (content.gifts ?? [])
    .map(gift => `
      <div style="margin:0 0 16px;padding:16px;background:#FFF4EC;border-radius:16px">
        <p style="margin:0;font-size:15px;font-weight:700;color:#18140F">${escapeHtml(gift.label)}</p>
        <p style="margin:4px 0 4px;font-size:12px;color:#6B6B6B;word-break:break-all">${escapeHtml(gift.url)}</p>
        ${button(gift.shareHref, "Enviar por WhatsApp", "background:#152F40;color:#FFFFFF;border:1px solid #152F40")}
        ${button(gift.copyHref, "Copiar link", "background:#FFFFFF;color:#152F40;border:1px solid #D9D3CA")}
        ${button(gift.printHref, "Imprimir", "background:#FFFFFF;color:#152F40;border:1px solid #D9D3CA")}
      </div>`)
    .join("")

  return `
    <div style="background:#FAF7F2;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
      <div style="max-width:520px;margin:0 auto;background:#FFFCF9;border-radius:20px;padding:32px 28px">
        <div style="padding:0 0 36px"><img src="${LOGO_URL}" alt="Vivabox" width="219" style="display:block;border:0;width:219px;max-width:100%;height:auto;margin-left:-13px;font-size:20px;font-weight:700;color:#FF8406"></div>
        <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#18140F">${escapeHtml(content.title)}</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1C1C1C">${escapeHtml(greeting)}</p>
        ${paragraphs}
        ${cta}
        ${gifts}
        ${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;padding:8px 16px;background:#FFF4EC;border-radius:14px">${rows}</table>` : ""}
        ${content.closing
          ? `<p style="margin:0;font-size:13px;line-height:1.6;color:#6B6B6B">${escapeHtml(content.closing)}</p>`
          : `<p style="margin:0;font-size:13px;line-height:1.6;color:#6B6B6B">
          ¿Dudas? Responde este correo o <a href="${help}" style="color:#E67705">escríbenos por WhatsApp</a>.
        </p>`}
      </div>
    </div>
  `
}

function renderText(greeting: string, content: Content) {
  return [
    content.title,
    "",
    greeting,
    "",
    ...content.paragraphs.flatMap(p => [p, ""]),
    ...(content.cta ? [`${content.cta.label}: ${content.cta.href}`, ""] : []),
    ...(content.gifts ?? []).flatMap(gift => [gift.label, gift.url, `Enviar por WhatsApp: ${gift.shareHref}`, `Copiar link: ${gift.copyHref}`, `Imprimir: ${gift.printHref}`, ""]),
    ...content.rows.map(([label, value]) => `${label}: ${value}`),
    ...(content.rows.length ? [""] : []),
    content.closing ?? "¿Dudas? Responde este correo o escríbenos por WhatsApp.",
  ].join("\n")
}

// El estado real de la venta manda: un correo "pago confirmado" nunca sale
// para una venta que no está pagada, aunque quien llame se equivoque.
function matchesKind(kind: BuyerEmailKind, venta: Venta) {
  const unpaid = venta.status === "reserved" || venta.status === "expired"

  // Pago Bre-B avisado y aún en revisión.
  if (kind === "verifying") return unpaid && venta.payment_method === "transfer"
  // "No llegó": el back-office quita payment_method pero deja transfer_reported_at.
  if (kind === "not_found") return unpaid && venta.payment_method === null && venta.transfer_reported_at !== null
  if (kind === "paid") return venta.status === "paid" || venta.status === "completed"
  if (kind === "received") return venta.received_status === "received"
  return venta.shipped_at !== null
}

// Best-effort, como los demás emails: nunca debe bloquear ni hacer fallar el
// checkout o el back-office. Devuelve si el correo salió.
//
// Sin columna de "ya enviado": Resend ignora un segundo envío con la misma
// clave de idempotencia durante 24 h (webhook Wompi + /verify pueden llegar a
// la vez), y las transiciones que disparan "paid"/"shipped" ya son atómicas
// (WHERE status IN (...) / shipped_at IS NULL), así que sólo salen una vez.
export async function sendBuyerEmail(
  supabase: SupabaseClient,
  ventaId: string,
  kind: BuyerEmailKind
): Promise<boolean> {
  try {
    const { data: venta, error } = await supabase
      .from("ventas")
      .select("id, status, box_slug, quantity, buyer_name, buyer_email, total, delivery_type, recipient_name, delivery_ciudad, delivery_direccion, delivery_detalles, shipped_at, delivery_speed, delivery_price, paid_at, payment_method, transfer_reported_at")
      .eq("id", ventaId)
      .maybeSingle<Venta>()

    if (error || !venta) {
      console.error("BUYER EMAIL LOOKUP ERROR:", error ?? `venta ${ventaId} not found`)
      await reportBuyerEmailFailure(supabase, ventaId, kind, "lookup")
      return false
    }

    // Leída aparte para que los demás correos no dependan de la columna.
    if (venta.delivery_speed === EXACT_DAY_SPEED || venta.delivery_speed === FREE_RUN_SPEED) {
      const { data: schedule } = await supabase
        .from("ventas")
        .select("delivery_date")
        .eq("id", ventaId)
        .maybeSingle<{ delivery_date: string | null }>()
      venta.delivery_date = schedule?.delivery_date ?? null
    }

    if (kind === "received") {
      const { data: reception } = await supabase
        .from("ventas")
        .select("received_status")
        .eq("id", ventaId)
        .maybeSingle<{ received_status: string | null }>()
      venta.received_status = reception?.received_status ?? null
    }

    if (!matchesKind(kind, venta)) {
      console.warn(`BUYER EMAIL SKIPPED: venta=${ventaId} kind=${kind} status=${venta.status}`)
      return false
    }

    const to = venta.buyer_email.trim()

    if (!EMAIL_RE.test(to)) {
      console.warn(`BUYER EMAIL SKIPPED: invalid buyer_email on venta=${ventaId}`)
      await reportBuyerEmailFailure(supabase, ventaId, kind, "address")
      return false
    }

    let links: GiftLink[] = []
    if (kind === "paid" && venta.delivery_type === "digital") {
      // Sin links no hay regalo que enviar: el correo no sale y el equipo recibe la alerta.
      const gifts = await ensureDigitalGifts(supabase, ventaId)
      if (!gifts.ok || gifts.links.length === 0) {
        await reportBuyerEmailFailure(supabase, ventaId, kind, "lookup")
        return false
      }
      links = gifts.links
    }

    const content = buildContent(kind, venta, links)
    const name = firstName(venta.buyer_name)
    const greeting = name ? `Hola ${name},` : "Hola,"

    const { error: sendError } = await getResend().emails.send(
      {
        from: FROM,
        to,
        replyTo: REPLY_TO,
        subject: content.subject,
        html: renderHtml(greeting, content),
        text: renderText(greeting, content),
      },
      // "not_found" puede repetirse (el cliente vuelve a avisar y otra vez no
      // llega): su clave incluye la fecha del último aviso.
      {
        idempotencyKey:
          kind === "not_found"
            ? `buyer-${kind}-${ventaId}-${venta.transfer_reported_at}`
            : `buyer-${kind}-${ventaId}`,
      }
    )

    if (sendError) {
      console.error("BUYER EMAIL SEND ERROR:", sendError)
      await reportBuyerEmailFailure(supabase, ventaId, kind, "send")
      return false
    }

    return true
  } catch (error) {
    console.error("BUYER EMAIL ERROR:", error)
    await reportBuyerEmailFailure(supabase, ventaId, kind, "send")
    return false
  }
}
