import type { SupabaseClient } from "@supabase/supabase-js"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/services/buyerEmail", () => ({ sendBuyerEmail: vi.fn() }))
vi.mock("@/services/email", () => ({ sendSameDayAlertEmail: vi.fn(), sendExactDayAlertEmail: vi.fn() }))
vi.mock("@/features/checkout/completeVenta", () => ({ completeVenta: vi.fn() }))

vi.mock("@/features/checkout/digitalGifts", () => ({ ensureDigitalGifts: vi.fn() }))

import { finalizeVentaPayment } from "./finalizeVentaPayment"
import { ensureDigitalGifts } from "@/features/checkout/digitalGifts"
import { completeVenta } from "@/features/checkout/completeVenta"
import { sendSameDayAlertEmail } from "@/services/email"

// Only the "expected total" lookup matters here: a wrong amount must be refused
// before any update to the venta is attempted.
function fakeSupabase(lookup: { data: { total: number } | null; error?: unknown }) {
  const update = vi.fn()
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ error: null, ...lookup }) }) }),
      update,
    }),
  }
  return { client: client as unknown as SupabaseClient, update }
}

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}))
afterEach(() => vi.restoreAllMocks())

describe("finalizeVentaPayment — amount guard", () => {
  it("refuses a payment smaller than the venta total, without touching the venta", async () => {
    const { client, update } = fakeSupabase({ data: { total: 59900 } })
    const result = await finalizeVentaPayment(client, "v1", { amountInCents: 100, currency: "COP" })
    expect(result).toEqual({ ok: false, error: "AMOUNT_MISMATCH" })
    expect(update).not.toHaveBeenCalled()
  })

  it("refuses a payment in another currency", async () => {
    const { client, update } = fakeSupabase({ data: { total: 59900 } })
    const result = await finalizeVentaPayment(client, "v1", { amountInCents: 5990000, currency: "USD" })
    expect(result).toEqual({ ok: false, error: "AMOUNT_MISMATCH" })
    expect(update).not.toHaveBeenCalled()
  })

  it("reports NOT_FOUND for an unknown venta", async () => {
    const { client } = fakeSupabase({ data: null })
    const result = await finalizeVentaPayment(client, "nope", { amountInCents: 1, currency: "COP" })
    expect(result).toEqual({ ok: false, error: "NOT_FOUND" })
  })

  it("reports SERVER_ERROR when the lookup fails", async () => {
    const { client } = fakeSupabase({ data: null, error: new Error("db down") })
    const result = await finalizeVentaPayment(client, "v1", { amountInCents: 1, currency: "COP" })
    expect(result).toEqual({ ok: false, error: "SERVER_ERROR" })
  })
})

describe("finalizeVentaPayment — ruta gratis", () => {
  // Fake qui suit le parcours d'une venta physique payée : lecture du total,
  // passage à 'paid', puis écriture de la date de ruta.
  function paidFlow(venta: Record<string, unknown>) {
    const writes: Record<string, unknown>[] = []
    const client = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { total: 59900 }, error: null }) }) }),
        update: (values: Record<string, unknown>) => {
          writes.push(values)
          const chain = {
            eq: () => chain,
            in: () => chain,
            select: async () => ({ data: [{ ...venta }], error: null }),
            then: (resolve: (v: unknown) => void) => resolve({ error: null }),
          }
          return chain
        },
      }),
    }
    return { client: client as unknown as SupabaseClient, writes }
  }

  const base = {
    delivery_type: "physical",
    delivery_price: 0,
    delivery_ciudad: "Bogotá",
    paid_at: "2026-12-09T02:24:22Z", // martes 8 dic, 21:24 en Bogotá
    quantity: 4,
  }

  it("escribe la ruta del viernes 11 para un pago del martes en la noche", async () => {
    const { client, writes } = paidFlow({ ...base, delivery_speed: "free_run" })
    await finalizeVentaPayment(client, "v1", { amountInCents: 5990000, currency: "COP" })
    expect(writes).toContainEqual({ delivery_speed: "free_run", delivery_date: "2026-12-11" })
  })

  it("no pone un pedido de más de 10 cajas en la ruta, ni avisa que sale hoy", async () => {
    // Pagado un martes a las 9:00 en Bogotá: un pedido chico saldría hoy.
    const { client, writes } = paidFlow({ ...base, quantity: 11, delivery_speed: null, paid_at: "2026-12-08T14:00:00Z" })
    await finalizeVentaPayment(client, "v1", { amountInCents: 5990000, currency: "COP" })
    expect(writes.some((w) => "delivery_date" in w)).toBe(false)
    expect(sendSameDayAlertEmail).not.toHaveBeenCalled()
  })

  it("no escribe fecha de ruta para un envío pagado fuera de Bogotá", async () => {
    const { client, writes } = paidFlow({ ...base, delivery_speed: null, delivery_price: 15000, delivery_ciudad: "Chía" })
    await finalizeVentaPayment(client, "v1", { amountInCents: 5990000, currency: "COP" })
    expect(writes.some((w) => "delivery_date" in w)).toBe(false)
  })
})

describe("finalizeVentaPayment — digital", () => {
  function client() {
    return {
      from: (table: string) =>
        table === "activation_codes"
          ? { select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [{ code: "VIVA-AAAA2222" }] }) }) }) }) }
          : {
              select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { total: 597000 }, error: null }) }) }),
              update: () => {
                const chain = {
                  eq: () => chain,
                  in: () => chain,
                  select: async () => ({ data: [{ delivery_type: "digital", quantity: 3 }], error: null }),
                  then: (resolve: (v: unknown) => void) => resolve({ error: null }),
                }
                return chain
              },
            },
    } as unknown as SupabaseClient
  }

  beforeEach(() => {
    vi.mocked(ensureDigitalGifts).mockReset()
    vi.mocked(completeVenta).mockClear()
  })

  it("issues the gifts of a paid order of several boxes, then completes it", async () => {
    vi.mocked(ensureDigitalGifts).mockResolvedValue({ ok: true, digital: true, paid: true, quantity: 3, links: [] })
    const result = await finalizeVentaPayment(client(), "v1", { amountInCents: 59700000, currency: "COP" })
    expect(result).toEqual({ ok: true, activationCode: "VIVA-AAAA2222" })
    expect(ensureDigitalGifts).toHaveBeenCalledWith(expect.anything(), "v1")
    expect(completeVenta).toHaveBeenCalled()
  })

  it("does not complete the order when the gifts could not be issued", async () => {
    vi.mocked(ensureDigitalGifts).mockResolvedValue({ ok: false, error: "SERVER_ERROR" })
    const result = await finalizeVentaPayment(client(), "v1", { amountInCents: 59700000, currency: "COP" })
    expect(result).toEqual({ ok: false, error: "SERVER_ERROR" })
    expect(completeVenta).not.toHaveBeenCalled()
  })
})
