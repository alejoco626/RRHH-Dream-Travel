"""Notas que se muestran una sola vez, al abrir la app recién actualizada.

Antes de publicar una versión, agrega aquí su entrada con el mismo número del release.
Lo "nuevo" se muestra con punto negro (●), los "cambios" con guion y las "correcciones" con
punto (•); una sección vacía no aparece. Si la versión no tiene entrada, no se muestra ventana.
"""
import os

from actualizador import es_mas_nueva
from config_app import CARPETA_REGISTRO

SECCIONES = (
    ("nuevo", "Nuevo", "●"),
    ("cambios", "Cambios", "-"),
    ("correcciones", "Correcciones", "•"),
)

NOVEDADES = {
    "1.4.21": {
        "nuevo": [
            "Candidatos: en la ficha de cada candidato ya se pueden subir documentos (PDF, Word, Excel, fotos…: CV, pruebas, recibo de luz, etc.), cambiarles el tipo, verlos y quitarlos",
        ],
    },
    "1.4.20": {
        "nuevo": [
            "Vacaciones: se permite medio día en el último día de goce (por ejemplo, 1.5 días = lunes completo y medio martes); las solicitudes y constancias lo indican",
        ],
        "correcciones": [
            "Los formularios (vacaciones, amonestaciones, memos, ausencias, empleados) volvían a abrirse sin sus campos, incluida la subida de documentos, por un error de la versión 1.4.19",
        ],
    },
    "1.4.19": {
        "nuevo": [
            "Candidatos: «Cargar datos (JSON o Excel)» ahora también lee libros de Excel (.xlsx) con la planilla de candidatos; muestra un resumen y qué revisar antes de guardar",
        ],
        "correcciones": [
            "Al agregar un departamento, plaza, puesto o fuente en Configuración, ahora aparece de inmediato en toda la app, sin cerrarla ni reiniciarla",
        ],
    },
    "1.4.18": {
        "cambios": [
            "Empleados: ya no se pide la fecha de nacimiento, solo el cumpleaños (día y mes). Los años ya guardados se conservan",
        ],
    },
    "1.4.17": {
        "nuevo": [
            "Nueva sección «Requisiciones» (solicitudes de compra de productos a Recursos Humanos): se redactan con vista previa de la hoja, se abren en Word y guardan los documentos firmados",
        ],
    },
    "1.4.16": {
        "cambios": [
            "Empleados y cumpleaños: solo el nombre y la fecha de nacimiento son obligatorios; DPI, correo, puesto, departamento e ingreso son opcionales (el DPI y el correo, si se escriben, se validan y no se repiten)",
        ],
    },
    "1.4.15": {
        "nuevo": [
            "Revisión automática del CV: en la evaluación, «Analizar CV y sugerir notas» lee el CV del candidato (PDF o Word) y propone la nota de cada criterio; todas se pueden cambiar a mano",
            "Al ingresar un empleado ahora se piden el DPI (13 dígitos) y el correo de la empresa; no se pueden repetir",
        ],
        "cambios": [
            "Se validan el nombre completo, la fecha de ingreso (no futura) y la edad mínima de 16 años",
        ],
    },
    "1.4.14": {
        "nuevo": [
            "Vacaciones con periodos: cada año de trabajo otorga 15 días (se cambia en Configuración) y se ve cuántos lleva gozados y cuántos le quedan pendientes",
            "Aprobar o rechazar solicitudes: el rechazo pide el motivo y permite adjuntar respaldos; al aprobar se indica a qué periodo se cargan los días",
            "Nueva sección «Historial de vacaciones» con los periodos y las solicitudes de cada empleado",
        ],
        "cambios": [
            "Las solicitudes nuevas quedan «En espera»; Pendientes de completar solo pide los documentos firmados de las aprobadas",
            "No se permite pedir vacaciones antes del ingreso, sin días hábiles o que se traslapen con otra solicitud",
            "Se quitaron las franjas de color de los avisos y mensajes, y los puntos de colores de las líneas de tiempo",
        ],
    },
    "1.4.13": {
        "nuevo": [
            "Memorándums generales: llenas los datos a la izquierda y ves la hoja en vivo a la derecha, con el formato de política interna",
            "Cada memorándum admite una o varias firmas y uno o varios documentos firmados escaneados",
            "«Abrir en Word» crea el documento listo para imprimir; el número de hoja se actualiza solo",
        ],
        "cambios": [
            "Memorándums ya no es por empleado: se guardan como políticas generales y recuerdan el último «Para», «De» y firmantes",
        ],
    },
    "1.4.12": {
        "nuevo": [
            "El contrato de confidencialidad se puede editar completo desde Vista previa: se ve con sus negritas y subrayados y, al guardar, conserva el formato",
        ],
        "cambios": [
            "Se quitó el subrayado amarillo del contrato",
        ],
        "correcciones": [
            "El contrato ya no cambia de aspecto al imprimirlo o pasarlo a PDF: fuente fija, firmas alineadas y el acta del notario siempre junto a su firma",
        ],
    },
    "1.4.11": {
        "nuevo": [
            "El Resumen muestra pruebas, entrevistas, firmas de documentos, cumpleaños y actividades, con el total de hoy y, en pequeño, el de mañana; al hacer clic se ve el detalle",
            "Nueva etapa final «Firma de documentos»; después el caso pasa a «Finalizado» y sigue visible (antes: Finalista y Contratado, se convierten solos)",
            "Embudo de selección en el menú: Pruebas, Entrevistas y Firma de documentos juntas",
            "Buscador en el panel izquierdo para encontrar secciones rápido",
        ],
        "cambios": [
            "Panel izquierdo más sencillo, con emojis, y tarjetas sin franja de color y con esquinas más redondeadas",
            "Se eliminaron las secciones que repetían funciones de otras (Embudo, Ranking, No aprobados, Pruebas e Entrevistas antiguas, importación de pruebas); los datos se conservan",
        ],
    },
    "1.4.10": {
        "nuevo": [
            "Tarjetas de cumpleaños: 12 diseños nuevos (banderines, rayos de sol, montañas, ciudad de noche, aurora, flores, mapa de viajes, isla tropical y más); ahora hay 24 para elegir",
        ],
    },
    "1.4.9": {
        "nuevo": [
            "Candidatos ahora muestra a todos, sin excepciones (filtro «Todos» por defecto)",
            "Nuevas vistas Pruebas (Nuevo y En evaluación) y Entrevistas (Entrevista y Finalista) con filtros, búsqueda y acciones rápidas",
            "Al pasar a Entrevista se pide la fecha y la hora, y quedan reflejadas en Candidatos, Entrevistas y el Resumen; reagendar queda en el historial",
            "Botón PDF por candidato: pruebas evaluadas, punteos y porcentajes, con franja azul y logo blanco, y un cuadro de observaciones en blanco al final para llenar a mano",
        ],
        "cambios": [
            "Un candidato no pasa a Entrevista ni a Finalista hasta tener al menos una nota; mientras tanto se queda en Pruebas",
        ],
    },
    "1.4.8": {
        "nuevo": [
            "Documentos → Contratos: crea el contrato de confidencialidad y no competencia con los datos de cada trabajador (el nombre se repite solo en todo el texto y el DPI se escribe también en letras)",
            "Pestaña «Contratos laborales» con un apartado por departamento; cada plantilla aparecerá ahí cuando se agregue",
            "Configuración → «Datos para contratos»: representante legal y dirección de la empresa, se guardan solo en este equipo",
        ],
        "cambios": [
            "Los nombres de los documentos generados ya no pierden las tildes",
        ],
    },
    "1.4.7": {
        "nuevo": [
            "Área de Cumpleaños del personal: lista ordenada por lo que falta, filtros (hoy, 7 días, este mes), vista por mes y personas sin fecha",
            "Tarjetas de felicitación con la marca: 12 diseños (pastel y velas, globos, regalos, viajes…) con nombre y mensaje editables, y botón «Copiar imagen» para pegarla directo",
            "Aviso al abrir la app 3, 2 y 1 día antes de cada cumpleaños (y el mismo día), una vez al día; también aparece un contador en el menú",
        ],
        "cambios": [
            "El campo ahora se llama «Fecha de nacimiento» en Empleados (los datos ya guardados se conservan)",
            "Los días de aviso se pueden cambiar en Configuración (por defecto 3, 2, 1)",
        ],
    },
    "1.4.6": {
        "correcciones": [
            "Adjuntos: dos archivos con el mismo nombre ya no se pisan entre sí",
            "Si un archivo no se puede copiar (por ejemplo, está abierto en Word), el aviso dice cuál es y no queda nada a medias",
            "El actualizador ya no se queda esperando si se corta la conexión, y explica cuando GitHub limita las consultas",
            "Al importar un JSON con una fila sin nombre, dice cuál es",
            "Diseño en ventanas angostas: filtros, tabla de Candidatos, tarjetas y tabla de Programación sin desbordes",
        ],
        "cambios": ["Los adjuntos aceptan también imágenes (PNG y JPG) y avisan si agregas el mismo archivo dos veces"],
    },
    "1.4.5": {
        "correcciones": ["La actualización automática ya no se cierra sola a mitad de camino: el instalador cierra la app sin cerrarse a sí mismo"],
    },
    "1.4.4": {
        "correcciones": ["Al actualizar, la app se cierra sola y el instalador ya no necesita que cierres RRHH.exe a mano"],
    },
    "1.4.3": {
        "nuevo": ["Al cargar un archivo de datos, la app compara lo que trae con lo que tiene y avisa si algo quedó sin cargar"],
        "cambios": ["El mensaje de carga ahora incluye las entradas de historial y los totales que quedaron en la app"],
    },
    "1.4.2": {
        "cambios": ["La carga automática reconoce el archivo de datos aunque tenga otro nombre (WhatsApp, correo, «(1)»…)"],
        "correcciones": ["Si no hay datos, la app lo avisa y ofrece el botón «Cargar datos (JSON)» en lugar de quedar en blanco"],
    },
    "1.4.1": {
        "nuevo": ["Aviso «Posible duplicado» en la tabla y en la ficha cuando dos candidatos comparten teléfono, correo o nombre, con el motivo"],
        "cambios": ["Las filas repetidas se guardan tal como están en el libro (nombre, teléfono, correo, puesto y fuente) dentro del historial"],
    },
    "1.4.0": {
        "nuevo": ["Nueva sección «Reagendas»: cuántas veces cada persona cambió su prueba o entrevista, con colores y su historial",
                  "Si cambias la fecha u hora de una cita ya agendada, la app pregunta si es una reagenda y avisa al pasar el máximo",
                  "Los candidatos repetidos conservan todo lo anterior en su historial (cada postulación y cada cita cambiada)",
                  "En Configuración: máximo de reagendas, capacidad, horarios, umbrales, pruebas del promedio y listas de candidatos"],
        "cambios": ["«Resumen» y «Resumen del proceso» ahora son uno solo y muestra la cantidad real de personas",
                    "El JSON incluye el historial y se puede cargar sin duplicar nada"],
        "correcciones": ["Al unir repetidos ya no se pierde la entrevista agendada si la fila más nueva no la tenía"],
    },
    "1.3.2": {
        "cambios": ["La tabla de Candidatos es más compacta y se ve completa junto al panel lateral"],
        "correcciones": ["Ya no aparece la palabra «null» al final de Matriz y ranking ni en el Resumen"],
    },
    "1.3.1": {
        "nuevo": ["Al cargar un JSON puedes actualizar también a los candidatos que ya estaban, viendo antes cuántos cambian"],
        "correcciones": ["Se unen como una sola persona los candidatos con el mismo correo aunque el teléfono tenga un error",
                         "Las evaluaciones en 0 del libro ya no se pierden al convertirlo"],
    },
    "1.3.0": {
        "nuevo": [
            "Reclutamiento: registro de candidatos igual que en el libro, con embudo por estado",
            "Evaluación por criterios (6 pruebas), promedio comparable, ranking y grupos A, B y C",
            "Programación como embudo aparte: lista, calendario y capacidad de pruebas y entrevistas",
            "Resumen del proceso con gráficas, y carga automática de los datos desde un archivo JSON",
        ],
        "cambios": ["El embudo, las pruebas y las entrevistas anteriores se ocultan mientras no tengan datos"],
    },
    "1.2.2": {
        "nuevo": ["La actualización automática ahora descarga el instalador, lo verifica y reabre la app sola"],
        "correcciones": ["Se corrigió la actualización que no terminaba de instalarse"],
    },
    "1.2.0": {
        "nuevo": [
            "Nueva interfaz con gráficas, animaciones y modo oscuro",
            "Respaldos y verificación de la base de datos",
            "Ausencias, Plazas y Puestos, e informes por persona",
        ],
    },
}

ARGUMENTO_ACTUALIZADO = "--actualizado"  # lo pasa el instalador al reabrir el programa
ARCHIVO_VERSION_VISTA = os.path.join(CARPETA_REGISTRO, "rrhh_ultima_version.txt")


def leer_version_vista():
    try:
        with open(ARCHIVO_VERSION_VISTA, encoding="utf-8") as archivo:
            return archivo.read().strip() or None
    except OSError:
        return None


def guardar_version_vista(version):
    try:
        os.makedirs(os.path.dirname(ARCHIVO_VERSION_VISTA), exist_ok=True)
        with open(ARCHIVO_VERSION_VISTA, "w", encoding="utf-8") as archivo:
            archivo.write(version)
    except OSError:
        pass


def notas_a_mostrar(version_actual, recien_actualizado, version_vista):
    """Las notas de esta versión si hay que mostrarlas ahora; si no, None."""
    notas = NOVEDADES.get(version_actual)
    if not notas or not any(notas.get(clave) for clave, _titulo, _vineta in SECCIONES):
        return None
    if recien_actualizado:
        return notas
    if version_vista is not None and es_mas_nueva(version_actual, version_vista):
        return notas
    return None
