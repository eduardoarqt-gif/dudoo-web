/* Código e quadro de esquadrias do levantamento (05/12/2026).
   Mesmo agrupamento do plugin Util2000 (ZWCAD): portas e janelas com o mesmo tipo, largura, altura, peitoril e material têm UM código (J1, P1, PJ1...), numerado na ordem em que aparecem.
   O código oficial é o do quadro de esquadrias do projeto no Dudoo (vem em lev.doc.codigos_esquadrias); enquanto o grupo não existe lá, o iPad numera igual ao que o Dudoo vai criar.
   Espelho de levantamentoobra.dados_util2000 / esquadrias_do_levantamento (Python): se mudar um, mude o outro (tests/test_levantamentoobra.py). */

function levDadosUtil2000(v) {
  const folhas = ["telescopica", "sincronizada", "movel", "fixa_correr_fixa", "fixa_correr"].includes(v.folhas) ? "correr" : v.folhas, n = Math.max(1, Math.round(v.n_folhas || 1)); let cat, nome, material;      // configurações de correr: para o Util2000 são "de correr"
  const duas = n >= 2;
  if (folhas === "moldura" && (v.tipo === "porta" || v.tipo === "janela")) { cat = v.tipo === "porta" ? "a" : "c"; nome = `Moldura de ${v.tipo}`; material = "Madeira"; }
  else if (folhas === "correr_sanfonada" && v.tipo === "janela") { cat = "c"; nome = `Janela de correr 2 folhas sanfonada ${duas ? "dupla" : "simples"}`; material = "Vidro"; }
  else if (v.tipo === "porta") { cat = "a"; nome = { correr: duas ? "Porta de correr 2 folhas" : "Porta de correr", externa: duas ? "Porta de correr 2 folhas externa" : "Porta de correr externa", embutida: "Porta de correr embutida", pivotante: "Porta pivotante", sanfonada: duas ? "Porta sanfonada dupla" : "Porta sanfonada simples" }[folhas] || (duas && folhas === "abrir" ? "Porta de abrir 2 folhas" : "Porta de abrir"); material = "Madeira Chapeada Interna"; }
  else if (v.tipo === "porta_janela") { cat = "b"; nome = folhas === "correr" ? `Porta Janela de correr ${n} folhas` : `Porta-janela ${n} folhas`; material = "Vidro"; }
  else if (v.tipo === "janela") { cat = "c"; nome = { correr: `Janela de correr ${n} folhas`, fixa: "Janela fixa", maxim_ar: "Janela max-ar", basculante: "Janela basculante", guilhotina: "Janela guilhotina", pivotante: "Janela pivotante", sanfonada: duas ? "Janela sanfonada dupla" : "Janela sanfonada simples" }[folhas] || "Janela de abrir"; material = "Vidro"; }
  else return null;
  const pe = v.tipo === "porta" ? 0 : Number(v.peitoril || 0);
  return { chave: `${cat}@${nome}@${Number(v.largura).toFixed(4)}@${Number(v.altura).toFixed(4)}@${pe}@${material}@`, cat, nome, largura: Number(v.largura), altura: Number(v.altura), peitoril: pe, material };
}
const LEV_ESQ_PREFIXO = { c: "J", a: "P", b: "PJ" };
function levEsqVaosDoAmbiente(a) { return [...(a.vaos || []), ...((a.divisorias || []).flatMap((d) => d.vaos || []))]; }
function levEsqAmbientes() {                                           // todos os ambientes do levantamento, com a versão em edição no lugar da salva
  const lista = []; (lev.doc.pavimentos || []).forEach((p) => p.ambientes.forEach((a) => { if (!a.conjunto) lista.push(ed && ed.amb && ed.orig && ed.orig.id === a.id ? ed.amb : (lev.local.rasc && lev.local.rasc[a.id]) || a); }));
  return lista;
}
// aberturas repetidas por causa da parede em comum (de todos os pavimentos)
function levEsqRepetidas() {
  const saida = new Map(); if (typeof levGemeas !== "function") return saida;
  const desenho = (a) => (ed && ed.amb && ed.orig && ed.orig.id === a.id ? ed.amb : (lev.local.rasc && lev.local.rasc[a.id]) || a);
  (lev.doc.pavimentos || []).forEach((p) => levGemeas(p, desenho).forEach((v, k) => saida.set(k, v)));
  return saida;
}
function levEsqGrupos() {                                              // [{ chave, codigo, nome, largura, altura, peitoril, material, qtd, ambientes }] na ordem do 1º aparecimento
  const oficiais = lev.doc.codigos_esquadrias || {}, grupos = new Map();
  const gem = levEsqRepetidas();
  levEsqAmbientes().forEach((a) => levEsqVaosDoAmbiente(a).forEach((v) => {
    const dona = gem.get(a.id + "|" + v.id), d = levDadosUtil2000(dona ? dona.vao : v); if (!d) return;
    let g = grupos.get(d.chave); if (!g) { g = Object.assign({ qtd: 0, ambientes: [], codigo: oficiais[d.chave] || "" }, d); grupos.set(d.chave, g); }
    if (!dona) g.qtd++; if (!g.ambientes.includes(a.nome)) g.ambientes.push(a.nome);          // porta/janela da parede em comum conta uma vez só
  }));
  const lista = [...grupos.values()], usados = (pre) => lista.map((g) => g.codigo).filter((c) => c && new RegExp(`^${pre}\\d+$`).test(c)).map((c) => parseInt(c.slice(pre.length), 10));
  lista.forEach((g) => { if (g.codigo) return; const pre = LEV_ESQ_PREFIXO[g.cat], mx = Math.max(0, ...usados(pre)); g.codigo = pre + (mx + 1); });
  return lista;
}
function levCodigoDoVao(v) { const dona = [...levEsqRepetidas()].find(([k]) => k.endsWith("|" + v.id)), d = levDadosUtil2000(dona ? dona[1].vao : v); if (!d) return ""; const g = levEsqGrupos().find((x) => x.chave === d.chave); return g ? g.codigo : ""; }
const levEsqOrdem = (g) => ({ c: 0, a: 1, b: 2 }[g.cat] * 1000 + parseInt(g.codigo.replace(/\D/g, ""), 10));

// o lugar mais perto do de costume que não cobre nada: primeiro desliza ao longo da parede, depois se afasta
function levSeloLugar(x, y, ux, uy, nx, ny, r, ocupados) {
  const livre = (px, py) => !ocupados.some((c) => Math.abs(c.x - px) * 2 < c.w + 2 * r + 2 && Math.abs(c.y - py) * 2 < c.h + 2 * r + 2);
  for (const fora of [0, 26, 52, 78]) for (const lado of [0, 26, -26, 52, -52, 78, -78]) { const px = x + ux * lado + nx * fora, py = y + uy * lado + ny * fora; if (livre(px, py)) return [px, py]; }
  return [x, y];
}
// Etiqueta (círculo com o código) ao lado de cada abertura, na planta do desenho
function levEsqPintarCodigos(ctx) {
  const a = ed.amb; if (!a) return;
  ed.selos = [];                                                         // onde ficou cada selo (a lixeira acerta a abertura por ele)
  const grupos = levEsqGrupos(), gem = levEsqRepetidas(), cod = (v) => { const dona = ed.orig && gem.get(ed.orig.id + "|" + v.id), d = levDadosUtil2000(dona ? dona.vao : v); const g = d && grupos.find((x) => x.chave === d.chave); return g ? g.codigo : ""; };
  const pts = a.fechado ? levDesPontosGeo() : a.cantos, vet = levDesVet(a), esp = (levEsp(a) || 15) * ed.esc;
  // o que já está escrito: cotas, nomes das paredes e dos vizinhos. A etiqueta fica junto da abertura, sem cobrir nada disso nem outra etiqueta (10/12/2026)
  const ocupados = (ed.rotulos || []).map((l) => ({ x: l.x, y: l.y, w: l.w || 30, h: 18 })).concat(ed.caixas || [], levFolha.viz.filter((v) => v.caixa).map((v) => ({ x: v.caixa.x, y: v.caixa.y, w: v.caixa.w, h: 30 })));
  const tag = (id, x, y, ux, uy, nx, ny, ax, ay, txt) => {          // (x,y) lugar de costume; u = ao longo da parede; n = para longe dela; (ax,ay) a abertura
    ctx.save(); ctx.font = "700 11px Jost, sans-serif"; ctx.textAlign = "center"; const r = Math.max(11, ctx.measureText(txt).width / 2 + 5);
    const [px, py] = levSeloLugar(x, y, ux, uy, nx, ny, r, ocupados);
    if (Math.hypot(px - x, py - y) > 20) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(px, py); ctx.strokeStyle = "rgba(179,38,30,.45)"; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#B3261E"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#1B1B1B"; ctx.fillText(txt, px, py + 4); ctx.restore();
    const caixa = { x: px, y: py, w: 2 * r, h: 2 * r }; ocupados.push(caixa); levCaixaGuardar(px, py, 2 * r, 2 * r); ed.selos.push({ vao: id, x: px, y: py });
  };
  a.vaos.forEach((v) => {
    const s = levDesParedeSeg(v.parede), vt = vet && vet[v.parede], c = cod(v); if (!s || !vt || !c) return;
    const [ini, fim] = levIntervalo(v, vt.c), m = (ini + fim) / 2, p = [s[0][0] + vt.ux * m, s[0][1] + vt.uy * m], [x, y] = levDesTela(...p), nf = a.fechado && pts.length >= 3 ? levForaNormal(s, pts) : [vt.uy, -vt.ux];
    const d = levEspP(a, v.parede) * ed.esc + (v.abertura === "fora" ? 52 : 18);                   // porta para fora: as cotas ficam por dentro, o selo vai além delas
    tag(v.id, x - nf[0] * d, y - nf[1] * d, vt.ux, vt.uy, -nf[0], -nf[1], x, y, c);
  });
  (a.divisorias || []).forEach((d) => (d.vaos || []).forEach((v) => {
    const L = levDivVaoLimites(d, v), c = cod(v); if (!L || !c) return;
    const m = (L.ini + L.fim) / 2, [x, y] = levDesTela(L.s[0][0] + L.ux * m, L.s[0][1] + L.uy * m);
    tag(v.id, x - L.uy * (esp + 18), y + L.ux * (esp + 18), L.ux, L.uy, -L.uy, L.ux, x, y, c);
  }));
}

// Quadro de esquadrias (folha): o mesmo que o Util2000 monta no CAD
function levQuadroEsquadrias() {
  const lista = levEsqGrupos().sort((x, y) => levEsqOrdem(x) - levEsqOrdem(y)), fmt = (n) => levFmt(Math.round(n * 10) / 10);
  const linhas = lista.map((g) => `<div class="card lev-card"><div class="linha"><div class="t"><b>${esc(g.codigo)}</b> · ${esc(g.nome)}</div><div class="mini">${g.qtd}×</div></div>
    <div class="mini">${fmt(g.largura)} × ${fmt(g.altura)} cm${g.peitoril ? ` · peitoril ${fmt(g.peitoril)}` : ""} · ${esc(g.material)} · área ${((g.largura * g.altura) / 10000).toFixed(2).replace(".", ",")} m²</div>
    <div class="mini">${esc(g.ambientes.join(", "))}</div></div>`).join("");
  abrirFolha("Quadro de esquadrias", lista.length ? linhas + '<div class="mini">Mesmo agrupamento do Util2000: tipo, medidas e material iguais = um código. A tabela no CAD sai pelo botão do Util2000 (u2_tabesq).</div>' : '<div class="mini">Ainda não há portas ou janelas medidas.</div>', "Fechar", () => true);
}
