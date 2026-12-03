"use strict";
function cabecera(titulo, sub, ...acc) {
  return h("div", { class: "cab" }, h("div", {}, h("h1", {}, titulo), h("p", {}, sub || "")), h("div", { class: "acc" }, acc));
}
function tarjeta(titulo, cuerpo, { color = "", nota, extra, clase = "" } = {}) {
  return h("div", { class: `tarjeta ${color} ${clase}` }, h("div", { class: "franja" }), h("div", { class: "tit" }, h("h3", {}, titulo), extra ? h("span", { style: { marginLeft: "auto" } }, extra) : null), nota ? h("div", { class: "nota" }, nota) : null, h("div", { class: "int" }, cuerpo));
}

/* ======= Ranking ======= */
async function paginaRanking(ctx) {
  const st = { plaza: "", incluir: false };
  const tbody = h("tbody"), tarjetas = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: "12px", marginBottom: "14px" } });
  const selPlaza = h("select", { style: { width: "220px" }, onchange: () => { st.plaza = selPlaza.value; cargar(); } });
  const selEst = h("select", { style: { width: "190px" }, onchange: () => { st.incluir = selEst.value === "1"; cargar(); } }, h("option", { value: "0" }, "Solo activos"), h("option", { value: "1" }, "Con descartados"));
  const total = h("span", { class: "total" });
  async function cargar() {
    const r = await intentar(() => llamar("ranking", st.plaza, st.incluir)); if (!r) return;
    const v = selPlaza.value;
    selPlaza.replaceChildren(h("option", { value: "" }, "Todas las plazas"), ...r.plazas.map((p) => h("option", { value: p }, p))); selPlaza.value = v;
    tarjetas.replaceChildren(...r.mejores.map((m) => h("div", { class: "tarjeta c4", style: { cursor: "pointer", outline: st.plaza === m.plaza ? "2px solid var(--azul2)" : "none" }, onclick: () => { st.plaza = st.plaza === m.plaza ? "" : m.plaza; selPlaza.value = st.plaza; cargar(); } }, h("div", { class: "franja" }), h("div", { class: "int" }, h("small", { style: { color: "var(--sec)" } }, m.plaza), h("div", { style: { fontWeight: 700, fontSize: "15px", margin: "4px 0" } }, m.mejor ? "★ " + m.mejor.candidato : "Sin nota todavía"), h("div", { style: { color: "var(--sec)", fontSize: "12.5px" } }, m.mejor ? `${fmtNum(m.mejor.nota)} % · ${m.candidatos} candidato${m.candidatos !== 1 ? "s" : ""}` : `${m.candidatos} candidato${m.candidatos !== 1 ? "s" : ""}`)))));
    tbody.replaceChildren(...r.filas.map((f, i) => h("tr", { class: "fila-nueva", style: { animationDelay: Math.min(i, 12) * 12 + "ms" } },
      h("td", {}, (i === 0 && f.nota !== null ? "★ " : "") + f.posicion), h("td", {}, f.candidato), h("td", {}, f.plaza),
      h("td", {}, f.nota === null ? "" : h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, h("div", { class: "pista", style: { width: "70px", height: "8px", background: "var(--hover)", borderRadius: "6px", overflow: "hidden" } }, h("div", { style: { width: f.nota + "%", height: "100%", background: f.nota >= 70 ? "var(--c4)" : f.nota >= 50 ? "var(--c3)" : "var(--c2)", transition: "width .5s" } })), fmtNum(f.nota) + " %")),
      h("td", {}, h("span", { class: "chip" }, f.etapa)), h("td", {}, f.entrevista))));
    if (!r.filas.length) tbody.append(h("tr", {}, h("td", { colSpan: 6, class: "vacio" }, "No hay candidatos con esos filtros.")));
    total.textContent = `${r.filas.length} candidato${r.filas.length !== 1 ? "s" : ""} · ordenados de la mejor a la menor nota`;
  }
  const p = h("div", { class: "pagina" }, cabecera("Ranking de candidatos", "El mejor candidato de cada plaza, según la nota de la prueba de habilidades", selPlaza, selEst, h("button", { class: "btn sec", onclick: () => ctx.ir("configuracion") }, "Plazas"), h("button", { class: "btn sec", onclick: async () => { const r = await intentar(() => llamar("exportar_ranking", st.plaza, st.incluir)); if (r) toast(r.mensaje); } }, "Exportar a Excel")),
    h("div", { class: "scroll", style: { flex: 1, paddingRight: "6px" } }, tarjetas, h("div", { class: "tarjeta" }, h("div", { class: "franja" }), h("div", { class: "barra" }, total), h("table", {}, h("thead", {}, h("tr", {}, ["#", "Candidato", "Plaza", "Nota", "Etapa", "Entrevista"].map((x) => h("th", {}, x)))), tbody))));
  p.refrescar = cargar;
  return p;
}

/* ======= Pendientes ======= */
async function paginaPendientes(ctx) {
  const tbody = h("tbody"), res = h("span", { class: "total" });
  const p = h("div", { class: "pagina" }, cabecera("Pendientes de completar", "Registros a los que les falta subir su PDF o archivo"),
    h("div", { class: "tarjeta", style: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } }, h("div", { class: "franja" }), h("div", { class: "barra" }, res),
      h("div", { class: "scroll", style: { flex: 1 } }, h("table", {}, h("thead", {}, h("tr", {}, ["Módulo", "Referencia", "Falta", "Fecha"].map((x) => h("th", {}, x)))), tbody))));
  p.refrescar = async () => {
    const r = await intentar(() => llamar("pendientes")); if (!r) return;
    tbody.replaceChildren(...r.map((x, i) => h("tr", { class: "fila-nueva", style: { animationDelay: Math.min(i, 12) * 12 + "ms" }, onclick: () => ctx.ir(x.tabla, { id: x.id }) }, h("td", {}, h("span", { class: "chip" }, x.modulo)), h("td", {}, x.referencia), h("td", {}, x.falta), h("td", {}, x.fecha))));
    if (!r.length) tbody.append(h("tr", {}, h("td", { colSpan: 4, class: "vacio" }, "Todo al día. 🎉")));
    res.textContent = `${r.length} pendientes · clic para abrir el registro`;
  };
  return p;
}

/* ======= Documentos ======= */
async function paginaDocumentos(ctx) {
  const st = { ruta: null, sucio: false, areas: [] };
  const lista = h("div"), hoja = h("div", { class: "doc-hoja" }), estado = h("span", { class: "chip" }, "Sin cambios");
  const guardarBtn = h("button", { class: "btn pri", onclick: () => guardar() }, "Guardar cambios");
  const ajustar = (t) => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
  function marcar(s) { st.sucio = s; estado.textContent = s ? "Cambios sin guardar" : "Sin cambios"; estado.className = "chip " + (s ? "av" : ""); }
  async function cargar(ruta) {
    if (st.sucio && !(await confirmar("Tienes cambios sin guardar. ¿Descartarlos?", "Documento", true, "Descartar"))) return;
    st.ruta = ruta; hoja.replaceChildren(esqueleto(8));
    const ps = await intentar(() => llamar("documento_leer", ruta)); if (!ps) return;
    st.areas = ps.map((p) => {
      const t = h("textarea", { rows: 1, value: p.texto, style: { width: "100%", display: "block", fontWeight: p.negrita ? "700" : "400", textDecoration: p.subrayado ? "underline" : "none", textAlign: { centro: "center", derecha: "right", justificado: "justify" }[p.alineacion] || "left", fontSize: (p.tamano ? p.tamano * 1.25 : 14) + "px", color: p.color ? "#" + p.color : "#111", minHeight: p.texto ? "0" : "12px" } });
      t.addEventListener("input", () => { ajustar(t); marcar(true); }); return t;
    });
    hoja.replaceChildren(...st.areas); st.areas.forEach(ajustar); marcar(false);
    $$(".doc-item", lista).forEach((x) => x.classList.toggle("sel", x.dataset.r === ruta));
  }
  async function guardar() {
    if (!st.ruta) return toast("Elige un documento.", "info");
    const r = await intentar(() => llamar("documento_guardar", st.ruta, st.areas.map((t) => t.value))); if (r) { toast(r.mensaje); marcar(false); }
  }
  async function cargarLista(abrir) {
    const docs = await intentar(() => llamar("documentos_listar")) || [];
    lista.replaceChildren(...docs.map((d) => h("div", { class: "item click doc-item", "data-r": d.ruta, onclick: () => cargar(d.ruta) }, h("span", {}, "📄"), h("div", { class: "n" }, d.nombre, h("div", { class: "s" }, d.fecha)))));
    if (!docs.length) lista.append(h("div", { class: "vacio" }, "Aún no hay documentos. Crea una solicitud, constancia o carta desde Vacaciones o Amonestaciones."));
    if (abrir) await cargar(abrir); else if (st.ruta) $$(".doc-item", lista).forEach((x) => x.classList.toggle("sel", x.dataset.r === st.ruta));
  }
  const p = h("div", { class: "pagina" }, cabecera("Vista previa de documentos", "Revisa y corrige el texto antes de imprimir o enviar", estado, h("button", { class: "btn sec", onclick: () => st.ruta && intentar(() => llamar("documento_abrir", st.ruta)) }, "Abrir en Word"), guardarBtn),
    h("div", { class: "cuerpo" }, h("div", { class: "tarjeta", style: { width: "300px", flex: "none", display: "flex", flexDirection: "column" } }, h("div", { class: "franja" }), h("div", { class: "scroll int", style: { flex: 1 } }, lista)), h("div", { class: "scroll", style: { flex: 1, paddingBottom: "20px" } }, hoja)));
  p.refrescar = (op) => cargarLista(op && op.ruta);
  p.puedeSalir = async () => !st.sucio || (await confirmar("Tienes cambios sin guardar en el documento. ¿Salir sin guardar?", "Documento", true, "Salir sin guardar"));
  p.guardar = guardar;
  return p;
}

/* ======= Respaldos ======= */
async function paginaRespaldos(ctx) {
  const estado = h("div"), tbody = h("tbody");
  let datos = null, sel = null;
  const tam = (n) => { for (const u of ["B", "KB", "MB", "GB"]) { if (n < 1024 || u === "GB") return (u === "B" ? n : n.toFixed(1)) + " " + u; n /= 1024; } };
  const act = async (n, ...a) => { const r = await intentar(() => llamar(n, ...a)); if (r && r.mensaje) toast(r.mensaje, r.ok === false ? "error" : "ok"); await cargar(); return r; };
  async function restaurar(ruta) {
    if (!ruta) return toast("Selecciona una copia de la lista.", "info");
    if (!(await confirmar("Se reemplazarán TODOS los datos actuales (registros y archivos adjuntos) por los del respaldo.\nAntes se guarda una copia de seguridad de lo actual.\n\nLa aplicación se cerrará para cargar los datos. ¿Continuar?", "Restaurar respaldo", true, "Restaurar"))) return;
    const r = await intentar(() => llamar("respaldo_restaurar", ruta)); if (!r) return;
    await avisar(r.mensaje + "\nVuelve a abrir la aplicación.", "Restaurar"); intentar(() => llamar("cerrar"), true);
  }
  async function cargar() {
    const d = await intentar(() => llamar("respaldos_estado")); if (!d) return; datos = d;
    const reg = Object.entries(d.tablas).filter(([k]) => k !== "adjuntos").reduce((a, [, v]) => a + v, 0);
    estado.replaceChildren(h("div", { class: "estado-ok" + (d.ok ? "" : " mal") }, h("div", { class: "sello" }, d.ok ? "✓" : "!"),
      h("div", {}, h("h3", {}, d.ok ? "Base de datos en buen estado" : "Se detectaron problemas en la base de datos"),
        h("div", { class: "nota", style: { padding: 0 } }, d.ok ? `${reg} registros, ${d.adjuntos} archivos adjuntos (${tam(d.tamano + d.tamano_adjuntos)} en total). Revisión de integridad y de enlaces: correcta.` : d.error.slice(0, 400) + "  Restaura una copia de la lista."))),
      h("div", { class: "nota", style: { padding: "10px 0 0" } }, "Datos: " + d.carpeta), h("div", { class: "nota", style: { padding: "2px 0 0" } }, "Copia en otra carpeta: " + (d.externa || "no configurada (recomendado: OneDrive, USB o disco de red)")),
      h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px" } },
        h("button", { class: "btn sec", onclick: async () => { await cargar(); toast(datos.ok ? "Base de datos verificada: sin errores." : "Se encontraron errores.", datos.ok ? "ok" : "error"); } }, "Verificar base de datos"),
        h("button", { class: "btn sec", onclick: () => act("respaldo_externa", false) }, "Copia en otra carpeta…"), d.externa ? h("button", { class: "btn fan", onclick: () => act("respaldo_externa", true) }, "Dejar de copiar") : null,
        h("button", { class: "btn sec", onclick: () => intentar(() => llamar("abrir_carpeta_respaldos")) }, "Abrir carpeta de respaldos"),
        h("button", { class: "btn sec", onclick: () => act("respaldo_excel") }, "Exportar todo a Excel")));
    tbody.replaceChildren(...d.lista.map((r, i) => h("tr", { class: "fila-nueva" + (sel === r.ruta ? " sel" : ""), style: { animationDelay: Math.min(i, 12) * 12 + "ms" }, onclick: () => { sel = r.ruta; $$("tr", tbody).forEach((t) => t.classList.remove("sel")); event.currentTarget.classList.add("sel"); } }, h("td", {}, r.fecha), h("td", {}, h("span", { class: "chip " + (r.tipo === "Automático" ? "" : r.tipo === "Manual" ? "ok" : "av") }, r.tipo)), h("td", {}, tam(r.tamano)), h("td", {}, r.nombre))));
    if (!d.lista.length) tbody.append(h("tr", {}, h("td", { colSpan: 4, class: "vacio" }, "Todavía no hay copias. Pulsa «Crear respaldo ahora».")));
  }
  const p = h("div", { class: "pagina" }, cabecera("Respaldos", "Verifica la base de datos y guarda copias de todos tus datos", h("button", { class: "btn pri", onclick: () => act("respaldo_crear") }, "Crear respaldo ahora")),
    h("div", { class: "scroll", style: { flex: 1, paddingRight: "6px" } },
      h("div", { class: "tarjeta", style: { marginBottom: "16px" } }, h("div", { class: "franja" }), h("div", { class: "int" }, estado)),
      h("div", { class: "tarjeta c2" }, h("div", { class: "franja" }), h("div", { class: "tit" }, h("h3", {}, "Copias guardadas")), h("div", { class: "nota" }, "Se hace una automática al abrir y otra al cerrar la aplicación."),
        h("table", {}, h("thead", {}, h("tr", {}, ["Fecha", "Tipo", "Tamaño", "Archivo"].map((x) => h("th", {}, x)))), tbody),
        h("div", { class: "acciones" }, h("button", { class: "btn peligro", onclick: () => restaurar(sel) }, "Restaurar la seleccionada"), h("button", { class: "btn sec", onclick: async () => { const r = await intentar(() => llamar("respaldo_elegir_archivo")); if (r) restaurar(r); } }, "Restaurar desde archivo…"), h("button", { class: "btn sec", onclick: () => sel ? act("respaldo_guardar_como", sel) : toast("Selecciona una copia de la lista.", "info") }, "Guardar una copia como…")))));
  p.refrescar = cargar;
  return p;
}

/* ======= Configuración ======= */
async function paginaConfiguracion(ctx) {
  let cfg = null; const renombres = [];
  const cont = h("div", { class: "cfg" });
  const LISTAS = [["sel_puestos", "Puestos de los candidatos", "Puestos a los que aplican los candidatos."], ["sel_fuentes", "Fuentes de los candidatos", "De dónde llegan los candidatos."], ["sel_responsables", "Responsables de la programación", "Personas a cargo de cada actividad."], ["plazas", "Plazas disponibles", "Plazas en las que se reciben candidatos."], ["puestos", "Puestos de empleados", "Cargos que se asignan a los empleados."], ["departamentos", "Departamentos", "Departamentos de los empleados."],
    ["temas_memo", "Temas de memorándum", "Políticas que firman los empleados."], ["tipos_ausencia", "Tipos de ausencia", "Clases de ausencia que se pueden registrar."], ["etapas_ausencia", "Etapas de ausencias", "Recorrido de cada ausencia, en orden; la última se considera cerrada."], ["categorias_adjunto", "Tipos de archivo", "Clasificación de los archivos de candidatos (CV, Excel…)."]];
  function editorLista(clave, titulo, ayuda) {
    const caja = h("div", { class: "lista-chips" }), nuevo = h("input", { placeholder: "Agregar…", style: { maxWidth: "240px" } });
    const items = cfg[clave].map((n) => ({ orig: n, nombre: n }));
    const pinta = () => caja.replaceChildren(...items.map((it, i) => { const inp = h("input", { value: it.nombre, oninput: () => { it.nombre = inp.value; } }); return h("span", { class: "chip-edit" }, inp, h("button", { title: "Quitar", onclick: () => { items.splice(i, 1); pinta(); } }, "×")); }));
    const agregar = () => { const v = nuevo.value.trim(); if (v) { items.push({ orig: null, nombre: v }); nuevo.value = ""; pinta(); } };
    nuevo.addEventListener("keydown", (e) => { if (e.key === "Enter") agregar(); });
    pinta();
    const t = tarjeta(titulo, h("div", {}, caja, h("div", { style: { display: "flex", gap: "8px", marginTop: "8px" } }, nuevo, h("button", { class: "btn sec", onclick: agregar }, "Agregar")), h("div", { style: { marginTop: "12px" } }, h("button", { class: "btn pri", onclick: () => guardarLista(clave, items) }, "Guardar"))), { nota: ayuda });
    return t;
  }
  async function guardarLista(clave, items) {
    const lim = items.map((i) => ({ ...i, nombre: i.nombre.trim() })).filter((i) => i.nombre);
    const estado = { ...cfg, [clave]: lim.map((i) => i.nombre) };
    const ren = lim.filter((i) => i.orig && i.orig !== i.nombre).map((i) => ({ lista: clave, viejo: i.orig, nuevo: i.nombre }));
    const r = await intentar(() => llamar("config_guardar", estado, ren)); if (r) { cfg = r; toast("Configuración guardada."); ctx.listas = await llamar("listas"); ctx.refrescarListas(); }
  }
  function editorGrupos() {
    const caja = h("div"); const filas = Object.entries(cfg.grupos).map(([g, a]) => ({ orig: g, nombre: g, autor: a.join(", ") }));
    const pinta = () => caja.replaceChildren(...filas.map((f, i) => h("div", { class: "rejilla", style: { marginBottom: "10px", gridTemplateColumns: "1fr 1fr auto", alignItems: "end" } }, h("label", { class: "campo" }, "Grupo", h("span", { class: "x" }, h("input", { value: f.nombre, oninput: (e) => { f.nombre = e.target.value; } }))), h("label", { class: "campo" }, "Autorizan (separados por coma)", h("span", { class: "x" }, h("input", { value: f.autor, oninput: (e) => { f.autor = e.target.value; } }))), h("button", { class: "btn peligro peq", onclick: () => { filas.splice(i, 1); pinta(); } }, "Quitar"))));
    pinta();
    return tarjeta("Grupos de autorización de vacaciones", h("div", {}, caja, h("div", { style: { display: "flex", gap: "8px" } }, h("button", { class: "btn sec", onclick: () => { filas.push({ orig: null, nombre: "", autor: "" }); pinta(); } }, "+ Grupo"), h("button", { class: "btn pri", onclick: async () => {
      const grupos = {}; filas.filter((f) => f.nombre.trim()).forEach((f) => { grupos[f.nombre.trim()] = f.autor.split(",").map((x) => x.trim()).filter(Boolean); });
      const ren = filas.filter((f) => f.orig && f.orig !== f.nombre.trim() && f.nombre.trim()).map((f) => ({ lista: "grupos", viejo: f.orig, nuevo: f.nombre.trim() }));
      const r = await intentar(() => llamar("config_guardar", { ...cfg, grupos }, ren)); if (r) { cfg = r; toast("Grupos guardados."); ctx.listas = await llamar("listas"); } } }, "Guardar"))), { color: "c3", nota: "Quién autoriza las vacaciones de cada grupo." });
  }
  function editorDatos() {
    const c = { empresa: h("input", { value: cfg.empresa }), area: h("input", { value: cfg.area }), ciudad: h("input", { value: cfg.ciudad }), dias: h("input", { value: cfg.dias_cumpleanos, inputMode: "numeric" }), avisos: h("input", { value: (cfg.avisos_cumpleanos || [3, 2, 1]).join(", ") }), escala: h("textarea", { value: cfg.escala }) };
    const campo = (t, x) => h("label", { class: "campo", style: { display: "block", marginBottom: "10px" } }, t, h("span", { class: "x" }, x));
    return tarjeta("Documentos y avisos", h("div", {}, campo("Nombre de la empresa (encabezado)", c.empresa), campo("Área o departamento (encabezado)", c.area), campo("Ciudad que aparece en la fecha de los documentos", c.ciudad), campo("Mostrar cumpleaños próximos en el Resumen (días hacia adelante)", c.dias), campo("Avisar cumpleaños con estos días de anticipación (separados por comas)", c.avisos), campo("Escala de calificación de la ficha (texto de ayuda)", c.escala),
      h("button", { class: "btn pri", onclick: async () => { const r = await intentar(() => llamar("config_guardar", { ...cfg, empresa: c.empresa.value, area: c.area.value, ciudad: c.ciudad.value, dias_cumpleanos: c.dias.value, avisos_cumpleanos: c.avisos.value, escala: c.escala.value }, [])); if (r) { cfg = r; toast("Datos guardados."); } } }, "Guardar cambios")), { color: "c2", nota: "Aparecen en el encabezado de los documentos y en el Resumen." });
  }
  function editorContratos() {
    const ETQ = { rep_nombre: "Representante legal: nombre completo (en mayúsculas)", rep_edad_letras: "Representante legal: edad en letras (por ejemplo: treinta y seis)", rep_estado_civil: "Representante legal: estado civil (soltera, casado…)", rep_nacionalidad: "Representante legal: nacionalidad (guatemalteca…)", rep_sexo: "Representante legal: sexo (femenino o masculino)", rep_profesion: "Representante legal: profesión u oficio", rep_dpi: "Representante legal: DPI (13 dígitos)", rep_cargo: "Cargo con que actúa", rep_acreditacion: "Cómo acredita su calidad (acta de nombramiento y registro mercantil, tal como va en el contrato)", direccion_empresa: "Dirección de la empresa para notificaciones" };
    const datos = cfg.contrato || {};
    const campos = Object.keys(ETQ).map((k) => [k, k === "rep_acreditacion" ? h("textarea", { value: datos[k] || "", rows: 4 }) : h("input", { value: datos[k] || "" })]);
    return tarjeta("Datos para contratos", h("div", {}, ...campos.map(([k, x]) => h("label", { class: "campo", style: { display: "block", marginBottom: "10px" } }, ETQ[k], h("span", { class: "x" }, x))),
      h("button", { class: "btn pri", onclick: async () => { const contrato = {}; campos.forEach(([k, x]) => { contrato[k] = x.value; }); const r = await intentar(() => llamar("config_guardar", { ...cfg, contrato }, [])); if (r) { cfg = r; toast("Datos para contratos guardados."); } } }, "Guardar cambios")), { color: "c3", nota: "Se guardan solo en este equipo y se usan al crear contratos (Documentos → Contratos)." });
  }
  function editorSeleccion() {
    const num = (v, min, max, w) => h("input", { value: v, inputMode: "numeric", style: { width: w || "90px" }, "data-min": min, "data-max": max });
    const c = {
      rp: num(cfg.reagendas_pruebas, 0, 20), re: num(cfg.reagendas_entrevistas, 0, 20),
      ph: num(cfg.pruebas_por_hora, 1, 100), ed: num(cfg.entrevistas_por_dia, 1, 100),
      hp: h("input", { value: cfg.pruebas_horario }), he: h("input", { value: cfg.entrevistas_horario }),
      ua: num(Math.round(cfg.umbral_a * 100), 1, 100), ub: num(Math.round(cfg.umbral_b * 100), 1, 100),
      d: num(cfg.hora_desde, 0, 23), hh: num(cfg.hora_hasta, 1, 24),
    };
    const marcas = cfg.pruebas_ranking.map(([k, n]) => ({ k, n, on: cfg.comparables.includes(k), caja: h("input", { type: "checkbox", checked: cfg.comparables.includes(k) }), nombre: h("input", { value: n, style: { maxWidth: "260px" } }) }));
    const campo = (t, x, ayuda) => h("label", { class: "campo" }, t, h("span", { class: "x" }, x), ayuda ? h("small", { class: "tenue" }, ayuda) : null);
    const guardar = async () => {
      const r = await intentar(() => llamar("config_guardar", { ...cfg, reagendas_pruebas: c.rp.value, reagendas_entrevistas: c.re.value, pruebas_por_hora: c.ph.value, entrevistas_por_dia: c.ed.value,
        pruebas_horario: c.hp.value, entrevistas_horario: c.he.value, umbral_a: Number(c.ua.value) / 100, umbral_b: Number(c.ub.value) / 100, hora_desde: c.d.value, hora_hasta: c.hh.value,
        comparables: marcas.filter((m) => m.caja.checked).map((m) => m.k), pruebas_ranking: marcas.map((m) => [m.k, m.nombre.value]) }, []));
      if (r) { cfg = r; cfgSel = null; toast("Reclutamiento guardado."); }
    };
    return tarjeta("Reclutamiento: reagendas, capacidad y notas", h("div", {},
      h("div", { class: "rejilla" },
        campo("Máximo de reagendas de la prueba", c.rp, "Al pasar de este número se pide confirmar"), campo("Máximo de reagendas de la entrevista", c.re, "Al pasar de este número se pide confirmar"),
        campo("Pruebas por hora", c.ph, "Capacidad de candidatos en la misma hora"), campo("Entrevistas por día", c.ed, "Capacidad de entrevistas en un día"),
        campo("Horario de las pruebas (texto informativo)", c.hp), campo("Horario de las entrevistas (texto informativo)", c.he),
        campo("Grupo A desde (%)", c.ua, "Promedio comparable mínimo para finalista"), campo("Grupo B desde (%)", c.ub, "Por debajo de esto es grupo C"),
        campo("El día de pruebas empieza a las (hora 0–23)", c.d, "Para entender «3:00» como 15:00"), campo("y termina a las (hora 1–24)", c.hh)),
      h("div", { style: { marginTop: "14px" } }, h("div", { class: "campo-t" }, "Pruebas y cuáles entran en el promedio comparable"), h("div", { class: "tenue", style: { fontSize: "12px", marginBottom: "6px" } }, "Marca las que se promedian; puedes renombrarlas."), marcas.map((m) => h("div", { style: { display: "flex", gap: "10px", alignItems: "center", marginBottom: "6px" } }, m.caja, m.nombre))),
      h("div", { style: { marginTop: "12px" } }, h("button", { class: "btn pri", onclick: guardar }, "Guardar"))),
      { color: "c2", nota: "Todo esto antes estaba fijo en el código. Los estados, asistencias y fases no se editan porque la lógica depende de ellos." });
  }
  function editorFicha() {
    const secs = cfg.secciones.map((s) => ({ nombre: s.nombre, global: s.global || "", texto: s.criterios.map(([c, m]) => `${c} | ${m}`).join("\n") }));
    const caja = h("div"); const pinta = () => caja.replaceChildren(...secs.map((s, i) => h("div", { class: "ficha-sec", style: { padding: "10px 12px" } }, h("div", { style: { display: "flex", gap: "8px", marginBottom: "6px" } }, h("input", { value: s.nombre, oninput: (e) => { s.nombre = e.target.value; } }), h("button", { class: "btn peligro peq", onclick: () => { secs.splice(i, 1); pinta(); } }, "Quitar")), h("input", { value: s.global, placeholder: "Texto del puntaje global (opcional)", style: { marginBottom: "6px" }, oninput: (e) => { s.global = e.target.value; } }), h("textarea", { value: s.texto, placeholder: "Un criterio por línea: texto | máximo", style: { minHeight: "110px" }, oninput: (e) => { s.texto = e.target.value; } }))));
    pinta();
    return tarjeta("Ficha de evaluación (pruebas de habilidades)", h("div", {}, caja, h("div", { style: { display: "flex", gap: "8px" } }, h("button", { class: "btn sec", onclick: () => { secs.push({ nombre: "Nueva sección", global: "", texto: "Criterio | 5" }); pinta(); } }, "+ Sección"), h("button", { class: "btn pri", onclick: async () => {
      const secciones = []; for (const s of secs) { const criterios = s.texto.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.lastIndexOf("|"); return i < 0 ? [l, 5] : [l.slice(0, i).trim(), parseFloat(l.slice(i + 1).replace(",", ".")) || 0]; }); secciones.push({ nombre: s.nombre, global: s.global || null, criterios }); }
      const r = await intentar(() => llamar("config_guardar", { ...cfg, secciones }, [])); if (r) { cfg = r; toast("Ficha guardada."); } } }, "Guardar"))), { color: "c3", nota: "Secciones y criterios con su calificación máxima. Las pruebas ya guardadas conservan sus notas." });
  }
  async function cargar() {
    cfg = await intentar(() => llamar("config_obtener")); if (!cfg) return;
    cont.replaceChildren(editorSeleccion(), ...LISTAS.map(([k, t, a]) => editorLista(k, t, a)), editorGrupos(), editorDatos(), editorContratos(), editorFicha());
  }
  const p = h("div", { class: "pagina" }, cabecera("Configuración", "Listas, datos de documentos y criterios que puedes editar sin tocar el código", h("button", { class: "btn peligro", onclick: async () => { if (!(await confirmar("¿Volver a los valores originales de todas las listas y datos?\nLos registros ya guardados no se modifican.", "Restablecer", true, "Restablecer"))) return; const r = await intentar(() => llamar("config_restablecer")); if (r) { toast("Valores originales restablecidos."); await cargar(); ctx.listas = await llamar("listas"); ctx.refrescarListas(); } } }, "Restablecer valores originales")),
    h("div", { class: "scroll", style: { flex: 1, paddingRight: "6px" } }, cont));
  p.refrescar = cargar;
  return p;
}

/* ============================ CUMPLEAÑOS DEL PERSONAL ============================ */
async function paginaCumpleanos(m, ctx) {
  const est = { filtro: "", buscar: "", porMes: false, datos: null };
  const avisos = h("div", { class: "avisos-cumple" });
  const franja = h("div", { class: "franja-etapas" });
  const cuerpo = h("div", { class: "scroll", style: { flex: 1 } }, skTabla());
  const busca = h("input", { placeholder: "Buscar persona…" });
  const agrupa = h("input", { type: "checkbox" });
  const total = h("div", { class: "total" });
  const pagina = h("div", { class: "pagina" },
    cabecera(m.titulo, "Cumpleaños del personal y avisos con anticipación",
      h("button", { class: "btn sec", onclick: () => ctx.ir("empleados") }, "Ir a Empleados"),
      h("button", { class: "btn fan", onclick: () => pagina.refrescar() }, "Actualizar")),
    avisos, franja,
    h("div", { class: "tarjeta", style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } },
      h("div", { class: "barra" }, busca, h("label", { class: "chk" }, agrupa, " Agrupar por mes"), total), cuerpo));
  const chipDias = (p) => h("span", { class: "chip " + (p.dias === 0 ? "ok" : p.aviso ? "av" : "") }, p.dias === 0 ? "🎂 Hoy" : p.cuando.charAt(0).toUpperCase() + p.cuando.slice(1));
  const edad = (p) => (p.anios ? `cumple ${p.anios}` : "");
  function pintar() {
    const r = est.datos; if (!r) return;
    const k = r.kpi;
    const items = [["", "Todos", k.total, ""], ["hoy", "Hoy", k.hoy, "ok"], ["semana", "Próximos 7 días", k.semana, "az"], ["mes", "Este mes", k.mes, "av"], ["sin", "Sin fecha de nacimiento", k.sin_fecha, k.sin_fecha ? "na" : ""]];
    const max = Math.max(1, ...items.map((x) => x[2]));
    franja.replaceChildren(...items.map(([v, t, n, c]) => h("div", { class: "etapa " + c + (est.filtro === v ? " sel" : ""), onclick: () => { est.filtro = est.filtro === v ? "" : v; pintar(); } },
      h("b", {}, n), h("small", {}, t), h("div", { class: "bar", style: { width: (n / max * 100) + "%" } }))));
    const hoyAviso = r.personas.filter((p) => p.aviso);
    avisos.replaceChildren(...hoyAviso.map((p) => h("div", { class: "aviso-cumple" + (p.dias === 0 ? " hoy" : "") },
      h("span", { class: "ic" }, p.dias === 0 ? "🎂" : "🎈"),
      h("span", {}, h("b", {}, p.dias === 0 ? "Hoy cumple años " : p.dias === 1 ? "Mañana cumple años " : `En ${p.dias} días cumple años `), p.nombre, p.anios ? ` (${p.anios} años)` : "", h("small", { class: "tenue" }, ` · ${p.fecha}`)),
      h("button", { class: "btn pri peq", style: { marginLeft: "auto" }, onclick: () => abrirTarjeta(p) }, "Tarjeta"))));
    const q = est.buscar.trim().toLowerCase();
    const coincide = (x) => !q || x.nombre.toLowerCase().includes(q);
    if (est.filtro === "sin") {
      const filas = r.sin_fecha.filter(coincide);
      total.textContent = `${filas.length} sin fecha de nacimiento`;
      cuerpo.replaceChildren(filas.length ? h("table", { class: "compacta" }, h("thead", {}, h("tr", {}, ["Persona", "Puesto", "Departamento", ""].map((c) => h("th", {}, c)))),
        h("tbody", {}, filas.map((x) => h("tr", { class: "fila-nueva" }, h("td", {}, h("b", {}, x.nombre)), h("td", {}, x.puesto), h("td", {}, x.departamento),
          h("td", {}, h("button", { class: "btn sec peq", onclick: () => ctx.ir("empleados", { id: x.id }) }, "Agregar fecha")))))) : sinFilas("Todo el personal tiene su fecha de nacimiento."));
      return;
    }
    let filas = r.personas.filter(coincide).filter((p) => est.filtro === "" || (est.filtro === "hoy" ? p.dias === 0 : est.filtro === "semana" ? p.dias <= 7 : p.proximo.slice(0, 7) === r.hoy.slice(0, 7)));
    total.textContent = `${filas.length} de ${r.personas.length} personas`;
    if (!r.personas.length) { cuerpo.replaceChildren(h("div", { class: "vacio" }, h("p", {}, "Aún no hay fechas de nacimiento."), h("p", { class: "tenue" }, "Agrégalas en Empleados (campo «Fecha de nacimiento») y aquí aparecerán con sus avisos."), h("button", { class: "btn pri", onclick: () => ctx.ir("empleados") }, "Ir a Empleados"))); return; }
    if (!filas.length) { cuerpo.replaceChildren(sinFilas("Nadie coincide con el filtro.")); return; }
    if (est.porMes) filas = filas.slice().sort((a, b) => a.mes - b.mes || a.dia - b.dia || a.nombre.localeCompare(b.nombre));
    const tr = (p) => h("tr", { class: "fila-nueva" + (p.dias === 0 ? " cumple-hoy" : "") }, h("td", {}, h("b", {}, p.nombre), h("small", { class: "sub-nombre" }, [p.puesto, p.departamento].filter(Boolean).join(" · "))),
      h("td", {}, p.fecha, " ", h("small", { class: "tenue" }, edad(p))), h("td", {}, chipDias(p)),
      h("td", { style: { whiteSpace: "nowrap" } }, h("button", { class: "btn pri peq", onclick: () => abrirTarjeta(p) }, "🎂 Tarjeta"), " ", h("button", { class: "btn sec peq", onclick: () => ctx.ir("empleados", { id: p.id }) }, "Ver ficha")));
    const filasHtml = [];
    let mesActual = null;
    filas.forEach((p) => {
      if (est.porMes && p.mes !== mesActual) { mesActual = p.mes; filasHtml.push(h("tr", { class: "sep-mes" }, h("td", { colSpan: 4 }, r.meses[p.mes - 1]))); }
      filasHtml.push(tr(p));
    });
    cuerpo.replaceChildren(h("table", { class: "compacta" }, h("thead", {}, h("tr", {}, ["Persona", "Cumpleaños", "Falta", ""].map((c) => h("th", {}, c)))), h("tbody", {}, filasHtml)));
  }
  pagina.refrescar = async () => {
    if (!est.datos) { avisos.replaceChildren(); cuerpo.replaceChildren(skTabla()); }
    const r = await intentar(() => llamar("cumpleanos_listar")); if (!r) return; est.datos = r; pintar();
    ctx.insignias && ctx.insignias();
  };
  busca.addEventListener("input", debounce(() => { est.buscar = busca.value; pintar(); }));
  agrupa.addEventListener("change", () => { est.porMes = agrupa.checked; pintar(); });
  return pagina;
}

/* ============================ CONTRATOS ============================ */
async function paginaContratos(m, ctx) {
  const est = { info: null, tab: "confidencialidad" };
  const cuerpo = h("div", { class: "scroll", style: { flex: 1, paddingBottom: "20px" } }, h("div", { class: "tarjeta" }, esqueleto(8)));
  const tabs = h("div", { class: "tabs", style: { marginBottom: "12px" } });
  const hoyTexto = (iso) => { const [a, mm, d] = iso.split("-"); return `${d}/${mm}/${a}`; };
  function pintarTabs() {
    tabs.replaceChildren(...[["confidencialidad", "Confidencialidad y no competencia"], ["laborales", "Contratos laborales"]].map(([k, t]) => h("button", { class: "tab" + (est.tab === k ? " on" : ""), onclick: () => { est.tab = k; pintarTabs(); pintar(); } }, t)));
  }
  function formulario(def) {
    const ctl = {};
    const sel = (opciones, v) => h("select", {}, opciones.map((o) => h("option", { value: o, selected: o === v }, o.charAt(0).toUpperCase() + o.slice(1))));
    def.campos.forEach((c) => {
      let x;
      if (c.tipo === "empleado") {
        x = h("select", {}, h("option", { value: "" }, "— Escribir a mano —"), est.info.empleados.map((e) => h("option", { value: e.id }, e.nombre)));
        x.addEventListener("change", () => { const e = est.info.empleados.find((y) => String(y.id) === x.value); if (e) { ctl.nombre.value = e.nombre; ctl.nombre.dispatchEvent(new Event("input")); } });
      } else if (c.tipo === "lista") x = sel(c.opciones, c.defecto);
      else if (c.tipo === "fecha") { x = h("input", { value: c.defecto === "hoy" ? hoyTexto(est.info.hoy) : "" }); mascaraFecha(x); }
      else if (c.tipo === "dpi") { x = h("input", { inputMode: "numeric", maxLength: 17, placeholder: "13 dígitos" }); x.addEventListener("input", () => { x.value = x.value.replace(/[^\d ]/g, ""); }); }
      else if (c.tipo === "numero") x = h("input", { inputMode: "numeric", maxLength: 2 });
      else x = h("input", { value: c.defecto || "" });
      ctl[c.clave] = x;
    });
    const grande = new Set(["profesion", "domicilio", "direccion_notificacion", "nombre"]);
    const rejilla = h("div", { class: "rejilla" }, def.campos.map((c) => h("label", { class: "campo" + (grande.has(c.clave) ? " completo" : "") }, c.etiqueta + (c.requerido ? " *" : ""), h("span", { class: "x" }, ctl[c.clave]))));
    const crear = h("button", { class: "btn pri", onclick: async () => {
      const datos = {}; def.campos.forEach((c) => { if (c.tipo !== "empleado") datos[c.clave] = ctl[c.clave].value; });
      crear.disabled = true; const r = await intentar(() => llamar("contrato_generar", def.clave, datos)); crear.disabled = false;
      if (r) { toast(r.mensaje); ctx.ir("documentos", { ruta: r.documento }); }
    } }, "Crear contrato");
    return h("div", {}, rejilla, h("div", { style: { display: "flex", gap: "8px", marginTop: "14px", alignItems: "center" } }, crear, h("span", { class: "tenue" }, "Se abre en Vista previa para revisarlo antes de imprimir. * obligatorio")));
  }
  function pintar() {
    const info = est.info; if (!info) return;
    if (est.tab === "confidencialidad") {
      const def = info.contratos.find((c) => c.clave === "confidencialidad");
      const aviso = info.faltan.length ? h("div", { class: "aviso-reag excedido", style: { marginBottom: "12px" } }, h("b", {}, "Faltan datos de la empresa y del representante legal. "), "Se guardan una sola vez en Configuración → «Datos para contratos». ", h("button", { class: "btn sec peq", onclick: () => ctx.ir("configuracion") }, "Ir a Configuración")) : null;
      cuerpo.replaceChildren(h("div", { class: "tarjeta" }, h("div", { class: "franja" }), h("div", { class: "tit" }, h("h3", {}, "Contrato de confidencialidad y no competencia")),
        h("div", { class: "nota" }, "Las cláusulas son las del contrato aprobado. Aquí llenas los datos del trabajador; el nombre aparece en todo el texto y el DPI se escribe también en letras."),
        h("div", { class: "int" }, aviso, formulario(def))));
    } else {
      cuerpo.replaceChildren(h("div", { class: "tarjeta" }, h("div", { class: "franja" }), h("div", { class: "tit" }, h("h3", {}, "Contratos laborales")),
        h("div", { class: "nota" }, "Cada departamento tendrá su propia plantilla. Cuando se agregue una, aparecerá aquí lista para llenar con los datos de la persona."),
        h("div", { class: "int" }, h("div", { class: "franja-etapas" }, info.laborales.map((l) => h("div", { class: "etapa" }, h("b", { style: { fontSize: "14px" } }, l.departamento), h("small", {}, l.listo ? "Plantilla lista" : "Sin plantilla todavía")))))));
    }
  }
  const pagina = h("div", { class: "pagina" }, cabecera(m.titulo, "Contratos listos para imprimir y firmar, con los datos de cada persona"), tabs, cuerpo);
  pagina.refrescar = async () => { const r = await intentar(() => llamar("contratos_info")); if (!r) return; est.info = r; pintarTabs(); pintar(); };
  pintarTabs();
  return pagina;
}
