import { describe, expect, it } from "vitest"
import { exactDayMissed, exactDayOptions, formatExactDay, isExactDayAvailable } from "./exactDay"

const thursday = new Date("2026-11-26T15:00:00Z")

describe("exactDayOptions", () => {
  it("starts on the second working day before the cutoff, skipping Sundays", () => {
    expect(exactDayOptions(thursday).slice(0, 3)).toEqual(["2026-11-28", "2026-11-30", "2026-12-01"])
  })
  it("skips holidays", () => {
    expect(exactDayOptions(thursday)).not.toContain("2026-12-08")
  })
  it("stops 30 days ahead", () => {
    expect(exactDayOptions(thursday).at(-1)).toBe("2026-12-26")
  })
  it("starts one working day later after the cutoff, on the Bogotá date", () => {
    expect(exactDayOptions(new Date("2026-11-26T16:00:00Z"))[0]).toBe("2026-11-30") // 11:00
    expect(exactDayOptions(new Date("2026-11-27T03:00:00Z"))[0]).toBe("2026-11-30") // 22:00 del jueves
  })
})

describe("isExactDayAvailable / exactDayMissed / formatExactDay", () => {
  it("accepts only listed dates", () => {
    expect(isExactDayAvailable("2026-11-28", thursday)).toBe(true)
    expect(isExactDayAvailable("2026-11-27", thursday)).toBe(false)
    expect(isExactDayAvailable(20261128, thursday)).toBe(false)
  })
  it("flags a payment made on or after the chosen day", () => {
    expect(exactDayMissed("2026-11-28", thursday)).toBe(false)
    expect(exactDayMissed("2026-11-28", new Date("2026-11-28T14:00:00Z"))).toBe(true)
  })
  it("formats in Spanish", () => {
    expect(formatExactDay("2026-11-28")).toContain("noviembre")
  })
})
