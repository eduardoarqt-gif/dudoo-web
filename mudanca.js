// Mudança de endereço (04/12/2026): o Dudoo Web passou para https://arq.dudoo.app.br. Este aviso SÓ aparece no endereço antigo (github.io): envia antes o que estava na fila
// e nunca apaga nada do aparelho. A chave do aparelho NÃO vai no link (fica só aqui): no endereço novo, parear de novo com um código gerado no Dudoo do computador.
(function () {
  const NOVO = 'https://arq.dudoo.app.br/';
  if (location.hostname !== 'eduardoarqt-gif.github.io') return;
  try { if (sessionStorage.getItem('dudoo-web-mudanca') === 'depois') return; } catch (e) { /* modo privado */ }

  function filaPendente() {
    try { return (JSON.parse(localStorage.getItem('dudoo_web_fila') || '[]') || []).filter((i) => i.status === 'pendente').length; } catch (e) { return 0; }
  }

  const tela = document.createElement('div');
  tela.id = 'mudanca';
  tela.style.cssText = 'position:fixed;inset:0;z-index:20;background:var(--fundo,#fff);overflow:auto;padding:calc(24px + env(safe-area-inset-top,0px)) 16px 24px';
  tela.innerHTML = '<div class="card"><div class="t" style="font-weight:700;font-size:18px">O Dudoo mudou de endereço</div>'
    + '<p>Agora ele abre em <b>arq.dudoo.app.br</b>.</p>'
    + '<p class="p">1. No computador, abra o Dudoo e gere um código em Configurações → App no celular → Adicionar dispositivo.<br>'
    + '2. Toque em <b>Abrir no endereço novo</b> (no iPhone e no iPad, abra no Safari) e digite o código.<br>'
    + '3. Adicione à tela inicial, apague o ícone antigo e ative os avisos de novo.</p>'
    + '<p class="p" id="mudanca-fila" hidden></p>'
    + '<div class="acoes"><button class="b p" id="mudanca-abrir">Abrir no endereço novo</button> <button class="b" id="mudanca-depois">Agora não</button></div></div>';
  document.body.appendChild(tela);

  async function enviar() {                                      // o que foi lançado sem internet sai por aqui antes de trocar de endereço
    try { if (typeof enviarFila === 'function') await enviarFila(); } catch (e) { /* sem rede: o aviso abaixo explica */ }
    const falta = filaPendente(), aviso = tela.querySelector('#mudanca-fila');
    aviso.hidden = !falta;
    if (falta) aviso.textContent = 'Há ' + falta + ' envio(s) ainda não enviado(s). Conecte à internet antes de trocar de endereço.';
    return !falta;
  }
  tela.querySelector('#mudanca-abrir').onclick = async () => { if (await enviar()) location.href = NOVO; };
  tela.querySelector('#mudanca-depois').onclick = () => {
    try { sessionStorage.setItem('dudoo-web-mudanca', 'depois'); } catch (e) { /* modo privado */ }
    tela.remove();
  };
  enviar();
})();
