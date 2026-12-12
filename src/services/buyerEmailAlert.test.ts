import type { SupabaseClient } from "@supabase/supabase-js"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { send } = vi.hoisted(() => ({ send: vi.fn() }))

vi.mock("resend", () => ({ Resend: class { emails = { send } } }))

import { reportBuyerEmailFailure } from "./buyerEmailAlert"

const ID = "0a1b2c3d-1111-2222-3333-444455556666"

const db = (allowed: boolean) => ({ rpc: async () => ({ data: allowed, error: null }) }) as unknown as SupabaseClient

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test")
  vi.spyOn(console, "error").mockImplementation(() => {})
  send.mockResolvedValue({ error: null })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe("reportBuyerEmailFailure", () => {
  it("emails the team with the order reference and the reason", async () => {
    await reportBuyerEmailFailure(db(true), ID, "paid", "unauthorized")
    const mail = send.mock.calls[0][0]
    expect(mail.subject).toContain("VB-0A1B2C")
    expect(mail.html).toContain("Pago confirmado")
    expect(mail.html).toContain("INTERNAL_API_SECRET")
  })

  it("sends nothing once the rate limit is reached", async () => {
    await reportBuyerEmailFailure(db(false), ID, "paid", "send")
    expect(send).not.toHaveBeenCalled()
  })

  it("never throws", async () => {
    await expect(reportBuyerEmailFailure({} as SupabaseClient, ID, "paid", "send")).resolves.toBeUndefined()
  })
})
