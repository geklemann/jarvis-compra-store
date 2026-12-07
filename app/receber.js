// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Financeiro › Contas a receber: títulos de venda direta (gerados ao faturar), receitas fixas (Contas fixas) e
// lançamentos manuais, na tabela recebiveis (carregada por vendadireta.js). Lançamento com parcelas, edição, baixa
// com juros e desconto, baixa em lote, cancelamento e estorno, filtros, busca e exportação. Os repasses dos
// marketplaces continuam em Vendas › Conciliação; aqui aparece o resumo do que eles ainda vão pagar.
(()=>{
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const somaDias=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
const addMeses=(d,n)=>{const x=new Date(d+'T12:00:00'),dia=x.getDate();x.setDate(1);x.setMonth(x.getMonth()+n);x.setDate(Math.min(dia,new Date(x.getFullYear(),x.getMonth()+1,0).getDate()));return x.toLocaleDateString('sv-SE')};
const dBR=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const diasAte=d=>Math.round((new Date(d+'T12:00:00')-new Date(hoje()+'T12:00:00'))/864e5);
const num=v=>window.TableImport?.num?TableImport.num(v):Number(String(v??'').replace(/\./g,'').replace(',','.'))||0;
const r2=v=>Math.round((Number(v)||0)*100)/100;
const R=()=>window.VendaDireta?.titulos?.()||[];
const aberto=r=>['aberto','parcial'].includes(r.status);
const saldo=r=>aberto(r)?r2(Math.max(0,Number(r.valor)-Number(r.valor_recebido||0))):0;
const situacao=r=>r.status==='cancelado'?'Cancelado':r.status==='recebido'?'Recebido':r.vencimento<hoje()?'Vencido':r.status==='parcial'?'Parcial':'Em aberto';
const TOM={'Recebido':'ok','Cancelado':'','Vencido':'bad','Parcial':'info','Em aberto':'warn'};
const ORIGEM={venda_direta:'Venda direta',recorrente:'Receita fixa',manual:'Manual'};
const CATS=['Venda direta','Mensalidades','Serviços prestados','Aluguéis recebidos','Reembolsos','Empréstimos recebidos','Rendimentos','Outras receitas'];
const categorias=()=>[...new Set([...CATS,...R().map(r=>r.categoria).filter(Boolean)])];
const contas=()=>{const cad=(db.bankAccounts||[]).filter(a=>a.ativo!==false).map(a=>a.nome).filter(Boolean);return [...new Set([...(cad.length?cad:['Banco principal','Caixa']),...R().map(r=>r.conta).filter(Boolean)])]};
const pode=()=>(window.Acesso?window.Acesso.permite(['owner','member','financeiro'],['financeiro:w']):true)&&!window.Perfis?.somenteLeitura?.('receber');
const ui={filtro:'abertos',busca:'',periodo:'tudo',sel:new Set()};
window.Reiniciar?.registrar(ui,['filtro','busca','periodo','sel']);
const noPeriodo=d=>ui.periodo!=='mes'||(window.Periodo?.ok?Periodo.ok(d||''):String(d||'').startsWith(month));
const nomeMes=()=>window.Periodo?.ativo?.()?Periodo.rotulo():new Date(month+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});

function lista(){const h=hoje(),q=normalized(ui.busca);let l=R().filter(r=>({abertos:aberto(r),vencidos:aberto(r)&&r.vencimento<h,semana:aberto(r)&&r.vencimento>=h&&r.vencimento<=somaDias(h,7),recebidos:r.status==='recebido'||Number(r.valor_recebido)>0,cancelados:r.status==='cancelado',todos:true})[ui.filtro]);
 if(ui.periodo==='mes')l=l.filter(r=>noPeriodo(ui.filtro==='recebidos'?r.recebido_em||r.vencimento:r.vencimento)||(ui.filtro==='vencidos'));
 if(q)l=l.filter(r=>normalized([r.cliente,r.cliente_doc,r.descricao,r.documento,r.categoria].join(' ')).includes(q));
 return l.sort((a,b)=>String(a.vencimento).localeCompare(String(b.vencimento))||String(a.cliente).localeCompare(String(b.cliente)))}
// Repasses dos marketplaces ainda a receber (Conciliação de vendas): o que falta cair e quando.
function marketplaces(){const h=hoje(),sete=somaDias(h,7);let tot=0,semana=0,atras=0,n=0;const por={};
 for(const o of db.orders||[]){const s=status(o);if(!['A receber','Em trânsito'].includes(s))continue;const f=r2(net(o)-paid(o));if(f<=0)continue;n++;tot+=f;por[o.platform]=(por[o.platform]||0)+f;const d=o.due||'';if(d&&d<h)atras+=f;else if(d&&d<=sete)semana+=f}
 return {tot:r2(tot),semana:r2(semana),atras:r2(atras),n,por:Object.entries(por).sort((a,b)=>b[1]-a[1])}}
function view(){if(!window.VendaDireta?.pronto?.()){window.VendaDireta?.carregar?.();return '<div class="empty">Carregando…</div>'}
 const h=hoje(),ab=R().filter(aberto),soma=l=>r2(l.reduce((s,r)=>s+saldo(r),0)),venc=ab.filter(r=>r.vencimento<h),sete=ab.filter(r=>r.vencimento>=h&&r.vencimento<=somaDias(h,7)),
  recMes=r2(R().filter(r=>Number(r.valor_recebido)>0&&noPeriodo(r.recebido_em||'')&&(ui.periodo==='mes'||String(r.recebido_em||'').startsWith(month))).reduce((s,r)=>s+Number(r.valor_recebido),0)),
  l=lista(),sel=l.filter(r=>ui.sel.has(r.id)&&aberto(r)),mk=marketplaces(),tot=r2(l.reduce((s,r)=>s+(ui.filtro==='recebidos'?Number(r.valor_recebido||0):saldo(r)),0));
 const card=(lb,v,cap,tone,f)=>`<button class="card metric kpibtn ${ui.filtro===f?'on':''}" data-rc2-filtro="${f}"><div class="label">${lb}</div><div class="value ${tone}">${money(v)}</div><small>${cap}</small></button>`;
 const tabs=[['abertos','Em aberto'],['vencidos','Vencidos'],['semana','Próximos 7 dias'],['recebidos','Recebidos'],['cancelados','Cancelados'],['todos','Todos']];
 return `<div class="grid metrics">${card('Vencidos',soma(venc),`${venc.length} título(s) em atraso`,venc.length?'red':'green','vencidos')}${card('Próximos 7 dias',soma(sete),`${sete.length} título(s)`,'','semana')}${card('A receber',soma(ab),`${ab.length} título(s) em aberto`,'','abertos')}${card('Recebido em '+nomeMes(),recMes,'baixas no período','green','recebidos')}</div>
 ${mk.n?`<div class="notice" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><span>${icon('cash')} <strong>Marketplaces ainda vão repassar ${money(mk.tot)}</strong> (${mk.n} pedido(s)${mk.semana?` · ${money(mk.semana)} nos próximos 7 dias`:''}${mk.atras?` · <span class="red">${money(mk.atras)} já passaram da data</span>`:''}): ${mk.por.slice(0,4).map(([p,v])=>`${esc(p)} ${money(r2(v))}`).join(' · ')}.</span><button class="small" data-rc2-ir="reconcile">Ver na conciliação</button><button class="small quiet" data-rc2-ir="agenda">Agenda financeira</button></div>`:''}
 <div class="tablebox"><div class="tabletop"><div class="row wrap"><div class="segtabs">${tabs.map(([f,t])=>`<button class="${ui.filtro===f?'on':''}" data-rc2-filtro="${f}">${t}</button>`).join('')}</div><select id="rc2Periodo" aria-label="Período"><option value="tudo" ${ui.periodo==='tudo'?'selected':''}>Todos os meses</option><option value="mes" ${ui.periodo==='mes'?'selected':''}>${esc(nomeMes())}</option></select></div>
 <div class="row wrap"><input type="search" id="rc2Busca" placeholder="Cliente, documento, categoria…" value="${esc(ui.busca)}">${sel.length&&pode()?`<button class="primary small" data-rc2="lote">${icon('check')} Receber ${sel.length} selecionado(s) · ${money(r2(sel.reduce((s,r)=>s+saldo(r),0)))}</button>`:''}<button class="small" data-rc2="exportar">${icon('download')} Exportar</button><button class="small" data-rc2-ir="fixas" title="Mensalidades, aluguéis recebidos e outras receitas que se repetem">${icon('repeat')} Receitas fixas</button>${pode()?`<button class="primary small" data-rc2="novo">${icon('plus')} Novo título</button>`:''}</div></div>
 <div class="tablewrap"><table><thead><tr><th style="width:28px">${pode()?'<input type="checkbox" class="check" id="rc2Todos" aria-label="Selecionar todos">':''}</th><th>Vencimento</th><th>Cliente</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th class="num">${ui.filtro==='recebidos'?'Recebido':'Saldo'}</th><th>Situação</th><th></th></tr></thead><tbody>
 ${l.slice(0,800).map(r=>{const s=situacao(r),d=diasAte(r.vencimento),ab=aberto(r);return `<tr class="${ui.sel.has(r.id)?'sel':''}"><td>${ab&&pode()?`<input type="checkbox" class="check" data-rc2-sel="${esc(r.id)}" ${ui.sel.has(r.id)?'checked':''} aria-label="Selecionar">`:''}</td>
  <td>${dBR(r.vencimento)}<br><span class="caption ${ab&&d<0?'red':ab&&d<=3?'gold':''}">${ab?(d<0?`${-d} dia(s) em atraso`:d===0?'hoje':`em ${d} dia(s)`):s==='Recebido'?'recebido '+dBR(r.recebido_em):''}</span></td>
  <td><strong>${esc(r.cliente||'—')}</strong><br><span class="caption">${esc(r.cliente_doc||'')}</span></td>
  <td>${esc(r.descricao||'—')}${r.documento?`<br><span class="caption">${esc(r.documento)}</span>`:''}${Number(r.parcelas)>1?`<br><span class="caption">parcela ${r.parcela}/${r.parcelas}</span>`:''}${window.ContasFixas?.selo?.(r)||(ORIGEM[r.origem]&&r.origem!=='manual'?` <span class="badge info">${ORIGEM[r.origem]}</span>`:'')}</td>
  <td class="caption">${esc(r.categoria||'—')}</td><td class="num">${money(r.valor)}</td><td class="num">${money(ui.filtro==='recebidos'?Number(r.valor_recebido||0):saldo(r))}</td><td><span class="badge ${TOM[s]}">${s}</span></td>
  <td><div class="row" style="gap:6px;justify-content:flex-end">${ab&&pode()?`<button class="small primary" data-rc2-receber="${esc(r.id)}">Receber</button>`:''}<button class="small quiet" data-rc2-abrir="${esc(r.id)}" aria-label="Detalhes">${icon('arrow')}</button></div></td></tr>`}).join('')||`<tr><td colspan="9" class="empty">${R().length?'Nenhum título neste filtro.':'Nenhum título a receber ainda. Vendas diretas faturadas geram os títulos sozinhas; mensalidades e outras receitas que se repetem entram por <strong>Receitas fixas</strong>; o resto, por <strong>Novo título</strong>.'}</td></tr>`}</tbody>
 ${l.length?`<tfoot><tr><td colspan="6" class="caption">${l.length} título(s)${l.length>800?' (mostrando 800)':''}</td><td class="num"><strong>${money(tot)}</strong></td><td colspan="2"></td></tr></tfoot>`:''}</table></div></div>`}

function form(r){const novo=!r;r=r||{vencimento:somaDias(hoje(),30),categoria:'Outras receitas'};const clientes=[...new Set(R().map(x=>x.cliente).filter(Boolean))].slice(0,300);
 return `<div class="grid two" style="gap:0 16px"><div><label for="rcCli">Cliente</label><input id="rcCli" value="${esc(r.cliente||'')}" list="rcClis" style="width:100%"><datalist id="rcClis">${clientes.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="rcDoc">CNPJ/CPF</label><input id="rcDoc" value="${esc(r.cliente_doc||'')}" style="width:100%"></div>
 <div><label for="rcDesc">Descrição</label><input id="rcDesc" value="${esc(r.descricao||'')}" placeholder="Ex.: Venda de equipamento usado" style="width:100%"></div>
 <div><label for="rcDocto">Documento (NF, contrato, recibo)</label><input id="rcDocto" value="${esc(r.documento||'')}" style="width:100%"></div>
 <div><label for="rcCat">Categoria</label><input id="rcCat" value="${esc(r.categoria||'')}" list="rcCats" style="width:100%"><datalist id="rcCats">${categorias().map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="rcConta">Conta de entrada</label><input id="rcConta" value="${esc(r.conta||'')}" list="rcContas" style="width:100%" placeholder="opcional"><datalist id="rcContas">${contas().map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="rcValor">${novo?'Valor total':'Valor'}</label><input id="rcValor" inputmode="decimal" value="${r.valor!=null?String(r.valor).replace('.',','):''}" style="width:100%"></div>
 <div><label for="rcVenc">${novo?'1º vencimento':'Vencimento'}</label><input id="rcVenc" type="date" value="${esc(r.vencimento||'')}" style="width:100%"></div>
 ${novo?`<div><label for="rcParc">Parcelas</label><input id="rcParc" type="number" min="1" max="60" value="1" style="width:100%"></div><div><label for="rcInt">Intervalo entre parcelas</label><select id="rcInt" style="width:100%"><option value="m">Mensal (mesmo dia)</option><option value="30">30 dias</option><option value="15">15 dias</option><option value="7">Semanal</option></select></div>`:''}</div>
 <label for="rcObs">Observação</label><textarea id="rcObs" style="min-height:50px">${esc(r.observacao||'')}</textarea>
 ${novo?'<p class="caption">Receita que se repete todo mês (mensalidade, aluguel recebido)? Cadastre em <a href="#" data-rc2-ir="fixas">Receitas fixas</a>: o Jarvis lança sozinho.</p>':''}`}
function lerForm(){return {cliente:$('#rcCli').value.trim(),cliente_doc:$('#rcDoc').value.trim()||null,descricao:$('#rcDesc').value.trim(),documento:$('#rcDocto').value.trim()||null,categoria:$('#rcCat').value.trim()||'Outras receitas',conta:$('#rcConta').value.trim()||null,valor:r2(num($('#rcValor').value)),vencimento:$('#rcVenc').value,observacao:$('#rcObs').value.trim()||null}}
function novo(){modal('Novo título a receber',`${form()}<div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-rc2="salvar-novo">${icon('check')} Lançar</button></div>`)}
async function salvarNovo(){const f=lerForm(),n=Math.max(1,Math.min(60,parseInt($('#rcParc').value)||1)),int=$('#rcInt').value;
 if(!f.cliente&&!f.descricao)return toast('Informe o cliente ou a descrição.');if(!(f.valor>0))return toast('Informe o valor.');if(!f.vencimento)return toast('Informe o vencimento.');
 const g=uid().slice(0,12),base=Math.floor(f.valor/n*100)/100,novos=[];
 for(let i=0;i<n;i++){const v=i===n-1?r2(f.valor-base*(n-1)):base;novos.push({...f,id:`rc-${g}-${i+1}`,origem:'manual',cliente:f.cliente||f.descricao,descricao:f.descricao||'Título a receber',parcela:i+1,parcelas:n,emissao:hoje(),vencimento:int==='m'?addMeses(f.vencimento,i):somaDias(f.vencimento,i*Number(int)),valor:v,valor_recebido:0,status:'aberto'})}
 for(const r of novos){await VendaDireta.salvar(r);R().push(r)}
 audit('Título a receber lançado',`${f.cliente||f.descricao} · ${n>1?n+'× ':''}${money(n>1?base:f.valor)} · 1º venc. ${dBR(f.vencimento)}`);closeModal();render();toast(n>1?`${n} títulos lançados.`:'Título lançado.')}
function abrir(id){const r=R().find(x=>x.id===id);if(!r)return;const s=situacao(r),ed=pode();
 modal(esc(r.cliente||r.descricao||'Título a receber'),`<div class="row wrap" style="margin-bottom:10px"><span class="badge ${TOM[s]}">${s}</span>${ORIGEM[r.origem]?`<span class="badge info">${ORIGEM[r.origem]}</span>`:''}${Number(r.valor_recebido)>0?`<span class="badge ok">Recebido ${money(r.valor_recebido)}${r.recebido_em?' em '+dBR(r.recebido_em):''}${r.conta?' · '+esc(r.conta):''}</span>`:''}</div>
 ${r.origem==='venda_direta'?'<p class="caption">Título gerado da venda direta: valor e vencimento seguem a venda faturada. Mude aqui só se o cliente combinou outra data.</p>':''}
 ${form(r)}<div class="modalfoot" style="justify-content:space-between"><div class="row">${ed&&r.status!=='cancelado'&&!(Number(r.valor_recebido)>0)?`<button class="quiet" data-rc2-cancelar="${esc(r.id)}">Cancelar título</button>`:''}${ed&&Number(r.valor_recebido)>0?`<button class="quiet" data-rc2-estornar="${esc(r.id)}">Estornar recebimento</button>`:''}</div><div class="row"><button data-action="close">Fechar</button>${ed?`<button class="primary" data-rc2-salvar="${esc(r.id)}">Salvar</button>`:''}</div></div>`)}
async function salvarEdicao(id){const r=R().find(x=>x.id===id),f=lerForm();if(!r)return;if(!(f.valor>0))return toast('Informe o valor.');if(!f.vencimento)return toast('Informe o vencimento.');
 Object.assign(r,f);if(r.status!=='cancelado')r.status=Number(r.valor_recebido)>=Number(r.valor)-0.009?'recebido':Number(r.valor_recebido)>0?'parcial':'aberto';await VendaDireta.salvar(r);
 audit('Título a receber editado',`${r.cliente||r.descricao} · ${money(r.valor)} · venc. ${dBR(r.vencimento)}`);closeModal();render();toast('Título salvo.')}
function receber(ids){const rs=ids.map(id=>R().find(x=>x.id===id)).filter(r=>r&&aberto(r));if(!rs.length)return;const um=rs.length===1?rs[0]:null,total=r2(rs.reduce((s,r)=>s+saldo(r),0));
 modal(um?'Registrar recebimento':`Receber ${rs.length} títulos`,`<div class="notice">${um?`${esc(um.cliente||um.descricao)} · vence ${dBR(um.vencimento)} · saldo <strong>${money(saldo(um))}</strong>`:`Total dos saldos: <strong>${money(total)}</strong>. Cada título é recebido pelo saldo integral.`}</div>
 <div class="grid two" style="gap:0 16px"><div><label for="rbData">Data do recebimento</label><input id="rbData" type="date" value="${hoje()}" style="width:100%"></div><div><label for="rbConta">Conta de entrada</label><input id="rbConta" list="rbContas" value="${esc(um?.conta||contas()[0])}" style="width:100%"><datalist id="rbContas">${contas().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
 ${um?`<div><label for="rbValor">Valor recebido</label><input id="rbValor" inputmode="decimal" value="${String(saldo(um)).replace('.',',')}" style="width:100%"></div><div class="row" style="gap:10px"><div style="flex:1"><label for="rbJuros">Juros/multa recebidos</label><input id="rbJuros" inputmode="decimal" value="0" style="width:100%"></div><div style="flex:1"><label for="rbDesc">Desconto dado</label><input id="rbDesc" inputmode="decimal" value="0" style="width:100%"></div></div>`:''}</div>
 <p class="caption" style="margin-top:10px">Recebimento menor que o saldo (sem desconto) deixa o título como <strong>parcial</strong>. Com o extrato importado, a Conciliação bancária também sugere a baixa quando o valor entra.</p>
 <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-rc2-confirmar="${esc(rs.map(r=>r.id).join(','))}">${icon('check')} Confirmar recebimento</button></div>`)}
async function confirmar(ids){const data=$('#rbData').value,conta=$('#rbConta').value.trim();if(!data)return toast('Informe a data do recebimento.');const rs=ids.map(id=>R().find(x=>x.id===id)).filter(r=>r&&aberto(r));const log=[];
 for(const r of rs){let v=saldo(r),obs=[];if(rs.length===1){v=r2(num($('#rbValor').value));const j=r2(num($('#rbJuros').value)),ds=r2(num($('#rbDesc').value));if(!(v>0))return toast('Informe o valor recebido.');
   if(j>0){obs.push(`Juros/multa de ${money(j)} recebidos em ${dBR(data)}.`);v=r2(v+j)}
   if(ds>0)obs.push(`Desconto de ${money(ds)} dado em ${dBR(data)}.`);
   r.valor_recebido=r2(Number(r.valor_recebido||0)+v);r.status=r.valor_recebido+ds>=Number(r.valor)-0.009?'recebido':'parcial'}
  else{r.valor_recebido=r2(Number(r.valor_recebido||0)+v);r.status='recebido'}
  r.recebido_em=data;r.conta=conta||r.conta;if(obs.length)r.observacao=[r.observacao,...obs].filter(Boolean).join(' ');await VendaDireta.salvar(r);log.push(`${r.cliente||r.descricao} ${money(v)}`)}
 audit(rs.length>1?'Títulos a receber baixados em lote':'Recebimento registrado',log.slice(0,8).join(' · ')+(log.length>8?` · +${log.length-8}`:'')+` · ${dBR(data)} · ${conta}`);ui.sel.clear();closeModal();render();toast(rs.length>1?`${rs.length} títulos recebidos.`:'Recebimento registrado.')}
const csv=l=>l.map(x=>x.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\n');

document.addEventListener('click',async e=>{const b=e.target.closest('[data-rc2],[data-rc2-filtro],[data-rc2-receber],[data-rc2-abrir],[data-rc2-salvar],[data-rc2-confirmar],[data-rc2-cancelar],[data-rc2-estornar],[data-rc2-ir]');if(!b)return;const d=b.dataset;
 try{
  if(d.rc2Ir){e.preventDefault();closeModal?.();if(d.rc2Ir==='fixas')window.ContasFixas?.abrirAba?.('receber');navigate(d.rc2Ir);return}
  if(d.rc2Filtro){ui.filtro=d.rc2Filtro;render();return}
  if(d.rc2Receber){receber([d.rc2Receber]);return}
  if(d.rc2Abrir){abrir(d.rc2Abrir);return}
  if(d.rc2Salvar){b.disabled=true;await salvarEdicao(d.rc2Salvar);return}
  if(d.rc2Confirmar){b.disabled=true;await confirmar(d.rc2Confirmar.split(','));b.disabled=false;return}
  if(d.rc2Cancelar){const r=R().find(x=>x.id===d.rc2Cancelar);if(!r||!confirm('Cancelar este título? Ele deixa de aparecer como a receber.'))return;r.status='cancelado';await VendaDireta.salvar(r);audit('Título a receber cancelado',`${r.cliente||r.descricao} · ${money(r.valor)}`);closeModal();render();return}
  if(d.rc2Estornar){const r=R().find(x=>x.id===d.rc2Estornar);if(!r||!confirm('Estornar o recebimento registrado deste título?'))return;audit('Recebimento estornado',`${r.cliente||r.descricao} · ${money(r.valor_recebido)}`);r.valor_recebido=0;r.recebido_em=null;r.status='aberto';await VendaDireta.salvar(r);closeModal();render();return}
  switch(d.rc2){case'novo':novo();break;case'salvar-novo':b.disabled=true;await salvarNovo();b.disabled=false;break;case'lote':receber([...ui.sel]);break;
   case'exportar':download(`Jarvis_contas_a_receber_${hoje()}.csv`,'﻿'+csv([['vencimento','cliente','documento_cliente','descricao','documento','parcela','categoria','valor','recebido','recebido_em','conta','situacao','origem'],...lista().map(r=>[r.vencimento,r.cliente,r.cliente_doc,r.descricao,r.documento,Number(r.parcelas)>1?`${r.parcela}/${r.parcelas}`:'',r.categoria,String(r.valor).replace('.',','),String(r.valor_recebido||0).replace('.',','),r.recebido_em,r.conta,situacao(r),ORIGEM[r.origem]||r.origem])]));break}
 }catch(x){b.disabled=false;toast(x.message||String(x))}});
document.addEventListener('input',e=>{if(e.target.id!=='rc2Busca')return;ui.busca=e.target.value;const pos=e.target.selectionStart;render();const n=$('#rc2Busca');if(n){n.focus();n.setSelectionRange(pos,pos)}});
document.addEventListener('change',e=>{const x=e.target;
 if(x.id==='rc2Periodo'){ui.periodo=x.value;render();return}
 if(x.id==='rc2Todos'){for(const r of lista().filter(aberto))x.checked?ui.sel.add(r.id):ui.sel.delete(r.id);render();return}
 if(x.matches?.('[data-rc2-sel]')){x.checked?ui.sel.add(x.dataset.rc2Sel):ui.sel.delete(x.dataset.rc2Sel);render()}});
function avisos(){const h=hoje(),v=R().filter(r=>aberto(r)&&r.vencimento<h);return v.length?[['bad','coins',`${v.length} título(s) a receber vencido(s)`,money(r2(v.reduce((s,r)=>s+saldo(r),0))),'receber']]:[]}
addPage('receber','coins','Contas a receber',view,'Vendas diretas, receitas fixas e outros créditos: o que vence, o que atrasou e o que já entrou, com baixa em lote.','',()=>{});
window.Receber={receber,avisos,saldo,aberto,marketplaces};
})();
