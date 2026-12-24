import { readFile } from "node:fs/promises"
import path from "node:path"
import fontkit from "@pdf-lib/fontkit"
import {
  PDFDocument, popGraphicsState, pushGraphicsState, rgb, setCharacterSpacing,
  type Color, type PDFFont, type PDFPage,
} from "pdf-lib"
import QRCode from "qrcode"
import { HEART } from "@/features/checkout/personalMessage"

// La Vivabox digital para imprimir: una hoja Carta por regalo. La parte fija
// viene de assets/plantilla.pdf (scripts/regalo-pdf/plantilla.py) ; aquí se
// escriben el nombre, el mensaje, el código, el QR y la fecha.

export type HojaRegalo = {
  para: string
  mensaje: string
  // Con mensaje, la firma guardada ; sin mensaje, el nombre de quien compró.
  de: string
  code: string
  url: string
  expiresAt: string | null
}

const ASSETS = path.join(process.cwd(), "src/features/regalo-pdf/assets")
const MM = 72 / 25.4
const [WIDTH, HEIGHT] = [612, 792]
const LEFT = 14
const TEXT_WIDTH = 187.9
const MESSAGE_WIDTH = TEXT_WIDTH - 9

const INK = rgb(0x18 / 255, 0x14 / 255, 0x0f / 255)
const GREY = rgb(0x3d / 255, 0x39 / 255, 0x33 / 255)
const ORANGE = rgb(1, 0x84 / 255, 0x06 / 255)

// Alto de cada bloque y dónde está en la página 2 de la plantilla (mm).
const BLOQUES = {
  codigo: { top: 5, height: 54.6 },
  pasos: { top: 70, height: 23.7 },
  ejemplos: { top: 110, height: 53.8 },
}
const HEADER_BOTTOM = 33
const FOOTER_TOP = 258.5
const MESSAGE_MAX_HEIGHT = 44

const HEART_PATH =
  "M184 299C178 296 172 294 168 289C136 251 101 211 76 174C62 153 58 134 59 110C60 80 73 61 101 59C132 58 156 82 172 113C190 76 224 36 256 36C278 36 289 57 289 82C289 101 284 116 273 136C244 188 218 239 190 292ZM180 283C204 237 232 185 262 132C272 113 277 100 277 83C276 62 270 49 255 49C223 51 185 101 177 139L174 150L167 141C162 111 137 74 101 73C81 73 71 86 69 110C68 132 73 148 86 167C112 204 148 247 180 283Z"

type Fonts = { regular: PDFFont; bold: PDFFont; extra: PDFFont; emoji: () => Promise<PDFFont> }
type Run = { text: string; font: PDFFont }

const segmenter = new Intl.Segmenter("es", { granularity: "grapheme" })

// VIVAXBSND5V9 → VIVA-XBSN-D5V9
export function displayCode(code: string) {
  return code.replace(/[^A-Z0-9]/gi, "").toUpperCase().match(/.{1,4}/g)?.join("-") ?? ""
}

const characterSets = new WeakMap<PDFFont, Set<number>>()

function supports(font: PDFFont, text: string) {
  let known = characterSets.get(font)
  if (!known) characterSets.set(font, (known = new Set(font.getCharacterSet())))
  return Array.from(text).every(char => known.has(char.codePointAt(0)!))
}

// La fuente del sitio no tiene emojis: van con Noto Emoji (en negro). Lo que
// ninguna de las dos sabe dibujar se quita, en vez de imprimir un cuadro vacío.
async function toRuns(text: string, font: PDFFont, fonts: Fonts): Promise<Run[]> {
  const runs: Run[] = []
  for (const { segment } of segmenter.segment(text.normalize("NFC"))) {
    let run: Run | null = null
    if (supports(font, segment)) run = { text: segment, font }
    else {
      const emoji = await fonts.emoji()
      const plain = segment.replace(/[\uFE0E\uFE0F]/g, "")
      if (plain && supports(emoji, plain)) run = { text: plain, font: emoji }
    }
    if (!run) continue
    const last = runs.at(-1)
    if (last?.font === run.font) last.text += run.text
    else runs.push(run)
  }
  return runs
}

// En mm.
const runsWidth = (runs: Run[], size: number) =>
  runs.reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, size), 0) / MM

async function wrap(text: string, font: PDFFont, fonts: Fonts, size: number, maxWidth: number) {
  const lines: Run[][] = []
  for (const paragraph of text.split("\n")) {
    let line = ""
    const words = paragraph.split(/\s+/).filter(Boolean)
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (runsWidth(await toRuns(candidate, font, fonts), size) <= maxWidth) {
        line = candidate
        continue
      }
      if (line) lines.push(await toRuns(line, font, fonts))
      line = ""
      // Una palabra más ancha que la hoja se corta.
      for (const { segment } of segmenter.segment(word)) {
        if (line && runsWidth(await toRuns(line + segment, font, fonts), size) > maxWidth) {
          lines.push(await toRuns(line, font, fonts))
          line = ""
        }
        line += segment
      }
    }
    if (line) lines.push(await toRuns(line, font, fonts))
  }
  return lines.filter(line => line.length > 0)
}

// `y` es la línea de base, en mm desde arriba.
function drawRuns(page: PDFPage, runs: Run[], x: number, y: number, size: number, color: Color, spacing = 0) {
  let cursor = x * MM
  page.pushOperators(pushGraphicsState(), setCharacterSpacing(spacing))
  for (const run of runs) {
    page.drawText(run.text, { x: cursor, y: HEIGHT - y * MM, size, font: run.font, color })
    cursor += run.font.widthOfTextAtSize(run.text, size) + spacing * Array.from(run.text).length
  }
  page.pushOperators(popGraphicsState())
  return cursor / MM
}

function drawQr(page: PDFPage, url: string, x: number, y: number, side: number) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" })
  let d = ""
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.get(row, col)) continue
      let end = col
      while (end + 1 < modules.size && modules.get(row, end + 1)) end++
      d += `M${col} ${row}H${end + 1}V${row + 1}H${col}Z`
      col = end
    }
  }
  page.drawSvgPath(d, { x: x * MM, y: HEIGHT - y * MM, scale: (side * MM) / modules.size, color: INK })
}

async function drawFrom(page: PDFPage, de: string, y: number, x: number, fonts: Fonts) {
  const heart = de.endsWith(HEART)
  const name = heart ? de.slice(0, -HEART.length).trim() : de
  const runs = await toRuns(name ? `De parte de ${name}` : "", fonts.bold, fonts)
  const end = drawRuns(page, runs, x, y, 12, INK)
  if (!heart) return
  // Mismo corazón dibujado a mano que la carta (checkout/components/Corazon.tsx).
  const scale = 12 / 272
  page.drawSvgPath(HEART_PATH, {
    x: (runs.length ? end + 1.2 : x) * MM - 54 * scale,
    y: HEIGHT - (y - 3.6) * MM + 32 * scale,
    scale, color: INK, borderColor: INK, borderWidth: 11.5,
  })
}

const dateFormat = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota", day: "numeric", month: "long", year: "numeric",
})

export async function renderRegaloPdf(hojas: HojaRegalo[]): Promise<Uint8Array> {
  const asset = (name: string) => readFile(path.join(ASSETS, name))
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle("Vivabox para imprimir")
  pdf.setLanguage("es-CO")

  const [template, regular, bold, extra] = await Promise.all([
    asset("plantilla.pdf").then(bytes => PDFDocument.load(bytes)),
    asset("PlusJakartaSans_400Regular.ttf").then(bytes => pdf.embedFont(bytes, { subset: true })),
    asset("PlusJakartaSans_700Bold.ttf").then(bytes => pdf.embedFont(bytes, { subset: true })),
    asset("PlusJakartaSans_800ExtraBold.ttf").then(bytes => pdf.embedFont(bytes, { subset: true })),
  ])
  let emoji: Promise<PDFFont> | undefined
  const fonts: Fonts = {
    regular, bold, extra,
    emoji: () => (emoji ??= asset("NotoEmoji_400Regular.ttf").then(bytes => pdf.embedFont(bytes))),
  }

  const [base, blocksPage] = template.getPages()
  const background = await pdf.embedPage(base)
  const blocks = await Promise.all(
    Object.values(BLOQUES).map(({ top, height }) =>
      pdf.embedPage(blocksPage, {
        left: 0, right: WIDTH,
        top: HEIGHT - (top - 0.5) * MM,
        bottom: HEIGHT - (top + height + 0.5) * MM,
      })
    )
  )

  for (const hoja of hojas) {
    const page = pdf.addPage([WIDTH, HEIGHT])
    page.drawPage(background, { x: 0, y: 0 })

    // El mensaje se achica solo si no cabe (muchos saltos de línea).
    const mensaje = hoja.mensaje.trim()
    let size = 13.5
    let lines = mensaje ? await wrap(mensaje, fonts.regular, fonts, size, MESSAGE_WIDTH) : []
    const hasFrom = !!hoja.de.trim()
    const messageHeight = () => 2 + (lines.length * size * 1.55) / MM + (hasFrom ? 8.3 : 0)
    while (lines.length && messageHeight() > MESSAGE_MAX_HEIGHT && size > 5) {
      size -= 0.5
      lines = await wrap(mensaje, fonts.regular, fonts, size, MESSAGE_WIDTH)
    }
    const hasMessage = lines.length > 0

    const para = await toRuns(hoja.para.trim() ? `${hoja.para.trim()},` : "", fonts.extra, fonts)
    const title = para.length
      ? [para, await toRuns("esto es para ti", fonts.extra, fonts)]
      : [await toRuns("Esto es para ti", fonts.extra, fonts)]
    const titleHeight = title.length * 11.43 + 7.5 + (!hasMessage && hasFrom ? 11.3 : 0)

    // Los bloques se reparten en la hoja con el mismo espacio entre ellos.
    const heights = [
      titleHeight,
      ...(hasMessage ? [messageHeight()] : []),
      ...Object.values(BLOQUES).map(block => block.height),
    ]
    const gap = (FOOTER_TOP - HEADER_BOTTOM - heights.reduce((a, b) => a + b, 0)) / (heights.length + 1)
    let y = HEADER_BOTTOM + gap

    title.forEach((runs, i) => {
      // Un nombre largo se achica para quedar en una línea.
      const fitted = Math.min(30, (30 * TEXT_WIDTH) / runsWidth(runs, 30))
      const spacing = -0.02 * fitted
      drawRuns(page, runs, LEFT, y + 10.03 + i * 11.43, fitted, INK, spacing)
    })
    const subtitle = y + title.length * 11.43 + 6.48
    drawRuns(page, [{ text: "Una experiencia para vivir. Tú eliges cuál.", font: fonts.regular }], LEFT, subtitle, 12.5, GREY)
    if (!hasMessage && hasFrom) await drawFrom(page, hoja.de.trim(), subtitle + 11.38, LEFT, fonts)
    y += titleHeight + gap

    if (hasMessage) {
      const height = messageHeight()
      const line = (size * 1.55) / MM
      page.drawRectangle({ x: LEFT * MM, y: HEIGHT - (y + height) * MM, width: 1.2 * MM, height: height * MM, color: ORANGE })
      // Línea de base dentro de su renglón: (1,55 − 1,26) / 2 + 1,038 em.
      lines.forEach((runs, i) => drawRuns(page, runs, LEFT + 8.2, y + 1 + i * line + (1.183 * size) / MM, size, INK))
      if (hasFrom) await drawFrom(page, hoja.de.trim(), y + height - 1.94, LEFT + 8.2, fonts)
      y += height + gap
    }

    Object.values(BLOQUES).forEach((block, i) => {
      page.drawPage(blocks[i], { x: 0, y: HEIGHT - (y + block.height + 0.5) * MM })
      if (i === 0) {
        drawQr(page, hoja.url, 23.35, y + 9.3, 36)
        drawRuns(page, [{ text: displayCode(hoja.code), font: fonts.extra }], 70.26, y + 28.9, 21, INK, 1.26)
      }
      y += block.height + gap
    })

    if (hoja.expiresAt) {
      const end = drawRuns(page, [{ text: "Válida hasta el ", font: fonts.regular }], LEFT, 266.17, 9.5, GREY)
      drawRuns(page, [{ text: dateFormat.format(new Date(hoja.expiresAt)), font: fonts.bold }], end, 266.17, 9.5, INK)
    }
  }

  return pdf.save()
}
