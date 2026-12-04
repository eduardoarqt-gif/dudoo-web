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
  { k: "laje_acima", rot: "Há laje acima (acesso)", op: ["Sim, com acesso", "Sim, sem acesso", "Não (telhado)"] },
];
const LEV_ESCADA_REGRAS = { espelhoMin: 15, espelhoIdeal: 17, espelhoMax: 18, pisoMin: 25, blondelMin: 63, blondelMax: 64, larguraMin: 80 };
const LEV_FORMATOS_ESCADA = { reta: "Reta", l_patamar: "Em L com patamar", l_leque: "Em L com leque", u_patamar: "Em U com patamar", u_leque: "Em U com leque", curva: "Curva (helicoidal)" };
const levAmb = () => (lev.amb ? (levAchar(lev.amb) || {}).amb : null);
// ------------------------------------------------------------------ excluir item (vão, pino, escada, zona): botão vermelho + confirmação curta; entra no desfazer do desenho e no rascunho
const levBotaoExcluir = (rot) => `<button type="button" class="btn peq" id="lf-excluir" style="background:#B3261E;color:#fff;border-color:#B3261E;margin-top:12px">${rot}</button>`;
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
const levTocar = () => { levMarcarSujo(); if (lev.tela === "amb") levDesenhar(); };

// ------------------------------------------------------------------ pequeno formulário na folha
function levForm(titulo, campos, rotulo, aoSalvar) {
  const html = campos.map((c) => {
    if (c.html) return c.html;
    const id = "lf-" + c.k;
    if (c.op) return `<label class="rot">${esc(c.rot)}</label><select class="campo" id="${id}">${c.op.map(([v, t]) => `<option value="${esc(v)}" ${String(c.v ?? "") === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    if (c.area) return `<label class="rot">${esc(c.rot)}</label><textarea class="campo" id="${id}" rows="3">${esc(c.v ?? "")}</textarea>`;
    return `<label class="rot">${esc(c.rot)}</label><input class="campo" id="${id}" ${c.num ? 'inputmode="decimal"' : ""} value="${esc(c.num ? levFmt(c.v) : c.v ?? "")}" autocomplete="off">`;
  }).join("");
  abrirFolha(titulo, html, rotulo || "Salvar", () => {
    const v = {};
    campos.forEach((c) => { if (c.html) return; const el = $("#lf-" + c.k); v[c.k] = el ? (c.num ? levNum(el.value) : el.value.trim()) : null; });
    return aoSalvar(v);
  });
}

// ------------------------------------------------------------------ digitar uma cota pendente (e marcá-la como medida de trena)
function levNomeCota(a, id) {
  const m = { geral_x: "Geral na horizontal", geral_y: "Geral na vertical", pe_direito: "Pé-direito" }[id];
  if (m) return m;
  const p = id.match(/^parede:(\d+)/);
  return p ? `Parede ${+p[1] + 1}` : id;
}
function levAplicarCota(a, id, v) {
  const [t, x, y, z] = id.split(":");
  if (id === "pe_direito") a.pe_direito = v; else if (id === "geral_x") a.geral_x = v; else if (id === "geral_y") a.geral_y = v;
  else if (t === "diagonal") a.diagonais["d" + x] = v;
  else if (t === "parede") { const p = a.paredes[+x]; if (!y) p.medida = v; else if (y === "diagonal") p.angular.d = v; else p.angular[y] = v; }
  else if (t === "zona") a.zonas_pd.find((q) => q.id === x).altura = v;
  else if (t === "ponto") { for (const p of a.paredes) { const q = (p.pontos || []).find((k) => k.id === x); if (q) { q[y === "x" ? "x" : "altura"] = v; break; } } }
  else if (t === "foto") a.foto.cotas.find((q) => q.id === x).medida = v;
  else if (t === "escada") { const e = a.escadas.find((q) => q.id === x); if (y === "largura") e.largura = v; else if (y === "altura") e.altura_total = v; }
  else if (t === "vao") { const o = a.vaos.find((q) => q.id === x); if (y === "distancia") { o.distancia = v; o.centralizado = false; } }
  if (a.estimadas) delete a.estimadas[id];
}
function levDigitar(id) {
  const a = levAmb(); if (!a) return;
  const t = id.split(":");
  if (t[0] === "vao" && t[2] === "medidas") return levVaoEditar(a, t[1]);
  const rotulo = levPendentes(a).find((c) => c.id === id);
  const podeEstimar = !/^(vao|ponto:[^:]+:x)/.test(id) && !id.endsWith("diagonal");
  levForm("Digitar a medida (cm)", [{ k: "v", rot: rotulo ? rotulo.rotulo : levNomeCota(a, id), num: true }, ...(podeEstimar ? [{ html: '<button type="button" class="btn o peq" id="lf-est2">Estimar pela foto (não consigo alcançar)</button>' }] : [])], "Salvar", (r) => {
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
  abrirFolha("Ficha · " + a.nome, campos.map((c) => (c.html ? c.html : `<label class="rot">${esc(c.rot)}</label>${c.area ? `<textarea class="campo" id="lf-${c.k}" rows="2">${esc(c.v ?? "")}</textarea>` : `<input class="campo" id="lf-${c.k}" ${c.num ? 'inputmode="decimal"' : ""} value="${esc(c.v ?? "")}">`}`)).join("")
    + a.paredes.map((p, i) => `<label class="rot">Parede ${i + 1}: nota curta</label><input class="campo" id="lf-par${i}" value="${esc(p.obs || "")}">`).join("")
    + a.vaos.map((v, i) => `<label class="rot">${LEV_VAOS[v.tipo]} (parede ${v.parede + 1}): nota curta</label><input class="campo" id="lf-vao${i}" value="${esc(v.obs || "")}">`).join(""), "Salvar", () => {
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
  abrirFolha("Pé-direito · " + a.nome, `<label class="rot">Pé-direito do ambiente (cm)</label><input class="campo" id="lf-pd" inputmode="decimal" value="${levFmt(a.pe_direito)}">
    <div class="mini">Parte com forro rebaixado, pé-direito duplo ou sob viga/escada? Crie uma zona: no desenho, ferramenta "Zona", toque os cantos do trecho e feche. Cada zona vira uma cota a medir.</div>
    ${(a.zonas_pd || []).map((z, i) => `<div class="card lev-card"><b>${esc(z.rotulo || "Zona " + (i + 1))}</b> <input class="campo lev-peq" id="lf-z${i}" inputmode="decimal" placeholder="PD cm" value="${levFmt(z.altura)}"> <input class="campo" id="lf-zr${i}" placeholder="Rótulo (forro, duplo...)" value="${esc(z.rotulo)}"> <label class="mini"><input type="checkbox" id="lf-zx${i}"> excluir</label></div>`).join("") || '<div class="mini">Nenhuma zona.</div>'}`, "Salvar", () => {
    a.pe_direito = levNum($("#lf-pd").value);
    if (a.pe_direito) delete a.estimadas.pe_direito;
    const zonas = a.zonas_pd || [];
    zonas.forEach((z, k) => { z.altura = levNum($("#lf-z" + k).value); z.rotulo = $("#lf-zr" + k).value.trim(); if (z.altura) delete a.estimadas["zona:" + z.id]; });
    a.zonas_pd = zonas.filter((z, k) => !$("#lf-zx" + k).checked);
    levTocar();
  });
}

// ------------------------------------------------------------------ paredes em ângulo e diagonais de conferência
function levAngulosAbrir() {
  const a = levAmb(); if (!a) return;
  const d = a.diagonais || { ativo: false, d1: null, d2: null };
  levForm("Paredes em ângulo · " + a.nome, [
    { html: `<div class="mini">Para cada parede fora de esquadro escolha como medir. Catetos: quanto o chanfro avança em cada parede vizinha a partir do canto (as paredes vizinhas valem até o início do chanfro). Triângulo: a parede anterior, esta e a diagonal entre as pontas das duas. Ângulo: o ângulo interno no canto de início da parede, medido com transferidor/nível.</div>` },
    ...a.paredes.map((p, i) => ({ k: "m" + i, rot: `Parede ${i + 1}: como medir`, v: p.angular ? p.angular.metodo : p.angulo ? "angulo" : "", op: [["", "Reta (normal)"], ["catetos", "Em ângulo: por catetos"], ["triangulo", "Em ângulo: por triângulo"], ["angulo", "Em ângulo: pelo ângulo"]] })),
    ...a.paredes.map((p, i) => ({ k: "g" + i, rot: `Parede ${i + 1}: ângulo interno no início (qualquer vértice fora de 90°)`, v: p.angulo, num: true })),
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
function levVaoEditar(a, id) {
  const v = a.vaos.find((x) => x.id === id); if (!v) return;
  const porta = v.tipo === "porta" || v.tipo === "porta_janela", janela = v.tipo === "janela" || v.tipo === "porta_janela";
  levForm(`${LEV_VAOS[v.tipo]} · parede ${v.parede + 1}`, [
    { k: "l", rot: "Largura (cm)", v: v.largura, num: true }, { k: "h", rot: "Altura (cm)", v: v.altura, num: true }, { k: "p", rot: "Peitoril: do piso até a base (cm)", v: v.peitoril, num: true },
    { k: "d", rot: "Distância do canto até o vão (cm)", v: v.distancia, num: true },
    { k: "ref", rot: "A distância é medida a partir de", v: v.ref, op: [["inicio", "canto de início da parede"], ["fim", "canto do fim da parede"]] },
    ...(porta ? [{ k: "dob", rot: "Dobradiça perto do canto", v: v.dobradica, op: [["inicio", "de início"], ["fim", "do fim"]] }, { k: "ab", rot: "A porta abre para", v: v.abertura, op: [["dentro", "dentro do ambiente"], ["fora", "fora"]] }] : []),
    ...(janela || porta ? [{ k: "fo", rot: "Folhas", v: v.folhas, op: Object.entries(LEV_FOLHAS) }, { k: "nf", rot: "Quantas folhas", v: v.n_folhas, num: true }] : []),
    { k: "cen", rot: "Centralizado na parede? (sim/não)", v: v.centralizado ? "sim" : "não" }, { k: "ob", rot: "Nota curta", v: v.obs || "" },
    ...(porta ? [{ html: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn o peq" id="lf-inv-ab">Inverter abertura (dentro/fora)</button><button type="button" class="btn o peq" id="lf-inv-dob">Inverter dobradiça</button></div>' }] : []),
    { html: levBotaoExcluir("Excluir este vão") },
  ], "Salvar", (r) => {
    Object.assign(v, { largura: r.l || v.largura, altura: r.h || v.altura, peitoril: r.p ?? v.peitoril, distancia: r.d, ref: r.ref, confirmado: true, obs: r.ob });
    if (porta) { v.dobradica = r.dob; v.abertura = r.ab; }
    if (janela || porta) { v.folhas = r.fo; v.n_folhas = Math.max(1, Math.min(6, Math.round(r.nf || 1))); }
    v.centralizado = /^s/i.test(r.cen || "");
    if (v.distancia != null && v.centralizado) v.centralizado = false;
    levTocar(); if (typeof levDesRedesenhar === "function") levDesRedesenhar();
  });
  const troca = (idSel, a1, a2) => { const s = document.getElementById(idSel); if (s) s.value = s.value === a1 ? a2 : a1; };
  levLigarExcluir(`Excluir este ${(LEV_VAOS[v.tipo] || "vão").toLowerCase()}?`, () => levExcluirItem(a, "vaos", id));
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
    { k: "l", rot: "Largura do lance (cm)", v: e.largura, num: true }, { k: "h", rot: "Altura total entre pisos (cm)", v: e.altura_total, num: true },
    { k: "n", rot: `Número de degraus (vazio = calculado${c.n ? ": " + c.n : ""})`, v: e.n_degraus, num: true },
    { k: "pi", rot: `Pisada (cm, vazio = ${c.piso ? levFmt(c.piso) : "calculada"})`, v: e.piso, num: true }, { k: "es", rot: `Espelho (cm, vazio = ${c.espelho ? levFmt(c.espelho) : "calculado"})`, v: e.espelho, num: true },
    { k: "pa", rot: "Patamar (cm, quando houver)", v: e.patamar, num: true },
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
    ${e.degraus_ind.map((d, k) => `<div class="lev-degrau"><b>${k + 1}</b><input class="campo lev-peq" id="lf-de${k}" inputmode="decimal" value="${levFmt(d.espelho)}" placeholder="espelho"><input class="campo lev-peq" id="lf-dp${k}" inputmode="decimal" value="${levFmt(d.piso)}" placeholder="pisada"><button type="button" class="btn o peq" data-lev-copia="${k}">igual ao anterior</button></div>`).join("")}
    <button type="button" class="btn o peq" id="lev-todos">Aplicar o 1º a todos</button><div class="mini" id="lev-soma"></div>`, "Salvar", () => {
    e.degraus_ind = e.degraus_ind.map((d, k) => ({ espelho: levNum($("#lf-de" + k).value), piso: levNum($("#lf-dp" + k).value) }));
    levTocar();
  });
  const soma = () => { const t = e.degraus_ind.reduce((s, d, k) => s + (levNum($("#lf-de" + k).value) || 0), 0), p = e.degraus_ind.reduce((s, d, k) => s + (levNum($("#lf-dp" + k).value) || 0), 0); const el = $("#lev-soma"); if (el) el.textContent = `Soma dos espelhos: ${levFmt(t)} cm (altura entre pisos: ${levFmt(e.altura_total)}). Soma das pisadas: ${levFmt(p)} cm.`; };
  document.querySelectorAll("[data-lev-copia]").forEach((b) => b.addEventListener("click", () => { const k = +b.dataset.levCopia; if (!k) return; $("#lf-de" + k).value = $("#lf-de" + (k - 1)).value; $("#lf-dp" + k).value = $("#lf-dp" + (k - 1)).value; soma(); }));
  const todos = $("#lev-todos"); if (todos) todos.addEventListener("click", () => { e.degraus_ind.forEach((d, k) => { $("#lf-de" + k).value = $("#lf-de0").value; $("#lf-dp" + k).value = $("#lf-dp0").value; }); soma(); });
  document.querySelectorAll(".lev-degrau input").forEach((x) => x.addEventListener("input", soma)); soma();
}

// ------------------------------------------------------------------ pinos de detalhe (com fotos)
const LEV_FOTOS_DB = "dudoo_lev_fotos";
function levFotosDb() { return new Promise((res, rej) => { const q = indexedDB.open(LEV_FOTOS_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore("f"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function levFotoGuardar(id, dataUrl) { const db = await levFotosDb(); return new Promise((res) => { const t = db.transaction("f", "readwrite"); t.objectStore("f").put(dataUrl, id); t.oncomplete = () => res(); }); }
async function levFotoLer(id) { const db = await levFotosDb(); return new Promise((res) => { const q = db.transaction("f").objectStore("f").get(id); q.onsuccess = () => res(q.result || ""); q.onerror = () => res(""); }); }
function levNumeroPino(a) { return (a.pinos || []).reduce((m, p) => Math.max(m, p.numero || 0), 0) + 1; }
function levPinoEditar(a, id, onde) {
  let p = a.pinos.find((x) => x.id === id), novo = false;
  if (!p) { p = Object.assign({ id: "n" + levId(), numero: levNumeroPino(a), titulo: "", obs: "", x: 0, y: 0, parede: null, altura: null, fotos: [], novas: [] }, onde || {}); novo = true; }
  p.novas = p.novas || [];
  const fotos = () => `<div class="lev-fotos">${p.fotos.map((f) => `<button type="button" class="lev-foto" data-lev-foto="${esc(f)}">foto</button>`).join("")}</div>`;
  abrirFolha(`Pino ${p.numero}`, `<label class="rot">Título curto</label><input class="campo" id="lf-pt" value="${esc(p.titulo)}" placeholder="rebaixo, nicho, desnível, trinca...">
    <label class="rot">Observação</label><textarea class="campo" id="lf-po" rows="3">${esc(p.obs)}</textarea>${fotos()}
    <label class="rot">Adicionar foto (câmera ou galeria)</label><input type="file" accept="image/*" id="lf-pf" multiple>
    ${novo ? "" : levBotaoExcluir("Excluir este pino")}`, "Salvar", () => {
    p.titulo = $("#lf-pt").value.trim(); p.obs = $("#lf-po").value.trim();
    const arquivos = [...($("#lf-pf").files || [])];
    if (novo) a.pinos.push(p);
    levTocar();
    arquivos.forEach(async (arq) => {
      try {
        const img = await comprimirImagem(arq), fid = "pf" + levId() + Date.now().toString(36).slice(-4);
        await levFotoGuardar(fid, img); p.fotos.push(fid); p.novas.push(fid); levGravar();
        const { data, hora } = medDataLocal();
        await levFilaFoto({ id: fid, ambiente: `${a.nome} - Pino ${p.numero}${p.titulo ? " " + p.titulo : ""}`, data, hora, medidas: [], tipo_foto: "pino" }, img);
        p.novas = p.novas.filter((x) => x !== fid); levMarcarSujo();
      } catch (e) { avisar("Não consegui guardar uma das fotos."); }
    });
    if (typeof levDesRedesenhar === "function") levDesRedesenhar();
  });
  if (!novo) levLigarExcluir(`Excluir o pino ${p.numero} e as fotos dele?`, () => { (p.fotos || []).forEach((f) => levFotoApagarLocal(f)); levExcluirItem(a, "pinos", p.id); if (typeof levDesRedesenhar === "function") levDesRedesenhar(); });
}
async function levFotoVer(fid) {
  const img = await levFotoLer(fid); if (!img) { avisar("Esta foto está em outro aparelho: ela já foi para a pasta de fotos de obra do projeto."); return; }
  const el = document.createElement("div"); el.id = "med-ver"; el._m = { imagem: img, data: levHoje(), medidas: ["Pino"] };
  el.innerHTML = `<div class="med-topo"><button class="btn o peq" data-med-fechar-ver>Fechar</button><b>Pino</b><button class="btn o peq" data-med-compartilhar>Salvar / enviar</button></div><img src="${img}" alt="">`;
  document.body.appendChild(el);
}
function levPinosAbrir() {
  const a = levAmb(); if (!a) return;
  abrirFolha("Pinos de detalhe · " + a.nome, `${(a.pinos || []).map((p) => `<div class="card lev-card toque" data-lev="pino-edita" data-id="${p.id}"><b>${p.numero}</b> ${esc(p.titulo || "sem título")} <span class="mini">${p.fotos.length} foto(s)${p.parede != null ? " · parede " + (p.parede + 1) : ""}</span></div>`).join("") || '<div class="mini">Nenhum pino.</div>'}
    <div class="mini">Para criar: na tela de desenho, ferramenta Pino, toque o ponto da planta; ou na Vista da parede.</div>`, "Fechar", () => true);
}

// ------------------------------------------------------------------ vista (elevação) da parede, com pontos existentes
const LEV_PONTOS_ORDEM = ["TB", "TM", "TL", "IS", "AF", "AQ", "EG", "GS", "EVH", "QD", "OUT"];
const levVista = { aberto: false, parede: 0, tipo: "TB", escala: 1, ox: 0, oy: 0, modo: "ponto" };
function levVistaAbrir() {
  const a = levAmb(); if (!a || a.cantos.length < 3) return;
  let el = document.getElementById("levv");
  if (!el) { el = document.createElement("div"); el.id = "levv"; document.body.appendChild(el); }
  levVista.aberto = true; levVistaDesenhar();
}
function levVistaFechar() { const el = document.getElementById("levv"); if (el) el.remove(); levVista.aberto = false; levTocar(); }
function levVistaDesenhar() {
  const a = levAmb(), el = document.getElementById("levv"); if (!a || !el) return;
  const i = levVista.parede, falta = levPendentes(a).filter((c) => c.id.startsWith("ponto:") && (a.paredes[i].pontos || []).some((t) => c.id.includes(t.id))).length;
  el.innerHTML = `<div class="lev-topo"><button class="btn o peq" data-levv="sair">‹ Voltar</button><b>${esc(a.nome)} · parede ${i + 1}</b><span class="lev-chip ${falta ? "lev-falta" : "lev-ok"}">${falta ? "faltam " + falta : "ok"}</span></div>
    <div class="lev-vista-barra">${a.paredes.map((_, k) => `<button class="btn ${k === i ? "" : "o"} peq" data-levv="parede" data-k="${k}">${k + 1}</button>`).join("")}</div>
    <div class="lev-vista-barra">${LEV_PONTOS_ORDEM.map((s) => `<button class="btn ${levVista.modo === "ponto" && levVista.tipo === s ? "" : "o"} peq" data-levv="tipo" data-s="${s}" title="${LEV_SIGLAS[s]}">${s}</button>`).join("")}<button class="btn ${levVista.modo === "pino" ? "" : "o"} peq" data-levv="pino">Pino</button></div>
    <div class="lev-quadro lev-vista"><canvas id="levv-cv"></canvas></div>
    <div class="mini">${levVista.modo === "pino" ? "Toque na parede para criar um pino de detalhe." : `Toque na parede para marcar: ${LEV_SIGLAS[levVista.tipo]}. Depois toque no ponto e digite a distância do canto e a altura do piso (ficam vermelhos até digitar).`}</div>`;
  const cv = document.getElementById("levv-cv"), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(200, Math.round(r.width * dpr)); cv.height = Math.max(200, Math.round(r.height * dpr));
  const comp = levVetores(a)[i].c, pd = a.pe_direito || LEV_PE_DIREITO, margem = 70 * dpr;
  levVista.escala = Math.min((cv.width - 2 * margem) / comp, (cv.height - 2 * margem) / pd); levVista.ox = (cv.width - comp * levVista.escala) / 2; levVista.oy = (cv.height - pd * levVista.escala) / 2;
  levVistaPintar(cv, a, i, comp, pd, dpr);
  cv.onpointerdown = (e) => levVistaToque(e, cv, a, i, comp, pd);
}
function levVistaPintar(cv, a, i, comp, pd, dpr) {
  const ctx = cv.getContext("2d"), s = levVista.escala, X = (x) => levVista.ox + x * s, Y = (y) => levVista.oy + y * s;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = "#333"; ctx.lineWidth = 2 * dpr; ctx.strokeRect(X(0), Y(0), comp * s, pd * s);
  ctx.font = `${12 * dpr}px Jost, sans-serif`; ctx.fillStyle = "#222"; ctx.textAlign = "center";
  ctx.fillText(`${levFmt(comp)}`, X(comp / 2), Y(pd) + 22 * dpr); ctx.save(); ctx.translate(X(0) - 12 * dpr, Y(pd / 2)); ctx.rotate(-Math.PI / 2); ctx.fillText(`PD ${(a.estimadas || {}).pe_direito ? "~" : ""}${levFmt(pd)}`, 0, 0); ctx.restore();
  (a.zonas_pd || []).filter((z) => z.altura).forEach((z) => { const y = pd - z.altura; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.strokeStyle = "#8a6d3b"; ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(comp), Y(y)); ctx.stroke(); ctx.setLineDash([]); ctx.fillText(`PD ${levFmt(z.altura)} ${z.rotulo || ""}`, X(comp / 2), Y(y) - 4 * dpr); });
  a.vaos.filter((v) => v.parede === i).forEach((v) => {
    const [ini, fim] = levIntervalo(v, comp), base = pd - v.peitoril, topo = base - v.altura;
    ctx.fillStyle = "rgba(120,170,210,.25)"; ctx.fillRect(X(ini), Y(topo), (fim - ini) * s, (base - topo) * s); ctx.strokeStyle = "#2f6f9f"; ctx.strokeRect(X(ini), Y(topo), (fim - ini) * s, (base - topo) * s);
    ctx.fillStyle = "#1f4f73"; ctx.fillText(`${LEV_VAOS[v.tipo]} ${levFmt(v.largura)}x${levFmt(v.altura)}${v.peitoril ? " pt " + levFmt(v.peitoril) : ""}`, X((ini + fim) / 2), Y((topo + base) / 2));
  });
  (a.paredes[i].pontos || []).forEach((t) => {
    const pend = t.x == null || t.altura == null, cx = t.x != null ? t.x : t.gx ?? comp / 2, cy = t.altura != null ? pd - t.altura : pd - (t.gy != null ? pd - t.gy : 100), px = X(cx), py = Y(cy);
    ctx.strokeStyle = pend ? "#B3261E" : "#1B5FAA"; ctx.fillStyle = "#fff"; ctx.lineWidth = 2 * dpr; ctx.fillRect(px - 14 * dpr, py - 11 * dpr, 28 * dpr, 22 * dpr); ctx.strokeRect(px - 14 * dpr, py - 11 * dpr, 28 * dpr, 22 * dpr);
    ctx.fillStyle = pend ? "#B3261E" : "#1B5FAA"; ctx.font = `${10 * dpr}px Jost, sans-serif`; ctx.fillText(t.sigla, px, py + 4 * dpr);
    if (!pend) { ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.beginPath(); ctx.moveTo(px, py + 11 * dpr); ctx.lineTo(px, Y(pd)); ctx.stroke(); ctx.setLineDash([]); ctx.fillText(`${levFmt(t.altura)}`, px + 18 * dpr, py + 4 * dpr); }
  });
  (a.pinos || []).filter((q) => q.parede === i).forEach((q) => { const px = X(q.x), py = Y(pd - (q.altura || 0)); ctx.fillStyle = "#6B4FA0"; ctx.beginPath(); ctx.arc(px, py, 10 * dpr, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(q.numero, px, py + 4 * dpr); });
}
function levVistaToque(e, cv, a, i, comp, pd) {
  const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, s = levVista.escala;
  const x = (px - levVista.ox) / s, y = (py - levVista.oy) / s, dpr = window.devicePixelRatio || 1, raio = 22 * dpr / s;
  const t = (a.paredes[i].pontos || []).find((q) => Math.hypot((q.x != null ? q.x : q.gx ?? comp / 2) - x, (q.altura != null ? pd - q.altura : pd - (q.gy != null ? pd - q.gy : 100)) - y) < raio);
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
  levForm(`${LEV_SIGLAS[t.sigla]} · parede ${i + 1}`, [
    { k: "x", rot: "Distância do canto de início da parede (cm)", v: t.x, num: true }, { k: "a", rot: "Altura do piso (cm)", v: t.altura, num: true },
    { k: "s", rot: "Tipo", v: t.sigla, op: LEV_PONTOS_ORDEM.map((s) => [s, `${s} · ${LEV_SIGLAS[s]}`]) }, { k: "o", rot: "Nota curta", v: t.obs },
    { html: '<label class="rot"><input type="checkbox" id="lf-apagar"> Excluir este ponto</label>' },
  ], "Salvar", (r) => {
    if ($("#lf-apagar").checked) a.paredes[i].pontos = a.paredes[i].pontos.filter((q) => q.id !== t.id);
    else { t.x = r.x; t.altura = r.a; t.sigla = r.s; t.obs = r.o; if (r.x != null) t.gx = null; if (r.a != null) t.gy = null; }
    levMarcarSujo(); levVistaDesenhar();
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levv [data-levv]"); if (!b) return;
  e.stopPropagation();
  const acao = b.dataset.levv;
  if (acao === "sair") levVistaFechar();
  else if (acao === "parede") { levVista.parede = +b.dataset.k; levVistaDesenhar(); }
  else if (acao === "tipo") { levVista.tipo = b.dataset.s; levVista.modo = "ponto"; levVistaDesenhar(); }
  else if (acao === "pino") { levVista.modo = "pino"; levVistaDesenhar(); }
}, true);
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-lev-foto]"); if (b) { e.stopPropagation(); levFotoVer(b.dataset.levFoto); }
}, true);

// ------------------------------------------------------------------ roteador das ações da página do ambiente
function levExtra(acao, el) {
  const a = levAmb();
  switch (acao) {
    case "digitar": levDigitar(el.dataset.cota); break;
    case "ficha": levFichaAbrir(); break;
    case "vista": levVistaAbrir(); break;
    case "pdireito": levPdAbrir(); break;
    case "angulos": levAngulosAbrir(); break;
    case "escadas": levEscadasAbrir(); break;
    case "escada-nova": levEscadaEditar(null); break;
    case "escada-edita": levEscadaEditar(+el.dataset.i); break;
    case "pinos": levPinosAbrir(); break;
    case "pino-edita": if (a) levPinoEditar(a, el.dataset.id); break;
    default: break;
  }
}
