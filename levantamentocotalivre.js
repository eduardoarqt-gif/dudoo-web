/* Dudoo Web — LEVANTAMENTO: COTA ENTRE UM ELEMENTO E O OUTRO (07/12/2026, Eduardo: "ao arrastar uma viga nada até a outra viga").
   As cotas temporárias param no obstáculo mais próximo de cada lado (parede, divisória, viga, pilar, objeto, projeção), face a face (vão livre). Depois de soltar elas ficam na tela:
   tocar numa abre o campo e o elemento se posiciona pela medida digitada. Sem medida real nas paredes daquela direção, o número sai com "≈" (aproximado pelo desenho).
   Espelho de `app/core/nucleo_arq/levantamentocotalivre.py`. */
"use strict";

const LEV_LIVRE = { folga: 0.5, minimo: 1, paralela: Math.sin(10 * Math.PI / 180) };
// De onde do ELEMENTO a medida conta (17/12/2026): a borda que olha para o obstáculo (padrão, face a face), o centro ou a borda oposta. Vale enquanto o editor está aberto.
const LEV_LIVRE_REFS = [["borda", "Borda"], ["centro", "Centro"], ["oposta", "Borda oposta"]], LEV_LIVRE_REF_NOME = { borda: "da borda", centro: "do centro", oposta: "da borda oposta" };
const levLivreRef = (campo, id, k) => ((ed.cotaRef || {})[`${campo}:${id}:${k}`]) || "borda";
function levLivreRefDefinir(campo, id, k, ref) { ed.cotaRef = ed.cotaRef || {}; ed.cotaRef[`${campo}:${id}:${k}`] = LEV_LIVRE_REF_NOME[ref] ? ref : "borda"; }
const levLivreTexto = (c) => (c.aprox ? "≈ aproximada pelo desenho. " : "") + (c.ext >= 1 ? `De face a face: ${LEV_LIVRE_REF_NOME[c.ref]} do elemento até ${c.nome}.` : "De face a face.");

function levLivreElemento(campo, id) {                                   // { pts, eixos } do elemento medido, ou null
  const q = (ed.amb[campo] || []).find((x) => x.id === id); if (!q) return null;
  const quatro = (u) => [u, [-u[0], -u[1]], [-u[1], u[0]], [u[1], -u[0]]];
  if (campo === "objetos" || campo === "estrutura") { const r = (q.giro || 0) * Math.PI / 180; return { q, pts: levObjCantos(q), eixos: quatro([Math.cos(r), Math.sin(r)]) }; }
  if (campo === "projecoes") { const dx = q.b.x - q.a.x, dy = q.b.y - q.a.y, l = Math.hypot(dx, dy); if (l < 1) return null; const n = [-dy / l, dx / l]; return { q, pts: [[q.a.x, q.a.y], [q.b.x, q.b.y]], eixos: [n, [-n[0], -n[1]]] }; }
  if (campo === "pinos" && q.parede != null) return null;
  return { q, pts: [[q.x, q.y]], eixos: quatro([1, 0]) };
}
function levLivreObstaculos(campo, id) {                                 // [{ nome, segs: [[p, q]] }]
  const a = ed.amb, r = [], fechado = a.fechado && a.cantos.length >= 3;
  const anel = (p) => p.map((v, k) => [v, p[(k + 1) % p.length]]);
  const faixa = (s, w) => { const l = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1, m = [-(s[1][1] - s[0][1]) / l * w / 2, (s[1][0] - s[0][0]) / l * w / 2]; return anel([[s[0][0] + m[0], s[0][1] + m[1]], [s[1][0] + m[0], s[1][1] + m[1]], [s[1][0] - m[0], s[1][1] - m[1]], [s[0][0] - m[0], s[0][1] - m[1]]]); };
  for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (s) r.push({ nome: `parede ${LEV_PAR}${i + 1}`, segs: fechado ? [[s[0], s[1]]] : faixa(s, levEsp(a)) }); }      // contorno fechado: a linha É a face de dentro
  (a.divisorias || []).forEach((d, k) => { const s = levDivSeg(d); if (s) r.push({ nome: `divisória DV${k + 1}`, segs: faixa(s, d.espessura || levEsp(a)) }); });
  [["estrutura", LEV_EST_TIPOS], ["objetos", LEV_OBJ_TIPOS]].forEach(([c, tipos]) => (a[c] || []).forEach((o) => { if (!(c === campo && o.id === id)) r.push({ nome: o.nome || (tipos[o.tipo] || "elemento").toLowerCase(), segs: anel(levObjCantos(o)) }); }));
  (a.projecoes || []).forEach((p) => { if (!(campo === "projecoes" && p.id === id)) r.push({ nome: p.rotulo || "projeção", segs: [[[p.a.x, p.a.y], [p.b.x, p.b.y]]] }); });
  return r;
}
function levLivreReal(d) {                                               // a direção da cota tem medida real? (todas as paredes paralelas a ela com medida digitada)
  const a = ed.amb; let achou = false;
  for (let i = 0; i < a.cantos.length; i++) {
    const s = levDesParedeSeg(i); if (!s) continue;
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l = Math.hypot(dx, dy) || 1;
    if (Math.abs(dx / l * d[1] - dy / l * d[0]) > LEV_LIVRE.paralela) continue;
    if (!levParedeMedida(a, i)) return false;
    achou = true;
  }
  return achou;
}
function levLivreCotas(campo, id) {
  const el = levLivreElemento(campo, id); if (!el) return [];
  const obst = levLivreObstaculos(campo, id), saida = [];
  el.eixos.forEach((d, k) => {
    const n = [-d[1], d[0]], ao = (p) => p[0] * d[0] + p[1] * d[1], lado = (p) => p[0] * n[0] + p[1] * n[1];
    const lados = el.pts.map(lado), face = Math.max(...el.pts.map(ao));
    let lo = Math.min(...lados), hi = Math.max(...lados);
    if (hi - lo > 2 * LEV_LIVRE.folga) { lo += LEV_LIVRE.folga; hi -= LEV_LIVRE.folga; }      // quem só encosta pela lateral não está "na frente"
    let melhor = null;
    obst.forEach((o) => {
      let perto = null;
      o.segs.forEach(([p, q]) => {
        const a = lado(p), b = lado(q);
        if (Math.max(a, b) < lo - 1e-6 || Math.min(a, b) > hi + 1e-6) return;
        let t0 = 0, t1 = 1;
        if (Math.abs(b - a) > 1e-9) { const u = (lo - a) / (b - a), v = (hi - a) / (b - a); t0 = Math.max(0, Math.min(u, v)); t1 = Math.min(1, Math.max(u, v)); }
        const em = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], e0 = em(t0), e1 = em(t1), d0 = ao(e0) - face, d1 = ao(e1) - face;
        const ponto = Math.abs(d0 - d1) < 0.5 ? em((t0 + t1) / 2) : d0 < d1 ? e0 : e1, gap = Math.min(d0, d1);
        if (!perto || gap < perto.gap) perto = { gap, ponto, nome: o.nome };
      });
      if (perto && perto.gap >= -LEV_LIVRE.folga && (!melhor || perto.gap < melhor.gap)) melhor = perto;      // sobreposto ao elemento não conta
    });
    if (!melhor || melhor.gap < LEV_LIVRE.minimo) return;
    const real = levLivreReal(d), s = lado(melhor.ponto);
    const ext = face - Math.min(...el.pts.map(ao)), ref = ext >= 1 ? levLivreRef(campo, id, k) : "borda", recuo = ref === "centro" ? ext / 2 : ref === "oposta" ? ext : 0;      // a linha nasce na referência escolhida
    const de = [d[0] * (face - recuo) + n[0] * s, d[1] * (face - recuo) + n[1] * s], gapRef = melhor.gap + recuo, gap = Math.round(gapRef * 10) / 10;
    saida.push({ a: de, b: [de[0] + d[0] * gapRef, de[1] + d[1] * gapRef], gap: gapRef, txt: (real ? "" : "≈ ") + levFmt(gap), aprox: !real, nome: melhor.nome, d, livre: { campo, id, k }, ref, ext });
  });
  return saida;
}
function levLivreMover(campo, id, dx, dy) {
  const q = (ed.amb[campo] || []).find((x) => x.id === id); if (!q) return false;
  const arr = (v) => Math.round(v * 10) / 10;
  if (campo === "projecoes") { q.a = { x: arr(q.a.x + dx), y: arr(q.a.y + dy) }; q.b = { x: arr(q.b.x + dx), y: arr(q.b.y + dy) }; } else { q.x = arr(q.x + dx); q.y = arr(q.y + dy); }
  return true;
}
// ------------------------------------------------------------------ depois de soltar: as cotas ficam tocáveis até o próximo toque fora delas
function levLivreSelecionar(campo, id) { ed.cotasSel = campo ? { campo, id, tool: ed.tool } : null; }
function levLivreDoArrasto(g) {                                          // { campo, id } do que o arrasto mexeu, ou null
  if (g.tipo === "objmover") return { campo: g.lista, id: g.id };
  if (g.tipo === "projmover" || g.tipo === "projfim") return { campo: "projecoes", id: g.id };
  if (g.tipo === "nivelmover") return { campo: "niveis", id: g.id };
  if (g.tipo === "pino") return { campo: "pinos", id: g.id };
  return null;
}
function levLivreAtuais() {                                              // o que desenhar: as do arrasto em curso, senão as do elemento solto
  if (ed.cotasArr && ed.cotasArr.length) return ed.cotasArr;
  const s = ed.cotasSel; if (!s || s.tool !== ed.tool || ed.arrasto && ed.arrasto.mexeu) return [];
  return levLivreCotas(s.campo, s.id);
}
function levLivreEm(cx, cy) {                                            // a cota sob o dedo/caneta (só as do elemento solto)
  const cv = document.getElementById("levd-cv"); if (!cv || !ed.cotasSel || ed.cotasSel.tool !== ed.tool) return null;
  const r = cv.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  return (ed.cotaCaixas || []).find((c) => Math.abs(x - c.x) <= Math.max(c.w / 2 + 6, 24) && Math.abs(y - c.y) <= 20) || null;
}
// etiquetas sem se cobrir: `ed.caixas` guarda o que já foi escrito nesta pintura (nomes dos elementos e cotas)
function levCaixaLivre(x, y, w, h) { return !(ed.caixas || []).some((c) => Math.abs(c.x - x) * 2 < c.w + w && Math.abs(c.y - y) * 2 < c.h + h); }
function levCaixaGuardar(x, y, w, h) { (ed.caixas = ed.caixas || []).push({ x, y, w, h }); }
function levNomeLugar(x, y, w) {                                         // nome de elemento: desce/sobe até achar lugar
  const h = 15, dy = [0, 16, -16, 32, -32, 48, -48].find((v) => levCaixaLivre(x, y + v, w, h)) || 0;
  levCaixaGuardar(x, y + dy, w, h); return y + dy;
}
function levLivreAbrir(alvo) {                                           // tocou na cota: digitar a distância e o elemento anda até ela
  const raiz = document.getElementById("levd"), cv = document.getElementById("levd-cv"), a = ed.amb; if (!raiz || !cv) return;
  let c = levLivreCotas(alvo.livre.campo, alvo.livre.id).find((q) => q.livre.k === alvo.livre.k); if (!c) return;
  levCotaFechar(); fecharFolha();
  const box = document.createElement("div"); box.id = "levd-cota"; const titulo = `Distância até ${c.nome}`;
  box.innerHTML = `<div class="levd-cota-l"><b>${esc(titulo)}</b><button type="button" class="btn o peq" data-cota-ac="fechar" aria-label="Cancelar">×</button></div>
    <div class="levd-cota-l"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="${esc(titulo)} em cm" placeholder="cm"><button type="button" class="btn peq" data-cota-ac="ok">OK</button></div>
    ${c.ext >= 1 ? `<div class="levd-cota-l levd-cota-ref">${LEV_LIVRE_REFS.map(([k, t]) => `<button type="button" class="btn ${k === c.ref ? "" : "o "}peq" data-liv-ref="${k}">${t}</button>`).join("")}</div>` : ""}
    <div class="levd-cota-aviso">${esc(levLivreTexto(c))}</div>`;
  raiz.appendChild(box);
  box.querySelectorAll("[data-liv-ref]").forEach((b) => b.addEventListener("click", (ev) => {      // trocar a referência: a linha, o número e o campo seguem
    ev.stopPropagation(); levLivreRefDefinir(alvo.livre.campo, alvo.livre.id, alvo.livre.k, b.dataset.livRef);
    const n = levLivreCotas(alvo.livre.campo, alvo.livre.id).find((q) => q.livre.k === alvo.livre.k); if (!n) return; c = n;
    box.querySelectorAll("[data-liv-ref]").forEach((x) => x.classList.toggle("o", x !== b));
    box.querySelector(".levd-cota-aviso").textContent = levLivreTexto(n);
    const campo = box.querySelector("input"); if (campo) campo.value = levFmt(Math.round(n.gap * 10) / 10);
    levDesPintar();
  }));
  const f = levCotaCampo(box, {
    atual: Math.round(c.gap * 10) / 10, zero: true, fechar: levCotaFechar,
    gravar: (cm) => {
      levCotaFechar();
      if (cm == null || ed.amb !== a) return;
      const antes = levDesSnap(), passo = c.gap - cm;
      if (levLivreMover(alvo.livre.campo, alvo.livre.id, c.d[0] * passo, c.d[1] * passo)) levDesMudou(antes);
    },
  });
  levCotaPosicionar(box, cv, alvo);
  ed.cotaNova = true;
  f.focar();
}
