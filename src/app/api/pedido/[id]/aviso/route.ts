import { NextResponse } from "next/server"

import { isTrackable, trackingView } from "@/features/order-tracking/orderTracking"
import { sendNotArrivedAlertEmail } from "@/services/email"
import { paymentReference } from "@/services/manualPayment"
import { getSupabase } from "@/services/supabase"
import { findTrackingVenta } from "@/services/trackingVenta"
import { checkRateLimits, getClientIp } from "@/utils/rateLimit"

type Contact = {
  buyer_phone: string | null
  recipient_contact: string | null
  delivery_direccion: string | null
}

// « Todavía no ha llegado »: el comprador avisa desde /pedido/[id]. Solo avisa
// al equipo por correo; no escribe nada en la venta.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const venta = await findTrackingVenta(id)
    if (!venta || !isTrackable(venta)) return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 })

    // La página pudo quedar abierta desde antes: manda el estado real.
    const view = trackingView(venta, new Date())
    if (!view.canReport) return NextResponse.json({ ok: false, error: "NOT_LATE" }, { status: 409 })

    const supabase = getSupabase()
    const allowed = await checkRateLimits(supabase, "pedido_aviso", [
      { identifier: `ip:${getClientIp(req)}`, maxAttempts: 10, windowMinutes: 60 },
      { identifier: `venta:${venta.id}`, maxAttempts: 3, windowMinutes: 24 * 60 },
    ])
    if (!allowed) return NextResponse.json({ ok: false, error: "TOO_MANY" }, { status: 429 })

    // Datos solo para el equipo: nunca vuelven a la página. Si faltan, el aviso sale igual.
    const { data: contact, error } = await supabase
      .from("ventas")
      .select("buyer_phone, recipient_contact, delivery_direccion")
      .eq("id", venta.id)
      .maybeSingle<Contact>()
    if (error) console.error("PEDIDO AVISO CONTACT ERROR:", error)

    const sent = await sendNotArrivedAlertEmail({
      ventaId: venta.id,
      reference: paymentReference(venta.id),
      dueText: view.card.when?.value ?? "—",
      shippedAt: venta.shipped_at,
      buyerName: venta.buyer_name,
      buyerPhone: contact?.buyer_phone,
      recipientName: venta.recipient_name,
      recipientContact: contact?.recipient_contact,
      address: contact?.delivery_direccion,
      city: venta.delivery_ciudad,
      addressExtra: venta.delivery_detalles,
    })
    // Si el correo no sale, el comprador debe saberlo: nadie más se entera.
    if (!sent) return NextResponse.json({ ok: false, error: "SERVER_ERROR" }, { status: 502 })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("PEDIDO AVISO ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" }, { status: 500 })
  }
}
