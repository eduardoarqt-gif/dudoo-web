// Símbolos de esquadria do Util2000 na planta do levantamento (05/12/2026). Espelho de app/core/nucleo_arq/levantamentoesquadrias.py: mude os dois juntos.
// O catálogo (esquadrias.js, gerado por tools/extrair_esquadrias_util2000.py) guarda cada símbolo em cm no quadro da abertura (u a partir do centro do vão, v a partir da face da parede).
const levEsqChave = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
function levEsqNome(v) {                                                 // nome do símbolo do catálogo; null = sem símbolo (vão livre) ou porta de abrir de 1 folha (desenho paramétrico de sempre)
  const n = Math.max(1, Math.round(v.n_folhas || 1)), duas = n >= 2, f = v.folhas;
  if (f === "moldura" && (v.tipo === "porta" || v.tipo === "janela")) return `moldura de ${v.tipo}`;
  if (v.tipo === "janela") {
    if (f === "correr_sanfonada") return `janela de correr 2 folhas sanfonada ${duas ? "dupla" : "simples"}`;
    if (f === "correr") return `janela de correr ${Math.min(Math.max(n, 2), 4)} folhas`;
    if (f === "abrir") return duas ? "janela de abrir 2 folhas" : "janela de abrir";
    if (f === "sanfonada") return duas ? "janela sanfonada dupla" : "janela sanfonada simples";
    return { fixa: "janela fixa", maxim_ar: "janela maximo-ar", basculante: "janela basculante", guilhotina: "janela guilhotina", pivotante: "janela pivotante" }[f] || null;
  }
  if (v.tipo === "porta") {
    if (f === "correr") return duas ? "porta de correr 2 folhas" : "porta de correr";
    if (f === "externa") return duas ? "porta de correr 2 folhas externa" : "porta de correr externa";
    if (f === "sanfonada") return duas ? "porta sanfonada dupla" : "porta sanfonada simples";
    if (f === "pivotante") return "porta pivotante";
    if (f === "embutida") return "porta de correr embutida";
    return duas ? "porta de abrir 2 folhas" : null;
  }
  if (v.tipo === "porta_janela") return f === "correr" ? `porta-janela ${Math.min(Math.max(n, 2), 4)} folhas` : (duas ? "porta de abrir 2 folhas" : null);
  return null;
}
// Configurações de correr (07/12/2026): quantas folhas cada uma tem (0 = a quantidade da ficha) e em que trilho corre cada folha, da esquerda para a direita.
const LEV_ESQ_CORRER = { telescopica: 0, sincronizada: 4, movel: 0, fixa_correr_fixa: 3, fixa_correr: 2 };
function levEsqFolhas(folhas, n) {                                       // [[inicio, fim (fração da largura), trilho]]
  const total = LEV_ESQ_CORRER[folhas] || Math.min(Math.max(Math.round(n || 3), 2), 6);
  const trilho = { sincronizada: [1, 0, 0, 1], fixa_correr_fixa: [0, 1, 0], fixa_correr: [0, 1] }[folhas] || Array.from({ length: total }, (_, i) => i);
  return trilho.map((t, i) => [i / total, (i + 1) / total, t]);
}
function levEsqCorrer(v, largura, espessura) {                           // folhas finas em trilhos deslocados, sobrepostas no encontro, entre os batentes; sem arco
  const folhas = levEsqFolhas(v.folhas, v.n_folhas), trilhos = Math.max(...folhas.map((f) => f[2])) + 1, passo = espessura / (trilhos + 1), meia = Math.min(passo * 0.3, 2), sobre = Math.min(4, largura * 0.03);
  const linhas = [[0, 0, 0, espessura], [largura, 0, largura, espessura], [0, 0, largura, 0], [0, espessura, largura, espessura]];
  folhas.forEach(([a, b, t]) => {
    const s0 = Math.max(0, a * largura - (a > 0 ? sobre : 0)), s1 = Math.min(largura, b * largura + (b < 1 ? sobre : 0)), c = passo * (v.abertura === "fora" ? trilhos - t : t + 1);
    linhas.push([s0, c - meia, s1, c - meia], [s0, c + meia, s1, c + meia], [s0, c - meia, s0, c + meia], [s1, c - meia, s1, c + meia]);
  });
  if (v.dobradica === "fim") linhas.forEach((l) => { l[0] = largura - l[0]; l[2] = largura - l[2]; });
  return { linhas, arcos: [] };
}
function levEsqModelo(nome, largura) {
  const op = (typeof LEV_ESQ_CATALOGO !== "undefined" && LEV_ESQ_CATALOGO[levEsqChave(nome)]) || [];
  let m = null; op.forEach((x) => { if (!m || Math.abs(x.largura - largura) < Math.abs(m.largura - largura)) m = x; });
  return m;
}
const levEsqEConfig = (v) => v.tipo !== "vao_livre" && Object.prototype.hasOwnProperty.call(LEV_ESQ_CORRER, v.folhas);
const levEsqUsa = (v, largura) => { if (levEsqEConfig(v)) return largura > 1; const n = levEsqNome(v); return !!(n && largura > 1 && levEsqModelo(n, largura)); };
// { linhas: [[s1, t1, s2, t2]], arcos: [{ c: [s, t], de: [s, t], ate: [s, t], r }] } em cm: s ao longo da parede a partir do INÍCIO do vão, t a partir da face da parede (0 a espessura); null = sem símbolo
function levEsqSimbolo(v, largura, espessura) {
  if (levEsqEConfig(v)) return largura > 1 ? levEsqCorrer(v, largura, espessura) : null;
  const nome = levEsqNome(v), m = nome && largura > 1 ? levEsqModelo(nome, largura) : null; if (!m) return null;
  const k = largura / m.largura, kv = espessura / m.esp, vref = m.vref || 0, espelho = v.dobradica === "fim", fora = v.abertura === "fora", c0 = largura / 2;
  const mapa = (u, w) => [c0 + (espelho ? -u : u), fora ? espessura - w : w], solta = (w) => vref * kv + (w - vref) * k;      // como em levantamentoesquadrias.py
  const linhas = m.segs.map(([a1, d1, v1, a2, d2, v2, cl]) => [...mapa(a1 * k + d1, cl === "w" ? v1 * kv : solta(v1)), ...mapa(a2 * k + d2, cl === "w" ? v2 * kv : solta(v2))]);
  const arcos = (m.arcos || []).map(([cu, cv, au, av, bu, bv, r]) => ({ c: mapa(cu * k, solta(cv)), de: mapa(au * k, solta(av)), ate: mapa(bu * k, solta(bv)), r: r * k }));
  return { linhas, arcos };
}
// Pinta o símbolo. g: { x, y } = início do vão em px; ux, uy = unidade ao longo da parede; nx, ny = unidade para FORA da face; esc = px por cm; tb = deslocamento da face em px (aberto: -esp/2); larg, esp em cm.
function levEsqPintar(ctx, v, g) {
  const s = levEsqSimbolo(v, g.larg, g.esp); if (!s) return false;
  const P = (a, t) => [g.x + g.ux * a * g.esc + g.nx * (t * g.esc + g.tb), g.y + g.uy * a * g.esc + g.ny * (t * g.esc + g.tb)];
  ctx.save(); ctx.lineWidth = 1; ctx.lineCap = "butt"; ctx.setLineDash([]);
  ctx.beginPath(); s.linhas.forEach(([a, t, b, u]) => { const p = P(a, t), q = P(b, u); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }); ctx.stroke();
  ctx.setLineDash([4, 3]);
  s.arcos.forEach((o) => {
    const c = P(...o.c), d = P(...o.de), e = P(...o.ate), a0 = Math.atan2(d[1] - c[1], d[0] - c[0]), a1 = Math.atan2(e[1] - c[1], e[0] - c[0]), dl = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI, r = o.r * g.esc;
    ctx.beginPath(); for (let i = 0; i <= 20; i++) { const a = a0 + dl * i / 20, x = c[0] + r * Math.cos(a), y = c[1] + r * Math.sin(a); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  });
  ctx.restore(); return true;
}
// ------------------------------------------------------------------ tipo da abertura pela miniatura (07/12/2026). A lista (LEV_ESQ_TIPOS) vem de `levantamentoesquadrias.TIPOS` pelo esquadrias.js gerado.
const LEV_ESQ_GIRAM = ["abrir", "pivotante"];                            // só estes têm folha de giro (arco)
const levEsqTipos = (tipo) => (typeof LEV_ESQ_TIPOS !== "undefined" && LEV_ESQ_TIPOS[tipo]) || [];
function levEsqTipoDoVao(v) {                                            // o item da lista que representa o vão (mesma folha, número de folhas mais próximo)
  let m = null; const n = Math.round(v.n_folhas || 1);
  levEsqTipos(v.tipo).forEach((t) => { if (t[0] === v.folhas && (!m || Math.abs(t[1] - n) < Math.abs(m[1] - n))) m = t; });
  return m;
}
function levEsqMiniatura(v, largura, espessura = 15) {                   // polilinhas do símbolo + tocos de parede (mesma `miniatura` do Python)
  v = Object.assign({}, v, { dobradica: v.dobradica || "inicio", abertura: v.abertura || "dentro" });
  let s = levEsqSimbolo(v, largura, espessura);
  if (!s && LEV_ESQ_GIRAM.includes(v.folhas)) s = levEsqSimbolo(Object.assign({}, v, (v.n_folhas || 1) >= 2 ? { tipo: "porta", n_folhas: 2 } : { tipo: "janela", folhas: "abrir" }), largura, espessura);
  const saida = [];
  [[-largura * 0.18, 0], [largura, largura * 1.18]].forEach(([a, b]) => [0, espessura].forEach((t) => saida.push([[a, t], [b, t]])));
  if (!s) return saida;
  s.linhas.forEach(([a, t, b, u]) => saida.push([[a, t], [b, u]]));
  s.arcos.forEach((o) => {
    const a0 = Math.atan2(o.de[1] - o.c[1], o.de[0] - o.c[0]), a1 = Math.atan2(o.ate[1] - o.c[1], o.ate[0] - o.c[0]), giro = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    saida.push(Array.from({ length: 17 }, (_, i) => [o.c[0] + o.r * Math.cos(a0 + giro * i / 16), o.c[1] + o.r * Math.sin(a0 + giro * i / 16)]));
  });
  return saida;
}
function levEsqGradeHtml(v) {
  const lista = levEsqTipos(v.tipo); if (!lista.length) return "";
  const t = levEsqTipoDoVao(v) || lista[0];
  return `<label class="rot">Tipo</label><input type="hidden" id="lf-modelo" value="${t[0]}:${t[1]}" data-antes="${t[0]}:${t[1]}"><div class="lf-tipos" id="lf-tipos">${lista.map(([f, n, nome]) => `<button type="button" data-modelo="${f}:${n}" class="${f === t[0] && n === t[1] ? "on" : ""}"><canvas width="224" height="140"></canvas><span>${nome}</span></button>`).join("")}</div>`;
}
function levEsqGradePintar(v) {                                          // desenha as miniaturas no lado/sentido escolhidos
  const caixa = document.getElementById("lf-tipos"); if (!caixa) return;
  caixa.querySelectorAll("[data-modelo]").forEach((b) => {
    const [folhas, n] = b.dataset.modelo.split(":"), tela = b.querySelector("canvas"), ctx = tela && tela.getContext && tela.getContext("2d"); if (!ctx) return;
    const linhas = levEsqMiniatura({ tipo: v.tipo, folhas, n_folhas: +n, dobradica: v.dobradica, abertura: v.abertura }, v.tipo === "porta" ? 100 : 160), pts = linhas.flat();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const esc = Math.min((tela.width - 12) / Math.max(x1 - x0, 1), (tela.height - 12) / Math.max(y1 - y0, 1)), dx = tela.width / 2 - (x0 + x1) / 2 * esc, dy = tela.height / 2 - (y0 + y1) / 2 * esc;
    ctx.clearRect(0, 0, tela.width, tela.height); ctx.strokeStyle = "#141412"; ctx.lineWidth = 1.5; ctx.beginPath();
    linhas.forEach((l) => l.forEach(([x, y], i) => (i ? ctx.lineTo(x * esc + dx, y * esc + dy) : ctx.moveTo(x * esc + dx, y * esc + dy)))); ctx.stroke();
  });
}
function levEsqGradeLigar(v, idLado, idSentido) {
  const caixa = document.getElementById("lf-tipos"), campo = document.getElementById("lf-modelo"); if (!caixa || !campo) return;
  const lado = document.getElementById(idLado), sentido = document.getElementById(idSentido);
  const pintar = () => levEsqGradePintar({ tipo: v.tipo, dobradica: lado ? lado.value : v.dobradica, abertura: sentido ? sentido.value : v.abertura });
  caixa.addEventListener("click", (e) => { const b = e.target.closest("[data-modelo]"); if (!b) return; caixa.querySelectorAll("[data-modelo]").forEach((x) => x.classList.toggle("on", x === b)); campo.value = b.dataset.modelo; });
  [lado, sentido].forEach((el) => { if (el) el.addEventListener("change", pintar); });
  pintar();
  return pintar;
}
function levEsqGradeAplicar(v) {                                         // grava o tipo escolhido; sem mudança, o número de folhas antigo continua
  const campo = document.getElementById("lf-modelo"); if (!campo || !campo.value) return;
  const [folhas, n] = campo.value.split(":"), mesmo = campo.value === campo.dataset.antes && v.folhas === folhas && v.n_folhas;
  v.folhas = folhas; if (!mesmo) v.n_folhas = +n;
}
