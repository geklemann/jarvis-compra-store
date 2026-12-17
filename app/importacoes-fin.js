// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Importações › Financeiro (14/12/2026, pedido do dono; vale também para a Compra Store). Três partes:
//  1. Contratos e saldos: cada contrato da importação (de câmbio, com o fornecedor, de frete…) com o valor X, a taxa e os
//     usos. Saldo = valor − usado; reservado = o que falta pagar nas parcelas dos processos ligadas ao contrato;
//     disponível = saldo − reservado. O pagamento de uma parcela (Importações › Pagamentos ou a guia Pagamentos do
//     processo) pode sair de um contrato: grava o uso aqui e a parcela lá, com a taxa do contrato como câmbio pago.
//     Também: a variação cambial contra o câmbio estimado de cada processo, os vencimentos e a planilha (CSV).
//  2. Solicitações de pagamento: o pedido (uma tarefa) que vai para o administrador nos Avisos do sino e no alerta do
//     celular; ele aprova, recusa (com o motivo) ou registra o pagamento. Ações só pela função solic_pagamento_acao.
//  3. Mensagens: o canal Geral, a conversa de cada solicitação e as conversas a dois entre os usuários da empresa.
// Banco: supabase/migrations/20261231350000_importacoes_financeiro.sql. Sem nuvem, os contratos e as solicitações ficam
// neste navegador; as mensagens precisam da nuvem (são entre pessoas).
(()=>{
Object.assign(paths,{chat:'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5',contrato:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',copy:paths.copy||'M8 8h11v13H8z M5 16V3h11'});
const I=()=>window.Importacoes;
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const r2=n=>Math.round((Number(n)||0)*100)/100;
const num=v=>I()?.num?I().num(v):(Number(String(v??'').replace(/\./g,'').replace(',','.'))||0);
const dBR=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const dinheiro=(v,moeda='BRL')=>{try{return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:moeda||'BRL'})}catch{return `${moeda} ${Number(v||0).toFixed(2)}`}};
const quem=()=>window.Cloud?.session?.user?.email||'—';
const euId=()=>window.Cloud?.session?.user?.id||null;
const nuvem=()=>!!(window.Cloud?.client&&window.Cloud?.ws);
const ehDono=()=>(window.Cloud?.role||'owner')==='owner';
// Responsável pelo financeiro: o administrador ou quem grava no financeiro (a mesma regra de solic_pagamento_acao).
const ehResp=()=>ehDono()||!!window.Acesso?.permite?.(['owner','financeiro'],['financeiro:w']);
const novoId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const podeGravar=()=>(window.Acesso?window.Acesso.permite(['owner','member','estoque','financeiro'],['estoque:w','financeiro:w']):['owner','member','estoque','financeiro'].includes(window.Cloud?.role||'owner'))&&!window.Perfis?.somenteLeitura?.(page);
const MOEDAS=['USD','CNY','EUR','BRL'];

// ═════════════ 1. Contratos: regras ═════════════
const TIPOS_CT={cambio:'Contrato de câmbio',fornecedor:'Contrato com o fornecedor',frete:'Frete / agente de carga',outro:'Outro'};
const SIT_CT={aberto:['Em aberto','info'],vence:['Vence em 30 dias','warn'],vencido:['Vencido com saldo','bad'],utilizado:['Todo utilizado','ok'],encerrado:['Encerrado','ok'],cancelado:['Cancelado','']};
function normalizarCt(c={}){return {...c,id:c.id||novoId('ct-'),numero:String(c.numero||'').trim(),tipo:TIPOS_CT[c.tipo]?c.tipo:'cambio',contraparte:c.contraparte||'',moeda:MOEDAS.includes(c.moeda)?c.moeda:'USD',
 valor:r2(num(c.valor)),taxa:c.taxa==null||c.taxa===''?null:num(c.taxa),data_contrato:c.data_contrato||null,vencimento:c.vencimento||null,status:['aberto','encerrado','cancelado'].includes(c.status)?c.status:'aberto',
 processos:Array.isArray(c.processos)?c.processos:[],movimentos:Array.isArray(c.movimentos)?c.movimentos:[],observacao:c.observacao||''}}
const usadoDe=c=>r2(normalizarCt(c).movimentos.reduce((s,m)=>s+num(m.valor),0));
/** Parcelas dos processos ligadas ao contrato (g.contrato) ainda não pagas por inteiro: o saldo delas fica reservado. */
function parcelasDoContrato(c,processos){c=normalizarCt(c);const N=I()?.normalizar||(x=>x),pagoDe=I()?.pagoDe||(()=>0);
 return (processos||[]).map(N).filter(p=>p.status!=='cancelado').flatMap(p=>(p.pagamentos||[]).filter(g=>g.contrato===c.id).map(g=>({p,g,moeda:g.moeda||p.moeda,saldo:r2(num(g.valor)-pagoDe(g))})))}
/** Resumo do contrato: valor, usado, saldo, reservado (parcelas abertas na mesma moeda), disponível, % usado, em reais
 *  pela taxa, a situação e a variação cambial (taxa do contrato − câmbio estimado do processo) × valor usado. */
function resumoContrato(c,processos=[],d=hoje()){c=normalizarCt(c);const usado=usadoDe(c),saldo=r2(c.valor-usado),parc=parcelasDoContrato(c,processos);
 const reservado=r2(parc.filter(x=>x.moeda===c.moeda&&x.saldo>0.005).reduce((s,x)=>s+x.saldo,0)),disponivel=r2(saldo-reservado),tx=num(c.taxa);
 const emR=v=>c.moeda==='BRL'?r2(v):tx>0?r2(v*tx):null;
 let variacao=0,comVar=0;const N=I()?.normalizar||(x=>x);
 for(const m of c.movimentos){const p=m.processo_id&&(processos||[]).map(N).find(x=>x.id===m.processo_id);const est=num(p?.cambio);if(c.moeda!=='BRL'&&tx>0&&est>0&&p?.moeda===c.moeda){variacao+=(tx-est)*num(m.valor);comVar++}}
 let situacao=c.status==='cancelado'?'cancelado':c.status==='encerrado'?'encerrado':saldo<=0.005?'utilizado':c.vencimento&&c.vencimento<d?'vencido':c.vencimento&&diasEntre(d,c.vencimento)<=30?'vence':'aberto';
 return {valor:c.valor,usado,saldo,reservado,disponivel,pct:c.valor>0?Math.min(100,r2(usado/c.valor*100)):0,valorReais:emR(c.valor),usadoReais:emR(usado),saldoReais:emR(saldo),situacao,variacao:r2(variacao),comVariacao:comVar,parcelas:parc}}
function diasEntre(a,b){return Math.round((new Date(String(b).slice(0,10)+'T12:00:00')-new Date(String(a).slice(0,10)+'T12:00:00'))/864e5)}
/** Erros que impedem gravar o contrato. */
function validarCt(c,lista=[]){c=normalizarCt(c);const e=[];
 if(!c.numero)e.push('Informe o número do contrato.');else if((lista||[]).some(x=>x.id!==c.id&&String(x.numero).trim().toLowerCase()===c.numero.toLowerCase()))e.push(`Já existe o contrato ${c.numero}.`);
 if(!(c.valor>0))e.push('Informe o valor do contrato (maior que zero).');
 if(c.taxa!=null&&c.taxa<0)e.push('A taxa não pode ser negativa.');
 if(c.moeda!=='BRL'&&c.tipo==='cambio'&&!(c.taxa>0))e.push('Informe a taxa do câmbio contratado (R$ por 1 '+c.moeda+').');
 if(usadoDe(c)>c.valor+0.005)e.push(`Os usos (${dinheiro(usadoDe(c),c.moeda)}) passam do valor do contrato.`);
 if(c.data_contrato&&c.vencimento&&c.vencimento<c.data_contrato)e.push('O vencimento é anterior à data do contrato.');
 return e}
/** Novo uso no contrato (pagamento de uma parcela ou avulso). Recusa valor zero, contrato fechado e o que passa do saldo. */
function usar(c,{valor,data=hoje(),processo_id=null,parcela_id=null,descricao=''}={},por=quem()){c=normalizarCt(c);const v=r2(num(valor)),saldo=r2(c.valor-usadoDe(c));
 if(c.status!=='aberto')return {erro:`O contrato ${c.numero} está ${c.status}.`};
 if(!(v>0))return {erro:'Informe o valor usado.'};
 if(v>saldo+0.005)return {erro:`O valor passa do saldo do contrato ${c.numero} (${dinheiro(saldo,c.moeda)}).`};
 const m={id:novoId('mv-'),data,valor:v,processo_id,parcela_id,descricao:String(descricao||'').slice(0,200),por,em:new Date().toISOString()};
 return {contrato:{...c,movimentos:[...c.movimentos,m],processos:processo_id&&!c.processos.includes(processo_id)?[...c.processos,processo_id]:c.processos},mov:m}}
/** Totais de todos os contratos ativos, em reais pela taxa de cada um (sem taxa e fora do real: contados à parte). */
function resumoGeral(cts,processos,d=hoje()){const L=(cts||[]).map(normalizarCt).filter(c=>c.status!=='cancelado').map(c=>({c,r:resumoContrato(c,processos,d)}));let semTaxa=0;
 const soma=f=>r2(L.reduce((s,x)=>{const v=f(x);if(v==null){semTaxa++;return s}return s+v},0));
 const out={contratos:L.length,valor:soma(x=>x.r.valorReais),usado:soma(x=>x.r.usadoReais),saldo:soma(x=>x.c.status==='encerrado'?0:x.r.saldoReais),
  vencendo:L.filter(x=>x.r.situacao==='vence').length,vencidos:L.filter(x=>x.r.situacao==='vencido').length,variacao:r2(L.reduce((s,x)=>s+x.r.variacao,0))};
 out.semTaxa=L.filter(x=>x.r.valorReais==null).length;return out}
/** Taxa média ponderada dos contratos de uma moeda (para comparar o câmbio que se conseguiu). */
function taxaMedia(cts,moeda){const L=(cts||[]).map(normalizarCt).filter(c=>c.moeda===moeda&&c.status!=='cancelado'&&num(c.taxa)>0);const v=L.reduce((s,c)=>s+c.valor,0);return v>0?Math.round(L.reduce((s,c)=>s+c.valor*num(c.taxa),0)/v*1e6)/1e6:null}
/** Linhas da planilha (CSV) dos contratos. */
function csvContratos(cts,processos){const cel=v=>{const s=String(v??'');return /[;"\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s},n2=v=>v==null?'':String(r2(v)).replace('.',',');
 const linhas=[['Contrato','Tipo','Contraparte','Moeda','Valor','Taxa','Usado','Saldo','Reservado','Disponível','Saldo em R$','Data','Vencimento','Situação']];
 for(const c0 of cts||[]){const c=normalizarCt(c0),r=resumoContrato(c,processos);linhas.push([c.numero,TIPOS_CT[c.tipo],c.contraparte,c.moeda,n2(c.valor),c.taxa==null?'':String(c.taxa).replace('.',','),n2(r.usado),n2(r.saldo),n2(r.reservado),n2(r.disponivel),n2(r.saldoReais),c.data_contrato||'',c.vencimento||'',SIT_CT[r.situacao][0]])}
 return '﻿'+linhas.map(l=>l.map(cel).join(';')).join('\n')}

// ═════════════ 2. Solicitações: regras ═════════════
const SOL_ST={pendente:['Aguardando aprovação','warn'],aprovada:['Aprovada · a pagar','info'],paga:['Paga','ok'],recusada:['Recusada','bad'],cancelada:['Cancelada','']};
const ACAO_TXT={solicitada:'pediu o pagamento',comentar:'escreveu',cancelar:'cancelou',aprovar:'aprovou',recusar:'recusou',pagar:'registrou o pagamento',titulo:'lançou no contas a pagar'};
const FORMAS={pix:'Pix',boleto:'Boleto',transferencia:'Transferência (TED)',cartao:'Cartão',dinheiro:'Dinheiro',outro:'Outra'};
const DADOS_PH={pix:'Chave Pix (CPF/CNPJ, e-mail, celular ou aleatória)',boleto:'Linha digitável do boleto',transferencia:'Banco, agência e conta (e o titular, se for outro)',cartao:'Final do cartão / como pagar',dinheiro:'Com quem fica o dinheiro',outro:'Como pagar'};
function validarSol(s){const e=[];if(!String(s.descricao||'').trim())e.push('Descreva o pagamento.');if(!(num(s.valor)>0))e.push('Informe o valor (maior que zero).');if(!MOEDAS.includes(s.moeda||'BRL'))e.push('Moeda inválida.');
 if(s.origem==='financeiro'){if(!String(s.favorecido||'').trim())e.push('Informe para quem pagar (o favorecido).');if(!s.vencimento)e.push('Informe até quando pagar (o vencimento).');if(!FORMAS[s.forma_pagamento])e.push('Escolha a forma de pagamento.');
  else if(['pix','boleto','transferencia'].includes(s.forma_pagamento)&&!String(s.dados_pagamento||'').trim())e.push(`Informe os dados para pagar (${FORMAS[s.forma_pagamento]}).`);
  const doc=String(s.favorecido_doc||'').replace(/\D/g,'');if(doc&&doc.length!==11&&doc.length!==14)e.push('O CPF/CNPJ do favorecido está incompleto.')}
 return e}
/** A mesma regra do banco (solic_pagamento_acao): quem pode fazer cada ação numa solicitação. resp = o administrador
 *  ou quem grava no financeiro; quem não é administrador não aprova, não lança nem paga o próprio pedido. */
function podeAcao(s,acao,{dono=false,eu=null,resp=dono}={}){const aberta=['pendente','aprovada'].includes(s.status),meu=!!eu&&s.solicitante_id===eu,r=dono||resp,conf=r&&(dono||!meu);
 if(acao==='comentar')return true;if(acao==='cancelar')return aberta&&(dono||meu);
 if(acao==='aprovar')return conf&&s.status==='pendente';if(acao==='recusar')return r&&aberta;if(acao==='pagar')return conf&&aberta;
 if(acao==='titulo')return conf&&s.status==='aprovada'&&!s.payable_id&&(s.moeda||'BRL')==='BRL';return false}
/** Avisos do sino: para o administrador, as pendentes (e as aprovadas a pagar); para quem pediu, as respondidas de hoje. */
function avisosSol(lista,{dono=false,eu=null,resp=dono}={},d=hoje()){const L=lista||[],out=[],tela=X=>X.some(s=>s.origem==='financeiro')?'finsolic':'impsolic';
 const minhasResp=()=>{const r=L.filter(s=>s.solicitante_id===eu&&['aprovada','recusada','paga'].includes(s.status)&&String(s.respondido_em||'').slice(0,10)===d);if(r.length)out.push(['info','wallet',`${r.length} solicitação(ões) sua(s) respondida(s) hoje`,r.map(s=>SOL_ST[s.status][0]).join(' · '),tela(r)])};
 if(dono||resp){const P=L.filter(s=>dono||s.solicitante_id!==eu),p=P.filter(s=>s.status==='pendente'),a=P.filter(s=>s.status==='aprovada'),urg=p.filter(s=>s.prioridade==='urgente').length;
  if(p.length)out.push([urg?'bad':'warn','wallet',`${p.length} solicitação(ões) de pagamento para você${urg?` · ${urg} urgente(s)`:''}`,somaTxt(p),tela(p)]);
  if(a.length)out.push(['info','wallet',`${a.length} pagamento(s) aprovado(s) a registrar`,somaTxt(a),tela(a)]);
  if(!dono)minhasResp()}
 else minhasResp();
 return out}
function somaTxt(L){const por={};for(const s of L)por[s.moeda||'BRL']=r2((por[s.moeda||'BRL']||0)+num(s.valor));return Object.entries(por).map(([m,v])=>dinheiro(v,m)).join(' + ')}

// ═════════════ 3. Mensagens: regras ═════════════
/** Canal da conversa a dois: sempre o mesmo para o par, na ordem dos ids (igual à checagem do banco). */
const canalDm=(a,b)=>'dm:'+[String(a),String(b)].sort().join(':');
const outroDoDm=(canal,eu)=>{const [,a,b]=String(canal).split(':');return a===eu?b:a};
/** Mensagens não lidas: as de outra pessoa depois da última vez que eu abri o canal. */
function naoLidas(msgs,vistos,eu){const n={};for(const m of msgs||[]){if(m.autor_id===eu)continue;if(m.created_at>(vistos[m.canal]||''))n[m.canal]=(n[m.canal]||0)+1}return n}

// ═════════════ Dados ═════════════
const st={cts:null,sols:null,carregando:false,erro:'',ed:null,erros:[],ctFiltro:'ativos',solFiltro:'abertas',busca:'',
 msgs:[],msgEm:0,canal:'geral',equipe:null,rt:null,vistos:null};
window.Reiniciar?.registrar(st,['ctFiltro','solFiltro','busca']);
const LOC_CT='eb_imp_contratos_local',LOC_SOL='eb_imp_solic_local';
const lerL=k=>{try{return JSON.parse(localStorage.getItem(k)||'[]')}catch{return []}},gravarL=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const PAGINAS=['impcontratos','impsolic','finsolic','mensagens','importacoes','imppag'];
const redesenhar=()=>{if(PAGINAS.includes(page)&&!document.querySelector('.modalback'))render();else window.ERP_MENU&&typeof render==='function'&&!document.querySelector('.modalback')&&document.querySelector('[data-erp="avisos"]')&&render()};
async function carregar(forcar){if(st.carregando||(st.cts&&st.sols&&!forcar))return;
 if(!nuvem()){st.cts=lerL(LOC_CT).map(normalizarCt);st.sols=lerL(LOC_SOL);return}
 st.carregando=true;
 try{const c=Cloud.client,ws=Cloud.ws;const [a,b]=await Promise.all([c.from('importacoes_contratos').select('*').eq('workspace_id',ws).order('created_at',{ascending:false}).limit(1000),c.from('solicitacoes_pagamento').select('*').eq('workspace_id',ws).order('created_at',{ascending:false}).limit(500)]);
  if(a.error)throw a.error;if(b.error)throw b.error;st.cts=(a.data||[]).map(normalizarCt);st.sols=b.data||[];st.erro=''}
 catch(e){st.cts=st.cts||[];st.sols=st.sols||[];st.erro=e.message||String(e)}
 finally{st.carregando=false}redesenhar()}
const pronto=()=>{if(!st.cts||!st.sols)carregar();I()?.pronto?.();return !!(st.cts&&st.sols)};
const processos=()=>I()?.lista?.()||[];
async function gravarCt(c,acao){c=normalizarCt(c);const agora=new Date().toISOString(),novo=!(st.cts||[]).some(x=>x.id===c.id);const row={...c,updated_at:agora,created_at:c.created_at||agora,criado_por:c.criado_por||quem()};delete row._novo;
 if(nuvem()){const {data,error}=await Cloud.client.from('importacoes_contratos').upsert({...row,workspace_id:Cloud.ws},{onConflict:'workspace_id,id'}).select().single();if(error)throw error;Object.assign(row,data||{})}
 const l=(st.cts||[]).filter(x=>x.id!==row.id);l.unshift(normalizarCt(row));st.cts=l;if(!nuvem())gravarL(LOC_CT,l);
 audit(acao||(novo?'Contrato de importação cadastrado':'Contrato de importação alterado'),`${row.numero} · ${dinheiro(row.valor,row.moeda)}`);return normalizarCt(row)}

// ═════════════ Tela: Contratos e saldos ═════════════
const badgeSit=s=>{const [t,c]=SIT_CT[s]||[s,''];return `<span class="badge ${c}">${t}</span>`};
function contratosView(){if(!pronto())return '<div class="empty">Carregando os contratos…</div>';
 const P=processos(),G=resumoGeral(st.cts,P),q=normalized(st.busca.trim()),pode=podeGravar();
 let L=st.cts.map(c=>({c,r:resumoContrato(c,P)}));
 if(st.ctFiltro==='ativos')L=L.filter(x=>!['cancelado','encerrado','utilizado'].includes(x.r.situacao));else if(st.ctFiltro==='fechados')L=L.filter(x=>['cancelado','encerrado','utilizado'].includes(x.r.situacao));
 if(q)L=L.filter(x=>normalized(`${x.c.numero} ${x.c.contraparte} ${TIPOS_CT[x.c.tipo]} ${x.c.observacao}`).includes(q));
 const medias=MOEDAS.filter(m=>m!=='BRL').map(m=>[m,taxaMedia(st.cts,m)]).filter(([,t])=>t);
 return `${!nuvem()?'<div class="notice"><strong>Modo local.</strong> Sem login na nuvem, os contratos ficam só neste navegador.</div>':''}${st.erro?`<div class="notice">Não consegui ler os contratos: ${esc(st.erro)}</div>`:''}
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">Contratado</span><span class="kpiv">${money(G.valor)}</span><span class="kpis">${G.contratos} contrato(s)${G.semTaxa?` · ${G.semTaxa} sem taxa`:''}</span></div>
  <div class="card kpi"><span class="kpil">Já utilizado</span><span class="kpiv">${money(G.usado)}</span><span class="kpis">${G.valor?Math.round(G.usado/G.valor*100)+'% do contratado':'—'}</span></div>
  <div class="card kpi"><span class="kpil">Saldo dos contratos</span><span class="kpiv green">${money(G.saldo)}</span><span class="kpis">${G.vencidos?`<span class="red">${G.vencidos} vencido(s) com saldo</span>`:G.vencendo?`${G.vencendo} vence(m) em 30 dias`:'em reais pela taxa de cada um'}</span></div>
  <div class="card kpi"><span class="kpil">Variação cambial</span><span class="kpiv ${G.variacao>0.005?'red':G.variacao<-0.005?'green':''}">${money(G.variacao)}</span><span class="kpis">${G.variacao>0.005?'pago acima do câmbio estimado':G.variacao<-0.005?'economia contra o estimado':'contra o câmbio estimado dos processos'}</span></div></div>
 ${medias.length?`<p class="caption">Taxa média contratada: ${medias.map(([m,t])=>`<b>${m}</b> R$ ${t.toLocaleString('pt-BR',{minimumFractionDigits:4,maximumFractionDigits:4})}`).join(' · ')}</p>`:''}
 <div class="imp-bar"><div class="searchin">${icon('search')}<input id="ctBusca" type="search" placeholder="Buscar contrato, banco, fornecedor…" value="${esc(st.busca)}" autocomplete="off"></div>
  <div class="segtabs" role="tablist">${[['ativos','Com saldo'],['fechados','Utilizados e encerrados'],['todos','Todos']].map(([k,t])=>`<button role="tab" aria-selected="${st.ctFiltro===k}" class="${st.ctFiltro===k?'active':''}" data-ct-filtro="${k}">${t}</button>`).join('')}</div>
  <button class="small" data-ct-csv ${st.cts.length?'':'disabled'}>${icon('download')} Planilha</button>${pode?`<button class="primary" data-ct-novo>${icon('plus')} Novo contrato</button>`:''}</div>
 <div class="tablebox"><div class="tablewrap"><table><thead><tr><th>Contrato</th><th>Contraparte</th><th class="num">Valor</th><th class="num">Utilizado</th><th class="num">Saldo</th><th class="num">Disponível</th><th>Uso</th><th>Vencimento</th><th>Situação</th><th></th></tr></thead><tbody>
 ${L.map(({c,r})=>`<tr class="clickrow" data-ct-abrir="${esc(c.id)}"><td><strong class="mono">${esc(c.numero)}</strong><br><span class="caption">${esc(TIPOS_CT[c.tipo])}${c.taxa?` · taxa ${esc(String(c.taxa).replace('.',','))}`:''}</span></td><td>${esc(c.contraparte||'—')}${c.processos.length?`<br><span class="caption">${c.processos.length} processo(s)</span>`:''}</td>
  <td class="num">${dinheiro(c.valor,c.moeda)}${r.valorReais!=null&&c.moeda!=='BRL'?`<br><span class="caption">≈ ${money(r.valorReais)}</span>`:''}</td><td class="num">${dinheiro(r.usado,c.moeda)}</td><td class="num"><strong>${dinheiro(r.saldo,c.moeda)}</strong>${r.saldoReais!=null&&c.moeda!=='BRL'?`<br><span class="caption">≈ ${money(r.saldoReais)}</span>`:''}</td>
  <td class="num ${r.disponivel<-0.005?'red':''}">${dinheiro(r.disponivel,c.moeda)}${r.reservado>0.005?`<br><span class="caption">${dinheiro(r.reservado,c.moeda)} reservado</span>`:''}</td>
  <td style="min-width:110px"><div class="ct-barra" title="${r.pct}% utilizado"><i style="width:${r.pct}%"></i></div><span class="caption">${String(r.pct).replace('.',',')}%</span></td><td>${dBR(c.vencimento)}</td><td>${badgeSit(r.situacao)}</td>
  <td>${pode&&c.status==='aberto'&&r.saldo>0.005?`<button class="small quiet" data-ct-sol="${esc(c.id)}" title="Pedir ao administrador o pagamento com este contrato">${icon('wallet')} Solicitar</button>`:''}</td></tr>`).join('')||`<tr><td colspan="10" class="empty">${st.cts.length?'Nenhum contrato com esse filtro.':`Nenhum contrato cadastrado.${pode?' Clique em <strong>Novo contrato</strong> e informe o valor: o saldo passa a ser acompanhado aqui.':''}`}</td></tr>`}
 </tbody></table></div></div>`}

function abrirCt(id){pronto();const c=id?st.cts.find(x=>x.id===id):null;if(id&&!c)return;
 st.ed=structuredClone(c?normalizarCt(c):normalizarCt({numero:proximoCt(),data_contrato:hoje()}));st.ed._novo=!c;st.erros=[];
 modal(c?`Contrato ${c.numero}`:'Novo contrato',`<div id="ctEd">${ctHtml()}</div>`);document.querySelector('.modalback .modal')?.classList.add('modalwide')}
function proximoCt(){const ano=hoje().slice(2,4);let n=0;for(const c of st.cts||[]){const m=String(c.numero).match(/^CT(\d+)\/(\d{2})$/i);if(m&&m[2]===ano)n=Math.max(n,+m[1])}return `CT${String(n+1).padStart(3,'0')}/${ano}`}
const campo=(f,rot,v,extra='')=>`<div class="field"><label for="ctf-${f}">${rot}</label><input id="ctf-${f}" data-ctf="${f}" value="${esc(v??'')}" ${extra}></div>`;
const escolha=(f,rot,v,ops)=>`<div class="field"><label for="ctf-${f}">${rot}</label><select id="ctf-${f}" data-ctf="${f}">${ops.map(([k,t])=>`<option value="${esc(k)}" ${String(v??'')===String(k)?'selected':''}>${esc(t)}</option>`).join('')}</select></div>`;
function ctHtml(){const c=st.ed,ro=!podeGravar(),P=processos(),r=resumoContrato(c,P),pn=id=>P.find(p=>p.id===id);
 const procs=P.filter(p=>p.status!=='cancelado').map(p=>I().normalizar(p));
 return `${st.erros.length?`<div class="notice imp-erros" role="alert"><strong>Confira antes de salvar:</strong><br>${st.erros.map(esc).join('<br>')}</div>`:''}
 <div class="grid three">${campo('numero','Nº do contrato',c.numero,'autocomplete="off" placeholder="Nº no banco ou CT001/26"')}${escolha('tipo','Tipo',c.tipo,Object.entries(TIPOS_CT))}${campo('contraparte','Banco, corretora ou parceiro',c.contraparte,'placeholder="Ex.: Banco do Brasil"')}</div>
 <div class="grid three">${escolha('moeda','Moeda',c.moeda,MOEDAS.map(m=>[m,m]))}${campo('valor',`Valor do contrato (${esc(c.moeda)})`,c.valor||'','type="number" min="0" step="0.01" inputmode="decimal"')}${campo('taxa',`Taxa (R$ por 1 ${esc(c.moeda)})`,c.taxa??'','type="number" min="0" step="0.000001" inputmode="decimal" '+(c.moeda==='BRL'?'disabled':''))}</div>
 <div class="grid three">${campo('data_contrato','Data do contrato',c.data_contrato||'','type="date"')}${campo('vencimento','Vencimento / liquidação',c.vencimento||'','type="date"')}${escolha('status','Situação',c.status,[['aberto','Em aberto'],['encerrado','Encerrado'],['cancelado','Cancelado']])}</div>
 <div class="field"><label>Processos ligados</label><div class="ct-procs">${procs.map(p=>`<label class="ct-proc"><input type="checkbox" class="check" data-ct-proc="${esc(p.id)}" ${c.processos.includes(p.id)?'checked':''} ${ro?'disabled':''}> <span class="mono">${esc(p.numero)}</span> <span class="caption">${esc(p.fornecedor||'')}</span></label>`).join('')||'<span class="caption">Nenhum processo de importação.</span>'}</div></div>
 <div class="field"><label for="ctf-observacao">Observações</label><textarea id="ctf-observacao" data-ctf="observacao" rows="2">${esc(c.observacao)}</textarea></div>
 <div class="grid kpis4 imp-kp"><div class="card kpi"><span class="kpil">Valor</span><span class="kpiv">${dinheiro(c.valor,c.moeda)}</span><span class="kpis">${r.valorReais!=null&&c.moeda!=='BRL'?'≈ '+money(r.valorReais):'&nbsp;'}</span></div><div class="card kpi"><span class="kpil">Utilizado</span><span class="kpiv">${dinheiro(r.usado,c.moeda)}</span><span class="kpis">${String(r.pct).replace('.',',')}%</span></div><div class="card kpi"><span class="kpil">Saldo</span><span class="kpiv green">${dinheiro(r.saldo,c.moeda)}</span><span class="kpis">${r.reservado>0.005?dinheiro(r.reservado,c.moeda)+' reservado':'nada reservado'}</span></div><div class="card kpi"><span class="kpil">Disponível</span><span class="kpiv ${r.disponivel<-0.005?'red':''}">${dinheiro(r.disponivel,c.moeda)}</span><span class="kpis">${r.disponivel<-0.005?'parcelas passam do saldo':'livre para novos pagamentos'}</span></div></div>
 <h3 style="margin:14px 0 6px">Extrato do contrato</h3>
 <div class="tablewrap"><table><thead><tr><th>Data</th><th>Uso</th><th class="num">Valor</th><th class="num">Saldo depois</th><th>Por</th><th></th></tr></thead><tbody>
 ${(()=>{let s=c.valor;return c.movimentos.slice().sort((a,b)=>String(a.data).localeCompare(String(b.data))).map(m=>{s=r2(s-num(m.valor));const p=pn(m.processo_id),g=p?.pagamentos?.find(x=>x.id===m.parcela_id);
  return `<tr><td>${dBR(m.data)}</td><td>${p?`<span class="mono">${esc(p.numero)}</span> · `:''}${esc(m.descricao||(g?(g.descricao||'parcela'):'uso avulso'))}</td><td class="num">${dinheiro(m.valor,c.moeda)}</td><td class="num">${dinheiro(s,c.moeda)}</td><td class="caption">${esc(m.por||'')}</td><td>${ro?'':`<button class="small quiet" data-ct-rmmov="${esc(m.id)}" title="${m.parcela_id?'Desfaz o uso e o pagamento registrado na parcela do processo':'Remove o uso'}">${icon('close')}</button>`}</td></tr>`}).join('')})()||'<tr><td colspan="6" class="empty">Nenhum uso ainda.</td></tr>'}
 </tbody></table></div>
 ${r.parcelas.length?`<h3 style="margin:14px 0 6px">Parcelas dos processos ligadas a este contrato</h3><div class="tablewrap"><table><thead><tr><th>Processo</th><th>Parcela</th><th>Vencimento</th><th class="num">Valor</th><th class="num">Falta pagar</th></tr></thead><tbody>${r.parcelas.map(x=>`<tr><td class="mono">${esc(x.p.numero)}</td><td>${esc(x.g.descricao||x.g.tipo||'')}</td><td>${dBR(x.g.vencimento)}</td><td class="num">${dinheiro(x.g.valor,x.moeda)}</td><td class="num">${x.saldo>0.005?dinheiro(x.saldo,x.moeda):'<span class="badge ok">paga</span>'}</td></tr>`).join('')}</tbody></table></div>`:''}
 ${ro||c._novo?'':`<div class="ct-uso"><strong>Uso avulso</strong> <span class="caption">(um pagamento que não está nas parcelas dos processos)</span><div class="row wrap" style="margin-top:6px"><input type="date" id="ctUsoData" value="${hoje()}" aria-label="Data do uso"><input type="number" id="ctUsoValor" min="0" step="0.01" placeholder="Valor (${esc(c.moeda)})" aria-label="Valor do uso"><input id="ctUsoDesc" placeholder="Descrição (ex.: taxa do banco)" aria-label="Descrição do uso"><button class="small" data-ct-uso>${icon('plus')} Lançar uso</button></div></div>`}
 ${r.comVariacao?`<p class="caption">Variação cambial: ${money(r.variacao)} (${r.comVariacao} uso(s) com processo de câmbio estimado), pela taxa do contrato contra o câmbio estimado de cada processo.</p>`:''}
 <div class="modalfoot">${!c._novo&&!ro&&!c.movimentos.length?`<button class="quiet" data-ct-excluir style="margin-right:auto">${icon('trash')} Excluir</button>`:''}<button data-action="close">${ro?'Fechar':'Cancelar'}</button>${ro?'':`<button class="primary" data-ct-salvar>Salvar contrato</button>`}</div>`}
function coletarCt(){const c=st.ed,root=$('#ctEd');if(!c||!root)return;
 root.querySelectorAll('[data-ctf]').forEach(el=>{const f=el.dataset.ctf,v=el.value;c[f]=f==='valor'?num(v):f==='taxa'?(v===''?null:num(v)):v||(['data_contrato','vencimento'].includes(f)?null:'')});
 c.processos=[...root.querySelectorAll('[data-ct-proc]')].filter(x=>x.checked).map(x=>x.dataset.ctProc)}
const redesenharCt=()=>{const el=$('#ctEd');if(el){const m=el.closest('.modal'),y=m?.scrollTop;el.innerHTML=ctHtml();if(m&&y!=null)m.scrollTop=y}};
async function salvarCt(){coletarCt();st.erros=validarCt(st.ed,st.cts);if(st.erros.length)return redesenharCt();
 try{const g=await gravarCt(st.ed);toast(`Contrato ${g.numero} salvo.`);st.ed=null;closeModal();render()}catch(e){toast(e.message||String(e))}}
/** Remove um uso. Se veio do pagamento de uma parcela, desfaz também o valor pago na parcela (o processo é regravado). */
async function removerUso(mid){const c=normalizarCt(st.ed),m=c.movimentos.find(x=>x.id===mid);if(!m)return;
 const novo={...c,movimentos:c.movimentos.filter(x=>x.id!==mid)};
 try{if(m.parcela_id&&m.processo_id){const p=structuredClone(processos().find(x=>x.id===m.processo_id));const g=p?.pagamentos?.find(x=>x.id===m.parcela_id);
   if(g){const pago=r2(I().pagoDe(g)-num(m.valor));g.valor_pago=pago>0.005?pago:null;if(!(pago>0.005)){g.pago_em=null;g.cambio_pago=null}await I().gravar(p,'Pagamento de importação desfeito (uso do contrato removido)')}}
  const g2=await gravarCt(novo,'Uso de contrato de importação removido');st.ed={...structuredClone(g2),_novo:false};redesenharCt();render();toast('Uso removido.')}catch(e){toast(e.message||String(e))}}
async function lancarUso(){const v=$('#ctUsoValor')?.value,dt=$('#ctUsoData')?.value,ds=$('#ctUsoDesc')?.value;const r=usar(st.ed,{valor:v,data:dt||hoje(),descricao:ds||'Uso avulso'});if(r.erro)return toast(r.erro);
 try{const g=await gravarCt(r.contrato,'Uso de contrato de importação lançado');st.ed={...structuredClone(g),_novo:false};redesenharCt();render();toast('Uso lançado.')}catch(e){toast(e.message||String(e))}}

// ─── Ligação com o pagamento das parcelas (web/importacoes.js) ───
/** Opções de contrato para pagar a parcela: os abertos da mesma moeda com saldo, o escolhido na parcela primeiro. */
function contratosPara(p,g){pronto();const m=g.moeda||p.moeda;return (st.cts||[]).map(normalizarCt).filter(c=>c.status==='aberto'&&c.moeda===m&&r2(c.valor-usadoDe(c))>0.005).sort((a,b)=>(b.id===g.contrato)-(a.id===g.contrato)||String(a.vencimento||'9').localeCompare(String(b.vencimento||'9')))}
function campoContrato(p,g){const L=contratosPara(p,g);if(!L.length)return '';
 return `<div class="field"><label for="impPgContrato">Pago com o contrato</label><select id="impPgContrato"><option value="">— sem contrato —</option>${L.map(c=>`<option value="${esc(c.id)}" data-taxa="${esc(c.taxa??'')}" ${c.id===g.contrato?'selected':''}>${esc(c.numero)} · ${esc(c.contraparte||TIPOS_CT[c.tipo])} · saldo ${dinheiro(r2(c.valor-usadoDe(c)),c.moeda)}${c.taxa?` · taxa ${String(c.taxa).replace('.',',')}`:''}</option>`).join('')}</select><small class="caption">O valor pago sai do saldo do contrato; a taxa dele vira o câmbio do pagamento.</small></div>`}
/** Debita o contrato pelo pagamento da parcela. Devolve {contrato, desfazer} ou lança o erro. */
async function debitar(ctId,{valor,data,p,g}){const c=(st.cts||[]).find(x=>x.id===ctId);if(!c)throw Error('Contrato não encontrado: recarregue a tela.');
 const r=usar(c,{valor,data,processo_id:p.id,parcela_id:g.id,descricao:`${p.numero} · ${g.descricao||'parcela'}`});if(r.erro)throw Error(r.erro);
 const salvo=await gravarCt(r.contrato,'Pagamento de importação debitado do contrato');
 return {contrato:salvo,desfazer:()=>gravarCt({...salvo,movimentos:salvo.movimentos.filter(x=>x.id!==r.mov.id)},'Débito do contrato desfeito (pagamento não gravado)').catch(()=>{})}}

// ═════════════ Tela: Solicitações de pagamento ═════════════
function solicitacoesView(modo='imp'){if(!pronto())return '<div class="empty">Carregando as solicitações…</div>';
 const fin=modo==='fin',dono=ehDono(),resp=ehResp(),eu=euId(),L0=(st.sols||[]).filter(s=>fin||s.origem!=='financeiro'),L=st.solFiltro==='abertas'?L0.filter(s=>['pendente','aprovada'].includes(s.status)):st.solFiltro==='minhas'?L0.filter(s=>s.solicitante_id===eu):L0;
 const pend=L0.filter(s=>s.status==='pendente'),apr=L0.filter(s=>s.status==='aprovada'),pagasMes=L0.filter(s=>s.status==='paga'&&String(s.respondido_em||'').slice(0,7)===hoje().slice(0,7));
 return `${!nuvem()?'<div class="notice"><strong>Modo local.</strong> Sem a nuvem, as solicitações ficam só neste navegador e não chegam a ninguém.</div>':''}
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">${fin?'Aguardando aprovação':'Aguardando o administrador'}</span><span class="kpiv ${pend.length?'gold':''}">${pend.length}</span><span class="kpis">${pend.length?somaTxt(pend):'nada pendente'}</span></div><div class="card kpi"><span class="kpil">Aprovadas a pagar</span><span class="kpiv">${apr.length}</span><span class="kpis">${apr.length?somaTxt(apr):'—'}</span></div><div class="card kpi"><span class="kpil">Pagas no mês</span><span class="kpiv green">${pagasMes.length}</span><span class="kpis">${pagasMes.length?somaTxt(pagasMes):'—'}</span></div><div class="card kpi"><span class="kpil">Urgentes em aberto</span><span class="kpiv ${pend.some(s=>s.prioridade==='urgente')?'red':''}">${[...pend,...apr].filter(s=>s.prioridade==='urgente').length}</span><span class="kpis">${dono?'você é o administrador':resp?'você responde pelo financeiro':'quem aprova: o financeiro'}</span></div></div>
 ${fin&&!resp?'<div class="notice" style="margin-bottom:12px">Aqui você vê só os seus pedidos. Quem responde pelo financeiro recebe cada um nos Avisos e no celular, confere e paga; a resposta aparece aqui e nos seus Avisos.</div>':''}
 <div class="imp-bar"><div class="segtabs" role="tablist">${[['abertas','Em aberto'],['minhas','As minhas'],['todas','Todas']].map(([k,t])=>`<button role="tab" aria-selected="${st.solFiltro===k}" class="${st.solFiltro===k?'active':''}" data-sol-filtro="${k}">${t}</button>`).join('')}</div>${fin?`<button class="primary" data-sol-novafin>${icon('plus')} Solicitar pagamento</button>`:podeGravar()?`<button class="primary" data-sol-nova>${icon('plus')} Nova solicitação</button>`:''}</div>
 <div class="tablebox"><div class="tablewrap"><table><thead><tr><th>Pedido</th><th>Pagamento</th><th class="num">Valor</th><th>Vencimento</th><th>Situação</th><th></th></tr></thead><tbody>
 ${L.map(s=>`<tr class="clickrow" data-sol-abrir="${esc(s.id)}"><td>${new Date(s.created_at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}<br><span class="caption">${esc(s.solicitante||'')}</span></td><td><strong>${esc(s.descricao)}</strong>${s.prioridade==='urgente'?' <span class="badge bad">urgente</span>':''}<br><span class="caption">${esc([fin&&s.origem!=='financeiro'?'Importação':'',s.favorecido,FORMAS[s.forma_pagamento]||'',s.categoria,procNum(s.processo_id),ctNum(s.contrato_id)].filter(Boolean).join(' · '))}</span>${s.payable_id?' <span class="badge info">no contas a pagar</span>':''}</td><td class="num"><strong>${dinheiro(s.valor,s.moeda)}</strong></td><td>${dBR(s.vencimento)}</td><td>${badgeSol(s.status)}${(s.historico||[]).filter(h=>h.acao==='comentar').length?` <span class="caption">${icon('chat')} ${(s.historico||[]).filter(h=>h.acao==='comentar').length}</span>`:''}</td><td>${icon('arrow')}</td></tr>`).join('')||`<tr><td colspan="6" class="empty">${st.solFiltro==='abertas'?'Nenhuma solicitação em aberto.':'Nenhuma solicitação.'}</td></tr>`}
 </tbody></table></div></div>`}
const finSolicitacoesView=()=>solicitacoesView('fin');
const badgeSol=s=>{const [t,c]=SOL_ST[s]||[s,''];return `<span class="badge ${c}">${t}</span>`};
const procNum=id=>id?processos().find(p=>p.id===id)?.numero||'':'';
const ctNum=id=>id?(st.cts||[]).find(c=>c.id===id)?.numero?`contrato ${(st.cts||[]).find(c=>c.id===id).numero}`:'':'';
/** Abre o formulário de solicitação, já preenchido a partir de uma parcela de processo e/ou de um contrato. */
function novaSol({pid=null,gid=null,ctId=null}={}){pronto();const p=pid?processos().find(x=>x.id===pid):null,g=p?.pagamentos?.find(x=>x.id===gid),c=ctId?(st.cts||[]).find(x=>x.id===ctId):null;
 const saldo=g?r2(num(g.valor)-I().pagoDe(g)):null,moeda=g?(g.moeda||p.moeda):c?.moeda||'BRL';
 const ini={processo_id:p?.id||null,parcela_id:g?.id||null,contrato_id:c?.id||g?.contrato||null,descricao:g?`${p.numero} · ${I().TIPOS_PAG?.[g.tipo||'mercadoria']||g.tipo||'Parcela'}${g.descricao?' · '+g.descricao:''}`:c?`Pagamento pelo contrato ${c.numero}`:'',favorecido:p?.fornecedor||c?.contraparte||'',moeda,valor:saldo??'',vencimento:g?(I().vencAberto?.(g)||g.vencimento):''};
 const procs=processos().filter(x=>x.status!=='cancelado');
 modal('Solicitar pagamento',`<div id="solForm"><p class="caption">O administrador recebe o pedido nos Avisos e no celular. Nada é pago sozinho: ele confere e registra.</p>
  <div class="field"><label for="solDesc">O que pagar</label><input id="solDesc" maxlength="300" value="${esc(ini.descricao)}" placeholder="Ex.: Saldo da mercadoria IMP003/26"></div>
  <div class="grid three"><div class="field"><label for="solFav">Favorecido</label><input id="solFav" value="${esc(ini.favorecido)}"></div><div class="field"><label for="solMoeda">Moeda</label><select id="solMoeda">${MOEDAS.map(m=>`<option ${m===ini.moeda?'selected':''}>${m}</option>`).join('')}</select></div><div class="field"><label for="solValor">Valor</label><input id="solValor" type="number" min="0" step="0.01" value="${esc(ini.valor)}"></div></div>
  <div class="grid three"><div class="field"><label for="solVenc">Vencimento</label><input id="solVenc" type="date" value="${esc(ini.vencimento||'')}"></div><div class="field"><label for="solProc">Processo</label><select id="solProc"><option value="">—</option>${procs.map(x=>`<option value="${esc(x.id)}" ${x.id===ini.processo_id?'selected':''}>${esc(x.numero)} · ${esc(x.fornecedor||'')}</option>`).join('')}</select></div><div class="field"><label for="solCt">Contrato</label><select id="solCt"><option value="">—</option>${(st.cts||[]).filter(x=>x.status==='aberto').map(x=>`<option value="${esc(x.id)}" ${x.id===ini.contrato_id?'selected':''}>${esc(x.numero)} · saldo ${dinheiro(r2(x.valor-usadoDe(x)),x.moeda)}</option>`).join('')}</select></div></div>
  <label class="row" style="gap:6px"><input type="checkbox" class="check" id="solUrg"> Urgente</label>
  <div class="field"><label for="solObs">Mensagem para o administrador (opcional)</label><textarea id="solObs" rows="2" maxlength="2000" placeholder="Ex.: o fornecedor só embarca com o saldo pago"></textarea></div>
  <input type="hidden" id="solParcela" value="${esc(ini.parcela_id||'')}">
  <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-sol-enviar>${icon('send')} Enviar ao administrador</button></div></div>`)}
async function enviarSol(fin){const s={id:novoId('sol-'),origem:fin?'financeiro':'importacao',descricao:$('#solDesc')?.value.trim(),favorecido:$('#solFav')?.value.trim()||null,moeda:fin?'BRL':$('#solMoeda')?.value||'BRL',valor:r2(num($('#solValor')?.value)),vencimento:$('#solVenc')?.value||null,
  processo_id:$('#solProc')?.value||null,parcela_id:$('#solParcela')?.value||null,contrato_id:$('#solCt')?.value||null,prioridade:$('#solUrg')?.checked?'urgente':'normal',status:'pendente',solicitante:quem(),solicitante_id:euId(),
  ...(fin?{favorecido_doc:$('#solDoc')?.value.trim()||null,forma_pagamento:$('#solForma')?.value||null,dados_pagamento:$('#solDados')?.value.trim()||null,categoria:$('#solCat')?.value.trim()||null,centro_custo:$('#solCc')?.value.trim()||null}:{})};
 if(s.parcela_id&&!processos().find(p=>p.id===s.processo_id)?.pagamentos?.some(g=>g.id===s.parcela_id))s.parcela_id=null;
 const e=validarSol(s);if(e.length)return toast(e.join(' '));const obs=$('#solObs')?.value.trim();const b=$('[data-sol-enviar]');if(b){b.disabled=true;b.textContent='Enviando…'}
 try{let row=s;if(nuvem()){const {data,error}=await Cloud.client.from('solicitacoes_pagamento').insert({...s,workspace_id:Cloud.ws}).select().single();if(error)throw error;row=data;
   if(obs){const {data:d2}=await Cloud.client.rpc('solic_pagamento_acao',{ws:Cloud.ws,sid:row.id,acao:'comentar',texto:obs});if(d2)row=d2}}
  else{row={...s,created_at:new Date().toISOString(),historico:[{em:new Date().toISOString(),por:quem(),acao:'solicitada'},...(obs?[{em:new Date().toISOString(),por:quem(),acao:'comentar',texto:obs}]:[])]};gravarL(LOC_SOL,[row,...lerL(LOC_SOL)])}
  st.sols=[row,...(st.sols||[]).filter(x=>x.id!==row.id)];audit(fin?'Pagamento solicitado ao financeiro':'Pagamento solicitado ao administrador',`${row.descricao} · ${dinheiro(row.valor,row.moeda)}`);closeModal();toast(fin?'Solicitação enviada ao financeiro.':'Solicitação enviada ao administrador.');render()}
 catch(x){toast(x.message||String(x));if(b){b.disabled=false;b.textContent=fin?'Enviar ao financeiro':'Enviar ao administrador'}}}
function abrirSol(id){const s=(st.sols||[]).find(x=>x.id===id);if(!s)return;const dono=ehDono(),resp=ehResp(),eu=euId(),pode=a=>podeAcao(s,a,{dono,eu,resp}),tit=s.payable_id&&(db.payables||[]).find(t=>t.id===s.payable_id),p=s.processo_id&&processos().find(x=>x.id===s.processo_id),g=p?.pagamentos?.find(x=>x.id===s.parcela_id);
 modal('Solicitação de pagamento',`<div id="solVer"><div class="row wrap" style="margin-bottom:10px">${badgeSol(s.status)}${s.prioridade==='urgente'?'<span class="badge bad">urgente</span>':''}<span class="caption">pedida por ${esc(s.solicitante||'')} em ${new Date(s.created_at).toLocaleString('pt-BR')}</span></div>
  <h2 style="margin-bottom:6px">${esc(s.descricao)}</h2>
  <div class="grid three"><div class="detailmetric"><span class="caption">Valor</span><strong>${dinheiro(s.valor,s.moeda)}</strong></div><div class="detailmetric"><span class="caption">Vencimento</span><strong>${dBR(s.vencimento)}</strong></div><div class="detailmetric"><span class="caption">Favorecido</span><strong style="font-size:15px">${esc(s.favorecido||'—')}</strong>${s.favorecido_doc?`<span class="caption mono">${esc(s.favorecido_doc)}</span>`:''}</div></div>
  ${s.forma_pagamento?`<div class="listline"><span>Forma</span><span><strong>${esc(FORMAS[s.forma_pagamento]||s.forma_pagamento)}</strong>${s.dados_pagamento?` · <span class="mono" style="user-select:all">${esc(s.dados_pagamento)}</span>`:''}</span></div>`:''}
  ${s.categoria||s.centro_custo?`<div class="listline"><span>Categoria</span><span>${esc([s.categoria,s.centro_custo&&'centro de custo '+s.centro_custo].filter(Boolean).join(' · '))}</span></div>`:''}
  ${s.payable_id?`<div class="listline"><span>Contas a pagar</span><span><button class="small quiet" data-nav="pagar">${esc(s.payable_id)}</button> ${tit?badgeTit(tit):'<span class="caption">o título ainda não chegou a este navegador</span>'}</span></div>`:''}
  ${p?`<div class="listline"><span>Processo</span><span><button class="small quiet" data-imp-abrir="${esc(p.id)}" data-imp-aba="pagamentos"><span class="mono">${esc(p.numero)}</span></button>${g?` · parcela ${esc(g.descricao||g.tipo||'')} · falta ${dinheiro(r2(num(g.valor)-I().pagoDe(g)),g.moeda||p.moeda)}`:''}</span></div>`:''}${s.contrato_id?`<div class="listline"><span>Contrato sugerido</span><span><button class="small quiet" data-ct-abrir="${esc(s.contrato_id)}">${esc(ctNum(s.contrato_id)||s.contrato_id)}</button></span></div>`:''}
  <h3 style="margin:16px 0 8px">Conversa e histórico</h3><div class="sol-conversa">${(s.historico||[]).map(h=>`<div class="sol-msg ${h.acao==='comentar'?'':'sol-evento'} ${h.por===quem()?'sol-eu':''}"><small>${esc(h.por||'')} · ${new Date(h.em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small>${h.acao==='comentar'?`<p>${esc(h.texto||'')}</p>`:`<p><em>${esc(ACAO_TXT[h.acao]||h.acao)}</em>${h.texto?`: ${esc(h.texto)}`:''}</p>`}</div>`).join('')}</div>
  <div class="row" style="gap:8px;margin-top:8px"><input id="solTxt" maxlength="2000" placeholder="Escreva uma mensagem…" style="flex:1" aria-label="Mensagem"><button class="small" data-sol-acao="comentar" data-sol="${esc(s.id)}">${icon('send')} Enviar</button></div>
  ${!resp&&['pendente','aprovada'].includes(s.status)?'<p class="caption">Quem aprova e registra o pagamento é o responsável pelo financeiro ou o administrador da empresa.</p>':resp&&!dono&&s.solicitante_id===eu&&['pendente','aprovada'].includes(s.status)?'<p class="caption">O seu próprio pedido é conferido por outra pessoa do financeiro ou pelo administrador.</p>':''}
  ${pode('titulo')?'<p class="caption">"Lançar no contas a pagar" cria o título (com o favorecido, o vencimento e os dados para pagar) e liga à solicitação; a baixa é feita lá, como qualquer título.</p>':''}
  <div class="modalfoot">${pode('cancelar')?`<button class="quiet" data-sol-acao="cancelar" data-sol="${esc(s.id)}" style="margin-right:auto">Cancelar a solicitação</button>`:''}<button data-action="close">Fechar</button>${pode('recusar')?`<button data-sol-acao="recusar" data-sol="${esc(s.id)}">Recusar</button>`:''}${pode('aprovar')?`<button data-sol-acao="aprovar" data-sol="${esc(s.id)}">${icon('check')} Aprovar</button>`:''}${pode('titulo')?`<button data-sol-titulo="${esc(s.id)}">${icon('wallet')} Lançar no contas a pagar</button>`:''}${pode('pagar')?`<button class="primary" data-sol-pagar="${esc(s.id)}">${icon('wallet')} Registrar o pagamento</button>`:''}</div></div>`)}
async function acaoSol(id,acao,texto){const s=(st.sols||[]).find(x=>x.id===id);if(!s)return;
 if(acao==='recusar'&&!texto)return toast('Escreva o motivo da recusa no campo de mensagem e clique em Recusar.');if(acao==='comentar'&&!texto)return;
 try{let row;if(nuvem()){const {data,error}=await Cloud.client.rpc('solic_pagamento_acao',{ws:Cloud.ws,sid:id,acao,texto:texto||null});if(error)throw error;row=data}
  else{const novo={comentar:s.status,cancelar:'cancelada',aprovar:'aprovada',recusar:'recusada',pagar:'paga',titulo:s.status}[acao];row={...s,status:novo,...(acao==='titulo'?{payable_id:texto}:{}),...(['aprovar','recusar','pagar'].includes(acao)?{respondido_por:quem(),respondido_em:new Date().toISOString()}:{}),historico:[...(s.historico||[]),{em:new Date().toISOString(),por:quem(),acao,texto:texto||null}]};gravarL(LOC_SOL,lerL(LOC_SOL).map(x=>x.id===id?row:x))}
  st.sols=(st.sols||[]).map(x=>x.id===id?row:x);if(!['comentar','titulo'].includes(acao))audit(`Solicitação de pagamento: ${ACAO_TXT[acao]}`,`${row.descricao} · ${dinheiro(row.valor,row.moeda)}`);
  abrirSol(id);render()}catch(e){toast(e.message||String(e))}}
const badgeTit=t=>t.status==='pago'?`<span class="badge ok">pago${t.pagoEm?' em '+dBR(t.pagoEm):''}</span>`:t.status==='cancelado'?'<span class="badge">cancelado</span>':`<span class="badge warn">em aberto · vence ${dBR(t.vencimento)}</span>`;
// ─── Financeiro › Solicitações de pagamento (16/12/2026): o pedido de qualquer pessoa ao responsável pelo financeiro ───
const catsUsadas=()=>[...new Set((db.payables||[]).map(t=>t.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR')).slice(0,200);
function novaSolFin(){pronto();
 modal('Solicitar pagamento',`<div id="solForm"><p class="caption">Quem responde pelo financeiro recebe o pedido nos Avisos e no celular, confere e paga. Você acompanha a resposta aqui e nos seus Avisos.</p>
  <div class="field"><label for="solDesc">O que pagar</label><input id="solDesc" maxlength="300" placeholder="Ex.: Conserto da empilhadeira · OS 1234"></div>
  <div class="grid three"><div class="field"><label for="solFav">Para quem (favorecido)</label><input id="solFav" maxlength="200"></div><div class="field"><label for="solDoc">CPF/CNPJ (opcional)</label><input id="solDoc" maxlength="20" inputmode="numeric"></div><div class="field"><label for="solValor">Valor (R$)</label><input id="solValor" type="number" min="0" step="0.01"></div></div>
  <div class="grid three"><div class="field"><label for="solVenc">Pagar até</label><input id="solVenc" type="date" value="${hoje()}"></div><div class="field"><label for="solForma">Forma</label><select id="solForma">${Object.entries(FORMAS).map(([k,t])=>`<option value="${k}" ${k==='pix'?'selected':''}>${t}</option>`).join('')}</select></div><div class="field"><label for="solCat">Categoria (opcional)</label><input id="solCat" list="solCats" maxlength="80"><datalist id="solCats">${catsUsadas().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div></div>
  <div class="field"><label for="solDados">Dados para pagar</label><input id="solDados" maxlength="500" placeholder="${esc(DADOS_PH.pix)}"></div>
  <div class="grid two"><div class="field"><label for="solCc">Centro de custo (opcional)</label><input id="solCc" maxlength="80"></div><label class="row" style="gap:6px;align-self:end;margin-bottom:12px"><input type="checkbox" class="check" id="solUrg"> Urgente</label></div>
  <div class="field"><label for="solObs">Mensagem para o financeiro (opcional)</label><textarea id="solObs" rows="2" maxlength="2000" placeholder="Ex.: a nota fiscal está no e-mail do financeiro"></textarea></div>
  <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-sol-enviar="fin">${icon('send')} Enviar ao financeiro</button></div></div>`)}
/** Título do contas a pagar a partir da solicitação aprovada (o mesmo formato dos lançados à mão). */
function tituloDaSol(s,por=quem(),d=hoje()){const forma=FORMAS[s.forma_pagamento]||'',dados=String(s.dados_pagamento||'').trim();
 return {id:`SOL-${String(s.id).replace(/^sol-/,'')}`,origem:'manual',fornecedor:s.favorecido||String(s.solicitante||'').split('@')[0]||'Favorecido',fornecedorDoc:String(s.favorecido_doc||'').replace(/\D/g,''),descricao:s.descricao,documento:'Solicitação de pagamento',
  parcela:1,parcelas:1,emissao:d,vencimento:s.vencimento||d,valor:r2(num(s.valor)),juros:0,desconto:0,valorPago:0,status:'aberto',categoria:s.categoria||'',centroCusto:s.centro_custo||'',
  linhaDigitavel:s.forma_pagamento==='boleto'?dados.replace(/\s/g,''):'',observacao:[`Pedido por ${s.solicitante||'—'}`,forma&&`${forma}${dados?': '+dados:''}`,s.respondido_por&&`aprovado por ${s.respondido_por}`].filter(Boolean).join(' · '),createdBy:por}}
async function lancarTitulo(id){const s=(st.sols||[]).find(x=>x.id===id);if(!s||!podeAcao(s,'titulo',{dono:ehDono(),eu:euId(),resp:ehResp()}))return;
 const t=(window.Pagamentos?.marcar||(x=>x))(tituloDaSol(s));if(!db.payables)db.payables=[];
 if(db.payables.some(x=>x.id===t.id))return toast('Esta solicitação já tem título no contas a pagar.');
 db.payables.push(t);save();
 try{await acaoSol(id,'titulo',t.id);if(!(st.sols||[]).find(x=>x.id===id)?.payable_id)throw new Error('a solicitação não foi ligada ao título');
  audit('Solicitação de pagamento lançada no contas a pagar',`${s.descricao} · ${money(t.valor)} · ${t.id}`);toast(`Título ${t.id} lançado no contas a pagar (vence ${dBR(t.vencimento)}).`)}
 catch(e){db.payables=db.payables.filter(x=>x.id!==t.id);save();toast('Não lancei: '+(e.message||e))}}
/** Registrar o pagamento da solicitação: com parcela de processo, abre o "Registrar pagamento" da importação (com o
 *  contrato) e, ao confirmar lá, a solicitação vira paga; sem parcela, só marca como paga. */
function pagarSol(id){const s=(st.sols||[]).find(x=>x.id===id);if(!s)return;
 if(s.payable_id){const t=(db.payables||[]).find(x=>x.id===s.payable_id);if(t?.status==='pago')return acaoSol(id,'pagar',`Título ${t.id} pago no contas a pagar${t.pagoEm?' em '+dBR(t.pagoEm):''}.`);
  const b=$(`[data-sol-pagar="${CSS.escape(id)}"]`);if(b&&b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.textContent='O título ainda está em aberto: confirmar mesmo assim';return}}const p=s.processo_id&&processos().find(x=>x.id===s.processo_id),g=p?.pagamentos?.find(x=>x.id===s.parcela_id);
 if(g&&I().pagoDe(g)<num(g.valor)-0.005){st.pagandoSol=id;if(s.contrato_id&&!g.contrato)g.contrato=s.contrato_id;return I().registrarPagamento(p.id,g.id)}
 return acaoSol(id,'pagar',null)}
/** Chamado pela importação depois que o pagamento da parcela foi gravado. */
async function depoisDoPagamento(pid,gid){const id=st.pagandoSol;st.pagandoSol=null;const s=id&&(st.sols||[]).find(x=>x.id===id);if(!s||s.processo_id!==pid||s.parcela_id!==gid)return;
 try{await acaoSol(id,'pagar','Pagamento registrado no processo.');closeModal();render()}catch{}}

// ═════════════ Tela: Mensagens ═════════════
const VISTOS=()=>'eb_msg_vistos_'+(window.Cloud?.ws||'local')+'_'+(euId()||'');
function vistos(){if(!st.vistos||st.vistos._k!==VISTOS()){try{st.vistos={...JSON.parse(localStorage.getItem(VISTOS())||'{}'),_k:VISTOS()}}catch{st.vistos={_k:VISTOS()}}}return st.vistos}
function marcarVisto(canal){const v=vistos(),ult=st.msgs.filter(m=>m.canal===canal).map(m=>m.created_at).sort().pop();if(ult&&ult>(v[canal]||'')){v[canal]=ult;try{const {_k,...x}=v;localStorage.setItem(VISTOS(),JSON.stringify(x))}catch{}}}
async function carregarMsgs(forcar){if(!nuvem()||st.msgCarregando)return;if(!forcar&&Date.now()-st.msgEm<20e3)return;st.msgCarregando=true;
 try{const {data,error}=await Cloud.client.from('mensagens_internas').select('id,canal,autor,autor_id,texto,created_at').eq('workspace_id',Cloud.ws).order('created_at',{ascending:false}).limit(400);if(error)throw error;
  const antes=st.msgs.length;st.msgs=(data||[]).reverse();st.msgEm=Date.now();st.msgErro='';if(st.msgs.length!==antes)redesenharMsgs()}
 catch(e){st.msgErro=e.message||String(e)}finally{st.msgCarregando=false}
 ligarAoVivo()}
// A equipe (as conversas a dois) só na tela Mensagens: o sino, em toda tela, só conta as não lidas.
function carregarEquipe(){if(st.equipe||st.equipeCarregando||!nuvem())return;st.equipeCarregando=true;Cloud.client.rpc('list_team',{ws:Cloud.ws}).then(({data})=>{st.equipe=data||[];redesenharMsgs()}).catch(()=>{st.equipe=[]}).finally(()=>{st.equipeCarregando=false})}
// Ao vivo pelo Realtime (a tabela entra na publicação pela migração); sem ele, a tela confere a cada 20 s.
function ligarAoVivo(){if(st.rt||!nuvem()||!Cloud.client.channel)return;try{st.rt=Cloud.client.channel(`msg-${Cloud.ws}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'mensagens_internas',filter:`workspace_id=eq.${Cloud.ws}`},({new:m})=>{if(m&&!st.msgs.some(x=>x.id===m.id)){st.msgs.push(m);redesenharMsgs();if(m.autor_id!==euId()&&page!=='mensagens')toast(`${icon('chat')} ${String(m.autor||'').split('@')[0]}: ${String(m.texto).slice(0,80)}`)}}).subscribe()}catch{st.rt=null}}
function redesenharMsgs(){if(page==='mensagens'){const box=$('#msgLista'),y=box?.scrollTop,noFim=box&&box.scrollHeight-box.scrollTop-box.clientHeight<40;if(!document.querySelector('.modalback'))render();const nb=$('#msgLista');if(nb)nb.scrollTop=noFim||y==null?nb.scrollHeight:y;marcarVisto(st.canal)}else if(!document.querySelector('.modalback')&&document.querySelector('[data-erp="avisos"],[data-erp="msgs"]'))render()}
const nomeDe=e=>String(e||'').split('@')[0];
function canais(){const eu=euId(),L=[['geral','Geral','Todos da empresa']];const dms=new Set(st.msgs.filter(m=>m.canal.startsWith('dm:')).map(m=>m.canal));
 for(const t of st.equipe||[])if(t.user_id!==eu)dms.add(canalDm(eu,t.user_id));
 for(const c of dms){const o=outroDoDm(c,eu),t=(st.equipe||[]).find(x=>x.user_id===o);L.push([c,nomeDe(t?.email)||'Pessoa da equipe',t?.role==='owner'?'Administrador':'Conversa a dois'])}
 for(const c of new Set(st.msgs.filter(m=>m.canal.startsWith('sol:')).map(m=>m.canal))){const s=(st.sols||[]).find(x=>'sol:'+x.id===c);L.push([c,s?s.descricao:'Solicitação','Conversa da solicitação'])}
 return L}
function mensagensView(){if(!nuvem())return '<div class="card empty">As mensagens são entre as pessoas da empresa: entre na nuvem com a sua conta para usar.</div>';carregarEquipe();
 carregarMsgs();pronto();const eu=euId(),nl=naoLidas(st.msgs,vistos(),eu),C=canais(),cur=C.find(c=>c[0]===st.canal)||C[0],M=st.msgs.filter(m=>m.canal===cur[0]);setTimeout(()=>{const b=$('#msgLista');if(b)b.scrollTop=b.scrollHeight;marcarVisto(cur[0])},0);
 let dia='';
 return `${st.msgErro?`<div class="notice">Não consegui ler as mensagens: ${esc(st.msgErro)}</div>`:''}<div class="msg-box"><aside class="msg-canais" aria-label="Conversas">${C.map(([k,t,s])=>`<button class="${k===cur[0]?'active':''}" data-msg-canal="${esc(k)}"><span class="msg-av">${k==='geral'?'#':esc(t.slice(0,1).toUpperCase())}</span><span><strong>${esc(t)}</strong><small>${esc(s)}</small></span>${nl[k]&&k!==cur[0]?`<em class="navcount">${nl[k]}</em>`:''}</button>`).join('')}</aside>
 <section class="msg-conversa"><header><strong>${esc(cur[1])}</strong><span class="caption">${esc(cur[2])}</span></header><div class="msg-lista" id="msgLista" aria-live="polite">${M.map(m=>{const d=new Date(m.created_at),dd=d.toLocaleDateString('pt-BR');const sep=dd!==dia?(dia=dd,`<div class="msg-dia">${dd===new Date().toLocaleDateString('pt-BR')?'Hoje':dd}</div>`):'';
   return `${sep}<div class="msg ${m.autor_id===eu?'msg-eu':''}"><small>${esc(nomeDe(m.autor))} · ${d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small><p>${esc(m.texto)}</p></div>`}).join('')||'<div class="empty">Nenhuma mensagem ainda. Escreva a primeira.</div>'}</div>
 <form class="msg-escrever" data-msg-form><textarea id="msgTxt" rows="1" maxlength="4000" placeholder="Escreva uma mensagem… (Enter envia, Shift+Enter quebra a linha)" aria-label="Mensagem"></textarea><button class="primary" type="submit">${icon('send')} Enviar</button></form></section></div>`}
async function enviarMsg(){const el=$('#msgTxt'),t=String(el?.value||'').trim();if(!t)return;el.value='';
 try{const {data,error}=await Cloud.client.from('mensagens_internas').insert({workspace_id:Cloud.ws,canal:st.canal,texto:t.slice(0,4000)}).select('id,canal,autor,autor_id,texto,created_at').single();if(error)throw error;if(!st.msgs.some(x=>x.id===data.id))st.msgs.push(data);redesenharMsgs();$('#msgTxt')?.focus()}
 catch(e){if(el)el.value=t;toast('Mensagem não enviada: '+(e.message||e))}}
/** Não lidas em todos os canais (para o sino e o botão de mensagens). */
const totalNaoLidas=()=>Object.values(naoLidas(st.msgs,vistos(),euId())).reduce((s,n)=>s+n,0);

// ─── Avisos do sino (web/erp.js › avisos) ───
function avisos(){if(!window.Cloud?.ws&&!st.sols)return [];if(!st.sols)pronto();if(nuvem())carregarMsgs();
 const out=avisosSol(st.sols,{dono:ehDono(),eu:euId(),resp:ehResp()}),n=totalNaoLidas();if(n)out.push(['info','chat',`${n} mensagem(ns) nova(s)`,'Mensagens da equipe','mensagens']);
 const P=processos(),venc=(st.cts||[]).map(c=>({c,r:resumoContrato(c,P)})).filter(x=>x.r.situacao==='vencido');if(venc.length)out.push(['bad','contrato',`${venc.length} contrato(s) de importação vencido(s) com saldo`,venc.map(x=>x.c.numero).join(', '),'impcontratos']);
 return out}
// Confere as solicitações de tempos em tempos (o administrador vê o pedido novo sem recarregar a página).
setInterval(()=>{if(nuvem()&&document.visibilityState==='visible'){carregar(true);carregarMsgs()}},60e3);

// ═════════════ Eventos ═════════════
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ct-novo],[data-ct-abrir],[data-ct-filtro],[data-ct-csv],[data-ct-salvar],[data-ct-excluir],[data-ct-rmmov],[data-ct-uso],[data-ct-sol],[data-sol-nova],[data-sol-novafin],[data-sol-titulo],[data-sol-enviar],[data-sol-abrir],[data-sol-filtro],[data-sol-acao],[data-sol-pagar],[data-imp-solicitar],[data-msg-canal]');if(!b)return;const d=b.dataset;
 if(d.ctNovo!=null)return abrirCt(null);
 if(d.ctAbrir!=null){e.stopPropagation();return abrirCt(d.ctAbrir)}
 if(d.ctFiltro){st.ctFiltro=d.ctFiltro;return render()}
 if(d.ctCsv!=null){download(`contratos-importacao-${hoje()}.csv`,csvContratos(st.cts,processos()));return}
 if(d.ctSol!=null){e.stopPropagation();return novaSol({ctId:d.ctSol})}
 if(d.solNova!=null)return novaSol();
 if(d.solNovafin!=null)return novaSolFin();
 if(d.solEnviar!=null)return enviarSol(d.solEnviar==='fin');
 if(d.solTitulo!=null){if(b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.textContent='Confirmar: lançar no contas a pagar';return}b.disabled=true;return lancarTitulo(d.solTitulo)}
 if(d.solAbrir!=null)return abrirSol(d.solAbrir);
 if(d.solFiltro){st.solFiltro=d.solFiltro;return render()}
 if(d.solAcao){const txt=$('#solTxt')?.value.trim();if(['cancelar','aprovar'].includes(d.solAcao)&&b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.textContent=d.solAcao==='cancelar'?'Confirmar o cancelamento':'Confirmar a aprovação';return}return acaoSol(d.sol,d.solAcao,txt)}
 if(d.solPagar!=null)return pagarSol(d.solPagar);
 if(d.impSolicitar!=null){e.stopPropagation();const [pid,gid]=d.impSolicitar.split('|');return novaSol({pid,gid})}
 if(d.msgCanal){st.canal=d.msgCanal;render();setTimeout(()=>$('#msgTxt')?.focus(),0);return}
 if(!st.ed||!b.closest('#ctEd'))return;
 if(d.ctSalvar!=null)return salvarCt();
 if(d.ctRmmov!=null){if(b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.innerHTML='Confirmar';return}coletarCt();return removerUso(d.ctRmmov)}
 if(d.ctUso!=null){coletarCt();return lancarUso()}
 if(d.ctExcluir!=null){const c=st.ed;if(b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.innerHTML=`${icon('trash')} Confirmar exclusão de ${esc(c.numero)}`;return}
  try{if(nuvem()){const {error}=await Cloud.client.from('importacoes_contratos').delete().eq('workspace_id',Cloud.ws).eq('id',c.id);if(error)throw error}st.cts=st.cts.filter(x=>x.id!==c.id);if(!nuvem())gravarL(LOC_CT,st.cts);audit('Contrato de importação excluído',c.numero);st.ed=null;closeModal();render();toast('Contrato excluído.')}catch(x){toast(x.message||String(x))}}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='ctBusca'&&page==='impcontratos'){st.busca=t.value;clearTimeout(st._t);st._t=setTimeout(()=>{render();const i=$('#ctBusca');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='solForma'){const i=$('#solDados');if(i)i.placeholder=DADOS_PH[t.value]||''}if(st.ed&&t.closest?.('#ctEd')&&t.matches('[data-ctf="moeda"],[data-ctf="valor"],[data-ctf="taxa"]')){coletarCt();redesenharCt()}});
document.addEventListener('submit',e=>{if(e.target.matches?.('[data-msg-form]')){e.preventDefault();enviarMsg()}});
document.addEventListener('keydown',e=>{if(e.target.id==='msgTxt'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();enviarMsg()}if(e.target.id==='solTxt'&&e.key==='Enter'){e.preventDefault();$('[data-sol-acao="comentar"]')?.click()}});

addPage('impcontratos','contrato','Contratos e saldos',contratosView,'Cada contrato da importação (câmbio, fornecedor, frete) com o valor, os pagamentos que saíram dele e o saldo.','',()=>{});
addPage('impsolic','wallet','Solicitações de pagamento',solicitacoesView,'Peça o pagamento ao administrador ou ao responsável pelo financeiro: ele recebe nos Avisos e no celular, aprova, recusa ou registra.','',()=>{});
addPage('finsolic','wallet','Solicitações de pagamento',finSolicitacoesView,'Peça um pagamento ao financeiro (fornecedor, reembolso, serviço…) e acompanhe a resposta; quem responde pelo financeiro aprova, lança no contas a pagar e paga.','',()=>{});
addPage('mensagens','chat','Mensagens',mensagensView,'Converse com a equipe da empresa: o canal Geral, conversas a dois e a de cada solicitação.','',()=>{});
window.ImpFinanceiro={TIPOS_CT,SIT_CT,SOL_ST,normalizarCt,usadoDe,parcelasDoContrato,resumoContrato,validarCt,usar,resumoGeral,taxaMedia,csvContratos,validarSol,podeAcao,avisosSol,tituloDaSol,FORMAS,novaSolFin,canalDm,outroDoDm,naoLidas,
 contratosPara,campoContrato,debitar,numeroContrato:id=>(st.cts||[]).find(c=>c.id===id)?.numero||'',novaSol,depoisDoPagamento,avisos,totalNaoLidas,recarregar:()=>carregar(true)};
})();
