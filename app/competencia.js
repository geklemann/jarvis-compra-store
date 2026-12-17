// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// DRE e Contabilidade › Competência (Etapa 2, 17/12/2026): o balancete com prévia e conferência antes de gravar, as
// versões do balancete (cada importação é uma versão; a anterior fica no histórico e pode voltar), fechar a competência
// (com a conferência e a DRE do momento) e reabrir com motivo, e o histórico do mês.
//   • Nuvem: tudo pelas funções do banco (20261231447000_contab_competencias.sql), numa transação: a versão e as linhas
//     do mês trocam juntas; com o mês fechado o banco recusa mudar o balancete, o razão e os anexos do mês. O arquivo
//     original vai para o espaço "contabil".
//   • Modo local e demonstração: as versões e a situação ficam em db.contabComp, neste navegador.
// A conferência é do motor web/competencia-motor.js. A tela é a aba Competência (web/gestao.js).
(()=>{
const M=window.CompetenciaMotor;
// a demonstração (?demo) tem uma nuvem simulada sem estas funções: lá vale o modo local, guardado com a demonstração
const nuvem=()=>!!(window.Cloud?.ws&&window.Cloud?.client&&!window.JARVIS_DEMO);
const semResposta=()=>new Error('O banco não respondeu (a atualização do banco já foi publicada?).');
const r2=M.r2,brl=n=>money(Number(n)||0),dataHora=t=>t?new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
const repinta=()=>{if(typeof page==='string'&&page==='contabil')render()};
let st=null;                                     // janela do balancete
const cache={ws:null,comps:null,carregando:null,erro:'',hist:new Map()};
function chaveWs(){const ws=nuvem()?Cloud.ws:'local';if(cache.ws!==ws){cache.ws=ws;cache.comps=null;cache.carregando=null;cache.erro='';cache.hist=new Map()}return ws}
function local(){const L=db.contabComp=db.contabComp||{};L.competencias=L.competencias||{};L.versoes=L.versoes||[];L.eventos=L.eventos||[];return L}
const balDe=m=>(db.accLines||[]).filter(l=>l.month===m&&l.kind==='balancete');
const quem=()=>window.Cloud?.session?.user?.email||'';

// ───────── Situação da competência (aberta/fechada) ─────────
function carregarComps(){const ws=chaveWs();if(cache.carregando)return cache.carregando;
 cache.carregando=(async()=>{try{const {data,error}=await Cloud.client.from('contab_competencias').select('*').eq('workspace_id',ws);if(error)throw error;
   if(cache.ws===ws){cache.comps=new Map(data.map(r=>[r.competencia,r]));cache.erro=''}}
  catch(e){if(cache.ws===ws){cache.comps=new Map();cache.erro=e.message||String(e)}}
  finally{if(cache.ws===ws)cache.carregando=null;repinta()}})();return cache.carregando}
function estado(m){chaveWs();if(!nuvem()){const c=local().competencias[m];return {status:c?.status||'aberta',...(c||{}),carregando:false}}
 if(!cache.comps){carregarComps();return {status:'aberta',carregando:true}}
 const c=cache.comps.get(m);return {status:c?.status||'aberta',...(c||{}),carregando:false}}
const fechada=m=>estado(m).status==='fechada';

// ───────── Histórico do mês: versões do balancete e eventos ─────────
const COLS_V='id,versao,status,origem,arquivo,arquivo_path,periodo_de,periodo_ate,contas,total_debito,total_credito,validacao,criado_por_email,criado_em';
function carregarHist(m){const ws=chaveWs(),x=cache.hist.get(m);if(x?.promessa)return x.promessa;
 const novo={versoes:x?.versoes||[],eventos:x?.eventos||[],carregando:true};cache.hist.set(m,novo);
 novo.promessa=(async()=>{try{const sb=Cloud.client;const [v,e]=await Promise.all([
    sb.from('contab_balancete_versoes').select(COLS_V).eq('workspace_id',ws).eq('competencia',m).order('versao',{ascending:false}),
    sb.from('contab_competencia_eventos').select('*').eq('workspace_id',ws).eq('competencia',m).order('criado_em',{ascending:false}).limit(200)]);
   if(v.error)throw v.error;if(e.error)throw e.error;if(cache.ws===ws)cache.hist.set(m,{versoes:v.data||[],eventos:e.data||[],carregando:false})}
  catch(err){if(cache.ws===ws)cache.hist.set(m,{versoes:[],eventos:[],carregando:false,erro:err.message||String(err)})}
  repinta()})();return novo.promessa}
function historico(m){chaveWs();
 if(!nuvem()){const L=local(),versoes=L.versoes.filter(v=>v.competencia===m).sort((a,b)=>b.versao-a.versao).map(({linhas,...v})=>v),eventos=L.eventos.filter(e=>e.competencia===m).sort((a,b)=>b.criado_em.localeCompare(a.criado_em));
  // o balancete que já estava neste navegador antes das versões aparece como a versão 1 (vira versão de verdade na primeira troca)
  if(!versoes.length){const b=balDe(m);if(b.length)versoes.push(versaoDe(m,b,{id:'',versao:1,origem:'migracao',arquivo:'balancete já importado'}))}
  return {versoes,eventos,carregando:false}}
 const x=cache.hist.get(m);if(!x){carregarHist(m);return {versoes:[],eventos:[],carregando:true}}return x}
const esquecer=m=>{cache.hist.delete(m)};
function versaoAtiva(m){const v=historico(m).versoes.find(x=>x.status==='ativa');return v?{versao:v.versao,contas:v.contas}:null}

// ───────── Gravar (nuvem: funções do banco; local: db.contabComp) ─────────
const paraBanco=l=>({id:l.id,conta:l.conta,descricao:l.descricao||'',debito:r2(l.debito||0),credito:r2(l.credito||0),saldo_anterior:l.saldoAnterior??null,saldo:l.saldo??null,reduzido:l.reduzido||null});
const daVersao=(m,x)=>({id:x.id,month:m,kind:'balancete',conta:x.conta,descricao:x.descricao||'',data:null,historico:'',debito:Number(x.debito)||0,credito:Number(x.credito)||0,
 saldoAnterior:x.saldo_anterior==null?null:Number(x.saldo_anterior),saldo:x.saldo==null?null:Number(x.saldo),...(x.reduzido?{reduzido:x.reduzido}:{})});
function versaoDe(m,linhas,extra){return {competencia:m,status:'ativa',origem:'importacao',arquivo:null,arquivo_path:null,periodo_de:null,periodo_ate:null,contas:linhas.length,
 total_debito:r2(linhas.reduce((a,l)=>a+(Number(l.debito)||0),0)),total_credito:r2(linhas.reduce((a,l)=>a+(Number(l.credito)||0),0)),validacao:{},linhas:linhas.map(paraBanco),
 criado_por_email:quem(),criado_em:new Date().toISOString(),...extra}}
// as linhas do mês na tela trocam pelas gravadas; na nuvem, a sincronização fica sabendo que o banco já tem essas linhas
function espelhar(m,linhas){const antes=balDe(m).map(l=>l.id);db.accLines=(db.accLines||[]).filter(l=>!(l.month===m&&l.kind==='balancete')).concat(linhas);
 window.Cloud?.jaGravado?.('accLines',[...antes,...linhas.map(l=>l.id)])}
function eventoLocal(m,acao,detalhe,motivo=null){local().eventos.push({id:uid(),competencia:m,acao,detalhe,motivo,actor:quem()||'Este navegador',criado_em:new Date().toISOString()})}
function guardarSoltasLocal(m){const L=local(),a=L.versoes.find(v=>v.competencia===m&&v.status==='ativa'),b=balDe(m);if(!b.length)return;
 const ids=b.map(l=>l.id).sort().join(','),igual=a&&a.contas===b.length&&a.linhas.map(l=>l.id).sort().join(',')===ids&&M.igual(a.total_debito,b.reduce((s,l)=>s+(l.debito||0),0))&&M.igual(a.total_credito,b.reduce((s,l)=>s+(l.credito||0),0));
 if(igual)return;if(a)a.status='substituida';const v=Math.max(0,...L.versoes.filter(x=>x.competencia===m).map(x=>x.versao))+1;
 L.versoes.push(versaoDe(m,b,{id:uid(),versao:v,origem:'migracao',arquivo:'balancete já importado',criado_por_email:''}));eventoLocal(m,'Balancete guardado como versão '+v,`${b.length} contas (o balancete que já estava importado)`)}
function gravarLocal(m,linhas,info){guardarSoltasLocal(m);const L=local(),a=L.versoes.find(v=>v.competencia===m&&v.status==='ativa'),v=Math.max(0,...L.versoes.filter(x=>x.competencia===m).map(x=>x.versao))+1;
 if(a)a.status='substituida';L.versoes.push(versaoDe(m,linhas,{id:uid(),versao:v,...info}));
 eventoLocal(m,`Balancete importado (versão ${v})`,`${info.arquivo||'balancete'}: ${linhas.length} contas${a?' · substituiu a versão '+a.versao:''}`);return {versao:v,contas:linhas.length,substituiu:a?.versao??null}}

async function gravar(){const s=st;if(!s||s.fase!=='conferir')return;const C=s.C,m=s.comp;
 if(C.bloqueio)return toast('O arquivo é de outro mês.');if(C.erros&&!s.conferi)return toast('Marque que conferiu as diferenças para gravar assim mesmo.');
 if(fechada(m))return toast(`A competência ${M.nomeMes(m)} está fechada: reabra para importar outro balancete.`);
 s.fase='gravando';s.msg='';paint();
 const linhas=s.linhas,validacao={...C.validacao,conferido:!!(C.erros&&s.conferi)};
 try{let res,path=null;
  if(nuvem()){const sb=Cloud.client,ws=Cloud.ws;
   if(s.arquivo){const p=`${ws}/${m}/balancete-${uid()}-${String(s.nome||'balancete').replace(/[^\w.\-]+/g,'_')}`;const {error}=await sb.storage.from('contabil').upload(p,s.arquivo,{upsert:false});
    if(!error)path=p;else toast('O arquivo original não foi guardado ('+error.message+'); o balancete será gravado mesmo assim.')}
   const {data,error}=await sb.rpc('contab_balancete_gravar',{p_ws:ws,p_competencia:m,p_arquivo:s.nome||null,p_arquivo_path:path,p_periodo_de:C.periodo?.de||null,p_periodo_ate:C.periodo?.ate||null,p_validacao:validacao,p_linhas:linhas.map(paraBanco)});
   if(error||!data){if(path)sb.storage.from('contabil').remove([path]);throw error||semResposta()}res=data}
  else res=gravarLocal(m,linhas,{arquivo:s.nome||null,periodo_de:C.periodo?.de||null,periodo_ate:C.periodo?.ate||null,validacao});
  espelhar(m,linhas);
  if(s.nome){const doc={id:`balancete-arquivo-${m}`,month:m,tipo:'balancete',nome:s.nome,size:s.arquivo?.size||null,time:new Date().toISOString(),path};
   db.accDocs=(db.accDocs||[]).filter(d=>d.id!==doc.id).concat(doc)}  // o arquivo anterior fica guardado na versão anterior
  if(!nuvem())audit('Balancete importado',`${s.nome||'balancete'}: ${linhas.length} contas · ${m} · versão ${res.versao}`);else save();
  const ao=s.aoGravar;esquecer(m);st=null;closeModal();render();toast(`Balancete de ${M.nomeMes(m)} gravado: versão ${res.versao}, ${res.contas} contas.`);ao?.(m,res)}
 catch(e){s.fase='conferir';s.msg='Não foi possível gravar: '+(e.message||e)+' Nada foi trocado.';paint()}}

async function limpar(m){if(fechada(m)){toast(`A competência ${M.nomeMes(m)} está fechada.`);return false}
 if(nuvem()){const {error}=await Cloud.client.rpc('contab_balancete_limpar',{p_ws:Cloud.ws,p_competencia:m});if(error){toast('Não foi possível remover o balancete: '+error.message);return false}}
 else{guardarSoltasLocal(m);const a=local().versoes.find(v=>v.competencia===m&&v.status==='ativa');if(a)a.status='substituida';eventoLocal(m,'Balancete removido do mês',`${balDe(m).length} contas${a?` · a versão ${a.versao} fica no histórico`:''}`)}
 espelhar(m,[]);if(!nuvem())audit('Importação contábil removida',`balancete · ${m}`);else save();esquecer(m);return true}

async function restaurar(id,m0=month){const o0=nuvem()?null:local().versoes.find(v=>v.id===id);let m=o0?.competencia||m0;if(fechada(m))return toast(`A competência ${M.nomeMes(m)} está fechada: reabra para voltar uma versão.`);
 try{let linhas,res;
  if(nuvem()){const sb=Cloud.client;const {data,error}=await sb.rpc('contab_balancete_restaurar',{p_versao:id});if(error)throw error;if(!data)throw semResposta();res=data;
   const {data:v,error:e2}=await sb.from('contab_balancete_versoes').select('competencia,linhas').eq('id',data.id).single();if(e2)throw e2;
   if(v.competencia!==m){esquecer(m);m=v.competencia}linhas=(v.linhas||[]).map(x=>daVersao(m,x))}
  else{guardarSoltasLocal(m);const L=local(),o=L.versoes.find(v=>v.id===id);if(!o)throw new Error('Versão não encontrada.');if(o.status==='ativa')throw new Error('Esta já é a versão em uso.');
   const a=L.versoes.find(v=>v.competencia===m&&v.status==='ativa'),n=Math.max(0,...L.versoes.filter(x=>x.competencia===m).map(x=>x.versao))+1;if(a)a.status='substituida';
   L.versoes.push({...o,id:uid(),versao:n,status:'ativa',origem:'restauracao',validacao:{...(o.validacao||{}),restaurou:o.versao},criado_por_email:quem(),criado_em:new Date().toISOString()});
   eventoLocal(m,`Balancete: voltou a versão ${o.versao} (agora versão ${n})`,`${o.contas} contas${a?' · substituiu a versão '+a.versao:''}`);res={versao:n,contas:o.contas};linhas=o.linhas.map(x=>daVersao(m,x))}
  espelhar(m,linhas);if(!nuvem())audit('Balancete: versão restaurada',`${m} · versão ${res.versao}`);else save();esquecer(m);closeModal();render();toast(`Voltou o balancete: agora versão ${res.versao}, ${res.contas} contas.`)}
 catch(e){toast('Não foi possível voltar a versão: '+(e.message||e))}}

// ───────── Janela do balancete: mapeamento (TableImport) → conferência → gravar ─────────
const CAMPOS=[{key:'conta',label:'Conta',required:true,aliases:['codigo','cod conta','conta contabil','classificacao']},{key:'reduzido',label:'Código reduzido (opcional)',aliases:['reduzido','cod reduzido','codigo reduzido','red','conta reduzida']},{key:'descricao',label:'Descrição',required:true,aliases:['nome da conta','descricao','nome']},{key:'saldo_anterior',label:'Saldo anterior',aliases:['saldo anterior','sld anterior']},{key:'debito',label:'Débito',required:true,aliases:['debito','debitos']},{key:'credito',label:'Crédito',required:true,aliases:['credito','creditos']},{key:'saldo',label:'Saldo atual',aliases:['saldo atual','saldo final','sld atual']}];
// opts (vários arquivos): {arquivo, aoGravar} abre já lendo o arquivo e avisa a fila quando grava.
async function importar(m,opts={}){if(fechada(m))return toast(`A competência ${M.nomeMes(m)} está fechada: reabra (com o motivo) para importar outro balancete.`);
 TableImport.open({arquivo:opts.arquivo||null,title:`Importar balancete · ${M.nomeMes(m)}`,hint:'Uma linha por conta. Contas sintéticas (totalizadoras) ficam de fora das somas. Depois do mapeamento vem a conferência; nada é gravado antes do "Gravar".',
  fields:CAMPOS,confirmLabel:'Conferir o balancete',onConfirm(rows,meta){abrir(m,rows,{...meta,aoGravar:opts.aoGravar})}})}
async function abrir(m,rows,meta){st={comp:m,rows,nome:meta?.file||'',arquivo:meta?.arquivo||null,cabecalho:meta?.cabecalho||[],aoGravar:meta?.aoGravar||null,conferi:false,fase:'carregando',msg:''};
 modal(`Conferir o balancete · ${M.nomeMes(m)}`,'<div id="cpBody"></div>');document.querySelector('.modalback .modal')?.classList.add('modalwide');paint();
 await preparar()}
async function preparar(){const s=st;if(!s)return;s.fase='carregando';paint();if(nuvem()){await Promise.all([carregarHist(s.comp),cache.comps?null:carregarComps()])}
 if(st!==s)return;const {linhas,semConta}=M.linhasDoBalancete(s.rows,s.comp,TableImport.num);s.linhas=linhas;
 s.C=M.conferir({linhas,competencia:s.comp,cabecalho:s.cabecalho,anterior:balDe(M.mesAnterior(s.comp)),mapa:db.accMap||{},versao:versaoAtiva(s.comp),semConta});
 s.fase='conferir';paint()}
const ESTADO={ok:['ok','OK'],erro:['bad','Diferença'],aviso:['warn','Atenção'],info:['info','Info']};
function itensHtml(itens){return itens.map(i=>{const [t,l]=ESTADO[i.estado];return `<div class="listline"><span><span class="badge ${t}">${l}</span> <strong>${esc(i.titulo)}</strong>${i.detalhe?`<br><span class="caption">${esc(i.detalhe)}</span>`:''}${i.lista?.length?`<details><summary class="caption">Ver ${i.lista.length===50?'as primeiras 50':i.lista.length} conta(s)</summary><ul class="caption">${i.lista.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</span></div>`}).join('')}
function corpo(){const s=st;if(s.fase==='carregando')return '<p class="caption">Preparando a conferência…</p>';
 if(s.fase==='gravando')return `<h3>Gravando o balancete de ${esc(M.nomeMes(s.comp))}…</h3><p class="caption">A versão e as linhas do mês trocam juntas; se algo falhar no meio, nada é trocado.</p>`;
 const C=s.C,T=C.totais,v=versaoAtiva(s.comp),prox=(v?.versao||0)+1,fx=fechada(s.comp),pode=!C.bloqueio&&!fx&&(!C.erros||s.conferi);
 const nf=n=>n==null?'':Number(n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const prev=s.linhas.slice(0,40).map(l=>`<tr><td>${esc(l.conta)}</td><td style="white-space:normal">${esc(l.descricao)}</td><td class="num">${nf(l.saldoAnterior)}</td><td class="num">${nf(l.debito)}</td><td class="num">${nf(l.credito)}</td><td class="num">${nf(l.saldo)}</td></tr>`).join('');
 return `<p class="caption">${esc(s.nome||'Arquivo')} · ${T.linhas.toLocaleString('pt-BR')} linhas · ${T.contas.toLocaleString('pt-BR')} contas analíticas · débitos ${brl(T.debito)} · créditos ${brl(T.credito)}</p>
 ${C.bloqueio?`<div class="notice"><strong>${esc(C.bloqueio.texto)}</strong> Nada foi gravado. ${M.ehComp(C.bloqueio.mes)?`<button class="small primary" data-cp="trocar-mes">Gravar em ${esc(M.nomeMes(C.bloqueio.mes))}</button>`:''}</div>`:''}
 ${fx?`<div class="notice"><strong>A competência ${esc(M.nomeMes(s.comp))} está fechada.</strong> Reabra (com o motivo) para importar outro balancete.</div>`:''}
 <div class="grid two" style="margin:10px 0"><div class="card"><div class="cardhead"><h2>Conferência</h2><span class="badge ${C.bloqueio||C.erros?'bad':C.avisos?'warn':'ok'}">${C.bloqueio?'Outro mês':C.erros?`${C.erros} diferença${C.erros>1?'s':''}`:'Pronto para gravar'}</span></div>${itensHtml(C.itens)}</div>
 <div class="card"><div class="cardhead"><h2>Prévia</h2><span class="caption">${s.linhas.length>40?`as primeiras 40 de ${s.linhas.length.toLocaleString('pt-BR')}`:''}</span></div><div class="tablewrap" style="max-height:46vh"><table><thead><tr><th>Conta</th><th>Descrição</th><th class="num">Saldo anterior</th><th class="num">Débito</th><th class="num">Crédito</th><th class="num">Saldo atual</th></tr></thead><tbody>${prev||'<tr><td colspan="6" class="empty">Nenhuma conta.</td></tr>'}</tbody></table></div></div></div>
 ${C.erros&&!C.bloqueio&&!fx?`<label class="row" style="gap:8px;margin:6px 0"><input type="checkbox" id="cpConferi" ${s.conferi?'checked':''}> Conferi as diferenças acima e quero gravar assim mesmo (fica registrado na versão)</label>`:''}
 ${s.msg?`<p class="caption red" role="alert">${esc(s.msg)}</p>`:''}
 <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-cp="gravar" ${pode?'':'disabled'}>${v?`Gravar como versão ${prox} (substitui a ${v.versao})`:'Gravar o balancete'}</button></div>`}
function paint(){const el=document.querySelector('#cpBody');if(!el||!st)return;el.innerHTML=corpo();const c=document.querySelector('#cpConferi');if(c)c.onchange=()=>{st.conferi=c.checked;paint()}}

// ───────── Fechar e reabrir ─────────
function abrirFechar(m,sit,dre){if(fechada(m))return;const R=M.resumoFechamento(sit,dre),pend=(sit.itens||[]).filter(i=>i.estado==='pend'||i.estado==='erro');
 st={fase:'fechar',comp:m,R,pend};
 modal(`Fechar a competência · ${M.nomeMes(m)}`,`<p>Com a competência fechada, o balancete, o razão e os anexos de ${esc(M.nomeMes(m))} não mudam até alguém reabrir (com o motivo). A conferência e a DRE de agora ficam guardadas.</p>
 <div class="listline"><span><strong>Conferência</strong><br><span class="caption">${R.ok} de ${R.itens} em dia${pend.length?` · pendências: ${esc(pend.map(i=>i.titulo).join('; '))}`:''}</span></span><span class="badge ${pend.length?'warn':'ok'}">${pend.length?pend.length+' pendência'+(pend.length>1?'s':''):'Conferido'}</span></div>
 ${R.dre?`<div class="listline"><span><strong>DRE daqui</strong> (${esc(R.dre.fonte||'estimada')})<br><span class="caption">Receita bruta ${brl(R.dre.receita)} · EBITDA ${brl(R.dre.ebitda)} · lucro líquido ${brl(R.dre.ll)}</span></span></div>`:''}
 <label for="cpLucro">Lucro líquido da DRE do escritório (opcional)</label><input id="cpLucro" inputmode="decimal" placeholder="Ex.: 8.280,00" style="width:100%" value="${(x=>x?esc(Number(x.valores.lucro_liquido).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})):'')(dreDoMes(m))}">${dreDoMes(m)?`<span class="caption">Lido da DRE do escritório anexada (${esc(dreDoMes(m).nome)}).</span>`:''}
 <label for="cpExpl">Explicação ${pend.length?'(obrigatória: há pendência)':'(obrigatória se o lucro do escritório for diferente)'}</label><textarea id="cpExpl" rows="3" style="width:100%" placeholder="O que ficou diferente e por quê"></textarea>
 <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-cp="fechar-ok">${icon('shield')} Fechar a competência</button></div>`)}
const valor=sel=>String(document.querySelector(sel)?.value??'').trim();
async function fechar(v={lucro:valor('#cpLucro'),explicacao:valor('#cpExpl')}){const s=st;if(s?.fase!=='fechar')return;const m=s.comp,txt=String(v.lucro||'').trim(),lucro=txt?r2(TableImport.num(txt)):null,expl=String(v.explicacao||'').trim();
 const difLucro=lucro!=null&&s.R.dre&&!M.igual(lucro,s.R.dre.ll);const conf={...s.R,pendencias:s.R.pendencias+(difLucro?1:0),pendentes:s.pend.map(i=>i.titulo),...(lucro!=null?{lucro_escritorio:lucro,dif_lucro:difLucro?r2(s.R.dre.ll-lucro):0}:{})};
 if(conf.pendencias&&expl.length<10)return toast(difLucro&&!s.R.pendencias?`O lucro do escritório (${brl(lucro)}) é diferente do daqui (${brl(s.R.dre.ll)}): explique por escrito (pelo menos 10 letras).`:'Há pendência: explique por escrito (pelo menos 10 letras) para fechar mesmo assim.');
 try{if(nuvem()){const {error}=await Cloud.client.rpc('contab_competencia_fechar',{p_ws:Cloud.ws,p_competencia:m,p_conferencia:conf,p_lucro_escritorio:lucro,p_explicacao:expl||null});if(error)throw error;cache.comps=null;await carregarComps()}
  else{local().competencias[m]={status:'fechada',fechada_em:new Date().toISOString(),fechada_por_email:quem(),conferencia:conf,lucro_escritorio:lucro,explicacao:expl||null};
   eventoLocal(m,'Competência fechada',`${conf.ok} de ${conf.itens} conferências em dia${lucro!=null?' · lucro do escritório informado':''}`,expl||null);audit('Competência contábil fechada',m)}
  esquecer(m);st=null;closeModal();render();toast(`Competência ${M.nomeMes(m)} fechada.`)}
 catch(e){toast('Não foi possível fechar: '+(e.message||e))}}
function abrirReabrir(m){st={fase:'reabrir',comp:m};
 modal(`Reabrir a competência · ${M.nomeMes(m)}`,`<p>Reabrir libera de novo o balancete, o razão e os anexos de ${esc(M.nomeMes(m))}. O motivo fica no histórico do mês.</p>
 <label for="cpMotivo">Motivo da reabertura</label><textarea id="cpMotivo" rows="3" style="width:100%" placeholder="Ex.: o escritório mandou o balancete corrigido"></textarea>
 <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-cp="reabrir-ok">Reabrir</button></div>`)}
async function reabrir(motivo0=valor('#cpMotivo')){const s=st;if(s?.fase!=='reabrir')return;const m=s.comp,motivo=String(motivo0||'').trim();if(motivo.length<10)return toast('Escreva o motivo da reabertura (pelo menos 10 letras).');
 try{if(nuvem()){const {error}=await Cloud.client.rpc('contab_competencia_reabrir',{p_ws:Cloud.ws,p_competencia:m,p_motivo:motivo});if(error)throw error;cache.comps=null;await carregarComps()}
  else{const c=local().competencias[m];if(c)c.status='aberta';eventoLocal(m,'Competência reaberta',null,motivo);audit('Competência contábil reaberta',`${m}: ${motivo}`)}
  esquecer(m);st=null;closeModal();render();toast(`Competência ${M.nomeMes(m)} reaberta.`)}
 catch(e){toast('Não foi possível reabrir: '+(e.message||e))}}

// ───────── Vários arquivos de uma vez (Etapa 3) ─────────
// A fila: cada arquivo com o tipo e o mês reconhecidos (dá para trocar). Os PDFs (DRE e outros) são anexados de uma vez;
// o balancete e o razão abrem a conferência deles já com o arquivo (um de cada vez: nada é gravado sem conferir).
const TIPOS=[['balancete','Balancete'],['razao','Razão'],['dre','DRE do escritório'],['outros','Outro anexo']],ROT_TIPO=Object.fromEntries(TIPOS);
const ORDEM={balancete:0,razao:1,dre:2,outros:3};
let fila=[];
const extDe=n=>String(n||'').split('.').pop().toLowerCase();
// As primeiras linhas do arquivo (para reconhecer) ou, na DRE, as das primeiras páginas.
async function linhasDe(file,max=80,paginas=3){const ext=extDe(file.name),buf=await file.arrayBuffer();
 if(['xlsx','xls','ods','xlsm'].includes(ext)){const wb=XLSX.read(buf,{type:'array',cellDates:false,sheetRows:max});return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:'',blankrows:false})}
 if(ext==='pdf'){if(!window.Razao?.linhasDoPdf)return [];return (await Razao.linhasDoPdf(buf,null,paginas)).rows.slice(0,max*4)}
 let t=new TextDecoder('utf-8').decode(buf.slice(0,400000));if(t.includes('\uFFFD'))t=new TextDecoder('windows-1252').decode(buf.slice(0,400000));
 const ls=t.split(/\r?\n/).slice(0,max).join('\n'),sep=ext==='tsv'?'\t':[';','\t',','].sort((a,z)=>ls.split(z).length-ls.split(a).length)[0];
 try{return parseDelimited(ls,sep)}catch{return ls.split('\n').map(l=>[l])}}
async function reconhecer(it){it.status='lendo';paintFila();
 try{const linhas=await linhasDe(it.file);const c=M.classificarArquivo({nome:it.nome,linhas,ext:it.ext});Object.assign(it,{tipo:c.tipo,mes:c.mes||it.mes,motivo:c.motivo,origemMes:c.origemMes||'mês aberto na tela'});
  if(it.tipo==='dre')await lerDreDe(it);it.status='pronto'}
 catch(e){it.status='erro';it.msg='Não foi possível ler: '+(e.message||e)}
 paintFila()}
async function lerDreDe(it){try{const linhas=extDe(it.nome)==='pdf'?await linhasDe(it.file,400,10):await linhasDe(it.file,400);const d=M.lerDRE(linhas,TableImport.num);it.dre=d.ok?d:null;
  if(d.ok&&d.periodo&&!d.acumulado)it.mes=d.periodo.mes}catch{it.dre=null}}
function abrirFila(files){const novos=[...(files||[])].filter(f=>f&&f.size).map(f=>({id:uid(),file:f,nome:f.name,ext:extDe(f.name),tipo:'outros',mes:month,motivo:'',origemMes:'',status:'novo',msg:''}));
 if(!novos.length)return;fila=fila.filter(x=>x.status!=='feito').concat(novos);mostrarFila();for(const it of novos)reconhecer(it)}
function mostrarFila(){modal('Arquivos do escritório','<div id="cpFila"></div>');document.querySelector('.modalback .modal')?.classList.add('modalwide');paintFila()}
const pendentes=()=>fila.filter(x=>x.status!=='feito');
function avisosFila(){const a=[],por=new Map();for(const x of pendentes()){if(x.tipo==='balancete'||x.tipo==='razao'){const k=x.tipo+x.mes;por.set(k,(por.get(k)||0)+1)}}
 for(const [k,n] of por)if(n>1)a.push(`${n} arquivos de ${k.startsWith('razao')?'razão':'balancete'} para ${M.nomeMes(k.replace(/^(razao|balancete)/,''))}: só o último que você gravar vale (os outros ficam no histórico).`);return a}
function filaHtml(){const P=fila.slice().sort((a,b)=>(a.status==='feito')-(b.status==='feito')||ORDEM[a.tipo]-ORDEM[b.tipo]||String(a.mes).localeCompare(String(b.mes)));
 const anexaveis=pendentes().filter(x=>(x.tipo==='dre'||x.tipo==='outros')&&x.status==='pronto'&&!fechada(x.mes));
 const linha=x=>{const fx=fechada(x.mes),lendo=x.status==='lendo'||x.status==='novo';
  const acao=x.status==='feito'?`<span class="badge ok">${esc(x.msg||'Feito')}</span>`:x.status==='erro'?`<span class="badge bad">Erro</span>`:lendo?'<span class="caption">Lendo…</span>':fx?'<span class="badge warn">Competência fechada</span>'
   :x.tipo==='balancete'||x.tipo==='razao'?`<button class="small primary" data-cp-fila="conferir" data-id="${x.id}">Conferir e gravar</button>`:'<span class="caption">Anexar abaixo</span>';
  const achei=x.status==='erro'?esc(x.msg):lendo?'':`${esc(x.motivo||'')}${x.origemMes?` · mês pelo ${esc(x.origemMes)}`:''}${x.dre?`<br>Lucro líquido ${brl(x.dre.valores.lucro_liquido)}${x.dre.acumulado?` (acumulado de ${esc(x.dre.periodo.de.split('-').reverse().join('/'))} a ${esc(x.dre.periodo.ate.split('-').reverse().join('/'))})`:''}${x.dre.valores.receita_bruta!=null?` · receita bruta ${brl(x.dre.valores.receita_bruta)}`:''}`:x.tipo==='dre'?'<br>Não achei o lucro líquido no arquivo: ele fica só anexado.':''}`;
  const trava=x.status==='feito'||lendo?'disabled':'';
  return `<tr><td style="white-space:normal">${esc(x.nome)}</td><td><select data-cp-tipo="${x.id}" aria-label="Tipo de ${esc(x.nome)}" ${trava}>${TIPOS.map(([k,l])=>`<option value="${k}" ${x.tipo===k?'selected':''}>${l}</option>`).join('')}</select></td>
   <td><input type="month" data-cp-mes="${x.id}" value="${esc(x.mes||'')}" aria-label="Competência de ${esc(x.nome)}" ${trava}></td><td class="caption" style="white-space:normal">${achei}</td><td>${acao}</td></tr>`};
 const av=avisosFila();
 return `<p class="caption">Solte ou escolha todos os arquivos do escritório (de um ou de vários meses). Reconheço o tipo e o mês de cada um; confira e troque se precisar. Nada é gravado sem você confirmar: os PDFs são anexados no botão abaixo, e o balancete e o razão abrem a conferência deles, um de cada vez.</p>
 <label class="small upbtn" style="margin:6px 0">${icon('upload')} Escolher mais arquivos<input type="file" multiple data-cp-varios="1" hidden></label>
 ${av.map(t=>`<div class="notice">${esc(t)}</div>`).join('')}
 <div class="tablewrap" style="max-height:56vh"><table><thead><tr><th>Arquivo</th><th>Tipo</th><th>Competência</th><th>O que achei</th><th></th></tr></thead><tbody>${P.map(linha).join('')||'<tr><td colspan="5" class="empty">Nenhum arquivo na fila.</td></tr>'}</tbody></table></div>
 <div class="modalfoot"><button data-action="close">Fechar</button><button class="primary" data-cp-fila="anexar" ${anexaveis.length?'':'disabled'}>Anexar ${anexaveis.length?`os ${anexaveis.length} `:''}PDF${anexaveis.length===1?'':'s'} e anexos</button></div>`}
function paintFila(){const el=document.querySelector('#cpFila');if(!el)return;el.innerHTML=filaHtml();
 document.querySelectorAll('[data-cp-tipo]').forEach(x=>x.onchange=async()=>{const it=fila.find(y=>y.id===x.dataset.cpTipo);if(!it)return;it.tipo=x.value;if(it.tipo==='dre'&&!it.dre){it.status='lendo';paintFila();await lerDreDe(it);it.status='pronto'}paintFila()});
 document.querySelectorAll('[data-cp-mes]').forEach(x=>x.onchange=()=>{const it=fila.find(y=>y.id===x.dataset.cpMes);if(it&&M.ehComp(x.value)){it.mes=x.value;it.origemMes='escolhido por você';paintFila()}});
 const v=document.querySelector('[data-cp-varios="1"]');if(v)v.onchange=e=>abrirFila(e.target.files)}
// Anexa um arquivo à competência (o botão "Anexar arquivo" da aba e a fila). A DRE do escritório é lida e os valores
// ficam com o anexo (accounting_docs.dados), para a conferência do mês comparar com a DRE daqui.
async function anexar(m,tipo,file,dados){if(!file)return false;if(fechada(m)){toast(`A competência ${M.nomeMes(m)} está fechada: reabra (com o motivo) para anexar.`);return false}
 if(tipo==='dre'&&dados===undefined){const it={file,nome:file.name};await lerDreDe(it);dados=it.dre}
 const id=uid(),doc={id,month:m,tipo,nome:file.name,size:file.size,time:new Date().toISOString(),path:null,...(dados?{dados:{valores:dados.valores,periodo:dados.periodo,acumulado:dados.acumulado,coluna:dados.coluna,achadas:dados.achadas}}:{})};
 if(nuvem()){const path=`${Cloud.ws}/${m}/${id}-${file.name.replace(/[^\w.\-]+/g,'_')}`;const {error}=await Cloud.client.storage.from('contabil').upload(path,file,{upsert:false});if(error){toast('Falha ao enviar '+file.name+': '+error.message);return false}doc.path=path}
 db.accDocs=(db.accDocs||[]).concat(doc);audit('Documento contábil anexado',`${m} · ${tipo} · ${file.name}${dados?' · DRE lida: lucro líquido '+brl(dados.valores.lucro_liquido):''}`);return true}
async function anexarFila(){const xs=pendentes().filter(x=>(x.tipo==='dre'||x.tipo==='outros')&&x.status==='pronto'&&!fechada(x.mes));let n=0;
 for(const x of xs){x.status='lendo';paintFila();if(await anexar(x.mes,x.tipo,x.file,x.tipo==='dre'?x.dre:null)){x.status='feito';x.msg=`Anexado em ${M.nomeMes(x.mes)}`;n++}else x.status='pronto';paintFila()}
 render();if(n)toast(`${n} arquivo${n>1?'s':''} anexado${n>1?'s':''}.`)}
function conferirFila(id){const it=fila.find(x=>x.id===id);if(!it||fechada(it.mes))return;closeModal();
 if(it.tipo==='balancete')importar(it.mes,{arquivo:it.file,aoGravar:(m,res)=>{it.status='feito';it.msg=`Versão ${res.versao} gravada`;if(pendentes().length)toast(`Ainda há ${pendentes().length} arquivo(s) na fila: "Continuar os arquivos" na aba Competência.`)}});
 else if(it.tipo==='razao'&&window.Razao){it.status='feito';it.msg='Aberto na conferência do razão';Razao.importar({file:it.file,competencia:it.mes})}}
// a DRE do escritório lida e anexada ao mês (a mais nova), se houver
function dreLida(m){const d=(db.accDocs||[]).filter(x=>x.month===m&&x.tipo==='dre'&&x.dados?.valores?.lucro_liquido!=null).sort((a,b)=>String(b.time).localeCompare(String(a.time)))[0];return d?{...d.dados,nome:d.nome}:null}
const dreDoMes=m=>{const d=dreLida(m);return d&&!d.acumulado?d:null};
function botaoVarios(){const n=pendentes().length;return `<label class="small upbtn">${icon('upload')} Vários arquivos<input type="file" multiple data-cp-varios="1" hidden></label>${n?`<button class="small" data-cp-fila="mostrar">Continuar os arquivos (${n})</button>`:''}`}

// ───────── Pedaços da aba Competência ─────────
// O aviso da competência fechada (com a DRE de agora × a do fechamento) ou o botão de fechar.
function fechamentoHtml(m,sit,dre){const e=estado(m);if(e.carregando)return '';
 if(e.status!=='fechada')return '';
 const ll=e.conferencia?.dre?.ll,mudou=ll!=null&&dre&&!M.igual(ll,dre.v?.['=ll']||0);
 return `<div class="notice">${icon('shield')} <strong>Competência fechada</strong>${e.fechada_em?` em ${esc(dataHora(e.fechada_em))}`:''}${e.fechada_por_email?` por ${esc(e.fechada_por_email)}`:''}. O balancete, o razão e os anexos de ${esc(M.nomeMes(m))} não mudam até reabrir.${e.explicacao?`<br><span class="caption">Explicação: ${esc(e.explicacao)}</span>`:''}${e.lucro_escritorio!=null?`<br><span class="caption">Lucro do escritório informado: ${brl(e.lucro_escritorio)}${ll!=null?` · daqui no fechamento: ${brl(ll)}`:''}</span>`:''}
 ${mudou?`<br><span class="badge warn">A DRE mudou</span> <span class="caption">O lucro líquido de agora (${brl(dre.v['=ll'])}) é diferente do fechamento (${brl(ll)}): mudou a classificação das contas ou um ajuste gerencial.</span>`:''}
 <br><button class="small" data-cp="reabrir" style="margin-top:8px">Reabrir a competência</button></div>`}
function botaoFechar(m,sit){const e=estado(m);if(e.carregando||e.status==='fechada'||!sit.arquivos)return '';return `<button class="small" data-cp="fechar">${icon('shield')} Fechar a competência</button>`}
const ORIGEM={importacao:'importado',migracao:'já estava importado',restauracao:'voltou uma versão'};
function historicoHtml(m){const h=historico(m),fx=fechada(m);if(h.carregando)return `<div class="card"><div class="cardhead"><h2>Histórico de ${esc(M.nomeMes(m))}</h2>${icon('clock')}</div><p class="caption">Carregando…</p></div>`;
 if(!h.versoes.length&&!h.eventos.length)return '';
 const vs=h.versoes.map(v=>`<div class="listline"><span><strong>Versão ${v.versao}</strong> <span class="badge ${v.status==='ativa'?'ok':''}">${v.status==='ativa'?'Em uso':'Anterior'}</span><br><span class="caption">${esc(v.arquivo||'balancete')} · ${Number(v.contas||0).toLocaleString('pt-BR')} contas${v.validacao?.debito!=null?` · débitos ${brl(v.validacao.debito)}`:''} · ${esc(ORIGEM[v.origem]||v.origem)}${v.criado_em&&v.origem!=='migracao'?` · ${esc(dataHora(v.criado_em))}`:''}${v.criado_por_email?` · ${esc(v.criado_por_email)}`:''}${v.validacao?.conferido?' · gravado com diferenças conferidas':''}</span></span>
  <div class="row wrap" style="justify-content:flex-end">${v.arquivo_path&&nuvem()?`<button class="small quiet" data-cp-arquivo="${esc(v.arquivo_path)}">Abrir arquivo</button>`:''}${v.status!=='ativa'&&v.id&&!fx?`<button class="small" data-cp-voltar="${esc(v.id)}" data-versao="${v.versao}">Voltar para esta versão</button>`:''}</div></div>`).join('');
 const ev=h.eventos.slice(0,30).map(e=>`<div class="listline"><span>${esc(e.acao)}${e.detalhe?`<br><span class="caption">${esc(e.detalhe)}</span>`:''}${e.motivo?`<br><span class="caption">${/fechada/.test(e.acao)?'Explicação':'Motivo'}: ${esc(e.motivo)}</span>`:''}</span><span class="caption">${esc(dataHora(e.criado_em))}${e.actor?`<br>${esc(e.actor)}`:''}</span></div>`).join('');
 return `<div class="card" style="margin-bottom:22px"><div class="cardhead"><div><h2>Histórico de ${esc(M.nomeMes(m))}</h2><p class="caption">Cada importação do balancete é uma versão; trocar ou limpar deixa a anterior aqui, e ela pode voltar.</p></div>${icon('clock')}</div>
 ${h.erro?`<p class="caption red">Não foi possível abrir o histórico: ${esc(h.erro)}</p>`:''}${vs?`<h3 style="margin:6px 0">Versões do balancete</h3>${vs}`:''}${ev?`<h3 style="margin:12px 0 6px">O que aconteceu</h3>${ev}`:''}</div>`}

document.addEventListener('change',e=>{const x=e.target;if(x?.dataset?.cpVarios&&!x.closest('#cpFila')){abrirFila(x.files);x.value=''}});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.cpFila){if(d.cpFila==='mostrar')mostrarFila();else if(d.cpFila==='anexar'){b.disabled=true;await anexarFila()}else if(d.cpFila==='conferir')conferirFila(d.id);return}
 if(d.cpVoltar){const v=d.versao;modal('Voltar uma versão do balancete',`<p>Voltar a versão ${esc(v)} do balancete de ${esc(M.nomeMes(month))}? Ela vira uma versão nova e passa a valer; a versão em uso fica no histórico.</p><div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-cp-voltarok="${esc(d.cpVoltar)}">Voltar a versão ${esc(v)}</button></div>`);return}
 if(d.cpVoltarok){b.disabled=true;await restaurar(d.cpVoltarok);return}
 if(d.cpArquivo){if(!nuvem())return;const {data,error}=await Cloud.client.storage.from('contabil').createSignedUrl(d.cpArquivo,300);if(error)return toast(error.message);window.open(data.signedUrl,'_blank','noopener');return}
 switch(d.cp){
  case'gravar':b.disabled=true;await gravar();break;
  case'trocar-mes':if(st?.C?.bloqueio?.mes){const m=st.C.bloqueio.mes;if(fechada(m))return toast(`A competência ${M.nomeMes(m)} está fechada.`);st.comp=m;document.querySelector('.modalhead h2')&&(document.querySelector('.modalhead h2').textContent=`Conferir o balancete · ${M.nomeMes(m)}`);await preparar()}break;
  case'fechar':{const G=window.Gestao;abrirFechar(month,G.situacaoMes(month),G.dreMes(month));break}
  case'fechar-ok':b.disabled=true;await fechar(undefined);b.disabled=false;break;
  case'reabrir':abrirReabrir(month);break;
  case'reabrir-ok':b.disabled=true;await reabrir(undefined);b.disabled=false;break;
 }});

window.Competencia={abrirFila,anexar,dreLida,botaoVarios,importar,limpar,restaurar,estado,fechada,historico,versaoAtiva,fechamentoHtml,botaoFechar,historicoHtml,
 _teste:{fila:()=>fila,filaHtml,reconhecer,anexarFila,conferirFila,abrir,preparar,gravar,fechar,reabrir,abrirFechar,abrirReabrir,estadoJanela:()=>st,corpo:()=>st&&corpo(),cache}};
})();
