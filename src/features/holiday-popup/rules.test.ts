import { describe, expect, it } from "vitest"

import { holidayPhase, isPopupPath } from "./rules"

const at = (local: string) => new Date(`${local}:00-05:00`)

describe("pop-up de Navidad", () => {
  it("cambia de mensaje el 24 a mediodía y desaparece el 26", () => {
    expect(holidayPhase(at("2026-12-24T11:59"))).toBe("delivery")
    expect(holidayPhase(at("2026-12-24T12:00"))).toBe("virtual")
    expect(holidayPhase(at("2026-12-25T23:59"))).toBe("virtual")
    expect(holidayPhase(at("2026-12-26T00:00"))).toBeNull()
  })

  it("no aparece en el checkout ni en las páginas legales", () => {
    expect(isPopupPath("/")).toBe(true)
    expect(isPopupPath("/cajas/vivabox")).toBe(true)
    expect(isPopupPath("/checkout/vivabox")).toBe(false)
    expect(isPopupPath("/mensajes/abc")).toBe(false)
    expect(isPopupPath("/politica-de-datos")).toBe(false)
  })
})
