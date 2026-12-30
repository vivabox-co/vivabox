// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { isFreeRunDate } from "@/features/checkout/freeDelivery"
import { SAME_DAY_TOTAL_COP } from "@/features/checkout/sameDay"
import { ZONE_MUNICIPIOS } from "@/features/checkout/delivery"
import { resolveCity } from "@/features/checkout/location"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

// Cada prueba escribe un formulario entero (~1,5 s sola) ; con toda la suite en
// paralelo pasan los 5 s por defecto.
vi.setConfig({ testTimeout: 20_000 })

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
// The 3D engine needs WebGL, which jsdom doesn't have.
vi.mock("@/components/Box3DViewer", () => ({ default: () => null }))
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { src: string; alt?: string }) => <img alt={props.alt ?? ""} src={props.src} />,
}))

import CheckoutStep from "./CheckoutStep"

const box = { slug: "vivabox", name: "Vivabox", price: 199000, image: "/box.webp" }
const fetchMock = vi.fn()
const alertMock = vi.fn()

// 2026-11-26 is a Thursday; Bogotá is UTC-5.
const THURSDAY_10AM = new Date("2026-11-26T15:00:00Z")
const THURSDAY_3PM = new Date("2026-11-26T20:00:00Z")
const SUNDAY_10AM = new Date("2026-11-29T15:00:00Z")

const startOk = (overrides: Record<string, unknown> = {}) => ({
  json: async () => ({
    ok: true,
    ventaId: "venta-1",
    pricing: { subtotal: 199000, delivery: 0, total: 199000, discount: 0 },
    promoApplied: false,
    promoWarning: null,
    ...overrides,
  }),
})

function setClock(date: Date) {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(date)
}

function startRequest() {
  const call = fetchMock.mock.calls.find(([url]) => url === "/api/checkout/start")
  return call ? JSON.parse(call[1].body) : null
}

const payButton = () => screen.getAllByRole("button", { name: /Ir a pagar|Procesando/ })[0]
const user = () => userEvent.setup()
const cityInput = () => screen.getByRole("combobox", { name: "Ciudad o municipio" }) as HTMLInputElement

async function typeCity(u: ReturnType<typeof user>, value: string) {
  await u.clear(cityInput())
  await u.type(cityInput(), value)
  await u.tab()
}

// Dirección en los cuatro campos : « Carrera 7 # 10-20 » (la vía tal como está en la lista).
async function typeStreet(u: ReturnType<typeof user>, street: string) {
  const m = /^(Avenida Calle|Avenida Carrera|Avenida|Calle|Carrera|Diagonal|Transversal|Circular) (\S+) # (\S+)-(\S+)$/.exec(street)!
  await u.selectOptions(screen.getByLabelText("Tipo de vía"), m[1])
  await u.type(screen.getByLabelText("Número de la vía"), m[2])
  await u.type(screen.getByLabelText("Número del cruce"), m[3])
  await u.type(screen.getByLabelText("Placa"), m[4])
}

async function fillSelf(u: ReturnType<typeof user>, overrides: Partial<Record<"name" | "phone" | "email" | "city" | "address" | "barrio", string>> = {}) {
  const v = { name: "  Ana Pérez ", phone: "3001234567", email: "ana@example.com", city: "Bogotá", address: "Carrera 7 # 10-20", barrio: "Chicó", ...overrides }
  await u.click(screen.getByLabelText("En mi dirección"))
  if (v.name) await u.type(screen.getByLabelText("Nombre completo"), v.name)
  if (v.phone) await u.type(screen.getByLabelText("WhatsApp"), v.phone)
  if (v.email) await u.type(screen.getByLabelText("Email"), v.email)
  if (v.city) await typeCity(u, v.city)
  // Fuera de Bogotá: un solo campo libre, sin barrio.
  const free = !screen.queryByLabelText("Tipo de vía")
  if (v.address) await (free ? u.type(screen.getByLabelText("Dirección"), v.address) : typeStreet(u, v.address))
  if (v.barrio && !free) await u.type(screen.getByLabelText("Barrio (opcional)"), v.barrio)
}

beforeEach(() => {
  localStorage.clear()
  useCheckoutStore.getState().reset()
  push.mockReset()
  fetchMock.mockReset()
  alertMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("alert", alertMock)
  vi.spyOn(console, "error").mockImplementation(() => {})
  setClock(THURSDAY_10AM)
  fetchMock.mockImplementation(async (url: string) => (url === "/api/checkout/start" ? startOk() : { json: async () => ({ ok: true }) }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("<CheckoutStep /> — what the buyer sees", () => {
  it("shows the box, the quantity and the price from the catalogue", () => {
    act(() => useCheckoutStore.getState().setQuantity(3))
    act(() => useCheckoutStore.getState().setAddressInfo({ address: "", city: "", addressExtra: "" })) // sin ciudad todavía
    render(<CheckoutStep box={box} />)
    expect(screen.getByRole("heading", { name: "Tu Vivabox" })).toBeTruthy()
    expect(screen.getByText("Vivabox × 3", { selector: "p" })).toBeTruthy()
    expect(screen.getAllByText("$597.000").length).toBeGreaterThan(0) // 3 × 199.000, subtotal and total
    expect(screen.getByText("Gratis en Bogotá los martes y viernes")).toBeTruthy()
    expect(screen.getAllByText("Según la ciudad").length).toBeGreaterThan(0)
  })

  it("puts the box in the store and fixes delivery to home delivery", () => {
    render(<CheckoutStep box={box} />)
    expect(useCheckoutStore.getState().box).toMatchObject({ slug: "vivabox", price: 199000 })
    expect(useCheckoutStore.getState().deliveryMethod).toBe("domicilio")
  })

  it("shows the address form only once a destination is chosen", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    expect(screen.queryByRole("group", { name: "Dirección" })).toBeNull()

    await u.click(screen.getByLabelText("En mi dirección"))
    expect(screen.getByLabelText("Nombre completo")).toBeTruthy()
    expect(screen.getByRole("group", { name: "Dirección" })).toBeTruthy()
    expect(cityInput().value).toBe("Bogotá")
    expect(screen.queryByLabelText("Su nombre")).toBeNull()

    await u.click(screen.getByLabelText("A quien la recibe"))
    expect(screen.getByLabelText("Su nombre")).toBeTruthy()
    expect(screen.getByLabelText("Su WhatsApp")).toBeTruthy()
    expect(screen.getByLabelText("Tu email")).toBeTruthy()
    expect(screen.getByText(/No le contamos nada de la sorpresa/)).toBeTruthy()
  })

  it("never uses the forbidden marketing words", () => {
    render(<CheckoutStep box={box} />)
    expect(document.body.textContent).not.toMatch(/exclusiv|lujo|condiciones/i)
  })
})

describe("<CheckoutStep /> — the address", () => {
  const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
  async function open() {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    return u
  }

  it("writes the street in four fields and keeps one clean line", async () => {
    const u = await open()
    await u.selectOptions(screen.getByLabelText("Tipo de vía"), "Avenida Calle")
    await u.type(screen.getByLabelText("Número de la vía"), "26")
    await u.type(screen.getByLabelText("Número del cruce"), "19b")
    await u.type(screen.getByLabelText("Placa"), "95")
    expect(useCheckoutStore.getState().address).toBe("Avenida Calle 26 # 19B-95")
    await u.tab()
    expect(value("Número del cruce")).toBe("19B")
    expect(screen.getByText("Avenida Calle 26 # 19B-95", { selector: "span" })).toBeTruthy()
  })

  it("stores nothing until the street is complete", async () => {
    const u = await open()
    await u.type(screen.getByLabelText("Número de la vía"), "26")
    expect(useCheckoutStore.getState().address).toBe("")
    await u.type(screen.getByLabelText("Número del cruce"), "19")
    await u.type(screen.getByLabelText("Placa"), "xx95zz")
    expect(useCheckoutStore.getState().address).toBe("")
    expect(screen.getByText(/Revisa los números/)).toBeTruthy()
  })

  it("splits a full address pasted in the first field", async () => {
    const u = await open()
    await u.click(screen.getByLabelText("Número de la vía"))
    await u.paste("Carrera 7 # 10-20")
    expect(useCheckoutStore.getState().address).toBe("Carrera 7 # 10-20")
    expect((screen.getByLabelText("Tipo de vía") as HTMLSelectElement).value).toBe("Carrera")
    expect(value("Placa")).toBe("20")
  })

  it.each([
    ["cll 93a 47 15", "Calle 93A # 47-15"],
    ["Km 11 via Siberia-Tenjo", "Km 11 via Siberia-Tenjo"],
  ])("in the free field, on leaving it, %s becomes %s", async (typed, expected) => {
    const u = await open()
    await u.click(screen.getByRole("button", { name: /Mi dirección es otra/ }))
    await u.type(screen.getByLabelText("Dirección"), typed)
    expect(value("Dirección")).toBe(typed)
    await u.tab()
    expect(value("Dirección")).toBe(expected)
  })

  it("moves a trailing apartment to its own field", async () => {
    const u = await open()
    await u.click(screen.getByRole("button", { name: /Mi dirección es otra/ }))
    await u.type(screen.getByLabelText("Dirección"), "cll 114a#15b-39 apto 604")
    await u.tab()
    expect(value("Dirección")).toBe("Calle 114A # 15B-39")
    expect(value("Apartamento / Casa (opcional)")).toBe("apto 604")
  })

  it("outside Bogotá, takes a rural address in one free field with an optional landmark", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { city: "Tibirita", address: "Vereda La Balsa, finca El Roble" })
    expect(screen.queryByLabelText("Tipo de vía")).toBeNull()
    expect(screen.queryByRole("button", { name: /formato Calle/ })).toBeNull()
    expect(screen.queryByLabelText("Barrio (opcional)")).toBeNull()
    expect(screen.queryByLabelText("Apartamento / Casa (opcional)")).toBeNull()
    const landmark = "200 m después de la escuela, portón verde al lado de la tienda de don Luis"
    await u.type(screen.getByLabelText("¿Cómo llegar? (opcional)"), landmark)
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().address).toEqual({
      address: "Vereda La Balsa, finca El Roble",
      city: "Tibirita, Cundinamarca",
      addressExtra: landmark,
    })
  })

  it("outside Bogotá, tidies a plain street and leaves the rest as typed", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { city: "Chía", address: "cll 5 4 20" })
    await u.tab()
    expect(value("Dirección")).toBe("Calle 5 # 4-20")
    await u.type(screen.getByLabelText("Dirección"), " apto 301")
    await u.tab()
    expect(value("Dirección")).toBe("Calle 5 # 4-20 apto 301")
  })

  it("keeps showing a Bogotá apartment when the city changes, and goes back to the four fields", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { barrio: "" })
    await u.type(screen.getByLabelText("Apartamento / Casa (opcional)"), "Apto 301")
    await typeCity(u, "Chía")
    expect(value("Dirección")).toBe("Carrera 7 # 10-20")
    expect(value("Apartamento / Casa (opcional)")).toBe("Apto 301")
    await typeCity(u, "Bogotá")
    expect(value("Placa")).toBe("20")
  })

  it("standardises on paying too, when the field was never left (autofill, saved order)", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { address: "", barrio: "" })
    act(() => useCheckoutStore.getState().setAddressInfo({ address: "Cra 7 # 10-20", city: "Bogotá", addressExtra: "" }))
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().address).toMatchObject({ address: "Carrera 7 # 10-20" })
  })

  it("sends the street alone and the rest as details", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.type(screen.getByLabelText("Apartamento / Casa (opcional)"), "Apto 301")
    await u.type(screen.getByLabelText("Indicaciones para la entrega (opcional)"), "Portería")
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().address).toMatchObject({
      address: "Carrera 7 # 10-20",
      addressExtra: "Apto 301 · Barrio Chicó · Portería",
    })
  })
})

describe("<CheckoutStep /> — before paying", () => {
  it("lists what is missing and sends nothing when the form is incomplete", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(payButton())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    const message = screen.getAllByText(/Falta completar:/)[0].textContent!
    expect(message).toContain("tu nombre")
    expect(message).toContain("tu email")
    expect(message).toContain("dónde la enviamos")
    expect(message).toContain("la dirección")
  })

  it("asks for the buyer's WhatsApp when delivering to oneself, and the recipient's when it is a gift", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { phone: "" })
    await u.click(payButton())
    expect(screen.getAllByText(/tu WhatsApp/)[0]).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()

    await u.click(screen.getByLabelText("A quien la recibe"))
    await u.click(payButton())
    const message = screen.getAllByText(/Falta completar:/)[0].textContent!
    expect(message).toContain("el nombre de quien la recibe")
    expect(message).toContain("el WhatsApp de quien la recibe")
    expect(message).not.toContain("tu WhatsApp")
  })

  it("sends the order trimmed and goes to the payment page with the server's price", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.click(payButton())

    await waitFor(() => expect(push).toHaveBeenCalledWith("/checkout/vivabox/pago"))
    expect(startRequest()).toMatchObject({
      box: "vivabox",
      quantity: 1,
      buyer: { name: "Ana Pérez", email: "ana@example.com", phone: "3001234567" },
      delivery: { type: "physical", speed: null },
      destination: "self",
      address: { address: "Carrera 7 # 10-20", city: "Bogotá" },
    })
    expect(startRequest().promoCode).toBeUndefined()
    expect(useCheckoutStore.getState()).toMatchObject({ ventaId: "venta-1", pricing: { total: 199000 } })
  })

  it("never sends a price: the server decides", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    const body = JSON.stringify(startRequest())
    expect(body).not.toMatch(/"(price|total|subtotal|amount)"/)
  })

  it("sends the recipient's details for a gift", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("A quien la recibe"))
    await u.type(screen.getByLabelText("Su nombre"), "Luis")
    await u.type(screen.getByLabelText("Su WhatsApp"), "3109999999")
    await typeCity(u, "chia")
    await u.type(screen.getByLabelText("Dirección"), "Avenida 6 # 20-10, Centro")
    await u.type(screen.getByLabelText("Tu nombre"), "Ana")
    await u.type(screen.getByLabelText("Tu email"), "ana@example.com")
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest()).toMatchObject({
      destination: "recipient",
      buyer: { phone: "" },
      recipient: { name: "Luis", phone: "3109999999" },
      address: { city: "Chía, Cundinamarca" },
    })
  })

  it("offers the buyer's WhatsApp as optional for a gift, next to what it is used for", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("A quien la recibe"))
    expect(screen.getByText(/nos autorizas a contarte por ahí cómo va tu pedido y a pedirte tu opinión/)).toBeTruthy()
    expect(screen.getByRole("link", { name: "Política de datos" }).getAttribute("href")).toBe("/politica-de-datos")
    // La promesa hecha a quien recibe el regalo no cambia.
    expect(screen.getByText(/Su WhatsApp es solo para coordinar la entrega/)).toBeTruthy()
    await u.type(screen.getByLabelText("Su nombre"), "Luis")
    await u.type(screen.getByLabelText("Su WhatsApp"), "3109999999")
    await typeCity(u, "chia")
    await u.type(screen.getByLabelText("Dirección"), "Avenida 6 # 20-10, Centro")
    await u.type(screen.getByLabelText("Tu nombre"), "Ana")
    await u.type(screen.getByLabelText("Tu email"), "ana@example.com")
    await u.type(screen.getByLabelText("Tu WhatsApp (opcional)"), "3001234567")
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest()).toMatchObject({ buyer: { phone: "3001234567" }, recipient: { phone: "3109999999" } })
  })

  it.each(["", "3001234567"])("lets a digital order through with buyer phone %j", async (phone) => {
    const u = user()
    useCheckoutStore.getState().setDeliveryMethod("digital")
    render(<CheckoutStep box={box} />)
    await u.type(screen.getByLabelText("Tu nombre"), "Ana")
    await u.type(screen.getByLabelText("Tu email"), "ana@example.com")
    if (phone) await u.type(screen.getByLabelText("Tu WhatsApp (opcional)"), phone)
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest()).toMatchObject({ delivery: { type: "digital" }, buyer: { phone } })
  })

  it("says what the required WhatsApp is used for when delivering to oneself", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    expect(screen.getByText(/nos autorizas a coordinar la entrega, contarte cómo va tu pedido y pedirte tu opinión/)).toBeTruthy()
    expect(screen.getByRole("link", { name: "Política de datos" })).toBeTruthy()
  })

  it("does not submit twice while the first request is running", async () => {
    const u = user()
    let release: (v: unknown) => void = () => {}
    fetchMock.mockImplementation(() => new Promise((resolve) => (release = resolve)))
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.click(payButton())
    await u.click(payButton())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole("button", { name: /Procesando/ })[0]).toBeTruthy()
    await act(async () => release(startOk()))
  })

  it.each([
    ["the server refuses", () => fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error: "SERVER_ERROR" }) })],
    ["the answer has no price", () => fetchMock.mockResolvedValue({ json: async () => ({ ok: true, ventaId: "v" }) })],
    ["the network fails", () => fetchMock.mockRejectedValue(new Error("offline"))],
  ])("tells the buyer and stays on the page when %s", async (_label, arrange) => {
    arrange()
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.click(payButton())
    await waitFor(() => expect(alertMock).toHaveBeenCalled())
    expect(push).not.toHaveBeenCalled()
    expect(useCheckoutStore.getState().ventaId).toBeNull()
    expect(payButton().textContent).toContain("Ir a pagar") // can try again
  })
})

describe("<CheckoutStep /> — promo code", () => {
  async function openPromo(u: ReturnType<typeof user>) {
    await u.click(screen.getByRole("button", { name: "¿Tienes un código promocional?" }))
  }

  it("keeps 'Aplicar' disabled until something is typed", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    expect((screen.getByRole("button", { name: "Aplicar" }) as HTMLButtonElement).disabled).toBe(true)
    await u.type(screen.getByPlaceholderText("Código"), "VIVA10")
    expect((screen.getByRole("button", { name: "Aplicar" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("applies a valid code and sends it with the order", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    await u.type(screen.getByPlaceholderText("Código"), " VIVA10 ")
    await u.click(screen.getByRole("button", { name: "Aplicar" }))
    expect(await screen.findByText("✓ Código aplicado")).toBeTruthy()
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ code: "VIVA10" })

    await fillSelf(u)
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().promoCode).toBe("VIVA10")
  })

  it.each([
    ["INVALID_CODE", "Código inválido"],
    ["EXPIRED", "Este código expiró"],
    ["USED_UP", "Este código ya no está disponible"],
    ["TOO_MANY_ATTEMPTS", "Demasiados intentos, intenta más tarde"],
    ["SOMETHING_NEW", "Código inválido"],
  ])("explains a refused code (%s)", async (error, label) => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error }) })
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    await u.type(screen.getByPlaceholderText("Código"), "X")
    await u.click(screen.getByRole("button", { name: "Aplicar" }))
    expect(await screen.findByText(label)).toBeTruthy()
    expect(useCheckoutStore.getState().promoApplied).toBe(false)
  })

  it("explains a network failure and lets the buyer carry on without a code", async () => {
    fetchMock.mockRejectedValue(new Error("offline"))
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    await u.type(screen.getByPlaceholderText("Código"), "X")
    await u.click(screen.getByRole("button", { name: "Aplicar" }))
    expect(await screen.findByText("No pudimos validar el código")).toBeTruthy()
  })

  it("clears the error as soon as the buyer edits the code", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error: "EXPIRED" }) })
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    await u.type(screen.getByPlaceholderText("Código"), "X")
    await u.click(screen.getByRole("button", { name: "Aplicar" }))
    await screen.findByText("Este código expiró")
    await u.type(screen.getByPlaceholderText("Código"), "Y")
    expect(screen.queryByText("Este código expiró")).toBeNull()
  })

  it("drops the code and says so when the final check rejects it, but still lets the purchase go through", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url === "/api/checkout/start" ? startOk({ promoApplied: false, promoWarning: "EXPIRED" }) : { json: async () => ({ ok: true }) }
    )
    const u = user()
    render(<CheckoutStep box={box} />)
    await openPromo(u)
    await u.type(screen.getByPlaceholderText("Código"), "VIVA10")
    await u.click(screen.getByRole("button", { name: "Aplicar" }))
    await screen.findByText("✓ Código aplicado")
    await fillSelf(u)
    await u.click(payButton())

    await waitFor(() => expect(push).toHaveBeenCalledWith("/checkout/vivabox/pago"))
    expect(alertMock).toHaveBeenCalledWith(expect.stringContaining("ya no es válido"))
    expect(useCheckoutStore.getState()).toMatchObject({ promoApplied: false, promoCode: "" })
  })
})

describe("<CheckoutStep /> — same-day delivery", () => {
  const sameDayRadio = () => screen.getByLabelText(/Hoy mismo/) as HTMLInputElement

  async function renderBogota() {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    await typeCity(u, "Bogotá")
    return u
  }

  it("is selectable on a weekday morning once the city is Bogotá", async () => {
    await renderBogota()
    await waitFor(() => expect(sameDayRadio().disabled).toBe(false))
  })

  it("waits for the city before it can be selected", async () => {
    useCheckoutStore.getState().setAddressInfo({ address: "", city: "", addressExtra: "" })
    render(<CheckoutStep box={box} />)
    expect(await screen.findByText("Para direcciones en Bogotá")).toBeTruthy()
    expect(sameDayRadio().disabled).toBe(true)
  })

  it("is disabled after the 11 a.m. cutoff, with the opening hours as a hint", async () => {
    setClock(THURSDAY_3PM)
    render(<CheckoutStep box={box} />)
    await waitFor(() => expect(sameDayRadio().disabled).toBe(true))
    expect(screen.getByText(/lunes a sábado, antes de las 11:00 a. m./)).toBeTruthy()
  })

  it("is disabled on Sundays", async () => {
    setClock(SUNDAY_10AM)
    render(<CheckoutStep box={box} />)
    await waitFor(() => expect(sameDayRadio().disabled).toBe(true))
  })

  it("disappears outside Bogotá, and says why", async () => {
    const u = await renderBogota()
    await typeCity(u, "Soacha")
    expect(screen.queryByLabelText(/Hoy mismo/)).toBeNull()
    expect(screen.getByText("La entrega hoy mismo solo está disponible en Bogotá.")).toBeTruthy()
    expect(screen.getByText(/2–4 días hábiles/)).toBeTruthy()
  })

  it("costs $16.800 in total and tells the server", async () => {
    const u = await renderBogota()
    await waitFor(() => expect(sameDayRadio().disabled).toBe(false))
    await u.click(sameDayRadio())
    expect(199000 + SAME_DAY_TOTAL_COP).toBe(215800)
    expect(screen.getAllByText("$215.800").length).toBeGreaterThan(0)
    expect(screen.getByText("+$16.800")).toBeTruthy()

    await fillSelf(u)
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().delivery).toEqual({ type: "physical", speed: "same_day" })
  })

  it("falls back to standard delivery, with a message, when the server says it is no longer available", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error: "SAME_DAY_UNAVAILABLE" }) })
    const u = await renderBogota()
    await waitFor(() => expect(sameDayRadio().disabled).toBe(false))
    await u.click(sameDayRadio())
    await fillSelf(u)
    await u.click(payButton())

    await waitFor(() => expect(alertMock).toHaveBeenCalledWith(expect.stringContaining("hoy mismo ya no está disponible")))
    expect(useCheckoutStore.getState().sameDay).toBe(false)
    expect(push).not.toHaveBeenCalled()
    expect(screen.getAllByText("$199.000").length).toBeGreaterThan(0) // vuelve a la ruta gratis
  })
})

describe("<CheckoutStep /> — delivery city", () => {
  async function renderForm() {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    await u.clear(cityInput()) // la ciudad viene con « Bogotá »
    return u
  }
  const whatsappText = () =>
    decodeURIComponent(screen.getByRole("link", { name: "Escríbenos por WhatsApp" }).getAttribute("href")!.split("?text=")[1])

  it.each([
    ["Bogotá", "$199.000"],
    ["Suba", "$199.000"],
    ["Chía", "$213.900"],
    ["Sopó", "$218.900"],
  ])("recognises %s and adds its delivery price", async (city, total) => {
    const u = await renderForm()
    await typeCity(u, city)
    expect(screen.getAllByText(total).length).toBeGreaterThan(0)
  })

  it("makes the buyer choose between two places with the same name", async () => {
    const u = await renderForm()
    await u.type(cityInput(), "Mosquera")
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(2)
    await u.click(screen.getByRole("option", { name: /Cundinamarca/ }))
    expect(cityInput().value).toBe("Mosquera, Cundinamarca")
    expect(screen.getAllByText("$213.900").length).toBeGreaterThan(0)
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("can pick a suggestion with the keyboard", async () => {
    const u = await renderForm()
    await u.type(cityInput(), "Zipaq")
    await u.keyboard("{ArrowDown}{Enter}")
    expect(cityInput().value).toBe("Zipaquirá, Cundinamarca")
  })

  it("only lists municipalities that exist", () => {
    for (const [zone, names] of Object.entries(ZONE_MUNICIPIOS)) {
      for (const name of names) {
        expect(resolveCity(`${name}, Cundinamarca`)).toMatchObject({ status: "found", place: { zone } })
      }
    }
  })

  it.each([
    [2, "+$14.900", "$412.900"],
    [3, "+$14.900", "$611.900"],
  ])("charges a single delivery per order and still offers a code: %i boxes", async (quantity, delivery, total) => {
    act(() => useCheckoutStore.getState().setQuantity(quantity))
    const u = await renderForm()
    await typeCity(u, "Chía")
    expect(screen.getByText(delivery)).toBeTruthy()
    expect(screen.getAllByText(total).length).toBeGreaterThan(0)
    expect(screen.getByRole("button", { name: "¿Tienes un código promocional?" })).toBeTruthy()
    expect(screen.getByText("Pagas un solo envío, lleves las cajas que lleves a la misma dirección.")).toBeTruthy()
  })

  it("delivers 5 boxes for free in Bogotá, whatever the date", async () => {
    act(() => useCheckoutStore.getState().setQuantity(5))
    const u = await renderForm()
    await typeCity(u, "Bogotá")
    await u.click(screen.getByLabelText(/Otra fecha/))
    expect(screen.getByText("Desde 5 cajas, el envío en Bogotá es gratis.")).toBeTruthy()
    expect(screen.getAllByText("$974.500").length).toBeGreaterThan(1) // caja y total iguales
  })

  it("asks to write for 5 boxes outside Bogotá and blocks payment", async () => {
    act(() => useCheckoutStore.getState().setQuantity(5))
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { city: "Chía" })
    expect(screen.getByRole("status").textContent).toContain("lo coordinamos contigo")
    expect(whatsappText()).toContain("5 Vivabox")
    await u.click(payButton())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("offers neither today nor another date above 10 boxes", async () => {
    act(() => useCheckoutStore.getState().setQuantity(11))
    const u = await renderForm()
    await typeCity(u, "Bogotá")
    expect(document.querySelectorAll('input[name="speed"]')).toHaveLength(1)
    expect(screen.getByText("¿Las necesitas antes? Escríbenos")).toBeTruthy()
    expect(screen.getByText("En 3–4 días")).toBeTruthy()
  })

  it("lists the free route, then today, then another date", async () => {
    const u = await renderForm()
    await typeCity(u, "Bogotá")
    const names = [...document.querySelectorAll('input[name="speed"]')].map((i) => i.closest("label")!.textContent)
    expect(names[0]).toContain("Gratis")
    expect(names[1]).toContain("Hoy mismo")
    expect(names[2]).toContain("Otra fecha")
  })

  it("lands another date on a paid day, and sends the one picked", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u)
    await u.click(screen.getByLabelText(/Otra fecha/))
    const picked = useCheckoutStore.getState().exactDate
    expect(picked).not.toBe("")
    expect(isFreeRunDate(picked)).toBe(false)

    await u.click(screen.getByRole("button", { name: "sábado 28" }))
    expect(screen.getByText("+$15.800")).toBeTruthy()
    await u.click(payButton())
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(startRequest().delivery).toEqual({ type: "physical", speed: "exact_day", date: "2026-11-28" })
  })

  it("offers WhatsApp for a city outside the zone, without address or names, and blocks payment", async () => {
    act(() => useCheckoutStore.getState().setQuantity(2))
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { city: "Medellín" })
    expect(screen.getByRole("status").textContent).toContain("Por ahora solo enviamos en Bogotá y Cundinamarca.")
    const text = whatsappText()
    expect(text).toContain("2 Vivabox")
    expect(text).toContain("Medellín (Antioquia)")
    expect(text).not.toMatch(/Ana|Cra 7|3001234567|\$/)
    await u.click(payButton())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("moves an address typed in the city field to the address field", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    await u.clear(cityInput())
    await u.type(cityInput(), "Avenida Calle 26 # 19B- 95")
    await u.tab()
    expect(cityInput().value).toBe("")
    expect(useCheckoutStore.getState().address).toBe("Avenida Calle 26 # 19B-95")
    expect((screen.getByLabelText("Número del cruce") as HTMLInputElement).value).toBe("19B")
    expect(screen.getAllByRole("status").map((n) => n.textContent).join(" ")).toContain("¿En qué ciudad queda?")
    await u.click(screen.getByRole("button", { name: "Es en Bogotá" }))
    expect(cityInput().value).toBe("Bogotá")
  })

  it("only explains when the address field is already filled", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("En mi dirección"))
    await typeStreet(u, "Carrera 7 # 1-2")
    await u.clear(cityInput())
    await u.type(cityInput(), "Avenida Calle 26 # 19B- 95")
    await u.tab()
    expect(cityInput().value).toBe("Avenida Calle 26 # 19B- 95")
    expect(screen.getByRole("status").textContent).toContain("Parece una dirección")
    expect(screen.getByRole("status").textContent).not.toContain("No reconocemos")
  })

  it("blocks an unrecognised city and offers WhatsApp", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { city: "Xyzzy" })
    expect(screen.getByRole("status").textContent).toContain("No reconocemos esa ciudad")
    expect(whatsappText()).toContain("«Xyzzy»")
    await u.click(payButton())
    expect(screen.getAllByText(/una ciudad de la lista/)[0]).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("<CheckoutStep /> — summary", () => {
  it("shows no benefit line without a code", () => {
    render(<CheckoutStep box={box} />)
    const summary = screen.getAllByText("Vivabox × 1").find((el) => el.closest(".vb-card"))!.closest(".vb-card")!
    expect(within(summary as HTMLElement).getByText("$199.000")).toBeTruthy()
    expect(screen.queryByText("Beneficio")).toBeNull()
  })
})

describe("<CheckoutStep /> — logo de l'entreprise", () => {
  it("prefills quantity and logo from the link and shows the logo total", async () => {
    window.history.replaceState(null, "", "/checkout/vivabox?cantidad=13&logo=1")
    render(<CheckoutStep box={box} />)
    expect(screen.getByText("Vivabox × 13", { selector: "p" })).toBeTruthy()
    expect((screen.getByLabelText("Con el logo de tu empresa") as HTMLInputElement).checked).toBe(true)
    expect(screen.getAllByText("$2.587.000").length).toBeGreaterThan(0)
    expect(screen.getByText("En máximo 10 días")).toBeTruthy()
    window.history.replaceState(null, "", "/")
  })

  it("does not offer the logo under 5 boxes", () => {
    act(() => useCheckoutStore.getState().setQuantity(4))
    render(<CheckoutStep box={box} />)
    expect(screen.queryByLabelText("Con el logo de tu empresa")).toBeNull()
  })
})

describe("<CheckoutStep /> — logo sous 10 box", () => {
  it("explains the missing express options by the logo, not by the quantity", async () => {
    const u = user()
    act(() => useCheckoutStore.getState().setQuantity(6))
    render(<CheckoutStep box={box} />)
    await u.click(screen.getByLabelText("Con el logo de tu empresa"))
    expect(screen.getByText(/Con logo no hay entrega hoy mismo/)).toBeTruthy()
  })
})

describe("<CheckoutStep /> — email mal écrit", () => {
  it("says so under the button and sends nothing", async () => {
    const u = user()
    render(<CheckoutStep box={box} />)
    await fillSelf(u, { email: "ana@example" })
    await u.click(payButton())
    expect(screen.getAllByText(/un email válido/).length).toBeGreaterThan(0)
    expect(startRequest()).toBeNull()
  })
})
