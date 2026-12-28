"use strict";
/* ===== Reclutamiento: candidatos, matriz, resumen del proceso y programación ===== */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEM = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
const fmtF = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");
const fmtH = (hhmm) => { if (!hhmm) return ""; const [hh, mm] = hhmm.split(":").map(Number); return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "a. m." : "p. m."}`; };
const pct = (v) => (v === null || v === undefined ? "—" : Math.round(v * 100) + " %");
let cfgSel = null;
async function configSel() { if (!cfgSel) cfgSel = await llamar("sel_config"); return cfgSel; }
const claseEstado = (e) => ({ "Nuevo": "", "En evaluación": "av", "Entrevista": "az", "Firma de documentos": "ok", "Finalizado": "ok", "Descartado": "mal", "Declinó": "mal" }[e] || "");
const claseGrupo = (g) => (g && g.startsWith("A") ? "ok" : g && g.startsWith("B") ? "av" : g && g.startsWith("C") ? "mal" : "");
const claseAsist = (a) => (a === "Confirmada" ? "ok" : ["De baja", "No respondió"].includes(a) ? "mal" : ["Reagendar", "Pendiente de confirmar", "Enviar link"].includes(a) ? "av" : "");
const claseSit = (s) => ({ "Atrasada": "mal", "Hoy": "av", "Próxima": "az", "Cerrada": "" }[s] || "");
const CORTO = { cv: "CV", ventas: "Ventas", llamada: "Llamada", simulacion: "Simulación", bitrix: "Bitrix24", excel: "Excel" };
const NIVEL_REAG = { ninguna: ["", "Sin reagendas"], uso: ["av", "Con margen"], limite: ["na", "En el límite"], excedido: ["mal", "Pasó el máximo"] };
function chipReag(c, tipo) {
  if (!c || !c.n) return null;
  return h("span", { class: "chip reag " + NIVEL_REAG[c.nivel][0], title: `Reagendó la ${tipo} ${c.n} de ${c.max} veces permitidas · ${NIVEL_REAG[c.nivel][1]}` }, `↻ ${c.n}/${c.max}`);
}
function medidorReag(c, tipo) {
  const segs = Math.max(c.max, c.n, 1);
  return h("div", { class: "med-reag" },
    h("span", { class: "mr-t" }, tipo === "prueba" ? "Prueba" : "Entrevista"),
    h("div", { class: "seg-reag" }, Array.from({ length: segs }, (_, i) => h("i", { class: i < c.n ? "on " + c.nivel : "" }))),
    h("span", { class: "mr-n" }, `${c.n} de ${c.max}`), c.n ? chip(NIVEL_REAG[c.nivel][1], NIVEL_REAG[c.nivel][0]) : h("span", { class: "tenue" }, "sin reagendas"));
}
function avisoReag(r) {
  const peores = [["prueba", r.pruebas], ["entrevista", r.entrevistas]].filter(([, c]) => c.nivel === "excedido" || c.nivel === "limite");
  if (!peores.length) return null;
  return h("div", { class: "aviso-reag " + r.nivel }, peores.map(([t, c]) => h("div", {}, c.nivel === "excedido"
    ? `La ${t} ya pasó el máximo de reagendas (${c.max}).` : `Ya usó todas las reagendas de la ${t} (${c.max}). Otra pedirá confirmación.`)));
}
function lineaHistorial(lista) {
  if (!lista.length) return h("div", { class: "tenue" }, "Sin historial: es su primera y única postulación.");
  const ic = { prueba: "↻ Prueba", entrevista: "↻ Entrevista", postulacion: "📋 Postulación", duplicado: "⚠ Posible duplicado" };
  return h("ol", { class: "linea" }, lista.map((x) => h("li", { class: x.tipo }, h("b", {}, ic[x.tipo]), " ", h("span", { class: "tenue" }, [fmtF(x.fecha), fmtH(x.hora)].filter(Boolean).join(" · ")), h("div", {}, x.detalle))));
}
function chip(t, c) { return h("span", { class: "chip " + (c || "") }, t); }
function chipPct(v, cfg) { if (v === null || v === undefined) return h("span", { class: "tenue" }, "—"); return chip(pct(v), v >= cfg.umbral_a ? "ok" : v >= cfg.umbral_b ? "av" : "mal"); }
function campoF(etiqueta, ctrl, { req, completo } = {}) { return h("label", { class: "campo" + (completo ? " completo" : "") }, h("span", { class: req ? "req" : "" }, etiqueta), h("span", { class: "x" }, ctrl)); }
function selectDe(opciones, valor, extra) { const s = h("select", extra || {}, opciones.map((o) => h("option", { value: o, selected: o === valor }, o))); return s; }
function sinFilas(t) { return h("div", { class: "vacio" }, t); }
function skTabla() { return h("div", { class: "tarjeta" }, esqueleto(8)); }

/* ---------- mover de etapa: pide motivo al cerrar y fecha/hora en Entrevista y Firma de documentos ---------- */
const DATOS_ETAPA = {
  "Entrevista": { campoF: "fecha_entrevista", campoH: "hora_entrevista", texto: "la entrevista", titulo: "Entrevista" },
  "Firma de documentos": { campoF: "fecha_firma", campoH: "hora_firma", texto: "la firma de documentos", titulo: "Firma de documentos" },
};
async function pedirFecha(f, nuevo) {
  const d = DATOS_ETAPA[nuevo];
  const fecha = h("input", { placeholder: "dd/mm/aaaa", value: f[d.campoF] ? fmtF(f[d.campoF]) : "" }); mascaraFecha(fecha);
  const hora = h("input", { placeholder: "15:00", value: f[d.campoH] || "" });
  const cuerpo = h("div", { class: "rejilla" }, campoF(`Fecha de ${d.texto}`, fecha, {}), campoF("Hora", hora, {}),
    h("p", { class: "tenue completo" }, "Queda registrada en Candidatos, en su etapa y en el Resumen."));
  const ok = await modal(`${d.titulo} · ${f.nombre}`, cuerpo, [{ texto: "Cancelar", valor: false }, { texto: "Guardar", tipo: "pri", valor: true, antes: () => { if (!fecha.value.trim() || !hora.value.trim()) { toast(`Escribe la fecha y la hora de ${d.texto}.`, "error"); return false; } return true; } }], { ancho: "460px" });
  return ok ? { fecha: fecha.value.trim(), hora: hora.value.trim() } : null;
}
async function moverEstado(f, nuevo, cfg) {
  let motivo = "", fecha = "", hora = "";
  if (cfg.cerrados.includes(nuevo) && nuevo !== "Finalizado") { motivo = await preguntar("Motivo", `¿Por qué pasa a «${nuevo}»? (opcional)`, f.motivo || "", true); if (motivo === null) return false; }
  if (DATOS_ETAPA[nuevo] && f.hechas === 0 && ["Nuevo", "En evaluación"].includes(f.estado)) { toast(`${f.nombre} todavía no tiene ninguna nota. Primero usa «Evaluar»; mientras tanto se queda en ${f.estado}.`, "error"); return false; }
  if (DATOS_ETAPA[nuevo]) { const e = await pedirFecha(f, nuevo); if (!e) return false; fecha = e.fecha; hora = e.hora; }
  const r = await intentar(() => llamar("candidato_estado", f.id, nuevo, motivo, fecha, hora)); if (r === undefined) return false;
  (r.avisos || []).forEach((a) => toast(a, "info"));
  toast(`${f.nombre}: ${nuevo}`); return true;
}
async function descargarPdf(id) { const r = await intentar(() => llamar("candidato_pdf", id)); if (r) toast(r.mensaje); }

/* ============================ CANDIDATOS ============================ */
async function paginaCandidatos(m, ctx) {
  const cfg = await configSel();
  const est = { estado: "", grupo: "", buscar: "", id: null, datos: null };
  const franja = h("div", { class: "franja-etapas" });
  const tabla = h("div", { class: "scroll", style: { flex: 1 } });
  const detalle = h("div", { class: "form tarjeta det" }, h("div", { class: "vacio" }, "Elige un candidato para ver su ficha"));
  const busca = h("input", { placeholder: "Buscar por nombre, teléfono o correo…" });
  const selGrupo = h("select", {}, h("option", { value: "" }, "Todos los grupos"), cfg.grupos.map((g) => h("option", { value: g }, g)));
  const selReag = h("select", {}, [["", "Todas las reagendas"], ["con", "Con reagendas"], ["limite", "En el límite o más"], ["excedido", "Pasaron el máximo"]].map(([v, t]) => h("option", { value: v }, t)));
  const total = h("div", { class: "total" });
  const pagina = h("div", { class: "pagina" },
    cabecera(m.titulo, "Una fila por persona real; lo anterior de quien se repite queda en su historial",
      h("button", { class: "btn fan", onclick: cargarJson }, "Cargar datos (JSON o Excel)"),
      h("button", { class: "btn fan", onclick: exportarJson }, "Exportar datos"),
      h("button", { class: "btn pri", onclick: () => editar(null) }, "+ Nuevo candidato")),
    franja,
    h("div", { class: "cuerpo" }, h("div", { class: "lista tarjeta" }, h("div", { class: "barra" }, busca, selGrupo, selReag, total), tabla), detalle));

  async function cargarJson() {
    const e = await intentar(() => llamar("datos_elegir")); if (!e) return;
    let modo = "agregar";
    if (e.libro) {
      const ok = await modal("Libro de Excel leído", h("div", {}, h("p", {}, `Se leyó el libro: ${e.candidatos + (e.cambian || 0)} candidatos (${e.candidatos} nuevos) y ${e.programacion} actividades nuevas.`),
        e.conflictos ? h("p", {}, `${e.conflictos} candidatos tenían notas distintas entre hojas; se usó la ficha escrita a mano.`) : null,
        e.n_revisar ? h("div", {}, h("p", {}, `Para revisar a mano (${e.n_revisar}):`), h("ul", {}, e.revisar.map((x) => h("li", {}, x))), e.n_revisar > e.revisar.length ? h("p", { class: "tenue" }, "…y más.") : null) : null,
        h("p", { class: "tenue" }, "Nada se guarda todavía. Se crea un respaldo antes de cargar.")),
        [{ texto: "Cancelar", valor: false }, { texto: "Continuar", tipo: "pri", valor: true }]);
      if (!ok) { await intentar(() => llamar("datos_descartar", e.ruta)); return; }
    }
    if (e.cambian) {
      modo = await modal("Cargar datos", h("div", {}, h("p", {}, `El archivo trae ${e.candidatos} candidatos nuevos y ${e.programacion} actividades nuevas.`),
        h("p", {}, `Además, ${e.cambian} candidatos que ya están en la app tienen datos distintos (estado, observaciones, evaluación…).`),
        h("p", { class: "tenue" }, "Si actualizas, lo del archivo reemplaza lo que ya estaba en esos campos. Se crea un respaldo antes.")),
        [{ texto: "Cancelar", valor: false }, { texto: "Solo agregar nuevos", valor: "agregar" }, { texto: "Agregar y actualizar", tipo: "pri", valor: "actualizar" }]);
      if (!modo) { if (e.libro) await intentar(() => llamar("datos_descartar", e.ruta)); return; }
    }
    const r = await intentar(() => llamar("datos_aplicar", e.ruta, modo === "actualizar")); if (!r) return;
    const v = r.verificacion;
    if (v.faltan_candidatos || v.faltan_historial) {
      await modal("La carga quedó incompleta", h("div", {}, h("p", {}, `El archivo trae ${v.candidatos_archivo} candidatos y ${v.historial_archivo} entradas de historial. La app tiene ${v.candidatos_app} candidatos y ${v.historial_app} entradas de historial.`),
        h("p", {}, `Faltan ${v.faltan_candidatos} candidatos y ${v.faltan_historial} entradas de historial.`),
        h("p", { class: "tenue" }, `Versión ${r.version} · datos en ${r.carpeta}. Mándale una captura de esta ventana a quien te ayuda.`)), [{ texto: "Cerrar", tipo: "pri", valor: true }]);
    } else {
      toast(`${r.mensaje} Ahora hay ${v.candidatos_app} candidatos y ${v.historial_app} entradas de historial.`);
    }
    pagina.refrescar();
  }
  async function exportarJson() { const r = await intentar(() => llamar("datos_exportar")); if (r) toast(r.mensaje); }

  function pintarFranja(r) {
    const activos = cfg.activos.reduce((a, e) => a + (r.por_estado[e] || 0), 0);
    const items = [["", "Todos", r.todos], ["__activos", "En proceso", activos], ...cfg.estados.map((e) => [e, e, r.por_estado[e] || 0])];
    const max = Math.max(1, ...items.map((x) => x[2]));
    franja.replaceChildren(...items.map(([k, t, n]) => h("div", { class: "etapa" + (est.estado === k ? " sel" : ""), onclick: () => { est.estado = est.estado === k ? "" : k; pagina.refrescar(); } },
      h("b", {}, n), h("small", {}, t), h("div", { class: "bar", style: { width: (n / max * 100) + "%" } }))));
  }

  function pintarTabla(r) {
    if (!r.filas.length) { tabla.replaceChildren(r.todos ? sinFilas("Ningún candidato coincide con el filtro.") : h("div", { class: "vacio" }, h("p", {}, "Aún no hay candidatos."), h("p", { class: "tenue" }, "Si ya tienes el archivo de datos, elígelo aquí (no importa el nombre que tenga)."), h("button", { class: "btn pri", onclick: cargarJson }, "Cargar datos (JSON)"))); total.textContent = "0"; return; }
    const cab = ["Candidato", "Asistencia", "Estado", "Prueba", "Entrevista", "Resultado", "Grupo"];
    const cuerpo = r.filas.map((f) => h("tr", { class: "fila-nueva" + (f.id === est.id ? " sel" : ""), onclick: () => abrir(f.id) },
      h("td", { title: f.nombre }, h("b", {}, f.nombre), f.entrevista_hoy ? chip("Hoy", "av") : null, f.duplicado.length ? h("span", { class: "chip na", title: f.duplicado.join("\n") }, "Posible duplicado") : null, h("small", { class: "sub-nombre" }, f.puesto)),
      h("td", {}, chip(f.asistencia, claseAsist(f.asistencia))), h("td", {}, chip(f.estado, claseEstado(f.estado))),
      h("td", {}, fmtH(f.horario_prueba), " ", chipReag(f.reagendas.pruebas, "prueba")),
      h("td", {}, [fmtF(f.fecha_entrevista).slice(0, 5), fmtH(f.hora_entrevista)].filter(Boolean).join(" · "), " ", chipReag(f.reagendas.entrevistas, "entrevista")),
      h("td", { class: "opc" }, chipPct(f.comparable, cfg)), h("td", { class: "opc" }, f.grupo === "Pendiente de evaluar" ? h("span", { class: "tenue" }, f.hechas ? `Faltan ${f.falta.length}` : "Sin evaluar") : chip(f.grupo.split(":")[0], claseGrupo(f.grupo)))));
    tabla.replaceChildren(h("table", { class: "compacta" }, h("thead", {}, h("tr", {}, cab.map((c) => h("th", { class: ["Resultado", "Grupo"].includes(c) ? "opc" : "" }, c)))), h("tbody", {}, cuerpo)));
    total.textContent = `${r.total} de ${r.todos}`;
  }

  async function abrir(id) {
    est.id = id;
    const r = est.datos; const f = r && r.filas.find((x) => x.id === id);
    if (!f) { detalle.replaceChildren(h("div", { class: "vacio" }, "Elige un candidato para ver su ficha")); return; }
    $$("tbody tr", tabla).forEach((tr, i) => tr.classList.toggle("sel", r.filas[i] && r.filas[i].id === id));
    const fila = (t, v) => (v ? h("div", { class: "dato" }, h("small", {}, t), h("div", {}, v)) : null);
    const barrasP = h("div", { class: "mini-pruebas" }, cfg.pruebas.map(([k, n]) => h("div", { class: "mp" }, h("small", {}, CORTO[k]), chipPct(f.resultados[k], cfg))));
    const cierres = cfg.estados.filter((e) => e !== f.estado);
    const docsBox = h("div", { class: "docs-cand" }, h("small", {}, "Documentos"), esqueleto(2));
    const pintarDocs = (o) => {
      const filas = o.docs.map((d) => h("div", { class: "adj" }, h("span", { class: "n", title: d.nombre }, "📎 " + d.nombre),
        h("select", { onchange: (e) => intentar(() => llamar("candidato_doc_categoria", d.id, e.target.value)) }, o.categorias.concat(o.categorias.includes(d.categoria) ? [] : [d.categoria]).map((c) => h("option", { value: c, selected: c === d.categoria }, c))),
        h("button", { class: "btn sec peq", type: "button", onclick: () => intentar(() => llamar("abrir_archivo", d.archivo, null)) }, "Ver"),
        h("button", { class: "btn peligro peq", type: "button", onclick: async () => { if (!(await confirmar(`¿Quitar «${d.nombre}» de este candidato?`))) return; if (await intentar(() => llamar("candidato_doc_quitar", d.id))) cargarDocs(); } }, "Quitar")));
      const cat = h("select", {}, o.categorias.map((c) => h("option", { value: c }, c)));
      const agregar = h("button", { class: "btn sec peq", type: "button", onclick: async () => {
        const fs = await intentar(() => llamar("elegir_archivos", false, true)); if (!fs || !fs.length) return;
        const r = await intentar(() => llamar("candidato_docs_agregar", id, fs.map((x) => x.ruta), cat.value)); if (r) { pintarDocs(r); toast(fs.length === 1 ? "Documento agregado." : `${fs.length} documentos agregados.`); }
      } }, "+ Subir documentos");
      docsBox.replaceChildren(h("small", {}, `Documentos (${o.docs.length})`), ...filas, !o.docs.length ? h("div", { class: "nota", style: { padding: 0 } }, "Sin documentos") : null,
        h("div", { class: "adj" }, h("span", { class: "n tenue" }, "Tipo:"), cat, agregar));
    };
    const cargarDocs = () => intentar(() => llamar("candidato_docs", id), true).then((o) => { if (o && est.id === id) pintarDocs(o); });
    cargarDocs();
    const histBox = h("details", { class: "hist-det" }, h("summary", {}, "Historial de esta persona"), esqueleto(2));
    intentar(() => llamar("candidato_obtener", id), true).then((o) => { if (o && est.id === id) histBox.replaceChildren(h("summary", {}, `Historial de esta persona (${o.historial.length})`), lineaHistorial(o.historial)); });
    detalle.replaceChildren(
      h("div", { class: "det-cab" }, h("h2", {}, f.nombre), h("div", {}, chip(f.estado, claseEstado(f.estado)), " ", chip(f.puesto, ""), f.ronda ? chip(f.ronda + " ronda", "") : null)),
      h("div", { class: "det-cuerpo scroll" },
        h("div", { class: "resultado-grande" }, h("div", {}, h("small", {}, "Promedio comparable"), h("b", {}, pct(f.comparable))), h("div", {}, h("small", {}, "Posición"), h("b", {}, f.ranking ? "#" + f.ranking : "—")), h("div", {}, h("small", {}, "Grupo"), chip(f.grupo.split(":")[0] === "Pendiente de evaluar" ? "Sin grupo" : f.grupo, claseGrupo(f.grupo)))),
        barrasP,
        f.duplicado.length ? h("div", { class: "aviso-reag limite" }, h("b", {}, "⚠ Posible duplicado"), f.duplicado.map((t) => h("div", {}, t.replace(/^Posible duplicado:? ?/, "")))) : null,
        h("div", { class: "reag-ficha" }, h("small", {}, "Reagendas"), medidorReag(f.reagendas.pruebas, "prueba"), medidorReag(f.reagendas.entrevistas, "entrevista"), avisoReag(f.reagendas), histBox),
        docsBox,
        f.falta.length && f.hechas ? h("div", { class: "aviso-falta" }, "Falta registrar: " + f.falta.join(", ").toLowerCase()) : null,
        f.sugerencia ? h("div", { class: "sugerencia" }, h("span", {}, `Siguiente paso sugerido: ${f.sugerencia}`), h("button", { class: "btn pri peq", onclick: () => cambiarEstado(f, f.sugerencia) }, "Aplicar")) : null,
        fila("Teléfono", f.telefono), fila("Correo", f.correo), fila("Fuente", f.fuente), fila("Se postuló", fmtF(f.fecha_aplicacion)),
        fila("Prueba de habilidades", f.horario_prueba ? [fmtF(f.fecha_prueba), fmtH(f.horario_prueba)].filter(Boolean).join(" · ") : ""),
        fila("Entrevista", f.fecha_entrevista ? [fmtF(f.fecha_entrevista), fmtH(f.hora_entrevista)].filter(Boolean).join(" · ") : ""),
        fila("Firma de documentos", f.fecha_firma ? [fmtF(f.fecha_firma), fmtH(f.hora_firma)].filter(Boolean).join(" · ") : ""),
        fila("Motivo", f.motivo), fila("Observaciones", f.observaciones), fila("Pendientes por confirmar", f.pendientes),
        h("div", { class: "dato" }, h("small", {}, "Mover a"), h("div", { class: "mover" }, cierres.map((e) => h("button", { class: "btn sec peq", onclick: () => cambiarEstado(f, e) }, e))))),
      h("div", { class: "acciones" },
        h("button", { class: "btn pri", onclick: () => evaluar(f.id) }, "Evaluar"),
        h("button", { class: "btn sec", onclick: () => descargarPdf(f.id) }, "PDF"),
        h("button", { class: "btn sec", onclick: () => editar(f.id) }, "Editar"),
        h("button", { class: "btn peligro", onclick: () => eliminar(f) }, "Eliminar")));
  }

  async function cambiarEstado(f, nuevo) {
    if (!(await moverEstado(f, nuevo, cfg))) return;
    await pagina.refrescar(); abrir(f.id);
  }

  async function eliminar(f) {
    if (!(await confirmar(`¿Eliminar a ${f.nombre} y toda su evaluación? No se puede deshacer.`, "Eliminar candidato", true, "Eliminar"))) return;
    if ((await intentar(() => llamar("candidato_eliminar", f.id))) === undefined) return;
    toast("Candidato eliminado"); est.id = null; await pagina.refrescar();
    detalle.replaceChildren(h("div", { class: "vacio" }, "Elige un candidato para ver su ficha"));
  }

  async function editar(id) {
    const r = await intentar(() => llamar("candidato_obtener", id)); if (!r) return;
    const v = r.valores, ctl = {};
    const t = (k, ph) => (ctl[k] = h("input", { value: v[k] || "", placeholder: ph || "" }));
    const f = (k) => { const i = t(k); mascaraFecha(i); i.value = fmtF(v[k]) || ""; return i; };
    const hr = (k) => { const i = t(k, "15:00"); i.value = v[k] || ""; return i; };
    const sl = (k, ops) => (ctl[k] = selectDe(ops, v[k]));
    const motivo = (ctl.motivo = h("textarea", { value: v.motivo || "", placeholder: "Por qué no continúa" }));
    const cuerpo = h("div", { class: "rejilla" },
      campoF("Candidato", t("nombre"), { req: true, completo: true }), campoF("Puesto", sl("puesto", cfg.puestos)), campoF("Fuente", sl("fuente", cfg.fuentes)),
      campoF("Teléfono / WhatsApp", t("telefono", "5555 1234")), campoF("Correo", t("correo")),
      campoF("Fecha de aplicación", f("fecha_aplicacion")), campoF("Asistencia", sl("asistencia", cfg.asistencias)),
      campoF("Ronda", sl("ronda", cfg.rondas)), campoF("Estado", sl("estado", cfg.estados)),
      campoF("Fecha de la prueba", f("fecha_prueba")), campoF("Horario de la prueba", hr("horario_prueba")),
      campoF("Fecha de entrevista", f("fecha_entrevista")), campoF("Hora de entrevista", hr("hora_entrevista")),
      campoF("Fecha de firma de documentos", f("fecha_firma")), campoF("Hora de firma", hr("hora_firma")),
      campoF("Observaciones", (ctl.observaciones = h("textarea", { value: v.observaciones || "" })), { completo: true }),
      campoF("Pendientes por confirmar", (ctl.pendientes = h("textarea", { value: v.pendientes || "", style: { minHeight: "46px" } })), { completo: true }),
      campoF("Motivo del cierre", motivo, { completo: true }));
    const guardar = async (confirmarDup, reag) => {
      const vals = {}; for (const k in ctl) vals[k] = ctl[k].value;
      const r2 = await intentar(() => llamar("candidato_guardar", id, vals, !!confirmarDup, reag || null)); if (!r2) return false;
      if (r2.confirmar) { if (!(await confirmar(r2.confirmar + "\n\n¿Guardar de todos modos?", "Posible duplicado", false, "Guardar"))) return false; return guardar(true, reag); }
      if (r2.confirmar_reagenda) {
        const excede = r2.confirmar_reagenda.some((x) => x.excede);
        const decision = await modal(excede ? "Se pasa del máximo de reagendas" : "¿Es una reagenda?", h("div", {},
          h("p", {}, "Cambiaste la fecha u hora de una cita que ya estaba agendada:"),
          r2.confirmar_reagenda.map((x) => h("div", { class: "aviso-reag " + x.nivel, style: { marginBottom: "8px" } },
            h("b", {}, x.tipo === "prueba" ? "Prueba" : "Entrevista"), `: de ${x.anterior} a ${x.nueva}.`,
            h("div", {}, x.excede ? `Sería la reagenda ${x.total}, y el máximo permitido es ${x.maximo}. Pasa el límite.` : `Sería la reagenda ${x.total} de ${x.maximo} permitidas${x.total === x.maximo ? " (la última)" : ""}.`))),
          h("p", { class: "tenue" }, "Si solo corrigiste un error de escritura, elige «Es una corrección» y no se cuenta.")),
          [{ texto: "Cancelar", valor: false }, { texto: "Es una corrección", valor: "corregir" }, { texto: excede ? "Registrar de todos modos" : "Registrar reagenda", tipo: excede ? "peligro" : "pri", valor: "registrar" }]);
        if (!decision) return false; return guardar(true, decision);
      }
      (r2.avisos || []).forEach((a) => toast(a, "info")); toast(r2.reagendado && r2.reagendado.length ? "Candidato guardado y reagenda registrada" : "Candidato guardado"); est.id = r2.id; await pagina.refrescar(); abrir(r2.id); return true;
    };
    await modal(id ? "Editar candidato" : "Nuevo candidato", cuerpo, [{ texto: "Cancelar", valor: false }, { texto: "Guardar", tipo: "pri", valor: true, antes: async () => (await guardar()) }], { ancho: "720px" });
  }

  async function evaluar(id) { await abrirEvaluacion(id, cfg); await pagina.refrescar(); abrir(id); }

  let ultimo = 0;
  pagina.refrescar = async () => {
    const mi = ++ultimo;
    if (!est.datos) { tabla.replaceChildren(esqueleto(9)); }
    const r = await intentar(() => llamar("candidatos", est.buscar, est.estado, est.grupo)); if (!r || mi !== ultimo) return;
    if (est.reag) { const ok = { con: ["uso", "limite", "excedido"], limite: ["limite", "excedido"], excedido: ["excedido"] }[est.reag]; r.filas = r.filas.filter((f) => ok.includes(f.reagendas.nivel)); r.total = r.filas.length; }
    est.datos = r; pintarFranja(r); pintarTabla(r);
  };
  pagina.abrirRegistro = async (id) => {
    if (!est.datos || !est.datos.filas.some((x) => x.id === id)) { est.estado = ""; est.grupo = ""; selGrupo.value = ""; busca.value = ""; est.buscar = ""; est.id = id; await pagina.refrescar(); }
    abrir(id);
  };
  busca.addEventListener("input", debounce(() => { est.buscar = busca.value; pagina.refrescar(); }));
  selGrupo.addEventListener("change", () => { est.grupo = selGrupo.value; pagina.refrescar(); });
  selReag.addEventListener("change", () => { est.reag = selReag.value; pagina.refrescar(); });
  pagina.nuevoCon = async () => editar(null);
  const baseRef = pagina.refrescar;
  pagina.refrescar = async (o) => { await baseRef(o); if (est.id) abrir(est.id); };
  return pagina;
}

/* ---------- ventana de evaluación por criterios ---------- */
async function abrirEvaluacion(id, cfg) {
  const r = await intentar(() => llamar("evaluacion_obtener", id)); if (!r) return;
  const det = r.detalle, bloques = [];
  const resumen = h("div", { class: "resumen-eval" }, h("span", { class: "tenue" }, "Calificando…"));
  const calcular = debounce(async () => {
    const c = await intentar(() => llamar("evaluacion_calcular", det), true); if (!c) return;
    resumen.replaceChildren(h("div", {}, h("small", {}, "Promedio comparable (CV, ventas, simulación)"), h("b", {}, pct(c.comparable)), c.comparable === null ? h("small", { class: "tenue" }, " faltan: " + ["cv", "ventas", "simulacion"].filter((k) => c.resultados[k] === null).map((k) => cfg.pruebas.find((p) => p[0] === k)[1].toLowerCase()).join(", ")) : null),
      h("div", {}, chip(c.grupo, claseGrupo(c.grupo))));
    bloques.forEach((b, i) => { const k = cfg.pruebas[i][0]; b.pct.replaceChildren(chipPct(c.resultados[k], cfg)); });
  }, 120);
  const poner = {};
  const secciones = det.secciones.map((sec, i) => {
    const ch = h("span", {});
    const filas = sec.criterios.map((cr) => {
      const botones = [];
      poner[cr.criterio] = (n) => { cr.calificacion = n; botones.forEach((x, k) => x.classList.toggle("on", n === k)); };
      if (cr.maximo === 10) {
        const inp = h("input", { type: "number", min: 0, max: 10, step: 0.5, value: cr.calificacion ?? "", class: "num-eval", placeholder: "0–10" });
        inp.addEventListener("input", () => { cr.calificacion = inp.value === "" ? null : Number(inp.value); calcular(); });
        return h("div", { class: "ce" }, h("span", { class: "ct" }, cr.criterio), inp);
      }
      for (let n = 0; n <= 5; n++) {
        const b = h("button", { type: "button", class: "nt" + (cr.calificacion === n ? " on" : ""), onclick: () => { cr.calificacion = cr.calificacion === n ? null : n; botones.forEach((x, k) => x.classList.toggle("on", cr.calificacion === k)); calcular(); } }, n);
        botones.push(b);
      }
      return h("div", { class: "ce" }, h("span", { class: "ct" }, cr.criterio), h("div", { class: "notas" }, botones));
    });
    if (cfg.secciones[i].global) {
      const inp = h("input", { type: "number", min: 0, max: 10, step: 0.5, value: sec.global ?? "", class: "num-eval", placeholder: "0–10" });
      inp.addEventListener("input", () => { sec.global = inp.value === "" ? null : Number(inp.value); calcular(); });
      filas.push(h("div", { class: "ce global" }, h("span", { class: "ct" }, "Nota global sobre 10 (solo si no hay detalle por criterio)"), inp));
    }
    if (i === 0) {
      const info = h("div", { class: "nota-cv", style: { display: "none" } });
      const analizar = h("button", { type: "button", class: "btn sec peq", onclick: async () => {
        let origen = null;
        let r = await intentar(() => llamar("cv_analizar", id, null));
        if (r && r.sin_cv) {
          const f = await intentar(() => llamar("elegir_archivos", false, false)); if (!f || !f.length) return;
          origen = f[0].ruta; r = await intentar(() => llamar("cv_analizar", id, origen));
        }
        if (!r) return;
        r.criterios.forEach((c) => { if (poner[c.criterio] && c.nota !== null) poner[c.criterio](c.nota); });
        calcular();
        info.style.display = "";
        info.replaceChildren(h("b", {}, "Calificación sugerida con " + r.archivo + ". Puedes cambiar cualquier nota."),
          ...r.criterios.map((c) => h("div", {}, `${c.criterio.split(",")[0]}: `, h("b", {}, c.nota === null ? "sin nota" : c.nota + "/5"), " · " + c.motivo)));
      } }, "Analizar CV y sugerir notas");
      filas.unshift(h("div", { class: "ce" }, h("span", { class: "ct tenue" }, "Lee el CV guardado del candidato (o el que elijas) y llena las notas; se pueden cambiar a mano."), analizar), info);
    }
    const bloque = h("details", { class: "sec-eval", open: i === 0 }, h("summary", {}, h("b", {}, sec.nombre), ch), h("div", { class: "crits" }, filas));
    bloques.push({ pct: ch });
    return bloque;
  });
  const obs = h("textarea", { value: r.observaciones || "", placeholder: "Observaciones del evaluador" });
  const pen = h("textarea", { value: det.pendientes || "", placeholder: "Pendientes por confirmar", style: { minHeight: "46px" } });
  pen.addEventListener("input", () => { det.pendientes = pen.value; });
  const rec = h("input", { value: r.recomendacion || "", placeholder: "Recomendación (si está vacía se calcula sola)" });
  const cuerpo = h("div", { class: "eval" }, h("div", { class: "escala" }, cfg.escala), resumen, secciones, campoF("Observaciones", obs, {}), campoF("Pendientes por confirmar", pen, {}), campoF("Recomendación", rec, {}));
  calcular();
  let sugerencia = null;
  const ok = await modal(`Evaluación · ${r.nombre}`, cuerpo, [{ texto: "Cancelar", valor: false }, { texto: "Guardar evaluación", tipo: "pri", valor: true, antes: async () => {
    det.pendientes = pen.value;
    const g = await intentar(() => llamar("evaluacion_guardar", id, det, obs.value, rec.value, "", false)); if (!g) return false;
    sugerencia = g.sugerencia; toast("Evaluación guardada"); return true;
  } }], { ancho: "820px", fijo: true });
  if (ok && sugerencia && (await confirmar(`Según el resultado, lo recomendado es pasar a «${sugerencia}». ¿Aplicarlo ahora?`, "Siguiente paso", false, "Sí, aplicar")))
    await moverEstado({ id, nombre: r.nombre, fecha_entrevista: r.fecha_entrevista, hora_entrevista: r.hora_entrevista, fecha_firma: r.fecha_firma, hora_firma: r.hora_firma }, sugerencia, cfg);
}

/* ============================ MATRIZ Y RANKING ============================ */
async function paginaMatriz(m, ctx) {
  const cuerpo = h("div", { class: "scroll", style: { flex: 1 } }, skTabla());
  const filtro = h("select", {}, [["act", "Solo en proceso"], ["todos", "Todos"]].map(([v, t]) => h("option", { value: v }, t)));
  const bus = h("input", { placeholder: "Buscar candidato…" });
  const pagina = h("div", { class: "pagina" }, cabecera(m.titulo, "Resultados por prueba, promedio comparable y grupo. La posición se calcula sola", h("button", { class: "btn fan", onclick: () => pagina.refrescar() }, "Actualizar")),
    h("div", { class: "tarjeta", style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }, h("div", { class: "barra" }, bus, filtro, h("div", { class: "total", id: "mt-total" })), cuerpo));
  let datos = null;
  function pintar() {
    if (!datos) return;
    const q = bus.value.trim().toLowerCase(), act = filtro.value === "act";
    const filas = datos.filas.filter((f) => (!act || ["Nuevo", "En evaluación", "Entrevista", "Firma de documentos", "Finalizado"].includes(f.estado)) && (!q || f.nombre.toLowerCase().includes(q)));
    const cfg = datos;
    const falta = datos.faltan.filter((f) => !q || f.nombre.toLowerCase().includes(q));
    const celda = (v) => h("td", { class: "cel-p", style: v === null ? {} : { background: `color-mix(in srgb, ${v >= cfg.umbral_a ? "var(--ok)" : v >= cfg.umbral_b ? "var(--aviso)" : "var(--mal)"} ${Math.round(18 + v * 22)}%, transparent)` } }, v === null ? h("span", { class: "tenue" }, "—") : pct(v));
    const tabla = h("table", { class: "matriz" }, h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Candidato"), h("th", {}, "Estado"), datos.pruebas.map(([k, n]) => h("th", { title: n }, CORTO[k])), h("th", {}, "Comparable"), h("th", {}, "Grupo"), h("th", {}, "Recomendación"))),
      h("tbody", {}, filas.map((f) => h("tr", { class: "fila-nueva", onclick: () => ctx.ir("candidatos", { id: f.id }) },
        h("td", {}, f.ranking ? h("b", {}, f.ranking) : h("span", { class: "tenue" }, "—")), h("td", {}, h("b", {}, f.nombre)), h("td", {}, chip(f.estado, claseEstado(f.estado))),
        datos.pruebas.map(([k]) => celda(f.resultados[k])), h("td", {}, chipPct(f.comparable, cfg)),
        h("td", {}, f.grupo === "Pendiente de evaluar" ? h("span", { class: "tenue" }, "Pendiente") : chip(f.grupo.split(":")[0], claseGrupo(f.grupo))), h("td", { title: f.recomendacion }, f.recomendacion)))));
    cuerpo.replaceChildren(filas.length ? tabla : sinFilas("Sin candidatos para mostrar."),
      ...(falta.length ? [h("div", { class: "falta" }, h("h3", {}, `Falta registrar (${falta.length})`), h("p", { class: "tenue" }, "Candidatos en proceso con evaluación incompleta."), falta.map((f) => h("div", { class: "item click", onclick: () => ctx.ir("candidatos", { id: f.id }) }, h("span", { class: "n" }, f.nombre), h("span", { class: "s" }, f.falta.join(", ").toLowerCase()))))] : []));
    $("#mt-total").textContent = `${filas.length} candidatos`;
  }
  pagina.refrescar = async () => {
    if (!datos) cuerpo.replaceChildren(skTabla());
    const r = await intentar(() => llamar("matriz")); if (!r) return; datos = r; pintar();
  };
  bus.addEventListener("input", debounce(pintar)); filtro.addEventListener("change", pintar);
  return pagina;
}

/* ============================ REAGENDAS ============================ */
async function paginaReagendas(m, ctx) {
  const est = { filtro: "", buscar: "", abierto: null, datos: null };
  const franja = h("div", { class: "franja-etapas" });
  const cuerpo = h("div", { class: "scroll", style: { flex: 1 } }, skTabla());
  const busca = h("input", { placeholder: "Buscar candidato…" });
  const total = h("div", { class: "total" });
  const leyenda = h("div", { class: "leyenda-reag" });
  const pagina = h("div", { class: "pagina" },
    cabecera(m.titulo, "Cada vez que alguien cambia su prueba o entrevista, o se postula de nuevo, queda aquí",
      h("button", { class: "btn fan", onclick: () => pagina.refrescar() }, "Actualizar")),
    franja, h("div", { class: "tarjeta", style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }, h("div", { class: "barra" }, busca, leyenda, total), cuerpo));
  const OK = { "": ["uso", "limite", "excedido", "ninguna"], con: ["uso", "limite", "excedido"], limite: ["limite"], excedido: ["excedido"] };
  function pintar() {
    const r = est.datos; if (!r) return;
    const k = r.kpi;
    const items = [["", "Con historial", k.con_historial, ""], ["con", "Con reagendas", k.con_reagendas, "av"], ["limite", "En el límite", k.limite, "na"], ["excedido", "Pasaron el máximo", k.excedidos, "mal"]];
    const max = Math.max(1, ...items.map((x) => x[2]));
    franja.replaceChildren(...items.map(([v, t, n, c]) => h("div", { class: "etapa " + c + (est.filtro === v ? " sel" : ""), onclick: () => { est.filtro = est.filtro === v ? "" : v; pintar(); } },
      h("b", {}, n), h("small", {}, t), h("div", { class: "bar", style: { width: (n / max * 100) + "%" } }))));
    leyenda.replaceChildren(h("span", { class: "tenue" }, `Máximo permitido: prueba ${r.reagendas.pruebas}, entrevista ${r.reagendas.entrevistas} · `), h("span", { class: "chip av" }, "con margen"), " ", h("span", { class: "chip na" }, "en el límite"), " ", h("span", { class: "chip mal" }, "pasó el máximo"));
    const q = est.buscar.trim().toLowerCase();
    const filas = r.filas.filter((f) => OK[est.filtro].includes(f.reagendas.nivel) && (!q || f.nombre.toLowerCase().includes(q)));
    total.textContent = `${filas.length} de ${r.personas} personas`;
    if (!filas.length) { cuerpo.replaceChildren(r.filas.length ? sinFilas("Nadie coincide con el filtro.") : h("div", { class: "vacio" }, h("p", {}, "Aún no hay reagendas ni postulaciones repetidas."), h("p", { class: "tenue" }, "Si ya cargaste el archivo y esto sigue vacío, ve a Candidatos y usa «Cargar datos (JSON)»; al terminar te dirá qué faltó."))); return; }
    const cuerpoTabla = [];
    filas.forEach((f) => {
      const abierto = est.abierto === f.id;
      cuerpoTabla.push(h("tr", { class: "fila-nueva" + (abierto ? " sel" : ""), onclick: () => { est.abierto = abierto ? null : f.id; pintar(); } },
        h("td", {}, h("b", {}, f.nombre), h("small", { class: "sub-nombre" }, f.puesto)), h("td", {}, chip(f.estado, claseEstado(f.estado))),
        h("td", {}, chipReag(f.reagendas.pruebas, "prueba"), " ", f.prueba_vigente || f.reagendas.pruebas.n ? h("small", { class: "tenue" }, f.prueba_vigente) : h("span", { class: "tenue" }, "—")),
        h("td", {}, chipReag(f.reagendas.entrevistas, "entrevista"), " ", f.entrevista_vigente || f.reagendas.entrevistas.n ? h("small", { class: "tenue" }, f.entrevista_vigente) : h("span", { class: "tenue" }, "—")),
        h("td", {}, f.postulaciones), h("td", {}, h("span", { class: "chip " + NIVEL_REAG[f.reagendas.nivel][0] }, NIVEL_REAG[f.reagendas.nivel][1]))));
      if (abierto) cuerpoTabla.push(h("tr", { class: "detalle-reag" }, h("td", { colSpan: 6 }, avisoReag(f.reagendas), lineaHistorial(f.historial),
        h("button", { class: "btn sec peq", onclick: () => ctx.ir("candidatos", { id: f.id }) }, "Abrir su ficha"))));
    });
    cuerpo.replaceChildren(h("table", { class: "compacta" }, h("thead", {}, h("tr", {}, ["Candidato", "Estado", "Prueba", "Entrevista", "Postulaciones", "Nivel"].map((c) => h("th", {}, c)))), h("tbody", {}, cuerpoTabla)));
  }
  pagina.refrescar = async () => {
    if (!est.datos) cuerpo.replaceChildren(skTabla());
    const r = await intentar(() => llamar("reagendas_listar")); if (!r) return; est.datos = r; pintar();
  };
  busca.addEventListener("input", debounce(() => { est.buscar = busca.value; pintar(); }));
  return pagina;
}

/* ============================ RESUMEN DEL PROCESO ============================ */
/* ---- Agenda de hoy y mañana (Resumen) ---- */
const AGENDA = [
  { clave: "pruebas", ico: "📝", titulo: "Pruebas", ir: "etapa_pruebas" },
  { clave: "entrevistas", ico: "🎤", titulo: "Entrevistas", ir: "etapa_entrevistas" },
  { clave: "firmas", ico: "✍️", titulo: "Firma de documentos", ir: "etapa_firma" },
  { clave: "cumpleanos", ico: "🎂", titulo: "Cumpleaños", ir: "cumpleanos" },
  { clave: "actividades", ico: "📅", titulo: "Actividades", ir: "programacion" },
];

function tarjetasAgenda(a, ctx) {
  const abrir = (t) => {
    const lista = (dia, titulo) => h("div", {}, h("h3", { style: { margin: "0 0 6px" } }, `${titulo} · ${a[dia][t.clave].length}`),
      a[dia][t.clave].length ? a[dia][t.clave].map((x) => h("div", { class: "item" }, h("span", {}, t.ico),
        h("span", { class: "n" }, x.nombre), h("span", { class: "tenue" }, [x.hora, x.detalle].filter(Boolean).join(" · ")))) : h("div", { class: "tenue" }, "Nada programado."));
    const cuerpo = h("div", { style: { width: "min(460px,86vw)", display: "grid", gap: "14px" } }, lista("hoy", "Hoy"), lista("manana", "Mañana"));
    modal(`${t.ico} ${t.titulo}`, cuerpo, [{ texto: "Cerrar", valor: false }, { texto: "Ir a la sección", tipo: "pri", valor: true }]).then((v) => { if (v) ctx.ir(t.ir); });
  };
  return AGENDA.map((t) => h("button", { class: "agenda-it", onclick: () => abrir(t), title: "Ver el detalle" },
    h("span", { class: "ag-ico" }, t.ico), h("span", { class: "ag-tit" }, t.titulo),
    h("b", { class: "ag-hoy" }, a.hoy[t.clave].length), h("small", {}, "hoy"),
    h("span", { class: "ag-man" }, `Mañana: ${a.manana[t.clave].length}`)));
}

async function paginaProceso(m, ctx, general) {
  const raiz = h("div", { class: "grid-res" });
  const pagina = h("div", { class: "pagina" }, cabecera(m.titulo, general ? "Personas reales del proceso, reagendas y lo que hay que atender" : "Cómo va la convocatoria: personas, resultados y lo que sigue"), h("div", { class: "scroll", style: { flex: 1, paddingRight: "6px" } }, raiz));
  const kpi = (clase, ic, n, t, sub, ir) => h("div", { class: `tarjeta kpi ${clase}`, style: ir ? { cursor: "pointer" } : {}, onclick: ir }, h("div", { class: "ic" }, ic), h("div", {}, h("div", { class: "num", "data-n": n }, "0"), h("div", {}, t), h("small", {}, sub || "")));
  const anima = () => $$(".num[data-n]", raiz).forEach((n) => { const fin = Number(n.dataset.n), t0 = performance.now(); const paso = (t) => { const p = Math.min(1, (t - t0) / 450); n.textContent = Math.round(fin * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso); });
  const personal = (r) => {
    const g = r.graficas;
    return [
      h("div", { class: "s7" }, tarjeta(`Días de vacaciones por mes (${new Date().getFullYear()})`, columnas(g.vacaciones_mes.map((x) => ({ etiqueta: x.etiqueta, valores: [x.valor] })), { series: [{ nombre: "Días", color: "var(--c4)" }] }), { color: "c4", nota: `${r.tarjetas.vacaciones_anio} solicitudes este año` })),
      h("div", { class: "s5" }, tarjeta("Personal por departamento", barrasH(g.departamentos.map((x) => ({ etiqueta: x.etiqueta, valor: x.valor })), {}), { nota: `${r.tarjetas.empleados} empleados · ${r.tarjetas.amonestaciones} amonestaciones` })),
      h("div", { class: "s6" }, tarjeta("Ausencias por etapa", barrasH(g.ausencias.map((x) => ({ etiqueta: x.etiqueta, valor: x.valor })), {}), { nota: `${r.tarjetas.ausencias_abiertas} abiertas`, extra: h("button", { class: "btn fan peq", onclick: () => ctx.ir("ausencias") }, "Abrir") })),
      h("div", { class: "s6" }, tarjeta("Cumpleaños próximos", r.cumples.length ? r.cumples.map((c) => h("div", { class: "item" }, h("span", {}, "🎂"), h("span", { class: "n" }, c.nombre), h("span", { class: "s" }, `${c.fecha} (${c.dias === 0 ? "hoy" : c.dias === 1 ? "mañana" : "en " + c.dias + " días"})`))) : h("div", { class: "vacio", style: { padding: "14px" } }, `Sin cumpleaños en los próximos ${r.dias_cumple} días.`), { color: "c3" })),
      h("div", { class: "s6" }, tarjeta("Pendientes de completar", r.pendientes.total ? [r.pendientes.primeros.map((p) => h("div", { class: "item click", onclick: () => ctx.ir(p.tabla, { id: p.id }) }, h("span", { class: "n" }, p.referencia), h("span", { class: "s" }, p.modulo))), r.pendientes.total > 4 ? h("div", { class: "s", style: { color: "var(--sec)", paddingTop: "6px" } }, `y ${r.pendientes.total - 4} más`) : null] : h("div", { class: "vacio", style: { padding: "14px" } }, "Todo al día."), { color: "c2" }))];
  };
  pagina.refrescar = async () => {
    if (!raiz.children.length) raiz.replaceChildren(h("div", { class: "s12 agenda" }, ...Array.from({ length: 5 }, () => h("div", { class: "agenda-it" }, esqueleto(3)))), ...Array.from({ length: 4 }, () => h("div", { class: "tarjeta s3" }, esqueleto(3))));
    const cfg = await configSel();
    const [r, gen, ag] = await Promise.all([intentar(() => llamar("proceso")), general ? intentar(() => llamar("resumen")) : null, general ? intentar(() => llamar("agenda_resumen")) : null]); if (!r) return;
    const val = (lista, e) => (lista.find((x) => x.etiqueta === e) || { valor: 0 }).valor;
    const activos = ["Nuevo", "En evaluación", "Entrevista", "Firma de documentos"].reduce((a, e) => a + val(r.estados, e), 0);
    const embudo = ["Nuevo", "En evaluación", "Entrevista", "Firma de documentos", "Finalizado"].map((e) => ({ etiqueta: e, valor: val(r.estados, e) }));
    const cierres = ["Descartado", "Declinó"].map((e) => ({ etiqueta: e, valor: val(r.estados, e) }));
    const sinCero = (l) => l.filter((x) => x.valor > 0);
    raiz.replaceChildren(
      ...(ag ? [h("div", { class: "s12 agenda" }, ...tarjetasAgenda(ag, ctx))] : []),
      h("div", { class: "s3" }, kpi("", "👥", r.personas, "Personas", `${r.postulaciones} postulaciones · ${activos} en proceso`, () => ctx.ir("candidatos"))),
      h("div", { class: "s3" }, kpi("o", "📞", r.por_confirmar, "Por confirmar", "sin confirmar asistencia", () => ctx.ir("candidatos"))),
      h("div", { class: "s3" }, kpi("v", "⭐", val(r.grupos, "A: finalista"), "Grupo A", `${val(r.grupos, "B: con potencial")} en grupo B`, () => ctx.ir("matriz"))),
      h("div", { class: "s3" }, kpi("m", "✅", val(r.estados, "Finalizado"), "Finalizados", `${r.con_seis} con las 6 pruebas`)),
      h("div", { class: "s6" }, tarjeta("Embudo de selección", barrasH(embudo, { color: "var(--c1)" }), { nota: "Personas en cada etapa del proceso", extra: h("button", { class: "btn fan peq", onclick: () => ctx.ir("candidatos") }, "Ver candidatos") })),
      h("div", { class: "s6" }, tarjeta("Grupos por resultado", dona(sinCero(r.grupos).filter((x) => !x.etiqueta.startsWith("Pendiente")).map((x) => ({ etiqueta: x.etiqueta, valor: x.valor })), { centro: r.con_ranking }), { color: "c4", nota: "Solo con CV, ventas y simulación calificados" })),
      h("div", { class: "s6" }, tarjeta("Promedio por prueba", barrasH(r.promedio_pruebas.map((x, i) => ({ etiqueta: `${CORTO[cfg.pruebas[i][0]]} (${x.n})`, valor: x.valor || 0 })), { color: "var(--c1)", formato: (v) => fmtNum(v) + " %", max: 100 }), { color: "c3", nota: "Entre paréntesis, cuántos candidatos la tienen" })),
      h("div", { class: "s6" }, tarjeta("Próximas entrevistas", r.entrevistas_proximas.length ? r.entrevistas_proximas.map((e) => h("div", { class: "item" }, h("span", { class: "dot e" }), h("span", { class: "n" }, e.nombre), h("span", { class: "s" }, [fmtF(e.fecha), fmtH(e.hora)].filter(Boolean).join(" · ")))) : h("div", { class: "vacio", style: { padding: "14px" } }, "No hay entrevistas agendadas."), { color: "c2", nota: `Capacidad: ${cfg.capacidad.entrevistas_por_dia} por día, ${cfg.capacidad.entrevistas_horario}` })),
      h("div", { class: "s4" }, tarjeta("Puestos", dona(sinCero(r.puestos)), { nota: "Por puesto al que aplican" })),
      h("div", { class: "s4" }, tarjeta("Fuentes", dona(sinCero(r.fuentes)), { color: "c3", nota: "De dónde llegan" })),
      h("div", { class: "s4" }, tarjeta("Cierres", barrasH(cierres, { color: "var(--c2)" }), { color: "c2", nota: "No continúan en el proceso" })),
      h("div", { class: "s6" }, tarjeta("Asistencia", barrasH(sinCero(r.asistencias), {}), { nota: "Estado de confirmación de todos los candidatos" })),
      h("div", { class: "s6" }, tarjeta("Convocatorias", barrasH(sinCero(r.por_convocatoria), {}), { color: "c4", nota: "Candidatos por ciclo de publicidad" })),
      h("div", { class: "s6" }, tarjeta("Reagendas", barrasH(r.reagendas, { color: "var(--c2)" }), { color: "c2", nota: `Máximo: prueba ${cfg.reagendas.pruebas}, entrevista ${cfg.reagendas.entrevistas}`, extra: h("button", { class: "btn fan peq", onclick: () => ctx.ir("reagendas") }, "Ver reagendas") })),
      ...(gen ? personal(gen) : []));
    anima();
  };
  return pagina;
}

/* ============================ PROGRAMACIÓN ============================ */
async function paginaProgramacion(m, ctx) {
  const cfg = await configSel();
  const est = { fase: "", buscar: "", pend: true, vista: "lista", mes: null };
  const franja = h("div", { class: "franja-etapas embudo-prog" });
  const cont = h("div", { class: "scroll", style: { flex: 1 } });
  const bus = h("input", { placeholder: "Buscar actividad o responsable…" });
  const sp = h("input", { type: "checkbox", checked: true, style: { width: "auto" } });
  const tabs = h("div", { class: "tabs" }, [["lista", "Lista"], ["calendario", "Calendario"]].map(([k, t]) => h("button", { class: "tab" + (est.vista === k ? " on" : ""), "data-k": k, onclick: () => { est.vista = k; $$(".tab", tabs).forEach((b) => b.classList.toggle("on", b.dataset.k === k)); pagina.refrescar(); } }, t)));
  const total = h("div", { class: "total" });
  const pagina = h("div", { class: "pagina" }, cabecera(m.titulo, "Embudo aparte: publicidad → pruebas → entrevistas → documentos → firma → capacitación",
    h("button", { class: "btn pri", onclick: () => editar(null) }, "+ Nueva actividad")), franja,
    h("div", { class: "tarjeta", style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }, h("div", { class: "barra" }, tabs, bus, h("label", { class: "chk" }, sp, " Solo pendientes"), total), cont));

  function pintarFranja(r) {
    const max = Math.max(1, ...r.por_fase.map((x) => x.total));
    franja.replaceChildren(...r.por_fase.map((f, i) => h("div", { class: "etapa" + (est.fase === f.fase ? " sel" : ""), onclick: () => { est.fase = est.fase === f.fase ? "" : f.fase; pagina.refrescar(); } },
      h("small", {}, `${i + 1}. ${f.fase}`), h("b", {}, f.total - f.cerradas), h("small", {}, f.atrasadas ? `${f.atrasadas} atrasada${f.atrasadas > 1 ? "s" : ""}` : f.hoy ? `${f.hoy} hoy` : "al día"),
      f.atrasadas ? h("span", { class: "punto-mal" }) : null, h("div", { class: "bar", style: { width: (f.total / max * 100) + "%" } }))));
  }

  function lista(r) {
    if (!r.filas.length) { cont.replaceChildren(sinFilas("Sin actividades con ese filtro.")); return; }
    const filas = r.filas.map((a) => h("tr", { class: "fila-nueva" + (a.situacion === "Atrasada" ? " atrasado" : ""), onclick: () => editar(a.id) },
      h("td", {}, h("b", {}, fmtF(a.fecha_inicio)), a.fecha_fin && a.fecha_fin !== a.fecha_inicio ? h("small", { class: "tenue" }, " → " + fmtF(a.fecha_fin)) : null),
      h("td", { title: a.actividad }, a.actividad), h("td", { class: "opc" }, chip(a.fase, "")), h("td", {}, a.responsable), h("td", {}, chip(a.estado, a.estado === "Completada" ? "ok" : a.estado === "Sin reporte" ? "" : "av")), h("td", {}, chip(a.situacion, claseSit(a.situacion))),
      h("td", { onclick: (e) => e.stopPropagation() }, a.estado !== "Completada" ? h("button", { class: "btn sec peq", onclick: async () => { const rep = await preguntar("Reporte", "¿Cómo salió? (opcional)", a.reporte || "", true); if (rep === null) return; if ((await intentar(() => llamar("prog_estado", a.id, "Completada", rep))) !== undefined) { toast("Actividad completada"); pagina.refrescar(); } } }, "✓ Completar") : null)));
    cont.replaceChildren(h("table", { class: "compacta prog" }, h("thead", {}, h("tr", {}, ["Fecha", "Actividad", "Fase", "Responsable", "Estado", "Situación", ""].map((c) => h("th", { class: c === "Fase" ? "opc" : "" }, c)))), h("tbody", {}, filas)));
  }

  async function calendario() {
    const hoy = new Date(); if (!est.mes) est.mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
    const r = await intentar(() => llamar("calendario", est.mes)); if (!r) return;
    const [A, M] = r.mes.split("-").map(Number), primero = new Date(A, M - 1, 1), nDias = new Date(A, M, 0).getDate(), desfase = (primero.getDay() + 6) % 7;
    const celdas = [];
    for (let i = 0; i < desfase; i++) celdas.push(h("div", { class: "dia vacio-d" }));
    for (let d = 1; d <= nDias; d++) {
      const iso = `${A}-${String(M).padStart(2, "0")}-${String(d).padStart(2, "0")}`, info = r.dias[iso] || { actividades: [], entrevistas: [] }, dow = (desfase + d - 1) % 7;
      const lleno = info.entrevistas.length >= r.capacidad.entrevistas_por_dia;
      celdas.push(h("div", { class: "dia" + (iso === r.hoy ? " hoy" : "") + (dow > 4 ? " fin" : ""), onclick: () => verDia(iso, info) },
        h("div", { class: "num-dia" }, d), info.actividades.slice(0, 3).map((a) => h("div", { class: "ev f" + (cfg.fases.indexOf(a.fase) + 1) + (a.estado === "Completada" ? " hecho" : ""), title: a.texto }, a.texto)), info.actividades.length > 3 ? h("small", { class: "tenue" }, `+${info.actividades.length - 3} más`) : null,
        info.entrevistas.length ? h("div", { class: "ev ent" + (lleno ? " lleno" : "") }, `☏ ${info.entrevistas.length}/${r.capacidad.entrevistas_por_dia} entrevistas`) : null));
    }
    const mover = (n) => { const f = new Date(A, M - 1 + n, 1); est.mes = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`; calendario(); };
    cont.replaceChildren(h("div", { class: "cal-cab" }, h("button", { class: "btn sec peq", onclick: () => mover(-1) }, "‹"), h("b", {}, `${MESES[M - 1]} ${A}`), h("button", { class: "btn sec peq", onclick: () => mover(1) }, "›"), h("button", { class: "btn fan peq", onclick: () => { est.mes = null; calendario(); } }, "Hoy")),
      h("div", { class: "cal" }, DIAS_SEM.map((d) => h("div", { class: "cal-h" }, d)), celdas),
      h("div", { class: "cal-notas" }, h("h3", {}, "Notas del mes"), r.notas.length ? r.notas.map((n) => h("p", {}, n)) : h("p", { class: "tenue" }, "Sin notas."),
        h("p", { class: "tenue" }, `Pruebas: ${r.capacidad.pruebas_horario}. Capacidad ${r.capacidad.pruebas_por_hora} candidatos por hora. Entrevistas: ${r.capacidad.entrevistas_horario}, ${r.capacidad.entrevistas_por_dia} por día.`)));
    total.textContent = "";
  }

  function verDia(iso, info) {
    const cuerpo = h("div", {}, info.actividades.length ? info.actividades.map((a) => h("div", { class: "item click", onclick: () => { $$("#modales .velo").forEach((v) => v.cerrar && v.cerrar()); editar(a.id); } }, h("span", { class: "dot" }), h("span", { class: "n" }, a.texto), h("span", { class: "s" }, [a.responsable, a.estado].filter(Boolean).join(" · ")))) : h("p", { class: "tenue" }, "Sin actividades programadas."),
      info.entrevistas.length ? h("h3", { style: { marginTop: "14px" } }, "Entrevistas") : null, info.entrevistas.map((e) => h("div", { class: "item" }, h("span", { class: "dot e" }), h("span", { class: "n" }, e.nombre), h("span", { class: "s" }, fmtH(e.hora)))));
    modal(fmtF(iso), cuerpo, [{ texto: "Cerrar", tipo: "pri", valor: true }, { texto: "+ Actividad este día", valor: "nueva" }]).then((v) => { if (v === "nueva") editar(null, iso); });
  }

  async function editar(id, fecha) {
    const r = await intentar(() => llamar("prog_obtener", id)); if (!r) return;
    const v = r.valores; if (fecha && !id) v.fecha_inicio = fecha;
    const ctl = {};
    const f = (k) => { const i = h("input", { value: fmtF(v[k]) }); mascaraFecha(i); return (ctl[k] = i); };
    const dl = h("datalist", { id: "dl-resp" }, cfg.responsables.map((x) => h("option", { value: x })));
    const cuerpo = h("div", { class: "rejilla" }, dl,
      campoF("Actividad", (ctl.actividad = h("input", { value: v.actividad })), { req: true, completo: true }),
      campoF("Fecha de inicio", f("fecha_inicio"), { req: true }), campoF("Fecha final", f("fecha_fin")),
      campoF("Fase", (ctl.fase = selectDe(cfg.fases, v.fase))), campoF("Estado", (ctl.estado = selectDe(cfg.estados_act, v.estado))),
      campoF("Responsable", (ctl.responsable = h("input", { value: v.responsable, list: "dl-resp", placeholder: "JACKY Y ADRIANA" })), { completo: true }),
      campoF("Reporte", (ctl.reporte = h("textarea", { value: v.reporte })), { completo: true }), campoF("Notas", (ctl.notas = h("textarea", { value: v.notas, style: { minHeight: "46px" } })), { completo: true }));
    const botones = [{ texto: "Cancelar", valor: false }];
    if (id) botones.splice(1, 0, { texto: "Eliminar", tipo: "peligro", valor: "borrar" });
    botones.push({ texto: "Guardar", tipo: "pri", valor: true, antes: async () => {
      const vals = {}; for (const k in ctl) vals[k] = ctl[k].value;
      const g = await intentar(() => llamar("prog_guardar", id, vals)); if (!g) return false; toast("Actividad guardada"); return true;
    } });
    const res = await modal(id ? "Editar actividad" : "Nueva actividad", cuerpo, botones, { ancho: "640px" });
    if (res === "borrar" && (await confirmar("¿Eliminar esta actividad?", "Eliminar", true, "Eliminar")) && (await intentar(() => llamar("prog_eliminar", id))) !== undefined) toast("Actividad eliminada");
    pagina.refrescar();
  }

  pagina.refrescar = async () => {
    if (!cont.children.length) cont.replaceChildren(esqueleto(8));
    est.buscar = bus.value; est.pend = sp.checked;
    const r = await intentar(() => llamar("prog_listar", est.fase, est.buscar, est.pend)); if (!r) return;
    pintarFranja(r);
    if (est.vista === "lista") { lista(r); total.textContent = `${r.filas.length} actividades`; } else await calendario();
  };
  bus.addEventListener("input", debounce(() => pagina.refrescar())); sp.addEventListener("change", () => pagina.refrescar());
  return pagina;
}

/* ============================ EMBUDO DE SELECCIÓN: pruebas, entrevistas y firma ============================ */
async function paginaEtapa(m, ctx) {
  const cfg = await configSel();
  const pruebas = m.etapa === "pruebas", firma = m.etapa === "firma";
  const estados = pruebas ? ["Nuevo", "En evaluación"] : firma ? ["Firma de documentos"] : ["Entrevista"];
  const CF = firma ? "fecha_firma" : "fecha_entrevista", CH = firma ? "hora_firma" : "hora_entrevista";
  const sub = pruebas ? "Candidatos en la prueba de habilidades: se quedan aquí hasta tener una nota"
    : firma ? "Candidatos que ya pasaron la entrevista y van a firmar sus documentos" : "Candidatos con entrevista: fecha y hora agendadas";
  const est = { filtro: "", buscar: "", datos: null };
  const franja = h("div", { class: "franja-etapas" });
  const tabla = h("div", { class: "scroll", style: { flex: 1 } }, skTabla());
  const busca = h("input", { placeholder: "Buscar candidato…" });
  const total = h("div", { class: "total" });
  const hoy = new Date().toISOString().slice(0, 10);
  const pagina = h("div", { class: "pagina" },
    cabecera(m.titulo, sub, h("button", { class: "btn fan", onclick: () => pagina.refrescar() }, "Actualizar")),
    franja, h("div", { class: "tarjeta", style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }, h("div", { class: "barra" }, busca, total), tabla));
  const filtros = pruebas ? [["", "Todos"], ["sin", "Sin nota"], ["con", "Con nota"]] : [["", "Todos"], ["hoy", "Hoy"], ["prox", "Próximas"], ["sin", "Sin fecha"]];
  const pasa = (f, k) => {
    if (k === "sin") return pruebas ? !f.hechas : !f[CF];
    if (k === "con") return f.hechas > 0;
    if (k === "hoy") return f[CF] === hoy;
    if (k === "prox") return !!f[CF] && f[CF] > hoy;
    return true;
  };
  async function accion(f, fn) { if (await fn()) await pagina.refrescar(); }
  function pintar() {
    const r = est.datos; if (!r) return;
    const base = r.filas.filter((f) => estados.includes(f.estado));
    franja.replaceChildren(...filtros.map(([k, t]) => h("div", { class: "etapa" + (est.filtro === k ? " sel" : ""), onclick: () => { est.filtro = k; pintar(); } }, h("b", {}, base.filter((f) => pasa(f, k)).length), h("small", {}, t))));
    const q = est.buscar.trim().toLowerCase();
    let filas = base.filter((f) => pasa(f, est.filtro)).filter((f) => !q || f.nombre.toLowerCase().includes(q));
    filas = pruebas ? filas.sort((a, b) => (a.hechas ? 1 : 0) - (b.hechas ? 1 : 0) || (a.fecha_prueba || "9").localeCompare(b.fecha_prueba || "9") || a.nombre.localeCompare(b.nombre))
      : filas.sort((a, b) => (a[CF] || "9").localeCompare(b[CF] || "9") || (a[CH] || "").localeCompare(b[CH] || ""));
    total.textContent = `${filas.length} de ${base.length}`;
    if (!base.length) { tabla.replaceChildren(h("div", { class: "vacio" }, h("p", {}, `Nadie está en ${pruebas ? "la prueba de habilidades" : firma ? "firma de documentos" : "entrevista"}.`),
      h("p", { class: "tenue" }, pruebas ? "Los candidatos nuevos aparecen aquí hasta que pasan a entrevista o se descartan." : firma ? "Pasa a un candidato desde Entrevistas: se te pedirá la fecha y la hora de la firma." : "Pasa a un candidato desde Pruebas o Candidatos: se te pedirá la fecha y la hora."))); return; }
    if (!filas.length) { tabla.replaceChildren(sinFilas("Nadie coincide con el filtro.")); return; }
    const nombre = (f) => h("td", {}, h("b", {}, f.nombre), h("small", { class: "sub-nombre" }, f.puesto));
    const cab = pruebas ? ["Candidato", "Prueba agendada", "Notas", "Resultado", "Estado", ""] : [ "Candidato", firma ? "Firma" : "Entrevista", "Resultado", "Estado", ""];
    const botones = (f) => pruebas ? [
      h("button", { class: "btn pri peq", onclick: () => accion(f, async () => { await abrirEvaluacion(f.id, cfg); return true; }) }, "Evaluar"),
      h("button", { class: "btn sec peq", title: f.hechas ? "" : "Primero necesita una nota", onclick: () => accion(f, () => moverEstado(f, "Entrevista", cfg)) }, "Pasar a entrevista"),
      h("button", { class: "btn sec peq", onclick: () => descargarPdf(f.id) }, "PDF"),
      h("button", { class: "btn sec peq", onclick: () => accion(f, () => moverEstado(f, "Descartado", cfg)) }, "Descartar")]
      : firma ? [
        h("button", { class: "btn pri peq", onclick: () => accion(f, () => moverEstado(f, "Finalizado", cfg)) }, "Finalizar"),
        h("button", { class: "btn sec peq", onclick: () => accion(f, () => moverEstado(f, "Firma de documentos", cfg)) }, f[CF] ? "Reagendar" : "Agendar"),
        h("button", { class: "btn sec peq", onclick: () => descargarPdf(f.id) }, "PDF")]
      : [
        h("button", { class: "btn pri peq", onclick: () => accion(f, () => moverEstado(f, "Firma de documentos", cfg)) }, "Pasar a firma"),
        h("button", { class: "btn sec peq", onclick: () => accion(f, () => moverEstado(f, "Entrevista", cfg)) }, f[CF] ? "Reagendar" : "Agendar"),
        h("button", { class: "btn sec peq", onclick: () => accion(f, async () => { await abrirEvaluacion(f.id, cfg); return true; }) }, "Evaluar"),
        h("button", { class: "btn sec peq", onclick: () => descargarPdf(f.id) }, "PDF")];
    const juntar = (lista) => lista.flatMap((b, i) => (i ? [" ", b] : [b]));
    const fila = (f) => pruebas
      ? h("tr", { class: "fila-nueva" }, nombre(f), h("td", {}, [fmtF(f.fecha_prueba).slice(0, 5), fmtH(f.horario_prueba)].filter(Boolean).join(" · ") || h("span", { class: "tenue" }, "—")),
        h("td", {}, f.hechas ? `${f.hechas} de ${cfg.pruebas.length} pruebas` : h("span", { class: "tenue" }, "Sin evaluar")),
        h("td", {}, chipPct(f.comparable, cfg), f.grupo !== "Pendiente de evaluar" ? " " : "", f.grupo !== "Pendiente de evaluar" ? chip(f.grupo.split(":")[0], claseGrupo(f.grupo)) : null),
        h("td", {}, chip(f.estado, claseEstado(f.estado))), h("td", { style: { whiteSpace: "nowrap" } }, juntar(botones(f))))
      : h("tr", { class: "fila-nueva" + (f[CF] === hoy ? " cumple-hoy" : "") }, nombre(f),
        h("td", {}, f[CF] ? [fmtF(f[CF]), fmtH(f[CH])].filter(Boolean).join(" · ") : h("span", { class: "tenue" }, "Sin fecha"), " ", f[CF] === hoy ? chip("Hoy", "av") : null, firma ? null : chipReag(f.reagendas.entrevistas, "entrevista")),
        h("td", {}, chipPct(f.comparable, cfg)), h("td", {}, chip(f.estado, claseEstado(f.estado))), h("td", { style: { whiteSpace: "nowrap" } }, juntar(botones(f))));
    tabla.replaceChildren(h("table", { class: "compacta" }, h("thead", {}, h("tr", {}, cab.map((c) => h("th", {}, c)))), h("tbody", {}, filas.map(fila))));
  }
  pagina.refrescar = async () => { if (!est.datos) tabla.replaceChildren(skTabla()); const r = await intentar(() => llamar("candidatos", "", "", "")); if (!r) return; est.datos = r; pintar(); ctx.insignias && ctx.insignias(); };
  busca.addEventListener("input", debounce(() => { est.buscar = busca.value; pintar(); }));
  return pagina;
}
