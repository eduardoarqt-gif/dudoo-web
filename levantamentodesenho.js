/* Dudoo Web — LEVANTAMENTO DE OBRA, MODO DESENHO em TELA CHEIA (03/12/2026). Overlay limpo (como `#medida`/`med-ver`): só a ferramenta e uma barra mínima — Salvar, Voltar (sai guardando o
   rascunho), Descartar (apaga o rascunho) e Reiniciar (limpa o desenho). O rascunho é guardado no aparelho a cada mudança (`lev.local.rasc[ambiente]`) e reaberto de onde parou.
   Toque, dedo ou Apple Pencil: tudo por pointer events; a página de baixo não rola. Geometria e cotas pendentes: levantamento.js (espelho do Arq). */
"use strict";

const ed = { amb: null, orig: null, tool: "canto", vaoTipo: "porta", livre: false, painel: false, hist: [], fut: [], esc: 0.45, ox: 40, oy: 40, ptrs: new Map(), arrasto: null, zonaPts: [], sel: "" };
const LEV_PADROES_CHAVE = "dudoo_lev_padroes";
const levPadroes = () => Object.assign({}, LEV_PADROES, ler(LEV_PADROES_CHAVE, {}));

function levDesAbrir(a) {
  const rasc = lev.local.rasc[a.id];
  ed.orig = a; ed.amb = levClone(rasc || a); ed.hist = []; ed.fut = []; ed.tool = "canto"; ed.zonaPts = []; ed.sel = ""; ed.painel = false;
  ed.amb.cantos = ed.amb.cantos || []; ed.amb.paredes = ed.amb.paredes || [];
  ed.amb.fechado = ed.amb.cantos.length >= 3 && ed.amb.fechado !== false;
  let el = document.getElementById("levd");
  if (!el) { el = document.createElement("div"); el.id = "levd"; document.body.appendChild(el); }
  levDesMontar(); levDesEnquadrar(true);
}
function levDesRedesenhar() { if (document.getElementById("levd")) { if (ed.amb && levAmb()) { /* mudanças feitas por folhas já estão no objeto do ambiente */ } levDesPintar(); levDesPainel(); } }
function levDesMontar() {
  const el = document.getElementById("levd");
  el.innerHTML = `<div class="levd-barra"><button class="btn peq" data-levd="salvar">Salvar</button><button class="btn o peq" data-levd="voltar">Voltar</button><button class="btn o peq" data-levd="descartar">Descartar</button><button class="btn o peq" data-levd="reiniciar">Reiniciar</button>
      <span class="levd-nome">${esc(ed.amb.nome)}</span>${levIndicadores()}</div>
    <div class="levd-ferr" id="levd-ferr"></div>
    <canvas id="levd-cv"></canvas>
    <div class="levd-zoom"><button class="btn o peq" data-levd="mais">+</button><button class="btn o peq" data-levd="menos">−</button><button class="btn o peq" data-levd="enquadra">⤢</button></div>
    <div class="levd-painel" id="levd-painel"></div>`;
  const cv = document.getElementById("levd-cv");
  cv.addEventListener("pointerdown", levDesDown); cv.addEventListener("pointermove", levDesMove); cv.addEventListener("pointerup", levDesUp); cv.addEventListener("pointercancel", levDesUp);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); levDesZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
  levDesFerramentas(); levDesPintar(); levDesPainel();
}
function levDesFerramentas() {
  const f = document.getElementById("levd-ferr"); if (!f) return;
  const b = (t, rot) => `<button class="btn ${ed.tool === t ? "" : "o"} peq" data-levd="ferr" data-t="${t}">${rot}</button>`;
  f.innerHTML = `${b("canto", "Cantos")}${b("mover", "Mover")}${b("vao", "Vão")}${b("zona", "Zona PD")}${b("pino", "Pino")}
    <button class="btn o peq" data-levd="desfaz" ${ed.hist.length ? "" : "disabled"}>↶</button><button class="btn o peq" data-levd="refaz" ${ed.fut.length ? "" : "disabled"}>↷</button>
    <button class="btn ${ed.livre ? "" : "o"} peq" data-levd="livre">${ed.livre ? "Ângulo livre" : "Ortogonal"}</button><button class="btn o peq" data-levd="painel">Cotas ${levPendentes(ed.amb).length || "✓"}</button>
    ${ed.tool === "vao" ? Object.entries(LEV_VAOS).map(([k, n]) => `<button class="btn ${ed.vaoTipo === k ? "" : "o"} peq" data-levd="vaotipo" data-t="${k}">${n}</button>`).join("") + '<button class="btn o peq" data-levd="padroes">Medidas padrão</button>' : ""}
    ${ed.tool === "zona" && ed.zonaPts.length >= 3 ? '<button class="btn peq" data-levd="zonafecha">Fechar zona</button>' : ""}
    ${ed.sel.startsWith("e:") ? '<button class="btn o peq" data-levd="girar">Girar escada</button>' : ""}`;
}
function levDesGuardar() { lev.local.rasc[ed.orig.id] = levClone(ed.amb); levGravar(); }
function levDesMudou(antes) {
  ed.hist.push(antes || JSON.stringify(ed.amb)); if (ed.hist.length > 60) ed.hist.shift(); ed.fut = [];
  while (ed.amb.paredes.length < ed.amb.cantos.length) ed.amb.paredes.push(levNovaParede());
  ed.amb.paredes.length = ed.amb.cantos.length;
  levDesGuardar(); levDesFerramentas(); levDesPintar(); levDesPainel();
}
const levDesSnap = () => JSON.stringify(ed.amb);
function levDesRestaurar(texto) { ed.amb = JSON.parse(texto); levDesGuardar(); levDesFerramentas(); levDesPintar(); levDesPainel(); }

// ------------------------------------------------------------------ coordenadas
function levDesTela(x, y) { return [x * ed.esc + ed.ox, y * ed.esc + ed.oy]; }
function levDesMundo(cx, cy) { const r = document.getElementById("levd-cv").getBoundingClientRect(); return [(cx - r.left - ed.ox) / ed.esc, (cy - r.top - ed.oy) / ed.esc]; }
function levDesZoom(f, cx, cy) {
  const r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, nova = Math.min(4, Math.max(0.05, ed.esc * f));
  ed.ox = px - ((px - ed.ox) / ed.esc) * nova; ed.oy = py - ((py - ed.oy) / ed.esc) * nova; ed.esc = nova; levDesPintar();
}
function levDesPontosGeo() { const g = levGeo(ed.amb); return ed.amb.fechado && g.pontos.length >= 3 ? g.pontos : ed.amb.cantos; }
function levDesEnquadrar(primeira) {
  const cv = document.getElementById("levd-cv"); if (!cv) return;
  const r = cv.getBoundingClientRect(), pts = levDesPontosGeo();
  if (!pts.length) { ed.esc = 0.45; ed.ox = r.width / 2 - 200; ed.oy = r.height / 2 - 150; if (!primeira) levDesPintar(); return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs) + 160, h = Math.max(...ys) - Math.min(...ys) + 160;
  ed.esc = Math.min(r.width / w, (r.height - 120) / h, 2); ed.ox = (r.width - (Math.max(...xs) - Math.min(...xs)) * ed.esc) / 2 - Math.min(...xs) * ed.esc; ed.oy = 60 + ((r.height - 120) - (Math.max(...ys) - Math.min(...ys)) * ed.esc) / 2 - Math.min(...ys) * ed.esc;
  if (!primeira) levDesPintar();
}

// ------------------------------------------------------------------ desenho
function levDesParedeSeg(i, g) {
  const a = ed.amb, n = a.cantos.length, pts = levDesPontosGeo();
  if (a.fechado) return [pts[i], pts[(i + 1) % n]];
  return i < n - 1 ? [a.cantos[i], a.cantos[i + 1]] : null;
}
function levDesEscadaPolis(e) {
  const g = e.pos.giro || 0, rot = ([x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]);
  return levEscadaPoligonos(e).map((p) => p.map((q) => { const r = rot(q); return [r[0] + e.pos.x, r[1] + e.pos.y]; }));
}
function levDesPintar() {
  const cv = document.getElementById("levd-cv"); if (!cv || !ed.amb) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const a = ed.amb, n = a.cantos.length, esp = Math.max(3, lev.doc.espessura_parede * ed.esc), pts = levDesPontosGeo(), vet = a.fechado ? levVetores(a) : null;
  ctx.fillStyle = "#EFEEEA"; ctx.fillRect(0, 0, r.width, r.height);
  // grade discreta
  ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.lineWidth = 1; const passo = 100 * ed.esc;
  if (passo > 8) { for (let x = ed.ox % passo; x < r.width; x += passo) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, r.height); ctx.stroke(); } for (let y = ed.oy % passo; y < r.height; y += passo) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(r.width, y); ctx.stroke(); } }
  // zonas de pé-direito
  (a.zonas_pd || []).forEach((z) => { ctx.beginPath(); z.poligono.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = z.altura ? "rgba(138,109,59,.18)" : "rgba(179,38,30,.15)"; ctx.fill(); ctx.setLineDash([6, 4]); ctx.strokeStyle = "#8a6d3b"; ctx.stroke(); ctx.setLineDash([]); const cx = z.poligono.reduce((t, p) => t + p[0], 0) / z.poligono.length, cy = z.poligono.reduce((t, p) => t + p[1], 0) / z.poligono.length, [tx, ty] = levDesTela(cx, cy); ctx.fillStyle = z.altura ? "#6b5428" : "#B3261E"; ctx.font = "12px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText(`PD ${z.altura ? levFmt(z.altura) : "?"} ${z.rotulo || ""}`, tx, ty); });
  if (a.fechado && pts.length >= 3) { ctx.beginPath(); pts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = "rgba(156,138,110,.14)"; ctx.fill(); }
  // paredes
  const segs = [];
  for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i); if (!s) continue; segs.push(s); const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]); ctx.lineWidth = esp; ctx.lineCap = "round"; ctx.strokeStyle = "#555"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  // vãos
  a.vaos.forEach((v) => {
    const s = levDesParedeSeg(v.parede); if (!s || !vet) return;
    const comp = vet[v.parede].c, [ini, fim] = levIntervalo(v, comp), ux = vet[v.parede].ux, uy = vet[v.parede].uy, p0 = [s[0][0] + ux * ini, s[0][1] + uy * ini], p1 = [s[0][0] + ux * fim, s[0][1] + uy * fim];
    const [x0, y0] = levDesTela(...p0), [x1, y1] = levDesTela(...p1);
    ctx.lineCap = "butt"; ctx.lineWidth = esp + 2; ctx.strokeStyle = "#EFEEEA"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    const pend = !v.confirmado || (v.distancia == null && !v.centralizado);
    ctx.strokeStyle = pend ? "#B3261E" : v.tipo === "janela" || v.tipo === "porta_janela" ? "#2f6f9f" : "#8a5a2b"; ctx.lineWidth = 2;
    if (v.tipo === "janela" || v.tipo === "porta_janela") { const nx = -uy * esp * 0.4, ny = ux * esp * 0.4; [-1, 0, 1].forEach((k) => { ctx.beginPath(); ctx.moveTo(x0 + nx * k, y0 + ny * k); ctx.lineTo(x1 + nx * k, y1 + ny * k); ctx.stroke(); }); }
    if (v.tipo === "porta" || v.tipo === "porta_janela") { const l = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0), ini0 = v.dobradica === "inicio", [hx, hy] = ini0 ? [x0, y0] : [x1, y1], base = ini0 ? ang : ang + Math.PI, sinal = (v.abertura === "dentro" ? 1 : -1) * (vet && levGeo(a).orient > 0 ? -1 : 1) * (ini0 ? -1 : 1); ctx.beginPath(); ctx.arc(hx, hy, l, base, base + sinal * Math.PI / 2, sinal < 0); ctx.stroke(); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(base + sinal * Math.PI / 2) * l, hy + Math.sin(base + sinal * Math.PI / 2) * l); ctx.stroke(); }
    if (v.tipo === "vao_livre") { ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); }
  });
  // lacuna do fechamento
  if (a.fechado) { const g = levGeo(a); if (!g.fecha && pts.length) { const fim = [g.pontos[n - 1][0] + vet[n - 1].ux * vet[n - 1].c, g.pontos[n - 1][1] + vet[n - 1].uy * vet[n - 1].c], [x0, y0] = levDesTela(...fim), [x1, y1] = levDesTela(...g.pontos[0]); ctx.setLineDash([6, 4]); ctx.strokeStyle = "#B3261E"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); } }
  // escadas
  (a.escadas || []).forEach((e) => { const ps = levDesEscadaPolis(e); ps.forEach((p) => { ctx.beginPath(); p.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fill(); ctx.strokeStyle = ed.sel === "e:" + e.id ? "#B3261E" : "#7a6a55"; ctx.lineWidth = 1; ctx.stroke(); }); if (ps.length) { const c = ps[0][0], [sx, sy] = levDesTela(...c); ctx.fillStyle = "#555"; ctx.font = "11px Jost, sans-serif"; ctx.textAlign = "left"; ctx.fillText("SOBE", sx + 4, sy - 4); } });
  // cotas das paredes (tocar para digitar)
  ed.rotulos = [];
  for (let i = 0; i < n; i++) {
    const s = levDesParedeSeg(i); if (!s) continue;
    const p = a.paredes[i], ang = p.angular, pend = ang && ang.metodo === "catetos" ? !(ang.a && ang.b) : !p.medida;
    const mx = (s[0][0] + s[1][0]) / 2, my = (s[0][1] + s[1][1]) / 2, dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l = Math.hypot(dx, dy) || 1, off = (esp / 2 + 18) / ed.esc;
    let nx = dy / l, ny = -dx / l; if (a.fechado && levGeo(a).orient < 0) { nx = -nx; ny = -ny; }
    const [tx, ty] = levDesTela(mx + nx * off * (a.fechado ? 1 : 1), my + ny * off), v = a.fechado ? levVetores(a)[i].c : l, est = (a.estimadas || {})["parede:" + i] ? "~" : "";
    const txt = pend ? "?" : `${est}${levFmt(v)}`;
    ctx.font = "600 13px Jost, sans-serif"; ctx.textAlign = "center"; const w = ctx.measureText(txt).width + 14;
    ctx.fillStyle = pend ? "#B3261E" : est ? "#C27A00" : "#1B1B1B"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(tx - w / 2, ty - 11, w, 22, 6) : ctx.rect(tx - w / 2, ty - 11, w, 22); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(txt, tx, ty + 4); ed.rotulos.push({ i, x: tx, y: ty, w });
    if (ed.livre || p.angulo || ang) { const g = a.fechado ? levTrechoAngulo(a, i) : null; if (g) { ctx.fillStyle = "#555"; ctx.font = "11px Jost, sans-serif"; ctx.fillText(`${levFmt(g)}°`, tx, ty + 22); } }
  }
  // cantos
  a.cantos.forEach((c, i) => { const [x, y] = levDesTela(...(pts[i] || c)); ctx.beginPath(); ctx.arc(x, y, i === 0 ? 8 : 6, 0, 7); ctx.fillStyle = i === 0 ? "#B3261E" : "#fff"; ctx.fill(); ctx.strokeStyle = "#333"; ctx.lineWidth = 2; ctx.stroke(); });
  // pinos da planta
  (a.pinos || []).filter((q) => q.parede == null).forEach((q) => { const [x, y] = levDesTela(q.x, q.y); ctx.fillStyle = "#6B4FA0"; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "600 12px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText(q.numero, x, y + 4); });
  // zona em desenho
  if (ed.zonaPts.length) { ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 2; ctx.beginPath(); ed.zonaPts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.stroke(); ed.zonaPts.forEach(([x, y]) => { const [sx, sy] = levDesTela(x, y); ctx.fillStyle = "#8a6d3b"; ctx.fillRect(sx - 4, sy - 4, 8, 8); }); }
  // avisos
  const av = levAvisos(a).concat(a.escadas.flatMap((e) => levEscadaCalc(e).avisos));
  if (av.length) { ctx.fillStyle = "rgba(179,38,30,.92)"; ctx.fillRect(10, r.height - 34, Math.min(r.width - 20, 640), 26); ctx.fillStyle = "#fff"; ctx.font = "12px Jost, sans-serif"; ctx.textAlign = "left"; ctx.fillText(av[0].slice(0, 90), 18, r.height - 16); }
}
function levTrechoAngulo(a, i) {
  const v = levVetores(a), n = v.length, p = a.paredes[i]; if (!(p.angulo || p.angular)) return null;
  const ant = v[(i + n - 1) % n], seg = v[(i + 1) % n], t = levTrecho(a, i, [ant.ux, ant.uy], [seg.ux, seg.uy], ant.c, levOrientCroqui(a.cantos));
  return t ? t.angulo : null;
}

// ------------------------------------------------------------------ toque
function levDesDistSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function levDesDown(e) {
  const cv = e.currentTarget; cv.setPointerCapture(e.pointerId);
  const agora = Date.now();
  ed.ptrs.forEach((v, k) => { if (agora - v.t > 3000) ed.ptrs.delete(k); });          // toque que ficou "preso" (levantou sem avisar) não pode virar pinça para sempre
  ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: agora, tol: e.pointerType === "mouse" ? 5 : 14 });
  if (ed.ptrs.size === 2) { const [a, b] = [...ed.ptrs.values()]; ed.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), esc: ed.esc }; ed.arrasto = null; return; }
  const w = levDesMundo(e.clientX, e.clientY), raio = 20 / ed.esc, a = ed.amb, pts = levDesPontosGeo();
  ed.arrasto = { tipo: "pan", ox: ed.ox, oy: ed.oy, cx: e.clientX, cy: e.clientY, mexeu: false };
  if (ed.tool === "mover") {
    const k = pts.findIndex((c) => Math.hypot(c[0] - w[0], c[1] - w[1]) < raio);
    if (k >= 0) { ed.arrasto = { tipo: "canto", k, antes: levDesSnap(), mexeu: false, sync: false }; return; }
    const esc = [...(a.escadas || [])].reverse().find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p)));
    if (esc) { ed.sel = "e:" + esc.id; ed.arrasto = { tipo: "escada", id: esc.id, x0: esc.pos.x, y0: esc.pos.y, w0: w, antes: levDesSnap(), mexeu: false }; levDesFerramentas(); levDesPintar(); return; }
    const pino = (a.pinos || []).find((q) => q.parede == null && Math.hypot(q.x - w[0], q.y - w[1]) < raio);
    if (pino) ed.arrasto = { tipo: "pino", id: pino.id, antes: levDesSnap(), mexeu: false };
  }
}
function levDesMove(e) {
  const p = ed.ptrs.get(e.pointerId); if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (ed.ptrs.size === 2 && ed.pinch) { const [a, b] = [...ed.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); levDesZoom((d / ed.pinch.d) * ed.pinch.esc / ed.esc, (a.x + b.x) / 2, (a.y + b.y) / 2); return; }
  const g = ed.arrasto; if (!g) return;
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (p.tol || 6)) g.mexeu = true;       // dedo e caneta tremem mais que o mouse: toque curto com folga é toque, não arrasto
  if (!g.mexeu) return;
  const w = levDesMundo(e.clientX, e.clientY), a = ed.amb;
  if (g.tipo === "pan") { ed.ox = g.ox + e.clientX - g.cx; ed.oy = g.oy + e.clientY - g.cy; levDesPintar(); }
  else if (g.tipo === "canto") {
    if (!g.sync) { const pts = levDesPontosGeo(); if (a.fechado) a.cantos = pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); g.sync = true; const n = a.cantos.length; [g.k, (g.k + n - 1) % n].forEach((i) => { if (a.paredes[i] && a.paredes[i].medida) { a.paredes[i].medida = null; g.limpou = true; } }); }
    a.cantos[g.k] = [Math.round(w[0]), Math.round(w[1])]; levDesPintar();
  } else if (g.tipo === "escada") { const s = a.escadas.find((q) => q.id === g.id); s.pos.x = Math.round(g.x0 + w[0] - g.w0[0]); s.pos.y = Math.round(g.y0 + w[1] - g.w0[1]); levDesPintar(); }
  else if (g.tipo === "pino") { const q = a.pinos.find((x) => x.id === g.id); q.x = Math.round(w[0]); q.y = Math.round(w[1]); levDesPintar(); }
}
function levDesUp(e) {
  const p = ed.ptrs.get(e.pointerId); ed.ptrs.delete(e.pointerId);
  if (ed.ptrs.size < 2) ed.pinch = null;
  const g = ed.arrasto; ed.arrasto = null; if (!p || !g) return;
  if (g.mexeu) { if (g.tipo !== "pan") { levDesMudou(g.antes); if (g.limpou) avisar("As medidas das paredes vizinhas foram apagadas: digite de novo."); } return; }
  levDesToque(e.clientX, e.clientY);
}
function levDesToque(cx, cy) {
  const a = ed.amb, w = levDesMundo(cx, cy), r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, pts = levDesPontosGeo(), raio = 20 / ed.esc;
  const rot = (ed.rotulos || []).find((l) => Math.abs(px - l.x) < l.w / 2 + 4 && Math.abs(py - l.y) < 14);
  if (rot && ed.tool !== "canto") { levDesCota(rot.i); return; }
  if (rot && ed.tool === "canto" && a.fechado) { levDesCota(rot.i); return; }
  if (ed.tool === "canto") {
    if (a.fechado) return;
    const n = a.cantos.length;
    if (n >= 3 && Math.hypot(pts[0][0] - w[0], pts[0][1] - w[1]) < raio) { const antes = levDesSnap(); a.fechado = true; levDesMudou(antes); levDesEnquadrar(); return; }
    let q = [Math.round(w[0]), Math.round(w[1])];
    if (n && !ed.livre) { const u = a.cantos[n - 1]; if (Math.abs(q[0] - u[0]) >= Math.abs(q[1] - u[1])) q[1] = u[1]; else q[0] = u[0]; }
    if (n && !ed.livre) { const t = 14 / ed.esc; a.cantos.forEach((c, k) => { if (k === n - 1) return; if (Math.abs(q[0] - c[0]) < t) q[0] = c[0]; if (Math.abs(q[1] - c[1]) < t) q[1] = c[1]; }); }
    if (n && Math.hypot(q[0] - a.cantos[n - 1][0], q[1] - a.cantos[n - 1][1]) < 10) return;
    const antes = levDesSnap(); a.cantos.push(q); levDesMudou(antes); return;
  }
  if (ed.tool === "vao") {
    if (!a.fechado) { avisar("Feche o contorno antes de colocar vãos."); return; }
    const n = a.cantos.length; let melhor = -1, d0 = raio;
    for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i), d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; melhor = i; } }
    const exist = melhor >= 0 ? null : a.vaos.find((v) => false);
    if (melhor < 0) return;
    const hit = a.vaos.find((v) => { if (v.parede !== melhor) return false; const vt = levVetores(a)[melhor], s = levDesParedeSeg(melhor), [ini, fim] = levIntervalo(v, vt.c), t = (w[0] - s[0][0]) * vt.ux + (w[1] - s[0][1]) * vt.uy; return t >= ini && t <= fim; });
    if (hit) { levVaoEditar(a, hit.id); return; }
    void exist;
    const pad = levPadroes()[ed.vaoTipo], antes = levDesSnap();
    const v = { id: "v" + levId(), tipo: ed.vaoTipo, parede: melhor, largura: pad[0], altura: pad[1], peitoril: pad[2], confirmado: false, distancia: null, centralizado: false, ref: "inicio", dobradica: "inicio", abertura: "dentro",
      folhas: ed.vaoTipo === "janela" ? "correr" : ed.vaoTipo === "vao_livre" ? "fixa" : "abrir", n_folhas: ed.vaoTipo === "janela" ? 2 : 1, obs: "" };
    a.vaos.push(v); levDesMudou(antes); levVaoEditar(a, v.id); return;
  }
  if (ed.tool === "zona") { ed.zonaPts.push([Math.round(w[0]), Math.round(w[1])]); levDesFerramentas(); levDesPintar(); return; }
  if (ed.tool === "pino") { levPinoEditar(a, null, { x: Math.round(w[0]), y: Math.round(w[1]), parede: null }); return; }
  if (ed.tool === "mover") {
    const v = a.vaos.find((v2) => { const vet = a.fechado ? levVetores(a) : null; if (!vet) return false; const s = levDesParedeSeg(v2.parede), vt = vet[v2.parede], [ini, fim] = levIntervalo(v2, vt.c), t = (w[0] - s[0][0]) * vt.ux + (w[1] - s[0][1]) * vt.uy; return levDesDistSeg(w, s[0], s[1]) < raio && t >= ini && t <= fim; });
    if (v) { levVaoEditar(a, v.id); return; }
    const esc = a.escadas.find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p)));
    if (esc) { levEscadaEditar(a.escadas.indexOf(esc)); return; }
    const pino = (a.pinos || []).find((q) => q.parede == null && Math.hypot(q.x - w[0], q.y - w[1]) < raio); if (pino) levPinoEditar(a, pino.id);
  }
}
function levDesCota(i) {
  const a = ed.amb, ang = a.paredes[i].angular, id = ang && ang.metodo === "catetos" ? null : "parede:" + i;
  if (!id) { levAngulosAbrirEm(i); return; }
  levForm(`Parede ${i + 1}: medida (cm)`, [{ k: "v", rot: "Do canto " + (i + 1) + " ao " + ((i + 1) % a.cantos.length + 1), v: a.paredes[i].medida, num: true }], "Salvar", (r) => {
    const antes = levDesSnap(); a.paredes[i].medida = r.v; if (r.v && a.estimadas) delete a.estimadas["parede:" + i]; levDesMudou(antes);
  });
}
function levAngulosAbrirEm(i) { avisar("Parede em ângulo por catetos: digite as duas medidas na lista de cotas."); ed.painel = true; levDesPainel(); }

// ------------------------------------------------------------------ painel de cotas (recolhível)
function levDesPainel() {
  const p = document.getElementById("levd-painel"); if (!p) return;
  const falta = levPendentes(ed.amb); p.style.display = ed.painel ? "" : "none";
  if (!ed.painel) return;
  p.innerHTML = `<div class="levd-p-topo"><b>${falta.length ? "Faltam " + falta.length : "Tudo medido"}</b><button class="btn o peq" data-levd="painel">Fechar</button></div>
    ${falta.map((c) => `<div class="levd-p-item" data-levd="digitar" data-cota="${esc(c.id)}">${esc(c.rotulo)}</div>`).join("") || '<div class="mini">Nada pendente.</div>'}`;
}

// ------------------------------------------------------------------ ações da barra
function levDesSair(apagarRascunho) {
  const el = document.getElementById("levd"); if (el) el.remove();
  if (apagarRascunho) delete lev.local.rasc[ed.orig.id];
  levGravar(); ed.amb = null; lev.tela = "amb"; levDesenhar();
}
function levDesSalvar() {
  const a = ed.amb;
  if (a.cantos.length < 3) { a.cantos = []; a.paredes = []; a.vaos = []; a.fechado = false; } else a.fechado = true;
  const alvo = ed.orig; delete a.fechado;
  Object.keys(alvo).forEach((k) => delete alvo[k]); Object.assign(alvo, levClone(a));
  delete lev.local.rasc[alvo.id]; levMarcarSujo(); levDesSair(false);
  avisar("Levantamento salvo. Ele sobe para o Dudoo quando você sair ou tocar em Enviar.");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levd [data-levd]"); if (!b) return;
  e.stopPropagation();
  const acao = b.dataset.levd, a = ed.amb;
  switch (acao) {
    case "salvar": levDesSalvar(); break;
    case "voltar": levDesGuardar(); levDesSair(false); break;
    case "descartar": if (confirm("Descartar o rascunho deste desenho? O que foi feito desde o último Salvar se perde.")) levDesSair(true); break;
    case "reiniciar": if (confirm("Limpar todo o desenho (cantos, vãos, escadas, zonas e pinos da planta)? As medidas digitadas também se perdem.")) { const antes = levDesSnap(); Object.assign(a, { cantos: [], paredes: [], vaos: [], zonas_pd: [], escadas: [], pinos: (a.pinos || []).filter((q) => q.parede != null), geral_x: null, geral_y: null, fechado: false }); ed.zonaPts = []; levDesMudou(antes); levDesEnquadrar(); } break;
    case "ferr": ed.tool = b.dataset.t; ed.zonaPts = []; ed.sel = ""; levDesFerramentas(); levDesPintar(); break;
    case "vaotipo": ed.vaoTipo = b.dataset.t; levDesFerramentas(); break;
    case "padroes": levPadroesEditar(); break;
    case "livre": ed.livre = !ed.livre; levDesFerramentas(); break;
    case "desfaz": if (ed.hist.length) { ed.fut.push(levDesSnap()); levDesRestaurar(ed.hist.pop()); } break;
    case "refaz": if (ed.fut.length) { ed.hist.push(levDesSnap()); levDesRestaurar(ed.fut.pop()); } break;
    case "painel": ed.painel = !ed.painel; levDesPainel(); break;
    case "digitar": levDigitar(b.dataset.cota); break;
    case "mais": { const r = document.getElementById("levd-cv").getBoundingClientRect(); levDesZoom(1.25, r.left + r.width / 2, r.top + r.height / 2); break; }
    case "menos": { const r = document.getElementById("levd-cv").getBoundingClientRect(); levDesZoom(0.8, r.left + r.width / 2, r.top + r.height / 2); break; }
    case "enquadra": levDesEnquadrar(); break;
    case "girar": { const s = a.escadas.find((q) => "e:" + q.id === ed.sel); if (s) { const antes = levDesSnap(); s.pos.giro = ((s.pos.giro || 0) + 90) % 360; levDesMudou(antes); } break; }
    case "zonafecha": { const antes = levDesSnap(); const z = { id: "z" + levId(), rotulo: "", altura: null, poligono: ed.zonaPts.slice() }; a.zonas_pd = a.zonas_pd || []; a.zonas_pd.push(z); ed.zonaPts = []; ed.tool = "canto"; levDesMudou(antes);
      levForm("Nova zona de pé-direito", [{ k: "r", rot: "Rótulo (forro rebaixado, pé-direito duplo, sob viga...)", v: "" }, { k: "h", rot: "Pé-direito desta zona (cm; vazio = medir depois)", num: true }], "Salvar", (r) => { z.rotulo = r.r; z.altura = r.h; levDesGuardar(); levDesPintar(); levDesPainel(); }); break; }
    default: break;
  }
}, true);
function levPadroesEditar() {
  const pd = levPadroes();
  levForm("Medidas padrão dos vãos (cm)", Object.entries(LEV_VAOS).flatMap(([k, n]) => [{ k: k + "l", rot: `${n}: largura`, v: pd[k][0], num: true }, { k: k + "h", rot: `${n}: altura`, v: pd[k][1], num: true }, { k: k + "p", rot: `${n}: peitoril`, v: pd[k][2], num: true }]), "Salvar", (r) => {
    const novo = {}; Object.keys(LEV_VAOS).forEach((k) => { novo[k] = [r[k + "l"] || pd[k][0], r[k + "h"] || pd[k][1], r[k + "p"] ?? pd[k][2]]; }); gravar(LEV_PADROES_CHAVE, novo);
  });
}
window.addEventListener("resize", () => { if (document.getElementById("levd")) levDesPintar(); });
