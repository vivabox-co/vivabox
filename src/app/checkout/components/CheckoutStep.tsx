"use client"

import Link from "next/link"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

import { formatPrice } from "@/utils/formatPrice"
import { LOGO_MIN_BOXES, hasLogo, subtotalFor, unitPriceFor } from "@/data/volumePricing"
import { whatsappLink } from "@/utils/whatsappLink"
import { useCheckoutStore } from "@/features/checkout/checkoutStore"
import { isValidEmail } from "@/utils/isValidEmail"
import {
  DELIVERY_AREA_LABEL,
  deliveryDays,
  deliveryEstimate,
  isFarZone,
  SHARED_DELIVERY_HINT,
  BULK_DELIVERY_HINT,
  EXPRESS_MAX_BOXES,
  LARGE_ORDER_ESTIMATE,
  LOGO_ORDER_ESTIMATE,
  isBulkOrder,
  needsDeliveryQuote,
  OUT_OF_ZONE_MESSAGE,
} from "@/features/checkout/delivery"
import {
  FREE_DAYS_LABEL,
  deliveryQuote,
  isFreeRunDate,
  isPaidSameDayAvailable,
  nextFreeRun,
} from "@/features/checkout/freeDelivery"
import { EXACT_DAY_SPEED, exactDayOptions } from "@/features/checkout/exactDay"
import { formatDayName, formatStandardWindow } from "@/features/checkout/deliveryDates"
import ExactDayPicker from "./ExactDayPicker"
import { deliveryZoneFor, resolveCity } from "@/features/checkout/location"
import CityField from "./CityField"
import AddressFields from "./AddressFields"
import { deliveryDetails, standardizeAddress } from "@/features/checkout/address"
import CheckoutBox3D from "./CheckoutBox3D"
import FormatoSwitch from "@/components/FormatoSwitch"
import RegaloPhone from "@/components/RegaloPhone"
import {
  SAME_DAY_SPEED,
  SAME_DAY_PROMISE,
  SAME_DAY_AVAILABILITY_HINT,
  isSameDayAvailable,
} from "@/features/checkout/sameDay"
import { useDisplayPricing } from "@/features/checkout/useDisplayPricing"

import { Truck, Zap, CalendarDays, Home, Gift, ArrowRight, Lock, Check, CheckCircle2, Loader2, Pencil } from "lucide-react"

type CheckoutBox = {
  slug: string
  name: string
  price: number
  image?: string
}

type Props = {
  box: CheckoutBox
}

// ======================
// SMALL UI PIECES
// ======================

function Field({
  label,
  className = "",
  ...input
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`flex flex-col gap-1.5 text-[13px] font-semibold text-ink/80 min-w-0 ${className}`}>
      {label}
      <input className="vb-input font-normal" {...input} />
    </label>
  )
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A5A48]">{children}</p>
  )
}

// Raoul escribe a este número. La frase y el link van siempre junto al campo :
// es la autorización informada (Ley 1581 de 2012, art. 9 y 12). Si cambia el
// uso, cambiarla aquí y en politica-de-datos.
function WhatsappNotice({ optional = false }: { optional?: boolean }) {
  return (
    <p className="text-xs text-[#6B6B6B] leading-relaxed">
      {optional
        ? "Si nos dejas tu WhatsApp, nos autorizas a contarte por ahí cómo va tu pedido y a pedirte tu opinión. Tu email te llega igual. "
        : "Con tu WhatsApp nos autorizas a coordinar la entrega, contarte cómo va tu pedido y pedirte tu opinión. Nos dices si prefieres que no te escribamos. "}
      <Link href="/politica-de-datos" target="_blank" className="underline underline-offset-2 hover:text-ink">
        Política de datos
      </Link>
    </p>
  )
}

function TileRadio() {
  return (
    <span className="vb-tile-radio">
      <Check size={13} strokeWidth={3} />
    </span>
  )
}

export default function CheckoutStep({ box }: Props) {
  const router = useRouter()
  const [promoInput, setPromoInput] = useState("")
  const [promoChecking, setPromoChecking] = useState(false)
  const [promoError, setPromoError] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [promoOpen, setPromoOpen] = useState(false)
  // null hasta montar: la disponibilidad depende de la hora, no se calcula en el SSR.
  const [now, setNow] = useState<Date | null>(null)

  // ======================
  // STORE
  // ======================

  const quantity = useCheckoutStore(s => s.quantity)
  const setBox = useCheckoutStore(s => s.setBox)
  const digital = useCheckoutStore(s => s.deliveryMethod === "digital")
  // El logo va impreso en la caja: en digital no aplica.
  const logo = useCheckoutStore(s => s.deliveryMethod !== "digital" && hasLogo(s.quantity, s.withLogo))
  const setWithLogo = useCheckoutStore(s => s.setWithLogo)
  const setQuantity = useCheckoutStore(s => s.setQuantity)
  const setDeliveryMethod = useCheckoutStore(s => s.setDeliveryMethod)

  const deliveryDestination = useCheckoutStore(s => s.deliveryDestination)
  const setDestination = useCheckoutStore(s => s.setDestination)

  const recipientName = useCheckoutStore(s => s.recipientName)
  const recipientPhone = useCheckoutStore(s => s.recipientPhone)
  const setRecipientInfo = useCheckoutStore(s => s.setRecipientInfo)

  const address = useCheckoutStore(s => s.address)
  const city = useCheckoutStore(s => s.city)
  const addressExtra = useCheckoutStore(s => s.addressExtra)
  const setAddressInfo = useCheckoutStore(s => s.setAddressInfo)
  const setAddressArea = useCheckoutStore(s => s.setAddressArea)
  const addressComplement = useCheckoutStore(s => s.addressComplement)
  const addressBarrio = useCheckoutStore(s => s.addressBarrio)

  const buyerName = useCheckoutStore(s => s.buyerName)
  const buyerPhone = useCheckoutStore(s => s.buyerPhone)
  const buyerEmail = useCheckoutStore(s => s.buyerEmail)
  const setBuyer = useCheckoutStore(s => s.setBuyer)

  const promoCode = useCheckoutStore(s => s.promoCode)
  const promoApplied = useCheckoutStore(s => s.promoApplied)
  const setPromo = useCheckoutStore(s => s.setPromo)

  const sameDay = useCheckoutStore(s => s.sameDay)
  const setSameDay = useCheckoutStore(s => s.setSameDay)
  const exactDay = useCheckoutStore(s => s.exactDay)
  const exactDate = useCheckoutStore(s => s.exactDate)
  const setExactDay = useCheckoutStore(s => s.setExactDay)

  const setVentaId = useCheckoutStore(s => s.setVentaId)
  const setPricing = useCheckoutStore(s => s.setPricing)

  // ======================
  // INIT
  // ======================

  useEffect(() => {
    setBox(box)
    // Se respeta el formato elegido en la página de la box.
    if (useCheckoutStore.getState().deliveryMethod !== "digital") setDeliveryMethod("domicilio")
  }, [box, setBox, setDeliveryMethod])

  // Lien préparé par l'équipe : ?cantidad=13&logo=1 remplit la commande.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const wanted = Number(params.get("cantidad"))
    if (wanted >= 1) setQuantity(wanted)
    if (params.get("logo") === "1") {
      setDeliveryMethod("domicilio")
      setWithLogo(true)
    }
  }, [setQuantity, setWithLogo, setDeliveryMethod])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-only clock, avoids a hydration mismatch
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  // ======================
  // PROMO
  // ======================

  const PROMO_ERROR_LABEL: Record<string, string> = {
    INVALID_CODE: "Código inválido",
    EXPIRED: "Este código expiró",
    USED_UP: "Este código ya no está disponible",
    TOO_MANY_ATTEMPTS: "Demasiados intentos, intenta más tarde",
    SERVER_ERROR: "No pudimos validar el código",
  }

  // Chequeo temprano (el email del comprador aún no existe en este paso —
  // la validación completa, con verificación de propiedad, ocurre en
  // start/route.ts al enviar la compra).
  async function handleApplyPromo() {
    const code = promoInput.trim()
    if (!code || promoChecking) return

    setPromoChecking(true)
    setPromoError("")

    try {
      const res = await fetch("/api/checkout/promo/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      })

      const data = await res.json()

      if (!data.ok) {
        setPromoError(PROMO_ERROR_LABEL[data.error] || "Código inválido")
        return
      }

      setPromo(code, true)
    } catch {
      setPromoError("No pudimos validar el código")
    } finally {
      setPromoChecking(false)
    }
  }

  // ======================
  // SUBMIT
  // ======================

  const needsAddress = !digital

  // La zona se deduce de la ciudad escrita ; el servidor la vuelve a deducir.
  const cityResult = resolveCity(city)
  const deliveryZone = deliveryZoneFor(city)
  const outOfZone = cityResult.status === "found" && cityResult.place.zone === "outside"

  // Pedido grande fuera de Bogotá: se coordina por WhatsApp.
  const needsQuote = needsDeliveryQuote(deliveryZone, quantity)
  const noOnlineDelivery = outOfZone || needsQuote
  // « Hoy mismo » y « Otra fecha » : no para los pedidos muy grandes.
  const expressAllowed = !logo && quantity <= EXPRESS_MAX_BOXES

  // Envío el mismo día : solo en Bogotá.
  const sameDayOffered = expressAllowed && !noOnlineDelivery && (deliveryZone === null || deliveryZone === "bogota")
  const sameDayOpen = now !== null && isPaidSameDayAvailable(now)
  const sameDayAvailable = expressAllowed && deliveryZone === "bogota" && sameDayOpen
  const sameDaySelected = sameDay && sameDayAvailable

  // Día exacto : en Bogotá y los anillos cercanos. Una fecha guardada que ya pasó no cuenta.
  const exactDates = now ? exactDayOptions(now) : []
  const exactDayOffered = expressAllowed && !noOnlineDelivery && !isFarZone(deliveryZone)
  const exactDaySelected = exactDay && exactDayOffered
  const selectedDate = exactDates.includes(exactDate) ? exactDate : ""

  // ======================
  // ESTIMATED PRICING
  // ======================

  // Un código ofrece el envío estándar ; nunca un suplemento.
  // Sin zona elegida todavía no se suma ningún envío.
  const speed = sameDaySelected ? SAME_DAY_SPEED : exactDaySelected ? EXACT_DAY_SPEED : null
  const dateMissing = exactDaySelected && !selectedDate
  const { base: baseDelivery, extra } = !digital && deliveryZone && !needsQuote && !dateMissing
    ? deliveryQuote({ zone: deliveryZone, quantity, speed, date: selectedDate })
    : { base: 0, extra: 0 }
  const subtotal = subtotalFor(quantity, logo)
  const logoExtra = unitPriceFor(quantity, true) - unitPriceFor(quantity)
  const estimatedPricing = {
    subtotal,
    delivery: baseDelivery + extra,
    total: subtotal + baseDelivery + extra,
    discount: promoApplied ? baseDelivery : 0,
  }
  const { delivery, discount, displayTotal, hasBenefit } = useDisplayPricing(estimatedPricing)

  // Precio de una opción en la zona elegida. « Hoy mismo » solo existe en
  // Bogotá, así que su precio se conoce antes de escribir la ciudad.
  const optionPrice = (optionSpeed: string | null, date?: string) => {
    const zone = deliveryZone ?? (optionSpeed === EXACT_DAY_SPEED ? null : "bogota")
    if (!zone) return "Según la ciudad"
    const quote = deliveryQuote({ zone, quantity, speed: optionSpeed, date })
    const amount = quote.base + quote.extra
    return amount === 0 ? "Gratis" : `$${formatPrice(amount)}`
  }

  // En Bogotá (o sin ciudad todavía) la opción normal es la ruta gratis.
  const freeRoute = !noOnlineDelivery && (deliveryZone === null || deliveryZone === "bogota")
  const freeRunDay = now ? formatDayName(nextFreeRun(now)) : null
  // Día de ruta antes de las 11: la opción gratis ya llega hoy.
  const freeToday = now !== null && isSameDayAvailable("Bogotá", now) && !sameDayOpen

  const missingFields: string[] = []
  if (!buyerName) missingFields.push("tu nombre")
  if (!buyerEmail) missingFields.push("tu email")
  else if (!isValidEmail(buyerEmail.trim())) missingFields.push("un email válido (ej. nombre@correo.com)")
  if (needsAddress) {
    if (!deliveryDestination) missingFields.push("dónde la enviamos")
    if (cityResult.status === "empty") missingFields.push("la ciudad")
    else if (outOfZone) missingFields.push("una dirección dentro de la zona de envío")
    else if (!deliveryZone) missingFields.push("una ciudad de la lista")
    else if (needsQuote) missingFields.push("una dirección en Bogotá (o escríbenos)")
    if (!address.trim()) missingFields.push("la dirección")
    if (exactDaySelected && !selectedDate) missingFields.push("el día de entrega")
    if (deliveryDestination === "recipient") {
      if (!recipientName) missingFields.push("el nombre de quien la recibe")
      if (!recipientPhone) missingFields.push("el WhatsApp de quien la recibe")
    } else if (deliveryDestination === "self") {
      if (!buyerPhone) missingFields.push("tu WhatsApp")
    }
  }

  const canSubmit = missingFields.length === 0

  const activePromoCode = promoApplied ? promoCode : null

  async function handleGoToPayment() {
    if (loading) return

    if (!canSubmit) {
      setSubmitAttempted(true)
      return
    }

    setLoading(true)

    // En el celular, tocar el botón no siempre saca el foco del campo.
    const destination = standardizeAddress(address.trim(), addressComplement)

    try {
      const res = await fetch("/api/checkout/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          box: box.slug,
          quantity,
          logo,
          buyer: {
            name: buyerName.trim(),
            email: buyerEmail.trim(),
            phone: buyerPhone.trim(),
          },
          delivery: digital
            ? { type: "digital" }
            : {
                type: "physical",
                speed,
                ...(exactDaySelected && { date: selectedDate }),
              },
          destination: deliveryDestination,
          recipient: {
            name: recipientName.trim(),
            phone: recipientPhone.trim(),
          },
          address: {
            address: destination.address,
            city: city.trim(),
            addressExtra: deliveryDetails({ complement: destination.complement, barrio: addressBarrio, notes: addressExtra }),
          },
          promoCode: activePromoCode || undefined,
        }),
      })

      const data = await res.json()

      if (data.error === "SAME_DAY_UNAVAILABLE") {
        setSameDay(false)
        alert("La entrega hoy mismo ya no está disponible. Puedes continuar con el envío normal.")
        setLoading(false)
        return
      }

      if (data.error === "EXACT_DAY_UNAVAILABLE") {
        setExactDay(true, "")
        alert("Ese día ya no está disponible. Elige otra fecha de entrega.")
        setLoading(false)
        return
      }

      if (data.error === "OUT_OF_ZONE") {
        alert(`${OUT_OF_ZONE_MESSAGE} Revisa la ciudad.`)
        setLoading(false)
        return
      }

      if (data.error === "INVALID_EMAIL") {
        alert("Revisa tu email: parece que está incompleto o mal escrito.")
        setLoading(false)
        return
      }

      if (!data.ok || !data.pricing || !data.ventaId) {
        alert(
          data.error === "TOO_MANY_ATTEMPTS"
            ? "Demasiados intentos. Espera unos minutos o escríbenos por WhatsApp."
            : "No pudimos iniciar la compra"
        )
        setLoading(false)
        return
      }

      // Le code n'a pas survécu à la validation finale (expiré, épuisé...) —
      // on ne bloque jamais l'achat pour ça, mais l'UI ne doit plus prétendre
      // qu'une remise s'applique.
      if (activePromoCode && !data.promoApplied) {
        setPromo("", false)
        alert("Tu código ya no es válido — continuamos sin el descuento.")
      }

      setVentaId(data.ventaId)
      setPricing(data.pricing)

      router.push(`/checkout/${box.slug}/pago`)

    } catch (err) {
      console.error("START ERROR:", err)
      alert("Error iniciando compra")
      setLoading(false)
    }
  }

  // ======================
  // UI
  // ======================

  const setBuyerField = (patch: Partial<{ name: string; email: string; phone: string }>) =>
    setBuyer({ name: buyerName, email: buyerEmail, phone: buyerPhone, ...patch })
  const setRecipientField = (patch: Partial<{ name: string; phone: string }>) =>
    setRecipientInfo({ name: recipientName, phone: recipientPhone, ...patch })
  // Facultativo : nunca entra en missingFields. « En mi dirección » tiene el suyo, obligatorio.
  const optionalWhatsapp = (
    <>
      <Field
        label="Tu WhatsApp (opcional)"
        type="tel"
        placeholder="300 123 4567"
        name="tel" autoComplete="tel"
        value={buyerPhone}
        onChange={(e) => setBuyerField({ phone: e.target.value })}
      />
      <WhatsappNotice optional />
    </>
  )
  const addressFields = (
    <>
      <CityField
        value={city}
        quantity={quantity}
        address={address}
        onChange={(next) => setAddressInfo({ address, city: next, addressExtra })}
        onMoveAddress={(nextAddress, nextCity) => {
          const tidy = standardizeAddress(nextAddress, addressComplement)
          setAddressInfo({ address: tidy.address, city: nextCity, addressExtra })
          if (tidy.complement !== addressComplement) setAddressArea({ complement: tidy.complement, barrio: addressBarrio })
        }}
      />
      <AddressFields />
    </>
  )

  const promoBlock = promoApplied ? (
    <div className="text-xs text-green-700">✓ Código aplicado</div>
  ) : promoOpen ? (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Código"
          value={promoInput}
          onChange={(e) => {
            setPromoInput(e.target.value)
            if (promoError) setPromoError("")
          }}
          onKeyDown={(e) => e.key === "Enter" && handleApplyPromo()}
          className="vb-input flex-1 text-sm"
          autoFocus
        />
        <button
          type="button"
          onClick={handleApplyPromo}
          disabled={promoChecking || !promoInput.trim()}
          className="vb-btn-soft px-4 text-sm"
        >
          {promoChecking ? "..." : "Aplicar"}
        </button>
      </div>
      {promoError && <p className="text-xs text-accent-red mt-1.5">{promoError}</p>}
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setPromoOpen(true)}
      className="text-xs text-[#6B6B6B] underline block"
    >
      ¿Tienes un código promocional?
    </button>
  )

  const missingMessage = submitAttempted && missingFields.length > 0 && (
    <p className="text-[11px] text-accent-red text-center mt-1.5">
      Falta completar: {missingFields.join(", ")}.
    </p>
  )

  const payLabel = loading ? (
    <>
      Procesando...
      <Loader2 size={18} strokeWidth={2} className="animate-spin" />
    </>
  ) : (
    <>
      Ir a pagar
      <ArrowRight size={18} strokeWidth={2} className="vb-cta-icon" />
    </>
  )

  return (
    <section className="pt-2 pb-28 lg:pb-12">
      {/* Un <form> de verdad : sin él, el navegador no guarda ni sugiere bien
          el email. Enter en un campo no envía : solo "Ir a pagar". */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          handleGoToPayment()
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault()
        }}
      >
      <div className="checkout-container">
        <div className="max-w-[1050px] mx-auto">

        <Link href={`/cajas/${box.slug}`} className="relative z-20 text-sm text-[#6B6B6B] mb-3 inline-block">
          ← Volver
        </Link>

        <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-4 lg:gap-8 items-start">

          {/* LEFT — la caja primero */}
          <div className="space-y-4 lg:space-y-6 lg:sticky lg:top-24 animate-step">

            <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-6">
              {digital ? (
                <RegaloPhone className="shrink-0 mx-2 lg:mx-16 lg:my-14 lg:scale-150" />
              ) : (
                box.image && <CheckoutBox3D photo={box.image} />
              )}
              <div className="min-w-0 space-y-2 lg:space-y-3">
                <h1 className="text-[26px] lg:text-[40px] leading-[1.05] font-extrabold tracking-tight text-ink">
                  Tu Vivabox
                </h1>
                <p className="text-sm lg:text-base leading-snug text-ink/75">
                  {digital ? "Un regalo por link." : "Una caja de regalo."} Quien la recibe elige su experiencia.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {!digital && <span className="vb-pill"><Truck size={14} strokeWidth={2} />{DELIVERY_AREA_LABEL}</span>}
                  <span className="vb-pill"><Pencil size={14} strokeWidth={2} />Tu mensaje, después</span>
                </div>
              </div>
            </div>

            <div className="vb-card px-5 py-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-ink">Vivabox × {quantity}</p>
                <Link href={`/cajas/${box.slug}`} className="text-xs text-[#6B6B6B] underline">
                  Modificar cantidad
                </Link>
              </div>
              <span className="text-[22px] lg:text-[26px] font-extrabold tracking-tight text-ink shrink-0">
                ${formatPrice(subtotal)}
              </span>
              </div>

              {!digital && quantity >= LOGO_MIN_BOXES && (
                <div className="border-t border-black/5 pt-3">
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-ink cursor-pointer">
                    <input type="checkbox" checked={logo} onChange={(e) => setWithLogo(e.target.checked)} className="h-4 w-4 accent-primary" />
                    Con el logo de tu empresa
                  </label>
                  <p className="text-xs text-[#6B6B6B] mt-1 pl-[26px]">
                    {logoExtra > 0 ? `+$${formatPrice(logoExtra)} por box.` : "Sin costo extra."}
                    {logo && " Después del pago nos lo envías por WhatsApp."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT — una sola página : dónde, tipo de envío, total */}
          <div className="space-y-4 animate-step" style={{ animationDelay: "120ms" }}>

            <div className="vb-card p-4 sm:p-5 space-y-3">
              <h2 className="text-lg font-bold text-ink tracking-tight px-0.5">¿Cómo la quieres regalar?</h2>
              <FormatoSwitch />
            </div>

            {digital && (
              <div className="vb-card p-4 sm:p-5 space-y-3">
                <h2 className="text-lg font-bold text-ink tracking-tight px-0.5">¿A dónde te enviamos el link?</h2>
                <Field
                  label="Tu nombre"
                  placeholder="Nombre completo"
                  name="name" autoComplete="name"
                  value={buyerName}
                  onChange={(e) => setBuyerField({ name: e.target.value })}
                />
                <Field
                  label="Tu email"
                  type="email"
                  placeholder="tu@email.com"
                  name="email" autoComplete="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerField({ email: e.target.value })}
                />
                <p className="text-xs text-[#6B6B6B] leading-relaxed">
                  Te llega apenas se confirme tu pago. Después le pones tu mensaje y se la envías cuando quieras.
                </p>
                {optionalWhatsapp}
              </div>
            )}

            {/* ¿DÓNDE LA ENVIAMOS? */}
            {!digital && (
            <div className="vb-card p-4 sm:p-5 space-y-3">
              <h2 className="text-lg font-bold text-ink tracking-tight px-0.5">¿Dónde la enviamos?</h2>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="vb-tile">
                  <input
                    type="radio"
                    name="destination"
                    checked={deliveryDestination === "self"}
                    onChange={() => setDestination("self")}
                  />
                  <span className="vb-tile-icon"><Home size={17} strokeWidth={1.85} /></span>
                  <span className="text-sm font-bold text-ink leading-tight">En mi dirección</span>
                </label>
                <label className="vb-tile">
                  <input
                    type="radio"
                    name="destination"
                    checked={deliveryDestination === "recipient"}
                    onChange={() => setDestination("recipient")}
                  />
                  <span className="vb-tile-icon"><Gift size={17} strokeWidth={1.85} /></span>
                  <span className="text-sm font-bold text-ink leading-tight">A quien la recibe</span>
                </label>
              </div>

              {/* ANIMATED EXPAND — CSS grid-rows accordion, no JS height calc needed */}
              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                  deliveryDestination ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                }`}
              >
                <div className="overflow-hidden">
                  {deliveryDestination === "self" && (
                    <div className="vb-panel space-y-3">
                      <GroupLabel>Tus datos</GroupLabel>
                      <Field
                        label="Nombre completo"
                        placeholder="Tu nombre"
                        name="name" autoComplete="name"
                        value={buyerName}
                        onChange={(e) => setBuyerField({ name: e.target.value })}
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field
                          label="WhatsApp"
                          type="tel"
                          placeholder="300 123 4567"
                          name="tel" autoComplete="tel"
                          value={buyerPhone}
                          onChange={(e) => setBuyerField({ phone: e.target.value })}
                        />
                        <Field
                          label="Email"
                          type="email"
                          placeholder="tu@email.com"
                          name="email" autoComplete="email"
                          value={buyerEmail}
                          onChange={(e) => setBuyerField({ email: e.target.value })}
                        />
                      </div>
                      <WhatsappNotice />
                      <div className="pt-2"><GroupLabel>Dirección de entrega</GroupLabel></div>
                      {addressFields}
                    </div>
                  )}

                  {deliveryDestination === "recipient" && (
                    <div className="vb-panel space-y-3">
                      <GroupLabel>Quien la recibe</GroupLabel>
                      <div className="grid grid-cols-2 gap-3">
                        <Field
                          label="Su nombre"
                          placeholder="Nombre"
                          autoComplete="off"
                          value={recipientName}
                          onChange={(e) => setRecipientField({ name: e.target.value })}
                        />
                        <Field
                          label="Su WhatsApp"
                          type="tel"
                          placeholder="300 123 4567"
                          autoComplete="off"
                          value={recipientPhone}
                          onChange={(e) => setRecipientField({ phone: e.target.value })}
                        />
                      </div>
                      {addressFields}
                      <p className="text-xs text-[#6B6B6B] leading-relaxed">
                        Su WhatsApp es solo para coordinar la entrega. No le contamos nada de la sorpresa.
                      </p>

                      <div className="pt-2"><GroupLabel>Tus datos</GroupLabel></div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field
                          label="Tu nombre"
                          placeholder="Nombre completo"
                          name="name" autoComplete="name"
                          value={buyerName}
                          onChange={(e) => setBuyerField({ name: e.target.value })}
                        />
                        <Field
                          label="Tu email"
                          type="email"
                          placeholder="tu@email.com"
                          name="email" autoComplete="email"
                          value={buyerEmail}
                          onChange={(e) => setBuyerField({ email: e.target.value })}
                        />
                      </div>
                      {optionalWhatsapp}
                    </div>
                  )}
                </div>
              </div>
            </div>

            )}

            {/* TIPO DE ENVÍO — el título de cada opción dice cuándo llega ; en
                orden de precio creciente. */}
            {!digital && (
            <div className="vb-card p-4 sm:p-5 space-y-2.5">
              <h2 className="text-lg font-bold text-ink tracking-tight px-0.5 pb-0.5">¿Cuándo debe llegar?</h2>

              <label className="vb-tile">
                <input
                  type="radio"
                  name="speed"
                  checked={!sameDaySelected && !exactDaySelected}
                  onChange={() => setSameDay(false)}
                />
                <span className="vb-tile-icon"><Truck size={17} strokeWidth={1.85} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">
                    {needsQuote ? "Fecha por acordar" : logo && !outOfZone ? `En ${LOGO_ORDER_ESTIMATE}` : !expressAllowed && !outOfZone ? `En ${LARGE_ORDER_ESTIMATE}` : !freeRoute ? `En ${deliveryEstimate(deliveryZone)}` : freeRunDay ? (freeToday ? `Hoy, ${freeRunDay}` : `El ${freeRunDay}`) : "Envío gratis"}
                  </span>
                  <span className="block text-xs text-[#6B6B6B] mt-0.5">
                    {outOfZone
                      ? "No disponible para esta ciudad"
                      : needsQuote
                        ? "La coordinamos contigo por WhatsApp"
                        : !expressAllowed
                          ? "Envío gratis en Bogotá"
                      : freeRoute
                        ? `Gratis en Bogotá los ${FREE_DAYS_LABEL}`
                        : now ? formatStandardWindow(now, deliveryDays(deliveryZone)) : "Envío estándar"}
                  </span>
                </span>
                {!noOnlineDelivery && (
                  <span className="text-sm font-bold text-ink shrink-0">
                    {optionPrice(null)}
                  </span>
                )}
                <TileRadio />
              </label>

              {sameDayOffered && freeToday ? null : sameDayOffered ? (
                <label className="vb-tile">
                  <input
                    type="radio"
                    name="speed"
                    checked={sameDaySelected}
                    disabled={!sameDayAvailable}
                    onChange={() => setSameDay(true)}
                  />
                  <span className="vb-tile-icon"><Zap size={17} strokeWidth={1.85} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">Hoy mismo</span>
                    <span className="block text-xs text-[#6B6B6B] mt-0.5">
                      {!sameDayOpen ? SAME_DAY_AVAILABILITY_HINT : deliveryZone ? SAME_DAY_PROMISE : "Para direcciones en Bogotá"}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-ink shrink-0">{optionPrice(SAME_DAY_SPEED)}</span>
                  <TileRadio />
                </label>
              ) : noOnlineDelivery ? null : !expressAllowed ? (
                <p className="text-xs text-[#6B6B6B] px-1">
                  {logo ? "Con logo" : `Para más de ${EXPRESS_MAX_BOXES} cajas`} no hay entrega hoy mismo ni en otra fecha.{" "}
                  <a
                    href={whatsappLink(`Hola Vivabox, quiero ${quantity} Vivabox y necesito una fecha de entrega especial. ¿Me ayudan?`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-ink underline underline-offset-2"
                  >
                    ¿Las necesitas antes? Escríbenos
                  </a>
                </p>
              ) : (
                <p className="text-xs text-[#6B6B6B] px-1">
                  {isFarZone(deliveryZone)
                    ? "Para esta ciudad no hay entrega hoy mismo ni en una fecha exacta."
                    : "La entrega hoy mismo solo está disponible en Bogotá."}
                </p>
              )}

              {exactDayOffered && (
                <>
                  <label className="vb-tile">
                    <input
                      type="radio"
                      name="speed"
                      checked={exactDaySelected}
                      // Se posa siempre en un día de pago ; un día gratis lo elige el
                      // comprador en el calendario.
                      onChange={() =>
                        setExactDay(
                          true,
                          selectedDate && !isFreeRunDate(selectedDate)
                            ? selectedDate
                            : exactDates.find((date) => !isFreeRunDate(date)) ?? ""
                        )
                      }
                    />
                    <span className="vb-tile-icon"><CalendarDays size={17} strokeWidth={1.85} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-ink">Otra fecha</span>
                      <span className="block text-xs text-[#6B6B6B] mt-0.5">
                        {exactDaySelected && selectedDate
                          ? `Llega el ${formatDayName(selectedDate)}`
                          : "Elige el día en el calendario"}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-ink shrink-0">{optionPrice(EXACT_DAY_SPEED, exactDaySelected ? selectedDate : undefined)}</span>
                    <TileRadio />
                  </label>
                  {exactDaySelected && (
                    <ExactDayPicker
                      dates={exactDates}
                      value={selectedDate}
                      isFree={deliveryZone === "bogota" ? (isBulkOrder(quantity) ? () => true : isFreeRunDate) : undefined}
                      onChange={(date) => setExactDay(true, date)}
                    />
                  )}
                </>
              )}

              {!noOnlineDelivery && (
                <p className="text-xs text-[#6B6B6B] px-1">{isBulkOrder(quantity) ? BULK_DELIVERY_HINT : SHARED_DELIVERY_HINT}</p>
              )}
            </div>

            )}

            {/* TOTAL */}
            <div className="vb-card p-4 sm:p-5 space-y-3">
              <div className="space-y-1.5 text-sm text-[#6B6B6B]">
                <div className="flex justify-between">
                  <span>Vivabox × {quantity}</span>
                  <span>${formatPrice(subtotal)}</span>
                </div>
                {!digital && (
                  <div className="flex justify-between">
                    <span>{sameDaySelected ? "Envío hoy mismo" : exactDaySelected ? "Envío el día elegido" : "Envío"}</span>
                    <span>{dateMissing ? "Elige la fecha" : needsQuote ? "Por confirmar" : deliveryZone ? (delivery > 0 ? `+$${formatPrice(delivery)}` : "Gratis") : outOfZone ? "No disponible" : "Según la ciudad"}</span>
                  </div>
                )}
                {hasBenefit && (
                  <div className="flex justify-between text-green-700">
                    <span>Beneficio</span>
                    <span>−${formatPrice(discount)}</span>
                  </div>
                )}
              </div>

              <div className="vb-well px-4 py-3 flex items-center justify-between">
                <span className="text-sm font-medium text-ink">Total</span>
                <span className="text-2xl font-semibold text-ink tracking-tight">${formatPrice(displayTotal)}</span>
              </div>

              {promoBlock}

              <div className="hidden lg:block pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="vb-btn-primary h-12 w-full disabled:opacity-60"
                >
                  {payLabel}
                </button>
                {missingMessage}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-ink/75">
              <span className="inline-flex items-center gap-1.5">
                <Lock size={13} strokeWidth={2} className="text-primary shrink-0" />
                Pago seguro
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} strokeWidth={2} className="text-green-700 shrink-0" />
                {digital ? "6 meses para usarla" : "Entrega garantizada"}
              </span>
            </div>
          </div>

        </div>
        </div>
      </div>

      {/* STICKY CTA — solo móvil ; en escritorio el botón vive en la tarjeta del total */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 vb-sticky-bar px-4 pt-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-[#6B6B6B] leading-tight">Total</p>
            <p className="font-semibold text-ink leading-tight truncate">${formatPrice(displayTotal)}</p>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="vb-btn-primary h-12 px-8 shrink-0 disabled:opacity-60"
          >
            {payLabel}
          </button>
        </div>
        {missingMessage}
      </div>
      </form>
    </section>
  )
}
