"use strict";
// Memorándums generales: formulario a la izquierda, hoja con vista previa en vivo a la derecha.
const MEMO_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MEMO_HOJA = { ancho: 816, alto: 1056, lado: 62, arriba: 138, abajo: 64 };

function memoIsoATexto(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ""); }
function memoFechaLarga(txt) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((txt || "").trim());
  if (!m || +m[2] < 1 || +m[2] > 12) return "";
  return `${+m[1]} de ${MEMO_MESES[+m[2] - 1]} de ${m[3]}`;
}
function memoBloques(texto) {
  const salida = []; let lista = null;
  String(texto || "").replace(/\r/g, "").split("\n").forEach((l) => {
    const t = l.trim();
    if (t.startsWith("- ")) { if (!lista) { lista = []; salida.push(["v", lista]); } lista.push(t.slice(2).trim()); }
    else if (t) { lista = null; salida.push(["p", t]); } else lista = null;
  });
  return salida;
}
function memoRico(texto, negrita) {
  return String(texto).split("**").map((t, i) => (t ? h(negrita || i % 2 ? "b" : "span", {}, t) : null)).filter(Boolean);
}

// Convierte los datos en "unidades" que no se parten entre hojas (un título va con el párrafo que le sigue).
function memoUnidades(d) {
  const u = [];
  const cuerpo = (texto) => memoBloques(texto).map(([t, c]) => t === "p" ? h("p", { class: "mmp" }, memoRico(c)) : h("ul", { class: "mp-v" }, c.map((x) => h("li", {}, memoRico(x)))));
  u.push([h("div", { class: "mmp" }, h("b", {}, "PARA:"), "  " + d.para, h("br"), h("b", {}, "DE:"), "  " + d.de, h("br"), h("b", {}, "FECHA:"), "  " + memoFechaLarga(d.fecha))]);
  if (d.constancia) u.push([h("p", { class: "mmp" }, "Por medio del presente, yo: ________________________________________________________, hago constar que he recibido, comprendido y aceptado los lineamientos establecidos durante la capacitación impartida el día ", h("b", {}, memoFechaLarga(d.fecha_capacitacion) || "__ de ______ de ____"), ", correspondiente al:")]);
  const tit = h("p", { class: "mmp t" }, (d.titulo || "").toUpperCase());
  const intro = cuerpo(d.intro);
  u.push([tit, ...(intro.length ? [intro[0]] : [])]); intro.slice(1).forEach((x) => u.push([x]));
  d.secciones.filter((s) => s.titulo.trim() || s.texto.trim()).forEach((s, i) => {
    const bl = cuerpo(s.texto);
    const encabezado = s.titulo.trim() ? [h("p", { class: "mmp t" }, `${i + 1}. ${s.titulo.trim()}`)] : [];
    u.push([...encabezado, ...(bl.length ? [bl[0]] : [])]); bl.slice(1).forEach((x) => u.push([x]));
  });
  const fin = [];
  if (d.compromiso.trim()) fin.push(h("p", { class: "mmp" }, d.compromiso.trim()));
  const firmas = d.firmas.filter((f) => f.nombre.trim() || f.cargo.trim());
  if (firmas.length) fin.push(h("div", { class: "mp-firmas" }, firmas.map((f) => h("div", { class: "mp-firma" }, h("div", {}, "f.____________________________"), h("div", {}, f.nombre), h("div", {}, f.cargo)))));
  if (fin.length) u.push(fin);
  return u;
}

function memoEncabezado(titulo, hoja, total, rotulo = "POLITICA INTERNA:") {
  return h("div", { class: "mp-enc" },
    h("div", { class: "mp-enc-t" }, h("b", {}, rotulo), h("br"), h("b", {}, (titulo || "").toUpperCase())),
    h("div", { class: "mp-enc-h" }, "HOJA " + hoja + " DE " + total),
    h("img", { class: "mp-enc-l", src: "logo_memorandum.png", alt: "" }));
}

// Reparte las unidades en hojas midiendo su altura real.
function memoPaginar(d, armar = memoUnidades, rotulo = "POLITICA INTERNA:") {
  const medidor = h("div", { class: "mp-medidor", style: { width: (MEMO_HOJA.ancho - 2 * MEMO_HOJA.lado) + "px" } });
  document.body.append(medidor);
  const unidades = armar(d);
  const util = MEMO_HOJA.alto - MEMO_HOJA.arriba - MEMO_HOJA.abajo;
  const hojas = [[]]; let usado = 0;
  unidades.forEach((u) => {
    const caja = h("div", {}, u.map((x) => x.cloneNode(true))); medidor.replaceChildren(caja);
    const alto = caja.getBoundingClientRect().height + 10;
    if (usado + alto > util && hojas[hojas.length - 1].length) { hojas.push([]); usado = 0; }
    hojas[hojas.length - 1].push(...u); usado += alto;
  });
  medidor.remove();
  return hojas.map((contenido, i) => h("div", { class: "mp-hoja" }, h("div", { class: "mp-marco" }), memoEncabezado(d.titulo || d.asunto, i + 1, hojas.length, rotulo), h("div", { class: "mp-cuerpo" }, contenido)));
}

async function paginaMemorandums(m, ctx) {
  const est = { vista: "lista", info: null, id: null, d: null, adj: [], sucio: false };
  const pagina = h("div", { class: "pagina" });
  const contenedor = h("div", { style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } });
  pagina.append(contenedor);
  let marcador = 0;

  // ------------------------------------------------------------ lista
  function pintarLista() {
    est.vista = "lista";
    const lista = est.info.lista;
    const nuevo = h("button", { class: "btn pri", onclick: () => abrir(null) }, "＋ Nuevo memorándum");
    const cuerpo = lista.length
      ? h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("table", { class: "tabla" },
        h("thead", {}, h("tr", {}, ["Título", "Fecha", "Firmas", "Documentos firmados", ""].map((t) => h("th", {}, t)))),
        h("tbody", {}, lista.map((r) => h("tr", { style: { cursor: "pointer" }, onclick: () => abrir(r.id) },
          h("td", {}, h("b", {}, r.titulo)), h("td", {}, memoIsoATexto(r.fecha)), h("td", {}, String(r.firmas)),
          h("td", {}, r.firmados ? h("span", { class: "chip ok" }, "✓ " + r.firmados + (r.firmados === 1 ? " documento" : " documentos")) : h("span", { class: "chip av" }, "Pendiente")),
          h("td", { style: { textAlign: "right" } }, h("button", { class: "btn peligro peq", onclick: async (e) => {
            e.stopPropagation();
            if (!(await confirmar(`¿Eliminar el memorándum «${r.titulo}» y sus documentos firmados?`, "Eliminar", true, "Eliminar"))) return;
            const x = await intentar(() => llamar("memorandum_eliminar", r.id)); if (x) { est.info.lista = x; pintarLista(); toast("Memorándum eliminado."); }
          } }, "Eliminar"))))))))
      : h("div", { class: "tarjeta" }, h("div", { class: "int" }, h("div", { class: "nota" }, "Todavía no hay memorándums. Crea el primero con «Nuevo memorándum»: llenas los datos a la izquierda y ves la hoja a la derecha.")));
    contenedor.replaceChildren(cabecera(m.titulo, m.sub, nuevo), h("div", { class: "scroll", style: { flex: 1 } }, cuerpo));
  }

  // ------------------------------------------------------------ editor
  async function abrir(id) {
    est.id = id; est.sucio = false;
    if (id) {
      contenedor.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(8)));
      const r = await intentar(() => llamar("memorandum_obtener", id)); if (!r) return pintarLista();
      est.d = r.datos; est.adj = r.adjuntos;
      est.d.fecha = memoIsoATexto(est.d.fecha); est.d.fecha_capacitacion = memoIsoATexto(est.d.fecha_capacitacion);
    } else {
      est.d = JSON.parse(JSON.stringify(est.info.defecto)); est.adj = [];
      est.d.fecha = memoIsoATexto(est.d.fecha); est.d.fecha_capacitacion = memoIsoATexto(est.d.fecha_capacitacion);
    }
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
        const hojas = memoPaginar({ ...d, constancia: !!d.constancia });
        const envoltura = h("div", { class: "mp-hojas", style: { zoom: escala } }, hojas);
        visor.replaceChildren(envoltura);
      });
    };
    const cambio = () => { est.sucio = true; repintar(); };
    const campo = (etiqueta, el, clase = "") => h("label", { class: "campo " + clase }, etiqueta, h("span", { class: "x" }, el));
    const texto = (clave, opciones = {}) => { const i = h("input", { value: d[clave], ...opciones }); i.addEventListener("input", () => { d[clave] = i.value; cambio(); }); return i; };
    const fecha = (clave) => { const i = h("input", { value: d[clave], placeholder: "dd/mm/aaaa" }); mascaraFecha(i); i.addEventListener("input", () => { d[clave] = i.value; cambio(); }); return i; };
    const area = (obj, clave, filas) => { const t = h("textarea", { rows: filas, style: { resize: "vertical" } }); t.value = obj[clave]; t.addEventListener("input", () => { obj[clave] = t.value; cambio(); }); return t; };

    // secciones y firmas se reconstruyen cuando se agregan, quitan o mueven
    const cajaSecciones = h("div"), cajaFirmas = h("div"), cajaAdj = h("div");
    const mover = (lista, i, dir) => { const j = i + dir; if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; cambio(); pintarListas(); };
    function pintarListas() {
      cajaSecciones.replaceChildren(...d.secciones.map((s, i) => h("div", { class: "mp-sec" },
        h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } },
          h("span", { class: "mp-n" }, String(i + 1)),
          (() => { const t = h("input", { value: s.titulo, placeholder: "Título de la sección" }); t.addEventListener("input", () => { s.titulo = t.value; cambio(); }); return t; })(),
          h("button", { class: "btn sec peq", type: "button", title: "Subir", onclick: () => mover(d.secciones, i, -1) }, "↑"),
          h("button", { class: "btn sec peq", type: "button", title: "Bajar", onclick: () => mover(d.secciones, i, 1) }, "↓"),
          h("button", { class: "btn peligro peq", type: "button", title: "Quitar", onclick: () => { d.secciones.splice(i, 1); cambio(); pintarListas(); } }, "✕")),
        area(s, "texto", 4))));
      if (!d.secciones.length) cajaSecciones.append(h("div", { class: "nota", style: { padding: 0 } }, "Sin secciones. Agrega las que necesites."));
      cajaFirmas.replaceChildren(...d.firmas.map((f, i) => h("div", { class: "mp-fir" },
        (() => { const t = h("input", { value: f.nombre, placeholder: "Nombre (vacío si firman a mano)" }); t.addEventListener("input", () => { f.nombre = t.value; cambio(); }); return t; })(),
        (() => { const t = h("input", { value: f.cargo, placeholder: "Cargo" }); t.addEventListener("input", () => { f.cargo = t.value; cambio(); }); return t; })(),
        h("button", { class: "btn peligro peq", type: "button", title: "Quitar", onclick: () => { d.firmas.splice(i, 1); cambio(); pintarListas(); } }, "✕"))));
      if (!d.firmas.length) cajaFirmas.append(h("div", { class: "nota", style: { padding: 0 } }, "Sin firmas."));
      cajaAdj.replaceChildren(...est.adj.map((a, i) => h("div", { class: "adj" },
        h("span", { class: "n", title: a.nombre }, "📎 " + a.nombre),
        h("button", { class: "btn sec peq", type: "button", onclick: () => intentar(() => llamar("abrir_archivo", a.archivo, a.origen)) }, "Ver"),
        h("button", { class: "btn peligro peq", type: "button", onclick: () => { est.adj.splice(i, 1); est.sucio = true; pintarListas(); } }, "Quitar"))));
      if (!est.adj.length) cajaAdj.append(h("div", { class: "nota", style: { padding: 0 } }, "Aún sin documentos firmados. Puedes agregar uno o varios, también después de guardar."));
    }
    pintarListas();

    const chkConstancia = h("input", { type: "checkbox", checked: !!d.constancia, style: { width: "auto" } });
    const fCapac = fecha("fecha_capacitacion");
    const cajaCapac = h("div", { style: { display: d.constancia ? "" : "none" } }, campo("Fecha de la capacitación *", fCapac));
    chkConstancia.addEventListener("change", () => { d.constancia = chkConstancia.checked; cajaCapac.style.display = d.constancia ? "" : "none"; cambio(); });

    const agregarSec = h("button", { class: "btn sec peq", type: "button", onclick: () => { d.secciones.push({ titulo: "", texto: "" }); cambio(); pintarListas(); } }, "＋ Agregar sección");
    const agregarFir = h("button", { class: "btn sec peq", type: "button", onclick: () => { if (d.firmas.length >= est.info.max_firmas) return toast(`Se permiten hasta ${est.info.max_firmas} firmas.`, "error"); d.firmas.push({ nombre: "", cargo: "" }); cambio(); pintarListas(); } }, "＋ Agregar firma");
    const agregarAdj = h("button", { class: "btn sec peq", type: "button", onclick: async () => {
      const r = await intentar(() => llamar("elegir_archivos", false, true));
      (r || []).forEach((f) => { if (est.adj.some((x) => x.origen === f.ruta)) toast(`«${f.nombre}» ya estaba agregado.`); else est.adj.push({ id: null, archivo: null, origen: f.ruta, nombre: f.nombre, categoria: "Memo firmado" }); });
      if (r && r.length) { est.sucio = true; pintarListas(); }
    } }, "＋ Agregar documentos firmados");

    const seccion = (titulo, ...c) => h("div", { class: "mp-grupo" }, h("h4", {}, titulo), ...c);
    const form = h("div", { class: "mp-form scroll" },
      seccion("Datos generales",
        campo("Título de la política *", texto("titulo", { placeholder: "Ej.: Orden de atención de negociaciones" }), "completo"),
        h("div", { class: "rejilla", style: { marginTop: "10px" } }, campo("Fecha *", fecha("fecha")), campo("Para", texto("para")), campo("De", texto("de"), "completo"))),
      seccion("Constancia de recibido",
        h("label", { class: "mp-chk" }, chkConstancia, " Incluir «Por medio del presente, yo: ____ hago constar…»"), cajaCapac),
      seccion("Introducción", h("div", { class: "nota", style: { padding: "0 0 6px" } }, "Usa **así** para negrita y empieza una línea con «- » para hacer una viñeta."), area(d, "intro", 5)),
      seccion("Secciones", cajaSecciones, h("div", { style: { marginTop: "8px" } }, agregarSec)),
      seccion("Compromiso final", area(d, "compromiso", 3)),
      seccion("Firmas", cajaFirmas, h("div", { style: { marginTop: "8px" } }, agregarFir)),
      seccion("Documentos firmados", cajaAdj, h("div", { style: { marginTop: "8px" } }, agregarAdj)));

    const guardar = h("button", { class: "btn pri", onclick: async () => {
      guardar.disabled = true;
      const r = await intentar(() => llamar("memorandum_guardar", est.id, d, est.adj.map((a) => ({ ...a }))));
      guardar.disabled = false; if (!r) return;
      est.sucio = false; est.info.lista = r.lista; toast("Memorándum guardado.");
      const o = await intentar(() => llamar("memorandum_obtener", (r.lista.find((x) => x.titulo === r.titulo && x.fecha === r.fecha) || r.lista[0]).id));
      if (o) { est.id = o.id; est.adj = o.adjuntos; pintarListas(); }
    } }, "Guardar");
    const word = h("button", { class: "btn sec", onclick: async () => {
      const r = await intentar(() => llamar("memorandum_documento", d)); if (r) toast(r.mensaje);
    } }, "Abrir en Word");
    const volver = h("button", { class: "btn sec", onclick: async () => { if (await pagina.puedeSalir()) pintarLista(); } }, "← Memorándums");

    contenedor.replaceChildren(cabecera(est.id ? "Editar memorándum" : "Nuevo memorándum", "Lo que cambies a la izquierda se ve de inmediato en la hoja", volver, word, guardar),
      h("div", { class: "mp-split" }, form, visor));
    new ResizeObserver(() => repintar()).observe(visor);
    repintar();
  }

  pagina.puedeSalir = async () => !(est.vista === "editor" && est.sucio) || confirmar("Hay cambios sin guardar en el memorándum. ¿Salir sin guardarlos?", "Cambios sin guardar", true, "Salir sin guardar");
  pagina.refrescar = async () => {
    const mi = ++marcador;
    if (est.vista === "editor") return;
    contenedor.replaceChildren(h("div", { class: "tarjeta" }, esqueleto(6)));
    const r = await intentar(() => llamar("memorandum_info")); if (!r || mi !== marcador) return;
    est.info = r; pintarLista();
  };
  return pagina;
}
