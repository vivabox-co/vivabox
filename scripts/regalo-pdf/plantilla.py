"""Genera src/features/regalo-pdf/assets/plantilla.pdf : la parte fija de la hoja imprimible.

Uso : python scripts/regalo-pdf/plantilla.py   (Windows con Edge, pymupdf y Pillow)

Página 1 : fondo, banda, logo y pie. Página 2 : cuadro del código, « ¿Cómo funciona? »
y « Ejemplos de experiencias », cada bloque en la posición que recorta regaloPdf.ts.
Los textos de cada regalo (nombre, mensaje, código, QR, fecha) los escribe el sitio.
Si cambia una altura de bloque aquí, cambiar BLOQUES en regaloPdf.ts.
"""
import base64, io, pathlib, shutil, subprocess, tempfile
import pymupdf
from PIL import Image, ImageOps

AQUI = pathlib.Path(__file__).resolve().parent
SITIO = AQUI.parent.parent
ASSETS = SITIO / "src/features/regalo-pdf/assets"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
GRIS = "#3D3933"

# (carpeta, foto, título, ciudad, categoría, color)
CINCO = [("taller-sushi-pacho", 2, "Taller de sushi", "Pacho", "Gastronomía", "#FF8406"),
         ("masaje-relajante-bogota", 3, "Masaje relajante en casa", "Bogotá", "Bienestar", "#0294D2"),
         ("rafting-rapel-cascada-tobia", 3, "Rafting & rapel de cascada", "Tobia", "Aventura", "#CB2033"),
         ("copa-teatro-chapinero-bogota", 1, "Una copa antes del teatro", "Bogotá", "Cultura", "#8B5CF6"),
         ("carpa-glamping-embalse-guatavita", 1, "Glamping en la reserva", "Guatavita", "Estancias", "#8DB92F")]
PASOS = [("Escanea", "el código QR con la cámara de tu celular."),
         ("Elige", "la experiencia que más te guste."),
         ("Vívela", "nosotros coordinamos la reserva contigo.")]


def datos(contenido, tipo):
    return f"data:{tipo};base64," + base64.b64encode(contenido).decode()


def svg(nombre, color=None):
    texto = (AQUI / nombre).read_text(encoding="utf-8")
    if color:
        texto = texto.replace("<svg ", f"<svg fill='{color}' ", 1)
    return datos(texto.encode(), "image/svg+xml")


def foto(carpeta, n):
    ruta = SITIO / "public/images/experiencias-reales" / f"{carpeta}-vivabox" / f"{carpeta}-vivabox-{n}.webp"
    imagen = ImageOps.fit(Image.open(ruta).convert("RGB"), (560, 460), Image.LANCZOS)
    salida = io.BytesIO()
    imagen.save(salida, "JPEG", quality=86)
    return datos(salida.getvalue(), "image/jpeg")


def fuente(peso, archivo):
    contenido = datos((ASSETS / archivo).read_bytes(), "font/ttf")
    return f"@font-face{{font-family:J;font-weight:{peso};src:url({contenido})}}"


tarjetas = "".join(
    f'<figure><div class="ph"><img src="{foto(c, n)}"><i style="background:{color}"></i>'
    f'<em style="background:{color}">{cat}</em></div>'
    f"<figcaption><b>{t.replace('&', '&amp;')}</b><span>{v}</span></figcaption></figure>"
    for c, n, t, v, cat, color in CINCO)
pasos = "".join(f"<li><em>{i}</em><div><b>{t}</b><span>{d}</span></div></li>" for i, (t, d) in enumerate(PASOS, 1))

HTML = f"""<!doctype html><html lang="es-CO"><meta charset="utf-8"><style>
{fuente(400, "PlusJakartaSans_400Regular.ttf")}{fuente(700, "PlusJakartaSans_700Bold.ttf")}
@page{{size:8.5in 11in;margin:0}}
*{{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{width:215.9mm;font-family:J;color:#18140F}}
.hoja{{position:relative;width:215.9mm;height:279.3mm;overflow:hidden;break-after:page}}
.hoja:last-child{{break-after:auto}}
.hoja>*{{position:absolute;left:14mm;width:187.9mm}}
.hoja>.fondo{{left:0;top:0;width:100%;height:100%;background:url("{svg("motif-quart.svg", "#F0ECE5")}") center/305mm no-repeat}}
.hoja>.banda{{left:0;top:0;width:100%;height:3mm;display:flex}}.banda i{{flex:1}}
header{{top:15mm;display:flex;justify-content:space-between;align-items:center}}
.logo{{display:flex;align-items:center;gap:3mm}}.logo img{{height:18mm;display:block}}.logo img+img{{height:13.1mm}}
.etiqueta{{font-size:9.5pt;letter-spacing:.16em;text-transform:uppercase;font-weight:700;color:#FF8406}}
header .etiqueta{{font-size:10pt}}
footer{{top:258.5mm;border-top:.3mm solid #E4DED4;padding-top:4mm;font-size:9.5pt;color:{GRIS};text-align:right}}
footer b,.manual b{{color:#18140F}}
.codigo{{top:5mm;height:54.6mm;background:#fff;border:.35mm solid #CFCAC2;border-radius:6mm}}
.codigo>*{{position:absolute;left:56mm}}
.manual{{font-size:9.5pt;line-height:1.5;color:{GRIS};top:33.6mm}}
h2{{font-size:10pt;letter-spacing:.14em;text-transform:uppercase;font-weight:700;margin-bottom:3.5mm;color:{GRIS}}}
ol{{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}}
li{{display:flex;gap:3mm;font-size:10pt;line-height:1.4}}
li em{{flex:none;width:8mm;height:8mm;border-radius:50%;background:#18140F;color:#fff;font-style:normal;font-weight:700;display:flex;align-items:center;justify-content:center}}
li b{{display:block;font-size:12pt}}li span{{color:{GRIS}}}
.cinco{{display:grid;grid-template-columns:repeat(5,1fr);gap:3mm}}
figure{{border:.3mm solid #E8E2D8;border-radius:3.5mm;overflow:hidden;background:#fff}}
.ph{{position:relative;height:29mm}}.ph img{{width:100%;height:100%;object-fit:cover;display:block}}
.ph i{{position:absolute;top:0;bottom:0;left:0;width:1.4mm}}
.ph em{{position:absolute;top:1.8mm;left:3mm;color:#fff;font-style:normal;font-weight:700;font-size:7pt;line-height:1;padding:1.2mm 1.8mm;border-radius:9mm}}
figcaption{{padding:2mm 2mm 2.5mm 3mm;font-size:8.5pt;line-height:1.25}}
figcaption b{{display:block;min-height:2.5em}}figcaption span{{display:block;margin-top:1mm;font-size:7.5pt;color:{GRIS}}}
</style><body>
<div class="hoja"><div class="fondo"></div>
<div class="banda"><i style="background:#FF8406"></i><i style="background:#CB2033"></i><i style="background:#8DB92F"></i><i style="background:#0294D2"></i></div>
<header><div class="logo"><img src="{svg("TheLogo.svg")}"><img src="{svg("VivaboxTextBR.svg")}"></div><span class="etiqueta">Vivabox digital</span></header>
<footer>¿Necesitas ayuda? WhatsApp <b>314 259 0291</b></footer></div>
<div class="hoja">
<div class="codigo"><p class="etiqueta" style="top:15.6mm">Tu código</p>
<p class="manual">¿Sin cámara? Entra a <b>app.vivabox.com.co/activar</b> y escribe tu código.</p></div>
<section style="top:70mm"><h2>¿Cómo funciona?</h2><ol>{pasos}</ol></section>
<section style="top:110mm"><h2>Ejemplos de experiencias</h2><div class="cinco">{tarjetas}</div></section>
</div></body></html>"""

temporal = pathlib.Path(tempfile.mkdtemp())
try:
    (temporal / "p.html").write_text(HTML, encoding="utf-8")
    subprocess.run([EDGE, "--headless", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=4000",
                    f"--user-data-dir={temporal / 'perfil'}", f"--print-to-pdf={temporal / 'p.pdf'}",
                    (temporal / "p.html").as_uri()], check=True, timeout=60, capture_output=True)
    doc = pymupdf.open(temporal / "p.pdf")
    assert doc.page_count == 2, doc.page_count
    doc.save(ASSETS / "plantilla.pdf", garbage=4, deflate=True)
    doc.close()
finally:
    shutil.rmtree(temporal, ignore_errors=True)
print("plantilla.pdf", (ASSETS / "plantilla.pdf").stat().st_size // 1024, "KB")
