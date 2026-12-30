// Reconoce la ciudad escrita en el checkout y deduce la zona de envío. La usan
// el checkout (sugerencias y precio) y el servidor (api/checkout/start), que
// nunca cree en una zona enviada por el cliente.

import { MUNICIPIOS_BY_DEPARTMENT } from "@/data/municipios"
import { ZONE_MUNICIPIOS, isZoneOpen, type DeliveryZone } from "./delivery"

export type Place = {
  name: string
  department: string
  // Texto que se guarda al elegirlo en la lista.
  label: string
  zone: DeliveryZone | "outside"
}

export type CityResolution =
  | { status: "empty" | "ambiguous" | "unknown" }
  | { status: "found"; place: Place }

const BOGOTA: Place = { name: "Bogotá", department: "Bogotá D.C.", label: "Bogotá", zone: "bogota" }

const BOGOTA_ALIASES = [
  "Bogotá D.C.", "Bogotá DC", "Santafé de Bogotá",
  // localidades
  "Usaquén", "Chapinero", "Santa Fe", "San Cristóbal", "Usme", "Tunjuelito", "Bosa", "Kennedy",
  "Fontibón", "Engativá", "Suba", "Barrios Unidos", "Teusaquillo", "Los Mártires", "Antonio Nariño",
  "Puente Aranda", "La Candelaria", "Rafael Uribe Uribe", "Ciudad Bolívar", "Sumapaz",
]

// Nombres de uso corriente que difieren del oficial.
const MUNICIPIO_ALIASES: Record<string, string> = {
  "Villa de San Diego de Ubaté, Cundinamarca": "Ubaté",
  "Santiago de Cali, Valle del Cauca": "Cali",
  "Cartagena de Indias, Bolívar": "Cartagena",
  "San José de Cúcuta, Norte de Santander": "Cúcuta",
}

function zoneOf(name: string, department: string): Place["zone"] {
  if (department === "Cundinamarca") {
    if (ZONE_MUNICIPIOS.cercana.includes(name)) return "cercana"
    if (ZONE_MUNICIPIOS.alejada.includes(name)) return "alejada"
  }
  const far = department === "Cundinamarca" ? "cundinamarca" : "nacional"
  return isZoneOpen(far) ? far : "outside"
}

export function normalizePlace(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

type Entry = {
  place: Place
  names: string[] // nombre y alias, normalizados
  keys: string[] // lo que cuenta como coincidencia exacta
}

function entry(place: Place, aliases: string[]): Entry {
  const names = [place.name, ...aliases].map(normalizePlace)
  const department = normalizePlace(place.department)
  return { place, names, keys: [...names, ...names.map((n) => `${n} ${department}`)] }
}

// Bogotá primero, luego Cundinamarca, luego el resto: es el orden de las sugerencias.
const ENTRIES: Entry[] = [
  entry(BOGOTA, BOGOTA_ALIASES),
  ...Object.entries(MUNICIPIOS_BY_DEPARTMENT)
    .sort(([a], [b]) => Number(b === "Cundinamarca") - Number(a === "Cundinamarca"))
    .flatMap(([department, names]) =>
      names.split("|").map((name) => {
        const label = `${name}, ${department}`
        const alias = MUNICIPIO_ALIASES[label]
        return entry({ name, department, label, zone: zoneOf(name, department) }, alias ? [alias] : [])
      })
    ),
]

// « Tibi Rita » → « tibirita ».
const compact = (value: string) => value.replaceAll(" ", "")

export function resolveCity(input: string | null | undefined): CityResolution {
  const query = normalizePlace(input ?? "").replace(/ colombia$/, "")
  if (!query) return { status: "empty" }

  const matches = ENTRIES.filter((e) => e.keys.includes(query))
  if (matches.length === 1) return { status: "found", place: matches[0].place }
  if (matches.length) return { status: "ambiguous" }
  // « Suba, Bogotá » y similares: ningún otro municipio lleva « Bogotá ».
  if (/\bbogota\b/.test(query)) return { status: "found", place: BOGOTA }
  // Mal separado: solo si queda un único lugar en todo el país.
  const joined = ENTRIES.filter((e) => e.keys.some((k) => compact(k) === compact(query)))
  if (joined.length === 1) return { status: "found", place: joined[0].place }
  return { status: joined.length ? "ambiguous" : "unknown" }
}

const DEPARTMENTS = Object.keys(MUNICIPIOS_BY_DEPARTMENT).map(normalizePlace)

export function suggestPlaces(input: string, limit = 6): Place[] {
  const query = normalizePlace(input)
  const found = placesMatching(query, limit)
  if (found.length) return found
  // Departamento equivocado (« Tibirita, Boyacá »): se propone el lugar correcto.
  const department = DEPARTMENTS.find((d) => query.endsWith(` ${d}`))
  return department ? placesMatching(query.slice(0, -department.length - 1), limit) : []
}

function placesMatching(query: string, limit: number): Place[] {
  if (query.length < 2) return []

  // 0: coincidencia exacta, 1: empieza así, 2: contiene una palabra que empieza así.
  const rank = (e: Entry) => {
    if (e.keys.includes(query)) return 0
    if (e.keys.some((k) => k.startsWith(query))) return 1
    if (e.names.some((n) => n.includes(` ${query}`))) return 2
    return 3
  }

  return ENTRIES.map((e) => ({ place: e.place, rank: rank(e) }))
    .filter((r) => r.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((r) => r.place)
}

// Zona de envío de la ciudad escrita; null si no permite pagar.
export function deliveryZoneFor(input: string | null | undefined): DeliveryZone | null {
  const result = resolveCity(input)
  return result.status === "found" && result.place.zone !== "outside" ? result.place.zone : null
}

// ¿Lo escrito en el campo « ciudad » es en realidad una dirección? Pasa a menudo:
// ese campo es el primero del formulario. Hace falta una vía y un número
// (« Avenida Calle 26 # 19B-95 »), así « Calle Larga » o « Avenida Boyacá » no cuentan.
const STREET_WORDS = /\b(calle|cl|carrera|cra|cr|kr|kra|avenida|av|avda|ak|ac|diagonal|diag|dg|transversal|trans|tv|autopista|circular|via)\b/

export function looksLikeAddress(input: string | null | undefined): boolean {
  const raw = input ?? ""
  if (!/\d/.test(raw)) return false
  if (/#|\bn[oº°]\.?\s*\d/i.test(raw)) return true
  return STREET_WORDS.test(normalizePlace(raw))
}

// Separa « Calle 26 # 19B-95, Bogotá » en dirección y ciudad. La ciudad solo se
// toma cuando está escrita; nunca se adivina por el nombre de la calle (« Calle 26 »
// existe en muchas ciudades).
export function splitAddressFromCity(input: string): { address: string; city: string } {
  const text = input.trim()
  const comma = text.lastIndexOf(",")
  if (comma > 0) {
    const tail = resolveCity(text.slice(comma + 1))
    if (tail.status === "found") return { address: text.slice(0, comma).trim(), city: tail.place.label }
  }
  const bogota = /[\s,-]+bogot[aá](\s+d\.?\s?c\.?)?\s*$/i.exec(text)
  if (bogota) return { address: text.slice(0, bogota.index).trim(), city: BOGOTA.label }
  return { address: text, city: "" }
}
