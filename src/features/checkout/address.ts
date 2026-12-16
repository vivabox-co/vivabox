// Dirección colombiana: vía + número # cruce - placa (« Calle 114A # 15B-39 »).
// La línea de la calle queda sola en delivery_direccion (la leen Google Maps, el
// mensajero y la transportadora); apartamento, barrio e indicaciones van aparte.

export const VIA_TYPES = [
  "Calle", "Carrera", "Avenida Calle", "Avenida Carrera",
  "Avenida", "Diagonal", "Transversal", "Circular",
] as const

export type StreetDraft = {
  // true: la persona escribe la dirección a su manera (vereda, kilómetro…).
  free: boolean
  via: string
  numero: string
  cruce: string
  placa: string
  text: string // solo en modo libre
}

export const EMPTY_STREET: StreetDraft = { free: false, via: "", numero: "", cruce: "", placa: "", text: "" }

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

// « 114 a » → « 114A », « 23a bis » → « 23A Bis ». Un nombre (Jiménez) solo se capitaliza.
export function formatViaNumber(value: string): string {
  const text = value.replace(/#/g, " ").replace(/\s+/g, " ").trim()
  if (!/^\d/.test(text)) return text.split(" ").map((w) => (w.length > 2 ? capitalize(w) : w)).join(" ")
  return text
    .replace(/^(\d+) ?([a-z]{1,2})(?![a-z])/i, (_, n, letter) => `${n}${letter.toUpperCase()}`)
    .replace(/ ?\b(bis|sur|este|norte|oeste)\b/gi, (_, w) => ` ${capitalize(w)}`)
    .replace(/(Bis) ([a-z])(?![a-z])/i, (_, bis, letter) => `${bis} ${letter.toUpperCase()}`)
}

// Vacía mientras falte una parte: así el formulario sabe que está incompleta.
export function streetLine(street: StreetDraft): string {
  if (street.free) return street.text
  const numero = formatViaNumber(street.numero)
  const cruce = formatViaNumber(street.cruce)
  const placa = formatViaNumber(street.placa.replace(/^\s*-/, ""))
  if (!street.via || !numero || !cruce || !placa) return ""
  return `${street.via} ${numero} # ${cruce}-${placa}`
}

// Abreviaturas corrientes. Las más largas primero.
const VIA_ALIASES: [string, (typeof VIA_TYPES)[number]][] = [
  ["avenida carrera|av\\.? carrera|av\\.? cra|av\\.? kr|ak", "Avenida Carrera"],
  ["avenida calle|av\\.? calle|av\\.? cll|av\\.? cl|ac", "Avenida Calle"],
  ["avenida|avda|av", "Avenida"],
  ["calle|cll|cl", "Calle"],
  ["carrera|cra|crr|kra|kr|cr", "Carrera"],
  ["diagonal|diag|dg", "Diagonal"],
  ["transversal|transv|tv|tr", "Transversal"],
  ["circular|circ", "Circular"],
]

const SUFFIX = "(?: ?(?:sur|este|norte|oeste)(?![a-z]))?"
const NUMBER = `\\d+(?: ?[a-z]{1,2}(?![a-z]))?(?: ?bis(?![a-z])(?: ?[a-z](?![a-z]))?)?${SUFFIX}`
const SEPARATOR = "(?:# ?|(?:no|n[°º]|nro|numero|número)\\.? ?(?=\\d))?"

export type ParsedStreet = Pick<StreetDraft, "via" | "numero" | "cruce" | "placa"> & { rest: string }

// Reparte una dirección escrita de corrido (pegada o autocompletada). null si no
// se entiende: entonces se conserva tal cual, nunca se adivina.
export function parseStreet(input: string): ParsedStreet | null {
  const text = input.replace(/\s+/g, " ").trim()
  for (const [aliases, via] of VIA_ALIASES) {
    const head = new RegExp(`^(?:${aliases})(?![a-záéíóúñ])\\.? ?`, "i").exec(text)
    if (!head) continue
    // Solo las avenidas tienen nombre en vez de número.
    const first = via.startsWith("Avenida") ? `${NUMBER}|[a-záéíóúñ][a-záéíóúñ .]*?(?= ?(?:#|\\d))` : NUMBER
    const body = new RegExp(
      `^(${first}) ?${SEPARATOR}(${NUMBER})(?: ?[-–] ?| )(\\d+[a-z]?(?![a-z\\d])${SUFFIX})(.*)$`,
      "i"
    ).exec(text.slice(head[0].length))
    if (!body) return null
    const [, numero, cruce, placa, rest] = body
    return {
      via,
      numero: formatViaNumber(numero),
      cruce: formatViaNumber(cruce),
      placa: formatViaNumber(placa),
      rest: rest.replace(/^[\s,.;·-]+/, ""),
    }
  }
  return null
}

// Borrador a partir de un texto ya guardado (o escrito en modo libre).
export function draftFromText(text: string): StreetDraft {
  if (!text.trim()) return EMPTY_STREET
  const parsed = parseStreet(text)
  if (!parsed || parsed.rest) return { ...EMPTY_STREET, free: true, text }
  const { via, numero, cruce, placa } = parsed
  return { ...EMPTY_STREET, via, numero, cruce, placa }
}

export function deliveryDetails({ complement, barrio, notes }: { complement: string; barrio: string; notes: string }): string {
  const area = barrio.trim()
  return [complement.trim(), area && (/^barrio\b/i.test(area) ? area : `Barrio ${area}`), notes.trim()]
    .filter(Boolean)
    .join(" · ")
}
