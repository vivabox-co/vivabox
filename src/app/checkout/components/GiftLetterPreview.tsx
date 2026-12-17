"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { coveredByYourGrace } from "@/lib/fonts"
import { splitSignature } from "@/features/checkout/personalMessage"
import Corazon from "./Corazon"

type Props = {
  para: string
  mensaje: string
  // Firma tal como la recibe la app (con el corazón incluido).
  firma: string
  // Mensaje ya guardado: el sobre se cierra y se vuelve a abrir solo.
  animate?: boolean
}

// --u: un píxel de la pantalla de regalo (sobre de 280 × 188), reducido en
// pantallas angostas. Medidas y colores: app/r/[id]/Carta.module.css (vivabox-app),
// que es lo que de verdad ve quien recibe.
const u = (px: number) => `calc(${px} * var(--u))`

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ""

export default function GiftLetterPreview({ para, mensaje, firma, animate = false }: Props) {
  const [open, setOpen] = useState(!animate)
  const textRef = useRef<HTMLSpanElement>(null)
  const nombre = firstName(para)
  const firmado = splitSignature(firma)
  const de = firstName(firmado.firma)

  useEffect(() => {
    if (!animate) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- arranca cerrado cada vez que se pide la animación
    setOpen(false)
  }, [animate])

  // Misma regla que la app: la letra más grande que quepa, firma incluida.
  useLayoutEffect(() => {
    const zone = textRef.current
    if (!zone) return

    function fit() {
      if (!zone) return
      const width = zone.clientWidth
      if (!width) return
      let size = width * 0.096
      zone.style.fontSize = `${size}px`
      while (size > width * 0.05 && zone.scrollHeight > zone.clientHeight + 1) {
        size -= 0.5
        zone.style.fontSize = `${size}px`
      }
    }

    fit()
    document.fonts?.ready.then(fit)
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(fit)
    observer.observe(zone)
    return () => observer.disconnect()
  }, [mensaje, firma, nombre])

  return (
    <div>
      <div
        data-testid="gift-preview"
        className="relative overflow-hidden rounded-[26px] bg-cover bg-center px-3.5 py-6 [--u:min(1px,calc((100vw-84px)/280))] motion-reduce:[&_*]:!transition-none"
        style={{ backgroundImage: "url(/images/checkout/regalo-fondo.webp)" }}
      >
        <div className="absolute inset-0 bg-white/25" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-[350px] rounded-3xl bg-white/85 backdrop-blur-md px-0.5 py-6 shadow-[0_20px_50px_rgba(0,0,0,0.1)]">
          <div className="flex flex-col items-center gap-1 mb-3" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo pequeño dentro de una vista previa */}
            <img src="/icons/logo.webp" alt="" className="h-[52px] w-auto" />
            {/* eslint-disable-next-line @next/next/no-img-element -- logo pequeño dentro de una vista previa */}
            <img src="/icons/vivabox.webp" alt="" className="h-9 w-auto" />
          </div>
          <p className="text-center text-[22px] font-bold leading-tight text-[#152F40] px-3 break-words">
            {nombre ? `${nombre}, tienes un mensaje` : "Tienes un mensaje"}
          </p>
          <p className="text-center text-[13px] text-[#6b7a86] mt-1.5">
            {de ? `De parte de ${de}` : "De parte de alguien que te quiere"}
          </p>

          <div
            className="relative mx-auto transition-[margin] duration-[800ms]"
            style={{ width: u(280), height: u(188), marginTop: open ? u(214) : u(40), transitionDelay: "450ms" }}
          >
            <div className="absolute inset-0 z-[1] bg-[#c95f15] shadow-[0_12px_22px_rgba(21,47,64,0.16)]" style={{ borderRadius: u(18) }} />
            <div
              className={`${coveredByYourGrace.className} absolute z-[2] overflow-hidden bg-[#fffcf8] border border-[#f1e3d3] text-[#0b3c5d] shadow-[0_6px_18px_rgba(120,80,40,0.14)] transition-[transform,height] ease-[cubic-bezier(0.3,0.7,0.2,1)] ${open ? "duration-[900ms]" : "duration-[800ms]"}`}
              style={{
                left: u(14),
                top: u(14),
                width: u(252),
                borderRadius: u(14),
                height: u(open ? 272 : 164),
                // La carta espera a que la solapa esté abierta antes de salir.
                transitionDelay: open ? "400ms" : "0ms",
                transform: open ? `translateY(${u(-216)})` : "none",
              }}
            >
              <span
                ref={textRef}
                className="absolute flex flex-col overflow-x-hidden overflow-y-auto leading-[1.22] [overflow-wrap:anywhere] [&>:first-child]:mt-auto [&>:last-child]:mb-auto"
                style={{ top: u(12), left: u(16), right: u(16), height: u(186) }}
              >
                {nombre && <span className="block text-[1.1em] mb-[0.24em]">{nombre},</span>}
                <span className={`block whitespace-pre-line ${mensaje.trim() ? "" : "opacity-40"}`}>
                  {mensaje.trim() || "Aquí aparecerá tu mensaje…"}
                </span>
                {firma && (
                  <span className="flex items-center justify-end gap-[0.3em] text-[1.2em] text-right mt-[0.25em]">
                    {firmado.firma && <span className="min-w-0">{firmado.firma}</span>}
                    {firmado.corazon && <Corazon />}
                  </span>
                )}
              </span>
            </div>
            <div className="absolute inset-0 z-[3] bg-[#fe842f] [clip-path:polygon(0_0,50%_56%,100%_0,100%_100%,0_100%)]" style={{ borderRadius: u(18) }} />
            <div
              className={`absolute left-0 top-0 w-full bg-[#e97322] origin-top [clip-path:polygon(0_0,100%_0,50%_100%)] ${
                open
                  ? "z-0 [transform:rotateX(180deg)] [transition:transform_.5s_ease,z-index_0s_.25s]"
                  : "z-[4] [transition:transform_.5s_ease_.6s,z-index_0s_.8s]"
              }`}
              style={{ height: u(108), borderRadius: `${u(18)} ${u(18)} 0 0` }}
            />
            <div
              className={`absolute z-[5] left-1/2 rounded-full bg-white flex items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-opacity ${open ? "opacity-0 duration-200" : "opacity-100 duration-300 delay-700"}`}
              style={{ top: u(80), marginLeft: u(-29), width: u(58), height: u(58) }}
              aria-hidden="true"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- logo pequeño dentro de una vista previa */}
              <img src="/icons/logo.webp" alt="" style={{ width: u(42) }} />
            </div>
            <div
              className={`${coveredByYourGrace.className} absolute z-[5] flex flex-col justify-end text-center text-white leading-[1.1] overflow-hidden [overflow-wrap:anywhere]`}
              style={{ left: u(14), right: u(14), bottom: u(14), height: u(62), fontSize: u(27) }}
            >
              {nombre ? `Para ${nombre}` : "Para ti"}
            </div>
            {animate && !open && (
              <div className="absolute inset-0 z-[9] cursor-pointer" aria-hidden="true" onClick={() => setOpen(true)} />
            )}
          </div>

          <div className="mt-6 mx-3 rounded-2xl bg-[#152F40] text-white text-center text-[15px] font-semibold py-3" aria-hidden="true">
            Ver mi regalo
          </div>
        </div>
      </div>
      {animate && (
        <button type="button" onClick={() => setOpen(value => !value)} className="block mx-auto mt-1 min-h-[44px] px-4 text-sm text-[#6B6B6B] hover:text-ink transition">
          {open ? "Cerrar" : "Ver mi mensaje"}
        </button>
      )}
    </div>
  )
}
