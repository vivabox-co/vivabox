import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createFakeDb, type Handler } from "@/test/fakeDb"
import { MESSAGE_MAX_LENGTH, PARA_MAX_LENGTH, SIGNATURE_MAX_LENGTH } from "@/features/checkout/personalMessage"

const { dbHolder } = vi.hoisted(() => ({ dbHolder: { client: {} as unknown } }))
vi.mock("@/services/supabase", () => ({ getSupabase: () => dbHolder.client }))

import { GET, POST } from "./route"

function save(payload: unknown) {
  return POST(new Request("http://localhost/api/checkout/message", { method: "POST", body: JSON.stringify(payload) }))
}

async function json(res: Response) {
  return (await res.json()) as Record<string, unknown>
}

function setup(overrides: Record<string, Handler> = {}) {
  const db = createFakeDb({
    "ventas.update": () => ({ data: [{ id: "v1" }] }),
    "ventas.select": () => ({ data: null }),
    ...overrides,
  })
  dbHolder.client = db.client
  return db
}

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}))
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe("/api/checkout/message", () => {
  it("requires a venta id", async () => {
    const db = setup()
    expect(await json(await save({ mensaje: "hola" }))).toMatchObject({ ok: false, error: "MISSING_VENTA_ID" })
    expect(db.queries).toHaveLength(0)
  })

  it("saves the message with its signature", async () => {
    const db = setup()
    expect(await json(await save({ ventaId: "v1", mensaje: "  Feliz cumple  ", de: " Camilo ♡ " }))).toEqual({ ok: true })
    expect(db.last("ventas", "update")!.payload).toEqual({ message_mensaje: "Feliz cumple", message_de: "Camilo ♡" })
  })

  it("only writes while the message is still empty, and only for paid or transfer-reported ventas", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: "hola", de: "x" })
    const filters = db.last("ventas", "update")!.filters
    expect(filters).toContainEqual(["message_mensaje", "is", null])
    const or = filters.find(([, op]) => op === "or")![2] as string
    expect(or).toContain("status.in.(paid,completed)")
    expect(or).toContain("payment_method.eq.transfer")
  })

  it("truncates the message and the signature to their maximum lengths", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: "a".repeat(MESSAGE_MAX_LENGTH + 100), de: "b".repeat(200) })
    const payload = db.last("ventas", "update")!.payload as { message_mensaje: string; message_de: string }
    expect(payload.message_mensaje).toHaveLength(MESSAGE_MAX_LENGTH)
    expect(payload.message_de).toHaveLength(SIGNATURE_MAX_LENGTH + 2)
  })

  it("writes an empty string for 'continue without message', which also locks it, and drops the signature", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: "   ", de: "Camilo" })
    expect(db.last("ventas", "update")!.payload).toEqual({ message_mensaje: "", message_de: "" })
  })

  it("ignores non-string input", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: { $ne: 1 }, de: 42 })
    expect(db.last("ventas", "update")!.payload).toEqual({ message_mensaje: "", message_de: "" })
  })

  it("saves who the gift is for when the buyer says so", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: "hola", de: "Ana", para: "  Camila  " })
    expect(db.last("ventas", "update")!.payload).toEqual({ message_mensaje: "hola", message_de: "Ana", message_para: "Camila" })
  })

  describe("when nothing was updated", () => {
    const none = { "ventas.update": () => ({ data: [] }) }

    it("says NOT_FOUND for an unknown venta", async () => {
      setup({ ...none, "ventas.select": () => ({ data: null }) })
      expect(await json(await save({ ventaId: "v1", mensaje: "x" }))).toMatchObject({ error: "NOT_FOUND" })
    })

    it("says ALREADY_SET when a message was saved before", async () => {
      setup({ ...none, "ventas.select": () => ({ data: { status: "paid", message_mensaje: "antes" } }) })
      expect(await json(await save({ ventaId: "v1", mensaje: "x" }))).toMatchObject({ error: "ALREADY_SET" })
    })

    it("says NOT_PAID when the venta has no confirmed or reported payment", async () => {
      setup({ ...none, "ventas.select": () => ({ data: { status: "reserved", message_mensaje: null } }) })
      expect(await json(await save({ ventaId: "v1", mensaje: "x" }))).toMatchObject({ error: "NOT_PAID" })
    })
  })

  it("answers SERVER_ERROR when saving fails", async () => {
    setup({ "ventas.update": () => ({ error: { message: "down" } }) })
    expect(await json(await save({ ventaId: "v1", mensaje: "x" }))).toMatchObject({ error: "SERVER_ERROR" })
  })

  it("keeps the single-message payload without the per-box column", async () => {
    const db = setup()
    await save({ ventaId: "v1", mensaje: "hola", de: "Ana" })
    expect(db.last("ventas", "update")!.payload).not.toHaveProperty("message_cajas")
  })

  describe("one message per box", () => {
    const fourBoxes = { "ventas.select": () => ({ data: { quantity: 4, status: "paid", message_mensaje: null } }) }
    const cajas = [
      { para: " Mamá ", mensaje: " ¡Feliz Navidad! ", de: " Camila ♡ " },
      { para: "Andrés y Laura", mensaje: "Para que se escapen", de: "Cami y Felipe" },
      { para: "Abuela Rosa", mensaje: "¡Feliz Navidad!", de: "Tu nieta Camila ♡" },
      { para: "Tío Jorge", mensaje: "   ", de: "Camila" },
    ]

    it("stores every box and a readable text of all of them, with no shared signature", async () => {
      const db = setup(fourBoxes)
      expect(await json(await save({ ventaId: "v1", cajas }))).toEqual({ ok: true })
      const payload = db.last("ventas", "update")!.payload as Record<string, unknown>
      expect(payload.message_cajas).toEqual([
        { para: "Mamá", mensaje: "¡Feliz Navidad!", de: "Camila ♡" },
        { para: "Andrés y Laura", mensaje: "Para que se escapen", de: "Cami y Felipe" },
        { para: "Abuela Rosa", mensaje: "¡Feliz Navidad!", de: "Tu nieta Camila ♡" },
        { para: "Tío Jorge", mensaje: "", de: "" },
      ])
      expect(payload.message_de).toBe("")
      expect(payload.message_mensaje).toBe(
        "Caja 1 · Para Mamá\n¡Feliz Navidad!\n— Camila ♡\n\n" +
          "Caja 2 · Para Andrés y Laura\nPara que se escapen\n— Cami y Felipe\n\n" +
          "Caja 3 · Para Abuela Rosa\n¡Feliz Navidad!\n— Tu nieta Camila ♡\n\n" +
          "Caja 4 · Para Tío Jorge\n(sin tarjeta)",
      )
    })

    it("keeps the write-once lock", async () => {
      const db = setup(fourBoxes)
      await save({ ventaId: "v1", cajas })
      expect(db.last("ventas", "update")!.filters).toContainEqual(["message_mensaje", "is", null])
    })

    it("requires a name for every box", async () => {
      const db = setup(fourBoxes)
      const missing = cajas.map((c, i) => (i === 2 ? { ...c, para: "  " } : c))
      expect(await json(await save({ ventaId: "v1", cajas: missing }))).toMatchObject({ error: "MISSING_PARA" })
      expect(db.last("ventas", "update")).toBeUndefined()
    })

    it("accepts missing names for a digital order", async () => {
      const db = setup({
        "ventas.select": () => ({ data: { quantity: 4, delivery_type: "digital" } }),
        "ventas.update": () => ({ data: [{ id: "v1" }] }),
      })
      const missing = cajas.map(c => ({ ...c, para: "" }))
      expect(await json(await save({ ventaId: "v1", cajas: missing }))).toMatchObject({ ok: true })
      expect(db.last("ventas", "update")).toBeDefined()
    })

    it("refuses a list that does not match the number of boxes in the order", async () => {
      const db = setup(fourBoxes)
      expect(await json(await save({ ventaId: "v1", cajas: cajas.slice(0, 3) }))).toMatchObject({ error: "INVALID_CAJAS" })
      expect(db.last("ventas", "update")).toBeUndefined()
    })

    it("refuses it for a single box, or when it is not a list", async () => {
      setup(fourBoxes)
      expect(await json(await save({ ventaId: "v1", cajas: [cajas[0]] }))).toMatchObject({ error: "INVALID_CAJAS" })
      expect(await json(await save({ ventaId: "v1", cajas: "x" }))).toMatchObject({ error: "INVALID_CAJAS" })
    })

    it("truncates names, messages and signatures to their maximum lengths", async () => {
      const db = setup({ "ventas.select": () => ({ data: { quantity: 2 } }) })
      const long = { para: "p".repeat(PARA_MAX_LENGTH + 10), mensaje: "m".repeat(MESSAGE_MAX_LENGTH + 10), de: "d".repeat(100) }
      await save({ ventaId: "v1", cajas: [long, long] })
      const [first] = (db.last("ventas", "update")!.payload as { message_cajas: Record<string, string>[] }).message_cajas
      expect(first.para).toHaveLength(PARA_MAX_LENGTH)
      expect(first.mensaje).toHaveLength(MESSAGE_MAX_LENGTH)
      expect(first.de).toHaveLength(SIGNATURE_MAX_LENGTH + 2)
    })

    it("says NOT_FOUND for an unknown venta", async () => {
      setup({ "ventas.select": () => ({ data: null }) })
      expect(await json(await save({ ventaId: "v1", cajas }))).toMatchObject({ error: "NOT_FOUND" })
    })
  })
})

describe("GET /api/checkout/message", () => {
  function info(query: string) {
    return GET(new Request(`http://localhost/api/checkout/message${query}`))
  }

  it("gives the number of boxes, and no message text", async () => {
    setup({ "ventas.select": () => ({ data: { quantity: 4 } }) })
    expect(await json(await info("?ventaId=v1"))).toEqual({ ok: true, quantity: 4, written: false })
  })

  it("requires a venta id and says NOT_FOUND for an unknown one", async () => {
    setup()
    expect(await json(await info(""))).toMatchObject({ error: "MISSING_VENTA_ID" })
    expect(await json(await info("?ventaId=nope"))).toMatchObject({ error: "NOT_FOUND" })
  })
})
