import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeDb, type Handler } from "@/test/fakeDb"

const { dbHolder } = vi.hoisted(() => ({ dbHolder: { client: {} as unknown } }))
vi.mock("@/services/supabase", () => ({ getSupabase: () => dbHolder.client }))
const sendEmails = vi.hoisted(() => vi.fn())
vi.mock("@/services/cajasMessageEmail", () => ({ sendCajasMessagesEmails: sendEmails }))

import { GET, POST } from "./route"

const TOKEN = "a".repeat(43)
const FUTURE = new Date(Date.now() + 86_400_000).toISOString()

const venta = {
  id: "v1",
  quantity: 2,
  buyer_name: "Ana Pérez",
  buyer_email: "ana@example.com",
  message_mensaje: "Feliz cumple",
  message_de: "Ana ♡",
  message_cajas: null,
  message_token_expires_at: FUTURE,
  message_token_used_at: null,
}

function setup(row: Record<string, unknown> | null = venta, overrides: Record<string, Handler> = {}) {
  const db = createFakeDb({
    "ventas.select": () => ({ data: row }),
    "ventas.update": () => ({ data: [{ id: "v1" }] }),
    ...overrides,
  })
  dbHolder.client = db.client
  return db
}

const ctx = (token = TOKEN) => ({ params: Promise.resolve({ token }) })
const get = (token?: string) => GET(new Request("http://localhost/api/mensajes/x"), ctx(token))
const post = (body: unknown, token?: string) =>
  POST(new Request("http://localhost/api/mensajes/x", { method: "POST", body: JSON.stringify(body) }), ctx(token))
const json = async (res: Response) => (await res.json()) as Record<string, unknown>

const cajas = [
  { para: "Luis", mensaje: "Para ti", de: "Ana ♡" },
  { para: "Marta", mensaje: "", de: "x" },
]

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}))
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe("/api/mensajes/[token]", () => {
  it("rejects a malformed token without querying", async () => {
    const db = setup()
    expect(await json(await get("short"))).toMatchObject({ ok: false, error: "INVALID_TOKEN" })
    expect(db.queries).toHaveLength(0)
  })

  it("rejects unknown, used and expired tokens", async () => {
    setup(null)
    expect(await json(await get())).toMatchObject({ error: "INVALID_TOKEN" })
    setup({ ...venta, message_token_used_at: new Date().toISOString() })
    expect(await json(await get())).toMatchObject({ error: "ALREADY_USED" })
    setup({ ...venta, message_token_expires_at: new Date(Date.now() - 1000).toISOString() })
    expect(await json(await get())).toMatchObject({ error: "EXPIRED" })
  })

  it("returns the box count and prefills the first box with the existing message", async () => {
    setup()
    expect(await json(await get())).toEqual({
      ok: true,
      quantity: 2,
      buyerName: "Ana Pérez",
      initial: { para: "", mensaje: "Feliz cumple", firma: "Ana", corazon: true },
    })
  })

  it("requires exactly one entry per box and a recipient for each", async () => {
    setup()
    expect(await json(await post({ cajas: [cajas[0]] }))).toMatchObject({ error: "INVALID_CAJAS" })
    expect(await json(await post({ cajas: [cajas[0], { ...cajas[1], para: " " }] }))).toMatchObject({ error: "MISSING_PARA" })
  })

  it("saves the boxes, burns the token atomically and sends the emails", async () => {
    const db = setup()
    expect(await json(await post({ cajas }))).toEqual({ ok: true })
    const update = db.last("ventas", "update")!
    const payload = update.payload as Record<string, unknown>
    expect(payload.message_cajas).toEqual([
      { para: "Luis", mensaje: "Para ti", de: "Ana ♡" },
      { para: "Marta", mensaje: "", de: "" },
    ])
    expect(payload.message_de).toBe("")
    expect(String(payload.message_mensaje)).toContain("Caja 2 · Para Marta")
    expect(update.filters).toContainEqual(["message_token", "eq", TOKEN])
    expect(update.filters).toContainEqual(["message_token_used_at", "is", null])
    expect(sendEmails).toHaveBeenCalledOnce()
  })

  it("refuses a second use when the atomic update touches no row", async () => {
    setup(venta, { "ventas.update": () => ({ data: [] }) })
    expect(await json(await post({ cajas }))).toMatchObject({ ok: false, error: "ALREADY_USED" })
    expect(sendEmails).not.toHaveBeenCalled()
  })
})
