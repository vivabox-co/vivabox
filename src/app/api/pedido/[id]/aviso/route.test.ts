import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { find, send, limits, contact } = vi.hoisted(() => ({ find: vi.fn(), send: vi.fn(), limits: vi.fn(), contact: vi.fn() }))

vi.mock("@/services/trackingVenta", () => ({ findTrackingVenta: find }))
vi.mock("@/services/email", () => ({ sendNotArrivedAlertEmail: send }))
vi.mock("@/services/supabase", () => ({
  getSupabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: contact }) }) }) }),
}))
vi.mock("@/utils/rateLimit", () => ({ checkRateLimits: limits, getClientIp: () => "1.2.3.4" }))

import { POST } from "./route"

const ID = "0a1b2c3d-1111-2222-3333-444455556666"
const venta = {
  id: ID, status: "completed", quantity: 1, buyer_name: "Ana Pérez", recipient_name: "Camila Ruiz",
  delivery_type: "physical", delivery_speed: "free_run", delivery_date: "2027-01-05", delivery_price: 0,
  delivery_ciudad: "Bogotá", delivery_detalles: null, paid_at: "2027-01-04T15:20:00Z",
  prepared_at: null, shipped_at: null, received_at: null, received_status: null, cancelled_at: null,
}
const post = () => POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: ID }) })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-06T14:00:00Z") })
  vi.spyOn(console, "error").mockImplementation(() => {})
  find.mockResolvedValue(venta)
  send.mockResolvedValue(true)
  limits.mockResolvedValue(true)
  contact.mockResolvedValue({ data: { buyer_phone: "300", recipient_contact: "310", delivery_direccion: "Cra 7" }, error: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe("POST /api/pedido/[id]/aviso", () => {
  it("avisa al equipo, sin devolver datos personales", async () => {
    const res = await post()
    expect(await res.json()).toEqual({ ok: true })
    expect(send.mock.calls[0][0]).toMatchObject({ reference: "VB-0A1B2C", buyerPhone: "300", address: "Cra 7", dueText: expect.stringContaining("de enero") })
  })

  it.each([
    ["la venta no existe", null, 404],
    ["es digital", { ...venta, delivery_type: "digital" }, 404],
    ["aún está a tiempo", { ...venta, delivery_date: "2027-01-06" }, 409],
    ["ya llegó", { ...venta, received_status: "received" }, 409],
  ])("no avisa si %s", async (_, row, status) => {
    find.mockResolvedValue(row)
    expect((await post()).status).toBe(status)
    expect(send).not.toHaveBeenCalled()
  })

  it("respeta el límite", async () => {
    limits.mockResolvedValue(false)
    expect((await post()).status).toBe(429)
    expect(send).not.toHaveBeenCalled()
  })

  it("dice la verdad si el correo no sale", async () => {
    send.mockResolvedValue(false)
    expect(await (await post()).json()).toEqual({ ok: false, error: "SERVER_ERROR" })
  })

  it("avisa aunque no se puedan leer los teléfonos", async () => {
    contact.mockResolvedValue({ data: null, error: { message: "x" } })
    expect((await post()).status).toBe(200)
    expect(send).toHaveBeenCalledTimes(1)
  })
})
