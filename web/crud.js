"use strict";
/* ======= formulario genérico a partir del esquema ======= */
function crearForm(mod, ctx, idActual = () => null) {
  const entradas = {}, archivos = {};
  let adjuntos = [];
  let guia = "fecha_fin";
  const raiz = h("div", { class: "rejilla" });
  const opcionesDe = (c) => (ctx.listas.campos[mod.clave] || ctx.listas.campos[mod.tabla] || {})[c.clave] || c.opciones || [];

  function rellenarSelect(sel, lista, valor) {
    const v = valor ?? sel.value;
    sel.replaceChildren(h("option", { value: "" }, ""), ...lista.map((o) => h("option", { value: o }, o)));
    if (v && !lista.includes(v)) sel.append(h("option", { value: v }, v));
    sel.value = v || "";
  }
  function rellenarEmpleados(sel, valor) {
    const v = valor ?? sel.value;
    sel.replaceChildren(h("option", { value: "" }, "— elige —"), ...ctx.listas.empleados.map((e) => h("option", { value: String(e.id) }, e.nombre)));
    sel.value = v || "";
  }
  function pintarAdjuntos(caja) {
    caja.replaceChildren(...adjuntos.map((a, i) => h("div", { class: "adj" },
      h("span", { class: "n", title: a.nombre }, "📎 " + a.nombre),
      h("select", { onchange: (e) => { a.categoria = e.target.value; } }, ctx.listas.categorias.map((c) => h("option", { value: c, selected: c === a.categoria }, c))),
      h("button", { class: "btn sec peq", type: "button", onclick: () => intentar(() => llamar("abrir_archivo", a.archivo, a.origen)) }, "Ver"),
      h("button", { class: "btn peligro peq", type: "button", onclick: () => { adjuntos.splice(i, 1); pintarAdjuntos(caja); } }, "Quitar"))));
    if (!adjuntos.length) caja.append(h("div", { class: "nota", style: { padding: 0 } }, "Sin archivos"));
  }

  mod.campos.forEach((c) => {
    let ent, extra;
    const ancho = c.completo || c.tipo === "largo" || c.tipo === "archivo" || c.tipo === "adjuntos";
    if (c.tipo === "largo") ent = h("textarea", {});
    else if (c.tipo === "empleado") { ent = h("select", {}); rellenarEmpleados(ent); }
    else if (c.tipo === "opcion") { ent = h("select", {}); rellenarSelect(ent, opcionesDe(c)); }
    else if (c.tipo === "fecha") { ent = h("input", {}); mascaraFecha(ent); }
    else if (c.tipo === "diames") { ent = h("input", {}); mascaraDiaMes(ent); }
    else if (c.tipo === "archivo") {
      archivos[c.clave] = { actual: "", origen: null, nombre: "" };
      const etiqueta = h("span", { class: "n" }, "Sin archivo");
      const pinta = () => { const a = archivos[c.clave]; etiqueta.textContent = a.nombre || "Sin archivo"; etiqueta.parentNode.style.opacity = a.nombre ? 1 : .7; };
      extra = h("div", { class: "adj" }, etiqueta,
        h("button", { class: "btn sec peq", type: "button", onclick: async () => { const r = await intentar(() => llamar("elegir_archivos", !!c.pdf, false)); if (r && r.length) { Object.assign(archivos[c.clave], { origen: r[0].ruta, nombre: r[0].nombre }); pinta(); } } }, "Elegir…"),
        h("button", { class: "btn sec peq", type: "button", onclick: () => { const a = archivos[c.clave]; if (a.nombre) intentar(() => llamar("abrir_archivo", a.actual || null, a.origen)); } }, "Ver"),
        h("button", { class: "btn peligro peq", type: "button", onclick: () => { Object.assign(archivos[c.clave], { actual: "", origen: null, nombre: "" }); pinta(); } }, "Quitar"));
      extra.pinta = pinta;
    } else if (c.tipo === "adjuntos") {
      const caja = h("div", {}); extra = h("div", {}, caja, h("button", { class: "btn sec peq", type: "button", style: { marginTop: "8px" }, onclick: async () => {
        const r = await intentar(() => llamar("elegir_archivos", false, true));
        (r || []).forEach((f) => { if (adjuntos.some((x) => x.origen === f.ruta)) toast(`«${f.nombre}» ya estaba agregado.`); else adjuntos.push({ id: null, archivo: null, origen: f.ruta, nombre: f.nombre, categoria: ctx.listas.categorias[ctx.listas.categorias.length - 1] || "Otro" }); });
        pintarAdjuntos(caja);
      } }, "+ Agregar archivos"));
      extra.caja = caja; extra.pinta = () => pintarAdjuntos(caja);
      pintarAdjuntos(caja);
    } else ent = h("input", { autocomplete: "off" });
    if (ent) entradas[c.clave] = ent;
    const cuerpo = ent || extra;
    raiz.append(h("label", { class: "campo" + (ancho ? " completo" : ""), "data-k": c.clave }, h("span", { class: c.req ? "req" : "" }, c.etiqueta), h("span", { class: "x" }, cuerpo)));
    if (extra) archivos["__" + c.clave] = extra;
  });

  /* comportamientos propios de cada módulo */
  const pon = (k, v) => { if (entradas[k]) entradas[k].value = v; };
  const val = (k) => (entradas[k] ? entradas[k].value : "");
  if (mod.tabla === "vacaciones") {
    const saldo = h("div", { class: "campo completo saldo-vac", style: { display: "none" } });
    const destino = raiz.querySelector('[data-k="periodo_desde"]');
    if (destino) destino.before(saldo); else raiz.append(saldo);
    const pintarSaldo = debounce(async () => {
      const id = val("empleado_id");
      if (!id) { saldo.style.display = "none"; return; }
      const r = await intentar(() => llamar("vacaciones_saldo", id, val("fecha_inicio"), val("fecha_fin"), idActual()), true);
      if (!r) { saldo.style.display = "none"; return; }
      saldo.style.display = "";
      if (r.sin_ingreso) { saldo.replaceChildren(h("b", {}, "Saldo de vacaciones"), h("div", { class: "tenue" }, "El empleado no tiene una fecha de ingreso válida; no se pueden calcular sus periodos.")); return; }
      saldo.replaceChildren(h("b", {}, "Saldo de vacaciones"),
        h("div", {}, `Periodo vigente: ${r.vigente} · Días pendientes de gozar: `, h("b", {}, r.pendientes), ` · Solicitudes en espera: ${r.en_espera}`),
        r.cargo ? h("div", {}, "Al aprobarse, se cargaría a: " + r.cargo) : null,
        r.adelanto ? h("div", { class: "aviso-vac" }, `Se tomarían ${r.adelanto} días de un periodo que aún no inicia (adelanto de vacaciones).`) : null);
    }, 300);
    ["empleado_id", "fecha_inicio", "fecha_fin", "dias"].forEach((k) => { entradas[k].addEventListener("change", pintarSaldo); entradas[k].addEventListener("input", pintarSaldo); });
    mod.alCargar = pintarSaldo;
    const goce = debounce(async (origen) => {
      if (origen === "fecha_inicio") origen = guia; else guia = origen;
      const r = await intentar(() => llamar("calcular_goce", origen, { fecha_inicio: val("fecha_inicio"), dias: val("dias"), fecha_fin: val("fecha_fin"), fecha_regreso: val("fecha_regreso") }), true);
      if (r) Object.entries(r).forEach(([k, v]) => pon(k, v));
    }, 260);
    ["fecha_inicio", "dias", "fecha_fin", "fecha_regreso"].forEach((k) => entradas[k].addEventListener("input", () => goce(k)));
    entradas.empleado_id.addEventListener("change", async () => {
      const id = val("empleado_id"); if (!id) return;
      const aut = await intentar(() => llamar("autorizadores", id), true);
      if (aut) { rellenarSelect(entradas.autoriza, aut, aut[0] || ""); }
      const p = await intentar(() => llamar("sugerir_periodo", id, val("fecha_inicio"), val("fecha_solicitud"), false), true);
      if (p) Object.entries(p).forEach(([k, v]) => pon(k, v));
    });
    entradas.fecha_inicio.addEventListener("change", async () => {
      const p = await intentar(() => llamar("sugerir_periodo", val("empleado_id"), val("fecha_inicio"), val("fecha_solicitud"), false), true);
      if (p && !val("periodo_desde")) Object.entries(p).forEach(([k, v]) => pon(k, v));
    });
  }

  function poner(valores, adj) {
    mod.campos.forEach((c) => {
      const v = valores[c.clave];
      if (c.tipo === "archivo") { Object.assign(archivos[c.clave], v || { actual: "", origen: null, nombre: "" }); archivos["__" + c.clave].pinta(); }
      else if (c.tipo === "adjuntos") return;
      else if (entradas[c.clave].tagName === "SELECT" && c.tipo === "opcion") rellenarSelect(entradas[c.clave], opcionesDe(c), v ?? "");
      else entradas[c.clave].value = v ?? "";
    });
    if (adj !== undefined && adj !== null) { adjuntos = adj.map((a) => ({ ...a })); const e = archivos["__adjuntos"]; if (e) e.pinta(); }
    guia = "fecha_fin";
    if (mod.alCargar) mod.alCargar();
  }
  function leer() {
    const v = {};
    mod.campos.forEach((c) => { if (c.tipo === "archivo") v[c.clave] = { ...archivos[c.clave] }; else if (c.tipo !== "adjuntos") v[c.clave] = entradas[c.clave].value; });
    return { valores: v, adjuntos: mod.campos.some((c) => c.tipo === "adjuntos") ? adjuntos.map((a) => ({ ...a })) : null };
  }
  function refrescarListas() {
    mod.campos.forEach((c) => {
      if (c.tipo === "empleado") rellenarEmpleados(entradas[c.clave]);
      else if (c.tipo === "opcion" && entradas[c.clave].tagName === "SELECT") rellenarSelect(entradas[c.clave], opcionesDe(c));
    });
  }
  enterSiguiente(raiz);
  return { el: raiz, poner, leer, refrescarListas, entradas };
}

/* ======= página CRUD ======= */
async function paginaCrud(mod, ctx, opciones = {}) {
  const sinForm = mod.formulario === false;
  const st = { id: null, busca: "", persona: null, etapa: null, filas: [] };
  const form = sinForm ? null : crearForm(mod, ctx, () => st.id);
  const titulo = h("h3", {}, "Nuevo registro");
  const tbody = h("tbody"), total = h("span", { class: "total" });
  const buscador = h("input", { placeholder: "Buscar…", oninput: debounce(() => { st.busca = buscador.value; cargarLista(); }, 200) });
  const franja = mod.tabla === "ausencias" ? h("div", { class: "franja-etapas" }) : null;
  const personaSel = mod.persona ? h("select", { style: { width: "220px" }, onchange: () => { st.persona = personaSel.value ? Number(personaSel.value) : null; informeBtn.style.display = st.persona ? "" : "none"; cargarLista(); } }) : null;
  const informeBtn = h("button", { class: "btn sec", style: { display: "none" }, onclick: () => abrirInforme(mod, st.persona) }, "Ver informes");

  const btn = (a, ejecutar, peq) => h("button", { class: (peq ? "peq " : "") + "btn " + (a.tipo === "pri" ? "pri" : a.tipo === "peligro" ? "peligro" : a.tipo === "fan" ? "fan" : "sec"), onclick: () => ejecutar(a) }, a.texto);
  const NECESITA_ID = ["eliminar", "avanzar_ausencia", "aprobar_vacacion", "rechazar_vacacion"];
  const GUARDAR_ANTES = ["crear_solicitud", "crear_constancia", "crear_carta", "avanzar_ausencia"];

  async function cargarLista(seleccionar) {
    const r = await intentar(() => llamar("listar", mod.clave, st.busca, st.persona, st.etapa));
    if (!r) return;
    st.filas = r.filas;
    tbody.replaceChildren(...r.filas.map((f, i) => {
      const tr = h("tr", { class: "fila-nueva" + (f.atrasado ? " atrasado" : "") + (f.id === st.id ? " sel" : ""), style: { animationDelay: Math.min(i, 12) * 12 + "ms" }, "data-id": f.id, onclick: () => abrir(f.id) },
        f.celdas.map((c, k) => h("td", { title: c }, celda(mod.columnas[k].clave, c))));
      return tr;
    }));
    if (!r.filas.length) tbody.append(h("tr", {}, h("td", { colSpan: mod.columnas.length, class: "vacio" }, "No hay registros que mostrar.")));
    total.textContent = `${r.total} registro${r.total !== 1 ? "s" : ""}` + (st.etapa ? ` · filtrado: ${st.etapa}` : "");
    if (franja && r.franja) pintarFranja(r.franja);
    if (seleccionar) abrir(seleccionar, true);
  }
  function celda(k, v) {
    if (!v) return (k === "adjuntos" || k.startsWith("archivo")) ? h("span", { class: "chip av" }, "Pendiente") : "";
    if (k === "adjuntos" || k.startsWith("archivo")) return h("span", { class: "chip ok" }, "✓ " + v);
    if (k === "situacion") return h("span", { class: "chip " + (v.startsWith("Atras") ? "mal" : v === "Hoy" ? "av" : v === "Asistió" || v === "Realizada" ? "ok" : "") }, v);
    if (k === "estado" && mod.tabla === "vacaciones") return h("span", { class: "chip " + (v === "Aprobada" ? "ok" : v === "Rechazada" ? "mal" : "av") }, v);
    if (k === "etapa" || k === "resultado") return h("span", { class: "chip" }, v);
    return v;
  }
  function pintarFranja(f) {
    const max = Math.max(1, f.total);
    franja.replaceChildren(...f.etapas.map(([e, n]) => h("div", { class: "etapa" + (st.etapa === e ? " sel" : ""), onclick: () => { st.etapa = st.etapa === e ? null : e; cargarLista(); } },
      h("b", {}, n), h("small", {}, e), h("div", { class: "bar", style: { width: (n / max * 100) + "%" } }))));
  }

  async function abrir(id, sinMarcar) {
    st.id = id;
    $$("tbody tr", tbody).forEach((tr) => tr.classList.toggle("sel", Number(tr.dataset.id) === id));
    if (sinForm) return;
    const r = await intentar(() => llamar("obtener", mod.clave, id));
    if (!r) return;
    titulo.textContent = "Editando registro";
    form.poner(r.valores, r.adjuntos);
  }
  async function nuevo(valores, heredar) {
    st.id = null;
    $$("tbody tr", tbody).forEach((tr) => tr.classList.remove("sel"));
    if (sinForm) return;
    const r = await intentar(() => llamar("nuevo", mod.clave));
    if (!r) return;
    titulo.textContent = "Nuevo registro";
    form.poner({ ...r.valores, ...(valores || {}) }, heredar || r.adjuntos);
    const p = $("input,select,textarea", form.el); if (p) p.focus();
  }
  async function guardar(silencio) {
    const { valores, adjuntos } = form.leer();
    const r = await intentar(() => llamar("guardar", mod.clave, st.id, valores, adjuntos));
    if (!r) return null;
    st.id = r.id; titulo.textContent = "Editando registro";
    form.poner(r.valores, r.adjuntos);
    if (!silencio) toast("Guardado.");
    await cargarLista(); ctx.insignias();
    return r.id;
  }
  async function procesar(res) {
    if (!res) return;
    if (res.mensaje) toast(res.mensaje, "info");
    if (res.limpiar) { await nuevo(); await cargarLista(); }
    if (res.recargar) await cargarLista(res.recargar);
    if (res.documento) ctx.ir("documentos", { ruta: res.documento });
    if (res.navegar) await navegar(res.navegar);
    ctx.insignias();
  }
  async function navegar(n) {
    ctx.ir(n.modulo, { id: n.id, valores: n.valores, heredar: n.heredar });
  }
  async function ejecutar(a) {
    const id = a.id;
    if (NECESITA_ID.includes(id) && st.id === null && !(GUARDAR_ANTES.includes(id) && !sinForm)) { toast("Selecciona primero un registro de la lista.", "info"); return; }
    if (GUARDAR_ANTES.includes(id)) { const g = await guardar(true); if (!g) return; }
    if (id === "eliminar") {
      if (!(await confirmar("¿Eliminar este registro?", "Eliminar", true, "Eliminar"))) return;
      const r = await intentar(() => llamar("eliminar", mod.clave, st.id)); if (!r) return;
      toast("Registro eliminado."); await nuevo(); await cargarLista(); ctx.insignias(); return;
    }
    let extra = {};
    if (["descartar", "descartar_registro"].includes(id)) {
      const m = await preguntar("Descartar candidato", "Motivo por el que no continúa (opcional).\nPasará a la sección No aprobados:", "", true);
      if (m === null) return; extra = { motivo: m };
    }
    if (id === "rechazar_vacacion") {
      const m = await preguntar("Rechazar solicitud", "Motivo del rechazo (obligatorio):", "", true);
      if (m === null) return; extra = { motivo: m };
    }
    await procesar(await intentar(() => llamar("accion", mod.clave, id, st.id, extra)));
  }

  const barraAcc = h("div", { class: "acciones" }, (mod.acciones || []).map((a) => btn(a, ejecutar)));
  const cab = h("div", { class: "cab" }, h("div", {}, h("h1", {}, mod.titulo), h("p", {}, mod.sub)),
    h("div", { class: "acc" }, personaSel, informeBtn, (mod.cabecera || []).map((a) => btn(a, ejecutar)), sinForm ? null : h("button", { class: "btn pri", onclick: () => { nuevo(); toast("Formulario nuevo: completa los datos y pulsa Guardar.", "info"); } }, "+ Nuevo")));
  const lista = h("div", { class: "tarjeta lista" }, 
    h("div", { class: "barra" }, buscador, total),
    h("div", { class: "scroll", style: { flex: 1 } }, h("table", {}, h("thead", {}, h("tr", {}, mod.columnas.map((c) => h("th", {}, c.titulo)))), tbody)),
    sinForm ? barraAcc : null);
  const panel = sinForm ? null : h("div", { class: "tarjeta form c2" }, 
    h("div", { class: "tit" }, titulo), h("div", { class: "scroll int", style: { flex: 1 } }, form.el),
    h("div", { class: "acciones" }, h("button", { class: "btn pri", onclick: () => guardar() }, "Guardar"), h("button", { class: "btn sec", onclick: () => nuevo() }, "Limpiar"),
      st.id === null ? null : null, h("button", { class: "btn peligro", onclick: () => ejecutar({ id: "eliminar" }) }, "Eliminar"), ...(mod.acciones || []).map((a) => btn(a, ejecutar, true))));
  const pagina = h("div", { class: "pagina" }, cab, franja, h("div", { class: "cuerpo" }, lista, panel));
  pagina.refrescar = async () => {
    ctx.listas = await llamar("listas"); if (form) { form.refrescarListas(); }
    if (personaSel) {
      const ps = await llamar("personas");
      const v = personaSel.value;
      personaSel.replaceChildren(h("option", { value: "" }, "Todas las personas"), ...ps.map((p) => h("option", { value: p.id }, p.nombre)));
      personaSel.value = ps.some((p) => String(p.id) === v) ? v : "";
      st.persona = personaSel.value ? Number(personaSel.value) : null; informeBtn.style.display = st.persona ? "" : "none";
    }
    await cargarLista();
    if (!sinForm && st.id === null) await nuevo();
  };
  pagina.guardar = () => (form ? guardar() : null);
  pagina.abrirRegistro = async (id) => { await cargarLista(); await abrir(id); const tr = $(`tr[data-id="${id}"]`, tbody); if (tr) tr.scrollIntoView({ block: "center" }); };
  pagina.nuevoCon = async (valores, heredar) => { await cargarLista(); await nuevo(valores, heredar); };
  pagina.cargarLista = cargarLista;
  return pagina;
}

/* ======= informes por persona ======= */
async function abrirInforme(mod, personaInicial) {
  const personas = await llamar("personas");
  const sel = h("select", { style: { width: "220px" } }, h("option", { value: "" }, "Todas las personas"), personas.map((p) => h("option", { value: p.id, selected: p.id === personaInicial }, p.nombre)));
  const desde = h("input", { style: { width: "130px" } }), hasta = h("input", { style: { width: "130px" } });
  mascaraFecha(desde); mascaraFecha(hasta);
  const tabla = h("div", { class: "scroll", style: { maxHeight: "52vh", border: "1px solid var(--borde)", borderRadius: "10px" } });
  const sub = h("div", { class: "nota", style: { padding: "8px 0" } });
  const args = () => [mod.tabla, sel.value ? Number(sel.value) : null, desde.value, hasta.value];
  const actualizar = async () => {
    tabla.replaceChildren(esqueleto(4));
    const r = await intentar(() => llamar("informe", ...args()));
    if (!r) { tabla.replaceChildren(); return; }
    sub.textContent = r.subtitulo;
    tabla.replaceChildren(h("table", {}, h("thead", {}, h("tr", {}, r.columnas.map((c) => h("th", {}, c)))), h("tbody", {}, r.filas.map((f) => h("tr", {}, f.map((c) => h("td", { title: c }, c))))), r.filas.length ? null : h("tbody", {}, h("tr", {}, h("td", { colSpan: r.columnas.length, class: "vacio" }, "Sin registros con esos filtros")))));
  };
  [sel, desde, hasta].forEach((x) => x.addEventListener("change", actualizar));
  const acc = async (n, extra) => { const r = await intentar(() => llamar(n, ...args(), ...(extra || []))); if (r) toast(r.mensaje); };
  const cont = h("div", { style: { width: "min(980px,92vw)" } }, h("div", { style: { display: "flex", gap: "10px", alignItems: "flex-end", flexWrap: "wrap" } },
    h("label", { class: "campo" }, "Persona", h("span", { class: "x" }, sel)), h("label", { class: "campo" }, "Desde", h("span", { class: "x" }, desde)), h("label", { class: "campo" }, "Hasta", h("span", { class: "x" }, hasta))), sub, tabla);
  actualizar();
  await modal("Informes · " + mod.titulo, cont, [
    { texto: "Exportar a Excel", valor: null, antes: async () => { await acc("informe_excel"); return false; } },
    { texto: "Copiar imagen", valor: null, antes: async () => { await acc("informe_imagen", ["copiar"]); return false; } },
    { texto: "Guardar imagen", valor: null, antes: async () => { await acc("informe_imagen", ["guardar"]); return false; } },
    { texto: "Cerrar", tipo: "pri", valor: true }], { fijo: true });
}
