/* Cômodos dentro de um ambiente (05/12/2026, pedido do Eduardo: quarto + banheiro, lavabo + área de serviço... no MESMO desenho).
   As divisórias que vão de parede a parede (ou terminam em outra divisória) dividem o contorno fechado em cômodos; cada cômodo ganha nome e área exata, calculada pela geometria.
   Modelo: a.comodos = [{ id, x, y, nome }]: (x, y) é o ponto tocado, dentro do cômodo (é onde o rótulo aparece). A área nunca é guardada: sai sempre das divisórias atuais.
   Módulo à parte do editor (levantamentodesenho.js) de propósito: o editor já é grande. Usa de lá só ed, levDesPontosGeo, levDivSeg, levDesTela, levDesMundo, levDesPintar. */

const LEV_COM_TOL = 1.5;                                                  // cm: ponta da divisória "na" borda do cômodo

function levComArea(poly) { let s = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; }
function levComDentro(poly, w) {                                          // ponto dentro do polígono (raio horizontal)
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > w[1]) !== (b[1] > w[1]) && w[0] < (b[0] - a[0]) * (w[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
  }
  return dentro;
}
function levComTBorda(poly, p) {                                          // { i, d } = aresta mais próxima de p, ou null se p não está na borda
  let melhor = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)), d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d <= LEV_COM_TOL && (!melhor || d < melhor.d)) melhor = { i, d };
  }
  return melhor;
}
function levComCortar(poly, caminho) {                                    // corta o polígono pelo caminho (reta, L ou U) com as pontas na borda; devolve [p1, p2] ou null
  const A = caminho[0], B = caminho[caminho.length - 1], quinas = caminho.slice(1, -1);
  const ea = levComTBorda(poly, A), eb = levComTBorda(poly, B); if (!ea || !eb) return null;
  const mid = [(A[0] + caminho[1][0]) / 2, (A[1] + caminho[1][1]) / 2]; if (!levComDentro(poly, mid)) return null;
  const P = []; let ia = -1, ib = -1;
  for (let i = 0; i < poly.length; i++) {
    const v = poly[i]; P.push(v);
    if (Math.hypot(v[0] - A[0], v[1] - A[1]) <= LEV_COM_TOL) ia = P.length - 1;
    if (Math.hypot(v[0] - B[0], v[1] - B[1]) <= LEV_COM_TOL) ib = P.length - 1;
    const ins = [];
    if (ea.i === i && Math.hypot(v[0] - A[0], v[1] - A[1]) > LEV_COM_TOL && Math.hypot(poly[(i + 1) % poly.length][0] - A[0], poly[(i + 1) % poly.length][1] - A[1]) > LEV_COM_TOL) ins.push({ k: "a", p: A });
    if (eb.i === i && Math.hypot(v[0] - B[0], v[1] - B[1]) > LEV_COM_TOL && Math.hypot(poly[(i + 1) % poly.length][0] - B[0], poly[(i + 1) % poly.length][1] - B[1]) > LEV_COM_TOL) ins.push({ k: "b", p: B });
    ins.sort((u, w) => Math.hypot(u.p[0] - v[0], u.p[1] - v[1]) - Math.hypot(w.p[0] - v[0], w.p[1] - v[1]));
    ins.forEach((x) => { P.push(x.p); if (x.k === "a") ia = P.length - 1; else ib = P.length - 1; });
  }
  if (ia < 0 || ib < 0 || ia === ib) return null;
  const n = P.length, ciclo = (de, ate) => { const r = []; for (let k = de; ; k = (k + 1) % n) { r.push(P[k]); if (k === ate) break; } return r; };
  const p1 = ciclo(ia, ib).concat(quinas.slice().reverse()), p2 = ciclo(ib, ia).concat(quinas);
  return p1.length >= 3 && p2.length >= 3 ? [p1, p2] : null;
}
// Caminho de divisórias que atravessa a face: sai da borda, passa por quinas soltas dentro dela e volta à borda (divisória em L ou U, 07/12/2026)
function levComCaminho(poly, segs) {
  const perto = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= LEV_COM_TOL, sentidos = (s) => [[s[0], s[1]], [s[1], s[0]]];
  const busca = (pts, usados) => {
    const fim = pts[pts.length - 1];
    if (levComTBorda(poly, fim)) { const r = levComCortar(poly, pts); return r ? { partes: r, usados } : null; }
    if (!levComDentro(poly, fim)) return null;
    for (let j = 0; j < segs.length; j++) {
      if (usados.includes(j)) continue;
      for (const [p, q] of sentidos(segs[j])) { if (!perto(p, fim) || pts.some((x) => perto(x, q))) continue; const r = busca(pts.concat([q]), usados.concat(j)); if (r) return r; }
    }
    return null;
  };
  for (let k = 0; k < segs.length; k++) for (const [p, q] of sentidos(segs[k])) { if (!levComTBorda(poly, p)) continue; const r = busca([p, q], [k]); if (r) return r; }
  return null;
}
function levComodosFaces() {                                              // polígonos (cm) em que as divisórias dividem o contorno fechado
  const a = ed.amb; if (!a.fechado) return [];
  const base = levDesPontosGeo(); if (!base || base.length < 3) return [];
  let faces = [base.map((p) => [p[0], p[1]])], pend = (a.divisorias || []).map(levDivSeg).filter(Boolean), mudou = true;
  while (mudou && pend.length) {
    mudou = false;
    for (let f = 0; f < faces.length; f++) {
      const r = levComCaminho(faces[f], pend);
      if (r) { faces.splice(f, 1, ...r.partes); pend = pend.filter((_, k) => !r.usados.includes(k)); mudou = true; break; }
    }
  }
  return faces.filter((p) => levComArea(p) > 100);
}
function levComodoDe(face, a) { return (a.comodos || []).find((c) => levComDentro(face, [c.x, c.y])); }
const levComM2 = (poly) => (levComArea(poly) / 10000).toFixed(2).replace(".", ",");

const LEV_COM_CORES = ["rgba(79,140,196,.13)", "rgba(196,150,79,.15)", "rgba(110,170,110,.14)", "rgba(180,100,140,.13)", "rgba(120,120,190,.14)"];
function levComodosPintar(ctx) {
  const a = ed.amb, ativo = ed.tool === "comodo"; if (!a.fechado || !(a.divisorias || []).length && !(a.comodos || []).length && !ativo) return;
  const faces = levComodosFaces(); if (!faces.length) return;
  ctx.save(); ctx.textAlign = "center";
  faces.forEach((f, k) => {
    const c = levComodoDe(f, a); if (!c && !ativo) return;
    ctx.beginPath(); f.forEach((p, i) => { const [x, y] = levDesTela(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath();
    ctx.fillStyle = c ? LEV_COM_CORES[k % LEV_COM_CORES.length] : "rgba(0,0,0,.04)"; ctx.fill();
    const [tx, ty] = c ? levDesTela(c.x, c.y) : levDesTela(...f.reduce((s, p) => [s[0] + p[0] / f.length, s[1] + p[1] / f.length], [0, 0]));
    ctx.fillStyle = c ? "#1B1B1B" : "#8a867c";
    if (c && c.nome) { ctx.font = "600 14px Jost, sans-serif"; ctx.fillText(c.nome, tx, ty - 2); }
    ctx.font = "12px Jost, sans-serif"; ctx.fillText(`A=${levComM2(f)} m²`, tx, ty + (c && c.nome ? 14 : 4));
  });
  ctx.restore();
}
function levComPavimento() { const id = ed.orig && ed.orig.id; return (lev.doc.pavimentos || []).find((p) => p.ambientes.some((x) => x.id === id)) || null; }
function levComodoToque(w) {                                              // ferramenta Cômodo: toque dentro de um cômodo = escolher o ambiente do projeto (ou nome novo)
  const a = ed.amb;
  if (!a.fechado) { avisar("Feche o contorno antes: os cômodos nascem das divisórias dentro dele."); return; }
  const f = levComodosFaces().find((p) => levComDentro(p, w));
  if (!f) { avisar("Toque dentro de um cômodo."); return; }
  const ex = levComodoDe(f, a), m2 = levComM2(f), pav = levComPavimento();
  const outros = pav ? pav.ambientes.filter((x) => x.id !== ed.orig.id && !x.conjunto) : [];
  const usados = new Set((a.comodos || []).filter((c) => c.amb && (!ex || c.id !== ex.id)).map((c) => c.amb));
  const op = [["", "Nome novo (digitar abaixo)"], ...outros.filter((x) => !usados.has(x.id)).map((x) => [x.id, x.nome + (levSemDesenho(x) ? " · sem desenho ainda" : " · já desenhado")])];
  levForm("Cômodo", [
    { k: "amb", rot: `Ambiente do projeto · área ${m2} m²`, v: ex && ex.amb ? ex.amb : "", op },
    { k: "n", rot: "Ou nome novo (ex.: Lavabo, Quarto, Banho)", v: ex && !ex.amb ? ex.nome || "" : "" },
    ...(ex ? [{ html: levBotaoExcluir("Tirar o nome deste cômodo") }] : []),
  ], "Salvar", (r) => {
    const antes = levDesSnap(), alvo = outros.find((x) => x.id === r.amb), nome = alvo ? alvo.nome : (r.n || "").trim(); a.comodos = a.comodos || [];
    if (!nome) { if (ex) a.comodos = a.comodos.filter((q) => q.id !== ex.id); }
    else if (ex) { ex.nome = nome; if (alvo) ex.amb = alvo.id; else delete ex.amb; }
    else a.comodos.push({ id: "c" + levId(), x: Math.round(w[0]), y: Math.round(w[1]), nome, ...(alvo ? { amb: alvo.id } : {}) });
    levDesMudou(antes);
  });
  if (ex) levLigarExcluir("Tirar o nome deste cômodo?", () => levExcluirItem(ed.amb, "comodos", ex.id));
}

// ------------------------------------------------------------------ SEPARAR OS CÔMODOS EM AMBIENTES (05/12/2026)
// Cada cômodo vira um ambiente do pavimento (o escolhido na lista, que estava "sem desenho ainda", ou um novo): contorno = o polígono do cômodo, medidas das paredes tiradas da geometria, no lugar certo da planta do pavimento
// (pos = pos do conjunto + canto inicial do cômodo), com as portas e janelas que estão nas paredes dele (inclusive as das divisórias, que valem para os DOIS lados). O desenho conjunto fica guardado, escondido
// (`conjunto: true`): sem paredes em dobro no pavimento, no DXF e nas pendências. "Voltar ao conjunto" desfaz.
function levComLimpar(poly) {                                             // tira vértices colineares (a divisória encostando numa parede deixa um vértice no meio da reta)
  const r = poly.map((p) => [p[0], p[1]]); let mudou = true;
  while (mudou && r.length > 3) {
    mudou = false;
    for (let i = 0; i < r.length; i++) {
      const p = r[(i + r.length - 1) % r.length], q = r[i], n = r[(i + 1) % r.length], cr = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]), d = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
      if (Math.abs(cr) / d < 0.6) { r.splice(i, 1); mudou = true; break; }
    }
  }
  return r;
}
function levComFontes() {                                                 // paredes do contorno e divisórias, com as portas/janelas de cada uma
  const a = ed.amb, fontes = [];
  for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (s) fontes.push({ s, vaos: a.vaos.filter((v) => v.parede === i), contorno: true }); }
  (a.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (s) fontes.push({ s, vaos: d.vaos || [], contorno: false }); });
  return fontes;
}
function levComVaosDaAresta(face, j, fontes) {                            // portas/janelas das paredes de origem que caem na aresta j do polígono, já na referência da nova parede
  const p = face[j], q = face[(j + 1) % face.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), saida = [];
  if (len < 1) return saida;
  const ex = (q[0] - p[0]) / len, ey = (q[1] - p[1]) / len;
  fontes.forEach((f) => {
    const Ls = Math.hypot(f.s[1][0] - f.s[0][0], f.s[1][1] - f.s[0][1]); if (Ls < 1) return;
    const ux = (f.s[1][0] - f.s[0][0]) / Ls, uy = (f.s[1][1] - f.s[0][1]) / Ls, dist = (pt) => Math.abs((pt[0] - f.s[0][0]) * -uy + (pt[1] - f.s[0][1]) * ux);
    if (dist(p) > 2 || dist(q) > 2) return;
    const tp = (p[0] - f.s[0][0]) * ux + (p[1] - f.s[0][1]) * uy, tq = (q[0] - f.s[0][0]) * ux + (q[1] - f.s[0][1]) * uy, igual = tq > tp, t0 = Math.min(tp, tq), t1 = Math.max(tp, tq);
    if (t0 < -2 || t1 > Ls + 2) return;
    f.vaos.forEach((v) => {
      const [ini, fim] = levIntervalo(v, Ls); if (fim <= t0 + 0.5 || ini >= t1 - 0.5) return;
      if (ini < t0 - 1 || fim > t1 + 1) return;
      const lado = v.abertura === "fora" ? 1 : -1, sv = [-uy * lado, ux * lado], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const paraDentro = f.contorno ? v.abertura === "dentro" : levComDentro(face, [mid[0] + sv[0] * 5, mid[1] + sv[1] * 5]);
      const novo = levClone(v); novo.id = "v" + levId(); novo.parede = j; novo.centralizado = false; novo.ref = "inicio";
      novo.distancia = Math.round((igual ? ini - t0 : t1 - fim) * 10) / 10; novo.dobradica = igual ? v.dobradica : (v.dobradica === "inicio" ? "fim" : "inicio"); novo.abertura = paraDentro ? "dentro" : "fora";
      saida.push(novo);
    });
  });
  void ex; void ey;
  return saida;
}
// Pontos de elétrica/hidráulica da vista da parede (paredes[i].pontos, x = distância ao longo da parede) que caem na aresta j do polígono, já na referência da nova parede.
function levComPontosDaAresta(face, j) {
  const a = ed.amb, p = face[j], q = face[(j + 1) % face.length], saida = [];
  for (let i = 0; i < a.cantos.length; i++) {
    const s = levDesParedeSeg(i), pts = a.paredes[i] && a.paredes[i].pontos; if (!s || !pts || !pts.length) continue;
    const Ls = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]); if (Ls < 1) continue;
    const ux = (s[1][0] - s[0][0]) / Ls, uy = (s[1][1] - s[0][1]) / Ls, dist = (pt) => Math.abs((pt[0] - s[0][0]) * -uy + (pt[1] - s[0][1]) * ux);
    if (dist(p) > 2 || dist(q) > 2) continue;
    const tp = (p[0] - s[0][0]) * ux + (p[1] - s[0][1]) * uy, tq = (q[0] - s[0][0]) * ux + (q[1] - s[0][1]) * uy, igual = tq > tp, t0 = Math.min(tp, tq), t1 = Math.max(tp, tq);
    if (t0 < -2 || t1 > Ls + 2) continue;
    pts.forEach((pt) => { if (pt.x == null || pt.x < t0 - 0.5 || pt.x > t1 + 0.5) return; const n = levClone(pt); n.id = "t" + levId(); n.x = Math.round((igual ? pt.x - t0 : t1 - pt.x) * 10) / 10; saida.push(n); });
  }
  return saida;
}
// Itens soltos no desenho (escadas, detalhes soltos, níveis, objetos, projeções inteiras dentro) que caem dentro do cômodo: vão para o ambiente novo, no sistema dele (origem = 1º canto).
function levComItensSoltos(face, p0, filho) {
  const a = ed.amb, dentro = (x, y) => levComDentro(face, [x, y]), mv = (o) => { const n = levClone(o); n.id = (o.id || "x").replace(/\d+$/, "") + levId(); return n; };
  const rel = (x, y) => [Math.round((x - p0[0]) * 10) / 10, Math.round((y - p0[1]) * 10) / 10];
  const esc = (a.escadas || []).filter((e) => e.pos && dentro(e.pos.x, e.pos.y)).map((e) => { const n = mv(e), r = rel(e.pos.x, e.pos.y); n.pos = Object.assign({}, e.pos, { x: r[0], y: r[1] }); return n; });
  const pinos = (a.pinos || []).filter((q) => q.parede == null && dentro(q.x, q.y)).map((q) => { const n = mv(q), r = rel(q.x, q.y); n.x = r[0]; n.y = r[1]; return n; });
  const niveis = (a.niveis || []).filter((q) => dentro(q.x, q.y)).map((q) => { const n = mv(q), r = rel(q.x, q.y); n.x = r[0]; n.y = r[1]; return n; });
  const objetos = (a.objetos || []).filter((q) => dentro(q.x, q.y)).map((q) => { const n = mv(q), r = rel(q.x, q.y); n.x = r[0]; n.y = r[1]; return n; });
  const estrutura = (a.estrutura || []).filter((q) => dentro(q.x, q.y)).map((q) => { const n = mv(q), r = rel(q.x, q.y); n.x = r[0]; n.y = r[1]; return n; });
  if (esc.length) filho.escadas = esc; if (pinos.length) filho.pinos = (filho.pinos || []).concat(pinos); if (niveis.length) filho.niveis = niveis; if (objetos.length) filho.objetos = objetos; if (estrutura.length) filho.estrutura = estrutura;
}
// Só é MEDIDA a aresta que é uma parede medida inteira; pedaço cortado por divisória sai "?" (o eixo da divisória não é o que a trena pega).
function levComMedidaDaAresta(p, q) {
  const a = ed.amb, perto = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]) <= 1;
  for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i), m = (a.paredes[i] || {}).medida; if (s && m && ((perto(s[0], p) && perto(s[1], q)) || (perto(s[0], q) && perto(s[1], p)))) return m; }
  return null;
}
function levComodosSeparar() {
  const a = ed.amb, pav = levComPavimento();
  if (!a.fechado) { avisar("Feche o contorno e trace as divisórias antes."); return; }
  if (a.conjunto) { avisar("Este desenho já foi separado em ambientes."); return; }
  if (a.pos && a.pos.giro) { avisar("Gire o ambiente para 0° na planta do pavimento antes de separar (o giro mudaria a posição dos cômodos)."); return; }
  const faces = levComodosFaces(); if (faces.length < 2) { avisar("Trace ao menos uma divisória de parede a parede: com um cômodo só não há o que separar."); return; }
  if (!pav) { avisar("Não achei o pavimento deste ambiente."); return; }
  const fontes = levComFontes(), alvos = [], substituir = [];
  faces.forEach((f, k) => {
    const c = levComodoDe(f, a), nome = (c && c.nome) || `${a.nome} ${k + 1}`;
    let alvo = c && c.amb ? pav.ambientes.find((x) => x.id === c.amb && x.id !== ed.orig.id) : null;
    if (!alvo && c) alvo = pav.ambientes.find((x) => x.id !== ed.orig.id && !x.conjunto && levSemDesenho(x) && (x.nome || "").trim().toLowerCase() === nome.toLowerCase()) || null;
    if (alvo && !levSemDesenho(alvo)) substituir.push(alvo.nome);
    alvos.push({ f: levComLimpar(f), nome, alvo, c });
  });
  const nNovos = alvos.filter((x) => !x.alvo).length;
  if (!confirm(`Separar em ${faces.length} ambientes?\n\n${nNovos ? nNovos + " novo(s) ambiente(s) serão criados no pavimento. " : ""}Os ambientes já escolhidos na lista recebem o desenho do cômodo.${substituir.length ? "\n\nVão SUBSTITUIR o desenho atual de: " + substituir.join(", ") + "." : ""}\n\nO desenho conjunto fica guardado, escondido (dá para voltar a ele).`)) return;
  const esp = levEsp(a), base = a.pos || { x: 0, y: 0 };
  alvos.forEach((t) => {
    const p0 = t.f[0], filho = t.alvo || (() => { const n = levNovoAmb(t.nome); pav.ambientes.push(n); return n; })();
    const n = t.f.length;
    Object.assign(filho, { cantos: t.f.map((p) => [Math.round((p[0] - p0[0]) * 10) / 10, Math.round((p[1] - p0[1]) * 10) / 10]), paredes: t.f.map((p, i) => Object.assign(levNovaParede(), { medida: levComMedidaDaAresta(p, t.f[(i + 1) % n]) })),
      vaos: t.f.flatMap((_p, j) => levComVaosDaAresta(t.f, j, fontes)), divisorias: [], finalizado: true, modo: "desenho", pos: { x: Math.round((base.x + p0[0]) * 10) / 10, y: Math.round((base.y + p0[1]) * 10) / 10, giro: 0 }, origem_comodo: ed.orig.id });
    t.f.forEach((_p, j) => { const pts = levComPontosDaAresta(t.f, j); if (pts.length && filho.paredes[j]) filho.paredes[j].pontos = pts; });
    levComItensSoltos(t.f, p0, filho);
    if (a.pe_direito && !filho.pe_direito) filho.pe_direito = a.pe_direito;
    if (a.espessura_parede && !filho.espessura_parede) filho.espessura_parede = a.espessura_parede;
    delete filho.fechado; levRascApagar(filho.id);
    if (t.c) t.c.amb = filho.id;
  });
  a.conjunto = true; ed.orig.conjunto = true; void esp;
  levDesGuardar(); levMarcarSujo(); levDesFerramentas(); levDesPintar();
  avisar(`${faces.length} ambientes criados no pavimento. O desenho conjunto ficou escondido (use "Voltar ao conjunto" se precisar).`);
}
function levComodosVoltar() {
  const a = ed.amb, pav = levComPavimento(); if (!a.conjunto || !pav) return;
  if (!confirm("Voltar ao desenho conjunto?\n\nOs ambientes criados a partir dele voltam a ficar sem desenho (os que o Dudoo criou novos são apagados). Medidas que você mexeu neles se perdem.")) return;
  pav.ambientes = pav.ambientes.filter((x) => { if (x.origem_comodo !== ed.orig.id) return true; const veioDaLista = (a.comodos || []).some((c) => c.amb === x.id); if (veioDaLista) { Object.assign(x, { cantos: [], paredes: [], vaos: [], finalizado: false, desenho_apagado: levAgora(), pos: { x: 0, y: 0, giro: 0 } }); delete x.origem_comodo; return true; } levAnotarRemovido(pav, x); levRascApagar(x.id); return false; });
  delete a.conjunto; delete ed.orig.conjunto; (a.comodos || []).forEach((c) => { delete c.amb; });
  levDesGuardar(); levMarcarSujo(); levDesFerramentas(); levDesPintar();
  avisar("Voltou ao desenho conjunto.");
}

// ------------------------------------------------------------------ PORTAS E JANELAS NAS DIVISÓRIAS (05/12/2026)
// Guardadas NA divisória: d.vaos = [{ id, tipo, largura, altura, peitoril, distancia (cm da ponta A), dobradica, abertura, confirmado... }]; a "parede" do vão é a própria divisória.
// Ferramenta Aberturas: tocar numa divisória (mais perto dela que de uma parede do contorno) cria; tocar no vão existente (Aberturas ou Mover) edita. Abrir "fora" = para o lado esquerdo de A -> B.
function levDivVaoLimites(d, v) { const s = levDivSeg(d); if (!s) return null; const c = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]), [ini, fim] = levIntervalo(v, c); return { s, c, ini, fim, ux: (s[1][0] - s[0][0]) / (c || 1), uy: (s[1][1] - s[0][1]) / (c || 1) }; }
function levDivVaoEm(w, raio) {                                          // { d, v } do vão de divisória sob o ponto w
  for (const d of (ed.amb.divisorias || [])) for (const v of (d.vaos || [])) {
    const L = levDivVaoLimites(d, v); if (!L) continue;
    const p0 = [L.s[0][0] + L.ux * L.ini, L.s[0][1] + L.uy * L.ini], p1 = [L.s[0][0] + L.ux * L.fim, L.s[0][1] + L.uy * L.fim];
    if (levDesDistSeg(w, p0, p1) < raio) return { d, v };
  }
  return null;
}
function levDivVaoMover(g, w) {                                          // arrastar a porta/janela ao longo da divisória (mesmo encaixe e mesmas cotas temporárias das paredes)
  const d = (ed.amb.divisorias || []).find((x) => x.id === g.did), v = d && (d.vaos || []).find((q) => q.id === g.id), s = d && levDivSeg(d); if (!v || !s) return;
  const c = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1, ux = (s[1][0] - s[0][0]) / c, uy = (s[1][1] - s[0][1]) / c, t = Math.max(0, Math.min(1, ((w[0] - s[0][0]) * ux + (w[1] - s[0][1]) * uy) / c));
  const fimMax = Math.max(0, c - v.largura), gu = levVaoMarco(v) > 0 ? (v.guarnicao || LEV_PORTA_PADRAO.guarnicao) : 0;
  let ini = Math.max(0, Math.min(fimMax, Math.round(t * c - v.largura / 2)));
  if (gu && Math.abs(ini - gu) <= 3.5) ini = gu; else if (gu && Math.abs(fimMax - ini - gu) <= 3.5) ini = fimMax - gu; else if (ini < 3) ini = 0; else if (fimMax - ini < 3) ini = fimMax;
  v.distancia = ini; v.ref = "inicio"; v.centralizado = false; levVaoAprox(v, !d.medida);
  const p0 = [s[0][0] + ux * ini, s[0][1] + uy * ini], p1 = [s[0][0] + ux * (ini + v.largura), s[0][1] + uy * (ini + v.largura)];
  const meio = { a: p0, b: p1, txt: levFmt(v.largura) };
  ed.cotasArr = [{ a: s[0], b: p0, txt: levFmt(ini) }, meio].concat(d.medida && Math.abs(d.medida - c) <= 2 ? [{ a: p1, b: s[1], txt: levFmt(d.medida - ini - v.largura) }] : []);      // medida digitada diferente do desenho: não inventa o resto      // sem medida digitada o resto não é real
  levDesPintar();
}
function levDivVaoToque(w, raio, distParede) {                           // true se o toque foi tratado (criou ou editou um vão de divisória)
  const ex = levDivVaoEm(w, raio); if (ex) { levDivVaoEditar(ex.d, ex.v.id); return true; }
  let melhor = null, d0 = distParede == null ? raio : Math.min(raio, distParede - 0.01);
  (ed.amb.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (!s) return; const dist = levDesDistSeg(w, s[0], s[1]); if (dist < d0) { d0 = dist; melhor = d; } });
  if (!melhor) return false;
  const s = levDivSeg(melhor), c = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1, t = Math.max(0, Math.min(1, ((w[0] - s[0][0]) * (s[1][0] - s[0][0]) + (w[1] - s[0][1]) * (s[1][1] - s[0][1])) / (c * c)));
  levDivVaoEditar(melhor, null, Math.round(t * c));
  return true;
}
function levDivVaoEditar(d, id, ondeCm) {
  const a = ed.amb; let v = (d.vaos || []).find((q) => q.id === id); const novo = !v;
  const tipo0 = novo ? (ed.vaoTipo || "porta") : v.tipo, pad = LEV_PADROES[tipo0] || [80, 210, 0], c = (levDivVaoLimites(d, { largura: 0, distancia: 0, ref: "inicio", centralizado: false }) || { c: 0 }).c;
  if (novo) v = { id: "v" + levId(), tipo: tipo0, parede: 0, largura: pad[0], altura: pad[1], peitoril: pad[2], confirmado: true, distancia: Math.round(Math.max(0, Math.min(Math.max(0, c - pad[0]), (ondeCm || 0) - pad[0] / 2))), centralizado: false, ref: "inicio", dobradica: "inicio", abertura: "fora", folhas: tipo0 === "janela" || tipo0 === "porta_janela" ? "correr" : tipo0 === "vao_livre" ? "fixa" : "abrir", n_folhas: tipo0 === "janela" || tipo0 === "porta_janela" ? 2 : 1, obs: "" };
  if (novo) { if (v.tipo === "porta") v.peitoril = 0; levVaoAprox(v, !d.medida); }
  const roda = (k, rot, val, min, max, padrao) => ({ k, rot, v: val, roda: { min, max, passo: 1, passos: [1, 5, 10], padrao } });
  const campos = [
    { k: "t", rot: "Abertura", v: v.tipo, op: Object.entries(LEV_VAOS) },
    { k: "ab", rot: "Abre para (olhando de A para B)", v: v.abertura, op: [["fora", "Lado esquerdo"], ["dentro", "Lado direito"]] },      // lado e sentido no alto (07/12/2026)
    { k: "db", rot: "Dobradiça", v: v.dobradica, op: [["inicio", "Perto de A"], ["fim", "Perto de B"]] },
    { html: `<div id="lf-grade">${levEsqGradeHtml(v)}</div>` },
    roda("l", "Largura (cm)", v.largura, 10, 600, 90), roda("h", "Altura (cm)", v.altura, 10, 320, 210), roda("p", "Peitoril (cm)", v.peitoril || 0, 0, 250, 0),
    roda("d", `Distância da ponta A da divisória (cm) · divisória com ${levFmt(Math.round(c))} cm`, v.distancia == null ? 0 : v.distancia, 0, 3000, 0),
    ...(v.distancia_aprox ? [{ html: '<label class="rot lev-aprox"><input type="checkbox" id="lf-conf-d"> Distância APROXIMADA, tirada do desenho (divisória sem medida). Marque se conferiu na trena, ou ajuste o número.</label>' }] : []),
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir esta abertura") }]),
  ];
  levForm(`${novo ? "Nova abertura" : "Abertura"} na divisória`, campos, "Salvar", (r) => {
    const antes = levDesSnap(), campoD = document.getElementById("lf-d"), campoP = document.getElementById("lf-p"), conf = document.getElementById("lf-conf-d");
    if (campoD) r.d = levNumZ(campoD.value); if (campoP) r.p = levNumZ(campoP.value);      // zero é valor (encostada na ponta)
    if (v.distancia_aprox && ((conf && conf.checked) || (r.d || 0) !== v.distancia)) levVaoAprox(v, false);
    Object.assign(v, { tipo: r.t, largura: r.l || v.largura, altura: r.h || v.altura, peitoril: r.t === "janela" || r.t === "porta_janela" ? (r.p || 0) : 0, distancia: r.d || 0, abertura: r.ab, dobradica: r.db, confirmado: true, centralizado: false, ref: "inicio" });
    if (r.t === "vao_livre") { v.folhas = "fixa"; v.n_folhas = 1; } else levEsqGradeAplicar(v);
    d.vaos = d.vaos || []; if (novo) d.vaos.push(v);
    levDesMudou(antes);
  });
  const selTipo = document.getElementById("lf-t"), grade = document.getElementById("lf-grade");
  const peitoril = () => { const el = document.getElementById("lf-p"), cel = el && el.closest(".lf-cel"); if (cel) cel.style.display = selTipo && (selTipo.value === "porta" || selTipo.value === "vao_livre") ? "none" : ""; };      // aparece/some na hora conforme o tipo
  peitoril(); if (selTipo) selTipo.addEventListener("change", peitoril);
  const ligar = (tipo) => levEsqGradeLigar(Object.assign({}, v, { tipo }), "lf-db", "lf-ab");
  ligar(v.tipo);
  if (selTipo && grade) selTipo.addEventListener("change", () => {       // trocou porta/janela/porta-janela: outra lista de tipos
    const novoTipo = Object.assign({}, v, { tipo: selTipo.value }, selTipo.value === v.tipo ? {} : { folhas: selTipo.value === "porta" ? "abrir" : "correr", n_folhas: selTipo.value === "porta" ? 1 : 2 });
    grade.innerHTML = levEsqGradeHtml(novoTipo); const campo = document.getElementById("lf-modelo"); if (campo) campo.dataset.antes = ""; ligar(selTipo.value);
  });
  if (!novo) levLigarExcluir("Excluir esta abertura da divisória?", () => { const antes = levDesSnap(); d.vaos = d.vaos.filter((q) => q.id !== id); levDesMudou(antes); });
  void a;
}
function levDivVaosPintar(ctx) {
  const a = ed.amb, esp = (levEsp(a) || 15) * ed.esc;
  (a.divisorias || []).forEach((d) => (d.vaos || []).forEach((v) => {
    const L = levDivVaoLimites(d, v); if (!L) return;
    const [x0, y0] = levDesTela(L.s[0][0] + L.ux * L.ini, L.s[0][1] + L.uy * L.ini), [x1, y1] = levDesTela(L.s[0][0] + L.ux * L.fim, L.s[0][1] + L.uy * L.fim);
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / l, uy = (y1 - y0) / l, nx = -uy, ny = ux, ang = Math.atan2(y1 - y0, x1 - x0), lado = v.abertura === "fora" ? 1 : -1;
    ctx.save(); ctx.lineCap = "butt";
    ctx.lineWidth = Math.max(3, (d.espessura || levEsp(a)) * ed.esc) + 1; ctx.strokeStyle = "#EFEEEA"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();      // corta a divisória
    ctx.strokeStyle = v.tipo === "janela" || v.tipo === "porta_janela" ? "#2f6f9f" : "#8a5a2b"; ctx.lineWidth = 2;
    const ee = Math.max(3, (d.espessura || levEsp(a)) * ed.esc);
    if (levEsqUsa(v, L.fim - L.ini) && levEsqPintar(ctx, v, { x: x0, y: y0, ux, uy, nx, ny, esc: ed.esc, tb: -ee / 2, larg: L.fim - L.ini, esp: ee / ed.esc })) { ctx.restore(); return; }      // mesmo símbolo das paredes do contorno
    if (v.tipo === "janela" || v.tipo === "porta_janela") [-1, 0, 1].forEach((k) => { ctx.beginPath(); ctx.moveTo(x0 + nx * esp * 0.4 * k, y0 + ny * esp * 0.4 * k); ctx.lineTo(x1 + nx * esp * 0.4 * k, y1 + ny * esp * 0.4 * k); ctx.stroke(); });
    if (v.tipo === "porta" || v.tipo === "porta_janela") {
      const ini0 = v.dobradica === "inicio", hx = ini0 ? x0 : x1, hy = ini0 ? y0 : y1, base = ini0 ? ang : ang + Math.PI, leaf = ang + lado * Math.PI / 2;
      ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.arc(hx, hy, l, base, leaf, (leaf - base + 4 * Math.PI) % (2 * Math.PI) > Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(leaf) * l, hy + Math.sin(leaf) * l); ctx.stroke();
    }
    if (v.tipo === "vao_livre") { ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.restore();
  }));
}
