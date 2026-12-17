"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { formatPrice } from "@/utils/formatPrice"
import { Check, Lock, Minus, Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { MAX_ONLINE_QUANTITY, clampQuantity, hasLogo, subtotalFor, unitPriceFor } from "@/data/volumePricing"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import BoxFacesCarousel, { BOX_FACES } from "@/components/BoxFacesCarousel"
import FormatoSwitch from "@/components/FormatoSwitch"
import RegaloPhone from "@/components/RegaloPhone"

type BoxHeroProps = {
  name: string
  price: number
  experiences: number
  slug: string
}

// Real, colorful experience photos for the rotating hero background.
// Picked by hand across categories for visual variety and "peps".
const HERO_GALLERY_IMAGES = [
  "/images/experiencias-reales/brunch-bogota-vivabox/brunch-bogota-vivabox-1.webp",
  "/images/experiencias-reales/cabalgata-parrillada-la-calera-vivabox/cabalgata-parrillada-la-calera-vivabox-1.webp",
  "/images/experiencias-reales/cena-carnes-bogota-vivabox/cena-carnes-bogota-vivabox-1.webp",
  "/images/experiencias-reales/escalada-rocas-suesca-vivabox/escalada-rocas-suesca-vivabox-1.webp",
  "/images/experiencias-reales/motocross-tocancipa-vivabox/motocross-tocancipa-vivabox-1.webp",
  "/images/experiencias-reales/pasteles-cafe-bogota-vivabox/pasteles-cafe-bogota-vivabox-1.webp",
  "/images/experiencias-reales/refugio-montana-choachi-vivabox/refugio-montana-choachi-vivabox-1.webp",
  "/images/experiencias-reales/taller-cata-cacao-bogota-vivabox/taller-cata-cacao-bogota-vivabox-1.webp",
]

const HERO_GALLERY_INTERVAL_MS = 5000

export default function BoxHero({
  name,
  price,
  experiences,
  slug,
}: BoxHeroProps) {

  const router = useRouter()

  const quantity = useCheckoutStore((s) => s.quantity)
  const setQuantity = useCheckoutStore((s) => s.setQuantity)
  const digital = useCheckoutStore((s) => s.deliveryMethod === "digital")
  // El logo va impreso en la caja: en digital no aplica.
  const logo = useCheckoutStore((s) => s.deliveryMethod !== "digital" && hasLogo(s.quantity, s.withLogo))
  const setBox = useCheckoutStore((s) => s.setBox)

  useEffect(() => {
    setBox({ slug, name, price })
  }, [slug, name, price, setBox])

  const [heroImageIndex, setHeroImageIndex] = useState(0)

  useEffect(() => {
    // Users who ask their OS for reduced motion get a static hero instead
    // of a rotating one -- the fades can feel unpleasant or disorienting.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const id = setInterval(() => {
      setHeroImageIndex((i) => (i + 1) % HERO_GALLERY_IMAGES.length)
    }, HERO_GALLERY_INTERVAL_MS)

    return () => clearInterval(id)
  }, [])

  // Pendant la saisie, le champ peut être vide ; la quantité reste valide.
  const [draft, setDraft] = useState<string | null>(null)

  const increase = () => setQuantity(clampQuantity(quantity + 1))
  const decrease = () => setQuantity(clampQuantity(quantity - 1))

  const type = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 3)
    if (Number(digits) < 1) return setDraft(digits)
    const next = clampQuantity(Number(digits))
    setDraft(String(next))
    setQuantity(next)
  }

  const subtotal = subtotalFor(quantity, logo)
  const unitPrice = unitPriceFor(quantity, logo)

  const handleCheckout = () => {
    router.push(`/checkout/${slug}`)
  }

  return (
    <section id="box-hero" className="relative overflow-hidden pt-24 md:pt-28 pb-6 md:pb-8">

      {/* BACKGROUND IMAGE GALLERY */}
      <div className="absolute inset-0 -z-10">
        {HERO_GALLERY_IMAGES.map((src, i) => (
          <Image
            key={src}
            src={src}
            alt="Experiencias reales Vivabox"
            fill
            priority={i === 0}
            sizes="100vw"
            className={`object-cover blur-[5px] brightness-[0.8] scale-110 transition-opacity duration-[1800ms] ease-in-out ${
              i === heroImageIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-black/40" />
      </div>

      <div className="max-w-[720px] mx-auto px-6">

        {/* TEXT */}
        <div className="text-white">

          <h1 className="h1 mb-3 max-w-[440px]">
            Tu regalo ya casi está listo.
          </h1>

          <div className="h-[3px] w-12 rounded-full bg-primary my-4" />

          <p className="text-[22px] sm:text-[26px] font-semibold mb-6">
            ${formatPrice(price)} COP
          </p>

          {/* BOX + CHECKLIST — all six faces + caption + Fotos / 3D switch under the image. */}
          <div className="flex items-start gap-0 sm:gap-2 mb-8">

            {digital ? (
              <div className="shrink-0 w-[164px] sm:w-[280px] md:w-[340px] -ml-3 sm:ml-0 h-[244px] sm:h-[320px] md:h-[340px] flex items-center justify-center">
                <RegaloPhone className="sm:scale-[1.25] md:scale-[1.4]" />
              </div>
            ) : (
              <div className="shrink-0 w-[190px] sm:w-[280px] md:w-[340px] -ml-6 sm:ml-0">
                <BoxFacesCarousel
                  faces={BOX_FACES}
                  sizes="(min-width: 768px) 340px, (min-width: 640px) 280px, 190px"
                  theme="dark"
                  compact
                  enable3D
                />
              </div>
            )}

            {/* Same height as the image (box or phone), so the checklist is centered on it, not on caption + dots + switch below it. */}
            <div className={`min-w-0 flex-1 flex flex-col justify-center md:h-[340px] text-[13px] sm:text-[15px] text-white/80 ${digital ? "h-[244px] sm:h-[320px]" : "h-[190px] sm:h-[280px]"}`}>
              <div className="flex items-center gap-2 py-2 border-b border-white/10 whitespace-nowrap">
                <span className="flex items-center justify-center w-5 h-5 rounded-md border-2 border-primary/80 shrink-0">
                  <Check size={11} strokeWidth={3} className="text-primary" />
                </span>
                +{experiences} experiencias
              </div>
              <div className={`flex items-center gap-2 py-2 border-b border-white/10 ${digital ? "" : "whitespace-nowrap"}`}>
                <span className="flex items-center justify-center w-5 h-5 rounded-md border-2 border-accent-red/80 shrink-0">
                  <Check size={11} strokeWidth={3} className="text-accent-red" />
                </span>
                Quien recibe, elige 1 experiencia
              </div>
              <div className="flex items-center gap-2 py-2 border-b border-white/10 whitespace-nowrap">
                <span className="flex items-center justify-center w-5 h-5 rounded-md border-2 border-accent-green/80 shrink-0">
                  <Check size={11} strokeWidth={3} className="text-accent-green" />
                </span>
                6 meses para usarla
              </div>
              <div className={`flex items-center gap-2 py-2 ${digital ? "" : "whitespace-nowrap"}`}>
                <span className="flex items-center justify-center w-5 h-5 rounded-md border-2 border-accent-blue/80 shrink-0">
                  <Check size={11} strokeWidth={3} className="text-accent-blue" />
                </span>
                {digital ? "Link listo para WhatsApp" : "Caja física incluida"}
              </div>
            </div>

          </div>

          {/* GIFT CONFIGURATION */}
          <div className="mb-4 max-w-[440px]">
            <FormatoSwitch dark />
          </div>

          <p className="text-[13px] font-medium text-white/70 mb-2">
            ¿Cuántas Vivabox quieres regalar?
          </p>

          <div className="vb-dark vb-card flex items-center gap-4 px-4 py-3 mb-4">

            <div className="flex items-center gap-3">
              <button
                onClick={decrease}
                aria-label="Restar"
                className="vb-icon-btn w-8 h-8"
              >
                <Minus size={16} strokeWidth={2} />
              </button>

              <input
                type="text"
                inputMode="numeric"
                aria-label="Cantidad de Vivabox"
                value={draft ?? String(quantity)}
                onChange={(e) => type(e.target.value)}
                onFocus={(e) => e.target.select()}
                onBlur={() => setDraft(null)}
                className="w-9 bg-transparent text-[17px] font-semibold text-center outline-none rounded-md focus-visible:ring-2 focus-visible:ring-primary"
              />

              <button
                onClick={increase}
                aria-label="Sumar"
                className="vb-icon-btn w-8 h-8"
              >
                <Plus size={16} strokeWidth={2} />
              </button>
            </div>

            <div className="w-px h-8 bg-white/15" />

            <div className="min-w-0">
              <p className="text-[17px] font-semibold leading-tight whitespace-nowrap">
                ${formatPrice(subtotal)} COP
              </p>
              {unitPrice < price && (
                <p className="text-[12px] text-white/60 leading-tight">${formatPrice(unitPrice)} por box</p>
              )}
            </div>

          </div>

          {quantity === MAX_ONLINE_QUANTITY && (
            <p className="-mt-2 mb-4 text-[13px] text-white/70">
              ¿Necesitas 100 o más?{" "}
              <a
                href="https://wa.me/573142590291?text=Hola%2C%20quiero%20una%20cotizaci%C3%B3n%20de%20Vivabox%20para%20mi%20empresa."
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-white"
              >
                Pide tu cotización
              </a>
            </p>
          )}

          {/* CTA */}
          <button
            onClick={handleCheckout}
            className="vb-btn-primary w-full sm:w-auto h-14 px-12 text-[17px]"
          >
            Comprar ahora
          </button>

          <p className="flex items-center justify-center sm:justify-start gap-1.5 mt-3 text-[13px] text-white/60">
            <Lock size={12} strokeWidth={2} />
            Pago 100% seguro
          </p>

        </div>

      </div>

    </section>
  )
}
