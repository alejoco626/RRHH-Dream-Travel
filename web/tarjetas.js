/* ============================ TARJETAS DE CUMPLEAÑOS ============================
   Se dibujan con canvas (1080×1080) en los colores de la marca: 24 diseños con pastel, velas, globos,
   viajes y mensajes de felicitación. El botón «Copiar imagen» deja la tarjeta lista para pegar. */
const T_AZUL = "#003D6B", T_CORINTO = "#960018", T_CREMA = "#fff3de";
const T_FUENTE = '"Segoe Script","Brush Script MT","Lucida Handwriting","Apple Chancery",cursive';

function tRng(semilla) { let s = semilla; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
function tGrad(c, paradas, x0 = 0, y0 = 0, x1 = 0, y1 = 1080) {
  const g = c.createLinearGradient(x0, y0, x1, y1); paradas.forEach(([p, col]) => g.addColorStop(p, col)); c.fillStyle = g; c.fillRect(0, 0, 1080, 1080);
}
function tRR(c, x, y, w, hh, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, hh, r); else c.rect(x, y, w, hh); }
function tNubes(c, lista) {
  lista.forEach(([x, y, s]) => { c.fillStyle = "rgba(255,255,255,.88)"; c.beginPath();
    [[0, 0, 46], [48, -14, 56], [104, 0, 44], [52, 14, 52]].forEach(([dx, dy, r]) => { c.moveTo(x + dx * s + r * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * s, 0, 7); }); c.fill(); });
}
function tConfeti(c, semilla, n, colores) {
  const r = tRng(semilla);
  for (let i = 0; i < n; i++) { c.save(); c.translate(r() * 1080, r() * 1080); c.rotate(r() * 6.28); c.fillStyle = colores[i % colores.length]; c.globalAlpha = .85;
    if (i % 3 === 0) { c.beginPath(); c.arc(0, 0, 5 + r() * 4, 0, 7); c.fill(); } else c.fillRect(-8, -4, 16, 8); c.restore(); }
}
function tEstrella(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}
function tEstrellas(c, semilla, n, col) {
  const r = tRng(semilla); for (let i = 0; i < n; i++) { c.globalAlpha = .35 + r() * .6; tEstrella(c, r() * 1080, r() * 1080, 4 + r() * 10, col); } c.globalAlpha = 1;
}
function tCorazon(c, x, y, s, col) {
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y + s * .35);
  c.bezierCurveTo(x - s, y - s * .3, x - s * .5, y - s, x, y - s * .45); c.bezierCurveTo(x + s * .5, y - s, x + s, y - s * .3, x, y + s * .35); c.fill();
}
function tAvion(c, x, y, s, rot, col) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.fillStyle = col;
  c.beginPath(); c.ellipse(0, 0, 64, 9, 0, 0, 7); c.fill();
  [1, -1].forEach((k) => { c.beginPath(); c.moveTo(-4, 0); c.lineTo(-34, -50 * k); c.lineTo(-16, -50 * k); c.lineTo(26, 0); c.fill();
    c.beginPath(); c.moveTo(-50, 0); c.lineTo(-66, -20 * k); c.lineTo(-55, -20 * k); c.lineTo(-34, 0); c.fill(); });
  c.restore();
}
function tGlobo(c, x, y, r, col) {
  c.strokeStyle = "rgba(90,105,120,.7)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - 14, y + r + 50, x + 16, y + r + 90, x, y + r + 140); c.stroke();
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y + r - 2); c.lineTo(x - 9, y + r + 12); c.lineTo(x + 9, y + r + 12); c.fill();
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.1); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(.25, col); g.addColorStop(1, "rgba(0,0,0,.35)");
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * .82, r, 0, 0, 7); c.fill(); c.fillStyle = g; c.fill();
}
function tRacimo(c, x, y, s, cols) { [[0, 0, 62], [64, 38, 56], [-58, 52, 54], [30, 116, 50]].forEach(([dx, dy, r], i) => tGlobo(c, x + dx * s, y + dy * s, r * s, cols[i % cols.length])); }
function tLlama(c, x, y, s) {
  const g = c.createRadialGradient(x, y, 2, x, y, 46 * s); g.addColorStop(0, "rgba(255,214,110,.55)"); g.addColorStop(1, "rgba(255,214,110,0)"); c.fillStyle = g; c.fillRect(x - 50 * s, y - 50 * s, 100 * s, 100 * s);
  c.fillStyle = "#ffb12a"; c.beginPath(); c.moveTo(x, y - 30 * s); c.bezierCurveTo(x + 22 * s, y - 6 * s, x + 14 * s, y + 16 * s, x, y + 16 * s); c.bezierCurveTo(x - 14 * s, y + 16 * s, x - 22 * s, y - 6 * s, x, y - 30 * s); c.fill();
  c.fillStyle = "#fff2a8"; c.beginPath(); c.ellipse(x, y + 4 * s, 6 * s, 10 * s, 0, 0, 7); c.fill();
}
function tVela(c, x, base, s, alto = 90, col = T_AZUL) {
  c.save(); tRR(c, x - 8 * s, base - alto * s, 16 * s, alto * s, 4 * s); c.clip(); c.fillStyle = "#fff"; c.fillRect(x - 10 * s, base - alto * s, 20 * s, alto * s);
  c.fillStyle = col; for (let i = -2; i < alto / 16 + 2; i++) { c.beginPath(); c.moveTo(x - 10 * s, base - i * 16 * s); c.lineTo(x + 10 * s, base - i * 16 * s - 10 * s); c.lineTo(x + 10 * s, base - i * 16 * s - 20 * s); c.lineTo(x - 10 * s, base - i * 16 * s - 10 * s); c.fill(); }
  c.restore(); tLlama(c, x, base - alto * s - 30 * s, s);
}
function tPastel(c, cx, base, s) {
  c.fillStyle = "rgba(0,0,0,.14)"; c.beginPath(); c.ellipse(cx, base + 6 * s, 215 * s, 26 * s, 0, 0, 7); c.fill();
  c.fillStyle = "#eadfca"; c.beginPath(); c.ellipse(cx, base - 4 * s, 200 * s, 24 * s, 0, 0, 7); c.fill();
  const x = cx - 150 * s, y = base - 150 * s; const g = c.createLinearGradient(x, 0, x + 300 * s, 0); g.addColorStop(0, "#fffaf0"); g.addColorStop(.7, "#fff6e6"); g.addColorStop(1, "#ead8bb");
  c.fillStyle = g; tRR(c, x, y, 300 * s, 140 * s, 16 * s); c.fill();
  c.fillStyle = "#4b2a1a"; tRR(c, x - 4 * s, y - 6 * s, 308 * s, 34 * s, 16 * s); c.fill();
  for (let i = 0; i < 8; i++) { tRR(c, x + 8 * s + i * 37 * s, y + 18 * s, 22 * s, (26 + (i * 17) % 38) * s, 11 * s); c.fill(); }
  for (let i = 0; i < 7; i++) { c.fillStyle = "#fff3de"; c.strokeStyle = "#e3cfae"; c.lineWidth = 2 * s; c.beginPath(); c.arc(x + 20 * s + i * 43 * s, y - 14 * s, 24 * s, 0, 7); c.fill(); c.stroke(); }
  tVela(c, cx, y - 26 * s, s);
}
function tCupcake(c, cx, base, s, col, vela) {
  c.fillStyle = col; c.beginPath(); c.moveTo(cx - 58 * s, base - 74 * s); c.lineTo(cx + 58 * s, base - 74 * s); c.lineTo(cx + 42 * s, base); c.lineTo(cx - 42 * s, base); c.fill();
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 3 * s; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(cx + i * 15 * s, base - 70 * s); c.lineTo(cx + i * 11 * s, base - 6 * s); c.stroke(); }
  [[-80, 76], [-108, 58], [-134, 40]].forEach(([dy, w]) => { c.fillStyle = "#fff6ea"; c.strokeStyle = "#e6d2b4"; c.lineWidth = 2 * s; c.beginPath(); c.ellipse(cx, base + dy * s, w * s, 24 * s, 0, 0, 7); c.fill(); c.stroke(); });
  if (vela) tVela(c, cx, base - 150 * s, s * .8, 60); else { c.fillStyle = T_CORINTO; c.beginPath(); c.arc(cx, base - 166 * s, 13 * s, 0, 7); c.fill(); }
}
function tRegalo(c, cx, base, s, col, cinta) {
  c.fillStyle = "rgba(0,0,0,.14)"; c.beginPath(); c.ellipse(cx, base + 4 * s, 150 * s, 18 * s, 0, 0, 7); c.fill();
  c.fillStyle = col; tRR(c, cx - 110 * s, base - 150 * s, 220 * s, 150 * s, 8 * s); c.fill(); tRR(c, cx - 122 * s, base - 196 * s, 244 * s, 54 * s, 8 * s); c.fill();
  c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(cx - 110 * s, base - 150 * s, 40 * s, 150 * s);
  c.fillStyle = cinta; c.fillRect(cx - 18 * s, base - 196 * s, 36 * s, 196 * s);
  [-1, 1].forEach((k) => { c.beginPath(); c.ellipse(cx + k * 38 * s, base - 226 * s, 38 * s, 22 * s, k * -.5, 0, 7); c.fill(); });
  c.beginPath(); c.arc(cx, base - 214 * s, 16 * s, 0, 7); c.fill();
}
function tMundo(c, cx, cy, r) {
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
  const g = c.createRadialGradient(cx - r * .35, cy - r * .35, r * .1, cx, cy, r); g.addColorStop(0, "#74c4ff"); g.addColorStop(1, "#14579b"); c.fillStyle = g; c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  c.fillStyle = "#58b472"; [[-.35, -.3, .42, .26, -.4], [.3, .1, .36, .42, .5], [-.2, .45, .3, .18, .2], [.05, -.65, .3, .12, 0]].forEach(([dx, dy, a, b, rot]) => { c.beginPath(); c.ellipse(cx + dx * r, cy + dy * r, a * r, b * r, rot, 0, 7); c.fill(); });
  c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 2; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(cx, cy, Math.abs(i) * r / 2.4 + 1, r, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(cx - r, cy + i * r / 2.6); c.lineTo(cx + r, cy + i * r / 2.6); c.stroke(); }
  const b = c.createRadialGradient(cx + r * .4, cy + r * .4, r * .5, cx + r * .4, cy + r * .4, r * 1.2); b.addColorStop(0, "rgba(0,0,0,0)"); b.addColorStop(1, "rgba(0,20,60,.45)"); c.fillStyle = b; c.fillRect(cx - r, cy - r, 2 * r, 2 * r); c.restore();
}
function tMaleta(c, cx, base, s, col) {
  c.fillStyle = "rgba(0,0,0,.14)"; c.beginPath(); c.ellipse(cx, base + 4 * s, 140 * s, 16 * s, 0, 0, 7); c.fill();
  c.strokeStyle = "#3b2a2a"; c.lineWidth = 12 * s; c.beginPath(); c.moveTo(cx - 42 * s, base - 170 * s); c.lineTo(cx - 42 * s, base - 205 * s); c.lineTo(cx + 42 * s, base - 205 * s); c.lineTo(cx + 42 * s, base - 170 * s); c.stroke();
  c.fillStyle = col; tRR(c, cx - 115 * s, base - 175 * s, 230 * s, 170 * s, 22 * s); c.fill();
  c.fillStyle = "rgba(0,0,0,.2)"; c.fillRect(cx - 62 * s, base - 175 * s, 16 * s, 170 * s); c.fillRect(cx + 46 * s, base - 175 * s, 16 * s, 170 * s);
  c.fillStyle = "#ffd25e"; c.beginPath(); c.arc(cx - 20 * s, base - 110 * s, 24 * s, 0, 7); c.fill(); c.fillStyle = T_AZUL; tEstrella(c, cx - 20 * s, base - 110 * s, 16 * s, T_AZUL);
  c.fillStyle = "#fff"; tRR(c, cx + 14 * s, base - 70 * s, 58 * s, 38 * s, 6 * s); c.fill(); tCorazon(c, cx + 43 * s, base - 52 * s, 13 * s, T_CORINTO);
  c.fillStyle = "#3b2a2a"; [-80, 80].forEach((d) => { c.beginPath(); c.arc(cx + d * s, base + 2 * s, 9 * s, 0, 7); c.fill(); });
}
function tPasaporte(c, cx, base, s, rot) {
  c.save(); c.translate(cx, base); c.rotate(rot); c.fillStyle = "#0a2a52"; tRR(c, -75 * s, -200 * s, 150 * s, 200 * s, 10 * s); c.fill();
  c.strokeStyle = "#d9b45a"; c.lineWidth = 4 * s; c.beginPath(); c.arc(0, -105 * s, 42 * s, 0, 7); c.stroke(); c.beginPath(); c.ellipse(0, -105 * s, 18 * s, 42 * s, 0, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(-42 * s, -105 * s); c.lineTo(42 * s, -105 * s); c.stroke(); c.fillStyle = "#d9b45a"; c.fillRect(-36 * s, -40 * s, 72 * s, 5 * s); c.restore();
}
function tFuego(c, x, y, r, col) {
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 5; c.lineCap = "round";
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; c.beginPath(); c.moveTo(x + Math.cos(a) * r * .4, y + Math.sin(a) * r * .4); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); c.beginPath(); c.arc(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, 4, 0, 7); c.fill(); }
}
function tSol(c, x, y, r) {
  c.strokeStyle = "#ffd25e"; c.lineWidth = 8; c.lineCap = "round"; for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; c.beginPath(); c.moveTo(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)); c.lineTo(x + Math.cos(a) * (r + 40), y + Math.sin(a) * (r + 40)); c.stroke(); }
  c.fillStyle = "#ffc93c"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}
function tOlas(c, y, col, amp, fase) { c.fillStyle = col; c.beginPath(); c.moveTo(0, 1080); for (let x = 0; x <= 1080; x += 20) c.lineTo(x, y + Math.sin(x / 90 + fase) * amp); c.lineTo(1080, 1080); c.fill(); }

function tBanderines(c, y, colores) {
  c.strokeStyle = "rgba(60,70,90,.55)"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, y - 20); c.quadraticCurveTo(540, y + 60, 1080, y - 20); c.stroke();
  for (let i = 0; i < 14; i++) {
    const t = (i + .5) / 14, x = t * 1080, yy = (1 - t) * (1 - t) * (y - 20) + 2 * t * (1 - t) * (y + 60) + t * t * (y - 20);
    c.fillStyle = colores[i % colores.length]; c.beginPath(); c.moveTo(x - 24, yy); c.lineTo(x + 24, yy); c.lineTo(x, yy + 34); c.fill();
  }
}
function tRayos(c, cx, cy, col1, col2) {
  for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = a + Math.PI / 24; c.fillStyle = i % 2 ? col1 : col2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 1600, cy + Math.sin(a) * 1600); c.lineTo(cx + Math.cos(b) * 1600, cy + Math.sin(b) * 1600); c.fill(); }
}
function tMontanas(c, base, cols) {
  cols.forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 1080); c.lineTo(0, base - k * 25);
    for (let x = 0; x <= 1080; x += 90) c.lineTo(x + 45, base - k * 25 - 70 - ((x / 90 + k * 3) % 3) * 38); c.lineTo(1080, base - k * 25); c.lineTo(1080, 1080); c.fill(); });
}
function tCiudad(c, base, col) {
  const r = tRng(21); c.fillStyle = col; let x = 0;
  while (x < 1080) { const w = 50 + r() * 60, alto = 80 + r() * 190; c.fillRect(x, base - alto, w, alto + 1080 - base); c.fillStyle = "rgba(255,226,140,.75)";
    for (let yy = base - alto + 14; yy < base - 10; yy += 26) for (let xx = x + 9; xx < x + w - 10; xx += 18) if (r() > .55) c.fillRect(xx, yy, 7, 10); c.fillStyle = col; x += w + 6; }
}
function tAurora(c) {
  [["rgba(80,220,170,.30)", 180], ["rgba(120,160,255,.26)", 260], ["rgba(190,120,255,.20)", 340]].forEach(([col, y], k) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= 1080; x += 20) c.lineTo(x, y + Math.sin(x / 140 + k * 2) * 46); c.lineTo(1080, y + 180); for (let x = 1080; x >= 0; x -= 20) c.lineTo(x, y + 180 + Math.sin(x / 120 + k) * 36); c.fill(); });
}
function tFlor(c, x, y, r, col) {
  c.fillStyle = col; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.ellipse(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .5, r * .3, a, 0, 7); c.fill(); }
  c.fillStyle = "#ffd25e"; c.beginPath(); c.arc(x, y, r * .26, 0, 7); c.fill();
}
function tLunares(c, col, sep) {
  c.fillStyle = col; for (let y = sep / 2; y < 1080; y += sep) for (let x = ((y / sep) % 2 ? sep / 2 : 0) + sep / 3; x < 1080; x += sep) { c.beginPath(); c.arc(x, y, sep / 5, 0, 7); c.fill(); }
}
function tCinta(c, y, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, y); c.lineTo(1080, y - 40); c.lineTo(1080, y + 10); c.lineTo(0, y + 50); c.fill(); }

/* ---------- los 24 diseños: fondo + centro + mensaje por defecto ---------- */
const TARJETAS = [
  { nombre: "Pastel y velas", msg: "Que este nuevo año de vida esté lleno de salud, alegría, éxito y muchos viajes.", cierre: "¡Que Dios te bendiga siempre!",
    fondo: (c) => { tGrad(c, [[0, "#bfe0ff"], [1, "#fff"]]); tNubes(c, [[90, 150, .9], [780, 90, 1], [820, 640, .7]]); tRacimo(c, 80, 560, .7, [T_CORINTO, T_AZUL, "#1d6fb8"]); tAvion(c, 960, 640, .8, -.35, T_AZUL); },
    centro: (c) => tPastel(c, 540, 1045, 1) },
  { nombre: "Alrededor del mundo", msg: "Gracias por ser parte de nuestro equipo y por seguir soñando con nosotros.", cierre: "¡Disfruta tu día al máximo!",
    fondo: (c) => { tGrad(c, [[0, "#a9d6ff"], [1, "#eef7ff"]]); tNubes(c, [[60, 120, .8], [800, 150, .9]]); c.strokeStyle = "#fff"; c.setLineDash([4, 12]); c.lineWidth = 5; c.beginPath(); c.moveTo(830, 760); c.bezierCurveTo(880, 700, 930, 680, 975, 600); c.stroke(); c.setLineDash([]); tAvion(c, 990, 585, .6, -.9, T_CORINTO); },
    centro: (c) => { tMundo(c, 700, 880, 150); tCupcake(c, 330, 1040, 1.1, T_CORINTO, true); tAvion(c, 120, 640, .6, -.2, T_AZUL); } },
  { nombre: "Regalo sorpresa", msg: "Hoy celebramos tu vida y todo lo que aportas cada día a nuestra familia Dream & Travel.", cierre: "¡Te mereces lo mejor!",
    fondo: (c) => { tGrad(c, [[0, "#fff3de"], [1, "#ffe3e8"]]); tConfeti(c, 7, 90, [T_CORINTO, T_AZUL, "#f2b632", "#4fa7e6"]); tRacimo(c, 985, 560, .6, [T_AZUL, T_CORINTO, "#f2b632"]); },
    centro: (c) => { tRegalo(c, 540, 1040, 1.15, T_AZUL, T_CORINTO); tRegalo(c, 250, 1040, .7, T_CORINTO, "#f2b632"); tRegalo(c, 840, 1040, .75, "#1d6fb8", "#fff"); } },
  { nombre: "Noche de estrellas", oscuro: true, banda: T_CORINTO, msg: "Que cada día de este nuevo año te lleve a destinos llenos de sueños cumplidos.", cierre: "¡Feliz vuelta al sol!",
    fondo: (c) => { tGrad(c, [[0, "#001d3a"], [1, "#0a4a80"]]); tEstrellas(c, 3, 70, "#ffe9a6"); c.fillStyle = "#ffe9a6"; c.beginPath(); c.arc(990, 70, 36, 0, 7); c.fill(); c.fillStyle = "#06305a"; c.beginPath(); c.arc(1004, 62, 33, 0, 7); c.fill(); },
    centro: (c) => tPastel(c, 540, 1040, .95) },
  { nombre: "Corinto de gala", oscuro: true, banda: T_AZUL, msg: "Gracias por tu esfuerzo y dedicación. ¡Eres parte fundamental de este equipo!", cierre: "¡Felicidades!",
    fondo: (c) => { tGrad(c, [[0, "#b3001f"], [1, "#5d000f"]]); tConfeti(c, 11, 110, ["#ffd25e", "#fff", "#7fc4ff"]); },
    centro: (c) => { tRegalo(c, 540, 1040, 1.1, T_AZUL, "#ffd25e"); tRacimo(c, 150, 760, .7, ["#fff", "#ffd25e", T_AZUL]); tRacimo(c, 940, 760, .7, ["#ffd25e", "#fff", T_AZUL]); } },
  { nombre: "Cupcakes", msg: "Que tu día esté lleno de sonrisas, pastel y momentos inolvidables.", cierre: "¡A celebrar!",
    fondo: (c) => { tGrad(c, [[0, "#fff6c9"], [1, "#ffe9d6"]]); c.fillStyle = "rgba(150,0,24,.07)"; for (let y = 30; y < 1080; y += 70) for (let x = (y / 70) % 2 ? 30 : 65; x < 1080; x += 70) { c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); } },
    centro: (c) => { tCupcake(c, 230, 1040, 1.15, T_AZUL, false); tCupcake(c, 540, 1040, 1.35, T_CORINTO, true); tCupcake(c, 850, 1040, 1.15, "#1d6fb8", false); } },
  { nombre: "Atardecer viajero", msg: "Que este nuevo ciclo te regale aventuras, paz y muchas razones para sonreír.", cierre: "¡Que Dios te bendiga siempre!",
    fondo: (c) => { tGrad(c, [[0, "#ffd9a0"], [.5, "#ffb3a0"], [1, "#8fb6e8"]]); tSol(c, 975, 90, 36); tNubes(c, [[80, 160, .8], [600, 110, .7]]); },
    centro: (c) => { tAvion(c, 300, 830, 1.5, -.25, T_AZUL); c.strokeStyle = "rgba(255,255,255,.8)"; c.setLineDash([2, 14]); c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(20, 960); c.bezierCurveTo(120, 920, 180, 900, 240, 860); c.stroke(); c.setLineDash([]); tCupcake(c, 740, 1040, 1.3, T_CORINTO, true); } },
  { nombre: "Maleta lista", msg: "Deseamos que este año tengas muchos viajes, nuevas historias y cero maletas perdidas.", cierre: "¡Buen viaje por la vida!",
    fondo: (c) => { tGrad(c, [[0, "#c4e6ff"], [1, "#f4fbff"]]); tNubes(c, [[70, 130, .8], [780, 170, .9]]); tAvion(c, 950, 620, .6, -.3, T_CORINTO); },
    centro: (c) => { tMaleta(c, 440, 1040, 1.3, T_CORINTO); tPasaporte(c, 780, 1040, 1.2, .12); tRacimo(c, 940, 780, .5, [T_AZUL, T_CORINTO]); } },
  { nombre: "Fuegos artificiales", oscuro: true, banda: T_CORINTO, msg: "¡Que tus sueños estallen en colores y se cumplan todos en este nuevo año!", cierre: "¡Brillas como nadie!",
    fondo: (c) => { tGrad(c, [[0, "#02122b"], [1, "#0b3a6e"]]); tEstrellas(c, 5, 40, "#fff"); tFuego(c, 80, 90, 55, "#ff6b81"); tFuego(c, 985, 95, 60, "#ffd25e"); tFuego(c, 970, 600, 55, "#7fd1ff"); tFuego(c, 90, 620, 55, "#ffd25e"); },
    centro: (c) => tPastel(c, 540, 1040, .95) },
  { nombre: "Playa", msg: "Que la vida te regale días de sol, mar tranquilo y mucha felicidad.", cierre: "¡Disfruta tu día!",
    fondo: (c) => { tGrad(c, [[0, "#9fd8ff"], [.62, "#e6f6ff"], [1, "#fff"]]); tSol(c, 975, 90, 36); tNubes(c, [[60, 150, .8]]); tOlas(c, 800, "#4fb2e6", 14, 0); tOlas(c, 850, "#2f93d4", 12, 2); tOlas(c, 960, "#f2dcae", 8, 1); },
    centro: (c) => { tCupcake(c, 300, 1050, 1.25, T_CORINTO, true); tPastel(c, 710, 1050, .8); } },
  { nombre: "Con cariño", msg: "Con cariño de todo el equipo: gracias por ser quien eres. ¡Te queremos!", cierre: "¡Un abrazo enorme!",
    fondo: (c) => { tGrad(c, [[0, "#ffe6ea"], [1, "#fff6f0"]]); const r = tRng(9); for (let i = 0; i < 26; i++) { c.globalAlpha = .25 + r() * .4; tCorazon(c, r() * 1080, r() * 1080, 14 + r() * 26, i % 3 ? T_CORINTO : T_AZUL); } c.globalAlpha = 1; },
    centro: (c) => { tCupcake(c, 330, 1040, 1.3, T_CORINTO, true); tRegalo(c, 760, 1040, 1.0, T_AZUL, "#fff"); } },
  { nombre: "Pasaporte y mundo", msg: "Feliz cumpleaños de parte de todo el equipo. Que cada destino te encuentre con bien.", cierre: "¡Que Dios te bendiga siempre!",
    fondo: (c) => { tGrad(c, [[0, "#fbf1dc"], [1, "#f1dfbd"]]); c.strokeStyle = "rgba(0,61,107,.12)"; c.lineWidth = 2; for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(540, 560, 90 + i * 70, 0, 7); c.stroke(); } for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(540, 560); c.lineTo(540 + Math.cos(i * Math.PI / 6) * 800, 560 + Math.sin(i * Math.PI / 6) * 800); c.stroke(); } },
    centro: (c) => { tPasaporte(c, 230, 1040, 1.3, -.1); tMundo(c, 540, 935, 120); tVela(c, 540, 815, 1, 50); tPasaporte(c, 860, 1040, 1.3, .1); tAvion(c, 710, 790, .5, -.4, T_CORINTO); } },
  { nombre: "Banderines", msg: "Hoy el equipo entero te manda un abrazo y los mejores deseos para este nuevo año.", cierre: "¡Que lo disfrutes mucho!",
    fondo: (c) => { tGrad(c, [[0, "#fff8e8"], [1, "#ffe9d0"]]); tBanderines(c, -14, [T_CORINTO, T_AZUL, "#f2b632", "#4fa7e6"]); tConfeti(c, 14, 50, [T_CORINTO, T_AZUL, "#f2b632"]); },
    centro: (c) => tPastel(c, 540, 1045, 1) },
  { nombre: "Rayos de sol", msg: "Eres una luz en este equipo. Que tu día brille tanto como tú.", cierre: "¡Feliz día!",
    fondo: (c) => { tGrad(c, [[0, "#fff6d6"], [1, "#ffe9a6"]]); tRayos(c, 540, 1080, "#ffe9a6", "#fff6d6"); tConfeti(c, 17, 60, [T_CORINTO, T_AZUL, "#ffb12a"]); },
    centro: (c) => { tRegalo(c, 540, 1040, 1.1, T_CORINTO, "#ffd25e"); tRacimo(c, 190, 780, .65, [T_AZUL, "#ffb12a", T_CORINTO]); tRacimo(c, 900, 780, .65, [T_CORINTO, T_AZUL, "#ffb12a"]); } },
  { nombre: "Montañas", msg: "Que cada meta que te propongas este año sea una cima alcanzada.", cierre: "¡Sigue llegando lejos!",
    fondo: (c) => { tGrad(c, [[0, "#9ccfff"], [1, "#f3fbff"]]); tSol(c, 960, 90, 36); tNubes(c, [[70, 150, .8], [620, 110, .8]]); tMontanas(c, 900, ["#7fa9d6", "#4f86bd", "#2c6196"]); },
    centro: (c) => { tAvion(c, 760, 790, 1, -.25, T_CORINTO); tCupcake(c, 300, 1050, 1.2, T_CORINTO, true); } },
  { nombre: "Ciudad de noche", oscuro: true, banda: T_CORINTO, msg: "Que esta noche y todo el año brillen con celebraciones y buenos momentos.", cierre: "¡Felicidades!",
    fondo: (c) => { tGrad(c, [[0, "#04122b"], [1, "#12457a"]]); tEstrellas(c, 8, 50, "#fff"); tFuego(c, 90, 100, 55, "#ffd25e"); tFuego(c, 980, 90, 55, "#ff6b81"); tCiudad(c, 960, "#03122a"); },
    centro: (c) => tPastel(c, 540, 1040, .85) },
  { nombre: "Aurora", oscuro: true, banda: T_AZUL, msg: "Que este nuevo año te llene de colores, calma y destinos soñados.", cierre: "¡Que Dios te bendiga siempre!",
    fondo: (c) => { tGrad(c, [[0, "#021a2e"], [1, "#0b5a6a"]]); tEstrellas(c, 12, 60, "#fff"); tAurora(c); },
    centro: (c) => { tRegalo(c, 540, 1040, 1.05, T_CORINTO, "#fff"); tRegalo(c, 260, 1040, .65, T_AZUL, "#ffd25e"); tRegalo(c, 830, 1040, .7, "#1d6fb8", "#ffd25e"); } },
  { nombre: "Azul clásico", oscuro: true, banda: T_CORINTO, msg: "Gracias por sumar siempre. Hoy toca celebrarte a ti.", cierre: "¡Muchas felicidades!",
    fondo: (c) => { tGrad(c, [[0, "#0a5a9a"], [1, "#002a4d"]]); c.fillStyle = "rgba(255,255,255,.06)"; [[90, 120, 170], [980, 220, 120], [880, 760, 200], [120, 780, 140]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }); tConfeti(c, 23, 80, ["#fff", "#ffd25e", "#ff8da0"]); },
    centro: (c) => { tCupcake(c, 250, 1040, 1.15, T_CORINTO, false); tCupcake(c, 540, 1040, 1.35, "#fff", true); tCupcake(c, 830, 1040, 1.15, T_CORINTO, false); } },
  { nombre: "Globos al cielo", msg: "Que tus ilusiones suban tan alto como estos globos. ¡Feliz cumpleaños!", cierre: "¡A volar!",
    fondo: (c) => { tGrad(c, [[0, "#8cc8ff"], [1, "#e9f6ff"]]); tNubes(c, [[80, 180, 1], [700, 140, .9], [380, 760, .7]]); tRacimo(c, 120, 420, .9, [T_CORINTO, T_AZUL, "#f2b632"]); tRacimo(c, 930, 460, .9, [T_AZUL, "#f2b632", T_CORINTO]); },
    centro: (c) => { tRegalo(c, 540, 1040, 1.05, T_AZUL, T_CORINTO); tAvion(c, 860, 780, .7, -.3, T_CORINTO); } },
  { nombre: "Flores", msg: "Que tu vida florezca cada día más y que nunca te falte alegría.", cierre: "¡Con mucho cariño!",
    fondo: (c) => { tGrad(c, [[0, "#ffeef2"], [1, "#fff9ee"]]); const r = tRng(31); for (let i = 0; i < 22; i++) { c.globalAlpha = .55; tFlor(c, r() * 1080, r() * 1080, 20 + r() * 30, i % 3 ? "#f59ab0" : (i % 2 ? "#ffd2dc" : "#9bc9f0")); } c.globalAlpha = 1; },
    centro: (c) => { tCupcake(c, 300, 1040, 1.3, "#e0587a", true); tCupcake(c, 780, 1040, 1.15, T_AZUL, false); } },
  { nombre: "Mapa de viajes", msg: "Que tu próximo año sea un viaje lleno de lugares nuevos y buenos recuerdos.", cierre: "¡Buen viaje por la vida!",
    fondo: (c) => { tGrad(c, [[0, "#f6ecd2"], [1, "#e9d6aa"]]); c.strokeStyle = T_CORINTO; c.globalAlpha = .45; c.setLineDash([2, 14]); c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(40, 900); c.bezierCurveTo(300, 700, 700, 1000, 1040, 760); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineCap = "butt"; tAvion(c, 120, 140, .5, .3, T_AZUL); tAvion(c, 960, 960, .45, -.5, T_CORINTO); },
    centro: (c) => { tMundo(c, 540, 930, 125); tPasaporte(c, 250, 1040, 1.2, -.1); tMaleta(c, 850, 1040, .95, T_AZUL); } },
  { nombre: "Isla tropical", msg: "Que la vida te regale sol, descanso y muchas aventuras por descubrir.", cierre: "¡Disfruta tu día!",
    fondo: (c) => { tGrad(c, [[0, "#ffe2a8"], [.55, "#bfe6ff"], [1, "#e9f8ff"]]); tSol(c, 120, 100, 40); tNubes(c, [[640, 120, .8]]); tOlas(c, 820, "#59bde8", 14, 1); tOlas(c, 880, "#2f93d4", 12, 3); tOlas(c, 975, "#0f6fb0", 10, 0); },
    centro: (c) => { tMaleta(c, 330, 1000, 1, T_CORINTO); tCupcake(c, 740, 1010, 1.1, T_AZUL, true); tAvion(c, 900, 760, .6, -.3, "#fff"); } },
  { nombre: "Fiesta dorada", oscuro: true, banda: T_CORINTO, msg: "Mereces una celebración de oro. ¡Que este año sea brillante para ti!", cierre: "¡Brillas como nadie!",
    fondo: (c) => { tGrad(c, [[0, "#002e57"], [1, "#00162d"]]); tCinta(c, 140, "rgba(255,210,94,.18)"); tEstrellas(c, 33, 60, "#ffd25e"); tConfeti(c, 29, 90, ["#ffd25e", "#fff", T_CORINTO]); },
    centro: (c) => { tPastel(c, 540, 1045, .95); tRacimo(c, 130, 780, .6, ["#ffd25e", "#fff", T_CORINTO]); tRacimo(c, 950, 780, .6, [T_CORINTO, "#ffd25e", "#fff"]); } },
  { nombre: "Lunares", msg: "Un día especial para una persona especial. ¡Disfrútalo al máximo!", cierre: "¡Un abrazo enorme!",
    fondo: (c) => { tGrad(c, [[0, "#d7ecff"], [1, "#f2f9ff"]]); tLunares(c, "rgba(0,61,107,.08)", 90); tLunares(c, "rgba(150,0,24,.07)", 180); },
    centro: (c) => { tRegalo(c, 280, 1040, .85, T_CORINTO, "#fff"); tPastel(c, 700, 1045, .8); tRacimo(c, 960, 800, .5, [T_AZUL, T_CORINTO]); } },
];

function tAjustar(c, texto, ancho, tam, estilo = "") {
  do { c.font = `${estilo}${tam}px ${T_FUENTE}`; tam -= 2; } while (c.measureText(texto).width > ancho && tam > 18);
}
function tLineas(c, texto, ancho) {
  const palabras = texto.split(/\s+/), lineas = []; let l = "";
  palabras.forEach((p) => { const t = l ? l + " " + p : p; if (c.measureText(t).width > ancho && l) { lineas.push(l); l = p; } else l = t; });
  if (l) lineas.push(l); return lineas;
}
function dibujarTarjeta(canvas, idx, nombre, mensaje, cierre, tam = 1080) {
  canvas.width = canvas.height = tam; const c = canvas.getContext("2d"); c.setTransform(tam / 1080, 0, 0, tam / 1080, 0, 0);
  const v = TARJETAS[idx], tinta = v.oscuro ? "#fff" : T_AZUL, acento = v.oscuro ? "#ffd6dc" : T_CORINTO;
  c.lineCap = "butt"; c.textAlign = "center"; c.textBaseline = "alphabetic";
  v.fondo(c);
  // marca
  c.fillStyle = tinta; tAjustar(c, "Dream & Travel", 380, 60, "bold ");
  const anchoMarca = c.measureText("Dream & Travel").width; c.fillText("Dream & Travel", 575, 88); tAvion(c, 575 - anchoMarca / 2 - 40, 70, .5, -.3, acento);
  // título
  c.fillStyle = tinta; tAjustar(c, "¡Feliz", 700, 130, "bold "); c.fillText("¡Feliz", 540, 215);
  tAjustar(c, "Cumpleaños!", 900, 138, "bold "); c.fillText("Cumpleaños!", 540, 345);
  // banda con el nombre
  const banda = v.banda || T_AZUL;
  c.fillStyle = "rgba(0,0,0,.28)"; [[70, 462, 120, 502], [1010, 462, 960, 502]].forEach(([x0, y0, x1, y1]) => { c.beginPath(); c.moveTo(x0, y0 - 38); c.lineTo(x0 + (x1 > x0 ? 60 : -60), y0 - 38); c.lineTo(x1, y1 - 38); c.fill(); });
  c.fillStyle = banda; c.beginPath(); c.moveTo(50, 390); c.lineTo(1030, 380); c.lineTo(1014, 435); c.lineTo(1030, 490); c.lineTo(50, 480); c.lineTo(66, 435); c.closePath(); c.fill();
  c.fillStyle = "#fff"; tAjustar(c, nombre || "Nombre", 840, 62); c.fillText(nombre || "Nombre", 540, 456);
  // mensaje y cierre
  c.fillStyle = tinta; c.font = `38px ${T_FUENTE}`;
  tLineas(c, mensaje, 760).slice(0, 3).forEach((l, i) => c.fillText(l, 540, 548 + i * 46));
  if (cierre) { c.fillStyle = acento; tAjustar(c, cierre, 620, 40, "bold "); c.fillText(cierre, 540, 700); }
  v.centro(c);
}

/* ---------- ventana para elegir, editar y copiar ---------- */
async function abrirTarjeta(persona) {
  const nombre = typeof persona === "string" ? persona : (persona.nombre || "");
  const est = { i: 0 };
  const vista = h("canvas", { class: "tarj-vista" });
  const nom = h("input", { value: nombre, placeholder: "Nombre en la tarjeta" });
  const msg = h("textarea", { rows: 3 });
  const cie = h("input", { placeholder: "Frase final (opcional)" });
  const miniaturas = TARJETAS.map((v, i) => { const cv = h("canvas", { class: "tarj-mini", title: v.nombre, onclick: () => elegir(i, true) }); dibujarTarjeta(cv, i, "Nombre", v.msg, v.cierre, 150); return cv; });
  function pintar() { dibujarTarjeta(vista, est.i, nom.value.trim(), msg.value.trim(), cie.value.trim(), 1080); miniaturas.forEach((m, i) => m.classList.toggle("sel", i === est.i)); }
  function elegir(i, texto) { est.i = i; if (texto) { msg.value = TARJETAS[i].msg; cie.value = TARJETAS[i].cierre; } pintar(); }
  elegir(0, true);
  [nom, msg, cie].forEach((e) => e.addEventListener("input", debounce(pintar, 120)));
  const blob = () => new Promise((ok) => vista.toBlob(ok, "image/png"));
  async function copiar() {
    pintar();
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": await blob() })]); toast("Tarjeta copiada. Solo pégala (Ctrl + V)."); }
    catch (e) { await guardar(true); }
    return false;
  }
  async function guardar(porFallo) {
    pintar();
    const datos = vista.toDataURL("image/png").split(",")[1];
    const r = await intentar(() => llamar("tarjeta_guardar", datos, "Cumpleanos " + (nom.value.trim() || "tarjeta") + ".png"));
    if (r && r.ruta) toast(porFallo ? "No se pudo copiar; la guardé como imagen para que la adjuntes." : "Tarjeta guardada.");
    return false;
  }
  const cuerpo = h("div", { class: "tarj" },
    h("div", { class: "tarj-izq" }, vista),
    h("div", { class: "tarj-der" },
      h("div", { class: "tarj-cab" }, "Elige un diseño"), h("div", { class: "tarj-grid" }, miniaturas),
      h("label", {}, "Nombre"), nom, h("label", {}, "Mensaje"), msg, h("label", {}, "Frase final"), cie));
  await modal("Tarjeta de cumpleaños", cuerpo, [
    { texto: "Cerrar", valor: false },
    { texto: "Guardar imagen", antes: () => guardar(false).then(() => false) },
    { texto: "Copiar imagen", tipo: "pri", antes: copiar }], { ancho: "880px" });
}
