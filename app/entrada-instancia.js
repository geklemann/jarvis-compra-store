// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
// A tela de entrada das instâncias do Jarvis E-Commerce (a Compra Store), no visual do sistema (pedido do dono em
// 18/12/2026: "troque apenas essa tela… mais moderna e alinhada com o visual do sistema"). Só age numa instância
// (window.CONCILIA_CONFIG.instancia, que o build da instância grava no config.js): no site da GK não faz nada, e a entrada
// de lá continua a do entrada-loja.js (que não vai às instâncias, SO_DA_GK).
// Só a apresentação: enfeita o login que o cloud.js desenhou (loginView) com a vitrine viva do produto ao lado
// (escritorio/comum/entrada_vitrine.js + kit/entrada.css, o mesmo fundo das entradas dos apps do Jarvis, na cor do
// E-Commerce), o nome da empresa, o cartão de vidro e o mostrar/ocultar a senha. O formulário, os botões e o envio
// continuam os do cloud.js. Sem nada de venda: nem "teste grátis", nem demonstração, nem nome de plataforma (o Jarvis
// conecta todos os canais). Opcional: se a vitrine não carregar, o login de sempre continua funcionando.
(function () {
  'use strict';
  const raiz = document.getElementById('app');
  const inst = (window.CONCILIA_CONFIG && window.CONCILIA_CONFIG.instancia) || null;
  if (!raiz || !inst || !inst.nome || typeof MutationObserver !== 'function') return;
  // Sem "?v=": o sw.js guarda para sempre só os arquivos com versão; estes vêm da rede (e do cache normal do navegador).
  // (O endereço de cada folha por extenso: o teste das referências da instância confere que o build leva cada uma.)
  const folha = (l) => { l.rel = 'stylesheet'; document.head.appendChild(l); };
  { const l = document.createElement('link'); l.href='escritorio/comum/kit/entrada.css'; folha(l); }
  { const l = document.createElement('link'); l.href='entrada-instancia.css'; folha(l); }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const OK = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8 12.5l2.6 2.6L16 9.6"/></svg>';
  const OLHO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OLHO_FECHADO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  const ITENS = ['Cada pedido conferido do começo ao fim: a venda, a nota e o dinheiro que entrou na conta', 'A margem real de cada venda, já descontadas as taxas, o frete e os impostos', 'Estoque, financeiro e fiscal conversando entre si, sem planilha no meio'];
  const nome = String(inst.nome).trim();
  const saudacao = (h = new Date().getHours()) => (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite');
  const clara = () => {
    try {
      const m = (getComputedStyle(document.body).backgroundColor || '').match(/[\d.]+/g);
      if (m && m.length >= 3 && !(m.length >= 4 && Number(m[3]) === 0)) return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 > 0.5;
    } catch { /* segue */ }
    return document.body.classList.contains('light');
  };
  let modulo = null;
  const carregar = () => (modulo = modulo || import('./escritorio/comum/entrada_vitrine.js').catch(() => null));

  function senhaComOlho(form) {
    const i = form && form.querySelector('#authPass');
    if (!i || i.parentElement.classList.contains('ev-senha')) return;
    const caixa = document.createElement('div'); caixa.className = 'ev-senha';
    i.before(caixa); caixa.append(i);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ev-olho'; b.setAttribute('aria-label', 'Mostrar a senha'); b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-controls', 'authPass');
    b.innerHTML = OLHO; caixa.append(b);
    b.addEventListener('click', () => {
      const ver = i.type === 'password'; i.type = ver ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(ver)); b.setAttribute('aria-label', ver ? 'Ocultar a senha' : 'Mostrar a senha');
      b.innerHTML = ver ? OLHO_FECHADO : OLHO; i.focus();
    });
  }

  function enfeitar() {
    if (!raiz || typeof raiz.querySelector !== 'function') return;
    const auth = raiz.querySelector(':scope > .auth:not(.abrindo)');
    const card = auth && auth.querySelector(':scope > .authcard');
    if (!card || !card.querySelector('#authForm') || auth.classList.contains('ev')) return;
    const eClara = clara();
    auth.classList.add('ev', 'ev-inst');
    auth.dataset.ev = 'ecommerce'; auth.dataset.evTema = eClara ? 'claro' : 'escuro';
    const vit = document.createElement('section');
    vit.className = 'ev-vitrine'; vit.setAttribute('aria-label', `Jarvis E-Commerce · ${nome}`);
    vit.innerHTML = `<canvas class="ev-fundo" aria-hidden="true"></canvas><div class="ev-veu" aria-hidden="true"></div>
      <div class="ev-conteudo">
        <div class="marca ev-marca"><span class="logo">${esc(nome.charAt(0).toUpperCase() || 'J')}</span><div>${esc(nome)}<small>Jarvis E-Commerce</small></div></div>
        <div class="ev-texto">
          <p class="ev-ola">${saudacao()}, equipe ${esc(nome)}</p>
          <h2 class="ev-titulo">Cada venda conferida até o último centavo.</h2>
          <p class="ev-sub">Todos os canais de venda da empresa num só lugar, com a conta fechada todo dia: o que vendeu, o que entrou e o que sobrou.</p>
          <ul class="ev-itens">${ITENS.map((t, n) => `<li style="--n:${n}">${OK}<span>${esc(t)}</span></li>`).join('')}</ul>
        </div>
        <div data-ev-mini></div>
        <p class="ev-rodape">Acesso só para a equipe da ${esc(nome)}. Os dados ficam protegidos na nuvem e sincronizam entre computadores.</p>
      </div>`;
    // A vitrine antiga (vitrine.js, os painéis em volta do cartão) dá lugar à nova: tirada da tela, o laço dela termina
    // sozinho (passo › document.body.contains); o marcador vazio impede que ela se monte de novo.
    auth.querySelectorAll(':scope > .vitrine:not([data-ev-no-lugar])').forEach((v) => v.remove());
    if (!auth.querySelector(':scope > .vitrine')) auth.insertAdjacentHTML('beforeend', '<div class="vitrine" data-ev-no-lugar hidden aria-hidden="true"></div>');
    auth.prepend(vit);
    // O cartão: o nome da empresa junto do Jarvis e o texto de quem já é da equipe (sem "teste grátis", que é do site da GK).
    const nomeJarvis = card.querySelector('.authname');
    if (nomeJarvis && !card.querySelector('.ev-inst-emp')) nomeJarvis.insertAdjacentHTML('afterend', `<div class="ev-inst-emp">${esc(nome)}</div>`);
    const intro = card.querySelector(':scope > h1 + p');
    if (intro && !card.querySelector('h1')?.textContent.includes('Crie')) intro.innerHTML = 'Informe o seu e-mail e a sua senha e clique em <strong>Entrar</strong>.';
    senhaComOlho(card.querySelector('#authForm'));
    carregar().then((m) => {
      if (!m || !vit.isConnected) return;
      const lugar = vit.querySelector('[data-ev-mini]');
      if (lugar) lugar.outerHTML = m.miniAnimacao('ecommerce');
      try { m.montarVitrine(vit, { app: 'ecommerce', claro: eClara, escopo: auth }); } catch { /* o fundo é enfeite */ }
    });
  }
  new MutationObserver(enfeitar).observe(raiz, { childList: true });
  enfeitar();
})();
