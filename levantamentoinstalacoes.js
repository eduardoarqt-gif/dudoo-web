// Instalações hidráulicas no levantamento (15/12/2026, Eduardo: "ponto de cuba, chuveiro, vaso, ducha higiênica, registro, com as medidas da parede até o ponto e a altura").
// NÃO é um dado novo: o ponto mora em `paredes[i].pontos` (o mesmo da vista da parede: sigla, x = do canto de início, altura do piso, obs), por isso a vista da parede, o "Falta medir", o DXF
// (camada ES-ARQ-INSTALACOES), o quadro e o 3D/projeto (`levantamentopontos`) já o enxergam. Aqui: as siglas novas (CB, CH, VS, DH, TN, RL, TQ), `afast` (vaso e ralo: afastamento da parede ao
// centro) e a ferramenta "Instalações" da planta: tocar na parede cria o ponto (sem medida = pendente, vermelho) e abre a ficha. Espelho: `levantamentoobra.py` / `levantamentoparedecorte.py`.
const LEV_INST_TIPOS = { CB: "Cuba", CH: "Chuveiro", VS: "Vaso", DH: "Ducha", RG: "Registro", TN: "Torneira", RL: "Ralo", TQ: "Tanque", EG: "Esgoto", GS: "Gás" };
const LEV_INST_PISO = ["VS", "RL"];                                          // pontos de piso: levam também o afastamento da parede
const LEV_INST_ALTURA = { CB: 60, CH: 220, VS: 20, DH: 45, TN: 110, RL: 0, TQ: 110, RG: 110, EG: 55, GS: 60 };       // altura de partida (cm), a roda só sugere; nada vira medida sem confirmar
const LEV_INST_COR = { CB: "#1AA6C8", CH: "#1AA6C8", DH: "#1AA6C8", TN: "#1AA6C8", TQ: "#1AA6C8", RG: "#1AA6C8", VS: "#222222", RL: "#222222", EG: "#222222", GS: "#D9902B" };
const levInstAltura = (sigla) => (LEV_INST_ALTURA[sigla] != null ? LEV_INST_ALTURA[sigla] : 30);
const levInstDoAmbiente = (a) => a.paredes.flatMap((p, i) => (p.pontos || []).filter((t) => LEV_INST_TIPOS[t.sigla]).map((t) => ({ i, t })));
function levInstPos(a, i, t) {                                                // onde o ponto cai na planta (cm do desenho): sobre a parede, na distância medida (ou no toque)
  const s = levDesParedeSeg(i); if (!s) return null;
  const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], c = Math.hypot(dx, dy) || 1, x = Math.max(0, Math.min(c, t.x != null ? t.x : t.gx != null ? t.gx : c / 2));
  const q = [s[0][0] + dx / c * x, s[0][1] + dy / c * x], af = t.afast != null ? t.afast : t.ga;
  if (!LEV_INST_PISO.includes(t.sigla) || af == null) return q;                  // ponto de piso (ralo, vaso): fica NO PISO, afastado da parede para dentro do ambiente
  const n = levInstNormal(a, i, s); return [q[0] + n[0] * af, q[1] + n[1] * af];
}
function levInstNormal(a, i, s) {                                             // normal da parede apontando para dentro do ambiente
  const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], c = Math.hypot(dx, dy) || 1, pts = a.paredes.map((_, k) => levDesParedeSeg(k)).filter(Boolean);
  const cx = pts.reduce((t, g) => t + g[0][0] + g[1][0], 0) / (pts.length * 2), cy = pts.reduce((t, g) => t + g[0][1] + g[1][1], 0) / (pts.length * 2);
  let nx = dy / c, ny = -dx / c; if (((s[0][0] + s[1][0]) / 2 - cx) * nx + ((s[0][1] + s[1][1]) / 2 - cy) * ny > 0) { nx = -nx; ny = -ny; }
  return [nx, ny];
}
function levInstEm(w) {
  const a = ed.amb, raio = 18 / ed.esc; let melhor = null, d0 = raio;
  levInstDoAmbiente(a).forEach(({ i, t }) => { const p = levInstPos(a, i, t); if (!p) return; const d = Math.hypot(p[0] - w[0], p[1] - w[1]); if (d < d0) { d0 = d; melhor = { i, t }; } });
  return melhor;
}
function levInstToque(w) {
  const a = ed.amb, ja = levInstEm(w); if (ja) { levInstEditar(ja.i, ja.t, false); return; }
  const piso = LEV_INST_PISO.includes(ed.instTipo);                              // ralo e vaso são de piso: o toque pode ser em qualquer ponto do piso, a parede mais próxima vira a referência
  let i = levDesParedeEm(w, 30 / ed.esc), s = i >= 0 ? levDesParedeSeg(i) : null, ga = null;
  if (piso && (!s || !a.paredes[i])) { let d0 = Infinity; a.paredes.forEach((_, k) => { const g = levDesParedeSeg(k); if (!g) return; const d = levDesDistSeg(w, g[0], g[1]); if (d < d0) { d0 = d; i = k; } }); s = i >= 0 ? levDesParedeSeg(i) : null; if (s) ga = Math.round(d0); }
  else if (piso && s) { const n = levInstNormal(a, i, s); ga = Math.max(0, Math.round((w[0] - s[0][0]) * n[0] + (w[1] - s[0][1]) * n[1])); }
  if (!s || !a.paredes[i]) { avisar("Toque dentro do ambiente."); return; }
  const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], c = Math.hypot(dx, dy) || 1, x = Math.max(0, Math.min(c, ((w[0] - s[0][0]) * dx + (w[1] - s[0][1]) * dy) / c));
  const tipo = LEV_INST_TIPOS[ed.instTipo] ? ed.instTipo : "CB";
  levInstEditar(i, { id: "t" + levId(), sigla: tipo, x: null, altura: null, obs: "", gx: Math.round(x), gy: levInstAltura(tipo), ...(ga != null ? { ga } : {}) }, true);
}
function levInstEditar(i, t, novo) {
  const a = ed.amb, piso = LEV_INST_PISO.includes(t.sigla), roda = (k, rot, v, max, padrao) => ({ k, rot, v, roda: { min: 0, max, passo: 1, passos: [1, 5, 10], padrao } });
  levForm(`${LEV_SIGLAS[t.sigla]} · parede ${LEV_PAR}${i + 1}`, [
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir este ponto").replace("margin-top:12px", "margin-top:0;margin-bottom:6px") }]),
    roda("x", "Distância do canto de início da parede (cm)", t.x, 1000, t.gx != null ? t.gx : 100),
    roda("a", "Altura do piso (cm)", t.altura, 400, t.gy != null ? t.gy : levInstAltura(t.sigla)),
    ...(piso ? [roda("af", "Afastamento da parede ao centro (cm)", t.afast, 300, t.ga != null ? t.ga : 30)] : []),
    { k: "s", rot: "Tipo", v: t.sigla, op: Object.keys(LEV_INST_TIPOS).map((s) => [s, `${s} · ${LEV_SIGLAS[s]}`]) }, { k: "o", rot: "Nota curta", v: t.obs },
  ], "Salvar", (r) => {
    const antes = levDesSnap(); Object.assign(t, { x: r.x, altura: r.a, sigla: r.s, obs: r.o });
    if (LEV_INST_PISO.includes(t.sigla) && r.af != null) t.afast = r.af; else if (!LEV_INST_PISO.includes(t.sigla)) delete t.afast;
    if (r.x != null) delete t.gx; if (r.a != null) delete t.gy; if (r.af != null) delete t.ga;
    if (novo) { a.paredes[i].pontos = a.paredes[i].pontos || []; a.paredes[i].pontos.push(t); ed.instTipo = t.sigla; }
    levDesMudou(antes);
  });
  if (!novo) levLigarExcluir("Excluir este ponto?", () => { const antes = levDesSnap(); a.paredes[i].pontos = a.paredes[i].pontos.filter((q) => q.id !== t.id); levDesMudou(antes); });
}
function levInstPintar(ctx) {                                                 // marcador na parede: círculo com a sigla e a distância do canto; sem medida = vermelho com "?"
  const a = ed.amb; levInstDoAmbiente(a).forEach(({ i, t }) => {
    const p = levInstPos(a, i, t); if (!p) return; const [x, y] = levDesTela(p[0], p[1]), pend = t.x == null || t.altura == null || (LEV_INST_PISO.includes(t.sigla) && t.afast == null), cor = pend ? "#B3261E" : LEV_INST_COR[t.sigla] || "#1B5FAA";
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = cor; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = cor; ctx.font = "600 10px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText(t.sigla, x, y + 3.5);
    ctx.font = "600 11px Jost, sans-serif"; ctx.fillText(t.x != null ? levFmt(t.x) + (t.altura != null ? " · h" + levFmt(t.altura) : "") : "?", x, y - 17); ctx.restore();
  });
}
