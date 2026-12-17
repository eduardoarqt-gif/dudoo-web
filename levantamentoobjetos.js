// Objetos e elementos estruturais no levantamento (05/12/2026): retângulo com centro x,y, L x P x A e giro.
// OBJETO (ferramenta "Objeto"): móvel e equipamento, lista `amb.objetos`. ESTRUTURA (ferramenta "Estrutura"): pilar e viga, lista `amb.estrutura`, camadas próprias no DXF
// (ES-ARQ-ESTRUTURA-PILARES/-VIGAS; objetos em ES-MOB-MOVEIS/ES-MOB-ELETROS). Objeto: tocar no vazio cria. Estrutura é desenhada arrastando (abaixo). Tocar num item edita, arrastar move.
const LEV_OBJ_TIPOS = { movel: "Móvel", equip: "Equipamento" };
const LEV_EST_TIPOS = { pilar: "Pilar", viga: "Viga" };
const LEV_OBJ_COR = { movel: "#8a5a2b", equip: "#2f6f9f", pilar: "#333", viga: "#B35C00" };
const levObjLista = () => (ed.tool === "estrutura" ? "estrutura" : "objetos");
const levObjTipos = () => (ed.tool === "estrutura" ? LEV_EST_TIPOS : LEV_OBJ_TIPOS);
function levObjCantos(o) {
  const r = (o.giro || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), l = o.larg / 2, p = o.prof / 2;
  return [[-l, -p], [l, -p], [l, p], [-l, p]].map(([dx, dy]) => [o.x + dx * c - dy * s, o.y + dx * s + dy * c]);
}
function levObjDentro(o, w) {                                            // ponto no retângulo girado (com folga mínima de 12 px para dedo)
  const r = -(o.giro || 0) * Math.PI / 180, dx = w[0] - o.x, dy = w[1] - o.y, lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r), f = 12 / ed.esc;
  return Math.abs(lx) <= o.larg / 2 + f && Math.abs(ly) <= o.prof / 2 + f;
}
function levObjEm(w) { const l = ed.amb[levObjLista()] || []; for (let i = l.length - 1; i >= 0; i--) if (levObjDentro(l[i], w)) return l[i]; return null; }
function levObjPadrao(tipo) {                                            // L x P x A (cm) de partida
  const pd = ed.amb.pe_direito || 260;
  return { movel: { larg: 60, prof: 60, alt: 90, base: 0 }, equip: { larg: 60, prof: 60, alt: 90, base: 0 }, pilar: { larg: 20, prof: 20, alt: pd, base: 0 }, viga: { larg: 300, prof: 15, alt: 40, base: Math.max(0, pd - 40) } }[tipo];
}
function levObjDown(w) {                                                 // true se começou arrasto de um item existente
  const o = levObjEm(w); if (!o) return false;
  ed.arrasto = { tipo: "objmover", lista: levObjLista(), id: o.id, dx: o.x - w[0], dy: o.y - w[1], antes: levDesSnap(), mexeu: false }; return true;
}
function levObjMover(g, w) {
  const o = (ed.amb[g.lista] || []).find((q) => q.id === g.id); if (!o) return;
  o.x = Math.round(w[0] + g.dx); o.y = Math.round(w[1] + g.dy);
  if (g.lista === "estrutura") levEstEncostar(o);
  ed.cotasArr = levLivreCotas(g.lista, o.id);
  levDesPintar();
}
function levObjToque(w) {
  const o = levObjEm(w); if (o) { levObjEditar(o.id); return; }
  levObjEditar(null, [Math.round(w[0]), Math.round(w[1])]);
}
function levObjEditar(id, onde, qual, semente) {
  const a = ed.amb, lista = qual || levObjLista(), estr = lista === "estrutura", tipos = estr ? LEV_EST_TIPOS : LEV_OBJ_TIPOS; let o = (a[lista] || []).find((q) => q.id === id); const novo = !o;
  const tipo0 = tipos[estr ? ed.estTipo : ed.objTipo] ? (estr ? ed.estTipo : ed.objTipo) : Object.keys(tipos)[0];
  if (novo) o = Object.assign({ id: "ob" + levId(), tipo: tipo0, nome: "", x: onde[0], y: onde[1], giro: 0 }, levObjPadrao(tipo0), semente || {});
  const roda = (k, rot, v, min, max, padrao, un) => ({ k, rot, v, zero: true, roda: { min, max, passo: 1, passos: [1, 5, 10], padrao, ...(un ? { un } : {}) } });
  const viga = o.tipo === "viga", estimado = estr && o.confirmado === false;
  const medidas = estr ? [roda("l", viga ? "Comprimento" : "Largura", o.larg, 1, viga ? 3000 : 600, viga ? 300 : 20), roda("p", viga ? "Largura" : "Profundidade", o.prof, 1, 600, viga ? 15 : 20), roda("h", "Altura", o.alt, 0, 1000, viga ? 40 : 260),
    roda("b", viga ? "Do piso à face de baixo" : "Do piso", o.base || 0, 0, 1000, 0), roda("g", "Giro", o.giro || 0, 0, 359, 0, "°")]
    : [roda("l", "Largura (cm)", o.larg, 1, 1000, 60), roda("p", "Profundidade (cm)", o.prof, 1, 600, 60), roda("h", "Altura (cm)", o.alt || 0, 0, 400, 90), roda("b", "Altura do piso (cm; item suspenso)", o.base || 0, 0, 400, 0), roda("g", "Giro (graus)", o.giro || 0, 0, 359, 0, "°")];
  const itemDaLista = estr ? [] : [{ k: "m", rot: "Item (medidas típicas, para ajustar)", v: o.modelo || "", op: levCatalogoOpcoes(o.tipo, o.modelo) }, { html: '<button type="button" class="btn o peq" id="lf-cat">Editar lista</button>' }];
  levForm(novo ? "Novo objeto" : estr ? LEV_EST_TIPOS[o.tipo] || "Elemento estrutural" : "Objeto", [
    { k: "t", rot: "Tipo", v: o.tipo, op: Object.entries(tipos) },
    ...itemDaLista,
    { k: "n", rot: estr ? "Nome (opcional: P1, V1...)" : "Nome (opcional: sofá, geladeira...)", v: o.nome || "" },
    ...medidas,
    ...(estr ? [] : [{ html: `<label class="rot lev-conf"><input type="checkbox" id="lf-conferido" ${!novo && o.confirmado !== false ? "checked" : ""}> Medidas conferidas na obra (sem marcar, o item da lista sai com "?")</label>` }]),
    ...(estimado ? [{ html: '<div class="mini" style="margin-top:8px">Medidas do desenho (estimativa). Salvar confirma.</div>' }] : []),
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir") }]),
  ], "Salvar", (r) => {
    const antes = levDesSnap(), conferido = document.getElementById("lf-conferido");
    if (estr) { levEstRedimensionar(o, r.l || o.larg, r.p || o.prof); delete o.confirmado; }
    Object.assign(o, { tipo: r.t, nome: r.n || "", larg: r.l || o.larg, prof: r.p || o.prof, alt: r.h || null, base: r.b || 0, giro: ((r.g || 0) % 360 + 360) % 360 });
    if (!estr) {                                                          // medida típica não é medida levantada
      if (r.m) o.modelo = r.m; else delete o.modelo;
      if (conferido && !conferido.checked && o.modelo) o.confirmado = false; else delete o.confirmado;
    }
    if (novo) { a[lista] = a[lista] || []; a[lista].push(o); if (estr) ed.estTipo = o.tipo; else ed.objTipo = o.tipo; }
    levDesMudou(antes);
  });
  if (!novo) levLigarExcluir("Excluir este item?", () => levExcluirItem(ed.amb, lista, id));
  if (estr) return;
  const campo = (k) => document.getElementById("lf-" + k), tipo = campo("t"), item = campo("m"), nome = campo("n");
  if (tipo && item) tipo.addEventListener("change", () => { item.innerHTML = levCatalogoOpcoes(tipo.value).map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(""); item.value = ""; });
  if (item) item.addEventListener("change", () => {
    const i = levCatalogoItem(item.value); if (!i) return;
    if (nome) nome.value = i.nome;
    levRodaDefinir("l", i.l); levRodaDefinir("p", i.p); levRodaDefinir("h", i.a); levRodaDefinir("b", i.base || 0);
    const c = document.getElementById("lf-conferido"); if (c) c.checked = false;
  });
  const editar = document.getElementById("lf-cat");
  if (editar) editar.addEventListener("click", () => { const volta = { tipo: tipo ? tipo.value : o.tipo }; fecharFolha(); levCatalogoAbrir(() => levObjEditar(id, onde, qual, volta)); });
}
function levObjPintar(ctx) {
  const g = ed.arrasto, previa = g && g.tipo === "estnovo" && g.mexeu && g.res ? [Object.assign({ nome: "", confirmado: false }, g.res)] : [];
  const estr = [...(ed.amb.estrutura || []), ...previa], caminho = (o) => { ctx.beginPath(); levObjCantos(o).map((p) => levDesTela(p[0], p[1])).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  (ed.amb.objetos || []).forEach((o) => {
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = LEV_OBJ_COR[o.tipo] || "#333"; ctx.fillStyle = (LEV_OBJ_COR[o.tipo] || "#333") + "18"; caminho(o); ctx.fill(); ctx.stroke();
    const [cx, cy] = levDesTela(o.x, o.y), t = (o.nome || LEV_OBJ_TIPOS[o.tipo]) + " " + levFmt(o.larg) + "×" + levFmt(o.prof) + (o.confirmado === false ? "?" : "");
    ctx.font = "600 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeStyle = "#EFEEEA"; const ty = levNomeLugar(cx, cy, ctx.measureText(t).width); ctx.strokeText(t, cx, ty); ctx.fillStyle = "#222"; ctx.fillText(t, cx, ty); ctx.restore();
  });
  levEstPintarPilares(ctx, estr.filter((o) => o.tipo === "pilar"));
  estr.filter((o) => o.tipo === "viga").forEach((o) => { ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = LEV_OBJ_COR.viga; ctx.fillStyle = LEV_OBJ_COR.viga + "18"; ctx.setLineDash([9, 5]); caminho(o); ctx.fill(); ctx.stroke(); ctx.restore(); });
  estr.forEach((o) => levEstRotulo(ctx, o));
}
// ------------------------------------------------------------------ ESTRUTURA DESENHADA NA PLANTA (07/12/2026, Eduardo: "desenha ele na planta como uma parede")
// Viga: arrastar do início ao fim (larg = comprimento, giro = direção). Pilar: arrastar o retângulo; toque = 20 x 20. O desenhado é estimativa (`confirmado: false`, "?") até Salvar a ficha.
// Dado antigo, sem a chave, continua valendo como confirmado.
const LEV_EST_MIN = 5;                                                   // cm: abaixo disso o arrasto não deu aquela medida
const levEstReto = (o) => { const g = (((o.giro || 0) % 90) + 90) % 90; return g < 0.5 || g > 89.5; };
const levEstDims = (o) => (Math.round((o.giro || 0) / 90) % 2 ? [o.prof, o.larg] : [o.larg, o.prof]);          // [em x, em y] quando reto
// Faixas das paredes e divisórias em cm: full = [face0, face1, outra1, outra0]; core = o miolo escuro. `desenho` engrossa como a tela (mínimo de 3 px).
function levEstBandas(desenho) {
  const a = ed.amb, pts = levDesPontosGeo(), fc = a.fechado && pts.length >= 3, r = [];
  const larg = (e) => (desenho ? Math.max(3 / ed.esc, e) : e), li = 1.4 / ed.esc, vao = (e) => levPocheFaixa(e * ed.esc) / ed.esc;
  const desl = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
  const segs = []; for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (s) segs.push({ s, i, n: fc ? levDesForaNormal(s, pts) : null }); }
  const Ek = (k) => larg(levEspP(a, segs[k].i)), E = larg(levEsp(a));                  // espessura própria de cada parede (16/12/2026)
  const quina = (k, j, d) => {                                           // ponto da paralela a `d` da parede k no encontro com a vizinha j (esquadro)
    const A = segs[k], B = segs[j], p = desl(A.s[j === (k + 1) % segs.length ? 1 : 0], A.n, d), u = [A.s[1][0] - A.s[0][0], A.s[1][1] - A.s[0][1]], v = [B.s[1][0] - B.s[0][0], B.s[1][1] - B.s[0][1]], q = desl(B.s[0], B.n, d), den = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(den) < 1e-6) return p;
    const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den, c = [p[0] + u[0] * t, p[1] + u[1] * t];
    return Math.hypot(c[0] - p[0], c[1] - p[1]) > 4 * Math.max(Ek(k), Ek(j)) ? p : c;
  };
  segs.forEach(({ s, n }, k) => {
    const E = Ek(k), gp = fc ? vao(E) : 0;
    if (fc) { const ant = (k + segs.length - 1) % segs.length, seg = (k + 1) % segs.length, q = (d0, d1) => [quina(k, ant, d0), quina(k, seg, d0), quina(k, seg, d1), quina(k, ant, d1)]; r.push({ full: q(0, E), dentro: q(li, E - li), core: q(gp, E - gp), gp }); return; }
    const l = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1, m = [-(s[1][1] - s[0][1]) / l, (s[1][0] - s[0][0]) / l], q = (h) => [desl(s[0], m, h), desl(s[1], m, h), desl(s[1], m, -h), desl(s[0], m, -h)];
    r.push({ full: q(E / 2), dentro: q(E / 2 - li), core: q(E / 2), gp: 0 });
  });
  (a.divisorias || []).forEach((d) => {
    const s = levDivSeg(d); if (!s) return;
    const w = larg(d.espessura || levEsp(a)), g = vao(w), l = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1, m = [-(s[1][1] - s[0][1]) / l, (s[1][0] - s[0][0]) / l];
    const q = (h) => [desl(s[0], m, h), desl(s[1], m, h), desl(s[1], m, -h), desl(s[0], m, -h)];
    r.push({ full: q(w / 2), dentro: q(w / 2 - li), core: q(w / 2 - g), gp: g });
  });
  return r;
}
function levEstLinhas(ignorar) {                                         // faces retas onde dá para encostar: x = linhas em pé, y = deitadas; [posição, de, até]
  const r = { x: [], y: [] }, add = (p, q) => { if (Math.abs(p[0] - q[0]) < 0.5) r.x.push([p[0], Math.min(p[1], q[1]), Math.max(p[1], q[1])]); else if (Math.abs(p[1] - q[1]) < 0.5) r.y.push([p[1], Math.min(p[0], q[0]), Math.max(p[0], q[0])]); };
  levEstBandas().forEach((b) => { add(b.full[0], b.full[1]); add(b.full[2], b.full[3]); });
  (ed.amb.estrutura || []).forEach((o) => { if (o.id === ignorar || o.tipo !== "pilar") return; const c = levObjCantos(o); for (let k = 0; k < 4; k++) add(c[k], c[(k + 1) % 4]); });
  return r;
}
function levEstPonto(w, ignorar) {                                       // ponto da caneta encaixado: face de parede/pilar, senão alinhado aos cantos, senão cm inteiro
  const tol = 14 / ed.esc, l = levEstLinhas(ignorar), gu = levDesGuias(w, [], true);
  const eixo = (k, lista) => {
    let m = null, d = tol; lista.forEach(([p, de, ate]) => { const o = w[1 - k]; if (o < de - tol || o > ate + tol) return; const dist = Math.abs(p - w[k]); if (dist <= d) { d = dist; m = p; } });
    return m != null ? m : Math.abs(gu.q[k] - w[k]) > 0.06 ? gu.q[k] : Math.round(w[k]);
  };
  const q = [eixo(0, l.x), eixo(1, l.y)];
  return { q, guias: levDesGuias(q, [], false).l };
}
function levEstEncostar(o) {                                             // peça reta perto (ou em cima) de uma face encosta nela; nos dois eixos = canto
  if (!levEstReto(o)) return o;
  const tol = 12 / ed.esc, l = levEstLinhas(o.id), dim = levEstDims(o), pts = levDesPontosGeo(), dentro = (p) => !ed.amb.fechado || pts.length < 3 || levDentro(p, pts);
  [["x", 0], ["y", 1]].forEach(([eixo, k]) => {
    const c = o[eixo], outro = k ? o.x : o.y, m = dim[k] / 2, om = dim[1 - k] / 2; let melhor = null, nota = Infinity;
    l[eixo].forEach(([p, de, ate]) => {
      if (outro + om <= de + 0.5 || outro - om >= ate - 0.5) return;
      const cand = Math.abs(c - p) < m ? [p + m, p - m] : [p + (c > p ? m : -m)];
      if (Math.abs(c - p) >= m && Math.abs(Math.abs(c - p) - m) > tol) return;
      cand.forEach((v) => { const n = Math.abs(v - c) + (dentro(k ? [o.x, v] : [v, o.y]) ? 0 : 0.01); if (n < nota) { nota = n; melhor = v; } });
    });
    if (melhor != null) o[eixo] = Math.round(melhor * 10) / 10;
  });
  return o;
}
function levEstRedimensionar(o, larg, prof) {                            // medida corrigida na ficha: o lado encostado fica na face; a viga mantém o começo
  const reto = levEstReto(o), antes = reto ? levEstDims(o) : null, l = reto ? levEstLinhas(o.id) : null, dl = larg - o.larg, r = (o.giro || 0) * Math.PI / 180;
  const eixoViga = o.tipo === "viga" ? Math.round((o.giro || 0) / 90) % 2 : -1, lados = [0, 0];
  if (reto) [["x", 0], ["y", 1]].forEach(([eixo, k]) => {
    const c = o[eixo], outro = k ? o.x : o.y, m = antes[k] / 2, om = antes[1 - k] / 2, toca = (v) => l[eixo].some(([p, de, ate]) => Math.abs(p - v) < 0.6 && outro + om > de + 0.5 && outro - om < ate - 0.5);
    lados[k] = (toca(c - m) ? 1 : 0) - (toca(c + m) ? 1 : 0);
  });
  o.larg = larg; o.prof = prof;
  if (reto) { const dim = levEstDims(o); [["x", 0], ["y", 1]].forEach(([eixo, k]) => { if (k !== eixoViga) o[eixo] = Math.round((o[eixo] + lados[k] * (dim[k] - antes[k]) / 2) * 10) / 10; }); }
  if (o.tipo === "viga" && dl) { o.x = Math.round((o.x + Math.cos(r) * dl / 2) * 10) / 10; o.y = Math.round((o.y + Math.sin(r) * dl / 2) * 10) / 10; }
}
const levEstPilarEm = (w) => [...(ed.amb.estrutura || [])].reverse().find((o) => o.tipo === "pilar" && levObjDentro(o, w)) || null;
const levEstVigaEm = (w) => [...(ed.amb.estrutura || [])].reverse().find((o) => o.tipo === "viga" && levObjDentro(o, w)) || null;
function levEstNaPonta(o, w) {                                           // perto de uma das pontas da viga: dali nasce outra peça, não arrasta a viga
  const r = (o.giro || 0) * Math.PI / 180, u = [Math.cos(r) * o.larg / 2, Math.sin(r) * o.larg / 2], raio = Math.min(18 / ed.esc, o.larg / 4);
  return [-1, 1].some((k) => Math.hypot(w[0] - o.x - u[0] * k, w[1] - o.y - u[1] * k) < raio);
}
function levEstMoverInicio(o, w) { ed.arrasto = { tipo: "objmover", lista: "estrutura", id: o.id, dx: o.x - w[0], dy: o.y - w[1], antes: levDesSnap(), mexeu: false }; }
function levEstDown(w, e) {                                       // ferramenta Estrutura: arrastar peça do tipo escolhido move; no resto desenha uma nova
  const tipo = ed.estTipo || "pilar", o = tipo === "pilar" ? levEstPilarEm(w) : levEstVigaEm(w);
  if (o && !(o.tipo === "viga" && levEstNaPonta(o, w))) { levEstMoverInicio(o, w); return; }
  if (e.pointerType === "touch" && ed.usaCaneta) return;                  // com a caneta em uso o dedo só move o papel
  const pilar = tipo === "viga" ? levEstPilarEm(w) : null;
  const p0 = pilar ? [pilar.x, pilar.y] : levEstPonto(w).q;
  if (tipo === "viga") { ed.arrasto = levLinhaNovo("viga", w, e, { p0 }); return; }      // viga é linha: mesmo traço das paredes
  ed.arrasto = { tipo: "estnovo", est: tipo, p0, antes: levDesSnap(), mexeu: false, res: null, am: [] };
}
function levEstFimViga(g, ini, w) {                                     // onde a viga que sai de `ini` termina: eixo, face ou pilar
  let fim = [w[0], w[1]], snap = null; const dx = w[0] - ini[0], dy = w[1] - ini[1];
  if (!ed.livre && Math.hypot(dx, dy) > 0) { snap = levTracoEixo(g, dx * ed.esc, dy * ed.esc); const r = snap * Math.PI / 180, pr = Math.max(0, dx * Math.cos(r) + dy * Math.sin(r)); fim = [ini[0] + pr * Math.cos(r), ini[1] + pr * Math.sin(r)]; }
  const pilar = levEstPilarEm(w), p = levEstPonto(pilar ? [pilar.x, pilar.y] : fim);
  if (snap == null) fim = pilar ? [pilar.x, pilar.y] : p.q;
  else if (snap % 180 === 0) fim = [pilar ? pilar.x : p.q[0], ini[1]];
  else if (Math.abs(snap % 180) === 90) fim = [ini[0], pilar ? pilar.y : p.q[1]];
  return { fim, guias: p.guias };
}
function levEstPrevia(g, w) {                                            // peça sendo desenhada, cotas temporárias e linhas guia
  const ini = g.p0, dec = (v) => Math.round(v * 10) / 10, fora = 24 / ed.esc;
  if (g.est !== "viga") {
    const p = levEstPonto(w), dx = Math.abs(p.q[0] - ini[0]), dy = Math.abs(p.q[1] - ini[1]);
    const larg = dx < LEV_EST_MIN ? 20 : dec(dx), prof = dy < LEV_EST_MIN ? 20 : dec(dy);
    const o = { tipo: "pilar", giro: 0, larg, prof, x: dec(dx < LEV_EST_MIN ? ini[0] : (ini[0] + p.q[0]) / 2), y: dec(dy < LEV_EST_MIN ? ini[1] : (ini[1] + p.q[1]) / 2) };
    const x0 = o.x - larg / 2, x1 = o.x + larg / 2, y0 = o.y - prof / 2, y1 = o.y + prof / 2;
    ed.guias = p.guias; ed.cotasArr = [{ a: [x0, y0 - fora], b: [x1, y0 - fora], txt: levFmt(larg) }, { a: [x0 - fora * 1.4, y0], b: [x0 - fora * 1.4, y1], txt: levFmt(prof) }];
    return o;
  }
  const { fim, guias } = levEstFimViga(g, ini, w);
  const comp = Math.hypot(fim[0] - ini[0], fim[1] - ini[1]); if (comp < 10) { ed.cotasArr = null; ed.guias = null; return null; }
  const ux = (fim[0] - ini[0]) / comp, uy = (fim[1] - ini[1]) / comp, ang = dec(((Math.atan2(uy, ux) * 180 / Math.PI) % 360 + 360) % 360);
  const o = { tipo: "viga", giro: ang, larg: dec(comp), prof: levObjPadrao("viga").prof, x: dec((ini[0] + fim[0]) / 2), y: dec((ini[1] + fim[1]) / 2) };
  const pts = levDesPontosGeo();                                         // desenhada sobre a face de uma parede: fica dentro dela, alinhada à face
  if (ed.amb.fechado && pts.length >= 3) for (let i = 0; i < ed.amb.cantos.length; i++) { const s = levDesParedeSeg(i); if (!s || levDesDistSeg(ini, s[0], s[1]) > 0.6 || levDesDistSeg(fim, s[0], s[1]) > 0.6) continue; const n = levDesForaNormal(s, pts); o.x = dec(o.x + n[0] * o.prof / 2); o.y = dec(o.y + n[1] * o.prof / 2); break; }
  const nx = uy, ny = -ux, af = o.prof / 2 + fora;
  ed.guias = guias; ed.cotasArr = [{ a: [ini[0] + nx * af, ini[1] + ny * af], b: [fim[0] + nx * af, fim[1] + ny * af], txt: `${levFmt(o.larg)} cm · ${levFmt(ang)}°` }];
  return o;
}
function levEstCriar(base, antes) {                                      // entra na planta como estimativa e abre a ficha já com o que foi desenhado
  const a = ed.amb, o = Object.assign({ id: "ob" + levId(), nome: "" }, levObjPadrao(base.tipo), base, { confirmado: false });
  a.estrutura = a.estrutura || []; a.estrutura.push(o); levDesMudou(antes); levObjEditar(o.id, null, "estrutura");
}
function levEstSoltar(g) { ed.guias = null; ed.cotasArr = null; if (g.res) levEstCriar(g.res, g.antes); else levDesPintar(); }
function levEstToque(w) {                                                // toque: abre a ficha da peça; no vazio, o pilar padrão 20 x 20
  const tipo = ed.estTipo || "pilar", viga = levEstVigaEm(w), o = levEstPilarEm(w) || (viga && !(tipo === "pilar" && levEstNaPonta(viga, w)) ? viga : null);
  if (o) { levObjEditar(o.id, null, "estrutura"); return; }
  if (tipo === "viga") { avisar("Risque do início ao fim para desenhar a viga."); return; }
  levEstCriar(levEstEncostar({ tipo: "pilar", giro: 0, larg: 20, prof: 20, x: Math.round(w[0]), y: Math.round(w[1]) }), levDesSnap());
}
// Pilar com o mesmo contorno e miolo das paredes: onde encosta não sobra linha e o miolo é um só (o miolo da parede é repintado só sob o pilar).
function levEstPintarPilares(ctx, lista) {
  if (!lista.length) return;
  const T = (p) => levDesTela(p[0], p[1]), bandas = levEstBandas(true).map((b) => ({ full: b.full.map(T), dentro: b.dentro.map(T), core: b.core.map(T), gp: b.gp * ed.esc }));
  const poli = (p) => { p.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }, cheio = (p, cor) => { ctx.beginPath(); poli(p); ctx.fillStyle = cor; ctx.fill(); };
  const formas = lista.map((o) => {
    const c = levObjCantos(o).map(T), l1 = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) || 1, l2 = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) || 1, u = [(c[1][0] - c[0][0]) / l1, (c[1][1] - c[0][1]) / l1], v = [(c[3][0] - c[0][0]) / l2, (c[3][1] - c[0][1]) / l2];
    const normais = [[-v[0], -v[1]], u, v, [-u[0], -u[1]]], junta = normais.map((n, k) => { const m = [(c[k][0] + c[(k + 1) % 4][0]) / 2 + n[0] * 1.5, (c[k][1] + c[(k + 1) % 4][1]) / 2 + n[1] * 1.5]; return bandas.find((b) => levDentro(m, b.full)) || null; });
    const ret = (d) => [[c[0], -d[3], -d[0]], [c[1], d[1], -d[0]], [c[2], d[1], d[2]], [c[3], -d[3], d[2]]].map(([p, a, b]) => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b]);
    const gp = levPocheFaixa(Math.min(l1, l2));
    return { junta, branco: ret(junta.map((j) => (j ? 1.4 : 0))), miolo: ret(junta.map((j) => (j ? j.gp + 0.6 : -gp))), linha: ret(junta.map((j) => (j ? 0 : -0.7))) };
  });
  ctx.save(); ctx.setLineDash([]);
  formas.forEach((f) => cheio(f.branco, "#EFEEEA"));
  ctx.save(); ctx.beginPath(); formas.forEach((f) => poli(f.branco)); ctx.clip(); bandas.forEach((b) => cheio(b.core, "#555")); ctx.restore();
  formas.forEach((f) => cheio(f.miolo, "#555"));
  bandas.forEach((b) => { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); poli(b.dentro); ctx.clip("evenodd"); });
  ctx.lineWidth = 1.4; ctx.strokeStyle = "#1F1E1B"; ctx.lineCap = "square";
  formas.forEach((f) => { ctx.beginPath(); f.junta.forEach((j, k) => { if (j) return; ctx.moveTo(f.linha[k][0], f.linha[k][1]); ctx.lineTo(f.linha[(k + 1) % 4][0], f.linha[(k + 1) % 4][1]); }); ctx.stroke(); });
  ctx.restore();
}
function levEstRotulo(ctx, o) {                                          // nome e medidas; estimativa em cinza itálico com "?" (como as paredes)
  const est = o.confirmado === false, cs = levObjCantos(o).map((p) => levDesTela(p[0], p[1])); let [x, y] = levDesTela(o.x, o.y);
  if (o.tipo === "pilar") {
    const pts = levDesPontosGeo(), ys = cs.map((p) => p[1]); y = Math.max(...ys) + 11;
    if (ed.amb.fechado && pts.length >= 3 && !levDentro([(x - ed.ox) / ed.esc, (y - ed.oy) / ed.esc], pts)) y = Math.min(...ys) - 11;
  }
  const t = (o.nome || LEV_EST_TIPOS[o.tipo]) + " " + levFmt(o.larg) + "×" + levFmt(o.prof) + (est ? "?" : "");
  ctx.save(); ctx.font = `${est ? "italic " : ""}600 12px Jost, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeStyle = "#EFEEEA"; y = levNomeLugar(x, y, ctx.measureText(t).width); ctx.strokeText(t, x, y); ctx.fillStyle = est ? "#77746C" : "#222"; ctx.fillText(t, x, y); ctx.restore();
}
// Norte do pavimento (05/12/2026): ângulo, em graus no sentido horário, da seta N em relação ao "para cima" do desenho (0 = norte para cima). Sai no DXF como seta + N.
function levNorteEditar(pav) {
  if (!pav) return;
  levForm("Norte do pavimento", [{ k: "g", rot: "Ângulo do norte (graus, sentido horário; 0 = para cima do desenho)", v: pav.norte || 0, num: true }], "Salvar", (r) => {
    pav.norte = ((r.g || 0) % 360 + 360) % 360; if (!pav.norte) delete pav.norte; levMarcarSujo(); levDesenhar();
  });
}
// Seta do norte desenhada na planta do pavimento (canto superior direito) e Quadro de áreas (mesmos números que vão para o DXF).
function levNortePintar(ctx, cv) {
  const pav = levPav.pav; if (!pav) return;
  const r = 26, cx = cv.width - r - 14, cy = r + 22, ang = (pav.norte || 0) * Math.PI / 180, ux = Math.sin(ang), uy = -Math.cos(ang);
  ctx.save(); ctx.strokeStyle = "#222"; ctx.fillStyle = "#222"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + ux * r * 0.85, cy + uy * r * 0.85); ctx.lineTo(cx - uy * r * 0.35 - ux * r * 0.5, cy + ux * r * 0.35 - uy * r * 0.5); ctx.lineTo(cx + uy * r * 0.35 - ux * r * 0.5, cy - ux * r * 0.35 - uy * r * 0.5); ctx.closePath(); ctx.fill();
  ctx.font = "700 13px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("N", cx + ux * (r + 11), cy + uy * (r + 11)); ctx.restore();
}
function levQuadroDeAreas() {
  const pav = levPav.pav; if (!pav) return;
  const linhas = pav.ambientes.filter((a) => !a.conjunto).map((a) => { const g = levGeo(a); return { nome: a.nome, area: g.pontos.length >= 3 ? g.area : 0 }; }).filter((l) => l.area > 0);
  const total = linhas.reduce((t, l) => t + l.area, 0), fmt = (n) => n.toFixed(2).replace(".", ",");
  abrirFolha("Quadro de áreas · " + pav.nome, (linhas.map((l) => `<div class="card lev-card"><div class="linha"><div class="t">${esc(l.nome)}</div><div class="mini"><b>${fmt(l.area)} m²</b></div></div></div>`).join("") || '<div class="mini">Nenhum ambiente com contorno fechado ainda.</div>')
    + (linhas.length ? `<div class="card lev-card"><div class="linha"><div class="t"><b>Total</b></div><div class="mini"><b>${fmt(total)} m²</b></div></div></div>` : "") + '<div class="mini">A área é calculada pelas medidas das paredes. O mesmo quadro sai no DXF do pavimento.</div>', "Fechar", () => true);
}
