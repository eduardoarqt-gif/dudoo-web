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
function levEsqGrupos() {                                              // [{ chave, codigo, nome, largura, altura, peitoril, material, qtd, ambientes }] na ordem do 1º aparecimento
  const oficiais = lev.doc.codigos_esquadrias || {}, grupos = new Map();
  levEsqAmbientes().forEach((a) => levEsqVaosDoAmbiente(a).forEach((v) => {
    const d = levDadosUtil2000(v); if (!d) return;
    let g = grupos.get(d.chave); if (!g) { g = Object.assign({ qtd: 0, ambientes: [], codigo: oficiais[d.chave] || "" }, d); grupos.set(d.chave, g); }
    g.qtd++; if (!g.ambientes.includes(a.nome)) g.ambientes.push(a.nome);
  }));
  const lista = [...grupos.values()], usados = (pre) => lista.map((g) => g.codigo).filter((c) => c && new RegExp(`^${pre}\\d+$`).test(c)).map((c) => parseInt(c.slice(pre.length), 10));
  lista.forEach((g) => { if (g.codigo) return; const pre = LEV_ESQ_PREFIXO[g.cat], mx = Math.max(0, ...usados(pre)); g.codigo = pre + (mx + 1); });
  return lista;
}
function levCodigoDoVao(v) { const d = levDadosUtil2000(v); if (!d) return ""; const g = levEsqGrupos().find((x) => x.chave === d.chave); return g ? g.codigo : ""; }
const levEsqOrdem = (g) => ({ c: 0, a: 1, b: 2 }[g.cat] * 1000 + parseInt(g.codigo.replace(/\D/g, ""), 10));

// Etiqueta (círculo com o código) ao lado de cada abertura, na planta do desenho
function levEsqPintarCodigos(ctx) {
  const a = ed.amb; if (!a) return;
  ed.selos = [];                                                         // onde ficou cada selo (a lixeira acerta a abertura por ele)
  const grupos = levEsqGrupos(), cod = (v) => { const d = levDadosUtil2000(v); const g = d && grupos.find((x) => x.chave === d.chave); return g ? g.codigo : ""; };
  const pts = a.fechado ? levDesPontosGeo() : a.cantos, vet = levDesVet(a), esp = (levEsp(a) || 15) * ed.esc;
  const tag = (x, y, txt) => { ctx.save(); ctx.font = "700 11px Jost, sans-serif"; ctx.textAlign = "center"; const r = Math.max(11, ctx.measureText(txt).width / 2 + 5); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#B3261E"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#1B1B1B"; ctx.fillText(txt, x, y + 4); ctx.restore(); };
  a.vaos.forEach((v) => {
    const s = levDesParedeSeg(v.parede), vt = vet && vet[v.parede], c = cod(v); if (!s || !vt || !c) return;
    const [ini, fim] = levIntervalo(v, vt.c), m = (ini + fim) / 2, p = [s[0][0] + vt.ux * m, s[0][1] + vt.uy * m], [x, y] = levDesTela(...p), nf = a.fechado && pts.length >= 3 ? levForaNormal(s, pts) : [vt.uy, -vt.ux];
    const d = esp + (v.abertura === "fora" ? 52 : 18);                   // porta para fora: as cotas ficam por dentro, o selo vai além delas
    tag(x - nf[0] * d, y - nf[1] * d, c); ed.selos.push({ vao: v.id, x: x - nf[0] * d, y: y - nf[1] * d });
  });
  (a.divisorias || []).forEach((d) => (d.vaos || []).forEach((v) => {
    const L = levDivVaoLimites(d, v), c = cod(v); if (!L || !c) return;
    const m = (L.ini + L.fim) / 2, [x, y] = levDesTela(L.s[0][0] + L.ux * m, L.s[0][1] + L.uy * m);
    tag(x - L.uy * (esp + 18), y + L.ux * (esp + 18), c); ed.selos.push({ vao: v.id, x: x - L.uy * (esp + 18), y: y + L.ux * (esp + 18) });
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
