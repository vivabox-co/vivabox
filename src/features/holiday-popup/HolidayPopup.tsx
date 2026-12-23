"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"

import PopupCard from "./PopupCard"
import { canReopen, holidayPhase, isPopupPath, type HolidayPhase } from "./rules"

// El tiempo que se va la pantalla de carga.
const DELAY_MS = 900
// Cada mensaje recuerda cuándo se cerró ; el de la box virtual cuenta aparte.
const storageKey = (phase: HolidayPhase) => `vb-popup-navidad-${phase}`

function closedAt(phase: HolidayPhase) {
  try {
    return localStorage.getItem(storageKey(phase))
  } catch {
    return null
  }
}

export default function HolidayPopup() {
  const pathname = usePathname()
  // La hora se lee en el navegador: una página estática no la congela.
  const [phase, setPhase] = useState<HolidayPhase | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      const current = holidayPhase(new Date())
      setPhase(current && canReopen(closedAt(current), new Date()) ? current : null)
    }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  const close = () => {
    if (phase) {
      try {
        localStorage.setItem(storageKey(phase), String(Date.now()))
      } catch {}
    }
    setPhase(null)
  }

  // Solo mientras se ve: Escape en el checkout no debe darla por cerrada.
  const visible = phase !== null && isPopupPath(pathname)

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  if (!visible) return null
  return <PopupCard phase={phase} onClose={close} />
}
