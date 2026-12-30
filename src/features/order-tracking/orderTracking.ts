// Página « Así va tu pedido » (/pedido/[id]): lo que ve el comprador entre el
// pago y la entrega. Función pura: (venta, ahora) → textos ya listos. Las
// fechas prometidas salen de las mismas reglas que el checkout y los correos.

import { deliveryDays, isLargeOrder, isLogoVenta, LARGE_ORDER_ESTIMATE, LOGO_ORDER_ESTIMATE } from "@/features/checkout/delivery"
import { formatDayName, standardWindow } from "@/features/checkout/deliveryDates"
import { EXACT_DAY_SPEED, exactDayMissed } from "@/features/checkout/exactDay"
import { FREE_RUN_SPEED, freeRunDateForPayment, isFreeRunVenta } from "@/features/checkout/freeDelivery"
import { deliveryZoneFor, resolveCity } from "@/features/checkout/location"
import { SAME_DAY_SPEED, bogotaClock, sameDayOutcome } from "@/features/checkout/sameDay"

export type TrackingVenta = {
  id: string
  status: string
  quantity: number
  buyer_name: string
  recipient_name: string | null
  delivery_type: string
  delivery_speed: string | null
  delivery_date: string | null
  delivery_price: number | null
  delivery_ciudad: string | null
  delivery_detalles: string | null
  paid_at: string | null
  prepared_at: string | null
  shipped_at: string | null
  received_at: string | null
  received_status: string | null
  cancelled_at: string | null
}

export type TrackingStep = { label: string; detail: string; state: "done" | "current" | "todo" }

export type TrackingView = {
  title: string
  subtitle: string
  card: { name: string; meta: string; badge: string; delivered: boolean; when: { label: string; value: string } | null }
  steps: TrackingStep[]
  next: { title: string; text: string; review: boolean }
  // Se ofrece « Todavía no ha llegado ».
  canReport: boolean
}

type DeliveryPromise =
  | { kind: "days"; from: string; to: string; sameDay?: boolean }
  | { kind: "estimate"; text: string }
  // El pago entró tarde para el día elegido: el equipo escribe al comprador.
  | { kind: "to_agree"; reason: string }
  | { kind: "unknown" }

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]
const NBSP = "\u00a0"
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function bogotaDay(date: Date): string {
  const { year, month, day } = bogotaClock(date)
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

const monthOf = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1]
// « miércoles 6 » nunca se parte entre dos líneas.
const dayName = (day: string) => formatDayName(day).replace(" ", NBSP)
const longDay = (day: string) => `${dayName(day)} de ${monthOf(day)}`

const isToday = (iso: string, now: Date) => bogotaDay(new Date(iso)) === bogotaDay(now)
const dayText = (iso: string, now: Date) => (isToday(iso, now) ? "hoy" : longDay(bogotaDay(new Date(iso))))

function momentText(iso: string, now: Date): string {
  const { minutes } = bogotaClock(new Date(iso))
  const hour = Math.floor(minutes / 60)
  const time = `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")}${NBSP}${hour < 12 ? "a." : "p."}${NBSP}m.`
  return `${dayText(iso, now)}, ${time}`
}

const oneDay = (day: string) => ({ kind: "days" as const, from: day, to: day })

function deliveryPromise(venta: TrackingVenta): DeliveryPromise {
  if (!venta.paid_at) return { kind: "unknown" }
  const paidAt = new Date(venta.paid_at)
  const date = venta.delivery_date

  if (isLogoVenta(venta)) return { kind: "estimate", text: capital(LOGO_ORDER_ESTIMATE) }

  if (venta.delivery_speed === SAME_DAY_SPEED) {
    // Una fecha escrita después por el equipo gana.
    if (date) return oneDay(date)
    return sameDayOutcome(paidAt) === "missed"
      ? { kind: "to_agree", reason: "Tu pago llegó después de la hora límite para entregar el mismo día." }
      : { ...oneDay(bogotaDay(paidAt)), sameDay: true }
  }

  if (venta.delivery_speed === EXACT_DAY_SPEED) {
    if (!date) return { kind: "unknown" }
    return exactDayMissed(date, paidAt)
      ? { kind: "to_agree", reason: "Tu pago llegó muy cerca del día de entrega que elegiste." }
      : oneDay(date)
  }

  if (isFreeRunVenta(venta)) {
    return oneDay((venta.delivery_speed === FREE_RUN_SPEED && date) || freeRunDateForPayment(paidAt))
  }

  if (date) return oneDay(date)
  // Una velocidad que ya no existe: no se deduce ningún día.
  if (venta.delivery_speed && venta.delivery_speed !== FREE_RUN_SPEED) return { kind: "unknown" }
  if (isLargeOrder(venta.quantity)) return { kind: "estimate", text: `En ${LARGE_ORDER_ESTIMATE}` }

  const zone = deliveryZoneFor(venta.delivery_ciudad)
  return zone ? { kind: "days", ...standardWindow(paidAt, deliveryDays(zone)) } : { kind: "unknown" }
}

function whenText(promise: DeliveryPromise, today: string): string | null {
  if (promise.kind === "estimate") return promise.text
  if (promise.kind !== "days") return null
  const { from, to } = promise
  if (from === to) {
    if (from !== today) return capital(longDay(from))
    return promise.sameDay ? `Hoy, antes de las 8:00${NBSP}p.${NBSP}m.` : `Hoy, ${longDay(from)}`
  }
  const start = monthOf(from) === monthOf(to) ? dayName(from) : longDay(from)
  return `Entre el ${start} y el ${longDay(to)}`
}

// Muchas ventas se marcan « enviada » y « recibida » casi a la vez, al final:
// la hora de salida no diría nada cierto.
const MARKED_TOGETHER_MS = 60 * 60 * 1000

function departureText(venta: TrackingVenta, delivered: boolean, now: Date): string | null {
  if (!venta.shipped_at) return null
  const together =
    delivered && !!venta.received_at && Date.parse(venta.received_at) - Date.parse(venta.shipped_at) < MARKED_TOGETHER_MS
  if (together) return capital(dayText(venta.shipped_at, now))
  return `Salió ${isToday(venta.shipped_at, now) ? "" : "el "}${momentText(venta.shipped_at, now)}`
}

// Pagada y física. El resto se sigue en la página de confirmación.
export function isTrackable(venta: TrackingVenta): boolean {
  return venta.delivery_type === "physical" && (venta.status === "paid" || venta.status === "completed") && !!venta.paid_at
}

// `reported`: el comprador acaba de avisar que no ha llegado.
export function trackingView(venta: TrackingVenta, now: Date, reported = false): TrackingView {
  const several = venta.quantity > 1
  const recipient = venta.recipient_name?.trim() ?? ""
  const isGift = !!recipient && recipient.toLowerCase() !== venta.buyer_name.trim().toLowerCase()
  // Texto libre: a veces hay un teléfono o un correo en vez de un nombre.
  const name = isGift && !/[\d@]/.test(recipient) ? recipient.split(/\s+/)[0] : null
  const parcel = several ? "tu pedido" : name ? `el regalo para ${name}` : isGift ? "tu regalo" : "tu Vivabox"
  // Texto libre también: solo se muestra un municipio reconocido, nunca una dirección.
  const place = resolveCity(venta.delivery_ciudad)
  const city = place.status === "found" ? place.place.name : null
  const meta = [name ? `Para ${name}` : isGift ? "Para regalar" : "Para ti", city && `en${NBSP}${city}`].filter(Boolean).join(", ")

  const cancelled = !!venta.cancelled_at
  const delivered = !cancelled && venta.received_status === "received"
  const shipped = delivered || !!venta.shipped_at
  const prepared = shipped || !!venta.prepared_at

  const promise = deliveryPromise(venta)
  const today = bogotaDay(now)
  const deadline = promise.kind === "days" ? promise.to : null
  const open = !cancelled && !delivered
  const inReview = open && (reported || venta.received_status === "not_received")
  const overdue = open && !inReview && !!deadline && today > deadline
  // Sin noticias de la entrega: no se afirma nada de las etapas que faltan.
  const unsure = inReview || overdue

  const surprise = name ? ` No le escribimos a ${name}: la sorpresa queda en tus manos.` : ""
  const waitShipped = "Te escribimos cuando salga."
  const waitArrival = "Te avisamos apenas llegue."

  const when = whenText(promise, today)
  const expected = when ? { label: "Llega", value: when } : null
  const oneDate = promise.kind === "days" && promise.from === promise.to
  const late = deadline ? { label: oneDate ? "Debía llegar el" : "A más tardar el", value: longDay(deadline) } : null
  const calm = { title: "¿Qué sigue?", text: `No necesitas hacer nada por ahora.${surprise}`, review: false }

  let transit = departureText(venta, delivered, now) ?? (shipped ? "Listo." : waitShipped)
  let head: Pick<TrackingView, "title" | "subtitle" | "next"> & { badge: string; when: TrackingView["card"]["when"] }

  if (cancelled) {
    head = {
      title: "Este pedido fue cancelado",
      subtitle: "Ya no hay una entrega en curso.",
      badge: "Cancelado",
      when: null,
      next: { title: "¿Tienes una duda?", text: "Escríbenos y te ayudamos.", review: false },
    }
  } else if (delivered) {
    head = {
      title: `${capital(parcel)} ya llegó`,
      subtitle: name && !several ? `Ahora ${name} elige su experiencia.` : "Gracias por elegir Vivabox.",
      badge: "Entregada",
      when: venta.received_at ? { label: "Llegó", value: capital(dayText(venta.received_at, now)) } : null,
      next: { title: "¿Cómo te fue?", text: "Tu opinión ayuda a otros a regalar una Vivabox.", review: true },
    }
  } else if (inReview) {
    transit = "Vamos a revisarlo con el mensajero."
    head = {
      title: "Estamos revisando la entrega",
      subtitle: reported ? "Recibimos tu aviso. Te escribimos con la respuesta." : "Te escribimos con la respuesta.",
      badge: "En revisión",
      when: late,
      next: { title: "¿Qué sigue?", text: "No necesitas hacer nada más. Si quieres contarnos algo, escríbenos.", review: false },
    }
  } else if (overdue) {
    transit = `${venta.shipped_at ? `${transit} ` : ""}Si no ha llegado, avísanos y lo revisamos con el mensajero.`
    head = {
      title: `¿Ya llegó ${parcel}?`,
      subtitle: "Aún no tenemos la confirmación de entrega.",
      badge: "Entrega por confirmar",
      when: late,
      next: { title: "¿Tienes otra duda?", text: "Escríbenos y te ayudamos.", review: false },
    }
  } else if (shipped) {
    head = { title: `${capital(parcel)} va en camino`, subtitle: waitArrival, badge: "En camino", when: expected, next: calm }
  } else if (promise.kind === "to_agree") {
    transit = "Acordamos el día contigo."
    head = {
      title: "Vamos a acordar contigo el día de entrega",
      subtitle: promise.reason,
      badge: "Fecha por acordar",
      when: null,
      next: { title: "¿Qué sigue?", text: `Te escribimos enseguida. Si prefieres, escríbenos tú.${surprise}`, review: false },
    }
  } else if (prepared) {
    head = {
      title: `${capital(parcel)} ya está ${several || isGift ? "listo" : "lista"}`,
      subtitle: waitShipped,
      badge: several ? "Listo para salir" : "Lista para salir",
      when: expected,
      next: calm,
    }
  } else {
    head = {
      title: `Estamos preparando ${parcel}`,
      subtitle: waitShipped,
      badge: "Preparando",
      when: expected,
      next: expected
        ? calm
        : { ...calm, text: `No necesitas hacer nada por ahora. Si ${several || isGift ? "lo" : "la"} necesitas para un día en especial, cuéntanos.` },
    }
  }

  const steps: TrackingStep[] = []
  if (venta.paid_at) steps.push({ label: "Pago confirmado", detail: capital(momentText(venta.paid_at, now)), state: "done" })
  if (!cancelled) {
    const preparing = several ? "Estamos alistando tus Vivabox." : "Estamos alistando tu Vivabox."
    steps.push(
      {
        label: several ? "Preparación de las cajas" : "Preparación de la caja",
        detail: venta.prepared_at ? capital(momentText(venta.prepared_at, now)) : prepared ? "Listo." : unsure ? "Por confirmar." : preparing,
        state: prepared ? "done" : unsure ? "todo" : "current",
      },
      { label: "En camino", detail: transit, state: delivered ? "done" : shipped || unsure ? "current" : "todo" },
      {
        label: "Entregada",
        detail: delivered
          ? venta.received_at ? capital(dayText(venta.received_at, now)) : "Listo."
          : unsure ? "Por confirmar." : waitArrival,
        state: delivered ? "done" : "todo",
      },
    )
  }

  return {
    title: head.title,
    subtitle: head.subtitle,
    card: {
      name: several ? `Vivabox × ${venta.quantity}` : "Vivabox",
      meta,
      badge: head.badge,
      delivered,
      when: head.when,
    },
    steps,
    next: head.next,
    canReport: overdue,
  }
}
