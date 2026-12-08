/* Dudoo Web — LEVANTAMENTO: a lixeira como BORRACHA (07/12/2026, Eduardo). Passando a caneta (ou arrastando o mouse), tudo que ela toca fica marcado em vermelho e sai ao soltar.
   O toque simples continua como antes. O dedo só move o papel. Um desfazer devolve a passada inteira. O que guarda trabalho (detalhe com fotos/desenho/texto, parede com aberturas,
   pontos ou detalhes, o contorno todo) é perguntado ao soltar. Só o ambiente aberto é apagado, nunca os vizinhos. */
"use strict";

const LEV_BORRACHA = { raio: 12, passo: 6, aviso: 7000 };             // px de tela

function levBorrachaNova(e) { return { tipo: "borracha", mexeu: false, ultimo: [e.clientX, e.clientY], fila: [[e.clientX, e.clientY]], marcas: new Map(), comAbertura: new Set() }; }

// a mesma escolha do toque (levDesAlvoApagar), sem as etiquetas (passar por cima do nome não é tocar na parede) e com a zona só pela borda (atravessar a área não a apaga)
function levBorrachaAlvo(w) {
  const raio = LEV_BORRACHA.raio / ed.esc, al = levDesAlvoApagar(w, -9999, -9999, raio);
  if (!al || al.campo !== "zonas_pd") return al;
  const z = ed.amb.zonas_pd.find((q) => q.id === al.id), p = z && z.poligono;
  return p && p.some((v, k) => levDesDistSeg(w, v, p[(k + 1) % p.length]) < raio) ? al : null;
}
function levBorrachaChave(al) {
  const a = ed.amb;
  if (al.k === "parede") return a.paredes[al.i];                       // o próprio objeto da parede: o índice muda quando outra sai
  if (al.k === "risco") return a.anotacoes[al.j];
  return al.v ? al.v : al.campo + ":" + al.id;
}
function levBorrachaMarcar(g, w) {
  const al = levBorrachaAlvo(w); if (!al) return;
  const a = ed.amb;
  // sobre uma abertura sai só a abertura: a parede (ou divisória) dela não vai junto no mesmo gesto
  if (al.k === "vao") { const p = a.paredes[al.v.parede]; g.comAbertura.add(p); g.marcas.delete(p); }
  if (al.k === "divvao") { const c = "divisorias:" + al.d.id; g.comAbertura.add(c); g.marcas.delete(c); }
  const chave = levBorrachaChave(al);
  if (chave == null || g.comAbertura.has(chave) || g.marcas.has(chave)) return;
  g.marcas.set(chave, Object.assign({ onde: w.slice() }, al));
  levBorrachaDestacar(g, g.marcas.get(chave));
}
function levBorrachaAndar(g, e) {
  const juntos = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  (juntos.length ? juntos : [e]).forEach((c) => g.fila.push([c.clientX, c.clientY]));
  if (!g.mexeu) return;
  g.fila.forEach(([x, y]) => {                                          // entre um evento e outro: passada rápida não pula item
    const [x0, y0] = g.ultimo, n = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / LEV_BORRACHA.passo));
    levBorrachaRastro(g, x0, y0, x, y);
    for (let k = 0; k <= n; k++) levBorrachaMarcar(g, levDesMundo(x0 + (x - x0) * k / n, y0 + (y - y0) * k / n));
    g.ultimo = [x, y];
  });
  g.fila.length = 0;
}

// destaque e rastro no canvas da tinta (o desenho não é repintado a cada movimento)
function levBorrachaCtx(g) {
  if (g.ctx) return g.ctx;
  const cv = document.getElementById("levd-cv"), el = document.getElementById("levd-tinta"), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, ctx = el.getContext("2d");
  if (el.width !== cv.width || el.height !== cv.height) { el.width = cv.width; el.height = cv.height; }
  el.style.left = cv.offsetLeft + "px"; el.style.top = cv.offsetTop + "px"; el.style.width = r.width + "px"; el.style.height = r.height + "px";
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  el.dataset.tinta = "1"; g.ctx = ctx; g.origem = r;
  return ctx;
}
function levBorrachaRastro(g, x0, y0, x1, y1) {
  const ctx = levBorrachaCtx(g), r = g.origem;
  ctx.save(); ctx.lineCap = "round"; ctx.lineWidth = LEV_BORRACHA.raio * 2; ctx.strokeStyle = "rgba(120,120,120,.16)"; ctx.beginPath(); ctx.moveTo(x0 - r.left, y0 - r.top); ctx.lineTo(x1 - r.left, y1 - r.top); ctx.stroke(); ctx.restore();
}
function levBorrachaForma(al) {                                          // pontos (cm) que desenham o contorno do item marcado
  const a = ed.amb;
  if (al.k === "parede") return levDesParedeSeg(al.i);
  if (al.k === "vao") { const s = levDesParedeSeg(al.v.parede), c = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1; return levIntervalo(al.v, c).map((d) => [s[0][0] + (s[1][0] - s[0][0]) * d / c, s[0][1] + (s[1][1] - s[0][1]) * d / c]); }
  if (al.k === "divvao") { const l = levDivVaoLimites(al.d, al.v); return l && [l.ini, l.fim].map((d) => [l.s[0][0] + l.ux * d, l.s[0][1] + l.uy * d]); }
  if (al.k !== "item") return null;
  const q = (a[al.campo] || []).find((x) => x.id === al.id); if (!q) return null;
  if (al.campo === "divisorias") return levDivSeg(q);
  if (al.campo === "projecoes") return [[q.a.x, q.a.y], [q.b.x, q.b.y]];
  if (al.campo === "objetos" || al.campo === "estrutura") { const c = levObjCantos(q); return c.concat([c[0]]); }
  if (al.campo === "zonas_pd") return q.poligono.concat([q.poligono[0]]);
  return null;
}
function levBorrachaDestacar(g, al) {
  const ctx = levBorrachaCtx(g), forma = levBorrachaForma(al);
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(179,38,30,.8)"; ctx.lineWidth = 7; ctx.beginPath();
  if (forma) forma.forEach((p, k) => { const [x, y] = levDesTela(p[0], p[1]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  else { const [x, y] = levDesTela(al.onde[0], al.onde[1]); ctx.arc(x, y, 16, 0, 7); }
  ctx.stroke(); ctx.restore();
}

// o que não sai calado: devolve o texto da pergunta ou "" (sai direto)
function levBorrachaPergunta(al, paredes, total) {
  const a = ed.amb;
  if (al.campo === "pinos") { const p = a.pinos.find((x) => x.id === al.id); const n = (p.fotos || []).length; return n || (p.desenho || []).length || p.obs ? `o detalhe D${p.numero}${n ? ` (${n} foto(s))` : ""}` : ""; }
  if (al.k !== "parede") return "";
  const i = al.i, nv = a.vaos.filter((v) => v.parede === i).length, np = ((a.paredes[i] || {}).pontos || []).length, nd = (a.pinos || []).filter((q) => q.parede === i).length, ndv = (a.divisorias || []).filter((d) => d.a.p === i || d.b.p === i).length;
  if (paredes === total) return `a parede ${LEV_PAR}${i + 1} (o contorno inteiro do ambiente)`;
  if (!nv && !np && !nd && !ndv) return "";
  return `a parede ${LEV_PAR}${i + 1} com ${[nv && nv + " abertura(s)", np && np + " ponto(s)", nd && nd + " detalhe(s)", ndv && ndv + " divisória(s)"].filter(Boolean).join(", ")}`;
}
function levBorrachaSoltar(g) {
  levDesTintaApagar();
  let marcas = [...g.marcas.values()];
  if (!marcas.length) { levDesPintar(); return; }
  const a = ed.amb, antes = JSON.stringify(a), paredes = marcas.filter((m) => m.k === "parede").length, total = a.fechado ? a.cantos.length : Math.max(0, a.cantos.length - 1);
  const guardadas = marcas.map((m) => ({ m, texto: levBorrachaPergunta(m, paredes, total) })).filter((x) => x.texto);
  if (guardadas.length && !confirm(`Apagar também ${guardadas.map((x) => x.texto).join("; ")}?\n\nCancelar mantém o que está nesta lista e apaga só o resto.`)) marcas = marcas.filter((m) => !guardadas.some((x) => x.m === m));
  if (!marcas.length) { levDesPintar(); return; }
  const hist = ed.hist.slice(), riscos = new Set(), objParede = [];
  marcas.forEach((m) => {
    if (m.k === "parede") objParede.push(a.paredes[m.i]);
    else if (m.k === "risco") riscos.add(a.anotacoes[m.j]);
  });
  let n = 0;
  marcas.forEach((m) => {
    if (m.k === "vao") { a.vaos = a.vaos.filter((v) => v !== m.v); n++; }
    else if (m.k === "divvao") { m.d.vaos = m.d.vaos.filter((v) => v !== m.v); n++; }
    else if (m.k === "item") { a[m.campo] = a[m.campo].filter((q) => q.id !== m.id); n++; }
  });
  if (riscos.size) { a.anotacoes = a.anotacoes.filter((it) => !riscos.has(it)); n += riscos.size; }
  objParede.forEach((p) => { const i = ed.amb.paredes.indexOf(p); if (i < 0 || !levDesParedeSeg(i)) return; levDesRemoverParede(i); n++; });
  if (!n) { levDesPintar(); return; }
  levDesMudou(antes);
  ed.hist = hist.concat([antes]).slice(-60); ed.fut = [];               // um desfazer devolve tudo o que a passada apagou
  levDesFerramentas(); levDesPintar();
  levBorrachaAviso(n);
}
function levBorrachaAviso(n) {
  const raiz = document.getElementById("levd"); if (!raiz) return;
  let el = document.getElementById("levd-apagou");
  if (!el) {
    el = document.createElement("div"); el.id = "levd-apagou"; raiz.appendChild(el);
    el.addEventListener("click", (ev) => { if (!ev.target.closest("button")) return; el.hidden = true; const b = raiz.querySelector('[data-levd="desfaz"]'); if (b) b.click(); });
  }
  el.innerHTML = `<span>${n === 1 ? "1 item apagado" : n + " itens apagados"}</span><button class="btn peq" type="button">Desfazer</button>`;
  el.hidden = false; clearTimeout(levBorrachaAviso.t); levBorrachaAviso.t = setTimeout(() => { el.hidden = true; }, LEV_BORRACHA.aviso);
}
