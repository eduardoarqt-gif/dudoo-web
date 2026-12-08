/* Dudoo Web — LEVANTAMENTO: editar cantos e paredes pela seleção, na ferramenta Mover (07/12/2026). Tocar seleciona parede ou canto; riscar no vazio com a caneta seleciona vários cantos; arrastar dentro
   do ambiente o encosta nos vizinhos da folha. Horizontal, Vertical, Dividir, Juntar, Soltar e Apagar são ações de uma vez (não existem restrições guardadas). Medida digitada só sai se a pessoa confirmar. */
"use strict";

const levSelArred = (p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
function levSelLimpar() { ed.selParede = -1; ed.selCantos = []; }
const levSelNomeParede = (i) => LEV_PAR + (i + 1);
// comprimento desenhado de cada parede (pelo objeto da parede, que sobrevive à troca de índices)
function levSelComprimentos() {
  const a = ed.amb, m = new Map(), pts = levDesPontosGeo(), n = a.cantos.length;
  a.paredes.forEach((p, i) => { const q = a.fechado ? pts[(i + 1) % n] : pts[i + 1]; if (q && pts[i]) m.set(p, Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); });
  return m;
}
// Aplica uma mudança de cantos: se ela contradiz medida digitada, pergunta antes; sem o "OK", nada muda.
function levSelAplicar(mudar) {
  const antes = levDesSnap(), a = ed.amb, base0 = ed.base0.slice(), antesLen = levSelComprimentos();
  if (a.fechado) { a.cantos = levDesPontosGeo().map(levSelArred); ed.base0 = [0, 0]; }
  const medidas = a.paredes.filter((p) => p.medida || p.angular);
  const sumiu = mudar(a);
  if (sumiu === false) { ed.amb = Object.assign(JSON.parse(antes), { anotacoes: a.anotacoes }); ed.base0 = base0; return false; }
  const depois = levSelComprimentos(), contra = medidas.filter((p) => !depois.has(p) || Math.abs(depois.get(p) - antesLen.get(p)) > 1);
  if (contra.length && !confirm(`Isso muda parede com medida digitada (${contra.map((p) => (p.medida ? levFmt(p.medida) + " cm" : "em ângulo")).join(", ")}).\n\nOK = fazer e apagar essa(s) medida(s).\nCancelar = não mudar nada.`)) {
    ed.amb = Object.assign(JSON.parse(antes), { anotacoes: a.anotacoes }); ed.base0 = base0; levDesPintar(); return false;
  }
  contra.forEach((p) => { p.medida = null; p.angular = null; p.angulo = null; });
  levSelLimpar(); ed.selCanto = -1; levDesMudou(antes); return true;
}
function levSelHorizontal(i, vertical) {
  return levSelAplicar((a) => {
    const n = a.cantos.length, j = (i + 1) % n, e = vertical ? 0 : 1, m = Math.round((a.cantos[i][e] + a.cantos[j][e]) / 2 * 10) / 10;
    a.cantos[i] = a.cantos[i].slice(); a.cantos[j] = a.cantos[j].slice(); a.cantos[i][e] = m; a.cantos[j][e] = m;
  });
}
// Dividir: novo canto no meio da parede; aberturas e divisórias vão para a metade em que estavam.
function levSelDividir(i) {
  return levSelAplicar((a) => {
    const n = a.cantos.length, p = a.cantos[i], q = a.cantos[(i + 1) % n]; if (!q || (!a.fechado && i >= n - 1)) return false;
    const comp = Math.hypot(q[0] - p[0], q[1] - p[1]), metade = comp / 2;
    if (comp < 20) { avisar("Parede curta demais para dividir."); return false; }
    const naParede = (a.vaos || []).filter((v) => v.parede === i).map((v) => ({ v, ini: levIntervalo(v, comp)[0] }));
    const ancoras = (a.divisorias || []).flatMap((d) => [d.a, d.b]).filter((x) => x.p === i);
    levDesRemapear(a, (k) => (k > i ? k + 1 : k), false, 0);
    delete (a.estimadas || {})["parede:" + i];
    naParede.forEach(({ v, ini }) => { const outra = ini + v.largura / 2 > metade; v.parede = outra ? i + 1 : i; v.distancia = Math.max(0, Math.round((outra ? ini - metade : ini) * 10) / 10); v.ref = "inicio"; v.centralizado = false; });
    ancoras.forEach((x) => { if (x.t > 0.5) { x.p = i + 1; x.t = Math.round((x.t - 0.5) * 2e4) / 1e4; } else x.t = Math.round(x.t * 2e4) / 1e4; });
    a.cantos.splice(i + 1, 0, levSelArred([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
    (a.pinos || []).forEach((t) => { if (t.parede === i && (t.x || 0) > metade) { t.parede = i + 1; t.x -= metade; } });      // detalhe e pontos vão para a metade em que estavam
    const antiga = a.paredes[i] || levNovaParede(), pontos = antiga.pontos || [];
    a.paredes.splice(i + 1, 0, Object.assign(levNovaParede(), { pontos: pontos.filter((t) => (t.x || 0) > metade).map((t) => Object.assign({}, t, { x: t.x - metade })) }));
    antiga.pontos = pontos.filter((t) => (t.x || 0) <= metade);
    const velha = a.paredes[i]; if (velha.medida || velha.angular) a.paredes[i] = Object.assign(levNovaParede(), { obs: velha.obs || "", pontos: velha.pontos || [] });      // a medida era da parede inteira
  });
}
// Juntar dois cantos selecionados: as duas pontas de um contorno aberto fecham; dois cantos vizinhos viram um só (a parede entre eles sai).
function levSelJuntar(k1, k2) {
  const a = ed.amb, n = a.cantos.length, [i, j] = [Math.min(k1, k2), Math.max(k1, k2)];
  if (!a.fechado && i === 0 && j === n - 1 && n >= 4 && Math.hypot(a.cantos[0][0] - a.cantos[n - 1][0], a.cantos[0][1] - a.cantos[n - 1][1]) <= 60) {      // pontas quase juntas: viram um canto só, sem sobrar parede curtinha
    const antes = levDesSnap(); a.cantos.pop(); a.paredes.length = a.cantos.length; (a.vaos || []).forEach((v) => { if (v.parede >= a.cantos.length) v.parede = a.cantos.length - 1; });
    levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levSelLimpar(); ed.selCanto = -1; levDesMudou(antes); levDesFechou(); return true;
  }
  if (!a.fechado && i === 0 && j === n - 1 && n >= 3) { const antes = levDesSnap(); levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levSelLimpar(); ed.selCanto = -1; levDesMudou(antes); levDesFechou(); return true; }
  const parede = j === i + 1 ? i : a.fechado && i === 0 && j === n - 1 ? n - 1 : -1;
  if (parede < 0) { avisar("Para juntar, selecione dois cantos vizinhos ou as duas pontas do contorno."); return false; }
  if (a.fechado && n <= 3) { avisar("Um contorno fechado precisa de pelo menos 3 cantos."); return false; }
  const nv = (a.vaos || []).filter((v) => v.parede === parede).length;
  if (nv && !confirm(`A parede ${levSelNomeParede(parede)} some com ${nv} abertura(s). Continuar?`)) return false;
  return levSelAplicar((x) => {
    const total = x.cantos.length, c1 = parede, c2 = (parede + 1) % total, m = levSelArred([(x.cantos[c1][0] + x.cantos[c2][0]) / 2, (x.cantos[c1][1] + x.cantos[c2][1]) / 2]);
    x.cantos[c1] = m; x.cantos.splice(c2, 1); x.paredes.splice(parede, 1);
    levDesRemapear(x, (k) => (k === parede ? -1 : k > parede ? k - 1 : k), false, 0);
  });
}
// Soltar: o contorno fechado abre no canto k, em duas pontas (a última parede recua 30 cm para dar para pegar cada uma).
function levSelSoltar(k) {
  const a = ed.amb, n = a.cantos.length;
  if (!a.fechado) { avisar("O contorno já está aberto: arraste uma das pontas."); return false; }
  return levSelAplicar((x) => {
    const c = x.cantos, p = c[k], ant = c[(k + n - 1) % n], l = Math.hypot(p[0] - ant[0], p[1] - ant[1]) || 1, recuo = Math.min(30, l / 3);
    const ponta = levSelArred([p[0] - (p[0] - ant[0]) / l * recuo, p[1] - (p[1] - ant[1]) / l * recuo]);
    const giro = (lista) => lista.slice(k).concat(lista.slice(0, k));
    x.cantos = giro(c).concat([ponta]); x.paredes = giro(x.paredes).concat([levNovaParede()]); x.fechado = false;
    levDesRemapear(x, (q) => (q - k + n) % n, false, 0);
  });
}
// ------------------------------------------------------------------ toque e arrasto
function levSelParedeEm(w, raio) {
  let m = -1, d0 = raio; ed.amb.cantos.forEach((_, i) => { const s = levDesParedeSeg(i); if (!s) return; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; m = i; } }); return m;
}
const levSelCantoEm = (w, raio) => levDesPontosGeo().findIndex((c) => Math.hypot(c[0] - w[0], c[1] - w[1]) < raio);
function levSelToque(w, raio) {                                          // devolve true quando o toque virou (ou desfez) uma seleção
  const k = levSelCantoEm(w, raio), tinha = ed.selParede >= 0 || (ed.selCantos || []).length || ed.selCanto >= 0;
  if (k >= 0) {
    if (ed.selCanto >= 0 && ed.selCanto !== k) { ed.selCantos = [ed.selCanto, k]; ed.selCanto = -1; }
    else if ((ed.selCantos || []).length) { ed.selCantos = ed.selCantos.includes(k) ? ed.selCantos.filter((q) => q !== k) : ed.selCantos.concat([k]); ed.selCanto = -1; }
    else ed.selCanto = ed.selCanto === k ? -1 : k;
    ed.selParede = -1;
  } else {
    const i = levSelParedeEm(w, raio * 0.8);
    if (i >= 0) { const era = ed.selParede === i; levSelLimpar(); ed.selCanto = -1; ed.selParede = era ? -1 : i; }
    else if (tinha) { levSelLimpar(); ed.selCanto = -1; }
    else return false;
  }
  levDesPintar(); levDesPainelCanto(); return true;
}
// início de arrasto na ferramenta Mover, depois dos itens (vão, detalhe, canto...)
function levSelDown(w, raio, caneta) {
  const a = ed.amb, pts = levDesPontosGeo();
  if (ed.selParede >= 0) { const s = levDesParedeSeg(ed.selParede); if (s && levDesDistSeg(w, s[0], s[1]) < raio) return { tipo: "selparede", i: ed.selParede, w0: w, antes: levDesSnap(), mexeu: false }; }
  const parede = levSelParedeEm(w, raio * 0.6);
  if (parede < 0 && a.fechado && levFolha.viz.length && levDentro(w, pts)) return { tipo: "ambmover", w0: w, c0: [ed.ox, ed.oy], pos0: Object.assign({ x: 0, y: 0, giro: 0 }, ed.orig.pos), antes: levDesSnap(), mexeu: false };
  if (caneta && parede < 0 && !(a.fechado && levDentro(w, pts))) return { tipo: "caixa", w0: w, w1: w, mexeu: false };
  return null;
}
// cantos selecionados andando juntos (arrasto de um deles)
function levSelDownCantos(w, raio) {
  const k = levSelCantoEm(w, raio); if (!(ed.selCantos || []).includes(k)) return null;
  return { tipo: "selcantos", w0: w, antes: levDesSnap(), mexeu: false };
}
// ------------------------------------------------------------------ DENTE: parede curta que sai da linha e volta (08/12/2026, Eduardo: "o dente é pra dentro, e saiu como se fosse pra fora")
// A parede i é o fundo de um dente quando as duas laterais são perpendiculares a ela, em sentidos opostos, e antes e depois delas a linha segue no mesmo sentido. `n` = normal da parede; d1/d2 = fundo medido nas laterais.
function levSelDente(c, i, fechado) {
  const n = c.length; if (n < 6 || (!fechado && (i < 2 || i > n - 4))) return null;
  const v = (k) => { const a = c[(k + n) % n], b = c[(k + 1 + n) % n]; return [b[0] - a[0], b[1] - a[1]]; };
  const prod = (a, b) => (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  const m = v(i), e0 = v(i - 1), e1 = v(i + 1);
  if (Math.abs(prod(e0, m)) > 0.35 || Math.abs(prod(e1, m)) > 0.35 || prod(e0, e1) > -0.8 || prod(v(i - 2), m) < 0.8 || prod(v(i + 2), m) < 0.8) return null;
  const l = Math.hypot(...m) || 1, nor = [-m[1] / l, m[0] / l], ate = (a, b) => (c[a][0] - c[b][0]) * nor[0] + (c[a][1] - c[b][1]) * nor[1];
  const d1 = ate(i, (i - 1 + n) % n), d2 = ate((i + 1) % n, (i + 2) % n);
  return d1 * d2 > 0 ? { n: nor, d1, d2, d: (d1 + d2) / 2 } : null;
}
// para dentro = o dente tira área do ambiente; para fora = acrescenta. `d` com sinal na normal n.
function levSelDenteLado(c, i, dn, d) {
  const p = c[i], q = c[(i + 1) % c.length], meio = [(p[0] + q[0]) / 2 - dn.n[0] * d / 2, (p[1] + q[1]) / 2 - dn.n[1] * d / 2];
  return levDentro(meio, c) ? "para fora" : "para dentro";
}
function levSelInverterDente(i) {                                         // espelha o fundo do dente na linha da parede: nenhum comprimento muda, nenhuma medida se perde
  return levSelAplicar((a) => {
    const dn = levSelDente(a.cantos, i, a.fechado); if (!dn) return false;
    const j = (i + 1) % a.cantos.length, anda = (p, d) => levSelArred([p[0] - dn.n[0] * 2 * d, p[1] - dn.n[1] * 2 * d]);
    a.cantos[i] = anda(a.cantos[i], dn.d1); a.cantos[j] = anda(a.cantos[j], dn.d2);
  });
}
// a parede que o arrasto pega pelo corpo: longe das pontas (os cantos de um dente curto não podem roubar a parede, nem as laterais curtinhas)
function levSelCorpoEm(w, raio) {
  let m = -1, d0 = raio;
  ed.amb.cantos.forEach((_, i) => {
    const s = levDesParedeSeg(i); if (!s) return;
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l = Math.hypot(dx, dy); if (l * ed.esc < 24) return;
    const t = ((w[0] - s[0][0]) * dx + (w[1] - s[0][1]) * dy) / (l * l); if (t < 0.18 || t > 0.82) return;
    const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; m = i; }
  });
  return m;
}
const levSelArrastoParede = (i, w) => ({ tipo: "selparede", i, w0: w, antes: levDesSnap(), mexeu: false });
function levSelDeslocar(g, w) {                                          // enquanto arrasta: parte sempre do desenho de antes
  const a = ed.amb;
  if (!g.cantos) { const b = Object.assign(JSON.parse(g.antes), { anotacoes: a.anotacoes }); ed.amb = b; g.len = levSelComprimentos(); g.cantos = (b.fechado ? levDesPontosGeo() : b.cantos).map(levSelArred); g.medidas = b.paredes.map((p) => ({ medida: p.medida, angular: p.angular, angulo: p.angulo })); ed.base0 = b.fechado ? [0, 0] : ed.base0; ed.amb.paredes.forEach((p) => { p.medida = null; p.angular = null; }); }
  const b = ed.amb, n = g.cantos.length, d = [w[0] - g.w0[0], w[1] - g.w0[1]];
  let quais = ed.selCantos || [];
  if (g.tipo === "selparede") {
    const p = g.cantos[g.i], q = g.cantos[(g.i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, t = d[0] * nx + d[1] * ny;
    let anda = t; const dn = levSelDente(g.cantos, g.i, b.fechado);
    if (dn) {                                                            // dente: gruda onde estava e no espelho (mesmo fundo, do outro lado); nunca some na linha
      const ima = 12 / ed.esc;
      if (Math.abs(anda) < ima) anda = 0; else if (Math.abs(anda + 2 * dn.d) < ima) anda = -2 * dn.d;
      if (Math.abs(dn.d + anda) < 2) anda = (dn.d + anda < 0 ? -2 : 2) - dn.d;
      const fundo = dn.d + anda, m = [(p[0] + q[0]) / 2 + nx * anda, (p[1] + q[1]) / 2 + ny * anda];
      ed.cotasArr = [{ a: [m[0] - nx * fundo, m[1] - ny * fundo], b: m, txt: levFmt(Math.round(Math.abs(fundo) * 10) / 10) + " " + levSelDenteLado(g.cantos, g.i, dn, fundo) }];
    }
    d[0] = nx * anda; d[1] = ny * anda; quais = [g.i, (g.i + 1) % n];
    ed.selParede = g.i;
  }
  b.cantos = g.cantos.map((c, k) => (quais.includes(k) ? levSelArred([c[0] + d[0], c[1] + d[1]]) : c.slice()));
  levDesPintar();
}
function levSelSoltarArrasto(g) {
  const a = ed.amb; if (!g.cantos) return;
  const depois = levSelComprimentos(), antes = [...g.len.values()], contra = [];
  a.paredes.forEach((p, i) => { const m = g.medidas[i]; if (!m || !(m.medida || m.angular)) return; if (Math.abs((depois.get(p) || 0) - antes[i]) <= 1) Object.assign(p, m); else contra.push(m.medida ? levFmt(m.medida) + " cm" : "em ângulo"); });
  if (contra.length && !confirm(`Isso muda parede com medida digitada (${contra.join(", ")}).\n\nOK = manter a nova posição e apagar essa(s) medida(s).\nCancelar = voltar como estava.`)) {
    ed.amb = Object.assign(JSON.parse(g.antes), { anotacoes: a.anotacoes }); ed.base0 = levFolhaOrigem(ed.amb); levDesPintar(); return;
  }
  a.paredes.forEach((p, i) => { const m = g.medidas[i]; if (m && !p.medida && !p.angular) p.angulo = null; });
  levDesMudou(g.antes);
}
// arrastar o ambiente inteiro até encostar no vizinho, com linhas de alinhamento entre cantos
function levSelAmbMover(g, w, e) {
  if (!g.p0) g.p0 = [e.clientX, e.clientY];
  let dx = (e.clientX - g.p0[0]) / ed.esc, dy = (e.clientY - g.p0[1]) / ed.esc;
  ed.ox = g.c0[0]; ed.oy = g.c0[1]; levFolhaPos(g.pos0.x, g.pos0.y); levFolhaVizinhos();
  const meus = levDesPontosGeo(), outros = levFolhaCantos(), tol = 10 / ed.esc, guias = [];
  [0, 1].forEach((eixo) => {
    let melhor = null;
    meus.forEach((c) => outros.forEach((o) => { const falta = o[eixo] - (c[eixo] + (eixo ? dy : dx)); if (Math.abs(falta) < tol && (!melhor || Math.abs(falta) < Math.abs(melhor.falta))) melhor = { falta, c, o }; }));
    if (!melhor) return;
    if (eixo) dy += melhor.falta; else dx += melhor.falta;
    guias.push(melhor);
  });
  const g0 = levFolhaGiro(ed.orig), d = levFolhaGirar(g0, [dx, dy]);
  levFolhaPos(g.pos0.x + d[0], g.pos0.y + d[1]); levFolhaVizinhos();
  ed.ox = g.c0[0] + dx * ed.esc; ed.oy = g.c0[1] + dy * ed.esc;
  ed.guias = guias.map(({ c, o }) => ({ x0: c[0], y0: c[1], x1: o[0] - dx, y1: o[1] - dy }));
  levDesPintar();
}
function levSelSoltarAmb(g) { ed.guias = null; levDesGuardar(); levFolhaEncaixar(); levDesMudou(g.antes); }
function levSelSoltarCaixa(g) {
  const [x0, x1] = [Math.min(g.w0[0], g.w1[0]), Math.max(g.w0[0], g.w1[0])], [y0, y1] = [Math.min(g.w0[1], g.w1[1]), Math.max(g.w0[1], g.w1[1])];
  levSelLimpar(); ed.selCanto = -1;
  const dentro = levDesPontosGeo().map((p, k) => (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 ? k : -1)).filter((k) => k >= 0);
  if (dentro.length === 1) ed.selCanto = dentro[0]; else ed.selCantos = dentro;
  levDesPintar(); levDesPainelCanto();
}
// canto arrastado sozinho: guarda as medidas vizinhas; ao soltar, volta a que não mudou e pergunta pelas que mudaram
function levSelCantoInicio(g) {
  const a = ed.amb, n = a.cantos.length, len = levSelComprimentos();
  g.med = [g.k, (g.k + n - 1) % n].map((i) => a.paredes[i]).filter((p, j, l) => p && l.indexOf(p) === j && p.medida).map((p) => ({ i: a.paredes.indexOf(p), medida: p.medida, len: len.get(p) }));
  g.med.forEach((m) => { a.paredes[m.i].medida = null; });
}
function levSelCantoFim(g) {
  const a = ed.amb, len = levSelComprimentos(), contra = [];
  (g.med || []).forEach((m) => { const p = a.paredes[m.i]; if (m.len != null && Math.abs((len.get(p) || 0) - m.len) <= 1) p.medida = m.medida; else contra.push(m); });
  if (contra.length && !confirm(`Isso muda parede com medida digitada (${contra.map((m) => levSelNomeParede(m.i) + ": " + levFmt(m.medida) + " cm").join(", ")}).\n\nOK = manter a nova posição e apagar essa(s) medida(s).\nCancelar = voltar como estava.`)) {
    ed.amb = Object.assign(JSON.parse(g.antes), { anotacoes: a.anotacoes }); ed.base0 = levFolhaOrigem(ed.amb); levDesPintar(); levDesPainelCanto(); return;
  }
  levDesMudou(g.antes);
}

// ------------------------------------------------------------------ pintura e barra
function levSelPintar(ctx) {
  const g = ed.arrasto, pts = levDesPontosGeo();
  ctx.save(); ctx.setLineDash([]);
  if (ed.tool === "mover" && !ed.croqui) {
    if (ed.selParede >= 0) { const s = levDesParedeSeg(ed.selParede); if (s) { ctx.strokeStyle = "rgba(226,87,43,.85)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(...levDesTela(...s[0])); ctx.lineTo(...levDesTela(...s[1])); ctx.stroke(); } }
    pts.forEach((p, k) => { const sel = (ed.selCantos || []).includes(k) || ed.selCanto === k; const [x, y] = levDesTela(...p); ctx.beginPath(); ctx.arc(x, y, sel ? 9 : 6, 0, 7); ctx.fillStyle = sel ? "#E2572B" : "#fff"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#333"; ctx.stroke(); });
  }
  if (g && g.tipo === "caixa" && g.mexeu) { const [x0, y0] = levDesTela(...g.w0), [x1, y1] = levDesTela(...g.w1); ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = "#2f6f9f"; ctx.fillStyle = "rgba(47,111,159,.08)"; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); }
  ctx.restore();
}
function levSelPainel(el) {                                              // parede ou vários cantos selecionados (um canto só usa a barra do canto)
  const a = ed.amb, i = ed.selParede, varios = ed.selCantos || [];
  if (ed.tool !== "mover" || ed.croqui || !a || (!(i >= 0 && i < a.paredes.length && levDesParedeSeg(i)) && varios.length < 2)) return false;
  const b = (acao, rot) => `<button class="btn o peq" data-levd="${acao}">${rot}</button>`;
  el.style.display = "flex";
  const pts = i >= 0 ? levDesPontosGeo() : null, dn = pts ? levSelDente(pts, i, a.fechado) : null;
  el.innerHTML = i >= 0
    ? `<b>Parede ${levSelNomeParede(i)}</b>${dn ? b("sel-dente", "Dente " + (levSelDenteLado(pts, i, dn, dn.d) === "para fora" ? "para dentro" : "para fora")) : ""}${b("sel-h", "Horizontal")}${b("sel-v", "Vertical")}${b("sel-div", "Dividir")}${b("sel-ficha", "Ficha")}${b("sel-apagar", "Apagar")}${b("sel-fim", "✕")}<span class="mini" style="flex-basis:100%">Arraste a parede (ou o nome dela) para deslocar.</span>`
    : `<b>${varios.length} cantos</b>${varios.length === 2 ? b("sel-juntar", "Juntar") : ""}${b("sel-fim", "✕")}<span class="mini" style="flex-basis:100%">Arraste um deles para mover todos.</span>`;
  return true;
}
function levSelAcao(acao) {
  const i = ed.selParede, varios = ed.selCantos || [];
  if (acao === "sel-h" || acao === "sel-v") levSelHorizontal(i, acao === "sel-v");
  else if (acao === "sel-div") levSelDividir(i);
  else if (acao === "sel-dente") levSelInverterDente(i);
  else if (acao === "sel-ficha") levDesCota(i);
  else if (acao === "sel-apagar") { levSelLimpar(); levDesApagarParede(i); }
  else if (acao === "sel-juntar" && varios.length === 2) levSelJuntar(varios[0], varios[1]);
  else if (acao === "sel-soltar" && ed.selCanto >= 0) levSelSoltar(ed.selCanto);
  else if (acao === "sel-fim") { levSelLimpar(); ed.selCanto = -1; }
  levDesPintar(); levDesPainelCanto();
}
