/* Dudoo Web — LEVANTAMENTO: LUPA (07/12/2026, Eduardo). Com a ponta no papel, um quadro no canto mostra a região sob ela ampliada, com mira.
   É só uma cópia (drawImage) do que o canvas já tem: não repinta o desenho nem intercepta toques. Caneta: sempre que toca o papel; dedo: só desenhando/arrastando; nunca no pan/zoom. */
"use strict";

const LEV_LUPA = { lado: 168, zoom: 2.4, margem: 10, direita: 64, folga: 70 };      // px de tela; `direita` desvia da coluna desfazer/refazer
const LEV_LUPA_DEDO = ["parede", "divisoria", "canto", "vao", "divvao", "estnovo", "retangulo", "projnova", "projmover", "projfim", "nivelmover", "pino", "objmover", "zona", "escada"];
let levLupaQuadro = 0;

// ponteiro que a lupa acompanha agora (null = escondida)
function levLupaPonteiro() {
  if (ed.croqui || ed.pinch || !ed.arrasto || !ed.ptrs || ed.ptrs.size !== 1) return null;
  const p = ed.ptrs.values().next().value, g = ed.arrasto;
  if (p.tipo === "pen") return g.tipo === "pan" && g.mexeu ? null : p;
  if (p.tipo === "touch") return g.mexeu && LEV_LUPA_DEDO.includes(g.tipo) ? p : null;
  return null;
}
function levLupaAgendar() { if (!levLupaQuadro) levLupaQuadro = requestAnimationFrame(() => { levLupaQuadro = 0; levLupaPintar(); }); }      // pedida depois do quadro do traço: copia o canvas já pintado
function levLupaPintar() {
  const raiz = document.getElementById("levd"), cv = document.getElementById("levd-cv"); if (!raiz || !cv) return;
  let el = document.getElementById("levd-lupa"); const p = levLupaPonteiro();
  if (!p) { if (el) el.style.display = "none"; return; }
  if (!el) { el = document.createElement("canvas"); el.id = "levd-lupa"; el.setAttribute("aria-hidden", "true"); raiz.appendChild(el); }
  levLupaCopiar(el, cv, p, document.getElementById("levd-tinta"));
}
// copia a região de `cv` sob o ponteiro `p` ({x, y} de tela) para o quadro `el`, no canto livre; vale para qualquer canvas (planta e foto do detalhe)
function levLupaCopiar(el, cv, p, tinta) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, lado = Math.min(LEV_LUPA.lado, Math.round(Math.min(r.width, r.height) * 0.42));
  const px = Math.round(lado * dpr); if (el.width !== px) { el.width = px; el.height = px; el.style.width = el.style.height = lado + "px"; }
  const x = p.x - r.left, y = p.y - r.top, pertoEsquerda = x < LEV_LUPA.margem + lado + LEV_LUPA.folga && y < LEV_LUPA.margem + lado + LEV_LUPA.folga;
  const esquerda = cv.offsetLeft + (pertoEsquerda ? r.width - lado - LEV_LUPA.direita : LEV_LUPA.margem);
  el.style.left = esquerda + "px"; el.style.top = cv.offsetTop + LEV_LUPA.margem + "px"; el.style.display = "block"; el.dataset.canto = pertoEsquerda ? "direito" : "esquerdo";
  const ctx = el.getContext("2d"), fonte = lado / LEV_LUPA.zoom * dpr, escala = px / fonte, sx = x * dpr - fonte / 2, sy = y * dpr - fonte / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#DEDCD5"; ctx.fillRect(0, 0, px, px);
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(cv.width, sx + fonte), y1 = Math.min(cv.height, sy + fonte);      // recorte fora do canvas não é desenhado (Safari antigo zera tudo)
  if (x1 > x0 && y1 > y0) ctx.drawImage(cv, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * escala, (y0 - sy) * escala, (x1 - x0) * escala, (y1 - y0) * escala);
  // o traço em andamento da planta fica num canvas à parte (`tinta`)
  if (x1 > x0 && y1 > y0 && tinta && tinta.dataset.tinta) ctx.drawImage(tinta, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * escala, (y0 - sy) * escala, (x1 - x0) * escala, (y1 - y0) * escala);
  const m = px / 2, braco = 16 * dpr, vao = 4 * dpr;
  [["#FFFFFF", 3 * dpr], ["#D2481C", 1.2 * dpr]].forEach(([cor, esp]) => {
    ctx.strokeStyle = cor; ctx.lineWidth = esp; ctx.beginPath();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ux, uy]) => { ctx.moveTo(m + ux * vao, m + uy * vao); ctx.lineTo(m + ux * braco, m + uy * braco); });
    ctx.stroke();
  });
}
function levLupaLigar(cv) { ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach((t) => cv.addEventListener(t, levLupaAgendar)); }      // ligar DEPOIS dos tratadores do desenho
