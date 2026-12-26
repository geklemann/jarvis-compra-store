// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// O "padrão de qualidade Jarvis" no Jarvis E-Commerce (pedido do dono em 26/11/2026, com o Jarvis Reforma como
// referência; diário docs/modulos/ecommerce-padrao.md). O que vale para TODAS as telas, sem mexer no que cada uma faz,
// rodando depois de cada desenho (render):
//  1. Entrada em cascata ao abrir uma tela e os números dos cartões (.kpiv) que sobem ao abrir.
//  2. Esqueleto no lugar do "Carregando…" (com o texto para o leitor de tela).
//  3. Estado vazio com convite: o "Nenhum…" ganha o ícone e o botão do próximo passo (limpar filtros, conectar).
//  4. Tabelas com ordenação padronizada (clique ou Enter no título da coluna, aria-sort) e paginação de 50 em 50 nas
//     tabelas longas sem caixinhas de seleção (a exportação para Excel e PDF continua levando todas as linhas).
//  5. Ajuda da tela no F1: o guia da tela (guia.js) com o capítulo da Academia (trilha ecommerce) que a ensina.
//  6. Avisos da equipe Jarvis (a faixa da Central, pela função do site da GK em padrao-loja-gk.js) — só no site da GK, logado.
//  7. Acessibilidade: "Pular para o conteúdo", setas na busca Ctrl+K, foco visível e prefers-reduced-motion.
// Sem dependência de outro app (a instância leva só os arquivos da raiz de web/). Testado em testes/ecom_padrao.test.mjs.
(()=>{
const doc=typeof document!=='undefined'?document:null;
const calmo=()=>{try{return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches}catch{return false}};
try{doc?.body?.classList?.add('padrao')}catch{/* ok */}

// ───────────── Academia: o capítulo de cada tela (trilha ecommerce, site/academia/ecommerce/NN-<slug>.mjs) ─────────────
// A Academia é fechada (só por código, desde 26/11/2026): o link abre a casca /academia/, que pede o código.
const CAPITULOS=[['primeiros-passos','Primeiros passos: conhecer o Jarvis e preparar a empresa'],['integracoes','Integrações, importação de relatórios e confiança nos dados'],['conciliacao','Conciliação de vendas, faturamento e fechamento'],['vendas','Vendas: acompanhar o mês, vender direto e conhecer clientes'],['margem-e-precos','Preços e margem'],['financeiro','Financeiro: contas a pagar, bancos e fluxo de caixa'],['estoque-e-compras','Estoque, compras e importações'],['fiscal','Fiscal: NF-e, devoluções, DIFAL e notas da SEFAZ'],['atendimento-e-crm','Atendimento, experiência do cliente e CRM'],['orcamento-e-resultado','Orçamento, DRE e contabilidade'],['folha-e-ponto','Folha de pagamento e ponto'],['relatorios-ia-auditoria','Relatórios, alertas, assistente de IA, auditoria e ajuda']];
// Telas de cada capítulo (a primeira lição que usa a tela; conferido contra os capítulos em testes/ecom_padrao.test.mjs).
const TELAS_CAP={
 'primeiros-passos':'resumo comecar pending dadosempresa equipe privacidade mapa mensagens',
 'integracoes':'integracoes imports fontes integridade erros',
 'conciliacao':'reconcile faturamento closing',
 'vendas':'dashboard metas produtos estados clientes vendadireta b2b receber cancelados',
 'margem-e-precos':'custoproduto regrasvenda ajustes canais formacao margem promocao concorrencia anuncios rentabilidade catalogo',
 'financeiro':'pagar finsolic lancamento compras sispag tesouraria concbanco fluxo fornecedores cadcontas categorias centros centroslucro fixas agenda',
 'estoque-e-compras':'estoque estcompras pedcompra estparado sazonal travaestoque chegada conferencia inventario movestoque separacao importacoes impitens imppag impcontratos impsolic',
 'fiscal':'nfconfig parametros nfemitir nfnotas nfdevolucao difal nfrecebidas',
 'atendimento-e-crm':'atendimento devolucoes cx crm crmclientes crmacoes crmreguas crmfases crmgeo crmprodutos cxequipe',
 'orcamento-e-resultado':'orcvisao orcpremissas orcreceitas orcdespesas orcpessoal orcinvest orcdre orccaixa orcamento contabil contabauto fechcontab planocontas',
 'folha-e-ponto':'folhapainel pscolab psprolabore folha psferias psresc psesocial ponto',
 'relatorios-ia-auditoria':'reports relfin relshopee diagnostico alertasrel ai history auditoria suporte bolso saldosreceber custocanc repassemenor'};
const CAP_DA_TELA={};for(const [slug,l] of Object.entries(TELAS_CAP))for(const t of l.split(' '))CAP_DA_TELA[t]=slug;
// A Academia e os avisos da Central são só do site da GK: vêm de padrao-loja-gk.js (SO_DA_GK, fora do build da
// instância). Sem ele (a instância), o F1 fica sem o link da Academia e sem os avisos.
const gk=()=>window.JarvisLojaGk||null;
function link(slug){const q=`academia/?trilha=ecommerce${slug?`&cap=${encodeURIComponent(slug)}`:""}`;const g=gk();return g?g.academia(q):null}
function capitulo(tela){const slug=CAP_DA_TELA[tela];if(!slug)return null;const c=CAPITULOS.find(x=>x[0]===slug);return {slug,n:CAPITULOS.indexOf(c)+1,titulo:c[1],link:link(slug)}}
const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** O bloco da Academia que o guia da tela (guia.js) e o F1 mostram. */
function htmlAcademia(tela){const c=capitulo(tela);
 return `<div class="pd-academia">${!gk()?"":c?`<a class="pd-acad-link" href="${escH(c.link)}" target="_blank" rel="noopener" data-academia><span class="pd-acad-n">Cap. ${c.n}</span><span><strong>Aprender na Academia</strong><small>${escH(c.titulo)}</small></span></a>`:`<a class="pd-acad-link" href="${escH(link())}" target="_blank" rel="noopener" data-academia><span class="pd-acad-n">${typeof icon==='function'?icon('folder'):''}</span><span><strong>Manual do Jarvis E-Commerce na Academia</strong><small>Todos os capítulos, com o passo a passo de cada tela</small></span></a>`}
 <p class="pd-atalhos"><kbd>F1</kbd> ajuda desta tela · <kbd>Ctrl</kbd>+<kbd>K</kbd> buscar tela, pedido ou nota · <kbd>Esc</kbd> fechar</p></div>`}
/** F1: o guia da tela (com a Academia) ou, sem guia, a Academia e o mapa das telas. */
function ajuda(tela=typeof page!=='undefined'?page:''){
 if(window.Guia?.central)return window.Guia.central(tela);
 if(window.Guia?.texto?.(tela))return window.Guia.abrir(tela);
 const nome=(typeof navItems!=='undefined'&&navItems.find(n=>n[0]===tela)?.[2])||'Ajuda';
 modal(nome,`<p class="caption" style="margin:0 0 12px">${escH(window.DescricaoTela?.(tela)||'Veja o passo a passo desta tela no manual e todas as telas no Mapa do ERP.')}</p>${htmlAcademia(tela)}<div class="modalfoot"><button data-nav="mapa" data-action="close">Ver todas as telas</button><button class="primary" data-action="close">Entendi</button></div>`)}
doc?.addEventListener?.('keydown',e=>{if(e.key!=='F1'||e.ctrlKey||e.altKey||e.metaKey)return;if(!doc.querySelector?.('.erp'))return;e.preventDefault();ajuda()});

// ───────────── Números que sobem ─────────────
// "R$ 65.837,10", "2", "29,0%", "−R$ 1,5 mil": anima só a parte numérica e devolve o texto original no fim.
function partesNumero(txt){const m=String(txt).match(/^(\D*?)(-|−)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(\D*)$/);if(!m)return null;
 const inteiro=m[3].replace(/\./g,''),dec=m[4]||'',v=Number(inteiro+(dec?'.'+dec:''));if(!Number.isFinite(v))return null;
 return {antes:m[1],neg:m[2]||'',v,casas:dec.length,milhar:m[3].includes('.')||Number(inteiro)>=1000,depois:m[5]}}
function formatar(p,v){const s=v.toLocaleString('pt-BR',{minimumFractionDigits:p.casas,maximumFractionDigits:p.casas,useGrouping:p.milhar});return p.antes+p.neg+s+p.depois}
// Sobem do zero só ao abrir a tela. Redesenhar a mesma tela (marcar uma caixa, filtrar) não recomeça a contagem: o
// número aparece direto, sem piscar.
function contar(raiz,nova){const els=[...raiz.querySelectorAll('.kpiv,.metric .value')].filter(el=>!el.closest('.rz')&&!el.children.length&&!el.dataset.pdContado);
 els.forEach(el=>{el.dataset.pdContado='1'});if(!nova||calmo()||doc?.hidden||typeof requestAnimationFrame!=='function')return;
 const alvos=els.map(el=>{const txt=el.textContent.trim(),p=partesNumero(txt);return p&&p.v>0?{el,txt,p}:null}).filter(Boolean);if(!alvos.length)return;
 const ini=performance.now(),D=700;const passo=t=>{const k=Math.min(1,(t-ini)/D),e=1-Math.pow(1-k,3);for(const a of alvos){if(!a.el.isConnected)continue;a.el.textContent=k>=1?a.txt:formatar(a.p,a.p.v*e)}if(k<1)requestAnimationFrame(passo)};requestAnimationFrame(passo)}

// ───────────── Esqueleto e estado vazio ─────────────
const CARREGANDO=/^(Carregando|Verificando|Lendo|Buscando)\b/i;
function esqueleto(el){const txt=el.textContent.trim(),tela=el.parentElement?.id==='view'&&el.parentElement.children.length<=2;el.classList.add('pd-esq');el.setAttribute('role','status');el.setAttribute('aria-busy','true');
 el.innerHTML=`<span class="pd-sr">${escH(txt)}</span>${tela?`<div class="pd-esq-kpis" aria-hidden="true">${'<i></i>'.repeat(4)}</div>`:''}<div class="pd-esq-l" aria-hidden="true">${'<i></i>'.repeat(tela?6:3)}</div>`}
// O convite do estado vazio: o que fazer em seguida, pelo que a mensagem diz.
function convite(txt){
 if(/filtro|busca|encontrad|com esses|neste|nesta data|período|periodo/i.test(txt))return '<button class="small" data-pd-limpar>Limpar filtros e busca</button>';
 if(/conect|integra|ERP d|Bling/i.test(txt))return '<button class="small primary" data-nav="integracoes">Conectar integrações</button>';
 if(/import/i.test(txt))return '<button class="small" data-nav="imports">Importar relatório</button>';
 return ''}
function vazio(el){const txt=el.textContent.trim();if(!txt||/Entre no portal/i.test(txt))return;el.classList.add('pd-vazio');
 const ok=/✓/.test(txt);el.insertAdjacentHTML('afterbegin',`<span class="pd-vazio-ic${ok?' ok':''}" aria-hidden="true">${typeof icon==='function'?icon(ok?'check':'search'):''}</span>`);
 const b=convite(txt);if(b&&!ok)el.insertAdjacentHTML('beforeend',`<span class="pd-vazio-acao">${b}</span>`)}
doc?.addEventListener?.('click',e=>{if(!e.target.closest?.('[data-pd-limpar]'))return;window.Reiniciar?.tudo?.();render()});

// ───────────── Tabelas: ordenação e paginação ─────────────
const PAGINA=50;
const memoria={ordem:{},pag:{}};window.Reiniciar?.registrar?.(memoria,['ordem','pag']); // some ao clicar no menu
const chaveTab=(t,i)=>`${typeof page!=='undefined'?page:''}:${i}:${t.tHead?.rows?.[0]?.cells?.length||0}`;
const linhasDe=t=>[...(t.tBodies?.[0]?.rows||[])];
// Valor para ordenar: número (R$, %, milhar), data dd/mm/aaaa ou texto.
function valorOrdem(txt){const s=String(txt||'').replace(/\s+/g,' ').trim();if(!s||s==='—'||s==='-')return {vazio:true};
 const d=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);if(d)return {n:Number(d[3]+d[2]+d[1])};
 const n=s.replace(/[R$\s%]|mil|mi/g,'').replace(/−/g,'-');if(/^-?[\d.]+(,\d+)?$/.test(n))return {n:Number(n.replace(/\./g,'').replace(',','.'))*(/\bmi\b/.test(s)?1e6:/\bmil\b/.test(s)?1e3:1)};
 return {t:s}}
function comparar(a,b){if(a.vazio||b.vazio)return a.vazio&&b.vazio?0:a.vazio?1:-1;if(a.n!=null&&b.n!=null)return a.n-b.n;return String(a.t??a.n).localeCompare(String(b.t??b.n),'pt-BR',{numeric:true,sensitivity:'base'})}
function podeOrdenar(t){if(t.closest('.modal,[data-sem-ordem],.mgtip-pop')||t.dataset.semOrdem!=null)return false;const l=linhasDe(t);if(l.length<3||!t.tHead)return false;
 if([...t.tHead.querySelectorAll('th')].some(th=>[...th.attributes].some(a=>/^data-.*ord/.test(a.name))))return false; // a tela já ordena
 return !l.some(r=>[...r.cells].some(c=>c.colSpan>1||c.rowSpan>1))} // linha de detalhe/agrupada: a ordem é da tela
function ordenar(t,col,dir){const tb=t.tBodies[0],l=linhasDe(t),v=new Map(l.map(r=>[r,valorOrdem(r.cells[col]?.innerText??r.cells[col]?.textContent)]));
 const ord=[...l].sort((a,b)=>{const c=comparar(v.get(a),v.get(b));return dir==='asc'?c:-c});
 // o vazio sempre no fim, nas duas direções
 const cheios=ord.filter(r=>!v.get(r).vazio),vaz=ord.filter(r=>v.get(r).vazio);for(const r of [...cheios,...vaz])tb.appendChild(r);
 [...t.tHead.rows[0].cells].forEach((th,i)=>{if(th.classList.contains('pd-ord'))th.setAttribute('aria-sort',i===col?(dir==='asc'?'ascending':'descending'):'none')})}
function prepararTabela(t,i){const k=chaveTab(t,i);t.dataset.pdTab=k;
 if(podeOrdenar(t)&&!t.dataset.pdOrd){t.dataset.pdOrd='1';[...t.tHead.rows[0].cells].forEach((th,c)=>{if(!th.textContent.trim()||th.querySelector('input'))return;th.classList.add('pd-ord');th.tabIndex=0;th.setAttribute('aria-sort','none');th.title=th.title||'Clique para ordenar'})
  const o=memoria.ordem[k];if(o)ordenar(t,o.col,o.dir)}
 paginar(t)}
function paginar(t){const k=t.dataset.pdTab,l=linhasDe(t);const caixa=t.closest('.tablewrap,.tablebox')||t,velho=caixa.nextElementSibling?.matches?.('[data-pd-pager]')?caixa.nextElementSibling:null;
 const vis=l.filter(r=>r.style.display!=='none');
 if(t.querySelector('tbody input[type=checkbox]')||t.closest('.modal')||vis.length<=PAGINA||memoria.pag[k]==='tudo'){l.forEach(r=>r.classList.remove('pd-fora'));if(velho&&memoria.pag[k]!=='tudo')velho.remove();else if(velho)velho.innerHTML=`<span>${vis.length} linhas</span><button class="small quiet" data-pd-pag="1">Voltar às páginas</button>`;return}
 const total=Math.ceil(vis.length/PAGINA);let p=Math.min(Math.max(1,Number(memoria.pag[k])||1),total);memoria.pag[k]=p;
 const dentro=new Set(vis.slice((p-1)*PAGINA,p*PAGINA));for(const r of l)r.classList.toggle('pd-fora',!dentro.has(r)&&r.style.display!=='none');
 const html=`<span>${(p-1)*PAGINA+1}–${Math.min(p*PAGINA,vis.length)} de ${vis.length}</span><button class="small quiet" data-pd-pag="${p-1}" ${p<=1?'disabled':''} aria-label="Página anterior">‹</button><span class="pd-pag-n" aria-live="polite">Página ${p} de ${total}</span><button class="small quiet" data-pd-pag="${p+1}" ${p>=total?'disabled':''} aria-label="Próxima página">›</button><button class="small quiet" data-pd-pag="tudo">Mostrar todas</button>`;
 const pager=velho||doc.createElement('nav');pager.className='pd-pager';pager.dataset.pdPager=k;pager.setAttribute('aria-label','Páginas da tabela');pager.innerHTML=html;if(!velho)caixa.after(pager)}
doc?.addEventListener?.('click',e=>{const b=e.target.closest?.('[data-pd-pag]');if(!b)return;const pg=b.closest('[data-pd-pager]'),k=pg?.dataset.pdPager;if(!k)return;memoria.pag[k]=b.dataset.pdPag==='tudo'?'tudo':Number(b.dataset.pdPag)||1;
 const t=doc.querySelector(`table[data-pd-tab="${CSS.escape(k)}"]`);if(t){paginar(t);(t.closest('.tablewrap,.tablebox')||t).scrollIntoView?.({block:'nearest'})}});
function clicarTitulo(th){const t=th.closest('table'),k=t?.dataset.pdTab;if(!k)return;const col=[...th.parentElement.cells].indexOf(th),o=memoria.ordem[k],dir=o&&o.col===col&&o.dir==='asc'?'desc':'asc';
 memoria.ordem[k]={col,dir};ordenar(t,col,dir);memoria.pag[k]=memoria.pag[k]==='tudo'?'tudo':1;paginar(t)}
doc?.addEventListener?.('click',e=>{const th=e.target.closest?.('th.pd-ord');if(!th||e.target.closest('button,input,select,a,.xfbtn'))return;clicarTitulo(th)});
doc?.addEventListener?.('keydown',e=>{const th=e.target.closest?.('th.pd-ord');if(!th||(e.key!=='Enter'&&e.key!==' '))return;e.preventDefault();clicarTitulo(th)});
// O filtro por coluna (filtros.js) esconde linhas pelo style: a paginação se refaz.
let fioFiltro=null;
if(typeof MutationObserver==='function'&&doc?.documentElement)new MutationObserver(ms=>{if(!ms.some(m=>m.target?.tagName==='TR'))return;clearTimeout(fioFiltro);fioFiltro=setTimeout(()=>{for(const t of doc.querySelectorAll('#view table[data-pd-tab]'))paginar(t)},60)}).observe(doc.documentElement,{attributes:true,attributeFilter:['style'],subtree:true});

// ───────────── Avisos da equipe Jarvis (a faixa da Central) ─────────────
// Os mesmos avisos da faixa dos outros apps (casca/avisos_faixa.js), pela função de padrao-loja-gk.js, ao abrir e
// de 15 em 15 minutos; o "×" some nesta sessão. Na demonstração, no modo local e nas instâncias: nada (nem a consulta).
const NIVEL={info:'Aviso',atencao:'Atenção',urgente:'Importante'},CH_DISP='jarvis:avisos-dispensados';
let avisos=[],ultimaLeitura=0;
const dispensados=()=>{try{return JSON.parse(sessionStorage.getItem(CH_DISP)||'[]')||[]}catch{return []}};
function avisosVisiveis(lista,fora=dispensados()){const f=new Set(fora);return (Array.isArray(lista)?lista:[]).filter(a=>a&&a.id&&typeof a.texto==='string'&&a.texto.trim()&&!f.has(String(a.id))).map(a=>({id:String(a.id),texto:a.texto.trim().slice(0,300),nivel:NIVEL[a.nivel]?a.nivel:'info'})).slice(0,3)}
const podeAvisos=()=>!!gk()?.avisos&&!window.JARVIS_DEMO&&!window.CONCILIA_CONFIG?.instancia&&!!window.Cloud?.client&&!!window.Cloud?.session;
function lerAvisos(){if(!podeAvisos()||Date.now()-ultimaLeitura<15*60*1000)return;ultimaLeitura=Date.now();
 Promise.resolve().then(()=>gk()?.avisos?.()).then(r=>{avisos=Array.isArray(r?.data)?r.data:[];pintarAvisos()}).catch(()=>{/* sem a função: nada */})}
function pintarAvisos(){const main=doc?.querySelector?.('.erp main');if(!main)return;main.querySelector(':scope>.pd-avisos')?.remove();const l=avisosVisiveis(avisos);if(!l.length)return;
 main.insertAdjacentHTML('afterbegin',`<div class="pd-avisos">${l.map(a=>`<div class="pd-aviso pd-aviso-${a.nivel}" role="${a.nivel==='urgente'?'alert':'status'}"><b>${NIVEL[a.nivel]}:</b> <span>${escH(a.texto)}</span><button type="button" class="pd-aviso-x" data-pd-aviso="${escH(a.id)}" aria-label="Fechar o aviso" title="Fechar">×</button></div>`).join('')}</div>`)}
doc?.addEventListener?.('click',e=>{const b=e.target.closest?.('[data-pd-aviso]');if(!b)return;try{sessionStorage.setItem(CH_DISP,JSON.stringify([...dispensados(),b.dataset.pdAviso].slice(-50)))}catch{/* ok */}pintarAvisos()});
setInterval(lerAvisos,60*1000);

// ───────────── Busca Ctrl+K: setas para andar nos resultados ─────────────
doc?.addEventListener?.('keydown',e=>{if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;const res=doc.getElementById?.('bgRes');if(!res||!e.target.closest?.('#bgQ,#bgRes'))return;
 const l=[...res.querySelectorAll('button.dropitem,button[data-bg-dica]')];if(!l.length)return;e.preventDefault();const i=l.indexOf(doc.activeElement);
 const n=e.key==='ArrowDown'?(i<0?0:Math.min(l.length-1,i+1)):(i<=0?-1:i-1);if(n<0)doc.getElementById('bgQ')?.focus();else l[n].focus()});

// ───────────── "Pular para o conteúdo" ─────────────
function pularLink(){if(!doc?.body||doc.getElementById('pdPular'))return;const a=doc.createElement('a');a.id='pdPular';a.className='pd-pular';a.href='#';a.textContent='Pular para o conteúdo';
 a.addEventListener('click',e=>{e.preventDefault();const v=doc.getElementById('view');if(v){v.tabIndex=-1;v.focus()}});doc.body.prepend(a)}

// ───────────── Depois de cada desenho ─────────────
let ultima=null;
function depois(){if(!doc?.getElementById)return;const view=doc.getElementById('view');if(!view||!view.querySelectorAll)return;
 const nova=(typeof page!=='undefined'?page:'')!==ultima;ultima=typeof page!=='undefined'?page:'';
 pularLink();
 if(nova&&!calmo()){view.classList.remove('pd-entra');void view.offsetWidth;view.classList.add('pd-entra');setTimeout(()=>view.classList.remove('pd-entra'),700)}
 for(const el of view.querySelectorAll('.empty:not(.pd-esq):not(.pd-vazio)'))CARREGANDO.test(el.textContent.trim())?esqueleto(el):vazio(el);
 [...view.querySelectorAll('table')].forEach((t,i)=>{try{prepararTabela(t,i)}catch{/* a tabela fica como veio */}});
 contar(view,nova);
 lerAvisos();pintarAvisos()}
// Redesenhar a mesma tela (marcar uma caixa, filtrar, salvar) não pode jogar as listas para o topo nem tirar o foco do
// campo: guarda a rolagem das tabelas, a da página e o campo em foco antes, e devolve depois.
function guardar(){const view=doc?.getElementById?.('view');if(!view?.querySelectorAll)return null;const a=doc.activeElement;let foco=null;
 try{if(a&&a!==view&&view.contains(a)){if(a.id)foco='#'+CSS.escape(a.id);else{const at=[...a.attributes].find(x=>x.name.startsWith('data-'));if(at)foco=`${a.tagName.toLowerCase()}[${at.name}="${CSS.escape(at.value)}"]`}}}catch{foco=null}
 return {page:typeof page!=='undefined'?page:'',rol:[...view.querySelectorAll('.tablewrap,.gflista')].map(e=>[e.scrollTop,e.scrollLeft]),foco,topo:foco&&a?a.getBoundingClientRect().top:null,y:window.scrollY}}
function devolver(g){if(!g||g.page!==(typeof page!=='undefined'?page:''))return;const view=doc.getElementById('view');if(!view)return;const l=[...view.querySelectorAll('.tablewrap,.gflista')];
 if(l.length===g.rol.length)l.forEach((e,i)=>{const [t,lf]=g.rol[i];if(t)e.scrollTop=t;if(lf)e.scrollLeft=lf});
 if(Math.abs(window.scrollY-g.y)>1)window.scrollTo(window.scrollX,g.y);
 // O item clicado fica parado sob o mouse, mesmo que algo acima dele mude de altura (ex.: a barra "Baixar 1 selecionado").
 let el=null;if(g.foco){try{el=view.querySelector(g.foco)}catch{el=null}}
 if(el&&(doc.activeElement===doc.body||!doc.activeElement)){try{el.focus({preventScroll:true})}catch{/* sem foco */}}
 if(el&&g.topo!=null){const d=el.getBoundingClientRect().top-g.topo;if(Math.abs(d)>1&&!el.closest('.modal'))window.scrollBy(0,d)}}
// ───────────── Menu lateral ─────────────
// O app inteiro (com o menu) é redesenhado a cada clique: sem isto, o menu voltava ao topo, o item clicado perdia o
// foco e não ficava marcado. Agora a rolagem do menu fica onde estava, o item clicado continua sob o mouse, com o
// foco, e fica com um destaque suave de "usado agora" até o próximo clique no menu.
const MENU_ROL='.erp .side .menu,.erp aside,.erp .subnav';
let menuRecente=null; // [seletor, ordem entre os iguais]
function chaveMenu(el){const b=el?.closest?.('[data-nav],[data-mtoggle],[data-mgrupo],[data-msec],[data-mfav]');if(!b||!b.closest('.erp .side,.erp aside'))return null;
 const at=['data-nav','data-mtoggle','data-mgrupo','data-msec','data-mfav'].find(x=>b.hasAttribute(x));const sel=`${b.tagName.toLowerCase()}[${at}="${CSS.escape(b.getAttribute(at))}"]`;
 return [sel,[...doc.querySelectorAll(sel)].filter(x=>x.closest('.erp .side,.erp aside')).indexOf(b)]}
function acharMenu(k){if(!k)return null;try{const l=[...doc.querySelectorAll(k[0])].filter(x=>x.closest('.erp .side,.erp aside'));return l[k[1]]||l[0]||null}catch{return null}}
doc?.addEventListener?.('pointerdown',e=>{const k=chaveMenu(e.target);if(k)menuRecente=k},true);
doc?.addEventListener?.('keydown',e=>{if(e.key==='Enter'||e.key===' '){const k=chaveMenu(e.target);if(k)menuRecente=k}},true);
function guardarMenu(){const rol=[...doc.querySelectorAll(MENU_ROL)].map(e=>e.scrollTop);const a=doc.activeElement,k=chaveMenu(a);
 return {rol,foco:k,topo:k?a.getBoundingClientRect().top:null}}
function devolverMenu(g){if(!g)return;const l=[...doc.querySelectorAll(MENU_ROL)];if(l.length===g.rol.length)l.forEach((e,i)=>{if(g.rol[i]&&Math.abs(e.scrollTop-g.rol[i])>1)e.scrollTop=g.rol[i]});
 for(const x of doc.querySelectorAll('.pd-recente'))x.classList.remove('pd-recente');
 const r=acharMenu(menuRecente);if(r&&!r.classList.contains('active'))r.classList.add('pd-recente');
 const el=acharMenu(g.foco);if(!el)return;
 if(doc.activeElement===doc.body||!doc.activeElement){try{el.focus({preventScroll:true})}catch{/* sem foco */}}
 const sc=el.closest('.menu')||el.closest('aside');if(!sc)return;
 // Fica sob o mouse (um grupo que abriu ou fechou acima dele não o empurra) e, se mesmo assim sair da área, aparece.
 if(g.topo!=null){const d=el.getBoundingClientRect().top-g.topo;if(Math.abs(d)>1)sc.scrollTop+=d}
 const rs=sc.getBoundingClientRect(),re=el.getBoundingClientRect();if(re.top<rs.top||re.bottom>rs.bottom)el.scrollIntoView({block:'nearest'})}
if(typeof render==='function'){const r0=render;render=function(){let g=null,gm=null;try{g=guardar()}catch{/* segue */}try{gm=guardarMenu()}catch{/* segue */}const r=r0.apply(this,arguments);try{devolver(g)}catch{/* segue */}try{devolverMenu(gm)}catch{/* segue */}try{depois()}catch{/* nunca atrapalha a tela */}return r}}

window.AjudaLoja={link,capitulo,htmlAcademia,ajuda,CAPITULOS,TELAS_CAP,partesNumero,formatar,valorOrdem,comparar,convite,avisosVisiveis,PAGINA};
})();
