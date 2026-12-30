// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { MESSAGE_MAX_LENGTH } from "@/features/checkout/personalMessage"

const { search } = vi.hoisted(() => ({ search: { value: "" } }))

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search.value) }))
vi.mock("../CheckoutProgress", () => ({
  default: ({ completed }: { completed?: boolean }) => <div data-testid="progress" data-completed={String(!!completed)} />,
}))
vi.mock("../components/MessageCardPreview", () => ({
  default: ({ mensaje, firma, corazon }: { mensaje: string; firma: string; corazon: boolean }) => (
    <div data-testid="card">{`${mensaje}|${firma}|${corazon}`}</div>
  ),
}))

vi.mock("@/lib/fonts", () => ({ coveredByYourGrace: { className: "" } }))

import SuccessPage from "./page"

const VENTA = "0a1b2c3d-1111-2222-3333-444455556666"
const fetchMock = vi.fn()
const alertMock = vi.fn()

function answers(map: Record<string, unknown>) {
  fetchMock.mockImplementation(async (url: string) => ({ json: async () => map[url] ?? { ok: true } }))
}
const bodyOf = (url: string) => {
  const call = fetchMock.mock.calls.find(([u]) => u === url)
  return call ? JSON.parse(call[1].body) : null
}
const callsTo = (url: string) => fetchMock.mock.calls.filter(([u]) => u === url).length

function storeAfterPayment(overrides: Record<string, unknown> = {}) {
  useCheckoutStore.setState({
    hasHydrated: true,
    box: { slug: "vivabox", name: "Vivabox", price: 199000 },
    buyerName: "Ana Pérez",
    buyerPhone: "3001234567",
    deliveryMethod: "domicilio",
    deliveryDestination: "self",
    address: "Cra 7 # 10-20",
    city: "Bogotá",
    ventaId: VENTA,
    ...overrides,
  })
}

beforeEach(() => {
  localStorage.clear()
  useCheckoutStore.getState().reset()
  search.value = `ventaId=${VENTA}`
  fetchMock.mockReset()
  vi.stubGlobal("scrollTo", vi.fn())
  alertMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("alert", alertMock)
  vi.spyOn(console, "error").mockImplementation(() => {})
  answers({})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("success page — paid order", () => {
  it("confirms the payment", async () => {
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByText("Pago confirmado")).toBeTruthy()
    expect(screen.getByRole("heading", { name: /Tu Vivabox está lista/ })).toBeTruthy()
    expect(screen.getByText("Te avisaremos con las novedades del envío")).toBeTruthy()
  })

  it("says 'regalo' when the box is sent to someone else, and shows who and where", async () => {
    storeAfterPayment({ deliveryDestination: "recipient", recipientName: "Luis", recipientPhone: "3109999999" })
    render(<SuccessPage />)
    expect(await screen.findByRole("heading", { name: /Tu regalo está listo/ })).toBeTruthy()
    expect(screen.getByText("Luis · 3109999999")).toBeTruthy()
    expect(screen.getByText("Cra 7 # 10-20, Bogotá")).toBeTruthy()
  })

  it("does not mention shipping for a digital box", async () => {
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await screen.findByText("Pago confirmado")
    expect(screen.queryByText("Te avisaremos con las novedades del envío")).toBeNull()
  })

  it("links to the order page once the server says the box is physical", async () => {
    answers({ [`/api/checkout/regalos?ventaId=${VENTA}`]: { ok: true, digital: false, links: [] } })
    storeAfterPayment()
    render(<SuccessPage />)
    expect((await screen.findByRole("link", { name: "Seguir mi pedido" })).getAttribute("href")).toBe(`/pedido/${VENTA}`)
  })

  it("completes the order once as a safety net, then empties the cart but keeps its own recap", async () => {
    storeAfterPayment()
    render(<SuccessPage />)
    await waitFor(() => expect(useCheckoutStore.getState().ventaId).toBeNull())
    expect(callsTo("/api/checkout/complete")).toBe(1)
    expect(bodyOf("/api/checkout/complete")).toEqual({ ventaId: VENTA })
    expect(useCheckoutStore.getState().box).toBeNull() // the nav cart badge clears
    expect(screen.getByText("Se envía a")).toBeTruthy() // the page still knows where it goes
    expect(screen.getByText("Ana Pérez · 3001234567")).toBeTruthy()
  })

  it("keeps the cart when the completion call fails, so the buyer can still see their order", async () => {
    answers({ "/api/checkout/complete": { ok: false } })
    storeAfterPayment()
    render(<SuccessPage />)
    await waitFor(() => expect(callsTo("/api/checkout/complete")).toBe(1))
    expect(useCheckoutStore.getState().ventaId).toBe(VENTA)
  })

  it("does nothing before the saved cart has been read", () => {
    storeAfterPayment({ hasHydrated: false })
    render(<SuccessPage />)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("without an order id there is no message form and nothing is sent", async () => {
    search.value = ""
    storeAfterPayment()
    render(<SuccessPage />)
    await screen.findByText("Pago confirmado")
    expect(screen.queryByLabelText("Tu mensaje")).toBeNull()
    expect(callsTo("/api/checkout/complete")).toBe(0)
    expect(screen.getByRole("link", { name: /Seguir comprando/ })).toBeTruthy()
  })
})

describe("success page — personal message", () => {
  const saveButton = () => screen.getAllByRole("button", { name: "Guardar mensaje" })[0] as HTMLButtonElement

  it("starts with the buyer's name as the signature and the save button disabled", async () => {
    storeAfterPayment()
    render(<SuccessPage />)
    expect((await screen.findByLabelText("De parte de") as HTMLInputElement).value).toBe("Ana Pérez")
    expect(saveButton().disabled).toBe(true)
  })

  it("saves the message with its signature and shows the printed card", async () => {
    const u = userEvent.setup()
    storeAfterPayment()
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Tu mensaje"), "  Feliz cumple  ")
    await u.click(saveButton())

    expect(await screen.findByText("Quedó guardado. Lo imprimiremos en la tarjeta que va dentro de la caja.")).toBeTruthy()
    expect(bodyOf("/api/checkout/message")).toEqual({ ventaId: VENTA, mensaje: "Feliz cumple", de: "Ana Pérez" })
    expect(screen.getByTestId("card").textContent).toBe("Feliz cumple|Ana Pérez|false")
    expect(screen.queryByLabelText("Tu mensaje")).toBeNull() // written once, then locked
  })

  it("appends the heart to the signature when chosen", async () => {
    const u = userEvent.setup()
    storeAfterPayment()
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Tu mensaje"), "Hola")
    await u.click(screen.getByRole("checkbox"))
    await u.click(saveButton())
    await screen.findByText(/Quedó guardado/)
    expect(bodyOf("/api/checkout/message").de).toBe("Ana Pérez ♡")
  })

  it("can be skipped, which locks it with an empty message and no signature", async () => {
    const u = userEvent.setup()
    storeAfterPayment()
    render(<SuccessPage />)
    await u.click((await screen.findAllByRole("button", { name: "Continuar sin mensaje" }))[0])
    await screen.findByText("Gracias por elegir Vivabox. Ahora empieza la mejor parte.")
    expect(bodyOf("/api/checkout/message")).toEqual({ ventaId: VENTA, mensaje: "", de: "" })
    expect(screen.queryByText(/Quedó guardado/)).toBeNull()
  })

  it("says so when a message had already been saved", async () => {
    const u = userEvent.setup()
    answers({ "/api/checkout/message": { ok: false, error: "ALREADY_SET" } })
    storeAfterPayment()
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Tu mensaje"), "Hola")
    await u.click(saveButton())
    expect(await screen.findByText(/Tu mensaje ya estaba guardado/)).toBeTruthy()
  })

  it("keeps the form open and alerts when saving fails", async () => {
    const u = userEvent.setup()
    answers({ "/api/checkout/message": { ok: false, error: "SERVER_ERROR" } })
    storeAfterPayment()
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Tu mensaje"), "Hola")
    await u.click(saveButton())
    await waitFor(() => expect(alertMock).toHaveBeenCalledWith("SERVER_ERROR"))
    expect(screen.getByLabelText("Tu mensaje")).toBeTruthy()
    expect(saveButton().disabled).toBe(false)
  })

  it("will not save a message that does not fit on the card", async () => {
    storeAfterPayment()
    render(<SuccessPage />)
    const box = (await screen.findByLabelText("Tu mensaje")) as HTMLTextAreaElement
    const u = userEvent.setup()
    await u.click(box)
    await u.paste("a".repeat(MESSAGE_MAX_LENGTH + 5))
    expect(saveButton().disabled).toBe(true)
    expect(screen.getAllByText("Tu mensaje no cabe en la tarjeta: acórtalo un poco.").length).toBeGreaterThan(0)
    expect(callsTo("/api/checkout/message")).toBe(0)
  })
})

describe("success page — several boxes", () => {
  const INFO = `/api/checkout/message?ventaId=${VENTA}`
  const fourBoxes = () => answers({ [INFO]: { ok: true, quantity: 4 } })
  const button = (name: string) => screen.getAllByRole("button", { name })[0] as HTMLButtonElement
  const COMMON = "Feliz Navidad"

  async function personalize(u: ReturnType<typeof userEvent.setup>) {
    await u.type(await screen.findByLabelText("Tu mensaje"), COMMON)
    await u.click(await screen.findByRole("button", { name: /Personalizar cada caja/ }))
  }

  it("asks the order for its number of boxes, even once the cart is empty", async () => {
    fourBoxes()
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByText("las 4 tarjetas")).toBeTruthy()
    expect(screen.getByRole("button", { name: /Personalizar cada caja/ })).toBeTruthy()
    expect(callsTo(INFO)).toBe(1)
  })

  it("does not offer one message per box for a single box", async () => {
    storeAfterPayment()
    render(<SuccessPage />)
    await screen.findByLabelText("Tu mensaje")
    expect(screen.queryByRole("button", { name: /Personalizar cada caja/ })).toBeNull()
  })

  it("starts every box with the common message, and saves one card per box", async () => {
    const u = userEvent.setup()
    fourBoxes()
    storeAfterPayment()
    render(<SuccessPage />)
    await personalize(u)

    const messages = screen.getAllByLabelText("Mensaje") as HTMLTextAreaElement[]
    expect(messages.map(m => m.value)).toEqual([COMMON, COMMON, COMMON, COMMON])
    expect(screen.getAllByText("Mensaje común")).toHaveLength(4)

    const names = screen.getAllByLabelText("Para *")
    for (const [i, name] of ["Mamá", "Luis", "Rosa", "Jorge"].entries()) await u.type(names[i], name)
    await u.clear(messages[1])
    await u.type(messages[1], "Para tu viaje")
    const signatures = screen.getAllByLabelText("De parte de")
    await u.clear(signatures[1])
    await u.type(signatures[1], "Ana y Pedro")
    await u.clear(messages[3]) // no card for this one
    expect(screen.getAllByText("Personalizado")).toHaveLength(2)

    await u.click(button("Guardar mensajes"))
    expect(await screen.findByText(/Quedaron guardados/)).toBeTruthy()
    expect(bodyOf("/api/checkout/message")).toEqual({
      ventaId: VENTA,
      cajas: [
        { para: "Mamá", mensaje: COMMON, de: "Ana Pérez" },
        { para: "Luis", mensaje: "Para tu viaje", de: "Ana y Pedro" },
        { para: "Rosa", mensaje: COMMON, de: "Ana Pérez" },
        { para: "Jorge", mensaje: "", de: "" },
      ],
    })
    expect(screen.getByText("Caja 2 · Para Luis")).toBeTruthy()
    expect(screen.getByText("Sin mensaje: esta caja va sin tarjeta.")).toBeTruthy()
  })

  it("needs a name for every box before saving", async () => {
    const u = userEvent.setup()
    fourBoxes()
    storeAfterPayment()
    render(<SuccessPage />)
    await personalize(u)
    await u.type(screen.getAllByLabelText("Para *")[0], "Mamá")
    await u.click(button("Guardar mensajes"))

    expect(screen.getAllByText("Escribe para quién es esta caja.")).toHaveLength(3)
    expect(callsTo("/api/checkout/message")).toBe(0)
  })

  it("shows the card of the box the buyer picks", async () => {
    const u = userEvent.setup()
    fourBoxes()
    storeAfterPayment()
    render(<SuccessPage />)
    await personalize(u)
    await u.type(screen.getAllByLabelText("Para *")[1], "Luis")
    const second = screen.getAllByLabelText("Mensaje")[1]
    await u.clear(second)
    await u.type(second, "Solo para Luis")
    await u.click(screen.getByRole("button", { name: "Luis" }))
    expect(screen.getByTestId("card").textContent).toBe("Solo para Luis|Ana Pérez|false")
  })

  it("can go back to one message for all, which saves as before", async () => {
    const u = userEvent.setup()
    fourBoxes()
    storeAfterPayment()
    render(<SuccessPage />)
    await personalize(u)
    await u.click(screen.getByRole("button", { name: /Volver a un solo mensaje para todas/ }))
    expect((screen.getByLabelText("Tu mensaje") as HTMLTextAreaElement).value).toBe(COMMON)

    await u.click(button("Guardar mensaje"))
    expect(await screen.findByText(/Lo imprimiremos en las 4 tarjetas/)).toBeTruthy()
    expect(bodyOf("/api/checkout/message")).toEqual({ ventaId: VENTA, mensaje: COMMON, de: "Ana Pérez" })
  })
})

describe("success page — Bre-B payment under review", () => {
  beforeEach(() => {
    search.value = `ventaId=${VENTA}&pending=1&slug=vivabox`
  })

  it("shows the 'verifying' state with the payment reference, and does not claim the payment is confirmed", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "pending" } })
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByText("Verificando tu pago")).toBeTruthy()
    expect(screen.getByText("VB-0A1B2C")).toBeTruthy()
    expect(screen.queryByText("Pago confirmado")).toBeNull()
    expect(screen.getByTestId("progress").getAttribute("data-completed")).toBe("false")
  })

  it("keeps the cart and does not complete the order while the team is still checking", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "pending" } })
    storeAfterPayment()
    render(<SuccessPage />)
    await screen.findByText("Verificando tu pago")
    await waitFor(() => expect(callsTo("/api/checkout/manual-payment")).toBeGreaterThan(0))
    expect(callsTo("/api/checkout/complete")).toBe(0)
    expect(useCheckoutStore.getState().ventaId).toBe(VENTA)
    expect(bodyOf("/api/checkout/manual-payment")).toEqual({ ventaId: VENTA, action: "status" })
  })

  it("lets the buyer write their message while waiting", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "pending" } })
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByLabelText("Tu mensaje")).toBeTruthy()
  })

  it("switches to the confirmed state, and completes the order, once the team confirms", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "paid" } })
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByText("Pago confirmado")).toBeTruthy()
    await waitFor(() => expect(callsTo("/api/checkout/complete")).toBe(1))
  })

  it("stops asking once the payment is confirmed", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "paid" } })
    storeAfterPayment()
    render(<SuccessPage />)
    await screen.findByText("Pago confirmado")
    await waitFor(() => expect(callsTo("/api/checkout/complete")).toBe(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(callsTo("/api/checkout/manual-payment")).toBe(1)
  })

  it("asks again every 5 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    answers({ "/api/checkout/manual-payment": { ok: true, status: "pending" } })
    storeAfterPayment()
    render(<SuccessPage />)
    await waitFor(() => expect(callsTo("/api/checkout/manual-payment")).toBe(1))
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    await waitFor(() => expect(callsTo("/api/checkout/manual-payment")).toBe(2))
  })

  it("explains it when the team could not find the payment, with a way to send the receipt and to go back to pay", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "rejected" } })
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByRole("heading", { name: "Aún no vemos tu pago" })).toBeTruthy()
    const whatsapp = screen.getByRole("link", { name: /Enviar comprobante por WhatsApp/ }).getAttribute("href")!
    expect(decodeURIComponent(whatsapp)).toContain("Referencia VB-0A1B2C")
    expect(screen.getByRole("link", { name: "Volver al pago" }).getAttribute("href")).toBe("/checkout/vivabox/pago")
    expect(callsTo("/api/checkout/complete")).toBe(0)
  })

  it("sends the buyer to the boxes instead when their order is no longer in this browser", async () => {
    answers({ "/api/checkout/manual-payment": { ok: true, status: "rejected" } })
    storeAfterPayment({ ventaId: "another-order" })
    render(<SuccessPage />)
    expect((await screen.findByRole("link", { name: "Volver al pago" })).getAttribute("href")).toBe("/cajas")
  })

  it("stays in the verifying state when the status check fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"))
    storeAfterPayment()
    render(<SuccessPage />)
    expect(await screen.findByText("Verificando tu pago")).toBeTruthy()
  })
})

describe("success page — Vivabox digital", () => {
  const regalos = `/api/checkout/regalos?ventaId=${VENTA}`
  const links = [{ url: "https://app.vivabox.com.co/r/aaaa2222", para: "Camila" }]

  const info = `/api/checkout/message?ventaId=${VENTA}`

  it("keeps the gift link back until the message is saved or skipped", async () => {
    const u = userEvent.setup()
    answers({ [regalos]: { ok: true, digital: true, links } })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    expect(await screen.findByTestId("gift-preview")).toBeTruthy()
    await waitFor(() => expect(callsTo(regalos)).toBeGreaterThan(0))
    expect(screen.queryByRole("link", { name: /Enviar por WhatsApp/ })).toBeNull()

    await u.click(screen.getAllByRole("button", { name: "Continuar sin mensaje" })[0])
    expect(await screen.findByRole("link", { name: /Enviar por WhatsApp/ })).toBeTruthy()
  })

  it("shows the links before the message is written when arriving from the email's copy button", async () => {
    search.value = `ventaId=${VENTA}&enviar=1`
    answers({ [regalos]: { ok: true, digital: true, links } })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    expect(await screen.findByRole("button", { name: "Copiar link de Camila" })).toBeTruthy()
    expect(screen.getByLabelText("Tu mensaje")).toBeTruthy()
  })

  it("after saving, shows the envelope closing and then moves on to the links page", async () => {
    const u = userEvent.setup()
    answers({ [regalos]: { ok: true, digital: true, links } })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Tu mensaje"), "Feliz cumple")
    await u.click(screen.getAllByRole("button", { name: "Guardar mensaje" })[0])
    expect(await screen.findByRole("button", { name: "Ver mi mensaje" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: /Enviar por WhatsApp/ })).toBeNull()

    expect(await screen.findByRole("link", { name: "Enviar por WhatsApp: Camila" }, { timeout: 3500 })).toBeTruthy()
    expect(screen.queryByTestId("gift-preview")).toBeNull()
    await u.click(screen.getByRole("button", { name: "Ver mensaje" }))
    expect(screen.getByTestId("gift-preview").textContent).toContain("Feliz cumple")
  })

  it("still shows the links when they arrive after the cart has been emptied", async () => {
    let release = () => {}
    const slow = new Promise<void>(resolve => { release = resolve })
    fetchMock.mockImplementation(async (url: string) => {
      if (url === regalos) await slow
      const map: Record<string, unknown> = {
        [regalos]: { ok: true, digital: true, links },
        [info]: { ok: true, quantity: 1, written: true },
      }
      return { json: async () => map[url] ?? { ok: true } }
    })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await waitFor(() => expect(useCheckoutStore.getState().ventaId).toBeNull())
    await act(async () => release())
    expect(await screen.findByRole("link", { name: "Enviar por WhatsApp: Camila" })).toBeTruthy()
  })

  it("asks for the links again when the first request fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let calls = 0
    fetchMock.mockImplementation(async (url: string) => {
      if (url === regalos && ++calls === 1) throw new Error("offline")
      const map: Record<string, unknown> = {
        [regalos]: { ok: true, digital: true, links },
        [info]: { ok: true, quantity: 1, written: true },
      }
      return { json: async () => map[url] ?? { ok: true } }
    })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })
    expect(await screen.findByRole("link", { name: "Enviar por WhatsApp: Camila" })).toBeTruthy()
  })

  it("previews the letter while the buyer types", async () => {
    const u = userEvent.setup()
    answers({ [regalos]: { ok: true, digital: true, links } })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("¿Para quién es?"), "Camila")
    await u.type(screen.getByLabelText("Tu mensaje"), "Feliz cumple")
    const preview = screen.getByTestId("gift-preview").textContent
    expect(preview).toContain("Para Camila")
    expect(preview).toContain("Feliz cumple")
  })

  it("same message for several gifts: the names are optional and saved per gift", async () => {
    const u = userEvent.setup()
    answers({ [regalos]: { ok: true, digital: true, links: [] }, [info]: { ok: true, quantity: 3 } })
    storeAfterPayment({ deliveryMethod: "digital", quantity: 3 })
    render(<SuccessPage />)
    await u.type(await screen.findByLabelText("Nombre 2"), "Andrés")
    await u.type(screen.getByLabelText("Tu mensaje"), "Gracias")
    await u.click(screen.getAllByRole("button", { name: "Guardar mensaje" })[0])
    const card = { mensaje: "Gracias", de: "Ana Pérez" }
    expect(bodyOf("/api/checkout/message")).toEqual({
      ventaId: VENTA,
      cajas: [{ para: "", ...card }, { para: "Andrés", ...card }, { para: "", ...card }],
    })
  })

  it("a different message for each gift: switch by name, and every gift needs one", async () => {
    const u = userEvent.setup()
    answers({ [regalos]: { ok: true, digital: true, links: [] }, [info]: { ok: true, quantity: 2 } })
    storeAfterPayment({ deliveryMethod: "digital", quantity: 2 })
    render(<SuccessPage />)
    await u.click(await screen.findByRole("button", { name: "Un mensaje distinto para cada uno" }))
    await u.type(screen.getByLabelText("¿Para quién es? *"), "Camila")
    await u.type(screen.getByLabelText("Tu mensaje"), "Con amor")

    await u.click(screen.getAllByRole("button", { name: "Guardar mensajes" })[0])
    expect(screen.getByText("Escribe para quién es este regalo.")).toBeTruthy() // jumps to the gift without a name
    expect(bodyOf("/api/checkout/message")).toBeNull()

    await u.type(screen.getByLabelText("¿Para quién es? *"), "Sofi")
    await u.clear(screen.getByLabelText("Tu mensaje"))
    await u.type(screen.getByLabelText("Tu mensaje"), "Gracias")
    expect(screen.getByTestId("gift-preview").textContent).toContain("Para Sofi")
    await u.click(screen.getAllByRole("button", { name: "Guardar mensajes" })[0])
    expect(bodyOf("/api/checkout/message")).toEqual({
      ventaId: VENTA,
      cajas: [
        { para: "Camila", mensaje: "Con amor", de: "Ana Pérez" },
        { para: "Sofi", mensaje: "Gracias", de: "Ana Pérez" },
      ],
    })
  })

  it("shows the links right away when the page is reopened after the message was written", async () => {
    answers({ [regalos]: { ok: true, digital: true, links }, [info]: { ok: true, quantity: 1, written: true } })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    const share = await screen.findByRole("link", { name: /Enviar por WhatsApp/ })
    expect(decodeURIComponent(share.getAttribute("href")!)).toContain(links[0].url)
    expect(screen.getByText("Camila")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Imprimir: Camila" }).getAttribute("href")).toBe(`/api/checkout/regalos/pdf?ventaId=${VENTA}&n=1`)
  })

  it("shows no link while a transfer is still under review", async () => {
    search.value = `ventaId=${VENTA}&pending=1&slug=vivabox`
    answers({
      [regalos]: { ok: true, digital: true, links },
      "/api/checkout/manual-payment": { ok: true, status: "pending" },
    })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await screen.findByText("Verificando tu pago")
    await waitFor(() => expect(callsTo(regalos)).toBeGreaterThan(0))
    expect(screen.queryByRole("link", { name: /Enviar por WhatsApp/ })).toBeNull()
  })

  it("turns the link on by itself when the team confirms the transfer", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    search.value = `ventaId=${VENTA}&pending=1&slug=vivabox`
    const waiting = {
      [info]: { ok: true, quantity: 1, written: true },
      [regalos]: { ok: true, digital: true, links: [] },
      "/api/checkout/manual-payment": { ok: true, status: "pending" },
    }
    answers(waiting)
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    expect(await screen.findByRole("heading", { name: "Ya casi está tu regalo" })).toBeTruthy()

    answers({ ...waiting, [regalos]: { ok: true, digital: true, links }, "/api/checkout/manual-payment": { ok: true, status: "paid" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })
    expect(await screen.findByRole("link", { name: "Enviar por WhatsApp: Camila" })).toBeTruthy()
  })

  it("keeps the link's place, disabled, while a transfer is under review", async () => {
    const u = userEvent.setup()
    search.value = `ventaId=${VENTA}&pending=1&slug=vivabox`
    answers({
      [regalos]: { ok: true, digital: true, links: [] },
      "/api/checkout/manual-payment": { ok: true, status: "pending" },
    })
    storeAfterPayment({ deliveryMethod: "digital" })
    render(<SuccessPage />)
    await u.click((await screen.findAllByRole("button", { name: "Continuar sin mensaje" }))[0])
    const send = await screen.findByRole("button", { name: /Enviar por WhatsApp/ })
    expect((send as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/se activa aquí, sin que hagas nada/)).toBeTruthy()
  })
})
