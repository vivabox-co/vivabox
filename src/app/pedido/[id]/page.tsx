import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { isTrackable, trackingView } from "@/features/order-tracking/orderTracking"
import { paymentReference } from "@/services/manualPayment"
import { findTrackingVenta } from "@/services/trackingVenta"
import PedidoView from "./PedidoView"

export const dynamic = "force-dynamic"

// Link privado: ni indexado, ni enviado a los sitios a los que enlaza.
export const metadata: Metadata = {
  title: "Así va tu pedido | Vivabox",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const venta = await findTrackingVenta(id)
  if (!venta) notFound()

  // Sin pago confirmado, o digital: la confirmación ya cuenta lo que sigue.
  if (!isTrackable(venta)) {
    const unpaid = venta.status !== "paid" && venta.status !== "completed"
    redirect(`/checkout/success?ventaId=${venta.id}${unpaid ? "&pending=1" : ""}`)
  }

  const now = new Date()
  return (
    <PedidoView
      ventaId={venta.id}
      reference={paymentReference(venta.id)}
      view={trackingView(venta, now)}
      reportedView={trackingView(venta, now, true)}
    />
  )
}
