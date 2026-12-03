"""PDF de evaluación de un candidato, con el mismo orden que su hoja del libro de Excel:
cada prueba con sus criterios, calificación, máximo y porcentaje; y abajo las observaciones.
reportlab se importa al usarlo para no frenar el arranque de la app."""
import os
from datetime import date

import evaluacion as ev

AZUL = "#003D6B"
CORINTO = "#960018"
LOGO_BLANCO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web", "logo_blanco.png")
GRIS = "#F2F2F2"
LINEA = "#C9D3DE"


def _num(n):
    return "" if n is None else (f"{n:g}")


def _pct(f):
    return "" if f is None else f"{f * 100:.0f} %"


def _fecha(iso):
    if not iso:
        return ""
    a, m, d = str(iso)[:10].split("-")
    return f"{d}/{m}/{a}"


def construir(ruta, candidato, detalle, fila, umbral_a, umbral_b, generado=None):
    """Crea el PDF en `ruta`. `fila` es la fila de la matriz del candidato (promedio, grupo, ranking)."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table,
                                    TableStyle)
    from xml.sax.saxutils import escape

    azul, corinto, gris, linea = (colors.HexColor(x) for x in (AZUL, CORINTO, GRIS, LINEA))
    base = ParagraphStyle("base", fontName="Helvetica", fontSize=9, leading=11.5)
    peq = ParagraphStyle("peq", parent=base, fontSize=8, textColor=colors.HexColor("#5A6B7B"))
    titulo = ParagraphStyle("titulo", parent=base, fontName="Helvetica-Bold", fontSize=18, leading=22,
                            textColor=azul)
    seccion = ParagraphStyle("seccion", parent=base, fontName="Helvetica-Bold", fontSize=11,
                             leading=14, textColor=azul, spaceBefore=8, spaceAfter=3)
    cabeza = ParagraphStyle("cabeza", parent=base, fontName="Helvetica-Bold", textColor=colors.white)

    def par(texto, estilo=base):
        return Paragraph(escape(str(texto)).replace("\n", "<br/>"), estilo)

    def color_pct(f):
        if f is None:
            return colors.black
        return colors.HexColor("#1B8A5A") if f >= umbral_a else (
            colors.HexColor("#B7791F") if f >= umbral_b else corinto)

    historia = []
    historia.append(Paragraph("Evaluación de candidato", ParagraphStyle(
        "marca", parent=base, fontName="Helvetica-Bold", fontSize=9, textColor=azul)))
    historia.append(par(candidato["nombre"], titulo))
    datos = [("Puesto", candidato.get("puesto")), ("Estado", candidato.get("estado")),
             ("Se postuló", _fecha(candidato.get("fecha_aplicacion"))),
             ("Prueba", " ".join(x for x in (_fecha(candidato.get("fecha_prueba")),
                                             candidato.get("horario_prueba") or "") if x)),
             ("Entrevista", " ".join(x for x in (_fecha(candidato.get("fecha_entrevista")),
                                                 candidato.get("hora_entrevista") or "") if x))]
    datos = [(k, v) for k, v in datos if v]
    historia.append(par("   ·   ".join(f"{k}: {v}" for k, v in datos), peq))
    historia.append(Spacer(1, 6))

    # resumen: promedio comparable, grupo y posición
    grupo = fila["grupo"]
    cuadros = [[par("Promedio comparable", peq), par("Grupo", peq), par("Posición", peq)],
               [Paragraph(f'<font color="{color_pct(fila["comparable"]).hexval().replace("0x", "#")}">'
                          f'<b>{_pct(fila["comparable"]) or "—"}</b></font>',
                          ParagraphStyle("g", parent=base, fontSize=16, leading=19)),
                par(grupo, ParagraphStyle("g2", parent=base, fontName="Helvetica-Bold", fontSize=10)),
                par(f"#{fila['ranking']}" if fila.get("ranking") else "—",
                    ParagraphStyle("g3", parent=base, fontName="Helvetica-Bold", fontSize=16, leading=19))]]
    t = Table(cuadros, colWidths=[60 * mm, 70 * mm, 40 * mm])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), gris), ("BOX", (0, 0), (-1, -1), 0.5, linea),
                           ("LEFTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 4),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 4), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    historia.append(t)
    historia.append(Paragraph("Comparable = promedio de Revisión del CV, Evaluación de ventas y "
                              "Simulación de venta.", peq))

    # una tabla por prueba, como en la hoja del Excel
    for sec in detalle["secciones"]:
        filas = [[par("Criterio", cabeza), par("Calificación", cabeza), par("Máximo", cabeza), par("%", cabeza)]]
        estilos = [("BACKGROUND", (0, 0), (-1, 0), azul), ("GRID", (0, 0), (-1, -1), 0.4, linea),
                   ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                   ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5), ("ALIGN", (1, 0), (-1, -1), "CENTER")]
        for c in sec["criterios"]:
            hecho = c["calificacion"] is not None
            filas.append([par(c["criterio"]), par(_num(c["calificacion"]) if hecho else "—"),
                          par(_num(c["maximo"]) if hecho else ""), ""])
        res = ev.resultado(sec)
        if res is None:
            filas.append([par("Sin evaluar", peq), "", "", ""])
        else:
            puntos, maximo, f = res
            etiqueta = "Puntaje / Porcentaje" if any(c["calificacion"] is not None
                                                     for c in sec["criterios"]) else \
                "Puntaje global (sin detalle por criterio)"
            filas.append([par(etiqueta, ParagraphStyle("b", parent=base, fontName="Helvetica-Bold")),
                          par(_num(puntos)), par(_num(maximo)),
                          Paragraph(f'<font color="{color_pct(f).hexval().replace("0x", "#")}"><b>{_pct(f)}</b></font>', base)])
            estilos += [("BACKGROUND", (0, len(filas) - 1), (-1, len(filas) - 1), gris)]
        tabla = Table(filas, colWidths=[104 * mm, 24 * mm, 20 * mm, 22 * mm], repeatRows=1)
        tabla.setStyle(TableStyle(estilos))
        historia.append(KeepTogether([Paragraph(escape(sec["nombre"]), seccion), tabla]))

    # comentario al final
    historia.append(Spacer(1, 8))
    recomendacion = (fila.get("recomendacion") or "").strip()
    bloque = [Paragraph("Observaciones", seccion)]
    caja = Table([[""]], colWidths=[170 * mm], rowHeights=[38 * mm])  # vacío: se llena a mano
    caja.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, linea), ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                              ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                              ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8)]))
    bloque.append(caja)
    if recomendacion:
        bloque += [Paragraph("Recomendación", seccion), par(recomendacion)]
    pendientes = (detalle.get("pendientes") or candidato.get("pendientes") or "").strip()
    if pendientes:
        bloque += [Paragraph("Pendientes por confirmar", seccion), par(pendientes)]
    historia.append(KeepTogether(bloque))

    hoy = (generado or date.today()).strftime("%d/%m/%Y")

    def pie(lienzo, doc):
        lienzo.saveState()
        alto = 17 * mm
        lienzo.setFillColor(azul)
        lienzo.rect(0, A4[1] - alto, A4[0], alto, stroke=0, fill=1)
        if os.path.exists(LOGO_BLANCO):
            lienzo.drawImage(LOGO_BLANCO, 20 * mm, A4[1] - alto + 3 * mm, 11 * mm, 11 * mm, mask="auto")
        lienzo.setFillColor(colors.white)
        lienzo.setFont("Helvetica-Bold", 12)
        lienzo.drawString(34 * mm, A4[1] - 8.5 * mm, "Dream & Travel")
        lienzo.setFont("Helvetica", 7)
        lienzo.drawString(34 * mm, A4[1] - 12.5 * mm, "RECURSOS HUMANOS")
        lienzo.setFont("Helvetica", 7.5)
        lienzo.setFillColor(colors.HexColor("#5A6B7B"))
        lienzo.drawString(20 * mm, 10 * mm, f"Dream & Travel · Recursos Humanos · Generado el {hoy}")
        lienzo.drawRightString(A4[0] - 20 * mm, 10 * mm, f"Página {doc.page}")
        lienzo.restoreState()

    doc = SimpleDocTemplate(ruta, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                            topMargin=26 * mm, bottomMargin=18 * mm,
                            title=f"Evaluación - {candidato['nombre']}", author="Dream & Travel")
    doc.build(historia, onFirstPage=pie, onLaterPages=pie)
    return ruta
