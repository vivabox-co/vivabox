import { describe, expect, it } from "vitest"

import { isTrackable, trackingView, type TrackingVenta } from "./orderTracking"
import { isVentaId, orderPath } from "./orderLink"

// Lunes 4 de enero de 2027, 10:20 a. m. en Bogotá.
const base: TrackingVenta = {
  id: "0a1b2c3d-1111-2222-3333-444455556666",
  status: "completed",
  quantity: 1,
  buyer_name: "Ana Pérez",
  recipient_name: "Camila Ruiz",
  delivery_type: "physical",
  delivery_speed: "free_run",
  delivery_date: "2027-01-05",
  delivery_price: 0,
  delivery_ciudad: "Bogotá",
  delivery_detalles: null,
  paid_at: "2027-01-04T15:20:00Z",
  prepared_at: null,
  shipped_at: null,
  received_at: null,
  received_status: null,
  cancelled_at: null,
}
const at = (local: string) => new Date(`${local}:00-05:00`)
const view = (over: Partial<TrackingVenta> = {}, now = "2027-01-04T12:00", reported = false) => {
  const v = trackingView({ ...base, ...over }, at(now), reported)
  // Los espacios inseparables no importan aquí.
  return JSON.parse(JSON.stringify(v).replaceAll("\u00a0", " ")) as typeof v
}
const states = (v: ReturnType<typeof view>) => v.steps.map(s => s.state)

describe("trackingView: las etapas", () => {
  it("pagada: en preparación, con el día de la ruta", () => {
    const v = view()
    expect(v.title).toBe("Estamos preparando el regalo para Camila")
    expect(v.card).toMatchObject({ meta: "Para Camila, en Bogotá", badge: "Preparando", when: { label: "Llega", value: "Martes 5 de enero" } })
    expect(states(v)).toEqual(["done", "current", "todo", "todo"])
    expect(v.steps[0].detail).toBe("Hoy, 10:20 a. m.")
  })

  it("lista, en camino y entregada", () => {
    const prepared = { prepared_at: "2027-01-04T20:40:00Z" }
    const shipped = { ...prepared, shipped_at: "2027-01-05T19:30:00Z" }
    expect(view(prepared).title).toBe("El regalo para Camila ya está listo")
    const way = view(shipped, "2027-01-05T16:00")
    expect(way.title).toBe("El regalo para Camila va en camino")
    expect(way.card.when?.value).toBe("Hoy, martes 5 de enero")
    expect(way.steps[2]).toEqual({ label: "En camino", detail: "Salió hoy, 2:30 p. m.", state: "current" })
    const done = view({ ...shipped, received_status: "received", received_at: "2027-01-05T22:10:00Z" }, "2027-01-08T09:00")
    expect(done.title).toBe("El regalo para Camila ya llegó")
    expect(states(done)).toEqual(["done", "done", "done", "done"])
    expect(done.steps[2].detail).toBe("Salió el martes 5 de enero, 2:30 p. m.")
    expect(done.next.review).toBe(true)
  })

  it("enviada sin pasar por « lista »", () => {
    const v = view({ shipped_at: "2027-01-05T19:30:00Z" }, "2027-01-05T16:00")
    expect(states(v)).toEqual(["done", "done", "current", "todo"])
    expect(v.steps[1].detail).toBe("Listo.")
  })

  it("enviada y recibida marcadas casi a la vez: sin hora de salida", () => {
    const v = view({ shipped_at: "2027-01-05T22:00:00Z", received_at: "2027-01-05T22:05:00Z", received_status: "received" }, "2027-01-06T09:00")
    expect(v.steps[2].detail).toBe("Martes 5 de enero")
  })

  it("para uno mismo, y varias cajas", () => {
    expect(view({ recipient_name: "ana pérez" }).title).toBe("Estamos preparando tu Vivabox")
    expect(view({ recipient_name: null }).card.meta).toBe("Para ti, en Bogotá")
    expect(view({ recipient_name: null }).next.text).not.toContain("sorpresa")
    const many = view({ quantity: 3 })
    expect(many.title).toBe("Estamos preparando tu pedido")
    expect(many.card.name).toBe("Vivabox × 3")
  })

  it("texto libre raro: ni dirección ni teléfono en la página", () => {
    const v = view({ delivery_ciudad: "Calle 26 # 19B-95", recipient_name: "3001234567" })
    expect(v.title).toBe("Estamos preparando tu regalo")
    expect(v.card.meta).toBe("Para regalar")
    expect(JSON.stringify(v)).not.toMatch(/Calle|3001234567/)
    expect(view({ delivery_ciudad: "bogota" }).card.meta).toBe("Para Camila, en Bogotá")
  })

  it("cancelada", () => {
    const v = view({ cancelled_at: "2027-01-04T16:00:00Z" }, "2027-01-20T09:00")
    expect(v.card.badge).toBe("Cancelado")
    expect(v.steps).toHaveLength(1)
    expect(v.canReport).toBe(false)
  })
})

describe("trackingView: el día prometido", () => {
  it("ruta gratis sin fecha guardada: la misma regla que el correo", () => {
    expect(view({ delivery_date: null }).card.when?.value).toBe("Martes 5 de enero")
  })

  it("fuera de Bogotá: la ventana del checkout, aunque cambie de mes", () => {
    const near = { delivery_speed: null, delivery_date: null, delivery_price: 14900, delivery_ciudad: "Chía" }
    expect(view(near).card.when?.value).toBe("Entre el miércoles 6 y el viernes 8 de enero")
    expect(view({ ...near, paid_at: "2026-12-29T15:00:00Z" }).card.when?.value).toBe("Entre el jueves 31 de diciembre y el lunes 4 de enero")
  })

  it("sin día posible: no se inventa uno", () => {
    const v = view({ delivery_speed: null, delivery_date: null, delivery_price: 9900, delivery_ciudad: "Xyzabc" }, "2027-03-01T09:00")
    expect(v.card.when).toBeNull()
    expect(v.next.text).toContain("un día en especial")
    expect(v.canReport).toBe(false)
  })

  it("velocidad que ya no existe: sin día ni aviso", () => {
    const v = view({ delivery_speed: "outside", delivery_date: null }, "2027-03-01T09:00")
    expect(v.card.when).toBeNull()
    expect(v.canReport).toBe(false)
  })

  it("mismo día a tiempo, o fuera de hora", () => {
    const same = { delivery_speed: "same_day", delivery_date: null }
    expect(view(same).card.when?.value).toBe("Hoy, antes de las 8:00 p. m.")
    const missed = view({ ...same, paid_at: "2027-01-04T18:15:00Z" }, "2027-01-04T14:00")
    expect(missed.title).toBe("Vamos a acordar contigo el día de entrega")
    expect(missed.card.when).toBeNull()
  })

  it("día elegido, o pagado demasiado tarde", () => {
    const exact = { delivery_speed: "exact_day", delivery_date: "2027-01-15" }
    expect(view(exact).card.when?.value).toBe("Viernes 15 de enero")
    expect(view({ ...exact, delivery_date: "2027-01-04" }).card.badge).toBe("Fecha por acordar")
  })

  it("pedidos grandes y con logo: el plazo de los correos", () => {
    expect(view({ quantity: 12, delivery_speed: null, delivery_date: null }).card.when?.value).toBe("En 3–4 días")
    expect(view({ delivery_detalles: "[CON LOGO] Piso 3" }).card.when?.value).toBe("Máximo 10 días")
  })
})

describe("trackingView: pasó la fecha", () => {
  it("el mismo día no; desde el día siguiente se puede avisar", () => {
    expect(view({}, "2027-01-05T23:59").canReport).toBe(false)
    const late = view({}, "2027-01-06T00:01")
    expect(late.canReport).toBe(true)
    expect(late.title).toBe("¿Ya llegó el regalo para Camila?")
    expect(late.card.when).toEqual({ label: "Debía llegar el", value: "martes 5 de enero" })
    expect(late.steps[2].state).toBe("current")
    expect(view({ shipped_at: "2027-01-05T19:30:00Z" }, "2027-01-06T09:00").steps[2].detail).toBe(
      "Salió el martes 5 de enero, 2:30 p. m. Si no ha llegado, avísanos y lo revisamos con el mensajero."
    )
  })

  it("en revisión: aviso del comprador, o « no llegó » marcado por el equipo", () => {
    const reported = view({}, "2027-01-06T09:00", true)
    expect(reported.subtitle).toContain("Recibimos tu aviso")
    expect(reported.canReport).toBe(false)
    const team = view({ received_status: "not_received", received_at: "2027-01-06T14:00:00Z" }, "2027-01-06T10:00")
    expect(team.card.badge).toBe("En revisión")
    expect(team.subtitle).not.toContain("aviso")
  })
})

describe("acceso", () => {
  it("solo ventas físicas pagadas, y solo por el id completo", () => {
    expect(isTrackable(base)).toBe(true)
    expect(isTrackable({ ...base, status: "reserved", paid_at: null })).toBe(false)
    expect(isTrackable({ ...base, delivery_type: "digital" })).toBe(false)
    expect(orderPath(base.id)).toBe(`/pedido/${base.id}`)
    expect(isVentaId(base.id)).toBe(true)
    expect(isVentaId("VB-0A1B2C")).toBe(false)
  })
})
