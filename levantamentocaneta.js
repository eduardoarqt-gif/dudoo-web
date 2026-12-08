/* Dudoo Web — LEVANTAMENTO: CANETA x MÃO (08/12/2026, Eduardo: "apoiar a mão criou um monte de parede"). Regra única das telas de desenho do levantamento:
   aparelho que já usou caneta (lembrado entre ambientes e reaberturas; no iPad vale desde o 1º uso) -> dedo e palma só movem/aproximam o papel: nunca desenham, apagam, inserem nem trocam de ambiente;
   com a caneta no vidro, pairando ou recém-levantada, nem isso. Sem caneta (iPhone) o dedo desenha. "Dedo desenha" (na ajuda, botão ?) devolve o desenho com o dedo. */
"use strict";

const LEV_CANETA = { visto: "dudoo_lev_caneta", dedo: "dudoo_lev_dedo_desenha", perto: 900, botao: 500, presa: 10000, parado: 600, grande: 80, curto: 600, desfaz: 1500 };      // tempos em ms, `grande` = contato em px
const levCaneta = { em: 0, baixa: false, tem: null, bloquear: false, avisou: false, ouvintes: [] };

function levCanetaIPad(nav) { return /iPad/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1); }      // o Safari do iPad se apresenta como Mac
function levCanetaTem() { if (levCaneta.tem == null) levCaneta.tem = !!ler(LEV_CANETA.visto, false) || levCanetaIPad(navigator); return levCaneta.tem; }
function levCanetaSoPapel() { return levCanetaTem() && !ler(LEV_CANETA.dedo, false); }
function levCanetaPerto(ms) { const d = Date.now() - levCaneta.em; return (levCaneta.baixa && d < LEV_CANETA.presa) || d < (ms || LEV_CANETA.perto); }
// mão: o contato não vale nem para mover o papel
function levCanetaMao(e) { return e.pointerType === "touch" && levCanetaTem() && (levCanetaPerto() || (e.width || 0) > LEV_CANETA.grande || (e.height || 0) > LEV_CANETA.grande); }
// dedo que só pode mover/aproximar o papel
function levCanetaDedoPapel(e) { return e.pointerType === "touch" && levCanetaSoPapel(); }
// telas sem papel para mover (foto, desenho do detalhe): o toque não vale nada
function levCanetaIgnorar(e) { return levCanetaMao(e) || levCanetaDedoPapel(e); }

function levCanetaVer(e) {                                              // todo evento da caneta, inclusive pairando
  if (e.pointerType !== "pen") return;
  levCaneta.em = Date.now();
  if (e.type === "pointerdown") levCaneta.baixa = true; else if (e.type === "pointerup" || e.type === "pointercancel" || (e.type === "pointermove" && !e.buttons)) levCaneta.baixa = false;
  if (!levCaneta.tem || !ler(LEV_CANETA.visto, false)) { gravar(LEV_CANETA.visto, true); levCaneta.tem = true; }
  levCaneta.ouvintes.forEach((f) => f(e));
}
if (typeof document !== "undefined") {
  ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerover"].forEach((t) => document.addEventListener(t, levCanetaVer, { capture: true, passive: true }));
  // a mão que cai num botão (desfazer, ferramenta, lixeira) enquanto a caneta escreve não clica (na janela: antes de qualquer tratador de clique)
  document.addEventListener("pointerdown", (e) => { levCaneta.bloquear = e.pointerType === "touch" && !!(e.target && e.target.closest && e.target.closest("#levd,#levf,#levdet")) && levCanetaTem() && levCanetaPerto(LEV_CANETA.botao); }, true);
  window.addEventListener("click", (e) => { if (!levCaneta.bloquear) return; levCaneta.bloquear = false; e.preventDefault(); e.stopPropagation(); }, true);
}
