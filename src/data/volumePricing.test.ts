import { describe, expect, it } from "vitest"
import { MAX_ONLINE_QUANTITY, clampQuantity, subtotalFor, unitPriceFor, hasLogo } from "./volumePricing"

describe("volume pricing", () => {
  it.each([
    [1, 199000],
    [4, 199000],
    [5, 194900],
    [19, 194900],
    [20, 189900],
    [99, 189900],
  ])("charges %i boxes at %i each", (quantity, unit) => {
    expect(unitPriceFor(quantity)).toBe(unit)
    expect(subtotalFor(quantity)).toBe(unit * quantity)
  })

  it("never makes a larger order cheaper than a smaller one", () => {
    for (let q = 2; q <= MAX_ONLINE_QUANTITY; q++) {
      expect(subtotalFor(q)).toBeGreaterThan(subtotalFor(q - 1))
    }
  })

  it("keeps a quantity within what can be bought online", () => {
    expect(clampQuantity(0)).toBe(1)
    expect(clampQuantity(250)).toBe(99)
    expect(clampQuantity(Number.NaN)).toBe(1)
  })
})

describe("prix avec logo", () => {
  it.each([[4, 839600], [5, 995000], [13, 2587000], [19, 3781000], [20, 3798000]])("%i box", (quantity, subtotal) => {
    expect(subtotalFor(quantity, true)).toBe(subtotal)
  })

  it("le logo ne s'applique en ligne qu'à partir de 5 box", () => {
    expect(hasLogo(4, true)).toBe(false)
    expect(hasLogo(5, true)).toBe(true)
  })
})
