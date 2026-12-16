// Dirección colombiana: vía + número # cruce - placa (« Calle 114A # 15B-39 »).
// La persona la escribe en un solo campo; si se entiende, la llevamos a ese
// formato (lo leen Google Maps, el mensajero y la transportadora).

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

// « 114 a » → « 114A », « 23a bis » → « 23A Bis ». Un nombre (Jiménez) solo se capitaliza.
function formatViaNumber(value: string): string {
  const text = value.replace(/#/g, " ").replace(/\s+/g, " ").trim()
  if (!/^\d/.test(text)) return text.split(" ").map((w) => (w.length > 2 ? capitalize(w) : w)).join(" ")
  return text
    .replace(/^(\d+) ?([a-z]{1,2})(?![a-z])/i, (_, n, letter) => `${n}${letter.toUpperCase()}`)
    .replace(/ ?\b(bis|sur|este|norte|oeste)\b/gi, (_, w) => ` ${capitalize(w)}`)
    .replace(/(Bis) ([a-z])(?![a-z])/i, (_, bis, letter) => `${bis} ${letter.toUpperCase()}`)
}

// Abreviaturas corrientes. Las más largas primero.
const VIA_ALIASES: [string, string][] = [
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
// La letra puede ir separada (« 127 B »), pero un « no » antes de un número es separador.
const LETTER = "(?:(?! (?:no|nro|n)\\.? ?\\d) ?[a-z]{1,2}(?![a-z]))?"
const NUMBER = `\\d+${LETTER}(?: ?bis(?![a-z])(?: ?[a-z](?![a-z]))?)?${SUFFIX}`
const SEPARATOR = "(?:# ?|(?:no|n[°º]?|nro|numero|número)\\.? ?(?=\\d))?"

// null si no se entiende: nunca se adivina.
export function parseStreet(input: string): { line: string; rest: string } | null {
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
    const [numero, cruce, placa] = body.slice(1, 4).map(formatViaNumber)
    return {
      line: `${via} ${numero} # ${cruce}-${placa}`,
      rest: body[4].replace(/^[\s,.;·-]+/, ""),
    }
  }
  return null
}

const COMPLEMENT = /^(apto|apt|apartamento|torre|int|interior|bloque|casa|conjunto|edificio|of|oficina|piso|local)(?![a-záéíóúñ])/i

// Lo que se guarda al salir del campo. Si sobra algo que no es claramente un
// apartamento (o ya hay uno escrito), no se toca nada.
export function standardizeAddress(address: string, complement: string): { address: string; complement: string } {
  const parsed = parseStreet(address)
  if (!parsed) return { address, complement }
  if (!parsed.rest) return { address: parsed.line, complement }
  if (!complement.trim() && COMPLEMENT.test(parsed.rest)) return { address: parsed.line, complement: parsed.rest }
  return { address, complement }
}

export function deliveryDetails({ complement, barrio, notes }: { complement: string; barrio: string; notes: string }): string {
  const area = barrio.trim()
  return [complement.trim(), area && (/^barrio\b/i.test(area) ? area : `Barrio ${area}`), notes.trim()]
    .filter(Boolean)
    .join(" · ")
}
