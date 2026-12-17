/* Dudoo Web — LEVANTAMENTO: MEDIDAS EM CIMA DA FOTO DO DETALHE (07/12/2026, Eduardo). Mesma tela do modo foto (#levf), com a foto do Detalhe D<n> no lugar do croqui.
   A medida é DADO, nunca queimada na imagem: `pino.medidas_foto = [{id, foto, numero, nome, medida (cm), x1, y1, x2, y2}]`, pontas em fração 0 a 1 da foto.
   A foto já segue para a pasta de fotos de obra pelo envio de sempre; as medidas viajam no próprio levantamento (poucos bytes). */
"use strict";

const levDF = { a: null, p: null, fid: "", img: null, sel: "", arr: null, hist: [], sair: null, cartoes: {} };      // cartoes = onde cada etiqueta foi pintada (só tela)

const levDetMedidasDe = (p, fid) => (p.medidas_foto || []).filter((m) => m.foto === fid);
const levDetNumero = (p) => (p.medidas_foto || []).reduce((n, m) => Math.max(n, m.numero || 0), 0) + 1;      // M01, M02... por detalhe; nunca renumera
const levDetRotulo = (m) => "M" + String(m.numero).padStart(2, "0") + (m.nome ? " · " + m.nome : "");
const levDetValor = (m) => (m.medida == null ? "?" : (m.estimada ? "≈ " : "") + levFmt(m.medida) + " cm" + (m.ref ? " · ref" : ""));
// Escala pela REFERÊNCIA (17/12/2026): uma medida conhecida (`ref`) dá cm por pixel; as outras da mesma foto saem por proporção (`estimada`, mostradas com "≈"; digitar tira a marca).
// Espelho de `app/core/nucleo_arq/levantamentofotoescala.py`. Vale no plano da referência (sem correção de perspectiva).
const levDetPx = (m) => Math.hypot((m.x2 - m.x1) * levDF.img.width, (m.y2 - m.y1) * levDF.img.height);
function levDetEscala() {
  if (!levDF.img) return null;
  const ref = levDetMedidasDe(levDF.p, levDF.fid).find((m) => m.ref && m.medida && !m.estimada); if (!ref) return null;
  const px = levDetPx(ref); return px >= 1 ? ref.medida / px : null;
}
function levDetRecalcular() {
  const e = levDetEscala(); if (!e) return;
  levDetMedidasDe(levDF.p, levDF.fid).forEach((m) => { if (m.estimada && !m.ref) m.medida = Math.round(levDetPx(m) * e); });
}
const levDetMedida = (id) => (levDF.p.medidas_foto || []).find((m) => m.id === id);

async function levDetFotoAbrir(a, p, fid, sair) {
  Object.assign(levDF, { a, p, fid: fid || p.fotos[0] || "", img: null, sel: "", arr: null, hist: [], sair: sair || null });
  let el = document.getElementById("levf"); if (el) el.remove();
  el = document.createElement("div"); el.id = "levf"; el.className = "levf-det"; document.body.appendChild(el);
  await levDetCarregar();
}
async function levDetCarregar() {
  const fid = levDF.fid; levDF.img = null; levDetMontar();
  const url = fid ? await levFotoLer(fid) : ""; if (!url || levDF.fid !== fid) return;
  const im = new Image(); im.onload = () => { if (levDF.fid === fid) { levDF.img = im; levDetMontar(); } }; im.src = url;
}
// grava no ambiente (e no rascunho, quando a tela de desenho está aberta por baixo)
function levDetGravar() {
  levTocar();
  if (typeof ed !== "undefined" && ed.amb === levDF.a && document.getElementById("levd")) levDesSincronizarRascunho();
}
// um passo de desfazer por ação: guarda como estava ANTES
function levDetMudar(fazer, antes) {
  levDF.hist.push(antes || JSON.stringify(levDF.p.medidas_foto || [])); if (levDF.hist.length > 60) levDF.hist.shift();
  if (fazer) fazer();
  levDetRecalcular();
  levDetGravar(); levDetMontar();
}
function levDetDesfazer() {
  if (!levDF.hist.length) return;
  const v = JSON.parse(levDF.hist.pop()); if (v.length) levDF.p.medidas_foto = v; else delete levDF.p.medidas_foto;
  levDF.sel = ""; levDetGravar(); levDetMontar();
}
function levDetMontar() {
  const el = document.getElementById("levf"); if (!el) return;
  levDetCampoFechar();
  const p = levDF.p, i = p.fotos.indexOf(levDF.fid), lista = levDetMedidasDe(p, levDF.fid);
  el.innerHTML = `<div class="levd-barra"><button class="btn peq" data-levdf="pronto">Pronto</button><button class="btn o peq" data-levdf="desfaz" ${levDF.hist.length ? "" : "disabled"}>↶ Desfazer</button><span class="levd-nome">D${p.numero}${p.titulo ? " " + esc(p.titulo) : ""} · foto ${i + 1} de ${p.fotos.length}</span></div>
    <div class="levd-ferr">${p.fotos.length > 1 ? `<button class="btn o peq" data-levdf="ant" aria-label="Foto anterior">◀</button><button class="btn o peq" data-levdf="prox" aria-label="Próxima foto">▶</button>` : ""}<label class="btn o peq">Outra foto<input type="file" accept="image/*" id="levdf-arq" hidden></label><button class="btn o peq" data-levdf="apaga" ${levDF.sel ? "" : "disabled"}>Apagar medida</button>${(() => { const s = levDetMedida(levDF.sel); const ok = s && s.medida && !s.estimada; return `<button class="btn o peq" data-levdf="ref" ${ok ? "" : "disabled"} title="Marque dois pontos de uma medida conhecida, digite o valor e toque aqui: as outras medidas da foto saem por proporção">${s && s.ref ? "Tirar referência" : "Usar como referência"}</button>`; })()}</div>
    ${levDF.img ? '<canvas id="levf-cv"></canvas>' : '<div class="card">Esta foto não está neste aparelho: ela já foi para a pasta de fotos de obra do projeto. Meça no aparelho que tirou a foto, ou no Dudoo do computador.</div>'}
    <div class="levd-painel" style="display:block;position:static">${lista.map((m) => `<div class="levd-p-item ${m.medida == null ? "lev-falta-borda" : ""}" data-levdf="digita" data-id="${m.id}">${esc(levDetRotulo(m))}: <b>${m.medida == null ? "? tocar para digitar" : levDetValor(m)}</b></div>`).join("") || (levDF.img ? '<div class="mini">Arraste de um ponto a outro da foto e digite a medida. Para calcular as outras: digite uma medida conhecida e toque em "Usar como referência".</div>' : "")}</div>`;
  const arq = document.getElementById("levdf-arq"); if (arq) arq.addEventListener("change", (e) => levDetNovaFoto(e.target.files[0]));
  const cv = document.getElementById("levf-cv"); if (!cv) return;
  cv.addEventListener("pointerdown", levDetDown); cv.addEventListener("pointermove", levDetMove); cv.addEventListener("pointerup", levDetUp); cv.addEventListener("pointercancel", levDetUp);
  cv.addEventListener("touchend", levDetToqueFim, { passive: false });
  levDetTamanho(cv); levDetPintar();
}
function levDetTamanho(cv) {
  const img = levDF.img, el = document.getElementById("levf"), largura = (el.clientWidth || window.innerWidth || 360), altura = Math.max(220, Math.round(window.innerHeight * 0.64));
  const f = Math.min(largura / img.width, altura / img.height), w = Math.round(img.width * f), h = Math.round(img.height * f), dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px"; cv.style.alignSelf = "center";
}
function levDetPintar() {
  const cv = document.getElementById("levf-cv"); if (!cv || !levDF.img) return;
  const ctx = cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = cv.width / dpr, H = cv.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.drawImage(levDF.img, 0, 0, W, H); ctx.textAlign = "center";
  levDetMedidasDe(levDF.p, levDF.fid).forEach((m) => {
    const x1 = m.x1 * W, y1 = m.y1 * H, x2 = m.x2 * W, y2 = m.y2 * H, sel = m.id === levDF.sel, cor = m.medida == null ? "#D8281E" : "#E2572B";
    [["#FFFFFF", sel ? 7 : 5], [cor, sel ? 4 : 2.5]].forEach(([c, e]) => { ctx.strokeStyle = c; ctx.lineWidth = e; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); });
    [[x1, y1], [x2, y2]].forEach(([x, y]) => { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x, y, sel ? 7 : 5, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); });
    // cartão: valor grande, número e nome embaixo
    const v = levDetValor(m), r = levDetRotulo(m);
    ctx.font = "700 16px Jost, sans-serif"; const lv = ctx.measureText(v).width; ctx.font = "500 11px Jost, sans-serif"; const lr = ctx.measureText(r).width;
    const w = Math.max(lv, lr) + 16, h = 36, cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, (x1 + x2) / 2)), cy = Math.max(2, Math.min(H - h - 2, (y1 + y2) / 2 - h - 10));
    levDF.cartoes[m.id] = [cx - w / 2, cy, w, h];
    ctx.fillStyle = "rgba(255,255,255,.94)"; ctx.fillRect(cx - w / 2, cy, w, h); ctx.strokeStyle = cor; ctx.lineWidth = sel ? 2 : 1; ctx.strokeRect(cx - w / 2, cy, w, h);
    ctx.fillStyle = "#1F1E1B"; ctx.font = "700 16px Jost, sans-serif"; ctx.fillText(v, cx, cy + 17); ctx.font = "500 11px Jost, sans-serif"; ctx.fillStyle = "#6F6D68"; ctx.fillText(r, cx, cy + 30);
  });
}
function levDetPonto(e) { const r = document.getElementById("levf-cv").getBoundingClientRect(); return { f: [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))], px: e.clientX - r.left, py: e.clientY - r.top, W: r.width, H: r.height }; }
// o que está sob o ponteiro: ponta 1, ponta 2 ou a medida inteira (linha ou cartão)
function levDetAcerto(q) {
  const lista = levDetMedidasDe(levDF.p, levDF.fid).slice().reverse();
  for (const m of lista) for (const n of [1, 2]) if (Math.hypot(m["x" + n] * q.W - q.px, m["y" + n] * q.H - q.py) < 24) return { m, ponta: n };
  for (const m of lista) {
    const c = levDF.cartoes[m.id]; if (c && q.px >= c[0] && q.px <= c[0] + c[2] && q.py >= c[1] && q.py <= c[1] + c[3]) return { m, ponta: 0, cartao: true };
    const ax = m.x1 * q.W, ay = m.y1 * q.H, dx = m.x2 * q.W - ax, dy = m.y2 * q.H - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.px - ax) * dx + (q.py - ay) * dy) / l2));
    if (Math.hypot(q.px - ax - dx * t, q.py - ay - dy * t) < 14) return { m, ponta: 0 };
  }
  return null;
}
function levDetDown(e) {
  if (levCanetaIgnorar(e)) return;
  if (!levDF.img || levDF.arr) return;                                  // um ponteiro por vez (palma apoiada não cria medida)
  if (document.getElementById("levf-cota")) { levDetCampoFechar(); return; }
  e.preventDefault();
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro simulado */ }
  const q = levDetPonto(e), hit = levDetAcerto(q), antes = JSON.stringify(levDF.p.medidas_foto || []);
  if (hit) { levDF.sel = hit.m.id; levDF.arr = { id: hit.m.id, ponta: hit.ponta, p0: q.f, c0: Object.assign({}, hit.m), px: q.px, py: q.py, antes, ptr: e.pointerId }; }
  else {
    const m = { id: "m" + levId(), foto: levDF.fid, numero: levDetNumero(levDF.p), nome: "", medida: null, x1: q.f[0], y1: q.f[1], x2: q.f[0], y2: q.f[1] };
    (levDF.p.medidas_foto = levDF.p.medidas_foto || []).push(m); levDF.sel = m.id;
    levDF.arr = { id: m.id, ponta: 2, novo: true, p0: q.f, c0: Object.assign({}, m), px: q.px, py: q.py, antes, ptr: e.pointerId };
  }
  levDetPintar(); levDetLupa(e);
}
function levDetMove(e) {
  const g = levDF.arr; if (!g || e.pointerId !== g.ptr) return;
  e.preventDefault();
  const q = levDetPonto(e), m = levDetMedida(g.id); if (!m) return;
  if (!g.mexeu && Math.hypot(q.px - g.px, q.py - g.py) < 6) return;
  g.mexeu = true;
  if (g.ponta) { m["x" + g.ponta] = q.f[0]; m["y" + g.ponta] = q.f[1]; }
  else {                                                               // arrasta inteira sem sair da foto nem mudar de tamanho
    const c = g.c0, dx = Math.max(-Math.min(c.x1, c.x2), Math.min(1 - Math.max(c.x1, c.x2), q.f[0] - g.p0[0])), dy = Math.max(-Math.min(c.y1, c.y2), Math.min(1 - Math.max(c.y1, c.y2), q.f[1] - g.p0[1]));
    m.x1 = c.x1 + dx; m.x2 = c.x2 + dx; m.y1 = c.y1 + dy; m.y2 = c.y2 + dy;
  }
  levDetPintar(); levDetLupa(e);
}
function levDetUp(e) {
  const g = levDF.arr; if (!g || e.pointerId !== g.ptr) return;
  levDF.arr = null; levDetLupaFechar();
  const m = levDetMedida(g.id); if (!m) return;
  const cv = document.getElementById("levf-cv"), r = cv.getBoundingClientRect();
  if (g.novo) {
    if (Math.hypot((m.x2 - m.x1) * r.width, (m.y2 - m.y1) * r.height) < 14) {      // só um toque: não cria nada
      levDF.p.medidas_foto = JSON.parse(g.antes); if (!levDF.p.medidas_foto.length) delete levDF.p.medidas_foto; levDF.sel = ""; levDetMontar(); return;
    }
    levDetArredondar(m);
    if (levDetEscala()) { m.estimada = true; levDetMudar(null, g.antes); avisar("Medida calculada pela referência (≈). Toque nela para digitar o valor da trena."); return; }      // com referência, a medida já nasce calculada
    levDetMudar(null, g.antes); levDetCampo(g.id); levDF.focoNovo = true; return;
  }
  if (g.mexeu) { levDetArredondar(m); levDetMudar(null, g.antes); return; }
  levDetMontar(); levDetCampo(g.id); levDF.focoNovo = true;
}
function levDetArredondar(m) { ["x1", "y1", "x2", "y2"].forEach((k) => { m[k] = Math.round(m[k] * 10000) / 10000; }); }
function levDetLupa(e) {
  const el = document.getElementById("levf"), cv = document.getElementById("levf-cv"); if (!el || !cv) return;
  let l = document.getElementById("levf-lupa"); if (!l) { l = document.createElement("canvas"); l.id = "levf-lupa"; l.setAttribute("aria-hidden", "true"); el.appendChild(l); }
  levLupaCopiar(l, cv, { x: e.clientX, y: e.clientY }, null);
}
function levDetLupaFechar() { const l = document.getElementById("levf-lupa"); if (l) l.remove(); }
// mesmo campo direto da cota da planta (aceita a trena em modo teclado), com o nome opcional embaixo
function levDetCampo(id) {
  const el = document.getElementById("levf"), m = levDetMedida(id); if (!el || !m) return;
  levDetCampoFechar(); levDF.sel = id; levDetPintar();
  const box = document.createElement("div"); box.id = "levf-cota";
  box.innerHTML = `<div class="levd-cota-l"><b>M${String(m.numero).padStart(2, "0")}</b><button type="button" class="btn o peq" data-cota-ac="fechar" aria-label="Cancelar">×</button></div>
    <div class="levd-cota-l"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Medida em cm" placeholder="cm"><button type="button" class="btn peq" data-cota-ac="ok">OK</button></div>
    <div class="levd-cota-l"><input type="text" class="levf-nome" maxlength="60" autocomplete="off" aria-label="Nome da medida (opcional)" placeholder="nome (opcional)" value="${esc(m.nome || "")}"></div>
    <div class="levd-cota-aviso"></div>`;
  el.appendChild(box);
  const nome = box.querySelector(".levf-nome");
  const aplicar = (mudaMedida, cm) => {
    const n = nome.value.trim().slice(0, 60), alvo = levDetMedida(id); levDetCampoFechar();
    if (!alvo || (n === (alvo.nome || "") && (!mudaMedida || cm === alvo.medida))) return;
    levDetMudar(() => { alvo.nome = n; if (mudaMedida) { alvo.medida = cm; delete alvo.estimada; if (!cm) delete alvo.ref; } });
  };
  const f = levCotaCampo(box, { atual: m.medida, fechar: levDetCampoFechar, gravar: (cm) => aplicar(true, cm), semMudar: () => aplicar(false) });
  box.style.left = Math.max(8, Math.round((el.clientWidth - 272) / 2)) + "px"; box.style.top = "56px";      // metade de cima: o teclado cobre a de baixo
  f.focar();
}
function levDetToqueFim(e) {
  if (!levDF.focoNovo) return;
  levDF.focoNovo = false;
  const campo = document.querySelector("#levf-cota input"); if (!campo) return;
  if (e.cancelable) e.preventDefault();
  campo.blur(); campo.focus(); if (campo.setSelectionRange) campo.setSelectionRange(0, campo.value.length);
}
function levDetCampoFechar() { const b = document.getElementById("levf-cota"); if (!b) return; const c = b.querySelector("input"); if (c && c.blur) c.blur(); b.remove(); }
async function levDetNovaFoto(arq) {
  if (!arq) return;
  try { const fid = await levDetGuardarFoto(levDF.a, levDF.p, arq); levDF.fid = fid; levDF.sel = ""; levDF.hist = []; await levDetCarregar(); }
  catch (e) { avisar("Não consegui guardar a foto."); }
}
// reduz, guarda no aparelho, põe no detalhe e na fila de envio para a pasta de fotos de obra
async function levDetGuardarFoto(a, p, arq) {
  const img = await comprimirImagem(arq), fid = "pf" + levId() + Date.now().toString(36).slice(-4);
  await levFotoGuardar(fid, img); p.fotos.push(fid); p.novas = p.novas || []; p.novas.push(fid); levTocar();
  const { data, hora } = medDataLocal();
  await levFilaFoto({ id: fid, ambiente: `${a.nome} - Detalhe D${p.numero}${p.titulo ? " " + p.titulo : ""}`, data, hora, medidas: [], tipo_foto: "pino" }, img);
  p.novas = p.novas.filter((x) => x !== fid); levMarcarSujo();
  return fid;
}
// Botão "Foto com medidas" da grade do ambiente (17/12/2026): reaproveita o Detalhe (pino) com foto e medidas em cima dela. Abre câmera/galeria, guarda a foto no Detalhe e abre a tela de medidas.
function levFotoMedidasNova(a) {
  if (!a) return;
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none"; document.body.appendChild(inp);
  inp.addEventListener("cancel", () => inp.remove());
  inp.addEventListener("change", async () => {
    const arq = (inp.files || [])[0]; inp.remove(); if (!arq) return;
    const g = (a.fechado !== false && a.cantos.length >= 3 && typeof levGeo === "function" ? levGeo(a).pontos : a.cantos), pts = g && g.length ? g : [[0, 0]];
    const p = { id: "n" + levId(), numero: levNumeroPino(a), titulo: "Foto com medidas", obs: "", x: Math.round(pts.reduce((t, q) => t + q[0], 0) / pts.length), y: Math.round(pts.reduce((t, q) => t + q[1], 0) / pts.length), parede: null, altura: null, fotos: [], novas: [] };
    a.pinos = a.pinos || []; a.pinos.push(p);
    try { const fid = await levDetGuardarFoto(a, p, arq); levTocar(); await levDetFotoAbrir(a, p, fid, () => levTocar()); avisar("Marque dois pontos de uma medida conhecida, digite o valor e toque em Usar como referência."); }
    catch (e) { a.pinos = a.pinos.filter((q) => q !== p); levTocar(); avisar("Não consegui guardar a foto."); }
  });
  inp.click();
}
function levDetFotoFechar() {
  levDetCampoFechar(); const el = document.getElementById("levf"); if (el) el.remove();
  const sair = levDF.sair; levDF.sair = null; if (sair) sair();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levf [data-levdf]"); if (!b) return;
  e.stopPropagation(); const ac = b.dataset.levdf, p = levDF.p;
  if (ac === "pronto") levDetFotoFechar();
  else if (ac === "desfaz") levDetDesfazer();
  else if (ac === "ant" || ac === "prox") { const n = p.fotos.length; levDF.fid = p.fotos[(p.fotos.indexOf(levDF.fid) + (ac === "prox" ? 1 : n - 1)) % n]; levDF.sel = ""; levDF.hist = []; levDetCarregar(); }
  else if (ac === "apaga") { const id = levDF.sel; if (!id) return; levDF.sel = ""; levDetMudar(() => { p.medidas_foto = p.medidas_foto.filter((m) => m.id !== id); if (!p.medidas_foto.length) delete p.medidas_foto; }); }
  else if (ac === "digita") levDetCampo(b.dataset.id);
  else if (ac === "ref") {
    const id = levDF.sel, m = levDetMedida(id); if (!m || !m.medida || m.estimada) return;
    levDetMudar(() => { const tira = m.ref; levDetMedidasDe(p, levDF.fid).forEach((q) => delete q.ref); if (!tira) { m.ref = true; } });
    if (m.ref) avisar("Referência marcada. As próximas medidas desta foto saem calculadas (≈).");
  }
}, true);
