"""Revisión automática de un CV: lee el texto y propone la nota de cada criterio de la sección 1.

Es una ayuda: busca palabras clave, fechas de empleos y estudios. Las notas son sugerencias y
siempre se pueden cambiar a mano en la ficha de evaluación."""
import re
import unicodedata
from datetime import date

CRITERIOS = {
    "ventas": "Experiencia laboral relacionada con ventas",
    "servicio": "Experiencia en atención y servicio al cliente",
    "turismo": "Experiencia en turismo, agencias de viajes, hoteles o áreas relacionadas",
    "permanencia": "Permanencia y estabilidad en empleos anteriores",
    "formacion": "Formación académica",
    "presentacion": "Presentación, orden y claridad del CV",
}

PALABRAS = {
    "ventas": ["ventas", "vendedor", "vendedora", "asesor comercial", "asesora comercial", "ejecutivo comercial",
               "ejecutiva comercial", "telemercadeo", "televentas", "prospeccion", "cierre de venta", "cierres",
               "cotizacion", "cotizaciones", "metas de venta", "comision", "comisiones", "cartera de clientes",
               "venta consultiva", "negociacion", "seguimiento a clientes", "crm", "bitrix"],
    "servicio": ["atencion al cliente", "servicio al cliente", "call center", "centro de llamadas", "contact center",
                 "soporte", "recepcionista", "recepcion", "cajero", "cajera", "mostrador", "atencion personalizada",
                 "quejas", "reclamos", "postventa", "post venta", "satisfaccion del cliente", "relacion con clientes"],
    "turismo": ["turismo", "turistico", "agencia de viajes", "agencia de turismo", "hotel", "hoteleria", "aerolinea",
                "tour operador", "operador turistico", "reservas", "boletos aereos", "boletos", "paquetes turisticos",
                "hospitalidad", "amadeus", "sabre", "galileo", "gds", "cruceros", "viajes", "restaurante", "gastronomia"],
}

NIVELES_FORMACION = [
    (5, ["licenciatura", "licenciado", "licenciada", "ingeniero", "ingeniera", "maestria", "postgrado", "posgrado",
         "doctorado", "titulo universitario", "graduado", "graduada", "pensum cerrado", "cierre de pensum"]),
    (4, ["universitario", "universitaria", "universidad", "cursando", "estudiante", "semestre", "trimestre",
         "actualmente estudio", "carrera de"]),
    (3, ["tecnico", "tecnica", "tecnico universitario", "profesorado", "secretariado", "perito", "contador"]),
    (2, ["bachiller", "bachillerato", "diversificado", "secundaria", "basicos"]),
]

MESES = {"enero": 1, "ene": 1, "febrero": 2, "feb": 2, "marzo": 3, "mar": 3, "abril": 4, "abr": 4, "mayo": 5,
         "may": 5, "junio": 6, "jun": 6, "julio": 7, "jul": 7, "agosto": 8, "ago": 8, "septiembre": 9, "sep": 9,
         "sept": 9, "setiembre": 9, "octubre": 10, "oct": 10, "noviembre": 11, "nov": 11, "diciembre": 12,
         "dic": 12}
SECCIONES = ["experiencia", "educacion", "formacion", "estudios", "habilidades", "perfil", "objetivo", "referencias",
             "idiomas", "competencias", "datos personales", "cursos"]


def _norm(t):
    t = unicodedata.normalize("NFD", str(t or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def leer_texto(ruta):
    """Texto del CV (PDF o Word). Un PDF escaneado como imagen no trae texto."""
    ruta_l = str(ruta).lower()
    texto = ""
    if ruta_l.endswith(".pdf"):
        try:
            from pypdf import PdfReader
            texto = "\n".join((p.extract_text() or "") for p in PdfReader(ruta).pages)
        except Exception:  # noqa: BLE001 - archivo dañado o protegido
            texto = ""
        if len(texto.strip()) < 40:
            try:
                from pdfminer.high_level import extract_text
                texto = extract_text(ruta) or ""
            except Exception:  # noqa: BLE001
                pass
    elif ruta_l.endswith(".docx"):
        import docx
        d = docx.Document(ruta)
        partes = [p.text for p in d.paragraphs]
        for t in d.tables:
            for fila in t.rows:
                partes += [c.text for c in fila.cells]
        texto = "\n".join(partes)
    else:
        raise ValueError("Para revisar el CV usa un archivo PDF o Word (.docx).")
    if len(texto.strip()) < 40:
        raise ValueError("No se pudo leer texto del CV (parece una imagen escaneada o está protegido). "
                         "Califica el CV a mano.")
    return texto


def _por_palabras(texto_n, palabras):
    encontradas = {}
    for p in palabras:
        n = len(re.findall(r"(?<![a-z])" + re.escape(p), texto_n))
        if n:
            encontradas[p] = n
    return encontradas


def _nota_palabras(encontradas):
    """0 si no hay nada; con una coincidencia 2; suma por cada palabra distinta y por insistencia."""
    distintas, total = len(encontradas), sum(encontradas.values())
    if not distintas:
        return 0
    return min(5, 1 + distintas + (1 if total >= 3 else 0))


def _fecha(txt, fin=False):
    t = _norm(txt).strip(" .,")
    if re.fullmatch(r"(actual|actualidad|presente|la fecha|a la fecha|hoy|a la actualidad)", t):
        return date.today().year * 12 + date.today().month, True
    m = re.fullmatch(r"(\d{1,2})[/\-.](\d{4})", t)
    if m and 1 <= int(m.group(1)) <= 12:
        return int(m.group(2)) * 12 + int(m.group(1)), True
    m = re.fullmatch(r"([a-z]+)\.?\s*(?:de|del|,)?\s*(\d{4})", t)
    if m and m.group(1) in MESES:
        return int(m.group(2)) * 12 + MESES[m.group(1)], True
    m = re.fullmatch(r"(\d{4})", t)
    if m:
        return int(m.group(1)) * 12 + (12 if fin else 1), False
    return None, False


_ESTUDIO = ["bachiller", "bachillerato", "diversificado", "licenciatura", "universidad", "instituto", "colegio",
           "maestria", "tecnico en", "pensum", "carrera", "curso de", "diplomado", "estudios"]
_MES = "(?:" + "|".join(sorted(MESES, key=len, reverse=True)) + ")"
_FECHA = (r"(?:(?:" + _MES + r"\.?\s*(?:de|del|,)?\s*)?\d{4}|\d{1,2}[/\-.]\d{4}|actual(?:idad)?|presente|"
          r"a la fecha|la fecha|a la actualidad|hoy)")
_RANGO = re.compile(r"(" + _FECHA + r")\s*(?:[-–—]|a|al|hasta)\s*(" + _FECHA + r")", re.IGNORECASE)


def duraciones(texto):
    """Meses de cada empleo detectado a partir de rangos de fechas (se descartan los de estudios)."""
    salida = []
    for linea in texto.replace("\r", "").split("\n"):
        if _por_palabras(_norm(linea), _ESTUDIO):
            continue
        for m in _RANGO.finditer(linea):
            a, _ = _fecha(m.group(1))
            b, _ = _fecha(m.group(2), fin=True)
            if a and b and 0 <= b - a <= 600:
                salida.append(max(1, b - a))
    return salida


def analizar(texto):
    """Devuelve {"criterios": {clave: {"nota", "motivo"}}, "resumen": [...]}"""
    n = _norm(texto)
    res, notas = [], {}
    for clave in ("ventas", "servicio", "turismo"):
        enc = _por_palabras(n, PALABRAS[clave])
        nota = _nota_palabras(enc)
        if enc:
            top = ", ".join(f"«{p}»" for p, _ in sorted(enc.items(), key=lambda x: -x[1])[:4])
            motivo = f"Se encontró: {top}."
        else:
            motivo = "No se observó experiencia de este tipo en el CV."
        notas[clave] = {"nota": nota, "motivo": motivo}

    durs = duraciones(texto)
    if durs:
        prom = sum(durs) / len(durs)
        nota = 5 if prom >= 36 else 4 if prom >= 24 else 3 if prom >= 12 else 2 if prom >= 6 else 1
        if len(durs) >= 6 and prom < 18:
            nota = max(1, nota - 1)
        motivo = f"{len(durs)} periodo(s) con fechas, permanencia promedio de {prom / 12:.1f} años ({prom:.0f} meses)."
        res.append(f"Fechas detectadas: {len(durs)} (incluyen estudios si traen fecha).")
    else:
        nota, motivo = None, "No se encontraron fechas de empleos; califica la permanencia a mano."
    notas["permanencia"] = {"nota": nota, "motivo": motivo}

    nivel, hallado = 0, ""
    for puntos, palabras in NIVELES_FORMACION:
        enc = _por_palabras(n, palabras)
        if enc:
            nivel, hallado = puntos, next(iter(enc))
            break
    if nivel == 5 and re.search(r"cursando|estudiante|semestre|trimestre|en curso|pensum abierto", n) \
            and not re.search(r"graduad|titulo|egresad|colegiado", n):
        nivel, hallado = 4, hallado + "» (carrera en curso"
    notas["formacion"] = {"nota": nivel, "motivo": (("Se encontró «" + hallado + (")." if "en curso" in hallado else "».")) if hallado else
                                                     "No se observó formación académica en el CV.")}

    palabras = len(re.findall(r"\w+", texto))
    puntos, razones = 0, []
    if re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", texto):
        puntos += 1
        razones.append("correo")
    if re.search(r"(?<!\d)(?:\+?502[\s-]?)?\d{4}[\s-]?\d{4}(?!\d)", texto):
        puntos += 1
        razones.append("teléfono")
    secciones = [s for s in SECCIONES if re.search(r"(?m)^\s*" + s, n)]
    if len(secciones) >= 3:
        puntos += 2
        razones.append(f"{len(secciones)} secciones ordenadas")
    elif secciones:
        puntos += 1
        razones.append("pocas secciones")
    if 150 <= palabras <= 900:
        puntos += 1
        razones.append("extensión adecuada")
    notas["presentacion"] = {"nota": min(5, puntos), "motivo": (
        "Tiene " + ", ".join(razones) + "." if razones else "El CV no muestra contacto ni secciones claras.")
        + f" ({palabras} palabras)"}
    return {"criterios": notas, "resumen": res}
