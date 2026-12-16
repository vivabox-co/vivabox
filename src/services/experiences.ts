import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { getSheetData } from "./sheet"
import { parseVisibleBadgeKeys } from "@/data/badges"
import { interleaveByOrder, SHOWCASE_CATEGORY_ORDER } from "@/utils/interleave"
import { formatCity } from "@/data/categories"
import type { ExperienceSchemaItem } from "@/data/boxSchema"
import type { Experience } from "@/types/experience"
import { categoryOrder, normalizeActivityKey, type MapCategory, type MapExperience } from "@/features/app-map/config"

const categoryMap: Record<string,string> = {
  gastro: "gastronomia",
  bienestar: "bienestar",
  aventura: "aventura",
  cultura: "cultura",
  estancias: "estancias"
}

const PLACEHOLDER_IMAGE = "/images/box-includes/vivabox-caja-regalo.webp"
const LOCAL_CACHE_DIR = path.join(process.cwd(), "public", "images", "experiences")

function isRemoteExperienceImage(url?: string): url is string {
  return !!url && (url.includes("images.pexels.com") || url.includes("images.unsplash.com"))
}

// Real photos committed to public/images/experiencias-reales/, named with a
// descriptive slug (see docs on the sheet's "imagen" column).
function isLocalExperienceImage(url?: string): url is string {
  return !!url && url.startsWith("/images/experiencias-reales/")
}

// Must stay in sync with localFileNameFor() in scripts/cache-experience-images.mjs
function resolveExperienceImage(url?: string): string {
  if (isLocalExperienceImage(url)) return url
  if (!isRemoteExperienceImage(url)) return PLACEHOLDER_IMAGE

  const hash = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16)
  const localPath = path.join(LOCAL_CACHE_DIR, `${hash}.webp`)

  return fs.existsSync(localPath) ? `/images/experiences/${hash}.webp` : url
}

function shuffle<T>(array:T[]):T[] {
  return [...array].sort(() => Math.random() - 0.5)
}

// Cover photo first, then whatever's listed in the sheet's "imagenes_adicionales"
// column (pipe-separated) -- each one resolved the same way as the cover.
function resolveGallery(row: Record<string, string>): string[] {
  const additional: string[] = (row.imagenesAdicionales || "")
    .split("|")
    .map((s: string) => s.trim())
    .filter(Boolean)
    .map(resolveExperienceImage)

  return [resolveExperienceImage(row.image), ...additional]
}

// Every published experience for the homepage's "Ejemplos de experiencias":
// the section filters and counts them in the browser ("Ver todas 16"), so it
// needs the full list. Shuffled within each category, then interleaved so the
// first cards mix categories. The homepage is statically cached (ISR): the
// order changes at each regeneration, never during hydration.
export async function getExperiencesPreview():Promise<Experience[]> {

  const rows = await getSheetData()

  const grouped:Record<string,Experience[]> = {}
  const seen = new Set<string>()

  for(const row of rows){
    const cat = categoryMap[String(row.category || "").trim().toLowerCase()]
    const title = String(row.title || "").trim()
    if(!cat || !title) continue

    // Same title, city and format = the same card twice for a visitor.
    const key = [title, row.city, row.format].join("|").toLowerCase()
    if(seen.has(key)) continue
    seen.add(key)

    ;(grouped[cat] ??= []).push({
      title,
      city: row.city,
      category: cat,
      image: resolveExperienceImage(row.image),
      gallery: resolveGallery(row),

      duration: row.duration,
      zone: row.zone,
      format: row.format,
      shortDescription: row.shortDescription,
      vivanote: row.vivanote,

      visibleBadges: parseVisibleBadgeKeys(row.visibleBadges)
    })
  }

  for(const cat of Object.keys(grouped)) grouped[cat] = shuffle(grouped[cat])

  // Round-robin without wrapping (unlike interleaveByOrder): each experience once.
  const ordered:Experience[] = []
  const passes = Math.max(0, ...Object.values(grouped).map(g => g.length))
  for(let i=0;i<passes;i++){
    for(const cat of SHOWCASE_CATEGORY_ORDER){
      if(grouped[cat]?.[i]) ordered.push(grouped[cat][i])
    }
  }

  return ordered
}

// Two experiences per category, for the product page's "algunas experiencias
// que podría elegir" section. Only 4 categories (per docs/08_product-page.md)
// to keep the section shorter than the homepage's -- "cultura" intentionally
// left out.
export async function getExperienceExamples():Promise<Experience[]> {

  const rows = await getSheetData()

  const categories = [
    "gastronomia",
    "bienestar",
    "aventura",
    "estancias"
  ]

  const grouped:Record<string,Experience[]> = {}

  for(const cat of categories){

    const activities = rows.filter(
      r => categoryMap[r.category?.toLowerCase()] === cat
    )

    grouped[cat] = shuffle(activities).slice(0,2).map(row => ({
      title: row.title,
      city: row.city,
      category: cat,
      image: resolveExperienceImage(row.image),
      gallery: resolveGallery(row),

      duration: row.duration,
      zone: row.zone,
      format: row.format,
      shortDescription: row.shortDescription,

      idealFor: row.idealFor,
      effortLevel: row.effortLevel,
      ambiance: row.ambiance,
      environment: row.environment,
      engagement: row.engagement,
      vivanote: row.vivanote,

      visibleBadges: parseVisibleBadgeKeys(row.visibleBadges)
    }))
  }

  const ordered:Experience[] = []

  for(let i=0;i<2;i++){
    for(const cat of categories){
      if(grouped[cat]?.[i]){
        ordered.push(grouped[cat][i])
      }
    }
  }

  return ordered
}

// Every published experience across all 5 categories, interleaved so
// consecutive items rarely share a category. Used by the internal
// /experience-showcase production tool (not linked from the live site) --
// no gallery resolution here since that page never opens the modal.
export async function getAllExperiences(): Promise<Experience[]> {

  const rows = await getSheetData()

  const categories = [
    "gastronomia",
    "bienestar",
    "aventura",
    "cultura",
    "estancias"
  ]

  const grouped: Record<string, Experience[]> = {}

  for (const cat of categories) {

    const activities = rows.filter(
      r => categoryMap[r.category?.toLowerCase()] === cat
    )

    grouped[cat] = shuffle(activities).map(row => ({
      title: row.title,
      city: row.city,
      category: cat,
      image: resolveExperienceImage(row.image),

      duration: row.duration,
      zone: row.zone,
      format: row.format,
      shortDescription: row.shortDescription,

      idealFor: row.idealFor,
      effortLevel: row.effortLevel,
      ambiance: row.ambiance,
      environment: row.environment,
      engagement: row.engagement,
      vivanote: row.vivanote,

      visibleBadges: parseVisibleBadgeKeys(row.visibleBadges)
    }))
  }

  return interleaveByOrder(grouped, SHOWCASE_CATEGORY_ORDER)
}

const SCHEMA_CATEGORY_LABELS: Record<string, string> = {
  gastro: "Gastronomía",
  bienestar: "Bienestar",
  aventura: "Aventura",
  cultura: "Cultura",
  estancias: "Estancias",
}

// Every published experience for the SEO/GEO structured data (JSON-LD only,
// never rendered). Stable order (category, then sheet order) and deduped by
// title + city, so crawlers always see the same complete list.
export async function getExperienceSchemaItems(): Promise<ExperienceSchemaItem[]> {

  const rows = await getSheetData()
  const seen = new Set<string>()
  const items: ExperienceSchemaItem[] = []

  for (const row of rows) {
    const key = String(row.category || "").trim().toLowerCase()
    const title = String(row.title || "").trim()
    const label = SCHEMA_CATEGORY_LABELS[key]

    if (!title || !label || !row.codigo_interno) continue

    const city = formatCity(row.city)
    const dedupeKey = `${title.toLowerCase()}|${(city || "").toLowerCase()}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    items.push({
      title,
      city,
      categoryLabel: label,
      description: String(row.shortDescription || "").trim() || undefined,
    })
  }

  const order = Object.keys(SCHEMA_CATEGORY_LABELS).map((k) => SCHEMA_CATEGORY_LABELS[k])
  return items.sort((a, b) => order.indexOf(a.categoryLabel) - order.indexOf(b.categoryLabel))
}

// An empty cell must not become 0 (Number("") === 0 would pin the experience
// off the coast of Africa); a decimal comma is accepted.
function parseCoordinate(value: string | undefined): number {
  const text = String(value ?? "").trim().replace(",", ".")
  return text === "" ? NaN : Number(text)
}

// Every published experience that has valid coordinates, in the compact shape
// the homepage's phone map needs (same fields the beneficiary app's map reads).
// Provider names, prices and exact addresses are deliberately not included.
export async function getMapExperiences(): Promise<MapExperience[]> {

  const rows = await getSheetData()
  const result: MapExperience[] = []

  for (const row of rows) {
    const category = String(row.category || "").trim().toLowerCase() as MapCategory
    const lat = parseCoordinate(row.ubicacion_lat)
    const lng = parseCoordinate(row.ubicacion_lng)

    if (!row.codigo_interno || !categoryOrder.includes(category) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue
    }

    result.push({
      id: String(row.codigo_interno).trim(),
      title: row.title,
      category,
      activityKey: normalizeActivityKey(row.tipo_actividad),
      lat,
      lng,
      city: row.city || row.zone || "",
      format: String(row.format || "").trim().toLowerCase(),
      photos: resolveGallery(row),
    })
  }

  return result
}
