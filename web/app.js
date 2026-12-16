"use strict";
const ctx = { listas: null, modulos: [], paginas: {}, actual: null, ir: null, insignias: null, refrescarListas: null };
const ICONOS = { resumen: "🏠", candidatos: "👥", programacion: "🗓️", matriz: "📊", reagendas: "🔁", etapa_pruebas: "📝", etapa_entrevistas: "🎤", etapa_firma: "✍️", empleados: "🧑‍💼", cumpleanos: "🎂", amonestaciones: "⚠️", vacaciones: "🏖️", vac_historial: "📆", memorandums: "✉️", requisiciones: "🛒", ausencias: "🕒", documentos: "📄", contratos: "📑", pendientes: "⏳", respaldos: "💾", configuracion: "⚙️" };

async function arrancar() {
  await esperarPuente();
  const ini = await intentar(() => llamar("inicio"));
  if (!ini) { $("#contenido").append(h("div", { class: "vacio" }, "No se pudo iniciar la aplicación.")); return; }
  if (ini.alerta_base) { await alertaBase(ini.alerta_base); return; }
  ctx.modulos = ini.modulos;
  ctx.listas = await llamar("listas");
  const modo = await intentar(() => llamar("modo"), true);
  aplicarModo(modo || "claro");
  construirNav(ini);
  ctx.refrescarListas = () => {};
  ctx.ir = ir; ctx.insignias = insignias;
  $("#btn-modo").onclick = async () => { const nuevo = document.body.classList.contains("oscuro") ? "claro" : "oscuro"; aplicarModo(nuevo); intentar(() => llamar("modo", nuevo), true); };
  $("#btn-act").onclick = () => buscarActualizacion(ini);
  document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); const p = ctx.paginas[ctx.actual]; if (p && p.guardar) p.guardar(); } });
  await ir("resumen");
  insignias();
  avisarCargaAutomatica();
  setTimeout(avisarCumpleanos, 900);
  intentar(() => llamar("listo"), true);
  if (ini.novedades) setTimeout(() => mostrarNovedades(ini.novedades), 500);
  if (ini.puede_actualizar) setTimeout(() => buscarActualizacion(ini, true), 2500);
}

async function alertaBase(a) {
  document.body.append(h("div", { class: "vacio" }, esqueleto(2)));
  const botones = [{ texto: "Cerrar la aplicación", valor: "cerrar" }, { texto: "Elegir un archivo…", valor: "archivo" }];
  if (a.hay_copias) botones.push({ texto: "Restaurar el último respaldo", tipo: "pri", valor: "ultimo" });
  for (;;) {
    const r = await modal("Base de datos dañada", `Se detectó un problema en la base de datos:\n${a.error}\n\nPuedes restaurar una copia. La base actual se conserva como copia de seguridad.`, botones, { fijo: true });
    let res;
    if (r === "ultimo") res = await intentar(() => llamar("respaldo_restaurar_ultimo"));
    else if (r === "archivo") { const f = await intentar(() => llamar("respaldo_elegir_archivo")); if (f) res = await intentar(() => llamar("respaldo_restaurar", f)); else continue; }
    else { await intentar(() => llamar("cerrar"), true); return; }
    if (res) { await avisar(res.mensaje + "\nVuelve a abrir la aplicación.", "Restaurar"); await intentar(() => llamar("cerrar"), true); return; }
  }
}

function aplicarModo(m) {
  document.body.classList.toggle("oscuro", m === "oscuro");
  $("#ico-modo").textContent = m === "oscuro" ? "☀" : "☾";
  $("#btn-modo span:last-child").textContent = m === "oscuro" ? "Modo claro" : "Modo oscuro";
}

function construirNav(ini) {
  const nav = $("#nav"); let grupo = null;
  ctx.modulos.forEach((m) => {
    if (m.grupo && m.grupo !== grupo) { grupo = m.grupo; nav.append(h("div", { class: "grupo", "data-g": grupo }, grupo)); }
    nav.append(h("button", { class: "nav-item", "data-k": m.clave, "data-g": m.grupo || "", onclick: () => ir(m.clave) }, h("span", { class: "ico" }, ICONOS[m.clave] || "•"), h("span", {}, m.titulo), h("span", { class: "insignia", id: "ins-" + m.clave, style: { display: "none" } })));
  });
  nav.append(h("div", { class: "nav-vacio", id: "nav-vacio", style: { display: "none" } }, "Sin resultados"));
  const caja = h("input", { placeholder: "Buscar sección…", autocomplete: "off" });
  caja.addEventListener("input", () => {
    const q = caja.value.trim().toLowerCase(); let hay = false;
    $$(".nav-item[data-k]", nav).forEach((b) => { const ok = !q || b.textContent.toLowerCase().includes(q); b.style.display = ok ? "" : "none"; if (ok) hay = true; });
    $$(".grupo", nav).forEach((g) => { g.style.display = $$(`.nav-item[data-g="${g.dataset.g}"]`, nav).some((b) => b.style.display !== "none") ? "" : "none"; });
    $("#nav-vacio").style.display = hay ? "none" : "";
  });
  $("#lateral .marca").after(h("div", { class: "buscador" }, h("span", {}, "🔍"), caja));
  $("#txt-act").textContent = "Buscar actualizaciones · v" + ini.version;
}

async function crearPagina(m) {
  switch (m.tipo) {
    case "resumen": return paginaProceso(m, ctx, true);
    case "candidatos": return paginaCandidatos(m, ctx);
    case "matriz": return paginaMatriz(m, ctx);
    case "reagendas": return paginaReagendas(m, ctx);
    case "cumpleanos": return paginaCumpleanos(m, ctx);
    case "contratos": return paginaContratos(m, ctx);
    case "memorandums": return paginaMemorandums(m, ctx);
    case "requisiciones": return paginaRequisiciones(m, ctx);
    case "vac_historial": return paginaVacHistorial(m, ctx);
    case "etapa": return paginaEtapa(m, ctx);
    case "programacion": return paginaProgramacion(m, ctx);
    case "documentos": return paginaDocumentos(ctx);
    case "pendientes": return paginaPendientes(ctx);
    case "respaldos": return paginaRespaldos(ctx);
    case "configuracion": return paginaConfiguracion(ctx);
    default: return paginaCrud(m, ctx);
  }
}

let navegando = false;
async function ir(clave, opciones = {}) {
  if (navegando) return;
  navegando = true;
  try {
    const previa = ctx.paginas[ctx.actual];
    if (previa && ctx.actual !== clave && previa.puedeSalir && !(await previa.puedeSalir())) return;
    const m = ctx.modulos.find((x) => x.clave === clave);
    if (!m) return;
    if (!ctx.paginas[clave]) ctx.paginas[clave] = await crearPagina(m);
    const pagina = ctx.paginas[clave];
    if (ctx.actual !== clave) { $("#contenido").replaceChildren(pagina); pagina.style.animation = "none"; void pagina.offsetWidth; pagina.style.animation = ""; }
    ctx.actual = clave;
    $$(".nav-item[data-k]").forEach((b) => b.classList.toggle("activo", b.dataset.k === clave));
    ctx.listas = await llamar("listas"); ctx.refrescarListas();
    await pagina.refrescar(opciones);
    if (opciones.id && pagina.abrirRegistro) await pagina.abrirRegistro(opciones.id);
    if (opciones.valores && pagina.nuevoCon) await pagina.nuevoCon(opciones.valores, opciones.heredar);
  } finally { navegando = false; }
}

async function avisarCargaAutomatica() {
  const r = await intentar(() => llamar("datos_automaticos"), true);
  if (!r || !r.length) {
    const e = await intentar(() => llamar("datos_estado"), true);
    if (e && !e.candidatos) toast("Aún no hay datos. En Candidatos usa «Cargar datos (JSON)» para elegir el archivo.", "error");
    return;
  }
  r.forEach((x) => {
    if (x.error) toast(`No se pudo cargar ${x.archivo}: ${x.error}`, "error");
    else if (x.candidatos || x.programacion) toast(`Datos cargados: ${x.candidatos} candidatos y ${x.programacion} actividades nuevas.`);
  });
  if (r.some((x) => x.candidatos || x.programacion)) { ctx.paginas = {}; }
}

async function avisarCumpleanos() {
  const r = await intentar(() => llamar("cumpleanos_avisos", true), true);
  if (!r || !r.mostrar) return;
  const cont = h("div", { class: "avisos-cumple" }, r.avisos.map((p) => h("div", { class: "aviso-cumple" + (p.dias === 0 ? " hoy" : "") },
    h("span", { class: "ic" }, p.dias === 0 ? "🎂" : "🎈"),
    h("span", {}, h("b", {}, p.dias === 0 ? "Hoy cumple años " : p.dias === 1 ? "Mañana cumple años " : `En ${p.dias} días cumple años `), p.nombre, p.anios ? ` (${p.anios} años)` : "", h("small", { class: "tenue" }, ` · ${p.fecha}`)))));
  const ir = await modal("Cumpleaños cercanos", cont, [{ texto: "Cerrar", valor: false }, { texto: "Ver cumpleaños", tipo: "pri", valor: true }]);
  if (ir === true) ctx.ir("cumpleanos");
}

async function insignias() {
  const r = await intentar(() => llamar("insignias"), true); if (!r) return;
  const poner = (k, n) => { const e = $("#ins-" + k); if (e) { e.textContent = n; e.style.display = n ? "" : "none"; } };
  ; poner("pendientes", r.pendientes); poner("cumpleanos", r.cumpleanos);
}

function mostrarNovedades(n) {
  const cont = h("div", { class: "novedades" });
  n.secciones.forEach((sec) => {
    cont.append(h("h3", {}, sec.titulo));
    cont.append(h("ul", {}, sec.elementos.map((t) => h("li", {}, h("span", { class: "vineta" }, sec.vineta), h("span", {}, t)))));
  });
  modal("¡Actualización v" + n.version + "!", cont, [{ texto: "Entendido", tipo: "pri", valor: true }]);
}

async function buscarActualizacion(ini, silencio) {
  const r = await intentar(() => llamar("buscar_actualizacion", !silencio), silencio);
  if (r === undefined) return;
  if (!r) { if (!silencio) toast("Ya tienes la última versión (v" + ini.version + ").", "info"); return; }
  if (!ini.puede_actualizar) { await avisar(`Hay una versión nueva (${r.version}).\nTu versión es la ${r.actual}.\n\nDescarga el instalador desde GitHub: la actualización automática solo funciona en la versión instalada.`, "Actualización disponible"); return; }
  if (await confirmar(`Hay una versión nueva (${r.version}).\nTu versión es la ${r.actual}.\n\n¿Quieres actualizar ahora?`, "Actualización disponible", false, "Actualizar")) descargarActualizacion(r);
}

function descargarActualizacion(info) {
  const relleno = h("div", { class: "relleno" });
  const pct = h("div", { class: "porcentaje" }, "0 %");
  const cont = h("div", {}, h("div", { class: "progreso" }, relleno), pct);
  modal("Descargando la versión " + info.version + "…", cont, [], { fijo: true });
  const velo = () => { const v = document.querySelectorAll("#modales .velo"); return v[v.length - 1]; };
  const fallo = async (mensaje) => { const v = velo(); if (v) v.cerrar(); await avisar(mensaje, "Actualización"); };
  async function seguir(e) {
    if (!e || e.estado === "error") { fallo((e && e.mensaje) || "No se pudo descargar la actualización."); return; }
    const avance = Math.round((e.progreso || 0) * 100);
    relleno.style.width = avance + "%"; pct.textContent = avance + " %";
    if (e.estado === "listo") {
      pct.textContent = "Instalando…";
      const r = await intentar(() => llamar("instalar_actualizacion"), true);
      if (!r || !r.ok) fallo((r && r.mensaje) || "No se pudo instalar la actualización.");
      return;
    }
    setTimeout(async () => seguir(await intentar(() => llamar("estado_descarga"), true)), 300);
  }
  intentar(() => llamar("descargar_actualizacion"), true).then(seguir);
}

arrancar();
