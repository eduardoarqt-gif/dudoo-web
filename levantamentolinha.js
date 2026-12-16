/* Dudoo Web — LEVANTAMENTO: TODA linha feita com a caneta usa o mesmo traço das paredes (07/12/2026, Eduardo: "a linha elástica entorta quando viro a caneta").
   Durante o traço só a tinta (levDesTracoAndar, a mesma das paredes); ao levantar, o traço inteiro é lido por levTracoParedes e cada ferramenta só diz o que fazer com os vértices.
   Virou a caneta = quina. Um desfazer por traço. O que não puder virar desenho fica riscado na tela com o motivo (nunca some calado). */
"use strict";

const levLinhaTela = (c) => { const r = document.getElementById("levd-cv").getBoundingClientRect(), [x, y] = levDesTela(c[0], c[1]); return [x + r.left, y + r.top]; };

// arrasto de uma ferramenta de linha ("divisoria" | "proj" | "viga" | "zona"), criado no toque da ponta
function levLinhaNovo(linha, w, e, extra) { return Object.assign({ tipo: "linha", linha, w0: w, antes: levDesSnap(), mexeu: false, res: null, am: [], rastro: [[e.clientX, e.clientY]] }, extra || {}); }

// Lê o traço (px de tela) e devolve os vértices em cm. op = { ancora, alvo } em cm. null = curto demais; { inventada } = não deu para ler sem inventar linha.
function levLinhaLer(rastro, op) {
  const o = op || {}, a = ed.amb;
  const cantos = a.cantos.concat(levFolhaCantos(), (a.divisorias || []).flatMap((d) => levDivSeg(d) || [])).map(levLinhaTela);
  const t = levTracoParedes(rastro, { esc: ed.esc, livre: ed.livre, ancora: o.ancora ? levLinhaTela(o.ancora) : null, alvo: o.alvo ? levLinhaTela(o.alvo) : null, cantos });
  if (!t) return null;
  const v = t.v.map((p) => levDesMundo(p[0], p[1]).map(Math.round)), voltou = t.fecha && !o.alvo, ate = v.length - 1;
  if (o.ancora) v[0] = o.ancora.slice();
  if (t.fecha && o.alvo) v[ate] = o.alvo.slice();
  if (!ed.livre) t.ang.forEach((g, k) => { if (Math.round(g) % 90 || k + 1 >= v.length || (t.fecha && o.alvo && k === t.ang.length - 1)) return; const e = Math.round(g) % 180 === 0 ? 1 : 0; v[k + 1][e] = v[k][e]; });      // arredondar não entorta
  if (voltou && !ed.livre && !(Math.round(t.ang[t.ang.length - 1]) % 90)) { const e = Math.round(t.ang[t.ang.length - 1]) % 180 === 0 ? 1 : 0; v[0][e] = v[ate][e]; }
  const linhas = v.slice(1).map((q, k) => [v[k], q]).concat(voltou ? [[v[ate], v[0]]] : []);
  if (levTracoConfere(linhas.map((s) => s.map(levLinhaTela)), rastro).inventada) return { inventada: true };
  return { v, fecha: t.fecha, voltou };
}

function levLinhaSoltar(g, e) {
  const rastro = g.rastro.concat([[e.clientX, e.clientY]]);
  ({ divisoria: levLinhaDivisoria, proj: levLinhaProjecao, viga: levLinhaViga, zona: levLinhaZona })[g.linha](g, rastro);
  ed.guias = null; ed.cotasArr = null;
}
function levLinhaRecusar(texto) { levDesTracoRecusado(texto || "Não deu para ler esse traço sem inventar linha: nada foi criado. Risque de novo, mais reto (linha inclinada: Ângulo livre)."); }

// ------------------------------------------------------------------ DIVISÓRIA: cada trecho reto do traço vira uma divisória; os trechos se ligam nas quinas
const levLinhaDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// onde o ponto w pode se prender: ponta de divisória, canto, parede ou o MEIO de outra divisória (encontro em T)
function levLinhaAncora(w, raio) {
  const a = ed.amb;
  for (const d of (a.divisorias || [])) for (const an of [d.a, d.b]) { const pt = levDivPonto(an); if (pt && levLinhaDist(pt, w) < raio) return { anc: levClone(an), pt, ponta: true }; }
  const par = levDesAncoraPerto(w, raio);
  if (par) return Object.assign(par, { ponta: par.anc.p == null || par.anc.t === 0 || par.anc.t === 1 });
  let melhor = null, d0 = raio;
  (a.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (!s) return; const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], t = Math.max(0, Math.min(1, ((w[0] - s[0][0]) * dx + (w[1] - s[0][1]) * dy) / (dx * dx + dy * dy || 1))), pt = [s[0][0] + dx * t, s[0][1] + dy * t], dist = levLinhaDist(pt, w); if (dist < d0) { d0 = dist; melhor = pt.map((v) => Math.round(v * 10) / 10); } });
  return melhor ? { anc: { x: melhor[0], y: melhor[1] }, pt: melhor, ponta: false } : null;
}
// primeira parede ou divisória que o raio encontra a partir de `ini` (o que está em cima do próprio ponto não conta)
function levLinhaRaio(ini, dir) {
  const a = ed.amb; let melhor = null;
  const testar = (s, anc) => {
    const ex = s[1][0] - s[0][0], ey = s[1][1] - s[0][1], den = dir[0] * ey - dir[1] * ex; if (Math.abs(den) < 1e-9) return;
    const qx = s[0][0] - ini[0], qy = s[0][1] - ini[1], dist = (qx * ey - qy * ex) / den, u = (qx * dir[1] - qy * dir[0]) / den;
    if (dist > 2 && u >= -1e-6 && u <= 1 + 1e-6 && (!melhor || dist < melhor.s)) { const pt = [ini[0] + dir[0] * dist, ini[1] + dir[1] * dist]; melhor = { s: dist, pt, anc: anc(Math.max(0, Math.min(1, u)), pt) }; }
  };
  for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (s) testar(s, (u) => ({ p: i, t: Math.round(u * 10000) / 10000 })); }
  (a.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (s) testar(s, (_u, pt) => ({ x: Math.round(pt[0] * 10) / 10, y: Math.round(pt[1] * 10) / 10 })); });
  return melhor;
}
const levLinhaDir = (de, para) => { const l = levLinhaDist(de, para) || 1; return [(para[0] - de[0]) / l, (para[1] - de[1]) / l]; };
function levLinhaDivisoria(g, rastro) {
  if (ed.amb.fechado && levAnexoTentar(g, rastro)) return;                // saiu por fora: é um ambiente anexo
  const a = ed.amb, raio = 20 / ed.esc, folga = raio * 1.5, pts = levDesPontosGeo(), wf = levDesMundo(...rastro[rastro.length - 1]);
  const ini = levLinhaAncora(g.w0, raio);
  let fim = levLinhaAncora(wf, raio); if (fim && ini && levLinhaDist(fim.pt, ini.pt) <= raio) fim = null;
  const r = levLinhaLer(rastro, { ancora: ini ? ini.pt : null, alvo: fim && fim.ponta ? fim.pt : null });
  if (!r) return levLinhaRecusar("Traço curto demais para virar divisória: nada foi criado.");
  if (r.inventada) return levLinhaRecusar();
  const v = r.v.slice(); if (r.voltou) v.push(v[0].slice());
  const ancs = v.map(() => null); let cortou = false;
  if (ini) ancs[0] = ini.anc;
  else if (!r.voltou) { const h = levLinhaRaio(v[1], levLinhaDir(v[1], v[0])); if (h && Math.abs(h.s - levLinhaDist(v[0], v[1])) <= folga) { v[0] = h.pt; ancs[0] = h.anc; } }      // quase encostou: encosta
  for (let k = 1; k < v.length; k++) {                                  // fechado, o traço que sai do ambiente para na parede
    const ultimo = k === v.length - 1;
    if (ultimo && fim && fim.ponta && r.fecha) { v[k] = fim.pt; ancs[k] = fim.anc; break; }
    const comp = levLinhaDist(v[k - 1], v[k]), h = comp > 1 ? levLinhaRaio(v[k - 1], levLinhaDir(v[k - 1], v[k])) : null;
    if (h && ((ultimo && Math.abs(h.s - comp) <= folga) || (a.fechado && comp > h.s + 1 && !levDentro(v[k], pts)))) {
      cortou = !ultimo; v[k] = h.pt; ancs[k] = h.anc; v.length = k + 1; ancs.length = k + 1; break;
    }
    if (ultimo && fim && ed.livre) { v[k] = fim.pt; ancs[k] = fim.anc; }
  }
  for (let k = v.length - 2; k > 0; k--) if (levLinhaDist(v[k], v[k + 1]) < 10) { v.splice(k, 1); ancs.splice(k, 1); }      // trecho de menos de 10 cm não é parede
  const anc = (k) => ancs[k] || { x: Math.round(v[k][0] * 10) / 10, y: Math.round(v[k][1] * 10) / 10 };
  const novas = [];
  for (let k = 1; k < v.length; k++) {
    if (levLinhaDist(v[k - 1], v[k]) < 10) continue;
    const meio = [(v[k - 1][0] + v[k][0]) / 2, (v[k - 1][1] + v[k][1]) / 2];
    if (a.fechado && !levDentro(meio, pts)) { cortou = true; continue; }      // trecho fora do ambiente (ou em cima da própria parede)
    novas.push({ id: "d" + levId(), a: anc(k - 1), b: anc(k), medida: null, espessura: null });
  }
  if (!novas.length) return levLinhaRecusar("Esse traço ficou em cima da parede: nada foi criado. Para divisória, risque por dentro; para um anexo, risque por fora, saindo de uma parede e voltando nela.");
  a.divisorias = (a.divisorias || []).concat(novas);
  if (cortou) avisar("Parte do traço saiu do ambiente e não virou divisória.");
  levDesTintaApagar();
  levDesMudou(g.antes);
}

// ------------------------------------------------------------------ PROJEÇÃO: "Linha única" = uma reta do começo ao fim; "Contínua" = L, quadrado... num traço só, e fecha a figura
function levLinhaProjecao(g, rastro) {
  const a = ed.amb, wf = levDesMundo(...rastro[rastro.length - 1]);
  let linhas, cadeia = null;
  if (ed.projModo !== "continua") {
    let q = [wf[0], wf[1]]; const ini = [Math.round(g.w0[0]), Math.round(g.w0[1])], dx = q[0] - ini[0], dy = q[1] - ini[1];
    if (!ed.livre && (dx || dy)) { const ang = Math.atan2(dy, dx) * 180 / Math.PI, alvo = Math.round(ang / 45) * 45; if (Math.abs(ang - alvo) <= LEV_ENCAIXE_GRAUS) { const rd = alvo * Math.PI / 180, c = Math.cos(rd), sn = Math.sin(rd), pr = dx * c + dy * sn; q = [ini[0] + pr * c, ini[1] + pr * sn]; } }
    linhas = [[ini, q.map(Math.round)]];
  } else {
    const c = g.encadeada ? ed.projCadeia : null;
    const r = levLinhaLer(rastro, { ancora: c ? c.fim : null, alvo: c && c.n >= 2 ? c.ini : null });
    if (!r) { levDesTintaApagar(); levDesPintar(); return; }
    if (r.inventada) return levLinhaRecusar();
    linhas = r.v.slice(1).map((q, k) => [r.v[k], q]).concat(r.voltou ? [[r.v[r.v.length - 1], r.v[0]]] : []);
    if (!r.fecha) cadeia = { ini: c ? c.ini : r.v[0], fim: r.v[r.v.length - 1], n: (c ? c.n : 0) + linhas.length };
  }
  linhas = linhas.filter(([p, q]) => levLinhaDist(p, q) >= 10);
  if (!linhas.length) { levDesTintaApagar(); levDesPintar(); return; }
  a.projecoes = a.projecoes || [];
  linhas.forEach(([p, q]) => a.projecoes.push({ id: "j" + levId(), a: { x: p[0], y: p[1] }, b: { x: q[0], y: q[1] }, rotulo: "" }));
  ed.selProj = a.projecoes[a.projecoes.length - 1].id; ed.projCadeia = cadeia;
  levDesTintaApagar(); levDesMudou(g.antes); levDesFerramentas();
}

// ------------------------------------------------------------------ VIGA: cada trecho vira uma viga (estimativa até conferir), presa às faces e pilares como antes
function levLinhaViga(g, rastro) {
  const pilarFim = levEstPilarEm(levDesMundo(...rastro[rastro.length - 1]));
  const r = levLinhaLer(rastro, { ancora: g.p0, alvo: pilarFim ? [pilarFim.x, pilarFim.y] : null });
  if (!r) return levLinhaRecusar("Traço curto demais para virar viga: nada foi criado.");
  if (r.inventada) return levLinhaRecusar();
  const v = r.v.concat(r.voltou ? [r.v[0]] : []), pecas = [];
  let ini = g.p0;
  for (let k = 1; k < v.length; k++) {
    const fim = levEstFimViga({}, ini, v[k]).fim, o = levEstPrevia({ est: "viga", p0: ini }, v[k]);
    if (o) pecas.push(Object.assign({ id: "ob" + levId(), nome: "" }, levObjPadrao("viga"), o, { confirmado: false }));
    ini = fim;
  }
  ed.guias = null; ed.cotasArr = null;
  if (!pecas.length) return levLinhaRecusar("Traço curto demais para virar viga: nada foi criado.");
  ed.amb.estrutura = (ed.amb.estrutura || []).concat(pecas);
  levDesTintaApagar(); levDesMudou(g.antes);
  if (pecas.length === 1) levObjEditar(pecas[0].id, null, "estrutura"); else avisar(`${pecas.length} vigas criadas: toque em cada uma para conferir a medida.`);
}

// ------------------------------------------------------------------ ZONA PD: contorno num traço só (ou aos pedaços, junto dos toques)
function levLinhaZona(g, rastro) {
  const n = ed.zonaPts.length, ultimo = n ? ed.zonaPts[n - 1] : null;
  const segue = !!ultimo && levLinhaDist(ultimo, g.w0) < 36 / ed.esc;
  const r = levLinhaLer(rastro, { ancora: segue ? ultimo : null, alvo: segue && n >= 2 ? ed.zonaPts[0] : null });
  if (!r) { levDesTintaApagar(); levDesPintar(); return; }
  if (r.inventada) return levLinhaRecusar();
  const v = r.v.slice(segue ? 1 : 0); if (r.fecha && segue && n >= 2) v.pop();
  ed.zonaPts = ed.zonaPts.concat(v);
  levDesTintaApagar();
  if (r.fecha && ed.zonaPts.length >= 3) { levZonaConcluir(g.antes); return; }
  levDesFerramentas(); levDesPintar();
}
function levZonaConcluir(antes) {                                        // fecha a zona com os pontos marcados (toques, traço ou o botão Fechar zona)
  const a = ed.amb, z = { id: "z" + levId(), rotulo: "", altura: null, poligono: ed.zonaPts.slice() };
  a.zonas_pd = a.zonas_pd || []; a.zonas_pd.push(z); ed.zonaPts = []; ed.tool = "canto"; levDesMudou(antes);
  levForm("Nova zona de pé-direito", [{ k: "r", rot: "Rótulo (forro rebaixado, pé-direito duplo, sob viga...)", v: "" }, { k: "h", rot: "Pé-direito desta zona (cm; vazio = medir depois)", roda: { min: 200, max: 500, passo: 1, passos: [1, 5], padrao: 270, recolhida: true } }], "Salvar", (r) => { z.rotulo = r.r; z.altura = r.h; levDesGuardar(); levDesPintar(); levDesPainel(); });
}
