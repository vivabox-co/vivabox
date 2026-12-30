import { describe, expect, it } from "vitest"
import { MUNICIPIOS_BY_DEPARTMENT } from "@/data/municipios"
import { deliveryZoneFor, looksLikeAddress, resolveCity, splitAddressFromCity, suggestPlaces } from "./location"

describe("municipality data", () => {
  it("has the 116 municipalities of Cundinamarca and keeps Bogotá apart", () => {
    expect(MUNICIPIOS_BY_DEPARTMENT.Cundinamarca.split("|")).toHaveLength(116)
    const total = Object.values(MUNICIPIOS_BY_DEPARTMENT).join("|").split("|").length
    expect(total).toBe(1121)
  })
})

describe("deliveryZoneFor", () => {
  it.each([
    ["Bogotá", "bogota"],
    ["bogota d.c.", "bogota"],
    ["Suba", "bogota"],
    ["Bogotá, Colombia", "bogota"],
    ["Bogotá D.C., Colombia", "bogota"],
    ["Suba, Bogotá", "bogota"],
    ["Santa Fe de Bogotá", "bogota"],
    ["Chía, Cundinamarca, Colombia", "cercana"],
    ["Usaquén", "bogota"],
    ["chia", "cercana"],
    ["Zipaquirá, Cundinamarca", "alejada"],
    ["zipaquira cundinamarca", "alejada"],
    ["Ubaté", "cundinamarca"],
    ["Tibirita", "cundinamarca"],
    ["Mosquera, Cundinamarca", "cercana"],
    ["Mosquera, Nariño", null],
    ["Mosquera", null],
    ["Medellín", null],
    ["Cali", null],
    ["asdfgh", null],
    ["", null],
  ])("%s → %s", (input, zone) => {
    expect(deliveryZoneFor(input)).toBe(zone)
  })
})

describe("resolveCity", () => {
  it("asks to choose when a name exists in several departments", () => {
    expect(resolveCity("Mosquera").status).toBe("ambiguous")
    expect(resolveCity("San Francisco").status).toBe("ambiguous")
  })

  it("recognises a city outside the delivery zone", () => {
    expect(resolveCity("medellin")).toMatchObject({ status: "found", place: { department: "Antioquia", zone: "outside" } })
  })

  it("accepts a name split in two, only when a single place fits", () => {
    expect(resolveCity("Tibi Rita")).toMatchObject({ status: "found", place: { label: "Tibirita, Cundinamarca" } })
    expect(resolveCity("Mos quera").status).toBe("ambiguous")
  })

  it("never takes a wrong department for the right one", () => {
    expect(resolveCity("Tibirita, Boyacá").status).toBe("unknown")
  })

  it("tells apart nothing typed and something unknown", () => {
    expect(resolveCity("  ").status).toBe("empty")
    expect(resolveCity("Xyz").status).toBe("unknown")
  })
})

describe("suggestPlaces", () => {
  it("lists Cundinamarca before other departments", () => {
    expect(suggestPlaces("mosquera").map((p) => p.label)).toEqual(["Mosquera, Cundinamarca", "Mosquera, Nariño"])
  })

  it("puts Bogotá first for the name of one of its localidades", () => {
    expect(suggestPlaces("Suba")[0].label).toBe("Bogotá")
  })

  it("finds a city by a later word of its official name", () => {
    expect(suggestPlaces("cúcu").map((p) => p.name)).toContain("San José de Cúcuta")
  })

  it("proposes the right place when the department is wrong", () => {
    expect(suggestPlaces("Tibirita, Boyacá").map((p) => p.label)).toEqual(["Tibirita, Cundinamarca"])
  })

  it("stays short and waits for two letters", () => {
    expect(suggestPlaces("a")).toEqual([])
    expect(suggestPlaces("san").length).toBe(6)
  })
})

describe("looksLikeAddress", () => {
  it.each(["Avenida Calle 26 # 19B- 95", "Carrera 71D # 1-14 Sur", "Cra 7 No. 45-10", "cl 80 12 34", "Diagonal 40 A 12-3"])(
    "recognises %s",
    (v) => expect(looksLikeAddress(v)).toBe(true)
  )
  it.each(["Bogotá", "Chía", "Calle Larga", "Avenida Boyacá", "", null])("ignores %s", (v) =>
    expect(looksLikeAddress(v)).toBe(false)
  )
})

describe("splitAddressFromCity", () => {
  it("keeps the whole text as address when no city is written", () => {
    expect(splitAddressFromCity("Avenida Calle 26 # 19B- 95")).toEqual({ address: "Avenida Calle 26 # 19B- 95", city: "" })
  })
  it("takes the city when it is written after a comma", () => {
    expect(splitAddressFromCity("Calle 26 # 19-95, Bogotá")).toEqual({ address: "Calle 26 # 19-95", city: "Bogotá" })
    expect(splitAddressFromCity("Carrera 5 # 10-20, Chía")).toEqual({ address: "Carrera 5 # 10-20", city: "Chía, Cundinamarca" })
  })
  it("takes Bogotá written at the end without a comma", () => {
    expect(splitAddressFromCity("Calle 26 # 19-95 Bogotá D.C.")).toEqual({ address: "Calle 26 # 19-95", city: "Bogotá" })
  })
})
