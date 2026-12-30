import { describe, expect, it } from "vitest"

import { canReopen, holidayPhase, isPopupPath } from "./rules"

const at = (local: string) => new Date(`${local}:00-05:00`)

describe("pop-up de fin de año", () => {
  it("cambia de mensaje el 31 a mediodía y desaparece el 2 de enero", () => {
    expect(holidayPhase(at("2026-12-31T11:59"))).toBe("delivery")
    expect(holidayPhase(at("2026-12-31T12:00"))).toBe("virtual")
    expect(holidayPhase(at("2027-01-01T23:59"))).toBe("virtual")
    expect(holidayPhase(at("2027-01-02T00:00"))).toBeNull()
  })

  it("vuelve 12 horas después de cerrarla", () => {
    const closed = String(at("2026-12-22T09:00").getTime())
    expect(canReopen(null, at("2026-12-22T09:00"))).toBe(true)
    expect(canReopen(closed, at("2026-12-22T20:59"))).toBe(false)
    expect(canReopen(closed, at("2026-12-22T21:00"))).toBe(true)
    expect(canReopen("1", at("2026-12-22T09:00"))).toBe(true)
  })

  it("no aparece en el checkout ni en las páginas legales", () => {
    expect(isPopupPath("/")).toBe(true)
    expect(isPopupPath("/cajas/vivabox")).toBe(true)
    expect(isPopupPath("/checkout/vivabox")).toBe(false)
    expect(isPopupPath("/mensajes/abc")).toBe(false)
    expect(isPopupPath("/pedido/abc")).toBe(false)
    expect(isPopupPath("/politica-de-datos")).toBe(false)
  })
})
