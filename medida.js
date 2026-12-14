/* Dudoo Web — Medida na foto (Projetos → o projeto → Resumo → "Medida na foto"). 03/12/2026, Eduardo: na obra, conferir uma medida e marcá-la direto em cima da foto.
   A pessoa tira (ou escolhe) a foto, arrasta o dedo para traçar a cota (linha com travessões nas pontas), digita a medida ("2,40 m", "conferir vão") e salva.
   O app só DESENHA e escreve o que foi digitado: não calcula medida pela foto. A foto sai com as cotas queimadas (JPEG pequeno, como `comprimirImagem`) pelo canal de
   comandos de sempre (`medida_foto`); o Dudoo do computador grava em FOTOS/02_Fotos obra/<data>/ do projeto (medida_foto_web_service.py). */
"use strict";

const COR_COTA = "#FF5A1F";
const COR_CONTORNO_COTA = "#1B1B1B";
const LADO_BASE_MEDIDA = 1600;
const BYTES_MAXIMOS_MEDIDA = 300000;          // o comando do Wix aceita ~500 KB com o base64
const RAIO_TOQUE_MEDIDA = 28;                  // px da tela: quão perto do dedo conta como "na ponta" ou "na linha"

const med = { aberto: false, projeto: "", img: null, base: null, cotas: [], sel: -1, arrasto: null, historico: [] };

function medCanvasDesenhar(ctx, largura, altura, cotas, selecionada, escala) {
  const lado = Math.max(largura, altura), traco = Math.max(4, lado * 0.008 * escala), travessao = Math.max(16, lado * 0.034 * escala);
  const fonte = Math.max(26, lado * 0.05 * escala);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  cotas.forEach((c, n) => {
    const dx = c.x2 - c.x1, dy = c.y2 - c.y1, comp = Math.hypot(dx, dy) || 1, nx = -dy / comp, ny = dx / comp;
    const risca = (largura_linha, cor) => {
      ctx.strokeStyle = cor; ctx.lineWidth = largura_linha;
      ctx.beginPath(); ctx.moveTo(c.x1, c.y1); ctx.lineTo(c.x2, c.y2);
      ctx.moveTo(c.x1 + nx * travessao, c.y1 + ny * travessao); ctx.lineTo(c.x1 - nx * travessao, c.y1 - ny * travessao);
      ctx.moveTo(c.x2 + nx * travessao, c.y2 + ny * travessao); ctx.lineTo(c.x2 - nx * travessao, c.y2 - ny * travessao);
      ctx.stroke();
    };
    risca(traco + 4 * escala, COR_CONTORNO_COTA);          // contorno escuro: aparece também em foto clara
    risca(traco, COR_COTA);
    if (selecionada === n) {                                // pontas grandes pra arrastar
      [[c.x1, c.y1], [c.x2, c.y2]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, travessao * 0.7, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fill(); ctx.lineWidth = traco; ctx.strokeStyle = COR_COTA; ctx.stroke(); });
    }
    const texto = String(c.texto || "").trim();
    if (!texto) return;
    ctx.font = `700 ${fonte}px Jost, -apple-system, Helvetica, Arial, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let mx = (c.x1 + c.x2) / 2 + nx * (travessao + fonte * 0.7), my = (c.y1 + c.y2) / 2 + ny * (travessao + fonte * 0.7);
    if (ny > 0 || (ny === 0 && nx > 0)) { mx = (c.x1 + c.x2) / 2 - nx * (travessao + fonte * 0.7); my = (c.y1 + c.y2) / 2 - ny * (travessao + fonte * 0.7); }      // texto sempre acima da linha
    const meia = ctx.measureText(texto).width / 2 + fonte * 0.2;
    mx = Math.min(Math.max(mx, meia + 4), largura - meia - 4); my = Math.min(Math.max(my, fonte), altura - fonte);
    ctx.lineWidth = Math.max(4, fonte * 0.22); ctx.strokeStyle = COR_CONTORNO_COTA; ctx.strokeText(texto, mx, my);
    ctx.fillStyle = COR_COTA; ctx.fillText(texto, mx, my);
  });
}

function medDesenharTela() {
  const cv = $("#med-canvas"); if (!cv || !med.base) return;
  const ctx = cv.getContext("2d");
  ctx.drawImage(med.base, 0, 0, cv.width, cv.height);
  medCanvasDesenhar(ctx, cv.width, cv.height, med.cotas, med.sel, 1);          // a tela mostra EXATAMENTE o que vai na foto
}

function medPonto(e) {
  const cv = $("#med-canvas"), r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height, f: cv.width / r.width };
}

function medAcharToque(p) {
  const raio = RAIO_TOQUE_MEDIDA * p.f;
  for (let n = med.cotas.length - 1; n >= 0; n--) {
    const c = med.cotas[n];
    if (Math.hypot(p.x - c.x1, p.y - c.y1) <= raio) return { n, parte: "p1" };
    if (Math.hypot(p.x - c.x2, p.y - c.y2) <= raio) return { n, parte: "p2" };
  }
  for (let n = med.cotas.length - 1; n >= 0; n--) {
    const c = med.cotas[n], dx = c.x2 - c.x1, dy = c.y2 - c.y1, q = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / q));
    if (Math.hypot(p.x - (c.x1 + t * dx), p.y - (c.y1 + t * dy)) <= raio) return { n, parte: "corpo", ox: p.x, oy: p.y };
  }
  return null;
}

function medGuardarHistorico() { med.historico.push(JSON.stringify(med.cotas)); if (med.historico.length > 40) med.historico.shift(); }

function medAtualizarBarra() {
  const campo = $("#med-texto"), c = med.cotas[med.sel];
  if (campo) { campo.disabled = !c; campo.value = c ? (c.texto || "") : ""; campo.placeholder = c ? "Medida (ex.: 2,40 m ou conferir vão)" : "Arraste na foto para traçar a cota"; }
  const apagar = $("#med-apagar"); if (apagar) apagar.disabled = !c;
  const desfazer = $("#med-desfazer"); if (desfazer) desfazer.disabled = !med.historico.length;
  const salvar = $("#med-salvar"); if (salvar) salvar.disabled = !med.cotas.length;
}

function medLigarCanvas() {
  const cv = $("#med-canvas");
  cv.style.touchAction = "none";
  cv.addEventListener("pointerdown", (e) => {
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const p = medPonto(e), alvo = medAcharToque(p);
    if (alvo) { med.sel = alvo.n; medGuardarHistorico(); med.arrasto = Object.assign({ tipo: "mover" }, alvo, { ox: p.x, oy: p.y }); }
    else { medGuardarHistorico(); med.cotas.push({ x1: p.x, y1: p.y, x2: p.x, y2: p.y, texto: "" }); med.sel = med.cotas.length - 1; med.arrasto = { tipo: "nova", n: med.sel }; }
    medDesenharTela(); medAtualizarBarra();
  });
  cv.addEventListener("pointermove", (e) => {
    if (!med.arrasto) return;
    e.preventDefault();
    const p = medPonto(e), a = med.arrasto, c = med.cotas[a.n]; if (!c) return;
    if (a.tipo === "nova" || a.parte === "p2") { c.x2 = p.x; c.y2 = p.y; }
    else if (a.parte === "p1") { c.x1 = p.x; c.y1 = p.y; }
    else { const dx = p.x - a.ox, dy = p.y - a.oy; c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy; a.ox = p.x; a.oy = p.y; }
    medDesenharTela();
  });
  const soltar = (e) => {
    if (!med.arrasto) return;
    const a = med.arrasto, c = med.cotas[a.n]; med.arrasto = null;
    if (c && a.tipo === "nova" && Math.hypot(c.x2 - c.x1, c.y2 - c.y1) < 20 * medPonto(e).f) {          // toque sem arrastar: não é cota
      med.cotas.pop(); med.historico.pop(); med.sel = -1;
    }
    medDesenharTela(); medAtualizarBarra();
    const campo = $("#med-texto"); if (campo && !campo.disabled && med.sel >= 0 && !med.cotas[med.sel].texto) campo.focus();
  };
  cv.addEventListener("pointerup", soltar); cv.addEventListener("pointercancel", soltar);
}

function medAbrirEditor() {
  const t = $("#med-corpo"), proporcao = med.base.width / med.base.height;
  t.innerHTML = `<div class="med-quadro"><canvas id="med-canvas" width="${med.base.width}" height="${med.base.height}" style="aspect-ratio:${proporcao}"></canvas></div>
    <input class="campo" id="med-texto" inputmode="text" autocomplete="off" disabled placeholder="Arraste na foto para traçar a cota">
    <div class="med-botoes"><button class="btn o peq" id="med-desfazer" disabled>Desfazer</button><button class="btn o peq" id="med-apagar" disabled>Apagar cota</button><button class="btn o peq" id="med-limpar">Limpar</button></div>
    <div class="mini">Arraste para traçar. Toque numa ponta para ajustar e no meio da linha para mover. Cada cota leva a sua medida.</div>
    <button class="btn" id="med-salvar" disabled>Salvar na pasta de obra do projeto</button>`;
  medLigarCanvas(); medDesenharTela(); medAtualizarBarra();
}

function medCarregarArquivo(arquivo) {
  const url = URL.createObjectURL(arquivo), img = new Image();
  img.onload = () => {
    const f = Math.min(1, LADO_BASE_MEDIDA / Math.max(img.width, img.height)), base = document.createElement("canvas");
    base.width = Math.max(1, Math.round(img.width * f)); base.height = Math.max(1, Math.round(img.height * f));
    base.getContext("2d").drawImage(img, 0, 0, base.width, base.height);
    URL.revokeObjectURL(url);
    med.base = base; med.cotas = []; med.sel = -1; med.historico = [];
    medAbrirEditor();
  };
  img.onerror = () => { URL.revokeObjectURL(url); avisar("Não consegui ler essa foto."); };
  img.src = url;
}

function medDataLocal() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return { data: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, hora: `${p(d.getHours())}${p(d.getMinutes())}` };
}

function medGerarJpeg() {
  let lado = Math.max(med.base.width, med.base.height), q = 0.8, saida = "";
  for (let t = 0; t < 6; t++) {
    const f = Math.min(1, lado / Math.max(med.base.width, med.base.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(med.base.width * f)); c.height = Math.max(1, Math.round(med.base.height * f));
    const ctx = c.getContext("2d");
    ctx.drawImage(med.base, 0, 0, c.width, c.height);
    medCanvasDesenhar(ctx, c.width, c.height, med.cotas.map((k) => ({ x1: k.x1 * f, y1: k.y1 * f, x2: k.x2 * f, y2: k.y2 * f, texto: k.texto })), -1, 1);
    saida = c.toDataURL("image/jpeg", q);
    if (saida.length * 0.75 < BYTES_MAXIMOS_MEDIDA) break;
    lado = Math.round(lado * 0.82); q = Math.max(0.55, q - 0.05);
  }
  return saida;
}

function medSalvar() {
  const p = ((estado.dados && estado.dados.projetos) || []).find((x) => x.id === med.projeto);
  if (!p || !med.cotas.length) return;
  const { data, hora } = medDataLocal(), ambiente = (($("#med-ambiente") || {}).value || med.ambiente || "").trim();
  const imagem = medGerarJpeg(), id = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const medidas = med.cotas.map((c) => String(c.texto || "").trim()).filter(Boolean);
  comando("medida_foto", { projeto: p.codigo, ambiente, data, hora, medidas, local_id: id, imagem }, null);
  medGuardarNoCelular({ id, projeto: med.projeto, ambiente, data, medidas }, imagem);
  medFechar();
  avisar("Foto com a medida enviada. Ela fica na lista do projeto, aqui no aparelho, e entra na pasta de fotos de obra quando o Dudoo do computador abrir.");
}

// Lista das fotos com medida feitas neste celular (03/12/2026, Eduardo: "tem como ela ficar listada ali... para eu poder abrir?"): guarda uma cópia
// reduzida no aparelho (as 8 mais recentes) e mostra no Resumo do projeto; tocar abre a foto grande, com Compartilhar/Salvar.
const CHAVE_MEDIDAS = "dudoo_medidas_enviadas", MAX_MEDIDAS_NO_CELULAR = 8;

function medGuardarNoCelular(info, jpeg) {
  const img = new Image();
  img.onload = () => {
    const f = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * f)); c.height = Math.max(1, Math.round(img.height * f));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const lista = ler(CHAVE_MEDIDAS, []);
    lista.unshift({ ...info, salvo_em: Date.now(), imagem:c.toDataURL("image/jpeg", 0.7) });
    while (lista.length > MAX_MEDIDAS_NO_CELULAR) lista.pop();
    gravar(CHAVE_MEDIDAS, lista);
    if (estado.aba === "projetos" && estado.projeto === info.projeto) desenhar();
  };
  img.src = jpeg;
}

function podarMedidasApagadas() {                 // foto apagada no Dudoo sai da lista do celular (14/12/2026): só as dos últimos 45 dias, salvas há mais de 10 min e já fora da fila
  const e = estado.dados && estado.dados.medidas_existentes;
  if (!e || !Array.isArray(e.ids) || !e.desde) return;
  const ids = new Set(e.ids), todas = ler(CHAVE_MEDIDAS, []);
  const limpo = (v) => String(v || "").replace(/[^0-9A-Za-z]/g, "").slice(0, 12);
  const ficam = todas.filter((m) => !m.id || String(m.data || "") < e.desde || ids.has(limpo(m.id)) || (m.salvo_em && Date.now() - m.salvo_em < 600000)
    || estado.fila.some((f) => f.payload && limpo(f.payload.local_id) === limpo(m.id)));
  if (ficam.length !== todas.length) gravar(CHAVE_MEDIDAS, ficam);
}

function listaDeMedidas(projetoId) {
  podarMedidasApagadas();
  const lista = ler(CHAVE_MEDIDAS, []).filter((m) => m.projeto === projetoId);
  if (!lista.length) return "";
  const data = (iso) => String(iso || "").split("-").reverse().join("/");
  return `<h2 class="sec">Medidas na foto · ${lista.length}</h2><div class="med-lista">${lista.map((m) => `<button class="med-item" data-med-ver="${esc(m.id)}"><img src="${m.imagem}" alt=""><span>${esc(m.medidas.join(" · ") || "sem texto")}</span><i>${esc(data(m.data))}${m.ambiente ? " · " + esc(m.ambiente) : ""}</i></button>`).join("")}</div>`;
}

function medVerFoto(id) {
  const m = ler(CHAVE_MEDIDAS, []).find((x) => x.id === id);
  if (!m) return;
  const el = document.createElement("div");
  el.id = "med-ver";
  el.innerHTML = `<div class="med-topo"><button class="btn o peq" data-med-fechar-ver>Fechar</button><b>${esc(m.medidas.join(" · ") || "Medida")}</b><button class="btn o peq" data-med-compartilhar>Salvar / enviar</button></div><img src="${m.imagem}" alt="">`;
  document.body.appendChild(el); document.body.style.overflow = "hidden";
  el._m = m;
}

document.addEventListener("click", async (e) => {
  const ver = e.target.closest && e.target.closest("[data-med-ver]");
  if (ver) { e.preventDefault(); e.stopPropagation(); medVerFoto(ver.dataset.medVer); return; }
  const aberto = document.getElementById("med-ver");
  if (!aberto) return;
  if (e.target.closest("[data-med-fechar-ver]")) { aberto.remove(); document.body.style.overflow = ""; return; }
  if (e.target.closest("[data-med-compartilhar]")) {
    try {
      const blob = await (await fetch(aberto._m.imagem)).blob(), arquivo = new File([blob], `medida ${aberto._m.data}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) await navigator.share({ files: [arquivo] });
      else avisar("Segure o dedo na foto para salvar.");
    } catch (_) { /* cancelou */ }
  }
}, true);

function medFechar() { const el = document.getElementById("medida"); if (el) el.remove(); med.aberto = false; med.base = null; med.cotas = []; document.body.style.overflow = ""; }

function medAbrir(projetoId) {
  medFechar();
  const p = ((estado.dados && estado.dados.projetos) || []).find((x) => x.id === projetoId);
  if (!p) return;
  med.aberto = true; med.projeto = projetoId; med.ambiente = "";
  const el = document.createElement("div");
  el.id = "medida";
  el.innerHTML = `<div class="med-topo"><button class="btn o peq" id="med-fechar">Cancelar</button><b>Medida na foto</b><span></span></div>
    <div class="med-projeto mini">${esc(p.codigo)} ${esc(p.nome)}</div>
    <input class="campo" id="med-ambiente" autocomplete="off" placeholder="Ambiente (opcional): cozinha, banho suíte…">
    <div id="med-corpo"><div class="med-botoes"><button class="btn" id="med-camera">Tirar foto</button><button class="btn o" id="med-galeria">Escolher da galeria</button></div>
      <div class="mini">A foto marcada fica na lista do projeto aqui no aparelho e vai para a pasta de fotos de obra no computador.</div></div>
    <input type="file" id="med-arq-camera" accept="image/*" capture="environment" hidden><input type="file" id="med-arq-galeria" accept="image/*" hidden>`;
  document.body.appendChild(el); document.body.style.overflow = "hidden";
}

document.addEventListener("click", (e) => {
  const alvo = e.target.closest && e.target.closest("[data-acao='medida-foto'],#med-fechar,#med-camera,#med-galeria,#med-desfazer,#med-apagar,#med-limpar,#med-salvar");
  if (!alvo) return;
  if (alvo.dataset && alvo.dataset.acao === "medida-foto") { e.preventDefault(); e.stopPropagation(); medAbrir(estado.projeto); return; }
  e.stopPropagation();
  if (alvo.id === "med-fechar") { if (!med.cotas.length || confirm("Descartar as cotas desta foto?")) medFechar(); return; }
  if (alvo.id === "med-camera") { $("#med-arq-camera").value = ""; $("#med-arq-camera").click(); return; }
  if (alvo.id === "med-galeria") { $("#med-arq-galeria").value = ""; $("#med-arq-galeria").click(); return; }
  if (alvo.id === "med-desfazer") { if (med.historico.length) { med.cotas = JSON.parse(med.historico.pop()); med.sel = -1; medDesenharTela(); medAtualizarBarra(); } return; }
  if (alvo.id === "med-apagar") { if (med.sel >= 0) { medGuardarHistorico(); med.cotas.splice(med.sel, 1); med.sel = -1; medDesenharTela(); medAtualizarBarra(); } return; }
  if (alvo.id === "med-limpar") { if (med.cotas.length && confirm("Apagar todas as cotas?")) { medGuardarHistorico(); med.cotas = []; med.sel = -1; medDesenharTela(); medAtualizarBarra(); } return; }
  if (alvo.id === "med-salvar") medSalvar();
}, true);

document.addEventListener("input", (e) => {
  if (e.target && e.target.id === "med-texto" && med.sel >= 0 && med.cotas[med.sel]) { med.cotas[med.sel].texto = e.target.value; medDesenharTela(); medAtualizarBarra(); }
}, true);

document.addEventListener("change", (e) => {
  if (e.target && (e.target.id === "med-arq-camera" || e.target.id === "med-arq-galeria") && e.target.files[0]) {
    med.ambiente = (($("#med-ambiente") || {}).value || "").trim();
    medCarregarArquivo(e.target.files[0]);
  }
}, true);
