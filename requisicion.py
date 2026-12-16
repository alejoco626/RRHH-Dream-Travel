"""Requisiciones de compra: solicitud de productos al departamento de Recursos Humanos (Word, mismo formato que los memorándums)."""
import copy
import os
from datetime import date

import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt

import documentos
import memorandum as mm

MAX_FIRMAS = 4
MAX_PRODUCTOS = 30
PRIORIDADES = ("Normal", "Alta", "Urgente")

DEFECTO = {
    "asunto": "",
    "para": "Recursos Humanos",
    "de": "",
    "departamento": "",
    "fecha": "",
    "prioridad": "Normal",
    "justificacion": "",
    "productos": [{"cantidad": "", "descripcion": "", "referencia": "", "precio": ""}],
    "observaciones": "",
    "firmas": [{"nombre": "", "cargo": "Solicitante"}],
}


def _vacio_producto(p):
    return not any(str(p.get(k) or "").strip() for k in ("cantidad", "descripcion", "referencia", "precio"))


def normalizar(datos):
    d = copy.deepcopy(DEFECTO)
    d.update({k: v for k, v in (datos or {}).items() if k in d})
    for k in ("asunto", "para", "de", "departamento", "fecha", "prioridad", "justificacion", "observaciones"):
        d[k] = str(d[k] or "").strip()
    d["productos"] = [{k: str(p.get(k) or "").strip() for k in ("cantidad", "descripcion", "referencia", "precio")}
                      for p in (d["productos"] or []) if not _vacio_producto(p)]
    d["firmas"] = [{"nombre": str(f.get("nombre") or "").strip(), "cargo": str(f.get("cargo") or "").strip()}
                   for f in (d["firmas"] or []) if str(f.get("nombre") or "").strip() or str(f.get("cargo") or "").strip()]
    return d


def validar(datos):
    d = normalizar(datos)
    if not d["asunto"]:
        raise ValueError("Escribe qué se solicita (el asunto de la requisición).")
    if not d["fecha"]:
        raise ValueError("Indica la fecha de la requisición.")
    try:
        date.fromisoformat(d["fecha"])
    except ValueError:
        raise ValueError("La fecha no es válida.") from None
    if not d["productos"]:
        raise ValueError("Agrega al menos un producto.")
    if len(d["productos"]) > MAX_PRODUCTOS:
        raise ValueError(f"Se permiten hasta {MAX_PRODUCTOS} productos.")
    for i, p in enumerate(d["productos"], 1):
        if not p["descripcion"]:
            raise ValueError(f"Al producto {i} le falta la descripción.")
        if not p["cantidad"]:
            raise ValueError(f"Al producto {i} le falta la cantidad.")
    if d["prioridad"] not in PRIORIDADES:
        d["prioridad"] = "Normal"
    if len(d["firmas"]) > MAX_FIRMAS:
        raise ValueError(f"Se permiten hasta {MAX_FIRMAS} firmas.")
    return d


def _bordes(celda, color="000000", tam="6"):
    tcpr = celda._tc.get_or_add_tcPr()
    b = OxmlElement("w:tcBorders")
    for lado in ("top", "left", "bottom", "right"):
        e = OxmlElement(f"w:{lado}")
        e.set(qn("w:val"), "single")
        e.set(qn("w:sz"), tam)
        e.set(qn("w:color"), color)
        b.append(e)
    tcpr.append(b)


def _sombra(celda, relleno):
    tcpr = celda._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd")
    sh.set(qn("w:val"), "clear")
    sh.set(qn("w:color"), "auto")
    sh.set(qn("w:fill"), relleno)
    tcpr.append(sh)


def _tabla_productos(doc, productos):
    con_precio = any(p["precio"] for p in productos)
    cols = [("N.º", 0.45), ("Cantidad", 1.0), ("Descripción", 2.9 if con_precio else 3.4), ("Referencia sugerida", 2.15 if con_precio else 2.65)]
    if con_precio:
        cols.append(("Precio unit. est.", 1.0))
    tabla = doc.add_table(rows=1, cols=len(cols))
    tabla.autofit = False
    for col, (_, ancho) in zip(tabla.columns, cols):
        col.width = Inches(ancho)
    for celda, (t, ancho) in zip(tabla.rows[0].cells, cols):
        celda.width = Inches(ancho)
        _bordes(celda)
        _sombra(celda, "E7E6E6")
        p = celda.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.space_before = Pt(2)
        mm._fuente(p.add_run(t), True, 10)
    trpr = tabla.rows[0]._tr.get_or_add_trPr()
    th = OxmlElement("w:tblHeader")
    trpr.append(th)
    for n, pr in enumerate(productos, 1):
        fila = tabla.add_row()
        fila._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        valores = [str(n), pr["cantidad"], pr["descripcion"], pr["referencia"]] + ([pr["precio"]] if con_precio else [])
        for i, (celda, v, (_, ancho)) in enumerate(zip(fila.cells, valores, cols)):
            celda.width = Inches(ancho)
            _bordes(celda)
            p = celda.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i in (0, 1) or (con_precio and i == 4) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.space_before = Pt(2)
            mm._fuente(p.add_run(v), False, 10)
    return tabla


def generar(datos, ruta=None):
    """Crea el .docx de la requisición. Devuelve la ruta."""
    d = validar(datos)
    doc = docx.Document(os.path.join(documentos._carpeta_plantillas(), "plantilla_memorandum.docx"))
    mm._encabezado(doc, d["asunto"], "REQUISICIÓN DE COMPRA:")
    p = doc.add_paragraph()
    mm._formato(p, 10, 0, False)
    filas = [("PARA:", d["para"]), ("DE:", d["de"]), ("DEPARTAMENTO:", d["departamento"]),
             ("FECHA:", mm.fecha_texto(d["fecha"])), ("PRIORIDAD:", d["prioridad"])]
    filas = [f for f in filas if f[1]]
    for i, (etiqueta, valor) in enumerate(filas):
        mm._fuente(p.add_run(etiqueta), True)
        r = p.add_run("  " + valor)
        mm._fuente(r)
        if i < len(filas) - 1:
            r.add_break()

    def texto(contenido):
        for tipo, cont in mm.bloques_de_texto(contenido):
            if tipo == "p":
                mm._parrafo(doc, cont)
            else:
                for i, t in enumerate(cont):
                    mm._vineta(doc, t, i == len(cont) - 1)

    if d["justificacion"]:
        mm._parrafo(doc, "JUSTIFICACIÓN", negrita=True, justificar=False, seguir=True)
        texto(d["justificacion"])
    mm._parrafo(doc, "PRODUCTOS SOLICITADOS", negrita=True, justificar=False, seguir=True)
    _tabla_productos(doc, d["productos"])
    espacio = doc.add_paragraph()
    espacio.paragraph_format.space_after = Pt(4)
    if d["observaciones"]:
        mm._parrafo(doc, "OBSERVACIONES", negrita=True, justificar=False, seguir=True)
        texto(d["observaciones"])
    if d["firmas"]:
        mm._firmas(doc, d["firmas"])
        fin = doc.add_paragraph()
        fin.paragraph_format.space_after = Pt(0)
    if ruta is None:
        nombre = f"Requisicion_{documentos._nombre_seguro(d['asunto'])[:60]}_{d['fecha'].replace('-', '')}.docx"
        ruta = os.path.join(documentos.CARPETA_DOCUMENTOS, nombre)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    doc.save(ruta)
    return ruta
