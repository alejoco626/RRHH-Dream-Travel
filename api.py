"""Puente entre la interfaz web (pywebview) y la lógica de la aplicación.

Cada método público lo llama JavaScript y devuelve {"ok": True, "datos": ...} o
{"ok": False, "error": "texto"}. Las fechas viajan como dd/mm/aaaa hacia la pantalla y como
aaaa-mm-dd en la base de datos.
"""
import base64
import copy
import functools
import http.client
import json
import os
import re
import shutil
import sqlite3
import queue
import subprocess
import sys
import tempfile
import threading
import traceback
from datetime import date, datetime, timedelta

import ausencias
import base_datos as bd
import configuracion
import contratos
import cv_analisis
import datos_json
import documentos
import evaluacion as ev
import informes
import logica
import ranking
import seleccion as sel
import respaldos
import memorandum
import requisicion
import novedades
import version
from config_app import ARCHIVO_ERRORES

PERSONAL = ("empleados", "amonestaciones", "vacaciones", "memos", "ausencias")


def campo(clave, etiqueta, tipo="texto", req=False, opciones=None, completo=False, pdf=False):
    return dict(clave=clave, etiqueta=etiqueta, tipo=tipo, req=req, opciones=opciones or [],
                completo=completo, pdf=pdf)


CAMPOS = {
    "empleados": [
        campo("nombre_completo", "Nombre completo", req=True, completo=True),
        campo("dpi", "DPI (13 dígitos)"),
        campo("correo", "Correo de la empresa"),
        campo("puesto", "Puesto", "opcion", False, ranking.PUESTOS),
        campo("departamento", "Departamento", "opcion", False, configuracion.DEPARTAMENTOS),
        campo("fecha_ingreso", "Fecha de ingreso", "fecha"),
        campo("fecha_cumpleanos", "Cumpleaños (día y mes)", "diames", True),
        campo("grupo", "Grupo de autorización de vacaciones", "opcion", False,
              configuracion.GRUPOS, completo=True),
    ],
    "amonestaciones": [
        campo("empleado_id", "Empleado", "empleado", True, completo=True),
        campo("fecha", "Fecha", "fecha", True),
        campo("numero_vez", "Número de vez", "opcion", True, ["1", "2", "3", "4", "5"]),
        campo("falta", "Falta cometida", req=True, completo=True),
        campo("aspecto", "Aspecto a mejorar", completo=True),
        campo("detalle", "Detalle de la falta", "largo"),
        campo("firmante", "Firma (nombre)", req=True),
        campo("cargo_firmante", "Firma (cargo)", req=True),
        campo("archivo", "Carta firmada y escaneada (PDF)", "archivo", pdf=True),
    ],
    "vacaciones": [
        campo("empleado_id", "Empleado", "empleado", True, completo=True),
        campo("folio", "Folio (vacío = automático)"),
        campo("fecha_solicitud", "Fecha de la solicitud", "fecha", True),
        campo("autoriza", "Autoriza", "opcion", True, completo=True),
        campo("fecha_inicio", "Primer día de goce", "fecha", True),
        campo("dias", "Días de goce (ej. 10.5)", "texto", True),
        campo("fecha_fin", "Último día de goce", "fecha", True),
        campo("fecha_regreso", "Fecha de regreso", "fecha"),
        campo("periodo_desde", "Periodo laborado desde", "fecha", True),
        campo("periodo_hasta", "Periodo laborado hasta", "fecha", True),
        campo("fecha_constancia", "Fecha de la constancia (vacía = día siguiente)", "fecha",
              completo=True),
        campo("observaciones", "Observaciones", "largo"),
        campo("motivo_rechazo", "Motivo de rechazo (se llena con «Rechazar»)", "largo"),
        campo("archivo_solicitud", "Solicitud firmada y escaneada (PDF)", "archivo", pdf=True),
        campo("archivo_constancia", "Constancia firmada y escaneada (PDF)", "archivo", pdf=True),
        campo("adjuntos", "Documentos o fotografías de respaldo (por ejemplo, de un rechazo)", "adjuntos"),
    ],
    "memos": [
        campo("empleado_id", "Empleado", "empleado", True, completo=True),
        campo("fecha", "Fecha", "fecha", True),
        campo("emisor", "De"),
        campo("tema", "Tema o política", "opcion", True, configuracion.TEMAS_MEMO, completo=True),
        campo("observaciones", "Observaciones", "largo"),
        campo("archivo", "Memo firmado y escaneado (PDF)", "archivo", pdf=True),
    ],
    "ausencias": [
        campo("empleado_id", "Empleado", "empleado", True, completo=True),
        campo("tipo", "Tipo de ausencia", "opcion", True, ausencias.TIPOS),
        campo("etapa", "Etapa", "opcion", True, ausencias.ETAPAS),
        campo("fecha", "Primer día", "fecha", True),
        campo("fecha_fin", "Último día (vacío si fue un solo día)", "fecha"),
        campo("fecha_cierre", "Fecha de cierre", "fecha"),
        campo("motivo", "Motivo o detalle", "largo"),
        campo("archivo", "Justificante (PDF)", "archivo", pdf=True),
    ],
}

COLUMNAS = {
    "empleados": [("nombre_completo", "Nombre"), ("puesto", "Puesto"),
                  ("departamento", "Departamento")],
    "amonestaciones": [("empleado", "Empleado"), ("fecha", "Fecha"), ("numero_vez", "Vez"),
                       ("falta", "Falta"), ("archivo", "Comprobante")],
    "vacaciones": [("folio", "Folio"), ("empleado", "Empleado"), ("estado", "Estado"),
                   ("fecha_inicio", "Desde"), ("dias", "Días"), ("archivo_solicitud", "Solicitud"),
                   ("archivo_constancia", "Constancia")],
    "memos": [("empleado", "Empleado"), ("fecha", "Fecha"), ("tema", "Tema"),
              ("archivo", "Comprobante")],
    "ausencias": [("empleado", "Empleado"), ("tipo", "Tipo"), ("fecha", "Desde"), ("dias", "Días"),
                  ("etapa", "Etapa"), ("archivo", "Justificante")],
}

# clave: (tabla, estado, grupo, título, subtítulo, formulario, botón nuevo, acciones, cabecera)
MODULOS = {
    "resumen": dict(titulo="Resumen", grupo="", tipo="resumen"),
    "candidatos": dict(grupo="Reclutamiento", titulo="Candidatos", tipo="candidatos"),
    "programacion": dict(grupo="Reclutamiento", titulo="Programación", tipo="programacion"),
    "matriz": dict(grupo="Reclutamiento", titulo="Matriz y ranking", tipo="matriz"),
    "reagendas": dict(grupo="Reclutamiento", titulo="Reagendas", tipo="reagendas"),
    "etapa_pruebas": dict(grupo="Embudo de selección", titulo="Pruebas", tipo="etapa", etapa="pruebas"),
    "etapa_entrevistas": dict(grupo="Embudo de selección", titulo="Entrevistas", tipo="etapa", etapa="entrevistas"),
    "etapa_firma": dict(grupo="Embudo de selección", titulo="Firma de documentos", tipo="etapa", etapa="firma"),
    "empleados": dict(tabla="empleados", grupo="Personal", titulo="Empleados",
                      sub="Nombre y cumpleaños (día y mes) son obligatorios; lo demás puedes ir completándolo"),
    "cumpleanos": dict(grupo="Personal", titulo="Cumpleaños", tipo="cumpleanos"),
    "amonestaciones": dict(tabla="amonestaciones", grupo="Personal", titulo="Amonestaciones",
                           sub="Cartas de amonestación y su comprobante firmado",
                           acciones=[("crear_carta", "Crear carta (Word)", "sec")]),
    "vacaciones": dict(tabla="vacaciones", grupo="Personal", titulo="Vacaciones",
                       sub="Solicitud, constancia de goce y comprobantes escaneados",
                       acciones=[("aprobar_vacacion", "Aprobar", "pri"),
                                 ("rechazar_vacacion", "Rechazar", "peligro"),
                                 ("sugerir_periodo", "Sugerir periodo", "sec"),
                                 ("crear_solicitud", "Crear solicitud", "sec"),
                                 ("crear_constancia", "Crear constancia", "sec")]),
    "vac_historial": dict(grupo="Personal", titulo="Historial de vacaciones", tipo="vac_historial",
                          sub="Periodos, días gozados y pendientes de cada empleado"),
    "memorandums": dict(grupo="Personal", titulo="Memorándums", tipo="memorandums",
                        sub="Políticas internas generales: se redactan con vista previa y se guardan con las firmas"),
    "requisiciones": dict(grupo="Personal", titulo="Requisiciones", tipo="requisiciones",
                          sub="Solicitudes de compra de productos a Recursos Humanos: se redactan con vista previa y se guardan con lo firmado"),
    "ausencias": dict(tabla="ausencias", grupo="Personal", titulo="Ausencias",
                      sub="Faltas, permisos e incapacidades, desde que se reportan hasta su cierre",
                      acciones=[("avanzar_ausencia", "Siguiente etapa", "sec")]),
    "documentos": dict(grupo="Documentos", titulo="Vista previa", tipo="documentos"),
    "contratos": dict(grupo="Documentos", titulo="Contratos", tipo="contratos"),
    "pendientes": dict(grupo="Documentos", titulo="Pendientes de completar", tipo="pendientes"),
    "respaldos": dict(grupo="Sistema", titulo="Respaldos", tipo="respaldos"),
    "configuracion": dict(grupo="Sistema", titulo="Configuración", tipo="configuracion"),
}

RENOMBRES = {
    "plazas": lambda v, n: bd.renombrar_plaza(v, n),
    "puestos": lambda v, n: bd.renombrar_valor("empleados", "puesto", v, n),
    "departamentos": lambda v, n: bd.renombrar_valor("empleados", "departamento", v, n),
    "temas_memo": lambda v, n: bd.renombrar_valor("memos", "tema", v, n),
    "tipos_ausencia": lambda v, n: bd.renombrar_valor("ausencias", "tipo", v, n),
    "etapas_ausencia": lambda v, n: bd.renombrar_valor("ausencias", "etapa", v, n),
    "categorias_adjunto": lambda v, n: bd.renombrar_valor("adjuntos", "categoria", v, n),
    "grupos": lambda v, n: bd.renombrar_valor("empleados", "grupo", v, n),
    "sel_fuentes": lambda v, n: bd.renombrar_valor("candidatos", "fuente", v, n),
    "sel_puestos": lambda v, n: bd.renombrar_valor("candidatos", "puesto", v, n),
    "sel_responsables": lambda v, n: bd.renombrar_valor("programacion", "responsable", v, n),
}


def _mostrar(clave, valor):
    if valor is None:
        return ""
    if clave == "fecha_cumpleanos":
        return logica.formatear_diames(valor)
    if clave.startswith("fecha"):
        return logica.formatear(valor)
    if clave == "dias":
        return logica.texto_dias(valor)
    if clave == "hora":
        return logica.formatear_hora(valor)
    if clave == "adjuntos":
        return f"{valor} archivo{'s' if valor != 1 else ''}" if valor else ""
    if clave.startswith("archivo"):
        return "Listo" if valor else ""
    return str(valor)


def _nombre_visible(guardado):
    nombre = guardado or ""
    return nombre.split("_", 1)[1] if "_" in nombre and nombre.split("_", 1)[0].isdigit() \
        else nombre


class SinDatos(Exception):
    pass


def registrar_error(texto):
    """Guarda el error para poder diagnosticarlo (el .exe no tiene consola)."""
    try:
        os.makedirs(os.path.dirname(ARCHIVO_ERRORES), exist_ok=True)
        with open(ARCHIVO_ERRORES, "a", encoding="utf-8") as archivo:
            archivo.write(f"--- {datetime.now():%Y-%m-%d %H:%M:%S} · versión {version.VERSION}\n"
                          f"{texto}\n")
    except OSError:
        pass


def seguro(funcion):
    @functools.wraps(funcion)
    def envoltura(self, *args, **kwargs):
        try:
            return {"ok": True, "datos": funcion(self, *args, **kwargs)}
        except (ValueError, SinDatos) as e:
            return {"ok": False, "error": str(e)}
        except sqlite3.IntegrityError as e:
            return {"ok": False, "error": f"No se pudo guardar: {e}"}
        except OSError as e:
            return {"ok": False, "error": f"No se pudo completar la operación: {e}"}
        except Exception as e:  # la pantalla nunca debe quedarse sin respuesta
            registrar_error(traceback.format_exc())
            return {"ok": False, "error": f"Error inesperado: {type(e).__name__}: {e}"}
    return envoltura


def _leer_dias_aviso(valor):
    """«3, 2, 1» (o una lista) → [3, 2, 1]: días de anticipación para avisar un cumpleaños."""
    mensaje = "Los días de aviso de cumpleaños deben ser números del 1 al 30, separados por comas (por ejemplo 3, 2, 1)."
    trozos = valor if isinstance(valor, list) else re.split(r"[,;\s]+", str(valor or "").strip())
    try:
        dias = [int(str(x).strip()) for x in trozos if str(x).strip() != ""]
    except ValueError:
        raise ValueError(mensaje) from None
    if not dias or any(not 1 <= d <= 30 for d in dias):
        raise ValueError(mensaje)
    return sorted(set(dias), reverse=True)


def _cuando(dias):
    return "hoy" if dias == 0 else "mañana" if dias == 1 else f"en {dias} días"


def _copiar_adjuntos(archivos, adjuntos, copiadas):
    """Copia los adjuntos nuevos; lo copiado se anota en `copiadas` para poder deshacerlo."""
    for a in adjuntos:
        if a.get("origen"):
            a["archivo"] = bd.copiar_archivo(a["origen"])
            copiadas.append(a["archivo"])
            if archivos:
                a["origen"] = None


def _deshacer_copias(copiadas):
    for nombre in copiadas:
        bd.quitar_copia(nombre)


class DescargaEnCurso:
    """Estado de la descarga de una actualización, consultado por la página."""

    def __init__(self, info):
        import actualizador
        self.info = info
        self.cola = queue.Queue()
        self.progreso = 0.0
        self.resultado = None  # ("listo", ruta) o ("error", mensaje)
        threading.Thread(target=actualizador.hilo_descargar, args=(info, self.cola),
                         daemon=True).start()

    def estado(self):
        while self.resultado is None:
            try:
                mensaje = self.cola.get_nowait()
            except queue.Empty:
                break
            if mensaje[0] == "progreso":
                if mensaje[2]:
                    self.progreso = min(1.0, mensaje[1] / mensaje[2])
            else:
                self.resultado = mensaje
        if self.resultado is None:
            return {"estado": "descargando", "progreso": self.progreso}
        if self.resultado[0] == "error":
            return {"estado": "error",
                    "mensaje": f"No se pudo descargar la actualización.\n{self.resultado[1]}"}
        return {"estado": "listo", "progreso": 1.0}


class Api:
    def __init__(self):
        self._ventana = None
        self._dialogos = None  # se puede reemplazar en pruebas
        self._actualizacion = None
        self.alerta_base = None
        self._listo = threading.Event()
        self._descarga = None
        self._candado = threading.Lock()
        self.carga_inicial = []

    # ------------------------------------------------------------------ utilidades
    def _dialogo(self, tipo, **kw):
        if self._dialogos is not None:
            return self._dialogos(tipo, **kw)
        import webview
        modo = {"abrir": webview.OPEN_DIALOG, "guardar": webview.SAVE_DIALOG,
                "carpeta": webview.FOLDER_DIALOG}[tipo]
        tipos = kw.get("tipos") or ()
        r = self._ventana.create_file_dialog(
            modo, allow_multiple=kw.get("multiple", False), save_filename=kw.get("nombre", ""),
            file_types=tuple(tipos))
        if not r:
            return None
        if tipo == "guardar":
            return r if isinstance(r, str) else r[0]
        return list(r) if kw.get("multiple") else r[0]

    @staticmethod
    def _abrir_ruta(ruta):
        try:
            if sys.platform.startswith("win"):
                os.startfile(ruta)
            elif sys.platform == "darwin":
                subprocess.Popen(["open", ruta])
            else:
                subprocess.Popen(["xdg-open", ruta])
        except OSError as e:
            raise ValueError(f"No se pudo abrir {ruta}: {e}")

    # ------------------------------------------------------------------ arranque
    @seguro
    def inicio(self):
        return {"version": version.VERSION, "alerta_base": self.alerta_base,
                "novedades": self._novedades(),
                "modulos": self._modulos(),
                "puede_actualizar": self._puede_actualizar(), "hoy": date.today().isoformat()}

    @staticmethod
    def _novedades():
        """Notas de la versión si hay que mostrarlas ahora (solo en el programa instalado)."""
        if not getattr(sys, "frozen", False):
            return None
        notas = novedades.notas_a_mostrar(version.VERSION, novedades.ARGUMENTO_ACTUALIZADO in sys.argv,
                                          novedades.leer_version_vista())
        novedades.guardar_version_vista(version.VERSION)
        if not notas:
            return None
        return {"version": version.VERSION, "secciones": [
            {"titulo": t, "vineta": v, "elementos": list(notas.get(c) or [])}
            for c, t, v in novedades.SECCIONES if notas.get(c)]}

    @seguro
    def listo(self):
        """La página avisa que terminó de dibujarse (lo usa la prueba de arranque)."""
        self._listo.set()
        return True

    @staticmethod
    def _puede_actualizar():
        import actualizador
        return actualizador.puede_actualizarse()

    def _modulos(self):
        salida = []
        for clave, m in MODULOS.items():
            item = {"clave": clave, "titulo": m["titulo"], "grupo": m["grupo"],
                    "tipo": m.get("tipo", "crud"), "sub": m.get("sub", "")}
            if "etapa" in m:
                item["etapa"] = m["etapa"]
            if "tabla" in m:
                item.update(tabla=m["tabla"], formulario=m.get("formulario", True),
                            acciones=[dict(id=a, texto=t, tipo=k) for a, t, k in m.get("acciones", [])],
                            cabecera=[dict(id=a, texto=t, tipo=k) for a, t, k in m.get("cabecera", [])],
                            campos=CAMPOS[clave if clave in CAMPOS else m["tabla"]],
                            columnas=[dict(clave=c, titulo=t) for c, t in COLUMNAS[clave if clave in COLUMNAS else m["tabla"]]],
                            persona=m["tabla"] in PERSONAL)
            salida.append(item)
        return salida

    @seguro
    def listas(self):
        """Listas que cambian con la configuración (para refrescar los desplegables)."""
        return {
            "campos": {k: {c["clave"]: list(c["opciones"]) for c in v if c["tipo"] == "opcion"}
                       for k, v in CAMPOS.items()},
            "empleados": [{"id": i, "nombre": n} for i, n in bd.empleados_basico()],
            "categorias": list(bd.CATEGORIAS_ADJUNTO)}

    # ------------------------------------------------------------------ listados
    def _registros(self, clave, buscar="", persona=None, etapa=None):
        m = MODULOS[clave]
        tabla, estado = m["tabla"], m.get("estado")
        registros = bd.listar(tabla, buscar)
        columnas = COLUMNAS[clave if clave in COLUMNAS else tabla]
        if any(c[0] == "adjuntos" for c in columnas):
            conteos = bd.conteo_adjuntos(tabla)
            for r in registros:
                r["adjuntos"] = conteos.get(r["id"], 0)
        if persona is not None:
            k = "id" if tabla == "empleados" else "empleado_id"
            registros = [r for r in registros if r.get(k) == persona]
        franja = None
        if tabla == "ausencias":
            franja = ausencias.embudo(registros)
            if etapa:
                registros = [r for r in registros if r.get("etapa") == etapa]
        if estado:
            registros = [r for r in registros if r.get("estado") == estado]
        return registros, columnas, franja

    @seguro
    def listar(self, clave, buscar="", persona=None, etapa=None):
        registros, columnas, franja = self._registros(clave, buscar, persona, etapa)
        filas = [{"id": r["id"],
                  "celdas": [_mostrar(c, r.get(c)) for c, _ in columnas],
                  "atrasado": str(r.get("situacion", "")).startswith("Atrasad")} for r in registros]
        extra = {}
        if franja is not None:
            extra["franja"] = franja
        return {"filas": filas, "total": len(filas), **extra}

    @seguro
    def personas(self):
        return [{"id": i, "nombre": n} for i, n in bd.empleados_basico()]

    # ------------------------------------------------------------------ formulario
    def _valores_form(self, clave, fila):
        campos = CAMPOS[clave if clave in CAMPOS else MODULOS[clave]["tabla"]]
        valores = {}
        for c in campos:
            k, t, v = c["clave"], c["tipo"], fila.get(c["clave"])
            if t == "adjuntos":
                continue
            if t == "archivo":
                valores[k] = {"actual": v or "", "origen": None, "nombre": _nombre_visible(v)}
            elif t == "empleado":
                valores[k] = "" if v is None else str(v)
            elif t == "fecha":
                valores[k] = logica.formatear(v) if v else ""
            elif t == "diames":
                valores[k] = logica.formatear_diames(v) if v else ""
            elif t == "hora":
                valores[k] = logica.formatear_hora(v) if v else ""
            elif k == "dias":
                valores[k] = "" if v is None else logica.texto_dias(v)
            else:
                valores[k] = "" if v is None else str(v)
        if MODULOS[clave].get("tabla") == "vacaciones" and fila.get("fecha_fin"):
            try:
                valores["fecha_regreso"] = logica.formatear(logica.fecha_regreso(
                    logica.formatear(fila["fecha_fin"])))
            except ValueError:
                valores["fecha_regreso"] = ""
        return valores

    def _adjuntos_de(self, tabla, id_registro):
        return [{"id": x["id"], "archivo": x["archivo"], "origen": None,
                 "nombre": _nombre_visible(x["archivo"]), "categoria": x["categoria"]}
                for x in bd.adjuntos_de(tabla, id_registro)]

    @seguro
    def obtener(self, clave, id_registro):
        tabla = MODULOS[clave]["tabla"]
        fila = bd.obtener(tabla, id_registro)
        if fila is None:
            raise ValueError("El registro ya no existe.")
        r = {"id": id_registro, "valores": self._valores_form(clave, fila)}
        if any(c["tipo"] == "adjuntos" for c in CAMPOS[clave if clave in CAMPOS else tabla]):
            r["adjuntos"] = self._adjuntos_de(tabla, id_registro)
        return r

    @seguro
    def nuevo(self, clave):
        tabla = MODULOS[clave]["tabla"]
        campos = CAMPOS[clave if clave in CAMPOS else tabla]
        v = self._valores_form(clave, {})
        if tabla == "vacaciones":
            v["folio"] = bd.siguiente_folio(date.today().year)
        if tabla == "amonestaciones":
            v.update(firmante=bd.leer_config("ultimo_firmante", ""),
                     cargo_firmante=bd.leer_config("ultimo_cargo", ""), numero_vez="1")
        if tabla == "memos":
            v["emisor"] = bd.leer_config("ultimo_emisor_memo", "")
        if tabla == "ausencias":
            v["etapa"] = ausencias.ETAPAS[0]
        return {"id": None, "valores": v, "adjuntos": [] if any(
            c["tipo"] == "adjuntos" for c in campos) else None}

    def _leer(self, clave, valores, id_actual, empleados_hay=True):
        tabla = MODULOS[clave]["tabla"]
        campos = CAMPOS[clave if clave in CAMPOS else tabla]
        datos = {}
        for c in campos:
            k, t = c["clave"], c["tipo"]
            if t in ("archivo", "adjuntos") or k == "fecha_regreso":
                continue
            v = str(valores.get(k) or "").strip()
            if c["req"] and not v:
                if t == "empleado" and not bd.empleados_basico():
                    raise ValueError("Primero registra al empleado en la sección Empleados.")
                raise ValueError(f"Falta completar: {c['etiqueta']}.")
            if t == "fecha" and v:
                v = logica.a_iso(v)
                if not v:
                    raise ValueError(f"Fecha no válida en: {c['etiqueta']}. Usa dd/mm/aaaa.")
            elif t == "diames" and v:
                v = logica.a_iso_diames(v)
                if not v:
                    raise ValueError(f"Día y mes no válidos en: {c['etiqueta']}. Usa dd/mm (por ejemplo 15/05).")
            elif t == "hora" and v:
                v = logica.parsear_hora(v)
                if not v:
                    raise ValueError(f"Hora no válida en: {c['etiqueta']}. Escribe por ejemplo "
                                     "10:00 o 2:30 pm.")
            elif t == "empleado":
                v = int(v)
            elif k == "numero_vez":
                v = int(v)
            datos[k] = v if v not in ("", None) else None
        if tabla == "empleados":
            self._validar_empleado(datos, id_actual)
        if tabla == "ausencias":
            dias = ausencias.dias_de(datos["fecha"], datos.get("fecha_fin"))
            if dias is None:
                raise ValueError("El último día es anterior al primero.")
            datos["dias"] = dias
            if datos.get("fecha_cierre") and datos["fecha_cierre"] < datos["fecha"]:
                raise ValueError("La fecha de cierre es anterior a la ausencia.")
        if tabla == "vacaciones":
            if datos["fecha_fin"] < datos["fecha_inicio"]:
                raise ValueError("El último día de goce es anterior al primero.")
            if datos["periodo_hasta"] < datos["periodo_desde"]:
                raise ValueError("El periodo laborado es inválido (hasta < desde).")
            datos["dias"] = logica.leer_dias(datos["dias"])
            if not logica.dias_coinciden(datos["dias"], datos["fecha_inicio"], datos["fecha_fin"]):
                raise ValueError("Los días de goce no coinciden con las fechas. Cambia los días, "
                                 "el último día o la fecha de regreso y se ajustan solos. "
                                 "(Se permite medio día solo en el último día.)")
            emp = bd.obtener("empleados", datos["empleado_id"])
            if emp and emp.get("fecha_ingreso") and datos["fecha_inicio"] < logica.a_iso(emp["fecha_ingreso"]):
                raise ValueError("El primer día de goce no puede ser anterior a la fecha de ingreso "
                                 f"({logica.formatear(emp['fecha_ingreso'])}).")
            if datos["dias"] <= 0:
                raise ValueError("El rango no incluye días hábiles (los domingos no cuentan).")
            for v in bd.listar("vacaciones"):
                if (v["empleado_id"] == datos["empleado_id"] and v["id"] != id_actual
                        and v.get("estado") != "Rechazada"
                        and datos["fecha_inicio"] <= v["fecha_fin"] and datos["fecha_fin"] >= v["fecha_inicio"]):
                    raise ValueError(f"Se traslapa con la solicitud {v['folio'] or '#' + str(v['id'])} "
                                     f"({logica.formatear(v['fecha_inicio'])} al {logica.formatear(v['fecha_fin'])}, "
                                     f"{v['estado'].lower()}).")
            if datos["folio"] and any(v["folio"] == datos["folio"] and v["id"] != id_actual
                                      for v in bd.listar("vacaciones")):
                raise ValueError(f"El folio {datos['folio']} ya existe. Escribe otro.")
        return datos

    @staticmethod
    def _validar_empleado(datos, id_actual):
        """Solo el nombre y el cumpleaños son obligatorios; el resto se valida si se escribe."""
        nombre = datos["nombre_completo"]
        if len(nombre.split()) < 2 or not re.fullmatch(r"[^\W\d_][^\W\d_ .'\-]*(?:[ .'\-]+[^\W\d_]+)+\.?", nombre):
            raise ValueError("Escribe el nombre completo (nombre y apellido), solo con letras.")
        hoy = date.today()
        datos["puesto"] = datos.get("puesto") or ""        # la base no admite nulo en estas dos
        datos["departamento"] = datos.get("departamento") or ""
        datos["dpi"] = re.sub(r"\s", "", datos.get("dpi") or "") or None
        if datos["dpi"] and not re.fullmatch(r"\d{13}", datos["dpi"]):
            raise ValueError("El DPI debe tener exactamente 13 dígitos.")
        datos["correo"] = (datos.get("correo") or "").strip().lower() or None
        if datos["correo"] and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}", datos["correo"]):
            raise ValueError("El correo electrónico no es válido.")
        if datos.get("fecha_ingreso") and datos["fecha_ingreso"] > hoy.isoformat():
            raise ValueError("La fecha de ingreso no puede ser futura.")
        previo = bd.obtener("empleados", id_actual) if id_actual else None
        if previo and previo.get("fecha_cumpleanos"):  # si no cambió el día y mes, se conserva el año que ya tenía
            antes, nuevo = logica.parsear_fecha(previo["fecha_cumpleanos"]), logica.parsear_fecha(datos["fecha_cumpleanos"])
            if antes and nuevo and (antes.day, antes.month) == (nuevo.day, nuevo.month):
                datos["fecha_cumpleanos"] = antes.isoformat()
        for e in bd.listar("empleados"):
            if e["id"] == id_actual:
                continue
            if datos["dpi"] and e.get("dpi") == datos["dpi"]:
                raise ValueError(f"Ya existe un empleado con ese DPI ({e['nombre_completo']}).")
            if datos["correo"] and (e.get("correo") or "").lower() == datos["correo"]:
                raise ValueError(f"Ese correo ya está registrado ({e['nombre_completo']}).")

    @seguro
    def guardar(self, clave, id_actual, valores, adjuntos=None):
        m = MODULOS[clave]
        tabla = m["tabla"]
        datos = self._leer(clave, valores, id_actual)
        campos = CAMPOS[clave if clave in CAMPOS else tabla]
        copiadas = []
        try:
            for c in campos:
                if c["tipo"] == "archivo":
                    a = valores.get(c["clave"]) or {}
                    if a.get("origen"):
                        datos[c["clave"]] = bd.copiar_archivo(a["origen"])
                        copiadas.append(datos[c["clave"]])
                    else:
                        datos[c["clave"]] = a.get("actual") or None
            adjuntos = adjuntos or []
            _copiar_adjuntos(True, adjuntos, copiadas)
            if tabla == "vacaciones" and id_actual is None:
                datos["estado"] = "En espera"
            if tabla == "vacaciones" and not datos.get("folio"):
                datos["folio"] = bd.siguiente_folio(datos["fecha_solicitud"][:4])
            nuevo_id = bd.guardar(tabla, datos, id_actual)
            if any(c["tipo"] == "adjuntos" for c in campos):
                actuales = {a["id"] for a in adjuntos if a.get("id")}
                for previo in bd.adjuntos_de(tabla, nuevo_id):
                    if previo["id"] not in actuales:
                        bd.quitar_adjunto(previo["id"])
                for a in adjuntos:
                    if not a.get("id"):
                        bd.agregar_adjunto(tabla, nuevo_id, a["archivo"], a.get("categoria", "Otro"))
        except BaseException:
            _deshacer_copias(copiadas)  # no dejar archivos sueltos si el guardado falla
            raise
        if tabla == "amonestaciones":
            bd.guardar_config("ultimo_firmante", datos["firmante"])
            bd.guardar_config("ultimo_cargo", datos["cargo_firmante"])
        if tabla == "memos" and datos.get("emisor"):
            bd.guardar_config("ultimo_emisor_memo", datos["emisor"])
        return self.obtener(clave, nuevo_id)["datos"]

    @seguro
    def eliminar(self, clave, id_registro):
        try:
            bd.eliminar(MODULOS[clave]["tabla"], id_registro)
        except sqlite3.IntegrityError:
            raise ValueError("Este empleado tiene amonestaciones, vacaciones o memos registrados.")
        return True

    # ------------------------------------------------------------------ archivos
    @seguro
    def elegir_archivos(self, pdf=False, multiple=False):
        tipos = ("PDF (*.pdf)",) if pdf else (
            "Documentos e imágenes (*.pdf;*.doc;*.docx;*.xls;*.xlsx;*.xlsm;*.csv;*.txt;*.png;*.jpg;*.jpeg;*.webp)",)
        r = self._dialogo("abrir", tipos=tipos, multiple=multiple)
        if not r:
            return []
        rutas = r if isinstance(r, list) else [r]
        return [{"ruta": p, "nombre": os.path.basename(p)} for p in rutas]

    @seguro
    def abrir_archivo(self, nombre=None, origen=None):
        if not origen and not nombre:
            raise ValueError("Todavía no hay un archivo guardado.")
        ruta = origen or bd.ruta_archivo(nombre)
        if not os.path.exists(ruta):
            raise ValueError("El archivo ya no está disponible en la carpeta de datos.")
        self._abrir_ruta(ruta)
        return True

    # ------------------------------------------------------------------ vacaciones
    @seguro
    def calcular_goce(self, origen, v):
        """Recalcula días / último día / regreso según el campo que el usuario editó."""
        salida = {}
        try:
            inicio = logica.parsear_fecha(v.get("fecha_inicio", ""))
            if inicio is None:
                return salida
            if origen == "dias":
                fin = logica.fecha_fin_por_dias(inicio, logica.leer_dias(v.get("dias", "")))
            elif origen == "fecha_regreso":
                fin = logica.ultimo_dia_antes_de(v.get("fecha_regreso", ""), inicio)
            else:
                fin = logica.parsear_fecha(v.get("fecha_fin", ""))
                if fin is None:
                    return salida
            dias = logica.dias_vacaciones(inicio, fin)
        except ValueError:
            return salida
        if origen != "dias":
            salida["dias"] = logica.texto_dias(dias)
        if origen != "fecha_fin":
            salida["fecha_fin"] = logica.formatear(fin)
        if origen != "fecha_regreso":
            salida["fecha_regreso"] = logica.formatear(logica.fecha_regreso(fin))
        return salida

    @seguro
    def sugerir_periodo(self, empleado_id, fecha_inicio, fecha_solicitud, avisar=True):
        emp = bd.obtener("empleados", int(empleado_id)) if empleado_id not in (None, "") else None
        referencia = fecha_inicio or fecha_solicitud
        if not emp or not emp.get("fecha_ingreso") or not logica.parsear_fecha(referencia):
            if avisar:
                raise ValueError("Para calcularlo elige el empleado (con su fecha de ingreso "
                                 "registrada) y el primer día de goce.")
            return None
        periodo = logica.periodo_vencido(emp["fecha_ingreso"], referencia)
        if periodo is None:
            if avisar:
                raise ValueError("El empleado aún no cumple un año de trabajo.")
            return None
        return {"periodo_desde": logica.formatear(periodo[0]),
                "periodo_hasta": logica.formatear(periodo[1])}

    @seguro
    def autorizadores(self, empleado_id):
        emp = bd.obtener("empleados", int(empleado_id)) if empleado_id not in (None, "") else None
        return logica.autorizadores(emp.get("grupo")) if emp else []

    def _solicitudes_de(self, empleado_id):
        return [v for v in bd.listar("vacaciones") if v["empleado_id"] == empleado_id]

    def _decidir_vacacion(self, nombre, id_registro, extra):
        r = bd.obtener("vacaciones", id_registro)
        if r is None:
            raise ValueError("La solicitud ya no existe.")
        if r["estado"] != "En espera":
            raise ValueError(f"Esta solicitud ya está {r['estado'].lower()}.")
        if nombre == "rechazar_vacacion":
            motivo = str((extra or {}).get("motivo") or "").strip()
            if len(motivo) < 3:
                raise ValueError("Escribe el motivo del rechazo.")
            bd.guardar("vacaciones", {"estado": "Rechazada", "motivo_rechazo": motivo}, id_registro)
            return {"mensaje": "Solicitud rechazada.", "recargar": id_registro}
        emp = bd.obtener("empleados", r["empleado_id"])
        otras = [v for v in self._solicitudes_de(r["empleado_id"]) if v["id"] != id_registro]
        sl = logica.saldo_vacaciones(emp.get("fecha_ingreso"), otras, {"id": id_registro, "dias": r["dias"]},
                                     dias_periodo=configuracion.PARAMETROS["dias_vacaciones"])
        cargo = logica.texto_cargo(sl, sl["asignacion"][id_registro]) if sl else ""
        bd.guardar("vacaciones", {"estado": "Aprobada", "aprobada_fecha": date.today().isoformat(),
                                  "cargo": cargo, "motivo_rechazo": None}, id_registro)
        faltan = [x for x in ("archivo_solicitud", "archivo_constancia") if not r.get(x)]
        aviso = " Falta subir la solicitud o la constancia firmada: aparece en Pendientes de completar." if faltan else ""
        return {"mensaje": "Solicitud aprobada." + (f" Cargada a: {cargo}." if cargo else "") + aviso,
                "recargar": id_registro}

    @seguro
    def vacaciones_saldo(self, empleado_id, fecha_inicio, fecha_fin, id_actual=None):
        """Saldo del empleado y a qué periodo(s) se cargaría la solicitud que se está escribiendo."""
        emp = bd.obtener("empleados", int(empleado_id)) if empleado_id not in (None, "") else None
        if not emp:
            return None
        dp = configuracion.PARAMETROS["dias_vacaciones"]
        otras = [v for v in self._solicitudes_de(emp["id"]) if v["id"] != (int(id_actual) if id_actual else None)]
        base = logica.saldo_vacaciones(emp.get("fecha_ingreso"), otras, dias_periodo=dp)
        if base is None:
            return {"sin_ingreso": True}
        r = {"vigente": f"{logica.formatear(base['periodos'][base['vigente']]['desde'])} – "
                        f"{logica.formatear(base['periodos'][base['vigente']]['hasta'])}",
             "pendientes": logica.texto_dias(base["pendientes"]),
             "en_espera": sum(1 for v in otras if v["estado"] == "En espera"), "cargo": "", "adelanto": ""}
        a, b = logica.parsear_fecha(fecha_inicio), logica.parsear_fecha(fecha_fin)
        if a and b and b >= a and logica.dias_vacaciones(a, b) > 0:
            sl = logica.saldo_vacaciones(emp.get("fecha_ingreso"), otras, {"id": -1, "dias": logica.dias_vacaciones(a, b)},
                                         dias_periodo=dp)
            r["cargo"] = logica.texto_cargo(sl, sl["asignacion"][-1])
            if sl["adelantados"] > base["adelantados"]:
                r["adelanto"] = logica.texto_dias(sl["adelantados"] - base["adelantados"])
        return r

    @seguro
    def vacaciones_historial(self):
        dp = configuracion.PARAMETROS["dias_vacaciones"]
        todas = bd.listar("vacaciones")
        filas = []
        for e in bd.listar("empleados"):
            mias = [v for v in todas if v["empleado_id"] == e["id"]]
            sl = logica.saldo_vacaciones(e.get("fecha_ingreso"), mias, dias_periodo=dp)
            filas.append({"id": e["id"], "nombre": e["nombre_completo"], "departamento": e.get("departamento") or "",
                          "ingreso": logica.formatear(e.get("fecha_ingreso")) if e.get("fecha_ingreso") else "",
                          "vigente": (f"{logica.formatear(sl['periodos'][sl['vigente']]['desde'])} – "
                                      f"{logica.formatear(sl['periodos'][sl['vigente']]['hasta'])}") if sl else "",
                          "gozados": logica.texto_dias(sl["gozados"]) if sl else "",
                          "pendientes": logica.texto_dias(sl["pendientes"]) if sl else "",
                          "total": len(mias), "aprobadas": sum(v["estado"] == "Aprobada" for v in mias),
                          "rechazadas": sum(v["estado"] == "Rechazada" for v in mias),
                          "en_espera": sum(v["estado"] == "En espera" for v in mias)})
        return {"filas": sorted(filas, key=lambda f: f["nombre"]), "dias_periodo": dp}

    @seguro
    def vacaciones_empleado(self, empleado_id):
        e = bd.obtener("empleados", int(empleado_id))
        if e is None:
            raise ValueError("El empleado ya no existe.")
        dp = configuracion.PARAMETROS["dias_vacaciones"]
        mias = sorted(self._solicitudes_de(e["id"]), key=lambda v: v["id"], reverse=True)
        sl = logica.saldo_vacaciones(e.get("fecha_ingreso"), mias, dias_periodo=dp)
        r = {"nombre": e["nombre_completo"], "departamento": e.get("departamento") or "",
             "ingreso": logica.formatear(e.get("fecha_ingreso")) if e.get("fecha_ingreso") else "",
             "dias_periodo": dp, "sin_ingreso": sl is None,
             "solicitudes": [{"id": v["id"], "folio": v["folio"] or "", "inicio": logica.formatear(v["fecha_inicio"]),
                              "fin": logica.formatear(v["fecha_fin"]), "dias": logica.texto_dias(v["dias"]),
                              "estado": v["estado"], "cargo": v.get("cargo") or "",
                              "motivo": v.get("motivo_rechazo") or "",
                              "firmado": bool(v.get("archivo_solicitud") and v.get("archivo_constancia"))} for v in mias]}
        if sl:
            r.update(gozados=logica.texto_dias(sl["gozados"]), pendientes=logica.texto_dias(sl["pendientes"]),
                     adelantados=logica.texto_dias(sl["adelantados"]),
                     periodos=[{"numero": p["k"] + 1, "desde": logica.formatear(p["desde"]),
                                "hasta": logica.formatear(p["hasta"]), "usados": logica.texto_dias(p["usados"]),
                                "disponibles": logica.texto_dias(p["disponibles"]), "estado": p["estado"]}
                               for p in reversed(sl["periodos"])])
        return r

    # ------------------------------------------------------------------ acciones
    def _generar(self, funcion, clave, id_registro, mensaje):
        ruta = funcion(bd.obtener(MODULOS[clave]["tabla"], id_registro))
        return {"mensaje": mensaje, "documento": ruta}

    @seguro
    def accion(self, clave, nombre, id_registro=None, extra=None):
        extra = extra or {}
        tabla = MODULOS[clave]["tabla"]
        if nombre == "crear_solicitud":
            return self._generar(documentos.generar_solicitud_vacaciones, clave, id_registro,
                                 "Solicitud creada.")
        if nombre == "crear_constancia":
            return self._generar(documentos.generar_constancia_vacaciones, clave, id_registro,
                                 "Constancia creada.")
        if nombre in ("aprobar_vacacion", "rechazar_vacacion"):
            return self._decidir_vacacion(nombre, id_registro, extra)
        if nombre == "crear_carta":
            return self._generar(documentos.generar_amonestacion, clave, id_registro,
                                 "Carta de amonestación creada.")
        if nombre == "avanzar_ausencia":
            r = bd.obtener("ausencias", id_registro)
            if r["etapa"] == ausencias.ETAPAS[-1]:
                raise ValueError("Esta ausencia ya está en la última etapa.")
            nueva = ausencias.siguiente(r["etapa"])
            cambios = {"etapa": nueva}
            if nueva == ausencias.ETAPAS[-1] and not r.get("fecha_cierre"):
                cambios["fecha_cierre"] = date.today().isoformat()
            bd.guardar("ausencias", cambios, id_registro)
            return {"mensaje": f"Pasó a {nueva}.", "recargar": id_registro}
        raise ValueError(f"Acción desconocida: {nombre}")

    # ------------------------------------------------------------------ ficha de evaluación
    # ------------------------------------------------------------------ importar pruebas
    # ------------------------------------------------------------------ resumen
    @seguro
    def resumen(self):
        hoy = date.today()
        falt = bd.pendientes()
        proximos = []
        for emp in bd.listar("empleados"):
            r = logica.proximo_cumpleanos(emp["fecha_cumpleanos"], hoy) if emp.get("fecha_cumpleanos") else None
            if r and r[1] <= configuracion.PARAMETROS["dias_cumpleanos"]:
                proximos.append((r[1], r[0], emp["nombre_completo"]))
        cumples = [{"nombre": n, "dias": d,
                    "fecha": f"{f.day} de {logica.MESES[f.month - 1]}"} for d, f, n in sorted(proximos)[:5]]
        vacaciones = bd.listar("vacaciones")
        aus = bd.listar("ausencias")
        empleados = bd.listar("empleados")
        por_mes = [0] * 12
        for v in vacaciones:
            f = str(v.get("fecha_inicio") or "")
            if f.startswith(str(hoy.year)):
                por_mes[int(f[5:7]) - 1] += float(v.get("dias") or 0)
        deptos = {}
        for e in empleados:
            deptos[e.get("departamento") or "Sin departamento"] = deptos.get(
                e.get("departamento") or "Sin departamento", 0) + 1
        return {
            "pendientes": {"total": len(falt), "primeros": [
                {"tabla": p["tabla"], "id": p["id"], "referencia": p["referencia"],
                 "modulo": p["modulo"]} for p in falt[:4]]},
            "cumples": cumples, "dias_cumple": configuracion.PARAMETROS["dias_cumpleanos"],
            "tarjetas": {"empleados": len(empleados), "amonestaciones": len(bd.listar("amonestaciones")),
                         "vacaciones_anio": sum(1 for v in vacaciones
                                                if str(v.get("fecha_inicio", "")).startswith(str(hoy.year))),
                         "ausencias_abiertas": sum(1 for a in aus if a.get("etapa") != ausencias.ETAPAS[-1])},
            "graficas": {
                "ausencias": [{"etiqueta": e, "valor": sum(1 for a in aus if a.get("etapa") == e)}
                              for e in ausencias.ETAPAS],
                "vacaciones_mes": [{"etiqueta": m[:3].capitalize(), "valor": por_mes[i]}
                                   for i, m in enumerate(logica.MESES)],
                "departamentos": sorted([{"etiqueta": k, "valor": v} for k, v in deptos.items()],
                                        key=lambda x: -x["valor"])},
        }

    @seguro
    def agenda_resumen(self):
        """Lo que pasa hoy y mañana: pruebas, entrevistas, firmas, cumpleaños y actividades."""
        hoy = date.today()
        dias = {"hoy": hoy, "manana": hoy + timedelta(days=1)}
        cands = bd.listar("candidatos")
        salida = {k: {} for k in dias}
        por_etapa = (("pruebas", ("Nuevo", "En evaluación"), "fecha_prueba", "horario_prueba"),
                     ("entrevistas", ("Entrevista",), "fecha_entrevista", "hora_entrevista"),
                     ("firmas", ("Firma de documentos",), "fecha_firma", "hora_firma"))
        for clave, estados, campo_f, campo_h in por_etapa:
            for k, d in dias.items():
                lista = [{"id": c["id"], "nombre": c["nombre"], "detalle": c.get("puesto") or "",
                          "hora": c.get(campo_h) or "", "estado": c["estado"]}
                         for c in cands if c["estado"] in estados and c.get(campo_f) == d.isoformat()]
                salida[k][clave] = sorted(lista, key=lambda x: (x["hora"] or "99", x["nombre"]))
        for k, d in dias.items():
            lista = []
            for emp in bd.listar("empleados"):
                r = logica.proximo_cumpleanos(emp["fecha_cumpleanos"], hoy) if emp.get("fecha_cumpleanos") else None
                if r and r[0] == d:
                    lista.append({"id": emp["id"], "nombre": emp["nombre_completo"],
                                  "detalle": emp.get("departamento") or "", "hora": "", "estado": ""})
            salida[k]["cumpleanos"] = sorted(lista, key=lambda x: x["nombre"])
            acts = []
            for p in bd.listar("programacion"):
                ini = p.get("fecha_inicio") or ""
                fin = p.get("fecha_fin") or ini
                if ini and ini <= d.isoformat() <= fin and p.get("estado") != "Completada":
                    acts.append({"id": p["id"], "nombre": p["actividad"],
                                 "detalle": p.get("responsable") or "", "hora": "", "estado": p.get("estado") or ""})
            salida[k]["actividades"] = acts
        return salida

    # ------------------------------------------------------------------ pendientes
    @seguro
    def pendientes(self):
        return [{"tabla": p["tabla"], "modulo": p["modulo"], "id": p["id"],
                 "referencia": p["referencia"], "falta": p["falta"],
                 "fecha": logica.formatear(p["fecha"]) if p["fecha"] else ""} for p in bd.pendientes()]

    # ------------------------------------------------------------------ informes
    def _informe(self, tabla, persona, desde, hasta):
        d, h = logica.a_iso(desde) if desde else None, logica.a_iso(hasta) if hasta else None
        if (desde and not d) or (hasta and not h):
            raise ValueError("Fecha no válida. Usa dd/mm/aaaa.")
        if d and h and d > h:
            raise ValueError("La fecha «desde» es posterior a «hasta».")
        titulo, cols, filas = informes.construir(tabla, persona, d, h)
        nombre = next((n for i, n in bd.empleados_basico() if i == persona), None)
        return titulo, cols, filas, informes.subtitulo(nombre, d, h, len(filas)), nombre

    @seguro
    def informe(self, tabla, persona=None, desde="", hasta=""):
        titulo, cols, filas, sub, _ = self._informe(tabla, persona, desde, hasta)
        return {"titulo": titulo, "columnas": cols, "filas": filas, "subtitulo": sub}

    def _nombre_informe(self, titulo, persona, ext):
        base = f"{titulo}_{persona or 'todos'}_{date.today():%Y-%m-%d}".replace(" ", "_")
        return base + ext

    @seguro
    def informe_excel(self, tabla, persona=None, desde="", hasta=""):
        titulo, cols, filas, sub, nombre = self._informe(tabla, persona, desde, hasta)
        ruta = self._dialogo("guardar", nombre=self._nombre_informe(titulo, nombre, ".xlsx"),
                             tipos=("Excel (*.xlsx)",))
        if not ruta:
            return None
        informes.exportar_xlsx(ruta, titulo, cols, filas)
        return {"mensaje": "Informe exportado a Excel.", "ruta": ruta}

    @seguro
    def informe_imagen(self, tabla, persona=None, desde="", hasta="", modo="copiar"):
        titulo, cols, filas, sub, nombre = self._informe(tabla, persona, desde, hasta)
        img = informes.imagen_tabla(titulo, sub, cols, filas)
        if modo == "copiar":
            try:
                informes.copiar_imagen(img)
                return {"mensaje": f"Imagen copiada ({len(filas)} registros). Pégala con Ctrl+V."}
            except OSError as e:
                ruta = os.path.join(tempfile.gettempdir(), self._nombre_informe(titulo, nombre, ".png"))
                img.save(ruta)
                return {"mensaje": f"No se pudo copiar ({e}). Se guardó en: {ruta}", "ruta": ruta}
        ruta = self._dialogo("guardar", nombre=self._nombre_informe(titulo, nombre, ".png"),
                             tipos=("Imagen PNG (*.png)",))
        if not ruta:
            return None
        img.save(ruta)
        return {"mensaje": "Imagen guardada.", "ruta": ruta}

    # ------------------------------------------------------------------ documentos
    @seguro
    def documentos_listar(self):
        from datetime import datetime
        return [{"ruta": r, "nombre": os.path.basename(r),
                 "fecha": datetime.fromtimestamp(t).strftime("%d/%m/%Y %H:%M")}
                for r, t in documentos.listar_documentos()]

    @seguro
    def documento_leer(self, ruta):
        return documentos.leer_para_editar(ruta)

    @seguro
    def documento_guardar(self, ruta, textos):
        documentos.guardar_edicion(ruta, textos)
        return {"mensaje": "Documento guardado."}

    @seguro
    def documento_abrir(self, ruta):
        self._abrir_ruta(ruta)
        return True

    # ------------------------------------------------------------------ contratos
    @seguro
    def contratos_info(self):
        return {"contratos": [{"clave": k, "titulo": v["titulo"], "campos": v["campos"]}
                              for k, v in contratos.CONTRATOS.items()],
                "laborales": [{"departamento": d, "listo": False} for d in configuracion.DEPARTAMENTOS],
                "faltan": contratos.faltan_datos_representante(),
                "empleados": [{"id": e["id"], "nombre": e["nombre_completo"], "puesto": e.get("puesto") or "",
                               "dpi": e.get("dpi") or "",
                               "departamento": e.get("departamento") or ""} for e in bd.listar("empleados")],
                "hoy": date.today().isoformat()}

    @seguro
    def contrato_generar(self, clave, datos):
        ruta = contratos.generar(clave, datos or {})
        return {"mensaje": "Contrato creado.", "documento": ruta}

    # ------------------------------------------------------------------ memorándums generales
    def _memo_fila(self, f):
        d = json.loads(f["datos"] or "{}")
        return {"id": f["id"], "titulo": f["titulo"], "fecha": f["fecha"],
                "firmados": len(bd.adjuntos_de("memorandums", f["id"])), "firmas": len(d.get("firmas") or [])}

    @seguro
    def memorandum_info(self):
        guardado = bd.leer_config("memorandum_ultimo", "")
        base = copy.deepcopy(memorandum.DEFECTO)
        try:
            base.update({k: v for k, v in json.loads(guardado).items() if k in ("para", "de", "compromiso", "firmas")})
        except ValueError:
            pass
        base["fecha"] = base["fecha_capacitacion"] = date.today().isoformat()
        return {"lista": [self._memo_fila(f) for f in bd.listar("memorandums")], "defecto": base,
                "hoy": date.today().isoformat(), "max_firmas": memorandum.MAX_FIRMAS}

    @seguro
    def memorandum_obtener(self, id_registro):
        f = bd.obtener("memorandums", id_registro)
        if f is None:
            raise ValueError("El memorándum ya no existe.")
        return {"id": f["id"], "datos": json.loads(f["datos"]), "adjuntos": self._adjuntos_de("memorandums", f["id"])}

    @seguro
    def memorandum_guardar(self, id_registro, datos, adjuntos=None):
        d = dict(datos or {})
        for k in ("fecha", "fecha_capacitacion"):
            if str(d.get(k) or "").strip():
                try:
                    d[k] = logica.parsear_fecha(d[k]).isoformat()
                except (ValueError, AttributeError):
                    raise ValueError("Hay una fecha que no es válida (usa día/mes/año).") from None
        d = memorandum.validar(d)
        adjuntos = adjuntos or []
        copiadas = []
        try:
            _copiar_adjuntos(True, adjuntos, copiadas)
            nuevo = bd.guardar("memorandums", {"titulo": d["titulo"], "fecha": d["fecha"],
                                               "datos": json.dumps(d, ensure_ascii=False)}, id_registro)
            actuales = {a["id"] for a in adjuntos if a.get("id")}
            for previo in bd.adjuntos_de("memorandums", nuevo):
                if previo["id"] not in actuales:
                    bd.quitar_adjunto(previo["id"])
            for a in adjuntos:
                if not a.get("id"):
                    bd.agregar_adjunto("memorandums", nuevo, a["archivo"], "Memo firmado")
        except BaseException:
            _deshacer_copias(copiadas)
            raise
        bd.guardar_config("memorandum_ultimo", json.dumps(
            {k: d[k] for k in ("para", "de", "compromiso", "firmas")}, ensure_ascii=False))
        r = self.memorandum_obtener(nuevo)["datos"]
        r["lista"] = [self._memo_fila(f) for f in bd.listar("memorandums")]
        return r

    @seguro
    def memorandum_eliminar(self, id_registro):
        bd.eliminar("memorandums", id_registro)
        return [self._memo_fila(f) for f in bd.listar("memorandums")]

    @seguro
    def memorandum_documento(self, datos):
        d = dict(datos or {})
        for k in ("fecha", "fecha_capacitacion"):
            if str(d.get(k) or "").strip():
                d[k] = logica.parsear_fecha(d[k]).isoformat()
        ruta = memorandum.generar(d)
        self._abrir_ruta(ruta)
        return {"mensaje": "Memorándum creado y abierto en Word.", "documento": ruta}

    # ------------------------------------------------------------------ requisiciones de compra
    @staticmethod
    def _req_fila(f):
        d = json.loads(f["datos"] or "{}")
        return {"id": f["id"], "titulo": f["titulo"], "fecha": f["fecha"], "productos": len(d.get("productos") or []),
                "prioridad": d.get("prioridad") or "Normal", "firmados": len(bd.adjuntos_de("requisiciones", f["id"]))}

    def _req_lista(self):
        return [self._req_fila(f) for f in bd.listar("requisiciones")]

    @staticmethod
    def _req_fechas(datos):
        d = dict(datos or {})
        if str(d.get("fecha") or "").strip():
            try:
                d["fecha"] = logica.parsear_fecha(d["fecha"]).isoformat()
            except (ValueError, AttributeError):
                raise ValueError("La fecha no es válida (usa día/mes/año).") from None
        return d

    @seguro
    def requisicion_info(self):
        base = copy.deepcopy(requisicion.DEFECTO)
        try:
            base.update({k: v for k, v in json.loads(bd.leer_config("requisicion_ultimo", "")).items()
                         if k in ("para", "de", "departamento", "firmas")})
        except ValueError:
            pass
        base["fecha"] = date.today().isoformat()
        return {"lista": self._req_lista(), "defecto": base, "hoy": date.today().isoformat(),
                "max_firmas": requisicion.MAX_FIRMAS, "max_productos": requisicion.MAX_PRODUCTOS,
                "prioridades": list(requisicion.PRIORIDADES)}

    @seguro
    def requisicion_obtener(self, id_registro):
        f = bd.obtener("requisiciones", id_registro)
        if f is None:
            raise ValueError("La requisición ya no existe.")
        return {"id": f["id"], "datos": json.loads(f["datos"]), "adjuntos": self._adjuntos_de("requisiciones", f["id"])}

    @seguro
    def requisicion_guardar(self, id_registro, datos, adjuntos=None):
        d = requisicion.validar(self._req_fechas(datos))
        adjuntos = adjuntos or []
        copiadas = []
        try:
            _copiar_adjuntos(True, adjuntos, copiadas)
            nuevo = bd.guardar("requisiciones", {"titulo": d["asunto"], "fecha": d["fecha"],
                                                 "datos": json.dumps(d, ensure_ascii=False)}, id_registro)
            actuales = {a["id"] for a in adjuntos if a.get("id")}
            for previo in bd.adjuntos_de("requisiciones", nuevo):
                if previo["id"] not in actuales:
                    bd.quitar_adjunto(previo["id"])
            for a in adjuntos:
                if not a.get("id"):
                    bd.agregar_adjunto("requisiciones", nuevo, a["archivo"], "Requisición firmada")
        except BaseException:
            _deshacer_copias(copiadas)
            raise
        bd.guardar_config("requisicion_ultimo", json.dumps(
            {k: d[k] for k in ("para", "de", "departamento", "firmas")}, ensure_ascii=False))
        r = self.requisicion_obtener(nuevo)["datos"]
        r["id"] = nuevo
        r["lista"] = self._req_lista()
        return r

    @seguro
    def requisicion_eliminar(self, id_registro):
        bd.eliminar("requisiciones", id_registro)
        return self._req_lista()

    @seguro
    def requisicion_documento(self, datos):
        ruta = requisicion.generar(self._req_fechas(datos))
        self._abrir_ruta(ruta)
        return {"mensaje": "Requisición creada y abierta en Word.", "documento": ruta}

    # ------------------------------------------------------------------ configuración
    @seguro
    def config_obtener(self):
        return configuracion._estado()

    @seguro
    def config_guardar(self, estado, renombres=None):
        for r in renombres or []:
            funcion = RENOMBRES.get(r["lista"])
            if funcion and r["viejo"] != r["nuevo"]:
                funcion(r["viejo"], r["nuevo"])
        for clave in ("plazas", "puestos", "tipos_ausencia", "etapas_ausencia", "departamentos",
                      "temas_memo", "categorias_adjunto"):
            if clave in estado and not [x for x in estado[clave] if str(x).strip()]:
                raise ValueError("Las listas no pueden quedar vacías.")
        try:
            dias = int(estado.get("dias_cumpleanos"))
        except (TypeError, ValueError):
            raise ValueError("Los días de aviso deben ser un número entre 1 y 365.")
        if not 1 <= dias <= 365:
            raise ValueError("Los días de aviso deben ser un número entre 1 y 365.")
        estado["dias_cumpleanos"] = dias
        if "dias_vacaciones" in estado:
            try:
                dv = int(estado["dias_vacaciones"])
            except (TypeError, ValueError):
                dv = 0
            if not 1 <= dv <= 60:
                raise ValueError("Los días de vacaciones por periodo deben ser un número entre 1 y 60.")
            estado["dias_vacaciones"] = dv
        if "avisos_cumpleanos" in estado:
            estado["avisos_cumpleanos"] = _leer_dias_aviso(estado["avisos_cumpleanos"])
        if "contrato" in estado:
            datos_c = estado["contrato"]
            if not isinstance(datos_c, dict):
                raise ValueError("Los datos para contratos no son válidos.")
            datos_c = {k: str(datos_c.get(k, "")).strip() for k in contratos.CONTRATO}
            if datos_c["rep_dpi"] and len(re.sub(r"\D", "", datos_c["rep_dpi"])) != 13:
                raise ValueError("El DPI del representante legal debe tener 13 dígitos.")
            estado["contrato"] = datos_c
        for c in ("empresa", "area", "ciudad", "escala"):
            if not str(estado.get(c, "")).strip():
                raise ValueError("Completa la empresa, el área, la ciudad y la escala.")
        for s in estado.get("secciones", []):
            for crit in s["criterios"]:
                try:
                    if float(crit[1]) <= 0:
                        raise ValueError
                except (TypeError, ValueError):
                    raise ValueError(f"El máximo de «{crit[0]}» debe ser un número mayor que 0.")
        for clave in ("sel_fuentes", "sel_puestos", "sel_responsables"):
            if clave in estado and not [x for x in estado[clave] if str(x).strip()]:
                raise ValueError("Las listas no pueden quedar vacías.")
        if "umbral_a" in estado:
            try:
                ua, ub = float(estado["umbral_a"]), float(estado["umbral_b"])
            except (TypeError, ValueError):
                raise ValueError("Los umbrales deben ser números.")
            if not 0 < ub < ua <= 1:
                raise ValueError("Los umbrales deben cumplir: 0 < B < A ≤ 100 %.")
        for clave, nombre, minimo in (("reagendas_pruebas", "Las reagendas de pruebas", 0),
                                      ("reagendas_entrevistas", "Las reagendas de entrevistas", 0),
                                      ("pruebas_por_hora", "Las pruebas por hora", 1),
                                      ("entrevistas_por_dia", "Las entrevistas por día", 1)):
            if clave in estado:
                try:
                    n = int(estado[clave])
                except (TypeError, ValueError):
                    raise ValueError(f"{nombre} deben ser un número entero.")
                if not minimo <= n <= 100:
                    raise ValueError(f"{nombre} deben estar entre {minimo} y 100.")
                estado[clave] = n
        if "hora_desde" in estado:
            try:
                desde, hasta = int(estado["hora_desde"]), int(estado["hora_hasta"])
            except (TypeError, ValueError):
                raise ValueError("Las horas del día deben ser números enteros (0 a 24).")
            if not 0 <= desde < hasta <= 24:
                raise ValueError("La hora de inicio debe ser menor que la de fin.")
            estado["hora_desde"], estado["hora_hasta"] = desde, hasta
        if "comparables" in estado and not estado["comparables"]:
            raise ValueError("Elige al menos una prueba para el promedio comparable.")
        configuracion.aplicar(estado)
        configuracion.guardar()
        return configuracion._estado()

    @seguro
    def config_restablecer(self):
        configuracion.restablecer()
        return configuracion._estado()

    # ------------------------------------------------------------------ respaldos
    def _fila_respaldo(self, r):
        return {"ruta": r["ruta"], "nombre": r["nombre"], "tipo": r["tipo"],
                "fecha": r["fecha"].strftime("%d/%m/%Y %H:%M"), "tamano": r["tamano"]}

    @seguro
    def respaldos_estado(self):
        e = respaldos.verificar()
        return {"ok": e["ok"], "error": e["error"], "tablas": e["tablas"], "adjuntos": e["adjuntos"],
                "tamano": e["tamano"], "tamano_adjuntos": e["tamano_adjuntos"],
                "carpeta": bd.CARPETA_DATOS, "externa": bd.leer_config(respaldos.CLAVE_EXTERNA, ""),
                "lista": [self._fila_respaldo(r) for r in respaldos.listar_respaldos()]}

    @seguro
    def respaldo_crear(self):
        info = respaldos.crear_respaldo(os.path.join(
            respaldos.carpeta_respaldos(), respaldos.nombre_nuevo(respaldos.PREFIJO_MANUAL)))
        externo = respaldos.copiar_externo(info["ruta"])
        extra = " y en la otra carpeta" if externo else (
            " (falló la copia en la otra carpeta)" if externo is False else "")
        return {"mensaje": f"Respaldo creado{extra}.", "ok": info["ok"]}

    @seguro
    def respaldo_externa(self, quitar=False):
        if quitar:
            bd.guardar_config(respaldos.CLAVE_EXTERNA, "")
            return {"mensaje": "Se dejó de copiar a otra carpeta."}
        carpeta = self._dialogo("carpeta")
        if not carpeta:
            return None
        bd.guardar_config(respaldos.CLAVE_EXTERNA, carpeta)
        return {"mensaje": "Cada respaldo también se copiará a esa carpeta."}

    @seguro
    def respaldo_excel(self):
        ruta = self._dialogo("guardar", nombre=f"RRHH_todos_los_datos_{date.today():%Y-%m-%d}.xlsx",
                             tipos=("Excel (*.xlsx)",))
        if not ruta:
            return None
        respaldos.exportar_todo_xlsx(ruta)
        return {"mensaje": "Datos exportados a Excel."}

    @seguro
    def respaldo_guardar_como(self, ruta):
        import shutil
        destino = self._dialogo("guardar", nombre=os.path.basename(ruta), tipos=("Respaldo (*.zip)",))
        if not destino:
            return None
        shutil.copy2(ruta, destino)
        return {"mensaje": "Copia guardada."}

    @seguro
    def respaldo_elegir_archivo(self):
        return self._dialogo("abrir", tipos=("Respaldo (*.zip)",))

    @seguro
    def respaldo_restaurar(self, ruta):
        m = respaldos.restaurar(ruta)
        return {"mensaje": f"Respaldo del {str(m.get('creado', ''))[:10]} restaurado."}

    @seguro
    def respaldo_restaurar_ultimo(self):
        copias = [r for r in respaldos.listar_respaldos() if r["tipo"] != "Antes de restaurar"]
        if not copias:
            raise ValueError("No hay copias para restaurar.")
        m = respaldos.restaurar(copias[0]["ruta"])
        return {"mensaje": f"Respaldo del {str(m.get('creado', ''))[:10]} restaurado."}

    @seguro
    def abrir_carpeta_respaldos(self):
        os.makedirs(respaldos.carpeta_respaldos(), exist_ok=True)
        self._abrir_ruta(respaldos.carpeta_respaldos())
        return True

    # ------------------------------------------------------------------ actualizaciones
    @seguro
    def buscar_actualizacion(self, manual=False):
        """None si no hay nada nuevo. Solo el programa instalado se actualiza."""
        import actualizador
        if not actualizador.puede_actualizarse():
            return None
        actualizador.limpiar_descargas()
        try:
            info = actualizador.consultar_ultima_version()
        except (OSError, ValueError, AttributeError, http.client.HTTPException) as e:
            if manual:
                raise ValueError(f"No se pudo consultar GitHub: {e}")
            return None
        if not info or not actualizador.es_mas_nueva(info["version"], version.VERSION):
            return None
        self._actualizacion = info
        return {"version": info["version"], "actual": version.VERSION}

    @seguro
    def descargar_actualizacion(self):
        with self._candado:
            if self._actualizacion is None:
                return {"estado": "error", "mensaje": "No hay una actualización pendiente."}
            if self._descarga is None:
                self._descarga = DescargaEnCurso(self._actualizacion)
            return self._descarga.estado()

    @seguro
    def estado_descarga(self):
        with self._candado:
            if self._descarga is None:
                return {"estado": "error", "mensaje": "La descarga no ha empezado."}
            estado = self._descarga.estado()
            if estado["estado"] == "error":
                self._descarga = None  # se puede volver a intentar
            return estado

    @seguro
    def instalar_actualizacion(self):
        import actualizador
        with self._candado:
            descarga = self._descarga
        if descarga is None or descarga.resultado is None or descarga.resultado[0] != "listo":
            return {"ok": False, "mensaje": "La actualización todavía no se ha descargado."}
        try:
            actualizador.lanzar_instalador(descarga.resultado[1], descarga.info["sha256"])
        except (OSError, ValueError) as error:
            return {"ok": False, "mensaje": f"No se pudo instalar la actualización.\n{error}"}
        if self._ventana is not None:
            threading.Timer(0.2, self._ventana.destroy).start()
        # El instalador necesita el .exe libre: si algo mantiene vivo el proceso, se termina a la fuerza.
        cierre = threading.Timer(2.0, lambda: os._exit(0))
        cierre.daemon = True
        cierre.start()
        return {"ok": True}

    @seguro
    def registrar_error_pagina(self, texto):
        registrar_error(f"Error en la página:\n{str(texto)[:4000]}")
        return True

    # ------------------------------------------------------------------ cumpleaños del personal
    @staticmethod
    def _cumpleanos(hoy):
        """Todo el personal con su próximo cumpleaños; `aviso` marca a quien toca avisar hoy (o ya cumple)."""
        avisos = configuracion.PARAMETROS["avisos_cumpleanos"]
        personas, sin_fecha = [], []
        for e in bd.listar("empleados"):
            info = logica.cumple_info(e.get("fecha_cumpleanos"), hoy) if e.get("fecha_cumpleanos") else None
            if info is None:
                sin_fecha.append({"id": e["id"], "nombre": e["nombre_completo"], "puesto": e.get("puesto") or "",
                                  "departamento": e.get("departamento") or ""})
                continue
            p, d = info["proximo"], info["dias"]
            personas.append({"id": e["id"], "nombre": e["nombre_completo"], "puesto": e.get("puesto") or "",
                             "departamento": e.get("departamento") or "", "dia": p.day, "mes": p.month,
                             "fecha": f"{p.day} de {logica.MESES[p.month - 1]}", "proximo": p.isoformat(),
                             "dias": d, "cuando": _cuando(d), "anios": info["anios"],
                             "aviso": d == 0 or d in avisos})
        personas.sort(key=lambda x: (x["dias"], x["nombre"].lower()))
        return personas, sin_fecha

    @seguro
    def cumpleanos_listar(self):
        hoy = date.today()
        personas, sin_fecha = self._cumpleanos(hoy)
        return {"hoy": hoy.isoformat(), "personas": personas, "sin_fecha": sin_fecha,
                "avisos": configuracion.PARAMETROS["avisos_cumpleanos"],
                "meses": [m.capitalize() for m in logica.MESES],
                "kpi": {"hoy": sum(1 for p in personas if p["dias"] == 0),
                        "semana": sum(1 for p in personas if p["dias"] <= 7),
                        "mes": sum(1 for p in personas if p["proximo"][:7] == hoy.isoformat()[:7]),
                        "sin_fecha": len(sin_fecha), "total": len(personas)}}

    @seguro
    def tarjeta_guardar(self, datos_base64, nombre="tarjeta.png"):
        """Guarda la tarjeta de cumpleaños como PNG (respaldo cuando el portapapeles no está disponible)."""
        ruta = self._dialogo("guardar", nombre=nombre, tipos=("Imagen PNG (*.png)",))
        if not ruta:
            return {"ruta": ""}
        if not ruta.lower().endswith(".png"):
            ruta += ".png"
        try:
            with open(ruta, "wb") as f:
                f.write(base64.b64decode(datos_base64))
        except (OSError, ValueError) as e:
            raise ValueError(f"No se pudo guardar la imagen: {e}") from None
        return {"ruta": ruta}

    @seguro
    def cumpleanos_avisos(self, marcar=False):
        """Avisos de hoy (3, 2 y 1 día antes, y el propio día). `mostrar` es verdadero la primera vez en el día."""
        hoy = date.today().isoformat()
        avisos = [p for p in self._cumpleanos(date.today())[0] if p["aviso"]]
        mostrar = bool(avisos) and bd.leer_config("cumple_aviso_fecha", "") != hoy
        if marcar and mostrar:
            bd.guardar_config("cumple_aviso_fecha", hoy)
        return {"avisos": avisos, "mostrar": mostrar}

    @seguro
    def insignias(self):
        hoy = date.today()
        return {"pendientes": len(bd.pendientes()),
                "cumpleanos": sum(1 for p in self._cumpleanos(hoy)[0] if p["aviso"])}

    @seguro
    def modo(self, nuevo=None):
        if nuevo in ("claro", "oscuro"):
            bd.guardar_config("modo", nuevo)
        return bd.leer_config("modo", "claro")

    # ------------------------------------------------------------------ reclutamiento
    @staticmethod
    def _umbrales():
        return sel.UMBRALES["a"], sel.UMBRALES["b"]

    def _matriz_filas(self):
        ua, ub = self._umbrales()
        cands = bd.listar("candidatos")
        return cands, sel.matriz(cands, ua, ub)

    @seguro
    def sel_config(self):
        ua, ub = self._umbrales()
        return {"estados": sel.ESTADOS, "activos": sel.ACTIVOS, "cerrados": sel.CERRADOS,
                "asistencias": sel.ASISTENCIAS, "rondas": sel.RONDAS, "fuentes": sel.FUENTES,
                "puestos": sel.PUESTOS, "pruebas": [[k, n] for k, n in sel.PRUEBAS],
                "grupos": sel.GRUPOS, "fases": sel.FASES, "estados_act": sel.ESTADOS_ACT,
                "responsables": sel.RESPONSABLES, "umbral_a": ua, "umbral_b": ub,
                "capacidad": sel.CAPACIDAD, "escala": ev.ESCALA, "reagendas": sel.REAGENDAS,
                "secciones": [{"nombre": s["nombre"], "global": s["global"],
                               "criterios": [[c, m] for c, m in s["criterios"]]}
                              for s in ev.SECCIONES]}

    @staticmethod
    def _avisos_duplicado(cands):
        """{id: [textos]}: «Posible duplicado» guardado al cargar el libro y el que se detecta
        ahora entre dos candidatos que comparten teléfono, correo o nombre."""
        res = {}
        for h in bd._consultar("SELECT candidato_id, detalle FROM historial WHERE tipo = 'duplicado'"):
            res.setdefault(h["candidato_id"], []).append(h["detalle"])
        for i, a in enumerate(cands):
            for b in cands[i + 1:]:
                m = sel.motivos_coincidencia(a, b)
                if m:
                    res.setdefault(a["id"], []).append(sel.texto_duplicado(b["nombre"], m))
                    res.setdefault(b["id"], []).append(sel.texto_duplicado(a["nombre"], m))
        return res

    @seguro
    def candidatos(self, buscar="", estado="", grupo=""):
        cands, filas = self._matriz_filas()
        por_id = {c["id"]: c for c in cands}
        buscar = (buscar or "").strip().lower()
        hoy = date.today().isoformat()
        cuentas = bd.contar_reagendas()
        avisos_dup = self._avisos_duplicado(cands)
        salida = []
        for f in filas:
            c = por_id[f["id"]]
            if estado == "__activos" and c["estado"] not in sel.ACTIVOS:
                continue
            if estado and estado != "__activos" and c["estado"] != estado:
                continue
            if grupo and f["grupo"] != grupo:
                continue
            if buscar and buscar not in " ".join(str(c.get(k) or "") for k in (
                    "nombre", "telefono", "correo", "puesto", "observaciones", "fuente")).lower():
                continue
            salida.append({
                "id": c["id"], "nombre": c["nombre"], "puesto": c.get("puesto") or "",
                "telefono": c.get("telefono") or "", "correo": c.get("correo") or "",
                "fuente": c.get("fuente") or "", "ronda": c.get("ronda") or "",
                "estado": c["estado"], "asistencia": c.get("asistencia") or "",
                "fecha_aplicacion": c.get("fecha_aplicacion") or "",
                "fecha_prueba": c.get("fecha_prueba") or "",
                "horario_prueba": c.get("horario_prueba") or "",
                "fecha_entrevista": c.get("fecha_entrevista") or "",
                "hora_entrevista": c.get("hora_entrevista") or "",
                "fecha_firma": c.get("fecha_firma") or "", "hora_firma": c.get("hora_firma") or "",
                "observaciones": c.get("observaciones") or "",
                "pendientes": c.get("pendientes") or "", "motivo": c.get("motivo") or "",
                "grupo": f["grupo"], "comparable": f["comparable"], "ranking": f["ranking"],
                "hechas": f["hechas"], "resultados": f["resultados"], "falta": f["falta"],
                "sugerencia": f["sugerencia"], "recomendacion": f["recomendacion"],
                "entrevista_hoy": c.get("fecha_entrevista") == hoy,
                "reagendas": sel.resumen_reagendas(*cuentas.get(c["id"], (0, 0))),
                "duplicado": avisos_dup.get(c["id"], [])})
        cuenta = {e: sum(1 for c in cands if c["estado"] == e) for e in sel.ESTADOS}
        return {"filas": salida, "total": len(salida), "por_estado": cuenta,
                "todos": len(cands)}

    @seguro
    def candidato_obtener(self, id_registro=None):
        if id_registro is None:
            return {"id": None, "valores": {
                "nombre": "", "puesto": sel.PUESTOS[0], "fecha_aplicacion": date.today().isoformat(),
                "telefono": "", "asistencia": sel.ASISTENCIAS[0], "correo": "", "fuente": sel.FUENTES[0],
                "ronda": sel.RONDAS[0], "estado": "Nuevo", "fecha_prueba": "", "horario_prueba": "",
                "fecha_entrevista": "", "hora_entrevista": "", "fecha_firma": "", "hora_firma": "",
                "observaciones": "", "pendientes": "", "motivo": ""}}
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        hist = bd.historial_de(id_registro)
        n_p = sum(1 for h in hist if h["tipo"] == "prueba")
        n_e = sum(1 for h in hist if h["tipo"] == "entrevista")
        return {"id": id_registro,
                "valores": {k: ("" if c.get(k) is None else c[k]) for k in bd.COLUMNAS["candidatos"]
                            if k not in ("evaluacion", "recomendacion", "lectura")},
                "reagendas": sel.resumen_reagendas(n_p, n_e),
                "historial": [{k: h[k] for k in ("tipo", "fecha", "hora", "detalle")} for h in hist]}

    def _avisos_candidato(self, d, id_actual):
        avisos = []
        otros = [c for c in bd.listar("candidatos") if c["id"] != id_actual]
        k = sel.clave_candidato(d["nombre"], d.get("telefono"), d.get("correo"))
        for c in otros:
            if sel.clave_candidato(c["nombre"], c["telefono"], c["correo"]) == k:
                m = sel.motivos_coincidencia(d, c) or ["sus datos"]
                avisos.append(sel.texto_duplicado(c["nombre"], m).replace("Posible duplicado de", "Posible duplicado: ya existe"))
                break
        if d.get("fecha_entrevista"):
            n, cap = sel.cupo_entrevistas(otros, d["fecha_entrevista"])
            if d["estado"] in sel.ACTIVOS and n >= cap:
                avisos.append(f"Ese día ya hay {n} entrevistas (capacidad {cap}).")
        if d.get("fecha_prueba") and d.get("horario_prueba"):
            n, cap = sel.cupo_pruebas(otros, d["fecha_prueba"], d["horario_prueba"])
            if d["estado"] in sel.ACTIVOS and n >= cap:
                avisos.append(f"A esa hora ya hay {n} pruebas (capacidad {cap}).")
        return avisos

    @seguro
    def candidato_guardar(self, id_actual, valores, confirmar_duplicado=False, reagenda=None):
        d = {}
        d["nombre"] = sel.nombre_normal(valores.get("nombre"))
        if not d["nombre"]:
            raise ValueError("Escribe el nombre del candidato.")
        d["puesto"] = sel.limpiar(valores.get("puesto")) or "Otro"
        d["fuente"] = sel.limpiar(valores.get("fuente")) or "Otro"
        d["telefono"] = sel.telefono_normal(valores.get("telefono"))
        d["correo"] = sel.correo_normal(valores.get("correo"))
        if d["correo"] and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", d["correo"]):
            raise ValueError("El correo no parece válido.")
        d["asistencia"] = sel.asistencia_normal(valores.get("asistencia"))
        d["ronda"] = valores.get("ronda") if valores.get("ronda") in sel.RONDAS else sel.RONDAS[0]
        d["estado"] = sel.estado_normal(valores.get("estado")) or "Nuevo"
        for k in ("fecha_aplicacion", "fecha_prueba", "fecha_entrevista", "fecha_firma"):
            crudo = valores.get(k)
            d[k] = sel.fecha_normal(crudo) if crudo else None
            if crudo and not d[k]:
                raise ValueError("Revisa la fecha: usa día/mes/año.")
        for k in ("horario_prueba", "hora_entrevista", "hora_firma"):
            crudo = valores.get(k)
            d[k] = sel.hora_normal(crudo) if crudo else ""
            if crudo and not d[k]:
                raise ValueError("Revisa la hora (por ejemplo 15:00).")
        d["observaciones"] = (valores.get("observaciones") or "").strip()
        d["pendientes"] = (valores.get("pendientes") or "").strip()
        d["motivo"] = (valores.get("motivo") or "").strip() if d["estado"] in sel.CERRADOS else ""
        avisos = self._avisos_candidato(d, id_actual)
        duplicado = [a for a in avisos if a.startswith("Posible duplicado")]
        if duplicado and not confirmar_duplicado:
            return {"confirmar": duplicado[0], "avisos": avisos}
        antes = bd.obtener("candidatos", id_actual) if id_actual else None
        cambios = sel.cambios_de_agenda(antes, {**antes, **d}) if antes else []
        if cambios and reagenda not in ("registrar", "corregir"):
            hechas = dict(zip(("prueba", "entrevista"), bd.contar_reagendas().get(id_actual, (0, 0))))
            info = []
            for tipo, a, b in cambios:
                maximo = sel.REAGENDAS["pruebas" if tipo == "prueba" else "entrevistas"]
                total = hechas[tipo] + 1
                info.append({"tipo": tipo, "anterior": sel.formato_agenda(a),
                             "nueva": sel.formato_agenda(b), "hechas": hechas[tipo],
                             "total": total, "maximo": maximo, "excede": total > maximo,
                             "nivel": sel.nivel_reagenda(total, maximo)})
            return {"confirmar_reagenda": info, "avisos": avisos}
        nuevo = bd.guardar("candidatos", d, id_actual)
        if reagenda == "registrar":
            for tipo, a, b in cambios:
                bd.agregar_historial(
                    nuevo, tipo, a[0], a[1],
                    f"{'Prueba' if tipo == 'prueba' else 'Entrevista'} agendada para "
                    f"{sel.formato_agenda(a)}; se reagendó para {sel.formato_agenda(b)}")
        return {"id": nuevo, "avisos": [a for a in avisos if a not in duplicado],
                "reagendado": [t for t, _, _ in cambios] if reagenda == "registrar" else []}

    # --- documentos del candidato (CV, pruebas, recibos, fotos…)
    @seguro
    def candidato_docs(self, id_registro):
        return {"docs": self._adjuntos_de("candidatos", id_registro), "categorias": list(bd.CATEGORIAS_ADJUNTO)}

    @seguro
    def candidato_docs_agregar(self, id_registro, rutas, categoria="Otro"):
        if bd.obtener("candidatos", id_registro) is None:
            raise ValueError("El candidato ya no existe.")
        copiadas = []
        try:
            for ruta in rutas:
                nombre = bd.copiar_archivo(ruta)
                copiadas.append(nombre)
                bd.agregar_adjunto("candidatos", id_registro, nombre, categoria or "Otro")
        except BaseException:
            _deshacer_copias(copiadas)
            raise
        return self.candidato_docs(id_registro)["datos"]

    @seguro
    def candidato_doc_categoria(self, id_adjunto, categoria):
        bd._ejecutar("UPDATE adjuntos SET categoria = ? WHERE id = ? AND tabla = 'candidatos'", (categoria, id_adjunto))
        return True

    @seguro
    def candidato_doc_quitar(self, id_adjunto):
        for x in bd._consultar("SELECT archivo FROM adjuntos WHERE id = ? AND tabla = 'candidatos'", (id_adjunto,)):
            bd.quitar_adjunto(id_adjunto)
            bd.quitar_copia(x["archivo"])
        return True

    @seguro
    def candidato_eliminar(self, id_registro):
        bd.eliminar("candidatos", id_registro)
        return True

    @seguro
    def candidato_estado(self, id_registro, estado, motivo="", fecha="", hora=""):
        """Mueve al candidato de etapa. Para pasar a Entrevista o a Firma de documentos (viniendo de
        Nuevo o En evaluación) ya debe tener una nota, y esas dos etapas piden fecha y hora."""
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        estado = sel.estado_normal(estado)
        if not estado:
            raise ValueError("Estado no válido.")
        datos = {"estado": estado, "motivo": (motivo or "").strip() if estado in sel.CERRADOS else ""}
        avisos = []
        if estado in ("Entrevista", "Firma de documentos", "Finalizado"):
            datos["ronda"] = "Segunda"
        if estado in ("Entrevista", "Firma de documentos") and c["estado"] in ("Nuevo", "En evaluación"):
            if sel.resumen_evaluacion(c.get("evaluacion"))["hechas"] == 0:
                raise ValueError(f"{c['nombre']} todavía no tiene ninguna nota. Primero usa «Evaluar»; "
                                 f"mientras tanto se queda en {c['estado']}.")
        if estado in ("Entrevista", "Firma de documentos"):
            clave = "entrevista" if estado == "Entrevista" else "firma"
            texto = "la entrevista" if estado == "Entrevista" else "la firma de documentos"
            fecha_n = sel.fecha_normal(fecha) if fecha else c.get(f"fecha_{clave}")
            if fecha and not fecha_n:
                raise ValueError(f"Revisa la fecha de {texto}: usa día/mes/año.")
            hora_n = sel.hora_normal(hora) if hora else c.get(f"hora_{clave}")
            if hora and not hora_n:
                raise ValueError(f"Revisa la hora de {texto} (por ejemplo 15:00).")
            if not fecha_n or not hora_n:
                raise ValueError(f"Indica la fecha y la hora de {texto}.")
            datos[f"fecha_{clave}"], datos[f"hora_{clave}"] = fecha_n, hora_n
            if estado == "Entrevista":
                otros = [x for x in bd.listar("candidatos") if x["id"] != id_registro]
                n, cap = sel.cupo_entrevistas(otros, fecha_n)
                if n >= cap:
                    avisos.append(f"Ese día ya hay {n} entrevistas (capacidad {cap}).")
                cambios = sel.cambios_de_agenda(c, {**c, **datos})
                bd.guardar("candidatos", datos, id_registro)
                for tipo, a, b in cambios:
                    bd.agregar_historial(id_registro, tipo, a[0], a[1],
                                         f"Entrevista agendada para {sel.formato_agenda(a)}; "
                                         f"se reagendó para {sel.formato_agenda(b)}")
                return {"avisos": avisos}
        bd.guardar("candidatos", datos, id_registro)
        return {"avisos": avisos}

    @seguro
    def candidato_pdf(self, id_registro):
        """Guarda la hoja de evaluación del candidato como PDF (pruebas, punteos, porcentajes y comentario)."""
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        ua, ub = self._umbrales()
        _, filas = self._matriz_filas()
        fila = next((f for f in filas if f["id"] == id_registro), None)
        ruta = self._dialogo("guardar", nombre=f"Evaluacion_{documentos._nombre_seguro(c['nombre'])}.pdf",
                             tipos=("Documento PDF (*.pdf)",))
        if not ruta:
            return None
        if not ruta.lower().endswith(".pdf"):
            ruta += ".pdf"
        import pdf_candidato
        try:
            pdf_candidato.construir(ruta, c, ev.desde_texto(c.get("evaluacion")), fila, ua, ub)
        except OSError as e:
            raise ValueError(f"No se pudo guardar el PDF: {e}") from None
        return {"mensaje": "PDF guardado.", "ruta": ruta}

    @seguro
    def evaluacion_obtener(self, id_registro):
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        return {"id": id_registro, "nombre": c["nombre"], "puesto": c.get("puesto") or "",
                "detalle": ev.desde_texto(c.get("evaluacion")),
                "observaciones": c.get("observaciones") or "",
                "fecha_entrevista": c.get("fecha_entrevista") or "", "hora_entrevista": c.get("hora_entrevista") or "",
                "fecha_firma": c.get("fecha_firma") or "", "hora_firma": c.get("hora_firma") or "",
                "recomendacion": c.get("recomendacion") or "", "lectura": c.get("lectura") or ""}

    def _detalle_leido(self, detalle, estricto):
        resultado = ev.vacio()
        previas = {s["nombre"]: s for s in detalle.get("secciones", [])}
        for sec in resultado["secciones"]:
            previa = previas.get(sec["nombre"], {})
            glob = previa.get("global")
            try:
                sec["global"] = ev.leer_nota(str(glob) if glob is not None else "", 10)
            except ValueError as e:
                if estricto:
                    raise ValueError(f"{sec['nombre']}: {e}")
                sec["global"] = None
            notas = {c["criterio"]: c.get("calificacion") for c in previa.get("criterios", [])}
            for c in sec["criterios"]:
                v = notas.get(c["criterio"])
                try:
                    c["calificacion"] = ev.leer_nota("" if v is None else str(v), c["maximo"])
                except ValueError as e:
                    if estricto:
                        raise ValueError(f"{c['criterio']}: {e}")
                    c["calificacion"] = None
        resultado["pendientes"] = detalle.get("pendientes", "") or ""
        return resultado

    @seguro
    def cv_analizar(self, id_registro, origen=None):
        """Propone la nota de cada criterio de la sección «Revisión del CV» leyendo el archivo."""
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        ruta = origen
        if not ruta:
            cvs = [a for a in bd.adjuntos_de("candidatos", id_registro) if a.get("categoria") == "CV"]
            if not cvs:
                return {"sin_cv": True}
            ruta = bd.ruta_archivo(cvs[-1]["archivo"])
            if not os.path.exists(ruta):
                raise ValueError("El CV guardado ya no está disponible en la carpeta de datos.")
        r = cv_analisis.analizar(cv_analisis.leer_texto(ruta))
        return {"archivo": os.path.basename(ruta), "resumen": r["resumen"],
                "criterios": [{"criterio": cv_analisis.CRITERIOS[k], "nota": v["nota"], "motivo": v["motivo"]}
                              for k, v in r["criterios"].items()]}

    @seguro
    def evaluacion_calcular(self, detalle):
        d = self._detalle_leido(detalle, estricto=False)
        r = sel.resumen_evaluacion(d)
        ua, ub = self._umbrales()
        return {"resultados": {k: r[k] for k, _ in sel.PRUEBAS}, "comparable": r["comparable"],
                "disponible": r["disponible"], "grupo": sel.grupo_de(r["comparable"], ua, ub),
                "falta": sel.falta_registrar(r)}

    @seguro
    def evaluacion_guardar(self, id_registro, detalle, observaciones="", recomendacion="",
                           lectura="", pasar_estado=False):
        c = bd.obtener("candidatos", id_registro)
        if c is None:
            raise ValueError("El candidato ya no existe.")
        d = self._detalle_leido(detalle, estricto=True)
        datos = {"evaluacion": json.dumps(d, ensure_ascii=False), "pendientes": d["pendientes"],
                 "observaciones": (observaciones or "").strip(),
                 "recomendacion": (recomendacion or "").strip(), "lectura": (lectura or "").strip()}
        r = sel.resumen_evaluacion(d)
        ua, ub = self._umbrales()
        grupo = sel.grupo_de(r["comparable"], ua, ub)
        sugerido = sel.sugerencia_estado(c["estado"], grupo, c.get("asistencia"))
        if c["estado"] == "Nuevo" and r["hechas"]:
            datos["estado"] = "En evaluación"  # automatiza: al calificar pasa a evaluación
        bd.guardar("candidatos", datos, id_registro)
        return {"grupo": grupo, "comparable": r["comparable"], "sugerencia": sugerido
                if sugerido != "En evaluación" else None}

    @seguro
    def matriz(self):
        cands, filas = self._matriz_filas()
        ua, ub = self._umbrales()
        activos = [f for f in filas if f["estado"] in sel.ACTIVOS or f["estado"] == "Finalizado"]
        return {"filas": filas, "umbral_a": ua, "umbral_b": ub,
                "pruebas": [[k, n] for k, n in sel.PRUEBAS],
                "faltan": [f for f in filas if f["estado"] in sel.ACTIVOS and f["falta"]
                           and f["hechas"] > 0],
                "activos": len(activos)}

    @seguro
    def proceso(self):
        cands, filas = self._matriz_filas()
        r = sel.resumen_proceso(cands, filas)
        hoy = date.today().isoformat()
        r["entrevistas_proximas"] = sorted(
            [{"nombre": c["nombre"], "fecha": c["fecha_entrevista"], "hora": c.get("hora_entrevista") or ""}
             for c in cands if c.get("fecha_entrevista") and c["fecha_entrevista"] >= hoy
             and c["estado"] in sel.ACTIVOS], key=lambda x: (x["fecha"], x["hora"]))[:8]
        r["por_confirmar"] = sum(1 for c in cands if c["estado"] in sel.ACTIVOS
                                 and c.get("asistencia") in ("Sin contactar", "Enviar link",
                                                              "Pendiente de confirmar", "Reagendar"))
        cuentas = bd.contar_reagendas()
        niveles = {n: 0 for n in sel.NIVELES_REAGENDA}
        for c in cands:
            niveles[sel.resumen_reagendas(*cuentas.get(c["id"], (0, 0)))["nivel"]] += 1
        r["reagendas"] = [{"etiqueta": t, "valor": niveles[k]} for k, t in (
            ("ninguna", "Sin reagendas"), ("uso", "Con reagendas"),
            ("limite", "En el límite"), ("excedido", "Pasaron el máximo"))]
        r["personas"] = len(cands)
        r["postulaciones"] = len(cands) + sum(
            1 for h in bd._consultar("SELECT id FROM historial WHERE tipo = 'postulacion'"))
        r["por_convocatoria"] = [{"etiqueta": k, "valor": v} for k, v in sorted(
            {c.get("convocatoria") or "Sin convocatoria": 0 for c in cands}.items())]
        for it in r["por_convocatoria"]:
            it["valor"] = sum(1 for c in cands if (c.get("convocatoria") or "Sin convocatoria") == it["etiqueta"])
        return r

    @seguro
    def reagendas_listar(self):
        """Todo lo que se reagendó o se postuló de nuevo, persona por persona."""
        cands = bd.listar("candidatos")
        por_id = {}
        for h in bd._consultar("SELECT * FROM historial ORDER BY id"):
            por_id.setdefault(h["candidato_id"], []).append(h)
        filas, eventos = [], 0
        for c in cands:
            hist = por_id.get(c["id"], [])
            if not hist:
                continue
            n_p = sum(1 for h in hist if h["tipo"] == "prueba")
            n_e = sum(1 for h in hist if h["tipo"] == "entrevista")
            res = sel.resumen_reagendas(n_p, n_e)
            eventos += n_p + n_e
            filas.append({
                "id": c["id"], "nombre": c["nombre"], "estado": c["estado"],
                "puesto": c.get("puesto") or "", "reagendas": res,
                "postulaciones": 1 + sum(1 for h in hist if h["tipo"] == "postulacion"),
                "prueba_vigente": sel.formato_agenda(sel.agenda_prueba(c)),
                "entrevista_vigente": sel.formato_agenda(sel.agenda_entrevista(c)),
                "historial": [{k: h[k] for k in ("tipo", "fecha", "hora", "detalle")} for h in hist]})
        filas.sort(key=lambda f: (-sel.NIVELES_REAGENDA.index(f["reagendas"]["nivel"]),
                                  -(f["reagendas"]["pruebas"]["n"] + f["reagendas"]["entrevistas"]["n"]),
                                  f["nombre"]))
        cuenta = lambda nivel: sum(1 for f in filas if f["reagendas"]["nivel"] == nivel)
        return {"filas": filas, "personas": len(cands), "reagendas": sel.REAGENDAS,
                "kpi": {"con_historial": len(filas), "con_reagendas": sum(
                            1 for f in filas if f["reagendas"]["nivel"] != "ninguna"),
                        "limite": cuenta("limite"), "excedidos": cuenta("excedido"),
                        "eventos": eventos}}

    # --- programación (embudo aparte)
    @seguro
    def prog_listar(self, fase="", buscar="", solo_pendientes=False):
        hoy = date.today()
        filas = bd.listar("programacion")
        salida = []
        for a in sorted(filas, key=lambda x: (x["fecha_inicio"], x["actividad"])):
            a = dict(a)
            a["situacion"] = sel.situacion_actividad(a, hoy)
            if fase and a["fase"] != fase:
                continue
            if solo_pendientes and a["situacion"] == "Cerrada":
                continue
            if buscar and buscar.lower() not in " ".join(str(a.get(k) or "") for k in (
                    "actividad", "responsable", "reporte", "notas")).lower():
                continue
            salida.append(a)
        por_fase = []
        for f in sel.FASES:
            de = [a for a in filas if a["fase"] == f]
            sit = [sel.situacion_actividad(a, hoy) for a in de]
            por_fase.append({"fase": f, "total": len(de), "atrasadas": sit.count("Atrasada"),
                             "hoy": sit.count("Hoy"), "proximas": sit.count("Próxima"),
                             "cerradas": sit.count("Cerrada")})
        return {"filas": salida, "por_fase": por_fase,
                "proximas": [a for a in salida if a["situacion"] in ("Hoy", "Próxima")][:6],
                "atrasadas": [a for a in salida if a["situacion"] == "Atrasada"],
                "hoy": hoy.isoformat()}

    @seguro
    def prog_obtener(self, id_registro=None):
        if id_registro is None:
            return {"id": None, "valores": {"fecha_inicio": date.today().isoformat(), "fecha_fin": "",
                                            "actividad": "", "fase": sel.FASES[1], "responsable": "",
                                            "estado": "Sin reporte", "reporte": "", "notas": ""}}
        a = bd.obtener("programacion", id_registro)
        if a is None:
            raise ValueError("La actividad ya no existe.")
        return {"id": id_registro, "valores": {k: ("" if a.get(k) is None else a[k])
                                               for k in bd.COLUMNAS["programacion"]}}

    @seguro
    def prog_guardar(self, id_actual, valores):
        ini = sel.fecha_normal(valores.get("fecha_inicio"))
        if not ini:
            raise ValueError("Escribe la fecha de inicio (día/mes/año).")
        fin = sel.fecha_normal(valores.get("fecha_fin")) if valores.get("fecha_fin") else ini
        if not fin:
            raise ValueError("Revisa la fecha final.")
        if fin < ini:
            raise ValueError("La fecha final no puede ser anterior a la de inicio.")
        act = sel.limpiar(valores.get("actividad"))
        if not act:
            raise ValueError("Escribe la actividad.")
        estado = valores.get("estado") if valores.get("estado") in sel.ESTADOS_ACT else "Sin reporte"
        d = {"fecha_inicio": ini, "fecha_fin": fin, "actividad": act,
             "fase": valores.get("fase") if valores.get("fase") in sel.FASES else sel.fase_de(act),
             "responsable": sel.limpiar(valores.get("responsable")).upper(), "estado": estado,
             "reporte": (valores.get("reporte") or "").strip(),
             "notas": (valores.get("notas") or "").strip()}
        return {"id": bd.guardar("programacion", d, id_actual)}

    @seguro
    def prog_estado(self, id_registro, estado, reporte=""):
        if estado not in sel.ESTADOS_ACT:
            raise ValueError("Estado no válido.")
        d = {"estado": estado}
        if reporte:
            d["reporte"] = reporte.strip()
        bd.guardar("programacion", d, id_registro)
        return True

    @seguro
    def prog_eliminar(self, id_registro):
        bd.eliminar("programacion", id_registro)
        return True

    @seguro
    def calendario(self, mes=""):
        """Días del mes con actividades y entrevistas, más las notas del libro (encargada, feriados)."""
        hoy = date.today()
        if not re.fullmatch(r"\d{4}-\d{2}", mes or ""):
            mes = f"{hoy.year}-{hoy.month:02d}"
        a, m = int(mes[:4]), int(mes[5:])
        dias = {}
        for p in bd.listar("programacion"):
            ini, fin = p["fecha_inicio"], p.get("fecha_fin") or p["fecha_inicio"]
            d0, d1 = date.fromisoformat(ini), date.fromisoformat(fin)
            d = d0
            while d <= d1:
                if d.year == a and d.month == m:
                    dias.setdefault(d.isoformat(), {"actividades": [], "entrevistas": []})[
                        "actividades"].append({"id": p["id"], "texto": p["actividad"], "fase": p["fase"],
                                               "responsable": p.get("responsable") or "",
                                               "estado": p["estado"]})
                d += timedelta(days=1)
        for c in bd.listar("candidatos"):
            f = c.get("fecha_entrevista")
            if f and f.startswith(mes) and c["estado"] in sel.ACTIVOS + ["Finalizado"]:
                dias.setdefault(f, {"actividades": [], "entrevistas": []})["entrevistas"].append(
                    {"id": c["id"], "nombre": c["nombre"], "hora": c.get("hora_entrevista") or ""})
        try:
            notas = json.loads(bd.leer_config("calendario_notas", "{}") or "{}").get(mes, {})
        except ValueError:
            notas = {}
        return {"mes": mes, "dias": dias, "notas": notas.get("notas", []),
                "capacidad": sel.CAPACIDAD, "hoy": hoy.isoformat()}

    # --- datos (JSON)
    @seguro
    def datos_elegir(self):
        """Elige el archivo y cuenta qué traería (sin cambiar nada)."""
        ruta = self._dialogo("abrir", tipos=("Datos o libro de Excel (*.json;*.xlsx)", "Datos (*.json)", "Libro de Excel (*.xlsx)"))
        if not ruta:
            return None
        extra = {}
        if str(ruta).lower().endswith((".xlsx", ".xlsm")):
            # libro de Excel: se convierte a un JSON temporal con las mismas reglas del conversor
            import convertir_libro
            carpeta = tempfile.mkdtemp(prefix="rrhh_libro_")
            salida = os.path.join(carpeta, "datos.json")
            try:
                datos, informe = convertir_libro.convertir(ruta, salida, os.path.join(carpeta, "informe.md"))
            except Exception as e:
                shutil.rmtree(carpeta, ignore_errors=True)
                raise ValueError(f"No pude leer el libro de Excel ({e}). Revisa que tenga la hoja «Candidatos».")
            ruta = salida
            extra = {"libro": True, "conflictos": len(informe["conflictos"]), "revisar": informe["revisar"][:12],
                     "n_revisar": len(informe["revisar"])}
        return {"ruta": ruta, **extra, **datos_json.importar(ruta, actualizar=True, simular=True)}

    @seguro
    def datos_descartar(self, ruta):
        """Borra el JSON temporal creado a partir de un libro (si se cancela la carga)."""
        self._borrar_temporal(ruta)
        return True

    @staticmethod
    def _borrar_temporal(ruta):
        carpeta = os.path.dirname(str(ruta))
        if os.path.basename(carpeta).startswith("rrhh_libro_"):
            shutil.rmtree(carpeta, ignore_errors=True)

    @seguro
    def datos_aplicar(self, ruta, actualizar=False):
        r = datos_json.importar(ruta, actualizar=bool(actualizar))
        txt = f"Se agregaron {r['candidatos']} candidatos, {r['programacion']} actividades y {r['historial']} entradas de historial"
        if actualizar:
            txt += f"; se actualizaron {r['actualizados']} que ya estaban"
        ver = datos_json.verificar(ruta)
        self._borrar_temporal(ruta)
        return {"mensaje": txt + ".", "verificacion": ver,
                "version": version.VERSION, "carpeta": bd.CARPETA_DATOS, **r}

    @seguro
    def datos_exportar(self):
        ruta = self._dialogo("guardar", nombre=f"rrhh_datos_{date.today():%Y-%m-%d}.json",
                             tipos=("Datos (*.json)",))
        if not ruta:
            return None
        r = datos_json.exportar(ruta)
        return {"mensaje": f"Se guardaron {r['candidatos']} candidatos y {r['programacion']} "
                           "actividades.", **r}

    @seguro
    def datos_automaticos(self):
        """Resultado de la carga automática hecha al abrir (para avisar en pantalla)."""
        return self.carga_inicial or []

    @seguro
    def datos_estado(self):
        """Cuántos candidatos hay y en qué carpetas busca la app el archivo de datos."""
        return {"candidatos": len(bd.listar("candidatos")), "version": version.VERSION,
                "historial": len(bd._consultar("SELECT id FROM historial")),
                "datos": bd.CARPETA_DATOS, "carpetas": [c for c in datos_json.carpetas_importacion() if os.path.isdir(c)]}

    @seguro
    def guardar_umbrales(self, umbral_a, umbral_b):
        a, b = float(umbral_a), float(umbral_b)
        if not (0 < b < a <= 1):
            raise ValueError("Los umbrales deben cumplir: 0 < B < A ≤ 100 %.")
        sel.UMBRALES["a"], sel.UMBRALES["b"] = a, b
        configuracion.guardar()
        return True

    @seguro
    def cerrar(self):
        if self.alerta_base is None:
            try:
                respaldos.respaldo_automatico(horas=2)
            except Exception:
                pass
        if self._ventana is not None:
            self._ventana.destroy()
        return True
