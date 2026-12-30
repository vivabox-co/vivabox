import { describe, expect, it } from "vitest"
import { deliveryDays } from "./delivery"
import { formatDayName, formatShortDay, formatStandardWindow, standardWindow } from "./deliveryDates"

const near = deliveryDays("cercana")

describe("standardWindow", () => {
  it("gives far zones 3 to 6 working days", () => {
    expect(standardWindow(new Date("2026-12-03T15:00:00Z"), deliveryDays("nacional"))).toEqual({ from: "2026-12-07", to: "2026-12-11" })
  })
  it("counts from today before the cutoff, skipping Sunday and holidays", () => {
    // jueves 3 dic, 10:00 en Bogotá ; el martes 8 es festivo
    expect(standardWindow(new Date("2026-12-03T15:00:00Z"), near)).toEqual({ from: "2026-12-05", to: "2026-12-09" })
  })
  it("counts from the next working day after the cutoff", () => {
    expect(standardWindow(new Date("2026-12-03T16:00:00Z"), near)).toEqual({ from: "2026-12-07", to: "2026-12-10" })
  })
  it("counts from Monday for a Sunday order", () => {
    expect(standardWindow(new Date("2026-11-29T15:00:00Z"), near)).toEqual({ from: "2026-12-02", to: "2026-12-04" })
  })
})

describe("date labels", () => {
  it("names the days in Spanish", () => {
    expect(formatDayName("2026-12-05")).toBe("sábado 5")
    expect(formatShortDay("2026-12-09")).toBe("mié 9")
  })
  it("gives the month of the last day", () => {
    expect(formatStandardWindow(new Date("2026-12-30T15:00:00Z"), near)).toMatch(/de enero$/)
  })
})
