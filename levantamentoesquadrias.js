// Símbolos de esquadria do Util2000 na planta do levantamento (05/12/2026). Espelho de app/core/nucleo_arq/levantamentoesquadrias.py: mude os dois juntos.
// O catálogo (esquadrias.js, gerado por tools/extrair_esquadrias_util2000.py) guarda cada símbolo em cm no quadro da abertura (u a partir do centro do vão, v a partir da face da parede).
const levEsqChave = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
function levEsqNome(v) {                                                 // nome do símbolo do catálogo; null = sem símbolo (vão livre) ou porta de abrir de 1 folha (desenho paramétrico de sempre)
  const n = Math.max(1, Math.round(v.n_folhas || 1)), duas = n >= 2, f = v.folhas;
  if (v.tipo === "janela") {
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
function levEsqModelo(nome, largura) {
  const op = (typeof LEV_ESQ_CATALOGO !== "undefined" && LEV_ESQ_CATALOGO[levEsqChave(nome)]) || [];
  let m = null; op.forEach((x) => { if (!m || Math.abs(x.largura - largura) < Math.abs(m.largura - largura)) m = x; });
  return m;
}
const levEsqUsa = (v, largura) => { const n = levEsqNome(v); return !!(n && largura > 1 && levEsqModelo(n, largura)); };
// { linhas: [[s1, t1, s2, t2]], arcos: [{ c: [s, t], de: [s, t], ate: [s, t], r }] } em cm: s ao longo da parede a partir do INÍCIO do vão, t a partir da face da parede (0 a espessura); null = sem símbolo
function levEsqSimbolo(v, largura, espessura) {
  const nome = levEsqNome(v), m = nome && largura > 1 ? levEsqModelo(nome, largura) : null; if (!m) return null;
  const k = largura / m.largura, kv = espessura / m.esp, espelho = v.dobradica === "fim", fora = !!m.abre && v.abertura === "fora", c0 = largura / 2;
  const mapa = (u, w) => { if (espelho) u = -u; if (fora) w = espessura - w; return [c0 + u, w]; };
  const linhas = m.segs.map(([u1, v1, u2, v2, cl]) => {
    if (cl === "j") { const aj = (u) => (Math.abs(u) > 1e-6 ? u + (largura - m.largura) / 2 * (u > 0 ? 1 : -1) : u); u1 = aj(u1); u2 = aj(u2); v1 *= kv; v2 *= kv; }
    else if (cl === "p") { u1 *= k; u2 *= k; v1 *= kv; v2 *= kv; }
    else { u1 *= k; u2 *= k; v1 *= k; v2 *= k; }
    return [...mapa(u1, v1), ...mapa(u2, v2)];
  });
  const arcos = (m.arcos || []).map(([cu, cv, au, av, bu, bv, r]) => ({ c: mapa(cu * k, cv * k), de: mapa(au * k, av * k), ate: mapa(bu * k, bv * k), r: r * k }));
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
