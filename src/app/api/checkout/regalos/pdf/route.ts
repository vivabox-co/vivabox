import { getSupabase } from "@/services/supabase"
import { getHojasRegalo } from "@/features/regalo-pdf/hojasRegalo"
import { renderRegaloPdf } from "@/features/regalo-pdf/regaloPdf"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const problem = (message: string, status: number) =>
  new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  })

// La Vivabox digital para imprimir (PDF), enlazada en el correo « Pago
// confirmado ». Se genera al abrirla: lleva el nombre y el mensaje guardados
// en ese momento. El ventaId (UUID) es la llave, como en /regalos. `n` elige
// un regalo (desde 1); sin `n`, todos, una hoja cada uno.
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams
    const ventaId = params.get("ventaId") ?? ""
    const hojas = UUID_RE.test(ventaId) ? await getHojasRegalo(getSupabase(), ventaId) : null
    const n = params.get("n")
    const chosen = n === null ? hojas : hojas?.slice(Number(n) - 1, Number(n))
    if (!hojas || !chosen?.length || (n !== null && !/^[1-9]\d?$/.test(n))) {
      return problem("No encontramos esta Vivabox digital. Escríbenos por WhatsApp al 314 259 0291 y te ayudamos.", 404)
    }

    const pdf = await renderRegaloPdf(chosen)
    const name = chosen.length === 1 && chosen[0].para ? `Vivabox para ${chosen[0].para}` : "Vivabox para imprimir"
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Vivabox.pdf"; filename*=UTF-8''${encodeURIComponent(`${name}.pdf`).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    })
  } catch (error) {
    console.error("GIFT PDF ERROR:", error)
    return problem("No pudimos preparar tu Vivabox para imprimir. Inténtalo de nuevo en un momento.", 500)
  }
}
