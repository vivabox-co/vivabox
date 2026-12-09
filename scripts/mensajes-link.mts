// Crée (ou renouvelle) le lien secret /mensajes/[jeton] d'une commande de
// plusieurs boîtes, pour qu'une cliente écrive un message par boîte après coup.
// Le jeton est à usage unique ; il expire au bout de 14 jours par défaut.
//
// Lecture seule par défaut ; --apply pour écrire. Prérequis : migration
// « message_token » de supabase/schema.sql appliquée.
//   npx tsx --env-file=.env.local scripts/mensajes-link.mts <ventaId>
//   npx tsx --env-file=.env.local scripts/mensajes-link.mts <ventaId> --apply [--days=14]

import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const ventaId = process.argv[2]
const apply = process.argv.includes("--apply")
const days = Number(process.argv.find(a => a.startsWith("--days="))?.split("=")[1] ?? 14)
const SITE = process.env.SITE_URL || "https://www.vivabox.com.co"

if (!ventaId || ventaId.startsWith("--")) {
  console.error("Usage : mensajes-link.mts <ventaId> [--apply] [--days=14]")
  process.exit(1)
}

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

const { data: venta, error } = await supabase
  .from("ventas")
  .select("id, status, quantity, buyer_name, buyer_email, message_mensaje, message_cajas")
  .eq("id", ventaId)
  .maybeSingle()

if (error) throw error
if (!venta) {
  console.error("Vente introuvable.")
  process.exit(1)
}

console.log(`${venta.id} · ${venta.buyer_name} <${venta.buyer_email}> · ${venta.quantity} boîte(s) · statut ${venta.status}`)
console.log(`Message actuel : ${venta.message_cajas ? "déjà par boîte" : JSON.stringify(venta.message_mensaje)}`)
if (venta.quantity < 2) console.warn("Attention : une seule boîte, la page par boîte n'a pas de sens ici.")
if (!["paid", "completed"].includes(venta.status)) console.warn("Attention : la vente n'est pas payée.")

if (!apply) {
  console.log("\nLecture seule : relancer avec --apply pour créer le lien.")
  process.exit(0)
}

const token = randomBytes(32).toString("base64url")
const expires = new Date(Date.now() + days * 86_400_000).toISOString()

const { error: updateError } = await supabase
  .from("ventas")
  .update({ message_token: token, message_token_expires_at: expires, message_token_used_at: null })
  .eq("id", venta.id)
if (updateError) throw updateError

console.log(`\nLien (valable jusqu'au ${expires}) :\n${SITE}/mensajes/${token}`)
