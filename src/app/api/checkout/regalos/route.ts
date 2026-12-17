import { NextResponse } from "next/server"
import { getSupabase } from "@/services/supabase"
import { ensureDigitalGifts } from "@/features/checkout/digitalGifts"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Links de regalo de una venta digital, para la página de éxito. Solo salen
// si la venta está pagada ; el ventaId (UUID) es la llave, como en /message.
export async function GET(req: Request) {
  try {
    const ventaId = new URL(req.url).searchParams.get("ventaId") ?? ""
    if (!UUID_RE.test(ventaId)) return NextResponse.json({ ok: false, error: "MISSING_VENTA_ID" })

    const result = await ensureDigitalGifts(getSupabase(), ventaId)
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("GIFT LINKS ERROR:", error)
    return NextResponse.json({ ok: false, error: "SERVER_ERROR" })
  }
}
