// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Fiscal › DIFAL e GNRE › Lotes importados: as guias GNRE geradas FORA do Jarvis (TXT de pagamento do Portal GNRE, PDFs
// DARE-SP, PDF consolidado do Bling) entram com pré-visualização e conferência, viram lote e, cada guia, um título no
// contas a pagar. Daqui sai a remessa agrupada para o Itaú SISPAG (por emissor/filial, com a conta Itaú dele), o Excel
// sintético/analítico e o acompanhamento por filial, UF e período. Pagar a guia é pagar o título: o retorno do banco
// (Arquivos do banco › Retorno) dá a baixa e a guia aparece paga aqui. Regras: web/gnre-lotes-motor.js (motor puro) e
// supabase/migrations/20261231330000_gnre_lotes_importados.sql (gravação, travas e permissões).
(()=>{
const M=window.GnreLotesMotor;
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const dBR=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'—';
const dhBR=d=>d?new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const cnpjFmt=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===14?`${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`:d};
const pode=()=>(window.Acesso?window.Acesso.permite(['owner','member','financeiro'],['financeiro:w']):['owner','member','financeiro'].includes(window.Cloud?.role||'owner'));
const admin=()=>(window.Cloud?.role||'owner')==='owner';
const st={sub:'acomp',f:{status:'',uf:'',cnpj:'',periodo:'',busca:'',vencidas:false},dados:null,carregando:false,erro:'',lote:null,remessa:null,sel:new Set(),prev:null,dataArq:'',pagData:'',pagObs:'',motivo:'',conta:null,ocupado:false};
window.Reiniciar?.registrar(st,['sub','f','lote','remessa','sel','prev','conta']); // estado de tela: volta ao original ao clicar no menu
const badge=s=>`<span class="badge ${M.TOM[s]||''}">${esc(M.ROT[s]||s)}</span>`;

// ─── Dados ───
async function todas(t,cols,ordem){const c=window.Cloud.client,out=[];for(let i=0;;i+=1000){let q=c.from(t).select(cols).eq('workspace_id',window.Cloud.ws);if(ordem)q=q.order(ordem,{ascending:false});const {data,error}=await q.range(i,i+999);if(error)throw error;out.push(...(data||[]));if(!data||data.length<1000)return out}}
async function carregar(){if(st.carregando||!window.Cloud?.client)return;st.carregando=true;st.erro='';
 try{const [lotes,guias,remessas,rl,contas,rg]=await Promise.all([todas('gnre_lotes','*','importado_em'),
   todas('gnre_lote_guias','id,lote_id,seq,uf,receita,cnpj_emitente,razao_emitente,uf_emitente,doc_origem,numero_controle,chave_nfe,periodo,vencimento,limite,dest_doc,dest_municipio,valor_principal,valor_juros,valor_multa,valor_atualizacao,valor_total,valor_icms,valor_fecp,linha_digitavel,codigo_barras,payable_id,guia_jarvis'),
   todas('gnre_remessas','id,criado_em,criado_por,cnpj_emitente,razao_emitente,conta_bancaria_id,data_arquivo,status,nome_arquivo,conteudo_hash,qtd_lotes,qtd_guias,valor_total,pago_em,pago_por,estornado_em,estornado_por,observacao','criado_em'),
   todas('gnre_remessa_lotes','remessa_id,lote_id'),todas('gnre_contas_itau','*'),todas('gnre_remessa_guias','remessa_id,guia_id')]);
  st.dados={lotes,guias,remessas,rl,contas,rg,canc:await canceladas()}}
 catch(e){st.erro=e.message||String(e);st.dados={lotes:[],guias:[],remessas:[],rl:[],contas:[],rg:[],canc:{chaves:new Set(),guias:new Set()}}}
 finally{st.carregando=false;render()}}
// Notas canceladas no Bling (16/12/2026, pedido do dono: uma guia de nota cancelada foi para o lote do banco): a guia do
// lote é de nota cancelada pela chave da NF-e (a do TXT) ou pela guia do Jarvis (guia_jarvis = difal_notas.guia_id).
// Pendente, mostra "Nota cancelada · não pague" e não vai à remessa (o banco também recusa: 20261231438000).
async function canceladas(){const out={chaves:new Set(),guias:new Set()};try{const desde=new Date(Date.now()-180*864e5).toISOString().slice(0,10);
 const {data,error}=await window.Cloud.client.from('difal_notas').select('chave,guia_id').eq('workspace_id',window.Cloud.ws).eq('situacao','cancelada').gte('emissao',desde).limit(5000);
 if(!error)for(const x of data||[]){out.chaves.add(x.chave);if(x.guia_id)out.guias.add(x.guia_id)}}catch{}
 return out}
const recarregar=()=>{st.dados=null;carregar()};
const n2=v=>Number(v)||0;
// Monta lotes e guias no formato do motor; a guia está paga quando o título dela está pago.
function modelo(){const D=st.dados,tit=new Map((db.payables||[]).map(p=>[p.id,p])),rem=new Map(D.remessas.map(r=>[r.id,r]));
 const ativa=new Map();for(const x of D.rl){const r=rem.get(x.remessa_id);if(r&&['gerada','paga'].includes(r.status)){const a=ativa.get(x.lote_id);if(!a||a.criado_em<r.criado_em)ativa.set(x.lote_id,r)}}
 const lotes=D.lotes.map(l=>({id:l.id,numeroLote:l.numero_lote,origem:l.origem,cnpj:l.cnpj_emitente,razao:l.razao_emitente,ufEmit:l.uf_emitente,qtd:l.qtd_guias,principal:n2(l.valor_principal),juros:n2(l.valor_juros),multa:n2(l.valor_multa),atualizacao:n2(l.valor_atualizacao),total:n2(l.valor_total),
  vencMin:l.venc_min,vencMax:l.venc_max,periodo:l.periodo,cancelado:l.cancelado,observacao:l.observacao,importadoEm:l.importado_em,importadoPor:l.importado_por,canceladoEm:l.cancelado_em,remessa:ativa.get(l.id)||null,guias:[]})),porId=new Map(lotes.map(l=>[l.id,l]));
 for(const g of D.guias){const l=porId.get(g.lote_id);if(!l)continue;const p=g.payable_id&&tit.get(g.payable_id);
  l.guias.push({id:g.id,seq:g.seq,uf:g.uf,receita:g.receita,cnpj:g.cnpj_emitente,razao:g.razao_emitente,ufEmit:g.uf_emitente,docOrigem:g.doc_origem,controle:g.numero_controle,chave:g.chave_nfe,periodo:g.periodo,venc:g.vencimento,limite:g.limite,destDoc:g.dest_doc,destMun:g.dest_municipio,
   principal:n2(g.valor_principal),juros:n2(g.valor_juros),multa:n2(g.valor_multa),atualizacao:n2(g.valor_atualizacao),total:n2(g.valor_total),icms:g.valor_icms==null?null:n2(g.valor_icms),fecp:g.valor_fecp==null?null:n2(g.valor_fecp),
   linha:g.linha_digitavel,barras:g.codigo_barras,payableId:g.payable_id,pago:p?.status==='pago',pagoEm:p?.status==='pago'?p.pagoEm:null,titulo:p||null,
   notaCancelada:!!(D.canc&&((g.chave_nfe&&D.canc.chaves.has(g.chave_nfe))||(g.guia_jarvis&&D.canc.guias.has(g.guia_jarvis))))})}
 for(const l of lotes){l.guias.sort((a,b)=>a.seq-b.seq);l.status=M.situacaoLote(l.cancelado,l.guias);l.remessaAtiva=l.remessa?.id||null}
 return {lotes,porId,linhas:lotes.flatMap(l=>l.guias.map(g=>({g,l})))}}

// ─── Filtros (mesmos campos no Acompanhamento e na lista de lotes) ───
function filtrosHtml(m){const em=M.porEmitente(M.filtrar(m.linhas,{},{excluirCancelados:true,hoje:hoje()})),f=st.f,s=v=>v===f.status?'selected':'';
 return `<section class="card gl-filtros"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:end">
 <div><label for="glCnpj">Filial / emissor</label><select id="glCnpj" data-gl-f="cnpj"><option value="">Todas as filiais</option>${em.map(e=>`<option value="${e.cnpj}" ${f.cnpj===e.cnpj?'selected':''}>${esc(e.razao)} · ${cnpjFmt(e.cnpj)} (${e.qtd})</option>`).join('')}</select></div>
 <div><label for="glStatus">Situação</label><select id="glStatus" data-gl-f="status"><option value="" ${s('')}>Todas</option><option value="Pendente" ${s('Pendente')}>Pendente</option><option value="PagoParcial" ${s('PagoParcial')}>Pago parcial</option><option value="Pago" ${s('Pago')}>Pago</option><option value="Cancelado" ${s('Cancelado')}>Cancelado</option></select></div>
 <div><label for="glUf">UF</label><input id="glUf" data-gl-f="uf" maxlength="20" placeholder="PE|RJ" value="${esc(f.uf)}" style="width:90px"></div>
 <div><label for="glPer">Período</label><input id="glPer" data-gl-f="periodo" placeholder="2026-07" value="${esc(f.periodo)}" style="width:100px"></div>
 <div style="flex:1;min-width:160px"><label for="glBusca">Busca</label><input id="glBusca" data-gl-f="busca" placeholder="lote, chave, CNPJ, nº de controle" value="${esc(f.busca)}"></div>
 <label class="check-l" style="margin-bottom:8px"><input type="checkbox" class="check" data-gl-f="vencidas" ${f.vencidas?'checked':''}> Só vencidas</label>
 ${Object.values(f).some(Boolean)?'<button class="small quiet" data-gl-limpar>Limpar filtros</button>':''}</div>
 ${f.cnpj?`<p class="caption" style="margin-top:8px">Filial ativa: <strong>${cnpjFmt(f.cnpj)}</strong> <button class="small quiet" data-gl-filial="">Limpar filial</button></p>`:''}</section>`}

// ─── Acompanhamento ───
function acompView(m){const h=hoje(),L=M.filtrar(m.linhas,st.f,{excluirCancelados:true,hoje:h}),k=M.indicadores(L,h);
 if(!m.lotes.length)return `<div class="empty">Nenhum lote importado ainda. Use <button class="small" data-gl-sub="importar">${icon('upload')} Importar lote</button> para trazer o TXT do Portal GNRE, os PDFs DARE-SP ou o PDF do Bling.</div>`;
 const chip=(attr,val,tit,sub)=>`<button class="gl-chip" ${attr}="${esc(val)}"><strong>${esc(tit)}</strong> <span class="caption">${sub}</span></button>`;
 return filtrosHtml(m)+`<div class="grid kpis4 gl-kpis"><div class="card kpi"><span class="kpil">A recolher</span><span class="kpiv ${k.valorPendente?'gold':''}">${money(k.valorPendente)}</span><span class="kpis">${k.qtdPendentes} guia(s) pendente(s)</span></div>
 <div class="card kpi"><span class="kpil">Vencidas</span><span class="kpiv ${k.qtdVencidas?'red':''}">${k.qtdVencidas}</span><span class="kpis">pendentes com vencimento passado</span></div>
 <div class="card kpi"><span class="kpil">Lotes no filtro</span><span class="kpiv">${k.qtdLotes}</span><span class="kpis">${k.qtdGuias} guia(s)</span></div>
 <div class="card kpi"><span class="kpil">Já pago</span><span class="kpiv">${money(k.valorPago)}</span><span class="kpis">${k.qtdPagas} guia(s)</span></div></div>
 <section class="card"><h3>Por filial (emissor)</h3><p class="caption">CNPJ emitente de cada guia — clique para filtrar a filial.</p><div class="gl-chips">${M.porEmitente(L).map(e=>chip('data-gl-filial',e.cnpj,e.razao,`${cnpjFmt(e.cnpj)} · ${e.qtd} guia(s) · ${money(e.pendente)} pend.`)).join('')||'<span class="caption">Nenhum dado ainda.</span>'}</div></section>
 <div class="grid two"><section class="card"><h3>Por UF</h3><p class="caption">Totais no recorte filtrado.</p><div class="gl-chips">${M.porUf(L).map(u=>chip('data-gl-uf',u.chave,u.chave,`${u.qtd} · ${money(u.pendente)} pend.`)).join('')||'<span class="caption">Nenhum dado ainda.</span>'}</div></section>
 <section class="card"><h3>Por período de referência</h3><p class="caption">Competência informada na guia.</p><div class="gl-chips">${M.porPeriodo(L).map(p=>chip('data-gl-periodo',p.chave===M.SEM_PERIODO?'':p.chave,p.chave,`${p.qtd} · ${money(p.pendente)} pend.`)).join('')||'<span class="caption">Nenhum dado ainda.</span>'}</div></section></div>`}

// ─── Lotes ───
const vencTxt=l=>!l.vencMin?'—':l.vencMin===l.vencMax?dBR(l.vencMin):`${dBR(l.vencMin).slice(0,5)} – ${dBR(l.vencMax)}`;
function lotesView(m){const h=hoje(),L=M.filtrar(m.linhas,st.f,{excluirCancelados:false,hoje:h}),ids=new Set(L.map(x=>x.l.id)),lotes=m.lotes.filter(l=>ids.has(l.id));
 for(const id of [...st.sel])if(!ids.has(id))st.sel.delete(id);
 const sel=lotes.filter(l=>st.sel.has(l.id)),at=sel.filter(l=>!l.cancelado),ca=sel.filter(l=>l.cancelado),cnpjs=new Set(at.map(l=>l.cnpj)),pend=at.flatMap(M.pendentes),tot=pend.reduce((a,g)=>a+Math.round(g.total*100),0)/100;
 const dica=!sel.length?'':at.length&&ca.length?'<span class="badge warn">Mistura ativo + cancelado — remessa usa só ativos; exclusão só cancelados.</span>':!at.length?'<span class="caption">Só cancelados — use Excluir (administrador).</span>':cnpjs.size>1?'<span class="badge warn">Emitentes diferentes — unifique a filial antes de gerar remessa para pagamento.</span>':'<span class="caption">Mesma filial/emissor</span>';
 const disponivel=l=>(!l.cancelado&&!l.remessa&&l.status!=='Pago')||(l.cancelado&&admin()),expOk=sel.length&&!M.conferirExportacao(sel);
 const barra=sel.length?`<div class="notice gl-barra"><div>Selecionados <strong>${sel.length}</strong> · <strong>${pend.length} guia(s) pendente(s)</strong> · <strong>${money(tot)}</strong> ${dica}</div><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end">
  <div><label for="glDataArq">Data no arquivo</label><input id="glDataArq" type="date" data-gl-v="dataArq" value="${st.dataArq||h}" min="${h}"></div>
  <button class="primary" data-gl-remessa="sel" ${at.length&&cnpjs.size===1&&pend.length&&pode()?'':'disabled'}>${icon('download')} Gerar remessa para pagamento</button>
  ${admin()&&ca.length?`<button class="danger" data-gl-excluir="sel">Excluir cancelados</button>`:''}
  <button class="quiet" data-gl-exp="xlsx" ${expOk?'':'disabled'} title="${expOk?'Sintético e analítico de todas as guias dos lotes selecionados':esc(M.conferirExportacao(sel)||'')}">${icon('download')} Excel analítico</button><button class="quiet" data-gl-exp="csv" ${expOk?'':'disabled'}>${icon('download')} CSV das guias</button></div></div>`:'';
 const todosDisp=lotes.filter(disponivel),marcados=todosDisp.filter(l=>st.sel.has(l.id)).length;
 return filtrosHtml(m)+`<section class="card"><div class="cardhead"><div><h3>Lotes</h3><p class="caption">Histórico de importações no recorte filtrado. Selecione lotes da mesma filial para gerar a remessa para pagamento (baixa o .rem e o Excel).</p></div><button class="small" data-gl-sub="importar">${icon('upload')} Importar lote</button></div>${barra}
 <div class="tablebox" style="overflow-x:auto"><table class="gl-tab"><thead><tr><th style="width:28px"><input type="checkbox" class="check" data-gl-todos aria-label="Selecionar todos os disponíveis" ${marcados&&marcados===todosDisp.length?'checked':''} ${todosDisp.length?'':'disabled'}></th><th>Lote</th><th>Emitente</th><th class="num">Guias</th><th class="num">Total</th><th>Vencimento</th><th>Situação</th><th>Importado</th></tr></thead><tbody>
 ${lotes.map(l=>{const venc=l.cancelado?0:l.guias.filter(g=>M.vencida(g,false,h)).length,pagas=l.guias.filter(g=>g.pago).length;
  const caixa=!l.cancelado&&!l.remessa&&l.status==='Pago'?'<input type="checkbox" class="check" disabled title="Todas as guias já estão pagas: o lote não entra em remessa.">':l.remessa&&!l.cancelado?`<input type="checkbox" class="check" disabled title="Já está na remessa para pagamento #${M.idCurto(l.remessa.id)} (${M.ROT[cap(l.remessa.status)]}). Estorne a remessa para liberar.">`:disponivel(l)?`<input type="checkbox" class="check" data-gl-sel="${l.id}" ${st.sel.has(l.id)?'checked':''} aria-label="Selecionar o lote ${esc(l.numeroLote)}">`:'';
  return `<tr><td>${caixa}</td><td><button class="linklike" data-gl-lote="${l.id}"><strong class="mono">${esc(l.numeroLote)}</strong></button>${venc?` <span class="badge bad">${venc} venc.</span>`:''}${l.remessa&&!l.cancelado?` <button class="badge warn linklike" data-gl-rem="${l.remessa.id}">Remessa p/ pag. #${M.idCurto(l.remessa.id)}</button>`:''}<br><span class="caption">${esc({txt:'TXT do Portal GNRE',dare:'DARE-SP',bling:'Bling'}[l.origem]||l.origem)}</span></td>
  <td>${esc(l.razao)}<br><span class="caption mono">${cnpjFmt(l.cnpj)}</span></td><td class="num">${l.qtd}${pagas?` <span class="caption">(${pagas} pagas)</span>`:''}</td><td class="num"><strong>${money(l.total)}</strong></td><td>${vencTxt(l)}</td><td>${badge(l.status)}</td><td>${dhBR(l.importadoEm)}<br><span class="caption">${esc(l.importadoPor||'—')}</span></td></tr>`}).join('')||'<tr><td colspan="8" class="empty">Nenhum lote encontrado.</td></tr>'}</tbody></table></div></section>`}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;

// ─── Detalhe do lote ───
function loteView(m){const l=m.porId.get(st.lote);if(!l){st.lote=null;return lotesView(m)}const h=hoje(),pagas=l.guias.filter(g=>g.pago).length,an=st.anexos?.[l.id];
 if(!an&&!st.anexosCarregando)carregarAnexos(l.id);
 const ops=!pode()?'':l.cancelado?`<div class="grid two"><section class="card"><h3>Cancelamento</h3><p class="caption">Este lote está cancelado. Você pode devolvê-lo aos controles.${pagas?` Há ${pagas} guia(s) paga(s): a situação volta conforme elas.`:''}</p><button data-gl-acao="descancelar">Desfazer cancelamento</button></section>
  ${admin()?`<section class="card"><h3>Excluir definitivamente</h3><p class="caption">Remove o lote cancelado, as guias, os títulos cancelados e os arquivos. Irreversível.</p><button class="danger" data-gl-excluir="${l.id}">Excluir lote cancelado</button></section>`:''}</div>`
  :`<div class="grid three gl-ops"><section class="card"><h3>Remessa para pagamento</h3><p class="caption">Gera a remessa do Itaú (.rem) e o Excel e baixa os dois, só com as guias pendentes (a guia já paga não vai de novo ao banco). O lote fica vinculado até estornar.</p>
  ${l.status==='Pago'&&!l.remessa?'<p class="caption">Todas as guias já estão pagas: nada a mandar ao banco.</p>':l.remessa?`<p>Na remessa <button class="linklike" data-gl-rem="${l.remessa.id}"><strong>#${M.idCurto(l.remessa.id)}</strong></button> (${esc(M.ROT[cap(l.remessa.status)])}).</p>`:`<div class="row" style="gap:8px;align-items:end;flex-wrap:wrap"><div><label for="glDataArqL">Data no arquivo</label><input id="glDataArqL" type="date" data-gl-v="dataArq" value="${st.dataArq||h}" min="${h}"></div><button class="primary" data-gl-remessa="${l.id}">${icon('download')} Gerar remessa</button></div>`}
  <p class="caption"><button class="linklike" data-gl-contaitau="${l.cnpj}">Conta Itaú do emissor</button> · <button class="linklike" data-gl-sub="remessas">Ver remessas</button></p></section>
  <section class="card"><h3>Pagamento à mão</h3><p class="caption">Marca as guias como pagas depois que o banco processar — não envia nada ao Itaú. Baixa os títulos no contas a pagar.</p>
  <div class="row" style="gap:8px;flex-wrap:wrap"><div><label for="glPagData">Data do pagamento</label><input id="glPagData" type="date" data-gl-v="pagData" value="${st.pagData||h}" max="${h}"></div><div style="flex:1;min-width:140px"><label for="glPagObs">Observação</label><input id="glPagObs" data-gl-v="pagObs" maxlength="300" value="${esc(st.pagObs)}"></div></div>
  <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button data-gl-acao="pagarlote" ${pagas===l.guias.length?'disabled':''}>${icon('check')} Marcar lote pago</button><button class="quiet" data-gl-acao="reabrirlote" ${pagas?'':'disabled'}>Reabrir pagamentos</button></div></section>
  <section class="card gl-perigo"><h3>Cancelar lote</h3>${pagas?`<p class="caption">Não dá para cancelar com guia paga. Há ${pagas} guia(s) paga(s) — use <strong>Reabrir pagamentos</strong> e só então cancele.</p><button class="danger" disabled>Cancelar lote</button>`:`<p class="caption">Remove dos controles e totais (os títulos saem do contas a pagar); o histórico permanece.</p><label for="glMotivo">Motivo (opcional)</label><input id="glMotivo" data-gl-v="motivo" maxlength="500" value="${esc(st.motivo)}"><button class="danger" style="margin-top:8px" data-gl-acao="cancelar">Cancelar lote</button>`}</section></div>`;
 return `<div class="row" style="margin-bottom:10px"><button class="small quiet" data-gl-voltar>← Lotes</button></div>
 <section class="card"><div class="eyebrow">Lote</div><h2 class="mono">${esc(l.numeroLote)}</h2><p>${esc(l.razao)} · <span class="mono">${cnpjFmt(l.cnpj)}</span> · ${badge(l.status)} · ${l.qtd} guia(s) · <strong>${money(l.total)}</strong></p>
 <p class="caption">Importado em ${dhBR(l.importadoEm)} por ${esc(l.importadoPor||'—')}.${l.cancelado?' <strong>Lote cancelado — fora dos controles e totais; mantido só no histórico.</strong>':''}${l.observacao?` Obs.: ${esc(l.observacao)}`:''}</p>
 <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="small quiet" data-gl-exp="xlsx" data-lote="${l.id}">${icon('download')} Excel analítico</button><button class="small quiet" data-gl-exp="csv" data-lote="${l.id}">${icon('download')} CSV das guias</button></div>
 <div class="row" style="gap:6px;flex-wrap:wrap">${an?an.map(a=>`<button class="small" data-gl-anexo="${esc(a.caminho)}" data-nome="${esc(a.nome)}">${icon('download')} ${esc(a.tipo.toUpperCase())}: ${esc(a.nome)}</button>`).join('')||'<span class="caption">Sem arquivos guardados.</span>':'<span class="caption">Carregando arquivos…</span>'}</div></section>
 ${ops}<section class="card"><h3>Guias</h3><p class="caption">${l.cancelado?'Lote cancelado — guias apenas para consulta histórica.':'Conferência com a linha digitável; marque o pagamento por guia ou no lote.'}</p>
 <p class="caption"><strong>Campos "—" não vieram no arquivo</strong> — cada UF preenche o layout de um jeito. Destinatário e chave NF-e só aparecem se a UF mandou; <strong>Doc.</strong> é o nº do documento de origem, não a chave. "ref. AAAA-MM" é o período (competência), quando o arquivo traz.</p>
 ${gradeGuias(l.guias,{acoes:!l.cancelado&&pode(),h})}</section>`}
function gradeGuias(G,{acoes,h,previa}={}){const tot=G.reduce((a,g)=>a+Math.round(g.total*100),0)/100;
 return `<div class="tablebox gl-grade" style="overflow-x:auto"><table><thead><tr><th class="gl-fixa">#</th><th class="gl-fixa2">UF</th><th>Emitente</th><th>Vencimento</th><th>Nº controle</th><th>Destinatário</th><th>Doc.</th><th class="num">Principal</th><th class="num">Juros</th><th class="num">Multa</th><th class="num">Atualiz.</th><th class="num">Total</th>${previa?'<th>Receita</th><th>Limite</th><th class="num">ICMS</th><th class="num">FECP</th>':'<th>Situação</th>'}<th>Linha digitável</th><th>Chave NF-e</th>${acoes?'<th></th>':''}</tr></thead><tbody>
 ${G.map(g=>`<tr><td class="gl-fixa">${g.seq}</td><td class="gl-fixa2"><strong>${esc(g.uf)}</strong></td><td><span class="mono">${cnpjFmt(g.cnpj)}</span><br><span class="caption">${esc(g.razao||'')}</span></td>
 <td>${dBR(g.venc)}${g.periodo?` <span class="caption">· ref. ${esc(g.periodo)}</span>`:''}${!previa&&M.vencida(g,false,h)?' <span class="badge bad">vencida</span>':''}</td><td class="mono">${esc(g.controle||'—')}</td><td>${esc(g.destMun||'—')}${g.destDoc?`<br><span class="caption mono">${esc(g.destDoc)}</span>`:''}</td><td>${esc(g.docOrigem||'—')}</td>
 <td class="num">${money(g.principal)}</td><td class="num">${money(g.juros)}</td><td class="num">${money(g.multa)}</td><td class="num">${money(g.atualizacao)}</td><td class="num"><strong>${money(g.total)}</strong></td>
 ${previa?`<td class="mono">${esc(g.receita)}</td><td>${dBR(g.limite)}</td><td class="num">${g.icms==null?'—':money(g.icms)}</td><td class="num">${g.fecp==null?'—':money(g.fecp)}</td>`:`<td>${g.pago?`<span class="badge ok">Pago</span><br><span class="caption">${dBR(g.pagoEm)}</span>`:'<span class="badge info">Pendente</span>'}${!g.pago&&g.notaCancelada?'<br><span class="badge bad" title="A nota foi cancelada no Bling. Não pague: cancele o lote e estorne a guia (aba Guias) ou tire-a do TXT. A remessa recusa este lote.">Nota cancelada · não pague</span>':''}</td>`}
 <td><code class="cialinha" title="${esc(g.barras||'')}">${esc(g.linha||g.barras||'—')}</code></td><td class="mono caption">${esc(g.chave||'—')}</td>
 ${acoes?`<td>${g.pago?`<button class="small quiet" data-gl-guia="${g.id}" data-pagar="0">Reabrir</button>`:`<button class="small" data-gl-guia="${g.id}" data-pagar="1">Pagar</button>`}</td>`:''}</tr>`).join('')}</tbody>
 <tfoot><tr><td colspan="${previa?11:11}">${G.length} guia(s)</td><td class="num"><strong>${money(tot)}</strong></td><td colspan="${(previa?4:1)+2+(acoes?1:0)}"></td></tr></tfoot></table></div>`}
async function carregarAnexos(id){st.anexosCarregando=true;try{const {data,error}=await window.Cloud.client.from('gnre_lote_anexos').select('tipo,nome,caminho,tamanho').eq('workspace_id',window.Cloud.ws).eq('lote_id',id).order('nome');if(error)throw error;st.anexos={...(st.anexos||{}),[id]:data||[]}}catch(e){st.anexos={...(st.anexos||{}),[id]:[]}}finally{st.anexosCarregando=false;render()}}

// ─── Importar ───
function importarView(m){const p=st.prev;
 const cartao=(id,tit,txt,acc,mult,botao)=>`<section class="card"><h3>${tit}</h3><p class="caption">${txt}</p><input type="file" id="${id}" accept="${acc}" ${mult?'multiple':''} data-gl-arq="${id}" ${pode()?'':'disabled'}><button style="margin-top:8px" data-gl-ler="${id}" ${pode()?'':'disabled'}>${icon('file')} ${botao}</button></section>`;
 const topo=`<p class="caption">Trazer lote novo — sem misturar com o histórico. Nada é gravado até você conferir e confirmar.${pode()?'':' <strong>Você só consulta o financeiro: a importação é de quem grava.</strong>'}</p><div class="grid three">
 ${cartao('glTxt','TXT do Portal GNRE','Arquivo de pagamento do lote (até 5 MB).','.txt,text/plain',false,'Pré-visualizar TXT')}
 ${cartao('glDare','PDFs DARE-SP (São Paulo)','Até 100 PDFs, 2 MB cada, com texto (sem digitalização). Cada PDF vira uma guia.','.pdf,application/pdf',true,'Pré-visualizar PDFs')}
 ${cartao('glBling','PDF do Bling (várias guias)','Até 200 páginas (uma guia por página), 20 MB, várias UFs.','.pdf,application/pdf',false,'Pré-visualizar Bling')}</div>`;
 if(!p)return topo;
 const nota=p.lote.origem==='dare'?'Cada PDF vira uma guia (UF SP). Nº de controle = número do DARE; a linha digitável sai do texto do PDF. Destinatário e chave NF-e normalmente não vêm neste documento.':p.lote.origem==='bling'?'Uma guia por página do PDF; no RJ o nº de controle é o "nosso número".':'Conferir com o PDF do lote: os campos vêm das posições fixas do TXT do Portal GNRE.';
 const r=M.resumoLote(p.lote),orig=p.lote.origem==='txt'?`TXT: ${esc(p.arquivos[0]?.nome||'')}`:p.lote.origem==='dare'?`DARE-SP: ${p.arquivos.length} PDF(s)`:`Bling: ${esc(p.arquivos[0]?.nome||'')} · ${r.qtd} guia(s)`;
 return topo+`<section class="card gl-previa"><div class="eyebrow">Pré-visualização</div><h2>Lote <span class="mono">${esc(p.lote.numeroLote)}</span></h2><p>${r.qtd} guia(s) · <strong>${money(r.total)}</strong> · ${orig}</p>
 <div class="gl-chips">${M.emitentes(p.lote.guias).map(e=>`<span class="gl-chip"><strong>${esc(e.razao)}</strong> <span class="caption">${cnpjFmt(e.cnpj)} · ${e.qtd}</span></span>`).join('')}</div>
 ${p.conflitos.length?`<div class="notice red">${p.conflitos.map(esc).join('<br>')}</div>`:''}<p class="caption">${nota}</p>${gradeGuias(p.lote.guias,{previa:true})}
 <p class="caption">${r.qtd} guias para conferência · Total do lote ${money(r.total)}. Ao confirmar, cada guia vira um título no contas a pagar (SEFAZ da UF, vencimento da guia, linha digitável).</p>
 <div class="row" style="gap:8px;align-items:end;flex-wrap:wrap"><div style="flex:1;min-width:200px"><label for="glObs">Observação</label><input id="glObs" maxlength="500" data-gl-v="obsImp" value="${esc(st.obsImp||'')}"></div>
 <button class="quiet" data-gl-acao="descartar">Cancelar</button><button class="primary" data-gl-acao="confirmar" ${p.conflitos.length||st.ocupado?'disabled':''}>${icon('check')} Confirmar importação</button></div></section>`}
// Conferência da pré-visualização (a gravação confere de novo): lote ativo com o mesmo número; guia em lote ativo.
function conflitos(lote,m){const out=[],ativos=m.lotes.filter(l=>!l.cancelado);
 if(ativos.some(l=>l.numeroLote===lote.numeroLote))out.push(`O lote ${lote.numeroLote} já está importado e não está cancelado. Cancele o lote existente antes de importar de novo, ou use o lote já cadastrado.`);
 const porCtl=new Map(),porBar=new Map();for(const l of ativos)for(const g of l.guias){if(g.controle)porCtl.set(g.controle,l.numeroLote);if(g.barras)porBar.set(g.barras,l.numeroLote)}
 for(const g of lote.guias){if(g.controle&&porCtl.has(g.controle)){out.push(`A guia DARE/controle ${g.controle} já está no lote ativo ${porCtl.get(g.controle)}.`);break}
  if(g.barras&&porBar.has(g.barras)){out.push(`O código de barras da guia ${g.controle||'#'+g.seq} já está no lote ativo ${porBar.get(g.barras)}.`);break}}
 return out}
async function textoPdf(bytes,maxPag){const pdfjs=await import('./vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.mjs';
 let doc;try{doc=await pdfjs.getDocument({data:M.consertarFimPdf(new Uint8Array(bytes)),isEvalSupported:false}).promise}catch(e){throw Error(`não foi possível ler o PDF (${e.message}).`)}
 try{if(maxPag&&doc.numPages>maxPag)throw Error(`No máximo ${maxPag} páginas (guias) por PDF Bling.`);const pags=[];for(let n=1;n<=doc.numPages;n++){const c=await (await doc.getPage(n)).getTextContent();pags.push(c.items)}
  const t=M.textoDasPaginas(pags);if(!t.some(x=>x.trim()))throw Error(M.MSG.pdfSemTexto);return t}finally{doc.destroy?.()}}
async function lerArquivos(id){const files=[...($('#'+id)?.files||[])];const m=modelo();
 if(id==='glTxt'){const f=files[0];if(!f)throw Error('Envie o arquivo TXT do lote GNRE.');if(!/\.txt$/i.test(f.name))throw Error('O arquivo precisa ser .txt.');if(f.size>5*1024*1024)throw Error('O TXT precisa ter até 5 MB.');
  const bytes=new Uint8Array(await f.arrayBuffer()),lote=M.lerTxt(new TextDecoder('latin1').decode(bytes));return {lote,arquivos:[{nome:f.name||`GNRE_Lote_${lote.numeroLote}.txt`,bytes,tipo:'txt',mime:'text/plain'}],conflitos:conflitos(lote,m)}}
 if(id==='glDare'){if(!files.length)throw Error('Envie ao menos um PDF DARE-SP.');if(files.length>100)throw Error('No máximo 100 PDFs por importação.');
  const pdfs=[],arqs=[];for(const f of files){if(!/\.pdf$/i.test(f.name))throw Error(`Arquivo inválido (${f.name}): só .pdf.`);if(f.size>2*1024*1024)throw Error(`${f.name}: cada PDF precisa ter até 2 MB.`);
   const bytes=new Uint8Array(await f.arrayBuffer());let texto;try{texto=(await textoPdf(bytes)).join('\n')}catch(e){throw Error(`${f.name}: ${e.message}`)}pdfs.push({nome:f.name,texto});arqs.push({nome:f.name,bytes})}
  const lote=await M.lerDares(pdfs,hoje());
  // Cada guia guarda o próprio PDF, com o nome do DARE.
  return {lote,arquivos:lote.guias.map((g,i)=>({nome:`${g.controle}.pdf`,bytes:arqs[i].bytes,tipo:'pdf',mime:'application/pdf'})),conflitos:conflitos(lote,m)}}
 const f=files[0];if(!f)throw Error('Envie o PDF consolidado do Bling (GNRE).');if(!/\.pdf$/i.test(f.name))throw Error('O arquivo precisa ser .pdf.');if(f.size>20*1024*1024)throw Error('O PDF precisa ter até 20 MB.');
 const bytes=new Uint8Array(await f.arrayBuffer()),lote=await M.lerBling(await textoPdf(bytes,200),hoje());
 return {lote,arquivos:[{nome:f.name,bytes,tipo:'pdf',mime:'application/pdf'}],conflitos:conflitos(lote,m)}}
const paraBanco=g=>({seq:g.seq,uf:g.uf,receita:g.receita,cnpj:g.cnpj,razao:g.razao,uf_emit:g.ufEmit,endereco:g.endereco,municipio_emit:g.municipioEmit,cep:g.cep,doc_origem:g.docOrigem,controle:g.controle,chave:g.chave,periodo:g.periodo,venc:g.venc,limite:g.limite,
 dest_doc:g.destDoc,dest_mun:g.destMun,principal:g.principal,juros:g.juros,multa:g.multa,atualizacao:g.atualizacao,total:g.total,icms:g.icms,fecp:g.fecp,linha:g.linha,barras:g.barras,info:g.info});
const nomeSeguro=n=>String(n||'arquivo').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').slice(-120);
async function confirmarImportacao(){const p=st.prev;if(!p||st.ocupado)return;st.ocupado=true;render();const c=window.Cloud.client,ws=window.Cloud.ws;
 try{const {data:id,error}=await c.rpc('gnre_lote_importar',{ws,lote:{numero_lote:p.lote.numeroLote,origem:p.lote.origem,cnpj:p.lote.cnpj,hash_rodape:p.lote.hashRodape},guias:p.lote.guias.map(paraBanco),obs:st.obsImp||null});if(error)throw error;
  let falhou=0;for(const a of p.arquivos){const caminho=`${ws}/${id}/${nomeSeguro(a.nome)}`;
   const up=await c.storage.from('gnre').upload(caminho,new Blob([a.bytes],{type:a.mime}),{upsert:true,contentType:a.mime});if(up.error){falhou++;continue}
   const ins=await c.from('gnre_lote_anexos').insert({workspace_id:ws,lote_id:id,tipo:a.tipo,nome:a.nome,mime:a.mime,caminho,tamanho:a.bytes.length});if(ins.error)falhou++}
  const r=M.resumoLote(p.lote);st.prev=null;st.obsImp='';st.sub='lotes';st.lote=id;
  toast(`Lote ${p.lote.numeroLote} importado: ${r.qtd} guias, ${money(r.total)}.${falhou?` ${falhou} arquivo(s) original(is) não foram guardados; o lote vale assim mesmo.`:''}`);
  await window.Cloud?.reload?.();recarregar()}
 catch(e){toast(e.message||String(e))}finally{st.ocupado=false;render()}}

// ─── Remessa ───
const contaDe=cnpj=>(st.dados?.contas||[]).find(c=>c.cnpj_emitente===cnpj);
async function gerarRemessa(ids){const m=modelo(),lotes=ids.map(id=>m.porId.get(id)).filter(Boolean).filter(l=>!l.cancelado);
 const canc=lotes.flatMap(l=>l.guias.filter(g=>!g.pago&&g.notaCancelada&&(!g.titulo||['aberto','parcial'].includes(g.titulo.status))).map(g=>`${g.uf} ${g.controle||'nº '+g.seq} (lote ${l.numeroLote})`));
 if(canc.length)return toast(`Guia de nota cancelada no Bling não vai ao banco: ${canc.slice(0,3).join(', ')}${canc.length>3?'…':''}. Não pague: cancele o lote, estorne a guia (aba Guias) ou tire-a do TXT, e leve as outras de novo.`);
 const erros=M.conferirRemessa(lotes);if(erros.length)return toast(erros[0]);
 const c=contaDe(lotes[0].cnpj);if(!c)return toast(`Não há configuração de pagamento Itaú para o CNPJ ${cnpjFmt(lotes[0].cnpj)}. Cadastre agência/conta em Conta Itaú por emissor.`);
 const data=st.dataArq||hoje();if(data<hoje())return toast('A data no arquivo precisa ser hoje ou depois.');
 let arq;try{arq=M.remessaItau({cnpj:c.cnpj_emitente,nome:c.nome_empresa,agencia:c.agencia,conta:c.conta,dac:c.dac},M.itensDaRemessa(lotes),data,new Date())}catch(e){return toast(e.message)}
 st.ocupado=true;render();
 try{const hash=await M.sha256Hex(arq.conteudo),{data:id,error}=await window.Cloud.client.rpc('gnre_remessa_registrar',{ws:window.Cloud.ws,lotes:lotes.map(l=>l.id),data_arquivo:data,nome_arquivo:arq.nome,conteudo:arq.conteudo,conteudo_hash:hash,qtd_guias:arq.qtd});if(error)throw error;
  const so=lotes.map(l=>soGuias(l,new Set(M.pendentes(l).map(g=>g.id))));download(arq.nome,arq.conteudo,'text/plain;charset=us-ascii');excel(so,`GNRE_REMESSA_${M.idCurto(id)}_${data.replace(/-/g,'')}.xlsx`);
  // O histórico do Arquivos do banco também registra: os títulos não voltam pré-marcados numa remessa geral do SISPAG.
  const sp={conta:'',finalidade:'PAGAMENTOS',remessas:[],retornos:[],...(db.gerencial?.sispag||{})};
  db.gerencial={...(db.gerencial||{}),sispag:{...sp,remessas:[...(sp.remessas||[]),{em:new Date().toISOString(),arquivo:arq.nome,ids:so.flatMap(l=>l.guias.map(g=>g.payableId).filter(Boolean)),total:arq.total}].slice(-60)}};save();
  st.sel.clear();st.sub='remessas';st.lote=null;st.remessa=null;toast(`Remessa para pagamento #${M.idCurto(id)} gerada (${arq.qtd} guias, ${money(arq.total)}). Download do .rem Itaú e do Excel iniciados.`);recarregar()}
 catch(e){toast(e.message||String(e))}finally{st.ocupado=false;render()}}
// O lote só com as guias que foram (ou vão) no arquivo, com os totais delas.
const soGuias=(l,ids)=>{const G=l.guias.filter(g=>ids.has(g.id)),s=k=>G.reduce((a,g)=>a+Math.round((g[k]||0)*100),0)/100;return {...l,guias:G,qtd:G.length,principal:s('principal'),juros:s('juros'),multa:s('multa'),atualizacao:s('atualizacao'),total:s('total')}};
function excel(lotes,nome){if(typeof XLSX==='undefined')return toast('O gerador de planilhas não carregou. Atualize a página.');
 const P=M.planilhas(lotes.map(l=>({...l,guias:l.guias.map(g=>({...g,linha:String(g.linha||'').replace(/\D/g,'')||g.linha}))}))),wb=XLSX.utils.book_new();
 const aba=(linhas,moeda,datas)=>{const ws=XLSX.utils.aoa_to_sheet(linhas.map((r,i)=>i?r.map((v,c)=>datas.includes(c)&&/^\d{4}-\d{2}-\d{2}/.test(String(v))?dBR(v):c===14&&linhas[0][14]==='Importado em'&&v?dhBR(v):v):r));
  const rg=XLSX.utils.decode_range(ws['!ref']);for(let r=1;r<=rg.e.r;r++)for(const c of moeda){const x=ws[XLSX.utils.encode_cell({r,c})];if(x&&x.t==='n')x.z='#,##0.00'}
  ws['!cols']=linhas[0].map(h=>({wch:Math.max(10,String(h).length+2)}));return ws};
 XLSX.utils.book_append_sheet(wb,aba(P.sintetico,[5,6,7,8,9],[10,11]),'Sintético');
 XLSX.utils.book_append_sheet(wb,aba(P.analitico,[11,12,13,14,15,16,17],[5,19,24]),'Analítico');
 XLSX.writeFile(wb,nome)}
// Excel analítico e CSV de uma seleção de lotes (qualquer situação, todas as guias, mesmo emitente): só leitura, sem permissão de mexer.
function exportar(ids,tipo){const m=modelo(),lotes=ids.map(id=>m.porId.get(id)).filter(Boolean),erro=M.conferirExportacao(lotes);if(erro)return toast(erro);
 if(tipo==='xlsx')return excel(lotes,`GNRE_ANALITICO_${M.carimbo()}.xlsx`);
 download(`GNRE_REMESSA_${M.carimbo()}.csv`,M.csvGuias(lotes.map(l=>({...l,guias:l.guias.map(g=>({...g,linha:String(g.linha||'').replace(/\D/g,'')||g.linha}))}))),'text/csv;charset=utf-8')}
function remessasView(m){const D=st.dados,lotesDe=id=>D.rl.filter(x=>x.remessa_id===id).map(x=>m.porId.get(x.lote_id)).filter(Boolean);
 if(st.remessa){const r=D.remessas.find(x=>x.id===st.remessa);if(r)return remessaView(m,r,lotesDe(r.id));st.remessa=null}
 const L=D.remessas.slice(0,80);
 return `<section class="card"><h3>Remessas para pagamento</h3><p class="caption">Cada remessa guarda o .rem do Itaú. Baixe de novo o .rem ou o Excel, marque como paga ou estorne para liberar os lotes. Envie o .rem no Itaú (Internet Banking Empresas › SISPAG › Transmissão de arquivos); depois importe o retorno em Financeiro › Arquivos do banco, que dá a baixa nos títulos.</p>
 ${L.length?`<div class="tablebox" style="overflow-x:auto"><table><thead><tr><th>Remessa</th><th>Emitente</th><th class="num">Lotes</th><th class="num">Total</th><th>Data arquivo</th><th>Situação</th><th>Criada</th><th></th></tr></thead><tbody>${L.map(r=>{const ls=lotesDe(r.id),tudoPago=r.status==='gerada'&&ls.length&&ls.every(l=>l.status==='Pago');
  return `<tr><td><button class="linklike mono" data-gl-rem="${r.id}"><strong>#${M.idCurto(r.id)}</strong></button></td><td>${esc(r.razao_emitente)}<br><span class="caption mono">${cnpjFmt(r.cnpj_emitente)}</span></td><td class="num">${r.qtd_lotes} <span class="caption">(${r.qtd_guias} guias)</span></td><td class="num"><strong>${money(r.valor_total)}</strong></td><td>${dBR(r.data_arquivo)}</td>
  <td>${badge(cap(r.status))}${tudoPago?'<br><span class="caption green">títulos já pagos (retorno do banco)</span>':''}</td><td>${dhBR(r.criado_em)}<br><span class="caption">${esc(r.criado_por||'—')}</span></td>
  <td style="white-space:nowrap"><button class="small" data-gl-rem-rem="${r.id}">${icon('download')} .rem</button> <button class="small quiet" data-gl-rem-xls="${r.id}">Excel</button></td></tr>`}).join('')}</tbody></table></div>`
 :'<div class="empty">Nenhuma remessa para pagamento ainda. Na aba Lotes, selecione lotes da mesma filial e use <strong>Gerar remessa para pagamento</strong>.</div>'}</section>`}
function remessaView(m,r,ls){const h=hoje(),acoes=pode();
 return `<div class="row" style="margin-bottom:10px"><button class="small quiet" data-gl-voltar>← Remessas</button></div>
 <section class="card"><div class="eyebrow">Remessa para pagamento</div><h2 class="mono">#${M.idCurto(r.id)}</h2><p>${esc(r.razao_emitente)} · <span class="mono">${cnpjFmt(r.cnpj_emitente)}</span> · ${badge(cap(r.status))} · ${r.qtd_lotes} lote(s) · ${r.qtd_guias} guia(s) · <strong>${money(r.valor_total)}</strong></p>
 <p class="caption">Criada em ${dhBR(r.criado_em)} por ${esc(r.criado_por||'—')} · Data no arquivo ${dBR(r.data_arquivo)}${r.pago_em?` · Marcada como paga em ${dBR(r.pago_em)} por ${esc(r.pago_por||'—')}`:''}${r.estornado_em?` · Estornada em ${dhBR(r.estornado_em)} por ${esc(r.estornado_por||'—')}`:''}${r.observacao?` · Obs.: ${esc(r.observacao)}`:''}</p>
 <div class="row" style="gap:8px;flex-wrap:wrap"><button data-gl-rem-rem="${r.id}">${icon('download')} Baixar arquivo Itaú (.rem)</button><button class="quiet" data-gl-rem-xls="${r.id}">${icon('download')} Baixar Excel (sintético e analítico)</button><span class="caption mono">${esc(r.nome_arquivo)}</span></div></section>
 ${acoes&&r.status!=='estornada'?`<div class="grid two">${r.status==='gerada'?`<section class="card"><h3>Marcar paga</h3><p class="caption">As guias desta remessa viram pagas e os títulos saem do contas a pagar nesta data. Use se não for importar o retorno do banco.</p><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><div><label for="glRpData">Data do pagamento</label><input id="glRpData" type="date" data-gl-v="pagData" value="${st.pagData||h}" max="${h}"></div><div style="flex:1;min-width:140px"><label for="glRpObs">Observação</label><input id="glRpObs" data-gl-v="pagObs" maxlength="300" value="${esc(st.pagObs)}"></div><button class="primary" data-gl-racao="pagar" data-id="${r.id}">${icon('check')} Marcar paga</button></div></section>`:''}
 <section class="card"><h3>Estornar</h3><p class="caption">${r.status==='paga'?'As guias desta remessa voltam a pendentes (títulos reabertos) e os lotes ficam livres para outra remessa.':'Libera os lotes para outra remessa. Não pague este arquivo no banco depois de estornar.'}</p><label for="glRpMot">Motivo (opcional)</label><input id="glRpMot" data-gl-v="motivo" maxlength="300" value="${esc(st.motivo)}"><button class="danger" style="margin-top:8px" data-gl-racao="estornar" data-id="${r.id}">Estornar remessa</button></section></div>`:''}
 ${admin()&&r.status!=='paga'?`<p><button class="small danger" data-gl-racao="excluir" data-id="${r.id}">Excluir do histórico</button></p>`:''}
 <section class="card"><h3>Lotes do agrupamento</h3>${ls.length?`<div class="tablebox"><table><thead><tr><th>Lote</th><th class="num">Guias</th><th class="num">Total</th><th>Situação</th></tr></thead><tbody>${ls.map(l=>`<tr><td><button class="linklike mono" data-gl-lote="${l.id}">${esc(l.numeroLote)}</button></td><td class="num">${l.qtd}</td><td class="num">${money(l.total)}</td><td>${badge(l.status)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Nenhum lote vinculado (podem ter sido excluídos do histórico).</div>'}</section>`}

// ─── Conta Itaú por emissor ───
const contasItau=()=>(db.bankAccounts||[]).filter(a=>a.ativo!==false&&a.tipo!=='aplicacao'&&(String(a.banco||'').replace(/\D/g,'').startsWith('341')||/ita[uú]/i.test(a.banco||'')));
function contasView(m){const C=st.dados.contas,em=new Map();for(const l of m.lotes)if(!em.has(l.cnpj))em.set(l.cnpj,l.razao);
 const f=st.conta||{cnpj:'',nome:'',agencia:'',conta:'',dac:'',contaId:'',digitou:false},bancos=contasItau();
 const opc=[...em.entries()].map(([c,r])=>`<option value="${c}" ${f.cnpj===c?'selected':''}>${esc(r)} · ${cnpjFmt(c)}</option>`).join('')+(f.cnpj&&!em.has(f.cnpj)?`<option value="${f.cnpj}" selected>${cnpjFmt(f.cnpj)} (já configurado)</option>`:'');
 return `<div class="grid two"><section class="card"><h3>${C.some(c=>c.cnpj_emitente===f.cnpj)?'Editar':'Cadastrar'} conta do emissor</h3><p class="caption">Escolha o mesmo CNPJ emitente que aparece no lote. Ao gerar o .rem, o Jarvis debita essa conta Itaú (uma por filial/emissor).</p>
 <label for="glCe">Emissor (CNPJ do lote)</label><select id="glCe" data-gl-c="cnpj"><option value="">Selecione…</option>${opc}</select>
 <label for="glCb">Conta bancária do Jarvis (Itaú)</label><select id="glCb" data-gl-c="contaId"><option value="">${bancos.length?'Escolha para preencher agência e conta':'Nenhuma conta do Itaú (banco 341) em Contas bancárias'}</option>${bancos.map(a=>`<option value="${esc(a.id)}" ${f.contaId===a.id?'selected':''}>${esc(a.nome)} · ag ${esc(a.agencia||'—')} · cc ${esc(a.conta||'—')}</option>`).join('')}</select>
 <label for="glCn">Nome no arquivo (até 30)</label><input id="glCn" data-gl-c="nome" maxlength="30" value="${esc(f.nome)}">
 <div class="row" style="gap:8px"><div><label for="glCa">Agência</label><input id="glCa" data-gl-c="agencia" maxlength="5" inputmode="numeric" value="${esc(f.agencia)}" style="width:90px"></div><div style="flex:1"><label for="glCc">Conta corrente</label><input id="glCc" data-gl-c="conta" maxlength="12" inputmode="numeric" value="${esc(f.conta)}"></div><div><label for="glCd">DAC</label><input id="glCd" data-gl-c="dac" maxlength="1" inputmode="numeric" value="${esc(f.dac)}" style="width:60px"></div></div>
 <div class="row" style="gap:8px;margin-top:10px"><button class="primary" data-gl-csalvar ${pode()?'':'disabled'}>Salvar</button><button class="quiet" data-gl-climpar>Limpar</button></div></section>
 <section class="card"><h3>Contas cadastradas</h3>${C.length?`<table><thead><tr><th>Emissor</th><th>Ag / Conta-DAC</th><th></th></tr></thead><tbody>${C.map(c=>`<tr><td>${esc(c.nome_empresa)}<br><span class="caption mono">${cnpjFmt(c.cnpj_emitente)}</span></td><td class="mono">${esc(c.agencia)} / ${esc(c.conta)}-${esc(c.dac)}</td><td style="white-space:nowrap"><button class="small quiet" data-gl-ceditar="${c.cnpj_emitente}">Editar</button>${pode()?` <button class="small quiet" data-gl-cexcluir="${c.cnpj_emitente}">Excluir</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhuma conta ainda. Importe um lote e cadastre a conta do emissor.</div>'}</section></div>`}
function abrirConta(cnpj){const c=contaDe(cnpj),l=st.dados?.lotes?.find(x=>x.cnpj_emitente===cnpj);
 st.conta=c?{cnpj,nome:c.nome_empresa,agencia:c.agencia,conta:c.conta,dac:c.dac,contaId:c.conta_bancaria_id||'',digitou:true}:{cnpj,nome:(l?.razao_emitente||'').slice(0,30),agencia:'',conta:'',dac:'',contaId:'',digitou:false};st.sub='contas';st.lote=null;render()}

// ─── Tela ───
function view(){if(!window.Cloud?.client)return '<div class="empty">Os lotes importados ficam na nuvem: entre com a sua conta.</div>';
 if(!st.dados){carregar();return '<div class="empty">Carregando lotes…</div>'}
 const m=modelo(),A=[['acomp','Acompanhamento'],['lotes',`Lotes (${m.lotes.filter(l=>!l.cancelado).length})`],['importar','Importar'],['remessas','Remessas'],['contas','Conta Itaú por emissor']];
 const corpo=st.sub==='lotes'&&st.lote?loteView(m):({acomp:acompView,lotes:lotesView,importar:importarView,remessas:remessasView,contas:contasView}[st.sub]||acompView)(m);
 return `<div class="gl"><div class="row gl-topo" style="gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0 12px"><div class="segtabs small">${A.map(([k,t])=>`<button class="${st.sub===k?'active':''}" data-gl-sub="${k}">${t}</button>`).join('')}</div><div style="flex:1"></div><span class="caption">Guias geradas fora do Jarvis (Portal GNRE, DARE-SP, Bling)</span></div>
 ${st.erro?`<div class="notice red">Não foi possível ler os lotes: ${esc(st.erro)}</div>`:''}${corpo}</div>`}

// ─── Eventos ───
const confirmar=(b,txt)=>{if(b.dataset.conf==='1')return true;b.dataset.conf='1';b.textContent=txt;b.classList.add('danger');return false};
async function chamar(nome,args,ok){st.ocupado=true;try{const {data,error}=await window.Cloud.client.rpc(nome,{ws:window.Cloud.ws,...args});if(error)throw error;if(ok)toast(typeof ok==='function'?ok(data):ok);await window.Cloud?.reload?.();recarregar();return data}catch(e){toast(e.message||String(e));render();return null}finally{st.ocupado=false}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-gl-sub],[data-gl-exp],[data-gl-lote],[data-gl-rem],[data-gl-voltar],[data-gl-filial],[data-gl-uf],[data-gl-periodo],[data-gl-limpar],[data-gl-acao],[data-gl-guia],[data-gl-remessa],[data-gl-excluir],[data-gl-ler],[data-gl-anexo],[data-gl-rem-rem],[data-gl-rem-xls],[data-gl-racao],[data-gl-contaitau],[data-gl-csalvar],[data-gl-climpar],[data-gl-ceditar],[data-gl-cexcluir]');if(!b||!b.closest('.gl'))return;
 const d=b.dataset,m=()=>modelo();
 if(d.glSub){st.sub=d.glSub;st.lote=null;st.remessa=null;render();return}
 if(d.glLote){st.sub='lotes';st.lote=d.glLote;st.remessa=null;st.motivo='';render();window.scrollTo?.(0,0);return}
 if(d.glRem){st.sub='remessas';st.remessa=d.glRem;st.lote=null;st.motivo='';render();window.scrollTo?.(0,0);return}
 if(d.glVoltar!=null){st.lote=null;st.remessa=null;render();return}
 if(d.glFilial!=null){st.f.cnpj=d.glFilial;render();return}
 if(d.glUf!=null){st.f.uf=d.glUf;render();return}
 if(d.glPeriodo!=null){st.f.periodo=d.glPeriodo;render();return}
 if(d.glLimpar!=null){st.f={status:'',uf:'',cnpj:'',periodo:'',busca:'',vencidas:false};render();return}
 if(d.glContaitau){abrirConta(d.glContaitau);return}
 if(d.glLer){b.disabled=true;try{st.prev=await lerArquivos(d.glLer)}catch(x){toast(x.message||String(x))}finally{b.disabled=false}render();return}
 if(d.glAcao==='descartar'){st.prev=null;render();return}
 if(d.glAcao==='confirmar')return confirmarImportacao();
 if(d.glAnexo){try{const {data,error}=await window.Cloud.client.storage.from('gnre').download(d.glAnexo);if(error)throw error;const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download=d.nome||'arquivo';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}catch(x){toast(x.message||String(x))}return}
 if(d.glRemRem){const {data,error}=await window.Cloud.client.from('gnre_remessas').select('nome_arquivo,conteudo').eq('workspace_id',window.Cloud.ws).eq('id',d.glRemRem).maybeSingle();if(error||!data)return toast(error?.message||'Remessa não encontrada.');download(data.nome_arquivo,data.conteudo,'text/plain;charset=us-ascii');return}
 if(d.glRemXls){const mm=m(),r=st.dados.remessas.find(x=>x.id===d.glRemXls),gs=new Set(st.dados.rg.filter(x=>x.remessa_id===d.glRemXls).map(x=>x.guia_id)),ls=st.dados.rl.filter(x=>x.remessa_id===d.glRemXls).map(x=>mm.porId.get(x.lote_id)).filter(Boolean).map(l=>soGuias(l,gs)).filter(l=>l.guias.length);if(!ls.length)return toast('Remessa sem lotes vinculados.');excel(ls,`GNRE_REMESSA_${M.idCurto(d.glRemXls)}_${String(r?.data_arquivo||hoje()).replace(/-/g,'')}.xlsx`);return}
 if(d.glExp){exportar(d.lote?[d.lote]:[...st.sel],d.glExp);return}
 if(!pode())return toast('Você só consulta o financeiro.');
 if(st.ocupado)return;
 if(d.glRemessa){gerarRemessa(d.glRemessa==='sel'?[...st.sel]:[d.glRemessa]);return}
 if(d.glGuia){const pagar=d.pagar==='1';chamar('gnre_guias_pagamento',{guias:[d.glGuia],pagar,data:hoje(),obs:null,conta_nome:null},pagar?'Guia marcada como paga.':'Guia reaberta como pendente.');return}
 if(d.glAcao==='pagarlote'||d.glAcao==='reabrirlote'){const l=m().porId.get(st.lote),pagar=d.glAcao==='pagarlote';if(!l)return;
  if(!confirmar(b,pagar?`Confirmar: ${l.guias.filter(g=>!g.pago).length} guia(s) pagas em ${dBR(st.pagData||hoje())}`:'Confirmar: reabrir todas'))return;
  chamar('gnre_guias_pagamento',{guias:l.guias.map(g=>g.id),pagar,data:st.pagData||hoje(),obs:st.pagObs||null,conta_nome:null},pagar?'Todas as guias do lote foram marcadas como pagas.':'Todas as guias do lote voltaram para pendente.');st.pagObs='';return}
 if(d.glAcao==='cancelar'){if(!confirmar(b,'Confirmar: cancelar este lote (sai dos controles e totais)'))return;chamar('gnre_lote_cancelar',{lote:st.lote,motivo:st.motivo||null},'Lote cancelado. Ele permanece no histórico, fora dos controles e totais.');st.motivo='';return}
 if(d.glAcao==='descancelar'){if(!confirmar(b,'Confirmar: devolver aos controles'))return;chamar('gnre_lote_descancelar',{lote:st.lote},'Cancelamento desfeito. O lote voltou aos controles conforme o status das guias.');return}
 if(d.glExcluir){const ids=d.glExcluir==='sel'?[...st.sel].filter(id=>m().porId.get(id)?.cancelado):[d.glExcluir];if(!ids.length)return;
  if(!confirmar(b,ids.length>1?`Excluir definitivamente ${ids.length} lotes cancelados? Irreversível — clique de novo`:'Excluir definitivamente? Irreversível — clique de novo'))return;
  const caminhos=await chamar('gnre_lotes_excluir',{lotes:ids},ids.length>1?`${ids.length} lotes cancelados excluídos definitivamente.`:'Lote cancelado excluído definitivamente.');
  if(caminhos?.length)await window.Cloud.client.storage.from('gnre').remove(caminhos).catch(()=>null);st.sel.clear();st.lote=null;return}
 if(d.glRacao){const id=d.id,cur=`#${M.idCurto(id)}`;
  if(d.glRacao==='pagar'){if(!confirmar(b,`Confirmar: todas as guias pagas em ${dBR(st.pagData||hoje())}`))return;const r=st.dados.remessas.find(x=>x.id===id),conta=(db.bankAccounts||[]).find(a=>a.id===r?.conta_bancaria_id)?.nome||null;
   chamar('gnre_remessa_pagar',{remessa:id,data:st.pagData||hoje(),obs:st.pagObs||null,conta_nome:conta},`Remessa para pagamento ${cur} marcada como paga — todos os lotes do grupo.`);st.pagObs='';return}
  if(d.glRacao==='estornar'){if(!confirmar(b,'Confirmar estorno: não pague este arquivo no banco'))return;chamar('gnre_remessa_estornar',{remessa:id,motivo:st.motivo||null},`Remessa para pagamento ${cur} estornada. Os lotes foram liberados.`);st.motivo='';return}
  if(d.glRacao==='excluir'){if(!confirmar(b,'Confirmar: excluir do histórico'))return;await chamar('gnre_remessa_excluir',{remessa:id},`Remessa para pagamento ${cur} excluída definitivamente.`);st.remessa=null;return}}
 if(d.glClimpar!=null){st.conta=null;render();return}
 if(d.glCeditar){abrirConta(d.glCeditar);return}
 if(d.glCexcluir){if(!confirmar(b,'Remover a conta deste emissor?'))return;const {error}=await window.Cloud.client.from('gnre_contas_itau').delete().eq('workspace_id',window.Cloud.ws).eq('cnpj_emitente',d.glCexcluir);if(error)return toast(error.message);toast('Configuração removida.');recarregar();return}
 if(d.glCsalvar!=null){const f=st.conta||{};try{M.validarConta({cnpj:f.cnpj,nome:f.nome,agencia:f.agencia,conta:f.conta,dac:f.dac})}catch(x){return toast(x.message)}
  const dig=v=>String(v||'').replace(/\D/g,''),linha={workspace_id:window.Cloud.ws,cnpj_emitente:dig(f.cnpj),nome_empresa:M.ascii(f.nome,30)||String(f.nome).slice(0,30),agencia:dig(f.agencia),conta:dig(f.conta),dac:dig(f.dac),conta_bancaria_id:f.contaId||null,atualizado_por:window.Cloud.session?.user?.email||null,atualizado_em:new Date().toISOString()};
  const {error}=await window.Cloud.client.from('gnre_contas_itau').upsert(linha,{onConflict:'workspace_id,cnpj_emitente'});if(error)return toast(error.message);
  toast(`Conta Itaú salva para o emissor ${cnpjFmt(linha.cnpj_emitente)}.`);recarregar();return}});
document.addEventListener('change',e=>{const x=e.target;if(!x.closest?.('.gl'))return;
 if(x.matches('[data-gl-f]')){const k=x.dataset.glF;st.f[k]=x.type==='checkbox'?x.checked:k==='uf'?x.value.toUpperCase():x.value;render();return}
 if(x.matches('[data-gl-v]')){st[x.dataset.glV]=x.value;return}
 if(x.matches('[data-gl-sel]')){x.checked?st.sel.add(x.dataset.glSel):st.sel.delete(x.dataset.glSel);render();return}
 if(x.matches('[data-gl-todos]')){const m=modelo(),L=M.filtrar(m.linhas,st.f,{excluirCancelados:false,hoje:hoje()}),ids=new Set(L.map(y=>y.l.id));
  const disp=m.lotes.filter(l=>ids.has(l.id)&&((!l.cancelado&&!l.remessa)||(l.cancelado&&admin())));if(x.checked)disp.forEach(l=>st.sel.add(l.id));else st.sel.clear();render();return}
 if(x.matches('[data-gl-c]')){const k=x.dataset.glC,f=st.conta||(st.conta={cnpj:'',nome:'',agencia:'',conta:'',dac:'',contaId:'',digitou:false});f[k]=x.value;
  if(k==='nome')f.digitou=true;
  if(k==='cnpj'&&!f.digitou){const l=st.dados.lotes.find(y=>y.cnpj_emitente===x.value);f.nome=(l?.razao_emitente||'').slice(0,30)}
  if(k==='contaId'){const a=contasItau().find(y=>y.id===x.value);if(a){const cc=String(a.conta||'').replace(/\D/g,'');f.agencia=String(a.agencia||'').replace(/\D/g,'').slice(0,5);f.conta=cc.length>1?cc.slice(0,-1).slice(-12):cc;f.dac=cc.length>1?cc.slice(-1):''}}
  render()}});
document.addEventListener('input',e=>{const x=e.target;if(x.matches?.('[data-gl-v]')&&x.closest('.gl'))st[x.dataset.glV]=x.value;if(x.matches?.('[data-gl-c]')&&x.closest('.gl')&&st.conta){st.conta[x.dataset.glC]=x.value;if(x.dataset.glC==='nome')st.conta.digitou=true}});

window.GnreLotes={view,carregar,recarregar,modelo:()=>st.dados?modelo():null,estado:st};
})();
