import { describe, expect, it } from "vitest"
import { MUNICIPIOS_BY_DEPARTMENT } from "@/data/municipios"
import { deliveryZoneFor, resolveCity, suggestPlaces } from "./location"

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
    ["Chía, Cundinamarca, Colombia", "cundinamarca"],
    ["Usaquén", "bogota"],
    ["chia", "cundinamarca"],
    ["Zipaquirá, Cundinamarca", "cundinamarca"],
    ["zipaquira cundinamarca", "cundinamarca"],
    ["Ubaté", "cundinamarca"],
    ["Mosquera, Cundinamarca", "cundinamarca"],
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

  it("stays short and waits for two letters", () => {
    expect(suggestPlaces("a")).toEqual([])
    expect(suggestPlaces("san").length).toBe(6)
  })
})
