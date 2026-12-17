export const MESSAGE_MAX_LENGTH = 200
export const SIGNATURE_MAX_LENGTH = 30
export const PARA_MAX_LENGTH = 40

// Le coeur optionnel est stocké dans la signature elle-même (message_de), pour
// ne pas ajouter de colonne : "Camilo ♡".
export const HEART = "♡"

// Le champ message n'a pas de maxLength natif : un collage trop long serait
// coupé en silence. On laisse dépasser, on surligne l'excédent et on bloque
// l'enregistrement tant que le message ne rentre pas.
export function messageOverflow(mensaje: string): number {
  return Math.max(0, mensaje.length - MESSAGE_MAX_LENGTH)
}

export function signatureText(firma: string, corazon: boolean): string {
  return `${firma.trim()}${corazon ? ` ${HEART}` : ""}`.trim()
}

// Un mensaje par caja (commande de plusieurs boîtes, « Personalizar cada
// caja ») : stocké dans ventas.message_cajas, dans l'ordre des boîtes.
export type CajaMensaje = { para: string; mensaje: string; de: string }

// Texte lisible de toutes les boîtes, écrit aussi dans ventas.message_mensaje :
// les outils de l'équipe (Raoul) n'affichent que cette colonne, avec les sauts
// de ligne. Une boîte sans message part sans carte.
export function cajasSummaryText(cajas: CajaMensaje[]): string {
  return cajas
    .map((caja, i) => {
      // Vivabox digital: el nombre es opcional.
      const lines = [caja.para ? `Caja ${i + 1} · Para ${caja.para}` : `Caja ${i + 1}`]
      if (caja.mensaje) {
        lines.push(caja.mensaje)
        if (caja.de) lines.push(`— ${caja.de}`)
      } else {
        lines.push("(sin tarjeta)")
      }
      return lines.join("\n")
    })
    .join("\n\n")
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

// Nettoie la liste reçue du navigateur (une entrée par boîte). Une boîte sans
// message part sans carte, donc sans signature.
export function cleanCajas(raw: unknown[]): CajaMensaje[] {
  return raw.map(item => {
    const caja = (item ?? {}) as Record<string, unknown>
    const text = cleanText(caja.mensaje, MESSAGE_MAX_LENGTH)
    return {
      para: cleanText(caja.para, PARA_MAX_LENGTH),
      mensaje: text,
      de: text ? cleanText(caja.de, SIGNATURE_MAX_LENGTH + 2) : "",
    }
  })
}

// Inverse de signatureText : sépare la signature enregistrée ("Camilo ♡") en
// nom et cœur, pour pré-remplir le formulaire.
export function splitSignature(de: string): { firma: string; corazon: boolean } {
  const corazon = de.trim().endsWith(HEART)
  const firma = corazon ? de.trim().slice(0, -HEART.length).trim() : de.trim()
  return { firma, corazon }
}
