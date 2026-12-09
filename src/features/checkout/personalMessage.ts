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
      const lines = [`Caja ${i + 1} · Para ${caja.para}`]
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
