/* Dudoo Web — app único (PWA). Sem dependências. Abas: Hoje · Projetos · Portal · Financeiro · Mais.
   Dados: GET <base>/dudoo_web_snapshot ; comandos: POST <base>/dudoo_web_comando (fila local, reenviada quando houver rede).
   Sem conexão configurada o app abre em modo demonstração com dados de exemplo. */
"use strict";

// Sobem sozinhas na publicação (tools/publicar_dudoo_web.py); o número é o mesmo do cache em service-worker.js.
const VERSAO_WEB = '228';
const VERSAO_WEB_DATA = '17/12/2026';
const VERSAO_WEB_TEXTO = Math.floor(+VERSAO_WEB / 100) + '.' + String(+VERSAO_WEB % 100).padStart(2, '0');      // o contador (cache do app) mostrado como 1.55, 2.00...
const CHAVE_CFG = "dudoo_web_cfg", CHAVE_FILA = "dudoo_web_fila", CHAVE_DADOS = "dudoo_web_dados", CHAVE_CRED = "dudoo_web_cred", CHAVE_PIN = "dudoo_web_pin", CHAVE_NOTAS_VISTAS = "dudoo_web_notas_vistas", CHAVE_PUSH_PREF = "dudoo_web_push_pref", CHAVE_CONFERIDA = "dudoo_web_conferida";
const $ = (s) => document.querySelector(s);
const ler = (k, padrao) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; /* sem armazenamento: segue em memória */ } };
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (iso) => { const [a, m, d] = String(iso || "").split("-"); return d ? `${d}/${m}` : ""; };

const estado = {
  aba: "hoje", projeto: null, arquivado: null, arquivadosAbertos: false, subProjeto: "resumo", subPortal: "entregas", fin: "escritorio", finSub: "receber",
  filtroNotas: "__todas", dados: null, demo: true, fila: ler(CHAVE_FILA, []), liberado: false, liberadoEm: 0, ultimaAtualizacao: "", mes: "", erroConexao: "",
};

// ---------------------------------------------------------------- dados
const cfg = () => ler(CHAVE_CFG, { base: "", token: "" });

// Chamada ao serviço do Dudoo (Wix). Com a chave própria do celular (pareamento) manda SÓ `X-Dudoo-Chave` (nunca cai no token do link antigo: era por aí que um
// aparelho excluído no computador continuava entrando); sem chave, o token do link antigo. Se a chave for recusada (403): pergunta ao servidor; revogada/desconhecida
// = o aparelho é DESCONECTADO (apaga credencial, dados, fila e fotos guardados e volta à tela de entrada). Nunca escreve chave/token em log ou aviso.
async function chamarApi(caminho, opcoes) {
  const c = cfg(), url = `${c.base.replace(/\/$/, "")}/${caminho}`;
  const r = await fetch(url, { ...opcoes, headers: { ...((opcoes && opcoes.headers) || {}), ...DudooPareamento.cabecalhos(c) } });
  if (r.status !== 403 || !c.chave) { if (r.ok && c.chave) gravar(CHAVE_CONFERIDA, { ok: Date.now(), tentativa: Date.now() }); return r; }
  const situacao = await DudooPareamento.situacaoDaChave(c.base, c.chave, fetch);
  if (DudooPareamento.deveDesconectar(situacao)) await desconectarAparelho();
  return r;
}

// Aparelho sem acesso: some tudo que era do escritório e fica só a base + o aviso (a tela de entrada mostra a mensagem).
let desconectando = false;
async function desconectarAparelho(motivo) {
  if (desconectando) return;
  desconectando = true;
  try {
    const base = cfg().base || DudooPareamento.BASE_PADRAO;
    const { envios } = await DudooPareamento.apagarDadosDoAparelho({ storage: localStorage, indexedDB: window.indexedDB, nomesBancos: ["dudoo_web_escolhas", "dudoo_web_plantas", "dudoo_web_pdfs", "dudoo_lev_fotos", "dudoo_web_anexos"] }, CHAVE_FILA);
    gravar(CHAVE_CFG, { base, token: "", chave: "", chaveId: "", pareadoEm: "", revogada: true, motivo: motivo || "" });
    estado.dados = null; estado.fila = []; estado.projeto = null; estado.liberado = false;
    estado.erroConexao = (motivo === "link_antigo" ? DudooPareamento.MENSAGEM_LINK_ANTIGO : DudooPareamento.MENSAGEM_DESCONECTADO) + (envios ? ` ${envios} envio(s) que ainda não tinham saído deste aparelho foram descartados.` : "");
    desenhar();
  } finally { desconectando = false; }
}

// Confere a chave (chamada leve) ao abrir e ao voltar para o primeiro plano (no máximo 1 por minuto). Sem rede não mexe em nada: vale o prazo de 24 h dos dados guardados.
async function conferirAparelho(forcar) {
  const c = cfg();
  if (estado.demo || !c.chave) return;
  const antes = ler(CHAVE_CONFERIDA, {});
  if (!forcar && !DudooPareamento.precisaConferir(antes.tentativa, Date.now())) return;
  gravar(CHAVE_CONFERIDA, { ...antes, tentativa: Date.now() });
  const situacao = await DudooPareamento.situacaoDaChave(c.base, c.chave, fetch);
  if (situacao === "ativa") gravar(CHAVE_CONFERIDA, { ok: Date.now(), tentativa: Date.now() });
  else if (DudooPareamento.deveDesconectar(situacao)) await desconectarAparelho();
}

// Garante a estrutura nova do financeiro (por mês) mesmo com foto antiga/demonstração.
function normalizarFinanceiro(d) {
  d.notas = Array.isArray(d.notas) ? d.notas : [];
  d.conteudo = Object.assign({ semana: [], ideias: [], concluidos: 0, total: 0, contadores: {}, series: [], formatos: [] }, d.conteudo || {});
  const f = d.financeiro = d.financeiro || {};
  const agora = new Date(), mesAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
  f.mes_atual = f.mes_atual || mesAtual;
  f.meses = f.meses || [f.mes_atual];
  for (const k of ["escritorio", "pessoal"]) {
    const c = f[k] = f[k] || {};
    if (!c.por_mes) c.por_mes = { [f.mes_atual]: { a_receber: c.a_receber || [], a_pagar: c.a_pagar || [] } };
    c.projecao = c.projecao || [];
  }
  f.contas = Array.isArray(f.contas) ? f.contas : [];
  return d;
}

// "Sincronizando…" animado (14/12/2026, Eduardo: igual ao do Life): classe no <body> enquanto busca os dados do Dudoo; o indicador do topo da Hoje e o
// botão Atualizar giram por CSS. Fica ao menos 0,8 s para dar para ver mesmo quando a resposta é rápida.
let sincronizandoDesde = 0, sincronizandoTimer = 0;
function marcarSincronizando(ligado) {
  clearTimeout(sincronizandoTimer);
  if (ligado) { sincronizandoDesde = Date.now(); document.body.classList.add("sincronizando"); return; }
  sincronizandoTimer = setTimeout(() => document.body.classList.remove("sincronizando"), Math.max(0, 800 - (Date.now() - sincronizandoDesde)));
}
async function carregar(forcar) {
  marcarSincronizando(true);
  try { return await carregarDados(forcar); } finally { marcarSincronizando(false); }
}
async function carregarDados(forcar) {
  const c = cfg();
  estado.erroConexao = "";
  if (!DudooPareamento.temCredencial(c)) {
    // Sem conexão o app NÃO abre (04/12/2026): só a tela de entrada com o código de pareamento. Os dados de exemplo ficam só para teste (?demo=1).
    if (new URLSearchParams(location.search).get("demo") === "1") {
      estado.demo = true;
      estado.dados = normalizarFinanceiro(estado.dados || JSON.parse(JSON.stringify(window.DUDOO_DEMO)));
    } else { estado.demo = false; estado.dados = null; }
    return;
  }
  estado.demo = false;
  try {
    const r = await chamarApi("dudoo_web_snapshot", {});
    if (!r.ok) throw new Error(r.status === 403 ? (cfg().revogada ? DudooPareamento.MENSAGEM_DESCONECTADO : "Acesso recusado pelo serviço. Se continuar, digite um novo código de pareamento.") : `Erro ${r.status} do serviço.`);
    const j = await r.json();
    if (j.vazio || !j.hoje) throw new Error("O Dudoo ainda não publicou os dados. Abra o Dudoo no computador.");
    estado.dados = normalizarFinanceiro(j);
    conferirEnvios(j);
    levarSobrepor(estado.dados);                                       // checklist do levantamento: o que ainda não chegou ao Dudoo continua marcado
    gravar(CHAVE_DADOS, estado.dados);
    if (typeof processarPlantasRecebidas === "function") processarPlantasRecebidas(j);          // prévias de planta pedidas pelo Quadro
    if (typeof levCatalogoReceber === "function") levCatalogoReceber(j);                          // lista de objetos do escritório
    if (typeof levFundoReceber === "function") levFundoReceber(j);                                // planta oficial recortada pedida pelo Levantamento (Fundo → Planta oficial)
    estado.ultimaAtualizacao = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    estado.erroConexao = String(e.message || e);
    const cache = cfg().revogada ? null : ler(CHAVE_DADOS, null);
    // Dados guardados só aparecem se a chave foi conferida há menos de 24 h (sem rede, o aparelho excluído não pode ficar vendo os dados para sempre).
    const valem = !cfg().chave || DudooPareamento.dadosGuardadosValem((ler(CHAVE_CONFERIDA, {}) || {}).ok, Date.now());
    if (cache && !valem) estado.erroConexao = "Sem conexão há mais de 24 horas. Conecte o aparelho à internet para confirmar este aparelho e ver os dados.";
    estado.dados = cache && valem ? normalizarFinanceiro(cache) : null;      // com conexão configurada, nunca cair em dados de exemplo
    if (forcar) avisar(estado.erroConexao);
  }
}

function comando(tipo, payload, aplicarLocal) {
  const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, tipo, payload, criado: new Date().toISOString(), status: "pendente" };
  estado.fila.push(item);
  const guardado = guardarEnvio(item);
  if (aplicarLocal) aplicarLocal();
  enviarFila();
  desenhar();
  return guardado;
}

// A fila gravada no aparelho vai SEM as imagens já guardadas fora (filaanexos.js).
const gravarFila = () => gravar(CHAVE_FILA, DudooAnexos.enxuta(estado.fila));
let ultimaGuarda = Promise.resolve(true);
const filaGuardada = () => ultimaGuarda;                                       // true quando o último envio criado está salvo no aparelho (com a imagem)
const avisarSemEspaco = (tipo) => { if (ENVIOS_CONFERIDOS.includes(tipo)) avisar("Atenção: o aparelho está sem espaço para guardar este envio. Não feche o app até ele ser enviado."); };
function guardarEnvio(item) {
  const guardado = gravarFila();
  if (!DudooAnexos.pesados(item.payload).length) { if (!guardado) avisarSemEspaco(item.tipo); ultimaGuarda = Promise.resolve(guardado); return guardado; }
  ultimaGuarda = DudooAnexos.tirar(item).then((fora) => {
    if (fora && item.status !== "pendente") DudooAnexos.soltar(item);
    const ok = gravarFila();
    if (!ok) avisarSemEspaco(item.tipo);
    return ok;
  });
  return true;
}
estado.fila.forEach((i) => { if (DudooAnexos.pesados(i.payload).length) DudooAnexos.tirar(i).then((fora) => { if (fora) gravarFila(); }); });       // fila de antes: leva as imagens para fora

let filaEnviando = null, filaDeNovo = false;
function enviarFila() {                                                        // uma rodada por vez: quem chega no meio pede mais uma
  if (filaEnviando) { filaDeNovo = true; return filaEnviando; }
  filaEnviando = (async () => { do { filaDeNovo = false; await enviarFilaUmaVez(); } while (filaDeNovo); })().finally(() => { filaEnviando = null; });
  return filaEnviando;
}
async function enviarFilaUmaVez() {
  const c = cfg();
  if (estado.demo || !DudooPareamento.temCredencial(c)) return;                      // demonstração: fica só marcado como pendente
  for (const item of estado.fila.filter((i) => i.status === "pendente")) {
    const imagens = await DudooAnexos.repor(item);
    if (imagens === "sumiu") { item.status = "erro"; item.erro = "a imagem não está mais no aparelho: tire a foto de novo"; continue; }
    if (imagens === "falhou") continue;
    try {
      const r = await chamarApi("dudoo_web_comando", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, tipo: item.tipo, payload: item.payload, criado: item.criado }),
      });
      if (!r.ok) throw new Error(r.status);
      item.status = "enviado";
      if (!ENVIOS_CONFERIDOS.includes(item.tipo)) await DudooAnexos.apagar(item); else DudooAnexos.soltar(item);      // os conferidos guardam a imagem até o computador confirmar
    } catch (e) { DudooAnexos.soltar(item); break; }
  }
  const fica = (i) => i.status === "pendente" || (Date.now() - Date.parse(i.criado)) < prazoDoEnvio(i);
  estado.fila.filter((i) => !fica(i)).forEach((i) => DudooAnexos.apagar(i));
  estado.fila = estado.fila.filter(fica);
  gravarFila();
  desenhar();
  if (typeof levRedeMostrar === "function" && typeof lev !== "undefined" && lev.local) levRedeMostrar();
}
// Envio que falhou (rede ruim na obra) tenta de novo sozinho, sem esperar outra mudança.
setInterval(() => { if (navigator.onLine && !document.hidden && estado.fila.some((i) => i.status === "pendente" && Date.now() - Date.parse(i.criado) > 20000)) enviarFila(); }, 20000);

// CONFERÊNCIA DUPLA (03/12/2026): "enviado ao Wix" não é "chegou no Dudoo". Foto com medida e levantamento ficam guardados no aparelho até o Dudoo do
// computador devolver o id do comando na foto (snapshot.comandos.ok); se devolver como erro, aparece o motivo e dá para reenviar. Nada some sozinho.
const ENVIOS_CONFERIDOS = ["medida_foto", "levantamento_obra", "fundo_imagem", "objetos_lista"];
const PRAZO_ENVIO_CONFERIDO = 30 * 86400000;
const NOME_ENVIO = { medida_foto: "Foto com medida", levantamento_obra: "Levantamento de obra", fundo_imagem: "Planta de fundo", objetos_lista: "Lista de objetos" };
function prazoDoEnvio(i) {
  if (i.status === "confirmado") return 86400000;
  return ENVIOS_CONFERIDOS.includes(i.tipo) ? PRAZO_ENVIO_CONFERIDO : 86400000;   // não confirmado: 30 dias; os demais comandos seguem 24 h
}
function conferirEnvios(foto) {
  const c = foto && foto.comandos;
  if (!c) return;
  const ok = new Set(c.ok || []), erros = new Map((c.erros || []).map((e) => [e.id, e.erro]));
  let mudou = false;
  for (const i of estado.fila) {
    if (!ENVIOS_CONFERIDOS.includes(i.tipo) || (i.status !== "enviado" && i.status !== "erro")) continue;
    if (ok.has(i.id)) { i.status = "confirmado"; delete i.erro; DudooAnexos.apagar(i); if (i.payload) { delete i.payload.imagem; delete i.payload.levantamento; delete i.payload.rascunhos; } mudou = true; }       // já chegou: libera o espaço da foto
    else if (erros.has(i.id)) { i.status = "erro"; i.erro = erros.get(i.id); mudou = true; }
  }
  if (mudou) gravarFila();
}
const enviosAguardando = () => estado.fila.filter((i) => ENVIOS_CONFERIDOS.includes(i.tipo) && (i.status === "pendente" || i.status === "enviado" || i.status === "erro"));
function blocoEnvios() {
  const l = enviosAguardando();
  if (!l.length) return "";
  const rotulo = { pendente: "ainda não saiu do aparelho (sem internet?)", enviado: "enviado, aguardando o Dudoo do computador abrir", erro: "o Dudoo deu erro" };
  return `<h2 class="sec">Envios para conferir · ${l.length}</h2>` + l.map((i) => `<div class="card"><div class="linha"><div class="t">${esc(NOME_ENVIO[i.tipo] || i.tipo)} · ${esc(i.payload.ambiente || i.payload.projeto || "")}</div></div>
    <div class="p" style="margin:0 0 6px">${rotulo[i.status]}${i.erro ? " — " + esc(i.erro) : ""} · ${new Date(i.criado).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>
    ${i.status === "pendente" ? "" : `<button class="btn o peq" data-acao="reenviar-envio" data-id="${esc(i.id)}">Reenviar</button>`}</div>`).join("");
}
async function reenviarEnvio(id) {
  const i = estado.fila.find((x) => x.id === id);
  if (!i || i.status === "substituido") return;
  const imagens = await DudooAnexos.repor(i);
  if (imagens !== "ok") { avisar(imagens === "sumiu" ? "A imagem não está mais no aparelho: tire a foto de novo." : "Não consegui ler a imagem agora. Tente de novo."); return; }
  i.status = "substituido"; i.criado = new Date(0).toISOString();                 // o antigo sai da fila; o novo leva o mesmo local_id (o Dudoo não duplica)
  const novo = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, tipo: i.tipo, payload: { ...i.payload }, criado: new Date().toISOString(), status: "pendente" };
  estado.fila.push(novo);
  guardarEnvio(novo);
  await filaGuardada();                                                          // só apaga a cópia antiga depois de a nova estar salva
  DudooAnexos.apagar(i);
  enviarFila();
  avisar("Reenviando.");
}
const pendentes = () => estado.fila.filter((i) => i.status === "pendente").length;

const numeroBr = (v) => parseFloat(String(v || "").replace(/\./g, "").replace(",", "."));

// Popup de baixo (folha): fica fora do #app, então redesenhar a tela não apaga o que a pessoa digitou.
// Versão do app (16/12/2026): aviso de versão nova com o levantamento aberto e "Atualizar app" (limpa só o cache do aplicativo; o trabalho, a fila e as plantas guardadas ficam).
function mostrarAvisoAtualizacao() {
  if (document.getElementById("aviso-versao")) return;
  const d = document.createElement("div"); d.id = "aviso-versao";
  d.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#1F1E1B;color:#fff;padding:12px 14px;border-radius:12px;font:14px/1.3 sans-serif;display:flex;gap:10px;align-items:center";
  d.innerHTML = `<span style="flex:1">Há uma versão nova do app. Seu trabalho está salvo no aparelho.</span><button class="btn peq" data-atualizar-app="1">Atualizar agora</button>`;
  document.body.appendChild(d);
}
async function atualizarApp() {
  try { if (typeof levGravar === "function" && typeof lev !== "undefined" && lev.local) levGravar(); } catch (e) { /* segue */ }
  try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch (e) { /* sem service worker */ }
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (e) { /* sem cache */ }
  location.replace(location.pathname + "?v=" + Date.now());
}
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-atualizar-app]")) { e.preventDefault(); atualizarApp(); } });
function fecharFolha() { const f = document.getElementById("folha"); if (f) f.remove(); }
function abrirFolha(titulo, camposHtml, rotulo, aoConfirmar) {
  fecharFolha();
  const f = document.createElement("div");
  f.id = "folha";
  f.innerHTML = `<div class="folha-fundo" data-folha="fechar"></div><div class="folha-caixa"><h2>${esc(titulo)}</h2>${camposHtml}
    <button class="btn" id="folha-ok">${esc(rotulo)}</button><button class="btn o" data-folha="fechar">Cancelar</button></div>`;
  document.body.appendChild(f);
  f.addEventListener("click", (e) => { if (e.target.closest('[data-folha="fechar"]')) fecharFolha(); });
  document.getElementById("folha-ok").addEventListener("click", () => { if (aoConfirmar() !== false) fecharFolha(); });
}

// Copiar texto (18/10/2026, Eduardo: "botão pra copiar o texto" nas notas): clipboard do iOS/Chrome, com plano B (campo escondido) pra contexto sem permissão.
async function copiarTexto(texto) {
  const t = String(texto || "");
  if (!t) { avisar("Nada pra copiar."); return; }
  try {
    await navigator.clipboard.writeText(t);
    avisar("Texto copiado.");
    return;
  } catch (e) { /* cai no plano B */ }
  try {
    const campo = document.createElement("textarea");
    campo.value = t; campo.setAttribute("readonly", ""); campo.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(campo); campo.select(); campo.setSelectionRange(0, t.length);
    const ok = document.execCommand("copy");
    campo.remove();
    avisar(ok ? "Texto copiado." : "Não consegui copiar: segure o texto e escolha Copiar.");
  } catch (e) { avisar("Não consegui copiar: segure o texto e escolha Copiar."); }
}

// Aviso (toast): texto longo rola (altura limitada), tem botão Fechar e fecha ao toque; some sozinho. Resultado longo NÃO vai aqui: fica num bloco fixo na tela (17/12/2026).
function avisar(texto) {
  const a = $("#aviso"); if (!a.dataset.pronto) { a.dataset.pronto = "1"; a.addEventListener("click", () => { a.hidden = true; clearTimeout(avisar.t); }); }
  a.innerHTML = ""; const t = document.createElement("div"); t.className = "aviso-texto"; t.textContent = texto; a.appendChild(t);
  const x = document.createElement("button"); x.type = "button"; x.className = "aviso-x"; x.setAttribute("aria-label", "Fechar aviso"); x.textContent = "×"; a.appendChild(x);
  a.hidden = false; a.scrollTop = 0;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.hidden = true; }, Math.min(15000, Math.max(3200, String(texto).length * 55)));
}

// ---------------------------------------------------------------- Face ID (WebAuthn) com PIN de reserva
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hash = async (t) => b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("dudoo:" + t)));

async function webauthnDisponivel() {
  try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
}
async function desbloquear() {
  if (await webauthnDisponivel()) {
    try {
      const desafio = crypto.getRandomValues(new Uint8Array(32));
      const cred = ler(CHAVE_CRED, null);
      if (!cred) {
        const nova = await navigator.credentials.create({ publicKey: {
          challenge: desafio, rp: { name: "Dudoo Web" },
          user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "dudoo", displayName: "Dudoo" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" }, timeout: 60000 } });
        gravar(CHAVE_CRED, { id: b64(nova.rawId) });
      } else {
        await navigator.credentials.get({ publicKey: { challenge: desafio, timeout: 60000, userVerification: "required",
          allowCredentials: [{ type: "public-key", id: deB64(cred.id) }] } });
      }
      return true;
    } catch (e) { return false; }
  }
  return false;
}
async function pedirPin() {
  const guardado = ler(CHAVE_PIN, "");
  const digitado = window.prompt(guardado ? "PIN do Financeiro" : "Crie um PIN (4 a 6 números) para o Financeiro");
  if (!digitado) return false;
  const h = await hash(digitado);
  if (!guardado) { if (!/^\d{4,6}$/.test(digitado)) { avisar("Use de 4 a 6 números."); return false; } gravar(CHAVE_PIN, h); return true; }
  return h === guardado;
}
async function liberarFinanceiro() {
  const ok = (await desbloquear()) || (await pedirPin());
  if (ok) { estado.liberado = true; estado.liberadoEm = Date.now(); desenhar(); } else { avisar("Não foi possível liberar o Financeiro."); }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) estado.liberado = false; else conferirAparelho(false).catch(() => {}); });

// ---------------------------------------------------------------- telas
const ABAS = [["hoje", "Hoje"], ["projetos", "Projetos"], ["ideias", "Marketing"], ["financeiro", "Financeiro"], ["ferramentas", "Ferramentas"], ["config", "Configurações"]];

function desenharAbas() {
  if (!estado.dados) { $("#abas").innerHTML = ""; return; }                    // sem conexão/sem dados: nada de menu, só a entrada
  const n = estado.dados ? estado.dados.hoje.precisa.length : 0;
  $("#abas").innerHTML = ABAS.map(([k, nome]) =>
    `<button data-aba="${k}" class="${estado.aba === k ? "on" : ""}"><i></i>${nome}${k === "hoje" && n ? `<span class="n">${n}</span>` : ""}</button>`).join("");
}

// Lista do dia (18/10/2026): a mesma do painel Hoje do Dudoo do PC — anota direto, puxa de metas/fila/tarefas/projetos, vai checando.
// O que não foi feito hoje aparece amanhã ("há 1 dia"). Marcar aqui dá baixa na lista de origem.
function listaDoDia() {
  const dia = estado.dados.hoje.dia || [];
  const feitas = dia.filter((t) => t.feita).length;
  const linhas = dia.map((t) => {
    const etiqueta = [t.urgente ? "URGENTE" : "", t.origem || "", t.atraso > 0 && !t.feita ? `há ${t.atraso} dia${t.atraso > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
    const vermelho = !t.feita && (t.atraso > 0 || t.urgente);
    return `<div class="card"><div class="linha"><button class="check ${t.feita ? "ok" : ""}" data-dia-check="${esc(t.id)}" aria-label="Marcar"></button>
      <div class="t ${t.feita ? "feita" : ""}">${esc(t.titulo)}${etiqueta ? `<div class="p" style="color:${vermelho ? "var(--verm)" : "inherit"}">${esc(etiqueta)}</div>` : ""}</div>
      ${t.feita ? "" : `<button class="atualizar" data-dia-tirar="${esc(t.id)}" aria-label="Tirar do dia">Tirar</button>`}</div></div>`;
  }).join("");
  return `<div class="sec-linha"><h2 class="sec">Meu dia · ${dia.length ? `${feitas}/${dia.length} feitas` : "lista do dia"}</h2><button class="mini-btn" data-acao="dia-puxar">Puxar de…</button></div>
    ${linhas || '<div class="vazio">Nada na lista de hoje. Escreva na barra de cima e toque em "Anotar no dia", ou puxe de outras listas.</div>'}`;
}

// Checklist "o que levar" do levantamento de projeto (03/12/2026): toque no compromisso abre a lista; cada marca vai ao Dudoo.
function botaoLevar(e) {
  if (!e.levar) return "";
  const feitos = e.levar.itens.filter((i) => i.feito).length;
  return ` <button class="btn o peq" data-levar="${esc(e.levar.visita)}" style="margin-left:6px">O que levar ${feitos}/${e.levar.itens.length}</button>`;
}

// Offline: cada mudança vai para a fila (localStorage) e para o cache dos dados; ao atualizar com internet, o que ainda não chegou ao Dudoo é reaplicado por cima do snapshot.
function levarAplicar(ev, tipo, p) {
  const lev = ev.levar;
  if (tipo === "levar_marcar") { const it = lev.itens.find((x) => x.id === p.item); if (it) it.feito = !!p.feito; }
  else if (tipo === "levar_add") { if (!lev.itens.some((x) => x.id === p.item)) lev.itens.push({ id: p.item, texto: p.texto, feito: false }); }
  else if (tipo === "levar_remover") lev.itens = lev.itens.filter((x) => x.id !== p.item);
}
function levarSobrepor(dados) {
  const recentes = estado.fila.filter((i) => i.tipo.startsWith("levar_") && (i.status === "pendente" || Date.now() - Date.parse(i.criado) < 900000));
  if (!recentes.length || !dados || !dados.hoje) return;
  for (const f of recentes) {
    if (f.tipo === "levar_modelo") { dados.hoje.agenda.forEach((e) => { if (e.levar) e.levar.modelo = f.payload.itens; }); continue; }
    const ev = dados.hoje.agenda.find((e) => e.levar && e.levar.visita === f.payload.visita);
    if (ev) levarAplicar(ev, f.tipo, f.payload);
  }
}

function abrirLevar(visita) {
  const ev = estado.dados.hoje.agenda.find((x) => x.levar && x.levar.visita === visita);
  if (!ev) return;
  const lev = ev.levar;
  const titulo = () => `O que levar · ${lev.itens.filter((i) => i.feito).length}/${lev.itens.length}`;
  const corpo = () => lev.itens.map((i) => `<div class="linha" style="padding:6px 0"><label style="flex:1;display:flex;align-items:center"><input type="checkbox" data-levar-item="${esc(i.id)}" ${i.feito ? "checked" : ""}> <span class="t" style="margin-left:8px">${esc(i.texto)}</span></label><button class="btn o peq" data-levar-tirar="${esc(i.id)}" aria-label="Tirar">×</button></div>`).join("");
  const salvar = (tipo, p) => { comando(tipo, { projeto: lev.projeto, visita: lev.visita, ...p }, () => { levarAplicar(ev, tipo, p); gravar(CHAVE_DADOS, estado.dados); }); };
  const redesenhar = () => { $("#levar-lista").innerHTML = corpo(); document.querySelector("#folha h2").textContent = titulo(); };
  abrirFolha(titulo(), `<div class="mini" style="margin-bottom:6px">${esc(ev.titulo)}</div><div id="levar-lista">${corpo()}</div>
    <form class="perg" id="levar-novo"><input id="levar-texto" placeholder="Mais um item só deste levantamento…" autocomplete="off"><button>+</button></form>
    <button class="btn o peq" id="levar-modelo" style="margin-bottom:8px">Editar modelo padrão</button>
    <div class="mini">Funciona sem internet: sincroniza com o Dudoo quando voltar a conexão.</div>`, "Fechar", () => true);
  $("#levar-lista").addEventListener("change", (x) => {
    const c = x.target.closest("[data-levar-item]");
    if (c) { salvar("levar_marcar", { item: c.dataset.levarItem, feito: c.checked }); document.querySelector("#folha h2").textContent = titulo(); }
  });
  $("#levar-lista").addEventListener("click", (x) => {
    const b = x.target.closest("[data-levar-tirar]");
    if (b) { salvar("levar_remover", { item: b.dataset.levarTirar }); redesenhar(); }
  });
  $("#levar-novo").addEventListener("submit", (x) => {
    x.preventDefault();
    const t = $("#levar-texto").value.trim();
    if (!t || lev.itens.some((i) => i.texto.toLowerCase() === t.toLowerCase())) { $("#levar-texto").value = ""; return; }
    salvar("levar_add", { item: Math.random().toString(36).slice(2, 10), texto: t.slice(0, 200) });
    $("#levar-texto").value = "";
    redesenhar();
  });
  $("#levar-modelo").addEventListener("click", () => {
    abrirFolha("Modelo padrão do levantamento", `<div class="mini" style="margin-bottom:6px">Um item por linha. Vale para os próximos levantamentos.</div><textarea class="campo" id="levar-modelo-txt" style="min-height:300px">${esc((lev.modelo || []).join("\n"))}</textarea>`, "Salvar modelo", () => {
      const itens = $("#levar-modelo-txt").value.split("\n").map((t) => t.trim()).filter(Boolean);
      if (!itens.length) { avisar("A lista não pode ficar vazia."); return false; }
      comando("levar_modelo", { itens }, () => { estado.dados.hoje.agenda.forEach((e) => { if (e.levar) e.levar.modelo = itens; }); gravar(CHAVE_DADOS, estado.dados); });
    });
  });
}

// Compromissos de hoje e amanhã logo abaixo dos atalhos (03/11/2026); a agenda da semana continua no fim da tela.
function agendaHojeAmanha(dias, diasDepois) {
  const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const sem = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
  const h = new Date(), a = new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1);
  const linhas = (lista) => lista.slice().sort((x, y) => String(x.hora).localeCompare(String(y.hora)))
    .map((e) => `<div class="ag-linha"><span class="ag-hora">${e.hora ? esc(e.hora) : "dia todo"}</span><span class="ag-tit">${esc(e.titulo)}${botaoLevar(e)}</span></div>`).join("");
  const bloco = (rotulo, dt) => `<div class="ag-dia"><b>${rotulo}</b> · ${dataBr(iso(dt))}</div>${linhas(dias[iso(dt)] || []) || '<div class="ag-vazio">Nada marcado.</div>'}`;
  const depois = (diasDepois || []).map((dia) => { const dt = new Date(dia + "T12:00"); return `<div class="ag-dia"><b>${sem[dt.getDay()]}</b> · ${dataBr(dia)}</div>${linhas(dias[dia])}`; }).join("");
  return `<h2 class="sec">Agenda</h2><div class="card agenda">${bloco("Hoje", h)}${bloco("Amanhã", a)}
    ${depois ? `<details class="ag-mais"><summary>Próximos dias · ${(diasDepois || []).length}</summary>${depois}</details>` : ""}</div>`;
}

// Atalho rápido na Home (03/12/2026): um cardzinho por projeto ativo; tocar abre o projeto direto.
function atalhosDeProjetos(d) {
  const ativos = (d.projetos || []).filter((p) => p.estado === "ativo");
  if (!ativos.length) return "";
  // Cada projeto com a sua cor (fixa pelo código) e um círculo com as iniciais; o anel mostra o andamento médio das frentes (04/12/2026).
  const CORES = [["#d9a66b", "#3b2d1c"], ["#7fb8a4", "#1d3530"], ["#8fa7e0", "#222b45"], ["#d98f9c", "#3f2429"], ["#b79be0", "#2f2644"], ["#c9c46f", "#38361b"]];
  return `<div class="proj-rapidos">${ativos.map((p) => {
    let h = 0; for (const c of String(p.codigo || p.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const [cor, fundo] = CORES[h % CORES.length];
    const frentes = p.frentes || [], pct = frentes.length ? Math.round(frentes.reduce((s, f) => s + (Number(f.pct) || 0), 0) / frentes.length) : 0;
    const nome = String(p.nome || "").replace(/\(.*?\)/g, " ").trim() || String(p.nome || ""), partes = nome.split(/\s+/).filter((w) => w.length > 1 && !/^(e|de|da|do)$/i.test(w));
    const ini = ((partes[0] || "?")[0] + ((partes[1] || "")[0] || "")).toUpperCase().slice(0, 2) || "?";
    return `<button class="proj-rapido" data-ir-projeto="${esc(p.id)}" style="--pc:${cor};--pf:${fundo}"><i class="proj-anel" style="--pct:${pct}"><em>${esc(ini)}</em></i><div class="proj-txt"><b>${esc(p.codigo)}</b><span>${esc(p.nome)}</span></div></button>`;
  }).join("")}</div>`;
}

// Ícones do topo da Home (04/12/2026): traço de 1,7 em grade 24×24, igual aos da captura (`.cap-ic`); catálogo no Guia de Design, seção 9b.
const ICONES_TOPO = {
  notas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6Z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>',
  leads: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.4-3.6 3-5.6 6.2-5.6s5.8 2 6.2 5.6M18 8v6M15 11h6"/></svg>',
  atualizar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-14.2 5M4 12a8 8 0 0 1 14.2-5"/><path d="M18.5 3v4.5H14M5.5 21v-4.5H10"/></svg>',
};

// Saudação (04/12/2026, igual ao núcleo `saudacao_sol.py`): bom dia só depois do sol nascer, boa tarde às 12:00, boa noite no pôr do sol. Florianópolis (sem GPS).
function horariosDoSol(dt, lat = -27.5954, lon = -48.548) {
  const rad = Math.PI / 180, ini = new Date(dt.getFullYear(), 0, 0), n = Math.floor((dt - ini) / 86400000), g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const c = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  const h = Math.acos(Math.max(-1, Math.min(1, c))) / rad, base = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
  return [new Date(base + (720 - 4 * (lon + h) - eq) * 60000), new Date(base + (720 - 4 * (lon - h) - eq) * 60000)];
}
function saudacaoDoDia(agora) {
  const [nasce, poe] = horariosDoSol(agora);
  if (agora < nasce || agora >= poe) return "Boa noite";
  return agora.getHours() < 12 ? "Bom dia" : "Boa tarde";
}

function telaHoje() {
  const d = estado.dados, hoje = new Date();
  const dias = d.hoje.agenda.reduce((m, e) => { (m[e.dia] = m[e.dia] || []).push(e); return m; }, {});
  const sem = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
  const isoLocal = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const hojeIso = isoLocal(hoje), amanhaIso = isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1));
  const diasDepois = Object.keys(dias).filter((dia) => dia !== hojeIso && dia !== amanhaIso).sort();      // hoje e amanhã já aparecem no topo
  const data = hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const saud = saudacaoDoDia(hoje);
  const ativos = d.projetos.filter((p) => p.estado === "ativo").length;
  const ini = (String(d.usuario.nome || "?").trim()[0] || "?").toUpperCase();
  const avatar = d.usuario.foto && /^data:image\//.test(d.usuario.foto) ? `<img class="saud-avatar" src="${d.usuario.foto}" alt="">` : `<div class="saud-avatar saud-ini">${esc(ini)}</div>`;
  return `<div class="topo topo-icones">${avatar}<div class="saud-texto"><h1 class="saud-titulo">${saud}, ${esc(d.usuario.nome)}.</h1><div class="saud-data">${esc(data)}</div></div><div class="topo-botoes">
    <button class="ic-topo" data-aba-ir="notas" aria-label="Notas">${ICONES_TOPO.notas}${novasNotas() ? `<span class="nbadge nb-ic">${novasNotas()}</span>` : ""}</button>
    <button class="ic-topo" data-aba-ir="leads" aria-label="Leads">${ICONES_TOPO.leads}${leadsDevidos() ? `<span class="nbadge nb-ic">${leadsDevidos()}</span>` : ""}</button>
    <button class="ic-topo" data-acao="atualizar" aria-label="Atualizar">${ICONES_TOPO.atualizar}</button></div></div>
    <div class="saudacao"><div class="saud-sub">${ativos === 1 ? "1 projeto ativo" : `${ativos} projetos ativos`}${estado.demo ? " · dados de exemplo" : ""}<span class="sync-ind" role="status"><i class="sync-roda"></i>Sincronizando…</span></div></div>
    <form class="barra-dudoo" data-form="barra"><input id="barra-texto" placeholder="Escreva aqui…" autocomplete="off" enterkeyhint="send">
      <div class="barra-bt"><button type="submit" data-modo="perguntar">Perguntar ao Dudoo</button><button type="submit" data-modo="anotar" class="sec2">Anotar no dia</button></div></form>
    <div class="atalhos"><button class="btn o atalho" data-acao="nova-tarefa">+ Nova tarefa</button>
    <button class="btn o atalho" data-acao="cadastro-lead">Cadastro de leads</button></div>
    ${atalhosDeProjetos(d)}
    ${estado.demo ? '<div class="card toque" data-aba-ir="mais"><div class="t"><b>Conectar ao Dudoo</b><div class="p">Você está vendo dados de exemplo. Toque para conectar com o código de pareamento.</div></div></div>' : ""}
    ${estado.erroConexao ? `<div class="card pendente"><div class="p" style="margin:0">${esc(estado.erroConexao)} Mostrando os últimos dados.</div></div>` : ""}
    ${agendaHojeAmanha(dias, diasDepois)}
    ${d.hoje.precisa.length ? `<h2 class="sec">Precisa de você · ${d.hoje.precisa.length}</h2>
    ${d.hoje.precisa.map((i) => `<div class="card toque" data-precisa="${esc(i.id)}"><div class="linha"><div class="t">${esc(i.titulo)}<div class="p">${esc(i.detalhe)}</div></div><span class="pill ${i.cor || "c"} dir">${esc(i.badge)}</span></div></div>`).join("")}` : ""}
    ${listaDoDia()}
    <h2 class="sec">Tarefas · ${(d.hoje.tarefas || []).length}</h2>
    ${tarefasHoje(d.hoje.tarefas || [])}`;
}

function tarefasHoje(tarefas) {
  if (!tarefas.length) return '<div class="vazio">Sem tarefas abertas.</div>';
  const linha = (t) => `<div class="card"><div class="linha"><button class="check" data-tarefa-hoje="${esc(t.id)}" aria-label="Concluir"></button><div class="t">${esc(t.titulo)}<div class="p">${t.projeto ? esc(t.projeto) : "Sem projeto"}${t.prazo ? ` · <span style="color:${t.atrasada ? "var(--verm)" : "inherit"}">${t.atrasada ? "atrasada · " : ""}${dataBr(t.prazo)}</span>` : ""}</div></div></div></div>`;
  const primeiras = tarefas.slice(0, 5), resto = tarefas.slice(5);
  return primeiras.map(linha).join("") + (resto.length ? `<details class="ag-mais tarefas-mais"><summary>Ver mais ${resto.length} tarefas</summary>${resto.map(linha).join("")}</details>` : "");
}

function telaProjetos() {
  const d = estado.dados;
  if (estado.projeto) {
    const p = d.projetos.find((x) => x.id === estado.projeto);
    if (!p) { estado.projeto = null; return telaProjetos(); }
    const abas = [["resumo", "Resumo"], ["tarefas", "Tarefas"], ["cronograma", "Cronograma"], ["orcamento", "Orçamento"], ["revisar", "Revisar PDF"], ["notas", "Notas"], ["portal", "Portal"]];
    if ((d.escolhas || []).some((e) => e.codigo === p.codigo)) abas.splice(1, 0, ["escolhas", "Escolhas"]);          // só o projeto com lista (escolhas.js)
    let corpo = "";
    if (estado.subProjeto === "resumo") {
      corpo = `<h2 class="sec">Andamento</h2><div class="card">${p.frentes.map((f) => `<div class="linha" style="margin-bottom:10px"><div class="t">${esc(f.nome)}<div class="barra"><i style="width:${f.pct}%"></i></div></div><span class="val dir">${f.pct}%</span></div>`).join("")}</div>
        <h2 class="sec">Próximo prazo</h2><div class="card"><div class="t" style="color:${p.atrasado ? "var(--verm)" : "inherit"}">${esc(p.prazo)}</div></div>
        <h2 class="sec">Atalhos</h2><button class="btn o peq" data-acao="whatsapp-projeto">WhatsApp do cliente</button><button class="btn o peq" data-acao="medida-foto">Medida na foto</button><button class="btn o peq" data-acao="levantamento">Levantamento de obra</button><button class="btn o peq" data-subprojeto="portal">Ver no portal</button>${typeof listaDeMedidas === "function" ? listaDeMedidas(p.id) : ""}`;
    } else if (estado.subProjeto === "tarefas") {
      corpo = `<h2 class="sec">Tarefas · ${p.tarefas.filter((t) => !t.feita).length} abertas</h2><button class="btn o atalho" data-acao="nova-tarefa">+ Nova tarefa</button>` +
        (p.tarefas.map((t) => `<div class="card"><div class="linha"><button class="check ${t.feita ? "ok" : ""}" data-tarefa="${esc(t.id)}" aria-label="Concluir"></button><div class="t ${t.feita ? "feita" : ""}">${esc(t.titulo)}</div></div></div>`).join("") || '<div class="vazio">Sem tarefas.</div>');
    } else if (estado.subProjeto === "cronograma") {
      corpo = corpoCronograma(p);
    } else if (estado.subProjeto === "orcamento") {
      corpo = corpoObra(p);
    } else if (estado.subProjeto === "revisar") {
      if (typeof telaRevisar !== "function") garantirRevisaoJs();
      corpo = typeof telaRevisar === "function" ? telaRevisar(p.codigo) : '<div class="vazio">Carregando o Revisar PDF…</div>';          // anotar PDFs do projeto (revisao.js)
    } else if (estado.subProjeto === "escolhas") {
      corpo = typeof telaEscolhas === "function" ? telaEscolhas(p.codigo) : '<div class="vazio">Atualize o app pra abrir as Escolhas.</div>';
    } else if (estado.subProjeto === "notas") {
      corpo = blocoNotas(p.codigo);
    } else {
      corpo = corpoPortal(p);
    }
    return `<button class="voltar" data-acao="voltar">‹ Projetos</button><h1>${esc(p.codigo)} ${esc(p.nome)}</h1><div class="mini">${esc(p.sub)}</div>
      <div class="seg">${abas.map(([k, n]) => `<button data-subprojeto="${k}" class="${estado.subProjeto === k ? "on" : ""}">${n}</button>`).join("")}</div>${corpo}`;
  }
  if (estado.arquivado) {
    const a = (d.arquivados || []).find((x) => x.id === estado.arquivado);
    if (!a) { estado.arquivado = null; return telaProjetos(); }
    return `<button class="voltar" data-acao="voltar-arquivado">‹ Projetos</button><h1>${esc(a.codigo)} ${esc(a.nome)}</h1><div class="mini">Projeto arquivado</div>
      <div class="card"><div class="linha"><div class="t">Ano</div><span class="val dir">${esc(a.ano || "—")}</span></div><div class="linha"><div class="t">Tipo</div><span class="val dir">${esc(a.tipo || "—")}</span></div>${a.fim ? `<div class="linha"><div class="t">Finalizado em</div><span class="val dir">${esc(a.fim.slice(5, 7))}/${esc(a.fim.slice(0, 4))}</span></div>` : ""}</div>
      <div class="mini">Para ver tarefas, orçamento ou arquivos, abra o projeto no Dudoo do computador.</div>`;
  }
  const ativos = d.projetos.filter((p) => p.estado === "ativo"), outros = d.projetos.filter((p) => p.estado !== "ativo");
  const card = (p) => `<div class="card toque" data-projeto="${esc(p.id)}"><div class="linha"><div class="t"><b>${esc(p.codigo)} ${esc(p.nome)}</b><div class="p">${esc(p.sub)}</div></div><span class="pill ${p.estado === "ativo" ? "v" : "a"} dir">${p.estado === "ativo" ? "ATIVO" : "PAUSADO"}</span></div>
    <div class="barra"><i style="width:${p.pct}%"></i></div><div class="p">${p.pct}% · ${p.tarefas.filter((t) => !t.feita).length} tarefas abertas · <span style="color:${p.atrasado ? "var(--verm)" : "inherit"}">${esc(p.prazo)}</span></div></div>`;
  const arq = d.arquivados || [];
  const bloco = arq.length ? `<h2 class="sec">Arquivados</h2><button class="btn o atalho" data-acao="arquivados">${estado.arquivadosAbertos ? "Esconder" : "Ver"} arquivados (${arq.length})</button>` +
    (estado.arquivadosAbertos ? `<input class="campo" id="busca-arquivados" type="search" placeholder="Buscar por nome ou código…" autocomplete="off"><div id="lista-arquivados">${listaArquivados(arq, "")}</div>` : "") : "";
  return `<h1>Projetos</h1><div class="mini">${ativos.length} ativos</div><h2 class="sec">Ativos</h2>${ativos.map(card).join("")}${outros.length ? `<h2 class="sec">Pausados</h2>${outros.map(card).join("")}` : ""}${bloco}`;
}

// Soma meses a uma data AAAA-MM-DD mantendo o dia (31 vira o último dia do mês curto) — igual ao Dudoo do PC.
function somarMeses(iso, n) {
  const [a, m, di] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + n, 1), ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(Math.min(di, ultimo)).padStart(2, "0")}`;
}

// Arquivados (22/10/2026): só resumo; a lista é filtrada na hora, sem redesenhar a tela (não perde o foco da busca).
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function listaArquivados(arq, termo) {
  const t = semAcento(termo).trim();
  const lista = t ? arq.filter((a) => semAcento(`${a.codigo} ${a.nome}`).includes(t)) : arq;
  return lista.map((a) => `<div class="card toque" data-arquivado="${esc(a.id)}"><div class="linha"><div class="t"><b>${esc(a.codigo)} ${esc(a.nome)}</b><div class="p">${esc(a.ano)}${a.tipo ? " · " + esc(a.tipo) : ""}</div></div><span class="pill a dir">ARQUIVADO</span></div></div>`).join("") || '<div class="vazio">Nenhum arquivado com esse nome.</div>';
}
document.addEventListener("input", (e) => {
  if (e.target && e.target.id === "busca-arquivados") {
    const alvo = document.getElementById("lista-arquivados");
    if (alvo && estado.dados) alvo.innerHTML = listaArquivados(estado.dados.arquivados || [], e.target.value);
  }
});

// ---------------------------------------------------------------- notas (ligadas ao projeto pela etiqueta = número do projeto)
const todasNotas = () => (estado.dados && estado.dados.notas) || [];
const notasVistasEm = () => ler(CHAVE_NOTAS_VISTAS, "");
function novasNotas() {
  const visto = notasVistasEm();
  if (!visto) return 0;
  return todasNotas().filter((n) => !n.projeto && !n.pendente && String(n.atualizado || "") > visto).length;
}
function marcarNotasVistas() {
  const maior = todasNotas().reduce((m, n) => (String(n.atualizado || "") > m ? String(n.atualizado) : m), "");
  gravar(CHAVE_NOTAS_VISTAS, maior || new Date().toISOString());
}
const quandoNota = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : `${dataBr(iso.slice(0, 10))} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`; };
// Alfinete (24/11/2026): fixa a nota no topo da lista; o mesmo botão desafixa. Nota ainda não gravada no Dudoo (pendente/nova) não tem alfinete.
const ICONE_ALFINETE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 2h8v3h-1.2l.9 7H19v2h-6v6l-1 2-1-2v-6H5v-2h3.3l.9-7H8z"/></svg>';
function botaoAlfinete(n) {
  if (n.pendente || String(n.id).startsWith("novo-")) return "";
  return `<button type="button" class="nota-pin${n.fixada ? " on" : ""}" data-fixar-nota="${esc(n.id)}" aria-label="${n.fixada ? "Desafixar nota" : "Fixar nota no topo"}" title="${n.fixada ? "Desafixar" : "Fixar no topo"}">${ICONE_ALFINETE}</button>`;
}
function cartaoNota(n) {
  const resto = String(n.texto || "").split("\n").slice(1).join("\n").trim();
  const projeto = n.projeto ? `<span class="pill c">${esc(n.projeto)}</span>` : "";
  if (!n.gerada && !n.longa && !n.pendente && !String(n.id).startsWith("novo-")) {      // toque abre pra EDITAR (17/10/2026)
    return `<div class="card nota toque" data-nota-editar="${esc(n.id)}"><div class="linha"><div class="t"><b>${esc(n.titulo)}</b><div class="p">${esc(quandoNota(n.atualizado))}</div>
      ${resto ? `<div class="nota-previa">${esc(resto.slice(0, 160))}</div>` : ""}</div>${projeto}${botaoAlfinete(n)}</div></div>`;
  }
  const aviso = n.gerada ? "gerada pelo Dudoo (só leitura)" : n.longa ? "nota longa: edite no Dudoo" : "";
  return `<details class="card nota${n.pendente ? " pendente" : ""}"><summary><span class="t"><b>${esc(n.titulo)}</b><span class="p">${esc(quandoNota(n.atualizado))}${n.pendente ? " · aguardando o Dudoo" : ""}${aviso ? " · " + aviso : ""}</span></span>${projeto}${botaoAlfinete(n)}</summary>
    <div class="nota-texto">${esc(resto || "(sem mais texto)")}</div>
    <button class="btn o peq" style="margin-top:10px" data-copiar-nota="${esc(n.id)}">Copiar texto</button></details>`;
}
function blocoNotas(codigo) {
  const d = estado.dados, lista = todasNotas().filter((n) => (codigo === undefined ? true : codigo === "" ? !n.projeto : n.projeto === codigo))
    .sort((a, b) => (b.fixada ? 1 : 0) - (a.fixada ? 1 : 0));                        // fixadas no topo; o resto mantém a ordem (mais recente primeiro; sort estável)
  // 17/10/2026: sem o cartão fixo de "Salvar nota" (criava nota repetida sem querer); a nota existente abre pra EDITAR ao tocar,
  // e a nova abre numa folha pelo botão.
  return `<div class="linha" style="margin-top:6px"><h2 class="sec" style="flex:1;margin:14px 0 8px">${lista.length} nota(s)</h2><button class="btn o peq" data-acao="nova-nota" data-cod-nota="${esc(codigo || "")}">+ Nova nota</button></div>${lista.map(cartaoNota).join("") || '<div class="vazio">Nenhuma nota.</div>'}`;
}
function abrirNota(id) {
  const n = todasNotas().find((x) => x.id === id);
  if (!n) return;
  abrirFolha("Editar nota", `<button class="btn o peq" style="margin-bottom:8px" data-copiar-nota="${esc(n.id)}">Copiar texto</button><textarea class="campo" id="nota-ed" style="min-height:280px">${esc(n.texto)}</textarea><div class="mini">A 1ª linha é o título. Salvar edita esta nota (não cria outra).</div>`, "Salvar", () => {
    const texto = ($("#nota-ed").value || "").trim();
    if (!texto) { avisar("A nota não pode ficar vazia."); return false; }
    if (texto === String(n.texto || "").trim()) { avisar("Nada mudou."); return false; }
    comando("editar_nota", { nota_id: n.id, texto, base: n.atualizado }, () => {
      n.texto = texto; n.titulo = texto.split("\n")[0].slice(0, 80); n.atualizado = new Date().toISOString(); n.pendente = true;
    });
    avisar("Nota guardada. O Dudoo grava e manda pro Simplenote quando estiver aberto.");
  });
}
// Aba Notas (Ferramentas): só as notas GERAIS (sem projeto). As notas de projeto ficam dentro do projeto (Eduardo, 11/11/2026).
function telaNotas(embutida) {
  return `${embutida ? "" : '<button class="voltar" data-acao="voltar-hoje">‹ Hoje</button><h1>Notas</h1>'}<div class="mini">Notas gerais, sincronizadas com o Simplenote · as de projeto ficam dentro do projeto</div>
    ${blocoNotas("")}`;
}

// ---------------------------------------------------------------- leads (WhatsApp com texto pronto + "Enviei?")
const CHAVE_LEAD_AGUARDA = "dudoo_web_lead_aguarda";
const leadsLista = () => (estado.dados && estado.dados.leads) || [];
const leadsDevidos = () => leadsLista().filter((l) => l.devido).length;
const rotuloStatus = (s) => String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
// Ao cadastrar um lead pelo app: oferece já abrir o WhatsApp com a 1ª mensagem padrão (18/10/2026, Eduardo). A frase vem do Dudoo (`leads_modelo_primeira`,
// com {nome} e {tipo}); sem ela, a mesma frase embutida. O nome e o telefone saem do próprio texto colado.
const MODELO_PRIMEIRA = "Oi {nome}! Aqui é o Eduardo Schmidt, arquiteto. Vi que você solicitou contato pelo nosso anúncio sobre projeto de {tipo}. Você já tem o imóvel?";
function lerLeadDoTexto(texto) {
  const pega = (re) => { const m = String(texto || "").match(re); return m ? m[1].trim() : ""; };
  return { nome: pega(/nome\s*:\s*(.+)/i), telefone: pega(/telefone\s*:\s*(.+)/i), tipo: pega(/tipo\s+d[oa]\s+im[oó]vel\s*:\s*(.+)/i) };
}
function primeiraMensagem(lead) {
  const modelo = (estado.dados && estado.dados.leads_modelo_primeira) || MODELO_PRIMEIRA;
  return modelo.replace("{nome}", String(lead.nome || "").split(" ")[0]).replace("{tipo}", String(lead.tipo || "").toLowerCase() || "arquitetura");
}
function oferecerPrimeiraMensagem(texto) {
  const lead = lerLeadDoTexto(texto);
  if (!lead.telefone || !lead.nome) return;
  abrirFolha("Mandar a 1ª mensagem agora?", `<div class="mini" style="margin-bottom:8px">Lead enviado ao Dudoo. Quer já abrir o WhatsApp de ${esc(lead.nome)} com a mensagem padrão? (Edite se precisar.)</div><textarea class="campo" id="lead-msg" style="min-height:150px">${esc(primeiraMensagem(lead))}</textarea>`, "Abrir WhatsApp", () => {
    const msg = ($("#lead-msg").value || "").trim();
    window.open(linkWhatsapp(lead.telefone, msg), "_blank");
  });
}
function linkWhatsapp(tel, texto) {
  let n = String(tel || "").replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = "55" + n;
  return "https://wa.me/" + n + (texto ? "?text=" + encodeURIComponent(texto) : "");
}
// Proposta do lead (17/11/2026, Eduardo): na reunião de negociação, a ÚLTIMA proposta enviada ao lead — resumo + PDF. Só consulta (sem comando de escrita).
const dataCompleta = (iso) => { const [a, m, d] = String(iso || "").slice(0, 10).split("-"); return d ? `${d}/${m}/${a}` : ""; };
function blocoProposta(l) {
  const p = l.proposta;
  if (!p) return "";
  const itens = (p.itens || []).map((i) => `<div class="linha" style="justify-content:space-between;margin-top:3px"><span>${esc(i.nome)}</span><b>${brl(i.valor)}${i.per === "mensal" ? " /mês" : ""}</b></div>`).join("");
  const pdf = p.pdf || {};
  // Arquivo financeiro fica só no OneDrive do PC (regra do Eduardo): o celular não abre o PDF, só informa.
  const botaoPdf = `<div class="p" style="margin-top:6px">${pdf.estado === "so_no_pc" ? "PDF do orçamento: só no PC (arquivo financeiro fica no OneDrive)" + (pdf.nome ? "<br>" + esc(pdf.nome) : "") : "PDF ainda não gerado no Dudoo."}</div>`;
  const titulo = String(p.titulo || "").replace(/^(\S+)\s+\1\s+/, "$1 ");      // "034-26 034-26 NOME" -> "034-26 NOME"
  // Recolhida por padrão (reunião: abre só o que precisa); toque no cabeçalho expande.
  return `<details class="proposta-lead" style="border-top:1px solid var(--borda);margin-top:8px;padding-top:8px"><summary style="list-style:none;cursor:pointer"><div class="linha" style="justify-content:space-between;align-items:center"><div class="t"><b>Proposta ${esc(p.revisao || "")} · ${brl(p.total)}</b><div class="p">${esc(titulo)}</div></div>
      <span class="pill ${p.enviada ? "v" : "a"}">${esc(String(p.status || "").toUpperCase())} ▾</span></div></summary>
    <div class="mini" style="margin:6px 0">${(p.revisoes || []).length > 1 ? esc(p.revisoes.join(" → ")) : ""}${p.data ? ((p.revisoes || []).length > 1 ? " · " : "") + (p.enviada ? "enviada/atualizada em " : "atualizada em ") + dataCompleta(p.data) : ""}</div>
    ${itens}
    <div class="linha" style="justify-content:space-between;margin-top:8px;font-size:17px"><span>Total</span><b>${brl(p.total)}</b></div>
    ${(p.condicoes || []).length ? `<div class="mini" style="margin-top:8px"><b>Condições de pagamento</b></div>${p.condicoes.map((c) => `<div class="p">• ${esc(c)}</div>`).join("")}` : ""}
    ${botaoPdf}</details>`;
}
// Follow-up do lead (14/12/2026, Eduardo: "aqui não mostra nada sobre follow"): ligado/pausado, quantas mensagens já foram e a próxima com a data.
function linhaFollowup(l) {
  const f = l.followup || {};
  if (!f.estado) return `<div class="p" style="margin-top:4px">Follow-up: sem sequência ativa</div>`;
  const nome = f.tipo === "orcamento" ? "de orçamento" : "automático";
  if (f.estado === "pausado") return `<div class="p" style="margin-top:4px">Follow-up ${nome} <b>pausado</b> · ${f.enviadas} de ${f.total} enviadas</div>`;
  const hoje = new Date().toISOString().slice(0, 10);
  const quando = !f.proxima_data ? "" : f.proxima_data <= hoje ? "hoje" : "em " + dataCompleta(f.proxima_data);
  const proxima = f.proxima_numero ? ` · próxima: mensagem ${f.proxima_numero} de ${f.total} ${quando}${f.adiada ? " (adiada)" : ""}` : "";
  return `<div class="p" style="margin-top:4px">Follow-up ${nome} <b>ligado</b> · ${f.enviadas} de ${f.total} enviadas${proxima}</div>`;
}
// Pausar / retomar o follow-up automático pelo celular (14/12/2026): vira comando pro Dudoo do PC, que usa as mesmas funções da ficha.
function botaoFollowup(l) {
  const e = (l.followup || {}).estado;
  if (e === "ativo") return `<button class="btn o peq" style="margin-left:6px" data-follow-pausar="${esc(l.id)}">Pausar follow-up</button>`;
  if (e === "pausado") return `<button class="btn peq" style="margin-left:6px" data-follow-retomar="${esc(l.id)}">Retomar follow-up</button>`;
  return "";
}
function telaLeads() {
  const aguarda = ler(CHAVE_LEAD_AGUARDA, null);
  const lista = leadsLista();
  const ligados = lista.filter((l) => (l.followup || {}).estado === "ativo").length;
  const cartao = (l) => `<div class="card"><div class="linha"><div class="t"><b>${esc(l.nome)}</b><div class="p">${esc(rotuloStatus(l.status))}${l.origem ? " · " + esc(l.origem) : ""}${l.ultimo_contato ? " · último contato " + esc(l.ultimo_contato.split("-").reverse().join("/")) : " · sem contato"}</div>${linhaFollowup(l)}</div>${l.devido ? `<span class="pill c dir">MSG ${l.numero}</span>` : ""}</div>
    ${l.devido && l.texto ? `<div class="p" style="margin:6px 0">${esc(l.texto.slice(0, 160))}${l.texto.length > 160 ? "…" : ""}</div>` : ""}
    ${l.telefone ? `<button class="btn peq" data-lead-wa="${esc(l.id)}">WhatsApp${l.devido ? " com a mensagem" : ""}</button>` : '<div class="p">Sem telefone cadastrado.</div>'}${botaoFollowup(l)}${blocoProposta(l)}</div>`;
  return `<button class="voltar" data-acao="voltar-hoje">‹ Hoje</button><h1>Leads</h1><div class="mini">${lista.length} em andamento · ${leadsDevidos()} com follow-up hoje · ${ligados} com follow automático ligado</div>
    <button class="btn o atalho" data-acao="cadastro-lead">+ Cadastro de leads</button>
    ${aguarda ? `<div class="card toque" data-lead-confirmar="1"><div class="t"><b>Você enviou a mensagem para ${esc(aguarda.nome)}?</b><div class="p">Toque para confirmar e registrar o contato.</div></div></div>` : ""}
    ${lista.map(cartao).join("") || '<div class="vazio">Nenhum lead em andamento.</div>'}`;
}
function perguntarEnviei() {
  const a = ler(CHAVE_LEAD_AGUARDA, null);
  if (!a || document.getElementById("folha")) return;
  abrirFolha(`Enviou a mensagem para ${a.nome}?`, a.numero ? `<div class="p">Mensagem ${a.numero} do follow-up.</div>` : "", "Sim, enviei", () => {
    if (a.numero) comando("lead_followup_enviado", { lead_id: a.id, numero: a.numero }, () => {
      const l = leadsLista().find((x) => x.id === a.id);
      if (l) { l.devido = false; l.ultimo_contato = new Date().toISOString().slice(0, 10); l.etapa = a.numero; }
    });
    gravar(CHAVE_LEAD_AGUARDA, null);
    avisar(a.numero ? "Contato registrado." : "Ok.");
  });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && ler(CHAVE_LEAD_AGUARDA, null)) perguntarEnviei(); });

// Portal do cliente DENTRO do projeto (17/10/2026: saiu do menu de baixo): Entregas, Atividade, Acessos e Avisos só deste projeto.
function corpoPortal(p) {
  const d = estado.dados.portal || { acessos: [], atividade: [] }, abas = [["entregas", "Entregas"], ["atividade", "Atividade"], ["acessos", "Acessos"], ["aviso", "Avisos"]];
  const sub = abas.some(([k]) => k === estado.subPortal) ? estado.subPortal : "entregas";
  let corpo;
  if (sub === "acessos") {
    corpo = (d.acessos || []).filter((a) => a.projeto === p.codigo).map((a) => `<div class="card"><div class="linha"><div class="t"><b>${esc(a.cliente)}</b><div class="p">${esc(a.quando)}${a.total ? ` · ${a.total} acessos` : ""}</div></div>${a.novo ? '<span class="pill v dir">NOVO</span>' : a.parado ? '<span class="pill c dir">PARADO</span>' : ""}</div></div>`).join("") || '<div class="vazio">Nenhum acesso recente neste projeto.</div>';
  } else if (sub === "aviso") {
    corpo = `<h2 class="sec">Avisar o cliente</h2><div class="card"><textarea class="campo" id="aviso-texto" placeholder="Escreva o aviso para o portal…"></textarea><button class="btn" data-acao="publicar-aviso" data-projeto="${esc(p.id)}">Publicar no portal</button></div>`;
  } else if (sub === "atividade") {
    corpo = (d.atividade || []).filter((a) => String(a.detalhe || "").startsWith(p.codigo)).map((a) => `<div class="card"><div class="linha"><div class="t">${esc(a.titulo)}<div class="p">${esc(a.detalhe)}</div></div><span class="pill ${a.tipo} dir"></span></div></div>`).join("") || '<div class="vazio">Nenhuma atividade recente neste projeto.</div>';
  } else {
    corpo = blocoEntregas(p);
  }
  return `<div class="seg">${abas.map(([k, n]) => `<button data-subportal="${k}" class="${sub === k ? "on" : ""}">${n}</button>`).join("")}</div>${corpo}`;
}

const MESES_NOME = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const rotuloMes = (m) => { const [a, n] = String(m).split("-"); return `${MESES_NOME[Number(n) - 1] || m} ${a}`; };

// Despesa composta (fatura de cartão): toque em "Ver o que tem dentro" abre a lista das compras/parcelas que somam o valor.
estado.compostasAbertas = estado.compostasAbertas || {};
const chaveComposta = (x, mes) => `${x.id || x.descricao}|${mes}`;
function blocoItensComposta(x, mes) {
  const itens = x.itens || [];
  if (!itens.length) return "";
  const k = chaveComposta(x, mes), aberta = !!estado.compostasAbertas[k];
  const lista = aberta ? `<div class="composta-itens">${itens.map((i) => `<div class="composta-item"><div class="t">${esc(i.descricao)}${i.parcela ? ` <span class="p">(${esc(i.parcela)})</span>` : ""}<div class="p">${dataBr(i.venc)}</div></div><span class="val">${brl(i.valor)}</span></div>`).join("")}</div>` : "";
  return `<button class="expandir" data-composta="${esc(k)}" aria-expanded="${aberta}">${aberta ? "▴ Esconder" : "▾ Ver o que tem dentro"} · ${itens.length} ${itens.length === 1 ? "item" : "itens"}</button>${lista}`;
}

function telaFinanceiro() {
  if (!estado.liberado) {
    return `<div class="bloqueio"><h1>Financeiro</h1><div class="mini">Protegido por Face ID.</div><button class="btn" data-acao="liberar">Liberar com Face ID</button></div>`;
  }
  const F = estado.dados.financeiro, c = F[estado.fin];
  const meses = F.meses, mes = meses.includes(estado.mes) ? estado.mes : (meses.includes(F.mes_atual) ? F.mes_atual : meses[0]);
  estado.mes = mes;
  const idx = meses.indexOf(mes), dadosMes = c.por_mes[mes] || { a_receber: [], a_pagar: [] };
  const aberta = (x) => x.status !== "paga" && x.status !== "recebida";
  const soma = (l, f) => l.filter((x) => !x.fora_resumo && f(x)).reduce((s, x) => s + x.valor, 0);
  const subs = [["receber", "A receber"], ["pagar", "A pagar"], ["projecao", "Projeção"]];
  let corpo = "";
  if (estado.finSub === "projecao") {
    corpo = (c.projecao.map((m) => `<div class="card"><div class="linha"><div class="t"><b>${esc(m.mes)}</b><div class="p">Entradas ${brl(m.entradas)} · Saídas ${brl(m.saidas)}</div></div><span class="val dir" style="color:${m.entradas >= m.saidas ? "var(--verde)" : "var(--verm)"}">${brl(m.entradas - m.saidas)}</span></div></div>`).join("")) || '<div class="vazio">Sem projeção para este escopo.</div>';
  } else {
    const lista = estado.finSub === "receber" ? dadosMes.a_receber : dadosMes.a_pagar;
    corpo = lista.map((x) => {
      const fechada = !aberta(x);
      const pend = x.id && estado.fila.some((i) => i.status === "pendente" && i.payload.conta_id === x.id);
      const semBaixa = estado.fin === "pessoal" && estado.finSub === "pagar" && x.grupo === "gilberto";   // Contas Gilberto: só consulta
      const podeBaixar = x.id && !fechada && !semBaixa;
      const rotuloData = x.status === "vencida" ? "Venceu" : fechada ? (estado.finSub === "receber" ? "Recebida" : "Paga") : "Vence";
      const podeDesfazer = x.id && fechada && !semBaixa;
      return `<div class="card ${fechada ? "fechada" : ""} ${pend ? "pendente" : ""}"><div class="linha"><div class="t"><b>${esc(x.descricao)}</b><div class="p"><span style="color:${x.status === "vencida" ? "var(--verm)" : "inherit"}">${rotuloData} ${dataBr(fechada && x.baixa_em ? x.baixa_em : x.venc)}</span>${x.projeto ? " · " + esc(x.projeto) : ""}${pend ? " · aguardando o Dudoo" : ""}${x.fora_resumo ? " · fora do total" : ""}</div></div><span class="val dir">${brl(x.valor)}</span></div>
        ${blocoItensComposta(x, mes)}
        ${fechada ? `<div class="rodape-baixa"><div class="p">✓ Baixa registrada</div>${podeDesfazer ? `<button class="desfaz" data-desfazer="${esc(x.id)}" aria-label="Desfazer baixa" title="Desfazer baixa">↶</button>` : ""}</div>` : podeBaixar ? `<button class="acao" data-baixa="${esc(x.id)}">✓ ${estado.finSub === "receber" ? (x.rt ? "Marcar recebida" : "Dar baixa") : "Marcar paga"}</button>` : `<div class="p">${semBaixa ? "Conta de terceiro: só consulta." : x.grupo === "cartoes" ? "Fatura estimada: baixa pelo Dudoo." : ""}</div>`}</div>`;
    }).join("") || `<div class="vazio">Nada em ${esc(rotuloMes(mes))}.</div>`;
  }
  return `<h1>Financeiro</h1>
    <div class="seg"><button data-fin="escritorio" class="${estado.fin === "escritorio" ? "on" : ""}">Escritório</button><button data-fin="pessoal" class="${estado.fin === "pessoal" ? "on" : ""}">Pessoal</button></div>
    <div class="mes"><button data-mes="-1" ${idx <= 0 ? "disabled" : ""} aria-label="Mês anterior">‹</button><div><b>${esc(rotuloMes(mes))}</b>${mes === F.mes_atual ? '<span class="mini"> · mês atual</span>' : ""}</div><button data-mes="1" ${idx >= meses.length - 1 ? "disabled" : ""} aria-label="Próximo mês">›</button></div>
    <div class="kpis"><div class="kpi"><small>A receber</small><strong>${brl(soma(dadosMes.a_receber, aberta))}</strong><small>Recebido ${brl(soma(dadosMes.a_receber, (x) => !aberta(x)))}</small></div>
      <div class="kpi"><small>A pagar</small><strong>${brl(soma(dadosMes.a_pagar, aberta))}</strong><small>Pago ${brl(soma(dadosMes.a_pagar, (x) => !aberta(x)))}</small></div></div>
    <div class="seg">${subs.map(([k, n]) => `<button data-finsub="${k}" class="${estado.finSub === k ? "on" : ""}">${n}</button>`).join("")}</div>${corpo}
    ${estado.finSub === "receber" ? '<button class="fab" data-acao="nova-receber">+ Conta a receber</button>' : estado.finSub === "pagar" ? '<button class="fab" data-acao="nova-pagar">+ Conta a pagar</button>' : ""}`;
}

function textoConexao() {
  const c = cfg();
  if (c.chave) return "Conectado com a chave deste aparelho" + (c.pareadoEm ? ` (pareado em ${DudooPareamento.dataCompleta(c.pareadoEm)})` : "");
  return "Aparelho desconectado do Dudoo: faça um novo pareamento com o código";
}

function blocoConexao() {
  return `<div class="p" style="margin:0 0 6px"><b>Conectar com código.</b> No Dudoo do computador, abra Configurações → App no celular → Adicionar dispositivo e digite aqui o código de 8 caracteres (vale 5 minutos e só funciona uma vez).</div>
    <label for="cfg-nome-aparelho" style="display:block;font-size:12.5px;color:var(--texto2);margin-top:10px">Nome do aparelho</label>
    <input class="campo" id="cfg-nome-aparelho" type="text" autocomplete="off" maxlength="40" value="${esc(DudooPareamento.nomeSugerido(navigator.userAgent, navigator.maxTouchPoints))}" placeholder="Ex.: iPad do escritório" style="margin-top:0">
    <label for="cfg-codigo" style="display:block;font-size:12.5px;color:var(--texto2);margin-top:10px">Código</label>
    <input class="campo" id="cfg-codigo" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="12" placeholder="ABCD 2345" style="margin-top:0;letter-spacing:.15em;text-transform:uppercase">
    <button class="btn" data-acao="parear-codigo">Conectar com código</button>`;
}

// Ferramentas (18/10/2026): o mesmo menu do Dudoo do computador — Ferramentas → Geral · Notas · Quadro. Regra: toda tela do app segue o menu e a sub-aba do PC.
const SUBS_FERRAMENTAS = [["geral", "Ponto"], ["notas", "Notas"], ["quadro", "Quadro"]];
function telaFerramentas() {
  const sub = estado.subFerr || "geral";
  const menu = `<div class="seg">${SUBS_FERRAMENTAS.map(([k, nome]) => `<button class="${sub === k ? "on" : ""}" data-sub-ferr="${k}">${nome}${k === "notas" && novasNotas() ? ` · ${novasNotas()}` : ""}</button>`).join("")}</div>`;
  if (sub === "quadro" && typeof telaQuadroLista !== "function") garantirQuadroJs();
  const corpo = sub === "notas" ? telaNotas(true) : sub === "quadro" ? (typeof telaQuadroLista === "function" ? telaQuadroLista() : '<div class="vazio">Carregando o Quadro…</div>') : telaMais();
  return `<h1>Ferramentas</h1>${menu}${corpo}`;
}

// Notificações push (23/11/2026): o motor e as categorias vêm do Dudoo (núcleo padrão); aqui só ativar/desativar e as preferências.
function prefPush() { return ler(CHAVE_PUSH_PREF, { categorias: {}, silencio: {} }); }
function blocoNotificacoes() {
  const sit = estado.pushSit || { suportado: false, instalado: false, inscrito: false, permissao: "default" };
  const push = (estado.dados && estado.dados.push) || {};
  if (estado.demo) return '<div class="card"><div class="p" style="margin:0">Conecte o app ao Dudoo para ativar os avisos.</div></div>';
  // As escolhas (quais avisos receber e o silêncio) aparecem SEMPRE; o que falta pra os avisos chegarem fica explicado no topo (24/11/2026).
  let topo;
  if (!sit.suportado) topo = '<div class="p" style="margin:0 0 8px">Este navegador não oferece notificações. No iPhone, use o app da Tela de Início (iOS 16.4 ou mais novo).</div>';
  else if (!sit.instalado) topo = '<div class="p" style="margin:0 0 8px">Para receber avisos, adicione o Dudoo Web à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra por lá.</div>';
  else if (!push.chave_publica) topo = '<div class="p" style="margin:0 0 8px">O Dudoo ainda não preparou as notificações. Abra o Dudoo no computador (versão atualizada) e toque em Atualizar. Já dá pra escolher os avisos abaixo.</div>';
  else if (!sit.inscrito) topo = '<div class="p" style="margin:0 0 8px">Receba aviso quando o cliente aprovar, comentar, chegar um lead, cair um recebimento e mais. Os avisos saem com o Dudoo aberto no computador e nunca mostram valores.</div><button class="btn" data-acao="push-ativar" style="margin-bottom:10px">Ativar avisos</button>';
  else topo = '<div class="p" style="margin:0 0 8px">Avisos ativos neste aparelho. A escolha vale depois que o Dudoo aplicar (até 15 min).</div>';
  const m = DudooPush.mesclar(push, prefPush());
  const linhas = m.categorias.map((c) => `<div class="linha"><div class="t">${esc(c.rotulo)}</div><button class="btn ${c.ligada ? "" : "o"} peq" data-push-cat="${esc(c.id)}">${c.ligada ? "Ligado" : "Desligado"}</button></div>`).join("");
  const s = m.silencio || {};
  const rodape = sit.inscrito ? '<button class="btn o" data-acao="push-desativar" style="margin-top:10px">Desativar neste aparelho</button>' : "";
  return `<div class="card">${topo}${linhas}
    <div class="linha" style="margin-top:10px"><div class="t">Silêncio${s.ativo ? ` das ${esc(s.de)} às ${esc(s.ate)}` : ""}</div><button class="btn ${s.ativo ? "" : "o"} peq" data-acao="push-silencio">${s.ativo ? "Ligado" : "Desligado"}</button></div>
    ${s.ativo ? `<div class="linha"><input class="campo" id="push-de" type="time" value="${esc(s.de || "22:00")}" style="margin:0"><input class="campo" id="push-ate" type="time" value="${esc(s.ate || "07:00")}" style="margin:0"><button class="btn o peq" data-acao="push-horario">Salvar</button></div>` : ""}
    ${rodape}</div>`;
}
function guardarPrefPush(parcial) {
  const atual = prefPush();
  const novo = { categorias: { ...atual.categorias, ...(parcial.categorias || {}) }, silencio: { ...atual.silencio, ...(parcial.silencio || {}) } };
  gravar(CHAVE_PUSH_PREF, novo);
  comando("preferencias_push", parcial, null);
}

function telaMais() {
  const ponto = estado.dados.usuario.ponto === "dentro";
  return `<h2 class="sec">Ponto</h2><div class="card"><div class="linha"><div class="t">${ponto ? "Você está com o ponto aberto" : "Ainda não bateu o ponto"}</div></div><button class="btn" data-acao="ponto">${ponto ? "Registrar saída" : "Registrar entrada"}</button></div>`;
}

// Configurações em aba própria (07/12/2026, Eduardo: "as configurações estão dentro de ferramentas, não faz sentido"), como no app do Lite.
function telaConfig() {
  return `<h1>Configurações</h1>
    <h2 class="sec">Conexão com o Dudoo</h2><div class="card"><div class="p" style="margin:0 0 8px">${estado.demo ? "Modo demonstração (dados de exemplo)." : textoConexao() + (estado.ultimaAtualizacao ? " · atualizado às " + estado.ultimaAtualizacao : "")}${estado.erroConexao ? " · " + esc(estado.erroConexao) : ""}${pendentes() ? ` · ${pendentes()} ação(ões) aguardando envio` : ""}</div>
      ${cfg().chave && !estado.demo ? `<details class="reconectar"><summary class="p" style="margin:0;color:var(--texto2)">Reconectar / trocar aparelho</summary><div style="margin-top:8px">${blocoConexao()}</div></details>` : blocoConexao()}</div>
    ${blocoEnvios()}
    <h2 class="sec">Notificações</h2>${blocoNotificacoes()}
    <h2 class="sec">Sobre</h2><div class="card"><div class="p" style="margin:0">Dudoo Web versão ${VERSAO_WEB_TEXTO} (v${VERSAO_WEB}) · ${VERSAO_WEB_DATA} · Adicione à Tela de Início para abrir como app. <button class="btn o peq" data-atualizar-app="1">Atualizar app</button></div></div>`;
}

function semConexao() { return !DudooPareamento.temCredencial(cfg()); }

function telaEntrada() {
  const aviso = cfg().revogada ? `<div class="card pendente" style="margin-top:14px"><div class="p" style="margin:0">${esc(DudooPareamento.mensagemDeEntrada(cfg(), estado.erroConexao))}</div></div>` : "";
  return `<div class="bloqueio"><h1>Dudoo Arq</h1><div class="mini">Aplicativo particular. Para entrar neste aparelho, digite o código de pareamento.</div>${aviso}
    <div class="card" style="margin-top:18px;text-align:left">${blocoConexao()}</div></div>`;
}

function telaSemDados() {
  if (semConexao() || cfg().revogada) return telaEntrada();
  return `<div class="bloqueio"><h1>Sem dados ainda</h1><div class="mini">${esc(estado.erroConexao || "Conecte o app ao Dudoo.")}</div>
    <button class="btn" data-acao="atualizar">Tentar de novo</button>
    <div class="card" style="margin-top:18px;text-align:left">${blocoConexao()}</div></div>`;
}

function desenhar() {
  if (!estado.dados) { $("#app").innerHTML = telaSemDados(); desenharAbas(); return; }
  if (!notasVistasEm()) marcarNotasVistas();             // 1ª vez: o que já existe não conta como "nova"
  const telas = { hoje: telaHoje, projetos: telaProjetos, ideias: telaIdeias, financeiro: telaFinanceiro, ferramentas: telaFerramentas, config: telaConfig, mais: telaConfig, notas: telaFerramentas, leads: telaLeads };
  const y = window.scrollY;
  $("#app").innerHTML = telas[estado.aba]();
  desenharAbas();
  window.scrollTo(0, y);
  if (estado.aba === "ideias") ligarLeque();
  if (estado.aba === "projetos" && estado.projeto && estado.subProjeto === "cronograma") montarCronograma();
}

// ---------------------------------------------------------------- ideias (Central de Conteúdo) — leque "de cinema"
const NOMES_FORMATO = { feed: "Feed", carrossel: "Carrossel", reels: "Reels", stories: "Stories", site: "Site / Blog", faq: "FAQ" };
estado.captura = { formatos: [], texto: "", imagens: [], link: "", mostrarLink: false };
estado.alvoImagem = "";
estado.leque = { escopo: "semana", indice: 0 };
const conteudo = () => (estado.dados && estado.dados.conteudo) || { semana: [], ideias: [], contadores: {}, formatos: [] };
const listaDoLeque = () => (estado.leque.escopo === "semana" ? conteudo().semana : conteudo().ideias.filter((i) => i.situacao === "solta" || i.situacao === "aceita"));

function cartaoLeque(i, n) {
  const feita = i.situacao === "arquivada", aceita = i.situacao === "aceita";
  const chips = Object.keys(NOMES_FORMATO).map((k) =>
    `<button class="chip${(i.formatos || []).includes(k) ? " on" : ""}" data-formato="${k}" data-ideia="${esc(i.id)}">${NOMES_FORMATO[k]}</button>`).join("");
  return `<div class="carta${feita ? " feita-c" : ""}" data-n="${n}">
    <div><span class="pill c">${esc(i.serie || "Sem série")}</span>${i.prioridade === "alta" ? ' <span class="pill a">alta</span>' : ""}</div>
    ${i.aviso ? `<div><span class="pill v">${esc(i.aviso)}</span></div>` : ""}
    <h3>${esc(i.titulo)}</h3>
    ${i.miniatura ? `<div class="mini-caixa"><img class="mini-ideia" src="${i.miniatura}" alt="">${i.video ? '<span class="mini-video">▶ vídeo</span>' : ""}${(i.imagens || 0) > 1 ? `<span class="mini-video">${i.imagens} imagens</span>` : ""}</div>` : ""}
    <div class="chips">${chips}</div>
    <div class="carta-acoes">${feita ? '<span class="pill v">concluída</span>' : `
      <button class="btn peq" data-ideia-acao="aceitar" data-ideia="${esc(i.id)}">${aceita ? "Aceita ✓" : "Aceitar"}</button>
      <button class="btn o peq" data-ideia-acao="executado" data-ideia="${esc(i.id)}">Executado</button>
      <button class="btn o peq" data-ideia-acao="adiar" data-ideia="${esc(i.id)}">Adiar</button>
      <button class="btn o peq" data-ideia-acao="descartar" data-ideia="${esc(i.id)}">Descartar</button>
      <button class="btn o peq" data-ideia-acao="imagem" data-ideia="${esc(i.id)}">+ Imagem</button>`}${(i.midias || []).length ? `
      <button class="btn o peq" data-ideia-acao="baixar" data-ideia="${esc(i.id)}">Baixar · ${i.midias.length}</button>` : ""}</div></div>`;
}

const ROTULO_TIPO_POST = { feed: "Feed", stories: "Stories", reels: "Reels" };
const ROTULO_STATUS_POST = { rascunho: "Rascunho", planejado: "Planejado", agendado: "Agendado", processando: "Publicando…", publicado: "Publicado", falha: "Falhou" };
const COR_STATUS_POST = { publicado: "v", agendado: "a", processando: "a", falha: "r", planejado: "c", rascunho: "c" };
const postsMarketing = () => (estado.dados && estado.dados.marketing && estado.dados.marketing.posts) || [];

function subMenuMarketing() {
  const sub = estado.subMkt || "ideias", n = postsMarketing().filter((p) => p.status !== "publicado").length;
  return `<div class="seg"><button class="${sub === "ideias" ? "on" : ""}" data-sub-mkt="ideias">Ideias</button>
    <button class="${sub === "posts" ? "on" : ""}" data-sub-mkt="posts">Posts · ${n}</button></div>`;
}

// Posts planejados (calendário do Marketing): agrupados por dia; toque abre a edição (legenda, dia e hora).
function telaPosts() {
  const posts = postsMarketing(), hoje = new Date().toISOString().slice(0, 10);
  const grupos = posts.reduce((m, p) => { (m[p.data] = m[p.data] || []).push(p); return m; }, {});
  const dias = Object.keys(grupos).sort();
  const cartao = (p) => `<div class="card toque" data-post="${esc(p.id)}"><div class="linha">${p.miniatura ? `<img class="mini-banco" src="${p.miniatura}" alt="">` : ""}
    <div class="t"><b>${esc(p.titulo || (p.legenda || "").split("\n")[0] || "(sem título)")}</b>
    <div class="p">${esc(ROTULO_TIPO_POST[p.tipo] || p.tipo)} · ${esc(p.hora || "sem hora")}${p.projeto ? " · " + esc(p.projeto) : ""}${p.erro ? ` · <span style="color:var(--verm)">${esc(p.erro)}</span>` : ""}</div></div>
    <span class="pill ${COR_STATUS_POST[p.status] || "c"} dir">${esc(ROTULO_STATUS_POST[p.status] || p.status)}</span></div></div>`;
  return `<h1>Marketing</h1>${subMenuMarketing()}
    <div class="mini" style="margin:8px 0 4px">${posts.filter((p) => p.status !== "publicado").length} post(s) a publicar nos próximos dias · toque num post pra editar</div>
    ${dias.map((dia) => `<h2 class="sec">${dia === hoje ? "Hoje" : esc(dataBr(dia))} · ${grupos[dia].length}</h2>${grupos[dia].map(cartao).join("")}`).join("") || '<div class="vazio">Nenhum post planejado pros próximos dias.</div>'}`;
}

function fotosDoPost(p) {
  const fotos = p.fotos && p.fotos.length ? p.fotos : (p.miniatura ? [{ u: p.miniatura, v: false }] : []);
  if (!fotos.length) return p.midias ? `<div class="mini" style="margin:6px 0">${p.midias} mídia(s) neste post (a prévia só aparece quando o arquivo está no computador).</div>` : "";
  return `<div class="fotos-post">${fotos.map((f) => `<div class="foto-post"><img src="${f.u}" alt="">${f.v ? '<span class="mini-video">▶</span>' : ""}</div>`).join("")}</div>`
    + (p.midias > fotos.length ? `<div class="mini">Mostrando ${fotos.length} de ${p.midias}.</div>` : "");
}

function editarPost(id) {
  const p = postsMarketing().find((x) => x.id === id);
  if (!p) return;
  if (!p.editavel) {
    abrirFolha(p.status === "publicado" ? "Post publicado" : "Post do calendário antigo",
      `<div class="p" style="margin:8px 0">${esc(ROTULO_TIPO_POST[p.tipo] || p.tipo)} · ${esc(dataBr(p.data))} ${esc(p.hora || "")}</div>
       ${fotosDoPost(p)}<div class="card" style="white-space:pre-wrap">${esc(p.legenda || "(sem legenda)")}</div>
       <div class="p">${p.status === "publicado" ? "Já foi publicado: não dá mais pra alterar." : "Este post vem do calendário antigo do Feed: dá pra ver aqui, mas só se edita no Dudoo do computador."}</div>`,
      "Fechar", () => true);
    return;
  }
  const campos = `<div class="p" style="margin:6px 0">${esc(ROTULO_TIPO_POST[p.tipo] || p.tipo)} · ${esc(ROTULO_STATUS_POST[p.status] || p.status)}${p.midias ? ` · ${p.midias} mídia(s)` : ""}</div>
    ${fotosDoPost(p)}<label class="rot">Legenda</label><textarea class="campo" id="po-legenda" style="min-height:140px">${esc(p.legenda || "")}</textarea>
    <label class="rot">Dia</label><input class="campo" id="po-data" type="date" value="${esc(p.data || "")}">
    <label class="rot">Hora (opcional)</label><input class="campo" id="po-hora" type="time" value="${esc(p.hora || "")}">
    <button class="btn o" id="po-tirar" style="margin-top:12px">Tirar do calendário</button>`;
  abrirFolha("Editar post", campos, "Salvar", () => {
    const legenda = $("#po-legenda").value, data = $("#po-data").value || "", hora = $("#po-hora").value || "";
    if (!data) { avisar("Escolha o dia do post."); return false; }
    comando("editar_post", { id: p.id, legenda, data, hora }, () => { p.legenda = legenda; p.data = data; p.hora = hora; });
    avisar("Alteração enviada. O Dudoo do computador aplica assim que estiver aberto.");
  });
  const tirar = document.getElementById("po-tirar");
  if (tirar) tirar.addEventListener("click", () => {
    comando("desprogramar_post", { id: p.id }, () => { const lista = postsMarketing(), i = lista.indexOf(p); if (i >= 0) lista.splice(i, 1); });
    fecharFolha();
    avisar("Post tirado do calendário (vira rascunho no Dudoo do computador).");
  });
}

function telaIdeias() {
  if ((estado.subMkt || "ideias") === "posts") return telaPosts();
  const c = conteudo(), ct = c.contadores || {}, lista = listaDoLeque();
  const todas = c.ideias.filter((i) => i.situacao !== "arquivada");
  const captura = Object.keys(NOMES_FORMATO).map((k) =>
    `<button class="chip${estado.captura.formatos.includes(k) ? " on" : ""}" data-cap-formato="${k}">${NOMES_FORMATO[k]}</button>`).join("");
  return `<h1>Marketing</h1>${subMenuMarketing()}<div class="mini">${ct.ideias || 0} ideias · ${ct.planejados || 0} planejadas · ${ct.em_producao || 0} em produção · ${ct.publicados || 0} publicadas</div>
    <div class="card" style="margin-top:12px"><textarea class="campo" id="ideia-texto" style="margin-top:0;min-height:74px" placeholder="Acabou de ter uma ideia? Escreva ou dite aqui…">${esc(estado.captura.texto)}</textarea>
      <div class="cap-barra">
        <button class="cap-ic" data-acao="cap-mic" aria-label="Ditar"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0M12 17v4"/></svg></button>
        <button class="cap-ic" data-acao="cap-foto" aria-label="Imagem"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-2h6l2 2h3v11H4Z"/><circle cx="12" cy="13" r="3.2"/></svg></button>
        <button class="cap-ic${estado.captura.mostrarLink || estado.captura.link ? " on" : ""}" data-acao="cap-link" aria-label="Link"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg></button>
        <input type="file" id="ideia-arquivo" accept="image/*" multiple hidden><input type="file" id="ideia-arquivo-card" accept="image/*" hidden>
      </div>
      ${estado.captura.mostrarLink || estado.captura.link ? `<input class="campo" id="ideia-link" inputmode="url" placeholder="Cole o link (matéria, post, referência)" value="${esc(estado.captura.link)}">` : ""}
      ${estado.captura.imagens.length ? `<div class="cap-fotos">${estado.captura.imagens.map((im, n) =>
        `<div class="cap-foto"><img src="${im}" alt=""><button data-acao="cap-remover" data-n="${n}" aria-label="Remover">×</button></div>`).join("")}</div>` : ""}
      <div class="chips" style="margin-top:8px">${captura}</div><button class="btn" data-acao="guardar-ideia">Guardar ideia</button></div>
    <div class="seg"><button class="${estado.leque.escopo === "semana" ? "on" : ""}" data-escopo="semana">Da semana · ${c.concluidos || 0}/${c.total || 0}</button>
      <button class="${estado.leque.escopo === "todas" ? "on" : ""}" data-escopo="todas">Todas abertas</button></div>
    ${lista.length ? `<div class="leque"><div class="trilho" id="trilho">${lista.map(cartaoLeque).join("")}</div></div>
      <div class="pontos" id="pontos">${lista.map((_, n) => `<i data-n="${n}"></i>`).join("")}</div>` : '<div class="vazio">Nenhuma ideia ainda. Anote a primeira acima, sem organizar agora.</div>'}
    <h2 class="sec">Banco de ideias · ${todas.length}</h2>
    ${todas.map((i) => `<div class="card"><div class="linha">${i.miniatura ? `<img class="mini-banco" src="${i.miniatura}" alt="">` : ""}<div class="t"><b>${esc(i.titulo)}</b><div class="p">${esc(i.serie || "Sem série")}${(i.formatos || []).length ? " · " + i.formatos.map((f) => NOMES_FORMATO[f] || f).join(", ") : ""}</div></div>
      <span class="pill ${i.situacao === "aceita" ? "v" : i.situacao === "adiada" ? "a" : "c"}">${esc(i.situacao)}</span></div></div>`).join("") || '<div class="vazio">O banco está vazio.</div>'}`;
}

// Leque: scroll horizontal com snap; cada carta escala, gira e desfoca conforme a distância do centro.
function ligarLeque() {
  const trilho = $("#trilho"); if (!trilho) return;
  const cartas = [...trilho.querySelectorAll(".carta")];
  const centro = () => trilho.scrollLeft + trilho.clientWidth / 2;
  const marcarPontos = () => document.querySelectorAll("#pontos i").forEach((p, n) => p.classList.toggle("on", n === estado.leque.indice));
  const aplicar = () => {
    let melhor = 0, menor = 1e9;
    cartas.forEach((el, n) => {
      const c = el.offsetLeft + el.offsetWidth / 2, d = (c - centro()) / el.offsetWidth;     // ±1 = uma carta de distância
      const ad = Math.min(Math.abs(d), 2);
      el.style.transform = `perspective(900px) rotateY(${(-d * 28).toFixed(1)}deg) scale(${(1 - ad * 0.14).toFixed(3)}) translateZ(${(-ad * 40).toFixed(0)}px)`;
      el.style.opacity = Math.max(0.35, 1 - ad * 0.38).toFixed(2);
      el.style.filter = ad > 0.35 ? `blur(${Math.min(ad * 2.2, 4).toFixed(1)}px)` : "none";
      el.style.zIndex = String(10 - Math.round(ad * 3));
      if (Math.abs(d) < menor) { menor = Math.abs(d); melhor = n; }
    });
    if (melhor !== estado.leque.indice) { estado.leque.indice = melhor; marcarPontos(); }
  };
  trilho.addEventListener("scroll", () => requestAnimationFrame(aplicar), { passive: true });
  const alvo = cartas[Math.min(estado.leque.indice, cartas.length - 1)];
  if (alvo) trilho.scrollLeft = alvo.offsetLeft - (trilho.clientWidth - alvo.offsetWidth) / 2;
  aplicar();
  marcarPontos();
}

// Foto do iPhone é grande: reduz pra caber num comando (limite do item no Wix ~500 KB) — 1280 px, JPEG, abaixo de ~330 KB.
function comprimirImagem(arquivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = () => {
      let lado = 1280, q = 0.74, saida = "";
      for (let t = 0; t < 6; t++) {
        const f = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * f)); c.height = Math.max(1, Math.round(img.height * f));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        saida = c.toDataURL("image/jpeg", q);
        if (saida.length * 0.75 < 330000) break;
        lado = Math.round(lado * 0.8); q = Math.max(0.5, q - 0.06);
      }
      URL.revokeObjectURL(url); resolve(saida);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("imagem")); };
    img.src = url;
  });
}

// Baixar as fotos/vídeo do card pra postar do celular (03/11/2026): tenta o menu Compartilhar do iOS (Salvar imagem/vídeo, Instagram direto);
// se o navegador não deixar (CORS), abre o link direto do Dropbox, onde dá pra segurar a imagem e salvar.
async function baixarMidia(url, nome) {
  try {
    const arquivo = new File([await (await fetch(url)).blob()], nome);
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) { await navigator.share({ files: [arquivo] }); return; }
  } catch (erro) { if (erro && erro.name === "AbortError") return; }
  window.open(url, "_blank", "noopener");
}

function abrirMidias(id) {
  const c = conteudo(), i = c.semana.concat(c.ideias).find((x) => x.id === id), m = (i && i.midias) || [];
  if (!m.length) { avisar("Este card não tem mídia pra baixar."); return; }
  let fotos = 0;
  const botoes = m.map((x, n) => `<button class="btn o" data-baixar-midia="${esc(id)}|${n}">${x.v ? "▶ Vídeo" : `Foto ${++fotos}`} · ${esc(x.n)}</button>`).join("");
  abrirFolha(`Baixar · ${i.titulo}`, `<div class="mini" style="margin:4px 0">Toque pra salvar no aparelho ou mandar direto pro Instagram.</div>${botoes}`, "Fechar", () => true);
}

function acaoIdeia(id, acao) {
  if (acao === "baixar") { abrirMidias(id); return; }
  if (acao === "imagem") {
    estado.alvoImagem = id;
    const campo = $("#ideia-arquivo-card"); if (campo) { campo.value = ""; campo.click(); }
    return;
  }
  const c = conteudo();
  if (!c.ideias.concat(c.semana).some((i) => i.id === id)) return;
  comando("acao_ideia", { ideia_id: id, acao }, () => {
    const listas = [c.semana, c.ideias];
    if (acao === "aceitar") listas.forEach((l) => l.forEach((i) => { if (i.id === id) i.situacao = "aceita"; }));
    else if (acao === "executado") {
      listas.forEach((l) => l.forEach((i) => { if (i.id === id) i.situacao = "arquivada"; }));
      c.concluidos = c.semana.filter((i) => i.situacao === "arquivada").length;
    } else { c.semana = c.semana.filter((i) => i.id !== id); c.ideias = c.ideias.filter((i) => i.id !== id); c.total = c.semana.length; }
  });
  avisar({ aceitar: "Ideia aceita.", executado: "Marcada como executada.", adiar: "Ideia adiada.", descartar: "Ideia descartada." }[acao]);
}


// ---------------------------------------------------------------- obra: cronograma e orçamento (17/10/2026)
// O desenho do cronograma é o MESMO do portal do cliente (cronograma.js, gerado por tools/gerar_cronograma_dudoo_web.py).
const projetoAtual = () => ((estado.dados && estado.dados.projetos) || []).find((x) => x.id === estado.projeto);
const hojeISO = () => new Date().toISOString().slice(0, 10);
const brCompleta = (iso) => { const [a, m, d] = String(iso || "").slice(0, 10).split("-"); return d ? `${d}/${m}/${a}` : "—"; };

function blocoEntregas(p) {
  const lista = p.entregas || [];
  if (!lista.length) return `<h2 class="sec">Entregas publicadas</h2><div class="vazio">Nenhuma entrega publicada no portal (ou o Dudoo aberto no computador ainda não é a versão que envia a lista).</div>`;
  const dias = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(iso + "T12:00")) / 86400000));
  const rotulo = { cliente: "cliente", tecnico: "engenheiro/fornecedor" };
  const situacao = (e) => e.st === "aprovado" ? '<span class="pill v">Aprovado</span>' : e.st === "revisao_pedida" ? '<span class="pill a">Revisão pedida</span>'
    : e.requer && e.publico.includes("cliente") ? `<span class="pill a">Aguardando${e.em ? ` há ${dias(e.em)} d` : ""}</span>` : '<span class="pill">Só consulta</span>';
  const linha = (e) => { const miolo = `<div class="linha"><div class="t"><b>${esc(e.nome)}</b><div class="p">${[e.cat, e.em ? brCompleta(e.em) : "", e.publico.map((x) => rotulo[x] || x).join(" + ")].filter(Boolean).map(esc).join(" · ")}</div>
      ${e.st === "revisao_pedida" && e.obs ? `<div class="p" style="margin-top:4px">“${esc(e.obs)}”</div>` : ""}</div>${situacao(e)}</div>`;
    return e.link ? `<a class="card toque" style="display:block;color:inherit;text-decoration:none" href="${esc(e.link)}" target="_blank" rel="noopener">${miolo}</a>` : `<div class="card">${miolo}</div>`; };
  return `<h2 class="sec">Entregas publicadas · ${lista.length}</h2>${lista.map(linha).join("")}<div class="mini">Toque para abrir no Dropbox. Aprovar e publicar continua no Dudoo.</div>`;
}

function corpoCronograma(p) {
  if (!p.cronograma) return '<div class="vazio">Sem cronograma por aqui: o projeto ainda não tem um no Dudoo, ou o Dudoo aberto no computador é de uma versão que ainda não envia o cronograma.</div>';
  return `<div class="cg-moldura"><div id="cg-caixa"></div></div><div class="mini" style="margin-top:8px">Toque numa etapa para ajustar % executado, datas e duração. O Dudoo grava quando estiver aberto.</div>`;
}

function montarCronograma() {
  const p = projetoAtual(), caixa = $("#cg-caixa");
  if (!p || !p.cronograma || !caixa || !window.CronogramaObra) return;
  window.__cgAoEtapa = (_id, etapaId, nome) => abrirEtapa(etapaId, nome);
  window.CronogramaObra.montar(caixa, p.id, p.cronograma);
}

function abrirEtapa(etapaId, nome) {
  const p = projetoAtual(), l = p && p.cronograma && p.cronograma.linhas.find((x) => x.id === etapaId);
  if (!l) return;
  const pend = estado.fila.some((i) => i.status === "pendente" && i.payload.etapa_id === etapaId);
  const campos = `<div class="mini">${esc(nome || l.nome)} · previsto ${brCompleta(l.inicio)} → ${brCompleta(l.fim)}${pend ? " · alteração aguardando o Dudoo" : ""}</div>
    <label class="rot">% executado: <b id="e-prog-v">${Number(l.progresso) || 0}%</b></label>
    <input type="range" id="e-prog" min="0" max="100" step="5" value="${Number(l.progresso) || 0}" style="width:100%" oninput="document.getElementById('e-prog-v').textContent=this.value+'%'">
    <label class="rot">Início previsto <span class="mini">(passa a data fixa; as etapas que dependem dela se ajustam)</span></label><input class="campo" id="e-ini" type="date" value="${esc(l.inicio || "")}">
    <label class="rot">Duração (dias úteis)</label><input class="campo" id="e-dur" type="number" inputmode="numeric" min="1" value="${Number(l.dias_uteis) || 1}">
    <label class="rot">Início real</label><input class="campo" id="e-ri" type="date" value="${esc(l.real_inicio || "")}">
    <label class="rot">Término real</label><input class="campo" id="e-rf" type="date" value="${esc(l.real_fim || "")}">`;
  abrirFolha("Ajustar etapa", campos, "Salvar", () => {
    const novo = { prog: Number($("#e-prog").value), ini: $("#e-ini").value, dur: Number($("#e-dur").value), ri: $("#e-ri").value, rf: $("#e-rf").value };
    const payload = { projeto: p.codigo, etapa_id: etapaId };
    if (novo.prog !== (Number(l.progresso) || 0)) payload.progresso = novo.prog;
    if (novo.ini && novo.ini !== l.inicio) payload.data_inicio = novo.ini;
    if (novo.dur && novo.dur !== (Number(l.dias_uteis) || 1)) payload.duracao_dias = novo.dur;
    if (novo.ri !== (l.real_inicio || "")) payload.data_inicio_real = novo.ri;
    if (novo.rf !== (l.real_fim || "")) payload.data_fim_real = novo.rf;
    if (novo.ri && novo.rf && novo.rf < novo.ri) { avisar("O término real não pode ser antes do início real."); return false; }
    if (Object.keys(payload).length === 2) { avisar("Nada mudou."); return false; }
    comando("cronograma_etapa", payload, () => {
      if (payload.progresso !== undefined) { l.progresso = payload.progresso; if (payload.progresso >= 100 && !l.real_fim) l.real_fim = hojeISO(); }
      if ("data_inicio_real" in payload) l.real_inicio = payload.data_inicio_real;
      if ("data_fim_real" in payload) l.real_fim = payload.data_fim_real;
    });
    avisar(payload.data_inicio || payload.duracao_dias ? "Enviado. O Dudoo recalcula as datas quando estiver aberto." : "Enviado ao Dudoo.");
  });
}

const FILTROS_OBRA = [["todos", "Todos"], ["faltam", "Falta comprar"], ["contratados", "Contratados"]];
const FALTAM = ["A cotar", "Cotação solicitada", "Cotado"], FECHADOS = ["Contratado", "Concluído"];

function corpoObra(p) {
  const o = p.orcamento;
  if (!o) return '<div class="vazio">Sem orçamento por aqui: o projeto ainda não tem um no Dudoo, ou o Dudoo aberto no computador é de uma versão que ainda não envia o orçamento.</div>';
  const filtro = estado.filtroObra || "todos";
  const passa = (i) => filtro === "todos" || (filtro === "faltam" ? FALTAM.includes(i.st) : FECHADOS.includes(i.st));
  const pill = (st) => `<span class="pill ${FECHADOS.includes(st) ? "v" : FALTAM.includes(st) ? "a" : ""}">${esc(st)}</span>`;
  const porCat = {};
  o.itens.filter(passa).forEach((i) => { (porCat[i.cat || "Sem categoria"] = porCat[i.cat || "Sem categoria"] || []).push(i); });
  const cats = Object.keys(porCat).map((c) => {
    const lista = porCat[c], soma = lista.reduce((t, i) => t + (FECHADOS.includes(i.st) && i.contr ? i.contr : i.orc), 0);
    return `<details class="card obra-cat"${filtro !== "todos" ? " open" : ""}><summary><b>${esc(c)}</b><span class="val dir">${brl(soma)}</span><div class="p">${lista.length} ${lista.length === 1 ? "item" : "itens"}</div></summary>
      ${lista.map((i) => `<div class="linha obra-item" data-obra-item="${esc(i.id)}"><div class="t">${esc(i.nome)}<div class="p">${[i.amb, i.forn, i.qtd ? `${String(i.qtd).replace(".", ",")} ${i.un || ""}`.trim() : ""].filter(Boolean).map(esc).join(" · ")} ${pill(i.st)}${i.prazo ? ` · ${esc(i.prazo)}` : ""}</div></div>
        <span class="val dir">${brl(FECHADOS.includes(i.st) && i.contr ? i.contr : i.orc)}</span></div>`).join("")}</details>`;
  }).join("");
  return `<div class="kpis"><div class="kpi"><small>Orçado</small><strong>${brl(o.total_orcado)}</strong><small>${o.faltam} falta(m) comprar</small></div>
    <div class="kpi"><small>Contratado</small><strong>${brl(o.total_contratado)}</strong><small>Pago ${brl(o.total_pago)} · saldo ${brl(o.saldo)}</small></div></div>
    <select class="campo" id="obra-filtro">${FILTROS_OBRA.map(([k, n]) => `<option value="${k}" ${k === filtro ? "selected" : ""}>${n}</option>`).join("")}</select>
    ${o.itens_omitidos ? '<div class="vazio">Os itens deste orçamento só aparecem no Dudoo (a foto ficou pesada demais).</div>' : cats || '<div class="vazio">Nenhum item neste filtro.</div>'}<div class="mini" style="margin-top:8px">Toque num item para mudar a situação, o valor ou o prazo.</div>`;
}

function abrirItemObra(itemId) {
  const p = projetoAtual(), i = p && p.orcamento && p.orcamento.itens.find((x) => x.id === itemId);
  if (!i) return;
  const pend = estado.fila.some((x) => x.status === "pendente" && x.payload.item_id === itemId);
  const opcoes = p.orcamento.situacoes.map((s) => `<option value="${esc(s)}" ${s === i.st ? "selected" : ""}>${esc(s)}</option>`).join("");
  const campos = `<div class="mini">${esc(i.nome)}${pend ? " · alteração aguardando o Dudoo" : ""}</div>
    <label class="rot">Situação</label><select class="campo" id="o-st">${opcoes}</select>
    <label class="rot">Valor orçado (total, R$)</label><input class="campo" id="o-orc" inputmode="decimal" data-mascara="dinheiro" value="${i.orc ? String(i.orc).replace(".", ",") : ""}">
    <label class="rot">Quantidade</label><input class="campo" id="o-qtd" inputmode="decimal" value="${i.qtd != null ? String(i.qtd).replace(".", ",") : ""}">
    <label class="rot">Valor contratado (total, R$) <span class="mini">— só ao marcar Contratado</span></label><input class="campo" id="o-contr" inputmode="decimal" data-mascara="dinheiro" value="${i.contr ? String(i.contr).replace(".", ",") : ""}">
    <label class="rot">Prazo de entrega</label><input class="campo" id="o-prazo" value="${esc(i.prazo || "")}" placeholder="Ex.: 30 dias úteis">
    <label class="rot">Fornecedor</label><input class="campo" id="o-forn" value="${esc(i.forn || "")}">
    <label class="rot">Motivo <span class="mini">— só ao marcar "Não comprar agora"</span></label><input class="campo" id="o-motivo">`;
  abrirFolha("Item do orçamento", campos, "Salvar", () => {
    const st = $("#o-st").value, payload = { projeto: p.codigo, item_id: itemId };
    const orc = numeroBr($("#o-orc").value), qtd = numeroBr($("#o-qtd").value), contr = numeroBr($("#o-contr").value);
    if (st !== i.st) payload.status = st;
    if (!Number.isNaN(orc) && orc !== (i.orc || 0)) payload.valor_orcado = orc;
    if (!Number.isNaN(qtd) && qtd !== Number(i.qtd)) payload.quantidade = qtd;
    if ($("#o-prazo").value.trim() !== (i.prazo || "")) payload.prazo_entrega = $("#o-prazo").value.trim();
    if ($("#o-forn").value.trim() !== (i.forn || "")) payload.fornecedor = $("#o-forn").value.trim();
    if (st === "Contratado" && st !== i.st) {
      if (Number.isNaN(contr) || contr <= 0) { avisar("Informe o valor contratado."); return false; }
      payload.valor_contratado = contr;
    }
    if (payload.status === "Não comprar agora" && $("#o-motivo").value.trim()) payload.motivo = $("#o-motivo").value.trim();
    if (Object.keys(payload).length === 2) { avisar("Nada mudou."); return false; }
    comando("orcamento_item", payload, () => {
      if (payload.status) i.st = payload.status;
      if (payload.valor_orcado !== undefined) i.orc = payload.valor_orcado;
      if (payload.quantidade !== undefined) i.qtd = payload.quantidade;
      if (payload.valor_contratado !== undefined) i.contr = payload.valor_contratado;
      if (payload.prazo_entrega !== undefined) i.prazo = payload.prazo_entrega;
      if (payload.fornecedor !== undefined) i.forn = payload.fornecedor;
    });
    avisar("Enviado ao Dudoo. Os totais atualizam quando ele gravar.");
  });
}

// ---------------------------------------------------------------- ações
document.addEventListener("click", async (e) => {
  const q = (s) => e.target.closest(s);
  const d = estado.dados;
  let el;
  if ((el = q("[data-aba]"))) { estado.aba = el.dataset.aba; estado.projeto = null; desenhar(); window.scrollTo(0, 0); if (estado.aba === "financeiro" && !estado.liberado) liberarFinanceiro(); return; }
  if ((el = q("[data-aba-ir]"))) {
    estado.aba = el.dataset.abaIr;
    if (estado.aba === "notas") { estado.aba = "ferramentas"; estado.subFerr = "notas"; marcarNotasVistas(); }
    else if (estado.aba === "mais") { estado.aba = "config"; }
    desenhar(); window.scrollTo(0, 0); return;
  }
  if ((el = q("[data-sub-ferr]"))) { estado.subFerr = el.dataset.subFerr; if (estado.subFerr === "notas") marcarNotasVistas(); desenhar(); return; }
  if ((el = q("[data-quadro-apagar]"))) {
    const id = el.dataset.quadroApagar;
    const rasc = rascunhos().find((x) => x.local_id === id), enviado = rasc && (rasc.enviado_em || !rasc.pendente);
    if (confirm(enviado ? "Apagar este desenho aqui e no Dudoo do computador?" : "Apagar este desenho do iPhone?")) {
      gravarRascunhos(rascunhos().filter((x) => x.local_id !== id));
      if (enviado) comando("apagar_quadro", { local_id: id }, null);             // o mesmo quadro some do Dudoo (só os que o celular mandou)
      desenhar();
    }
    return;
  }
  if ((el = q("[data-quadro-abrir]"))) { if (typeof abrirQuadro === "function") abrirQuadro(el.dataset.quadroAbrir); return; }
  if ((el = q("[data-arquivado]"))) { estado.arquivado = el.dataset.arquivado; desenhar(); window.scrollTo(0, 0); return; }
  if ((el = q("[data-ir-projeto]"))) { estado.aba = "projetos"; estado.projeto = el.dataset.irProjeto; estado.subProjeto = "resumo"; estado.subPortal = "entregas"; desenhar(); window.scrollTo(0, 0); return; }
  if ((el = q("[data-projeto]"))) { estado.projeto = el.dataset.projeto; estado.subProjeto = "resumo"; estado.subPortal = "entregas"; desenhar(); window.scrollTo(0, 0); return; }
  if ((el = q("[data-subprojeto]"))) { estado.subProjeto = el.dataset.subprojeto; desenhar(); return; }
  if ((el = q("[data-obra-item]"))) { abrirItemObra(el.dataset.obraItem); return; }
  if ((el = q("[data-levar]"))) { abrirLevar(el.dataset.levar); return; }
  if ((el = q("[data-copiar-nota]"))) {
    const nota = todasNotas().find((x) => x.id === el.dataset.copiarNota);
    const campo = $("#nota-ed");                                           // na folha de edição copia o que está no campo agora
    copiarTexto(campo && el.closest("#folha") ? campo.value : String((nota && nota.texto) || ""));
    return;
  }
  if ((el = q("[data-fixar-nota]"))) {
    e.preventDefault();
    const nota = todasNotas().find((x) => x.id === el.dataset.fixarNota);
    if (nota) { const fixar = !nota.fixada; comando("fixar_nota", { nota_id: nota.id, fixada: fixar }, () => { nota.fixada = fixar; }); }
    return;
  }
  if ((el = q("[data-nota-editar]"))) { abrirNota(el.dataset.notaEditar); return; }
  if ((el = q("[data-subportal]"))) { estado.subPortal = el.dataset.subportal; desenhar(); return; }
  if ((el = q("[data-fin]"))) { estado.fin = el.dataset.fin; desenhar(); return; }
  if ((el = q("[data-mes]"))) {
    const m = estado.dados.financeiro.meses, i = m.indexOf(estado.mes) + Number(el.dataset.mes);
    if (i >= 0 && i < m.length) { estado.mes = m[i]; desenhar(); }
    return;
  }
  if ((el = q("[data-finsub]"))) { estado.finSub = el.dataset.finsub; desenhar(); return; }
  if ((el = q("[data-dia-check]"))) {
    const id = el.dataset.diaCheck, lista = d.hoje.dia || [], t = lista.find((x) => x.id === id);
    if (!t) return;
    if (id.startsWith("novo-")) { avisar("Aguarde: o Dudoo ainda vai gravar essa tarefa."); return; }
    comando("concluir_no_dia", { tarefa_id: id, feita: !t.feita }, () => { t.feita = !t.feita; });
    return;
  }
  if ((el = q("[data-dia-tirar]"))) {
    const id = el.dataset.diaTirar, lista = d.hoje.dia || [], t = lista.find((x) => x.id === id);
    if (!t || id.startsWith("novo-")) return;
    comando("tirar_do_dia", { tarefa_id: id }, () => { lista.splice(lista.indexOf(t), 1); });
    return;
  }
  if ((el = q("[data-tarefa-hoje]"))) {
    const id = el.dataset.tarefaHoje, lista = d.hoje.tarefas || [], t = lista.find((x) => x.id === id);
    if (!t) return;
    if (id.startsWith("novo-")) { avisar("Aguarde: o Dudoo ainda vai gravar essa tarefa."); return; }
    comando("concluir_tarefa", { tarefa_id: id, feita: true }, () => {
      lista.splice(lista.indexOf(t), 1);
      (d.projetos || []).forEach((p) => p.tarefas.forEach((x) => { if (x.id === id) x.feita = true; }));
    });
    return;
  }
  if ((el = q("[data-tarefa]"))) {
    const p = d.projetos.find((x) => x.id === estado.projeto), t = p && p.tarefas.find((x) => x.id === el.dataset.tarefa);
    if (t) comando("concluir_tarefa", { projeto: p.id, tarefa_id: t.id, feita: !t.feita }, () => { t.feita = !t.feita; });
    return;
  }
  if ((el = q("[data-composta]"))) { const k = el.dataset.composta; estado.compostasAbertas[k] = !estado.compostasAbertas[k]; desenhar(); return; }
  if ((el = q("[data-baixa]"))) {
    const pm = d.financeiro[estado.fin].por_mes[estado.mes] || { a_receber: [], a_pagar: [] };
    const lista = estado.finSub === "receber" ? pm.a_receber : pm.a_pagar, c = lista.find((x) => x.id === el.dataset.baixa);
    if (!c) return;
    const receber = estado.finSub === "receber", escopo = estado.fin, hoje = new Date().toISOString().slice(0, 10);
    const tipo = receber ? (c.rt ? "marcar_rt_recebida" : "marcar_conta_receber_recebida") : "marcar_conta_pagar_paga";
    const contas = d.financeiro.contas || [];
    // As mesmas perguntas do "Marcar pago" do Dudoo: de qual conta, data do pagamento e valor pago (pode diferir do lançado).
    const campos = `<label class="rot">${receber ? "Em qual conta caiu o recebimento?" : "De qual conta foi o pagamento?"}</label>
      <select class="campo" id="f-conta"><option value="">Não informar</option>${contas.map((n) => `<option>${esc(n)}</option>`).join("")}</select>
      <label class="rot">${receber ? "Data do recebimento" : "Data do pagamento"}</label><input class="campo" id="f-data" type="date" value="${hoje}">
      <label class="rot">${receber ? "Valor recebido (R$)" : "Valor pago (R$) — pode ser diferente do lançado"}</label>
      <input class="campo" id="f-valor" inputmode="decimal" data-mascara="dinheiro" value="${esc(c.valor.toFixed(2).replace(".", ","))}">`;
    abrirFolha(`${receber ? (c.rt ? "Marcar recebida" : "Dar baixa") : "Marcar paga"} — ${c.descricao}`, campos, "Confirmar baixa", () => {
      const data = ($("#f-data").value || hoje), conta = $("#f-conta").value, valor = numeroBr($("#f-valor").value);
      if (!(valor > 0)) { avisar("Valor inválido."); return false; }
      const difere = Math.abs(valor - c.valor) > 0.005;
      comando(tipo, { conta_id: c.id, projeto: c.projeto || "", escopo, grupo: c.grupo || "", data, conta_origem: conta, valor_pago: difere ? valor : 0 },
        () => { c.status = receber ? "recebida" : "paga"; c.baixa_em = data; });
      avisar("Baixa registrada. O Dudoo aplica assim que estiver aberto.");
    });
    return;
  }
  if ((el = q("[data-desfazer]"))) {
    const pm = d.financeiro[estado.fin].por_mes[estado.mes] || { a_receber: [], a_pagar: [] };
    const receber = estado.finSub === "receber", lista = receber ? pm.a_receber : pm.a_pagar, c = lista.find((x) => x.id === el.dataset.desfazer);
    if (!c) return;
    const natureza = receber ? (c.rt ? "rt" : "receber") : "pagar";
    if (!confirm(`Desfazer a baixa de "${c.descricao}"? Isso apaga a data, a conta e o valor pagos registrados.`)) return;
    comando("desfazer_baixa", { conta_id: c.id, projeto: c.projeto || "", escopo: estado.fin, grupo: c.grupo || "", natureza, confirmado: true },
      () => { c.status = (c.venc && c.venc < new Date().toISOString().slice(0, 10)) ? "vencida" : "aberta"; c.baixa_em = ""; });
    avisar("Baixa desfeita. O Dudoo aplica assim que estiver aberto.");
    return;
  }
  if ((el = q("[data-lead-wa]"))) {
    const l = leadsLista().find((x) => x.id === el.dataset.leadWa);
    if (l) { gravar(CHAVE_LEAD_AGUARDA, { id: l.id, nome: l.nome, numero: l.devido ? l.numero : 0 }); window.open(linkWhatsapp(l.telefone, l.devido ? l.texto : ""), "_blank"); }
    return;
  }
  if ((el = q("[data-follow-pausar]")) || (el = q("[data-follow-retomar]"))) {
    const pausar = el.hasAttribute("data-follow-pausar"), id = el.dataset.followPausar || el.dataset.followRetomar;
    comando(pausar ? "lead_followup_pausar" : "lead_followup_retomar", { lead_id: id }, () => {
      const l = leadsLista().find((x) => x.id === id);
      if (l) l.followup = { ...(l.followup || {}), estado: pausar ? "pausado" : "ativo" };
    });
    avisar(pausar ? "Follow-up pausado." : "Follow-up retomado.");
    return;
  }
  if (q("[data-lead-confirmar]")) { perguntarEnviei(); return; }
  if ((el = q("[data-precisa]"))) {
    const item = d.hoje.precisa.find((x) => x.id === el.dataset.precisa);
    if (item && item.tipo === "lead") { estado.aba = "leads"; desenhar(); window.scrollTo(0, 0); }
    else if (item && item.projeto) { estado.aba = "projetos"; estado.projeto = item.projeto; estado.subProjeto = "resumo"; desenhar(); }
    else if (item && item.tipo === "pagar") { estado.aba = "financeiro"; estado.finSub = "pagar"; desenhar(); if (!estado.liberado) liberarFinanceiro(); }
    return;
  }
  if ((el = q("[data-sub-mkt]"))) { estado.subMkt = el.dataset.subMkt; desenhar(); return; }
  if ((el = q("[data-post]"))) { editarPost(el.dataset.post); return; }
  if ((el = q("[data-escopo]"))) { estado.leque.escopo = el.dataset.escopo; estado.leque.indice = 0; desenhar(); return; }
  if ((el = q("[data-cap-formato]"))) {
    const t = $("#ideia-texto"); if (t) estado.captura.texto = t.value;
    const k = el.dataset.capFormato, l = estado.captura.formatos, i = l.indexOf(k);
    if (i >= 0) l.splice(i, 1); else l.push(k);
    desenhar(); return;
  }
  if ((el = q("[data-formato]"))) {
    const id = el.dataset.ideia, k = el.dataset.formato, c = conteudo();
    comando("alternar_formato_ideia", { ideia_id: id, formato: k }, () => {
      [c.semana, c.ideias].forEach((l) => l.forEach((i) => {
        if (i.id !== id) return;
        i.formatos = i.formatos || [];
        const p = i.formatos.indexOf(k);
        if (p >= 0) i.formatos.splice(p, 1); else i.formatos.push(k);
      }));
    });
    return;
  }
  if ((el = q("[data-baixar-midia]"))) {
    const [id, n] = el.dataset.baixarMidia.split("|"), c = conteudo(), i = c.semana.concat(c.ideias).find((x) => x.id === id), m = i && i.midias && i.midias[Number(n)];
    if (m) baixarMidia(m.u, m.n);
    return;
  }
  if ((el = q("[data-ideia-acao]"))) { acaoIdeia(el.dataset.ideia, el.dataset.ideiaAcao); return; }
  if ((el = q("[data-push-cat]"))) {
    const id = el.dataset.pushCat, atual = DudooPush.mesclar((d && d.push) || {}, prefPush()).categorias.find((c) => c.id === id);
    guardarPrefPush({ categorias: { [id]: !(atual && atual.ligada) } });
    return;
  }
  if ((el = q("[data-acao]"))) {
    const a = el.dataset.acao;
    if (a === "reenviar-envio") { reenviarEnvio(el.dataset.id); return; }
    if (a === "atualizar") { await carregar(true); await enviarFila(); desenhar(); avisar(estado.demo ? "Modo demonstração." : "Atualizado."); }
    else if (a === "push-ativar") {
      try {
        const inscricao = await DudooPush.ativar((d.push || {}).chave_publica);
        comando("registrar_push", { inscricao, aparelho: DudooPareamento.nomeSugerido(navigator.userAgent, navigator.maxTouchPoints) }, null);
        estado.pushSit = await DudooPush.situacao(); desenhar();
        avisar("Avisos ativados. O Dudoo confirma no próximo ciclo (até 15 min).");
      } catch (erro) { avisar(String(erro.message || erro)); }
    }
    else if (a === "push-desativar") {
      const endpoint = await DudooPush.desativar();
      if (endpoint) comando("remover_push", { endpoint }, null);
      estado.pushSit = await DudooPush.situacao(); desenhar(); avisar("Avisos desativados neste aparelho.");
    }
    else if (a === "push-silencio") { const s = DudooPush.mesclar(d.push || {}, prefPush()).silencio || {}; guardarPrefPush({ silencio: { ativo: !s.ativo } }); }
    else if (a === "push-horario") { guardarPrefPush({ silencio: { de: ($("#push-de") || {}).value || "22:00", ate: ($("#push-ate") || {}).value || "07:00" } }); avisar("Horário de silêncio salvo."); }
    else if (a === "voltar") { estado.projeto = null; desenhar(); }
    else if (a === "voltar-arquivado") { estado.arquivado = null; desenhar(); }
    else if (a === "arquivados") { estado.arquivadosAbertos = !estado.arquivadosAbertos; desenhar(); }
    else if (a === "voltar-hoje") { estado.aba = "hoje"; desenhar(); }
    else if (a === "nova-nota") {
      const fixo = el.dataset.codNota || "";
      const opcoes = `<option value="">Sem projeto</option>` + d.projetos.map((p) => `<option value="${esc(p.codigo)}" ${p.codigo === fixo ? "selected" : ""}>${esc(p.codigo)} ${esc(p.nome)}</option>`).join("");
      abrirFolha("Nova nota", `<select class="campo" id="nota-projeto" style="margin-top:0">${opcoes}</select><textarea class="campo" id="nota-texto" placeholder="Escreva a nota…" style="min-height:200px"></textarea>`, "Salvar nota", () => {
        const texto = ($("#nota-texto").value || "").trim(), codigo = $("#nota-projeto").value || "";
        if (!texto) { avisar("Escreva a nota antes de salvar."); return false; }
        const proj = d.projetos.find((x) => x.codigo === codigo);
        const completo = proj ? `${proj.codigo} ${proj.nome}\n${texto}` : texto;
        const nova = { id: "novo-" + Date.now(), titulo: completo.split("\n")[0].slice(0, 80), texto: completo, projeto: codigo, atualizado: new Date().toISOString(), pendente: true };
        comando("criar_nota", { texto, projeto: codigo, local_id: nova.id }, () => { d.notas.unshift(nova); });
        avisar("Nota guardada. Vai pro Simplenote quando o Dudoo estiver aberto.");
      });
    }
    else if (a === "cap-mic") {
      const t = $("#ideia-texto"); if (t) t.focus();
      avisar("Toque no microfone do teclado do iPhone para ditar.");
    }
    else if (a === "cap-foto") { const campo = $("#ideia-arquivo"); if (campo) { campo.value = ""; campo.click(); } }
    else if (a === "cap-link") {
      const t = $("#ideia-texto"); if (t) estado.captura.texto = t.value;
      estado.captura.mostrarLink = !estado.captura.mostrarLink; desenhar();
      setTimeout(() => { const l = $("#ideia-link"); if (l) l.focus(); }, 50);
    }
    else if (a === "cap-remover") {
      const t = $("#ideia-texto"); if (t) estado.captura.texto = t.value;
      estado.captura.imagens.splice(Number(el.dataset.n), 1); desenhar();
    }
    else if (a === "guardar-ideia") {
      let texto = (($("#ideia-texto") || {}).value || "").trim();
      const link = (($("#ideia-link") || {}).value || estado.captura.link || "").trim();
      const imagens = estado.captura.imagens.slice();
      if (!texto && link) texto = link;
      if (!texto && imagens.length) texto = "Ideia com imagem";
      if (!texto) { avisar("Escreva a ideia antes de guardar."); return; }
      const corpo = link && texto !== link ? texto + String.fromCharCode(10) + link : texto;
      const nova = { id: "novo-" + Date.now(), titulo: texto.split(String.fromCharCode(10))[0].slice(0, 90), serie: "", prioridade: "normal",
        situacao: "solta", formatos: estado.captura.formatos.slice(), projeto: "", pecas: [], criado_em: new Date().toISOString().slice(0, 10),
        origem: "iphone", miniatura: imagens[0] || "" };
      const c = conteudo();
      comando("criar_ideia", { texto: corpo, formatos: nova.formatos, local_id: nova.id }, () => { c.ideias.unshift(nova); c.contadores.ideias = (c.contadores.ideias || 0) + 1; });
      imagens.forEach((im, n) => comando("anexar_imagem_ideia", { local_id: nova.id, imagem: im, ordem: n }));
      estado.captura = { formatos: [], texto: "", imagens: [], link: "", mostrarLink: false };
      avisar(imagens.length ? "Ideia e imagem guardadas. O Dudoo recebe assim que estiver aberto." : "Ideia guardada. O Dudoo recebe assim que estiver aberto.");
    }
    else if (a === "liberar") liberarFinanceiro();
    else if (a === "ponto") { const dentro = d.usuario.ponto === "dentro"; comando("ponto", { tipo: dentro ? "saida" : "entrada" }, () => { d.usuario.ponto = dentro ? "fora" : "dentro"; }); avisar(dentro ? "Saída registrada." : "Entrada registrada."); }
    else if (a === "publicar-aviso") {
      const texto = ($("#aviso-texto") || {}).value || "", projeto = el.dataset.projeto || ($("#aviso-projeto") || {}).value || estado.projeto;
      if (!texto.trim()) { avisar("Escreva o aviso antes de publicar."); return; }
      comando("publicar_aviso", { projeto, texto: texto.trim() });
      avisar("Aviso enviado para publicação no portal.");
      if ($("#aviso-texto")) $("#aviso-texto").value = "";
    } else if (a === "cadastro-lead") {
      // Cadastro de leads (18/10/2026): cola o texto que a agência manda ("Novo Lead Cadastrado! Nome: … Telefone: …") e o Dudoo cadastra como o atalho "Cadastre o lead:".
      abrirFolha("Cadastro de leads", `<label class="rot">Texto do lead (cole como a agência mandou)</label><textarea class="campo" id="lead-texto" style="min-height:240px" placeholder="🎉 Novo Lead Cadastrado! 🎉&#10;Nome: …&#10;Telefone: …&#10;Tipo do Imóvel: …&#10;Tamanho (m²): …&#10;Localização: …&#10;Criativo: …"></textarea><div class="mini">O Dudoo do computador cadastra o lead quando estiver aberto.</div>`, "Cadastrar lead", () => {
        const texto = ($("#lead-texto").value || "").trim();
        if (!texto) { avisar("Cole o texto do lead."); return false; }
        if (!/nome\s*:/i.test(texto)) { avisar('Não achei a linha "Nome:" no texto.'); return false; }
        comando("cadastrar_lead", { texto });
        avisar("Lead enviado. O Dudoo cadastra quando estiver aberto.");
        setTimeout(() => oferecerPrimeiraMensagem(texto), 250);        // a folha atual fecha ao confirmar; a oferta abre logo depois
      });
    } else if (a === "quadro-novo") {
      const q = novoRascunho(); abrirQuadro(q.local_id);
    } else if (a === "assinatura") {
      abrirAssinatura();
    } else if (a === "quadro-planta") {
      escolherPlanta();
    } else if (a === "dia-puxar") {
      const cands = d.hoje.puxar || [];
      if (!cands.length) { avisar("Nada pra puxar: tudo já está na lista de hoje."); return; }
      const grupos = ["Metas da semana", "Fila", "Tarefas", "Projetos"];
      const corpo = grupos.map((g) => {
        const itens = cands.filter((c) => c.grupo === g);
        return itens.length ? `<div class="p" style="margin:10px 0 2px"><b>${esc(g)}</b> · ${itens.length}</div>` + itens.map((c) =>
          `<label class="linha" style="gap:10px;padding:6px 0"><input type="checkbox" data-puxar="${esc(c.id)}"><span class="t">${esc(c.titulo)}<span class="p" style="display:block">${esc([c.rotulo, c.prazo ? "até " + dataBr(c.prazo) : ""].filter(Boolean).join(" · "))}</span></span></label>`).join("") : "";
      }).join("");
      abrirFolha("Puxar pra hoje", `<div style="max-height:55vh;overflow:auto">${corpo}</div>`, "Puxar pra hoje", () => {
        const ids = Array.from(document.querySelectorAll("#folha [data-puxar]:checked")).map((x) => x.dataset.puxar);
        if (!ids.length) { avisar("Marque ao menos um item."); return false; }
        comando("puxar_para_dia", { ids }, () => {
          d.hoje.dia = d.hoje.dia || [];
          cands.filter((c) => ids.includes(c.id)).forEach((c) => d.hoje.dia.push({ id: c.id, titulo: c.titulo, feita: false, origem: c.rotulo || c.grupo, atraso: 0, urgente: false, prazo: c.prazo }));
          d.hoje.puxar = cands.filter((c) => !ids.includes(c.id));
        });
        avisar(`${ids.length} item(ns) na lista de hoje. O Dudoo grava assim que estiver aberto.`);
      });
    } else if (a === "nova-tarefa") {
      const hoje = new Date().toISOString().slice(0, 10);
      const projetos = (d.projetos || []).filter((p) => p.estado === "ativo")
        .map((p) => `<option value="${esc(p.codigo)}" ${p.id === estado.projeto ? "selected" : ""}>${esc(p.codigo)} ${esc(p.nome)}</option>`).join("");
      const campos = `<label class="rot">Tarefa</label><input class="campo" id="t-titulo" placeholder="Ex.: Ligar para o fornecedor" autocomplete="off">
        <label class="rot">Projeto</label><select class="campo" id="t-projeto"><option value="">Sem projeto</option>${projetos}</select>
        <label class="rot">Prazo (opcional)</label>
        <div class="linha" style="gap:8px;margin-top:8px"><button class="btn o" type="button" id="t-prazo-hoje">Hoje</button><button class="btn o" type="button" id="t-prazo-amanha">Amanhã</button></div>
        <input class="campo" id="t-prazo" type="date" style="min-width:0;max-width:100%;box-sizing:border-box">
        <label class="rot" style="display:flex;align-items:center;gap:10px;margin-top:14px"><input type="checkbox" id="t-no-dia" style="width:22px;height:22px"> Entrar na lista de hoje</label>`;
      abrirFolha("Nova tarefa", campos, "Criar", () => {
        const titulo = ($("#t-titulo").value || "").trim(), codigo = $("#t-projeto").value || "", prazo = $("#t-prazo").value || "", noDia = !!$("#t-no-dia").checked;
        if (!titulo) { avisar("Escreva a tarefa."); return false; }
        const proj = d.projetos.find((x) => x.codigo === codigo);
        const nova = { id: "novo-" + Date.now(), titulo, feita: false, prazo };
        comando("criar_tarefa", { titulo, projeto: codigo, prazo, no_dia: noDia, local_id: nova.id }, () => {
          if (proj) proj.tarefas.unshift(nova);
          if (noDia) { d.hoje.dia = d.hoje.dia || []; d.hoje.dia.push({ id: nova.id, titulo, feita: false, origem: codigo || "Tarefa", atraso: 0, urgente: false, prazo }); }
          d.hoje.tarefas = d.hoje.tarefas || [];
          d.hoje.tarefas.unshift({ id: nova.id, titulo, projeto: codigo, prazo, atrasada: !!prazo && prazo < hoje });
        });
        avisar(proj ? `Tarefa criada em ${proj.codigo}. O Dudoo grava assim que estiver aberto.` : "Tarefa criada. O Dudoo grava assim que estiver aberto.");
      });
      const dataIso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      $("#t-prazo-hoje").onclick = () => { $("#t-prazo").value = dataIso(new Date()); };
      $("#t-prazo-amanha").onclick = () => { const x = new Date(); x.setDate(x.getDate() + 1); $("#t-prazo").value = dataIso(x); };
      $("#t-no-dia").onchange = (e) => { if (e.target.checked && !$("#t-prazo").value) $("#t-prazo").value = dataIso(new Date()); };
      setTimeout(() => { const t = $("#t-titulo"); if (t) t.focus(); }, 60);
    } else if (a === "nova-receber" || a === "nova-pagar") {
      const receber = a === "nova-receber", escopo = estado.fin, hoje = new Date().toISOString().slice(0, 10);
      const pedeProjeto = receber && escopo === "escritorio";
      const projetos = (d.projetos || []).map((p) => `<option value="${esc(p.codigo)}" ${p.id === estado.projeto ? "selected" : ""}>${esc(p.codigo)} ${esc(p.nome)}</option>`).join("");
      const campos = `${pedeProjeto ? `<label class="rot">Projeto</label><select class="campo" id="n-projeto">${projetos}</select>` : ""}
        <label class="rot">Descrição</label><input class="campo" id="n-desc" placeholder="${receber ? "Ex.: Honorários — parcela 2" : "Ex.: Conta de luz"}">
        <label class="rot">Valor (R$)</label><input class="campo" id="n-valor" inputmode="decimal" data-mascara="dinheiro" placeholder="0,00">
        <label class="rot">Vencimento${receber ? "" : " (da 1ª parcela)"}</label><input class="campo" id="n-venc" type="date" value="${hoje}">
        ${receber ? "" : `<label class="rot">Parcelas (1 = à vista)</label><input class="campo" id="n-parcelas" type="number" inputmode="numeric" min="1" max="60" value="1">
        <div class="mini">O valor acima é o de CADA parcela. As outras vencem no mesmo dia dos meses seguintes.</div>
        ${escopo === "pessoal" ? `<label class="rot">Débito automático em conta</label><select class="campo" id="n-banco"><option value="">Não tem</option>${(d.financeiro.contas || []).map((c) => `<option>${esc(c)}</option>`).join("")}</select>` : ""}`}`;
      abrirFolha(`${receber ? "Nova conta a receber" : "Nova conta a pagar"} · ${escopo === "pessoal" ? "Pessoal" : "Escritório"}`, campos, "Criar", () => {
        const descricao = ($("#n-desc").value || "").trim(), valor = numeroBr($("#n-valor").value), venc = $("#n-venc").value;
        const projeto = pedeProjeto ? ($("#n-projeto").value || "") : "";
        if (!descricao) { avisar("Escreva a descrição."); return false; }
        if (!(valor > 0)) { avisar("Valor inválido."); return false; }
        if (!venc) { avisar("Escolha o vencimento."); return false; }
        const parcelas = receber ? 1 : Math.max(1, Math.min(60, parseInt(($("#n-parcelas") || {}).value, 10) || 1));
        const banco = !receber && $("#n-banco") ? $("#n-banco").value : "";
        const nova = { id: "novo-" + Date.now(), descricao, valor, venc, status: venc < hoje ? "vencida" : "aberta", projeto };
        comando(receber ? "criar_conta_receber" : "criar_conta_pagar", { descricao, valor, vencimento: venc, projeto, escopo, local_id: nova.id, parcelas, banco_debito: banco }, () => {
          for (let i = 0; i < parcelas; i++) {
            const dia = somarMeses(venc, i), pm = d.financeiro[escopo].por_mes[dia.slice(0, 7)];
            const item = parcelas > 1 ? { ...nova, id: `${nova.id}-${i + 1}`, descricao: `${descricao} (Parcela ${i + 1}/${parcelas})`, venc: dia, status: dia < hoje ? "vencida" : "aberta" } : nova;
            if (pm) (receber ? pm.a_receber : pm.a_pagar).unshift(item);
          }
        });
        avisar(parcelas > 1 ? `Conta criada em ${parcelas} parcelas. O Dudoo grava assim que estiver aberto.` : "Conta criada. O Dudoo grava assim que estiver aberto.");
      });
    } else if (a === "parear-codigo") {
      const botao = e.target.closest("[data-acao]"), campo = $("#cfg-codigo");
      if (botao.disabled) return;
      botao.disabled = true;
      try {
        const c = cfg();
        const nova = await DudooPareamento.trocarCodigo(c.base || DudooPareamento.BASE_PADRAO, campo ? campo.value : "", (($("#cfg-nome-aparelho") || {}).value || "").trim() || DudooPareamento.nomeSugerido(navigator.userAgent, navigator.maxTouchPoints), fetch, DudooPareamento.descreverAparelho(navigator.userAgent, navigator.maxTouchPoints));
        gravar(CHAVE_CONFERIDA, { ok: Date.now(), tentativa: Date.now() });
        gravar(CHAVE_CFG, { base: c.base || DudooPareamento.BASE_PADRAO, token: "", chave: nova.chave, chaveId: nova.chaveId, pareadoEm: nova.criadoEm || new Date().toISOString(), revogada: false });
        if (campo) campo.value = "";
        await carregar(true); await enviarFila(); desenhar(); avisar(estado.erroConexao || "Aparelho pareado com o Dudoo.");
      } catch (erro) { avisar(String(erro.message || erro)); }
      finally { botao.disabled = false; }
    } else if (a === "whatsapp-projeto") avisar("Abre o WhatsApp do cliente quando o Dudoo estiver conectado.");
  }
});
document.addEventListener("change", async (e) => {
  if (e.target && e.target.id === "nota-filtro") { estado.filtroNotas = e.target.value; desenhar(); return; }
  if (e.target && e.target.id === "obra-filtro") { estado.filtroObra = e.target.value; desenhar(); return; }
  if (e.target && e.target.id === "ideia-arquivo") {
    const t = $("#ideia-texto"); if (t) estado.captura.texto = t.value;
    const l = $("#ideia-link"); if (l) estado.captura.link = l.value;
    for (const arquivo of [...(e.target.files || [])].slice(0, 4 - estado.captura.imagens.length)) {
      try { estado.captura.imagens.push(await comprimirImagem(arquivo)); } catch (_) { avisar("Não consegui ler essa imagem."); }
    }
    desenhar(); return;
  }
  if (e.target && e.target.id === "ideia-arquivo-card" && e.target.files && e.target.files[0] && estado.alvoImagem) {
    const id = estado.alvoImagem; estado.alvoImagem = "";
    try {
      const im = await comprimirImagem(e.target.files[0]);
      const c = conteudo(), local = id.startsWith("novo-");
      comando("anexar_imagem_ideia", local ? { local_id: id, imagem: im } : { ideia_id: id, imagem: im }, () => {
        [c.semana, c.ideias].forEach((lista) => lista.forEach((i) => { if (i.id === id && !i.miniatura) i.miniatura = im; }));
      });
      avisar("Imagem anexada à ideia.");
    } catch (_) { avisar("Não consegui ler essa imagem."); }
  }
});
document.addEventListener("submit", (e) => {
  const barra = e.target.closest("[data-form='barra']");
  if (barra) {                                                    // uma barra só: o botão tocado decide se pergunta ao Dudoo ou anota no dia
    e.preventDefault();
    const campo = $("#barra-texto"), texto = (campo.value || "").trim(); if (!texto) return;
    if (e.submitter && e.submitter.dataset.modo === "anotar") {
      const d = estado.dados, nova = { id: "novo-" + Date.now(), titulo: texto, feita: false, origem: "", atraso: 0, urgente: false, prazo: "" };
      comando("anotar_no_dia", { titulo: texto, local_id: nova.id }, () => { d.hoje.dia = d.hoje.dia || []; d.hoje.dia.push(nova); });
    } else {
      comando("pergunta", { texto });
      avisar(estado.demo ? "Pergunta guardada (modo demonstração)." : "Pergunta enviada ao Dudoo.");
      campo.value = "";
    }
    return;
  }
  const anotar = e.target.closest("[data-form='dia-anotar']");
  if (anotar) {
    e.preventDefault();
    const campo = $("#dia-novo"), titulo = (campo.value || "").trim(); if (!titulo) return;
    const d = estado.dados, nova = { id: "novo-" + Date.now(), titulo, feita: false, origem: "", atraso: 0, urgente: false, prazo: "" };
    comando("anotar_no_dia", { titulo, local_id: nova.id }, () => { d.hoje.dia = d.hoje.dia || []; d.hoje.dia.push(nova); });
    return;
  }
  const f = e.target.closest("[data-form='pergunta']"); if (!f) return;
  e.preventDefault();
  const texto = $("#pergunta").value.trim(); if (!texto) return;
  comando("pergunta", { texto });
  avisar(estado.demo ? "Pergunta guardada (modo demonstração)." : "Pergunta enviada ao Dudoo."); $("#pergunta").value = "";
});

window.addEventListener("online", enviarFila);
// Link de conexão antigo (#c=...) DESLIGADO em 04/12/2026: quem abrir um link desses (ou tiver só o token guardado) cai na tela de código com aviso claro, sem travar.
// Devolve true se havia link/token antigo (a conexão guardada vira "desconectada" e tudo que era do escritório é apagado deste aparelho).
async function tratarLinkAntigo() {
  const veioLink = /[#&]c=/.test(location.hash || "");
  if (veioLink) history.replaceState(null, "", location.pathname + location.search);
  const c = cfg();
  if (!veioLink && !DudooPareamento.ehLinkAntigo(c)) return false;
  if (c.chave) return false;                                   // já tem chave própria: o link velho é só ignorado
  await desconectarAparelho("link_antigo");
  return true;
}

// O Quadro (quadro.js) é carregado daqui se o index.html em cache for de antes dele existir (iOS guarda o index.html por mais tempo que o app.js).
function garantirQuadroJs() {
  if (typeof telaQuadroLista === "function" || document.querySelector('script[data-quadro-js]')) return;
  const s = document.createElement("script");
  s.src = "quadro.js?v=28"; s.dataset.quadroJs = "1";
  s.onload = () => { if (estado.dados && estado.aba === "ferramentas") desenhar(); };
  s.onerror = () => { document.querySelectorAll(".vazio").forEach((v) => { if (/Carregando o Quadro/.test(v.textContent)) v.textContent = "Não consegui carregar o Quadro (sem conexão?). Feche e abra o app de novo."; }); };
  document.body.appendChild(s);
}

// Revisar PDF (revisao.js): carregado daqui se o index.html em cache for de antes dele existir.
function garantirRevisaoJs() {
  if (typeof telaRevisar === "function" || document.querySelector('script[data-revisao-js]')) return;
  const s = document.createElement("script");
  s.src = "revisao.js?v=2"; s.dataset.revisaoJs = "1";
  s.onload = () => { if (estado.dados) desenhar(); };
  document.body.appendChild(s);
}

(async function iniciar() {
  window.addEventListener("load", garantirQuadroJs);            // depois de todos os <script>: se o index.html já traz o quadro.js, não carrega duas vezes
  await tratarLinkAntigo();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* sem suporte: segue */ }
  estado.dados = ler(CHAVE_DADOS, null);
  const abaPedida = new URLSearchParams(location.search).get("aba");                      // toque numa notificação com o app fechado
  if (abaPedida) { estado.aba = DudooPush.destino(abaPedida); history.replaceState(null, "", location.pathname); }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (ev) => {
    if (ev.data && ev.data.tipo === "abrir-aba") { estado.aba = DudooPush.destino(ev.data.aba); estado.projeto = null; desenhar(); }
  });
  DudooPush.situacao().then((s) => { estado.pushSit = s; if (estado.dados) desenhar(); }).catch(() => {});
  await carregar(false);
  desenhar();
  const levPedido = new URLSearchParams(location.search).get("lev");                       // aberto pelo Dudoo do computador ("Abrir editor do iPad"): já no levantamento do projeto
  if (levPedido) {
    history.replaceState(null, "", location.pathname + (estado.demo ? "?demo=1" : ""));
    const abrirLev = () => {                                                              // depois de todos os <script> (levantamento.js vem depois deste arquivo)
      const proj = ((estado.dados && estado.dados.projetos) || []).find((x) => x.codigo === levPedido);
      if (proj && typeof levAbrir === "function") { estado.projeto = proj.id; levAbrir(proj.id); }
    };
    if (document.readyState === "complete") abrirLev(); else window.addEventListener("load", abrirLev);
  }
  conferirAparelho(true).catch(() => {});
  enviarFila();
  if ("serviceWorker" in navigator) {
    // Versão nova (27/11/2026): procura ao abrir e ao voltar pro app e recarrega sozinho; com uma janela aberta, espera a próxima vez.
    const tinhaControle = !!navigator.serviceWorker.controller;      // só recarrega em atualização, não na primeira instalação
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!tinhaControle) return;
      if (!document.querySelector("#folha, #lev, #levd, #levf")) location.reload();       // nunca no meio de um levantamento
      else mostrarAvisoAtualizacao();                                                       // 16/12/2026: dentro do levantamento o app nunca recarregava e ficava na versão velha; agora avisa e deixa o Eduardo decidir
    });
    const procurar = () => navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    navigator.serviceWorker.register("service-worker.js", { updateViaCache: "none" }).then(procurar).catch(() => {});
    document.addEventListener("visibilitychange", () => { if (!document.hidden) procurar(); });
    setInterval(() => { if (!document.hidden && navigator.onLine) procurar(); }, 300000);       // app aberto por horas (obra): confere a versão nova de 5 em 5 minutos
  }
})();
