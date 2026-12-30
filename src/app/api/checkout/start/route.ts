import { NextResponse, after } from "next/server"
import { boxes } from "@/data/boxes"
import { LOGO_MIN_BOXES, MAX_ONLINE_QUANTITY, subtotalFor } from "@/data/volumePricing"
import { getSupabase } from "@/services/supabase"
import { reportSecurityEvent } from "@/services/securityAlert"
import { isBaitCode } from "@/features/promotions/baitCodes"
import { validatePromoCode } from "@/features/promotions/validatePromoCode"
import { isTestPriceCode, getTestTotal, TEST_PROMO_MARKER } from "@/features/promotions/testPriceCode"
import { FREE_RUN_SPEED, deliveryQuote, isPaidSameDayAvailable } from "@/features/checkout/freeDelivery"
import { EXACT_DAY_SPEED, isExactDayAvailable } from "@/features/checkout/exactDay"
import { resolveCity } from "@/features/checkout/location"
import { EXPRESS_MAX_BOXES, isFarZone, isLargeOrder, logoDetails, needsDeliveryQuote } from "@/features/checkout/delivery"
import { SAME_DAY_SPEED } from "@/features/checkout/sameDay"
import { checkRateLimits, getClientIp } from "@/utils/rateLimit"
import { isValidEmail } from "@/utils/isValidEmail"

const RATE_LIMIT_MAX_ATTEMPTS = 5
const RATE_LIMIT_WINDOW_MINUTES = 15
const GLOBAL_RATE_LIMIT_MAX_ATTEMPTS = 100
const GLOBAL_RATE_LIMIT_WINDOW_MINUTES = 10

// Création de ventas : large pour un vrai acheteur (retours en arrière,
// changement de box), mais empêche de remplir la base — et, via
// manual-payment, d'envoyer des emails Vivabox à des adresses de tiers.
const START_MAX_ATTEMPTS = 15
const START_WINDOW_MINUTES = 15

// Texte libre du formulaire : jamais autre chose qu'une chaîne, coupée à une
// longueur raisonnable (aucun champ légitime n'approche ces plafonds).
function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

export async function POST(req: Request) {
  try {
    const body = await req.json()

    const { box: boxSlug, quantity, delivery, destination, promoCode } = body

    const buyer = {
      name: text(body.buyer?.name, 100),
      email: text(body.buyer?.email, 254),
      phone: text(body.buyer?.phone, 30),
    }
    const recipient = {
      name: text(body.recipient?.name, 100),
      phone: text(body.recipient?.phone, 30),
    }
    const address = {
      address: text(body.address?.address, 200),
      city: text(body.address?.city, 80),
      addressExtra: text(body.address?.addressExtra, 200),
    }

    // La zona (y con ella el precio) se deduce aquí de la ciudad; cualquier
    // zona enviada por el cliente se ignora.
    const resolved = resolveCity(address.city)
    const place = resolved.status === "found" && resolved.place.zone !== "outside" ? resolved.place : null
    const zone = place && place.zone !== "outside" ? place.zone : null

    if (!boxSlug || typeof boxSlug !== "string") {
      return NextResponse.json({ ok: false, error: "INVALID_BOX" })
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ONLINE_QUANTITY) {
      return NextResponse.json({ ok: false, error: "INVALID_QUANTITY" })
    }

    // El logo va impreso en la caja: nunca en una venta digital.
    const withLogo = body.logo === true && delivery?.type !== "digital"
    if (withLogo && quantity < LOGO_MIN_BOXES) {
      return NextResponse.json({ ok: false, error: "INVALID_QUANTITY" })
    }

    if (!buyer.name || !buyer.email) {
      return NextResponse.json({ ok: false, error: "MISSING_BUYER" })
    }

    if (!isValidEmail(buyer.email)) {
      return NextResponse.json({ ok: false, error: "INVALID_EMAIL" })
    }

    if (!delivery?.type || !["physical", "digital"].includes(delivery.type)) {
      return NextResponse.json({ ok: false, error: "INVALID_DELIVERY_TYPE" })
    }

    if (delivery.type === "physical") {
      if (!["self", "recipient"].includes(destination)) {
        return NextResponse.json({ ok: false, error: "MISSING_DESTINATION" })
      }

      if (!address.address || !address.city) {
        return NextResponse.json({ ok: false, error: "MISSING_ADDRESS" })
      }

      // Fuera de la zona, ambigua o no reconocida.
      if (!zone) {
        return NextResponse.json({ ok: false, error: "OUT_OF_ZONE" })
      }

      if (destination === "recipient" && (!recipient.name || !recipient.phone)) {
        return NextResponse.json({ ok: false, error: "MISSING_RECIPIENT" })
      }

      if (destination === "self" && !buyer.phone) {
        return NextResponse.json({ ok: false, error: "MISSING_BUYER_PHONE" })
      }
    }

    // Pedido grande fuera de Bogotá : la livraison se convient avec l'équipe.
    if (delivery.type === "physical" && needsDeliveryQuote(zone, quantity)) {
      return NextResponse.json({ ok: false, error: "DELIVERY_QUOTE_REQUIRED" })
    }

    // Envío el mismo día : revalidado ici (zone + heure de Bogotá), jamais
    // cru sur parole — l'UI peut avoir été ouverte avant l'heure limite.
    const sameDay = delivery.speed === SAME_DAY_SPEED

    if (sameDay && (delivery.type !== "physical" || zone !== "bogota" || withLogo || quantity > EXPRESS_MAX_BOXES || !isPaidSameDayAvailable())) {
      return NextResponse.json({ ok: false, error: "SAME_DAY_UNAVAILABLE" })
    }

    // Día exacto : la fecha elegida también se revalida aquí.
    const exactDay = delivery.speed === EXACT_DAY_SPEED

    if (exactDay && (delivery.type !== "physical" || isFarZone(zone) || withLogo || quantity > EXPRESS_MAX_BOXES || !isExactDayAvailable(delivery.date))) {
      return NextResponse.json({ ok: false, error: "EXACT_DAY_UNAVAILABLE" })
    }

    const box = boxes.find((b) => b.slug === boxSlug)

    if (!box) {
      return NextResponse.json({ ok: false, error: "INVALID_BOX" })
    }

    const supabase = getSupabase()
    const ip = getClientIp(req)

    const startAllowed = await checkRateLimits(supabase, "start", [
      { identifier: `ip:${ip}`, maxAttempts: START_MAX_ATTEMPTS, windowMinutes: START_WINDOW_MINUTES },
    ])

    if (!startAllowed) {
      return NextResponse.json({ ok: false, error: "TOO_MANY_ATTEMPTS" })
    }

    // Prix dégressif (voir data/volumePricing.ts).
    const subtotal = subtotalFor(quantity, withLogo)
    // Un solo envío por pedido (ver delivery.ts) ; gratis en Bogotá los días
    // de ruta (ver freeDelivery.ts).
    const quote =
      delivery.type === "physical" && zone
        ? deliveryQuote({
            zone,
            quantity,
            speed: sameDay ? SAME_DAY_SPEED : exactDay ? EXACT_DAY_SPEED : null,
            date: exactDay ? delivery.date : null,
          })
        : { base: 0, extra: 0 }
    // Ruta gratis de Bogotá (martes/viernes) : se guarda como opción elegida ;
    // la fecha de la ruta se fija al pago (finalizeVentaPayment).
    const freeRun = delivery.type === "physical" && zone === "bogota" && !sameDay && !exactDay && !withLogo && !isLargeOrder(quantity)
    const originalDeliveryPrice = quote.base
    let deliveryPrice = originalDeliveryPrice
    let discount = 0
    let chargedSubtotal = subtotal

    // Le code promo n'est jamais bloquant : un code invalide/expiré/déjà
    // utilisé fait juste tomber le panier au prix plein, il ne casse jamais
    // l'achat (docs/09_checkout.md — la promo est additive, jamais requise).
    let promoCodeInput: string | null = null
    let promoWarning: string | null = null

    if (typeof promoCode === "string" && promoCode.trim()) {
      const normalizedPromo = promoCode.trim().toUpperCase()

      // Piège : alerte silencieuse, le flux continue exactement comme pour un
      // mauvais code (voir promo/validate). Après le test du code "prix test".
      if (!isTestPriceCode(normalizedPromo) && isBaitCode(normalizedPromo)) {
        after(() => reportSecurityEvent(supabase, req, "bait_promo_code", normalizedPromo))
      }

      // Le code "prix test" correct échappe à la limite (voir promo/validate).
      // Pas de compteur par code (voir promo/validate) ; l'IP d'abord.
      const promoAllowed = isTestPriceCode(normalizedPromo)
        ? true
        : await checkRateLimits(supabase, "promo", [
            { identifier: `ip:${ip}`, maxAttempts: RATE_LIMIT_MAX_ATTEMPTS, windowMinutes: RATE_LIMIT_WINDOW_MINUTES },
            { identifier: "global", maxAttempts: GLOBAL_RATE_LIMIT_MAX_ATTEMPTS, windowMinutes: GLOBAL_RATE_LIMIT_WINDOW_MINUTES },
          ])

      if (!promoAllowed) {
        promoWarning = "TOO_MANY_ATTEMPTS"
      } else if (isTestPriceCode(normalizedPromo)) {
        // Code "prix test" (voir testPriceCode.ts) : montant symbolique pour
        // tester le vrai parcours en production. Une seule unité, livraison
        // offerte ; discount garde l'écart avec le prix normal pour la compta.
        if (quantity === 1) {
          chargedSubtotal = getTestTotal()
          deliveryPrice = 0
          discount = subtotal + originalDeliveryPrice - chargedSubtotal
          promoCodeInput = TEST_PROMO_MARKER
        } else {
          promoWarning = "INVALID_CODE"
        }
      } else {
        const result = await validatePromoCode(supabase, normalizedPromo, buyer.email)

        if (result.valid) {
          deliveryPrice = 0
          discount = originalDeliveryPrice
          promoCodeInput = normalizedPromo
        } else {
          promoWarning = result.error
        }
      }
    }

    // Les suppléments s'ajoutent après les promos : un code ne les réduit pas.
    deliveryPrice += quote.extra

    const total = chargedSubtotal + deliveryPrice

    const isPhysical = delivery.type === "physical"
    const isRecipient = isPhysical && destination === "recipient"

    const { data, error } = await supabase
      .from("ventas")
      .insert({
        box_slug: box.slug,
        quantity,

        buyer_name: buyer.name,
        buyer_email: buyer.email,
        buyer_phone: buyer.phone,

        delivery_type: delivery.type,
        delivery_speed: sameDay ? SAME_DAY_SPEED : exactDay ? EXACT_DAY_SPEED : freeRun ? FREE_RUN_SPEED : null,
        ...(exactDay && { delivery_date: delivery.date }),

        recipient_name: isPhysical ? (isRecipient ? recipient.name : buyer.name) : "",
        recipient_contact: isPhysical ? (isRecipient ? recipient.phone : buyer.phone) : "",

        delivery_direccion: isPhysical ? address.address : "",
        // Nombre oficial: « Bogotá » o « Chía, Cundinamarca ».
        delivery_ciudad: isPhysical ? place!.label : "",
        delivery_detalles: isPhysical ? logoDetails(address.addressExtra, withLogo) : "",

        subtotal: chargedSubtotal,
        delivery_price: deliveryPrice,
        total,

        promo_code_input: promoCodeInput,
        discount,
      })
      .select("id")
      .single()

    if (error || !data) {
      console.error("SUPABASE INSERT ERROR:", error)
      return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
    }

    return NextResponse.json({
      ok: true,
      ventaId: data.id,
      pricing: { subtotal: chargedSubtotal, delivery: deliveryPrice, total, discount },
      promoApplied: promoCodeInput !== null,
      promoWarning,
    })

  } catch (error) {
    console.error("START ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}
