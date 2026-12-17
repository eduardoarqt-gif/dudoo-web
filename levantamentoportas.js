/* Dudoo Web — LEVANTAMENTO: porta NOVA não nasce batendo em outra (09/12/2026, Eduardo: "inverter o sentido da abertura pro outro lado").
   Só na inserção: tenta o padrão, depois troca a dobradiça, depois o lado (dentro/fora); a primeira combinação livre fica. Nenhuma livre: fica o padrão.
   Portas que já existiam não são mexidas. Espelho de `app/core/nucleo_arq/levantamentoanexo.py` (setor_porta / escolher_giro). */
"use strict";

// porta = {p0, p1 (pontas do vão na face de dentro), nf (normal para fora), esp, dobradica, abertura}; devolve o setor de 90° que a folha varre
function levPortaSetor(porta) {
  const { p0, p1, nf, esp, dobradica, abertura } = porta, ini = dobradica !== "fim", h0 = ini ? p0 : p1, o = ini ? p1 : p0, r = Math.hypot(o[0] - h0[0], o[1] - h0[1]);
  if (r < 1) return null;
  const c = [(o[0] - h0[0]) / r, (o[1] - h0[1]) / r], s = abertura === "fora" ? 1 : -1, n = [nf[0] * s, nf[1] * s], h = abertura === "fora" ? [h0[0] + nf[0] * esp, h0[1] + nf[1] * esp] : h0;
  const pts = [h];
  for (let g = 0; g <= 90; g += 15) { const t = (g * Math.PI) / 180; pts.push([h[0] + r * (Math.cos(t) * c[0] + Math.sin(t) * n[0]), h[1] + r * (Math.cos(t) * c[1] + Math.sin(t) * n[1])]); }
  return pts;
}
function levPortaBate(A, B) {                                            // dois convexos se sobrepõem mais que 2 cm?
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const pa = A.map((q) => q[0] * nx + q[1] * ny), pb = B.map((q) => q[0] * nx + q[1] * ny);
    if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= 2) return false;
  }
  return true;
}
function levPortaEscolher(nova, setores) {
  const outro = (v, a, b) => (v === a ? b : a);
  const base = { dobradica: nova.dobradica, abertura: nova.abertura };
  const opcoes = [base, { dobradica: outro(base.dobradica, "inicio", "fim"), abertura: base.abertura }, { dobradica: base.dobradica, abertura: outro(base.abertura, "dentro", "fora") },
    { dobradica: outro(base.dobradica, "inicio", "fim"), abertura: outro(base.abertura, "dentro", "fora") }];
  return opcoes.find((o) => { const s = levPortaSetor(Object.assign({}, nova, o)); return s && !setores.some((q) => levPortaBate(s, q)); }) || base;
}
// a porta está numa parede em comum com outra sala (parede de frente, a até duas espessuras, com trecho em comum)?
function levPortaParaVizinho(nova, vizinhas, esp) {
  const ux = -nova.nf[1], uy = nova.nf[0], [ini, fim] = [nova.p0[0] * ux + nova.p0[1] * uy, nova.p1[0] * ux + nova.p1[1] * uy].sort((a, b) => a - b);
  return vizinhas.some((s) => { const pts = s.pts || [], sinal = levAnexoArea(pts) >= 0 ? 1 : -1; return pts.some((c, j) => {
    const d = pts[(j + 1) % pts.length], comp = Math.hypot(d[0] - c[0], d[1] - c[1]); if (comp < 1) return false;
    const vx = (d[0] - c[0]) / comp, vy = (d[1] - c[1]) / comp, n = [vy * sinal, -vx * sinal]; if (n[0] * nova.nf[0] + n[1] * nova.nf[1] > -0.98) return false;
    const dist = (c[0] - nova.p0[0]) * nova.nf[0] + (c[1] - nova.p0[1]) * nova.nf[1]; if (dist < 0.5 || dist >= 2 * esp) return false;
    const [a, b] = [c[0] * ux + c[1] * uy, d[0] * ux + d[1] * uy].sort((p, q) => p - q);
    return Math.min(fim, b) - Math.max(ini, a) > 5;
  }); });
}
const levPortaGira = (v) => (v.tipo === "porta" || v.tipo === "porta_janela") && LEV_ESQ_GIRAM.includes(v.folhas || (v.tipo === "porta" ? "abrir" : "correr"));
function levPortaGeo(v, pts, esp) {                                      // vão do contorno fechado `pts` -> dados do setor
  const a = pts[v.parede], b = pts[(v.parede + 1) % pts.length]; if (!a || !b) return null;
  const comp = Math.hypot(b[0] - a[0], b[1] - a[1]); if (comp < 1) return null;
  const ux = (b[0] - a[0]) / comp, uy = (b[1] - a[1]) / comp, s = levAnexoArea(pts) >= 0 ? 1 : -1, [ini, fim] = levIntervalo(v, comp);
  return { p0: [a[0] + ux * ini, a[1] + uy * ini], p1: [a[0] + ux * fim, a[1] + uy * fim], nf: [uy * s, -ux * s], esp, dobradica: v.dobradica, abertura: v.abertura };
}
// a porta recém-inserida `id` (no ambiente aberto) muda de dobradiça/lado se bater em outra, daqui ou do vizinho
function levPortaAjustar(id) {
  const a = ed.amb, v = (a.vaos || []).find((x) => x.id === id); if (!v || !levPortaGira(v) || !a.fechado) return;
  const esp = levAnexoEsp(), salas = levAnexoSalas(), nova = levPortaGeo(v, levDesPontosGeo(), levEspP(a, v.parede)); if (!nova) return;
  if (levPortaParaVizinho(nova, salas.slice(1), esp)) nova.abertura = "fora";      // parede em comum: nasce abrindo para o vizinho (15/12/2026)
  const meio = (g) => [(g.p0[0] + g.p1[0]) / 2, (g.p0[1] + g.p1[1]) / 2], m = meio(nova), setores = [];
  salas.forEach((s, k) => (s.vaos || []).forEach((o) => {
    if (o.id === id || !levPortaGira(o)) return;
    const g = levPortaGeo(o, s.pts, esp); if (!g) return;
    if (k && Math.abs((g.p1[0] - g.p0[0]) * nova.nf[0] + (g.p1[1] - g.p0[1]) * nova.nf[1]) < 1 && levAnexoD(meio(g), m) < esp + 15) return;      // a MESMA porta vista do vizinho
    const setor = levPortaSetor(g); if (setor) setores.push(setor);
  }));
  Object.assign(v, levPortaEscolher(nova, setores));
}
