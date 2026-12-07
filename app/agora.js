// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// "O que fazer agora" do Jarvis E-Commerce (padrão de qualidade Jarvis, pedido do dono em 26/11/2026, com o Jarvis Reforma
// como referência): a operação do dia num quadro só, logo abaixo da abertura do Resumo — pedidos para separar e enviar,
// pedidos sem nota, perguntas sem resposta, atendimentos urgentes, devoluções, estoque em ruptura, compras a fazer,
// contas vencidas, extrato a conciliar… Cada item tem o número, o que fazer e o botão que abre a tela JÁ FILTRADA.
// Os números vêm das mesmas regras dos avisos do sino (erp.js › avisos e os .avisos() de cada área): nada de conta nova
// aqui, só a leitura. O que ainda não carregou (estoque, atendimento) é pedido em segundo plano e o quadro se refaz.
// Testado em testes/ecom_padrao.test.mjs.
(()=>{
const hojeIso=()=>new Date().toLocaleDateString('sv-SE');
// Ordem: o que trava a venda e o cliente primeiro; depois dinheiro; por último o informativo.
const PESO={bad:0,warn:1,info:2};
// Filtro de cada tela (o botão abre a tela já filtrada). nav → (texto do aviso) → [tela, aplicar o filtro].
const FILTRO={
 estoque:t=>/ruptura/i.test(t)?()=>window.Estoque?.filtrar?.('ruptura'):/comprar/i.test(t)?()=>window.Estoque?.filtrar?.('comprar'):null,
 atendimento:t=>/pergunta/i.test(t)?()=>window.Atendimento?.filtrar?.('perguntas'):/urgente/i.test(t)?()=>window.Atendimento?.filtrar?.('urgentes'):/devolu/i.test(t)?()=>window.Atendimento?.filtrar?.('devolucoes'):()=>window.Atendimento?.filtrar?.('fila'),
 pagar:t=>/vencid/i.test(t)?()=>window.Financeiro?.filtrar?.('vencidos'):()=>window.Financeiro?.filtrar?.('abertos')};
// Rótulo do botão de cada tela.
const BOTAO={separacao:'Separar',faturamento:'Emitir notas',atendimento:'Responder',estoque:'Ver produtos',estcompras:'Comprar',pagar:'Pagar',concbanco:'Conciliar',compras:'Conferir',nfdevolucao:'Emitir',devolucoes:'Corrigir',equipe:'Liberar',nfrecebidas:'Conferir',pending:'Resolver'};

/** Os pedidos de hoje (o que a expedição separa e envia hoje), fora os cancelados e os devolvidos. */
function pedidosDeHoje(h=hojeIso()){return ((typeof db!=='undefined'&&db?.orders)||[]).filter(o=>o.date===h&&!o.cancelado&&!/cancel|devolv/i.test(String(o.status||o.situacao||'')))}

/**
 * Os itens do quadro: { id, tom, ic, n, t, s, nav, botao, filtro } do mais urgente para o menos. `avisos` (os do sino) e
 * `extras` existem para os testes; sem eles, lê os do sistema.
 */
function itens({avisos=null,h=hojeIso()}={}){const out=[],vistos=new Set();
 const hoje=pedidosDeHoje(h);
 if(hoje.length)out.push({id:'separar',tom:'info',ic:'box',n:hoje.length,t:`${hoje.length} pedido(s) de hoje para separar e enviar`,s:'Lista de separação por localização, pronta para imprimir',nav:'separacao',botao:BOTAO.separacao,filtro:null});
 // Perguntas e devoluções em aberto no Atendimento (o filtro da própria tela).
 const A=window.Atendimento;
 if(A?.carregado?.()&&A.contarFiltro){const d=A.contarFiltro('devolucoes');if(d)out.push({id:'devolucoes-abertas',tom:'warn',ic:'undo',n:d,t:`${d} devolução(ões) em aberto`,s:'Combine a troca ou o reembolso antes do prazo do marketplace',nav:'atendimento',botao:'Resolver',filtro:()=>A.filtrar('devolucoes')})}
 const lista=avisos??(window.ERP_MENU?.avisos?.()||[]);
 for(const a of lista){const [tom,ic,t,s,nav]=a;if(!nav||!t)continue;const n=Number(String(t).match(/\d+/)?.[0])||0;
  const chave=nav+':'+String(t).replace(/\d+/g,'#');if(vistos.has(chave))continue;vistos.add(chave);
  if(/devolu/i.test(t)&&nav==='atendimento'&&out.some(x=>x.id==='devolucoes-abertas'))continue;
  out.push({id:chave,tom:PESO[tom]!=null?tom:'info',ic:ic||'alert',n,t:String(t),s:String(s||''),nav,botao:BOTAO[nav]||'Abrir',filtro:FILTRO[nav]?.(String(t))||null})}
 return out.sort((a,b)=>PESO[a.tom]-PESO[b.tom])}

// Em segundo plano: o estoque e o atendimento carregam ao abrir o Resumo (se ainda não carregaram), e o quadro se refaz.
let pedidos=0;
function carregarFaltantes(){if(!window.Cloud?.ws||pedidos>2)return;pedidos++;
 const p=[];for(const m of [window.Estoque,window.Atendimento])if(m?.carregar&&m.carregado&&!m.carregado())try{p.push(Promise.resolve(m.carregar(true)))}catch{/* segue */}
 if(p.length)Promise.allSettled(p).then(()=>setTimeout(()=>{if(typeof page!=='undefined'&&page==='resumo')redesenhar()},1200))}
function redesenhar(){const el=document.getElementById('agoraQuadro');if(!el)return;el.outerHTML=bloco()}

/** O HTML do quadro (vazio = "Tudo em dia"). */
function bloco(opts){const l=itens(opts);
 const linha=x=>`<li class="agora-i t-${x.tom}"><span class="agora-ic" aria-hidden="true">${icon(x.ic)}</span><span class="agora-n" aria-hidden="true">${x.n>999?'999+':x.n||'!'}</span><span class="agora-txt"><strong>${esc(x.t)}</strong><small>${esc(x.s)}</small></span><button class="small${x.tom==='bad'?' primary':''}" data-agora="${esc(x.id)}" data-agora-nav="${esc(x.nav)}" aria-label="${esc(x.botao+': '+x.t)}">${esc(x.botao)} ${icon('arrow')}</button></li>`;
 return `<section class="card agora" id="agoraQuadro" aria-labelledby="agoraTit"><div class="agora-cab"><div><h2 id="agoraTit">O que fazer agora</h2><p class="caption">${l.length?'A operação do dia, do mais urgente para o menos. Cada botão abre a tela já filtrada.':'Nada pede ação neste momento.'}</p></div>${l.length?`<span class="badge ${l.some(x=>x.tom==='bad')?'bad':'warn'}">${l.length} ${l.length===1?'item':'itens'}</span>`:'<span class="badge ok">Tudo em dia</span>'}</div>
 ${l.length?`<ul class="agora-l">${l.slice(0,8).map(linha).join('')}</ul>${l.length>8?`<p class="caption agora-mais">E mais ${l.length-8}: veja todos no sino de avisos, no alto da tela.</p>`:''}`:`<div class="agora-vazio"><span aria-hidden="true">${icon('check')}</span><div><strong>Tudo em dia por aqui.</strong><p class="caption">Pedidos com nota, perguntas respondidas e contas em ordem. Que tal conferir a <button class="linklike" data-nav="margem">margem real</button> ou o <button class="linklike" data-nav="fluxo">fluxo de caixa</button>?</p></div></div>`}</section>`}

// O botão: aplica o filtro da tela e abre.
document.addEventListener('click',e=>{const b=e.target.closest('[data-agora]');if(!b)return;e.preventDefault();
 const x=itens().find(i=>i.id===b.dataset.agora);try{x?.filtro?.()}catch{/* a tela abre sem o filtro */}navigate(x?.nav||b.dataset.agoraNav)});

window.Agora={itens,bloco,pedidosDeHoje,carregarFaltantes,FILTRO};
})();
