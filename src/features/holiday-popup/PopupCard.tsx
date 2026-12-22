import { X } from "lucide-react"

import type { HolidayPhase } from "./rules"

const HAND = { fontFamily: "var(--font-caveat-brush), cursive" }

// Doble trazo de marcador alrededor de la fecha.
// `wide` para que « por link » quepa dentro del trazo.
function MarkerLoop({ wide }: { wide: boolean }) {
  return (
    <svg
      viewBox="0 0 170 96"
      aria-hidden="true"
      preserveAspectRatio="none"
      className={`absolute -bottom-1 left-1/2 h-[96px] -translate-x-1/2 overflow-visible ${wide ? "w-[250px]" : "w-[170px]"}`}
      fill="none"
      stroke="var(--color-primary)"
      strokeWidth={3}
      strokeLinecap="round"
    >
      <path d="M112 12C76 1 30 13 25 44c-5 30 34 43 70 40 36-3 56-23 51-45C141 19 112 8 78 14" />
      <path d="M120 20C92 6 40 10 27 36c-12 27 20 49 64 49 42 0 66-21 57-44-6-15-24-24-48-27" />
    </svg>
  )
}

export default function PopupCard({ phase, onClose }: { phase: HolidayPhase; onClose: () => void }) {
  const delivery = phase === "delivery"

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-popup-title"
      className="animate-overlay fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(24,20,15,0.48)] p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal relative w-full max-w-[380px] rounded-[26px] bg-[var(--color-card)] px-6 pb-6 pt-10 text-center shadow-[0_24px_60px_-16px_rgba(24,20,15,0.4)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-card)] text-ink shadow-[0_2px_8px_rgba(24,20,15,0.16)]"
        >
          <X size={16} />
        </button>

        <div className="relative mx-auto w-[190px]">
          <p style={HAND} className="mb-2.5 text-[30px] leading-none text-ink">
            {delivery ? "jueves" : "regalo"}
          </p>
          <p className={`relative font-bold leading-[1.25] text-ink ${delivery ? "text-[66px]" : "py-[17px] text-[38px]"}`}>
            {delivery ? "24" : "por link"}
          </p>
          <MarkerLoop wide={!delivery} />
        </div>

        <h2 id="holiday-popup-title" className="mt-6 text-[27px] font-bold leading-[1.15] tracking-tight text-ink">
          {delivery ? (
            <>
              Envío gratis
              <br />
              en Bogotá
            </>
          ) : (
            <>
              ¿Regalo de
              <br />
              última hora?
            </>
          )}
        </h2>
        <p className="mt-2.5 text-[15px] text-ink">
          {delivery ? "Llega el jueves en la tarde." : "La Vivabox digital se regala con un link."}
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {delivery ? "Pide antes del jueves al mediodía." : "Lo recibes apenas se confirme el pago."}
        </p>
        <button type="button" autoFocus onClick={onClose} className="vb-btn-primary mt-6 h-12 w-full text-sm">
          Entendido
        </button>
      </div>
    </div>
  )
}
