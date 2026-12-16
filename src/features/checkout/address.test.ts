import { describe, expect, it } from "vitest"

import { deliveryDetails, parseStreet, standardizeAddress } from "./address"

describe("parseStreet", () => {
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
    ["cll 93a 47 15", "Calle 93A # 47-15", ""],
    ["cll 93 a no 47 15", "Calle 93A # 47-15", ""],
    ["Calle 93 No 47-15", "Calle 93 # 47-15", ""],
    ["calle 93 n 47 15", "Calle 93 # 47-15", ""],
    ["Calle 23 A bis # 50 - 12 sur", "Calle 23A Bis # 50-12 Sur", ""],
  ])("%s", (input, line, rest) => {
    expect(parseStreet(input)).toEqual({ line, rest })
  })

  it.each(["Km 11 via Siberia-Tenjo. Conjunto Meridor", "Vereda El Salitre, casa 3", "Villa Rosa 3", "Calle 7", "Manzana 4 casa 12"])(
    "no adivina: %s",
    (input) => expect(parseStreet(input)).toBeNull()
  )
})

describe("standardizeAddress", () => {
  it.each([
    ["cll 93a 47 15", "", "Calle 93A # 47-15", ""],
    ["calle 127 B 19 60 apt 205", "", "Calle 127B # 19-60", "apt 205"],
    ["calle 127 B 19 60 apt 205", "Torre 2", "calle 127 B 19 60 apt 205", "Torre 2"],
    ["CL 128 A 72 50 AGRUPACION ANTIGUA", "", "CL 128 A 72 50 AGRUPACION ANTIGUA", ""],
    ["Vereda La Balsa", "", "Vereda La Balsa", ""],
  ])("%s (apto: « %s »)", (address, complement, expected, expectedComplement) => {
    expect(standardizeAddress(address, complement)).toEqual({ address: expected, complement: expectedComplement })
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
