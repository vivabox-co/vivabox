import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { insert, checkRateLimits, validatePromoCode } = vi.hoisted(() => ({
  insert: vi.fn(),
  checkRateLimits: vi.fn(),
  validatePromoCode: vi.fn(),
}))

vi.mock("@/services/supabase", () => ({
  getSupabase: () => ({
    from: () => ({ insert: (row: unknown) => ({ select: () => ({ single: () => insert(row) }) }) }),
  }),
}))
vi.mock("@/utils/rateLimit", async (orig) => ({
  ...(await orig<typeof import("@/utils/rateLimit")>()),
  checkRateLimits,
}))
vi.mock("@/features/promotions/validatePromoCode", () => ({ validatePromoCode }))

import { POST } from "./route"
import { SAME_DAY_EXTRA_COP, SAME_DAY_TOTAL_COP } from "@/features/checkout/sameDay"

const PRICE = 199000 // data/boxes.ts — "vivabox"

const digital = {
  box: "vivabox",
  quantity: 1,
  buyer: { name: "Ana Pérez", email: "ana@example.com", phone: "3001234567" },
  delivery: { type: "digital" },
}

const physical = {
  ...digital,
  delivery: { type: "physical" },
  destination: "self",
  address: { address: "Cra 7 # 10-20", city: "Chía, Cundinamarca", addressExtra: "Apto 301" },
}

function start(body: unknown) {
  return POST(new Request("http://localhost/api/checkout/start", { method: "POST", body: JSON.stringify(body) }))
}

async function json(res: Response) {
  return (await res.json()) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  checkRateLimits.mockResolvedValue(true)
  validatePromoCode.mockResolvedValue({ valid: true })
  insert.mockResolvedValue({ data: { id: "venta-1" }, error: null })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe("/api/checkout/start — validation", () => {
  it.each([
    ["unknown box", { ...digital, box: "nope" }, "INVALID_BOX"],
    ["missing box", { ...digital, box: undefined }, "INVALID_BOX"],
    ["zero quantity", { ...digital, quantity: 0 }, "INVALID_QUANTITY"],
    ["too many boxes", { ...digital, quantity: 100 }, "INVALID_QUANTITY"],
    ["fractional quantity", { ...digital, quantity: 1.5 }, "INVALID_QUANTITY"],
    ["string quantity", { ...digital, quantity: "2" }, "INVALID_QUANTITY"],
    ["missing buyer name", { ...digital, buyer: { ...digital.buyer, name: " " } }, "MISSING_BUYER"],
    ["invalid email", { ...digital, buyer: { ...digital.buyer, email: "ana@" } }, "INVALID_EMAIL"],
    ["unknown delivery type", { ...digital, delivery: { type: "drone" } }, "INVALID_DELIVERY_TYPE"],
    ["physical without destination", { ...physical, destination: undefined }, "MISSING_DESTINATION"],
    ["physical without address", { ...physical, address: { city: "Bogotá" } }, "MISSING_ADDRESS"],
    ["a city outside the zone", { ...physical, address: { address: "x", city: "Cali" } }, "OUT_OF_ZONE"],
    ["a client zone that contradicts the city", { ...physical, address: { address: "x", city: "Medellín", zone: "cundinamarca" } }, "OUT_OF_ZONE"],
    ["an ambiguous city", { ...physical, address: { address: "x", city: "Mosquera" } }, "OUT_OF_ZONE"],
    ["an unknown city", { ...physical, address: { address: "x", city: "Xyzzy" } }, "OUT_OF_ZONE"],
    [
      "gift without recipient phone",
      { ...physical, destination: "recipient", recipient: { name: "Luis" } },
      "MISSING_RECIPIENT",
    ],
    ["self delivery without buyer phone", { ...physical, buyer: { ...digital.buyer, phone: "" } }, "MISSING_BUYER_PHONE"],
  ])("rejects %s", async (_label, body, error) => {
    const res = await json(await start(body))
    expect(res).toMatchObject({ ok: false, error })
    expect(insert).not.toHaveBeenCalled()
  })

  it("answers SERVER_ERROR (not a crash) on a non-JSON body", async () => {
    const res = await POST(new Request("http://localhost/x", { method: "POST", body: "nope" }))
    expect(await json(res)).toMatchObject({ ok: false, error: "SERVER_ERROR" })
  })

  it("refuses when the per-IP rate limit is exceeded, before inserting", async () => {
    checkRateLimits.mockResolvedValue(false)
    expect(await json(await start(digital))).toMatchObject({ ok: false, error: "TOO_MANY_ATTEMPTS" })
    expect(insert).not.toHaveBeenCalled()
  })
})

describe("/api/checkout/start — pricing is computed on the server", () => {
  it("charges the catalogue price times quantity, ignoring any price sent by the client", async () => {
    const res = await json(await start({ ...digital, quantity: 3, price: 1, total: 1, subtotal: 1 }))
    expect(res.ok).toBe(true)
    expect(res.pricing).toEqual({ subtotal: PRICE * 3, delivery: 0, total: PRICE * 3, discount: 0 })
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ box_slug: "vivabox", quantity: 3, subtotal: PRICE * 3, total: PRICE * 3 })
    )
  })

  it.each([
    ["suba", 0],
    ["Bogotá, Colombia", 0],
    ["chia", 14900],
    ["La Calera", 14900],
    ["Zipaquirá", 19900],
  ])("charges the zone price to %s for one box", async (city, delivery) => {
    const res = await json(await start({ ...physical, address: { ...physical.address, city } }))
    expect(res.pricing).toEqual({ subtotal: PRICE, delivery, total: PRICE + delivery, discount: 0 })
  })

  it.each([
    [2, 14900, PRICE * 2],
    [3, 14900, PRICE * 3],
    [4, 14900, PRICE * 4],
  ])("charges a single delivery per order: %i boxes", async (quantity, delivery, subtotal) => {
    const res = await json(await start({ ...physical, quantity }))
    expect(res.pricing).toEqual({ subtotal, delivery, total: subtotal + delivery, discount: 0 })
  })

  it("lets a promo code cover all the standard delivery of a multi-box order", async () => {
    const res = await json(await start({ ...physical, quantity: 3, promoCode: "VIVA10" }))
    expect(res).toMatchObject({ promoApplied: true, promoWarning: null })
    expect(res.pricing).toEqual({ subtotal: PRICE * 3, delivery: 0, total: PRICE * 3, discount: 14900 })
  })

  it("charges the same-day supplement once, whatever the number of deliveries", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-25T14:00:00Z")) // miércoles, 9:00 en Bogotá
    const res = await json(
      await start({ ...physical, quantity: 3, address: { ...physical.address, city: "Bogotá" }, delivery: { type: "physical", speed: "same_day" } })
    )
    expect(res.pricing.delivery).toBe(9900 + SAME_DAY_EXTRA_COP)
  })

  it.each(["chia", "Zipaquirá"])("asks to get in touch for 5 boxes or more to %s", async (city) => {
    const res = await json(await start({ ...physical, quantity: 5, address: { ...physical.address, city } }))
    expect(res).toMatchObject({ ok: false, error: "DELIVERY_QUOTE_REQUIRED" })
    expect(insert).not.toHaveBeenCalled()
  })

  it.each([
    [5, 194900],
    [20, 189900],
    [99, 189900],
  ])("delivers %i boxes for free in Bogotá, at %i each", async (quantity, unit) => {
    const res = await json(await start({ ...physical, quantity, address: { ...physical.address, city: "Bogotá" } }))
    expect(res.pricing).toEqual({ subtotal: unit * quantity, delivery: 0, total: unit * quantity, discount: 0 })
  })

  it("leaves an order above 10 boxes out of the Tuesday/Friday route", async () => {
    const order = { ...physical, address: { ...physical.address, city: "Bogotá" } }
    await start({ ...order, quantity: 11 })
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ delivery_speed: null, delivery_price: 0 }))
    await start({ ...order, quantity: 10 })
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ delivery_speed: "free_run" }))
  })

  it.each([
    ["another date", { type: "physical", speed: "exact_day", date: "2026-11-28" }, "EXACT_DAY_UNAVAILABLE"],
    ["today", { type: "physical", speed: "same_day" }, "SAME_DAY_UNAVAILABLE"],
  ])("accepts %s for 10 boxes and refuses it for 11", async (_label, delivery, error) => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-25T14:00:00Z")) // miércoles, 9:00 en Bogotá
    const order = { ...physical, address: { ...physical.address, city: "Bogotá" }, delivery }
    expect(await json(await start({ ...order, quantity: 10 }))).toMatchObject({ ok: true })
    expect(await json(await start({ ...order, quantity: 11 }))).toMatchObject({ ok: false, error })
  })

  it("charges $19.900 for a Cundinamarca town outside both rings", async () => {
    const res = await json(await start({ ...physical, address: { ...physical.address, city: "Tibirita" } }))
    expect(res).toMatchObject({ ok: true, pricing: { subtotal: PRICE, delivery: 19900, total: 218900 } })
  })

  it("returns the venta id for the payment step", async () => {
    expect(await json(await start(digital))).toMatchObject({ ok: true, ventaId: "venta-1", promoApplied: false })
  })

  it("stores the address for physical deliveries and blanks it for digital ones", async () => {
    await start(physical)
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ delivery_ciudad: "Chía, Cundinamarca", delivery_direccion: "Cra 7 # 10-20", recipient_name: "Ana Pérez" })
    )
    await start({ ...digital, address: { address: "x", city: "y" } })
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ delivery_ciudad: "", delivery_direccion: "", recipient_contact: "" })
    )
  })

  it("uses the recipient's data when the box is a gift", async () => {
    await start({ ...physical, destination: "recipient", recipient: { name: "Luis", phone: "3109999999" } })
    expect(insert).toHaveBeenLastCalledWith(
      expect.objectContaining({ recipient_name: "Luis", recipient_contact: "3109999999" })
    )
  })

  it("keeps the buyer's optional WhatsApp apart from the recipient's", async () => {
    const gift = { ...physical, destination: "recipient", recipient: { name: "Luis", phone: "3109999999" } }
    await start(gift)
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ buyer_phone: "3001234567", recipient_contact: "3109999999" }))
    expect(await json(await start({ ...gift, buyer: { ...digital.buyer, phone: "" } }))).toMatchObject({ ok: true })
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ buyer_phone: "", recipient_contact: "3109999999" }))
  })

  it("stores the buyer's WhatsApp of a digital order, and accepts none", async () => {
    await start(digital)
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ buyer_phone: "3001234567" }))
    expect(await json(await start({ ...digital, buyer: { ...digital.buyer, phone: "" } }))).toMatchObject({ ok: true })
    expect(insert).toHaveBeenLastCalledWith(expect.objectContaining({ buyer_phone: "" }))
  })

  it("truncates absurdly long free-text fields", async () => {
    await start({ ...digital, buyer: { ...digital.buyer, name: "a".repeat(500) } })
    const row = insert.mock.calls[0][0] as { buyer_name: string }
    expect(row.buyer_name).toHaveLength(100)
  })

  it("answers SERVER_ERROR when the insert fails", async () => {
    insert.mockResolvedValue({ data: null, error: { message: "db down" } })
    expect(await json(await start(digital))).toMatchObject({ ok: false, error: "SERVER_ERROR" })
  })
})

describe("/api/checkout/start — promo codes", () => {
  it("applies a valid code and records it in upper case", async () => {
    const res = await json(await start({ ...digital, promoCode: " viva10 " }))
    expect(res).toMatchObject({ ok: true, promoApplied: true, promoWarning: null })
    expect(validatePromoCode).toHaveBeenCalledWith(expect.anything(), "VIVA10", "ana@example.com")
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ promo_code_input: "VIVA10" }))
  })

  it("never blocks the purchase on an invalid code: full price plus a warning", async () => {
    validatePromoCode.mockResolvedValue({ valid: false, error: "EXPIRED" })
    const res = await json(await start({ ...digital, promoCode: "OLD" }))
    expect(res).toMatchObject({ ok: true, promoApplied: false, promoWarning: "EXPIRED" })
    expect(res.pricing.total).toBe(PRICE)
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ promo_code_input: null }))
  })

  it("keeps the full price and warns when promo attempts are rate limited", async () => {
    checkRateLimits.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const res = await json(await start({ ...digital, promoCode: "GUESS" }))
    expect(res).toMatchObject({ ok: true, promoApplied: false, promoWarning: "TOO_MANY_ATTEMPTS" })
    expect(validatePromoCode).not.toHaveBeenCalled()
  })

  describe("test price code", () => {
    beforeEach(() => {
      vi.stubEnv("CHECKOUT_TEST_CODE", "PRUEBA9")
      vi.stubEnv("CHECKOUT_TEST_TOTAL", "")
    })

    it("charges the symbolic amount for a single box and marks the venta", async () => {
      const res = await json(await start({ ...digital, promoCode: "prueba9" }))
      expect(res.pricing).toMatchObject({ subtotal: 1000, delivery: 0, total: 1000 })
      expect(res.pricing.discount).toBe(PRICE - 1000)
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ promo_code_input: "PRUEBA", total: 1000 }))
      expect(validatePromoCode).not.toHaveBeenCalled()
    })

    it("does not apply to several boxes: full price and INVALID_CODE", async () => {
      const res = await json(await start({ ...digital, quantity: 2, promoCode: "PRUEBA9" }))
      expect(res.pricing.total).toBe(PRICE * 2)
      expect(res.promoWarning).toBe("INVALID_CODE")
    })

    it("is not recognised once the env var is removed", async () => {
      vi.stubEnv("CHECKOUT_TEST_CODE", "")
      validatePromoCode.mockResolvedValue({ valid: false, error: "INVALID_CODE" })
      const res = await json(await start({ ...digital, promoCode: "PRUEBA9" }))
      expect(res.pricing.total).toBe(PRICE)
    })
  })
})

describe("/api/checkout/start — ruta gratis", () => {
  const bogota = { ...physical, address: { ...physical.address, city: "Bogotá D.C." }, delivery: { type: "physical" } }

  it("records the free run as the chosen option in Bogotá", async () => {
    const res = await json(await start(bogota))
    expect(res.pricing).toMatchObject({ delivery: 0 })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_speed: "free_run", delivery_ciudad: "Bogotá" }))
  })

  it("records no option for a paid standard delivery outside Bogotá", async () => {
    await json(await start(physical))
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_speed: null }))
  })
})

describe("/api/checkout/start — same-day delivery", () => {
  // 2026-11-26 is a Thursday. Bogotá is UTC-5, so 15:00Z = 10:00 and 16:00Z = 11:00.
  const bogotaMorning = new Date("2026-11-26T15:00:00Z")
  const sameDay = { ...physical, address: { ...physical.address, city: "Bogotá D.C." }, delivery: { type: "physical", speed: "same_day" } }

  it("charges $16.800 of delivery when ordered in Bogotá before the cutoff", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(bogotaMorning)
    const res = await json(await start(sameDay))
    expect(res.pricing).toMatchObject({ delivery: SAME_DAY_TOTAL_COP, total: PRICE + SAME_DAY_TOTAL_COP })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_speed: "same_day", delivery_ciudad: "Bogotá" }))
  })

  it("charges only the difference when a promo waives the standard delivery", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(bogotaMorning)
    const res = await json(await start({ ...sameDay, promoCode: "VIVA10" }))
    expect(res.pricing).toMatchObject({ delivery: SAME_DAY_EXTRA_COP, discount: 9900 })
  })

  it("records a code on a free Bogotá order, with nothing to discount", async () => {
    const res = await json(await start({ ...sameDay, delivery: { type: "physical" }, promoCode: "VIVA10" }))
    expect(res.pricing).toMatchObject({ delivery: 0, discount: 0 })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ promo_code_input: "VIVA10" }))
  })

  it("is refused after the 11 a.m. cutoff", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-26T16:00:00Z"))
    expect(await json(await start(sameDay))).toMatchObject({ ok: false, error: "SAME_DAY_UNAVAILABLE" })
    expect(insert).not.toHaveBeenCalled()
  })

  it("is refused outside Bogotá and for digital boxes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(bogotaMorning)
    const chia = { ...sameDay, address: { ...sameDay.address, city: "Chía" } }
    expect(await json(await start(chia))).toMatchObject({ error: "SAME_DAY_UNAVAILABLE" })
    expect(await json(await start({ ...digital, delivery: { type: "digital", speed: "same_day" } }))).toMatchObject({
      error: "SAME_DAY_UNAVAILABLE",
    })
  })
})

describe("/api/checkout/start — exact-day delivery", () => {
  const exact = (date: unknown, quantity = 1) => ({ ...physical, quantity, delivery: { type: "physical", speed: "exact_day", date } })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-26T15:00:00Z")) // Thursday
  })

  it("adds the supplement to the zone price and stores the date", async () => {
    const res = await json(await start(exact("2026-11-28")))
    expect(res.pricing).toMatchObject({ delivery: 14900 + 5900 })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_speed: "exact_day", delivery_date: "2026-11-28" }))
  })

  it("charges the supplement once on a multi-box order", async () => {
    const res = await json(await start(exact("2026-11-28", 3)))
    expect(res.pricing).toMatchObject({ delivery: 14900 + 5900 })
  })

  it.each([["today", "2026-11-26"], ["a Sunday", "2026-11-29"], ["too far", "2027-03-15"], ["missing", undefined]])(
    "refuses a date that is %s",
    async (_label, date) => {
      expect(await json(await start(exact(date)))).toMatchObject({ error: "EXACT_DAY_UNAVAILABLE" })
      expect(insert).not.toHaveBeenCalled()
    }
  )

  it("still offers tomorrow after the 11 a.m. cutoff", async () => {
    vi.setSystemTime(new Date("2026-11-26T16:00:00Z"))
    expect(await json(await start(exact("2026-11-27")))).toMatchObject({ ok: true })
  })

  it("does not send the date column for other orders", async () => {
    await start(physical)
    expect(insert.mock.calls[0][0]).not.toHaveProperty("delivery_date")
  })
})

describe("/api/checkout/start — logo de l'entreprise", () => {
  const order = { ...physical, quantity: 13, logo: true, address: { ...physical.address, city: "Bogotá" } }

  it("charges the logo price, free delivery, and marks the order for the team", async () => {
    await start(order)
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 13,
        subtotal: 2587000,
        delivery_price: 0,
        total: 2587000,
        delivery_speed: null,
        delivery_detalles: "[CON LOGO] Apto 301",
      })
    )
  })

  it("keeps an order of 5 to 10 boxes with logo out of the free route", async () => {
    await start({ ...order, quantity: 6 })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_speed: null, subtotal: 1194000 }))
  })

  it("strips a mark typed by a buyer who has no logo", async () => {
    await start({ ...order, logo: false, address: { ...order.address, addressExtra: "[CON LOGO] Torre 2" } })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_detalles: "Torre 2", subtotal: 2533700 }))
  })

  it.each([
    ["logo under 5 boxes", { ...order, quantity: 4 }, "INVALID_QUANTITY"],
    ["same day with logo", { ...order, quantity: 6, delivery: { type: "physical", speed: "same_day" } }, "SAME_DAY_UNAVAILABLE"],
  ])("rejects %s", async (_label, body, error) => {
    expect(await json(await start(body))).toMatchObject({ ok: false, error })
    expect(insert).not.toHaveBeenCalled()
  })
})
