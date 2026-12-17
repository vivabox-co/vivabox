"use client"

// El cuadrado del mensaje, igual al que se imprime en la etiqueta. Misma
// composición que Raoul (web/src/components/CarteMensaje.tsx) y que la app
// (app/r/[id]/cartaCuadrada.ts): si cambia en uno, cambia en los tres.

import { useLayoutEffect, useRef } from "react"
import { coveredByYourGrace } from "@/lib/fonts"
import { ajustarCarta } from "@/features/checkout/cartaCuadrada"
import Corazon from "./Corazon"

type Props = {
  // Nombre de quien recibe, solo si el comprador lo escribió para esta tarjeta.
  para?: string
  mensaje: string
  // Firma sin el corazón.
  firma: string
  corazon: boolean
  placeholder: string
  className?: string
}

export default function CartaCuadrada({ para = "", mensaje, firma, corazon, placeholder, className = "" }: Props) {
  const zoneRef = useRef<HTMLDivElement>(null)
  const nombre = para.trim().split(/\s+/)[0] ?? ""
  const vacio = mensaje.trim().length === 0

  useLayoutEffect(() => {
    const zone = zoneRef.current
    if (!zone) return
    const ajustar = () => ajustarCarta(zone)
    ajustar()
    document.fonts?.ready.then(ajustar)
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(ajustar)
    observer.observe(zone)
    return () => observer.disconnect()
  }, [nombre, mensaje, firma, corazon, placeholder])

  return (
    <div className={`relative w-full aspect-square [container-type:inline-size] ${coveredByYourGrace.className} ${className}`}>
      <div
        ref={zoneRef}
        className="absolute inset-x-[5.9%] inset-y-[6.9%] flex flex-col justify-center text-center leading-[1.3]"
      >
        <div data-texto className="shrink-0">
          {nombre && (
            <div data-para className="text-left [overflow-wrap:anywhere]">
              <span>{`${nombre},`}</span>
            </div>
          )}
          <p className={`whitespace-pre-wrap break-words [text-wrap:balance] ${vacio ? "opacity-40" : ""}`}>
            {vacio ? placeholder : mensaje.trim()}
          </p>
          {(firma || corazon) && (
            <div data-firma className="mt-[0.3em] flex items-center justify-end gap-[0.3em] text-right whitespace-nowrap">
              <span>{firma}</span>
              {corazon && <Corazon />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
