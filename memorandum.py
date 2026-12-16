"""Memorándums generales: arma el documento Word con el formato de política interna."""
import copy
import os
import re
from datetime import date

import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

import documentos
import logica

FUENTE = "Century Gothic"
ROJO = RGBColor(0xC0, 0x00, 0x00)
MAX_FIRMAS = 4

# valores con los que empieza un memorándum nuevo (se recuerdan los últimos usados)
DEFECTO = {
    "titulo": "",
    "para": "Departamento de Diseñadores de Ventas",
    "de": "Supervisión de Reservas",
    "fecha": "",
    "constancia": True,
    "fecha_capacitacion": "",
    "intro": "",
    "secciones": [],
    "compromiso": "Declaro que he recibido y comprendido esta política interna, y me comprometo a aplicar "
                  "los lineamientos establecidos.",
    "firmas": [{"nombre": "", "cargo": "Diseñadora de Viajes"},
               {"nombre": "Karla Betancourth", "cargo": "Supervisora de Reservas"}],
}


def normalizar(datos):
    """Deja los datos del memorándum completos y con el tipo correcto."""
    d = copy.deepcopy(DEFECTO)
    d.update({k: v for k, v in (datos or {}).items() if k in d})
    for k in ("titulo", "para", "de", "intro", "compromiso", "fecha", "fecha_capacitacion"):
        d[k] = str(d[k] or "").strip()
    d["constancia"] = bool(d["constancia"])
    d["secciones"] = [{"titulo": str(s.get("titulo") or "").strip(), "texto": str(s.get("texto") or "").strip()}
                      for s in (d["secciones"] or []) if str(s.get("titulo") or "").strip() or str(s.get("texto") or "").strip()]
    d["firmas"] = [{"nombre": str(f.get("nombre") or "").strip(), "cargo": str(f.get("cargo") or "").strip()}
                   for f in (d["firmas"] or []) if str(f.get("nombre") or "").strip() or str(f.get("cargo") or "").strip()]
    return d


def validar(datos):
    d = normalizar(datos)
    if not d["titulo"]:
        raise ValueError("Escribe el título del memorándum.")
    if not d["fecha"]:
        raise ValueError("Indica la fecha del memorándum.")
    if d["constancia"] and not d["fecha_capacitacion"]:
        raise ValueError("Indica la fecha de la capacitación o quita la constancia.")
    if len(d["firmas"]) > MAX_FIRMAS:
        raise ValueError(f"Se permiten hasta {MAX_FIRMAS} firmas.")
    for k in ("fecha", "fecha_capacitacion"):
        if d[k]:
            try:
                date.fromisoformat(d[k])
            except ValueError:
                raise ValueError("Hay una fecha que no es válida.") from None
    return d


def fecha_texto(iso):
    return logica.fecha_larga(date.fromisoformat(iso))


# ------------------------------------------------------------------ pieza por pieza
def _fuente(run, negrita=False, tamano=None, color=None):
    run.font.name = FUENTE
    rpr = run._r.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    rf.set(qn("w:hAnsi"), FUENTE)
    rf.set(qn("w:cs"), FUENTE)
    rf.set(qn("w:eastAsia"), FUENTE)
    run.bold = negrita or None
    if tamano:
        run.font.size = Pt(tamano)
    if color is not None:
        run.font.color.rgb = color


def _con_negritas(parrafo, texto, negrita=False, tamano=None):
    """Agrega el texto; lo marcado con **así** va en negrita."""
    for i, parte in enumerate(re.split(r"\*\*", texto)):
        if parte:
            _fuente(parrafo.add_run(parte), negrita or i % 2 == 1, tamano)


def _formato(p, despues=10, antes=0, justificar=True, seguir=False):
    pf = p.paragraph_format
    pf.space_before = Pt(antes)
    pf.space_after = Pt(despues)
    pf.line_spacing = 1.0
    pf.keep_with_next = seguir
    pf.widow_control = True
    if justificar:
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY


def _parrafo(doc, texto, negrita=False, justificar=True, despues=10, seguir=False):
    p = doc.add_paragraph()
    _formato(p, despues, 0, justificar, seguir)
    _con_negritas(p, texto, negrita)
    return p


def _vineta(doc, texto, ultima):
    p = doc.add_paragraph()
    _formato(p, 10 if ultima else 2, 0, False)
    ppr = p._p.get_or_add_pPr()
    num = OxmlElement("w:numPr")
    for etiqueta, valor in (("w:ilvl", "0"), ("w:numId", "2")):
        e = OxmlElement(etiqueta)
        e.set(qn("w:val"), valor)
        num.append(e)
    ppr.insert(0, num)
    _con_negritas(p, texto)
    return p


def bloques_de_texto(texto):
    """Parte un texto en bloques: ("p", texto) o ("v", [líneas]). Las líneas con «- » son viñetas."""
    bloques, lista = [], None
    for linea in str(texto or "").replace("\r", "").split("\n"):
        t = linea.strip()
        if t.startswith("- "):
            if lista is None:
                lista = []
                bloques.append(("v", lista))
            lista.append(t[2:].strip())
        elif t:
            lista = None
            bloques.append(("p", t))
        else:
            lista = None
    return bloques


def _celda_sin_bordes(celda):
    tcpr = celda._tc.get_or_add_tcPr()
    b = OxmlElement("w:tcBorders")
    for lado in ("top", "left", "bottom", "right"):
        e = OxmlElement(f"w:{lado}")
        e.set(qn("w:val"), "nil")
        b.append(e)
    tcpr.append(b)


def _campo(parrafo, instruccion, **fmt):
    """Inserta un campo de Word (número de página, total de páginas), cada pieza en su corrida."""
    for tipo in ("begin", "instr", "separate", "texto", "end"):
        r = parrafo.add_run()
        _fuente(r, **fmt)
        if tipo == "instr":
            e = OxmlElement("w:instrText")
            e.set(qn("xml:space"), "preserve")
            e.text = f" {instruccion} "
        elif tipo == "texto":
            e = OxmlElement("w:t")
            e.text = "1"
        else:
            e = OxmlElement("w:fldChar")
            e.set(qn("w:fldCharType"), tipo)
        r._r.append(e)


def _encabezado(doc, titulo, rotulo="POLITICA INTERNA:"):
    sec = doc.sections[0]
    sec.header_distance = Inches(0.55)
    cab = sec.header
    cab.is_linked_to_previous = False
    for p in list(cab.paragraphs):
        p._p.getparent().remove(p._p)
    tabla = cab.add_table(1, 3, Inches(7.5))
    tabla.autofit = False
    anchos = (Inches(4.75), Inches(1.3), Inches(1.45))
    for c, a in zip(tabla.rows[0].cells, anchos):
        c.width = a
    t, hoja, logo = tabla.rows[0].cells
    for c in (t, hoja):
        tcpr = c._tc.get_or_add_tcPr()
        b = OxmlElement("w:tcBorders")
        for lado in ("top", "left", "bottom", "right"):
            e = OxmlElement(f"w:{lado}")
            e.set(qn("w:val"), "single")
            e.set(qn("w:sz"), "8")
            e.set(qn("w:color"), "000000")
            b.append(e)
        tcpr.append(b)
    _celda_sin_bordes(logo)
    p = t.paragraphs[0]
    _fuente(p.add_run(rotulo), True, 12)
    p2 = t.add_paragraph()
    _fuente(p2.add_run(titulo.upper()), True, 12)
    for q in (p, p2):
        q.paragraph_format.space_after = Pt(0)
    hoja.vertical_alignment = 1
    hp = hoja.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    hp.paragraph_format.space_after = Pt(0)
    _fuente(hp.add_run("HOJA "), True, 11, ROJO)
    _campo(hp, "PAGE", negrita=True, tamano=11, color=ROJO)
    _fuente(hp.add_run(" DE "), True, 11, ROJO)
    _campo(hp, "NUMPAGES", negrita=True, tamano=11, color=ROJO)
    lp = logo.paragraphs[0]
    lp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    lp.paragraph_format.space_after = Pt(0)
    lp.add_run().add_picture(os.path.join(documentos._carpeta_plantillas(), "logo_memorandum.png"), width=Inches(1.3))
    fin = cab.add_paragraph()
    fin.paragraph_format.space_after = Pt(0)
    _fuente(fin.add_run(""), tamano=4)


def _firmas(doc, firmas):
    n = len(firmas)
    tabla = doc.add_table(rows=1, cols=n)
    tabla.autofit = False
    ancho = Inches(7.5 / n)
    # que la fila no se parta entre dos páginas
    trpr = tabla.rows[0]._tr.get_or_add_trPr()
    trpr.append(OxmlElement("w:cantSplit"))
    for celda, f in zip(tabla.rows[0].cells, firmas):
        celda.width = ancho
        _celda_sin_bordes(celda)
        p = celda.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(36)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.keep_with_next = True
        _fuente(p.add_run("f._____________________________"))
        for linea in (f["nombre"], f["cargo"]):
            if linea:
                q = celda.add_paragraph()
                q.alignment = WD_ALIGN_PARAGRAPH.CENTER
                q.paragraph_format.space_after = Pt(0)
                q.paragraph_format.keep_with_next = True
                _fuente(q.add_run(linea))
    return tabla


def generar(datos, ruta=None):
    """Crea el .docx del memorándum. Devuelve la ruta."""
    d = validar(datos)
    doc = docx.Document(os.path.join(documentos._carpeta_plantillas(), "plantilla_memorandum.docx"))
    _encabezado(doc, d["titulo"])
    # PARA / DE / FECHA
    p = doc.add_paragraph()
    _formato(p, 10, 0, False)
    for i, (etiqueta, valor) in enumerate((("PARA:", d["para"]), ("DE:", d["de"]), ("FECHA:", fecha_texto(d["fecha"])))):
        _fuente(p.add_run(etiqueta), True)
        r = p.add_run("  " + valor)
        _fuente(r)
        if i < 2:
            r.add_break()
    if d["constancia"]:
        p = doc.add_paragraph()
        _formato(p, 10)
        _con_negritas(p, "Por medio del presente, yo: ________________________________________________________, "
                         "hago constar que he recibido, comprendido y aceptado los lineamientos establecidos durante "
                         f"la capacitación impartida el día **{fecha_texto(d['fecha_capacitacion'])}**, "
                         "correspondiente al:")
    _parrafo(doc, d["titulo"].upper(), negrita=True, justificar=False, seguir=True)
    for tipo, cont in bloques_de_texto(d["intro"]):
        if tipo == "p":
            _parrafo(doc, cont)
        else:
            for i, t in enumerate(cont):
                _vineta(doc, t, i == len(cont) - 1)
    for n, s in enumerate(d["secciones"], 1):
        if s["titulo"]:
            _parrafo(doc, f"{n}. {s['titulo']}", negrita=True, justificar=False, seguir=True)
        for tipo, cont in bloques_de_texto(s["texto"]):
            if tipo == "p":
                _parrafo(doc, cont)
            else:
                for i, t in enumerate(cont):
                    _vineta(doc, t, i == len(cont) - 1)
    if d["compromiso"]:
        _parrafo(doc, d["compromiso"], seguir=bool(d["firmas"]))
    if d["firmas"]:
        _firmas(doc, d["firmas"])
        # la última línea de un documento de Word siempre es un párrafo
        fin = doc.add_paragraph()
        fin.paragraph_format.space_after = Pt(0)
    if ruta is None:
        nombre = f"Memorandum_{documentos._nombre_seguro(d['titulo'])[:60]}_{d['fecha'].replace('-', '')}.docx"
        ruta = os.path.join(documentos.CARPETA_DOCUMENTOS, nombre)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    doc.save(ruta)
    return ruta
