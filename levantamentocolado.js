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
  const r = lev.local.rasc[o.id], campo = (x) => (x ? { cantos: levClone(x.cantos || []), vaos: levClone(x.vaos || []), pos: x.pos ? Object.assign({}, x.pos) : null } : null);
  return { pos: o.pos ? Object.assign({}, o.pos) : null, gravado: campo(o), rasc: campo(r) };
}
function levColaVoltar(estados) {
  Object.entries(estados).forEach(([id, e]) => {
    const f = levAchar(id); if (!f) return;
    if (e.pos) f.amb.pos = Object.assign({}, e.pos);
    if (e.gravado) { f.amb.cantos = levClone(e.gravado.cantos); f.amb.vaos = levClone(e.gravado.vaos); }
    const r = lev.local.rasc[id]; if (r && e.rasc) { r.cantos = levClone(e.rasc.cantos); r.vaos = levClone(e.rasc.vaos); if (e.rasc.pos) r.pos = Object.assign({}, e.rasc.pos); }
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

// ------------------------------------------------------------------ porta/janela da parede em comum: UMA só (10/12/2026)
// aberturas das paredes de um desenho, no lugar que têm na planta
function levGemeoItens(amb, desenho, pos, espObra) {
  const pts = levColaContorno(desenho, pos); if (!pts) return [];
  const paredes = levColaParedes(pts), esp = desenho.espessura_parede || espObra, saida = [];
  (desenho.vaos || []).forEach((v) => {
    const w = paredes[v.parede]; if (!w) return;
    const [ini, fim] = levIntervalo(v, w.c);
    if (isFinite(ini) && isFinite(fim)) saida.push({ amb, vao: v, w, esp, p0: [w.p[0] + w.u[0] * ini, w.p[1] + w.u[1] * ini], p1: [w.p[0] + w.u[0] * fim, w.p[1] + w.u[1] * fim] });
  });
  return saida;
}
// mesma abertura vista dos dois lados: paredes de frente, mesmo trecho (mais da metade da menor) e mesma altura no muro
function levMesmaAbertura(a, b) {
  const familia = (t) => (t === "porta_janela" ? "porta" : t), va = a.vao, vb = b.vao, wa = a.w, wb = b.w;
  if (a.amb === b.amb || familia(va.tipo) !== familia(vb.tipo) || levColaPonto(wa.n, wb.n) > -0.98) return false;
  const d = levColaPonto([b.p0[0] - a.p0[0], b.p0[1] - a.p0[1]], wa.n); if (d < -0.5 || d > 2 * Math.max(a.esp, b.esp) - 0.5) return false;
  const t = [b.p0, b.p1].map((q) => levColaPonto([q[0] - a.p0[0], q[1] - a.p0[1]], wa.u)).sort((x, y) => x - y), larg = Math.hypot(a.p1[0] - a.p0[0], a.p1[1] - a.p0[1]);
  if (Math.min(t[1], larg) - Math.max(t[0], 0) <= 0.5 * Math.min(larg, t[1] - t[0])) return false;
  const faixa = (v) => [Number(v.peitoril || 0), Number(v.peitoril || 0) + Number(v.altura || 210)];
  return Math.min(faixa(va)[1], faixa(vb)[1]) > Math.max(faixa(va)[0], faixa(vb)[0]);
}
// { "amb|vao" repetido: item da primeira vez } de UM pavimento; `desenhoDe(a)` = o desenho que vale (o aberto, o rascunho ou o gravado)
function levGemeas(pav, desenhoDe) {
  const primeiras = [], saida = new Map(), obra = lev.doc.espessura_parede;
  pav.ambientes.forEach((a) => {
    if (a.conjunto) return;
    const d = desenhoDe(a); if (!d || !a.pos && !d.pos) return;
    levGemeoItens(a.id, d, a.pos || d.pos, obra).forEach((item) => {
      const k = primeiras.findIndex((o) => levMesmaAbertura(o, item));
      if (k < 0) primeiras.push(item); else { saida.set(a.id + "|" + item.vao.id, primeiras[k]); primeiras.splice(k, 1); }
    });
  });
  return saida;
}
// editou ou apagou a abertura de um lado: o outro lado acompanha (apagar pergunta)
const LEV_GEMEO_CAMPOS = ["tipo", "largura", "altura", "peitoril", "folhas", "n_folhas"], LEV_GEMEO_LUGAR = ["parede", "distancia", "ref", "centralizado", "largura"];
function levGemeoPropagar(antes) {
  const a = ed.amb, prev = antes ? JSON.parse(antes) : null, pav = prev && ed.orig && levFolhaPav(); if (!pav) return;
  const mudaram = (prev.vaos || []).map((v) => [v, (a.vaos || []).find((x) => x.id === v.id)]).filter(([v, n]) => !n || [...LEV_GEMEO_CAMPOS, ...LEV_GEMEO_LUGAR].some((k) => v[k] !== n[k]));
  if (!mudaram.length) return;
  const obra = lev.doc.espessura_parede, meusAntes = levGemeoItens(ed.orig.id, prev, prev.pos || ed.orig.pos, obra), meus = levGemeoItens(ed.orig.id, a, ed.orig.pos, obra), estados = {};
  mudaram.forEach(([v, novo]) => {
    const item = meusAntes.find((x) => x.vao.id === v.id); if (!item) return;
    pav.ambientes.forEach((o) => {
      if (o.id === ed.orig.id || o.conjunto || !o.pos) return;
      const d = levDesenhoDoAmbiente(o); if (!d.fonte || !d.fechado) return;
      const par = levGemeoItens(o.id, d.fonte, o.pos, obra).find((x) => levMesmaAbertura(item, x)); if (!par) return;
      if (!novo) {
        if (!confirm(`Essa abertura também está desenhada em ${o.nome} (parede em comum). Apagar lá também?\n\nCancelar = ela continua lá e segue contando uma vez.`)) return;
        estados[o.id] = estados[o.id] || levColaEstado(o);
        d.fonte.vaos = d.fonte.vaos.filter((x) => x.id !== par.vao.id); return;
      }
      estados[o.id] = estados[o.id] || levColaEstado(o);
      const alvo = d.fonte.vaos.find((x) => x.id === par.vao.id);
      LEV_GEMEO_CAMPOS.forEach((k) => { if (v[k] !== novo[k]) alvo[k] = novo[k]; });
      const meu = meus.find((x) => x.vao.id === v.id);
      if (meu && LEV_GEMEO_LUGAR.some((k) => v[k] !== novo[k])) {                   // mudou de lugar (ou de largura): vai para o mesmo trecho
        const t = [meu.p0, meu.p1].map((q) => levColaPonto([q[0] - par.w.p[0], q[1] - par.w.p[1]], par.w.u));
        alvo.ref = "inicio"; alvo.distancia = Math.max(0, Math.round(Math.min(...t) * 10) / 10); alvo.centralizado = false;
      }
    });
  });
  if (!Object.keys(estados).length) return;
  const passo = levFolha.colaPor.get(antes) || {}; levFolha.colaPor.set(antes, Object.assign({}, estados, passo));
  const guarda = (levFolha.colados[ed.orig.id] = levFolha.colados[ed.orig.id] || {});
  Object.entries(estados).forEach(([k, e]) => { if (!guarda[k]) guarda[k] = e; });
  levMarcarSujo(); levFolhaVizinhos();
}

// ------------------------------------------------------------------ zerar o ambiente (lixeira da lista do pavimento, 15/12/2026)
const LEV_ZERO_FICA = ["id", "amb_id", "nome", "nome_aplicado", "pos", "mudado_em", "ficha", "pe_direito", "espessura_parede", "origem_comodo"];
// tem o que zerar? (desenho, rascunho, itens, cotas da foto do croqui)
function levAmbTemAlgo(a) {
  if (a.conjunto) return false;
  const r = lev.local && lev.local.rasc && lev.local.rasc[a.id], tem = (x) => !!x && ((x.cantos || []).length || ((x.foto && x.foto.cotas) || []).length || LEV_FOLHA_DESENHO.some((k) => Array.isArray(x[k]) && x[k].length));
  return !!(tem(a) || tem(r) || (a.piscinas || []).length);
}
// quantas aberturas dele estão também desenhadas num vizinho (parede em comum): [{ vizinho, n }]
function levZerarVizinhos(pav, id) {
  const cont = new Map();
  levGemeas(pav, (x) => levDesenhoDoAmbiente(x).fonte || x).forEach((dona, k) => {
    const [dup] = k.split("|"), outro = dup === id ? dona.amb : dona.amb === id ? dup : null; if (!outro) return;
    cont.set(outro, (cont.get(outro) || 0) + 1);
  });
  return [...cont].map(([vid, n]) => ({ nome: (pav.ambientes.find((x) => x.id === vid) || {}).nome || "", n }));
}
function levAmbZerar(id) {
  const f = levAchar(id); if (!f) return;
  const a = f.amb, pav = f.pav, viz = levZerarVizinhos(pav, id), rasc = !!(lev.local.rasc && lev.local.rasc[id]);
  const pend = (lev.local.fotosPend || []).filter((m) => m.ambiente === a.nome || String(m.ambiente || "").startsWith(a.nome + " - Detalhe D"));
  const texto = `Zerar "${a.nome}"?\n\nSome TUDO que há dentro dele: cantos, paredes e medidas, aberturas, escadas, zonas de pé-direito, detalhes, desenho livre, diagonais${rasc ? ", o rascunho" : ""}${pend.length ? ` e ${pend.length} foto(s) ainda não enviadas` : ""}. NÃO dá para desfazer.\n\nFicam só o nome, a ficha, o pé-direito e o lugar dele na folha; o ambiente continua no projeto.`
    + viz.map((v) => `\n\nA parede em comum com ${v.nome} continua lá: ${v.n} abertura(s) desenhadas também em ${v.nome} ficam desenhadas lá e seguem contadas uma vez só no quadro de esquadrias.`).join("");
  if (!confirm(texto)) return;
  const novo = levNovoAmb(a.nome);
  Object.keys(a).forEach((k) => { if (!LEV_ZERO_FICA.includes(k)) delete a[k]; });
  Object.keys(novo).forEach((k) => { if (!LEV_ZERO_FICA.includes(k)) a[k] = novo[k]; });
  a.desenho_apagado = levAgora();                                       // o computador (e outro aparelho) entende que foi apagado de propósito
  levRascApagar(id); delete levFolha.hist[id]; delete levFolha.colados[id];
  pend.forEach((m) => levFotoApagarLocal(m.id));
  levMarcarSujo(); levDesenhar(); avisar(`"${a.nome}" zerado.`);
}

// ------------------------------------------------------------------ abertura em parede em comum aparece nos DOIS ambientes (15/12/2026, Eduardo: "a porta não aparece quando mudo pra editar dentro do outro ambiente")
// A porta desenhada na Suíte tem que existir também na parede em comum do BWC: vão cortando a parede, arco, código, cotas. O espelho é DERIVADO (`espelho` = nome de quem a desenhou): nasce na
// edição a partir das aberturas dos vizinhos, mesmo id e mesmos dados (o código P6 sai igual e o quadro conta uma vez), dobradiça pelo mesmo canto físico e lado de abertura invertido (a porta que
// abre para o BWC desenha o arco dentro dele). Editar, arrastar ou apagar o espelho leva o outro lado junto (`levGemeoPropagar`). Não é gravado: `levEspelhosTirar` tira antes de guardar.
// Espelho de `levantamentoparedescomuns.espelhos` (computador). pts/vaos de cada sala no referencial do ambiente aberto.
function levEspelhosCalcular(pts, proprios, esp, salas) {
  const saida = [], orient = (p) => (levAnexoArea(p) >= 0 ? 1 : -1), eu = orient(pts), familia = (t) => (t === "porta_janela" ? "porta" : t);
  salas.forEach((s) => {
    const o = orient(s.pts);
    (s.vaos || []).forEach((v) => {
      if (v.espelho) return;
      const a = s.pts[v.parede], b = s.pts[(v.parede + 1) % s.pts.length]; if (!a || !b) return;
      const comp = levAnexoD(a, b); if (comp < 1) return;
      const ux = (b[0] - a[0]) / comp, uy = (b[1] - a[1]) / comp, n = [uy * o, -ux * o], [ini, fim] = levIntervalo(v, comp); if (!isFinite(ini) || !isFinite(fim)) return;
      const p0 = [a[0] + ux * ini, a[1] + uy * ini], p1 = [a[0] + ux * fim, a[1] + uy * fim];
      for (let j = 0; j < pts.length; j++) {
        const c = pts[j], d = pts[(j + 1) % pts.length], len = levAnexoD(c, d); if (len < 1) continue;
        const ex = (d[0] - c[0]) / len, ey = (d[1] - c[1]) / len, m = [ey * eu, -ex * eu]; if (m[0] * n[0] + m[1] * n[1] > -0.98) continue;
        const g = (c[0] - p0[0]) * n[0] + (c[1] - p0[1]) * n[1]; if (g < -0.5 || g > 2 * esp) continue;
        const t = [p0, p1].map((q) => (q[0] - c[0]) * ex + (q[1] - c[1]) * ey), lo = Math.max(0, Math.min(t[0], t[1])), hi = Math.min(len, Math.max(t[0], t[1])), larg = Math.abs(t[1] - t[0]);
        if (hi - lo < 0.5 * larg || hi - lo < 5) continue;
        if ((proprios || []).some((q) => q.parede === j && familia(q.tipo) === familia(v.tipo) && !q.espelho && (() => { const [qi, qf] = levIntervalo(q, len); return Math.min(qf, hi) - Math.max(qi, lo) > 0.5 * Math.min(qf - qi, hi - lo); })())) break;     // já está desenhada aqui: contam as duas, uma só no quadro
        const th = v.dobradica === "fim" ? t[1] : t[0];
        saida.push(Object.assign({}, v, { parede: j, centralizado: false, ref: "inicio", distancia: Math.round(lo * 10) / 10, largura: Math.round((hi - lo) * 10) / 10,
          dobradica: Math.abs(th - lo) <= Math.abs(th - hi) ? "inicio" : "fim", abertura: v.abertura === "fora" ? "dentro" : "fora", espelho: s.nome || s.id || "vizinho" }));
        break;
      }
    });
  });
  return saida;
}
function levEspelhosAplicar() {                                         // refaz os espelhos do ambiente aberto (sempre os de agora: o vizinho pode ter mudado)
  const a = typeof ed !== "undefined" && ed.amb; if (!a) return;
  a.vaos = (a.vaos || []).filter((v) => !v.espelho);
  if (!a.fechado || (a.cantos || []).length < 3 || !levFolha.viz.length) return;
  const salas = levFolha.viz.filter((v) => v.fechado && v.pts.length >= 3).map((v) => { const f = levAchar(v.id), d = f && levDesenhoDoAmbiente(f.amb); return { id: v.id, nome: v.nome, pts: v.pts, vaos: (d && d.fonte && d.fonte.vaos) || [] }; });
  a.vaos.push(...levEspelhosCalcular(levDesPontosGeo(), a.vaos, levEsp(a) || lev.doc.espessura_parede, salas));
}
const levEspelhosTirar = (a) => { if (a && a.vaos) a.vaos = a.vaos.filter((v) => !v.espelho); return a; };
