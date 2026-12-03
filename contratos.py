"""Contratos: se llenan a partir de plantillas .docx que traen marcadores «{{ASÍ}}».

Cada plantilla se registra en CONTRATOS con sus campos. Para agregar otra (por ejemplo un contrato
laboral de un departamento) basta una plantilla con marcadores y una entrada nueva en CONTRATOS.
"""
import os
import re
from datetime import date

import docx

import base_datos as bd
import documentos
import logica

MARCADOR = re.compile(r"\{\{(\w+)\}\}")

# Datos fijos de la empresa y del representante legal. Se editan en Configuración (no van en el código).
CONTRATO = {
    "rep_nombre": "", "rep_edad_letras": "", "rep_estado_civil": "", "rep_nacionalidad": "",
    "rep_sexo": "", "rep_profesion": "", "rep_dpi": "",
    "rep_cargo": "Administrador Único y Representante legal",
    "rep_acreditacion": "",
    "direccion_empresa": "13 Calle 3-40 zona 10 Edificio Atlantis Oficina 19",
}
ETIQUETAS_CONTRATO = {
    "rep_nombre": "Representante legal: nombre completo (en mayúsculas)",
    "rep_edad_letras": "Representante legal: edad en letras (por ejemplo: treinta y seis)",
    "rep_estado_civil": "Representante legal: estado civil (soltera, casado…)",
    "rep_nacionalidad": "Representante legal: nacionalidad (guatemalteca…)",
    "rep_sexo": "Representante legal: sexo (femenino o masculino)",
    "rep_profesion": "Representante legal: profesión u oficio (ejecutiva…)",
    "rep_dpi": "Representante legal: DPI (13 dígitos)",
    "rep_cargo": "Representante legal: cargo con que actúa",
    "rep_acreditacion": "Cómo acredita su calidad (texto del acta de nombramiento y registro mercantil)",
    "direccion_empresa": "Dirección de la empresa para notificaciones",
}

ESTADOS_CIVILES = ["soltero", "casado", "divorciado", "viudo"]
GENEROS = ["masculino", "femenino"]

_CAMPOS_CONFIDENCIALIDAD = [
    dict(clave="empleado_id", etiqueta="Empleado (opcional, rellena el nombre)", tipo="empleado"),
    dict(clave="nombre", etiqueta="Nombre completo del trabajador", tipo="texto", requerido=True),
    dict(clave="genero", etiqueta="Género", tipo="lista", opciones=GENEROS, defecto="masculino"),
    dict(clave="edad", etiqueta="Edad (años)", tipo="numero", requerido=True),
    dict(clave="estado_civil", etiqueta="Estado civil", tipo="lista", opciones=ESTADOS_CIVILES,
         defecto="soltero"),
    dict(clave="nacionalidad", etiqueta="Nacionalidad", tipo="texto", defecto="guatemalteco"),
    dict(clave="profesion", etiqueta="Profesión, estudios u oficio", tipo="texto", requerido=True),
    dict(clave="domicilio", etiqueta="Domicilio completo", tipo="texto", requerido=True),
    dict(clave="dpi", etiqueta="DPI (13 dígitos)", tipo="dpi", requerido=True),
    dict(clave="direccion_notificacion", etiqueta="Dirección para notificaciones (si es otra)",
         tipo="texto"),
    dict(clave="fecha", etiqueta="Fecha del contrato", tipo="fecha", requerido=True, defecto="hoy"),
    dict(clave="notaria", etiqueta="Notaria que legaliza las firmas (opcional)", tipo="texto"),
    dict(clave="hojas", etiqueta="Número de hojas, en letras", tipo="texto", defecto="cuatro"),
]

CONTRATOS = {
    "confidencialidad": dict(
        titulo="Confidencialidad y no competencia",
        plantilla="plantilla_confidencialidad.docx",
        archivo="Contrato_confidencialidad",
        campos=_CAMPOS_CONFIDENCIALIDAD),
}


# ---------------------------------------------------------------- edición de párrafos (entre runs)
def reemplazar_en_parrafo(parrafo, patron, valor):
    """Reemplaza cada coincidencia aunque Word la haya partido en varios runs; conserva el formato
    del primer run de cada coincidencia. `valor` es un texto o una función(match) → texto."""
    runs = [r for r in parrafo.runs if not r._r.xpath(".//w:drawing")]
    textos = [r.text for r in runs]
    total = "".join(textos)
    coincidencias = list(patron.finditer(total))
    for m in reversed(coincidencias):
        a, b = m.span()
        nuevo = valor(m) if callable(valor) else valor
        pos, primero, ultimo = 0, None, None
        for i, t in enumerate(textos):
            ini, fin = pos, pos + len(t)
            if primero is None and ini <= a < fin:
                primero = (i, a - ini)
            if ini < b <= fin:
                ultimo = (i, b - ini)
            pos = fin
        if primero is None or ultimo is None:
            continue
        i0, o0 = primero
        i1, o1 = ultimo
        cola = textos[i1][o1:]
        textos[i0] = textos[i0][:o0] + nuevo + (cola if i1 == i0 else "")
        for i in range(i0 + 1, i1):
            textos[i] = ""
        if i1 != i0:
            textos[i1] = cola
        runs[i0].text = textos[i0]
        for i in range(i0 + 1, i1 + 1):
            runs[i].text = textos[i]
    return len(coincidencias)


def todos_los_parrafos(documento):
    for p in documento.paragraphs:
        yield p
    for t in documento.tables:
        for fila in t.rows:
            for celda in fila.cells:
                for p in celda.paragraphs:
                    yield p


def marcadores_de(documento):
    encontrados = set()
    for p in todos_los_parrafos(documento):
        encontrados.update(MARCADOR.findall(p.text))
    return encontrados


# ---------------------------------------------------------------- datos de la empresa
def datos_contrato():
    return dict(CONTRATO)


def faltan_datos_representante():
    return [ETIQUETAS_CONTRATO[k] for k in ("rep_nombre", "rep_edad_letras", "rep_estado_civil",
                                            "rep_nacionalidad", "rep_sexo", "rep_profesion",
                                            "rep_dpi", "rep_acreditacion") if not CONTRATO[k].strip()]


def _genero(palabra, genero):
    palabra = (palabra or "").strip()
    if genero == "femenino" and palabra.lower().endswith("o") and " " not in palabra:
        return palabra[:-1] + "a"
    return palabra


# ---------------------------------------------------------------- confidencialidad
def _valores_confidencialidad(d):
    genero = d.get("genero") or "masculino"
    if genero not in GENEROS:
        raise ValueError("El género debe ser masculino o femenino.")
    nombre = re.sub(r"\s+", " ", str(d.get("nombre") or "")).strip()
    if not nombre:
        raise ValueError("Escribe el nombre completo del trabajador.")
    try:
        edad = int(str(d.get("edad")).strip())
    except (TypeError, ValueError):
        raise ValueError("La edad debe ser un número.") from None
    if not 16 <= edad <= 99:
        raise ValueError("La edad debe estar entre 16 y 99 años.")
    for clave, texto in (("profesion", "la profesión o estudios"), ("domicilio", "el domicilio")):
        if not str(d.get(clave) or "").strip():
            raise ValueError(f"Escribe {texto} del trabajador.")
    fecha = logica.parsear_fecha(d.get("fecha"))
    if fecha is None:
        raise ValueError("La fecha del contrato no es válida.")
    faltan = faltan_datos_representante()
    if faltan:
        raise ValueError("Faltan datos del representante legal. Completa en Configuración → "
                         "«Datos para contratos»: " + "; ".join(x.split(": ")[-1] for x in faltan) + ".")
    rep = CONTRATO
    try:
        dpi_letras = logica.dpi_en_letras(d.get("dpi"), "mayuscula")
        rep_dpi_letras = logica.dpi_en_letras(rep["rep_dpi"], "minuscula")
    except ValueError as e:
        raise ValueError(str(e)) from None
    domicilio = re.sub(r"\s+", " ", str(d["domicilio"])).strip().rstrip(",.")
    notificacion = re.sub(r"\s+", " ", str(d.get("direccion_notificacion") or "")).strip().rstrip(",.")
    hojas = str(d.get("hojas") or "cuatro").strip().lower()
    return {
        "NOMBRE": nombre.upper(),
        "NOTARIA": (str(d.get("notaria") or "").strip().upper() or "_" * 30),
        "FECHA": logica.fecha_en_letras(fecha),
        "EDAD": str(edad),
        "ESTADO_CIVIL": _genero(d.get("estado_civil") or "soltero", genero),
        "NACIONALIDAD": _genero(d.get("nacionalidad") or "guatemalteco", genero),
        "PROFESION": re.sub(r"\s+", " ", str(d["profesion"])).strip(),
        "DOMICILIO": domicilio.upper(),
        "DIRECCION_NOTIFICACION": (notificacion or domicilio).upper(),
        "DPI": logica.dpi_con_formato(d.get("dpi")),
        "DPI_LETRAS": dpi_letras,
        "CONTRATADO": "contratado" if genero == "masculino" else "contratada",
        "PREVENIDO": "prevenido" if genero == "masculino" else "prevenida",
        "DEUDOR": "deudor" if genero == "masculino" else "deudora",
        "HOJAS": hojas,
        "REP_NOMBRE": rep["rep_nombre"].strip().upper(),
        "REP_EDAD": rep["rep_edad_letras"].strip().lower(),
        "REP_ESTADO_CIVIL": rep["rep_estado_civil"].strip(),
        "REP_NACIONALIDAD": rep["rep_nacionalidad"].strip(),
        "REP_SEXO": rep["rep_sexo"].strip(),
        "REP_PROFESION": rep["rep_profesion"].strip(),
        "REP_DPI": logica.dpi_con_formato(rep["rep_dpi"], separado=True),
        "REP_DPI_LETRAS": rep_dpi_letras,
        "REP_CARGO": rep["rep_cargo"].strip(),
        "REP_ACREDITACION": rep["rep_acreditacion"].strip().rstrip("."),
        "DIRECCION_EMPRESA": rep["direccion_empresa"].strip().rstrip("."),
    }


def generar_confidencialidad(datos):
    valores = _valores_confidencialidad(datos)
    d = docx.Document(os.path.join(documentos._carpeta_plantillas(), CONTRATOS["confidencialidad"]["plantilla"]))
    sin_valor = marcadores_de(d) - set(valores)
    if sin_valor:
        raise ValueError("La plantilla tiene marcadores sin dato: " + ", ".join(sorted(sin_valor)))
    for p in todos_los_parrafos(d):
        reemplazar_en_parrafo(p, MARCADOR, lambda m: valores[m.group(1)])
    nombre = f"{CONTRATOS['confidencialidad']['archivo']}_{documentos._nombre_seguro(valores['NOMBRE'].title())}_" \
             f"{date.today().strftime('%Y%m%d')}.docx"
    return documentos._guardar(d, nombre)


def generar(clave, datos):
    if clave == "confidencialidad":
        return generar_confidencialidad(datos)
    raise ValueError("Ese contrato aún no tiene plantilla.")
