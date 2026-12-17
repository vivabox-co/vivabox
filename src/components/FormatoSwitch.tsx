"use client"

import { Gift, Smartphone } from "lucide-react"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"

// Elección del formato de la Vivabox (página de la box y checkout). El valor
// vive en el store del checkout, así que se conserva de una página a la otra.
export default function FormatoSwitch({ dark = false }: { dark?: boolean }) {
  const digital = useCheckoutStore((s) => s.deliveryMethod === "digital")
  const setDeliveryMethod = useCheckoutStore((s) => s.setDeliveryMethod)

  const options = [
    { label: "En caja", Icon: Gift, selected: !digital, method: "domicilio" as const },
    { label: "Digital", Icon: Smartphone, selected: digital, method: "digital" as const },
  ]

  return (
    <div>
      <div
        role="group"
        aria-label="Formato de la Vivabox"
        className={`grid grid-cols-2 p-[3px] rounded-2xl border ${
          dark ? "bg-[#241E17] border-white/10" : "bg-[#F1EAE0] border-black/[0.06]"
        }`}
      >
        {options.map(({ label, Icon, selected, method }) => (
          <button
            key={method}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              if (!selected) setDeliveryMethod(method)
            }}
            className={`flex items-center justify-center gap-2 min-h-[44px] rounded-[13px] text-sm font-bold transition-colors ${
              selected
                ? "bg-primary text-ink"
                : dark
                  ? "text-[#C9BFB0] hover:text-white"
                  : "text-[#5C5650] hover:text-ink"
            }`}
          >
            <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <p className={`text-center text-xs mt-1.5 ${dark ? "text-white/75" : "text-[#5C5650]"}`}>
        {digital ? "Se la envías por WhatsApp, sin esperar envío" : "Se la entregas en sus manos"}
      </p>
    </div>
  )
}
