/* Dudoo Web — LEVANTAMENTO DE OBRA, MODO DESENHO em TELA CHEIA (03/12/2026). Overlay limpo (como `#medida`/`med-ver`): só a ferramenta e uma barra mínima — Salvar, Voltar (sai guardando o
   rascunho), Descartar (apaga o rascunho) e Reiniciar (limpa o desenho). O rascunho é guardado no aparelho a cada mudança (`lev.local.rasc[ambiente]`) e reaberto de onde parou.
   Toque, dedo ou Apple Pencil: tudo por pointer events; a página de baixo não rola. Geometria e cotas pendentes: levantamento.js (espelho do Arq). */
"use strict";

const ed = { amb: null, orig: null, tool: "canto", vaoTipo: "porta", livre: false, painel: false, hist: [], fut: [], esc: 0.45, ox: 40, oy: 40, ptrs: new Map(), arrasto: null, zonaPts: [], sel: "", croqui: false, dd: null };
const LEV_ENCAIXE_GRAUS = 8;                                       // desenhando a parede arrastando: dentro dessa folga o ângulo "encaixa" em 0/45/90...
const levEsp = (a) => (a && a.espessura_parede > 0 ? a.espessura_parede : lev.doc.espessura_parede);   // espessura da parede: a do ambiente, senão a da obra
const LEV_PADROES_CHAVE = "dudoo_lev_padroes";
const levPadroes = () => Object.assign({}, LEV_PADROES, ler(LEV_PADROES_CHAVE, {}));

function levDesAbrir(a) {
  const rasc = lev.local.rasc[a.id];
  ed.orig = a; ed.amb = levClone(rasc || a); ed.hist = []; ed.fut = []; ed.tool = "canto"; ed.zonaPts = []; ed.sel = ""; ed.painel = false; ed.croqui = false; ed.arrasto = null; ed.pinch = null; ed.ptrs.clear(); ed.docSinc = false;
  ed.amb.cantos = ed.amb.cantos || []; ed.amb.paredes = ed.amb.paredes || []; ed.amb.anotacoes = ed.amb.anotacoes || [];
  levDesCroquiCriar();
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
    <canvas id="levd-cv"></canvas><div id="levd-dd"></div>
    <div class="levd-zoom"><button class="btn o peq" data-levd="mais">+</button><button class="btn o peq" data-levd="menos">−</button><button class="btn o peq" data-levd="enquadra">⤢</button></div>
    <div class="levd-painel" id="levd-painel"></div>`;
  const cv = document.getElementById("levd-cv");
  cv.addEventListener("pointerdown", levDesDown); cv.addEventListener("pointermove", levDesMove); cv.addEventListener("pointerup", levDesUp); cv.addEventListener("pointercancel", levDesUp);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); levDesZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
  levDesFerramentas(); levDesPintar(); levDesPainel();
}
function levDesFerramentas() {
  const f = document.getElementById("levd-ferr"); if (!f) return;
  if (ed.croqui) { f.innerHTML = '<button class="btn peq" data-levd="croqui">✓ Sair do desenho livre</button><span class="mini">Risque, escreva, use setas e formas. Dois dedos movem e ampliam o papel.</span>'; return; }
  const b = (t, rot) => `<button class="btn ${ed.tool === t ? "" : "o"} peq" data-levd="ferr" data-t="${t}">${rot}</button>`;
  const sub = (ed.tool === "vao" ? Object.entries(LEV_VAOS).map(([k, n]) => `<button class="btn ${ed.vaoTipo === k ? "" : "o"} peq" data-levd="vaotipo" data-t="${k}">${n}</button>`).join("") + '<button class="btn o peq" data-levd="padroes">Medidas padrão</button>' : "")
    + (ed.tool === "zona" && ed.zonaPts.length >= 3 ? '<button class="btn peq" data-levd="zonafecha">Fechar zona</button>' : "")
    + (ed.sel.startsWith("e:") ? '<button class="btn o peq" data-levd="girar">Girar escada</button>' : "");
  f.innerHTML = `<div class="levd-ferr-l">${b("canto", "Cantos")}${b("mover", "Mover")}${b("vao", "Vão")}${b("zona", "Zona PD")}${b("pino", "Pino")}${b("apagar", "Apagar parede")}
    <button class="btn o peq" data-levd="desfaz" ${ed.hist.length ? "" : "disabled"}>↶</button><button class="btn o peq" data-levd="refaz" ${ed.fut.length ? "" : "disabled"}>↷</button>
    <button class="btn ${ed.livre ? "" : "o"} peq" data-levd="livre">${ed.livre ? "Ângulo livre" : "Ortogonal"}</button><button class="btn o peq" data-levd="painel">Cotas ${levPendentes(ed.amb).length || "✓"}</button>
    <button class="btn o peq" data-levd="espessura">Espessura ${levFmt(levEsp(ed.amb))}${ed.amb.espessura_parede ? "*" : ""}</button><button class="btn o peq" data-levd="croqui">Desenho livre</button></div>${sub ? `<div class="levd-ferr-l levd-sub">${sub}</div>` : ""}`;
}
function levDesGuardar() { lev.local.rasc[ed.orig.id] = levClone(ed.amb); levGravar(); }
function levDesMudou(antes) {
  ed.hist.push(antes || JSON.stringify(ed.amb)); if (ed.hist.length > 60) ed.hist.shift(); ed.fut = [];
  while (ed.amb.paredes.length < ed.amb.cantos.length) ed.amb.paredes.push(levNovaParede());
  ed.amb.paredes.length = ed.amb.cantos.length;
  levDesGuardar(); levDesFerramentas(); levDesPintar(); levDesPainel();
}
const levDesSnap = () => JSON.stringify(Object.assign({}, ed.amb, { anotacoes: undefined }));      // o desfazer da geometria não leva os riscos do desenho livre (eles têm o desfazer deles)
function levDesRestaurar(texto) { const an = ed.amb.anotacoes || []; ed.amb = JSON.parse(texto); if (!ed.amb.anotacoes) ed.amb.anotacoes = an; levDesGuardar(); if (ed.docSinc) levDesDocSync(); levDesFerramentas(); levDesPintar(); levDesPainel(); }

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
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const a = ed.amb, n = a.cantos.length, esp = Math.max(3, levEsp(a) * ed.esc), pts = levDesPontosGeo(), vet = a.fechado ? levVetores(a) : null;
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
  levDesPintarAnotacoes(ctx);
  levDesPrevia(ctx, r);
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

// ------------------------------------------------------------------ forma inteira do vão desenhado (acerto do toque): faixa na parede + arco/folha da porta + folhas da janela
// Em coordenadas do mundo (cm do croqui); a escala do desenho é a mesma da parede: largura do vão (cm) = comprimento desenhado do vão.
function levDesVaoForma(v) {
  const a = ed.amb, vet = a.fechado ? levVetores(a) : null; if (!vet) return null;
  const s = levDesParedeSeg(v.parede), vt = vet[v.parede]; if (!s || !vt) return null;
  const [ini, fim] = levIntervalo(v, vt.c), p0 = [s[0][0] + vt.ux * ini, s[0][1] + vt.uy * ini], p1 = [s[0][0] + vt.ux * fim, s[0][1] + vt.uy * fim], f = { v, p0, p1, ux: vt.ux, uy: vt.uy, comp: fim - ini, porta: null };
  if (v.tipo === "porta" || v.tipo === "porta_janela") {
    const ini0 = v.dobradica === "inicio", ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), base = ini0 ? ang : ang + Math.PI;
    const sinal = (v.abertura === "dentro" ? 1 : -1) * (levGeo(a).orient > 0 ? -1 : 1) * (ini0 ? -1 : 1);
    f.porta = { h: ini0 ? p0 : p1, r: fim - ini, base, sinal };
  }
  return f;
}
function levDesVaoDentro(f, w, raio) {
  const dx = f.p1[0] - f.p0[0], dy = f.p1[1] - f.p0[1], l2 = dx * dx + dy * dy || 1, t = ((w[0] - f.p0[0]) * dx + (w[1] - f.p0[1]) * dy) / l2;
  if (t >= 0 && t <= 1 && levDesDistSeg(w, f.p0, f.p1) < raio) return true;                                        // faixa do vão na parede
  if (!f.porta) return false;
  const { h, r, base, sinal } = f.porta, vx = w[0] - h[0], vy = w[1] - h[1], d = Math.hypot(vx, vy);
  if (d > r + raio * 0.5 || d < 1e-6) return false;
  let rel = (Math.atan2(vy, vx) - base) * sinal; rel = ((rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);        // ângulo medido a partir da parede, no sentido da abertura
  const margem = Math.min(0.35, (raio * 0.5) / Math.max(d, 1));
  return rel <= Math.PI / 2 + margem || rel >= 2 * Math.PI - margem;                                                // setor de 90° (folha aberta) com folga
}
function levDesVaoEm(w, raio) {
  const a = ed.amb; let achado = null, melhor = Infinity;
  (a.vaos || []).forEach((v) => { const f = levDesVaoForma(v); if (!f || !levDesVaoDentro(f, w, raio)) return; const d = levDesDistSeg(w, f.p0, f.p1); if (d < melhor) { melhor = d; achado = v; } });
  return achado;
}

// ------------------------------------------------------------------ toque
function levDesDistSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function levDesDown(e) {
  if (ed.croqui && ed.dd) { ed.dd.ponteiroBaixo(e); return; }
  const cv = e.currentTarget; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ }
  const agora = Date.now();
  ed.ptrs.forEach((v, k) => { if (agora - v.t > 3000) ed.ptrs.delete(k); });          // toque que ficou "preso" (levantou sem avisar) não pode virar pinça para sempre
  ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: agora, tol: e.pointerType === "mouse" ? 5 : 14 });
  if (ed.ptrs.size === 2) { levDesPinca("inicio", [...ed.ptrs.values()]); ed.arrasto = null; levDesPintar(); return; }
  const w = levDesMundo(e.clientX, e.clientY), raio = 20 / ed.esc, a = ed.amb, pts = levDesPontosGeo();
  ed.arrasto = { tipo: "pan", ox: ed.ox, oy: ed.oy, cx: e.clientX, cy: e.clientY, mexeu: false };
  if (ed.tool === "canto" && !a.fechado) { ed.arrasto = { tipo: "parede", w0: w, antes: levDesSnap(), mexeu: false, res: null }; return; }      // arrastar traça a parede; o papel anda com 2 dedos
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
  if (ed.croqui && ed.dd) { ed.dd.ponteiroMove(e); return; }
  const p = ed.ptrs.get(e.pointerId); if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (ed.ptrs.size === 2 && ed.pinch) { levDesPinca("move", [...ed.ptrs.values()]); return; }
  const g = ed.arrasto; if (!g) return;
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (p.tol || 6)) g.mexeu = true;       // dedo e caneta tremem mais que o mouse: toque curto com folga é toque, não arrasto
  if (!g.mexeu) return;
  const w = levDesMundo(e.clientX, e.clientY), a = ed.amb;
  if (g.tipo === "parede") { g.res = levDesFimParede(g, e.clientX, e.clientY); levDesPintar(); return; }
  if (g.tipo === "pan") { ed.ox = g.ox + e.clientX - g.cx; ed.oy = g.oy + e.clientY - g.cy; levDesPintar(); }
  else if (g.tipo === "canto") {
    if (!g.sync) { const pts = levDesPontosGeo(); if (a.fechado) a.cantos = pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); g.sync = true; const n = a.cantos.length; [g.k, (g.k + n - 1) % n].forEach((i) => { if (a.paredes[i] && a.paredes[i].medida) { a.paredes[i].medida = null; g.limpou = true; } }); }
    a.cantos[g.k] = [Math.round(w[0]), Math.round(w[1])]; levDesPintar();
  } else if (g.tipo === "escada") { const s = a.escadas.find((q) => q.id === g.id); s.pos.x = Math.round(g.x0 + w[0] - g.w0[0]); s.pos.y = Math.round(g.y0 + w[1] - g.w0[1]); levDesPintar(); }
  else if (g.tipo === "pino") { const q = a.pinos.find((x) => x.id === g.id); q.x = Math.round(w[0]); q.y = Math.round(w[1]); levDesPintar(); }
}
function levDesUp(e) {
  if (ed.croqui && ed.dd) { ed.dd.ponteiroCima(e); return; }
  const p = ed.ptrs.get(e.pointerId); ed.ptrs.delete(e.pointerId);
  if (ed.ptrs.size < 2) ed.pinch = null;
  const g = ed.arrasto; ed.arrasto = null; if (!p || !g) return;
  if (g.tipo === "parede") { if (e.type === "pointercancel") { levDesPintar(); return; } if (g.mexeu) { levDesParedeSoltar(g, e); return; } levDesPintar(); levDesToque(e.clientX, e.clientY); return; }
  if (g.mexeu) { if (g.tipo !== "pan") { levDesMudou(g.antes); if (g.limpou) avisar("As medidas das paredes vizinhas foram apagadas: digite de novo."); } return; }
  levDesToque(e.clientX, e.clientY);
}
function levDesToque(cx, cy) {
  const a = ed.amb, w = levDesMundo(cx, cy), r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, pts = levDesPontosGeo(), raio = 20 / ed.esc;
  const rot = (ed.rotulos || []).find((l) => Math.abs(px - l.x) < l.w / 2 + 4 && Math.abs(py - l.y) < 14);
  if (ed.tool === "apagar") { levDesApagarParede(w, raio * 1.4); return; }
  if (rot && ed.tool !== "canto") { levDesCota(rot.i); return; }
  if (rot && ed.tool === "canto" && a.fechado) { levDesCota(rot.i); return; }
  if (ed.tool === "vao" || ed.tool === "mover" || (ed.tool === "canto" && a.fechado)) { const hit = levDesVaoEm(w, raio); if (hit) { levVaoEditar(a, hit.id); return; } }      // tocar num vão já desenhado (parede, arco ou folha) sempre edita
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
    const hit = levDesVaoEm(w, raio);
    if (hit) { levVaoEditar(a, hit.id); return; }
    void exist;
    const pad = levPadroes()[ed.vaoTipo], antes = levDesSnap();
    const v = { id: "v" + levId(), tipo: ed.vaoTipo, parede: melhor, largura: pad[0], altura: pad[1], peitoril: pad[2], confirmado: false, distancia: null, centralizado: false, ref: "inicio", dobradica: "inicio", abertura: "dentro",
      folhas: ed.vaoTipo === "janela" ? "correr" : ed.vaoTipo === "vao_livre" ? "fixa" : "abrir", n_folhas: ed.vaoTipo === "janela" ? 2 : 1, obs: "" };
    a.vaos.push(v); levDesMudou(antes); levVaoEditar(a, v.id); return;
  }
  if (ed.tool === "zona" && !ed.zonaPts.length) { const z = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono)); if (z) { levZonaEditar(z); return; } }       // tocar numa zona já desenhada edita/exclui
  if (ed.tool === "zona") { ed.zonaPts.push([Math.round(w[0]), Math.round(w[1])]); levDesFerramentas(); levDesPintar(); return; }
  if (ed.tool === "pino") { levPinoEditar(a, null, { x: Math.round(w[0]), y: Math.round(w[1]), parede: null }); return; }
  if (ed.tool === "mover") {
    const v = levDesVaoEm(w, raio);
    if (v) { levVaoEditar(a, v.id); return; }
    const esc = a.escadas.find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p)));
    if (esc) { levEscadaEditar(a.escadas.indexOf(esc)); return; }
    const pino = (a.pinos || []).find((q) => q.parede == null && Math.hypot(q.x - w[0], q.y - w[1]) < raio); if (pino) { levPinoEditar(a, pino.id); return; }
    const zona = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono)); if (zona) levZonaEditar(zona);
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


// ------------------------------------------------------------------ pinça e arrasto de 2 dedos (papel anda e amplia ao mesmo tempo)
function levDesPinca(fase, pts) {
  if (fase === "fim") { ed.pinch = null; return; }
  const [a, b] = pts, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (fase === "inicio") { ed.pinch = { d, esc: ed.esc, mx, my }; return; }
  const p = ed.pinch; if (!p) return;
  ed.ox += mx - p.mx; ed.oy += my - p.my; p.mx = mx; p.my = my;
  levDesZoom((d / p.d) * p.esc / ed.esc, mx, my);
}

// ------------------------------------------------------------------ parede desenhada ARRASTANDO (ferramenta Cantos, contorno aberto)
// Toca e arrasta: traça do último canto (ou do ponto em que tocou, se for o 1º) até onde soltar; perto da direção horizontal/vertical/45° o ângulo encaixa (guia pontilhada).
// Soltar perto do 1º canto fecha o contorno. Toque curto continua marcando um canto (levDesToque).
function levDesFimParede(g, cx, cy) {
  const a = ed.amb, n = a.cantos.length, w = levDesMundo(cx, cy), ini = n ? a.cantos[n - 1] : g.w0;
  if (n >= 3 && Math.hypot(w[0] - a.cantos[0][0], w[1] - a.cantos[0][1]) < 20 / ed.esc) return { ini, fim: a.cantos[0].slice(), fecha: true, snap: null };
  let q = [w[0], w[1]], snap = null;
  const dx = q[0] - ini[0], dy = q[1] - ini[1], l = Math.hypot(dx, dy);
  if (!ed.livre && l > 0) {
    const ang = Math.atan2(dy, dx) * 180 / Math.PI, alvo = Math.round(ang / 45) * 45;
    if (Math.abs(ang - alvo) <= LEV_ENCAIXE_GRAUS) {
      snap = alvo; const r = alvo * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), proj = dx * c + dy * s;
      q = [ini[0] + proj * c, ini[1] + proj * s];
      if (alvo % 90 === 0) { const t = 14 / ed.esc; a.cantos.forEach((o, k) => { if (k === n - 1) return; if (Math.abs(s) < 0.01 && Math.abs(q[0] - o[0]) < t) q[0] = o[0]; if (Math.abs(c) < 0.01 && Math.abs(q[1] - o[1]) < t) q[1] = o[1]; }); }
    }
  }
  return { ini, fim: [Math.round(q[0]), Math.round(q[1])], fecha: false, snap };
}
function levDesParedeSoltar(g, e) {
  const a = ed.amb, n = a.cantos.length, res = levDesFimParede(g, e.clientX, e.clientY), antes = g.antes;
  if (res.fecha) { a.fechado = true; levDesMudou(antes); levDesEnquadrar(); return; }
  if (Math.hypot(res.fim[0] - res.ini[0], res.fim[1] - res.ini[1]) < 10) { levDesPintar(); return; }
  if (!n) a.cantos.push([Math.round(res.ini[0]), Math.round(res.ini[1])]);
  a.cantos.push(res.fim);
  levDesMudou(antes);
}
function levDesPrevia(ctx, r) {
  const g = ed.arrasto; if (!g || g.tipo !== "parede" || !g.mexeu || !g.res) return;
  const { ini, fim, snap, fecha } = g.res, [x0, y0] = levDesTela(ini[0], ini[1]), [x1, y1] = levDesTela(fim[0], fim[1]);
  ctx.save();
  if (snap != null) { const rad = snap * Math.PI / 180, L = Math.max(r.width, r.height) * 2; ctx.setLineDash([2, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = "#2f6f9f"; ctx.beginPath(); ctx.moveTo(x0 - Math.cos(rad) * L, y0 - Math.sin(rad) * L); ctx.lineTo(x0 + Math.cos(rad) * L, y0 + Math.sin(rad) * L); ctx.stroke(); ctx.setLineDash([]); }
  ctx.lineCap = "round"; ctx.lineWidth = Math.max(3, levEsp(ed.amb) * ed.esc); ctx.strokeStyle = fecha ? "rgba(47,125,59,.75)" : snap != null ? "rgba(47,111,159,.75)" : "rgba(85,85,85,.6)";
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#333"; ctx.lineWidth = 2; [[x0, y0], [x1, y1]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.stroke(); });
  const comp = Math.hypot(fim[0] - ini[0], fim[1] - ini[1]), angGraus = ((snap != null ? snap : Math.atan2(fim[1] - ini[1], fim[0] - ini[0]) * 180 / Math.PI) % 360 + 360) % 360;
  const txt = fecha ? "Fechar o contorno" : `${levFmt(comp)} cm · ${levFmt(Math.round(angGraus * 10) / 10)}°`, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  ctx.font = "700 14px Jost, sans-serif"; ctx.textAlign = "center"; const w = ctx.measureText(txt).width + 16;
  ctx.fillStyle = fecha ? "#2F7D3B" : snap != null ? "#2f6f9f" : "#1B1B1B"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx - w / 2, my - 30, w, 24, 7) : ctx.rect(mx - w / 2, my - 30, w, 24); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillText(txt, mx, my - 13);
  ctx.restore();
}

// ------------------------------------------------------------------ apagar parede (ferramenta "Apagar parede")
// Contorno aberto: 1ª ou última parede some junto com o canto da ponta; parede do meio vira um canto só (ponto médio) e as vizinhas perdem a medida. Fechado: o contorno abre (a parede some).
function levDesApagarParede(w, raio) {
  const a = ed.amb, n = a.cantos.length; let melhor = -1, d0 = raio;
  for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i); if (!s) continue; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; melhor = i; } }
  if (melhor < 0) return;
  const nv = a.vaos.filter((v) => v.parede === melhor).length, meio = !a.fechado && melhor > 0 && melhor < n - 2;
  if ((meio || nv) && !confirm(`Apagar a parede ${melhor + 1}?${meio ? " Os dois cantos dela viram um só e as medidas das paredes vizinhas são apagadas." : ""}${nv ? ` ${nv} vão(s) dela também saem.` : ""}`)) return;
  levDesRemoverParede(melhor);
}
function levDesRemoverParede(i) {
  const a = ed.amb, antes = levDesSnap(), n = a.cantos.length; let mapa, meio = false, limpou = false;
  if (a.fechado) {
    const c = levDesPontosGeo().map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), pr = a.paredes;
    a.cantos = c.slice(i + 1).concat(c.slice(0, i + 1));
    a.paredes = []; for (let j = 0; j < n - 1; j++) a.paredes.push(pr[(i + 1 + j) % n]); a.paredes.push(levNovaParede());
    a.fechado = false; mapa = (p) => (p === i ? -1 : (p - (i + 1) + n) % n);
  } else if (i === n - 2) { a.cantos.pop(); a.paredes.splice(i, 1); mapa = (p) => (p === i ? -1 : p); }
  else if (i === 0) { a.cantos.shift(); a.paredes.splice(0, 1); mapa = (p) => (p === 0 ? -1 : p - 1); }
  else {
    meio = true; const m = [Math.round((a.cantos[i][0] + a.cantos[i + 1][0]) / 2), Math.round((a.cantos[i][1] + a.cantos[i + 1][1]) / 2)];
    a.cantos.splice(i, 2, m); a.paredes.splice(i, 1);
    [i - 1, i].forEach((k) => { const p = a.paredes[k]; if (p) { if (p.medida || p.angular || p.angulo) limpou = true; p.medida = null; p.angular = null; p.angulo = null; } });
    mapa = (p) => (p === i ? -1 : p > i ? p - 1 : p);
  }
  a.vaos = a.vaos.filter((v) => { const k = mapa(v.parede); if (k < 0) return false; v.parede = k; return true; });
  a.pinos = (a.pinos || []).filter((q) => { if (q.parede == null) return true; const k = mapa(q.parede); if (k < 0) return false; q.parede = k; return true; });
  const est = {}; Object.keys(a.estimadas || {}).forEach((chave) => { const m = /^parede:(\d+)$/.exec(chave); if (!m) { est[chave] = a.estimadas[chave]; return; } const k = mapa(+m[1]); if (k >= 0) est["parede:" + k] = a.estimadas[chave]; });
  if (meio) { delete est["parede:" + (i - 1)]; delete est["parede:" + i]; }
  a.estimadas = est; ed.sel = "";
  levDesMudou(antes); levDesEnquadrar();
  if (limpou) avisar("As medidas das paredes vizinhas foram apagadas: digite de novo.");
}

// ------------------------------------------------------------------ espessura da parede DESTE ambiente (vazio = a da obra)
function levDesEspessura() {
  const a = ed.amb, obra = lev.doc.espessura_parede;
  levForm("Espessura da parede deste ambiente (cm)", [{ k: "v", rot: `Valor (padrão da obra: ${levFmt(obra)} cm)`, v: levEsp(a), num: true }, { html: '<button type="button" class="btn o peq" id="lf-esp-obra" style="margin-top:8px">Voltar ao padrão da obra</button>' }], "Salvar", (r) => {
    const antes = levDesSnap(), v = r.v && r.v > 0 ? r.v : obra;
    if (v === obra) delete a.espessura_parede; else a.espessura_parede = v;
    levDesMudou(antes);
  });
  const bt = document.getElementById("lf-esp-obra"); if (bt) bt.addEventListener("click", () => { const c = document.getElementById("lf-v"); if (c) c.value = levFmt(obra); });
}

// ------------------------------------------------------------------ desenho livre (núcleo padrão: DudooDesenho, mesma barra do Quadro) — riscos em `amb.anotacoes`, no mesmo plano (cm) do croqui
function levDesCroquiCriar() {
  ed.dd = DudooDesenho.criar({
    itens: () => (ed.amb.anotacoes = ed.amb.anotacoes || []), definirItens: (nova) => { ed.amb.anotacoes = nova; },
    paraLogico: (cx, cy) => levDesMundo(cx, cy), zoom: () => ed.esc, zoomBase: () => 1, fatorEspessura: () => 1 / ed.esc,
    repintar: () => levDesPintar(), aoMudar: () => levDesGuardar(),
    pedirTexto: (x, y, colocar) => levForm("Texto no desenho", [{ k: "t", rot: "Escreva a anotação" }], "Colocar", (r) => { if (!r.t) return false; colocar(r.t); }),
    gesto: (fase, dois) => levDesPinca(fase, dois),
  });
}
function levDesCroqui(ligar) {
  ed.croqui = !!ligar; ed.arrasto = null; ed.ptrs.clear(); ed.pinch = null; ed.zonaPts = [];
  const el = document.getElementById("levd-dd"); if (!el || !ed.dd) return;
  if (ed.croqui) {
    el.style.setProperty("--dd-topo", "150px");
    ed.dd.reiniciarHistorico();
    ed.dd.montarBarra(el, { depois: () => `<button class="dd-b${ed.dd.soPencil ? " on" : ""}" data-levd="sopencil" aria-label="Só Apple Pencil" title="Só Apple Pencil">${DudooDesenho.ICONES.soPencil}</button><hr><button class="dd-b ok" data-levd="croqui" aria-label="Sair do desenho livre" title="Sair do desenho livre">✓</button>` });
  } else ed.dd.desmontarBarra();
  levDesFerramentas(); levDesPintar();
}
function levDesPintarAnotacoes(ctx) {
  if (!ed.dd) return;
  ctx.save(); ctx.translate(ed.ox, ed.oy); ctx.scale(ed.esc, ed.esc); ed.dd.pintar(ctx); ctx.restore();
}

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
  if (ed.dd) { ed.dd.desmontarBarra(); ed.dd = null; }
  ed.croqui = false; ed.arrasto = null; ed.pinch = null; ed.ptrs.clear();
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
    case "reiniciar": levDesReiniciar(); break;
    case "ferr": ed.tool = b.dataset.t; ed.zonaPts = []; ed.sel = ""; levDesFerramentas(); levDesPintar(); break;
    case "vaotipo": ed.vaoTipo = b.dataset.t; levDesFerramentas(); break;
    case "padroes": levPadroesEditar(); break;
    case "livre": ed.livre = !ed.livre; levDesFerramentas(); break;
    case "desfaz": if (ed.hist.length) { ed.fut.push(levDesSnap()); levDesRestaurar(ed.hist.pop()); } break;
    case "refaz": if (ed.fut.length) { ed.hist.push(levDesSnap()); levDesRestaurar(ed.fut.pop()); } break;
    case "painel": ed.painel = !ed.painel; levDesPainel(); break;
    case "croqui": levDesCroqui(!ed.croqui); break;
    case "sopencil": ed.dd.definirSoPencil(!ed.dd.soPencil); break;
    case "espessura": levDesEspessura(); break;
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
// "Reiniciar": ambiente em BRANCO. Apaga cantos, paredes (medidas e ângulos), vãos, escadas, zonas, pinos (todos), desenho livre, diagonais, estimativas e as cotas gerais.
// Fica só: nome/id/posição no pavimento, pé-direito já digitado, ficha do ambiente, espessura própria e a foto do croqui. Grava na hora (rascunho e documento) e entra no desfazer.
function levDesReiniciar() {
  if (!confirm("Apagar TUDO deste ambiente e começar do zero?\n\nSão apagados: cantos, paredes e medidas, vãos, escadas, zonas de pé-direito, pinos, o desenho livre e as diagonais.\nFicam só: o nome, o pé-direito digitado e a ficha. Dá para desfazer logo em seguida.")) return;
  const a = ed.amb, antes = JSON.stringify(a), foto = {};          // este desfazer leva o desenho livre junto (o snapshot normal não leva)
  Object.keys(a.estimadas || {}).forEach((k) => { if (k.startsWith("foto:")) foto[k] = a.estimadas[k]; });
  Object.assign(a, { anotacoes: [], cantos: [], paredes: [], vaos: [], zonas_pd: [], escadas: [], pinos: [], geral_x: null, geral_y: null, diagonais: { ativo: false, d1: null, d2: null }, estimadas: foto, fechado: false });
  ed.zonaPts = []; ed.sel = ""; ed.docSinc = true;
  levDesMudou(antes); levDesDocSync(); levDesEnquadrar();
}
function levDesDocSync() {                                           // espelha o ambiente do desenho no documento (a lista "Falta medir" lê dele)
  const alvo = ed.orig, copia = levClone(ed.amb); delete copia.fechado;
  Object.keys(alvo).forEach((k) => delete alvo[k]); Object.assign(alvo, copia); levMarcarSujo();
}
function levZonaEditar(z) {
  levForm("Zona de pé-direito", [{ k: "r", rot: "Rótulo (forro rebaixado, pé-direito duplo, sob viga...)", v: z.rotulo || "" }, { k: "h", rot: "Pé-direito desta zona (cm; vazio = medir depois)", v: z.altura, num: true }, { html: levBotaoExcluir("Excluir esta zona") }], "Salvar", (r) => {
    const antes = levDesSnap(); z.rotulo = r.r; z.altura = r.h; levDesMudou(antes);
  });
  levLigarExcluir("Excluir esta zona de pé-direito?", () => levExcluirItem(ed.amb, "zonas_pd", z.id));
}
function levPadroesEditar() {
  const pd = levPadroes();
  levForm("Medidas padrão dos vãos (cm)", Object.entries(LEV_VAOS).flatMap(([k, n]) => [{ k: k + "l", rot: `${n}: largura`, v: pd[k][0], num: true }, { k: k + "h", rot: `${n}: altura`, v: pd[k][1], num: true }, { k: k + "p", rot: `${n}: peitoril`, v: pd[k][2], num: true }]), "Salvar", (r) => {
    const novo = {}; Object.keys(LEV_VAOS).forEach((k) => { novo[k] = [r[k + "l"] || pd[k][0], r[k + "h"] || pd[k][1], r[k + "p"] ?? pd[k][2]]; }); gravar(LEV_PADROES_CHAVE, novo);
  });
}
window.addEventListener("resize", () => { if (document.getElementById("levd")) levDesPintar(); });
