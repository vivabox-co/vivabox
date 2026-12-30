// @vitest-environment jsdom
// El checkout con las zonas lejanas abiertas (precios de prueba). Con las zonas
// cerradas, que es el estado por defecto, ver CheckoutStep.test.tsx.
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.setConfig({ testTimeout: 20_000 })

vi.mock("@/features/checkout/farDelivery", () => ({
  FAR_DELIVERY_PRICE_COP: { cundinamarca: 11111, nacional: 22222 },
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/components/Box3DViewer", () => ({ default: () => null }))
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { src: string; alt?: string }) => <img alt={props.alt ?? ""} src={props.src} />,
}))

import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import CheckoutStep from "./CheckoutStep"

const box = { slug: "vivabox", name: "Vivabox", price: 199000, image: "/box.webp" }

beforeEach(() => {
  act(() => useCheckoutStore.getState().reset())
})
afterEach(() => cleanup())

async function openWithCity(city: string) {
  const u = userEvent.setup()
  render(<CheckoutStep box={box} />)
  await u.click(screen.getByLabelText("En mi dirección"))
  const input = screen.getByRole("combobox", { name: "Ciudad o municipio" })
  await u.clear(input)
  await u.type(input, city)
  await u.tab()
  return input as HTMLInputElement
}

it("muestra precio y plazo de Tibirita, sin fecha exacta aunque hubiera una guardada", async () => {
  act(() => useCheckoutStore.getState().setExactDay(true, "2099-01-01"))
  const input = await openWithCity("Tibi Rita")

  expect(input.value).toBe("Tibirita, Cundinamarca")
  expect(screen.getByRole("status").textContent).toBe("Envío a Tibirita: $11.111 · 3–6 días hábiles")
  expect(screen.getByText("En 3–6 días hábiles")).toBeTruthy()
  expect(screen.getByText("+$11.111")).toBeTruthy()
  expect(screen.queryByLabelText(/Otra fecha/)).toBeNull()
  expect(screen.queryByLabelText(/Hoy mismo/)).toBeNull()
  expect(screen.getByText("Para esta ciudad no hay entrega hoy mismo ni en una fecha exacta.")).toBeTruthy()
  expect(screen.getByText("Toda Colombia")).toBeTruthy()
})

it("cobra la tarifa nacional fuera de Cundinamarca y conserva la fecha en los anillos cercanos", async () => {
  await openWithCity("Medellín")
  expect(screen.getByText("+$22.222")).toBeTruthy()
  cleanup()
  act(() => useCheckoutStore.getState().reset())
  await openWithCity("Chía")
  expect(screen.getByText("En 2–4 días hábiles")).toBeTruthy()
  expect(screen.getByLabelText(/Otra fecha/)).toBeTruthy()
})
