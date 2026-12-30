// El servidor con las zonas lejanas abiertas (precios de prueba). Con las zonas
// cerradas, que es el estado por defecto, ver route.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest"

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }))

vi.mock("@/features/checkout/farDelivery", () => ({
  FAR_DELIVERY_PRICE_COP: { cundinamarca: 11111, nacional: 22222 },
}))
vi.mock("@/services/supabase", () => ({
  getSupabase: () => ({
    from: () => ({ insert: (row: unknown) => ({ select: () => ({ single: () => insert(row) }) }) }),
  }),
}))
vi.mock("@/utils/rateLimit", async (orig) => ({
  ...(await orig<typeof import("@/utils/rateLimit")>()),
  checkRateLimits: async () => true,
}))

import { exactDayOptions } from "@/features/checkout/exactDay"
import { POST } from "./route"

async function start(city: string, extra: Record<string, unknown> = {}) {
  const body = {
    box: "vivabox",
    quantity: 1,
    buyer: { name: "Ana Pérez", email: "ana@example.com", phone: "3001234567" },
    delivery: { type: "physical" },
    destination: "self",
    address: { address: "Vereda La Balsa, finca El Roble", city },
    ...extra,
  }
  const res = await POST(new Request("http://localhost/api/checkout/start", { method: "POST", body: JSON.stringify(body) }))
  return res.json()
}

beforeEach(() => {
  insert.mockReset()
  insert.mockResolvedValue({ data: { id: "venta-1" }, error: null })
})

describe("/api/checkout/start — zonas lejanas abiertas", () => {
  it.each([
    ["Tibirita", "Tibirita, Cundinamarca", 11111],
    ["Tibi Rita", "Tibirita, Cundinamarca", 11111],
    ["Medellín", "Medellín, Antioquia", 22222],
    ["Chía", "Chía, Cundinamarca", 14900],
  ])("%s se cobra según su zona", async (city, label, price) => {
    expect(await start(city)).toMatchObject({ ok: true, pricing: { delivery: price, total: 199000 + price } })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ delivery_ciudad: label, delivery_price: price, delivery_speed: null }))
  })

  it("no acepta fecha exacta ni « hoy mismo » en una zona lejana", async () => {
    const date = exactDayOptions()[5]
    expect(await start("Tibirita", { delivery: { type: "physical", speed: "exact_day", date } })).toMatchObject({ error: "EXACT_DAY_UNAVAILABLE" })
    expect(await start("Medellín", { delivery: { type: "physical", speed: "same_day" } })).toMatchObject({ error: "SAME_DAY_UNAVAILABLE" })
    expect(insert).not.toHaveBeenCalled()
  })

  it("sigue coordinando por WhatsApp desde 5 cajas", async () => {
    expect(await start("Tibirita", { quantity: 5 })).toMatchObject({ error: "DELIVERY_QUOTE_REQUIRED" })
  })

  it("sigue rechazando una ciudad ambigua o desconocida", async () => {
    expect(await start("Mosquera")).toMatchObject({ error: "OUT_OF_ZONE" })
    expect(await start("Xyzzy")).toMatchObject({ error: "OUT_OF_ZONE" })
  })
})
