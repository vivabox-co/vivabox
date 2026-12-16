import { formatCity } from "@/data/categories"
import type { Experience } from "@/types/experience"

export type People = "all" | "1" | "2"
export type Place = "all" | "bogota" | "fuera"
export type Filters = { people: People; place: Place }

export const NO_FILTERS: Filters = { people: "all", place: "all" }

// Order of the tabs and of the category rows.
export const CATEGORIES = [
  { key: "aventura", label: "Aventura" },
  { key: "bienestar", label: "Bienestar" },
  { key: "gastronomia", label: "Gastronomía" },
  { key: "cultura", label: "Cultura" },
  { key: "estancias", label: "Estancias" },
]

// Compact count shown on the cards, next to the Users icon: "1", "2" or "1-2".
export function compactPeople(format?: string): string | null {
  const key = (format || "").trim().toLowerCase()
  if (key === "solo") return "1"
  if (key === "duo") return "2"
  if (key === "solo o duo") return "1-2"
  return null
}

export function applyFilters(experiences: Experience[], { people, place }: Filters): Experience[] {
  return experiences.filter((exp) => {
    // "1-2" belongs to both "1 persona" and "2 personas".
    if (people !== "all" && !compactPeople(exp.format)?.includes(people)) return false
    if (place !== "all") {
      const city = formatCity(exp.city)
      if (!city || (city === "Bogotá") !== (place === "bogota")) return false
    }
    return true
  })
}

export const examplesLabel = (n: number) => `${n} ${n === 1 ? "ejemplo" : "ejemplos"}`
