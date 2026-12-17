/* eslint-disable @next/next/no-img-element -- miniatura decorativa: SVG y un webp de 13 KB */

// Miniatura de la página que recibe la persona (app.vivabox.com.co/r/<id>),
// dentro de un teléfono inclinado. Se dibuja a 390×800 y se reduce.
export default function RegaloPhone({ className = "" }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="Así recibe su regalo en el celular"
      className={`relative w-[112px] h-[220px] p-1 rounded-[21px] bg-[#0b0b0b] -rotate-6 shadow-[0_0_0_1px_rgba(255,255,255,0.22),0_12px_28px_rgba(0,0,0,0.55)] ${className}`}
    >
      <div className="relative w-[104px] h-[212px] rounded-[17px] overflow-hidden bg-[#cfe0f0]">
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 w-[390px] h-[800px] origin-top-left scale-[0.267] flex items-center justify-center px-5 text-center text-[#152F40]"
        >
          <img src="/images/regalo/fondo.webp" alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-white/25" />
          <div className="relative w-full rounded-[26px] bg-white/80 backdrop-blur-md px-7 pt-10 pb-9">
            <div className="flex flex-col items-center gap-1 mb-[18px]">
              <img src="/images/regalo/regalo.svg" alt="" className="h-[60px] w-auto" />
              <img src="/images/regalo/vivabox.svg" alt="" className="h-[45px] w-auto" />
            </div>
            <p className="text-[11px] font-bold tracking-[0.08em] text-[#FE842F]">E-TICKET REGALO</p>
            <p className="text-[28px] font-bold leading-tight mt-2.5 mb-2">Camila, esto es para ti</p>
            <p className="text-sm text-[#5b6a76] mb-8">Andrés te regala una experiencia para vivir. Tú eliges cuál.</p>
            <div className="py-[15px] rounded-2xl bg-[#152F40] text-white text-base font-semibold">Activar mi Vivabox</div>
          </div>
        </div>
      </div>
      <div className="absolute top-[7px] left-[39px] w-[34px] h-[9px] rounded-md bg-[#0b0b0b]" />
    </div>
  )
}
