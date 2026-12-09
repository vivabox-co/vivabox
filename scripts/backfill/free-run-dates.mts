// Complète la trace de la tournée gratuite (delivery_speed = 'free_run' +
// delivery_date) pour les ventes payées depuis la mise en ligne de la règle
// (8 déc. 2026, 17:56 Bogotá) et pas encore envoyées. Les ventes d'avant
// relevaient d'une autre offre : on n'y touche pas.
//
// Lecture seule par défaut ; --apply pour écrire.
//   npx tsx --env-file=.env.local scripts/backfill/free-run-dates.mts
//   npx tsx --env-file=.env.local scripts/backfill/free-run-dates.mts --apply

import { createClient } from "@supabase/supabase-js"
import { FREE_RUN_SPEED, freeRunDateForPayment, isFreeRunVenta } from "../../src/features/checkout/freeDelivery"

const SINCE = "2026-12-08T22:56:00Z"
const apply = process.argv.includes("--apply")

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

const { data, error } = await supabase
  .from("ventas")
  .select("id, created_at, paid_at, status, quantity, buyer_name, delivery_type, delivery_speed, delivery_price, delivery_ciudad, delivery_date")
  .gte("created_at", SINCE)
  .in("status", ["paid", "completed"])
  .is("shipped_at", null)
  .order("paid_at")

if (error) throw error

const todo = (data ?? []).filter((v) => isFreeRunVenta(v) && v.paid_at && !(v.delivery_speed === FREE_RUN_SPEED && v.delivery_date))

if (!todo.length) console.log("Rien à compléter.")
for (const v of todo) {
  const date = freeRunDateForPayment(new Date(v.paid_at!))
  console.log(`${apply ? "ÉCRIT" : "À écrire"} : ${v.id} · ${v.buyer_name} · ${v.quantity} boîte(s) · payé ${v.paid_at} → tournée du ${date}`)
  if (apply) {
    const { error: e } = await supabase.from("ventas").update({ delivery_speed: FREE_RUN_SPEED, delivery_date: date }).eq("id", v.id)
    if (e) console.error("  ÉCHEC", e)
  }
}
