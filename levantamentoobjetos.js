// Objetos e elementos estruturais no levantamento (05/12/2026): retângulo com centro x,y, L x P x A e giro.
// OBJETO (ferramenta "Objeto"): móvel e equipamento, lista `amb.objetos`. ESTRUTURA (ferramenta "Estrutura"): pilar e viga, lista `amb.estrutura`, camadas próprias no DXF
// (ES-ARQ-ESTRUTURA-PILARES/-VIGAS; objetos em ES-MOB-MOVEIS/ES-MOB-ELETROS). Tocar no vazio cria, tocar num item edita, arrastar move.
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
  o.x = Math.round(w[0] + g.dx); o.y = Math.round(w[1] + g.dy); levDesPintar();
}
function levObjToque(w) {
  const o = levObjEm(w); if (o) { levObjEditar(o.id); return; }
  levObjEditar(null, [Math.round(w[0]), Math.round(w[1])]);
}
function levObjEditar(id, onde) {
  const a = ed.amb, lista = levObjLista(), tipos = levObjTipos(), estr = lista === "estrutura"; let o = (a[lista] || []).find((q) => q.id === id); const novo = !o;
  const tipo0 = tipos[estr ? ed.estTipo : ed.objTipo] ? (estr ? ed.estTipo : ed.objTipo) : Object.keys(tipos)[0];
  if (novo) o = Object.assign({ id: "ob" + levId(), tipo: tipo0, nome: "", x: onde[0], y: onde[1], giro: 0 }, levObjPadrao(tipo0));
  const num = (k, rot, v) => ({ k, rot, v, num: true });
  levForm(novo ? (estr ? "Novo elemento estrutural" : "Novo objeto") : (estr ? "Elemento estrutural" : "Objeto"), [
    { k: "t", rot: "Tipo", v: o.tipo, op: Object.entries(tipos) },
    { k: "n", rot: estr ? "Nome (opcional: P1, V1...)" : "Nome (opcional: sofá, geladeira...)", v: o.nome || "" },
    num("l", "Largura (cm)", o.larg), num("p", "Profundidade (cm)", o.prof), num("h", "Altura (cm)", o.alt || 0), num("b", estr ? "Altura da face de baixo, do piso (cm; viga)" : "Altura do piso (cm; item suspenso)", o.base || 0),
    num("g", "Giro (graus)", o.giro || 0),
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir") }]),
  ], "Salvar", (r) => {
    const antes = levDesSnap();
    Object.assign(o, { tipo: r.t, nome: r.n || "", larg: r.l || o.larg, prof: r.p || o.prof, alt: r.h || null, base: r.b || 0, giro: ((r.g || 0) % 360 + 360) % 360 });
    if (novo) { a[lista] = a[lista] || []; a[lista].push(o); if (estr) ed.estTipo = o.tipo; else ed.objTipo = o.tipo; }
    levDesMudou(antes);
  });
  if (!novo) levLigarExcluir("Excluir este item?", () => levExcluirItem(ed.amb, lista, id));
}
function levObjPintar(ctx) {
  [...(ed.amb.objetos || []), ...(ed.amb.estrutura || [])].forEach((o) => {
    const cs = levObjCantos(o).map((p) => levDesTela(p[0], p[1]));
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = LEV_OBJ_COR[o.tipo] || "#333"; ctx.fillStyle = (LEV_OBJ_COR[o.tipo] || "#333") + (o.tipo === "pilar" ? "55" : "18");
    if (o.tipo === "viga") ctx.setLineDash([9, 5]);
    ctx.beginPath(); cs.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    if (o.tipo === "pilar") {       // pilar cheio (poché), igual ao da parede e ao do DXF; pequeno demais para a faixa em branco, fica o X
      const g = levPocheGap(Math.hypot(cs[1][0] - cs[0][0], cs[1][1] - cs[0][1])), e1 = [cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]], e2 = [cs[3][0] - cs[0][0], cs[3][1] - cs[0][1]], l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
      if (l1 > 2 * g + 2 && l2 > 2 * g + 2) {
        const k1 = (l1 - 2 * g) / l1, k2 = (l2 - 2 * g) / l2, c = [cs[0][0] + (e1[0] + e2[0]) / 2, cs[0][1] + (e1[1] + e2[1]) / 2];
        ctx.fillStyle = "#555"; ctx.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sa, sb], i) => { const px = c[0] + sa * e1[0] / 2 * k1 + sb * e2[0] / 2 * k2, py = c[1] + sa * e1[1] / 2 * k1 + sb * e2[1] / 2 * k2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.moveTo(cs[0][0], cs[0][1]); ctx.lineTo(cs[2][0], cs[2][1]); ctx.moveTo(cs[1][0], cs[1][1]); ctx.lineTo(cs[3][0], cs[3][1]); ctx.stroke(); }
    }
    const [cx, cy] = levDesTela(o.x, o.y), t = (o.nome || LEV_OBJ_TIPOS[o.tipo] || LEV_EST_TIPOS[o.tipo]) + " " + levFmt(o.larg) + "×" + levFmt(o.prof);
    ctx.font = "600 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeStyle = "#EFEEEA"; ctx.strokeText(t, cx, cy); ctx.fillStyle = "#222"; ctx.fillText(t, cx, cy); ctx.restore();       // contorno claro: o texto lê sobre o pilar cheio
  });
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
