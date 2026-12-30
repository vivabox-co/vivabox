import { describe, expect, it } from "vitest"

import { deliveryQuote, freeRunDateForPayment, isFreeRunDate, isFreeRunVenta, isPaidSameDayAvailable, nextFreeRun } from "./freeDelivery"

// Hora de Bogotá → Date.
const bogota = (iso: string) => new Date(`${iso}:00-05:00`)

describe("rutas gratis", () => {
  it.each([
    ["lunes 9:00", "2026-11-23T09:00", "2026-11-24"],
    ["lunes 23:00", "2026-11-23T23:00", "2026-11-24"],
    ["martes 10:59", "2026-11-24T10:59", "2026-11-24"],
    ["martes 11:00", "2026-11-24T11:00", "2026-11-27"],
    ["miércoles", "2026-11-25T09:00", "2026-11-27"],
    ["jueves", "2026-11-26T15:00", "2026-11-27"],
    ["viernes 10:00", "2026-11-27T10:00", "2026-11-27"],
    ["viernes 15:00", "2026-11-27T15:00", "2026-12-01"],
    ["sábado", "2026-11-28T09:00", "2026-12-01"],
    ["domingo", "2026-11-29T09:00", "2026-12-01"],
    ["martes festivo", "2026-12-08T09:00", "2026-12-11"],
    ["viernes festivo (Navidad): jueves", "2026-12-23T09:00", "2026-12-24"],
    ["ese jueves después de las 11", "2026-12-24T15:00", "2026-12-29"],
  ])("%s", (_label, now, expected) => {
    expect(nextFreeRun(bogota(now))).toBe(expected)
  })

  it("martes y viernes hábiles, o el jueves antes de un viernes festivo", () => {
    expect(isFreeRunDate("2026-12-08")).toBe(false)
    expect(isFreeRunDate("2026-12-09")).toBe(false)
    expect(isFreeRunDate("2026-12-24")).toBe(true)
    expect(isFreeRunDate("2026-12-10")).toBe(false)
    expect(isFreeRunDate("2026-12-11")).toBe(true)
  })

  it("no cobra « hoy mismo » el día que la ruta gratis ya llega hoy", () => {
    expect(isPaidSameDayAvailable(bogota("2026-11-24T09:00"))).toBe(false)
    expect(isPaidSameDayAvailable(bogota("2026-11-25T09:00"))).toBe(true)
  })
})

describe("deliveryQuote", () => {
  const bog = { zone: "bogota", quantity: 1 } as const

  it("es gratis en Bogotá en la ruta, también en una fecha elegida", () => {
    expect(deliveryQuote(bog)).toEqual({ base: 0, extra: 0 })
    expect(deliveryQuote({ ...bog, speed: "exact_day", date: "2026-11-27" })).toEqual({ base: 0, extra: 0 })
  })

  it("cobra otra fecha, « hoy mismo » y las demás zonas", () => {
    expect(deliveryQuote({ ...bog, speed: "exact_day", date: "2026-11-28" })).toEqual({ base: 9900, extra: 5900 })
    expect(deliveryQuote({ ...bog, speed: "same_day" })).toEqual({ base: 9900, extra: 6900 })
    expect(deliveryQuote({ zone: "cercana", quantity: 1, speed: "exact_day", date: "2026-11-27" })).toEqual({ base: 14900, extra: 5900 })
  })
})

describe("isFreeRunVenta / freeRunDateForPayment", () => {
  const base = { delivery_type: "physical", delivery_speed: null, delivery_price: 0, delivery_ciudad: "Bogotá" }

  it("reconoce la opción guardada y las ventas anteriores sin opción", () => {
    expect(isFreeRunVenta({ ...base, delivery_speed: "free_run" })).toBe(true)
    expect(isFreeRunVenta(base)).toBe(true)
    expect(isFreeRunVenta({ ...base, delivery_speed: "exact_day" })).toBe(false)
    expect(isFreeRunVenta({ ...base, delivery_price: 15000 })).toBe(false)
    expect(isFreeRunVenta({ ...base, quantity: 11 })).toBe(false)
    expect(isFreeRunVenta({ ...base, delivery_type: "digital", delivery_speed: "free_run" })).toBe(false)
  })

  it("un pago del martes 8 de diciembre en la noche va a la ruta del viernes 11", () => {
    expect(freeRunDateForPayment(new Date("2026-12-09T02:24:22Z"))).toBe("2026-12-11")
  })
})

describe("24 y 31 de diciembre: hasta mediodía", () => {
  const at = (local: string) => new Date(`${local}:00-05:00`)

  it("el 24, recibe pedidos hasta las 12:00 y pagos hasta las 12:30", () => {
    expect(nextFreeRun(at("2026-12-24T11:59"))).toBe("2026-12-24")
    expect(nextFreeRun(at("2026-12-24T12:00"))).toBe("2026-12-29")
    expect(freeRunDateForPayment(at("2026-12-24T12:29"))).toBe("2026-12-24")
    expect(freeRunDateForPayment(at("2026-12-24T12:30"))).toBe("2026-12-29")
  })

  it("el 31 (el viernes 1 es festivo), las mismas horas", () => {
    expect(nextFreeRun(at("2026-12-30T15:00"))).toBe("2026-12-31")
    expect(nextFreeRun(at("2026-12-31T11:59"))).toBe("2026-12-31")
    expect(nextFreeRun(at("2026-12-31T12:00"))).toBe("2027-01-05")
    expect(freeRunDateForPayment(at("2026-12-31T12:29"))).toBe("2026-12-31")
    expect(freeRunDateForPayment(at("2026-12-31T12:30"))).toBe("2027-01-05")
  })
})
