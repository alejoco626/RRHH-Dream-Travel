"use strict";
// Requisiciones de compra: formulario a la izquierda, hoja con vista previa en vivo a la derecha (como Memorándums).

function reqUnidades(d) {
  const u = [];
  const filas = [["PARA:", d.para], ["DE:", d.de], ["DEPARTAMENTO:", d.departamento], ["FECHA:", memoFechaLarga(d.fecha)], ["PRIORIDAD:", d.prioridad]].filter((f) => (f[1] || "").trim());
  const info = [];
  filas.forEach(([e, v], i) => { info.push(h("b", {}, e), "  " + v); if (i < filas.length - 1) info.push(h("br")); });
  u.push([h("div", { class: "mmp" }, info)]);
  const cuerpo = (texto) => memoBloques(texto).map(([t, c]) => t === "p" ? h("p", { class: "mmp" }, memoRico(c)) : h("ul", { class: "mp-v" }, c.map((x) => h("li", {}, memoRico(x)))));
  const seccion = (titulo, texto) => {
    const bl = cuerpo(texto);
    u.push([h("p", { class: "mmp t" }, titulo), ...(bl.length ? [bl[0]] : [])]); bl.slice(1).forEach((x) => u.push([x]));
  };
  if ((d.justificacion || "").trim()) seccion("JUSTIFICACIÓN", d.justificacion);
  const prods = d.productos.filter((p) => ["cantidad", "descripcion", "referencia", "precio"].some((k) => (p[k] || "").trim()));
  const conPrecio = prods.some((p) => (p.precio || "").trim());
  const cab = ["N.º", "Cantidad", "Descripción", "Referencia sugerida"].concat(conPrecio ? ["Precio unit. est."] : []);
  const tabla = h("table", { class: "rq-tabla" },
    h("thead", {}, h("tr", {}, cab.map((t) => h("th", {}, t)))),
    h("tbody", {}, prods.map((p, i) => h("tr", {}, h("td", { class: "c" }, String(i + 1)), h("td", { class: "c" }, p.cantidad), h("td", {}, p.descripcion), h("td", {}, p.referencia), ...(conPrecio ? [h("td", { class: "c" }, p.precio)] : [])))));
  u.push([h("p", { class: "mmp t" }, "PRODUCTOS SOLICITADOS"), tabla]);
  if ((d.observaciones || "").trim()) seccion("OBSERVACIONES", d.observaciones);
  const firmas = d.firmas.filter((f) => f.nombre.trim() || f.cargo.trim());
  if (firmas.length) u.push([h("div", { class: "mp-firmas" }, firmas.map((f) => h("div", { class: "mp-firma" }, h("div", {}, "f.____________________________"), h("div", {}, f.nombre), h("div", {}, f.cargo))))]);
  return u;
}

async function paginaRequisiciones(m, ctx) {
  const est = { vista: "lista", info: null, id: null, d: null, adj: [], sucio: false };
  const pagina = h("div", { class: "pagina" });
  const contenedor = h("div", { style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } });
  pagina.append(contenedor);
  let marcador = 0;

  function pintarLista() {
    est.vista = "lista";
    const lista = est.info.lista;
    const nuevo = h("button", { class: "btn pri", onclick: () => abrir(null) }, "＋ Nueva requisición");
    const cuerpo = lista.length
      ? h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("table", { class: "tabla" },
        h("thead", {}, h("tr", {}, ["Asunto", "Fecha", "Productos", "Prioridad", "Documentos firmados", ""].map((t) => h("th", {}, t)))),
        h("tbody", {}, lista.map((r) => h("tr", { style: { cursor: "pointer" }, onclick: () => abrir(r.id) },
          h("td", {}, h("b", {}, r.titulo)), h("td", {}, memoIsoATexto(r.fecha)), h("td", {}, String(r.productos)), h("td", {}, r.prioridad),
          h("td", {}, r.firmados ? h("span", { class: "chip ok" }, "✓ " + r.firmados + (r.firmados === 1 ? " documento" : " documentos")) : h("span", { class: "chip av" }, "Pendiente")),
          h("td", { style: { textAlign: "right" } }, h("button", { class: "btn peligro peq", onclick: async (e) => {
            e.stopPropagation();
            if (!(await confirmar(`¿Eliminar la requisición «${r.titulo}» y sus documentos firmados?`, "Eliminar", true, "Eliminar"))) return;
            const x = await intentar(() => llamar("requisicion_eliminar", r.id)); if (x) { est.info.lista = x; pintarLista(); toast("Requisición eliminada."); }
          } }, "Eliminar"))))))))
      : h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("div", { class: "nota" }, "Todavía no hay requisiciones. Crea la primera con «Nueva requisición»: llenas los datos a la izquierda y ves la hoja a la derecha.")));
    contenedor.replaceChildren(cabecera(m.titulo, m.sub, nuevo), h("div", { class: "scroll", style: { flex: 1 } }, cuerpo));
  }

  async function abrir(id) {
    est.id = id; est.sucio = false;
    if (id) {
      contenedor.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(8)));
      const r = await intentar(() => llamar("requisicion_obtener", id)); if (!r) return pintarLista();
      est.d = r.datos; est.adj = r.adjuntos;
    } else { est.d = JSON.parse(JSON.stringify(est.info.defecto)); est.adj = []; }
    est.d.fecha = memoIsoATexto(est.d.fecha);
    if (!est.d.productos.length) est.d.productos.push({ cantidad: "", descripcion: "", referencia: "", precio: "" });
    pintarEditor();
  }

  function pintarEditor() {
    est.vista = "editor";
    const d = est.d;
    const visor = h("div", { class: "mp-visor" }, h("div", { class: "tarjeta" }, esqueleto(10)));
    let programado = false;
    const repintar = () => {
      if (programado) return; programado = true;
      requestAnimationFrame(() => {
        programado = false;
        const escala = Math.min(1, (visor.clientWidth - 24) / MEMO_HOJA.ancho) || 1;
        visor.replaceChildren(h("div", { class: "mp-hojas", style: { zoom: escala } }, memoPaginar(d, reqUnidades, "REQUISICIÓN DE COMPRA:")));
      });
    };
    const cambio = () => { est.sucio = true; repintar(); };
    const campo = (etiqueta, el, clase = "") => h("label", { class: "campo " + clase }, etiqueta, h("span", { class: "x" }, el));
    const enlazar = (obj, clave, opciones = {}) => { const i = h("input", { value: obj[clave], ...opciones }); i.addEventListener("input", () => { obj[clave] = i.value; cambio(); }); return i; };
    const fecha = () => { const i = h("input", { value: d.fecha, placeholder: "dd/mm/aaaa" }); mascaraFecha(i); i.addEventListener("input", () => { d.fecha = i.value; cambio(); }); return i; };
    const area = (obj, clave, filas) => { const t = h("textarea", { rows: filas, style: { resize: "vertical" } }); t.value = obj[clave]; t.addEventListener("input", () => { obj[clave] = t.value; cambio(); }); return t; };
    const prioridad = h("select", {}, est.info.prioridades.map((p) => h("option", { value: p, selected: p === d.prioridad }, p)));
    prioridad.addEventListener("change", () => { d.prioridad = prioridad.value; cambio(); });

    const cajaProd = h("div"), cajaFirmas = h("div"), cajaAdj = h("div");
    const mover = (lista, i, dir) => { const j = i + dir; if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; cambio(); pintarListas(); };
    function pintarListas() {
      cajaProd.replaceChildren(...d.productos.map((p, i) => h("div", { class: "mp-sec" },
        h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } },
          h("span", { class: "mp-n" }, String(i + 1)),
          enlazar(p, "cantidad", { placeholder: "Cantidad (ej.: 9)", style: { maxWidth: "190px" } }),
          h("span", { style: { flex: 1 } }),
          h("button", { class: "btn sec peq", type: "button", title: "Subir", onclick: () => mover(d.productos, i, -1) }, "↑"),
          h("button", { class: "btn sec peq", type: "button", title: "Bajar", onclick: () => mover(d.productos, i, 1) }, "↓"),
          h("button", { class: "btn peligro peq", type: "button", title: "Quitar", onclick: () => { d.productos.splice(i, 1); cambio(); pintarListas(); } }, "✕")),
        h("div", { style: { marginTop: "6px" } }, enlazar(p, "descripcion", { placeholder: "Descripción del producto *" })),
        h("div", { class: "rq-par" }, enlazar(p, "referencia", { placeholder: "Referencia sugerida (marca, modelo, enlace)" }), enlazar(p, "precio", { placeholder: "Precio unit. est. (opcional)" })))));
      cajaFirmas.replaceChildren(...d.firmas.map((f, i) => h("div", { class: "mp-fir" },
        enlazar(f, "nombre", { placeholder: "Nombre (vacío si firman a mano)" }), enlazar(f, "cargo", { placeholder: "Cargo" }),
        h("button", { class: "btn peligro peq", type: "button", title: "Quitar", onclick: () => { d.firmas.splice(i, 1); cambio(); pintarListas(); } }, "✕"))));
      if (!d.firmas.length) cajaFirmas.append(h("div", { class: "nota", style: { padding: 0 } }, "Sin firmas."));
      cajaAdj.replaceChildren(...est.adj.map((a, i) => h("div", { class: "adj" },
        h("span", { class: "n", title: a.nombre }, "📎 " + a.nombre),
        h("button", { class: "btn sec peq", type: "button", onclick: () => intentar(() => llamar("abrir_archivo", a.archivo, a.origen)) }, "Ver"),
        h("button", { class: "btn peligro peq", type: "button", onclick: () => { est.adj.splice(i, 1); est.sucio = true; pintarListas(); } }, "Quitar"))));
      if (!est.adj.length) cajaAdj.append(h("div", { class: "nota", style: { padding: 0 } }, "Aún sin documentos firmados. Puedes agregar uno o varios, también después de guardar."));
    }
    pintarListas();

    const agregarProd = h("button", { class: "btn sec peq", type: "button", onclick: () => { if (d.productos.length >= est.info.max_productos) return toast(`Se permiten hasta ${est.info.max_productos} productos.`, "error"); d.productos.push({ cantidad: "", descripcion: "", referencia: "", precio: "" }); cambio(); pintarListas(); } }, "＋ Agregar producto");
    const agregarFir = h("button", { class: "btn sec peq", type: "button", onclick: () => { if (d.firmas.length >= est.info.max_firmas) return toast(`Se permiten hasta ${est.info.max_firmas} firmas.`, "error"); d.firmas.push({ nombre: "", cargo: "" }); cambio(); pintarListas(); } }, "＋ Agregar firma");
    const agregarAdj = h("button", { class: "btn sec peq", type: "button", onclick: async () => {
      const r = await intentar(() => llamar("elegir_archivos", false, true));
      (r || []).forEach((f) => { if (est.adj.some((x) => x.origen === f.ruta)) toast(`«${f.nombre}» ya estaba agregado.`); else est.adj.push({ id: null, archivo: null, origen: f.ruta, nombre: f.nombre, categoria: "Requisición firmada" }); });
      if (r && r.length) { est.sucio = true; pintarListas(); }
    } }, "＋ Agregar documentos firmados");

    const seccion = (titulo, ...c) => h("div", { class: "mp-grupo" }, h("h4", {}, titulo), ...c);
    const form = h("div", { class: "mp-form scroll" },
      seccion("Datos generales",
        campo("Qué se solicita *", enlazar(d, "asunto", { placeholder: "Ej.: Headsets y baterías AA" }), "completo"),
        h("div", { class: "rejilla", style: { marginTop: "10px" } }, campo("Fecha *", fecha()), campo("Prioridad", prioridad), campo("Para", enlazar(d, "para")), campo("De (quien solicita)", enlazar(d, "de")), campo("Departamento solicitante", enlazar(d, "departamento"), "completo"))),
      seccion("Justificación", h("div", { class: "nota", style: { padding: "0 0 6px" } }, "Usa **así** para negrita y empieza una línea con «- » para hacer una viñeta."), area(d, "justificacion", 4)),
      seccion("Productos solicitados", cajaProd, h("div", { style: { marginTop: "8px" } }, agregarProd)),
      seccion("Observaciones", area(d, "observaciones", 3)),
      seccion("Firmas", cajaFirmas, h("div", { style: { marginTop: "8px" } }, agregarFir)),
      seccion("Documentos firmados", cajaAdj, h("div", { style: { marginTop: "8px" } }, agregarAdj)));

    const guardar = h("button", { class: "btn pri", onclick: async () => {
      guardar.disabled = true;
      const r = await intentar(() => llamar("requisicion_guardar", est.id, d, est.adj.map((a) => ({ ...a }))));
      guardar.disabled = false; if (!r) return;
      est.sucio = false; est.info.lista = r.lista; est.id = r.id; toast("Requisición guardada.");
      const o = await intentar(() => llamar("requisicion_obtener", r.id));
      if (o) { est.adj = o.adjuntos; pintarListas(); }
    } }, "Guardar");
    const word = h("button", { class: "btn sec", onclick: async () => { const r = await intentar(() => llamar("requisicion_documento", d)); if (r) toast(r.mensaje); } }, "Abrir en Word");
    const volver = h("button", { class: "btn sec", onclick: async () => { if (await pagina.puedeSalir()) pintarLista(); } }, "← Requisiciones");

    contenedor.replaceChildren(cabecera(est.id ? "Editar requisición" : "Nueva requisición", "Lo que cambies a la izquierda se ve de inmediato en la hoja", volver, word, guardar),
      h("div", { class: "mp-split" }, form, visor));
    new ResizeObserver(() => repintar()).observe(visor);
    repintar();
  }

  pagina.puedeSalir = async () => !(est.vista === "editor" && est.sucio) || confirmar("Hay cambios sin guardar en la requisición. ¿Salir sin guardarlos?", "Cambios sin guardar", true, "Salir sin guardar");
  pagina.refrescar = async () => {
    const mi = ++marcador;
    if (est.vista === "editor") return;
    contenedor.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(6)));
    const r = await intentar(() => llamar("requisicion_info")); if (!r || mi !== marcador) return;
    est.info = r; pintarLista();
  };
  return pagina;
}
