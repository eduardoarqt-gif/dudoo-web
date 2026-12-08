/* Dudoo Web — ESQUADRIA PERSONALIZADA (04/12/2026, Eduardo): "Desenhar esquadria" na ficha do vão (porta, janela, porta-janela, vão livre). Editor em tela cheia, vista frontal:
   o retângulo do vão (largura x altura da ficha) é dividido em painéis por linhas verticais/horizontais arrastáveis (cotas ao vivo; tocar na linha abre a roda para o valor exato);
   cada painel tem um tipo (fixo, correr, abrir com lado da dobradiça, basculante, maxim-ar, vidro, veneziana, cego/madeira), há formato arco/trapézio, peitoril e notas de medida.
   A planta continua mostrando o símbolo padrão; o desenho serve de miniatura na ficha e segue no levantamento para o PC.
   DADO (`vao.desenho`, versionável, em português; cm; origem no canto superior esquerdo do vão, vista de frente):
     { versao: 1, largura, altura, peitoril, formato: { tipo: "retangular"|"arco"|"trapezio", flecha (arco: altura da curva), altura_direita (trapézio) },
       paineis: [{ id, x, y, largura, altura, tipo, dobradica: "esquerda"|"direita"|"" }], notas: [{ id, x, y, texto }] }
   Reaproveita: roda de números (roda.js via levForm), folha (abrirFolha), clone/id/formatação do levantamento. Desenho em SVG (um só desenhista serve ao editor e às miniaturas). */
"use strict";

const ESQ_TIPOS = { fixo: "Fixo", correr: "Correr", abrir: "Abrir (giro)", basculante: "Basculante", maxim_ar: "Maxim-ar", vidro: "Vidro", veneziana: "Veneziana", cego: "Cego / madeira" };
const ESQ_COR = { fixo: "#E4EEF3", correr: "#E4EEF3", abrir: "#E4EEF3", basculante: "#E4EEF3", maxim_ar: "#E4EEF3", vidro: "#D3E6EE", veneziana: "#EFEBDD", cego: "#DCC7A4" };
const ESQ_MIN = 5;                                    // menor painel (cm)
const ESQ_LINHA = "#1f4f73";
const esq = { v: null, d: null, tool: "sel", sel: "", hist: [], fut: [], vz: 1, px: 0, py: 0, ptrs: new Map(), arrasto: null, pinch: null, aoFechar: null, n: 0 };

const esqR = (n) => Math.round(n * 10) / 10;
const esqFmt = (n) => (typeof levFmt === "function" ? levFmt(n) : String(esqR(n)).replace(".", ","));
const esqId = () => "p" + Math.random().toString(36).slice(2, 8);
const esqClone = (o) => JSON.parse(JSON.stringify(o));
const esqSv = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ------------------------------------------------------------------ modelo do dado
function esqPadrao(v, l, h, p) {                     // desenho inicial: o que a ficha já diz (tipo e quantas folhas)
  const config = typeof levEsqEConfig === "function" && levEsqEConfig(v);
  const tipo = v.tipo === "janela" || config || v.folhas === "correr" ? "correr" : v.tipo === "vao_livre" ? "fixo" : "abrir";
  const n = Math.max(1, Math.min(6, v.n_folhas || 1)), w = esqR(l / n);
  const paineis = Array.from({ length: n }, (_, i) => ({ id: esqId(), x: esqR(i * w), y: 0, largura: i === n - 1 ? esqR(l - i * w) : w, altura: h, tipo: v.folhas === "fixa" || v.folhas === "moldura" ? "fixo" : v.folhas === "maxim_ar" ? "maxim_ar" : tipo === "abrir" && v.folhas === "correr" ? "correr" : tipo, dobradica: i % 2 ? "direita" : "esquerda" }));
  return { versao: 1, largura: l, altura: h, peitoril: p || 0, formato: { tipo: "retangular", flecha: 0, altura_direita: 0 }, paineis, notas: [] };
}
function esqNormalizar(d) {                          // aceita desenho antigo/incompleto sem quebrar
  d.formato = d.formato || { tipo: "retangular" }; d.notas = d.notas || []; d.paineis = d.paineis || [];
  d.paineis.forEach((p) => { p.id = p.id || esqId(); if (!ESQ_TIPOS[p.tipo]) p.tipo = "fixo"; p.dobradica = p.dobradica || ""; });
  return d;
}
function esqContorno(d) {                            // caminho do vão (retangular, arco, trapézio) em cm
  const W = d.largura, H = d.altura, f = d.formato || {};
  if (f.tipo === "arco") {
    const F = Math.max(1, Math.min(f.flecha || W / 4, W / 2, H - ESQ_MIN)), r = (W * W / 4 + F * F) / (2 * F);
    return `M0,${F} A${r},${r} 0 0 1 ${W},${F} V${H} H0 Z`;
  }
  if (f.tipo === "trapezio") { const hd = Math.max(ESQ_MIN, Math.min(f.altura_direita || H / 2, H)); return `M0,0 L${W},${H - hd} V${H} H0 Z`; }
  return `M0,0 H${W} V${H} H0 Z`;
}
function esqArestas(d, eixo) {                       // linhas internas: v = verticais (x fixo), h = horizontais (y fixo); cada uma com o trecho que ocupa
  const W = d.largura, H = d.altura, out = [];
  d.paineis.forEach((p) => {
    if (eixo === "v") { const e = esqR(p.x + p.largura); if (e < W - 0.5) out.push({ e, a: p.y, b: p.y + p.altura }); }
    else { const e = esqR(p.y + p.altura); if (e < H - 0.5) out.push({ e, a: p.x, b: p.x + p.largura }); }
  });
  return out;
}
/** Todos os painéis ligados a uma linha de divisão (mesma coordenada, trechos que se encostam): arrastar a linha move todos juntos. */
function esqCadeia(d, eixo, e, a, b) {
  const ini = (p) => (eixo === "v" ? p.x : p.y), fim = (p) => (eixo === "v" ? p.x + p.largura : p.y + p.altura);
  const ta = (p) => (eixo === "v" ? p.y : p.x), tb = (p) => (eixo === "v" ? p.y + p.altura : p.x + p.largura);
  let ra = a, rb = b, mudou = true; const antes = new Set(), depois = new Set();
  while (mudou) {
    mudou = false;
    d.paineis.forEach((p) => {
      const noFim = Math.abs(fim(p) - e) < 0.6, noIni = Math.abs(ini(p) - e) < 0.6; if (!noFim && !noIni) return;
      if (tb(p) > ra + 0.6 && ta(p) < rb - 0.6) { const alvo = noFim ? antes : depois; if (!alvo.has(p.id)) { alvo.add(p.id); ra = Math.min(ra, ta(p)); rb = Math.max(rb, tb(p)); mudou = true; } }
    });
  }
  return { antes: d.paineis.filter((p) => antes.has(p.id)), depois: d.paineis.filter((p) => depois.has(p.id)) };
}
function esqLimites(d, eixo, cad) {                  // faixa permitida para a linha (cada painel mantém ao menos ESQ_MIN)
  const ini = (p) => (eixo === "v" ? p.x : p.y), tam = (p) => (eixo === "v" ? p.largura : p.altura);
  return [Math.max(...cad.antes.map((p) => ini(p) + ESQ_MIN)), Math.min(...cad.depois.map((p) => ini(p) + tam(p) - ESQ_MIN))];
}
function esqMoverLinha(d, eixo, cad, novo) {
  const [mn, mx] = esqLimites(d, eixo, cad); if (mn > mx) return false;
  const e = esqR(Math.max(mn, Math.min(mx, novo)));
  cad.antes.forEach((p) => { if (eixo === "v") p.largura = esqR(e - p.x); else p.altura = esqR(e - p.y); });
  cad.depois.forEach((p) => { if (eixo === "v") { const fim = p.x + p.largura; p.x = e; p.largura = esqR(fim - e); } else { const fim = p.y + p.altura; p.y = e; p.altura = esqR(fim - e); } });
  return e;
}
function esqDividir(d, id, eixo, pos) {              // pos em cm no sistema do vão
  const p = d.paineis.find((q) => q.id === id); if (!p) return false;
  const ini = eixo === "v" ? p.x : p.y, tam = eixo === "v" ? p.largura : p.altura;
  if (tam < ESQ_MIN * 2 + 0.01) return false;
  const c = esqR(Math.max(ini + ESQ_MIN, Math.min(ini + tam - ESQ_MIN, pos == null ? ini + tam / 2 : pos))), n = Object.assign({}, p, { id: esqId() });
  if (eixo === "v") { n.x = c; n.largura = esqR(ini + tam - c); p.largura = esqR(c - ini); } else { n.y = c; n.altura = esqR(ini + tam - c); p.altura = esqR(c - ini); }
  d.paineis.push(n); return n.id;
}
function esqJuntar(d, id) {                          // junta com o vizinho que ocupa exatamente o mesmo trecho
  const p = d.paineis.find((q) => q.id === id); if (!p) return false;
  const viz = d.paineis.find((q) => q !== p && ((Math.abs(q.y - p.y) < 0.6 && Math.abs(q.altura - p.altura) < 0.6 && (Math.abs(q.x - (p.x + p.largura)) < 0.6 || Math.abs(p.x - (q.x + q.largura)) < 0.6))
    || (Math.abs(q.x - p.x) < 0.6 && Math.abs(q.largura - p.largura) < 0.6 && (Math.abs(q.y - (p.y + p.altura)) < 0.6 || Math.abs(p.y - (q.y + q.altura)) < 0.6))));
  if (!viz) return false;
  const x = Math.min(p.x, viz.x), y = Math.min(p.y, viz.y);
  p.largura = esqR(Math.max(p.x + p.largura, viz.x + viz.largura) - x); p.altura = esqR(Math.max(p.y + p.altura, viz.y + viz.altura) - y); p.x = x; p.y = y;
  d.paineis = d.paineis.filter((q) => q !== viz); return true;
}
function esqRedimensionar(d, l, h) {                 // muda largura/altura do vão e escala os painéis na mesma proporção
  const rl = l / d.largura, rh = h / d.altura;
  d.paineis.forEach((p) => { p.x = esqR(p.x * rl); p.y = esqR(p.y * rh); p.largura = esqR(p.largura * rl); p.altura = esqR(p.altura * rh); });
  d.notas.forEach((n) => { n.x = esqR(n.x * rl); n.y = esqR(n.y * rh); });
  d.largura = l; d.altura = h;
}
function esqModelo(d, nome) {
  const l = d.largura, h = d.altura, mk = (x, y, w, a, tipo, dob) => ({ id: esqId(), x: esqR(x), y: esqR(y), largura: esqR(w), altura: esqR(a), tipo, dobradica: dob || "" });
  if (nome === "1") d.paineis = [mk(0, 0, l, h, d.paineis[0] ? d.paineis[0].tipo : "fixo", "esquerda")];
  else if (nome === "2" || nome === "3" || nome === "4") { const n = +nome; d.paineis = Array.from({ length: n }, (_, i) => mk(i * l / n, 0, l / n, h, d.paineis[0] && d.paineis[0].tipo !== "fixo" ? d.paineis[0].tipo : "correr", i % 2 ? "direita" : "esquerda")); }
  else if (nome === "bandeira") { const b = Math.min(h / 4, 50); d.paineis = [mk(0, 0, l, b, "fixo"), mk(0, b, l, h - b, "abrir", "esquerda")]; }
  else if (nome === "central") { d.paineis = [mk(0, 0, l / 4, h, "fixo"), mk(l / 4, 0, l / 2, h, "correr"), mk(l * 3 / 4, 0, l / 4, h, "fixo")]; }
  else if (nome === "maxim") { const b = Math.min(h / 3, 50); d.paineis = [mk(0, 0, l, b, "maxim_ar"), mk(0, b, l, h - b, "fixo")]; }
}

// ------------------------------------------------------------------ desenho em SVG (editor e miniaturas)
function esqSimbolo(p, det) {
  const { x, y, largura: w, altura: h } = p, c = `fill="none" stroke="${ESQ_LINHA}" stroke-width="1.2" vector-effect="non-scaling-stroke"`;
  const ln = (a, b, c2, d2) => `<line x1="${a}" y1="${b}" x2="${c2}" y2="${d2}" ${c}/>`;
  if (p.tipo === "abrir") return p.dobradica === "direita" ? `<polyline points="${x},${y} ${x + w},${y + h / 2} ${x},${y + h}" ${c} stroke-dasharray="4 3"/>` : `<polyline points="${x + w},${y} ${x},${y + h / 2} ${x + w},${y + h}" ${c} stroke-dasharray="4 3"/>`;
  if (p.tipo === "maxim_ar") return `<polyline points="${x},${y + h} ${x + w / 2},${y} ${x + w},${y + h}" ${c} stroke-dasharray="4 3"/>`;
  if (p.tipo === "basculante") return `<line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" ${c} stroke-dasharray="6 3"/><polyline points="${x + w * 0.35},${y + h * 0.32} ${x + w / 2},${y + h * 0.18} ${x + w * 0.65},${y + h * 0.32}" ${c}/><polyline points="${x + w * 0.35},${y + h * 0.68} ${x + w / 2},${y + h * 0.82} ${x + w * 0.65},${y + h * 0.68}" ${c}/>`;
  if (p.tipo === "correr") { const m = y + h / 2, a = x + w * 0.2, b = x + w * 0.8, s = Math.min(w, h) * 0.08; return ln(a, m, b, m) + `<polyline points="${b - s},${m - s} ${b},${m} ${b - s},${m + s}" ${c}/><polyline points="${a + s},${m - s} ${a},${m} ${a + s},${m + s}" ${c}/>`; }
  if (p.tipo === "veneziana") { const n = Math.max(3, Math.min(16, Math.round(h / 6))); let s = ""; for (let i = 1; i < n; i++) s += ln(x + w * 0.06, y + h * i / n, x + w * 0.94, y + h * i / n); return s; }
  if (p.tipo === "vidro") return ln(x + w * 0.2, y + h * 0.35, x + w * 0.4, y + h * 0.15) + ln(x + w * 0.3, y + h * 0.5, x + w * 0.6, y + h * 0.2);
  if (p.tipo === "cego") return `<rect x="${x + w * 0.08}" y="${y + h * 0.05}" width="${w * 0.84}" height="${h * 0.9}" ${c} stroke="#8A6D3B" stroke-opacity=".7"/>`;
  return det ? "" : "";
}
/** SVG do desenho. Opções: det (símbolos/etiquetas), cotas, sel (id do painel), arraste (linha em destaque), vb (viewBox [x,y,w,h]). */
function esqSvg(d, o) {
  o = o || {}; const W = d.largura, H = d.altura, uid = "esqc" + (++esq.n), m = Math.max(W, H) * 0.16, fs = Math.max(W, H) / (o.cotas ? 26 : 30);
  const vb = o.vb || [-m * 1.15, -m * 0.95, W + m * 2.3, H + m * 1.9], tx = (t, x, y, ex) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" fill="#141412" ${ex || ""}>${esqSv(t)}</text>`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" class="esq-svg" viewBox="${vb.join(" ")}" preserveAspectRatio="xMidYMid meet" style="font-family:system-ui,sans-serif"><defs><clipPath id="${uid}"><path d="${esqContorno(d)}"/></clipPath></defs>`;
  s += `<g clip-path="url(#${uid})">` + d.paineis.map((p) => `<rect x="${p.x}" y="${p.y}" width="${p.largura}" height="${p.altura}" fill="${p.id === o.sel ? "#F6D9CD" : ESQ_COR[p.tipo]}" stroke="${ESQ_LINHA}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` + (o.simbolos === false ? "" : esqSimbolo(p, o.det))).join("") + "</g>";
  s += `<path d="${esqContorno(d)}" fill="none" stroke="${ESQ_LINHA}" stroke-width="${o.cotas ? 3 : 2.4}" vector-effect="non-scaling-stroke"/>`;
  if (o.cotas) {
    d.paineis.forEach((p) => {
      const a = Math.min(p.largura, p.altura) > fs * 3.2 ? 1 : 0; if (!a && p.largura < fs * 4) return;
      s += tx(`${esqFmt(p.largura)} × ${esqFmt(p.altura)}`, p.x + p.largura / 2, p.y + p.altura / 2 + fs * 0.35, 'font-weight="600" paint-order="stroke" stroke="#fff" stroke-width="3" stroke-linejoin="round"');
      if (p.altura > fs * 5) { const nome = p.tipo === "abrir" ? "Abrir" : p.tipo === "cego" ? "Cego" : ESQ_TIPOS[p.tipo]; if (p.largura > nome.length * fs * 0.5) s += tx(nome, p.x + p.largura / 2, p.y + fs * 1.3, `fill="#5B5953" font-size="${fs * 0.78}"`); }
    });
    if (o.sel) { const p = d.paineis.find((q) => q.id === o.sel); if (p) s += `<rect clip-path="url(#${uid})" x="${p.x}" y="${p.y}" width="${p.largura}" height="${p.altura}" fill="none" stroke="#E2572B" stroke-width="3" vector-effect="non-scaling-stroke"/>`; }
    // cotas externas: total em cima e à esquerda; trechos embaixo e à direita
    const lin = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#6F6D68" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    const yt = -m * 0.45, xl = -m * 0.45;
    s += lin(0, yt, W, yt) + lin(0, yt - m * 0.1, 0, yt + m * 0.1) + lin(W, yt - m * 0.1, W, yt + m * 0.1) + tx(esqFmt(W), W / 2, yt - fs * 0.4, 'font-weight="700"');
    s += lin(xl, 0, xl, H) + lin(xl - m * 0.1, 0, xl + m * 0.1, 0) + lin(xl - m * 0.1, H, xl + m * 0.1, H) + tx(esqFmt(H), xl - fs * 0.4, H / 2, `font-weight="700" transform="rotate(-90 ${xl - fs * 0.4} ${H / 2})"`);
    const xs = [...new Set([0, W, ...esqArestas(d, "v").map((a) => a.e)])].sort((a, b) => a - b), ys = [...new Set([0, H, ...esqArestas(d, "h").map((a) => a.e)])].sort((a, b) => a - b), yb = H + m * 0.4, xr = W + m * 0.4;
    if (xs.length > 2) for (let i = 0; i < xs.length - 1; i++) s += lin(xs[i], yb, xs[i + 1], yb) + lin(xs[i], yb - m * 0.08, xs[i], yb + m * 0.08) + lin(xs[i + 1], yb - m * 0.08, xs[i + 1], yb + m * 0.08) + tx(esqFmt(xs[i + 1] - xs[i]), (xs[i] + xs[i + 1]) / 2, yb + fs * 1.1, `font-size="${fs * 0.85}"`);
    if (ys.length > 2) for (let i = 0; i < ys.length - 1; i++) s += lin(xr, ys[i], xr, ys[i + 1]) + lin(xr - m * 0.08, ys[i], xr + m * 0.08, ys[i], 1) + lin(xr - m * 0.08, ys[i + 1], xr + m * 0.08, ys[i + 1]) + tx(esqFmt(ys[i + 1] - ys[i]), xr + fs * 0.9, (ys[i] + ys[i + 1]) / 2, `font-size="${fs * 0.85}" transform="rotate(-90 ${xr + fs * 0.9} ${(ys[i] + ys[i + 1]) / 2})"`);
    const yp = H + m * (xs.length > 2 ? 0.95 : 0.7);
    s += `<line x1="${-m * 0.3}" y1="${yp - fs * 1.1}" x2="${W + m * 0.3}" y2="${yp - fs * 1.1}" stroke="#8A8780" stroke-dasharray="5 3" stroke-width="1" vector-effect="non-scaling-stroke"/>` + tx(`Peitoril: ${esqFmt(d.peitoril || 0)} (do piso até a base)`, W / 2, yp, `fill="#5B5953" font-size="${fs * 0.9}"`);
    (d.notas || []).forEach((n) => { s += `<g data-nota="${n.id}"><circle cx="${n.x}" cy="${n.y}" r="${fs * 0.5}" fill="#E2572B"/><text x="${n.x + fs * 0.8}" y="${n.y + fs * 0.35}" font-size="${fs * 0.9}" fill="#B24F39" font-weight="600" paint-order="stroke" stroke="#fff" stroke-width="3">${esqSv(n.texto)}</text></g>`; });
    if (o.arraste) {
      const a = o.arraste; s += a.eixo === "v" ? `<line x1="${a.e}" y1="${a.a}" x2="${a.e}" y2="${a.b}" stroke="#E2572B" stroke-width="3.5" vector-effect="non-scaling-stroke"/>` : `<line x1="${a.a}" y1="${a.e}" x2="${a.b}" y2="${a.e}" stroke="#E2572B" stroke-width="3.5" vector-effect="non-scaling-stroke"/>`;
    } else if (esq.tool === "sel") { esqArestas(d, "v").forEach((a) => { s += `<line x1="${a.e}" y1="${a.a}" x2="${a.e}" y2="${a.b}" stroke="#E2572B" stroke-opacity=".28" stroke-width="5" vector-effect="non-scaling-stroke"/>`; }); esqArestas(d, "h").forEach((a) => { s += `<line x1="${a.a}" y1="${a.e}" x2="${a.b}" y2="${a.e}" stroke="#E2572B" stroke-opacity=".28" stroke-width="5" vector-effect="non-scaling-stroke"/>`; }); }
  }
  return s + "</svg>";
}
/** Miniatura para a ficha e para listas: HTML pronto (vazio se o vão não tem desenho). */
function esqMiniatura(v, larg) {
  if (!v || !v.desenho || !(v.desenho.paineis || []).length) return "";
  const d = esqNormalizar(esqClone(v.desenho)); if (!(d.largura > 0 && d.altura > 0)) return "";
  const k = (larg || 110) / d.largura, h = Math.max(24, Math.min(larg || 110, d.altura * k));
  return `<div class="esq-mini" style="width:${larg || 110}px;height:${esqR(h)}px" title="Esquadria desenhada">${esqSvg(d, { vb: [-d.largura * 0.02, -d.altura * 0.02, d.largura * 1.04, d.altura * 1.04] })}</div>`;
}
const esqResumo = (v) => (v && v.desenho ? `${v.desenho.paineis.length} painel(is): ` + [...new Set(v.desenho.paineis.map((p) => ESQ_TIPOS[p.tipo] || p.tipo))].join(", ") : "");

// ------------------------------------------------------------------ editor
const ESQ_CSS = `
#esq{position:fixed;inset:0;z-index:60;background:#EFEEEA;display:flex;flex-direction:column;overscroll-behavior:none;touch-action:none;color:#141412;--texto:#141412;--texto2:#6F6D68;--borda:#B9B4A8;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
#esq .esq-barra,#esq .esq-ferr{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 10px;background:#fff;border-bottom:1px solid #d8d4ca}#esq .esq-ferr{background:#F7F6F2}
#esq .esq-nome{flex:1;font-size:13px;font-weight:600;text-align:center}
#esq .esq-area{flex:1;min-height:0;position:relative;touch-action:none;background:#fff;margin:6px 10px;border-radius:12px;border:1px solid #d8d4ca}
#esq .esq-area svg{position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
#esq .esq-baixo{background:#fff;border-top:1px solid #d8d4ca;padding:8px 12px calc(8px + env(safe-area-inset-bottom));font-size:13px}
#esq .esq-chips{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0}
#esq .esq-chip{padding:7px 11px;border:1px solid #B9B4A8;border-radius:999px;background:#fff;font-size:13px;color:#141412}#esq .esq-chip.on{background:#B24F39;border-color:#B24F39;color:#fff}
.esq-mini{display:inline-block;background:#fff;border:1px solid #d8d4ca;border-radius:6px;overflow:hidden;vertical-align:middle}.esq-mini svg{width:100%;height:100%;display:block}
.esq-ficha{display:flex;gap:10px;align-items:center;margin-top:10px;padding:8px;border:1px dashed #B9B4A8;border-radius:10px}.esq-ficha .mini{font-size:12px;color:var(--texto2);flex:1}`;

function esqAbrir(a, v, medidas, aoFechar) {
  if (!document.getElementById("esq-css")) { const st = document.createElement("style"); st.id = "esq-css"; st.textContent = ESQ_CSS; document.head.appendChild(st); }
  const l = (medidas && medidas.l) || v.largura || 100, h = (medidas && medidas.h) || v.altura || 100, p = v.tipo === "porta" ? 0 : medidas && medidas.p != null ? medidas.p : v.peitoril || 0;
  esq.v = v; esq.aoFechar = aoFechar || null; esq.tool = "sel"; esq.sel = ""; esq.hist = []; esq.fut = []; esq.vz = 1; esq.px = 0; esq.py = 0; esq.ptrs.clear(); esq.arrasto = null; esq.pinch = null; esq.titulo = `${(typeof LEV_VAOS !== "undefined" && LEV_VAOS[v.tipo]) || "Abertura"} · parede ${v.parede + 1}`;
  esq.d = v.desenho && v.desenho.paineis && v.desenho.paineis.length ? esqNormalizar(esqClone(v.desenho)) : esqPadrao(v, l, h, p);
  if (v.desenho && (esq.d.largura !== l || esq.d.altura !== h) && l > 0 && h > 0) esqRedimensionar(esq.d, l, h);       // a ficha manda nas medidas do vão
  esq.d.peitoril = p; esq.d.largura = l; esq.d.altura = h;
  let el = document.getElementById("esq"); if (!el) { el = document.createElement("div"); el.id = "esq"; document.body.appendChild(el); }
  el.innerHTML = `<div class="esq-barra"><button class="btn peq" data-esq="salvar">Salvar</button><button class="btn o peq" data-esq="cancelar">Cancelar</button><button class="btn o peq" data-esq="desfaz" aria-label="Desfazer">↶</button><button class="btn o peq" data-esq="refaz" aria-label="Refazer">↷</button><span class="esq-nome">Desenhar esquadria · ${esqSv(esq.titulo)}</span><button class="btn o peq" data-esq="enquadrar">Enquadrar</button></div>
    <div class="esq-ferr" id="esq-ferr"></div><div class="esq-area" id="esq-area"></div><div class="esq-baixo" id="esq-baixo"></div>`;
  const area = document.getElementById("esq-area");
  area.addEventListener("pointerdown", esqDown); area.addEventListener("pointermove", esqMove); area.addEventListener("pointerup", esqUp); area.addEventListener("pointercancel", esqUp);
  area.addEventListener("wheel", (e) => { e.preventDefault(); esq.vz = Math.max(0.5, Math.min(8, esq.vz * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); esqPintar(); }, { passive: false });
  el.addEventListener("click", esqClique);
  esqTudo();
}
const esqFechar = () => { const el = document.getElementById("esq"); if (el) el.remove(); const f = esq.aoFechar; esq.aoFechar = null; if (f) f(); };
function esqSnap() { return JSON.stringify(esq.d); }
function esqMudou(antes) { esq.hist.push(antes); if (esq.hist.length > 60) esq.hist.shift(); esq.fut = []; esqTudo(); }
function esqTudo() { esqFerramentas(); esqPintar(); esqBaixo(); }
function esqVb() {
  const d = esq.d, m = Math.max(d.largura, d.altura) * 0.16, b = [-m * 1.15, -m * 0.95, d.largura + m * 2.3, d.altura + m * 2.2], cx = b[0] + b[2] / 2 + esq.px, cy = b[1] + b[3] / 2 + esq.py;
  return [cx - b[2] / 2 / esq.vz, cy - b[3] / 2 / esq.vz, b[2] / esq.vz, b[3] / esq.vz];
}
function esqPintar() {
  const area = document.getElementById("esq-area"); if (!area) return;
  const a = esq.arrasto && esq.arrasto.mov ? esq.arrasto : null;
  area.innerHTML = esqSvg(esq.d, { det: true, cotas: true, sel: esq.sel, vb: esqVb(), arraste: a ? { eixo: a.eixo, e: a.e, a: a.ta, b: a.tb } : null });
}
function esqFerramentas() {
  const f = document.getElementById("esq-ferr"); if (!f) return;
  const b = (t, rot) => `<button class="btn ${esq.tool === t ? "" : "o"} peq" data-esq="ferr" data-t="${t}">${rot}</button>`;
  f.innerHTML = b("sel", "Selecionar / mover linha") + b("dv", "Dividir ┃ (vertical)") + b("dh", "Dividir ━ (horizontal)") + b("nota", "Nota de medida")
    + `<button class="btn o peq" data-esq="medidas">${esq.v && esq.v.tipo === "porta" ? "Medidas" : "Medidas e peitoril"}</button>` + '<button class="btn o peq" data-esq="formato">Formato</button><button class="btn o peq" data-esq="modelos">Modelos</button>';
  const dsf = document.querySelector('#esq [data-esq="desfaz"]'), rf = document.querySelector('#esq [data-esq="refaz"]'); if (dsf) dsf.disabled = !esq.hist.length; if (rf) rf.disabled = !esq.fut.length;
}
function esqBaixo() {
  const el = document.getElementById("esq-baixo"); if (!el) return;
  const p = esq.d.paineis.find((q) => q.id === esq.sel);
  const dica = { sel: "Toque num painel para dar o tipo. Arraste uma linha de divisão (laranja clara) para mudar a medida; toque nela para digitar na roda. Dois dedos movem e ampliam.", dv: "Toque no painel no ponto onde passa a divisão vertical.", dh: "Toque no painel no ponto onde passa a divisão horizontal.", nota: "Toque no desenho para anotar uma medida ou observação; toque numa nota para editar." }[esq.tool];
  if (!p || esq.tool !== "sel") { el.innerHTML = `<div style="color:#5B5953">${dica}</div>`; return; }
  el.innerHTML = `<b>Painel ${esqFmt(p.largura)} × ${esqFmt(p.altura)} cm</b><div class="esq-chips">${Object.entries(ESQ_TIPOS).map(([k, n]) => `<button type="button" class="esq-chip ${p.tipo === k ? "on" : ""}" data-esq="tipo" data-t="${k}">${n}</button>`).join("")}</div>`
    + (p.tipo === "abrir" ? `<div class="esq-chips"><span style="align-self:center">Dobradiça:</span>${[["esquerda", "à esquerda"], ["direita", "à direita"]].map(([k, n]) => `<button type="button" class="esq-chip ${p.dobradica === k ? "on" : ""}" data-esq="dob" data-t="${k}">${n}</button>`).join("")}</div>` : "")
    + '<div class="esq-chips"><button type="button" class="esq-chip" data-esq="dividirmeio-v">Dividir ao meio ┃</button><button type="button" class="esq-chip" data-esq="dividirmeio-h">Dividir ao meio ━</button><button type="button" class="esq-chip" data-esq="juntar">Juntar com vizinho</button></div>';
}
function esqClique(e) {
  const b = e.target.closest("[data-esq]"); if (!b) return; const acao = b.dataset.esq, t = b.dataset.t;
  if (acao === "cancelar") { if (esq.hist.length && !confirm("Descartar o que foi desenhado?")) return; esqFechar(); return; }
  if (acao === "salvar") return esqSalvar();
  if (acao === "desfaz" && esq.hist.length) { esq.fut.push(esqSnap()); esq.d = JSON.parse(esq.hist.pop()); esq.sel = ""; return esqTudo(); }
  if (acao === "refaz" && esq.fut.length) { esq.hist.push(esqSnap()); esq.d = JSON.parse(esq.fut.pop()); esq.sel = ""; return esqTudo(); }
  if (acao === "enquadrar") { esq.vz = 1; esq.px = 0; esq.py = 0; return esqPintar(); }
  if (acao === "ferr") { esq.tool = t; return esqTudo(); }
  const p = esq.d.paineis.find((q) => q.id === esq.sel), antes = esqSnap();
  if (acao === "tipo" && p) { p.tipo = t; if (t === "abrir" && !p.dobradica) p.dobradica = "esquerda"; return esqMudou(antes); }
  if (acao === "dob" && p) { p.dobradica = t; return esqMudou(antes); }
  if ((acao === "dividirmeio-v" || acao === "dividirmeio-h") && p) { const nid = esqDividir(esq.d, p.id, acao.endsWith("v") ? "v" : "h"); if (nid) { esq.sel = nid; esqMudou(antes); } else avisar("Painel pequeno demais para dividir."); return; }
  if (acao === "juntar" && p) { if (esqJuntar(esq.d, p.id)) { esq.sel = p.id; esqMudou(antes); } else avisar("Só junta com um painel vizinho do mesmo tamanho."); return; }
  if (acao === "medidas") return esqFormMedidas();
  if (acao === "formato") return esqFormFormato();
  if (acao === "modelos") return esqFormModelos();
}
function esqFormMedidas() {
  const d = esq.d;
  levForm("Medidas da abertura", [
    { k: "l", rot: "Largura (cm)", v: d.largura, roda: { min: 10, max: 600, passo: 1, passos: [1, 5, 10], padrao: 100 } }, { k: "h", rot: "Altura (cm)", v: d.altura, roda: { min: 10, max: 320, passo: 1, passos: [1, 5, 10], padrao: 100 } },
    ...(esq.v && esq.v.tipo === "porta" ? [] : [{ k: "p", rot: "Peitoril: do piso até a base (cm)", v: d.peitoril, roda: { min: 0, max: 250, passo: 1, passos: [1, 5], padrao: 0 } }]),
  ], "Aplicar", (r) => {
    const antes = esqSnap(); if (r.l && r.h && (r.l !== d.largura || r.h !== d.altura)) esqRedimensionar(d, r.l, r.h); d.peitoril = esq.v && esq.v.tipo === "porta" ? 0 : r.p == null ? 0 : r.p; esqMudou(antes);
  });
}
function esqFormFormato() {
  const f = esq.d.formato, d = esq.d;
  abrirFolha("Formato da abertura", `<div class="esq-chips" style="display:flex;gap:6px;flex-wrap:wrap">${[["retangular", "Retangular"], ["arco", "Arco no topo"], ["trapezio", "Trapézio (um lado mais baixo)"]].map(([k, n]) => `<button type="button" class="btn ${f.tipo === k ? "" : "o"} peq" data-esqf="${k}">${n}</button>`).join("")}</div><div class="mini" style="margin-top:8px">O arco e o trapézio recortam os painéis; a altura total do vão continua a da ficha.</div>`, "Fechar", () => true);
  document.getElementById("folha").addEventListener("click", (e) => {
    const b = e.target.closest("[data-esqf]"); if (!b) return; const k = b.dataset.esqf, antes = esqSnap(); fecharFolha();
    const aplicar = (r) => { d.formato = { tipo: k, flecha: k === "arco" ? esqR(r.f || d.largura / 4) : 0, altura_direita: k === "trapezio" ? esqR(r.f || d.altura / 2) : 0 }; esqMudou(antes); };
    if (k === "retangular") return aplicar({});
    levForm(k === "arco" ? "Arco: altura da curva (cm)" : "Trapézio: altura do lado direito (cm)", [{ k: "f", rot: k === "arco" ? "Flecha do arco (cm)" : "Altura do lado direito (cm)", v: k === "arco" ? (f.flecha || d.largura / 4) : (f.altura_direita || d.altura / 2), roda: { min: 5, max: k === "arco" ? Math.max(6, Math.min(d.largura / 2, d.altura - ESQ_MIN)) : d.altura, passo: 1, passos: [1, 5], padrao: k === "arco" ? d.largura / 4 : d.altura / 2 } }], "Aplicar", aplicar);
  });
}
function esqFormModelos() {
  const nomes = [["1", "1 folha"], ["2", "2 folhas"], ["3", "3 folhas"], ["4", "4 folhas"], ["bandeira", "Bandeira fixa em cima"], ["central", "Fixo - correr - fixo"], ["maxim", "Maxim-ar em cima + fixo"]];
  abrirFolha("Modelos de divisão", `<div style="display:flex;gap:6px;flex-wrap:wrap">${nomes.map(([k, n]) => `<button type="button" class="btn o peq" data-esqm="${k}">${n}</button>`).join("")}</div><div class="mini" style="margin-top:8px">Substitui as divisões atuais (dá para desfazer).</div>`, "Fechar", () => true);
  document.getElementById("folha").addEventListener("click", (e) => { const b = e.target.closest("[data-esqm]"); if (!b) return; const antes = esqSnap(); esqModelo(esq.d, b.dataset.esqm); fecharFolha(); esqMudou(antes); });
}
function esqSalvar() {
  const d = esq.d, v = esq.v;
  
  Object.assign(v, { largura: d.largura, altura: d.altura, peitoril: d.peitoril, confirmado: v.confirmado });
  v.desenho = Object.assign(esqClone(d), { versao: 1 });
  if (typeof levTocar === "function") levTocar();
  esqFechar();
}

// ------------------------------------------------------------------ toque, Apple Pencil e mouse
function esqPonto(e) {                                // coordenadas do toque em cm (sistema do vão)
  const svg = document.querySelector("#esq-area svg"); if (!svg) return null;
  const m = svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const r = pt.matrixTransform(m.inverse());
  return { x: r.x, y: r.y, cmPx: 1 / m.a };
}
function esqLinhaEm(pt) {                             // linha de divisão sob o toque (folga de 16 px)
  const tol = 16 * pt.cmPx, d = esq.d; let melhor = null, d0 = tol;
  [["v", esqArestas(d, "v")], ["h", esqArestas(d, "h")]].forEach(([eixo, lst]) => lst.forEach((a) => {
    const along = eixo === "v" ? pt.y : pt.x, across = eixo === "v" ? pt.x : pt.y;
    if (along < a.a - tol * 0.5 || along > a.b + tol * 0.5) return;
    const dist = Math.abs(across - a.e); if (dist < d0) { d0 = dist; melhor = { eixo, e: a.e, a: a.a, b: a.b }; }
  }));
  return melhor;
}
function esqDown(e) {
  e.preventDefault(); const area = document.getElementById("esq-area"); try { area.setPointerCapture(e.pointerId); } catch (x) { /* sem captura: segue */ }
  esq.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: Date.now() });
  if (esq.ptrs.size === 2) { const [a, b] = [...esq.ptrs.values()]; esq.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, vz: esq.vz, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, px: esq.px, py: esq.py }; esq.arrasto = null; return; }
  if (esq.ptrs.size > 1) return;
  const pt = esqPonto(e); if (!pt) return;
  esq.arrasto = { x0: e.clientX, y0: e.clientY, mov: false, pt };
  if (esq.tool === "sel") {
    const li = esqLinhaEm(pt);
    if (li) { const cad = esqCadeia(esq.d, li.eixo, li.e, li.a, li.b); if (cad.antes.length && cad.depois.length) Object.assign(esq.arrasto, li, { cad, ta: li.a, tb: li.b, antes: esqSnap(), tipo: "linha" }); }
  }
}
function esqMove(e) {
  const p = esq.ptrs.get(e.pointerId); if (!p) return; const px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY;
  if (esq.ptrs.size === 2 && esq.pinch) {
    const [a, b] = [...esq.ptrs.values()], dist = Math.hypot(a.x - b.x, a.y - b.y) || 1, pc = esq.pinch, svg = document.querySelector("#esq-area svg"), m = svg && svg.getScreenCTM();
    esq.vz = Math.max(0.5, Math.min(8, pc.vz * dist / pc.d)); if (m) { esq.px = pc.px - ((a.x + b.x) / 2 - pc.mx) / m.a; esq.py = pc.py - ((a.y + b.y) / 2 - pc.my) / m.d; }
    return esqPintar();
  }
  const ar = esq.arrasto; if (!ar || esq.ptrs.size > 1) return; void px; void py;
  if (!ar.mov && Math.hypot(e.clientX - ar.x0, e.clientY - ar.y0) < 6) return;
  const pt = esqPonto(e); if (!pt) return;
  if (ar.tipo === "linha") {
    ar.mov = true; const novo = Math.round(ar.eixo === "v" ? pt.x : pt.y), r = esqMoverLinha(esq.d, ar.eixo, ar.cad, novo); if (r !== false) ar.e = r; esqPintar(); esqBaixoArrasto(ar);
  } else if (esq.tool === "sel") { ar.mov = true; ar.pan = true; const svg = document.querySelector("#esq-area svg"), m = svg && svg.getScreenCTM(); if (m) { esq.px -= (e.clientX - (ar.ux || ar.x0)) / m.a; esq.py -= (e.clientY - (ar.uy || ar.y0)) / m.d; } ar.ux = e.clientX; ar.uy = e.clientY; esqPintar(); }
}
function esqBaixoArrasto(ar) {                        // cotas ao vivo durante o arrasto: tamanho dos dois lados da linha
  const el = document.getElementById("esq-baixo"); if (!el) return;
  const ini = (p) => (ar.eixo === "v" ? p.x : p.y), tam = (p) => (ar.eixo === "v" ? p.largura : p.altura);
  el.innerHTML = `<b style="color:#B24F39;font-size:16px">Linha em ${esqFmt(ar.e)} cm · de um lado ${esqFmt(Math.min(...ar.cad.antes.map(tam)))} · do outro ${esqFmt(Math.min(...ar.cad.depois.map(tam)))}</b>`; void ini;
}
function esqUp(e) {
  const eraDois = esq.ptrs.size >= 2; esq.ptrs.delete(e.pointerId); if (esq.ptrs.size < 2) esq.pinch = null;
  const ar = esq.arrasto; if (eraDois || !ar) { if (!esq.ptrs.size) esq.arrasto = null; return; }
  esq.arrasto = null; if (e.type === "pointercancel") { if (ar.tipo === "linha" && ar.mov) { esq.d = JSON.parse(ar.antes); } return esqTudo(); }
  if (ar.tipo === "linha") {
    if (ar.mov) { const depois = esqSnap(); if (depois !== ar.antes) { esq.hist.push(ar.antes); esq.fut = []; } return esqTudo(); }
    return esqFormLinha(ar);                          // toque simples na linha: valor exato na roda
  }
  if (ar.mov) return esqTudo();
  const pt = ar.pt, d = esq.d;
  if (esq.tool === "nota") {
    const n = (d.notas || []).find((q) => Math.hypot(q.x - pt.x, q.y - pt.y) < 20 * pt.cmPx);
    return esqFormNota(n || { id: esqId(), x: esqR(pt.x), y: esqR(pt.y), texto: "" }, !!n);
  }
  const p = d.paineis.find((q) => pt.x >= q.x && pt.x <= q.x + q.largura && pt.y >= q.y && pt.y <= q.y + q.altura);
  if (esq.tool === "dv" || esq.tool === "dh") {
    if (!p) return; const antes = esqSnap();
    const nid = esqDividir(d, p.id, esq.tool === "dv" ? "v" : "h", Math.round(esq.tool === "dv" ? pt.x : pt.y));
    if (nid) { esq.sel = nid; esqMudou(antes); } else avisar("Painel pequeno demais para dividir.");
    return;
  }
  esq.sel = p ? p.id : ""; esqTudo();
}
function esqFormLinha(li) {
  const [mn, mx] = esqLimites(esq.d, li.eixo, li.cad), cad = li.cad;
  levForm(li.eixo === "v" ? "Linha vertical: distância da borda esquerda (cm)" : "Linha horizontal: distância do topo (cm)", [{ k: "e", rot: li.eixo === "v" ? "Distância da borda esquerda (cm)" : "Distância do topo (cm)", v: li.e, roda: { min: Math.ceil(mn), max: Math.max(Math.ceil(mn), Math.floor(mx)), passo: 1, passos: [1, 5, 10], padrao: li.e } },
    { html: '<button type="button" class="btn o peq" id="esq-ap-linha" style="margin-top:10px;width:100%">Apagar esta divisão (juntar os painéis)</button>' }], "Aplicar", (r) => {
    const antes = esqSnap(); if (r.e != null && esqMoverLinha(esq.d, li.eixo, cad, r.e) !== false) esqMudou(antes);
  });
  const ap = document.getElementById("esq-ap-linha");
  if (ap) ap.addEventListener("click", () => {
    const antes = esqSnap(); let ok = false;                                  // junta os pares de painéis que se encostam nessa linha
    cad.antes.forEach((pa) => { const pd = cad.depois.find((q) => (li.eixo === "v" ? Math.abs(q.y - pa.y) < 0.6 && Math.abs(q.altura - pa.altura) < 0.6 : Math.abs(q.x - pa.x) < 0.6 && Math.abs(q.largura - pa.largura) < 0.6)); if (pd && esqJuntar(esq.d, pa.id)) ok = true; });
    fecharFolha(); if (ok) { esq.sel = ""; esqMudou(antes); } else avisar("Essa divisão só se apaga quando os dois lados têm o mesmo tamanho.");
  });
}
function esqFormNota(n, existe) {
  levForm(existe ? "Nota de medida" : "Nova nota", [{ k: "t", rot: "Texto (ex.: Vidro 8 mm, trinco a 110 cm)", v: n.texto }, ...(existe ? [{ html: levBotaoExcluir("Excluir esta nota") }] : [])], "Salvar", (r) => {
    const antes = esqSnap(), t = (r.t || "").slice(0, 60); if (!t) return;
    if (!existe) esq.d.notas.push(Object.assign(n, { texto: t })); else { const q = esq.d.notas.find((k) => k.id === n.id); if (q) q.texto = t; }
    esqMudou(antes);
  });
  if (existe) { const b = document.getElementById("lf-excluir"); if (b) b.addEventListener("click", () => { if (!confirm("Excluir esta nota?")) return; const antes = esqSnap(); esq.d.notas = esq.d.notas.filter((k) => k.id !== n.id); fecharFolha(); esqMudou(antes); }); }
}

// ------------------------------------------------------------------ ficha do vão: bloco "Desenhar esquadria" (HTML) e ligação dos botões
function esqBlocoFicha(v) {
  const mini = esqMiniatura(v, 110);
  return `<div class="esq-ficha">${mini}<div class="mini">${mini ? esqSv(esqResumo(v)) : `Esquadria personalizada: divida em folhas, escolha o tipo de cada painel${v.tipo === "porta" ? "" : ", peitoril"} e formato.`}</div><button type="button" class="btn o peq" id="esq-abrir">${mini ? "Editar esquadria" : "Desenhar esquadria"}</button></div>`;
}
function esqLigarFicha(a, v) {
  const b = document.getElementById("esq-abrir"); if (!b) return;
  b.addEventListener("click", () => {
    const n = (k) => { const el = document.getElementById("lf-" + k); return el && typeof levNum === "function" ? levNum(el.value) : null; };
    const med = { l: n("l") || v.largura, h: n("h") || v.altura, p: (document.getElementById("lf-p") && String(document.getElementById("lf-p").value).trim() !== "") ? (n("p") ?? 0) : v.peitoril };
    fecharFolha(); esqAbrir(a, v, med, () => { if (typeof levVaoEditar === "function") levVaoEditar(a, v.id); });
  });
}
