import type { GiftLink } from "./digitalGifts"

// Compartido entre la página de éxito (navegador) y el correo (servidor).

export function giftLabel(link: GiftLink, index: number, total: number) {
  const name = link.para.trim()
  return name ? `Vivabox para ${name}` : total > 1 ? `Vivabox ${index + 1}` : "Tu Vivabox"
}

export function giftShareHref(link: GiftLink) {
  const name = link.para.trim()
  const text = `${name ? `${name}, tengo` : "Tengo"} un regalo para ti 🎁\n${link.url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
