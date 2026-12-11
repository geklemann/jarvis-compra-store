// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Financeiro › Agenda financeira: o que entra e o que sai, dia a dia, numa lista só — contas a pagar, contas a receber
// (vendas diretas, receitas fixas, manuais) e os repasses que os marketplaces ainda devem — com o saldo das contas
// bancárias projetado dia a dia. O que já venceu e não foi baixado aparece em "Atrasados" e entra no saldo de hoje.
// Só leitura de dados: pagar e receber abrem as janelas de Contas a pagar e Contas a receber.
(()=>{
Object.assign(paths,{agenda:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M7 14h4 M7 17h7'});
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const somaDias=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('sv-SE')};
const r2=v=>Math.round((Number(v)||0)*100)/100;
const dBR=d=>new Date(d+'T12:00:00').toLocaleDateString('pt-BR');
const diaSem=d=>new Date(d+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'});
const ui={dias:30,mkt:true,lado:'todos',abertos:new Set()};
window.Reiniciar?.registrar(ui,['dias','mkt','lado','abertos']);
const saldoP=t=>r2(Math.max(0,t.valor+(t.juros||0)-(t.desconto||0)-(t.valorPago||0)));

// Eventos: {d, lado 'e'|'s', nome, ref, v, tipo 'pagar'|'receber'|'mkt', id, est (valor estimado), atras}
function eventos(){const h=hoje(),fim=somaDias(h,ui.dias-1),ev=[];
 for(const t of db.payables||[]){if(['pago','cancelado'].includes(t.status))continue;const v=saldoP(t);if(!(v>0)||!t.vencimento||t.vencimento>fim)continue;
  ev.push({d:t.vencimento,lado:'s',nome:t.fornecedor||t.descricao||'Título',ref:[t.descricao&&t.descricao!==t.fornecedor?t.descricao:'',t.categoria].filter(Boolean).join(' · '),v,tipo:'pagar',id:t.id,est:!!window.ContasFixas?.estimado?.(t),aprovar:t.aprovacao==='pendente',atras:t.vencimento<h})}
 for(const r of window.VendaDireta?.titulos?.()||[]){if(!['aberto','parcial'].includes(r.status))continue;const v=r2(Number(r.valor)-Number(r.valor_recebido||0));if(!(v>0)||!r.vencimento||r.vencimento>fim)continue;
  ev.push({d:r.vencimento,lado:'e',nome:r.cliente||r.descricao||'Título',ref:[r.descricao,r.categoria].filter(Boolean).join(' · '),v,tipo:'receber',id:r.id,est:!!window.ContasFixas?.estimado?.(r),atras:r.vencimento<h})}
 if(ui.mkt){const g=new Map();for(const o of db.orders||[]){const s=status(o);if(!['A receber','Em trânsito'].includes(s))continue;const f=r2(net(o)-paid(o));if(f<=0)continue;
   let d=o.due||(o.date?somaDias(o.date,Number(window.Canais?.prazo?.(o.platform))||30):'');if(!d||d<somaDias(h,-45)||d>fim)continue;const k=d+'|'+o.platform,x=g.get(k)||{d,p:o.platform,v:0,n:0};x.v+=f;x.n++;g.set(k,x)}
  for(const x of g.values())ev.push({d:x.d,lado:'e',nome:`${x.p} · repasse previsto`,ref:`${x.n} pedido(s) a receber`,v:r2(x.v),tipo:'mkt',atras:x.d<h})}
 return ev.filter(x=>ui.lado==='todos'||(ui.lado==='e'?x.lado==='e':x.lado==='s'))}
function contasBanco(){const l=(db.bankAccounts||[]).filter(a=>a.ativo!==false&&a.tipo!=='aplicacao');const s=window.Tesouraria?.saldos?.();const por=new Map((s?.contas||[]).map(c=>[c.id,c.saldo]));return {n:l.length,total:r2(l.reduce((t,a)=>t+(Number(por.get(a.id))||0),0))}}
function linhas(){const h=hoje(),ev=eventos(),atras=ev.filter(x=>x.atras),fut=ev.filter(x=>!x.atras),cb=contasBanco();let saldo=cb.total;const out=[];
 const soma=(l,ld)=>r2(l.filter(x=>x.lado===ld).reduce((s,x)=>s+x.v,0));
 // Atrasados entram no saldo de hoje (ainda não saíram nem entraram).
 saldo=r2(saldo+soma(atras,'e')-soma(atras,'s'));
 for(let i=0;i<ui.dias;i++){const d=somaDias(h,i),it=fut.filter(x=>x.d===d);if(!it.length&&d!==h)continue;const e=soma(it,'e'),s=soma(it,'s');saldo=r2(saldo+e-s);out.push({d,it:it.sort((a,b)=>(a.lado===b.lado?b.v-a.v:a.lado==='e'?-1:1)),e,s,saldo})}
 return {atras,out,cb,ent:r2(soma(ev,'e')),sai:r2(soma(ev,'s')),min:out.reduce((m,x)=>!m||x.saldo<m.saldo?x:m,null)}}
const TIPO={pagar:['A pagar','warn'],receber:['A receber','ok'],mkt:['Marketplace','info']};
function item(x){const [t,tom]=TIPO[x.tipo];return `<tr><td><span class="badge ${tom}">${t}</span></td><td><strong>${esc(x.nome)}</strong>${x.est?' <span class="badge warn" title="Conta fixa de valor variável: valor estimado">estimado</span>':''}${x.aprovar?' <span class="badge info">a aprovar</span>':''}${x.ref?`<br><span class="caption">${esc(x.ref)}</span>`:''}${x.atras?`<br><span class="caption red">venceu em ${dBR(x.d)}</span>`:''}</td><td class="num ${x.lado==='e'?'green':'red'}">${x.lado==='e'?'+':'−'} ${money(x.v)}</td>
 <td>${x.tipo==='pagar'?`<button class="small" data-ag-pagar="${esc(x.id)}">Pagar</button>`:x.tipo==='receber'?`<button class="small" data-ag-receber="${esc(x.id)}">Receber</button>`:'<button class="small quiet" data-ag-ir="reconcile">Conciliação</button>'}</td></tr>`}
function view(){if(window.VendaDireta&&!VendaDireta.pronto?.())VendaDireta.carregar?.();const L=linhas(),h=hoje();
 return `<div class="crmbar"><div class="segtabs">${[[7,'7 dias'],[15,'15 dias'],[30,'30 dias'],[60,'60 dias'],[90,'90 dias']].map(([n,t])=>`<button class="${ui.dias===n?'active':''}" data-ag-dias="${n}">${t}</button>`).join('')}</div>
 <div class="segtabs">${[['todos','Entradas e saídas'],['e','Só entradas'],['s','Só saídas']].map(([k,t])=>`<button class="${ui.lado===k?'active':''}" data-ag-lado="${k}">${t}</button>`).join('')}</div>
 <label class="check-l" style="font-weight:400"><input type="checkbox" class="check" data-ag-mkt ${ui.mkt?'checked':''}> Repasses dos marketplaces</label><div style="flex:1"></div><button class="small quiet" data-ag-ir="fixas">${icon('repeat')} Contas fixas</button><button class="small quiet" data-ag-ir="fluxo">${icon('cash')} Fluxo de caixa</button></div>
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">Saldo nos bancos hoje</span><span class="kpiv">${money(L.cb.total)}</span><span class="kpis">${L.cb.n?`${L.cb.n} conta(s) · pelo extrato importado`:'nenhuma conta bancária cadastrada'}</span></div>
 <div class="card kpi"><span class="kpil">Entradas em ${ui.dias} dias</span><span class="kpiv green">${money(L.ent)}</span><span class="kpis">a receber e repasses</span></div>
 <div class="card kpi"><span class="kpil">Saídas em ${ui.dias} dias</span><span class="kpiv red">${money(L.sai)}</span><span class="kpis">contas a pagar</span></div>
 <div class="card kpi"><span class="kpil">Menor saldo previsto</span><span class="kpiv ${L.min&&L.min.saldo<0?'red':''}">${L.min?money(L.min.saldo):'—'}</span><span class="kpis">${L.min?dBR(L.min.d):''}</span></div></div>
 ${L.min&&L.min.saldo<0?`<div class="notice warnbox" style="margin-bottom:12px">${icon('alert')} O saldo fica negativo em <strong>${dBR(L.out.find(x=>x.saldo<0).d)}</strong>. Veja o que dá para adiar ou antecipar no Fluxo de caixa (cenários).</div>`:''}
 ${L.atras.length?`<section class="tablebox" style="margin-bottom:12px"><div class="tabletop"><h2 class="red">Atrasados</h2><span class="caption">vencidos e ainda não baixados: entram no saldo de hoje · ${L.atras.filter(x=>x.lado==='e').length?`<span class="green">+ ${money(r2(L.atras.filter(x=>x.lado==='e').reduce((s,x)=>s+x.v,0)))}</span>`:''} ${L.atras.filter(x=>x.lado==='s').length?`<span class="red">− ${money(r2(L.atras.filter(x=>x.lado==='s').reduce((s,x)=>s+x.v,0)))}</span>`:''}</span></div><div class="tablewrap" style="max-height:320px"><table><tbody>${L.atras.sort((a,b)=>a.d.localeCompare(b.d)).map(item).join('')}</tbody></table></div></section>`:''}
 <div class="tablebox"><div class="tablewrap"><table><thead><tr><th>Dia</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo previsto</th><th></th></tr></thead><tbody>
 ${L.out.map(l=>{const ab=ui.abertos.has(l.d)||l.d===h||l.it.length<=3;return `<tr class="clickrow" data-ag-dia="${l.d}"><td><strong>${l.d===h?'Hoje':esc(diaSem(l.d))}</strong>${l.d===h?` <span class="caption">${dBR(h)}</span>`:''}</td><td class="num green">${l.e?'+ '+money(l.e):'—'}</td><td class="num red">${l.s?'− '+money(l.s):'—'}</td><td class="num ${l.saldo<0?'red':''}"><strong>${money(l.saldo)}</strong></td><td class="caption">${l.it.length?`${l.it.length} item(ns) ${ab?'▴':'▾'}`:''}</td></tr>
  ${ab&&l.it.length?`<tr><td colspan="5" style="padding:0 0 8px 18px"><table style="width:100%"><tbody>${l.it.map(item).join('')}</tbody></table></td></tr>`:''}`}).join('')||'<tr><td colspan="5" class="empty">Nada a pagar nem a receber neste período.</td></tr>'}</tbody></table></div></div>
 <p class="caption" style="margin-top:8px">O saldo começa no saldo das contas bancárias (pelo último extrato importado) e soma o que entra e tira o que sai, dia a dia. Repasses dos marketplaces sem data informada usam o prazo do canal. Para cenários (atrasos, antecipação, vendas futuras), use o Fluxo de caixa.</p>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ag-dias],[data-ag-lado],[data-ag-ir],[data-ag-dia],[data-ag-pagar],[data-ag-receber]');if(!b)return;const d=b.dataset;
 if(d.agDias){ui.dias=Number(d.agDias);render();return}
 if(d.agLado){ui.lado=d.agLado;render();return}
 if(d.agIr){if(d.agIr==='fixas')window.ContasFixas?.abrirAba?.('pagar');navigate(d.agIr);return}
 if(d.agPagar){window.Financeiro?.pagar?Financeiro.pagar([d.agPagar]):navigate('pagar');return}
 if(d.agReceber){window.Receber?.receber?Receber.receber([d.agReceber]):navigate('receber');return}
 if(d.agDia&&!e.target.closest('button')){ui.abertos.has(d.agDia)?ui.abertos.delete(d.agDia):ui.abertos.add(d.agDia);render()}});
document.addEventListener('change',e=>{if(e.target.matches?.('[data-ag-mkt]')){ui.mkt=e.target.checked;render()}});
addPage('agenda','agenda','Agenda financeira',view,'O que entra e o que sai, dia a dia, numa lista só: contas a pagar, a receber e repasses dos marketplaces, com o saldo previsto.','',()=>{});
window.AgendaFin={eventos,linhas};
})();
