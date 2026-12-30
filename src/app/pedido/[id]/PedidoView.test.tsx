// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/checkout/components/CheckoutBox3D", () => ({ default: () => null }))

import { trackingView, type TrackingVenta } from "@/features/order-tracking/orderTracking"
import PedidoView from "./PedidoView"

const ID = "0a1b2c3d-1111-2222-3333-444455556666"
const venta: TrackingVenta = {
  id: ID, status: "completed", quantity: 1, buyer_name: "Ana Pérez", recipient_name: "Camila Ruiz",
  delivery_type: "physical", delivery_speed: "free_run", delivery_date: "2027-01-05", delivery_price: 0,
  delivery_ciudad: "Bogotá", delivery_detalles: null, paid_at: "2027-01-04T15:20:00Z",
  prepared_at: null, shipped_at: null, received_at: null, received_status: null, cancelled_at: null,
}
const fetchMock = vi.fn()

function open(now: string, over: Partial<TrackingVenta> = {}) {
  const row = { ...venta, ...over }
  const at = new Date(now)
  return render(<PedidoView ventaId={ID} reference="VB-0A1B2C" view={trackingView(row, at)} reportedView={trackingView(row, at, true)} />)
}
const LATE = "2027-01-06T14:00:00Z"
const reportButton = () => screen.queryByRole("button", { name: "Todavía no ha llegado" })

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset().mockResolvedValue({ json: async () => ({ ok: true }) })
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("scrollTo", vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("página del pedido", () => {
  it("a tiempo: WhatsApp con la referencia, sin botón de aviso", () => {
    open("2027-01-04T17:00:00Z")
    const wa = screen.getByRole("link", { name: "Escribir por WhatsApp" }).getAttribute("href")!
    expect(decodeURIComponent(wa)).toContain("VB-0A1B2C")
    expect(reportButton()).toBeNull()
  })

  it("avisa, y al volver sigue en revisión", async () => {
    open(LATE)
    fireEvent.click(reportButton()!)
    expect(await screen.findByRole("heading", { name: "Estamos revisando la entrega" })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(`/api/pedido/${ID}/aviso`, { method: "POST" })
    cleanup()
    open(LATE)
    expect(await screen.findByText("En revisión")).toBeTruthy()
    expect(reportButton()).toBeNull()
  })

  it("un aviso anterior no esconde que ya llegó", () => {
    localStorage.setItem(`vivabox-aviso-${ID}`, String(Date.now()))
    open(LATE, { received_status: "received", received_at: LATE })
    expect(screen.getByRole("heading", { name: /ya llegó/ })).toBeTruthy()
    expect(screen.getByRole("link", { name: "Dejar mi reseña en Google" })).toBeTruthy()
  })

  it("si el aviso no sale, lo dice y deja intentar de nuevo", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error: "SERVER_ERROR" }) })
    open(LATE)
    fireEvent.click(reportButton()!)
    expect(await screen.findByText(/No pudimos enviar tu aviso/)).toBeTruthy()
    expect(reportButton()).toBeTruthy()
  })
})
