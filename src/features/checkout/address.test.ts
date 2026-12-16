import { describe, expect, it } from "vitest"

import { EMPTY_STREET, deliveryDetails, draftFromText, parseStreet, streetLine } from "./address"

const line = (input: string) => {
  const parsed = parseStreet(input)
  return parsed && streetLine({ ...EMPTY_STREET, ...parsed })
}

describe("parseStreet", () => {
  // Formas reales de escribir, vistas en los pedidos.
  it.each([
    ["Cll 114a#15b-39", "Calle 114A # 15B-39", ""],
    ["CL 128 A 72 50  AGRUPACION ANTIGUA HELVETIA", "Calle 128A # 72-50", "AGRUPACION ANTIGUA HELVETIA"],
    ["calle 79 #11-45", "Calle 79 # 11-45", ""],
    ["Calle 152 # 72 -02", "Calle 152 # 72-02", ""],
    ["Av carrera 68 #5 -75", "Avenida Carrera 68 # 5-75", ""],
    ["Ak 15 # 110-18", "Avenida Carrera 15 # 110-18", ""],
    ["calle 127 B  19   60  apt 205", "Calle 127B # 19-60", "apt 205"],
    ["KR 64 23 A 10", "Carrera 64 # 23A-10", ""],
    ["Carrera 15 127b-33, Torre 4 Apto 608", "Carrera 15 # 127B-33", "Torre 4 Apto 608"],
    ["Carrera 11a este #8a-36", "Carrera 11A Este # 8A-36", ""],
    ["Cra. 31a #25B-20", "Carrera 31A # 25B-20", ""],
    ["Cra 54d #188-18 INT 06 Apt 501", "Carrera 54D # 188-18", "INT 06 Apt 501"],
    ["Avenida Jimenez 4-49", "Avenida Jimenez # 4-49", ""],
    ["cll 93 a no 47 15", "Calle 93A # 47-15", ""],
    ["Calle 23 A bis # 50 - 12 sur", "Calle 23A Bis # 50-12 Sur", ""],
  ])("%s", (input, expected, rest) => {
    expect(line(input)).toBe(expected)
    expect(parseStreet(input)!.rest).toBe(rest)
  })

  it.each(["Km 11 via Siberia-Tenjo. Conjunto Meridor", "Vereda El Salitre, casa 3", "Villa Rosa 3", "Calle 7", "Manzana 4 casa 12"])(
    "no adivina: %s",
    (input) => expect(parseStreet(input)).toBeNull()
  )
})

describe("streetLine", () => {
  it("queda vacía mientras falte una parte", () => {
    expect(streetLine({ ...EMPTY_STREET, via: "Calle", numero: "7", cruce: "11" })).toBe("")
  })

  it("en modo libre devuelve el texto tal cual", () => {
    expect(streetLine({ ...EMPTY_STREET, free: true, text: "Vereda La Balsa " })).toBe("Vereda La Balsa ")
  })
})

describe("draftFromText", () => {
  it("abre en campos guiados si se entiende entera, en libre si no", () => {
    expect(draftFromText("Cra 7 # 10-25")).toMatchObject({ free: false, via: "Carrera", numero: "7", cruce: "10", placa: "25" })
    expect(draftFromText("Km 3 vía La Calera")).toMatchObject({ free: true, text: "Km 3 vía La Calera" })
    expect(draftFromText("")).toEqual(EMPTY_STREET)
  })
})

describe("deliveryDetails", () => {
  it("junta apartamento, barrio e indicaciones sin repetir « barrio »", () => {
    expect(deliveryDetails({ complement: "Torre 2, apto 301", barrio: "Chicó", notes: "Portería" })).toBe(
      "Torre 2, apto 301 · Barrio Chicó · Portería"
    )
    expect(deliveryDetails({ complement: "", barrio: "barrio San Luis", notes: "" })).toBe("barrio San Luis")
  })
})
