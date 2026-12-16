/* Dudoo Web — LEVANTAMENTO: AMBIENTE ANEXO riscado POR FORA (09/12/2026, Eduardo: "quero desenhar o banheiro anexo").
   Um traço que sai de uma parede/canto e volta em outra vira um ambiente novo, encostado (a espessura da parede entre os dois), usando o trecho em comum como parede.
   Só um dos lados encostou: o traço fica GUARDADO no rascunho (`anexo_traco`, pontilhado, o Desfazer tira) até o próximo risco completar. Contas puras no alto
   (espelho de `app/core/nucleo_arq/levantamentoanexo.py`, testadas nos dois por tests/test_levantamento_anexo.py); a ligação com a tela embaixo. */
"use strict";

const LEV_ANEXO = {
  tol: 44,          // px: quanto o fim do traço pode parar antes da parede e ainda valer como encostado
  fora: 0.6,        // fração do traço por fora para contar como anexo (menos que isso é divisória)
  area: 2500,       // cm²: menor que isso não é ambiente
  junta: 8,         // cm: cantos mais perto que isso viram um só
};
const levAnexoD = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const levAnexoArea = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function levAnexoDentro(q, poly) { let d = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
// ponto mais perto de q na borda do polígono: {pt, i (aresta), t, d}
function levAnexoPerto(q, poly) {
  let r = null;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), pt = [a[0] + dx * t, a[1] + dy * t], d = levAnexoD(q, pt);
    if (!r || d < r.d) r = { pt, i, t, d };
  });
  return r;
}
// face de fora das paredes: o contorno (face de dentro) afastado da espessura, quinas em esquadro
function levAnexoForaPoli(poly, esp) {
  const n = poly.length, s = levAnexoArea(poly) >= 0 ? 1 : -1;
  const retas = poly.map((a, i) => { const b = poly[(i + 1) % n], l = levAnexoD(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { p: [a[0] + u[1] * s * esp, a[1] - u[0] * s * esp], u }; });
  return poly.map((v, i) => {
    const r = retas[(i + n - 1) % n], q = retas[i], den = r.u[0] * q.u[1] - r.u[1] * q.u[0];
    if (Math.abs(den) < 0.05) return q.p.slice();
    const t = ((q.p[0] - r.p[0]) * q.u[1] - (q.p[1] - r.p[1]) * q.u[0]) / den;
    return [r.p[0] + r.u[0] * t, r.p[1] + r.u[1] * t];
  });
}
const levAnexoNalguma = (q, polys) => polys.some((p) => levAnexoDentro(q, p));
function levAnexoAmostras(linha, passo) {
  const r = [linha[0]];
  for (let k = 1; k < linha.length; k++) { const a = linha[k - 1], b = linha[k], n = Math.max(1, Math.ceil(levAnexoD(a, b) / passo)); for (let i = 1; i <= n; i++) r.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); }
  return r;
}
function levAnexoFracaoFora(linha, foras) { const a = levAnexoAmostras(linha, 5); return a.filter((q) => !levAnexoNalguma(q, foras)).length / a.length; }
// passou um pouco da parede para dentro: a sobra das pontas sai
function levAnexoAparar(linha, foras) {
  const a = levAnexoAmostras(linha, 3); let i = 0, j = a.length - 1;
  while (i < j && levAnexoNalguma(a[i], foras)) i++;
  while (j > i && levAnexoNalguma(a[j], foras)) j--;
  return a.slice(i, j + 1);
}
const levAnexoEncosta = (q, foras, tol) => foras.some((p) => levAnexoDentro(q, p) || levAnexoPerto(q, p).d <= tol);
// junta os pedaços (passadas da caneta) cujas pontas se tocam; pedaço com as DUAS pontas já na parede não precisa de emenda
function levAnexoJuntar(pecas, novo, tol, foras) {
  let atual = novo.slice(); const resto = pecas.map((p) => p.slice());
  const pronto = (q) => levAnexoEncosta(q, foras, tol);
  for (let achou = true; achou;) {
    achou = false;
    for (let k = 0; k < resto.length; k++) {
      const p = resto[k], op = [[p[p.length - 1], atual[0], () => p.concat(atual)], [p[0], atual[0], () => p.slice().reverse().concat(atual)], [p[0], atual[atual.length - 1], () => atual.concat(p)], [p[p.length - 1], atual[atual.length - 1], () => atual.concat(p.slice().reverse())]]
        .map(([a, b, f]) => ({ d: levAnexoD(a, b), a, f })).filter((o) => o.d <= tol && !pronto(o.a)).sort((x, y) => x.d - y.d)[0];
      if (op) { atual = op.f(); resto.splice(k, 1); achou = true; break; }
    }
  }
  return { linha: atual, resto };
}
function levAnexoLimpar(p) {
  const r = p.map((q) => [q[0], q[1]]); let mudou = true;
  while (mudou && r.length > 3) {
    mudou = false;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length], q = r[i], b = r[(i + 1) % r.length], cr = (q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]), l = levAnexoD(a, b) || 1;
      if (levAnexoD(a, q) < LEV_ANEXO.junta || Math.abs(cr) / l < 0.6) { r.splice(i, 1); mudou = true; break; }
    }
  }
  return r;
}
// a ponta do traço na face de fora: segue a direção do trecho (v1 -> v0); não achando, o ponto mais perto
function levAnexoAncora(v0, v1, foras, tol) {
  const L = levAnexoD(v1, v0) || 1, d = [(v0[0] - v1[0]) / L, (v0[1] - v1[1]) / L]; let raio = null, perto = null;
  foras.forEach((poly, sala) => {
    const p = levAnexoPerto(v0, poly); if (!perto || p.d < perto.d) perto = { pt: p.pt, i: p.i, t: p.t, d: p.d, sala };
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) return;
      const qx = a[0] - v1[0], qy = a[1] - v1[1], s = (qx * ey - qy * ex) / den, u = (qx * d[1] - qy * d[0]) / den;
      if (s > 1 && u >= -1e-6 && u <= 1 + 1e-6 && Math.abs(s - L) <= tol && (!raio || Math.abs(s - L) < raio.d)) raio = { pt: [v1[0] + d[0] * s, v1[1] + d[1] * s], i, t: u, d: Math.abs(s - L), sala };
    });
  });
  return raio || perto;
}
function levAnexoSobre(face, salas) {                                    // índice do ambiente que o anexo cobriria, ou -1
  return salas.findIndex((s) => {
    const c = s.pts.reduce((t, q) => [t[0] + q[0] / s.pts.length, t[1] + q[1] / s.pts.length], [0, 0]);
    if (s.pts.some((q) => levAnexoDentro([q[0] + (c[0] - q[0]) * 0.03, q[1] + (c[1] - q[1]) * 0.03], face))) return true;
    return face.some((a, i) => { const b = face[(i + 1) % face.length]; return levAnexoDentro(a, s.pts) || levAnexoDentro([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s.pts); });
  });
}
// v = vértices do traço lido (cm); salas = [{pts (face de dentro), nome}]. Devolve {pontos} | {sobre: nome} | null (não forma ambiente)
function levAnexoMontar(vertices, salas, esp, tol) {
  const v = vertices.map((q) => q.slice()), n = v.length; if (n < 2 || !salas.length) return null;
  const foras = salas.map((s) => levAnexoForaPoli(s.pts, esp));
  const A = levAnexoAncora(v[0], v[1], foras, tol), B = levAnexoAncora(v[n - 1], v[n - 2], foras, tol);
  if (levAnexoD(A.pt, B.pt) < 20) return null;
  v[0] = A.pt; v[n - 1] = B.pt;
  const caminhos = [];
  if (A.sala === B.sala) {
    const P = foras[A.sala], m = P.length;
    [1, -1].forEach((sent) => {
      const c = []; let i = B.i;
      if (!(i === A.i && (sent > 0 ? A.t > B.t : A.t < B.t))) {
        for (let g = 0; g <= m; g++) { c.push(P[sent > 0 ? (i + 1) % m : i]); i = (i + sent + m) % m; if (i === A.i) break; }
      }
      caminhos.push(c);
    });
  } else caminhos.push([], [[B.pt[0], A.pt[1]]], [[A.pt[0], B.pt[1]]]);
  let melhor = null, sobre = null;
  caminhos.forEach((c) => {
    const face = levAnexoLimpar(v.concat(c)), area = Math.abs(levAnexoArea(face));
    if (face.length < 3 || area < LEV_ANEXO.area) return;
    const k = levAnexoSobre(face, salas);
    if (k >= 0) { if (sobre == null) sobre = salas[k].nome; return; }
    if (!melhor || area < melhor.area) melhor = { area, face };
  });
  if (melhor) return { pontos: melhor.face.map((q) => [Math.round(q[0]), Math.round(q[1])]) };
  return sobre != null ? { sobre } : null;
}
// portas e janelas que estão no trecho em comum valem para os dois lados (mesma dobradiça e mesma folha, vistas de dentro do anexo). salas = [{pts, vaos}]
function levAnexoVaos(face, salas, esp) {
  const saida = [];
  salas.forEach((s) => {
    const fora = levAnexoForaPoli(s.pts, esp), orient = levAnexoArea(s.pts) >= 0 ? 1 : -1;
    (s.vaos || []).forEach((v) => {
      const a = s.pts[v.parede], b = s.pts[(v.parede + 1) % s.pts.length]; if (!a || !b || !fora.length) return;
      const comp = levAnexoD(a, b); if (comp < 1) return;
      const ux = (b[0] - a[0]) / comp, uy = (b[1] - a[1]) / comp, nx = uy * orient, ny = -ux * orient, [ini, fim] = levIntervalo(v, comp);
      const p = [[a[0] + ux * ini + nx * esp, a[1] + uy * ini + ny * esp], [a[0] + ux * fim + nx * esp, a[1] + uy * fim + ny * esp]];
      for (let j = 0; j < face.length; j++) {
        const c = face[j], d = face[(j + 1) % face.length], len = levAnexoD(c, d); if (len < 1) continue;
        const ex = (d[0] - c[0]) / len, ey = (d[1] - c[1]) / len, em = p.map((q) => (q[0] - c[0]) * ex + (q[1] - c[1]) * ey);
        if (p.some((q, k) => Math.abs((q[0] - c[0]) * -ey + (q[1] - c[1]) * ex) > 3 || em[k] < -3 || em[k] > len + 3)) continue;
        const dobra = v.dobradica === "fim" ? 1 : 0, novo = Object.assign({}, v, { id: "v" + Math.random().toString(36).slice(2, 10), parede: j, centralizado: false, ref: "inicio",
          distancia: Math.max(0, Math.round(Math.min(em[0], em[1]) * 10) / 10), dobradica: em[dobra] <= em[1 - dobra] ? "inicio" : "fim", abertura: v.abertura === "fora" ? "dentro" : "fora" });
        saida.push(novo); break;
      }
    });
  });
  return saida;
}

// ------------------------------------------------------------------ ligação com a tela
function levAnexoSalas() {                                               // contornos fechados que podem emprestar parede: o atual e os vizinhos
  const salas = [], a = ed.amb;
  if (a.fechado && a.cantos.length >= 3) salas.push({ nome: a.nome, pts: levDesPontosGeo(), vaos: a.vaos || [] });
  levFolha.viz.forEach((v) => { if (!v.fechado || v.pts.length < 3) return; const f = levAchar(v.id), d = f && levDesenhoDoAmbiente(f.amb); salas.push({ nome: v.nome, pts: v.pts, vaos: (d && d.fonte && d.fonte.vaos) || [] }); });
  return salas;
}
const levAnexoEsp = () => levEsp(ed.amb) || lev.doc.espessura_parede;
function levAnexoGuardar(g, pecas) {
  ed.amb.anexo_traco = pecas.map((p) => p.filter((q, k) => !k || k === p.length - 1 || levAnexoD(q, p[k - 1]) > 0.5).map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]));
  levDesTintaApagar(); levDesMudou(g.antes);
  avisar("Traço guardado (pontilhado): continue da ponta solta até encostar numa parede. Desfazer tira.");
  return true;
}
// Devolve true quando o traço era de anexo (criou, guardou ou explicou o que fazer).
function levAnexoTentar(g, rastro) {
  const salas = levAnexoSalas(); if (!salas.length || !levFolhaPav()) return false;
  const esp = levAnexoEsp(), tol = Math.max(LEV_ANEXO.tol / ed.esc, esp * 1.5), foras = salas.map((s) => levAnexoForaPoli(s.pts, esp));
  const novo = rastro.map((p) => levDesMundo(p[0], p[1]));
  if (levAnexoFracaoFora(novo, foras) < LEV_ANEXO.fora) return false;
  const { linha, resto } = levAnexoJuntar(ed.amb.anexo_traco || [], novo, tol, foras), juntou = resto.length < (ed.amb.anexo_traco || []).length;
  const aparada = levAnexoAparar(linha, foras); if (aparada.length < 2) return false;
  const ini = levAnexoEncosta(aparada[0], foras, tol), fim = levAnexoEncosta(aparada[aparada.length - 1], foras, tol);
  if (!ini && !fim && !juntou) return false;                             // não toca em parede nenhuma: segue a regra do risco solto
  if (!ini || !fim) return levAnexoGuardar(g, resto.concat([linha]));
  const rc = document.getElementById("levd-cv").getBoundingClientRect(), tela = (c) => { const [x, y] = levDesTela(c[0], c[1]); return [x + rc.left, y + rc.top]; };
  const t = levTracoParedes(aparada.map(tela), { esc: ed.esc, livre: ed.livre, cantos: salas.flatMap((s) => s.pts).map(tela) });
  if (!t) return false;
  const vs = t.v.concat(t.fecha ? [t.v[0]] : []).map((p) => levDesMundo(p[0], p[1]));
  const r = levAnexoMontar(vs, salas, esp, tol);
  if (!r) return false;
  if (r.sobre != null) { levDesTracoRecusado(`O traço passa por cima de ${r.sobre}: nada foi criado. Risque o anexo só por fora, saindo de uma parede e voltando nela.`); return true; }
  const vaos = levAnexoVaos(r.pontos, salas, esp);
  if (resto.length) ed.amb.anexo_traco = resto; else delete ed.amb.anexo_traco;
  levDesTintaApagar();
  levFolhaNovoAmbiente(r.pontos, true, vaos, false);
  return true;
}
function levAnexoPintar(ctx) {                                           // o traço guardado: pontilhado, com bolinha nas pontas
  const pecas = (ed.amb && ed.amb.anexo_traco) || []; if (!pecas.length) return;
  ctx.save(); ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
  pecas.forEach((p) => {
    ctx.setLineDash([7, 5]); ctx.beginPath(); p.forEach((q, k) => { const [x, y] = levDesTela(q[0], q[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
    [p[0], p[p.length - 1]].forEach((q) => { const [x, y] = levDesTela(q[0], q[1]); ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill(); ctx.stroke(); });
  });
  ctx.restore();
}
