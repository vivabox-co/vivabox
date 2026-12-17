"use client"

import { useState } from "react"
import { Check, Copy, MessageCircle } from "lucide-react"
import type { GiftLink } from "@/features/checkout/digitalGifts"

function shareHref(link: GiftLink) {
  const name = link.para.trim()
  const text = `${name ? `${name}, tengo` : "Tengo"} un regalo para ti 🎁\n${link.url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export default function GiftLinks({ links, writing }: { links: GiftLink[]; writing: boolean }) {
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
    } catch {
      window.prompt("Copia tu link:", url)
    }
  }

  return (
    <section aria-labelledby="gift-links-title" className="space-y-3">
      <div className="px-1 space-y-1">
        <h2 id="gift-links-title" className="font-semibold text-ink">
          {links.length > 1 ? "Tus links de regalo" : "Tu link de regalo"}
        </h2>
        <p className="text-sm text-[#6B6B6B]">
          {writing
            ? "Te recomendamos escribir tu mensaje antes de enviarlo."
            : links.length > 1
              ? "Envía cada link a una persona. También los tienes en tu correo."
              : "Envíalo cuando quieras. También lo tienes en tu correo."}
        </p>
      </div>

      {links.map((link, i) => (
        <div key={link.url} className="vb-card p-4 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">
              {link.para.trim() ? `Vivabox para ${link.para.trim()}` : links.length > 1 ? `Vivabox ${i + 1}` : "Tu Vivabox"}
            </p>
            <p className="text-xs text-[#6B6B6B] mt-0.5 break-all">{link.url.replace(/^https:\/\//, "")}</p>
          </div>
          <div className="flex gap-2">
            <a href={shareHref(link)} target="_blank" rel="noopener noreferrer" className="vb-btn-dark flex-1 min-h-[44px] text-[13px] px-3">
              <MessageCircle size={16} strokeWidth={2} />
              Enviar por WhatsApp
            </a>
            <button type="button" onClick={() => copy(link.url)} className="vb-btn-soft min-h-[44px] px-3.5 text-[13px]">
              {copied === link.url ? <Check size={16} strokeWidth={2} /> : <Copy size={16} strokeWidth={2} />}
              {copied === link.url ? "Copiado" : "Copiar link"}
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}
