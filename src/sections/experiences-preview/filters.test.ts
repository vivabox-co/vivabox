import { describe, expect, it } from "vitest"
import { applyFilters, compactPeople, examplesLabel, NO_FILTERS } from "./filters"

const exp = (title: string, format: string, city: string) => ({ title, format, city, category: "aventura" })
const all = [
  exp("solo-bogota", "solo", "Bogotá D.C."),
  exp("duo-fuera", "duo", "La Calera"),
  exp("ambos-fuera", "solo o duo", "Útica"),
]
const titles = (f: Parameters<typeof applyFilters>[1]) => applyFilters(all, f).map((e) => e.title)

describe("experience filters", () => {
  it("keeps everything without filters", () => {
    expect(titles(NO_FILTERS)).toHaveLength(3)
  })

  it("shows a 1-2 experience under both 1 and 2 people", () => {
    expect(titles({ people: "1", place: "all" })).toEqual(["solo-bogota", "ambos-fuera"])
    expect(titles({ people: "2", place: "all" })).toEqual(["duo-fuera", "ambos-fuera"])
  })

  it("splits Bogotá from the rest, and combines with people", () => {
    expect(titles({ people: "all", place: "bogota" })).toEqual(["solo-bogota"])
    expect(titles({ people: "all", place: "fuera" })).toEqual(["duo-fuera", "ambos-fuera"])
    expect(titles({ people: "2", place: "bogota" })).toEqual([])
  })

  it("formats the card count and the results label", () => {
    expect([compactPeople("solo"), compactPeople("duo"), compactPeople("solo o duo"), compactPeople("")]).toEqual(["1", "2", "1-2", null])
    expect([examplesLabel(1), examplesLabel(16)]).toEqual(["1 ejemplo", "16 ejemplos"])
  })
})
