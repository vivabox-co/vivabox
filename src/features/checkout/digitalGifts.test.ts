// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ensureDigitalGifts } from "./digitalGifts"

type Row = Record<string, unknown>

function fakeSupabase(venta: Row, codes: Row[] = [], regalos: Row[] = []) {
  const tables: Record<string, { rows: Row[]; key: string }> = {
    activation_codes: { rows: codes, key: "code_normalized" },
    regalos: { rows: regalos, key: "id" },
  }
  const client = {
    from: (name: string) => {
      if (name === "ventas") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: venta, error: null }) }) }) }
      }
      const table = tables[name]
      return {
        select: () => ({
          eq: async (column: string, value: unknown) => ({ data: table.rows.filter(r => r[column] === value), error: null }),
          in: async (column: string, values: unknown[]) => ({ data: table.rows.filter(r => values.includes(r[column])), error: null }),
        }),
        upsert: async (rows: Row[]) => {
          for (const row of rows) {
            if (!table.rows.some(r => r[table.key] === row[table.key])) table.rows.push(row)
          }
          return { error: null }
        },
      }
    },
  }
  return { client: client as unknown as SupabaseClient, codes, regalos }
}

const venta = {
  id: "11111111-1111-4111-8111-111111111111",
  status: "completed",
  delivery_type: "digital",
  quantity: 3,
  buyer_name: "Andrés Gómez",
  paid_at: "2026-12-17T15:00:00Z",
  message_para: null,
  message_cajas: null,
}

describe("ensureDigitalGifts", () => {
  beforeEach(() => {
    process.env.GIFT_LINK_SECRET = "test-secret"
  })

  it("creates one code and one link per box", async () => {
    const db = fakeSupabase(venta)
    const result = await ensureDigitalGifts(db.client, venta.id)

    expect(result).toMatchObject({ ok: true, digital: true, paid: true })
    expect(db.codes).toHaveLength(3)
    expect(db.regalos).toHaveLength(3)
    expect(new Set(db.codes.map(c => c.code_normalized)).size).toBe(3)
    for (const regalo of db.regalos) expect(regalo.id).toMatch(/^[a-hj-km-np-z2-9]{8}$/)
  })

  it("is idempotent", async () => {
    const db = fakeSupabase(venta)
    const first = await ensureDigitalGifts(db.client, venta.id)
    const second = await ensureDigitalGifts(db.client, venta.id)

    expect(second).toEqual(first)
    expect(db.codes).toHaveLength(3)
    expect(db.regalos).toHaveLength(3)
  })

  it("creates no duplicates when two callers run at the same time", async () => {
    const db = fakeSupabase(venta)
    await Promise.all([ensureDigitalGifts(db.client, venta.id), ensureDigitalGifts(db.client, venta.id)])

    expect(db.codes).toHaveLength(3)
    expect(db.regalos).toHaveLength(3)
  })

  it("reuses a code that already belongs to the sale", async () => {
    const db = fakeSupabase({ ...venta, quantity: 1 }, [{ venta_id: venta.id, code_normalized: "VIVAEXISTING" }])
    await ensureDigitalGifts(db.client, venta.id)

    expect(db.codes).toHaveLength(1)
    expect(db.regalos.map(r => r.code_normalized)).toEqual(["VIVAEXISTING"])
  })

  it.each(["reserved", "expired"])("creates nothing while the sale is %s", async (status) => {
    const db = fakeSupabase({ ...venta, status })
    expect(await ensureDigitalGifts(db.client, venta.id)).toMatchObject({ ok: true, paid: false, links: [] })
    expect(db.codes).toHaveLength(0)
    expect(db.regalos).toHaveLength(0)
  })

  it("creates nothing for a physical sale", async () => {
    const db = fakeSupabase({ ...venta, delivery_type: "physical" })
    expect(await ensureDigitalGifts(db.client, venta.id)).toMatchObject({ ok: true, digital: false, links: [] })
    expect(db.codes).toHaveLength(0)
  })

  it("never issues more links than boxes, even if another code is attached later", async () => {
    const db = fakeSupabase(venta)
    const first = await ensureDigitalGifts(db.client, venta.id)
    db.codes.push({ venta_id: venta.id, code_normalized: "VIVAEXTRA" })
    const second = await ensureDigitalGifts(db.client, venta.id)

    expect(second).toEqual(first)
    expect(db.regalos).toHaveLength(3)
  })

  it("names each link after its box message", async () => {
    const cajas = [{ para: "Camila" }, { para: "Andrés" }, { para: "Sofía" }]
    const db = fakeSupabase({ ...venta, message_cajas: cajas })
    const result = await ensureDigitalGifts(db.client, venta.id)

    expect(result.ok && result.links.map(l => l.para)).toEqual(["Camila", "Andrés", "Sofía"])
  })

  it("uses message_para for a single box", async () => {
    const db = fakeSupabase({ ...venta, quantity: 1, message_para: "Camila" })
    const result = await ensureDigitalGifts(db.client, venta.id)

    expect(result.ok && result.links.map(l => l.para)).toEqual(["Camila"])
  })
})
