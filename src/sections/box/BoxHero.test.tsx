// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next/image", () => ({ default: () => null }))
vi.mock("@/components/BoxFacesCarousel", () => ({ default: () => null, BOX_FACES: [] }))

import BoxHero from "./BoxHero"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"

window.matchMedia ??= (() => ({ matches: true })) as unknown as typeof window.matchMedia

afterEach(cleanup)

describe("BoxHero quantity", () => {
  it("shows the quantity actually charged when more than 99 is typed", () => {
    render(<BoxHero name="Vivabox" price={199000} experiences={60} slug="vivabox" />)
    const field = screen.getByLabelText("Cantidad de Vivabox") as HTMLInputElement

    fireEvent.change(field, { target: { value: "150" } })

    expect(field.value).toBe("99")
    expect(useCheckoutStore.getState().quantity).toBe(99)
    expect(screen.getByText("$18.800.100 COP")).toBeTruthy()
  })
})
