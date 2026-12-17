"use client"


import CartaCuadrada from "./CartaCuadrada"


type Props = {
  // Only when the buyer wrote a name for this card.
  para?: string
  mensaje: string
  firma: string
  corazon: boolean
  className?: string // extra classes on the card itself (e.g. a group-hover shadow)
}

// Thin cardstock edge (a lighter rim on the lit top-left side, a faint darker
// one on the bottom-right) plus a layered shadow falling bottom-right, so the
// card reads as a 2 mm piece of cardboard resting on the surface.
const CARD_RELIEF =
  "shadow-[inset_1px_1px_0_rgba(255,255,255,0.95),inset_-1px_-1px_0_rgba(24,20,15,0.07),0_0_0_0.5px_rgba(24,20,15,0.08),1px_2px_2px_rgba(24,20,15,0.12),4px_8px_14px_rgba(24,20,15,0.14),9px_16px_28px_rgba(24,20,15,0.12)] transition-shadow duration-300 motion-reduce:transition-none"

// Square card as printed in the box: same composition and same black as the
// label we print (see CartaCuadrada).
export default function MessageCardPreview({ para, mensaje, firma, corazon, className = "" }: Props) {
  return (
    <div className={`w-full max-w-[340px] mx-auto bg-[#FCFBF6] text-black ${CARD_RELIEF} ${className}`}>
      <CartaCuadrada para={para} mensaje={mensaje} firma={firma} corazon={corazon} placeholder="Tu mensaje aparecerá aquí." />
    </div>
  )
}
