// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import { PDFDocument } from "pdf-lib"

const { ensure } = vi.hoisted(() => ({ ensure: vi.fn() }))
vi.mock("@/features/checkout/digitalGifts", () => ({ ensureDigitalGifts: ensure }))

import { getHojasRegalo } from "./hojasRegalo"
import { displayCode, renderRegaloPdf, type HojaRegalo } from "./regaloPdf"

const links = [
  { url: "https://app.vivabox.com.co/r/aaaa2222", para: "Camila" },
  { url: "https://app.vivabox.com.co/r/bbbb3333", para: "" },
]
const regalos = [
  { id: "bbbb3333", code_normalized: "VIVABBBBBBBB" },
  { id: "aaaa2222", code_normalized: "VIVAAAAAAAAA" },
]
const codes = regalos.map(({ code_normalized }) => ({ code_normalized, expires_at: "2027-06-22T03:00:00Z" }))

function db(venta: Record<string, unknown>) {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "ventas"
            ? { maybeSingle: async () => ({ data: { buyer_name: "Ana Pérez", ...venta }, error: null }) }
            : Promise.resolve({ data: codes, error: null }),
        in: async () => ({ data: regalos, error: null }),
      }),
    }),
  } as unknown as SupabaseClient
}

const hoja: HojaRegalo = {
  para: "Camila", mensaje: "Feliz cumpleaños", de: "Andrés ♡",
  code: "VIVAAAAAAAAA", url: links[0].url, expiresAt: "2027-06-22T03:00:00Z",
}

beforeEach(() => ensure.mockResolvedValue({ ok: true, digital: true, paid: true, quantity: 2, links }))

describe("getHojasRegalo", () => {
  it("gives each link its own code, message and signature", async () => {
    const hojas = await getHojasRegalo(
      db({ message_cajas: [{ para: "Camila", mensaje: "Para ti", de: "Ana ♡" }, { para: "", mensaje: "", de: "" }], message_mensaje: "resumen" }),
      "v",
    )
    expect(hojas).toMatchObject([
      { para: "Camila", mensaje: "Para ti", de: "Ana ♡", code: "VIVAAAAAAAAA", url: links[0].url },
      { para: "", mensaje: "", de: "Ana Pérez", code: "VIVABBBBBBBB", url: links[1].url },
    ])
  })

  it("repeats a common message on every sheet", async () => {
    const hojas = await getHojasRegalo(db({ message_cajas: null, message_mensaje: "Hola", message_de: "Ana" }), "v")
    expect(hojas?.map(h => [h.mensaje, h.de])).toEqual([["Hola", "Ana"], ["Hola", "Ana"]])
  })

  it("returns nothing for a sale that is unpaid, physical or missing", async () => {
    ensure.mockResolvedValue({ ok: true, digital: true, paid: false, quantity: 1, links: [] })
    expect(await getHojasRegalo(db({}), "v")).toBeNull()
    ensure.mockResolvedValue({ ok: false, error: "NOT_FOUND" })
    expect(await getHojasRegalo(db({}), "v")).toBeNull()
  })
})

describe("renderRegaloPdf", () => {
  it("writes the code in groups of four", () => {
    expect(displayCode("VIVAXBSND5V9")).toBe("VIVA-XBSN-D5V9")
  })

  it.each([
    ["with a message", hoja],
    ["without a message", { ...hoja, mensaje: "", de: "Ana" }],
    ["without a name", { ...hoja, para: "", mensaje: "" }],
    ["with emojis and unknown characters", { ...hoja, mensaje: "Te quiero 😊❤️👨‍👩‍👧 漢字", para: "Cami 🎁" }],
    ["with many line breaks", { ...hoja, mensaje: "a\n".repeat(100) }],
    ["with one endless word", { ...hoja, mensaje: "a".repeat(200), para: "M".repeat(40) }],
  ])("makes one letter page %s", async (_, data) => {
    const pdf = await PDFDocument.load(await renderRegaloPdf([data]))
    expect(pdf.getPageCount()).toBe(1)
    expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 792 })
  })

  it("makes one page per gift", async () => {
    expect((await PDFDocument.load(await renderRegaloPdf([hoja, hoja, hoja]))).getPageCount()).toBe(3)
  })
})
