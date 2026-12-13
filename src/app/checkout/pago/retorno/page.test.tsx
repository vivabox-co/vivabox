// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"

const { replace, search } = vi.hoisted(() => ({ replace: vi.fn(), search: { value: "" } }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock("../../CheckoutProgress", () => ({ default: () => <div /> }))
vi.mock("@/components/ui/VivaboxLoader", () => ({ default: () => <div data-testid="loader" /> }))

import RetornoPage from "./page"

const VENTA = "0a1b2c3d-1111-2222-3333-444455556666"
const fetchMock = vi.fn()

const verifyAnswers = (body: unknown) => fetchMock.mockResolvedValue({ json: async () => body })
const savedOrder = (overrides: Record<string, unknown> = {}) =>
  useCheckoutStore.setState({
    hasHydrated: true,
    box: { slug: "vivabox", name: "Vivabox", price: 199000 },
    ventaId: VENTA,
    ...overrides,
  })

const href = (name: RegExp | string) => screen.getByRole("link", { name }).getAttribute("href")!

beforeEach(() => {
  localStorage.clear()
  useCheckoutStore.getState().reset()
  search.value = `ventaId=${VENTA}&id=tx-9`
  replace.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("return page — payment declined", () => {
  beforeEach(() => verifyAnswers({ ok: true, status: "declined" }))

  it("offers QR first, then another method, and WhatsApp help quoting the order", async () => {
    savedOrder()
    render(<RetornoPage />)
    expect(await screen.findByRole("heading", { name: "Tu pago fue rechazado" })).toBeTruthy()
    expect(href("Pagar por QR o Bre-B")).toBe("/checkout/vivabox/pago?qr=1")
    expect(href("Intentar con otro medio")).toBe("/checkout/vivabox/pago")
    expect(decodeURIComponent(href(/Necesitas ayuda/))).toContain("pedido 0A1B2C")
  })

  it.each([
    ["nothing was saved on this device", () => {}],
    ["the saved order is another one", () => savedOrder({ ventaId: "99999999-1111-2222-3333-444455556666" })],
  ])("offers the boxes instead of a payment when %s", async (_label, arrange) => {
    arrange()
    render(<RetornoPage />)
    expect(await screen.findByRole("heading", { name: "Tu pago fue rechazado" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: "Pagar por QR o Bre-B" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Intentar con otro medio" })).toBeNull()
    expect(href("Volver a las Vivabox")).toBe("/cajas")
    expect(decodeURIComponent(href(/Necesitas ayuda/))).toContain("pedido 0A1B2C")
  })
})

describe("return page — verification error", () => {
  it("keeps the generic screen with its single retry link", async () => {
    verifyAnswers({ ok: false, error: "SERVER_ERROR" })
    savedOrder()
    render(<RetornoPage />)
    expect(await screen.findByText("Algo salió mal al confirmar tu pago.")).toBeTruthy()
    expect(href("Volver a intentar")).toBe("/checkout/vivabox/pago")
    expect(screen.queryByText("Tu pago fue rechazado")).toBeNull()
  })
})
