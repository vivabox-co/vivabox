import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const ID = "570adaf3-7134-45f5-8734-d9b13af88e4f"
const { db, fetchTx } = vi.hoisted(() => ({
  db: { row: null as unknown, rpc: vi.fn() },
  fetchTx: vi.fn(),
}))

vi.mock("@/services/supabase", () => ({
  getSupabase: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row, error: null }) }) }) }),
    rpc: db.rpc,
  }),
}))
vi.mock("@/services/wompi", async (original) => ({ ...(await original<typeof import("@/services/wompi")>()), fetchWompiTransaction: fetchTx }))

import { POST } from "./route"

const call = async (body: unknown) =>
  (await POST(new Request("http://localhost/api/checkout/surplus", { method: "POST", body: JSON.stringify(body) }))).json()

const tx = { id: "tx-12345", reference: `booking-surplus-${ID}`, status: "APPROVED", amount_in_cents: 17500000, currency: "COP" }

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_WOMPI_PUBLIC_KEY", "pub_prod_abc")
  vi.stubEnv("WOMPI_INTEGRITY_SECRET", "s")
  vi.spyOn(console, "error").mockImplementation(() => {})
  db.row = { id: ID, amount: 175000, status: "pending" }
  db.rpc.mockResolvedValue({ data: "ok", error: null })
  fetchTx.mockResolvedValue(tx)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  db.rpc.mockReset()
  fetchTx.mockReset()
})

describe("surplus payment", () => {
  it("signs the amount stored in the database, whatever the caller sends", async () => {
    const res = await call({ action: "start", requestId: ID, amount: 1 })
    expect(res.wompi).toMatchObject({ amountInCents: 17500000, currency: "COP", reference: `booking-surplus-${ID}` })
    expect(res.wompi.signature).toMatch(/^[0-9a-f]{64}$/)
  })
  it("refuses a request that is no longer payable", async () => {
    for (const status of ["reported", "paid", "cancelled"]) {
      db.row = { id: ID, amount: 175000, status }
      expect(await call({ action: "start", requestId: ID })).toEqual({ ok: false, error: "NOT_PENDING" })
    }
  })
  it("refuses everything with a test key", async () => {
    vi.stubEnv("NEXT_PUBLIC_WOMPI_PUBLIC_KEY", "pub_test_abc")
    expect(await call({ action: "start", requestId: ID })).toEqual({ ok: false, error: "PAYMENTS_UNAVAILABLE" })
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toEqual({ ok: false, error: "PAYMENTS_UNAVAILABLE" })
  })
  it("finalizes an approved transaction with the amount Wompi reports", async () => {
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toEqual({ ok: true, status: "approved" })
    expect(db.rpc).toHaveBeenCalledWith("extra_payment_settle", { p_id: ID, p_method: "wompi", p_amount: 175000, p_transaction: "tx-12345" })
  })
  it("never finalizes a sale's transaction, nor a declined or pending one", async () => {
    fetchTx.mockResolvedValue({ ...tx, reference: ID })
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toMatchObject({ ok: false })
    fetchTx.mockResolvedValue({ ...tx, status: "DECLINED" })
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toEqual({ ok: true, status: "declined" })
    fetchTx.mockResolvedValue({ ...tx, status: "PENDING" })
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toEqual({ ok: true, status: "pending" })
    expect(db.rpc).not.toHaveBeenCalled()
  })
  it("reports a refused amount", async () => {
    db.rpc.mockResolvedValue({ data: "amount_mismatch", error: null })
    expect(await call({ action: "verify", transactionId: "tx-12345" })).toEqual({ ok: false, error: "AMOUNT_MISMATCH" })
  })
})
