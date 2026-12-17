/* Dudoo Web — LEVANTAMENTO DE OBRA, partes da página do ambiente (03/12/2026): digitar cota, ficha de observações, pé-direito e zonas, paredes em ângulo e diagonais,
   escadas, pinos de detalhe (com fotos) e a vista da parede (pontos existentes). Usa o estado e a geometria de levantamento.js. */
"use strict";

const LEV_FICHA = [
  { k: "forro", rot: "Tipo de forro", op: ["Gesso", "Laje aparente", "Madeira", "PVC", "Sem forro"] },
  { k: "piso", rot: "Tipo de piso", op: ["Porcelanato", "Madeira", "Cimentado/contrapiso", "Vinílico", "Cerâmica", "Sem acabamento"] },
  { k: "revestimento", rot: "Parede / revestimento atual", op: ["Pintura", "Reboco", "Tijolo", "Azulejo"] },
  { k: "estado_paredes", rot: "Estado das paredes (prumo, umidade, trincas)", livre: true },
  { k: "esquadrias", rot: "Esquadrias existentes (material)", op: ["Alumínio", "Madeira", "Ferro", "PVC"] },
  { k: "pontos_existentes", rot: "Pontos existentes (elétrica, hidro, ar-condicionado, gás)", livre: true },
  { k: "hidro", rot: "Hidro/esgoto aparentes", livre: true },
  { k: "estrutura", rot: "Vigas, pilares, desníveis", livre: true },
  { k: "desnivel_cm", rot: "Altura do desnível (cm)", num: true },
  { k: "cota_piso", rot: "Cota do piso (cm) em relação ao piso de referência do pavimento (ex.: -5 = 5 cm abaixo); vai para o corte dos pisos", num: true },
  { k: "laje_acima", rot: "Há laje acima (acesso)", op: ["Sim, com acesso", "Sim, sem acesso", "Não (telhado)"] },
];
const LEV_ESCADA_REGRAS = { espelhoMin: 15, espelhoIdeal: 17, espelhoMax: 18, pisoMin: 25, blondelMin: 63, blondelMax: 64, larguraMin: 80 };
const LEV_FORMATOS_ESCADA = { reta: "Reta", l_patamar: "Em L com patamar", l_leque: "Em L com leque", u_patamar: "Em U com patamar", u_leque: "Em U com leque", curva: "Curva (helicoidal)" };
const levAmb = () => {
  if (typeof ed !== "undefined" && ed.amb && document.getElementById("levd")) return ed.amb;
  if (!lev.amb) return null;
  const real = (levAchar(lev.amb) || {}).amb; if (!real) return null;
  const rasc = lev.local && lev.local.rasc && lev.local.rasc[real.id];
  return rasc && (rasc.cantos || []).length >= 2 ? rasc : real;      // (05/12/2026) enquanto há rascunho do desenho ele é o ambiente de verdade: o Finalizar grava o rascunho POR CIMA do gravado, então a vista da parede e as fichas têm de enxergar e editar o rascunho (senão perdem a porta e os pontos)
};      // com o desenho aberto, o ambiente é o RASCUNHO dele
// ------------------------------------------------------------------ excluir item (vão, pino, escada, zona): botão vermelho + confirmação curta; entra no desfazer do desenho e no rascunho
const levBotaoExcluir = (rot) => `<button type="button" class="btn peq" id="lf-excluir" style="background:#B3261E;color:#fff;border-color:#B3261E;margin-top:12px;width:100%">${rot}</button>`;
function levLigarExcluir(pergunta, fazer) {
  const b = document.getElementById("lf-excluir"); if (!b) return;
  b.addEventListener("click", () => { if (!confirm(pergunta)) return; fecharFolha(); fazer(); });
}
function levExcluirItem(a, campo, id) {                              // tira do ambiente do formulário e do rascunho aberto no desenho (se forem objetos diferentes)
  const draft = (typeof ed !== "undefined" && ed.amb && document.getElementById("levd")) ? ed.amb : null, antes = draft ? levDesSnap() : null;
  [a, draft].filter(Boolean).forEach((x) => { if (Array.isArray(x[campo])) x[campo] = x[campo].filter((i) => i.id !== id); });
  if (draft) levDesMudou(antes); else levTocar();
  levMarcarSujo();
}
async function levFotoApagarLocal(fid) {                             // foto de pino excluído: sai da fila de envio (se ainda não foi) e do aparelho
  lev.local.fotosPend = (lev.local.fotosPend || []).filter((m) => m.id !== fid); levGravar();
  try { const db = await levFotosDb(); const t = db.transaction("f", "readwrite"); t.objectStore("f").delete(fid); t.objectStore("f").delete("pend:" + fid); } catch (e) { /* sem IndexedDB: nada a limpar */ }
}
const levTocar = () => { levMarcarSujo(); if (lev.tela === "amb") levDesenhar(); if (typeof ed !== "undefined" && ed.amb && document.getElementById("levd") && typeof levDesGuardar === "function") { levDesGuardar(); levDesRedesenhar(); } };

// (07/12/2026) Arruma a folha do levantamento: Salvar / Excluir / Cancelar presos no TOPO e rodas seguidas em grade (até 3 colunas). Chamar ANTES de montar as rodas: mudar a roda de lugar depois zera a rolagem (e o valor) dela.
function levFolhaArrumar() {
  const caixa = document.querySelector && document.querySelector("#folha .folha-caixa"); if (!caixa) return;
  const ehBloco = (e) => !!(e && e.matches("label.rot") && e.nextElementSibling && e.nextElementSibling.matches('div[id^="lf-roda-"]') && e.nextElementSibling.nextElementSibling && e.nextElementSibling.nextElementSibling.matches("input"));
  let el = caixa.firstElementChild;
  while (el) {
    const blocos = []; let prox = el;
    while (ehBloco(prox)) { const bloco = [prox, prox.nextElementSibling, prox.nextElementSibling.nextElementSibling]; blocos.push(bloco); prox = bloco[2].nextElementSibling; }
    if (blocos.length > 1) {                                             // uma roda sozinha continua centralizada na linha inteira
      const grade = document.createElement("div"); grade.className = "lf-rodas"; caixa.insertBefore(grade, el);
      blocos.forEach((bloco) => { const cel = document.createElement("div"); cel.className = "lf-cel"; cel.append(...bloco); grade.appendChild(cel); });
    }
    el = blocos.length ? prox : el.nextElementSibling;
  }
  const titulo = caixa.querySelector("h2"), ok = caixa.querySelector("#folha-ok"), cancelar = caixa.querySelector('button[data-folha="fechar"]'), excluir = caixa.querySelector("#lf-excluir");
  if (!titulo || !ok || !cancelar) return;
  const topo = document.createElement("div"), botoes = document.createElement("div"); topo.className = "folha-topo"; botoes.className = "folha-topo-bt";
  if (excluir) { excluir.style.margin = "0"; excluir.style.width = "auto"; if (excluir.textContent.startsWith("Excluir")) { excluir.title = excluir.textContent; excluir.textContent = "Excluir"; } }
  botoes.append(...[ok, excluir, cancelar].filter(Boolean)); topo.append(titulo, botoes); caixa.prepend(topo); caixa.classList.add("com-topo");
}
// ------------------------------------------------------------------ pequeno formulário na folha
function levForm(titulo, campos, rotulo, aoSalvar) {
  const html = campos.map((c) => {
    if (c.html) return c.html;
    const id = "lf-" + c.k;
    if (c.op) return `<label class="rot">${esc(c.rot)}</label><select class="campo" id="${id}">${c.op.map(([v, t]) => `<option value="${esc(v)}" ${String(c.v ?? "") === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    if (c.roda) return `<label class="rot">${esc(c.rot)}</label><div id="lf-roda-${c.k}"></div><input class="campo" id="${id}" inputmode="decimal" value="${esc(levFmt(c.v))}" autocomplete="off" style="display:none">`;   // seletor em roda (núcleo DudooRoda); tocar no valor central troca pelo campo de digitar
    if (c.area) return `<label class="rot">${esc(c.rot)}</label><textarea class="campo" id="${id}" rows="3">${esc(c.v ?? "")}</textarea>`;
    return `<label class="rot">${esc(c.rot)}</label><input class="campo" id="${id}" ${c.num ? 'inputmode="decimal"' : ""} value="${esc(c.num ? levFmt(c.v) : c.v ?? "")}" autocomplete="off">`;
  }).join("");
  abrirFolha(titulo, html, rotulo || "Salvar", () => {
    const v = {};
    campos.forEach((c) => { if (c.html) return; const el = $("#lf-" + c.k); v[c.k] = el ? (c.zero ? levRodaLer(el.value) : (c.num || c.roda) ? levNum(el.value) : el.value.trim()) : null; });
    return aoSalvar(v);
  });
  levFolhaArrumar();
  campos.forEach((c) => { if (c.roda) levRodaMontar(c); });
}
// Roda de números curtos (espessura, largura/altura de vão, pé-direito, folhas): o valor vai para o mesmo campo `lf-<k>` que o formulário já lê; digitar o valor exato continua possível.
const levRodaLer = (txt) => { const t = String(txt ?? "").trim().replace(",", "."), n = parseFloat(t); return t !== "" && Number.isFinite(n) ? n : null; };      // aceita zero e negativo (nível, cota do piso)
function levRodaMontar(c) {
  const campo = document.getElementById("lf-" + c.k), el = document.getElementById("lf-roda-" + c.k); if (!campo || !el) return;
  if (typeof DudooRoda === "undefined") { campo.style.display = ""; el.style.display = "none"; return; }
  const r = c.roda, passos = r.passos || [r.passo || 1], recolhida = !!r.recolhida; let ip = Math.max(0, passos.indexOf(r.passo || passos[0])), digitando = false;   // recolhida: campo opcional/em lista; a roda só abre ao tocar (e o campo vazio continua vazio até rolar)
  const ctl = document.createElement("div"); ctl.className = "lf-roda-ctl"; el.insertAdjacentElement("afterend", ctl);
  const recolher = () => { campo.readOnly = true; el.style.display = "none"; ctl.style.display = "none"; campo.style.display = ""; };
  const digitar = () => { digitando = true; campo.readOnly = false; el.style.display = "none"; ctl.style.display = "none"; campo.style.display = ""; campo.focus(); if (campo.select) campo.select(); };
  const montar = (valor) => {
    if (el._roda) el._roda.destruir();
    el._roda = DudooRoda.criar(el, { min: r.min, max: r.max, passo: passos[ip], unidade: r.un === undefined ? "cm" : r.un, valor, aoMudar: (v) => { campo.value = levFmt(v); if (campo.dispatchEvent) campo.dispatchEvent(new Event("input", { bubbles: true })); }, aoDigitar: digitar });
    ctl.innerHTML = `<button type="button" class="btn o peq" data-rd="123" aria-label="Digitar no teclado">123</button>${passos.length > 1 ? `<button type="button" class="btn o peq" data-rd="passo" aria-label="Mudar o passo da roda">Passo ${levFmt(passos[ip])}</button>` : ""}${recolhida ? '<button type="button" class="btn o peq" data-rd="fechar">Pronto</button><button type="button" class="btn o peq" data-rd="limpar">Limpar</button>' : ""}`;
  };
  const abrir = () => {                                                  // tocou para ajustar: o valor que a roda mostra passa a valer ("Limpar" volta a vazio)
    const v = Math.max(r.min, Math.min(r.max, levRodaLer(campo.value) ?? r.padrao ?? r.min)); if (campo.value.trim() === "") campo.value = levFmt(v);
    campo.style.display = "none"; el.style.display = ""; ctl.style.display = ""; montar(v);
  };
  if (recolhida) { campo.readOnly = true; campo.placeholder = campo.placeholder || "Toque para ajustar"; campo.style.display = ""; el.style.display = "none"; ctl.style.display = "none"; campo.addEventListener("click", () => { if (campo.readOnly) abrir(); }); }
  else {
    const v0 = Math.max(r.min, Math.min(r.max, levRodaLer(campo.value) ?? r.padrao ?? r.min));
    if (r.mostrado && campo.value.trim() === "") campo.value = levFmt(v0);      // janela de UMA medida (08/12/2026, Eduardo): o número parado na roda vale ao Salvar, sem precisar girar
    montar(v0);
  }
  ctl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rd]"); if (!b) return;
    if (b.dataset.rd === "123") digitar(); else if (b.dataset.rd === "fechar") recolher(); else if (b.dataset.rd === "limpar") { campo.value = ""; recolher(); } else { ip = (ip + 1) % passos.length; montar(levRodaLer(campo.value) ?? el._roda.valor()); }
  });
  campo.addEventListener("blur", () => {
    if (!digitando) return; digitando = false;
    const v = levRodaLer(campo.value); if (v == null && recolhida) { recolher(); return; } if (v == null || v < r.min || v > r.max) return;
    if (recolhida) { recolher(); return; }
    if (el._roda.valores && !el._roda.valores.includes(v)) return;      // valor quebrado (meio centímetro): fica o campo, para a roda não mostrar outro número
    el._roda.definir(v); campo.style.display = "none"; el.style.display = ""; ctl.style.display = "";
  });
}
function levRodaDefinir(k, v) { const el = document.getElementById("lf-roda-" + k), campo = document.getElementById("lf-" + k); if (campo) campo.value = levFmt(v); if (el && el._roda) { el._roda.definir(v); } }

// ------------------------------------------------------------------ digitar uma cota pendente (e marcá-la como medida de trena)
function levNomeCota(a, id) {
  const m = { geral_x: "Geral na horizontal", geral_y: "Geral na vertical", pe_direito: "Pé-direito" }[id];
  if (m) return m;
  const p = id.match(/^parede:(\d+)/);
  if (id.startsWith("div:")) return `Divisória DV${((a.divisorias || []).findIndex((q) => "div:" + q.id === id)) + 1}`;
  return p ? `Parede ${LEV_PAR}${+p[1] + 1}` : id;
}
function levAplicarCota(a, id, v) {
  // medida de parede mudada fora do desenho: quem está encostado vai junto (dentro dele, o levDesMudou cuida)
  if (id.startsWith("parede:") && typeof levColaFora === "function" && !(typeof ed !== "undefined" && ed.amb && document.getElementById("levd"))) levColaFora(a, () => levCotaPor(a, id, v));
  else levCotaPor(a, id, v);
}
function levCotaPor(a, id, v) {
  const [t, x, y, z] = id.split(":");
  if (id === "pe_direito") a.pe_direito = v; else if (id === "geral_x") a.geral_x = v; else if (id === "geral_y") a.geral_y = v;
  else if (t === "diagonal") a.diagonais["d" + x] = v;
  else if (t === "parede") { const p = a.paredes[+x]; if (!y) p.medida = v; else if (y === "altura") p.altura = v; else if (y === "diagonal") p.angular.d = v; else p.angular[y] = v; }
  else if (t === "zona") a.zonas_pd.find((q) => q.id === x).altura = v;
  else if (t === "div") a.divisorias.find((q) => q.id === x).medida = v;
  else if (t === "ponto") { for (const p of a.paredes) { const q = (p.pontos || []).find((k) => k.id === x); if (q) { q[y === "x" ? "x" : "altura"] = v; break; } } }
  else if (t === "foto") a.foto.cotas.find((q) => q.id === x).medida = v;
  else if (t === "escada") { const e = a.escadas.find((q) => q.id === x); if (y === "largura") e.largura = v; else if (y === "altura") e.altura_total = v; }
  else if (t === "vao") { const o = a.vaos.find((q) => q.id === x); if (y === "distancia") { o.distancia = v; o.centralizado = false; levVaoAprox(o, false); } }
  if (a.estimadas) delete a.estimadas[id];
  if (a.calculadas) delete a.calculadas[id];
}
function levDigitar(id) {
  const a = levAmb(); if (!a) return;
  const t = id.split(":");
  if (t[0] === "vao" && t[2] === "medidas") return levVaoEditar(a, t[1]);
  const rotulo = levPendentes(a).find((c) => c.id === id);
  const podeEstimar = !/^(vao|div:|ponto:[^:]+:x)/.test(id) && !id.endsWith("diagonal");
  levForm("Digitar a medida (cm)", [{ k: "v", rot: rotulo ? rotulo.rotulo : levNomeCota(a, id), ...(id === "pe_direito" ? { v: a.pe_direito, roda: { min: 200, max: 500, passo: 1, passos: [1, 5], padrao: 270, mostrado: true } } : { roda: { min: 1, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: 100, mostrado: true } }) }, ...(podeEstimar ? [{ html: '<button type="button" class="btn o peq" id="lf-est2">Estimar pela foto (não consigo alcançar)</button>' }] : [])], "Salvar", (r) => {
    if (r.v == null) { avisar("Digite a medida em cm."); return false; }
    if (t[0] === "escada" && t[2] === "degrau") a.escadas.find((q) => q.id === t[1]).degraus_ind[+t[3] - 1][t[4]] = r.v; else levAplicarCota(a, id, r.v);
    levTocar();
  });
  const b = document.getElementById("lf-est2"); if (b) b.addEventListener("click", () => levEstimarCotaPendente(id));
}

// ------------------------------------------------------------------ ficha de observações
function levFichaAbrir() {
  const a = levAmb(); if (!a) return;
  const f = a.ficha || {}, campos = [];
  LEV_FICHA.forEach((c) => {
    if (c.op) { const atual = f[c.k] || "", fora = atual && !c.op.includes(atual); campos.push({ html: `<label class="rot">${esc(c.rot)}</label><div class="lev-chips" data-chips="${c.k}">${c.op.concat(["Outro"]).map((o) => `<button type="button" class="lev-chip-op ${o === atual || (o === "Outro" && fora) ? "on" : ""}" data-op="${esc(o)}">${esc(o)}</button>`).join("")}</div><input class="campo" id="lf-${c.k}" placeholder="Outro: escreva" value="${fora ? esc(atual) : ""}" style="${fora ? "" : "display:none"}">` }); }
    else campos.push({ k: c.k, rot: c.rot, v: f[c.k], num: c.num, area: c.livre });
  });
  campos.push({ k: "obs", rot: "Observações gerais (use o ditado do teclado)", v: f.obs, area: true });
  abrirFolha("Ficha · " + a.nome, campos.map((c) => (c.html ? c.html : `<label class="rot">${esc(c.rot)}</label>${c.area ? `<textarea class="campo" id="lf-${c.k}" rows="2">${esc(c.v ?? "")}</textarea>` : c.num ? `<div id="lf-roda-${c.k}"></div><input class="campo" id="lf-${c.k}" inputmode="decimal" value="${esc(c.v ?? "")}" style="display:none">` : `<input class="campo" id="lf-${c.k}" value="${esc(c.v ?? "")}">`}`)).join("")
    + a.paredes.map((p, i) => `<label class="rot">Parede ${LEV_PAR}${i + 1}: nota curta</label><input class="campo" id="lf-par${i}" value="${esc(p.obs || "")}">`).join("")
    + a.vaos.map((v, i) => `<label class="rot">${LEV_VAOS[v.tipo]} (parede ${LEV_PAR}${v.parede + 1}): nota curta</label><input class="campo" id="lf-vao${i}" value="${esc(v.obs || "")}">`).join(""), "Salvar", () => {
    const nova = {};
    LEV_FICHA.forEach((c) => {
      let v;
      if (c.op) { const on = document.querySelector(`[data-chips="${c.k}"] .on`); v = on ? (on.dataset.op === "Outro" ? ($("#lf-" + c.k).value || "").trim() : on.dataset.op) : ""; } else v = ($("#lf-" + c.k).value || "").trim();
      if (v) nova[c.k] = v;
    });
    const o = ($("#lf-obs").value || "").trim(); if (o) nova.obs = o;
    a.ficha = nova;
    a.paredes.forEach((p, i) => { p.obs = ($("#lf-par" + i).value || "").trim(); });
    a.vaos.forEach((v, i) => { v.obs = ($("#lf-vao" + i).value || "").trim(); });
    levTocar();
  });
  levFolhaArrumar();
  campos.filter((c) => c.num).forEach((c) => levRodaMontar({ k: c.k, roda: c.k === "cota_piso" ? { min: -300, max: 300, passo: 1, passos: [1, 5, 10], padrao: 0, recolhida: true } : { min: 0, max: 300, passo: 1, passos: [1, 5], padrao: 20, recolhida: true } }));      // a cota do piso pode ser negativa
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".lev-chip-op"); if (!b) return;
  e.stopPropagation();
  const caixa = b.parentElement, ligado = b.classList.contains("on");
  caixa.querySelectorAll(".on").forEach((x) => x.classList.remove("on"));
  if (!ligado) b.classList.add("on");
  const campo = document.getElementById("lf-" + caixa.dataset.chips);
  if (campo) campo.style.display = !ligado && b.dataset.op === "Outro" ? "" : "none";
}, true);

// ------------------------------------------------------------------ pé-direito e zonas
function levPdAbrir() {
  const a = levAmb(); if (!a) return;
  abrirFolha("Pé-direito · " + a.nome, `<label class="rot">Pé-direito do ambiente (cm)</label><div id="lf-roda-pd"></div><input class="campo" id="lf-pd" inputmode="decimal" value="${levFmt(a.pe_direito)}" style="display:none">
    <div class="mini">Parte com forro rebaixado, pé-direito duplo ou sob viga/escada? Crie uma zona: no desenho, ferramenta "Zona", toque os cantos do trecho e feche. Cada zona vira uma cota a medir.</div>
    ${(a.zonas_pd || []).map((z, i) => `<div class="card lev-card"><b>${esc(z.rotulo || "Zona " + (i + 1))}</b> <div id="lf-roda-z${i}"></div><input class="campo lev-peq" id="lf-z${i}" inputmode="decimal" placeholder="PD cm" value="${levFmt(z.altura)}" style="display:none"> <input class="campo" id="lf-zr${i}" placeholder="Rótulo (forro, duplo...)" value="${esc(z.rotulo)}"> <button type="button" class="btn peq" data-zx="${i}" style="background:#B3261E;color:#fff;border-color:#B3261E">Excluir</button></div>`).join("") || '<div class="mini">Nenhuma zona.</div>'}`, "Salvar", () => {
    a.pe_direito = levNum($("#lf-pd").value);
    if (a.pe_direito) delete a.estimadas.pe_direito;
    const zonas = a.zonas_pd || [];
    zonas.forEach((z, k) => { z.altura = levNum($("#lf-z" + k).value); z.rotulo = $("#lf-zr" + k).value.trim(); if (z.altura) delete a.estimadas["zona:" + z.id]; });
    levTocar();
  });
  levFolhaArrumar();
  levRodaMontar({ k: "pd", roda: { min: 200, max: 500, passo: 1, passos: [1, 5], padrao: 270, mostrado: true } });
  (a.zonas_pd || []).forEach((z, i) => levRodaMontar({ k: "z" + i, roda: { min: 200, max: 500, passo: 1, passos: [1, 5], padrao: 270, recolhida: true } }));
  document.querySelectorAll("#folha [data-zx]").forEach((b) => b.addEventListener("click", () => { const z = (a.zonas_pd || [])[+b.dataset.zx]; if (!z || !confirm(`Excluir a zona ${z.rotulo || +b.dataset.zx + 1}?`)) return; fecharFolha(); levExcluirItem(a, "zonas_pd", z.id); }));
}

// ------------------------------------------------------------------ paredes em ângulo e diagonais de conferência
function levAngulosAbrir() {
  const a = levAmb(); if (!a) return;
  const d = a.diagonais || { ativo: false, d1: null, d2: null };
  levForm("Paredes em ângulo · " + a.nome, [
    { html: `<div class="mini">Para cada parede fora de esquadro escolha como medir. Catetos: quanto o chanfro avança em cada parede vizinha a partir do canto (as paredes vizinhas valem até o início do chanfro). Triângulo: a parede anterior, esta e a diagonal entre as pontas das duas. Ângulo: o ângulo interno no canto de início da parede, medido com transferidor/nível.</div>` },
    ...a.paredes.map((p, i) => ({ k: "m" + i, rot: `Parede ${LEV_PAR}${i + 1}: como medir`, v: p.angular ? p.angular.metodo : p.angulo ? "angulo" : "", op: [["", "Reta (normal)"], ["catetos", "Em ângulo: por catetos"], ["triangulo", "Em ângulo: por triângulo"], ["angulo", "Em ângulo: pelo ângulo"]] })),
    ...a.paredes.map((p, i) => ({ k: "g" + i, rot: `Parede ${LEV_PAR}${i + 1}: ângulo interno no início (qualquer vértice fora de 90°)`, v: p.angulo, roda: { min: 10, max: 350, passo: 1, passos: [1, 5], padrao: 90, un: "°", recolhida: true } })),
    { html: `<label class="rot"><input type="checkbox" id="lf-diag" ${d.ativo ? "checked" : ""}> Diagonais de conferência do cômodo (medir as duas diagonais para checar o esquadro; só com 4 cantos)</label>` },
  ], "Salvar", (r) => {
    a.paredes.forEach((p, i) => {
      const m = r["m" + i], g = r["g" + i];
      p.angulo = g || null;
      if (!m) { p.angular = null; return; }
      p.angular = p.angular && p.angular.metodo === m ? p.angular : { metodo: m, a: null, b: null, d: null, angulo: null };
      p.angular.metodo = m;
    });
    a.diagonais = { ativo: !!$("#lf-diag").checked && a.cantos.length === 4, d1: d.d1, d2: d.d2 };
    levTocar();
  });
}

// ------------------------------------------------------------------ vãos (editar)
const levNumZ = (txt) => { const n = parseFloat(String(txt ?? "").replace(",", ".")); return String(txt ?? "").trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null; };      // aceita ZERO (distância 0 = encostada no canto; levNum trata 0 como vazio e centralizava a abertura)
// "Centralizado na parede?" (07/12/2026): com Sim a distância não é gravada (distancia = null; o desenho e o computador calculam), então acompanha a largura e a medida da parede. Sem a medida real da parede, fica pendente: nunca número do desenho.
const levEhCentrado = (vao) => /^(true|s)/i.test(String(vao.centralizado));
function levVaoLado(a, v, folha, marco) {                              // (parede entre faces - largura do vão) / 2; null = parede sem medida
  const parede = levParedeMedida(a, v.parede); if (!parede) return null;
  const porta = levVaoMarco(v) > 0 || v.tipo === "porta" || v.tipo === "porta_janela";
  const larg = porta ? levVaoDeFolha({ tipo: v.tipo, marco: marco >= 0 && marco != null ? marco : LEV_PORTA_PADRAO.marco }, folha || levVaoFolha(v).l, levVaoFolha(v).h).largura : folha || v.largura;
  return Math.round((parede - larg) / 2 * 10) / 10;
}
function levVaoCentroLigar(a, v) {
  const seg = document.getElementById("lf-cen"), campo = document.getElementById("lf-d"), roda = document.getElementById("lf-roda-d"); if (!seg || !campo || !roda) return;
  const rot = roda.previousElementSibling, rotAntes = rot.textContent, ref = document.getElementById("lf-ref");
  const travado = document.createElement("div"); travado.className = "campo lf-travado"; travado.id = "lf-dcen"; travado.style.display = "none"; campo.insertAdjacentElement("afterend", travado);
  const lado = () => { const mc = document.getElementById("lf-mc"); return levVaoLado(a, v, levNum((document.getElementById("lf-l") || {}).value), mc ? levNum(mc.value) : null); };
  const ligado = () => !!seg.querySelector('.on[data-cen="sim"]');
  let antes = campo.value, travada = false;
  const pintar = () => {
    const sim = ligado(), ctl = campo.parentElement.querySelector("#lf-roda-d + .lf-roda-ctl");
    if (sim) {
      if (!travada) antes = campo.value;
      const s = lado(); travado.textContent = s == null ? "Pendente: informe a medida da parede" : s < 0 ? "A abertura é maior que a parede" : `${levFmt(s)} cm de cada lado`;
      rot.textContent = "Distância de cada lado (centralizado)"; roda.style.display = "none"; if (ctl) ctl.style.display = "none"; campo.style.display = "none"; travado.style.display = "";
    } else if (travada) {                                              // voltou para "Não": a roda parte de onde a abertura estava
      const s = lado(), valor = s != null && s >= 0 ? s : levNumZ(antes);
      rot.textContent = rot.dataset.base || rotAntes; travado.style.display = "none"; roda.style.display = ""; if (ctl) ctl.style.display = "";
      levRodaDefinir("d", valor ?? 0); if (valor == null) campo.value = "";
    }
    travada = sim;
    if (ref) { ref.disabled = sim; ref.style.opacity = sim ? ".45" : ""; if (ref.previousElementSibling) ref.previousElementSibling.style.opacity = sim ? ".45" : ""; }
  };
  seg.addEventListener("click", (e) => { const b = e.target.closest("[data-cen]"); if (!b) return; seg.querySelectorAll("[data-cen]").forEach((x) => x.classList.toggle("on", x === b)); pintar(); });
  ["lf-l", "lf-mc"].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener("input", () => { if (ligado()) pintar(); }); });
  pintar();
}
// nome do canto de referência pela parede vizinha ("canto com a W5"): o usuário vê na planta de onde a distância é contada
function levVaoCantoNome(a, i, ref) {
  const n = a.cantos.length, fim = ref === "fim";
  if (!a.fechado && (fim ? i >= n - 2 : i === 0)) return fim ? "da ponta final" : "da ponta inicial";
  return `com a ${LEV_PAR}${(fim ? (i + 1) % n : (i - 1 + n) % n) + 1}`;
}
function levVaoEditar(a, id) {
  const v = a.vaos.find((x) => x.id === id); if (!v) return;
  const porta = v.tipo === "porta" || v.tipo === "porta_janela", janela = v.tipo === "janela" || v.tipo === "porta_janela";
  const semPeitoril = v.tipo === "porta", ref = v.ref === "fim" ? "fim" : "inicio";      // porta não tem peitoril
  const rotD = (r) => `Distância do canto ${levVaoCantoNome(a, v.parede, r)} até a ${porta ? "porta (cm), até a borda do vão (onde começa a guarnição)" : "abertura (cm)"}`;
  levForm(`Abertura · ${LEV_VAOS[v.tipo]} · parede ${LEV_PAR}${v.parede + 1}`, [
    { html: `<label class="rot">Centralizado na parede?</label><div class="lev-seg" id="lf-cen">${[["sim", "Sim"], ["nao", "Não"]].map(([k, n]) => `<button type="button" data-cen="${k}" class="${(k === "sim") === levEhCentrado(v) ? "on" : ""}">${n}</button>`).join("")}</div>` },
    ...(janela || porta ? [{ html: '<div class="lev-inverter"><button type="button" class="btn o peq" id="lf-inv-ab">Inverter sentido (dentro/fora)</button><button type="button" class="btn o peq" id="lf-inv-dob">Inverter lado</button></div>' },      // lado e sentido no alto (07/12/2026)
      { k: "dob", rot: "Lado: dobradiça (ou para onde corre/dobra) perto do canto", v: v.dobradica, op: [["inicio", "de início"], ["fim", "do fim"]] }, { k: "ab", rot: "Sentido: para que lado da parede", v: v.abertura, op: [["dentro", "dentro do ambiente"], ["fora", "fora"]] }] : []),
    ...(typeof esqBlocoFicha === "function" ? [{ html: esqBlocoFicha(v) }] : []),          // esquadria personalizada (esquadria.js)
    { k: "l", rot: porta ? "Largura da folha (cm) · o Dudoo ajusta batente e vão" : "Largura (cm)", v: porta ? levVaoFolha(v).l : v.largura, roda: { min: 10, max: 600, passo: 1, passos: [1, 5, 10], padrao: 90 } }, { k: "h", rot: porta ? "Altura da folha (cm)" : "Altura (cm)", v: porta ? levVaoFolha(v).h : v.altura, roda: { min: 10, max: 320, passo: 1, padrao: 210 } },
    ...(semPeitoril ? [] : [{ k: "p", rot: "Peitoril: do piso até a base (cm)", v: v.peitoril, roda: { min: 0, max: 250, passo: 1, passos: [1, 5], padrao: 0 } }]),
    { k: "d", rot: rotD(ref), v: v.distancia, roda: { min: 0, max: 3000, passo: 1, passos: [1, 5, 10], padrao: 0 } },
    { k: "ref", rot: "A distância é medida a partir do canto", v: ref, op: [["inicio", levVaoCantoNome(a, v.parede, "inicio")], ["fim", levVaoCantoNome(a, v.parede, "fim")]] },
    ...(v.distancia_aprox ? [{ html: '<label class="rot lev-aprox"><input type="checkbox" id="lf-conf-d"> Distância APROXIMADA, tirada do desenho (parede sem medida). Marque se conferiu na trena, ou ajuste o número.</label>' }] : []),
    ...(janela || porta ? [{ html: levEsqGradeHtml(v) }] : []),            // o TIPO pela miniatura do símbolo (levantamentoesquadrias.js)
    ...(porta ? [{ k: "fe", rot: "Espessura da folha (cm)", v: v.folha_esp ?? LEV_PORTA_PADRAO.folha_esp, roda: { min: 1, max: 12, passo: 0.5, passos: [0.5, 1], padrao: 3.5, recolhida: true } }, { k: "mc", rot: "Batente: espessura dentro do vão (cm)", v: v.marco ?? LEV_PORTA_PADRAO.marco, roda: { min: 1, max: 20, passo: 0.5, passos: [0.5, 1], padrao: 3.5, recolhida: true } }, { k: "gu", rot: "Guarnição: largura sobre a parede (cm)", v: v.guarnicao ?? LEV_PORTA_PADRAO.guarnicao, roda: { min: 0, max: 30, passo: 0.5, passos: [0.5, 1], padrao: 7, recolhida: true } }] : []),
    { k: "ob", rot: "Nota curta", v: v.obs || "" },
    { html: levBotaoExcluir("Excluir esta abertura") },
  ], "Salvar", (r) => {
    const campoD = document.getElementById("lf-d"), campoP = document.getElementById("lf-p"), dist = campoD ? levNumZ(campoD.value) : r.d, peit = semPeitoril ? 0 : campoP ? levNumZ(campoP.value) : r.p;
    const mcNovo = porta ? (r.mc > 0 ? r.mc : LEV_PORTA_PADRAO.marco) : 0; if (porta) v.marco = mcNovo;      // porta: o digitado é a folha; o vão na parede sai dela
    const vd = r.l || r.h ? levVaoDeFolha(Object.assign({}, v, { tipo: v.tipo }), r.l || levVaoFolha(v).l, r.h || levVaoFolha(v).h) : null;
    const conf = document.getElementById("lf-conf-d");
    if (v.distancia_aprox && ((conf && conf.checked) || (dist != null && (dist !== v.distancia || r.ref !== ref)))) levVaoAprox(v, false);
    Object.assign(v, { largura: vd && r.l ? vd.largura : v.largura, altura: vd && r.h ? vd.altura : v.altura, peitoril: peit ?? v.peitoril, distancia: dist != null ? Math.max(0, dist) : dist, ref: r.ref, confirmado: true, obs: r.ob });
    if (janela || porta) { v.dobradica = r.dob; v.abertura = r.ab; levEsqGradeAplicar(v); }
    if (porta) { [["folha_esp", r.fe], ["marco", r.mc], ["guarnicao", r.gu]].forEach(([k, x]) => { if (x > 0) v[k] = x; else delete v[k]; }); }
    v.centralizado = !!document.querySelector('#lf-cen .on[data-cen="sim"]'); if (v.centralizado) { v.distancia = null; levVaoAprox(v, false); }
    levTocar(); if (typeof levDesRedesenhar === "function") levDesRedesenhar();
  });
  if (typeof esqLigarFicha === "function") esqLigarFicha(a, v);
  levVaoCentroLigar(a, v);
  const selRef = document.getElementById("lf-ref"), rd = document.getElementById("lf-roda-d");
  if (selRef && rd) selRef.addEventListener("change", () => { const rot = rd.previousElementSibling; rot.dataset.base = rotD(selRef.value); if (!document.querySelector('#lf-cen .on[data-cen="sim"]')) rot.textContent = rot.dataset.base; });
  const repintar = levEsqGradeLigar(v, "lf-dob", "lf-ab");
  const troca = (idSel, a1, a2) => { const s = document.getElementById(idSel); if (s) s.value = s.value === a1 ? a2 : a1; if (repintar) repintar(); };
  levLigarExcluir(`Excluir esta abertura (${(LEV_VAOS[v.tipo] || "abertura").toLowerCase()})?`, () => levExcluirItem(a, "vaos", id));
  const bAb = document.getElementById("lf-inv-ab"), bDob = document.getElementById("lf-inv-dob");
  if (bAb) bAb.addEventListener("click", () => troca("lf-ab", "dentro", "fora"));
  if (bDob) bDob.addEventListener("click", () => troca("lf-dob", "inicio", "fim"));
}

// ------------------------------------------------------------------ escadas
function levEscadaCalc(e) {
  const R = LEV_ESCADA_REGRAS, h = e.altura_total, av = [];
  if (!h) return { n: e.n_degraus || null, espelho: e.espelho || null, piso: e.piso || null, avisos: av };
  let n = e.n_degraus;
  if (!n) { if (e.espelho) n = Math.max(2, Math.round(h / e.espelho)); else { let melhor = null; for (let k = 2; k < 60; k++) { const es = h / k; if (es >= R.espelhoMin - 1e-9 && es <= R.espelhoMax + 1e-9 && (!melhor || Math.abs(es - R.espelhoIdeal) < Math.abs(h / melhor - R.espelhoIdeal))) melhor = k; } n = melhor || Math.max(2, Math.round(h / R.espelhoIdeal)); } }
  const es = h / n, piso = e.piso || (R.blondelMin + R.blondelMax) / 2 - 2 * es, b = 2 * es + piso;
  if (es > R.espelhoMax + 1e-9) av.push(`Espelho de ${levFmt(es)} cm passa do máximo (${R.espelhoMax}): aumente os degraus.`);
  if (es < R.espelhoMin - 1e-9) av.push(`Espelho de ${levFmt(es)} cm abaixo do mínimo (${R.espelhoMin}).`);
  if (piso < R.pisoMin - 1e-9) av.push(`Pisada de ${levFmt(piso)} cm abaixo do mínimo (${R.pisoMin}).`);
  if (b < R.blondelMin - 1e-9 || b > R.blondelMax + 1e-9) av.push(`Blondel 2E+P = ${levFmt(b)} cm fora da faixa ${R.blondelMin} a ${R.blondelMax}.`);
  if (e.largura && e.largura < R.larguraMin) av.push(`Largura de ${levFmt(e.largura)} cm abaixo do mínimo (${R.larguraMin}).`);
  if (e.individual && (e.degraus_ind || []).length) {
    const soma = e.degraus_ind.reduce((t, d) => t + (d.espelho || 0), 0);
    if (e.degraus_ind.every((d) => d.espelho) && Math.abs(soma - h) > 0.5) av.push(`A soma dos espelhos (${levFmt(soma)} cm) difere da altura entre pisos (${levFmt(h)} cm) em ${levFmt(Math.abs(soma - h))} cm.`);
    e.degraus_ind.forEach((d, k) => { if (d.espelho && d.piso) { const bb = 2 * d.espelho + d.piso; if (bb < R.blondelMin - 1e-9 || bb > R.blondelMax + 1e-9) av.push(`Degrau ${k + 1}: 2E+P = ${levFmt(bb)} cm fora da faixa.`); } });
  }
  return { n, espelho: es, piso, avisos: av };
}
// Degraus em planta (cm, y para baixo, 1º degrau embaixo): reta, L e U com patamar; os demais formatos aparecem como a escada reta e são desenhados exatamente no Arq.
function levEscadaPoligonos(e) {
  const c = levEscadaCalc(e), n = c.n, L = e.largura || 90;
  if (!n) return [];
  const pisos = e.individual && e.degraus_ind && e.degraus_ind.length ? e.degraus_ind.map((d) => d.piso || 25) : Array(n - 1).fill(c.piso || 27);
  const T = Math.min(n - 1, pisos.length), R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], saida = [];
  const f = e.formato, lado = e.sentido === "esquerda" ? -1 : 1;
  if (f === "l_patamar" || f === "u_patamar" || f === "l_leque" || f === "u_leque") {
    const n1 = Math.max(1, Math.min(T - 1, Math.ceil(n / 2))); let y = 0;
    for (let k = 1; k < n1; k++) { saida.push(R(0, -y, L, -y - pisos[k - 1])); y += pisos[k - 1]; }
    const pat = e.patamar || L, yL = y, g = 10;
    if (f.startsWith("l")) { saida.push(R(0, -yL, L, -yL - pat)); let x = L; for (let k = n1 + 1; k <= T; k++) { saida.push(R(x, -yL, x + pisos[k - 1], -yL - L)); x += pisos[k - 1]; } }
    else { saida.push(R(0, -yL, 2 * L + g, -yL - pat)); let yy = yL; for (let k = n1 + 1; k <= T; k++) { saida.push(R(L + g, -yy, 2 * L + g, -yy + pisos[k - 1])); yy -= pisos[k - 1]; } }
  } else { let y = 0; for (let k = 1; k <= T; k++) { saida.push(R(0, -y, L, -y - pisos[k - 1])); y += pisos[k - 1]; } }
  return lado < 0 ? saida.map((p) => p.map(([x, y]) => [-x, y])) : saida;
}
function levEscadasAbrir() {
  const a = levAmb(); if (!a) return;
  abrirFolha("Escadas · " + a.nome, `${(a.escadas || []).map((e, i) => { const c = levEscadaCalc(e); return `<div class="card lev-card"><b>${LEV_FORMATOS_ESCADA[e.formato]}</b> · ${c.n ? c.n + " degraus" : "faltam medidas"}${c.avisos.map((t) => `<div class="p" style="color:#B3261E;margin:2px 0">${esc(t)}</div>`).join("")}<div class="lev-acoes"><button class="btn o peq" data-lev="escada-edita" data-i="${i}">Editar</button></div></div>`; }).join("") || '<div class="mini">Nenhuma escada neste ambiente.</div>'}
    <button class="btn" data-lev="escada-nova">+ Adicionar escada</button><div class="mini">A escada é desenhada na planta pelas medidas; arraste-a na tela de desenho (ferramenta Mover) para posicionar e use Girar para virar.</div>`, "Fechar", () => true);
}
function levEscadaEditar(i) {
  const a = levAmb(); if (!a) return;
  const nova = i == null, e = nova ? { id: "e" + levId(), formato: "reta", sentido: "direita", largura: 90, altura_total: null, n_degraus: null, piso: null, espelho: null, patamar: null, individual: false, degraus_ind: [], pos: { x: 40, y: 40, giro: 0 } } : a.escadas[i];
  const c = levEscadaCalc(e);
  levForm(nova ? "Nova escada" : "Escada", [
    { k: "f", rot: "Tipo", v: e.formato, op: Object.entries(LEV_FORMATOS_ESCADA) },
    { k: "s", rot: "Sentido do giro", v: e.sentido, op: [["direita", "Vira à direita"], ["esquerda", "Vira à esquerda"]] },
    { k: "l", rot: "Largura do lance (cm)", v: e.largura, roda: { min: 40, max: 300, passo: 1, passos: [1, 5], padrao: 90 } }, { k: "h", rot: "Altura total entre pisos (cm)", v: e.altura_total, roda: { min: 100, max: 500, passo: 1, passos: [1, 5], padrao: 270 } },
    { k: "n", rot: `Número de degraus (vazio = calculado${c.n ? ": " + c.n : ""})`, v: e.n_degraus, roda: { min: 2, max: 60, passo: 1, passos: [1], padrao: 15, un: "", recolhida: true } },
    { k: "pi", rot: `Pisada (cm, vazio = ${c.piso ? levFmt(c.piso) : "calculada"})`, v: e.piso, roda: { min: 15, max: 60, passo: 0.5, passos: [0.5, 1], padrao: 28, recolhida: true } }, { k: "es", rot: `Espelho (cm, vazio = ${c.espelho ? levFmt(c.espelho) : "calculado"})`, v: e.espelho, roda: { min: 10, max: 30, passo: 0.5, passos: [0.5, 1], padrao: 17, recolhida: true } },
    { k: "pa", rot: "Patamar (cm, quando houver)", v: e.patamar, roda: { min: 30, max: 400, passo: 1, passos: [1, 5, 10], padrao: 90, recolhida: true } },
    { html: `<label class="rot"><input type="checkbox" id="lf-ind" ${e.individual ? "checked" : ""}> Medidas individuais: um espelho e uma pisada por degrau (a escada nem sempre segue o padrão)</label><div class="mini">${c.avisos.map(esc).join("<br>")}</div>` },
    ...(nova ? [] : [{ html: levBotaoExcluir("Excluir esta escada") }]),
  ], "Salvar", (r) => {
    Object.assign(e, { formato: r.f, sentido: r.s, largura: r.l, altura_total: r.h, n_degraus: r.n ? Math.round(r.n) : null, piso: r.pi, espelho: r.es, patamar: r.pa, individual: !!$("#lf-ind").checked });
    const calc = levEscadaCalc(Object.assign({}, e, { individual: false }));
    if (e.individual) {                                                   // linhas pré-preenchidas com o padrão; editáveis degrau a degrau
      const n = calc.n || 0; e.degraus_ind = (e.degraus_ind || []).slice(0, n);
      while (e.degraus_ind.length < n) e.degraus_ind.push({ espelho: calc.espelho ? Math.round(calc.espelho * 10) / 10 : null, piso: calc.piso ? Math.round(calc.piso * 10) / 10 : null });
    }
    if (nova) a.escadas.push(e);
    levTocar();
    if (e.individual && e.degraus_ind.length) setTimeout(() => levDegrausAbrir(a.escadas.indexOf(e)), 50);
  });
  if (!nova) levLigarExcluir("Excluir esta escada?", () => { levExcluirItem(a, "escadas", e.id); if (typeof levDesRedesenhar === "function") levDesRedesenhar(); });
}
function levDegrausAbrir(i) {
  const a = levAmb(), e = a && a.escadas[i]; if (!e) return;
  abrirFolha("Degraus da escada", `<div class="mini">Cada linha: espelho e pisada em cm. 'Igual ao anterior' copia o degrau de cima; 'Aplicar a todos' repete o primeiro em todos.</div>
    ${e.degraus_ind.map((d, k) => `<div class="lev-degrau"><b>${k + 1}</b><input class="campo lev-peq" id="lf-de${k}" inputmode="decimal" value="${levFmt(d.espelho)}" placeholder="espelho"><input class="campo lev-peq" id="lf-dp${k}" inputmode="decimal" value="${levFmt(d.piso)}" placeholder="pisada"><button type="button" class="btn o peq" data-lev-copia="${k}">igual ao anterior</button><div id="lf-roda-de${k}"></div><div id="lf-roda-dp${k}"></div></div>`).join("")}
    <button type="button" class="btn o peq" id="lev-todos">Aplicar o 1º a todos</button><div class="mini" id="lev-soma"></div>`, "Salvar", () => {
    e.degraus_ind = e.degraus_ind.map((d, k) => ({ espelho: levNum($("#lf-de" + k).value), piso: levNum($("#lf-dp" + k).value) }));
    levTocar();
  });
  levFolhaArrumar();
  e.degraus_ind.forEach((d, k) => { levRodaMontar({ k: "de" + k, roda: { min: 10, max: 30, passo: 0.5, passos: [0.5, 1], padrao: 17, recolhida: true } }); levRodaMontar({ k: "dp" + k, roda: { min: 15, max: 60, passo: 0.5, passos: [0.5, 1], padrao: 28, recolhida: true } }); });
  const soma = () => { const t = e.degraus_ind.reduce((s, d, k) => s + (levNum($("#lf-de" + k).value) || 0), 0), p = e.degraus_ind.reduce((s, d, k) => s + (levNum($("#lf-dp" + k).value) || 0), 0); const el = $("#lev-soma"); if (el) el.textContent = `Soma dos espelhos: ${levFmt(t)} cm (altura entre pisos: ${levFmt(e.altura_total)}). Soma das pisadas: ${levFmt(p)} cm.`; };
  document.querySelectorAll("[data-lev-copia]").forEach((b) => b.addEventListener("click", () => { const k = +b.dataset.levCopia; if (!k) return; $("#lf-de" + k).value = $("#lf-de" + (k - 1)).value; $("#lf-dp" + k).value = $("#lf-dp" + (k - 1)).value; soma(); }));
  const todos = $("#lev-todos"); if (todos) todos.addEventListener("click", () => { e.degraus_ind.forEach((d, k) => { $("#lf-de" + k).value = $("#lf-de0").value; $("#lf-dp" + k).value = $("#lf-dp0").value; }); soma(); });
  document.querySelectorAll(".lev-degrau input").forEach((x) => x.addEventListener("input", soma)); soma();
}

// ------------------------------------------------------------------ pinos de detalhe (com fotos)
const LEV_FOTOS_DB = "dudoo_lev_fotos";
function levFotosDb() { return new Promise((res, rej) => { const q = indexedDB.open(LEV_FOTOS_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore("f"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function levFotoGuardar(id, dataUrl) { const db = await levFotosDb(); return new Promise((res, rej) => { const t = db.transaction("f", "readwrite"); t.objectStore("f").put(dataUrl, id); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error("sem espaço")); }); }
async function levFotoDescartarPendente(id) { try { const db = await levFotosDb(); db.transaction("f", "readwrite").objectStore("f").delete("pend:" + id); } catch (e) { /* fica um resto no aparelho */ } }
async function levFotoLer(id) { const db = await levFotosDb(); return new Promise((res) => { const q = db.transaction("f").objectStore("f").get(id); q.onsuccess = () => res(q.result || ""); q.onerror = () => res(""); }); }
// Desenho livre do detalhe (04/12/2026): tela cheia com o motor do núcleo (DudooDesenho, mesma barra do Quadro), numa página lógica de 1000 x 700; devolve a lista de itens ao tocar em Pronto.
const LEV_DET_W = 1000, LEV_DET_H = 700;
function levDetDesenhoAbrir(inicial, aoPronto) {
  if (typeof DudooDesenho === "undefined") { avisar("O desenho livre não carregou neste aparelho."); return; }
  let itens = levClone(inicial || []), z = 1, ox = 0, oy = 0;
  const el = document.createElement("div"); el.id = "levdet"; el.style.cssText = "position:fixed;inset:0;z-index:99999;background:#EFECE6;touch-action:none";
  el.innerHTML = '<canvas id="levdet-cv" style="position:absolute;inset:0;touch-action:none"></canvas><div id="levdet-dd"></div><div style="position:absolute;top:10px;right:10px;display:flex;gap:8px;z-index:5"><button type="button" class="btn peq" data-det="ok">Pronto</button><button type="button" class="btn o peq" data-det="cancela">Cancelar</button></div>';
  document.body.appendChild(el);
  const cv = el.querySelector("#levdet-cv"), ctx = cv.getContext("2d");
  const ajustar = () => { const dpr = window.devicePixelRatio || 1; cv.width = Math.round(window.innerWidth * dpr); cv.height = Math.round(window.innerHeight * dpr); cv.style.width = window.innerWidth + "px"; cv.style.height = window.innerHeight + "px"; z = Math.min((window.innerWidth - 24) / LEV_DET_W, (window.innerHeight - 80) / LEV_DET_H); ox = (window.innerWidth - LEV_DET_W * z) / 2; oy = 60 + (window.innerHeight - 80 - LEV_DET_H * z) / 2; };
  const dd = DudooDesenho.criar({
    itens: () => itens, definirItens: (nova) => { itens = nova; },
    paraLogico: (cx, cy) => [(cx - ox) / z, (cy - oy) / z], zoom: () => z, zoomBase: () => z, fatorEspessura: () => 1 / z,
    repintar: () => pintar(), aoMudar: () => {},
    pedirTexto: (x, y, colocar) => levForm("Texto no desenho", [{ k: "t", rot: "Escreva a anotação" }], "Colocar", (r) => { if (!r.t) return false; colocar(r.t); }),
    gesto: () => {},
  });
  function pintar() { const dpr = window.devicePixelRatio || 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, LEV_DET_W, LEV_DET_H); ctx.strokeStyle = "#cfc9bc"; ctx.lineWidth = 1 / z; ctx.strokeRect(0, 0, LEV_DET_W, LEV_DET_H); dd.pintar(ctx); ctx.restore(); }
  cv.addEventListener("pointerdown", (e) => { if (!levCanetaIgnorar(e)) dd.ponteiroBaixo(e); }); cv.addEventListener("pointermove", (e) => dd.ponteiroMove(e)); cv.addEventListener("pointerup", (e) => dd.ponteiroCima(e)); cv.addEventListener("pointercancel", (e) => dd.ponteiroCima(e));
  const redim = () => { ajustar(); pintar(); }; window.addEventListener("resize", redim);
  const fechar = () => { window.removeEventListener("resize", redim); try { dd.desmontarBarra(); } catch (x) { /* barra já fora */ } el.remove(); };
  el.querySelector('[data-det="ok"]').addEventListener("click", () => { const r = itens; fechar(); aoPronto(r); });
  el.querySelector('[data-det="cancela"]').addEventListener("click", fechar);
  ajustar(); el.querySelector("#levdet-dd").style.setProperty("--dd-topo", "70px"); dd.montarBarra(el.querySelector("#levdet-dd"), {}); pintar();
}
function levDetPrevia(canvas, itens) {                                      // miniatura do desenho do detalhe na ficha
  const ctx = canvas.getContext("2d"), k = canvas.width / LEV_DET_W; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!itens || !itens.length || typeof DudooDesenho === "undefined") return;
  try { const d = DudooDesenho.criar({ itens: () => itens, definirItens: () => {}, paraLogico: (x, y) => [x, y], zoom: () => k, zoomBase: () => k, fatorEspessura: () => 1 / k, repintar: () => {}, aoMudar: () => {}, pedirTexto: () => {}, gesto: () => {} }); ctx.save(); ctx.scale(k, k); d.pintar(ctx); ctx.restore(); } catch (x) { /* sem miniatura */ }
}
function levNumeroPino(a) { return (a.pinos || []).reduce((m, p) => Math.max(m, p.numero || 0), 0) + 1; }
function levPinoEditar(a, id, onde) {
  let p = a.pinos.find((x) => x.id === id), novo = false;
  if (!p) { p = Object.assign({ id: "n" + levId(), numero: levNumeroPino(a), titulo: "", obs: "", x: 0, y: 0, parede: null, altura: null, fotos: [], novas: [] }, onde || {}); novo = true; }
  p.novas = p.novas || [];
  const fotos = () => `<div class="lev-fotos">${p.fotos.map((f, k) => `<span class="lev-foto-par"><button type="button" class="lev-foto" data-lev-foto="${esc(f)}">foto ${k + 1}</button><button type="button" class="btn peq" data-det-medir="${esc(f)}">Medidas (${levDetMedidasDe(p, f).length})</button></span>`).join("")}</div>`;
  let medir = null;                                                       // salvar e já abrir a foto para marcar medidas
  let desenho = levClone(p.desenho || []);
  abrirFolha(`Detalhe D${p.numero}`, `<label class="rot">Título curto</label><input class="campo" id="lf-pt" value="${esc(p.titulo)}" placeholder="rebaixo, nicho, desnível, trinca...">
    <label class="rot">Observação / comentário</label><textarea class="campo" id="lf-po" rows="3">${esc(p.obs)}</textarea>
    <label class="rot">Desenho livre (Apple Pencil ou dedo)</label><canvas id="lf-dprev" width="400" height="280" style="width:100%;max-width:400px;border:1px solid #d8d4ca;border-radius:8px;background:#fff"></canvas>
    <div><button type="button" class="btn o peq" id="lf-ddes">${desenho.length ? "Editar desenho" : "Desenhar"}</button>${desenho.length ? '<button type="button" class="btn o peq" id="lf-dlimpa">Apagar desenho</button>' : ""}</div>${fotos()}
    <label class="rot">Adicionar foto (câmera ou galeria)</label><input type="file" accept="image/*" id="lf-pf" multiple>
    <div><button type="button" class="btn o peq" id="lf-pmedir">Salvar e marcar medidas na foto</button></div>
    ${novo ? "" : levBotaoExcluir("Excluir este detalhe")}`, "Salvar", () => {
    p.titulo = $("#lf-pt").value.trim(); p.obs = $("#lf-po").value.trim(); if (desenho.length) p.desenho = desenho; else delete p.desenho;
    const arquivos = [...($("#lf-pf").files || [])];
    if (novo) a.pinos.push(p);
    levTocar();
    const feitas = Promise.all(arquivos.map((arq) => levDetGuardarFoto(a, p, arq).catch(() => { avisar("Não consegui guardar uma das fotos."); return ""; })));
    if (medir != null) { const pedida = medir; medir = null; feitas.then((novas) => { const fid = pedida || novas.find(Boolean) || p.fotos[0]; if (fid) levDetFotoAbrir(a, p, fid, () => levPinoEditar(a, p.id)); else avisar("Escolha uma foto primeiro."); }); }
    if (typeof levDesRedesenhar === "function") levDesRedesenhar();
  });
  levFolhaArrumar();
  const salvarEMedir = (fid) => { medir = fid; document.getElementById("folha-ok").click(); };
  const bm = document.getElementById("lf-pmedir"); if (bm) bm.addEventListener("click", () => { if (!p.fotos.length && !($("#lf-pf").files || []).length) { avisar("Escolha uma foto primeiro."); return; } salvarEMedir(($("#lf-pf").files || []).length ? "" : p.fotos[0]); });
  document.querySelectorAll("[data-det-medir]").forEach((x) => x.addEventListener("click", () => salvarEMedir(x.dataset.detMedir)));
  const prev = document.getElementById("lf-dprev"); if (prev) levDetPrevia(prev, desenho);
  const bd = document.getElementById("lf-ddes"); if (bd) bd.addEventListener("click", () => levDetDesenhoAbrir(desenho, (nova) => { desenho = nova; levDetPrevia(document.getElementById("lf-dprev") || prev, desenho); bd.textContent = desenho.length ? "Editar desenho" : "Desenhar"; }));
  const bl = document.getElementById("lf-dlimpa"); if (bl) bl.addEventListener("click", () => { desenho = []; levDetPrevia(prev, desenho); bl.remove(); bd.textContent = "Desenhar"; });
  if (!novo) levLigarExcluir(`Excluir o detalhe D${p.numero} e as fotos dele?`, () => { (p.fotos || []).forEach((f) => levFotoApagarLocal(f)); levExcluirItem(a, "pinos", p.id); if (typeof levDesRedesenhar === "function") levDesRedesenhar(); });
}
async function levFotoVer(fid) {
  const img = await levFotoLer(fid); if (!img) { avisar("Esta foto está em outro aparelho: ela já foi para a pasta de fotos de obra do projeto."); return; }
  const el = document.createElement("div"); el.id = "med-ver"; el._m = { imagem: img, data: levHoje(), medidas: ["Detalhe"] };
  el.innerHTML = `<div class="med-topo"><button class="btn o peq" data-med-fechar-ver>Fechar</button><b>Detalhe</b><button class="btn o peq" data-med-compartilhar>Salvar / enviar</button></div><img src="${img}" alt="">`;
  document.body.appendChild(el);
}
function levPinosAbrir() {
  const a = levAmb(); if (!a) return;
  abrirFolha("Detalhes · " + a.nome, `${(a.pinos || []).map((p) => `<div class="card lev-card toque" data-lev="pino-edita" data-id="${p.id}"><b>D${p.numero}</b> ${esc(p.titulo || "sem título")} <span class="mini">${p.fotos.length} foto(s)${(p.medidas_foto || []).length ? " · " + p.medidas_foto.length + " medida(s)" : ""}${(p.desenho || []).length ? " · desenho" : ""}${p.obs ? " · texto" : ""}${p.parede != null ? " · parede " + LEV_PAR + (p.parede + 1) : ""}</span></div>`).join("") || '<div class="mini">Nenhum detalhe.</div>'}
    <div class="mini">Para criar: botão "Adicionar detalhe" na ficha do ambiente, ou na tela de desenho a ferramenta Detalhe; ou na Vista da parede. Cada detalhe pode ter desenho livre, fotos (com medidas marcadas em cima) e texto.</div>`, "Fechar", () => true);
}

// ------------------------------------------------------------------ vista (elevação) da parede, com pontos existentes
const LEV_PONTOS_ORDEM = ["TM", "TV", "IS", "TI", "AF", "AQ", "EG", "RG", "CB", "CH", "VS", "DH", "TN", "RL", "TQ", "GS", "EVH", "QD", "OUT"];
const levVista = { aberto: false, parede: 0, tipo: "TB", escala: 1, ox: 0, oy: 0, modo: "ponto", livre: false, dd: null, z: 1, dx: 0, dy: 0, base: null };      // z/dx/dy: zoom (1x a 6x) e deslocamento da pinça sobre o enquadramento base
function levVistaAbrir() {
  const a = levAmb(); if (!a || a.cantos.length < 3) return;
  let el = document.getElementById("levv");
  if (!el) { el = document.createElement("div"); el.id = "levv"; document.body.appendChild(el); }
  levVista.aberto = true; levVista.z = 1; levVista.dx = 0; levVista.dy = 0; levVistaDesenhar();
}
function levVistaFechar() { const el = document.getElementById("levv"); if (el) el.remove(); levVista.aberto = false; levVista.livre = false; if (levVista.dd) { levVista.dd.desmontarBarra(); levVista.dd = null; } levTocar(); }
function levVistaDesenhar() {
  const a = levAmb(), el = document.getElementById("levv"); if (!a || !el) return;
  const i = levVista.parede, falta = levPendentes(a).filter((c) => c.id.startsWith("ponto:") && (a.paredes[i].pontos || []).some((t) => c.id.includes(t.id))).length;
  el.innerHTML = `<div class="lev-topo"><button class="btn o peq" data-levv="sair">‹ Voltar</button><b>${esc(a.nome)} · parede ${LEV_PAR}${i + 1}</b><span class="lev-chip ${falta ? "lev-falta" : "lev-ok"}">${falta ? "faltam " + falta : "ok"}</span></div>
    <div class="lev-vista-barra">${a.paredes.map((_, k) => `<button class="btn ${k === i ? "" : "o"} peq" data-levv="parede" data-k="${k}">${LEV_PAR}${k + 1}</button>`).join("")}<button class="btn ${a.paredes[i].altura ? "" : "o"} peq" data-levv="altura" title="Altura desta parede (vazio = pé-direito do ambiente)">Altura da parede</button></div>
    <div class="lev-vista-corpo"><div class="lev-vista-barra lev-vista-vert">${LEV_PONTOS_ORDEM.map((s) => `<button class="btn ${levVista.modo === "ponto" && (levVista.tipo === s || (s === "TM" && (levVista.tipo === "TB" || levVista.tipo === "TL"))) ? "" : "o"} peq" data-levv="tipo" data-s="${s}" title="${s === "TM" ? "Tomada (a altura vem da medida)" : LEV_SIGLAS[s]}">${s === "TM" ? "TOM" : s}</button>`).join("")}<button class="btn ${levVista.modo === "pino" ? "" : "o"} peq" data-levv="pino">Detalhe</button><button class="btn ${levVista.livre ? "" : "o"} peq levv-lapis" data-levv="livre" aria-label="Desenho livre" title="Desenho livre: anotar por cima da vista"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/></svg></button><button class="btn o peq" data-levv="enquadra" aria-label="Voltar ao enquadramento" title="Voltar ao enquadramento">⤢</button></div>
    <div class="lev-quadro lev-vista"><canvas id="levv-cv"></canvas><div id="levv-dd"></div></div></div>
    <div class="mini">${levVista.livre ? "Desenho livre: risque por cima da vista; dois dedos movem e ampliam. Toque em ✓ para voltar aos pontos." : levVista.modo === "pino" ? "Toque na parede para criar um detalhe (desenho, foto e texto)." : `Toque na parede para marcar: ${LEV_SIGLAS[levVista.tipo]}. Depois toque no ponto e digite a distância do canto e a altura do piso (ficam vermelhos até digitar).`}</div>
    <canvas id="levv-mini" class="lev-vmini" aria-label="Planta do ambiente com a parede ${LEV_PAR}${i + 1} em vermelho"></canvas>`;
  const cv = document.getElementById("levv-cv"), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(200, Math.round(r.width * dpr)); cv.height = Math.max(200, Math.round(r.height * dpr));
  const comp = levVetores(a)[i].c, pd = levAlturaDaParede(a, i), margem = 70 * dpr;
  levVista.escala = Math.min((cv.width - 2 * margem) / comp, (cv.height - 2 * margem) / pd); levVista.ox = (cv.width - comp * levVista.escala) / 2; levVista.oy = (cv.height - pd * levVista.escala) / 2;
  levVista.base = { escala: levVista.escala, ox: levVista.ox, oy: levVista.oy };
  levVista.escala = levVista.base.escala * levVista.z; levVista.ox = levVista.base.ox + levVista.dx; levVista.oy = levVista.base.oy + levVista.dy;
  levVistaPintar(cv, a, i, comp, pd, dpr);
  levPreviaAmbiente(levClone(levDesenhoDoAmbiente(a).fonte || a), document.getElementById("levv-mini"), { extra: true, destaque: i, pad: 30 });          // miniatura da planta: o mesmo desenhista do pavimento, parede em foco em vermelho
  const mini = document.getElementById("levv-mini");                                              // tocar numa parede da miniatura troca a vista (mesmo efeito da aba P1, P2...)
  if (mini) mini.onclick = (e) => { const k = levParedeNaMini(mini, e, 16); if (k == null || k === levVista.parede || !a.paredes[k]) return; levVista.parede = k; levVista.z = 1; levVista.dx = 0; levVista.dy = 0; levVistaDesenhar(); };
  levVistaDDMontar();
  levVistaLigar(cv, a, i, comp, pd);
}
// Desenho livre sobre a vista (05/12/2026, Eduardo: "ferramenta de desenho livre se precisar anotar alguma coisa por cima"): o MESMO núcleo do desenho do ambiente (DudooDesenho), riscos em `parede.anotacoes`, em cm da parede (x do canto, y do topo).
function levVistaPos(cx, cy) { const cv = document.getElementById("levv-cv"), r = cv.getBoundingClientRect(), k = cv.width / r.width, s = levVista.escala; return [((cx - r.left) * k - levVista.ox) / s, ((cy - r.top) * k - levVista.oy) / s]; }
function levVistaPincar(c) {                                          // c = { d, mx, my } (canvas): pinça move e amplia a vista
  const base = levVista.base, p = levVista.pg, nz = Math.max(1, Math.min(6, p.z * c.d / p.d)), ns = base.escala * nz, s = levVista.escala;
  const ox0 = levVista.ox + (c.mx - p.mx), oy0 = levVista.oy + (c.my - p.my); p.mx = c.mx; p.my = c.my;
  levVista.ox = c.mx - (c.mx - ox0) / s * ns; levVista.oy = c.my - (c.my - oy0) / s * ns; levVista.escala = ns;
  levVista.z = nz; levVista.dx = levVista.ox - base.ox; levVista.dy = levVista.oy - base.oy; levVistaRepintar(null);
}
function levVistaDDCriar() {
  const dpr = () => window.devicePixelRatio || 1, canvasPt = (pts) => { const [p, q] = pts, cv = document.getElementById("levv-cv"), r = cv.getBoundingClientRect(), k = cv.width / r.width; return { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, mx: ((p.x + q.x) / 2 - r.left) * k, my: ((p.y + q.y) / 2 - r.top) * k }; };
  levVista.dd = DudooDesenho.criar({
    itens: () => { const p = levAmb().paredes[levVista.parede]; return (p.anotacoes = p.anotacoes || []); }, definirItens: (nova) => { levAmb().paredes[levVista.parede].anotacoes = nova; },
    paraLogico: (cx, cy) => levVistaPos(cx, cy), zoom: () => levVista.escala / dpr(), zoomBase: () => 1, fatorEspessura: () => dpr() / levVista.escala,
    repintar: () => levVistaRepintar(null), aoMudar: () => levMarcarSujo(),
    pedirTexto: (x, y, colocar) => levForm("Texto no desenho", [{ k: "t", rot: "Escreva a anotação" }], "Colocar", (r) => { if (!r.t) return false; colocar(r.t); }),
    gesto: (fase, pts) => { if (fase === "fim") { levVista.pg = null; return; } const c = canvasPt(pts); if (fase === "inicio") { levVista.pg = { d: c.d, z: levVista.z, mx: c.mx, my: c.my }; return; } if (levVista.pg) levVistaPincar(c); },
  });
}
function levVistaDDMontar() {
  const el = document.getElementById("levv-dd"); if (!el) return;
  if (!levVista.dd) levVistaDDCriar();
  if (levVista.livre) levVista.dd.montarBarra(el, { semDesfazer: false, depois: () => `<button class="dd-b${levVista.dd.soPencil ? " on" : ""}" data-levv="sopencil" aria-label="Só Apple Pencil" title="Só Apple Pencil">${DudooDesenho.ICONES.soPencil}</button><hr><button class="dd-b ok" data-levv="livre" aria-label="Sair do desenho livre" title="Sair do desenho livre">✓</button>` });
}
// Símbolo do ponto NA VISTA (05/12/2026, Eduardo: "símbolo de planta não serve na vista"): desenho de elevação, como a placa que se vê na parede — tomada com os pinos, interruptor com a tecla,
// tomada + interruptor, rede/TV (RJ45 + coaxial) — e pontos de água/esgoto/registro em círculo com mira, nas cores do desenho de hidráulica. Ponto sem medida: tudo em vermelho.
const LEV_COR_HID = { AF: ["#1AA6C8", "#CFEFF7"], AQ: ["#D32F2F", "#F9D0D0"], EG: ["#222222", "#FFFFFF"], RG: ["#1AA6C8", "#FFFFFF"] };
function levSimboloPonto(ctx, sigla, px, py, tam, pend, dpr) {
  const cor = (c) => (pend ? "#B3261E" : c), lw = Math.max(1.5 * dpr, tam * 0.06), h = tam * 1.25, w = h * 0.58, ELE = "#4A4843";
  ctx.save(); ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.lineWidth = lw;
  const placa = () => { ctx.beginPath(); ctx.roundRect(px - w / 2, py - h / 2, w, h, w * 0.14); ctx.fillStyle = "#F4F3EF"; ctx.fill(); ctx.strokeStyle = cor(ELE); ctx.stroke(); };
  const tomada = (cx, cy) => {
    const rw = w * 0.38, rh = rw * 0.64, P = [[-1, 0], [-0.55, -1], [0.55, -1], [1, 0], [0.55, 1], [-0.55, 1]];
    ctx.beginPath(); P.forEach(([a, b], k) => { if (k) ctx.lineTo(cx + a * rw, cy + b * rh); else ctx.moveTo(cx + a * rw, cy + b * rh); }); ctx.closePath(); ctx.fillStyle = "#DCDAD3"; ctx.fill(); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = cor(ELE); ctx.stroke();
    ctx.fillStyle = cor(ELE); [[0, -0.4], [-0.55, 0.35], [0.55, 0.35]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(cx + a * rw, cy + b * rh, Math.max(1.1 * dpr, tam * 0.045), 0, 7); ctx.fill(); }); ctx.lineWidth = lw;
  };
  const tecla = (cx, cy) => { ctx.lineWidth = lw * 0.8; ctx.strokeStyle = cor(ELE); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(cx - w * 0.27, cy - h * 0.15, w * 0.54, h * 0.3, 1.5 * dpr); ctx.fill(); ctx.stroke(); ctx.lineWidth = lw; };
  if (sigla === "TB" || sigla === "TM" || sigla === "TL") { placa(); tomada(px, py); }
  else if (sigla === "IS") { placa(); tecla(px, py); }
  else if (sigla === "TI") { placa(); tecla(px, py - h * 0.22); tomada(px, py + h * 0.2); }
  else if (sigla === "TV") {
    placa(); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = cor(ELE); ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.roundRect(px - w * 0.28, py - h * 0.36, w * 0.56, h * 0.24, 1.5 * dpr); ctx.fill(); ctx.stroke();                         // RJ45
    ctx.beginPath(); for (let k = -2; k <= 2; k++) { ctx.moveTo(px + k * w * 0.09, py - h * 0.3); ctx.lineTo(px + k * w * 0.09, py - h * 0.2); } ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py + h * 0.2, w * 0.2, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = cor(ELE); ctx.beginPath(); ctx.arc(px, py + h * 0.2, Math.max(1.2 * dpr, w * 0.05), 0, 7); ctx.fill();   // coaxial
  } else if (LEV_COR_HID[sigla]) {
    const [tr, pre] = LEV_COR_HID[sigla], r = tam * (sigla === "RG" ? 0.2 : 0.3);
    ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fillStyle = pre; ctx.fill(); ctx.strokeStyle = cor(tr); ctx.stroke();
    ctx.lineWidth = lw * 0.7; ctx.beginPath(); if (sigla === "RG") { ctx.moveTo(px - r, py); ctx.lineTo(px + r * 3, py); } else { ctx.moveTo(px - r * 1.5, py); ctx.lineTo(px + r * 1.5, py); ctx.moveTo(px, py - r * 1.5); ctx.lineTo(px, py + r * 1.5); } ctx.stroke();
  } else if (typeof LEV_INST_COR !== "undefined" && LEV_INST_COR[sigla] && sigla !== "GS" && sigla !== "EG") {                 // instalações (15/12/2026): círculo na cor do que levam, com a sigla
    const r = tam * 0.4; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = cor(LEV_INST_COR[sigla]); ctx.stroke();
    ctx.fillStyle = cor(LEV_INST_COR[sigla]); ctx.font = `600 ${10 * dpr}px Jost, sans-serif`; ctx.textAlign = "center"; ctx.fillText(sigla, px, py + 3.5 * dpr);
  } else if (sigla === "GS") {
    const r = tam * 0.34; ctx.beginPath(); ctx.moveTo(px, py - r); ctx.lineTo(px + r, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r, py); ctx.closePath(); ctx.fillStyle = "#FBE7C6"; ctx.fill(); ctx.strokeStyle = cor("#D9902B"); ctx.stroke();
  } else {
    ctx.fillStyle = "#fff"; ctx.strokeStyle = cor("#1B5FAA"); ctx.beginPath(); ctx.rect(px - tam * 0.5, py - tam * 0.38, tam, tam * 0.76); ctx.fill(); ctx.stroke();
    ctx.fillStyle = cor("#1B5FAA"); ctx.font = `${10 * dpr}px Jost, sans-serif`; ctx.textAlign = "center"; ctx.fillText(sigla, px, py + 3.5 * dpr);
  }
  ctx.restore();
}
function levVistaPintar(cv, a, i, comp, pd, dpr) {
  const ctx = cv.getContext("2d"), s = levVista.escala, X = (x) => levVista.ox + x * s, Y = (y) => levVista.oy + y * s;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = "#333"; ctx.lineWidth = 2 * dpr; ctx.strokeRect(X(0), Y(0), comp * s, pd * s);
  ctx.font = `${12 * dpr}px Jost, sans-serif`; ctx.fillStyle = "#222"; ctx.textAlign = "center";
  ctx.fillText(levParedeMedida(a, i) ? levFmt(comp) : "?", X(comp / 2), Y(pd) + 22 * dpr); ctx.save(); ctx.translate(X(0) - 12 * dpr, Y(pd / 2)); ctx.rotate(-Math.PI / 2); ctx.fillStyle = (a.paredes[i] || {}).altura ? "#B35C00" : "#222"; ctx.fillText((a.paredes[i] || {}).altura ? `H ${levFmt(pd)}` : a.pe_direito ? `PD ${(a.estimadas || {}).pe_direito ? "~" : ""}${levFmt(pd)}` : "PD ?", 0, 0); ctx.restore();
  levVista.rotuloPD = { x0: X(0) - 44 * dpr, x1: X(0) + 6 * dpr, y0: Y(pd / 2) - 70 * dpr, y1: Y(pd / 2) + 70 * dpr };      // alvo grande (~44 px) para tocar no rótulo da altura
  (a.zonas_pd || []).filter((z) => z.altura).forEach((z) => { const y = pd - z.altura; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.strokeStyle = "#8a6d3b"; ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(comp), Y(y)); ctx.stroke(); ctx.setLineDash([]); ctx.fillText(`PD ${levFmt(z.altura)} ${z.rotulo || ""}`, X(comp / 2), Y(y) - 4 * dpr); });
  a.vaos.filter((v) => v.parede === i).forEach((v) => {
    const [ini, fim] = levIntervalo(v, comp), peit = v.tipo === "porta" ? 0 : v.peitoril, base = pd - peit, topo = base - v.altura;
    ctx.fillStyle = "rgba(120,170,210,.25)"; ctx.fillRect(X(ini), Y(topo), (fim - ini) * s, (base - topo) * s); ctx.strokeStyle = "#2f6f9f"; ctx.strokeRect(X(ini), Y(topo), (fim - ini) * s, (base - topo) * s);
    if (v.tipo !== "vao_livre" && (v.folhas === "correr" || levEsqEConfig(v))) {               // de correr: divisão das folhas, sem arco
      const folhas = levEsqEConfig(v) ? levEsqFolhas(v.folhas, v.n_folhas) : Array.from({ length: Math.max(2, v.n_folhas || 2) }, (_, k, t) => [k / Math.max(2, v.n_folhas || 2)]);
      folhas.slice(1).forEach(([de]) => { const x = X(ini + (fim - ini) * de); ctx.beginPath(); ctx.moveTo(x, Y(topo)); ctx.lineTo(x, Y(base)); ctx.stroke(); });
    }
    ctx.fillStyle = "#1f4f73"; ctx.fillText(`${LEV_VAOS[v.tipo]} ${levVaoMarco(v) > 0 ? "folha " : ""}${levFmt(levVaoFolha(v).l)}x${levFmt(levVaoFolha(v).h)}${peit ? " pt " + levFmt(peit) : ""}`, X((ini + fim) / 2), Y((topo + base) / 2));
  });
  (a.paredes[i].pontos || []).forEach((t) => {
    const pend = t.x == null || t.altura == null, cx = t.x != null ? t.x : t.gx ?? comp / 2, cy = pd - (t.altura ?? t.gy ?? 100), px = X(cx), py = Y(cy);
    if (t.sigla === "QD" && t.larg && t.alt_q) {                                                // quadro com medida: retângulo no tamanho real (centro = o ponto), com a medida escrita
      const qw = t.larg * s, qh = t.alt_q * s, cor = pend ? "#B3261E" : "#1B5FAA"; ctx.save(); ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.strokeStyle = cor; ctx.lineWidth = 2 * dpr; ctx.fillRect(px - qw / 2, py - qh / 2, qw, qh); ctx.strokeRect(px - qw / 2, py - qh / 2, qw, qh);
      ctx.fillStyle = cor; ctx.font = `600 ${11 * dpr}px Jost, sans-serif`; ctx.textAlign = "center"; ctx.fillText(`QD ${levFmt(t.larg)}x${levFmt(t.alt_q)}${t.prof ? "x" + levFmt(t.prof) : ""}`, px, py - qh / 2 + 14 * dpr); ctx.restore();
    } else levSimboloPonto(ctx, t.sigla, px, py, 28 * dpr, pend, dpr);
    if (!pend) {                                                                                // cotas do ponto (04/12/2026): horizontal (do canto de início) e vertical (do piso), linha fina com tracinhos e o número FORA da linha
      const cor = "#1B5FAA", tk = 4 * dpr, hx0 = X(0), hx1 = px - 13 * dpr, vy0 = py + 20 * dpr, vy1 = Y(pd);
      ctx.save(); ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 1 * dpr; ctx.font = `600 ${12 * dpr}px Jost, sans-serif`;
      if (hx1 - hx0 > 6 * dpr) { ctx.beginPath(); ctx.moveTo(hx0, py); ctx.lineTo(hx1, py); ctx.moveTo(hx0, py - tk); ctx.lineTo(hx0, py + tk); ctx.moveTo(hx1, py - tk); ctx.lineTo(hx1, py + tk); ctx.stroke(); ctx.textAlign = "center"; ctx.fillText(levFmt(t.x), (hx0 + hx1) / 2, py - 6 * dpr); }
      if (vy1 - vy0 > 6 * dpr) { ctx.beginPath(); ctx.moveTo(px, vy0); ctx.lineTo(px, vy1); ctx.moveTo(px - tk, vy0); ctx.lineTo(px + tk, vy0); ctx.moveTo(px - tk, vy1); ctx.lineTo(px + tk, vy1); ctx.stroke(); ctx.textAlign = "left"; ctx.fillText(levFmt(t.altura), px + 7 * dpr, (vy0 + vy1) / 2 + 4 * dpr); }
      const hf0 = px + 13 * dpr, hf1 = X(comp);                                                    // e do outro canto (a parede perpendicular do fim) + afastamento do vaso/ralo
      if (hf1 - hf0 > 6 * dpr) { ctx.beginPath(); ctx.moveTo(hf0, py); ctx.lineTo(hf1, py); ctx.moveTo(hf0, py - tk); ctx.lineTo(hf0, py + tk); ctx.moveTo(hf1, py - tk); ctx.lineTo(hf1, py + tk); ctx.stroke(); ctx.textAlign = "center"; ctx.fillText(levFmt(comp - t.x), (hf0 + hf1) / 2, py - 5 * dpr); }
      if (t.afast != null) { ctx.textAlign = "center"; ctx.fillText("afast. " + levFmt(t.afast), px, py - 22 * dpr); }
      ctx.restore();
    }
  });
  if (levVista.dd && (a.paredes[i].anotacoes || []).length || (levVista.dd && levVista.livre)) { ctx.save(); ctx.translate(levVista.ox, levVista.oy); ctx.scale(s, s); levVista.dd.pintar(ctx); ctx.restore(); }
  (a.pinos || []).filter((q) => q.parede === i).forEach((q) => { const px = X(q.x), py = Y(pd - (q.altura || 0)); ctx.fillStyle = "#6B4FA0"; ctx.beginPath(); ctx.arc(px, py, 10 * dpr, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(q.numero, px, py + 4 * dpr); });
}
// Arrastar ponto na vista da parede (04/12/2026): tocar numa área vazia cria o ponto e ele já pode ser arrastado; arrastar um ponto existente o move. Durante o arrasto aparecem as cotas
// (distância do canto de início e altura do piso, ao vivo) com linhas-guia até a borda esquerda e o piso; ao soltar grava x e altura (cm inteiros, ímã em alturas padrão) e o ponto fica medido.
// Toque curto (sem arrastar) continua abrindo a ficha para o ajuste fino. Dedo e Pencil: pointer events, touch-action none (a página não rola em cima da vista).
const LEV_ALTURAS_IMA = [30, 110, 120, 210];
function levVistaLigar(cv, a, i, comp, pd) {
  cv.style.touchAction = "none"; let g = null, pinca = null; const ptrs = new Map();
  const pos = (e) => { const r = cv.getBoundingClientRect(), k = cv.width / r.width, s = levVista.escala; return [((e.clientX - r.left) * k - levVista.ox) / s, ((e.clientY - r.top) * k - levVista.oy) / s]; };
  const alvo = (t) => [t.x != null ? t.x : t.gx ?? comp / 2, t.altura != null ? t.altura : t.gy != null ? t.gy : 100];
  const centro = () => { const [p, q] = [...ptrs.values()], r = cv.getBoundingClientRect(), k = cv.width / r.width; return { d: Math.hypot(p.x - q.x, p.y - q.y) || 1, mx: ((p.x + q.x) / 2 - r.left) * k, my: ((p.y + q.y) / 2 - r.top) * k }; };
  cv.onpointerdown = (e) => {
    if (levCanetaMao(e)) return;
    if (levVista.livre && levVista.dd) { if (!levCanetaDedoPapel(e)) levVista.dd.ponteiroBaixo(e); return; }
    if (e.pointerType === "pen") { [...ptrs].forEach(([k, v]) => { if (v.dedo) ptrs.delete(k); }); pinca = null; }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, dedo: e.pointerType === "touch" });
    if (ptrs.size === 2) {                                              // dois dedos: pinça move e amplia a vista (mesma conta do desenho do ambiente); cancela o que um dedo começou
      if (g) { if (g.novo && !g.moveu) { a.paredes[i].pontos = a.paredes[i].pontos.filter((q) => q !== g.t); levMarcarSujo(); } g = null; levVistaRepintar(null); }
      const c = centro(); pinca = { d: c.d, z: levVista.z, mx: c.mx, my: c.my }; return;
    }
    if (ptrs.size > 2 || pinca || levCanetaDedoPapel(e)) return;          // com caneta, o dedo só amplia (2 dedos): não cria nem arrasta ponto
    { const r0 = cv.getBoundingClientRect(), k0 = cv.width / r0.width, cx = (e.clientX - r0.left) * k0, cy = (e.clientY - r0.top) * k0, z = levVista.rotuloPD;
      if (z && cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1) { e.preventDefault(); levVistaAlturaAbrir(); return; } }      // toque no rótulo PD/H abre a altura
    const [x, y] = pos(e), dpr = window.devicePixelRatio || 1, raio = 24 * dpr / levVista.escala;
    let t = (a.paredes[i].pontos || []).find((q) => { const [qx, qa] = alvo(q); return Math.hypot(qx - x, (pd - qa) - y) < raio; }), novo = false;
    if (!t) {
      const pin = (a.pinos || []).find((q) => q.parede === i && Math.hypot(q.x - x, pd - (q.altura || 0) - y) < raio);
      if (pin || levVista.modo === "pino" || x < 0 || x > comp || y < 0 || y > pd) { levVistaToque(e, cv, a, i, comp, pd); return; }
      t = { id: "t" + levId(), sigla: levVista.tipo, x: null, altura: null, obs: "", gx: Math.round(x), gy: Math.round(pd - y) }; novo = true;
      a.paredes[i].pontos = a.paredes[i].pontos || []; a.paredes[i].pontos.push(t); levMarcarSujo();
    }
    try { cv.setPointerCapture(e.pointerId); } catch (x2) { /* ponteiro já solto */ }
    e.preventDefault();
    const [tx, ta] = alvo(t); g = { t, novo, x0: e.clientX, y0: e.clientY, dx: tx - x, dy: ta - (pd - y), moveu: false, id: e.pointerId };
    levVistaRepintar(g);
  };
  cv.onpointermove = (e) => {
    if (levVista.livre && levVista.dd) { levVista.dd.ponteiroMove(e); return; }
    if (ptrs.has(e.pointerId)) Object.assign(ptrs.get(e.pointerId), { x: e.clientX, y: e.clientY });
    if (pinca && ptrs.size === 2) {
      const c = centro(), base = levVista.base, nz = Math.max(1, Math.min(6, pinca.z * c.d / pinca.d)), ns = base.escala * nz, s = levVista.escala;
      const ox0 = levVista.ox + (c.mx - pinca.mx), oy0 = levVista.oy + (c.my - pinca.my); pinca.mx = c.mx; pinca.my = c.my;
      levVista.ox = c.mx - (c.mx - ox0) / s * ns; levVista.oy = c.my - (c.my - oy0) / s * ns; levVista.escala = ns;
      levVista.z = nz; levVista.dx = levVista.ox - base.ox; levVista.dy = levVista.oy - base.oy; levVistaRepintar(null); return;
    }
    if (!g || e.pointerId !== g.id) return;
    if (!g.moveu && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 5) return;
    g.moveu = true; const [x, y] = pos(e);
    let alt = Math.round(pd - y + g.dy), xc = Math.max(0, Math.min(Math.round(comp), Math.round(x + g.dx)));
    const outros = (a.paredes[i].pontos || []).filter((q) => q !== g.t && q.x != null && q.altura != null), lim = 9 * (window.devicePixelRatio || 1) / levVista.escala;      // alinhamento (05/12/2026): perto da altura ou do eixo de outro ponto, ele sugere seguir o mesmo alinhamento
    const pv = outros.filter((q) => Math.abs(q.x - xc) <= lim).sort((m, n) => Math.abs(m.x - xc) - Math.abs(n.x - xc))[0], ph = outros.filter((q) => Math.abs(q.altura - alt) <= lim).sort((m, n) => Math.abs(m.altura - alt) - Math.abs(n.altura - alt))[0];
    g.gv = pv || null; g.gh = ph || null; if (pv) xc = pv.x; if (ph) alt = ph.altura; else { const ima = LEV_ALTURAS_IMA.find((h) => Math.abs(h - alt) <= 3); if (ima != null) alt = ima; }
    g.t.x = xc; g.t.altura = Math.max(0, Math.min(Math.round(pd), alt)); g.t.gx = null; g.t.gy = null;
    levVistaRepintar(g);
  };
  const solta = (e) => {
    if (levVista.livre && levVista.dd) { levVista.dd.ponteiroCima(e); return; }
    ptrs.delete(e.pointerId); if (pinca) { if (ptrs.size < 2) pinca = null; return; }
    if (!g || e.pointerId !== g.id) return; const { t, moveu } = g; g = null; try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* já solto */ }
    levMarcarSujo(); levVistaDesenhar();
    if (!moveu) levPontoEditar(a, i, t);                                // toque curto: ficha para o ajuste fino
  };
  cv.onpointerup = solta; cv.onpointercancel = solta;
}
function levVistaRepintar(g) {
  const a = levAmb(), cv = document.getElementById("levv-cv"); if (!a || !cv) return;
  const i = levVista.parede, comp = levVetores(a)[i].c, pd = levAlturaDaParede(a, i), dpr = window.devicePixelRatio || 1;
  levVistaPintar(cv, a, i, comp, pd, dpr);
  if (!g || g.t.x == null) return;
  const ctx = cv.getContext("2d"), s = levVista.escala, X = (x) => levVista.ox + x * s, Y = (y) => levVista.oy + y * s, px = X(g.t.x), py = Y(pd - g.t.altura);
  ctx.save(); ctx.setLineDash([5 * dpr, 4 * dpr]); ctx.strokeStyle = "#E2572B"; ctx.lineWidth = 1.5 * dpr;
  ctx.beginPath(); ctx.moveTo(X(0), py); ctx.lineTo(px, py); ctx.moveTo(px, py); ctx.lineTo(px, Y(pd)); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = "#2F7D3B"; ctx.lineWidth = 2 * dpr; ctx.setLineDash([2 * dpr, 4 * dpr]);                  // guias de alinhamento com outros pontos (verde)
  if (g.gv) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, Y(pd - g.gv.altura)); ctx.stroke(); }
  if (g.gh) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(X(g.gh.x), py); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.font = `700 ${13 * dpr}px Jost, sans-serif`; ctx.textAlign = "center";
  const pill = (txt, cx, cy) => { const w = ctx.measureText(txt).width + 12 * dpr; ctx.fillStyle = "#1F1E1B"; ctx.fillRect(cx - w / 2, cy - 11 * dpr, w, 22 * dpr); ctx.fillStyle = "#fff"; ctx.fillText(txt, cx, cy + 4.5 * dpr); };
  pill(`${levFmt(g.t.x)} cm do canto`, Math.max(60 * dpr, (X(0) + px) / 2), py - 16 * dpr);
  pill(`${levFmt(g.t.altura)} cm do piso`, Math.min(cv.width - 60 * dpr, px), (py + Y(pd)) / 2);
  ctx.restore();
}
function levVistaToque(e, cv, a, i, comp, pd) {
  const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, s = levVista.escala;
  const x = (px - levVista.ox) / s, y = (py - levVista.oy) / s, dpr = window.devicePixelRatio || 1, raio = 22 * dpr / s;
  const t = (a.paredes[i].pontos || []).find((q) => Math.hypot((q.x != null ? q.x : q.gx ?? comp / 2) - x, (pd - (q.altura ?? q.gy ?? 100)) - y) < raio);
  if (t) return levPontoEditar(a, i, t);
  const pin = (a.pinos || []).find((q) => q.parede === i && Math.hypot(q.x - x, pd - (q.altura || 0) - y) < raio);
  if (pin) return levPinoEditar(a, pin.id);
  if (x < 0 || x > comp || y < 0 || y > pd) return;
  if (levVista.modo === "pino") { levPinoEditar(a, null, { parede: i, x: Math.round(x), altura: Math.round(pd - y), y: 0 }); return; }
  a.paredes[i].pontos = a.paredes[i].pontos || [];
  const novo = { id: "t" + levId(), sigla: levVista.tipo, x: null, altura: null, obs: "", gx: Math.round(x), gy: Math.round(pd - y) };
  a.paredes[i].pontos.push(novo); levMarcarSujo(); levVistaDesenhar(); levPontoEditar(a, i, novo);
}
function levPontoEditar(a, i, t) {
  levForm(`${LEV_SIGLAS[t.sigla]} · parede ${LEV_PAR}${i + 1}`, [
    { html: levBotaoExcluir("Excluir este ponto").replace("margin-top:12px", "margin-top:0;margin-bottom:6px") },      // no topo: com as duas rodas o botão ficava fora da tela
    { k: "x", rot: "Distância do canto de início da parede (cm)", v: t.x, roda: { min: 0, max: 1000, passo: 1, passos: [1, 5, 10], padrao: t.gx != null ? t.gx : 100 } }, { k: "a", rot: "Altura do piso (cm)", v: t.altura, roda: { min: 0, max: 400, passo: 1, passos: [1, 5, 10], padrao: t.gy != null ? t.gy : levInstAltura(t.sigla) } },
    ...(LEV_INST_PISO.includes(t.sigla) ? [{ k: "af", rot: "Afastamento da parede ao centro (cm)", v: t.afast, roda: { min: 0, max: 300, passo: 1, passos: [1, 5, 10], padrao: 30 } }] : []),
    ...(t.sigla === "QD" ? [{ k: "ql", rot: "Quadro: largura (cm)", v: t.larg, roda: { min: 0, max: 300, passo: 1, passos: [1, 5, 10], padrao: 40, recolhida: true } }, { k: "qa", rot: "Quadro: altura (cm)", v: t.alt_q, roda: { min: 0, max: 300, passo: 1, passos: [1, 5, 10], padrao: 50, recolhida: true } }, { k: "qp", rot: "Quadro: profundidade (cm)", v: t.prof, roda: { min: 0, max: 100, passo: 1, passos: [1, 5], padrao: 12, recolhida: true } }] : []),
    { k: "s", rot: "Tipo", v: (t.sigla === "TB" || t.sigla === "TL") ? "TM" : t.sigla, op: LEV_PONTOS_ORDEM.map((s) => [s, s === "TM" ? "TOM · Tomada" : `${s} · ${LEV_SIGLAS[s]}`]) }, { k: "o", rot: "Nota curta", v: t.obs },
  ], "Salvar", (r) => {
    t.x = r.x; t.altura = r.a; t.sigla = r.s;
    if (LEV_INST_PISO.includes(t.sigla)) { if (r.af != null) t.afast = r.af; } else delete t.afast;
    if (t.sigla === "QD") { if ("ql" in r) { t.larg = r.ql; t.alt_q = r.qa; t.prof = r.qp; } } else { delete t.larg; delete t.alt_q; delete t.prof; }
    if (t.sigla === "TB" || t.sigla === "TM" || t.sigla === "TL") t.sigla = t.altura == null ? "TM" : t.altura <= 35 ? "TB" : t.altura <= 150 ? "TM" : "TL";       // tomada é um botão só: baixa/média/alta sai da altura medida
    t.obs = r.o; if (r.x != null) t.gx = null; if (r.a != null) t.gy = null;
    levMarcarSujo(); levVistaDesenhar();
  });
  levLigarExcluir("Excluir este ponto?", () => { a.paredes[i].pontos = a.paredes[i].pontos.filter((q) => q.id !== t.id); levMarcarSujo(); levVistaDesenhar(); });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levv [data-levv]"); if (!b) return;
  e.stopPropagation();
  const acao = b.dataset.levv;
  if (acao === "sair") levVistaFechar();
  else if (acao === "parede") { levVista.parede = +b.dataset.k; levVista.z = 1; levVista.dx = 0; levVista.dy = 0; levVistaDesenhar(); }
  else if (acao === "enquadra") { levVista.z = 1; levVista.dx = 0; levVista.dy = 0; levVistaDesenhar(); }
  else if (acao === "tipo") { levVista.tipo = b.dataset.s; levVista.modo = "ponto"; levVista.livre = false; levVistaDesenhar(); }
  else if (acao === "livre") { levVista.livre = !levVista.livre; if (levVista.livre && levVista.dd) levVista.dd.reiniciarHistorico(); else if (levVista.dd) levVista.dd.desmontarBarra(); levVistaDesenhar(); }
  else if (acao === "sopencil") { levVista.dd.definirSoPencil(!levVista.dd.soPencil); levVistaDesenhar(); }
  else if (acao === "pino") { levVista.modo = "pino"; levVista.livre = false; levVistaDesenhar(); }
  else if (acao === "altura") levVistaAlturaAbrir();
}, true);
// Altura da parede na vista (17/12/2026): a medida DESTA parede (vazio = pé-direito do ambiente) ou o pé-direito do ambiente inteiro (o mesmo de levPdAbrir). Tocar no rótulo "PD ?" também abre.
function levVistaAlturaAbrir() {
  const a = levAmb(); if (!a) return; const i = levVista.parede, p = a.paredes[i]; if (!p) return;
  levForm(`Altura da parede ${LEV_PAR}${i + 1}`, [
    { k: "h", rot: `Altura (cm). Pé-direito do ambiente: ${a.pe_direito ? levFmt(a.pe_direito) : "ainda sem medida"}`, v: p.altura || a.pe_direito || null, roda: { min: 20, max: 1500, passo: 1, passos: [1, 5, 10, 50], padrao: a.pe_direito || 270, mostrado: true } },
    { k: "esc", rot: "Esta altura vale para", v: p.altura || a.pe_direito ? "parede" : "amb", op: [["parede", "Só esta parede"], ["amb", "O ambiente inteiro (pé-direito)"]] },
  ], "Salvar", (r) => {
    const h = Number(r.h) > 0 ? Math.round(Number(r.h) * 10) / 10 : 0;
    if (r.esc === "amb") { if (h) { a.pe_direito = h; if (a.estimadas) delete a.estimadas.pe_direito; } delete p.altura; }
    else if (h && h !== a.pe_direito) p.altura = h; else delete p.altura;
    levMarcarSujo(); levTocar(); levVistaDesenhar();
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-lev-foto]"); if (b) { e.stopPropagation(); levFotoVer(b.dataset.levFoto); }
}, true);

// ------------------------------------------------------------------ roteador das ações da página do ambiente
function levExtra(acao, el) {
  const a = levAmb();
  switch (acao) {
    case "digitar": levDigitar(el.dataset.cota); break;
    case "sugaceitar": levSugAceitar([el.dataset.cota]); break;
    case "sugtodas": levSugAceitar(null); break;
    case "ficha": levFichaAbrir(); break;
    case "vista": if (!a || a.cantos.length < 3) { avisar("Desenhe o ambiente antes (ao menos 3 cantos) para abrir a vista da parede."); break; } levVistaAbrir(); break;
    case "pdireito": levPdAbrir(); break;
    case "angulos": if (!a || a.cantos.length < 3) { avisar("Desenhe o ambiente antes (ao menos 3 cantos) para medir paredes em ângulo."); break; } levAngulosAbrir(); break;
    case "escadas": levEscadasAbrir(); break;
    case "escada-nova": levEscadaEditar(null); break;
    case "escada-edita": levEscadaEditar(+el.dataset.i); break;
    case "pinos": levPinosAbrir(); break;
    case "cortes": levCortesAbrir(); break;
    case "corte-novo": levCorteEditar(null); break;
    case "corte-edita": levCorteEditar(el.dataset.id); break;
    case "foto-medidas": levFotoMedidasNova(a); break;
    case "detalhe-novo": if (a && typeof levDesAbrir === "function") { levDesAbrir(a); ed.tool = "pino"; ed.ajuda = "pino"; levDesFerramentas(); levDesPintar(); avisar("Toque na planta onde fica o detalhe."); } break;
    case "piscinas": if (typeof pisListaAbrir === "function") pisListaAbrir(); break;          // piscina.js (área externa)
    case "pino-edita": if (a) levPinoEditar(a, el.dataset.id); break;
    default: break;
  }
}
