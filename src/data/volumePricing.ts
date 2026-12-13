// Grille des prix dégressifs, source unique : /empresas, sa FAQ, la fiche box,
// le checkout (affichage) et le serveur (api/checkout/start) la lisent.
// Vivabox n'a qu'une box : le premier palier est son prix.

import { boxes } from "./boxes"

export const PRICE_TIERS = [
  { min: 1, max: 4, unitPrice: boxes[0].price, unitPriceWithLogo: 209900 },
  { min: 5, max: 19, unitPrice: 194900, unitPriceWithLogo: 199000 },
  // Dès 20 box, le logo est sans supplément.
  { min: 20, max: 99, unitPrice: 189900, unitPriceWithLogo: 189900 },
] as const

// Au-delà, le devis se fait par WhatsApp.
export const MAX_ONLINE_QUANTITY = PRICE_TIERS[PRICE_TIERS.length - 1].max

// En ligne, le logo se demande à partir de cette quantité (envoi à Bogotá
// gratuit, voir delivery.ts). En dessous, on passe par WhatsApp.
export const LOGO_MIN_BOXES = 5

export function hasLogo(quantity: number, withLogo: boolean): boolean {
  return withLogo && quantity >= LOGO_MIN_BOXES
}

export function unitPriceFor(quantity: number, withLogo = false): number {
  const tier = PRICE_TIERS.find((t) => quantity <= t.max) ?? PRICE_TIERS[PRICE_TIERS.length - 1]
  return withLogo ? tier.unitPriceWithLogo : tier.unitPrice
}

export function subtotalFor(quantity: number, withLogo = false): number {
  return unitPriceFor(quantity, withLogo) * quantity
}

export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1
  return Math.min(MAX_ONLINE_QUANTITY, Math.max(1, Math.trunc(quantity)))
}
