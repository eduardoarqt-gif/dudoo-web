/* Dudoo Web — LEVANTAMENTO DE OBRA, MODO FOTO DO CROQUI e ESTIMAR PELA FOTO (03/12/2026).
   Modo foto: tira/escolhe a foto do croqui feito à mão e traça cada cota sobre ela (lista livre: parede, geral, porta, janela, pé-direito, outra). As cotas ficam guardadas em fração da foto (0 a 1);
   a foto original fica neste aparelho (IndexedDB) e a cópia com as cotas queimadas segue pelo canal `medida_foto` para a pasta de fotos de obra do projeto. Sem desenho, não há DXF:
   converta as paredes medidas em desenho (página do ambiente) ou use o modo desenho.
   Estimar pela foto: SEM IA. O usuário marca uma referência de medida conhecida NO MESMO PLANO do que quer medir e depois o trecho desconhecido; o valor sai por proporção ou, melhor, pelo
   retângulo de uma porta/janela (homografia, corrige a perspectiva). As contas repetem as de `app/core/nucleo_arq/estimativafoto.py` — mudou lá, mude aqui. */
"use strict";

const LEV_TIPOS_COTA = { parede: "Parede", geral: "Medida geral", porta: "Porta", janela: "Janela", pe_direito: "Pé-direito", outro: "Outra" };

// ------------------------------------------------------------------ contas da estimativa (espelho de estimativafoto.py)
function levEstProporcao(refA, refB, refCm, alvoA, alvoB) {
  const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), refPx = d(refA, refB), alvoPx = d(alvoA, alvoB);
  if (!(refCm > 0)) throw new Error("Informe a medida real da referência.");
  if (refPx < 8) throw new Error("A referência está pequena demais na foto: marque uma maior.");
  let margem = 4 + (100 * 3) / refPx;
  if (alvoPx > 0) margem += 10 * (Math.abs((refB[0] - refA[0]) * (alvoB[1] - alvoA[1]) - (refB[1] - refA[1]) * (alvoB[0] - alvoA[0])) / (refPx * alvoPx));
  return { valor_cm: Math.round((alvoPx / refPx) * refCm * 10) / 10, margem_pct: Math.round(Math.min(margem, 60) * 10) / 10 };
}
function levEstResolver(a, b) {
  const n = b.length, m = a.map((l, i) => l.concat([b[i]]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) throw new Error("Os 4 cantos marcados não formam um retângulo válido na foto.");
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]; }
  }
  return m.map((l, i) => l[n] / l[i]);
}
function levEstHomografia(cantos, largura, altura) {
  if (cantos.length !== 4 || !(largura > 0) || !(altura > 0)) throw new Error("Marque os 4 cantos e informe largura e altura reais.");
  const dest = [[0, 0], [largura, 0], [largura, altura], [0, altura]], A = [], B = [];
  cantos.forEach(([x, y], i) => { const [u, v] = dest[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); });
  return levEstResolver(A, B).concat([1]);
}
function levEstAplicar(h, [x, y]) { const w = h[6] * x + h[7] * y + h[8]; if (Math.abs(w) < 1e-12) throw new Error("Ponto fora do plano da referência."); return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; }
function levEstMedirRetangulo(cantos, largura, altura, a, b) {
  const h = levEstHomografia(cantos, largura, altura), pa = levEstAplicar(h, a), pb = levEstAplicar(h, b);
  let dobro = 0; for (let i = 0; i < 4; i++) { const p = cantos[i], q = cantos[(i + 1) % 4]; dobro += p[0] * q[1] - q[0] * p[1]; }
  const menor = Math.sqrt(Math.abs(dobro) / 2) || 1, longe = Math.max(...cantos.map((c) => Math.hypot(a[0] - c[0], a[1] - c[1]))) / menor;
  const margem = 2.5 + (100 * 3) / Math.max(menor, 1) + 2 * Math.max(0, longe - 2);
  return { valor_cm: Math.round(Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) * 10) / 10, margem_pct: Math.round(Math.min(margem, 60) * 10) / 10 };
}

// ------------------------------------------------------------------ tela de estimativa (sobreposta, em tela cheia)
const est = { img: null, modo: "proporcao", passo: "ref", ref: null, cantos: [], alvo: null, arr: null, cb: null, cm: 0, w: 0, h: 0, res: null, esc: 1 };
function levEstimarAbrir(aoUsar, rotulo) {
  est.cb = aoUsar; est.img = null; est.modo = "proporcao"; est.passo = "ref"; est.ref = null; est.cantos = []; est.alvo = null; est.res = null;
  let el = document.getElementById("leve"); if (el) el.remove();
  el = document.createElement("div"); el.id = "leve";
  el.innerHTML = `<div class="levd-barra"><button class="btn o peq" data-leve="fechar">Fechar</button><b>Estimar pela foto${rotulo ? " · " + esc(rotulo) : ""}</b></div>
    <div class="levd-ferr"><input type="file" accept="image/*" id="leve-arq"></div><div class="mini" style="padding:0 12px">Vale só para pontos no MESMO plano da referência (a mesma parede), com a foto o mais de frente possível. É uma aproximação: confira depois com a trena.</div>
    <canvas id="leve-cv"></canvas><div class="levd-painel" id="leve-pn" style="display:block"></div>`;
  document.body.appendChild(el);
  document.getElementById("leve-arq").addEventListener("change", async (e) => {
    const arq = e.target.files[0]; if (!arq) return;
    const url = URL.createObjectURL(arq), im = new Image();
    im.onload = () => { est.img = im; URL.revokeObjectURL(url); levEstPintar(); levEstPainel(); };
    im.src = url;
  });
  const cv = document.getElementById("leve-cv");
  cv.addEventListener("pointerdown", levEstDown); cv.addEventListener("pointermove", levEstMove); cv.addEventListener("pointerup", levEstUp);
  levEstPainel();
}
function levEstPainel() {
  const p = document.getElementById("leve-pn"); if (!p) return;
  const seg = (m, t) => `<button class="btn ${est.modo === m ? "" : "o"} peq" data-leve="modo" data-m="${m}">${t}</button>`;
  let dica = "";
  if (!est.img) dica = "Escolha ou tire a foto.";
  else if (est.modo === "proporcao") dica = est.passo === "ref" ? "1) Arraste sobre a foto a linha da REFERÊNCIA conhecida (ex.: altura da porta)." : est.passo === "alvo" ? "2) Arraste a linha do trecho que quer medir." : "Resultado abaixo.";
  else dica = est.cantos.length < 4 ? `1) Toque os 4 cantos do retângulo conhecido (porta/janela): ${["superior esquerdo", "superior direito", "inferior direito", "inferior esquerdo"][est.cantos.length]}.` : est.passo === "alvo" ? "2) Arraste a linha do trecho que quer medir." : "Resultado abaixo.";
  p.innerHTML = `<div>${seg("proporcao", "Proporção (uma linha)")}${seg("retangulo", "Retângulo de referência (mais preciso)")}</div><div class="mini">${dica}</div>
    ${est.modo === "proporcao" ? `<label class="rot">Medida real da referência (cm)</label><div id="lf-roda-eref"></div><input class="campo" id="lf-eref" inputmode="decimal" value="${est.cm || ""}" style="display:none">`
      : `<label class="rot">Largura real do retângulo (cm)</label><div id="lf-roda-ew"></div><input class="campo" id="lf-ew" inputmode="decimal" value="${est.w || ""}" style="display:none"><label class="rot">Altura real do retângulo (cm)</label><div id="lf-roda-eh"></div><input class="campo" id="lf-eh" inputmode="decimal" value="${est.h || ""}" style="display:none">`}
    <div class="lev-acoes"><button class="btn o peq" data-leve="calcula">Calcular</button><button class="btn o peq" data-leve="limpa">Recomeçar</button></div>
    ${est.res ? `<div class="card"><b>≈ ${levFmt(est.res.valor_cm)} cm</b> <span class="mini">(margem de erro aproximada ${levFmt(est.res.margem_pct)}%)</span></div><button class="btn" data-leve="usar">Usar como medida estimada</button>` : ""}`;
  [["eref", 90], ["ew", 90], ["eh", 210]].forEach(([k, pad]) => { if (document.getElementById("lf-roda-" + k)) levRodaMontar({ k, roda: { min: 1, max: 1000, passo: 1, passos: [1, 5, 10], padrao: pad, recolhida: true } }); });   // roda recolhida (núcleo DudooRoda): toque no campo para ajustar
}
function levEstPonto(e) { const cv = document.getElementById("leve-cv"), r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / est.esc, (e.clientY - r.top) / est.esc]; }
function levEstPintar() {
  const cv = document.getElementById("leve-cv"); if (!cv || !est.img) return;
  const larg = cv.clientWidth || 360; est.esc = larg / est.img.width; cv.width = larg; cv.height = Math.round(est.img.height * est.esc); cv.style.height = cv.height + "px";
  const ctx = cv.getContext("2d"), s = est.esc; ctx.drawImage(est.img, 0, 0, cv.width, cv.height);
  const linha = (a, b, cor) => { ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0] * s, a[1] * s); ctx.lineTo(b[0] * s, b[1] * s); ctx.stroke(); [a, b].forEach((q) => { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(q[0] * s, q[1] * s, 5, 0, 7); ctx.fill(); }); };
  if (est.ref) linha(est.ref[0], est.ref[1], "#1B7F3B");
  if (est.cantos.length) { ctx.strokeStyle = "#1B7F3B"; ctx.lineWidth = 3; ctx.beginPath(); est.cantos.forEach((q, i) => (i ? ctx.lineTo(q[0] * s, q[1] * s) : ctx.moveTo(q[0] * s, q[1] * s))); if (est.cantos.length === 4) ctx.closePath(); ctx.stroke(); est.cantos.forEach((q) => { ctx.fillStyle = "#1B7F3B"; ctx.beginPath(); ctx.arc(q[0] * s, q[1] * s, 5, 0, 7); ctx.fill(); }); }
  if (est.alvo) linha(est.alvo[0], est.alvo[1], "#FF5A1F");
}
function levEstDown(e) {
  if (!est.img || levCanetaIgnorar(e)) return; e.currentTarget.setPointerCapture(e.pointerId); const p = levEstPonto(e);
  if (est.modo === "retangulo" && est.cantos.length < 4) { est.cantos.push(p); if (est.cantos.length === 4) est.passo = "alvo"; levEstPintar(); levEstPainel(); return; }
  if (est.modo === "proporcao" && est.passo === "ref") est.arr = { alvo: "ref", a: p }; else if (est.passo === "alvo") est.arr = { alvo: "alvo", a: p }; else est.arr = null;
  if (est.arr) est.arr.b = p;
}
function levEstMove(e) { if (!est.arr) return; est.arr.b = levEstPonto(e); est[est.arr.alvo] = [est.arr.a, est.arr.b]; levEstPintar(); }
function levEstUp() {
  if (!est.arr) return; const alvo = est.arr.alvo; est.arr = null;
  if (alvo === "ref" && est.ref) est.passo = "alvo"; levEstPainel();
}
function levEstCalcular() {
  try {
    if (est.modo === "proporcao") { est.cm = levNum(($("#lf-eref") || {}).value) || 0; if (!est.ref || !est.alvo) throw new Error("Marque a referência e o trecho."); est.res = levEstProporcao(est.ref[0], est.ref[1], est.cm, est.alvo[0], est.alvo[1]); est.res.metodo = "proporcao"; }
    else { est.w = levNum(($("#lf-ew") || {}).value) || 0; est.h = levNum(($("#lf-eh") || {}).value) || 0; if (est.cantos.length < 4 || !est.alvo) throw new Error("Marque os 4 cantos e o trecho."); est.res = levEstMedirRetangulo(est.cantos, est.w, est.h, est.alvo[0], est.alvo[1]); est.res.metodo = "homografia"; }
  } catch (err) { est.res = null; avisar(err.message); }
  levEstPainel();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#leve [data-leve]"); if (!b) return;
  e.stopPropagation(); const a = b.dataset.leve;
  if (a === "fechar") { const el = document.getElementById("leve"); if (el) el.remove(); }
  else if (a === "modo") { est.modo = b.dataset.m; est.passo = est.modo === "proporcao" ? "ref" : "cantos"; est.ref = null; est.cantos = []; est.alvo = null; est.res = null; levEstPintar(); levEstPainel(); }
  else if (a === "limpa") { est.ref = null; est.cantos = []; est.alvo = null; est.res = null; est.passo = est.modo === "proporcao" ? "ref" : "cantos"; levEstPintar(); levEstPainel(); }
  else if (a === "calcula") levEstCalcular();
  else if (a === "usar" && est.res) { const cb = est.cb, r = est.res; const el = document.getElementById("leve"); if (el) el.remove(); if (cb) cb(r); }
}, true);

// ------------------------------------------------------------------ modo foto do croqui
const lf = { a: null, img: null, cotas: [], arr: null, sel: -1, tipo: "parede", esc: 1 };
async function levFotoAbrir(a) {
  lf.a = a; lf.cotas = levClone(a.foto.cotas || []); lf.sel = -1; lf.arr = null; lf.img = null;
  let el = document.getElementById("levf"); if (el) el.remove();
  el = document.createElement("div"); el.id = "levf"; document.body.appendChild(el);
  const guardada = await levFotoLer("croqui:" + lev.proj.id + ":" + a.id);
  if (guardada) { const im = new Image(); im.onload = () => { lf.img = im; levFotoMontar(); }; im.src = guardada; } else levFotoMontar();
}
function levFotoMontar() {
  const el = document.getElementById("levf"); if (!el) return;
  const falta = lf.cotas.filter((c) => !c.medida).length;
  el.innerHTML = `<div class="levd-barra"><button class="btn peq" data-levf="salvar">Salvar</button><button class="btn o peq" data-levf="voltar">Voltar</button><span class="levd-nome">${esc(lf.a.nome)} · ${falta ? "faltam " + falta : "ok"}</span>${levIndicadores()}</div>
    <div class="levd-ferr"><input type="file" accept="image/*" id="levf-arq">${Object.entries(LEV_TIPOS_COTA).map(([k, n]) => `<button class="btn ${lf.tipo === k ? "" : "o"} peq" data-levf="tipo" data-t="${k}">${n}</button>`).join("")}<button class="btn o peq" data-levf="apaga" ${lf.sel < 0 ? "disabled" : ""}>Apagar cota</button></div>
    <canvas id="levf-cv"></canvas><div class="levd-painel" style="display:block;position:static;max-height:34vh">${lf.cotas.map((c, i) => `<div class="levd-p-item ${c.medida ? "" : "lev-falta-borda"}" data-levf="digita" data-i="${i}">${i + 1}. ${esc(c.rotulo)}: ${c.medida ? (lf.a.estimadas["foto:" + c.id] ? "~" : "") + levFmt(c.medida) + " cm" : "<b>? tocar para digitar</b>"} ${c.medida ? "" : `<button class="btn o peq" data-levf="estima" data-i="${i}">Estimar pela foto</button>`}</div>`).join("") || '<div class="mini">Escolha a foto do croqui e arraste sobre ela para traçar cada cota.</div>'}</div>`;
  document.getElementById("levf-arq").addEventListener("change", (e) => {
    const arq = e.target.files[0]; if (!arq) return;
    comprimirImagem(arq).then((url) => { const im = new Image(); im.onload = () => { lf.img = im; lf.url = url; levFotoMontar(); }; im.src = url; });
  });
  const cv = document.getElementById("levf-cv");
  cv.addEventListener("pointerdown", levFotoDown); cv.addEventListener("pointermove", levFotoMove); cv.addEventListener("pointerup", levFotoUp);
  levFotoPintar();
}
function levFotoPintar(destino, escala) {
  const cv = destino || document.getElementById("levf-cv"); if (!cv || !lf.img) return;
  if (!destino) { const larg = cv.clientWidth || 360; lf.esc = larg / lf.img.width; cv.width = larg; cv.height = Math.round(lf.img.height * lf.esc); cv.style.height = cv.height + "px"; }
  const ctx = cv.getContext("2d"), W = cv.width, H = cv.height; ctx.drawImage(lf.img, 0, 0, W, H);
  lf.cotas.forEach((c, i) => {
    const x1 = c.x1 * W, y1 = c.y1 * H, x2 = c.x2 * W, y2 = c.y2 * H, est1 = lf.a.estimadas["foto:" + c.id], cor = !c.medida ? "#D8281E" : est1 ? "#C27A00" : "#FF5A1F";
    ctx.strokeStyle = cor; ctx.lineWidth = i === lf.sel ? 5 : 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    [[x1, y1], [x2, y2]].forEach(([x, y]) => { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); });
    const t = !c.medida ? "?" : `${est1 ? "~" : ""}${levFmt(c.medida)}`, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.font = "700 15px Jost, sans-serif"; ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.strokeText(t, mx, my - 8); ctx.fillStyle = cor; ctx.textAlign = "center"; ctx.fillText(t, mx, my - 8);
  });
}
function levFotoPonto(e) { const cv = document.getElementById("levf-cv"), r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; }
function levFotoDown(e) {
  if (!lf.img || levCanetaIgnorar(e)) return; e.currentTarget.setPointerCapture(e.pointerId); const p = levFotoPonto(e);
  const perto = lf.cotas.findIndex((c) => Math.hypot(c.x1 - p[0], c.y1 - p[1]) < 0.04 || Math.hypot(c.x2 - p[0], c.y2 - p[1]) < 0.04 || Math.hypot((c.x1 + c.x2) / 2 - p[0], (c.y1 + c.y2) / 2 - p[1]) < 0.03);
  if (perto >= 0) { lf.sel = perto; const c = lf.cotas[perto]; lf.arr = { novo: false, i: perto, ponta: Math.hypot(c.x1 - p[0], c.y1 - p[1]) < 0.04 ? 1 : Math.hypot(c.x2 - p[0], c.y2 - p[1]) < 0.04 ? 2 : 0, p0: p, c0: { ...c } }; }
  else { const c = { id: "c" + levId(), tipo: lf.tipo, rotulo: LEV_TIPOS_COTA[lf.tipo] + " " + (lf.cotas.filter((q) => q.tipo === lf.tipo).length + 1), medida: null, x1: p[0], y1: p[1], x2: p[0], y2: p[1] }; lf.cotas.push(c); lf.sel = lf.cotas.length - 1; lf.arr = { novo: true, i: lf.sel, ponta: 2, p0: p, c0: { ...c } }; }
}
function levFotoMove(e) {
  const g = lf.arr; if (!g) return; const p = levFotoPonto(e), c = lf.cotas[g.i], d = [p[0] - g.p0[0], p[1] - g.p0[1]];
  if (g.ponta === 1) { c.x1 = p[0]; c.y1 = p[1]; } else if (g.ponta === 2) { c.x2 = p[0]; c.y2 = p[1]; } else { c.x1 = g.c0.x1 + d[0]; c.y1 = g.c0.y1 + d[1]; c.x2 = g.c0.x2 + d[0]; c.y2 = g.c0.y2 + d[1]; }
  levFotoPintar();
}
function levFotoUp() {
  const g = lf.arr; lf.arr = null; if (!g) return; const c = lf.cotas[g.i];
  if (g.novo && Math.hypot(c.x2 - c.x1, c.y2 - c.y1) < 0.02) { lf.cotas.pop(); lf.sel = -1; }
  else if (g.novo) { levFotoMontar(); levFotoDigitar(g.i); return; }
  levFotoMontar();
}
function levFotoDigitar(i) {
  const c = lf.cotas[i]; if (!c) return;
  levForm("Cota da foto", [{ k: "r", rot: "Nome da cota", v: c.rotulo }, { k: "v", rot: "Medida (cm)", v: c.medida, roda: { min: 1, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: 100 } }, { html: '<button type="button" class="btn o peq" id="lf-est">Estimar pela foto</button>' }], "Salvar", (r) => {
    c.rotulo = r.r || c.rotulo; c.medida = r.v; if (r.v) delete lf.a.estimadas["foto:" + c.id]; levFotoMontar();
  });
  const b = document.getElementById("lf-est"); if (b) b.addEventListener("click", () => { levEstimarDaCota(c); });
}
function levEstimarDaCota(c) {
  levEstimarAbrir((r) => { c.medida = Math.round(r.valor_cm); lf.a.estimadas["foto:" + c.id] = { margem_pct: r.margem_pct, metodo: r.metodo }; levFotoMontar(); avisar(`Estimada: ~${levFmt(c.medida)} cm (margem ~${levFmt(r.margem_pct)}%). Confira com a trena.`); }, c.rotulo);
}
// Estimar a partir de uma cota pendente qualquer (página do ambiente ou desenho)
function levEstimarCotaPendente(id) {
  const a = levAmb(); if (!a) return;
  levEstimarAbrir((r) => { levAplicarCota(a, id, Math.round(r.valor_cm)); a.estimadas[id] = { margem_pct: r.margem_pct, metodo: r.metodo }; levTocar(); if (typeof levDesRedesenhar === "function") levDesRedesenhar(); avisar(`Estimada: ~${levFmt(Math.round(r.valor_cm))} cm (margem ~${levFmt(r.margem_pct)}%). Confira com a trena.`); }, levNomeCota(a, id));
}
function levFotoSalvar() {
  lf.a.foto.cotas = levClone(lf.cotas); lf.a.modo = "foto"; levMarcarSujo();
  if (lf.img && lf.cotas.length) {
    const c = document.createElement("canvas"), f = Math.min(1, 1600 / Math.max(lf.img.width, lf.img.height)); c.width = Math.round(lf.img.width * f); c.height = Math.round(lf.img.height * f);
    const aux = lf.img; levFotoPintar(c); void aux;
    let q = 0.8, jpeg = c.toDataURL("image/jpeg", q); while (jpeg.length * 0.75 > 300000 && q > 0.5) { q -= 0.07; jpeg = c.toDataURL("image/jpeg", q); }
    const { data, hora } = medDataLocal(), id = "cr" + levId() + Date.now().toString(36).slice(-4);
    levFilaFoto({ id, ambiente: lf.a.nome, data, hora, medidas: lf.cotas.filter((k) => k.medida).map((k) => `${k.rotulo} ${levFmt(k.medida)}`) }, jpeg);
    if (lf.url) levFotoGuardar("croqui:" + lev.proj.id + ":" + lf.a.id, lf.url);
  }
  levFotoFechar();
}
function levFotoFechar() { const el = document.getElementById("levf"); if (el) el.remove(); lev.tela = "amb"; levDesenhar(); }
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levf [data-levf]"); if (!b) return;
  e.stopPropagation(); const a = b.dataset.levf;
  if (a === "salvar") levFotoSalvar(); else if (a === "voltar") { lf.a.foto.cotas = levClone(lf.cotas); levMarcarSujo(); levFotoFechar(); }
  else if (a === "tipo") { lf.tipo = b.dataset.t; levFotoMontar(); }
  else if (a === "apaga") { if (lf.sel >= 0) { lf.cotas.splice(lf.sel, 1); lf.sel = -1; levFotoMontar(); } }
  else if (a === "digita") levFotoDigitar(+b.dataset.i);
  else if (a === "estima") levEstimarDaCota(lf.cotas[+b.dataset.i]);
}, true);
