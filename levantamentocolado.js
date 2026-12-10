/* Dudoo Web — AMBIENTES ENCOSTADOS continuam encostados (10/12/2026, Eduardo: "coloquei a medida aqui e ele descolou do banheiro que eu tinha grudado").
   Quando medida, parede, canto, dente, desfazer ou espessura mudam um ambiente, o vizinho com parede em comum anda junto (e o vizinho do vizinho), no mesmo lugar ao longo da parede.
   Só o LUGAR do vizinho muda; o desenho dele só estica quando a parede em comum é inteira (ponta com ponta) e ele não tem medida digitada naquela direção. Medida digitada nunca é mexida.
   Espelho no computador: app/core/nucleo_arq/levantamentocolado.py. */
"use strict";

const LEV_COLA_PONTA = 5, LEV_COLA_TRECHO = 10;                        // cm

// paredes de um contorno fechado (pontos na planta do pavimento): início, direção, normal para FORA, comprimento
function levColaParedes(pts) {
  let dobro = 0; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; dobro += a[0] * b[1] - b[0] * a[1]; });
  const o = dobro >= 0 ? 1 : -1;
  return pts.map((p, i) => { const q = pts[(i + 1) % pts.length], c = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9, u = [(q[0] - p[0]) / c, (q[1] - p[1]) / c]; return { i, p, u, c, n: [u[1] * o, -u[0] * o] }; });
}
const levColaPonto = (a, b) => a[0] * b[0] + a[1] * b[1];
// a parede `p` de antes, no contorno de depois: mesmo índice quando o número de paredes não mudou; senão a mais parecida (mesma face, mais perto)
function levColaCorrespondente(p, antes, depois) {
  const mesma = (q) => levColaPonto(q.n, p.n) > 0.98;
  if (antes.length === depois.length && mesma(depois[p.i])) return depois[p.i];
  const meio = (w) => [w.p[0] + w.u[0] * w.c / 2, w.p[1] + w.u[1] * w.c / 2], m = meio(p);
  let melhor = null, custo = 1e9;
  depois.filter(mesma).forEach((q) => { const d = Math.hypot(meio(q)[0] - m[0], meio(q)[1] - m[1]); if (d < custo) { custo = d; melhor = q; } });
  return melhor;
}
/* antes/depois: contorno do ambiente que mudou; viz: [{ id, pts, medidas, esp }] (pontos na planta). Devolve { id: { pts (novo contorno), dx, dy, esticou, conflito } } só dos que mudam. */
function levColaCalcular(antes, depois, esp0, esp1, viz) {
  const saida = {}, vistos = new Set(), fila = [{ antes, depois, esp0, esp1 }];
  while (fila.length) {
    const f = fila.shift(), de = levColaParedes(f.antes), para = levColaParedes(f.depois);
    viz.forEach((v) => {
      if (vistos.has(v.id) || v.pts.length < 3) return;
      const dele = levColaParedes(v.pts), pares = [];
      de.forEach((a) => dele.forEach((b) => {
        if (levColaPonto(a.n, b.n) > -0.98) return;
        const dist = levColaPonto([b.p[0] - a.p[0], b.p[1] - a.p[1]], a.n);
        if (!(dist > 0 && dist < 2 * f.esp0 - 0.5)) return;
        const t0 = levColaPonto([b.p[0] - a.p[0], b.p[1] - a.p[1]], a.u), t1 = t0 + b.c * levColaPonto(b.u, a.u), lo = Math.min(t0, t1), hi = Math.max(t0, t1), sobra = Math.min(hi, a.c) - Math.max(lo, 0);
        if (sobra >= LEV_COLA_TRECHO) pares.push({ a, b, lo, hi, sobra });
      }));
      if (!pares.length) return;
      vistos.add(v.id);
      pares.sort((x, y) => y.sobra - x.sobra);
      const perp = [null, null], longo = [null, null];                 // por eixo (x, y): o que a parede manda
      let esticar = null, conflito = null;
      pares.forEach((par) => {
        const { a, b, lo, hi } = par, d = levColaCorrespondente(a, de, para); if (!d) return;
        const eixo = Math.abs(a.n[0]) >= Math.abs(a.n[1]) ? 0 : 1, outro = 1 - eixo;
        const fora = levColaPonto([d.p[0] - a.p[0], d.p[1] - a.p[1]], a.n) + (f.esp1 - f.esp0);
        if (!perp[eixo]) perp[eixo] = [a.n[0] * fora, a.n[1] * fora];
        const c0 = levColaPonto([d.p[0] - a.p[0], d.p[1] - a.p[1]], a.u), c1 = c0 + d.c, anda = Math.abs(lo) <= Math.abs(hi - a.c) ? c0 : c1 - a.c;
        if (!longo[outro]) longo[outro] = [a.u[0] * anda, a.u[1] * anda];
        if (!esticar && Math.abs(lo) <= LEV_COLA_PONTA && Math.abs(hi - a.c) <= LEV_COLA_PONTA && Math.abs(d.c - a.c) > 0.5) {
          const paralelas = dele.filter((w) => Math.abs(levColaPonto(w.u, a.u)) > 0.98), digitada = paralelas.some((w) => (v.medidas || [])[w.i]);
          if (!digitada) { esticar = { u: a.u, corte: levColaPonto(b.p, a.u) + (levColaPonto(b.u, a.u) > 0 ? b.c : 0), delta: d.c - (hi - lo) }; longo[outro] = [a.u[0] * c0, a.u[1] * c0]; }
          else if ((v.medidas || [])[b.i] && Math.abs((v.medidas || [])[b.i] - d.c) > 1) conflito = { dele: (v.medidas || [])[b.i], meu: d.c };
        }
      });
      const dx = (perp[0] ? perp[0][0] : longo[0] ? longo[0][0] : 0) + 0, dy = (perp[1] ? perp[1][1] : longo[1] ? longo[1][1] : 0) + 0;
      const novo = v.pts.map((p) => { const q = [p[0], p[1]]; if (esticar && levColaPonto(p, esticar.u) >= esticar.corte - 1) { q[0] += esticar.u[0] * esticar.delta; q[1] += esticar.u[1] * esticar.delta; } return [q[0] + dx, q[1] + dy]; });
      const mudou = Math.hypot(dx, dy) > 0.05 || (esticar && Math.abs(esticar.delta) > 0.05);
      if (conflito) saida[v.id] = { pts: novo, dx, dy, esticou: false, conflito, mudou: !!mudou };
      if (!mudou) return;
      saida[v.id] = { pts: novo, dx, dy, esticou: !!esticar, conflito, mudou: true };
      fila.push({ antes: v.pts, depois: novo, esp0: v.esp || f.esp1, esp1: v.esp || f.esp1 });
    });
  }
  return saida;
}
// o contorno novo é o antigo só deslocado? (arrastar o ambiente inteiro é reposicionar: não leva ninguém)
function levColaSoAndou(a, b) {
  if (a.length !== b.length) return false;
  const dx = b[0][0] - a[0][0], dy = b[0][1] - a[0][1];
  return a.every((p, i) => Math.abs(b[i][0] - p[0] - dx) < 0.5 && Math.abs(b[i][1] - p[1] - dy) < 0.5);
}

// ------------------------------------------------------------------ ligação com a folha do iPad
const levColaGiro = (g, [x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]);
// contorno fechado de um desenho na planta (null se não é um contorno fechado)
function levColaContorno(desenho, pos) {
  if (!desenho || (desenho.cantos || []).length < 3 || desenho.fechado === false) return null;
  const pts = levGeo(desenho).pontos, g = (pos && pos.giro) || 0;
  return pts.length >= 3 ? pts.map((p) => { const q = levColaGiro(g, p); return [q[0] + ((pos && pos.x) || 0), q[1] + ((pos && pos.y) || 0)]; }) : null;
}
function levColaVizinhos(pav, id) {
  const saida = [];
  pav.ambientes.forEach((o) => {
    if (o.id === id || o.conjunto || o.modo === "foto" || !o.pos) return;
    const d = levDesenhoDoAmbiente(o); if (!d.fonte || !d.fechado) return;
    const pts = levColaContorno(d.fonte, o.pos); if (!pts) return;
    saida.push({ id: o.id, pts, medidas: (d.fonte.paredes || []).map((p) => (p || {}).medida || null), esp: d.fonte.espessura_parede || lev.doc.espessura_parede });
  });
  return saida;
}
// o estado de um vizinho que a cola pode mudar (para o Desfazer e o Descartar devolverem)
function levColaEstado(o) {
  const r = lev.local.rasc[o.id], campo = (x) => (x ? { cantos: levClone(x.cantos || []), pos: x.pos ? Object.assign({}, x.pos) : null } : null);
  return { pos: o.pos ? Object.assign({}, o.pos) : null, gravado: campo(o), rasc: campo(r) };
}
function levColaVoltar(estados) {
  Object.entries(estados).forEach(([id, e]) => {
    const f = levAchar(id); if (!f) return;
    if (e.pos) f.amb.pos = Object.assign({}, e.pos);
    if (e.gravado) f.amb.cantos = levClone(e.gravado.cantos);
    const r = lev.local.rasc[id]; if (r && e.rasc) { r.cantos = levClone(e.rasc.cantos); if (e.rasc.pos) r.pos = Object.assign({}, e.rasc.pos); }
  });
}
// grava no vizinho o resultado da conta: lugar na planta e, se esticou, os cantos (no desenho que vale: rascunho se houver)
function levColaGravar(o, r) {
  if (!r.mudou) return;
  const g = (o.pos && o.pos.giro) || 0, volta = (360 - g) % 360, r1 = (x) => Math.round(x * 10) / 10;
  const geoAntes = levGeo(levDesenhoDoAmbiente(o).fonte).pontos, zero = levColaGiro(g, geoAntes[0] || [0, 0]);
  const pos = { x: r1(r.pts[0][0] - zero[0]), y: r1(r.pts[0][1] - zero[1]), giro: g };
  const rasc = lev.local.rasc[o.id], fonte = levDesenhoDoAmbiente(o).fonte;
  if (r.esticou) fonte.cantos = r.pts.map((p) => levColaGiro(volta, [p[0] - pos.x, p[1] - pos.y]).map(r1));
  o.pos = pos; if (rasc) rasc.pos = Object.assign({}, pos);
}
// aplica a mudança de um ambiente aos encostados nele; devolve { estados (antes), conflitos } ou null
function levColaAplicar(pav, id, antes, depois, esp0, esp1) {
  if (!pav || !antes || !depois || (levColaSoAndou(antes, depois) && Math.abs(esp0 - esp1) < 0.05)) return null;
  const viz = levColaVizinhos(pav, id), res = levColaCalcular(antes, depois, esp0, esp1, viz), ids = Object.keys(res);
  if (!ids.length) return null;
  const estados = {}, conflitos = [], nomes = [];
  ids.forEach((k) => {
    const o = pav.ambientes.find((x) => x.id === k), r = res[k];
    if (r.conflito) conflitos.push(`A parede em comum com ${o.nome} tem medidas diferentes: ${levFmt(Math.round(r.conflito.meu * 10) / 10)} cm aqui e ${levFmt(r.conflito.dele)} cm lá. Confira.`);
    if (!r.mudou) return;
    estados[k] = levColaEstado(o); levColaGravar(o, r); nomes.push(o.nome);
  });
  return { estados, conflitos, nomes };
}
// no desenho aberto: depois de cada mudança (`antes` = o retrato do desenho antes dela)
function levColaMudou(antes) {
  const a = ed.amb, prev = antes ? JSON.parse(antes) : null; if (!prev || !a || !ed.orig) return;
  if (prev.pos && ed.orig.pos && (prev.pos.giro || 0) !== (ed.orig.pos.giro || 0)) return;      // girar o ambiente é reposicionar: não leva ninguém
  const pav = levFolhaPav(), obra = lev.doc.espessura_parede, de = levColaContorno(prev, prev.pos || ed.orig.pos), para = levColaContorno(a, ed.orig.pos);
  const feito = levColaAplicar(pav, ed.orig.id, de, para, prev.espessura_parede || obra, a.espessura_parede || obra);
  if (!feito) return;
  levFolha.colaPor.set(antes, feito.estados);                       // o Desfazer deste passo devolve o lugar dos vizinhos
  const guarda = (levFolha.colados[ed.orig.id] = levFolha.colados[ed.orig.id] || {});
  Object.entries(feito.estados).forEach(([k, e]) => { if (!guarda[k]) guarda[k] = e; });    // o Descartar devolve ao que era na abertura
  levMarcarSujo(); levFolhaVizinhos();
  if (feito.conflitos.length) avisar(feito.conflitos[0]);
}
// Desfazer/Refazer: o retrato que volta traz junto o lugar dos vizinhos daquele momento
function levColaRestaurar(texto) {
  const alvo = levFolha.colaPor.get(texto); if (!alvo) return;
  const agora = {}; Object.keys(alvo).forEach((k) => { const f = levAchar(k); if (f) agora[k] = levColaEstado(f.amb); });
  levFolha.colaPor.set(levDesSnap(), agora); levColaVoltar(alvo); levMarcarSujo();
}
// medida mudada fora do desenho (tela do ambiente, "Aceitar sugestões"): `fazer` muda o ambiente e os encostados acompanham
function levColaFora(a, fazer) {
  const f = a && levAchar(a.id), obra = lev.doc && lev.doc.espessura_parede, esp = () => a.espessura_parede || obra;
  const de = f && levColaContorno(a, f.amb.pos), esp0 = f && esp();
  fazer();
  if (!f || !de) return;
  const para = levColaContorno(a, f.amb.pos), feito = levColaAplicar(f.pav, a.id, de, para, esp0, esp());
  if (feito) { levMarcarSujo(); if (feito.conflitos.length) avisar(feito.conflitos[0]); }
}
// espessura da obra mudou: as paredes em comum continuam uma só, na espessura nova
function levColaObra(esp0, esp1) {
  ((lev.doc && lev.doc.pavimentos) || []).forEach((pav) => {
    const feitos = new Set();
    pav.ambientes.forEach((o) => {
      const d = levDesenhoDoAmbiente(o); if (feitos.has(o.id) || !d.fonte || !d.fechado || !o.pos || d.fonte.espessura_parede) return;
      const pts = levColaContorno(d.fonte, o.pos); if (!pts) return;
      const res = levColaCalcular(pts, pts, esp0, esp1, levColaVizinhos(pav, o.id).filter((v) => !feitos.has(v.id)));
      feitos.add(o.id);
      Object.entries(res).forEach(([k, r]) => { levColaGravar(pav.ambientes.find((x) => x.id === k), r); feitos.add(k); });
    });
  });
}
