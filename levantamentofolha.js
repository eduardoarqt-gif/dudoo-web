/* Dudoo Web — LEVANTAMENTO: vários ambientes na MESMA FOLHA (07/12/2026). Cada contorno continua sendo UM ambiente do pavimento, no lugar dado por `pos` (o mesmo da planta do pavimento);
   a tela de desenho mostra os vizinhos, um risco solto vira outro ambiente, tocar num vizinho passa a editá-lo e o nome no topo diz qual ambiente do projeto é cada desenho. Nenhum campo novo no modelo. */
"use strict";

const levFolha = { viz: [], novos: new Set(), hist: {}, aberto: {}, colados: {}, colaPor: new Map() };      // novos = ambientes criados por risco solto nesta sessão; hist = desfazer de cada um ao trocar de ambiente

const levFolhaGirar = (g, [x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]);
const levFolhaDesgirar = (g, p) => levFolhaGirar((360 - g) % 360, p);
const levFolhaGiro = (a) => (a.pos && a.pos.giro) || 0;
const levFolhaR = (v) => Math.round(v * 10) / 10;
function levFolhaPav() { const id = ed.orig && ed.orig.id; return ((lev.doc && lev.doc.pavimentos) || []).find((p) => p.ambientes.some((x) => x.id === id)) || null; }
// ponto do desenho atual <-> ponto da planta do pavimento
function levFolhaParaPav(w) { const p = ed.orig.pos || { x: 0, y: 0 }, r = levFolhaGirar(levFolhaGiro(ed.orig), w); return [r[0] + p.x, r[1] + p.y]; }
function levFolhaDoPav(q) { const p = ed.orig.pos || { x: 0, y: 0 }; return levFolhaDesgirar(levFolhaGiro(ed.orig), [q[0] - p.x, q[1] - p.y]); }
function levFolhaPos(x, y, giro) { ed.orig.pos = { x: levFolhaR(x), y: levFolhaR(y), giro: giro == null ? levFolhaGiro(ed.orig) : giro }; if (ed.amb) ed.amb.pos = Object.assign({}, ed.orig.pos); }

// Desenhos antigos que nunca foram posicionados (todos em 0,0) não podem aparecer um em cima do outro: vão para o lado, como a planta do pavimento já faz.
function levFolhaSepararEmpilhados(pav) {
  const desenhados = pav.ambientes.filter((a) => !a.conjunto && a.modo !== "foto" && !levSemDesenho(a)), esp = lev.doc.espessura_parede;
  const caixas = new Map(desenhados.map((a) => [a.id, levCaixaCom(a, a.pos)])), enc = (A, B) => Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > esp * 2 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > esp * 2;
  const fixos = [], soltos = [];
  desenhados.slice().sort((a, b) => (a.pos.x || a.pos.y ? 0 : 1) - (b.pos.x || b.pos.y ? 0 : 1)).forEach((a) => { (!a.pos.x && !a.pos.y && fixos.some((o) => enc(caixas.get(a.id), caixas.get(o.id))) ? soltos : fixos).push(a); });
  if (!soltos.length) return;
  const b = fixos.map((a) => caixas.get(a.id)).reduce((r, c) => [Math.min(r[0], c[0]), Math.min(r[1], c[1]), Math.max(r[2], c[2]), Math.max(r[3], c[3])]), folga = Math.max(60, esp * 4);
  levEmpacotar(soltos, b[2] + folga, b[1], 1e9, false); levMarcarSujo();
}
function levFolhaVizinhos() {
  const pav = levFolhaPav(); levFolha.viz = [];
  if (!pav) return;
  pav.ambientes.forEach((a) => {
    if (a.id === ed.orig.id || a.conjunto || a.modo === "foto" || (ed.amb && ed.amb.veio_de === a.id)) return;
    const d = levDesenhoDoAmbiente(a); if (d.pontos.length < 2) return;
    const pos = a.pos || { x: 0, y: 0 }, pts = d.pontos.map((p) => { const r = levFolhaGirar(levFolhaGiro(a), p); return levFolhaDoPav([r[0] + pos.x, r[1] + pos.y]); });
    levFolha.viz.push({ id: a.id, nome: a.nome, pts, fechado: !!d.fechado });
  });
  levEspelhosAplicar();                                                  // a porta do vizinho também aparece na parede em comum daqui
}
function levFolhaAbrir() { const pav = levFolhaPav(); if (pav) levFolhaSepararEmpilhados(pav); if (ed.orig.pos) ed.amb.pos = Object.assign({}, ed.orig.pos); ed.base0 = levFolhaOrigem(ed.amb); ed.veioDe = null; levFolhaVizinhos(); }
function levFolhaPintar(ctx) {
  if (!levFolha.viz.length) return;
  const esp = Math.max(2, lev.doc.espessura_parede * ed.esc);
  ctx.save(); ctx.setLineDash([]); ctx.lineCap = "butt"; ctx.lineJoin = "miter"; ctx.textAlign = "center";
  levFolha.viz.forEach((v) => {
    ctx.beginPath(); v.pts.forEach((p, k) => { const [x, y] = levDesTela(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (v.fechado) { ctx.closePath(); ctx.fillStyle = "rgba(156,138,110,.07)"; ctx.fill(); }
    ctx.strokeStyle = "rgba(85,85,85,.38)";
    if (v.fechado) {                                                  // parede para FORA da face (como a do atual): a parede em comum fica uma só
      ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); v.pts.forEach((p, k) => { const [x, y] = levDesTela(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.clip("evenodd");
      ctx.beginPath(); v.pts.forEach((p, k) => { const [x, y] = levDesTela(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.lineWidth = esp * 2; ctx.stroke(); ctx.restore();
    } else { ctx.lineWidth = esp; ctx.stroke(); }
    const c = v.pts.reduce((t, p) => [t[0] + p[0] / v.pts.length, t[1] + p[1] / v.pts.length], [0, 0]), [cx, cy] = levDesTela(c[0], c[1]);
    ctx.font = "600 13px Jost, sans-serif"; const nome = v.nome + " ›", larg = Math.max(64, ctx.measureText(nome).width + 24);
    v.caixa = { x: cx, y: cy, w: larg };                              // o NOME troca com um toque; área e paredes, com dois
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - larg / 2, cy - 15, larg, 30, 15); else ctx.rect(cx - larg / 2, cy - 15, larg, 30);
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = "#6f6b62"; ctx.stroke();
    ctx.fillStyle = "#3d3a34"; ctx.textBaseline = "middle"; ctx.fillText(nome, cx, cy + 1);
  });
  ctx.restore();
}
const levFolhaCantos = () => levFolha.viz.flatMap((v) => v.pts);
function levFolhaVizinhoEm(w) {                                          // a etiqueta com o nome do vizinho
  const [x, y] = levDesTela(w[0], w[1]);
  return levFolha.viz.find((v) => v.caixa && Math.abs(x - v.caixa.x) <= v.caixa.w / 2 + 4 && Math.abs(y - v.caixa.y) <= 22) || null;
}
// Vizinho sob o ponto (área ou parede, com a espessura para fora), nunca o que é do ambiente aberto.
function levFolhaVizinhoSob(w) {
  const raio = 20 / ed.esc, esp = (lev.doc && lev.doc.espessura_parede) || 15;
  return levFolhaVizinhoEm(w) || levFolha.viz.find((v) => (v.fechado && levDentro(w, v.pts))
    || v.pts.some((p, k) => (v.fechado || k + 1 < v.pts.length) && levDesDistSeg(w, p, v.pts[(k + 1) % v.pts.length]) < Math.max(raio * 0.8, esp))) || null;
}
function levFolhaEhMeu(w) {
  const a = ed.amb, raio = 20 / ed.esc, pts = levDesPontosGeo();
  return (a.fechado && levDentro(w, pts)) || pts.some((p) => Math.hypot(p[0] - w[0], p[1] - w[1]) < raio) || a.cantos.some((_, i) => { const s = levDesParedeSeg(i); return s && levDesDistSeg(w, s[0], s[1]) < raio; })
    || !!levDesPinoEm(w) || !!(a.fechado && levDivEm(w, raio * 0.7)) || !!levDesVaoEm(w, raio)                          // arco/folha da própria porta abre por cima do vizinho
    || (ed.selos || []).some((l) => { const [x, y] = levDesTela(w[0], w[1]); return Math.hypot(x - l.x, y - l.y) < 18; });
}
// Toque num vizinho, em QUALQUER ferramenta (10/12/2026): no nome entra na hora; na área ou na parede, dois toques. O 1º toque não cria canto, ponto nem abertura.
// Devolve true quando o toque era do vizinho (nada mais acontece com ele). Dedo/palma em aparelho com caneta nem chegam aqui.
function levFolhaToqueVizinho(w, rot, px, py) {
  const agora = Date.now(), t = ed.vizTrocou;
  if (t && agora - t.em < 600 && Math.hypot(px - t.x, py - t.y) < 40) return true;          // o 2º toque de quem tocou duas vezes no nome: já entrou
  if (!levFolha.viz.length || ed.retMode || rot) return false;
  const v = !levFolhaEhMeu(w) && levFolhaVizinhoSob(w);
  if (!v) { ed.vizToque = null; return false; }
  const nome = ed.toqueCurto && levFolhaVizinhoEm(w) === v && levFolhaVizinhoEm(levDesMundo(...ed.toqueCurto)) === v;
  const antes = ed.vizToque, duplo = ed.toqueLeve && antes && antes.id === v.id && agora - antes.em < 700;
  if (!nome && !duplo) { ed.vizToque = ed.toqueLeve ? { id: v.id, em: agora } : null; avisar(`Toque duas vezes para editar ${v.nome}. Nada foi criado.`); return true; }
  ed.vizToque = null;
  levFolhaTrocar(v.id, "Agora editando " + v.nome + "."); ed.vizTrocou = { em: agora, x: px, y: py };
  return true;
}
// Passa a editar outro ambiente da mesma folha sem tirar nada do lugar na tela. O atual fica como rascunho (nada se perde nem é finalizado sozinho).
function levFolhaTrocar(id, aviso) {
  const alvo = levAchar(id); if (!alvo) return false;
  if (lev.local.rasc[ed.orig.id]) { levDesGuardar(); levMarcarSujo(); }
  clearTimeout(ed.tmSinc);
  levFolha.hist[ed.orig.id] = { hist: ed.hist, fut: ed.fut, veioDe: ed.veioDe, texto: levDesSnap() };
  const vista = { esc: ed.esc, ox: ed.ox, oy: ed.oy }, g1 = levFolhaGiro(ed.orig), zero = levFolhaParaPav([0, 0]), livre = ed.livre, usaCaneta = ed.usaCaneta, tool = ed.tool;
  const cv = document.getElementById("levd-cv"), topo = cv ? cv.getBoundingClientRect().top : 0;
  if (ed.dd) { ed.dd.desmontarBarra(); ed.dd = null; }
  lev.amb = id; levDesAbrir(alvo.amb);
  const h = levFolha.hist[id]; if (h && h.texto === levDesSnap()) { ed.hist = h.hist; ed.fut = h.fut; ed.veioDe = h.veioDe; }      // só vale se o desenho está como foi deixado
  ed.livre = livre; ed.usaCaneta = usaCaneta; if (["mover", "canto", "vao", "divisoria"].includes(tool)) ed.tool = tool;      // a borracha não vai junto: lá apagaria sem querer
  if (levFolhaGiro(ed.orig) === g1) {
    const d = levFolhaDoPav(zero);
    levDesFerramentas();                                                  // a altura das barras muda o topo do papel: medir depois delas
    ed.esc = vista.esc; ed.ox = vista.ox - d[0] * vista.esc; ed.oy = vista.oy - d[1] * vista.esc + topo - document.getElementById("levd-cv").getBoundingClientRect().top;
  } else levDesFerramentas();
  levDesPintar(); if (aviso) avisar(aviso);
  return true;
}
// A origem do desenho muda quando o contorno fecha (passa a ser o 1º canto) ou quando o 1º canto de um fechado anda: `pos` absorve a diferença e nada sai do lugar na folha.
const levFolhaOrigem = (a) => (a.fechado && a.cantos.length ? a.cantos[0].slice(0, 2) : [0, 0]);
function levFolhaRebasear() {
  const o = levFolhaOrigem(ed.amb), d = [o[0] - ed.base0[0], o[1] - ed.base0[1]]; ed.base0 = o;
  if (!d[0] && !d[1]) return;
  const p = levFolhaParaPav(d); levFolhaPos(p[0], p[1]);
  levFolhaMoverSoltos(ed.amb, -d[0], -d[1]);
  ed.ox += d[0] * ed.esc; ed.oy += d[1] * ed.esc;
  levFolhaVizinhos();
}
// Tudo que tem coordenada PRÓPRIA (não preso a parede) anda junto quando a origem muda, para continuar no mesmo lugar em relação às paredes (`mover_soltos` do Arq).
function levFolhaMoverSoltos(a, dx, dy) {
  const r1 = (v) => Math.round(v * 10) / 10, andar = (q) => { if (q && q.x != null && q.y != null) { q.x = r1(q.x + dx); q.y = r1(q.y + dy); } };
  (a.divisorias || []).forEach((d) => [d.a, d.b].forEach((an) => { if (an.p == null) andar(an); }));
  ["estrutura", "objetos", "niveis", "comodos"].forEach((campo) => (a[campo] || []).forEach(andar));
  (a.pinos || []).forEach((q) => { if (q.parede == null) andar(q); });
  (a.projecoes || []).forEach((q) => { andar(q.a); andar(q.b); });
  (a.escadas || []).forEach((q) => andar(q.pos));
  andar(a.fundo);
  (a.anexo_traco || []).forEach((p) => p.forEach((q) => { q[0] = r1(q[0] + dx); q[1] = r1(q[1] + dy); }));
  (a.zonas_pd || []).forEach((z) => { z.poligono = (z.poligono || []).map(([x, y]) => [r1(x + dx), r1(y + dy)]); });
}
// Fechou ao lado de um vizinho: encosta a parede em comum (mesma regra da planta do pavimento).
function levFolhaEncaixar() {
  const pav = levFolhaPav(); if (!pav || !ed.amb.fechado || !levFolha.viz.length) { levFolhaVizinhos(); return; }
  const w0 = levFolhaParaPav([0, 0]);
  ed.orig.pos = Object.assign({ x: 0, y: 0, giro: 0 }, ed.orig.pos); levEncaixar(pav, ed.orig);
  const d = levFolhaDesgirar(levFolhaGiro(ed.orig), [ed.orig.pos.x - w0[0], ed.orig.pos.y - w0[1]]);
  if (Math.abs(d[0]) < 0.05 && Math.abs(d[1]) < 0.05) { levFolhaVizinhos(); return; }
  levFolhaPos(ed.orig.pos.x, ed.orig.pos.y);
  ed.ox += d[0] * ed.esc; ed.oy += d[1] * ed.esc;                       // os vizinhos ficam parados na tela; o ambiente é que encosta
  levFolhaVizinhos(); levDesGuardar(); levDesPintar();
}
function levFolhaNomeLivre(pav) {                                        // único no PROJETO inteiro: o Dudoo do computador casa ambiente apagado pelo nome
  const usados = new Set(lev.doc.pavimentos.flatMap((p) => p.ambientes.map((a) => a.nome.toLowerCase()))); let n = pav.ambientes.length + 1; while (usados.has(`ambiente ${n}`)) n++; return `Ambiente ${n}`;
}
// Risco que não encosta no contorno atual vira um ambiente novo. Riscar nunca passa para um vizinho (08/12/2026: a mão trocava de ambiente). Devolve true quando resolveu.
function levFolhaRiscoSolto(g, rastro) {
  const pav = levFolhaPav(); if (!pav) return false;
  const rc = document.getElementById("levd-cv").getBoundingClientRect(), tela = (c) => { const [x, y] = levDesTela(c[0], c[1]); return [x + rc.left, y + rc.top]; };
  const mundo = rastro.map((p) => levDesMundo(p[0], p[1])), a = ed.amb;
  const dentro = (poli) => mundo.filter((w) => levDentro(w, poli)).length > mundo.length * 0.6;
  if (a.fechado && dentro(levDesPontosGeo())) return false;               // risco dentro do próprio ambiente: não é outro cômodo
  for (const v of levFolha.viz) {
    if (v.fechado) { if (dentro(v.pts)) { levDesTracoRecusado(`Esse risco está dentro de ${v.nome}: toque duas vezes nele para editar. Nada foi criado.`); return true; } continue; }
    const em = levTracoEmenda(rastro, [{ lado: "ini", p: tela(v.pts[0]) }, { lado: "fim", p: tela(v.pts[v.pts.length - 1]) }], "fim");
    if (!em) continue;
    levDesTracoRecusado(`Para continuar ${v.nome}, toque primeiro duas vezes nele (ou no nome). Nada foi criado.`);
    return true;
  }
  const proprios = levDesPontosGeo().map(tela), t = levTracoParedes(rastro, { esc: ed.esc, livre: ed.livre, cantos: proprios.concat(levFolhaCantos().map(tela)) });
  if (!t) { levDesTracoRecusado("Traço curto demais: nada foi criado. Risque uma parede inteira."); return true; }
  if (t.v.length < 3) return levAnexoGuardar(g, (ed.amb.anexo_traco || []).concat([mundo]));
  const novas = t.v.slice(1).map((q, k) => [t.v[k], q]).concat(t.fecha ? [[t.v[t.v.length - 1], t.v[0]]] : []);
  if (levTracoConfere(novas, rastro).inventada) { levDesTracoRecusado("Não deu para ler esse traço sem inventar parede: nada foi criado. Risque de novo, mais reto."); return true; }
  const w = t.v.map((p) => levDesMundo(p[0], p[1]).map(Math.round));
  if (!ed.livre) t.ang.forEach((g0, k) => { if (Math.round(g0) % 90 || k + 1 >= w.length) return; const e = Math.round(g0) % 180 === 0 ? 1 : 0; w[k + 1][e] = w[k][e]; });
  if (t.fecha && !ed.livre && !(Math.round(t.ang[t.ang.length - 1]) % 90)) { const e = Math.round(t.ang[t.ang.length - 1]) % 180 === 0 ? 1 : 0; w[0][e] = w[w.length - 1][e]; }
  levDesTintaApagar();
  levFolhaNovoAmbiente(w, !!t.fecha, [], true);
  return true;
}
// Um ambiente novo nasce na folha (risco solto ou anexo): pontos nas coordenadas do desenho atual. Logo em seguida pergunta qual ambiente do projeto é.
function levFolhaNovoAmbiente(w, fechado, vaos, encaixar) {
  const pav = levFolhaPav(), c0 = w[0], lugar = levFolhaParaPav(c0), novo = levNovoAmb(levFolhaNomeLivre(pav)), origem = ed.orig.id, giro = levFolhaGiro(ed.orig);
  novo.pos = { x: levFolhaR(lugar[0]), y: levFolhaR(lugar[1]), giro };
  pav.ambientes.push(novo); levFolha.novos.add(novo.id); levMarcarSujo();
  levFolhaTrocar(novo.id);
  const antes = levDesSnap();
  ed.amb.cantos = w.map((p) => [p[0] - c0[0], p[1] - c0[1]]); ed.amb.paredes = ed.amb.cantos.map(() => levNovaParede()); ed.amb.vaos = vaos || []; ed.amb.fechado = fechado; ed.veioDe = origem;
  levDesMudou(antes); if (encaixar) levFolhaEncaixar(); else levFolhaVizinhos();
  levDesFerramentas(); levDesPintar();
  avisar(`${novo.nome} criado ao lado. Diga qual ambiente é.`);
  const id = novo.id; setTimeout(() => { if (ed.orig && ed.orig.id === id) levFolhaEscolher(); }, 250);      // depois do toque acabar, para ele não cair num botão da ficha
}
// Desfazer que esvazia um ambiente recém-criado pelo risco: ele deixa de existir e a tela volta ao anterior.
function levFolhaDesfez() {
  const id = ed.orig.id; if (!levFolha.novos.has(id) || ed.amb.cantos.length || !ed.veioDe || !levAchar(ed.veioDe)) return;
  const volta = ed.veioDe; levFolhaTrocar(volta); levFolhaRemover(id); levFolhaVizinhos(); levDesPintar();
}
function levFolhaRemover(id) {
  const f = levAchar(id); if (!f) return;
  levAnotarRemovido(f.pav, f.amb);
  f.pav.ambientes = f.pav.ambientes.filter((x) => x.id !== id); levRascApagar(id); levFolha.novos.delete(id); levMarcarSujo();
}
// ------------------------------------------------------------------ qual ambiente do projeto é este desenho (botão do nome, no alto)
const LEV_FOLHA_DESENHO = "cantos paredes vaos zonas_pd escadas pinos anotacoes divisorias projecoes niveis comodos objetos estrutura cortes fundo geral_x geral_y diagonais estimadas calculadas espessura_parede".split(" ");
function levFolhaEscolher() {
  const pav = levFolhaPav(), atual = ed.orig; if (!pav) return;
  const vazio = (x) => x.id !== atual.id && !x.conjunto && x.modo !== "foto" && levSemDesenho(x);      // já desenhado nunca é sobrescrito
  const vazios = [pav, ...lev.doc.pavimentos.filter((p) => p !== pav)].flatMap((p) => p.ambientes.filter(vazio).map((x) => [x.id, p === pav ? x.nome : `${x.nome} · ${p.nome}`]));
  levForm("Qual ambiente é este?", [
    { k: "alvo", rot: vazios.length ? "Ambiente do projeto ainda sem desenho" : "Nenhum outro ambiente do projeto sem desenho", v: "", op: [["", "Criar um novo (nome abaixo)"], ...vazios] },
    { k: "nome", rot: "Nome do novo", v: atual.nome },
  ], "Salvar", (r) => {
    if (r.alvo) {
      const f = levAchar(r.alvo); if (!f) return;
      if (f.pav !== pav) { f.pav.ambientes = f.pav.ambientes.filter((x) => x !== f.amb); pav.ambientes.push(f.amb); }      // o cômodo é deste pavimento: o vazio vem para cá
      return levFolhaPassarPara(r.alvo);
    }
    const nome = (r.nome || "").trim(); if (!nome) { avisar("Escreva o nome."); return false; }
    if (pav.ambientes.some((x) => x.id !== atual.id && x.nome.toLowerCase() === nome.toLowerCase())) { avisar("Já existe um ambiente com esse nome neste pavimento."); return false; }
    atual.nome = nome; ed.amb.nome = nome; if (lev.local.rasc[atual.id]) levDesGuardar(); levMarcarSujo(); levFolhaNomeNaBarra(); levDesPintar();
  });
}
function levFolhaNomeNaBarra() { const el = document.querySelector("#levd .levd-nome"); if (el) el.textContent = ed.amb.nome + " ▾"; }
// o desenho passado para outro ambiente só sai da origem quando o destino é finalizado (descartar o destino não perde nada)
function levFolhaSoltarOrigem(a) {
  const id = a.veio_de; delete a.veio_de; const f = id && levAchar(id); if (!f || (a.cantos || []).length < 2) return;
  const o = f.amb; levRascApagar(id); if (levSemDesenho(o)) return;
  LEV_FOLHA_DESENHO.forEach((k) => { if (Array.isArray(o[k])) o[k] = []; }); o.finalizado = false; o.desenho_apagado = levAgora(); o.pos = { x: 0, y: 0, giro: 0 };
}
// leva o desenho para o ambiente escolhido (que estava vazio); o de origem some se foi criado pelo risco, senão volta a ficar sem desenho quando o destino for finalizado
function levFolhaPassarPara(id) {
  const alvo = levAchar(id); if (!alvo || !levSemDesenho(alvo.amb)) return;
  const origem = ed.orig, era = levFolha.novos.has(origem.id), rasc = levClone(alvo.amb);
  levDesLembrarAbertura(id, alvo.amb);
  LEV_FOLHA_DESENHO.forEach((k) => { if (ed.amb[k] !== undefined) rasc[k] = levClone(ed.amb[k]); });
  rasc.pe_direito = alvo.amb.pe_direito || ed.amb.pe_direito || null; rasc.fechado = ed.amb.fechado; rasc.finalizado = false; rasc.modo = "desenho";
  rasc.pos = Object.assign({}, origem.pos); alvo.amb.pos = Object.assign({}, origem.pos);
  lev.local.rasc[id] = rasc;
  if (era) { levFolhaRemover(origem.id); levFolha.novos.add(id); }
  else rasc.veio_de = origem.id;
  levMarcarSujo();
  ed.orig = alvo.amb; ed.amb = levClone(rasc); lev.amb = id; ed.hist = []; ed.fut = []; ed.veioDe = null;
  levFolhaVizinhos(); levFolhaNomeNaBarra(); levDesFerramentas(); levDesPintar(); levDesPainel();
  avisar("Desenho passado para " + alvo.amb.nome + ".");
}
// ------------------------------------------------------------------ Finalizar: grava também os outros desenhados nesta folha
function levFolhaPendentesDeGravar() { const pav = levFolhaPav(); return pav ? pav.ambientes.filter((a) => a.id !== ed.orig.id && (levFolha.novos.has(a.id) || (a.cantos || []).length < 3) && lev.local.rasc[a.id] && (lev.local.rasc[a.id].cantos || []).length >= 3) : []; }      // 15/12/2026: também o que já tinha rascunho de antes (Suíte 03 ficou rascunho porque só os criados nesta sessão eram oferecidos)
function levFolhaAindaRascunho() { const pav = levFolhaPav(); return pav ? pav.ambientes.filter((a) => a.id !== ed.orig.id && lev.local.rasc[a.id] && (lev.local.rasc[a.id].cantos || []).length >= 3 && (a.cantos || []).length < 3).map((a) => a.nome) : []; }
function levFolhaGravarOutros(lista) {
  lista.forEach((alvo) => {
    const r = levClone(lev.local.rasc[alvo.id]), pos = alvo.pos, nome = alvo.nome;
    delete r.fechado; r.finalizado = true; ["_em", "_h", "_env", "_sent", "anexo_traco"].forEach((k) => delete r[k]); levFolhaSoltarOrigem(r);
    Object.keys(alvo).forEach((k) => delete alvo[k]); Object.assign(alvo, r, { pos, nome });
    levRascApagar(alvo.id); levFolha.novos.delete(alvo.id);
  });
  levMarcarSujo();
}
