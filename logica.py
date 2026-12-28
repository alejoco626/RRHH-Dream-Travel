import re
from datetime import date, datetime, timedelta

FORMATOS_ENTRADA = ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y")


def parsear_fecha(texto):
    if isinstance(texto, datetime):
        return texto.date()
    if isinstance(texto, date):
        return texto
    texto = ("" if texto is None else str(texto)).strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}[T ]", texto):
        texto = texto[:10]
    for formato in FORMATOS_ENTRADA:
        try:
            return datetime.strptime(texto, formato).date()
        except ValueError:
            continue
    return None


def a_iso(texto):
    d = parsear_fecha(texto)
    return d.isoformat() if d else None


def formatear(iso):
    d = parsear_fecha(iso)
    return d.strftime("%d/%m/%Y") if d else (iso or "")


ANIO_SIN_DATO = 4  # los cumpleaños que solo traen día y mes se guardan con el año 0004 (bisiesto: admite el 29/02)


def parsear_diames(texto):
    """«15/05» (o una fecha completa) → (día, mes), o None si no es válido."""
    texto = ("" if texto is None else str(texto)).strip()
    m = re.fullmatch(r"(\d{1,2})\s*[/\-.]\s*(\d{1,2})", texto)
    if m:
        try:
            d = date(2000, int(m.group(2)), int(m.group(1)))  # 2000 es bisiesto: acepta el 29/02
        except ValueError:
            return None
        return d.day, d.month
    d = parsear_fecha(texto)
    return (d.day, d.month) if d else None


def a_iso_diames(texto):
    r = parsear_diames(texto)
    return date(ANIO_SIN_DATO, r[1], r[0]).isoformat() if r else None


def formatear_diames(iso):
    d = parsear_fecha(iso)
    return d.strftime("%d/%m") if d else (iso or "")


def peso_dia(dia):
    semana = dia.weekday()
    return 1.0 if semana <= 4 else 0.5 if semana == 5 else 0.0


def dias_vacaciones(inicio, fin):
    inicio, fin = parsear_fecha(inicio), parsear_fecha(fin)
    if inicio is None or fin is None or fin < inicio:
        raise ValueError("Rango de fechas no válido")
    total = 0.0
    dia = inicio
    while dia <= fin:
        total += peso_dia(dia)
        dia += timedelta(days=1)
    return total


def dias_coinciden(dias, inicio, fin):
    """Los días coinciden con el rango, o sobran exactamente medio día porque el último día
    (de lunes a viernes) se goza solo la mitad (ej. 1.5 días = lunes completo y medio martes)."""
    total = dias_vacaciones(inicio, fin)
    if abs(dias - total) < 1e-9:
        return True
    return abs(dias - (total - 0.5)) < 1e-9 and peso_dia(parsear_fecha(fin)) == 1.0


def medio_dia_final(dias, inicio, fin):
    return float(dias) < dias_vacaciones(inicio, fin) - 1e-9


def leer_dias(texto):
    try:
        dias = float(str(texto).strip().replace(",", "."))
    except ValueError:
        raise ValueError("Escribe los días de vacaciones como número, por ejemplo 10.5.") from None
    if dias <= 0 or dias > 60 or (dias * 2) % 1:
        raise ValueError("Los días deben ser enteros o medios días (por ejemplo 10 o 10.5).")
    return dias


def fecha_fin_por_dias(inicio, dias):
    dia = parsear_fecha(inicio)
    if dia is None:
        raise ValueError("Fecha de inicio no válida")
    acumulado = 0.0
    for _ in range(400):
        acumulado += peso_dia(dia)
        if acumulado >= dias - 1e-9:
            return dia
        dia += timedelta(days=1)
    raise ValueError("No se pudo calcular la fecha final")


def fecha_regreso(fin):
    dia = parsear_fecha(fin)
    if dia is None:
        raise ValueError("Fecha no válida")
    dia += timedelta(days=1)
    while peso_dia(dia) == 0:
        dia += timedelta(days=1)
    return dia


def ultimo_dia_antes_de(regreso, inicio):
    dia, inicio = parsear_fecha(regreso), parsear_fecha(inicio)
    if dia is None or inicio is None:
        raise ValueError("Fecha no válida")
    dia -= timedelta(days=1)
    while dia >= inicio and peso_dia(dia) == 0:
        dia -= timedelta(days=1)
    if dia < inicio:
        raise ValueError("La fecha de regreso debe ser posterior al inicio")
    return dia


def texto_dias(dias):
    return f"{float(dias):g}"


MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]


def fecha_cabecera(f):
    f = parsear_fecha(f)
    return f"{f.day:02d} de {MESES[f.month - 1]} {f.year}"


def fecha_larga(f):
    f = parsear_fecha(f)
    return f"{f.day} de {MESES[f.month - 1]} de {f.year}"


def fecha_amonestacion(f):
    f = parsear_fecha(f)
    return f"{f.day} {MESES[f.month - 1].capitalize()} {f.year}"


def texto_cantidad_vacacion(v):
    t = texto_cantidad_dias(v["dias"])
    if medio_dia_final(v["dias"], v["fecha_inicio"], v["fecha_fin"]):
        t += " (el último día, medio día)"
    return t


def texto_cantidad_dias(dias):
    return "1 día" if float(dias) == 1 else f"{texto_dias(dias)} días"


ORDINALES = {1: "primera", 2: "segunda", 3: "tercera", 4: "cuarta", 5: "quinta"}


def ordinal_vez(n):
    n = int(n)
    return ORDINALES.get(n, f"{n}.ª")


def _aniversario(ingreso, anio):
    try:
        return date(anio, ingreso.month, ingreso.day)
    except ValueError:
        return date(anio, 2, 28)


def periodo_vencido(ingreso, referencia):
    ingreso, referencia = parsear_fecha(ingreso), parsear_fecha(referencia)
    if ingreso is None or referencia is None:
        return None
    aniversario = _aniversario(ingreso, referencia.year)
    if aniversario > referencia:
        aniversario = _aniversario(ingreso, referencia.year - 1)
    inicio = _aniversario(ingreso, aniversario.year - 1)
    if inicio < ingreso:
        return None
    return inicio, aniversario - timedelta(days=1)


def _periodo_k(ingreso, k):
    """Periodo número k (0 = el primero): del aniversario al día anterior del siguiente."""
    return (_aniversario(ingreso, ingreso.year + k),
            _aniversario(ingreso, ingreso.year + k + 1) - timedelta(days=1))


def _indice_periodo(ingreso, dia):
    if dia < ingreso:
        return 0
    k = dia.year - ingreso.year
    while k > 0 and _periodo_k(ingreso, k)[0] > dia:
        k -= 1
    while _periodo_k(ingreso, k + 1)[0] <= dia:
        k += 1
    return k


def saldo_vacaciones(ingreso, solicitudes, extra=None, hoy=None, dias_periodo=15):
    """Reparte los días aprobados (en orden de aprobación) llenando cada periodo antes de pasar al
    siguiente. `extra` ({"id", "dias"}) simula una solicitud más. Devuelve None sin ingreso válido."""
    ingreso = parsear_fecha(ingreso)
    if ingreso is None:
        return None
    hoy = parsear_fecha(hoy) if hoy else date.today()
    aprobadas = sorted((r for r in solicitudes if r.get("estado") == "Aprobada"),
                       key=lambda r: (str(r.get("aprobada_fecha") or ""), r.get("id") or 0))
    if extra:
        aprobadas = [r for r in aprobadas if r.get("id") != extra["id"]] + [dict(extra)]
    usados, asignacion, p, gozados = [], {}, 0, 0.0
    for r in aprobadas:
        dias = float(r.get("dias") or 0)
        partes = []
        if not extra or r.get("id") != extra["id"]:
            gozados += dias
        while dias > 1e-9:
            while len(usados) <= p:
                usados.append(0.0)
            tomar = min(dias_periodo - usados[p], dias)
            if tomar > 0:
                usados[p] += tomar
                dias -= tomar
                partes.append((p, tomar))
            if usados[p] >= dias_periodo - 1e-9:
                p += 1
        asignacion[r["id"]] = partes
    vigente = _indice_periodo(ingreso, hoy)
    periodos, pendientes, adelantados = [], 0.0, 0.0
    for k in range(max(vigente, len(usados) - 1) + 1):
        desde, hasta = _periodo_k(ingreso, k)
        u = usados[k] if k < len(usados) else 0.0
        iniciado = desde <= hoy
        if iniciado:
            pendientes += dias_periodo - u
        else:
            adelantados += u
        periodos.append({"k": k, "desde": desde, "hasta": hasta, "usados": u, "disponibles": dias_periodo - u,
                         "estado": "Por iniciar" if not iniciado else "Vigente" if k == vigente else "Finalizado"})
    return {"ingreso": ingreso, "periodos": periodos, "vigente": vigente, "pendientes": pendientes,
            "adelantados": adelantados, "gozados": gozados, "asignacion": asignacion,
            "dias_periodo": dias_periodo}


def texto_cargo(saldo, partes):
    return " · ".join(
        f"Periodo {k + 1} ({formatear(saldo['periodos'][k]['desde'])} – "
        f"{formatear(saldo['periodos'][k]['hasta'])}): {texto_dias(d)} días" for k, d in partes
        if k < len(saldo["periodos"]))


GRUPOS_AUTORIZACION = {
    "Supervisiones": ["JACKELINE ACEYTUNO", "MAGDALENA"],
    "Personal administrativo": ["JACKELINE ACEYTUNO", "MAGDALENA"],
    "Ventas – Senior": ["DEBI"],
    "Ventas – Junior": ["JACKELINE ACEYTUNO"],
    "Reservas": ["KARLA BETANCOURTH"],
    "Asistencia al viajero y visas": ["MELANIE"],
    "Procesos y control de calidad": ["JACKELINE ACEYTUNO"],
    "Recursos humanos": ["JACKELINE ACEYTUNO"],
}


def autorizadores(grupo):
    return GRUPOS_AUTORIZACION.get(grupo, [])


def proximo_cumpleanos(nacimiento, hoy=None):
    nacimiento = parsear_fecha(nacimiento)
    if nacimiento is None:
        return None
    hoy = hoy or date.today()
    proximo = _aniversario(nacimiento, hoy.year)
    if proximo < hoy:
        proximo = _aniversario(nacimiento, hoy.year + 1)
    return proximo, (proximo - hoy).days


def cumple_info(nacimiento, hoy=None):
    """Próximo cumpleaños, días que faltan y edad que cumple (None si el año no es creíble)."""
    r = proximo_cumpleanos(nacimiento, hoy)
    if r is None:
        return None
    proximo, dias = r
    anios = proximo.year - parsear_fecha(nacimiento).year
    return {"proximo": proximo, "dias": dias, "anios": anios if 10 <= anios <= 110 else None}


_UNIDADES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
             "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho",
             "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro",
             "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"]
_DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"]
_CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
             "setecientos", "ochocientos", "novecientos"]


def _letras_999(n):
    if n == 100:
        return "cien"
    c, resto = divmod(n, 100)
    partes = [_CENTENAS[c]] if c else []
    if resto:
        if resto < 30:
            partes.append(_UNIDADES[resto])
        else:
            d, u = divmod(resto, 10)
            partes.append(_DECENAS[d] + (f" y {_UNIDADES[u]}" if u else ""))
    return " ".join(partes)


def a_letras(n):
    """Número entero (0 a 999 999) en letras: 2026 → «dos mil veintiséis»."""
    n = int(n)
    if not 0 <= n <= 999999:
        raise ValueError("El número debe estar entre 0 y 999 999.")
    if n == 0:
        return "cero"
    miles, resto = divmod(n, 1000)
    partes = []
    if miles:
        if miles == 1:
            partes.append("mil")
        else:
            texto = _letras_999(miles)
            texto = re.sub(r"\buno$", "un", texto)
            texto = re.sub(r"\bveintiuno$", "veintiún", texto)
            partes.append(texto + " mil")
    if resto:
        partes.append(_letras_999(resto))
    return " ".join(partes)


def dpi_en_letras(dpi, estilo="minuscula"):
    """DPI de 13 dígitos en letras, por grupos 4-5-4. «minuscula»: «… espacio …»; «mayuscula»: «… GUION …»."""
    digitos = re.sub(r"\D", "", str(dpi or ""))
    if len(digitos) != 13:
        raise ValueError("El DPI debe tener 13 dígitos.")
    grupos = []
    for g in (digitos[:4], digitos[4:9], digitos[9:]):
        ceros = len(g) - len(g.lstrip("0"))
        resto = int(g)
        texto = " ".join(["cero"] * min(ceros, len(g) if resto == 0 else ceros))
        if resto:
            texto = (texto + " " if texto else "") + a_letras(resto)
        grupos.append(texto)
    if estilo == "mayuscula":
        return " GUION ".join(grupos).upper()
    return " espacio ".join(grupos)


def dpi_con_formato(dpi, separado=False):
    digitos = re.sub(r"\D", "", str(dpi or ""))
    return f"{digitos[:4]} {digitos[4:9]} {digitos[9:]}" if separado else digitos


def fecha_en_letras(f):
    """24 de septiembre del año dos mil veintiséis."""
    f = parsear_fecha(f)
    return f"{f.day} de {MESES[f.month - 1]} del año {a_letras(f.year)}"


def parsear_hora(texto):
    if texto is None:
        return None
    if hasattr(texto, "hour"):
        return f"{texto.hour:02d}:{texto.minute:02d}"
    t = re.sub(r"[.\s]", "", str(texto).lower())
    m = re.fullmatch(r"(\d{1,2})(?::(\d{2}))?(?::\d{2})?(am|pm|a|p)?", t)
    if not m:
        return None
    hora, minuto, sufijo = int(m.group(1)), int(m.group(2) or 0), m.group(3)
    if sufijo and sufijo[0] == "p" and hora < 12:
        hora += 12
    elif sufijo and sufijo[0] == "a" and hora == 12:
        hora = 0
    if hora > 23 or minuto > 59:
        return None
    return f"{hora:02d}:{minuto:02d}"


def formatear_hora(valor):
    h = parsear_hora(valor)
    if not h:
        return ""
    hora, minuto = int(h[:2]), h[3:]
    return f"{(hora % 12) or 12}:{minuto} {'AM' if hora < 12 else 'PM'}"


def formatear_fecha_escrita(texto, cursor, tecleado=""):
    digitos = "".join(c for c in texto if c.isdigit())[:8]
    antes = min(sum(c.isdigit() for c in texto[:cursor]), len(digitos))
    al_final = cursor >= len(texto.rstrip("/")) and antes == len(digitos)
    if tecleado == "/" and al_final and len(digitos) in (1, 3):
        digitos = digitos[:-1] + "0" + digitos[-1]
        antes = len(digitos)
    nuevo = "/".join(p for p in (digitos[:2], digitos[2:4], digitos[4:]) if p)
    posicion = antes + (antes > 2) + (antes > 4)
    if al_final and len(digitos) in (2, 4) and (tecleado.isdigit() or tecleado == "/"):
        nuevo += "/"
        posicion = len(nuevo)
    return nuevo, posicion
