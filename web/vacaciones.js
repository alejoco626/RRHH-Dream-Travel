"use strict";
// Historial de vacaciones: saldo por empleado y, al abrir uno, sus periodos y solicitudes.
async function paginaVacHistorial(m, ctx) {
  const est = { filas: null, busca: "", detalle: null };
  const pagina = h("div", { class: "pagina" });
  const cont = h("div", { style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } });
  pagina.append(cont);
  const chip = (e) => h("span", { class: "chip " + (e === "Aprobada" || e === "Vigente" ? "ok" : e === "Rechazada" ? "mal" : e === "En espera" || e === "Por iniciar" ? "av" : "") }, e);

  function lista() {
    est.detalle = null;
    const caja = h("input", { placeholder: "Buscar empleado…", value: est.busca, oninput: () => { est.busca = caja.value; pintaTabla(); } });
    const cuerpo = h("tbody");
    const total = h("span", { class: "total" });
    function pintaTabla() {
      const q = est.busca.trim().toLowerCase();
      const filas = (est.filas || []).filter((f) => !q || (f.nombre + " " + f.departamento).toLowerCase().includes(q));
      cuerpo.replaceChildren(...filas.map((f) => h("tr", { style: { cursor: "pointer" }, onclick: () => abrir(f.id) },
        h("td", {}, h("b", {}, f.nombre), h("div", { class: "tenue" }, f.departamento)), h("td", {}, f.ingreso || "—"), h("td", {}, f.vigente || "—"),
        h("td", {}, f.gozados || "—"), h("td", {}, h("b", {}, f.pendientes || "—")),
        h("td", {}, `${f.total} en total`, h("div", { class: "tenue" }, `${f.aprobadas} aprobadas · ${f.rechazadas} rechazadas · ${f.en_espera} en espera`)))));
      if (!filas.length) cuerpo.append(h("tr", {}, h("td", { colSpan: 6, class: "vacio" }, est.filas.length ? "Sin resultados." : "Aún no hay empleados registrados.")));
      total.textContent = `${filas.length} empleado${filas.length !== 1 ? "s" : ""}`;
    }
    pintaTabla();
    cont.replaceChildren(cabecera(m.titulo, m.sub),
      h("div", { class: "tarjeta lista", style: { flex: 1, minHeight: 0 } }, h("div", { class: "barra" }, caja, total),
        h("div", { class: "scroll", style: { flex: 1 } }, h("table", {}, h("thead", {}, h("tr", {}, ["Empleado", "Fecha de ingreso", "Periodo vigente", "Días gozados", "Pendientes de gozar", "Solicitudes"].map((t) => h("th", {}, t)))), cuerpo)),
        h("div", { class: "nota", style: { padding: "8px 14px" } }, "Cada periodo otorga los días configurados (Configuración) y corre de la fecha de ingreso al día anterior del mismo mes del año siguiente. De lunes a viernes cuenta como día completo, el sábado como medio día y el domingo no se cuenta.")));
  }

  async function abrir(id) {
    cont.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(8)));
    const r = await intentar(() => llamar("vacaciones_empleado", id)); if (!r) return lista();
    est.detalle = id;
    const kpi = (t, v, s) => h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("div", { class: "tenue" }, t), h("div", { style: { fontSize: "26px", fontWeight: "800" } }, v), h("div", { class: "tenue" }, s)));
    const partes = [h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("b", {}, r.nombre), h("div", { class: "tenue" }, `${r.departamento || "—"} · Ingreso: ${r.ingreso || "—"}`)))];
    if (r.sin_ingreso) partes.push(h("div", { class: "aviso-reag excedido" }, "El empleado no tiene una fecha de ingreso válida; no es posible calcular sus periodos."));
    else {
      partes.push(h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "12px" } },
        kpi("DÍAS PENDIENTES DE GOZAR", r.pendientes, "de los periodos ya iniciados"), kpi("DÍAS GOZADOS", r.gozados, "total aprobado desde el ingreso"),
        kpi("SOLICITUDES", String(r.solicitudes.length), `${r.solicitudes.filter((x) => x.estado === "Aprobada").length} aprobadas`)));
      if (r.adelantados !== "0") partes.push(h("div", { class: "aviso-vac" }, `Incluye ${r.adelantados} días adelantados de periodos que aún no inician.`));
      partes.push(tarjeta("Periodos de vacaciones", h("table", {}, h("thead", {}, h("tr", {}, ["Periodo", "Del", "Al", "Otorgados", "Gozados", "Disponibles", "Estado"].map((t) => h("th", {}, t)))),
        h("tbody", {}, r.periodos.map((p) => h("tr", {}, h("td", {}, String(p.numero)), h("td", {}, p.desde), h("td", {}, p.hasta), h("td", {}, String(r.dias_periodo)), h("td", {}, p.usados), h("td", {}, h("b", {}, p.disponibles)), h("td", {}, chip(p.estado))))))));
    }
    partes.push(tarjeta("Solicitudes realizadas", h("table", {}, h("thead", {}, h("tr", {}, ["Folio", "Vacaciones", "Días", "Cargada a", "Estado", "Documentos"].map((t) => h("th", {}, t)))),
      h("tbody", {}, r.solicitudes.length ? r.solicitudes.map((x) => h("tr", {}, h("td", {}, x.folio || "—"), h("td", {}, `${x.inicio} → ${x.fin}`), h("td", {}, x.dias),
        h("td", {}, x.estado === "Rechazada" ? ("Motivo: " + x.motivo) : (x.cargo || "—")), h("td", {}, chip(x.estado)),
        h("td", {}, x.estado === "Aprobada" ? (x.firmado ? h("span", { class: "chip ok" }, "✓ Firmados") : h("span", { class: "chip av" }, "Falta firmado")) : "—")))
        : [h("tr", {}, h("td", { colSpan: 6, class: "vacio" }, "Aún no hay solicitudes de este empleado."))]))));
    cont.replaceChildren(cabecera(m.titulo, r.nombre, h("button", { class: "btn sec", onclick: lista }, "← Todos los empleados"),
      h("button", { class: "btn pri", onclick: () => ctx.ir("vacaciones") }, "Ir a Vacaciones")), h("div", { class: "scroll", style: { flex: 1, paddingBottom: "20px" } }, h("div", { style: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 } }, partes)));
  }

  pagina.refrescar = async () => {
    if (est.detalle) return abrir(est.detalle);
    cont.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(8)));
    const r = await intentar(() => llamar("vacaciones_historial")); if (!r) return;
    est.filas = r.filas; lista();
  };
  return pagina;
}
