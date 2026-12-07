/* Dudoo Web — PISCINA do levantamento de obra (04/12/2026): no ambiente de ÁREA EXTERNA, botão "Piscina" → lista → editor próprio (overlay #levp).
   O desenho é um polígono de cantos com a medida de cada lado (mesmo padrão do ambiente: `cantos` dão a direção, `paredes[i].medida` o comprimento; a conta é `levGeo` de levantamento.js).
   Formatos: retangular, em L e livre (por pontos, com opção de contorno curvo). No croqui se marca a profundidade (pontos), a prainha e a casa de máquinas; a ficha "Detalhes" guarda o resto.
   Dado: lista `piscinas` dentro do AMBIENTE do levantamento (vai e volta com o resto do documento). Modelo e normalização: `app/core/nucleo_arq/levantamentoobra.py` (`normalizar_piscina`). Mudou lá, mude aqui.
   Tudo em cm; só as profundidades são digitadas em metros (1,40) e guardadas em cm. */
"use strict";

const PIS_FORMATOS = { retangular: "Retangular", l: "Em L", livre: "Livre (por pontos)" };
const PIS_BORDAS = ["", "Reta", "Arredondada", "Com canaleta", "Borda infinita", "Outra"];
const PIS_POSICOES = ["", "Canto", "Lado maior", "Lado menor", "Extremidade", "Ao longo de um lado", "Outra"];
const pis = { p: null, tool: "mover", aberto: false, esc: 0.3, ox: 40, oy: 40, ptrs: new Map(), arr: null, pinch: null, hist: [], fut: [] };

const pisAmbiente = () => (lev.amb ? (levAchar(lev.amb) || {}).amb : null);
const pisSnap = () => JSON.stringify(pis.p);
const pisMTxt = (cm) => (cm == null ? "" : String(Math.round(cm) / 100).replace(".", ","));                 // cm → "1,4" (metros)
const pisCm = (m) => (m == null ? null : m < 10 ? Math.round(m * 100) : Math.round(m));                   // digitou 1,4 → 140 cm; digitou 140 → 140 cm
// Rodas de medida (núcleo DudooRoda, via levRodaMontar do levantamento): centímetros e metros; "recolhida" = campo que só abre a roda ao tocar (formulários com vários valores)
const PIS_RODA_CM = { min: 1, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: 100, recolhida: true }, PIS_RODA_M = { min: 0.3, max: 5, passo: 0.05, passos: [0.05, 0.1, 0.5], padrao: 1.4, un: "m", recolhida: true };
let pisCotaSeq = 0;
const pisCampoRoda = (k, rot, v) => `<label class="rot">${rot}</label><div id="lf-roda-${k}"></div><input class="campo" id="lf-${k}" inputmode="decimal" value="${esc(v ?? "")}" autocomplete="off" style="display:none">`;
const pisNum = (id) => levNum(($("#lf-" + id) || {}).value);
const pisTxt = (id) => ((($("#lf-" + id) || {}).value) || "").trim();

function pisNova(nome, formato) {
  return { id: "s" + levId(), versao: 1, nome: nome || "Piscina", formato, curvo: false, cantos: [], paredes: [],
    profundidade: { tipo: "unica", unica: null, rasa: null, funda: null, pontos: [] },
    prainha: { tem: false, x: null, y: null, largura: null, comprimento: null, profundidade: null, posicao: "", obs: "" },
    borda: { largura: null, tipo: "", material: "" }, casa_maquinas: { x: null, y: null, dist_parede: null, dist_piscina: null, obs: "" }, cotas: [], obs: "" };
}

// ------------------------------------------------------------------ lista e criação
function pisListaAbrir() {
  const a = pisAmbiente(); if (!a) return;
  a.piscinas = a.piscinas || [];
  const itens = a.piscinas.map((p) => { const g = levGeo(p); return `<div class="card lev-card toque" data-pis-abre="${esc(p.id)}"><b>${esc(p.nome)}</b> <span class="mini">${PIS_FORMATOS[p.formato] || ""}${g.pontos.length ? " · " + g.area + " m²" : " · sem desenho"}</span></div>`; }).join("");
  abrirFolha("Piscina · " + a.nome, itens || '<div class="mini">Nenhuma piscina neste ambiente.</div>', "+ Piscina", () => { pisNovaPerguntar(); return false; });
  document.querySelectorAll("#folha [data-pis-abre]").forEach((el) => el.addEventListener("click", () => { fecharFolha(); pisEditorAbrir(el.dataset.pisAbre); }));
}
function pisNovaPerguntar() {
  abrirFolha("Nova piscina", `<label class="rot">Nome</label><input class="campo" id="lf-nome" value="Piscina" autocomplete="off">
    <label class="rot">Formato</label><select class="campo" id="lf-fmt"><option value="retangular">Retangular</option><option value="l">Em L</option><option value="livre">Livre / curva (marcar os pontos)</option></select>`, "Continuar", () => {
    pisMedidasPerguntar(pisTxt("nome") || "Piscina", $("#lf-fmt").value); return false;
  });
}
function pisMedidasPerguntar(nome, fmt) {
  if (fmt === "livre") { fecharFolha(); pisCriar(nome, fmt, [], []); return; }
  const campo = (k, rot) => pisCampoRoda(k, rot, "");
  const html = fmt === "retangular" ? campo("a", "Comprimento (cm)") + campo("b", "Largura (cm)")
    : campo("a", "Comprimento total (cm)") + campo("b", "Largura total (cm)") + campo("c", "Largura do braço vertical (cm)") + campo("d", "Espessura do braço horizontal (cm)")
      + '<div class="mini">Forma de L: o braço horizontal fica em cima; o vertical desce à esquerda.</div>';
  abrirFolha(fmt === "retangular" ? "Piscina retangular" : "Piscina em L", html, "Criar", () => {
    const A = pisNum("a"), B = pisNum("b"), C = pisNum("c"), D = pisNum("d");
    if (!A || !B) { avisar("Digite as medidas."); return false; }
    if (fmt === "retangular") { pisCriar(nome, fmt, [[0, 0], [A, 0], [A, B], [0, B]], [A, B, A, B]); return; }
    if (!C || !D || C >= A || D >= B) { avisar("O braço tem de ser menor que a piscina inteira."); return false; }
    pisCriar(nome, fmt, [[0, 0], [A, 0], [A, D], [C, D], [C, B], [0, B]], [A, D, A - C, B - D, C, B]);
  });
  (fmt === "retangular" ? ["a", "b"] : ["a", "b", "c", "d"]).forEach((k) => levRodaMontar({ k, roda: PIS_RODA_CM }));
}
function pisCriar(nome, fmt, cantos, medidas) {
  const a = pisAmbiente(); if (!a) return;
  const p = pisNova(nome, fmt); p.cantos = cantos; p.paredes = medidas.map((m) => ({ medida: m }));
  (a.piscinas = a.piscinas || []).push(p); levMarcarSujo();
  setTimeout(() => pisEditorAbrir(p.id), 0);              // depois que a folha fecha
}

// ------------------------------------------------------------------ editor
function pisEditorAbrir(id) {
  const a = pisAmbiente(), p = a && (a.piscinas || []).find((x) => x.id === id); if (!p) return;
  pis.p = p; pis.hist = []; pis.fut = []; pis.arr = null; pis.pinch = null; pis.ptrs.clear();
  p.cantos = p.cantos || []; p.paredes = p.paredes || [];
  pis.aberto = p.formato === "livre" && p.cantos.length < 3;
  pis.tool = pis.aberto ? "canto" : "mover";
  let el = document.getElementById("levp");
  if (!el) { el = document.createElement("div"); el.id = "levp"; document.body.appendChild(el); }
  el.innerHTML = `<div class="levd-barra"><button class="btn peq" data-pis="concluir">Concluir</button><button class="btn o peq" data-pis="detalhes">Detalhes</button>
      <button class="btn o peq" data-pis="desfaz" id="pis-desfaz">↶</button><button class="btn o peq" data-pis="refaz" id="pis-refaz">↷</button><button class="btn o peq" data-pis="enquadra">⤢</button>
      <span class="levd-nome" id="levp-nome"></span></div><div class="levp-ferr" id="levp-ferr"></div><canvas id="levp-cv"></canvas><div class="levp-info" id="levp-info"></div>`;
  el.onclick = pisClique;
  const cv = document.getElementById("levp-cv");
  cv.addEventListener("pointerdown", pisDown); cv.addEventListener("pointermove", pisMove); cv.addEventListener("pointerup", pisUp); cv.addEventListener("pointercancel", pisUp);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); pisZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
  pisFerramentas(); pisEnquadrar(); pisPintar();
}
function pisFechar() {
  const p = pis.p, a = pisAmbiente();
  if (p && a && !p.cantos.length) a.piscinas = (a.piscinas || []).filter((x) => x.id !== p.id);          // desenho vazio: não deixa piscina fantasma
  const el = document.getElementById("levp"); if (el) el.remove();
  pis.p = null; pis.arr = null; levMarcarSujo();
  if (lev.tela === "amb") levDesenhar();
}
function pisClique(e) {
  const b = e.target.closest("[data-pis]"); if (!b || !pis.p) return;
  const acao = b.dataset.pis;
  if (acao === "concluir") pisFechar();
  else if (acao === "detalhes") pisDetalhes();
  else if (acao === "desfaz" && pis.hist.length) { pis.fut.push(pisSnap()); pisRestaurar(pis.hist.pop()); }
  else if (acao === "refaz" && pis.fut.length) { pis.hist.push(pisSnap()); pisRestaurar(pis.fut.pop()); }
  else if (acao === "enquadra") { pisEnquadrar(); pisPintar(); }
  else if (acao === "ferr") { pis.tool = b.dataset.t; pisFerramentas(); pisPintar(); }
  else if (acao === "curvo") { const antes = pisSnap(); pis.p.curvo = !pis.p.curvo; pisMudou(antes); }
  else if (acao === "fecha") { if (pis.p.cantos.length >= 3) { pis.aberto = false; pis.tool = "mover"; pisFerramentas(); pisEnquadrar(); pisPintar(); } }
}
function pisMudou(antes) { if (antes != null && antes !== pisSnap()) { pis.hist.push(antes); if (pis.hist.length > 60) pis.hist.shift(); pis.fut = []; levMarcarSujo(); } pisFerramentas(); pisPintar(); }
function pisRestaurar(texto) {
  const o = JSON.parse(texto); Object.keys(pis.p).forEach((k) => delete pis.p[k]); Object.assign(pis.p, o);
  if (pis.p.cantos.length < 3) pis.aberto = pis.p.formato === "livre";
  levMarcarSujo(); pisFerramentas(); pisPintar();
}
const AJUDA = { mover: "Arraste um canto ou um marcador. Toque num lado para digitar a medida. Dois dedos movem e ampliam.", canto: "Toque para marcar cada canto, em ordem. Para fechar, toque no primeiro canto (ou em Fechar contorno).",
  prof: "Toque dentro da piscina onde quer registrar uma profundidade.", prainha: "Toque onde fica o centro da prainha.", casa: "Toque onde fica a casa de máquinas (pode ser fora da piscina)." };
function pisFerramentas() {
  const f = document.getElementById("levp-ferr"); if (!f || !pis.p) return;
  const p = pis.p, b = (t, rot) => `<button class="btn ${pis.tool === t ? "" : "o"} peq" data-pis="ferr" data-t="${t}">${rot}</button>`;
  f.innerHTML = b("mover", "Mover / medir") + (pis.aberto ? b("canto", "Cantos") : "") + (!pis.aberto && p.cantos.length >= 3 ? b("prof", "Profundidade") + b("prainha", "Prainha") + b("casa", "Casa de máquinas") : "")
    + (pis.aberto && p.cantos.length >= 3 ? '<button class="btn peq" data-pis="fecha">Fechar contorno</button>' : "")
    + (p.formato === "livre" ? `<button class="btn ${p.curvo ? "" : "o"} peq" data-pis="curvo">${p.curvo ? "Contorno curvo" : "Contorno reto"}</button>` : "")
    + `<span class="mini" style="flex-basis:100%">${esc(AJUDA[pis.tool] || "")}</span>`;
  const n = document.getElementById("levp-nome"); if (n) n.textContent = `${p.nome} · ${PIS_FORMATOS[p.formato]}`;
  const d = document.getElementById("pis-desfaz"), r = document.getElementById("pis-refaz"); if (d) d.disabled = !pis.hist.length; if (r) r.disabled = !pis.fut.length;
}

// ------------------------------------------------------------------ geometria na tela
const pisTela = (x, y) => [x * pis.esc + pis.ox, y * pis.esc + pis.oy];
function pisMundo(cx, cy) { const r = document.getElementById("levp-cv").getBoundingClientRect(); return [(cx - r.left - pis.ox) / pis.esc, (cy - r.top - pis.oy) / pis.esc]; }
// Cantos para mostrar: contorno fechado = pelas medidas (levGeo); aberto ou arrastando um canto = o croqui cru.
function pisPts() { const p = pis.p; if (!pis.aberto && p.cantos.length >= 3 && !(pis.arr && pis.arr.tipo === "alvo" && pis.arr.alvo.k === "canto" && pis.arr.mexeu)) return levGeo(p).pontos; return p.cantos; }
function pisZoom(f, cx, cy) {
  const r = document.getElementById("levp-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, nova = Math.min(4, Math.max(0.03, pis.esc * f));
  pis.ox = px - ((px - pis.ox) / pis.esc) * nova; pis.oy = py - ((py - pis.oy) / pis.esc) * nova; pis.esc = nova; pisPintar();
}
function pisEnquadrar() {
  const cv = document.getElementById("levp-cv"); if (!cv || !pis.p) return;
  const r = cv.getBoundingClientRect(), p = pis.p, pts = pisPts().slice();
  const c = p.casa_maquinas; if (c.x != null && c.y != null) pts.push([c.x, c.y]);
  if (!pts.length) { pis.esc = 0.3; pis.ox = r.width / 2; pis.oy = r.height / 2; return; }
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  pis.esc = Math.max(0.03, Math.min(r.width / (x1 - x0 + 160), r.height / (y1 - y0 + 160), 2));
  pis.ox = (r.width - (x1 - x0) * pis.esc) / 2 - x0 * pis.esc; pis.oy = (r.height - (y1 - y0) * pis.esc) / 2 - y0 * pis.esc;
}
function pisCaminho(ctx, S, fechado, curvo) {
  if (!S.length) return;
  ctx.moveTo(S[0][0], S[0][1]);
  if (curvo && S.length >= 3) {                                  // curva suave passando pelos pontos (Catmull-Rom fechada)
    const n = S.length;
    for (let i = 0; i < n; i++) {
      const p0 = S[(i + n - 1) % n], p1 = S[i], p2 = S[(i + 1) % n], p3 = S[(i + 2) % n];
      ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
  } else { for (let i = 1; i < S.length; i++) ctx.lineTo(S[i][0], S[i][1]); if (fechado) ctx.closePath(); }
}
function pisPonto(ctx, x, y, rot, cor, forma) {
  const [sx, sy] = pisTela(x, y);
  ctx.fillStyle = cor; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); if (forma === "q") ctx.rect(sx - 13, sy - 13, 26, 26); else ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (rot) { ctx.font = "600 13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1F1E1B"; const w = ctx.measureText(rot).width + 10; ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(sx - w / 2, sy + 14, w, 20); ctx.fillStyle = "#1F1E1B"; ctx.fillText(rot, sx, sy + 24); }
}
function pisEtiqueta(ctx, x, y, txt, aviso) {
  ctx.font = "600 13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = ctx.measureText(txt).width + 12;
  ctx.fillStyle = "#fff"; ctx.strokeStyle = aviso ? "#B3261E" : "#9C8A6E"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 11, w, 22, 6) : ctx.rect(x - w / 2, y - 11, w, 22); ctx.fill(); ctx.stroke();
  ctx.fillStyle = aviso ? "#B3261E" : "#1F1E1B"; ctx.fillText(txt, x, y + 1);
}
function pisLados(pts, fechado) { const n = pts.length, r = []; for (let i = 0; i < (fechado ? n : n - 1); i++) r.push([i, pts[i], pts[(i + 1) % n]]); return r; }
function pisPintar() {
  const cv = document.getElementById("levp-cv"); if (!cv || !pis.p) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const p = pis.p, pts = pisPts(), fechado = !pis.aberto && pts.length >= 3, curvo = fechado && p.curvo, S = pts.map(([x, y]) => pisTela(x, y));
  ctx.fillStyle = "#EFEEEA"; ctx.fillRect(0, 0, r.width, r.height);
  ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.lineWidth = 1; const passo = 100 * pis.esc;
  if (passo > 8) { for (let x = pis.ox % passo; x < r.width; x += passo) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, r.height); ctx.stroke(); } for (let y = pis.oy % passo; y < r.height; y += passo) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(r.width, y); ctx.stroke(); } }
  if (fechado) {
    if (p.borda.largura) {                                       // borda: faixa ao redor, só por fora do espelho d'água
      ctx.save(); ctx.beginPath(); ctx.rect(-5, -5, r.width + 10, r.height + 10); pisCaminho(ctx, S, true, curvo); ctx.clip("evenodd");
      ctx.beginPath(); pisCaminho(ctx, S, true, curvo); ctx.strokeStyle = "#D9D2C3"; ctx.lineWidth = 2 * p.borda.largura * pis.esc; ctx.lineJoin = curvo ? "round" : "miter"; ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); pisCaminho(ctx, S, true, curvo); ctx.fillStyle = "rgba(64,156,196,.30)"; ctx.fill();
    const pr = p.prainha;
    if (pr.tem && pr.x != null) {
      const [sx, sy] = pisTela(pr.x, pr.y);
      if (pr.largura && pr.comprimento) { const w = pr.largura * pis.esc, h = pr.comprimento * pis.esc; ctx.fillStyle = "rgba(225,205,150,.75)"; ctx.strokeStyle = "#B49A55"; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.fillRect(sx - w / 2, sy - h / 2, w, h); ctx.strokeRect(sx - w / 2, sy - h / 2, w, h); ctx.setLineDash([]); }
    }
  }
  if (pts.length) { ctx.beginPath(); pisCaminho(ctx, S, fechado, curvo); ctx.strokeStyle = "#1B6A8A"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke(); }
  // medida de cada lado (vermelha = falta digitar)
  const cx = S.length ? S.reduce((t, q) => t + q[0], 0) / S.length : 0, cy = S.length ? S.reduce((t, q) => t + q[1], 0) / S.length : 0;
  pisLados(S, fechado).forEach(([i, a, b]) => {
    const m = p.paredes[i] && p.paredes[i].medida, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    let nx = dy / l, ny = -dx / l; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    pisEtiqueta(ctx, mx + nx * 20, my + ny * 20, m ? levFmt(m) : "?", !m);
  });
  const pr = p.prainha;
  if (pr.tem && pr.x != null) pisPonto(ctx, pr.x, pr.y, "Prainha" + (pr.profundidade ? " " + pisMTxt(pr.profundidade) + " m" : ""), "#C9A94F", "c");
  p.profundidade.pontos.forEach((q) => pisPonto(ctx, q.x, q.y, q.valor ? pisMTxt(q.valor) + " m" : "?", "#2E86AB", "c"));
  const cm = p.casa_maquinas;
  if (cm.x != null && cm.y != null) {
    if (fechado) { const d = pisDistBorda([cm.x, cm.y], pts); if (d) { const [ax, ay] = pisTela(cm.x, cm.y), [bx, by] = pisTela(d.ponto[0], d.ponto[1]); ctx.setLineDash([5, 4]); ctx.strokeStyle = "#E2572B"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); pisEtiqueta(ctx, (ax + bx) / 2, (ay + by) / 2, "~" + levFmt(d.dist), false); } }
    pisPonto(ctx, cm.x, cm.y, "Casa de máquinas", "#E2572B", "q");
  }
  S.forEach((q, i) => { ctx.fillStyle = i === 0 ? "#1B6A8A" : "#fff"; ctx.strokeStyle = "#1B6A8A"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q[0], q[1], 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
  pisInfo();
}
function pisInfo() {
  const el = document.getElementById("levp-info"); if (!el || !pis.p) return;
  const p = pis.p, n = p.cantos.length;
  if (pis.aberto || n < 3) { el.innerHTML = `${n} canto(s) marcado(s). ${n >= 3 ? "Feche o contorno quando terminar." : "Marque ao menos 3."}`; return; }
  const g = levGeo(p), faltam = p.paredes.filter((x) => !x.medida).length;
  el.innerHTML = `<b>${g.area} m²</b>${faltam ? ` · faltam ${faltam} medida(s) de lado` : g.fecha ? " · contorno fecha" : ` · <span style="color:#B3261E">o contorno não fecha: sobra ${levFmt(g.erro)} cm</span>`}${p.curvo ? " · contorno curvo (a área é a do polígono)" : ""}`;
}
function pisDistBorda(pt, pts) {
  let melhor = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l2)), q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(pt[0] - q[0], pt[1] - q[1]);
    if (!melhor || d < melhor.dist) melhor = { dist: d, ponto: q };
  }
  return melhor;
}
function pisDentro(w, pts) { let d = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > w[1]) !== (b[1] > w[1]) && w[0] < ((b[0] - a[0]) * (w[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d; } return d; }

// ------------------------------------------------------------------ toque, arrasto e pinça
function pisAlvo(cx, cy) {                                      // o que está sob o dedo (em pixels): marcador primeiro, depois canto
  const r = document.getElementById("levp-cv").getBoundingClientRect(), x = cx - r.left, y = cy - r.top, p = pis.p, perto = (wx, wy, raio) => { const [sx, sy] = pisTela(wx, wy); return Math.hypot(sx - x, sy - y) < raio; };
  if (p.casa_maquinas.x != null && perto(p.casa_maquinas.x, p.casa_maquinas.y, 24)) return { k: "casa" };
  const i = p.profundidade.pontos.findIndex((q) => perto(q.x, q.y, 22)); if (i >= 0) return { k: "prof", i };
  if (p.prainha.tem && p.prainha.x != null && perto(p.prainha.x, p.prainha.y, 24)) return { k: "prainha" };
  const k = pisPts().findIndex((q) => perto(q[0], q[1], 22)); if (k >= 0) return { k: "canto", i: k };
  return null;
}
function pisLadoEm(cx, cy) {
  const r = document.getElementById("levp-cv").getBoundingClientRect(), x = cx - r.left, y = cy - r.top, pts = pisPts(), S = pts.map(([a, b]) => pisTela(a, b));
  let melhor = -1, dm = 28;
  pisLados(S, !pis.aberto && pts.length >= 3).forEach(([i, a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), d = Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy)); if (d < dm) { dm = d; melhor = i; } });
  return melhor;
}
function pisDown(e) {
  const cv = e.currentTarget; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ }
  const agora = Date.now(); pis.ptrs.forEach((v, k) => { if (agora - v.t > 3000) pis.ptrs.delete(k); });
  pis.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: agora, tol: e.pointerType === "mouse" ? 5 : 14 });
  if (pis.ptrs.size === 2) { pisPinca("inicio"); pis.arr = null; return; }
  pis.arr = { tipo: "pan", ox: pis.ox, oy: pis.oy, cx: e.clientX, cy: e.clientY, mexeu: false };
  if (pis.tool === "mover") { const alvo = pisAlvo(e.clientX, e.clientY); if (alvo) pis.arr = { tipo: "alvo", alvo, antes: pisSnap(), mexeu: false, sync: false }; }
}
function pisMove(e) {
  const q = pis.ptrs.get(e.pointerId); if (!q) return;
  q.x = e.clientX; q.y = e.clientY;
  if (pis.ptrs.size === 2 && pis.pinch) { pisPinca("move"); return; }
  const g = pis.arr; if (!g) return;
  if (Math.hypot(e.clientX - q.x0, e.clientY - q.y0) > q.tol) g.mexeu = true;
  if (!g.mexeu) return;
  if (g.tipo === "pan") { pis.ox = g.ox + e.clientX - g.cx; pis.oy = g.oy + e.clientY - g.cy; pisPintar(); return; }
  const w = pisMundo(e.clientX, e.clientY).map((v) => Math.round(v)), p = pis.p, a = g.alvo;
  if (a.k === "canto") {
    if (!g.sync) {                                               // como no desenho do ambiente: o croqui passa a ser o que está na tela; as medidas dos dois lados do canto saem (não dá para ter as duas)
      if (!pis.aberto && p.cantos.length >= 3) p.cantos = levGeo(p).pontos.map((c) => [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10]);
      g.sync = true; const n = p.cantos.length; [a.i, (a.i + n - 1) % n].forEach((i) => { if (p.paredes[i] && p.paredes[i].medida) { p.paredes[i].medida = null; g.limpou = true; } });
    }
    p.cantos[a.i] = w;
  } else if (a.k === "prof") { p.profundidade.pontos[a.i].x = w[0]; p.profundidade.pontos[a.i].y = w[1]; }
  else if (a.k === "prainha") { p.prainha.x = w[0]; p.prainha.y = w[1]; }
  else if (a.k === "casa") { p.casa_maquinas.x = w[0]; p.casa_maquinas.y = w[1]; }
  pisPintar();
}
function pisUp(e) {
  const q = pis.ptrs.get(e.pointerId); pis.ptrs.delete(e.pointerId);
  if (pis.ptrs.size < 2) pis.pinch = null;
  const g = pis.arr; pis.arr = null; if (!q || !g || e.type === "pointercancel") { pisPintar(); return; }
  if (g.mexeu) {
    if (g.tipo === "alvo") { if (g.alvo.k === "canto") pisNormalizar(); pisMudou(g.antes); if (g.limpou) avisar("As medidas dos dois lados do canto foram apagadas: digite de novo."); }
    return;
  }
  pisToque(e.clientX, e.clientY, g);
}
function pisNormalizar() {                                       // o 1º canto volta a ser a origem (0,0): as marcas e a tela andam junto, nada muda para quem olha
  const p = pis.p, o = p.cantos[0]; if (!o || (!o[0] && !o[1])) return;
  const dx = o[0], dy = o[1];
  p.cantos = p.cantos.map((c) => [Math.round((c[0] - dx) * 10) / 10, Math.round((c[1] - dy) * 10) / 10]);
  [...p.profundidade.pontos, p.prainha, p.casa_maquinas].forEach((m) => { if (m.x != null && m.y != null) { m.x = Math.round(m.x - dx); m.y = Math.round(m.y - dy); } });
  pis.ox += dx * pis.esc; pis.oy += dy * pis.esc;
}
function pisToque(cx, cy, g) {
  const p = pis.p, w = pisMundo(cx, cy).map((v) => Math.round(v)), antes = pisSnap();
  if (pis.tool === "canto" && pis.aberto) {
    const r = document.getElementById("levp-cv").getBoundingClientRect();
    if (p.cantos.length >= 3) { const [sx, sy] = pisTela(p.cantos[0][0], p.cantos[0][1]); if (Math.hypot(sx - (cx - r.left), sy - (cy - r.top)) < 26) { pis.aberto = false; pis.tool = "mover"; pisMudou(antes); pisEnquadrar(); pisPintar(); return; } }
    if (!p.cantos.length) { p.cantos.push([0, 0]); pis.ox = cx - r.left; pis.oy = cy - r.top; } else p.cantos.push(w);
    p.paredes.push({ medida: null }); pisMudou(antes); return;
  }
  if (pis.tool === "prof") { if (!pisDentro(w, pisPts())) { avisar("Toque dentro da piscina."); return; } pisProfEditar(null, w); return; }
  if (pis.tool === "prainha") { Object.assign(p.prainha, { tem: true, x: w[0], y: w[1] }); pis.tool = "mover"; pisMudou(antes); pisDetalhes(); return; }
  if (pis.tool === "casa") { Object.assign(p.casa_maquinas, { x: w[0], y: w[1] }); pis.tool = "mover"; pisMudou(antes); pisDetalhes(); return; }
  if (pis.tool !== "mover") return;
  const alvo = g && g.tipo === "alvo" ? g.alvo : null;
  if (alvo && alvo.k === "prof") { pisProfEditar(alvo.i); return; }
  if (alvo && (alvo.k === "prainha" || alvo.k === "casa")) { pisDetalhes(); return; }
  if (alvo && alvo.k === "canto") return;
  const i = pisLadoEm(cx, cy); if (i >= 0 && (!pis.aberto || i < p.cantos.length - 1)) pisLadoMedir(i);
}
function pisPinca(fase) {
  const [a, b] = [...pis.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, r = document.getElementById("levp-cv").getBoundingClientRect();
  if (fase === "inicio") { pis.pinch = { d: d || 1, esc: pis.esc, wx: (mx - r.left - pis.ox) / pis.esc, wy: (my - r.top - pis.oy) / pis.esc }; return; }
  const q = pis.pinch; if (!q) return;
  pis.esc = Math.min(4, Math.max(0.03, q.esc * d / q.d)); pis.ox = mx - r.left - q.wx * pis.esc; pis.oy = my - r.top - q.wy * pis.esc; pisPintar();
}

// ------------------------------------------------------------------ formulários
function pisLadoMedir(i) {
  const p = pis.p, g = levGeo(p), pts = pisPts(), a = pts[i], b = pts[(i + 1) % pts.length], croqui = a && b ? Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])) : null;
  abrirFolha(`Lado ${i + 1}`, `<label class="rot">Medida do lado ${i + 1} (cm)</label><div id="lf-roda-m"></div><input class="campo" id="lf-m" inputmode="decimal" value="${esc(levFmt(p.paredes[i] && p.paredes[i].medida))}" autocomplete="off" style="display:none">
    <div class="mini">${g.pontos.length ? "No desenho hoje: ~" + levFmt(croqui) + " cm." : ""}</div>`, "Salvar", () => {
    const antes = pisSnap(), m = pisNum("m"); while (p.paredes.length < p.cantos.length) p.paredes.push({ medida: null });
    p.paredes[i].medida = m; pisMudou(antes);
  });
  if (typeof levFolhaArrumar === "function") levFolhaArrumar();
  levRodaMontar({ k: "m", roda: { min: 1, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: croqui || 100 } });
}
function pisProfEditar(i, onde) {
  const p = pis.p, q = i == null ? null : p.profundidade.pontos[i];
  abrirFolha("Profundidade neste ponto", `<label class="rot">Profundidade (m, ex.: 1,40)</label><div id="lf-roda-v"></div><input class="campo" id="lf-v" inputmode="decimal" value="${esc(q ? pisMTxt(q.valor) : "")}" autocomplete="off" style="display:none">${q ? levBotaoExcluir("Excluir este ponto") : ""}`, "Salvar", () => {
    const antes = pisSnap(), v = pisCm(pisNum("v")); if (!v) { avisar("Digite a profundidade."); return false; }
    if (q) q.valor = v; else p.profundidade.pontos.push({ id: "f" + levId(), x: onde[0], y: onde[1], valor: v });
    pisMudou(antes);
  });
  if (typeof levFolhaArrumar === "function") levFolhaArrumar();
  levRodaMontar({ k: "v", roda: PIS_RODA_M });
  if (q) levLigarExcluir("Excluir este ponto de profundidade?", () => { const antes = pisSnap(); p.profundidade.pontos.splice(i, 1); pisMudou(antes); });
}
function pisDetalhes() {
  const p = pis.p, pr = p.profundidade, pa = p.prainha, bo = p.borda, cm = p.casa_maquinas;
  const campo = (id, rot, v, m) => (m ? pisCampoRoda(id, rot, v) : `<label class="rot">${rot}</label><input class="campo" id="lf-${id}" value="${esc(v ?? "")}" autocomplete="off">`);
  const lista = (id, rot, ops, atual) => `<label class="rot">${rot}</label><select class="campo" id="lf-${id}">${ops.map(([v, t]) => `<option value="${esc(v)}" ${String(atual ?? "") === String(v) ? "selected" : ""}>${esc(t || "—")}</option>`).join("")}</select>`;
  const pts = pisPts(), dCasa = cm.x != null && pts.length >= 3 ? pisDistBorda([cm.x, cm.y], pts) : null;
  const linhaCota = (c) => { const n = ++pisCotaSeq; return `<div class="pis-lin" data-cota="${esc(c.id || "")}" data-n="${n}"><input class="campo" data-r placeholder="Ex.: distância ao muro" value="${esc(c.rotulo || "")}"><input class="campo" data-m id="lf-pc${n}" inputmode="decimal" placeholder="cm" style="max-width:90px;display:none" value="${esc(levFmt(c.medida))}"><button type="button" class="btn peq" data-x style="background:#B3261E;color:#fff;border-color:#B3261E">Excluir</button><div id="lf-roda-pc${n}"></div></div>`; };
  const rodaCota = () => document.querySelectorAll("#pis-cotas .pis-lin:not([data-rodou])").forEach((l) => { l.dataset.rodou = "1"; levRodaMontar({ k: "pc" + l.dataset.n, roda: PIS_RODA_CM }); });
  abrirFolha("Piscina · detalhes",
    campo("nome", "Nome", p.nome)
    + '<div class="pis-sec">Profundidade</div>'
    + lista("ptipo", "Tipo", [["unica", "Profundidade única"], ["rasa_funda", "Rasa e funda"]], pr.tipo)
    + campo("punica", "Única (m)", pisMTxt(pr.unica), true) + campo("prasa", "Lado raso (m)", pisMTxt(pr.rasa), true) + campo("pfunda", "Lado fundo (m)", pisMTxt(pr.funda), true)
    + `<div class="mini">${pr.pontos.length} ponto(s) de profundidade marcado(s) no croqui (ferramenta Profundidade).</div>`
    + '<div class="pis-sec">Prainha (área rasa)</div>'
    + lista("ptem", "Tem prainha?", [["nao", "Não"], ["sim", "Sim"]], pa.tem ? "sim" : "nao")
    + campo("pals", "Largura (cm)", levFmt(pa.largura), true) + campo("pacomp", "Comprimento (cm)", levFmt(pa.comprimento), true) + campo("paprof", "Profundidade (m)", pisMTxt(pa.profundidade), true)
    + lista("papos", "Posição", PIS_POSICOES.map((t) => [t, t]), pa.posicao) + `<div class="mini">${pa.x != null ? "Centro marcado no croqui." : "Ainda sem lugar no croqui."} <button type="button" class="btn o peq" id="pis-marca-pa">Marcar no croqui</button></div>`
    + '<div class="pis-sec">Borda</div>'
    + campo("blarg", "Largura (cm)", levFmt(bo.largura), true) + lista("btipo", "Tipo", PIS_BORDAS.map((t) => [t, t]), bo.tipo) + campo("bmat", "Material (pedra, porcelanato...)", bo.material)
    + '<div class="pis-sec">Casa de máquinas</div>'
    + `<div class="mini">${cm.x != null ? "Marcada no croqui." + (dCasa ? " Distância medida no croqui até a piscina: ~" + levFmt(dCasa.dist) + " cm." : "") : "Ainda não marcada no croqui."} <button type="button" class="btn o peq" id="pis-marca-cm">${cm.x != null ? "Mudar lugar" : "Marcar no croqui"}</button></div>`
    + campo("cdpar", "Distância da parede (cm)", levFmt(cm.dist_parede), true) + campo("cdpis", "Distância da piscina (cm)", levFmt(cm.dist_piscina), true) + campo("cobs", "Observação", cm.obs)
    + '<div class="pis-sec">Cotas</div><div id="pis-cotas">' + p.cotas.map(linhaCota).join("") + '</div><button type="button" class="btn o peq" id="pis-cota-nova" style="margin-top:8px">+ Cota</button>'
    + '<div class="pis-sec">Observação</div><textarea class="campo" id="lf-obs" rows="3">' + esc(p.obs) + "</textarea>"
    + levBotaoExcluir("Excluir esta piscina"), "Salvar", () => pisDetalhesSalvar());
  if (typeof levFolhaArrumar === "function") levFolhaArrumar();
  [["punica", PIS_RODA_M], ["prasa", PIS_RODA_M], ["pfunda", PIS_RODA_M], ["paprof", PIS_RODA_M], ["pals", PIS_RODA_CM], ["pacomp", PIS_RODA_CM], ["blarg", PIS_RODA_CM], ["cdpar", PIS_RODA_CM], ["cdpis", PIS_RODA_CM]].forEach(([k, roda]) => levRodaMontar({ k, roda }));
  rodaCota();
  document.getElementById("pis-cotas").addEventListener("click", (e) => { const b = e.target.closest("[data-x]"), l = b && b.closest(".pis-lin"); if (l) { l.dataset.removida = "1"; l.style.display = "none"; } });   // Excluir a cota (some já; vale ao salvar)
  document.getElementById("pis-cota-nova").addEventListener("click", () => { document.getElementById("pis-cotas").insertAdjacentHTML("beforeend", linhaCota({})); rodaCota(); });
  [["pis-marca-pa", "prainha"], ["pis-marca-cm", "casa"]].forEach(([id, t]) => document.getElementById(id).addEventListener("click", () => { pisDetalhesSalvar(); fecharFolha(); if (pis.aberto) { avisar("Feche o contorno antes."); return; } pis.tool = t; pisFerramentas(); pisPintar(); }));
  levLigarExcluir(`Excluir a piscina "${p.nome}" e tudo que foi marcado nela?`, () => { const a = pisAmbiente(); if (a) a.piscinas = (a.piscinas || []).filter((x) => x.id !== p.id); const el = document.getElementById("levp"); if (el) el.remove(); pis.p = null; levMarcarSujo(); if (lev.tela === "amb") levDesenhar(); });
}
function pisDetalhesSalvar() {
  const p = pis.p; if (!p) return true;
  const antes = pisSnap();
  p.nome = pisTxt("nome") || "Piscina";
  Object.assign(p.profundidade, { tipo: $("#lf-ptipo").value, unica: pisCm(pisNum("punica")), rasa: pisCm(pisNum("prasa")), funda: pisCm(pisNum("pfunda")) });
  Object.assign(p.prainha, { tem: $("#lf-ptem").value === "sim", largura: pisNum("pals"), comprimento: pisNum("pacomp"), profundidade: pisCm(pisNum("paprof")), posicao: $("#lf-papos").value });
  Object.assign(p.borda, { largura: pisNum("blarg"), tipo: $("#lf-btipo").value, material: pisTxt("bmat") });
  Object.assign(p.casa_maquinas, { dist_parede: pisNum("cdpar"), dist_piscina: pisNum("cdpis"), obs: pisTxt("cobs") });
  p.cotas = [...document.querySelectorAll("#pis-cotas .pis-lin")].filter((l) => l.dataset.removida !== "1")
    .map((l) => ({ id: l.dataset.cota || "k" + levId(), rotulo: l.querySelector("[data-r]").value.trim(), medida: levNum(l.querySelector("[data-m]").value) })).filter((c) => c.rotulo || c.medida);
  p.obs = ($("#lf-obs").value || "").trim();
  if (p.prainha.tem && p.prainha.x == null && !pis.aberto) avisar("Marque a prainha no croqui (Marcar no croqui).");
  pisMudou(antes);
  return true;
}
