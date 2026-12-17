// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Fiscal › DIFAL e GNRE. O DIFAL/FCP de cada nota de venda é lido do XML autorizado no Bling (cron a cada 2 min).
// UF sem inscrição estadual: uma GNRE por nota, antes da mercadoria sair. UF com inscrição: apuração no mês e uma guia
// mensal. As guias saem em lote pelo webservice do Portal GNRE com o certificado A1 (ou em XML para enviar pelo site),
// voltam com linha digitável e PDF, viram título no contas a pagar e são pagas pelo arquivo do banco (SISPAG, forma 91).
// A aba "Lotes importados" (web/gnre-lotes.js) traz as guias geradas fora do Jarvis (TXT do Portal GNRE, DARE-SP, Bling).
(()=>{
Object.assign(paths,{guia:'M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h5 M15 17l1.5 1.5L19 16'});
const UFS=['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];
const dBR=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const SIT={pendente:['Sem guia','warn'],mensal:['Apuração mensal','info'],guia:['Em guia','ok'],paga:['Paga','ok'],sem_difal:['Sem DIFAL',''],cancelada:['Nota cancelada',''],ignorada:['Paga por fora','']};
const GST={rascunho:['Rascunho','info'],enviada:['Enviada · aguardando portal','warn'],emitida:['Emitida','ok'],rejeitada:['Rejeitada','bad'],paga:['Paga','ok'],cancelada:['Cancelada','']};
// Valor que a guia cobra de fato (código de barras de arrecadação: posição 3 = 6 ou 8, valor nas posições 5 a 15) e
// quanto do total ficou de fora — a UF que não aceita o FCP no item do ICMS (AL) emitia a guia só com o ICMS. Mesma
// regra do servidor (_shared/gnre_regras.ts › valorDoCodigo/faltaNaGuia).
function valorDoCodigo(barras,linha){let b=String(barras??'').replace(/\D/g,'');const l=String(linha??'').replace(/\D/g,'');if(b.length!==44&&l.length===48)b=[0,12,24,36].map(i=>l.slice(i,i+11)).join('');
 if(b.length!==44||b[0]!=='8'||!['6','8'].includes(b[2]))return null;return Number(b.slice(4,15))/100}
function faltaNaGuia(g){const v=valorDoCodigo(g.codigo_barras,g.linha_digitavel);if(v==null)return 0;const f=Math.round((Number(g.total)-v)*100)/100;return f>0.009?f:0}
// Guia emitida ou paga sem o FCP, que ainda não tem guia complementar do FCP (receita 100129) valendo.
const semFcp=g=>['emitida','paga'].includes(g.status)&&g.receita!=='100129'&&Number(g.valor_fcp)>0&&faltaNaGuia(g)>0&&!st.guias.some(x=>x.retorno?.complemento_de===g.id&&x.status!=='cancelada');
// Plataforma de cada nota e guia (14/12/2026, pedido do dono): a gravada pelo servidor na leitura do XML (o
// intermediador da NF-e, _shared/difal.ts › plataformaDoIntermediador) ou, nas notas lidas antes disso, a do pedido
// com o mesmo número de NF. Guia de várias notas de plataformas diferentes: "Várias".
const nfNum=v=>String(v??'').replace(/\D/g,'').replace(/^0+/,'');
let mapaNf={n:-1,m:new Map()};
// O pedido guarda em "nf" o número da nota ou, quando o Bling não manda o número na listagem dos pedidos, o id da nota no
// Bling (o mesmo bling_id da nota do DIFAL): os dois servem para achar a plataforma.
function pedidosPorNf(){const L=window.db?.orders||[];if(mapaNf.n!==L.length){const m=new Map();for(const o of L){const k=nfNum(o.nf);if(k&&o.platform&&!m.has(k))m.set(k,o.platform)}mapaNf={n:L.length,m}}return mapaNf.m}
const pedidoDaNota=n=>(n.bling_id!=null&&pedidosPorNf().get(nfNum(n.bling_id)))||pedidosPorNf().get(nfNum(n.numero))||null;
// O nome conhecido do XML vale; o intermediador que o Jarvis ainda não conhece ("Intermediador <CNPJ>" no banco) cede ao
// pedido com o mesmo número de NF (a plataforma como a loja a chama) e, sem pedido, aparece como "Desconhecido" (pedido do
// dono em 14/12/2026: deve ser o TikTok, ainda sem integração).
const intermDesconhecido=p=>/^Intermediador /.test(p||'');
function plataformaNota(n){if(!n)return null;const x=n.plataforma;if(x&&!intermDesconhecido(x))return x;return pedidoDaNota(n)||(x?'Desconhecido':null)}
function plataformaGuia(g){const ps=new Set();for(const c of g.notas||[]){const n=(st.notas||[]).find(x=>x.chave===c);const p=n?plataformaNota(n):pedidosPorNf().get(nfNum(String(c).slice(25,34)));if(p)ps.add(p)}
 return ps.size>1?'Várias':[...ps][0]||null}
// Só o símbolo da plataforma (o nome no título, ao passar o mouse), 14/12/2026, pedido do dono. Os símbolos são desenhos
// simples do Jarvis nas cores de cada marca; plataforma sem símbolo fica com a sigla na cor dela (a mesma do resto do app).
const SIMBOLO={
 ml:['#ffe600','<ellipse cx="11" cy="11" rx="7.5" ry="5.3" fill="none" stroke="#2d3277" stroke-width="1.6"/><path d="M6.5 11.2l2.2-1.6 1.8 1.4 1.6-1.2 1.7 1.3 1.7-1.2" fill="none" stroke="#2d3277" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'],
 shopee:['#ee4d2d','<path d="M6.5 8.5h9l-.8 8.2a1 1 0 0 1-1 .8H8.3a1 1 0 0 1-1-.8z" fill="#fff"/><path d="M8.8 8.5V7.6a2.2 2.2 0 0 1 4.4 0v.9" fill="none" stroke="#fff" stroke-width="1.3"/><path d="M12.4 11.4c-.4-.5-2.4-.7-2.4.4 0 1.2 2.6.6 2.6 1.9 0 1.1-2 1-2.7.4" fill="none" stroke="#ee4d2d" stroke-width="1" stroke-linecap="round"/>'],
 magalu:['#0086ff','<path d="M6 15.5V7.5l5 5 5-5v8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'],
 tiktok:['#111111','<path d="M12.2 5.5v8.3a2.6 2.6 0 1 1-2.6-2.6" fill="none" stroke="#25f4ee" stroke-width="1.8" stroke-linecap="round" transform="translate(-.6 .5)"/><path d="M12.2 5.5v8.3a2.6 2.6 0 1 1-2.6-2.6M12.2 5.5c.4 1.8 1.6 2.9 3.4 3.1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'],
 amazon:['#232f3e','<path d="M5.5 12.5c3.2 2.3 7.8 2.3 11 0" fill="none" stroke="#ff9900" stroke-width="1.8" stroke-linecap="round"/><path d="M14.6 11.3l2 1.1-.6 2.1" fill="none" stroke="#ff9900" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'],
};
function simboloDe(p){const t=String(p||'').toLowerCase();return t.includes('mercado')?'ml':t.includes('shopee')?'shopee':(t.includes('magalu')||t.includes('magazine'))?'magalu':t.includes('tiktok')?'tiktok':t.includes('amazon')?'amazon':null}
function chipPlat(p){if(!p)return '<span class="caption" title="Sem plataforma identificada (venda direta ou nota sem intermediador)">—</span>';
 if(p==='Desconhecido'||intermDesconhecido(p))return '<span class="dfplat" style="--c:#929bb2" title="Desconhecido: venda por uma plataforma ainda não integrada ao Jarvis" aria-label="Desconhecido"><b>?</b></span>';
 const sb=SIMBOLO[simboloDe(p)];if(sb)return `<span class="dfplat" title="${esc(p)}" aria-label="${esc(p)}"><svg viewBox="0 0 22 22" width="22" height="22" role="img"><rect width="22" height="22" rx="6" fill="${sb[0]}"/>${sb[1]}</svg></span>`;
 const k=(typeof platforms!=='undefined'&&platforms[p])||null,cor=k?.color||'#929bb2',sig=k?.short||(p==='Várias'?'+':p.slice(0,2).toUpperCase());
 return `<span class="dfplat" style="--c:${esc(cor)}" title="${esc(p)}" aria-label="${esc(p)}"><b>${esc(sig)}</b></span>`}
const st={plat:'',gf:{},gfAberto:null,gfBusca:'',gfTmp:new Set(),gVis:[],aba:'notas',dia:'',ate:'',mesCarregado:null,ufs:new Set(),ufAberto:false,sit:'pendente',notas:null,guias:null,diag:null,carregando:false,sel:new Set(),gsel:new Set(),pagData:''};
// Data de pagamento das guias (a do vencimento ou uma fixa): da empresa (Configurações › Parâmetros). Até 19/11/2026 ficava
// só neste navegador (eb_gnre_pag); o valor antigo vai sozinho para a empresa na primeira leitura (web/parametros-base.js).
Object.defineProperty(st,'pag',{get:()=>window.Parametros.get('fiscal.gnre_pagamento'),set:v=>{window.Parametros.set('fiscal.gnre_pagamento',v==='fixa'?'fixa':'auto')},enumerable:true});
window.Reiniciar?.registrar(st,['aba','dia','ufs','ufAberto','sit','plat','sel','gsel','gf','gfAberto','gfBusca']); // estado de tela: volta ao original ao clicar no menu
// Data de pagamento do lote (mesma regra do servidor, _shared/gnre_regras.ts): automática = dia útil seguinte à emissão
// da nota (sexta, sábado e domingo → segunda; feriados nacionais pulados); ou uma data fixa para todas. Nunca antes de hoje.
const somaDias=(iso,n)=>{const d=new Date(iso.slice(0,10)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
function pascoa(ano){const a=ano%19,b=Math.floor(ano/100),c=ano%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1;return `${ano}-${String(mes).padStart(2,'0')}-${String(dia).padStart(2,'0')}`}
const feriado=iso=>{const p=pascoa(Number(iso.slice(0,4)));return ['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].includes(iso.slice(5,10))||[-48,-47,-2,60].some(n=>somaDias(p,n)===iso.slice(0,10))};
const diaUtil=iso=>{const w=new Date(iso.slice(0,10)+'T12:00:00Z').getUTCDay();return w!==0&&w!==6&&!feriado(iso)};
function diaUtilSeguinte(iso){let d=somaDias(iso,1);while(!diaUtil(d))d=somaDias(d,1);return d}
function dataPagamento(g,h,opc={}){const alvo=opc.modo==='fixa'&&/^\d{4}-\d{2}-\d{2}$/.test(String(opc.data||''))?String(opc.data):g.tipo==='nota'&&g.emissao?diaUtilSeguinte(g.emissao):g.vencimento;return alvo<h?h:alvo}
// Vencimento da guia (igual ao servidor, gnre_regras.ts › vencimentoGuia): por nota = a data de pagamento, menos em AL,
// que leva o vencimento original (o dia da emissão) e o portal calcula os juros e a multa (pedido do dono, 01/12/2026).
const UFS_VENC_ORIGINAL=['AL'];
// UFs só Pix, sem código de barras (igual ao servidor, gnre_regras.ts › UFS_SO_PIX; 15/12/2026, pedido do dono: AC):
// a guia sai em lote próprio, o PDF traz o QR do Pix e ela não vai ao banco.
const UFS_SO_PIX=['AC'],soPix=uf=>UFS_SO_PIX.includes(uf);
function vencimentoGuia(g,pag){if(g.tipo!=='nota')return g.vencimento;return UFS_VENC_ORIGINAL.includes(g.uf)&&g.emissao?String(g.emissao).slice(0,10):pag}
// Guia única de várias notas: a data automática segue a nota mais recente (igual ao servidor).
const emissaoDe=g=>g.tipo==='nota'?(st.notas||[]).filter(n=>(g.notas||[]).includes(n.chave)).map(n=>n.emissao).sort().pop()||null:null;
const prontasSel=()=>(st.guias||[]).filter(g=>st.gsel.has(g.id)&&['rascunho','rejeitada'].includes(g.status)).map(g=>g.id);
const opcPag=()=>({modo:st.pag,data:st.pag==='fixa'?st.pagData:null});
const fcfg=()=>window.Parametros?.cfg?.()||db.gerencial?.fiscal||{};
const duf=()=>fcfg().difal_uf||{};
const salvarFiscal=n=>{db.gerencial={...(db.gerencial||{}),fiscal:{...(db.gerencial?.fiscal||{}),...n}};save()};
const pode=()=>(window.Acesso?window.Acesso.permite(['owner','member','financeiro'],['financeiro:w']):['owner','member','financeiro'].includes(window.Cloud?.role||'owner'));
// O Portal GNRE recebe no máximo 50 guias por lote (no arquivo pelo site e no webservice): a tela manda de 50 em 50.
const GNRE_MAX_LOTE=50,GNRE_MAX_XML=250; // o XML: até 250 guias por chamada, devolvidas em arquivos de 50
const emBlocos=(xs,n)=>{const o=[];for(let i=0;i<xs.length;i+=n)o.push(xs.slice(i,i+n));return o};
async function gnre(action,body={}){const r=await Cloud.client.functions.invoke('gnre',{body:{workspace_id:Cloud.ws,action,...body}});if(r.error){let msg=r.error.message;try{msg=(await r.error.context.json()).error||msg}catch{}throw Error(msg)}return r.data}
// Depois do envio: consulta o portal em intervalos crescentes (10 s até 5 min) enquanto os lotes enviados estiverem
// "em processamento". Lote que o portal devolve com "erro no processamento, envie novamente" (404, sem nenhuma guia
// gerada) é reenviado UMA vez, sozinho, em lotes de 1 guia (continuação do envio que a pessoa confirmou).
// Depois disso, o agendador continua consultando; guia emitida nunca é reenviada.
let acompanhando=null;
// PDF das guias: o gravado pelo servidor na consulta ou, sem ele, pedido de novo ao portal (o servidor guarda).
async function pdfDoLote(recibo){const {data,error}=await Cloud.client.from('gnre_guias').select('pdf_base64').eq('workspace_id',Cloud.ws).eq('recibo',recibo).not('pdf_base64','is',null).limit(1);if(error)throw error;
 let p=data?.[0]?.pdf_base64;if(!p){try{p=(await gnre('pdf',{recibo}))?.pdf}catch{p=null}}return p||null}
// Guias com o PDF já baixado (neste navegador, por empresa): para saber, numa leva grande, quais faltam.
const pdfChave=()=>'eb_gnre_pdf_'+(window.Cloud?.ws||'local');
function pdfMarcas(){if(st.pdfWs!==pdfChave()){st.pdfWs=pdfChave();try{st.pdfOk=new Set(JSON.parse(localStorage.getItem(st.pdfWs)||'[]'))}catch{st.pdfOk=new Set()}}return st.pdfOk}
function marcarPdf(recibo){const m=pdfMarcas();(st.guias||[]).filter(g=>g.recibo===recibo).forEach(g=>m.add(g.id));try{localStorage.setItem(st.pdfWs,JSON.stringify([...m].slice(-5000)))}catch{}}
// Nome do arquivo: a guia sozinha no lote leva UF e NF; lote com várias, o número do lote.
function nomePdf(recibo){const gs=(st.guias||[]).filter(g=>g.recibo===recibo&&['emitida','paga'].includes(g.status));const g=gs[0];
 if(gs.length===1&&g)return `gnre-${g.uf}-${g.tipo==='mensal'?String(g.referencia||'').replace(/[^\w-]/g,''):'NF'+String(g.referencia||'').slice(25,34).replace(/^0+/,'')}-${recibo}.pdf`;return `gnre-lote-${recibo}.pdf`}
const salvarPdf=(recibo,p)=>{download(nomePdf(recibo),Uint8Array.from(atob(p),c=>c.charCodeAt(0)),'application/pdf');marcarPdf(recibo)};
// Depois do envio, cada lote emitido baixa o PDF sozinho, uma vez (o portal devolve um PDF por lote, com as guias dele).
const pdfsBaixados=new Set();
async function baixarPdfsDe(ids){if(!ids.length||!window.Cloud?.client)return;const {data,error}=await Cloud.client.from('gnre_guias').select('recibo').eq('workspace_id',Cloud.ws).in('id',ids).in('status',['emitida','paga']);if(error)return;
 const recibos=[...new Set((data||[]).map(g=>g.recibo).filter(r=>r&&!pdfsBaixados.has(r)))],falta=[];let n=0;
 for(const r of recibos){pdfsBaixados.add(r);const p=await pdfDoLote(r).catch(()=>null);if(p){const i=n++;setTimeout(()=>salvarPdf(r,p),i*600)}else falta.push(r)}
 if(n)toast(`PDF da guia baixado (${n} lote${n>1?'s':''}). Também fica no botão PDF de cada guia.`);
 if(falta.length)toast(`O portal ainda não devolveu o PDF do lote ${falta.join(', ')}: a guia vale pela linha digitável; tente o botão PDF da guia daqui a pouco.`)}
function acompanhar(recibos,ids=[],pag){const alvo=new Set(recibos),meus=new Set(ids),reenviadas=new Set(),esperas=[10,20,40,80,160,300];let i=0;clearTimeout(acompanhando);
 const passo=async()=>{try{const r=await gnre('consultar');const em=r.resultado.filter(x=>x.status==='emitida'&&!x.teste).length;
  const temp=r.resultado.filter(x=>x.status==='rejeitada'&&meus.has(x.id)&&!reenviadas.has(x.id)&&(x.motivos||[]).length&&(x.motivos||[]).every(m=>/^(404|999)$/.test(String(m.codigo||''))||TEMPORARIA.test(m.descricao||''))).map(x=>x.id);
  const rj=r.resultado.filter(x=>x.status==='rejeitada'&&!temp.includes(x.id)).length;
  if(em||rj)toast([em?`${em} guia(s) emitida(s) e lançada(s) no contas a pagar`:'',rj?`${rj} rejeitada(s): veja o motivo na lista`:''].filter(Boolean).join(' · ')+'.');
  if(temp.length){temp.forEach(id=>reenviadas.add(id));try{const e=await gnre('enviar',{ids:temp,por_lote:1,reenvio:true,pagamento:pag});(e.recibos||[]).forEach(x=>alvo.add(x));i=0;toast(`O portal pediu para reenviar ${temp.length} guia(s): reenviadas automaticamente, uma por lote.`)}catch(e){toast('Reenvio automático não saiu: '+e.message+'. Selecione as guias com falha temporária e reenvie.')}}
  const minhas=r.resultado.filter(x=>x.status==='emitida'&&meus.has(x.id)).map(x=>x.id);if(minhas.length)await baixarPdfsDe(minhas);
  if(em)await window.Cloud?.reload?.();recarregar();
  if(!temp.length&&!(r.lotes||[]).some(l=>alvo.has(l.recibo)&&(!l.lote?.[0]||['400','401'].includes(String(l.lote[0])))))return}catch{}
  if(i<esperas.length)acompanhando=setTimeout(passo,esperas[i++]*1000);else toast('O Portal GNRE ainda está processando parte das guias. O Jarvis segue consultando sozinho: não reenvie.')};
 acompanhando=setTimeout(passo,esperas[i++]*1000)}
// Envio em blocos de GNRE_POR_CHAMADA (a mesma conta do servidor, _shared/gnre_lote.ts › GUIAS_POR_CHAMADA), com o
// progresso em st.envio (a faixa no alto da aba Guias). Devolve o que saiu e o que ficou (restantes).
const GNRE_POR_CHAMADA=9;
async function enviarEmBlocos(ids,pagamento,chamar=gnre){const fila=[...ids],rs=[],total=ids.length;let enviadas=0,falha=null,tentativasSemAndar=0;
 st.envio={feitas:0,total};if(page==='difal')render();
 try{while(fila.length){const bloco=fila.splice(0,GNRE_POR_CHAMADA);let r;
   try{r=await chamar('enviar',{ids:bloco,pagamento})}catch(e){falha=e.message||String(e);fila.unshift(...bloco);break}
   rs.push(r);const foram=(r.lotes||[]).flatMap(l=>l.ids||[]).length||r.guias||0;enviadas+=foram;
   const volta=(r.ids_pendentes||[]).filter(id=>bloco.includes(id));
   if(r.falha){falha=r.falha;fila.unshift(...bloco.filter(id=>!(r.lotes||[]).some(l=>(l.ids||[]).includes(id))));break}
   if(volta.length){if(!foram&&++tentativasSemAndar>2){fila.unshift(...volta);falha='o portal não respondeu a tempo';break}fila.unshift(...volta)}else tentativasSemAndar=0;
   st.envio={feitas:Math.min(total,enviadas),total};if(page==='difal')render()}}
 finally{st.envio=null}
 if(!rs.length&&falha)throw Error(falha);
 return {rs,enviadas,falha,restantes:fila,recibos:rs.flatMap(r=>r.recibos||(r.recibo?[r.recibo]:[]))}}
async function integ(action,body={}){const r=await Cloud.client.functions.invoke('integrations',{body:{workspace_id:Cloud.ws,action,...body}});if(r.error){let msg=r.error.message;try{msg=(await r.error.context.json()).error||msg}catch{}throw Error(msg)}return r.data}

// Período de emissão: st.dia (início) até st.ate (fim; vazio = um dia só). Pode atravessar meses: a carga junta o
// mês escolhido no topo com o período.
const fimP=()=>st.ate||st.dia;
function carga(){const [a,m]=month.split('-').map(Number),i0=`${month}-01`,f0=`${month}-${String(new Date(a,m,0).getDate()).padStart(2,'0')}`; // último dia real do mês
 return [st.dia&&st.dia<i0?st.dia:i0,st.dia&&fimP()>f0?fimP():f0]}
const cargaChave=()=>carga().join('|');
async function carregar(){if(st.carregando||!window.Cloud?.client)return;st.carregando=true;
 try{st.mesCarregado=cargaChave();const [ini,fim]=carga();
  const [n,g]=await Promise.all([Cloud.client.from('difal_notas').select('*').eq('workspace_id',Cloud.ws).gte('emissao',ini).lte('emissao',fim+'T23:59:59').order('emissao',{ascending:false}).limit(5000),
   Cloud.client.from('gnre_guias').select('id,uf,tipo,referencia,receita,notas,valor_icms,valor_fcp,total,vencimento,status,ambiente,recibo,linha_digitavel,codigo_barras,nosso_numero,motivos,payable_id,created_at,updated_at,retorno').eq('workspace_id',Cloud.ws).order('created_at',{ascending:false}).limit(500)]);
  if(n.error)throw n.error;if(g.error)throw g.error;st.notas=n.data||[];st.guias=g.data||[];await Promise.all([carregarNoLote(),carregarCanceladas()])}
 catch(e){st.notas=st.notas||[];st.guias=st.guias||[];toast('DIFAL: '+e.message)}finally{st.carregando=false}
 if(!st.diag)gnre('diagnostico').then(d=>{st.diag=d;if(page==='difal')render()}).catch(()=>{st.diag={erro:true}});
 if(page==='difal')render()}

// Guias do Jarvis já num lote ativo de Lotes importados (gnre_lote_do_jarvis, 20261231390000): id → número do lote.
async function carregarNoLote(){const m=new Map();try{const [lg,ls]=await Promise.all([Cloud.client.from('gnre_lote_guias').select('guia_jarvis,lote_id').eq('workspace_id',Cloud.ws).not('guia_jarvis','is',null).limit(5000),
  Cloud.client.from('gnre_lotes').select('id,numero_lote,cancelado').eq('workspace_id',Cloud.ws).eq('origem','jarvis').limit(5000)]);
 if(!lg.error&&!ls.error){const at=new Map((ls.data||[]).filter(l=>!l.cancelado).map(l=>[l.id,l.numero_lote]));for(const x of lg.data||[])if(at.has(x.lote_id))m.set(x.guia_jarvis,at.get(x.lote_id))}}catch{}
 st.noLote=m}
// Notas canceladas no Bling depois de entrar numa guia (16/12/2026, pedido do dono: uma guia de nota cancelada foi para o
// lote do banco). O servidor relê as canceladas (gnre_cancelamento.ts) e marca a nota, guardando a guia_id; a guia
// emitida dela não vai ao banco (aqui e em 20261231438000_gnre_nota_cancelada.sql) e mostra "Nota cancelada · não pague".
async function carregarCanceladas(){const c=new Set();try{const r=await Cloud.client.from('difal_notas').select('chave').eq('workspace_id',Cloud.ws).eq('situacao','cancelada').not('guia_id','is',null).limit(5000);
 if(!r.error)for(const x of r.data||[])c.add(x.chave)}catch{}
 for(const x of st.notas||[])if(x.situacao==='cancelada')c.add(x.chave);st.notaCanc=c}
const notaCancelada=g=>(g.notas||[]).some(c=>st.notaCanc?.has(c));
// Emitida em produção, com a linha completa e o título em aberto, fora de lote e sem nota cancelada: pode ir para a
// remessa do Itaú.
function vaiAoBanco(g){if(g.status!=='emitida'||g.ambiente!=='producao'||!g.payable_id||st.noLote?.has(g.id)||notaCancelada(g))return false;if(String(g.linha_digitavel||'').replace(/\D/g,'').length!==48)return false;
 const p=(db.payables||[]).find(x=>x.id===g.payable_id);return !p||['aberto','parcial'].includes(p.status)}
// Filtro do banco (15/12/2026, pedido do dono: "das 64 guias, 59 logo foram processadas e gerei o lote para o Itaú, mas
// depois as outras também processaram… um filtro com as que já têm lote gerado e as que ainda não"): 'lote' = já num lote
// de Lotes importados; 'falta' = emitidas que ainda podem ir ao banco (vaiAoBanco). Vazio = todas.
const noLoteBanco=g=>!!st.noLote?.has(g.id),passaBanco=g=>!st.gbanco||(st.gbanco==='lote'?noLoteBanco(g):vaiAoBanco(g));
// Compara só o dia da emissão (a coluna é date; se um dia vier com hora, as notas do último dia não ficam de fora).
const diaEmissao=x=>String(x.emissao||'').slice(0,10);
const noDia=x=>!st.dia||(diaEmissao(x)>=st.dia&&diaEmissao(x)<=fimP());
const dBRc=d=>new Date(d+'T12:00').toLocaleDateString('pt-BR');
// Nota que conta no total do período: nota cancelada ou sem DIFAL não gera guia.
const contaNota=x=>x.v_difal+x.v_fcp>0&&!['cancelada','sem_difal'].includes(x.situacao);
// Guia no período "Emitidas de/até": pela emissão das notas dela (nota emitida ontem, guia paga hoje), não pelo dia em que
// a guia foi criada. Apuração mensal não é de um dia: sai quando há período escolhido.
function guiaNoPeriodo(g,porChave){if(!st.dia)return true;if(g.tipo!=='nota')return false;return (g.notas||[]).some(c=>{const n=porChave.get(c);return n&&noDia(n)})}
// Os cards do Andamento usam o mesmo período da aba Guias (16/12/2026, pedido do dono: "filtre todos os cards pelo
// período"): com "Emitidas de/até", só as guias das notas emitidas nele; no "Mês todo", todas, como a aba Guias.
const guiaDoPeriodo=guiaNoPeriodo;
// Guias do ambiente em uso (em produção, as de teste ficam de fora). O rascunho ainda não foi a ambiente nenhum: vai ao que
// estiver configurado no envio. Antes ele era filtrado pelo ambiente gravado na criação e, em produção, "Prontas para
// enviar" ficava em 0 com rascunhos à espera (16/12/2026).
const doAmbiente=g=>{const amb=st.diag?.ambiente;return !amb||g.status==='rascunho'||g.ambiente===amb};
const textoPeriodo=()=>fimP()!==st.dia?`de ${dBRc(st.dia)} a ${dBRc(fimP())}`:`em ${dBRc(st.dia)}`;
// Fechamento do período: o total das notas emitidas = em guia + sem guia + apuração mensal + paga por fora; e o total das
// guias dessas notas (sem as canceladas e as de teste), para conferir com o "em guia".
function fechamentoView(G){if(!st.dia)return '';const N=st.notas.filter(x=>noDia(x)&&contaNota(x)),v=x=>Number(x.v_difal)+Number(x.v_fcp),soma=l=>l.reduce((s,x)=>s+v(x),0),por=k=>N.filter(x=>x.situacao===k);
 const emGuia=soma(por('guia'))+soma(por('paga')),GA=G.filter(g=>g.status!=='cancelada'&&!(st.diag?.ambiente==='producao'&&g.ambiente==='homologacao')),tg=GA.reduce((s,g)=>s+Number(g.total),0),dif=Math.round((tg-emGuia)*100)/100;
 return `<div class="notice df-fecha" style="padding:8px 12px;margin-bottom:10px"><strong>Notas emitidas ${textoPeriodo()}: ${N.length} · ${money(soma(N))}</strong> = em guia ${money(emGuia)} + sem guia ${money(soma(por('pendente')))} + apuração mensal ${money(soma(por('mensal')))} + paga por fora ${money(soma(por('ignorada')))}<br>Guias dessas notas (sem canceladas): ${GA.length} · <strong>${money(tg)}</strong>${Math.abs(dif)<0.01?' · <span class="badge ok">fecha com as notas em guia</span>':` · <span class="badge warn">diferença de ${money(dif)}</span> <span class="caption">(guia sem o FCP, guia única com nota de outro dia ou FCP complementar)</span>`}</div>`}
// ─────────── Andamento da GNRE (14/12/2026, pedido do dono: "num canto, com imagem, quantas guias existem e quantas
// já foram geradas", para o usuário não se perder e ter o mínimo de trabalho) ───────────
// As etapas, da nota ao pagamento, cada uma com a quantidade e o clique que leva à tela que resolve; o anel é o quanto do
// período já está resolvido (nota com guia emitida ou paga, na apuração mensal ou paga por fora); e o "Próximo passo".
function andamentoDados(){const N=st.notas.filter(x=>contaNota(x)&&noDia(x)),pagos=new Map((db.payables||[]).map(p=>[p.id,p])),porChave=new Map((st.notas||[]).map(n=>[n.chave,n]));
 const ok=new Set(st.guias.filter(g=>['emitida','paga'].includes(g.status)).flatMap(g=>g.notas||[]));
 // As notas do período se dividem em duas (15/12/2026, pedido da Compra Store): GNRE avulsa (por nota, paga no dia útil
 // seguinte) e apuração mensal (UF com inscrição: uma guia por UF no mês seguinte). O anel mede só as avulsas.
 const vN=l=>l.reduce((s,x)=>s+Number(x.v_difal)+Number(x.v_fcp),0),M=N.filter(x=>x.situacao==='mensal'),A=N.filter(x=>x.situacao!=='mensal');
 const feitas=A.filter(x=>x.situacao==='ignorada'||(x.situacao==='guia'&&ok.has(x.chave))).length;
 // Todos os cards contam só as guias do período (as notas emitidas nele); o que está parado em outros dias aparece à parte
 // ("+N de outros dias") para não sumir de vista.
 const Gt=st.guias.filter(doAmbiente),noPer=g=>guiaDoPeriodo(g,porChave),G=Gt.filter(noPer),fora=Gt.filter(g=>!noPer(g)),paga=g=>g.status==='paga'||pagos.get(g.payable_id)?.status==='pago';
 const emit=G.filter(g=>g.status==='emitida'&&!paga(g)),npT=naoProcessadas(),np=npT.filter(noPer),voce=l=>l.filter(g=>!['reenviar','esperar'].includes(situacaoReenvio(g).acao)).length;
 const foraDe=k=>fora.filter(g=>g.status===k).length;
 return {total:N.length,feitas,avulsas:A.length,avulsasValor:vN(A),mensal:M.length,mensalValor:vN(M),mensalUfs:new Set(M.map(x=>x.uf)).size,pct:A.length?Math.round(feitas/A.length*100):100,
  sem:N.filter(x=>x.situacao==='pendente').length,rasc:G.filter(g=>g.status==='rascunho').length,portal:G.filter(g=>g.status==='enviada').length,
  np:np.length,npVoce:voce(np),emit:emit.length,banco:emit.filter(vaiAoBanco).length,pagas:(st.dia?G:Gt.filter(g=>{const d=String(g.created_at).slice(0,10),[ini,fim]=carga();return d>=ini&&d<=fim})).filter(paga).length,
  fora:{rasc:foraDe('rascunho'),portal:foraDe('enviada'),np:npT.length-np.length,npVoce:voce(npT)-voce(np),emit:fora.filter(g=>g.status==='emitida'&&!paga(g)).length},auto:agendaGnre(fcfg())}}
function proximoPasso(a){if(!pode())return null;
 if(a.npVoce)return {t:`${a.npVoce} guia(s) recusada(s) pelo portal precisam de você.`,b:'Ver os não processados',p:'naoproc',tom:'bad'};
 if(a.rasc)return {t:`${a.rasc} guia(s) pronta(s) para enviar ao Portal GNRE.`,b:'Enviar as guias',p:'rasc',tom:'warn'};
 if(a.sem)return {t:`${a.sem} nota(s) sem guia.`,b:'Preparar as guias',p:'sem',tom:'warn'};
 if(a.banco)return {t:`${a.banco} guia(s) emitida(s) ainda fora do banco.`,b:'Levar para o Itaú',p:'banco',tom:'info'};
 if(a.portal)return {t:`${a.portal} guia(s) no portal: o Jarvis acompanha e avisa quando saírem.`,b:null,tom:'info'};
 const outros=a.fora.npVoce+a.fora.rasc;if(outros)return {t:`Neste período, tudo em dia. Há ${outros} guia(s) de outros dias esperando por você${a.fora.npVoce?` (${a.fora.npVoce} recusada(s) pelo portal)`:''}.`,b:st.dia?'Ver o mês todo':null,p:'mes',tom:'warn'};
 return {t:'Tudo em dia: nenhuma guia esperando por você.',b:null,tom:'ok'}}
// O modo da GNRE automática no Andamento (16/12/2026, pedido do dono): explica por que "Notas sem guia" e "Prontas para
// enviar" ficam em 0 quando o Jarvis prepara e envia sozinho.
function autoLinha(a){const g=a.auto,prox=proximoHorario(g,agoraBR()),pr=prox?`${DIAS_LONGO[new Date(prox.slice(0,10)+'T12:00:00Z').getUTCDay()]}, ${prox.slice(8,10)}/${prox.slice(5,7)} às ${prox.slice(11)}`:'';
 const txt=!g.ligada?'<strong>GNRE automática desligada:</strong> as guias são preparadas e enviadas por você, nas abas Notas e Guias.'
  :g.modo==='enviar'?`<strong>GNRE automática: prepara e envia ao portal sozinha</strong> (${esc(resumoAgenda(g))}). Por isso as notas passam direto por “Notas sem guia” e “Prontas para enviar” e aparecem em “No portal” e depois em “Emitidas a pagar”.`
  :`<strong>GNRE automática: só prepara os rascunhos</strong> (${esc(resumoAgenda(g))}). As guias param em “Prontas para enviar” até você conferir e enviar.`;
 return `<div class="dfand-auto ${g.ligada?'on':''}"><span class="dfand-ic">${icon(g.ligada?'clock':'alert')}</span><span>${txt}${g.ligada&&pr?` Próxima vez: ${esc(pr)}.`:''}</span><button class="small quiet" data-df-aba="config">Mudar</button></div>`}
function andamento(){const a=andamentoDados(),R=26,C=2*Math.PI*R,prox=proximoPasso(a),envia=a.auto.ligada&&a.auto.modo==='enviar',f=a.fora;
 const mais=(sub,n)=>[sub,n?`+${n} de outros dias`:''].filter(Boolean).join(' · ');
 const passo=(k,n,rot,sub,tom,ic)=>`<button class="dfand-passo ${n?tom:'zero'}" data-df-passo="${k}" title="${esc(rot)}: abrir"><span class="dfand-ic">${icon(ic)}</span><span class="dfand-n">${n}</span><span class="dfand-rot">${rot}</span>${sub?`<span class="dfand-sub">${sub}</span>`:''}</button>`;
 return `<section class="card dfand" aria-label="Andamento da GNRE"><div class="dfand-anel" title="GNRE avulsa: ${a.feitas} de ${a.avulsas} nota(s) com guia emitida (ou paga por fora)"><svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true"><circle cx="32" cy="32" r="${R}" fill="none" style="stroke:var(--line)" stroke-width="7"/><circle cx="32" cy="32" r="${R}" fill="none" style="stroke:${a.pct===100?'#22c55e':'var(--btn,#7550d4)'}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(C*a.pct/100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/></svg><b>${a.pct}%</b><span class="caption">${a.feitas} de ${a.avulsas} avulsas</span></div>
 <div class="dfand-trilha">${passo('sem',a.sem,'Notas sem guia',a.auto.ligada?'o Jarvis prepara':'preparar','warn','file')}${passo('rasc',a.rasc,'Prontas para enviar',mais(envia?'o Jarvis envia':'enviar ao portal',f.rasc),'warn','send')}${passo('portal',a.portal,'No portal',mais('aguardando',f.portal),'info','clock')}${passo('naoproc',a.np,'Não processadas',mais(a.np?(a.npVoce?`${a.npVoce} com você`:'o Jarvis reenvia'):'',f.np),a.npVoce?'bad':'info','alert')}${passo('emit',a.emit,'Emitidas a pagar',mais(a.banco?`${a.banco} fora do banco`:'',f.emit),a.banco?'warn':'ok','receipt')}${passo('pagas',a.pagas,'Pagas','do período','ok','check')}</div>
 ${autoLinha(a)}
 ${a.total?`<div class="dfand-div" style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px 22px;align-items:center;font-size:13px"><span><strong>${a.total}</strong> nota(s) ${st.dia?textoPeriodo():'no mês'} =</span><span title="Uma GNRE por nota, paga no dia útil seguinte à emissão"><strong>${a.avulsas}</strong> com GNRE avulsa (por nota) · ${money(a.avulsasValor)} · ${a.feitas} com guia emitida</span><span title="UFs com inscrição estadual: uma guia por UF com as notas do mês, no mês seguinte">+ <strong>${a.mensal}</strong> na apuração mensal · ${money(a.mensalValor)} · ${a.mensalUfs} UF(s) com inscrição</span>${a.mensal?'<button class="small quiet" data-df-aba="mensal">Ver a apuração mensal</button>':''}</div>`:''}
 ${prox?`<div class="dfand-prox ${prox.tom}"><strong>Próximo passo:</strong> ${prox.t}${prox.b?` <button class="small primary" data-df-passo="${prox.p}">${prox.b}</button>`:''}</div>`:''}</section>`}
function kpis(){const N=st.notas.filter(x=>contaNota(x)&&noDia(x)),soma=l=>l.reduce((s,x)=>s+Number(x.v_difal)+Number(x.v_fcp),0),pend=N.filter(x=>x.situacao==='pendente'),men=N.filter(x=>x.situacao==='mensal'),avu=N.filter(x=>x.situacao!=='mensal');
 return `<div class="grid kpis4"><div class="card kpi"><span class="kpil">DIFAL + FCP ${st.dia?textoPeriodo():"no mês"}</span><span class="kpiv">${money(soma(N))}</span><span class="kpis">${N.length} nota(s) · ${avu.length} avulsa(s) + ${men.length} na apuração mensal</span></div><div class="card kpi"><span class="kpil">GNRE avulsa (por nota)</span><span class="kpiv">${money(soma(avu))}</span><span class="kpis ${pend.length?'gold':''}">${avu.length} nota(s) · ${pend.length?`${pend.length} sem guia (${money(soma(pend))})`:'nenhuma sem guia'}</span></div><div class="card kpi"><span class="kpil">Apuração mensal</span><span class="kpiv">${money(soma(men))}</span><span class="kpis">${men.length} nota(s) · ${new Set(men.map(x=>x.uf)).size} UF(s) com inscrição</span></div><div class="card kpi"><span class="kpil">Guias abertas</span><span class="kpiv">${money(st.guias.filter(g=>['rascunho','enviada','emitida'].includes(g.status)).reduce((s,g)=>s+Number(g.total),0))}</span><span class="kpis">${st.guias.filter(g=>g.status==='emitida').length} emitida(s) a pagar</span></div></div>`}
// Estados: um ou mais (caixas de seleção); nenhum marcado = todos. Mostra quantas notas há em cada UF na visão atual.
function ufSeletor(){const cont={};for(const x of st.notas)if(noDia(x)&&(st.sit==='todas'||x.situacao===st.sit))cont[x.uf]=(cont[x.uf]||0)+1;
 const rot=!st.ufs.size?'Todas as UFs':st.ufs.size<=4?[...st.ufs].sort().join(', '):`${st.ufs.size} UFs`;
 return `<details class="ufsel" ${st.ufAberto?'open':''}><summary>${esc(rot)}</summary><div class="ufsel-painel"><label class="ufsel-todas"><input type="checkbox" class="check" data-df-uftodas ${st.ufs.size?'':'checked'}> Todas as UFs</label><div class="ufsel-grade">${UFS.map(u=>`<label class="${cont[u]?'':'muted'}"><input type="checkbox" class="check" data-df-ufchk="${u}" ${st.ufs.has(u)?'checked':''}> ${u}${cont[u]?` <small>${cont[u]}</small>`:''}</label>`).join('')}</div></div></details>`}
function notasView(){const platsDisp=[...new Set(st.notas.filter(noDia).map(plataformaNota).map(p=>p||'Sem plataforma'))].sort(),q=st.notas.filter(x=>noDia(x)&&(!st.ufs.size||st.ufs.has(x.uf))&&(st.sit==='todas'||x.situacao===st.sit)&&(!st.plat||(plataformaNota(x)||'Sem plataforma')===st.plat)),porUf={};
 for(const x of st.notas){if(!(x.v_difal+x.v_fcp>0)||!noDia(x))continue;const u=porUf[x.uf]||(porUf[x.uf]={n:0,d:0,f:0,p:0});u.n++;u.d+=Number(x.v_difal);u.f+=Number(x.v_fcp);if(x.situacao==='pendente')u.p+=Number(x.v_difal)+Number(x.v_fcp)}
 const sel=q.filter(x=>st.sel.has(x.chave)&&x.situacao==='pendente'),tot=sel.reduce((s,x)=>s+Number(x.v_difal)+Number(x.v_fcp),0);
 return `<div class="grid two" style="align-items:start"><section class="tablebox"><div class="tabletop"><h2>Por UF</h2><span class="caption">${Object.keys(duf()).filter(u=>duf()[u]?.ie).length?'com inscrição = apuração mensal':'sem inscrição cadastrada: tudo por nota'}</span></div><div class="tablewrap" style="max-height:420px"><table><thead><tr><th>UF</th><th>Regime</th><th class="num">Notas</th><th class="num">DIFAL</th><th class="num">FCP</th><th class="num">Sem guia</th></tr></thead><tbody>
 ${Object.entries(porUf).sort((a,b)=>(b[1].d+b[1].f)-(a[1].d+a[1].f)).map(([u,x])=>`<tr class="clickrow" data-df-uf="${u}"><td><strong>${u}</strong></td><td>${duf()[u]?.ie?'<span class="badge info">mensal · IE</span>':'por nota'}</td><td class="num">${x.n}</td><td class="num">${money(x.d)}</td><td class="num">${money(x.f)}</td><td class="num ${x.p?'gold':''}">${x.p?money(x.p):'—'}</td></tr>`).join('')||'<tr><td colspan="6" class="empty">Nenhuma nota com DIFAL lida neste mês ainda. O Jarvis lê as notas do Bling a cada 2 minutos.</td></tr>'}</tbody></table></div></section>
 <section class="tablebox"><div class="tabletop"><h2>Notas</h2><div class="row">${ufSeletor()}<select data-df="plat" aria-label="Plataforma"><option value="">Todas as plataformas</option>${platsDisp.map(p=>`<option value="${esc(p)}" ${st.plat===p?'selected':''}>${esc(p)}</option>`).join('')}</select><select data-df="sit">${[['pendente','Sem guia'],['guia','Em guia'],['mensal','Apuração mensal'],['ignorada','Paga por fora'],['sem_difal','Sem DIFAL'],['cancelada','Canceladas'],['todas','Todas']].map(([k,t])=>`<option value="${k}" ${st.sit===k?'selected':''}>${t}</option>`).join('')}</select></div></div>
 ${pode()&&st.sit==='pendente'?`<div class="row" style="padding:8px 12px;gap:8px;flex-wrap:wrap"><button class="primary small" data-df-preparar ${sel.length?'':'disabled'}>${icon('guia')} Preparar ${sel.length} GNRE · ${money(tot)}</button>${(()=>{const us=[...new Set(sel.map(x=>x.uf))],recusa=us.length===1&&(st.guias||[]).some(g=>g.uf===us[0]&&(g.motivos||[]).some(m=>String(m.codigo)==='303')),ok=sel.length>1&&us.length===1&&!recusa;return `<button class="small" data-df-agrupar ${ok?'':'disabled'} title="${recusa?`${us[0]} não aceita guia única de várias notas no Portal GNRE`:ok?'Uma guia só com todas as notas escolhidas (para notas abaixo do valor mínimo da guia na UF)':'Escolha duas ou mais notas do mesmo estado'}">${icon('guia')} Guia única${ok?` de ${us[0]} (${sel.length} notas)`:''}</button>`})()}<button class="small quiet" data-df-ignorar ${sel.length?'':'disabled'}>Já pagas por fora</button></div>`:''}
 <div class="tablewrap" style="max-height:520px"><table><thead><tr>${st.sit==='pendente'?`<th style="width:28px"><input type="checkbox" class="check" data-df-todas ${sel.length&&sel.length===q.length?'checked':''} aria-label="Todas"></th>`:''}<th>Emissão</th><th>NF</th><th>Plataforma</th><th>UF · destinatário</th><th>Situação</th><th class="num">DIFAL</th><th class="num">FCP</th></tr></thead><tbody>
 ${q.slice(0,800).map(x=>{const [t,tom]=SIT[x.situacao]||[x.situacao,''];return `<tr>${st.sit==='pendente'?`<td><input type="checkbox" class="check" data-df-sel="${esc(x.chave)}" ${st.sel.has(x.chave)?'checked':''}></td>`:''}<td>${dBR(x.emissao)}</td><td class="mono" data-exp-num="${Number(String(x.numero||'').replace(/\D/g,''))||''}">${esc(x.numero||'')}</td><td>${chipPlat(plataformaNota(x))}</td><td><strong>${esc(x.uf)}</strong> · ${esc(x.dest_nome||'')}</td><td><span class="badge ${tom}">${t}</span></td><td class="num">${money(x.v_difal)}</td><td class="num">${Number(x.v_fcp)?money(x.v_fcp):'—'}</td></tr>`}).join('')||`<tr><td colspan="8" class="empty">${st.ufs.size?`Nenhuma nota ${{pendente:'sem guia',guia:'em guia',mensal:'na apuração mensal',ignorada:'paga por fora',sem_difal:'sem DIFAL',cancelada:'cancelada'}[st.sit]||''} para ${[...st.ufs].sort().join(', ')} neste período. <button class="small" data-df-uflimpar>Mostrar todas as UFs</button>`:'Nada aqui.'}</td></tr>`}</tbody></table></div></section></div>`}
// Rejeição: falha temporária do portal ou da SEFAZ (404 "enviar o lote novamente", 7xx comunicação) é só reenviar;
// recusa de dado da guia precisa de correção antes. Guia rejeitada no teste (homologação) pode ir para produção.
const TEMPORARIA=/novamente|comunica|indispon|tempor|timeout|time-out|sobrecarg/i;
function rejeicao(g){if(g.status!=='rejeitada')return null;const ms=g.motivos||[];
 if(ms.length&&ms.every(m=>/^(404|999)$/.test(String(m.codigo||''))||TEMPORARIA.test(m.descricao||'')))return {tipo:'temp',txt:'Falha temporária do portal ou da SEFAZ da UF: é só reenviar.'};
 if(ms.some(m=>String(m.codigo)==='303'))return {tipo:'dado',txt:`${g.uf} não aceita guia única de várias notas. Estorne esta guia: as notas voltam para Sem guia.`};
 if(ms.some(m=>/inferior ao m[ií]nimo/i.test(m.descricao||'')))return {tipo:'dado',txt:'Valor abaixo do mínimo da UF: na aba Notas, escolha esta nota com outras do mesmo estado e use "Guia única".'};
 if(g.ambiente==='homologacao')return {tipo:'teste',txt:'Rejeitada no teste: pode enviar em produção.'};
 return {tipo:'dado',txt:'A UF recusou um dado da guia: confira a Configuração (emitente: CEP do mesmo município do código IBGE; inscrições) e reenvie. Se repetir, avise o suporte.'}}
// ─────────── Aba Não processados (14/12/2026, pedido do dono) ───────────
// As guias que o Portal GNRE recusou. A falha passageira do portal ou da SEFAZ (404 "enviar o lote novamente", 999,
// comunicação) o SERVIDOR reenvia sozinho, com esperas crescentes, mesmo com a tela fechada (gnre › reenvio_auto,
// chamado pelo agendamento das integrações); aqui ficam à vista as que ele está reenviando e as que precisam de alguém.
// Espelho de supabase/functions/_shared/gnre_lote.ts › situacaoReenvio (o teste confere que os dois batem).
const REENVIO_ESPERAS_MIN=[2,5,15,30,60,120];
function situacaoReenvio(g,agora=Date.now()){const tentativas=Math.max(0,Math.floor(Number(g.retorno?.reenvios)||0));
 if(g.status!=='rejeitada'||g.ambiente!=='producao'||rejeicao(g)?.tipo!=='temp')return {acao:'voce',tentativas};
 if(tentativas>=REENVIO_ESPERAS_MIN.length)return {acao:'esgotou',tentativas};
 const quando=new Date(g.updated_at||0).getTime()+REENVIO_ESPERAS_MIN[tentativas]*60000;
 return quando<=agora?{acao:'reenviar',tentativas}:{acao:'esperar',tentativas,quando:new Date(quando).toISOString()}}
// Página da SEFAZ de cada UF: cópia de web/escritorio/motor/obrigacoes_uf.js › SEFAZ (o teste confere que é igual).
const SEFAZ_UF={AC:'https://sefaz.ac.gov.br',AL:'https://www.sefaz.al.gov.br',AM:'https://www.sefaz.am.gov.br',AP:'https://www.sefaz.ap.gov.br',BA:'https://www.sefaz.ba.gov.br',CE:'https://www.sefaz.ce.gov.br',DF:'https://www.economia.df.gov.br',ES:'https://www.sefaz.es.gov.br',GO:'https://www.economia.go.gov.br',MA:'https://sistemas1.sefaz.ma.gov.br',MG:'https://www.fazenda.mg.gov.br',MS:'https://www.sefaz.ms.gov.br',MT:'https://www.sefaz.mt.gov.br',PA:'https://www.sefa.pa.gov.br',PB:'https://www.sefaz.pb.gov.br',PE:'https://www.sefaz.pe.gov.br',PI:'https://portal.sefaz.pi.gov.br',PR:'https://www.fazenda.pr.gov.br',RJ:'https://portal.fazenda.rj.gov.br',RN:'https://www.set.rn.gov.br',RO:'https://www.sefin.ro.gov.br',RR:'https://www.sefaz.rr.gov.br',RS:'https://receita.fazenda.rs.gov.br',SC:'https://www.sef.sc.gov.br',SE:'https://www.sefaz.se.gov.br',SP:'https://portal.fazenda.sp.gov.br',TO:'https://www.to.gov.br/sefaz'};
// Só as do ambiente em uso: em produção, a recusa do teste (homologação) não entra.
const naoProcessadas=()=>{const amb=st.diag?.ambiente;return (st.guias||[]).filter(g=>g.status==='rejeitada'&&(!amb||g.ambiente===amb))};
const hm=d=>new Date(d).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
function naoProcView(){const L=naoProcessadas(),agora=Date.now(),sit=new Map(L.map(g=>[g.id,situacaoReenvio(g,agora)])),jarvis=L.filter(g=>['reenviar','esperar'].includes(sit.get(g.id).acao)),voce=L.filter(g=>!jarvis.includes(g));
 // Seleção só desta lista: o reenvio e o XML levam o que está à vista aqui.
 st.gVis=L.map(g=>g.id);for(const id of [...st.gsel])if(!st.gVis.includes(id))st.gsel.delete(id);
 const sel=L.filter(g=>st.gsel.has(g.id)),d=st.diag||{},tot=l=>money(l.reduce((x,g)=>x+Number(g.total),0));
 const motivo=g=>(g.motivos||[]).map(m=>`${m.codigo?`<span class="mono">${esc(m.codigo)}</span> `:''}${esc(m.descricao||'')}`).join('<br>')||'<span class="caption">sem motivo informado</span>';
 const linha=(g,oque)=>`<tr><td><input type="checkbox" class="check" data-df-gsel="${esc(g.id)}" ${st.gsel.has(g.id)?'checked':''} aria-label="Selecionar"></td><td><strong>${esc(g.uf)}</strong> · ${g.tipo==='mensal'?esc(g.referencia||'mensal'):`NF ${esc(String(g.referencia||'').slice(25,34).replace(/^0+/,''))}`}</td><td class="num"><strong>${money(g.total)}</strong></td><td>${chipPlat(plataformaGuia(g))}</td><td class="caption">${motivo(g)}</td><td>${oque}</td>
  <td style="white-space:nowrap">${SEFAZ_UF[g.uf]?`<a class="small" href="${SEFAZ_UF[g.uf]}" target="_blank" rel="noopener" title="Página da SEFAZ de ${esc(g.uf)}">SEFAZ ${esc(g.uf)}</a>`:''}${pode()?` <button class="small" data-df-manual="${esc(g.id)}" title="A guia foi gerada à mão no site do portal ou da SEFAZ: marca como emitida e lança no contas a pagar">Gerada à mão</button> <button class="small quiet" data-df-estornar="${esc(g.id)}" data-emitida="" title="Cancela a guia e devolve a nota para Sem guia">Estornar</button>`:''}</td></tr>`;
 const cab='<thead><tr><th style="width:28px"></th><th>UF · referência</th><th class="num">Valor</th><th>Plataforma</th><th>Motivo do portal</th><th>O que fazer</th><th></th></tr></thead>';
 return `${st.envio?`<div class="notice df-envio" role="status" aria-live="polite"><strong>Enviando ao Portal GNRE: ${st.envio.feitas} de ${st.envio.total} guia(s)</strong> · em blocos pequenos; não feche esta tela.<div class="df-envio-barra"><i style="width:${st.envio.total?Math.round(st.envio.feitas/st.envio.total*100):0}%"></i></div></div>`:''}
 ${(st.avisosGnre||[]).length?`<div class="notice" style="padding:8px 12px;margin-bottom:10px"><strong>Avisos do último lote</strong><ul style="margin:6px 0 6px 18px">${st.avisosGnre.map(a=>`<li>${esc(a)}</li>`).join('')}</ul><button class="small quiet" data-df-avisosfechar>Fechar</button></div>`:''}
 ${pode()&&L.length?`<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="primary small" data-df-enviar ${sel.length&&d.certificado?'':'disabled'} title="${d.certificado?'Reenvia ao portal agora (o contador de reenvios automáticos recomeça)':'Instale o certificado A1 (Configuração)'}">${icon('send')} Reenviar <span class="nfix">${sel.length}</span> ao Portal GNRE</button><button class="small" data-df-xml ${sel.length?'':'disabled'} title="Arquivo do lote para enviar à mão em www.gnre.pe.gov.br › Processar lote">${icon('download')} XML das <span class="nfix">${sel.length}</span> para o portal</button>${voce.length?`<button class="small quiet" data-df-npsel="voce">Marcar as ${voce.length} que precisam de você</button>`:''}${jarvis.length?`<button class="small quiet" data-df-npsel="jarvis">Marcar as ${jarvis.length} em reenvio</button>`:''}</div>`:''}
 <section class="tablebox"><div class="tabletop"><h2>Precisam de você <span class="badge ${voce.length?'bad':'ok'}">${voce.length}</span></h2><span class="caption">${voce.length?tot(voce):''}</span></div>
 <div class="tablewrap"><table>${cab}<tbody>${voce.map(g=>{const s=sit.get(g.id);return linha(g,s.acao==='esgotou'?`<span class="badge warn">${s.tentativas} reenvios sem sucesso</span> O portal seguiu falhando. Reenvie mais tarde ou baixe o XML e envie pelo portal.`:esc(rejeicao(g)?.txt||''))}).join('')||'<tr><td colspan="7" class="empty">Nenhuma guia esperando por você.</td></tr>'}</tbody></table></div></section>
 <section class="tablebox"><div class="tabletop"><h2>O Jarvis está reenviando <span class="badge info">${jarvis.length}</span></h2><span class="caption">Falha passageira do portal ou da SEFAZ: o Jarvis reenvia sozinho, uma por lote, até ${REENVIO_ESPERAS_MIN.length} vezes, mesmo com esta tela fechada.</span></div>
 <div class="tablewrap"><table>${cab}<tbody>${jarvis.map(g=>{const s=sit.get(g.id);return linha(g,`<span class="badge info">tentativa ${s.tentativas+1} de ${REENVIO_ESPERAS_MIN.length}</span> ${s.acao==='esperar'?`por volta das ${hm(s.quando)}`:'nos próximos minutos'}`)}).join('')||'<tr><td colspan="7" class="empty">Nenhuma guia em reenvio automático.</td></tr>'}</tbody></table></div></section>`}
// ─────────── Aba Guias: filtro por coluna, como no Excel ───────────
// Cada coluna lista os valores que aparecem nas guias (já filtradas pelas outras colunas), com busca e "selecionar
// tudo". Coluna sem filtro = todos os valores. O "marcar todas" e o envio valem só para as guias que estão à vista.
// Ordem pensada para o valor aparecer sem rolar para o lado (14/12/2026, pedido do dono): o valor logo depois da UF.
const GCOLS=[['criada','Criada'],['uf','UF · tipo'],['valor','Valor'],['plat','Plataforma'],['ref','Referência'],['sit','Situação'],['pag','Vencimento / pagamento'],['linha','Linha digitável']];
const GSIT_EXTRA=g=>g.ambiente==='homologacao'&&g.status!=='rascunho'?' (teste)':'';
function valoresGuia(g,pagos){const [t]=GST[g.status]||[g.status],p=g.payable_id&&pagos.get(g.payable_id),pend=['rascunho','rejeitada'].includes(g.status);
 const pag=pend?dataPagamento({tipo:g.tipo,emissao:emissaoDe(g),vencimento:g.vencimento},hoje(),opcPag()):g.vencimento;
 return {criada:dBR(g.created_at),uf:`${g.uf} · ${g.tipo==='mensal'?'mensal':'por nota'}`,ref:g.tipo==='mensal'?String(g.referencia||''):`NF ${String(g.referencia||'').slice(25,34).replace(/^0+/,'')}`,
  sit:(p?.status==='pago'?'Paga':t)+GSIT_EXTRA(g),pag:pag?dBR(pag):'—',linha:g.linha_digitavel?'Com linha digitável':'Sem linha digitável',valor:money(g.total),plat:plataformaGuia(g)||'Sem plataforma'}}
const chaveOrdem=v=>{const d=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);if(d)return d[3]+d[2]+d[1];const n=/^R\$/.test(v)?Number(v.replace(/[^\d,]/g,'').replace(',','.')):NaN;return isNaN(n)?v:String(n.toFixed(2)).padStart(14,'0')};
const passa=(v,ex)=>Object.entries(st.gf).every(([c,set])=>c===ex||!set||set.has(v[c]));
function painelFiltro(c,linhas){const outros=linhas.filter(x=>passa(x.v,c)),cont=new Map();for(const x of outros)cont.set(x.v[c],(cont.get(x.v[c])||0)+1);
 const q=normalized(st.gfBusca||''),vals=[...cont.keys()].sort((a,b)=>chaveOrdem(a).localeCompare(chaveOrdem(b),'pt-BR',{numeric:true})),vis=vals.filter(v=>!q||normalized(v).includes(q)),set=st.gf[c],busca=!!q,marc=v=>busca?st.gfTmp.has(v):!set||set.has(v);st.gfVals=vals;st.gfVis=vis;
 return `<div class="gfpainel" role="dialog" aria-label="Filtrar coluna" style="visibility:hidden"><input type="search" class="gfbusca" data-df-gfbusca placeholder="Pesquisar" value="${esc(st.gfBusca||'')}">
  <label class="gftudo"><input type="checkbox" class="check" data-df-gftudo ${vis.every(marc)?'checked':''}> (Selecionar tudo${q?' o que foi encontrado':''})</label>
  <div class="gflista">${vis.map(v=>`<label><input type="checkbox" class="check" data-df-gfval="${esc(v)}" ${marc(v)?'checked':''}> <span>${esc(v)}</span> <small>${cont.get(v)}</small></label>`).join('')||'<p class="caption">Nada encontrado.</p>'}</div>
  <div class="row" style="justify-content:space-between;gap:6px;margin-top:8px">${set?'<button class="small quiet" data-df-gflimpar>Limpar filtro</button>':'<span></span>'}<button class="small primary" data-df-gffechar>OK</button></div></div>`}
function cabecalhoFiltro(linhas){setTimeout(posicionarGf,0);return GCOLS.map(([c,t])=>`<th class="gfth${c==='valor'?' num':''}"><span class="gfrot">${t}<button class="gfbtn${st.gf[c]?' on':''}" data-df-gf="${c}" aria-label="Filtrar ${t}" title="${st.gf[c]?'Filtro ativo':'Filtrar'}">${st.gf[c]?'⧩':'▾'}</button></span>${st.gfAberto===c?painelFiltro(c,linhas):''}</th>`).join('')}
document.addEventListener('click',e=>{const t=e.target;
 const b=t.closest('[data-df-gf]');if(b){e.preventDefault();const c=b.dataset.dfGf;if(st.gfAberto===c){st.gfAberto=null}else{st.gfAberto=c;st.gfBusca=''}render();return}
 if(t.closest('[data-df-gffechar]')){const c=st.gfAberto;if(st.gfBusca.trim()){const set=new Set([...st.gfTmp].filter(v=>st.gfVis.includes(v)));st.gf[c]=set;st.gfBusca=''}st.gfAberto=null;render();return}
 if(t.closest('[data-df-gflimpar]')){delete st.gf[st.gfAberto];render();return}
 if(t.closest('[data-df-gflimpartodos]')){st.gf={};st.gbanco='';st.gfAberto=null;render();return}
 if(st.gfAberto&&!t.closest('.gfpainel')){st.gfAberto=null;document.querySelectorAll('body > .gfpainel').forEach(x=>x.remove());if(page==='difal')render()}});
document.addEventListener('change',e=>{const x=e.target,c=st.gfAberto;if(!c)return;
 if(x.matches('[data-df-gfval]')&&st.gfBusca.trim()){const v=x.dataset.dfGfval;x.checked?st.gfTmp.add(v):st.gfTmp.delete(v);render();return}
 if(x.matches('[data-df-gftudo]')&&st.gfBusca.trim()){st.gfTmp=x.checked?new Set(st.gfVis):new Set();render();return}
 if(x.matches('[data-df-gfval]')){const v=x.dataset.dfGfval,set=new Set(st.gf[c]??st.gfVals);x.checked?set.add(v):set.delete(v);st.gf[c]=st.gfVals.every(y=>set.has(y))?undefined:set;if(!st.gf[c])delete st.gf[c];render();return}
 if(x.matches('[data-df-gftudo]')){if(x.checked)delete st.gf[c];else st.gf[c]=new Set();render()}});
document.addEventListener('input',e=>{const x=e.target;if(!x.matches?.('[data-df-gfbusca]'))return;st.gfBusca=x.value;
 // Cada busca nova começa com todos os encontrados marcados.
 const q=normalized(x.value);st.gfTmp=new Set((st.gfVals||[]).filter(v=>!q||normalized(v).includes(q)));render()});
// O painel fica fixo na tela, logo abaixo do botão da coluna: posicionado depois de cada desenho e ao rolar a página.
// O quadro tem animação (transform), que prenderia o painel dentro dele: o painel vai para o corpo da página.
function posicionarGf(){const novo=document.querySelector('#view .gfpainel');document.querySelectorAll('body > .gfpainel').forEach(x=>{if(novo||!st.gfAberto)x.remove()});
 if(novo){document.body.appendChild(novo);const i=novo.querySelector('[data-df-gfbusca]');if(i){i.focus();const n=i.value.length;i.setSelectionRange(n,n)}}
 const p=document.querySelector('body > .gfpainel'),b=st.gfAberto&&document.querySelector(`[data-df-gf="${st.gfAberto}"]`);if(!p||!b)return;const r=b.getBoundingClientRect();
 if(r.bottom<0||r.top>innerHeight){st.gfAberto=null;render();return}
 p.style.left=Math.max(8,Math.min(r.right-p.offsetWidth,innerWidth-p.offsetWidth-8))+'px';p.style.top=Math.max(8,Math.min(r.bottom+4,innerHeight-p.offsetHeight-8))+'px';p.style.visibility='visible'}
document.addEventListener('scroll',e=>{if(st.gfAberto&&!e.target.closest?.('.gfpainel'))posicionarGf()},{passive:true,capture:true});
addEventListener('resize',()=>st.gfAberto&&posicionarGf());
function guiasView(){const d0=st.diag||{},testes=d0.ambiente==='producao'?st.guias.filter(g=>g.ambiente==='homologacao'&&['emitida','enviada'].includes(g.status)):[];
 // Em produção, as guias de TESTE emitidas na homologação (não se pagam) ficam escondidas, com botão para mostrar.
 const porChave=new Map((st.notas||[]).map(n=>[n.chave,n])),G0=(st.verTestes?st.guias:st.guias.filter(g=>!testes.includes(g))).filter(g=>guiaDoPeriodo(g,porChave)),pagos=new Map((db.payables||[]).map(p=>[p.id,p]));
 const linhas=G0.map(g=>({g,v:valoresGuia(g,pagos)})),baseB=linhas.filter(x=>passa(x.v)).map(x=>x.g),nLote=baseB.filter(noLoteBanco).length,nFalta=baseB.filter(vaiAoBanco).length,G=baseB.filter(passaBanco),filtrando=Object.values(st.gf).some(Boolean)||!!st.gbanco;
 // Guia escondida pelo filtro sai da seleção: o envio leva só o que está à vista.
 st.gVis=G.map(g=>g.id);for(const id of [...st.gsel])if(!st.gVis.includes(id))st.gsel.delete(id);
 const sel=G.filter(g=>st.gsel.has(g.id)&&['rascunho','rejeitada'].includes(g.status)),selPdf=G.filter(g=>st.gsel.has(g.id)&&['emitida','paga'].includes(g.status)&&g.recibo),semPdf=G.filter(g=>['emitida','paga'].includes(g.status)&&g.recibo&&!pdfMarcas().has(g.id)),d=st.diag||{},env=G.some(g=>g.status==='enviada');
 return `<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">${pode()?`<button class="primary small" data-df-enviar ${sel.length&&d.certificado?'':'disabled'} title="${d.certificado?'':'Instale o certificado A1 (Configuração)'}">${icon('send')} Enviar <span class="nfix">${sel.length}</span> ao Portal GNRE</button><button class="small" data-df-pdfsel ${selPdf.length?'':'disabled'} title="Baixa o PDF de cada guia emitida selecionada (um arquivo por lote do portal)">${icon('download')} PDF das <span class="nfix">${selPdf.length}</span> selecionada(s)</button><button class="small" data-df-xml ${sel.length?'':'disabled'}>${icon('download')} XML do lote (enviar pelo site)</button>${(()=>{const ap=G.filter(vaiAoBanco),selB=ap.filter(g=>st.gsel.has(g.id));return ap.length?`<button class="small" data-df-levarlote ${selB.length?'':'disabled'} title="As emitidas selecionadas entram num lote em Lotes importados, para a remessa do Itaú (o mesmo título do contas a pagar, nada em dobro)">${icon('send')} Levar <span class="nfix">${selB.length}</span> para o banco (Itaú)</button><button class="small quiet" data-df-faltabanco>Selecionar as ${ap.length} emitidas que faltam ir ao banco</button>`:''})()}${nLote||nFalta||st.gbanco?`<label class="row" style="gap:6px;align-items:center;font-weight:400">Banco <select data-df-gbanco aria-label="Filtrar pelo lote do banco"><option value="" ${!st.gbanco?'selected':''}>Todas</option><option value="falta" ${st.gbanco==='falta'?'selected':''}>Falta ir ao banco (${nFalta})</option><option value="lote" ${st.gbanco==='lote'?'selected':''}>Já no lote do banco (${nLote})</option></select></label>`:''}
 <label class="row" style="gap:6px;align-items:center;font-weight:400">Pagamento <select data-df-pagmodo aria-label="Data de pagamento do lote"><option value="auto" ${st.pag!=='fixa'?'selected':''}>Dia útil seguinte à emissão</option><option value="fixa" ${st.pag==='fixa'?'selected':''}>Mesma data para todas</option></select>${st.pag==='fixa'?`<input type="date" data-df-pagdata min="${hoje()}" value="${esc(st.pagData||hoje())}">`:''}</label>${env?`<button class="small" data-df-consultar>${icon('refresh')} Consultar resultado</button>`:''}`:''}${pode()&&G.filter(semFcp).length?`<button class="small" data-df-fcp="${esc(G.filter(semFcp).map(g=>g.id).join(','))}">Gerar guias do FCP que faltou (${G.filter(semFcp).length})</button>`:''}<div style="flex:1"></div>${pode()&&G.some(g=>rejeicao(g)?.tipo==='temp')?`<button class="small" data-df-temporarias title="Rejeitadas por falha do portal ou da SEFAZ: basta reenviar">${icon('refresh')} ${(n=>n===1?'Selecionar a guia com falha temporária':`Selecionar as ${n} com falha temporária`)(G.filter(g=>rejeicao(g)?.tipo==='temp').length)}</button>`:''}${pode()&&G.some(g=>['rascunho','rejeitada'].includes(g.status))?`<button class="small" data-df-prontas>${icon('check')} Selecionar as ${G.filter(g=>['rascunho','rejeitada'].includes(g.status)).length} prontas</button>`:''}${testes.length?`<button class="small quiet" data-df-testes>${st.verTestes?'Ocultar':'Mostrar'} ${testes.length} guia(s) de teste</button>`:''}${semPdf.length?`<button class="small" data-df-sempdf title="Marca as guias emitidas cujo PDF ainda não foi baixado neste navegador">${icon('check')} Selecionar ${semPdf.length} emitida(s) sem PDF baixado</button>`:''}<button class="small quiet" data-df-sispag>${icon('bank')} Pagar pelo banco (SISPAG)</button></div>
 ${fechamentoView(G0)}
 ${st.envio?`<div class="notice df-envio" role="status" aria-live="polite"><strong>Enviando ao Portal GNRE: ${st.envio.feitas} de ${st.envio.total} guia(s)</strong> · em blocos pequenos, um de cada vez; não feche esta tela.<div class="df-envio-barra"><i style="width:${st.envio.total?Math.round(st.envio.feitas/st.envio.total*100):0}%"></i></div></div>`:''}
 ${filtrando?`<div class="notice" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 12px">Filtro ativo: ${G.length} de ${G0.length} guia(s) · ${money(G.reduce((x,g)=>x+Number(g.total),0))} <button class="small quiet" data-df-gflimpartodos>Limpar todos os filtros</button></div>`:''}
 ${st.pdfRes?`<div class="notice" style="padding:8px 12px;margin-bottom:10px"><strong>PDF baixado de ${st.pdfRes.ok} guia(s)</strong>${st.pdfRes.falha.length?` · <span class="red">${st.pdfRes.falha.length} sem PDF no portal ainda</span>: ${st.pdfRes.falha.map(id=>{const g=st.guias.find(x=>x.id===id);return g?esc(`${g.uf} ${g.tipo==='mensal'?g.referencia:'NF '+String(g.referencia||'').slice(25,34).replace(/^0+/,'')}`):''}).join(', ')}. Elas continuam selecionadas: tente de novo daqui a pouco (a guia vale pela linha digitável).`:''} <button class="small quiet" data-df-pdffechar>Fechar</button></div>`:''}
 ${(st.avisosGnre||[]).length?`<div class="notice" style="padding:8px 12px;margin-bottom:10px"><strong>Avisos do último lote</strong><ul style="margin:6px 0 6px 18px">${st.avisosGnre.map(a=>`<li>${esc(a)}</li>`).join('')}</ul><button class="small quiet" data-df-avisosfechar>Fechar</button></div>`:''}
 <div class="tablebox gftable"><div class="tablewrap"><table><thead><tr><th style="width:28px"></th>${cabecalhoFiltro(linhas)}</tr></thead><tbody>
 ${G.map(g=>{const [t,tom]=GST[g.status]||[g.status,''],p=g.payable_id&&pagos.get(g.payable_id),paga=p?.status==='pago';return `<tr><td>${['rascunho','rejeitada'].includes(g.status)||(['emitida','paga'].includes(g.status)&&g.recibo)?`<input type="checkbox" class="check" data-df-gsel="${esc(g.id)}" ${st.gsel.has(g.id)?'checked':''}>`:''}</td><td>${dBR(g.created_at)}</td><td><strong>${esc(g.uf)}</strong> · ${g.receita==='100129'?'FCP compl.':g.tipo==='mensal'?'mensal':'por nota'}</td><td class="num" style="white-space:nowrap"><strong>${money(g.total)}</strong></td><td>${chipPlat(plataformaGuia(g))}</td><td class="caption" ${g.tipo==='nota'?`data-exp-num="${Number(String(g.referencia||'').slice(25,34))||''}"`:''}>${g.tipo==='mensal'?esc(g.referencia):`NF ${esc(String(g.referencia||'').slice(25,34).replace(/^0+/,''))}`}${g.notas?.length>1?` · ${g.notas.length} notas`:''}</td>
  <td class="gsit"><span class="badge ${paga?'ok':tom}">${paga?'Paga':t}</span>${!paga&&['enviada','emitida'].includes(g.status)&&notaCancelada(g)?` <span class="badge bad" title="A nota foi cancelada no Bling depois de a guia sair. Não pague: estorne a guia (o título sai do contas a pagar). O Jarvis não a leva ao banco.">Nota cancelada · não pague</span>`:''}${st.noLote?.has(g.id)?` <span class="badge info" title="Já está num lote de Lotes importados, para a remessa do Itaú">no lote ${esc(st.noLote.get(g.id))}</span>`:''}${['emitida','paga'].includes(g.status)&&g.recibo?` <button class="small quiet" data-df-pdf="${esc(g.recibo)}" title="PDF da guia (do lote ${esc(g.recibo)})">${icon('download')} PDF</button>${pdfMarcas().has(g.id)?' <span class="badge ok" title="PDF já baixado neste navegador">PDF baixado</span>':''}`:''}${semFcp(g)?` <span class="badge warn" title="O código de barras cobra ${money(Number(g.total)-faltaNaGuia(g))}: o portal deixou o FCP de fora">Sem o FCP (${money(Math.min(faltaNaGuia(g),Number(g.valor_fcp)))})</span>${pode()?` <button class="small" data-df-fcp="${esc(g.id)}" title="Prepara uma guia só do FCP que faltou (receita 100129), em rascunho, para enviar">Gerar guia do FCP</button>`:''}`:''}${g.status==='emitida'&&soPix(g.uf)&&!g.linha_digitavel?' <span class="badge info" title="AC só recebe por Pix: pague pelo QR do PDF da guia (fora da remessa do banco)">Pix · QR no PDF</span>':''}${g.retorno?.manual?' <span class="badge" title="Gerada à mão e lançada no contas a pagar">gerada à mão</span>':''}${pode()&&(['rascunho','rejeitada'].includes(g.status)||manualTravada(g))?` <button class="small quiet" data-df-manual="${esc(g.id)}" title="A guia foi gerada à mão no site do portal ou da SEFAZ: marca como emitida e lança no contas a pagar">Gerada à mão</button>`:''}${pode()&&(['rascunho','rejeitada'].includes(g.status)||(g.status==='emitida'&&!paga))?` <button class="small quiet" data-df-estornar="${esc(g.id)}" data-emitida="${g.status==='emitida'?'1':''}" title="${g.status==='emitida'?'Cancela a guia, tira o título do contas a pagar e devolve a nota para Sem guia':'Cancela a guia e devolve a nota para Sem guia'}">${icon('undo')} Estornar</button>`:''}${g.ambiente==='homologacao'&&g.status!=='rascunho'?(g.status==='rejeitada'?`<br><span class="caption">rejeitada no teste (homologação)${d.ambiente==='producao'?' · pode reenviar em produção':''}</span>`:'<br><span class="caption">guia de TESTE (homologação) · não pagar</span>'):''}${g.status==='enviada'&&g.retorno?`<br><span class="caption">Portal: ${esc(g.retorno.descricao||(g.retorno.guia?`guia na situação ${g.retorno.guia} (aguardando a SEFAZ da UF)`:'em processamento'))} · consultado ${new Date(g.retorno.em).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}${(()=>{const m=Math.round((Date.now()-new Date(g.updated_at||g.created_at))/60000);return m>=30?` · enviada há ${m>=120?Math.round(m/60)+' h':m+' min'} (lote ${esc(g.recibo||'')}): não reenvie, o Jarvis segue consultando`:''})()}</span>`:''}${rejeicao(g)?`<br><span class="badge ${rejeicao(g).tipo==='dado'?'bad':'info'}" style="margin-top:4px">${esc(rejeicao(g).txt)}</span>`:''}${(g.motivos||[]).length?`<br><span class="caption red">${(g.motivos||[]).map(m=>esc(`${m.codigo||''} ${m.descricao||''}${m.campo?' ('+m.campo+')':''}`)).join(' · ')}</span>`:''}</td><td>${['rascunho','rejeitada'].includes(g.status)?(()=>{const em=emissaoDe(g),p=dataPagamento({tipo:g.tipo,emissao:em,vencimento:g.vencimento},hoje(),opcPag());const v=vencimentoGuia({uf:g.uf,tipo:g.tipo,emissao:em,vencimento:g.vencimento},p);return `<strong>${dBR(p)}</strong><br><span class="caption">${st.pag==='fixa'?'data escolhida':g.tipo==='nota'?(em?`emissão ${dBR(em)}`:'pela emissão'):'vencimento da apuração'}</span>${v<p?`<br><span class="caption" title="Em ${esc(g.uf)} a guia vai com o vencimento original: o portal calcula os juros e a multa até o pagamento">vencimento original ${dBR(v)} · com juros e multa</span>`:''}`})():dBR(g.vencimento)}</td>
  <td>${g.linha_digitavel?`<button class="small quiet dflinha" data-df-copiar="${esc(g.linha_digitavel)}" title="${esc(g.linha_digitavel)} · clique para copiar">${icon('copy')} …${esc(String(g.linha_digitavel).replace(/\D/g,'').slice(-8))}</button>${g.payable_id?'<br><span class="caption">no contas a pagar</span>':''}`:'<span class="caption">—</span>'}</td></tr>`}).join('')||(filtrando?'<tr><td colspan="9" class="empty">Nenhuma guia com esses filtros. <button class="small" data-df-gflimpartodos>Limpar todos os filtros</button></td></tr>':`<tr><td colspan="9" class="empty">${st.dia?`Nenhuma guia de notas emitidas ${textoPeriodo()}.`:'Nenhuma guia ainda. Prepare na aba Notas.'}</td></tr>`)}</tbody></table></div></div>`}
function mensalView(){const ies=Object.entries(duf()).filter(([,v])=>v?.ie);if(!ies.length)return '<div class="empty">Nenhuma UF com inscrição estadual cadastrada. Sem inscrição, o DIFAL é pago por nota (aba Notas). Cadastre as UFs em Configuração.</div>';
 return `<div class="tablebox"><div class="tablewrap"><table><thead><tr><th>UF</th><th>Inscrição</th><th class="num">Notas no mês</th><th class="num">DIFAL</th><th class="num">FCP</th><th>Vencimento</th><th>Guia</th></tr></thead><tbody>
 ${ies.map(([u,v])=>{const l=st.notas.filter(x=>x.uf===u&&x.situacao==='mensal'),d=l.reduce((s,x)=>s+Number(x.v_difal),0),f=l.reduce((s,x)=>s+Number(x.v_fcp),0),g=st.guias.find(x=>x.tipo==='mensal'&&x.uf===u&&x.referencia===month&&x.status!=='cancelada');
  const [a,m]=month.split('-').map(Number),venc=new Date(a,m,Math.min(Number(v.dia)||10,28)).toLocaleDateString('pt-BR');
  return `<tr><td><strong>${u}</strong></td><td class="mono">${esc(v.ie)}</td><td class="num">${l.length}</td><td class="num">${money(d)}</td><td class="num">${money(f)}</td><td>${venc}</td><td>${g?`<span class="badge ${(GST[g.status]||[])[1]||''}">${(GST[g.status]||[g.status])[0]}</span>`:pode()&&l.length?`<button class="small primary" data-df-mensal="${u}">Gerar guia do mês</button>`:'—'}</td></tr>`}).join('')}</tbody></table></div></div>`}
// ─────────── Conferência do mês por UF (16/12/2026, pedido do dono: "fecha / não fecha, exportável para o contador") ───────────
// Para o mês do topo, por UF de destino (RPC difal_conferencia): o DIFAL + FCP devido nas notas e como foi resolvido (em
// guia, sem guia, apuração mensal, pago por fora) contra as guias do mês (emitidas, pagas, ainda abertas). Fecha quando
// não sobra nota sem guia nem guia por emitir e as guias batem com as notas. Só leitura; a planilha vai para o contador.
const conf={chave:'',dados:null,erro:'',lendo:false},nfC=v=>Number(v||0).toLocaleString('pt-BR');
function conferenciaDados(){const C=window.Cloud;if(typeof C?.client?.rpc!=='function'||!C.ws)return null;const k=C.ws+'|'+month;if(conf.chave===k)return conf.dados;
 conf.chave=k;conf.dados=null;conf.erro='';conf.lendo=true;
 Promise.resolve().then(()=>C.client.rpc('difal_conferencia',{ws:C.ws,mes:month})).then(r=>{if(r?.error)throw r.error;if(conf.chave===k)conf.dados=r?.data||[]})
  .catch(e=>{if(conf.chave===k)conf.erro=String(e?.message||e||'falha na leitura')}).finally(()=>{if(conf.chave===k)conf.lendo=false;if(page==='difal'&&st.aba==='conferencia')render()});
 return null}
/** Uma UF da conferência: {fecha, motivos, pago, aPagar, restituir}. */
function conferirUf(r){const n=k=>Number(r?.[k])||0,c=x=>Math.round(x*100)/100,mot=[],m=v=>money(v);
 if(n('sem_guia')>=0.01)mot.push(`${m(n('sem_guia'))} em notas sem guia`);
 if(n('guias_abertas')>=0.01)mot.push(`${m(n('guias_abertas'))} em guia ainda não emitida (rascunho, no portal ou recusada)`);
 const difN=c(n('em_guia')-n('guias')-n('guias_abertas'));if(Math.abs(difN)>=0.01)mot.push(`notas em guia × guias: diferença de ${m(difN)} (guia sem o FCP ou com nota de outro mês)`);
 if(n('mensal')>=0.01){const difM=c(n('mensal')-n('mensal_guia')-n('mensal_aberta'));
  if(n('mensal_guia')+n('mensal_aberta')<0.01)mot.push(`apuração mensal de ${m(n('mensal'))} ainda sem guia`);
  else{if(n('mensal_aberta')>=0.01)mot.push(`guia da apuração mensal ainda não emitida (${m(n('mensal_aberta'))})`);if(Math.abs(difM)>=0.01)mot.push(`apuração mensal × guia: diferença de ${m(difM)}`)}}
 else if(n('mensal_guia')+n('mensal_aberta')>=0.01)mot.push(`guia mensal de ${m(n('mensal_guia')+n('mensal_aberta'))} sem notas da apuração no mês`);
 return {fecha:!mot.length,motivos:mot,pago:c(n('guias_pagas')+n('mensal_paga')),aPagar:c(n('guias')-n('guias_pagas')+n('mensal_guia')-n('mensal_paga')),restituir:c(n('canceladas_pagas'))}}
const CONF_COLS=[['notas','Notas'],['devido','DIFAL + FCP devido'],['em_guia','Em guia'],['guias','Guias emitidas'],['sem_guia','Sem guia'],['mensal','Apuração mensal'],['mensal_guia','Guia mensal'],['por_fora','Pago por fora']];
function conferenciaView(){const D=conferenciaDados(),mesBR=`${month.slice(5,7)}/${month.slice(0,4)}`;
 if(conf.erro)return `<div class="notice red">Não deu para ler a conferência de ${mesBR}: ${esc(conf.erro)}. <button class="small quiet" data-df-confler>Tentar de novo</button></div>`;
 if(!D)return `<div class="empty">${window.Cloud?.ws?'Conferindo as notas e as guias de '+mesBR+'…':'A conferência vem da nuvem: entre na conta da empresa.'}</div>`;
 const L=D.map(r=>({...r,...conferirUf(r)})),soma=k=>L.reduce((s,r)=>s+(Number(r[k])||0),0),ok=L.filter(r=>r.fecha).length,rest=soma('restituir');
 const num=(r,k)=>k==='notas'?nfC(Number(r[k])||0):money(Number(r[k])||0);
 return `<div class="notice ${!L.length?'':ok===L.length?'ok':'warn'}" style="padding:8px 12px;margin-bottom:10px"><strong>Conferência de ${mesBR}:</strong> ${L.length?`${ok} de ${L.length} UF(s) fecham · devido ${money(soma('devido'))} · pago ${money(soma('pago')+soma('por_fora'))} (${money(soma('por_fora'))} por fora) · a pagar ${money(soma('aPagar'))}`:'nenhuma nota com DIFAL no mês.'}
  <br><span class="caption">Fecha quando nenhuma nota ficou sem guia, nenhuma guia está por emitir e as guias somam o mesmo que as notas. Notas canceladas e sem DIFAL ficam fora; guias canceladas e de homologação também. Troque o mês no topo.</span></div>
 ${rest>=0.01?`<div class="notice red" style="padding:8px 12px;margin-bottom:10px"><strong>${money(rest)} de GNRE paga de notas canceladas depois</strong>: peça a restituição do ICMS à UF e registre o andamento na aba <b>Restituições</b>.</div>`:''}
 <section class="tablebox"><div class="tabletop"><div><h2>Por UF de destino</h2><p class="caption">Notas emitidas em ${mesBR}; a guia mensal pela competência ${esc(month)}.</p></div><button class="small" data-df-confcsv ${L.length?'':'disabled'}>${icon('download')} Exportar para o contador</button></div><div class="tablewrap"><table><thead><tr><th>UF</th>${CONF_COLS.map(([,t])=>`<th class="num">${t}</th>`).join('')}<th class="num">Pago</th><th class="num">A pagar</th><th>Situação</th></tr></thead><tbody>
 ${L.map(r=>`<tr><td><strong>${esc(r.uf)}</strong></td>${CONF_COLS.map(([k])=>`<td class="num ${k==='sem_guia'&&Number(r[k])>=0.01?'red':''}">${num(r,k)}</td>`).join('')}<td class="num">${money(r.pago)}</td><td class="num">${money(r.aPagar)}</td><td>${r.fecha?'<span class="badge ok">Fecha</span>':`<span class="badge warn">Não fecha</span> <span class="caption">${r.motivos.map(esc).join(' · ')}</span>`}${r.restituir>=0.01?` <span class="badge bad">restituir ${money(r.restituir)}</span>`:''}</td></tr>`).join('')||'<tr><td colspan="12" class="empty">Nenhuma nota com DIFAL no mês.</td></tr>'}
 ${L.length>1?`<tr><td><strong>Total</strong></td>${CONF_COLS.map(([k])=>`<td class="num"><strong>${k==='notas'?nfC(soma(k)):money(soma(k))}</strong></td>`).join('')}<td class="num"><strong>${money(soma('pago'))}</strong></td><td class="num"><strong>${money(soma('aPagar'))}</strong></td><td>${ok===L.length?'<span class="badge ok">Fecha</span>':`<span class="badge warn">${L.length-ok} UF(s) não fecham</span>`}</td></tr>`:''}</tbody></table></div></section>`}
function conferenciaCsv(){const L=(conf.dados||[]).map(r=>({...r,...conferirUf(r)})),q=s=>/[;"\n]/.test(String(s))?'"'+String(s).replace(/"/g,'""')+'"':String(s),r2=v=>(Number(v)||0).toFixed(2).replace('.',',');
 const cab=['Competência','UF',...CONF_COLS.map(([,t])=>t),'Pago','A pagar','Pago de nota cancelada (restituir)','Situação','O que falta'];
 const linhas=[cab,...L.map(r=>[month,r.uf,...CONF_COLS.map(([k])=>k==='notas'?String(Number(r[k])||0):r2(r[k])),r2(r.pago),r2(r.aPagar),r2(r.restituir),r.fecha?'Fecha':'Não fecha',r.motivos.join(' · ')])];
 return '﻿'+linhas.map(l=>l.map(q).join(';')).join('\r\n')}
document.addEventListener('click',e=>{if(e.target.closest('[data-df-confler]')){conf.chave='';render();return}
 if(e.target.closest('[data-df-confcsv]')&&conf.dados)download(`difal-conferencia-${month}.csv`,conferenciaCsv())});
// ─────────── Restituições: ICMS pago em GNRE de nota cancelada depois (16/12/2026, pedido do dono) ───────────
// As notas canceladas com a guia paga (guia "paga" ou título pago) e o andamento de cada pedido de restituição à UF
// (tabela difal_restituicoes): a pedir → pedido (protocolo) → deferido → recebido, ou indeferido. Cada passo é
// registrado por uma pessoa, com a confirmação; nada lança título nem recebimento (o dinheiro volta pelo extrato).
const RST_ST={a_pedir:['A pedir','warn'],pedido:['Pedido à UF','info'],deferido:['Deferido','info'],recebido:['Recebido','ok'],indeferido:['Indeferido','bad']};
const rst={chave:'',dados:null,erro:''};
/** As linhas da aba: notas canceladas com guia paga + o andamento gravado (as gravadas sem nota na leitura também ficam). */
function restituicoesLista(notas,guias,payables,gravadas){const G=new Map((guias||[]).map(g=>[g.id,g])),P=new Map((payables||[]).map(p=>[p.id,p])),R=new Map((gravadas||[]).map(r=>[r.chave,r])),out=[],vistas=new Set();
 for(const n of notas||[]){const g=G.get(n.guia_id);if(!g)continue;const pg=g.payable_id?P.get(g.payable_id):null;if(!(g.status==='paga'||pg?.status==='pago'||Number(pg?.valorPago??pg?.valor_pago)>0))continue;
  const r=R.get(n.chave)||{};vistas.add(n.chave);out.push({chave:n.chave,numero:n.numero||'',emissao:n.emissao,uf:n.uf,plataforma:n.plataforma||'',guia_id:n.guia_id,valor:Math.round((Number(n.v_difal)+Number(n.v_fcp))*100)/100,status:r.status||'a_pedir',protocolo:r.protocolo||'',pedido_em:r.pedido_em||'',recebido_em:r.recebido_em||'',valor_recebido:r.valor_recebido??null,obs:r.obs||'',gravada:!!r.chave,atualizado_por:r.atualizado_por||'',updated_at:r.updated_at||''})}
 for(const r of gravadas||[])if(!vistas.has(r.chave))out.push({chave:r.chave,numero:'',emissao:'',uf:r.uf,plataforma:'',guia_id:r.guia_id,valor:Number(r.valor)||0,status:r.status,protocolo:r.protocolo||'',pedido_em:r.pedido_em||'',recebido_em:r.recebido_em||'',valor_recebido:r.valor_recebido??null,obs:r.obs||'',gravada:true,atualizado_por:r.atualizado_por||'',updated_at:r.updated_at||''});
 const ord={a_pedir:0,pedido:1,deferido:2,indeferido:3,recebido:4};return out.sort((a,b)=>ord[a.status]-ord[b.status]||String(b.emissao).localeCompare(String(a.emissao)))}
function restituicoesDados(){const C=window.Cloud;if(typeof C?.client?.from!=='function'||!C.ws)return null;const k=C.ws;if(rst.chave===k)return rst.dados;rst.chave=k;rst.dados=null;rst.erro='';
 const desde=new Date(Date.now()-400*864e5).toISOString().slice(0,10);
 (async()=>{const n=await C.client.from('difal_notas').select('chave,numero,emissao,uf,v_difal,v_fcp,plataforma,guia_id').eq('workspace_id',C.ws).eq('situacao','cancelada').not('guia_id','is',null).gte('emissao',desde).limit(5000);if(n.error)throw n.error;
  const ids=[...new Set((n.data||[]).map(x=>x.guia_id))];let g={data:[]};if(ids.length){g=await C.client.from('gnre_guias').select('id,status,payable_id,total,uf').eq('workspace_id',C.ws).in('id',ids);if(g.error)throw g.error}
  const r=await C.client.from('difal_restituicoes').select('*').eq('workspace_id',C.ws).limit(5000);if(r.error)throw r.error;
  if(rst.chave===k)rst.dados=restituicoesLista(n.data,g.data,db.payables||[],r.data)})()
  .catch(e=>{if(rst.chave===k)rst.erro=String(e?.message||e||'falha na leitura')}).finally(()=>{if(page==='difal'&&st.aba==='restituicao')render()});
 return null}
function restituicaoView(){const L=restituicoesDados();if(rst.erro)return `<div class="notice red">Não deu para ler as restituições: ${esc(rst.erro)}. <button class="small quiet" data-df-rstler>Tentar de novo</button></div>`;
 if(!L)return `<div class="empty">${window.Cloud?.ws?'Lendo as notas canceladas com guia paga…':'As restituições vêm da nuvem: entre na conta da empresa.'}</div>`;
 const soma=f=>L.filter(f).reduce((s,x)=>s+x.valor,0),rec=L.filter(x=>x.status==='recebido').reduce((s,x)=>s+(Number(x.valor_recebido)||x.valor),0),dBR=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'—';
 return `<div class="notice" style="padding:8px 12px;margin-bottom:10px">Notas canceladas <b>depois</b> de a GNRE ser paga: o ICMS (DIFAL + FCP) só volta com o pedido de restituição à SEFAZ da UF de destino. Registre aqui cada passo (pedido com o protocolo, deferimento, recebimento). O dinheiro que voltar entra pelo extrato, como qualquer outro; nada aqui lança título.</div>
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">A pedir</span><span class="kpiv ${soma(x=>x.status==='a_pedir')>0?'red':''}">${money(soma(x=>x.status==='a_pedir'))}</span><span class="kpis">${L.filter(x=>x.status==='a_pedir').length} nota(s)</span></div>
 <div class="card kpi"><span class="kpil">Em andamento</span><span class="kpiv">${money(soma(x=>['pedido','deferido'].includes(x.status)))}</span><span class="kpis">pedido à UF ou deferido</span></div>
 <div class="card kpi"><span class="kpil">Recebido</span><span class="kpiv green">${money(rec)}</span><span class="kpis">${L.filter(x=>x.status==='recebido').length} nota(s)</span></div>
 <div class="card kpi"><span class="kpil">Indeferido</span><span class="kpiv">${money(soma(x=>x.status==='indeferido'))}</span><span class="kpis">perda confirmada</span></div></div>
 <section class="tablebox"><div class="tabletop"><div><h2>Pedidos de restituição</h2><p class="caption">Os a pedir primeiro. Notas canceladas nos últimos 400 dias.</p></div><button class="small" data-df-rstcsv ${L.length?'':'disabled'}>${icon('download')} Exportar</button></div><div class="tablewrap"><table><thead><tr><th>NF</th><th>Emissão</th><th>UF</th><th>Plataforma</th><th class="num">DIFAL + FCP</th><th>Situação</th><th>Protocolo</th><th>Pedido em</th><th>Recebido</th><th></th></tr></thead><tbody>
 ${L.map(x=>`<tr><td class="mono">${esc(nfNum(x.numero)||nfNum(String(x.chave).slice(25,34)))}</td><td>${dBR(x.emissao)}</td><td>${esc(x.uf)}</td><td>${esc(x.plataforma||'—')}</td><td class="num"><strong>${money(x.valor)}</strong></td><td><span class="badge ${RST_ST[x.status]?.[1]||''}">${RST_ST[x.status]?.[0]||esc(x.status)}</span></td><td class="mono">${esc(x.protocolo||'—')}</td><td>${dBR(x.pedido_em)}</td><td>${x.status==='recebido'?`${money(Number(x.valor_recebido)||x.valor)} em ${dBR(x.recebido_em)}`:'—'}</td><td>${pode()?`<button class="small" data-df-rst="${esc(x.chave)}">Registrar andamento</button>`:''}</td></tr>`).join('')||'<tr><td colspan="10" class="empty">Nenhuma nota cancelada com a GNRE já paga. Ótimo: nada a restituir.</td></tr>'}</tbody></table></div></section>`}
function abrirRestituicao(chave){const x=(rst.dados||[]).find(r=>r.chave===chave);if(!x)return;
 modal(`Restituição · NF ${esc(nfNum(x.numero)||nfNum(String(x.chave).slice(25,34)))} · ${esc(x.uf)}`,`<p class="caption" style="margin-top:0">DIFAL + FCP pago em GNRE: <b>${money(x.valor)}</b>. Registre o passo em que o pedido à SEFAZ de ${esc(x.uf)} está.</p>
  <div class="grid two"><div class="field"><label for="rstSt">Situação</label><select id="rstSt">${Object.entries(RST_ST).map(([k,[t]])=>`<option value="${k}" ${x.status===k?'selected':''}>${t}</option>`).join('')}</select></div><div class="field"><label for="rstProt">Protocolo</label><input id="rstProt" maxlength="80" value="${esc(x.protocolo)}"></div>
  <div class="field"><label for="rstPed">Pedido em</label><input id="rstPed" type="date" value="${esc(String(x.pedido_em||'').slice(0,10))}"></div><div class="field"><label for="rstRec">Recebido em</label><input id="rstRec" type="date" value="${esc(String(x.recebido_em||'').slice(0,10))}"></div>
  <div class="field"><label for="rstVal">Valor recebido</label><input id="rstVal" type="number" min="0" step="0.01" value="${x.valor_recebido??''}" placeholder="${String(x.valor).replace('.',',')}"></div></div>
  <div class="field"><label for="rstObs">Observação</label><textarea id="rstObs" rows="2" maxlength="1000">${esc(x.obs)}</textarea></div>
  <label class="row" style="gap:6px"><input type="checkbox" class="check" id="rstOk"> Confirmo o andamento acima (fica na auditoria com o meu nome).</label>
  <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-df-rstsalvar="${esc(x.chave)}">Salvar</button></div>`)}
/** Valida o passo: protocolo e data no pedido; data no recebido. Devolve a lista de erros. */
function validarRestituicao(r){const e=[];if(!RST_ST[r.status])e.push('Situação inválida.');
 if(['pedido','deferido','recebido','indeferido'].includes(r.status)&&!r.protocolo)e.push('Informe o protocolo do pedido.');
 if(['pedido','deferido','recebido','indeferido'].includes(r.status)&&!r.pedido_em)e.push('Informe a data do pedido.');
 if(r.status==='recebido'&&!r.recebido_em)e.push('Informe a data do recebimento.');
 if(r.recebido_em&&r.pedido_em&&r.recebido_em<r.pedido_em)e.push('O recebimento é anterior ao pedido.');
 if(r.valor_recebido!=null&&!(r.valor_recebido>=0))e.push('Valor recebido inválido.');return e}
async function salvarRestituicao(chave){const x=(rst.dados||[]).find(r=>r.chave===chave);if(!x)return;if(!$('#rstOk')?.checked)return toast('Marque a confirmação para salvar.');
 const v=$('#rstVal')?.value,r={status:$('#rstSt')?.value,protocolo:($('#rstProt')?.value||'').trim()||null,pedido_em:$('#rstPed')?.value||null,recebido_em:$('#rstRec')?.value||null,valor_recebido:v===''||v==null?null:Math.round(Number(v)*100)/100,obs:($('#rstObs')?.value||'').trim()||null};
 const e=validarRestituicao(r);if(e.length)return toast(e.join(' '));
 const quem=window.Cloud?.session?.user?.email||null,row={workspace_id:Cloud.ws,chave,guia_id:x.guia_id||null,uf:x.uf,valor:x.valor,...r,atualizado_por:quem,updated_at:new Date().toISOString()};
 try{const {error}=await Cloud.client.from('difal_restituicoes').upsert(row,{onConflict:'workspace_id,chave'});if(error)throw error;
  Object.assign(x,r,{gravada:true,atualizado_por:quem});audit('Restituição do ICMS: '+(RST_ST[r.status]?.[0]||r.status),`NF ${nfNum(x.numero)||x.chave} · ${x.uf} · ${money(x.valor)}${r.protocolo?' · protocolo '+r.protocolo:''}`);closeModal();toast('Andamento registrado.');render()}
 catch(err){toast('Restituição: '+(err.message||err))}}
function restituicoesCsv(){const q=s=>/[;"\n]/.test(String(s))?'"'+String(s).replace(/"/g,'""')+'"':String(s),r2=v=>v==null||v===''?'':(Number(v)||0).toFixed(2).replace('.',','),d=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'';
 const L=rst.dados||[];return '﻿'+[['NF','Chave','Emissão','UF','Plataforma','DIFAL + FCP','Situação','Protocolo','Pedido em','Recebido em','Valor recebido','Observação'],...L.map(x=>[nfNum(x.numero),x.chave,d(x.emissao),x.uf,x.plataforma,r2(x.valor),RST_ST[x.status]?.[0]||x.status,x.protocolo,d(x.pedido_em),d(x.recebido_em),r2(x.valor_recebido),x.obs])].map(l=>l.map(q).join(';')).join('\r\n')}
document.addEventListener('click',e=>{if(e.target.closest('[data-df-rstler]')){rst.chave='';render();return}
 const a=e.target.closest('[data-df-rst]');if(a){abrirRestituicao(a.dataset.dfRst);return}
 const s=e.target.closest('[data-df-rstsalvar]');if(s){salvarRestituicao(s.dataset.dfRstsalvar);return}
 if(e.target.closest('[data-df-rstcsv]')&&rst.dados)download('difal-restituicoes.csv',restituicoesCsv())});
function configView(){const c=fcfg(),e=c.emitente||{},d=st.diag||{},D=duf();
 // O certificado A1 e o ambiente são instalados e trocados aqui mesmo (quadro de gnre-certificado.js); os segredos do servidor seguem como alternativa.
 const passos=[[true,'Notas de venda lidas do Bling a cada 2 minutos (DIFAL e FCP de cada nota).'],[!!(e.endereco&&e.ibge&&e.cep),'Dados do emitente para a guia (abaixo).'],[!!d.certificado,d.origem==='servidor'?'Certificado A1 instalado no servidor pela equipe Jarvis (para usar o da própria empresa, instale no quadro Certificado digital da empresa, abaixo).':'Certificado e-CNPJ A1 da empresa instalado: instale aqui mesmo, no quadro Certificado digital da empresa (abaixo).'],[false,'Acesso ao webservice liberado no Portal GNRE (www.gnre.pe.gov.br › Área do contribuinte › Solicitar acesso ao webservice, com o mesmo certificado).'],[d.ambiente==='producao','Testado em homologação e trocado para produção: a troca é aqui mesmo, em Ambiente da GNRE (abaixo).']];
 return `<section class="card"><h3>Para gerar e transmitir as guias</h3><ol class="checklist">${passos.map(([ok,t])=>`<li class="${ok?'ok':''}">${ok?icon('check'):''} ${t}</li>`).join('')}</ol><p class="caption">Certificado ${d.certificado?`<span class="green">instalado</span>${d.origem==='empresa'?' (da empresa, nesta tela)':d.origem==='servidor'?' (no servidor)':''}`:'<span class="red">não instalado</span>'} · TLS com certificado ${d.cliente_tls?'disponível':'indisponível'} · ambiente GNRE: <strong>${esc(d.ambiente||'—')}</strong>. Sem certificado dá para baixar o XML do lote e enviar pelo site do portal.</p></section>
 ${window.GnreCertificado?.html(st.diag)||''}
 <section class="card"><h3>Emitente na guia</h3><div class="grid three"><div style="grid-column:span 2"><label for="dfEnd">Endereço</label><input id="dfEnd" data-df-em="endereco" value="${esc(e.endereco||'')}" placeholder="Rua, número, bairro"></div><div><label for="dfCep">CEP</label><input id="dfCep" data-df-em="cep" value="${esc(e.cep||'')}"></div><div><label for="dfIbge">Código IBGE do município</label><input id="dfIbge" data-df-em="ibge" value="${esc(e.ibge||'')}" placeholder="7 dígitos (código IBGE do município)"></div><div><label for="dfTel">Telefone</label><input id="dfTel" data-df-em="telefone" value="${esc(e.telefone||'')}"></div><div><label for="dfRaz">Razão social</label><input id="dfRaz" data-df-em="razao" value="${esc(e.razao||c.razao||'')}"></div></div></section>
 ${autoHtml()}${cepUfHtml()}
 <section class="card"><h3>Inscrições estaduais de substituto tributário</h3>${inscricoesHtml()}</section>
 <section class="card"><h3>Leitura das notas</h3><p class="caption">O Jarvis começa no dia 1º do mês em que foi ligado e segue sozinho. Para reler desde outra data:</p><div class="row"><input type="date" id="dfDesde" value="${month}-01"><button class="small" data-df-ler>${icon('refresh')} Ler notas desde esta data</button></div></section>`}
// ─────────── Pago pelo Mercado Livre? (16/12/2026, pedido do dono) ───────────
// O servidor (integrations › ml_gnre, _shared/ml_gnre.ts) procura, só lendo, o ICMS DIFAL/FCP que o Mercado Livre recolheu e
// descontou do repasse: nos pagamentos do Mercado Pago de cada pedido com nota de DIFAL, na fatura do ML e nos débitos
// avulsos da conta. Quem cuida do financeiro confere e marca as notas confirmadas como pagas por fora (pelo ML), com a
// confirmação; nada é marcado sozinho e nenhuma guia é cancelada (a já emitida aparece para conferir antes de pagar).
const PML_ST={confirmada:['Descontado pelo ML','ok'],provavel:['Provável (diferença no repasse)','warn'],imposto_outro_valor:['Imposto de outro valor','warn'],nao:['Nada achado',''],sem_pedido:['Pedido não achado',''],sem_pagamento:['Sem pagamento no Mercado Pago','']};
const pml={mes:'',notas:null,fatura:[],debitos:[],avisos:[],lendo:false,erro:'',feitas:0,total:0,sel:new Set()};
/** Resumo da varredura: quantas notas em cada situação e o valor achado. */
function pagoMlResumo(notas){const L=notas||[],por=k=>L.filter(x=>x.situacao===k);return {total:L.length,confirmadas:por('confirmada').length,provaveis:por('provavel').length,outro:por('imposto_outro_valor').length,nada:L.filter(x=>['nao','sem_pedido','sem_pagamento'].includes(x.situacao)).length,
 valor:Math.round(L.filter(x=>['confirmada','provavel'].includes(x.situacao)).reduce((s,x)=>s+(Number(x.alvo)||0),0)*100)/100,comGuia:L.filter(x=>['confirmada','provavel'].includes(x.situacao)&&x.guia_id).length}}
/** As notas que dá para marcar como pagas pelo ML: achadas (confirmada ou provável) e ainda sem guia. */
const pagoMlMarcaveis=notas=>(notas||[]).filter(x=>['confirmada','provavel'].includes(x.situacao)&&x.situacao_nota==='pendente');
async function pagoMlVarrer(){const C=window.Cloud;if(!C?.client?.functions||!C.ws)return toast('Entre na conta da empresa para procurar no Mercado Livre.');
 const de=`${month}-01`,ate=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).toLocaleDateString('sv-SE');
 Object.assign(pml,{mes:month,notas:[],fatura:[],debitos:[],avisos:[],lendo:true,erro:'',feitas:0,total:0});pml.sel.clear();render();
 try{let cursor=null;for(let i=0;i<40;i++){const r=await C.client.functions.invoke('integrations',{body:{workspace_id:C.ws,action:'ml_gnre',de,ate,cursor}});
   if(r.error){let msg=r.error.message;try{msg=(await r.error.context.json()).error||msg}catch{}throw Error(msg)}
   const d=r.data||{};pml.notas.push(...(d.notas||[]));pml.fatura.push(...(d.fatura||[]));pml.debitos.push(...(d.debitos||[]));pml.avisos.push(...(d.avisos||[]));pml.feitas=d.feitas||pml.notas.length;pml.total=d.total||pml.total;
   if(page==='difal'&&st.aba==='pagoml')render();if(!d.next||pml.mes!==month)break;cursor=d.next}
  audit('DIFAL: procurou no Mercado Livre a GNRE descontada do repasse',`${month} · ${pml.notas.length} nota(s) · ${pagoMlResumo(pml.notas).confirmadas} confirmada(s)`)}
 catch(e){pml.erro=String(e?.message||e)}finally{pml.lendo=false;if(page==='difal'&&st.aba==='pagoml')render()}}
function pagoMlView(){const mesBR=`${month.slice(5,7)}/${month.slice(0,4)}`,novo=pml.mes!==month,R=pagoMlResumo(novo?[]:pml.notas),M=novo?[]:pagoMlMarcaveis(pml.notas),sel=M.filter(x=>pml.sel.has(x.chave));
 const L=novo?[]:[...pml.notas].sort((a,b)=>Object.keys(PML_ST).indexOf(a.situacao)-Object.keys(PML_ST).indexOf(b.situacao)||String(a.emissao).localeCompare(String(b.emissao)));
 const fontes=x=>(x.sinais||[]).map(s=>`${s.fonte}: ${s.nome} ${money(s.valor)}`).join(' · ')||(x.situacao==='provavel'?`o repasse veio ${money(x.residual)} menor que o valor menos as tarifas`:'');
 return `<div class="notice" style="padding:8px 12px;margin-bottom:10px">O Mercado Livre recolhe a GNRE de alguma nota e desconta do repasse? Esta busca olha, <b>só lendo</b>, os pagamentos do Mercado Pago de cada pedido do ML com nota de DIFAL em ${mesBR} (as cobranças de imposto e a diferença no líquido), a fatura do Mercado Livre e os débitos avulsos da conta. O que for achado você confere e marca como <b>pago pelo Mercado Livre</b> (fica como "Paga por fora"); nada é marcado sozinho e nenhuma guia é cancelada.</div>
 <div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="primary" data-df-pmlvarrer ${pml.lendo?'disabled':''}>${icon('search')} ${pml.lendo?`Procurando… ${pml.feitas} de ${pml.total||'?'} nota(s)`:`Procurar no Mercado Livre (${mesBR})`}</button><span class="caption">Troque o mês no topo para outro período. Leva alguns minutos com muitas notas.</span>${!novo&&pml.notas.length?`<button class="small" data-df-pmlcsv style="margin-left:auto">${icon('download')} Exportar</button>`:''}</div>
 ${pml.erro&&!novo?`<div class="notice red">Não deu para procurar: ${esc(pml.erro)}</div>`:''}${!novo&&pml.avisos.length?`<div class="notice warn"><b>Algumas consultas falharam</b> (o resto seguiu): ${pml.avisos.slice(0,5).map(esc).join(' · ')}${pml.avisos.length>5?` e mais ${pml.avisos.length-5}`:''}</div>`:''}
 ${novo&&!pml.lendo?'<div class="empty">Clique em <b>Procurar no Mercado Livre</b> para conferir o mês.</div>':`
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">Notas do ML com DIFAL</span><span class="kpiv">${R.total}</span><span class="kpis">${pml.lendo?'procurando…':'conferidas'}</span></div>
 <div class="card kpi"><span class="kpil">Descontado pelo ML</span><span class="kpiv ${R.confirmadas?'green':''}">${R.confirmadas}</span><span class="kpis">${R.provaveis?`+ ${R.provaveis} provável(is)`:'lançamento de imposto do mesmo valor'}</span></div>
 <div class="card kpi"><span class="kpil">Valor achado</span><span class="kpiv">${money(R.valor)}</span><span class="kpis">${R.comGuia?`<b class="red">${R.comGuia} já com guia: confira antes de pagar</b>`:'DIFAL + FCP das notas achadas'}</span></div>
 <div class="card kpi"><span class="kpil">Fatura e débitos</span><span class="kpiv">${pml.fatura.length+pml.debitos.length}</span><span class="kpis">lançamento(s) de imposto na fatura do ML ou na conta</span></div></div>
 ${!pml.lendo&&R.total&&!R.confirmadas&&!R.provaveis&&!R.outro&&!pml.fatura.length&&!pml.debitos.length?`<div class="notice ok">Nenhum desconto de DIFAL, GNRE ou ICMS achado no Mercado Livre nem no Mercado Pago em ${mesBR}: as guias dessas notas continuam por conta da empresa.</div>`:''}
 <section class="tablebox"><div class="tabletop"><div><h2>Notas do Mercado Livre</h2><p class="caption">Achadas primeiro. "Provável" = o repasse veio menor que o valor menos as tarifas, na medida do DIFAL + FCP da nota: confira no extrato do Mercado Pago.</p></div>
 ${pode()&&M.length?`<button class="small primary" data-df-pmlmarcar ${sel.length?'':'disabled'}>Marcar ${sel.length} como pagas pelo Mercado Livre</button>`:''}</div><div class="tablewrap"><table><thead><tr><th>${M.length&&pode()?`<input type="checkbox" class="check" data-df-pmltodas aria-label="Marcar todas" ${sel.length===M.length?'checked':''}>`:''}</th><th>Nota</th><th>Emissão</th><th>UF</th><th>Pedido</th><th class="num">DIFAL + FCP</th><th>O que foi achado</th><th>Na tela</th></tr></thead><tbody>
 ${L.slice(0,800).map(x=>{const [t,tom]=PML_ST[x.situacao]||[x.situacao,''],marc=M.includes(x),[ts,ts2]=SIT[x.situacao_nota]||[x.situacao_nota,''];return `<tr><td>${marc&&pode()?`<input type="checkbox" class="check" data-df-pmlsel="${esc(x.chave)}" ${pml.sel.has(x.chave)?'checked':''}>`:''}</td><td class="mono">${esc(x.numero||'')}</td><td>${dBR(x.emissao)}</td><td><strong>${esc(x.uf)}</strong></td><td class="mono">${esc(x.pedido||'—')}</td><td class="num">${money(x.alvo)}</td><td><span class="badge ${tom}">${t}</span>${x.valor?` ${money(x.valor)}`:''}<br><span class="caption">${esc(fontes(x))}</span></td><td><span class="badge ${ts2}">${ts}</span>${['confirmada','provavel'].includes(x.situacao)&&x.guia_id?' <span class="badge bad">guia já gerada: confira antes de pagar</span>':''}</td></tr>`}).join('')||`<tr><td colspan="8" class="empty">${pml.lendo?'Procurando…':'Nenhuma nota do Mercado Livre com DIFAL no mês.'}</td></tr>`}</tbody></table></div></section>
 ${pml.fatura.length?`<section class="tablebox"><div class="tabletop"><h2>Fatura do Mercado Livre: lançamentos de imposto</h2></div><div class="tablewrap"><table><thead><tr><th>Período</th><th>Data</th><th>Pedido</th><th>Lançamento</th><th class="num">Valor</th></tr></thead><tbody>${pml.fatura.slice(0,300).map(f=>`<tr><td>${esc(f.periodo||'')}</td><td>${dBR(f.data)}</td><td class="mono">${esc(f.pedido||'—')}</td><td>${esc(f.texto)}</td><td class="num">${money(f.valor)}</td></tr>`).join('')}</tbody></table></div></section>`:''}
 ${pml.debitos.length?`<section class="tablebox"><div class="tabletop"><h2>Débitos da conta do Mercado Pago com imposto na descrição</h2></div><div class="tablewrap"><table><thead><tr><th>Data</th><th>Pagamento</th><th>Descrição</th><th class="num">Valor</th></tr></thead><tbody>${pml.debitos.slice(0,300).map(f=>`<tr><td>${dBR(f.data)}</td><td class="mono">${esc(f.id)}</td><td>${esc(f.texto)}</td><td class="num">${money(f.valor)}</td></tr>`).join('')}</tbody></table></div></section>`:''}`}`}
function pagoMlCsv(){const q=s=>/[;"\n]/.test(String(s??''))?'"'+String(s).replace(/"/g,'""')+'"':String(s??''),r2=v=>(Number(v)||0).toFixed(2).replace('.',',');
 const linhas=[['Nota','Emissão','UF','Pedido','DIFAL + FCP','Achado','Valor achado','Fontes','Situação na tela'],...pml.notas.map(x=>[x.numero,x.emissao,x.uf,x.pedido||'',r2(x.alvo),(PML_ST[x.situacao]||[x.situacao])[0],r2(x.valor),(x.sinais||[]).map(s=>`${s.fonte}: ${s.nome} ${r2(s.valor)}`).join(' | ')||(x.situacao==='provavel'?`diferença no repasse ${r2(x.residual)}`:''),(SIT[x.situacao_nota]||[x.situacao_nota])[0]]),
  ...pml.fatura.map(f=>['Fatura do ML',f.data||'','',f.pedido||'','','',r2(f.valor),f.texto,'']),...pml.debitos.map(f=>['Débito da conta',f.data||'','',f.id,'','',r2(f.valor),f.texto,''])];
 return '﻿'+linhas.map(l=>l.map(q).join(';')).join('\r\n')}
async function pagoMlMarcar(b){const M=pagoMlMarcaveis(pml.notas).filter(x=>pml.sel.has(x.chave));if(!M.length||!pode())return;
 if(b.dataset.conf!=='1'){b.dataset.conf='1';b.classList.add('danger');b.textContent=`Confirmar: ${M.length} nota(s), ${money(M.reduce((s,x)=>s+x.alvo,0))}, pagas pelo Mercado Livre`;return}
 b.disabled=true;try{const {error}=await Cloud.client.from('difal_notas').update({situacao:'ignorada',updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).in('chave',M.map(x=>x.chave)).eq('situacao','pendente');if(error)throw error;
  audit('DIFAL: notas pagas pelo Mercado Livre (descontado do repasse)',`${M.length} nota(s) · ${money(M.reduce((s,x)=>s+x.alvo,0))} · ${M.map(x=>x.numero).join(', ').slice(0,300)}`);
  for(const x of M)x.situacao_nota='ignorada';pml.sel.clear();toast(`${M.length} nota(s) marcadas como pagas pelo Mercado Livre.`);recarregar();render()}
 catch(e){b.disabled=false;toast(e.message||String(e))}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-df-pmlvarrer],[data-df-pmlcsv],[data-df-pmlmarcar],[data-df-pmlsel],[data-df-pmltodas]');if(!b)return;const d=b.dataset;
 if(d.dfPmlvarrer!=null)return pagoMlVarrer();if(d.dfPmlcsv!=null)return download(`difal-pago-mercado-livre-${pml.mes}.csv`,pagoMlCsv());if(d.dfPmlmarcar!=null)return pagoMlMarcar(b);
 if(d.dfPmlsel!=null){pml.sel.has(d.dfPmlsel)?pml.sel.delete(d.dfPmlsel):pml.sel.add(d.dfPmlsel);render();return}
 if(d.dfPmltodas!=null){const M=pagoMlMarcaveis(pml.notas);if(M.every(x=>pml.sel.has(x.chave)))pml.sel.clear();else M.forEach(x=>pml.sel.add(x.chave));render()}});
function view(){if(st.dia&&(fimP()<`${month}-01`||st.dia>`${month}-31`)){st.dia='';st.ate=''} // trocou o mês no topo: período de outro mês sai
 if(st.notas&&st.mesCarregado!==cargaChave()){st.notas=null;st.guias=null;st.sel.clear()}
 if(!st.notas){carregar();return '<div class="empty">Carregando…</div>'}
 const A=[['notas','Notas'],['guias',`Guias (${(()=>{const pc=new Map((st.notas||[]).map(n=>[n.chave,n]));return st.guias.filter(g=>['rascunho','enviada','emitida','rejeitada'].includes(g.status)&&guiaDoPeriodo(g,pc)).length})()})`],['naoproc',`Não processados (${naoProcessadas().length})`],['mensal','Apuração mensal'],['conferencia','Conferência do mês'],['restituicao','Restituições'],['pagoml','Pago pelo ML'],['lotes','Lotes importados'],['config','Configuração']];
 return `<div class="crmbar"><div class="segtabs">${A.map(([k,t])=>`<button class="${st.aba===k?'active':''}" data-df-aba="${k}">${t}</button>`).join('')}</div><div style="flex:1"></div>${st.aba==='notas'||st.aba==='guias'?diaBar():''}</div>${st.aba==='lotes'||st.aba==='config'||st.aba==='conferencia'||st.aba==='restituicao'||st.aba==='pagoml'?'':andamento()+kpis()}${({notas:notasView,guias:guiasView,naoproc:naoProcView,mensal:mensalView,conferencia:conferenciaView,restituicao:restituicaoView,pagoml:pagoMlView,config:configView,lotes:()=>window.GnreLotes?.view()||'<div class="empty">Atualize a página para abrir os lotes importados.</div>'}[st.aba]||notasView)()}`}

function diaBar(){const h=hoje(),dd=n=>new Date(Date.now()-n*864e5).toLocaleDateString('sv-SE'),ont=dd(1),sete=dd(6),um=!st.ate||st.ate===st.dia,eh=(a,b)=>st.dia===a&&fimP()===b;
 return `<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="caption">Emitidas de</span><input id="dfDia" type="date" data-df="de" aria-label="Emitidas a partir de" value="${st.dia}" max="${h}"><span class="caption">até</span><input type="date" data-df="ate" aria-label="Emitidas até" value="${st.dia?fimP():''}" min="${st.dia}" max="${h}"><button class="small ${eh(h,h)?'primary':'quiet'}" data-df-dia="${h}">Hoje</button><button class="small ${eh(ont,ont)?'primary':'quiet'}" data-df-dia="${ont}">Ontem</button><button class="small ${eh(sete,h)?'primary':'quiet'}" data-df-periodo="${sete}|${h}">7 dias</button><button class="small ${!st.dia?'primary':'quiet'}" data-df-dia="">Mês todo</button>${st.dia&&um&&pode()?`<button class="small" data-df-lerdia title="Busca no Bling agora as notas deste dia, sem esperar a leitura automática">${icon('refresh')} Ler notas deste dia agora</button>`:''}</div>`}
// Período: datas trocadas se vierem invertidas; até 93 dias (a tela carrega até 5.000 notas).
function escolherPeriodo(de,ate){const ok=v=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v||'');if(!ok(de))return escolherDia(ate);if(!ok(ate)||ate===de)return escolherDia(de);if(ate<de)[de,ate]=[ate,de];
 if((new Date(ate)-new Date(de))/864e5>92){toast('Escolha um período de até 3 meses.');render();return}
 st.dia=de;st.ate=ate;st.sel.clear();st.sit='pendente';if(ate<`${month}-01`||de>`${month}-31`){month=ate.slice(0,7);st.notas=null}render()}
const recarregar=()=>{st.notas=null;st.guias=null;carregar()};
// Guia gerada à mão (15/12/2026, pedido do dono): a que não saiu pelo Jarvis nem com os reenvios e foi gerada no site do
// Portal GNRE ou da SEFAZ vira emitida e o título entra no contas a pagar (servidor: gnre › manual).
// A enviada que travou no portal (MS, 15/12/2026: a UF não devolveu e a guia saiu à mão pelo site) também pode ser marcada
// como gerada à mão, depois de 1 hora sem resposta (o servidor confere o mesmo tempo).
function manualTravada(g){return g.status==='enviada'&&Date.now()-new Date(g.updated_at||g.created_at).getTime()>=60*60000}
function abrirManual(id){const g=(st.guias||[]).find(x=>x.id===id);if(!g)return;const em=emissaoDe(g),p=dataPagamento({tipo:g.tipo,emissao:em,vencimento:g.vencimento},hoje(),opcPag());
 const ref=g.tipo==='mensal'?String(g.referencia||''):`NF ${String(g.referencia||'').slice(25,34).replace(/^0+/,'')}`;
 modal(`Guia gerada à mão · ${g.uf} ${ref}`,`<p class="caption" style="margin-top:0">Use quando a guia não saiu pelo Jarvis (nem com os reenvios) e foi gerada no site do Portal GNRE ou da SEFAZ de ${esc(g.uf)}. Ela passa a <strong>emitida</strong>, o título entra no <strong>contas a pagar</strong> e a nota fica "em guia".${g.status==='enviada'?` O lote ${esc(g.recibo||'')} enviado pelo Jarvis ficou sem resposta do portal: se ele ainda sair, o Jarvis não lança de novo.`:''}</p>
 <div class="grid three"><div class="field"><label for="dfmVenc">Vencimento</label><input id="dfmVenc" type="date" value="${esc(p)}"></div><div class="field"><label for="dfmValor">Valor da guia (R$)</label><input id="dfmValor" inputmode="decimal" value="${esc(Number(g.total).toFixed(2).replace('.',','))}"></div><div class="field"><label for="dfmLinha">Linha digitável (opcional)</label><input id="dfmLinha" inputmode="numeric" placeholder="${soPix(g.uf)?'Pix: sem linha digitável':'48 dígitos'}"></div></div>
 <div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-df-manualok="${esc(g.id)}">Lançar no contas a pagar</button></div>`)}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-df-manual],[data-df-manualok]');if(!b)return;e.preventDefault();
 if(b.dataset.dfManual){abrirManual(b.dataset.dfManual);return}
 const id=b.dataset.dfManualok,venc=$('#dfmVenc')?.value||'',v=String($('#dfmValor')?.value||'').trim(),linha=String($('#dfmLinha')?.value||'').replace(/\D/g,'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(venc))return toast('Informe o vencimento da guia.');
 const valor=v?Number(v.replace(/\./g,'').replace(',','.')):null;if(v&&!(valor>0))return toast('Valor da guia inválido.');
 if(linha&&![44,47,48].includes(linha.length))return toast('A linha digitável tem 47 ou 48 dígitos (o código de barras, 44).');
 b.disabled=true;b.textContent='Lançando…';
 try{const r=await gnre('manual',{ids:[id],vencimento:venc,valor,linha:linha||null});closeModal();toast(r.ok?'Guia marcada como gerada à mão e lançada no contas a pagar.':'A guia já tinha mudado (emitida ou estornada): nada mudou.');st.gsel.delete(id);await window.Cloud?.reload?.();recarregar()}
 catch(x){b.disabled=false;b.textContent='Lançar no contas a pagar';toast('GNRE: '+x.message)}});
function escolherDia(v){st.ate='';st.dia=/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v:'';st.sel.clear();st.sit='pendente';if(st.dia&&!st.dia.startsWith(month)){month=st.dia.slice(0,7);st.notas=null}render()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-df-fcp],[data-df-pdfsel],[data-df-sempdf],[data-df-pdffechar],[data-df-temporarias],[data-df-uflimpar],[data-df-prontas],[data-df-testes],[data-df-dia],[data-df-periodo],[data-df-lerdia],[data-df-aba],[data-df-uf],[data-df-preparar],[data-df-agrupar],[data-df-estornar],[data-df-ignorar],[data-df-enviar],[data-df-xml],[data-df-consultar],[data-df-copiar],[data-df-pdf],[data-df-cancelar],[data-df-mensal],[data-df-cfg],[data-df-ler],[data-df-sispag],[data-df-npsel],[data-df-levarlote],[data-df-faltabanco],[data-df-passo]');if(!b)return;const d=b.dataset;
 if(d.dfDia!=null){escolherDia(d.dfDia);return}
 if(d.dfPeriodo){const [a,b2]=d.dfPeriodo.split('|');escolherPeriodo(a,b2);return}
 if(d.dfAba){st.aba=d.dfAba;render();return}
 if(d.dfTemporarias!==undefined){st.gsel=new Set(st.guias.filter(g=>st.gVis.includes(g.id)&&rejeicao(g)?.tipo==='temp').map(g=>g.id));render();return}
 if(d.dfPdffechar!==undefined){st.pdfRes=null;render();return}
 if(d.dfSempdf!==undefined){st.guias.filter(g=>st.gVis.includes(g.id)&&['emitida','paga'].includes(g.status)&&g.recibo&&!pdfMarcas().has(g.id)).forEach(g=>st.gsel.add(g.id));render();return}
 if(d.dfUflimpar!==undefined){st.ufs.clear();st.ufAberto=false;st.sel.clear();render();return}
 if(d.dfUf){st.ufs=new Set([d.dfUf]);st.sit='todas';render();return}
 if(d.dfSispag!=null)return navigate('sispag');
 if(d.dfPasso==='mes'){escolherDia('');return}
 if(d.dfPasso){const k=d.dfPasso,sit={rasc:'Rascunho',portal:'Enviada · aguardando portal',emit:'Emitida',banco:'Emitida',pagas:'Paga'}[k];st.gfAberto=null;
  if(k==='sem'){st.aba='notas';st.sit='pendente'}else if(k==='naoproc')st.aba='naoproc';
  else{st.aba='guias';st.gf=sit?{sit:new Set([sit])}:{};if(k==='banco')st.gsel=new Set(st.guias.filter(vaiAoBanco).map(g=>g.id));else if(k==='rasc')st.gsel=new Set(st.guias.filter(g=>g.status==='rascunho').map(g=>g.id))}
  render();document.querySelector('.segtabs')?.scrollIntoView?.({block:'nearest',behavior:'smooth'});return}
 if(d.dfFaltabanco!=null){st.gsel=new Set(st.guias.filter(g=>st.gVis.includes(g.id)&&vaiAoBanco(g)).map(g=>g.id));render();return}
 if(d.dfNpsel){const sit=g=>situacaoReenvio(g).acao,j=d.dfNpsel==='jarvis';st.gsel=new Set(naoProcessadas().filter(g=>['reenviar','esperar'].includes(sit(g))===j).map(g=>g.id));render();return}
 if(d.dfCopiar){try{await navigator.clipboard.writeText(d.dfCopiar);toast('Linha digitável copiada.')}catch{toast(d.dfCopiar)}return}
 b.disabled=true;
 try{
  if(d.dfTestes!=null){st.verTestes=!st.verTestes;render();return}
  if(d.dfProntas!=null){st.gsel=new Set(st.guias.filter(g=>st.gVis.includes(g.id)&&['rascunho','rejeitada'].includes(g.status)&&(st.verTestes||g.ambiente!=='homologacao'||g.status!=='emitida')).map(g=>g.id));render();return}
  if(d.dfAgrupar!=null){const ch=[...st.sel];const r=await gnre('preparar',{chaves:ch,agrupar:true});st.sel.clear();const g=r.guias[0];toast(`Guia única de ${g.uf} preparada com ${g.notas??ch.length} nota(s): ${money(g.total)}. Envie na aba Guias.`);st.aba='guias';recarregar();return}
  if(d.dfPreparar!=null){const ch=[...st.sel];const r=await gnre('preparar',{chaves:ch});st.sel.clear();toast(`${r.guias.length} guia(s) preparada(s)${r.guias.length<ch.length?` · ${ch.length-r.guias.length} nota(s) cancelada(s) no Bling ficaram de fora`:''}.`);st.aba='guias';recarregar();return}
  if(d.dfIgnorar!=null){if(b.dataset.conf!=='1'){b.disabled=false;b.dataset.conf='1';b.textContent=`Confirmar: ${st.sel.size} já paga(s) fora do Jarvis`;b.classList.add('danger');return}
   const {error}=await Cloud.client.from('difal_notas').update({situacao:'ignorada',updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).in('chave',[...st.sel]).eq('situacao','pendente');if(error)throw error;audit('DIFAL: notas marcadas como pagas fora do Jarvis',`${st.sel.size} nota(s)`);st.sel.clear();recarregar();return}
  if(d.dfEnviar!=null){if(b.dataset.conf!=='1'){b.disabled=false;b.dataset.conf='1';b.textContent=`Confirmar envio (${st.diag?.ambiente==='producao'?'PRODUÇÃO':'homologação'})`;b.classList.add('danger');return}
   if(st.pag==='fixa'&&!(st.pagData>=hoje()))throw Error('Escolha a data de pagamento (a partir de hoje).');
   // Blocos pequenos (14/12/2026: com 50 guias numa chamada a função passava do tempo e a tela "travava"): uma
   // chamada por bloco, um depois do outro, com o progresso na tela; o que o servidor não chegou a mandar no prazo
   // (ids_pendentes) volta para a fila. Falha do portal para o envio: o resto fica selecionado para reenviar.
   const envSel=prontasSel(),r0=await enviarEmBlocos(envSel,opcPag());
   envSel.filter(id=>!r0.restantes.includes(id)).forEach(id=>st.gsel.delete(id));st.avisosGnre=[...new Set(r0.rs.flatMap(r=>r.avisos||[]))];
   toast(`${r0.enviadas} guia(s) enviada(s) em ${r0.recibos.length} lote(s)${r0.restantes.length?` · ${r0.restantes.length} ficaram selecionadas para reenviar${r0.falha?` (${r0.falha})`:''}`:''}. O Jarvis acompanha o portal e avisa quando saírem.`);
   if(r0.recibos.length)acompanhar(r0.recibos,r0.rs.flatMap(r=>(r.lotes||[]).flatMap(l=>l.ids||[])),opcPag());recarregar();return}
  if(d.dfXml!=null){if(st.pag==='fixa'&&!(st.pagData>=hoje()))throw Error('Escolha a data de pagamento (a partir de hoje).');const rs=[];for(const ids of emBlocos(prontasSel(),GNRE_MAX_XML))rs.push(await gnre('xml',{ids,arquivos:true,pagamento:opcPag()}));
   // O Portal GNRE recebe até 50 guias por lote: um arquivo para cada 50 guias, para enviar um de cada vez.
   const arqs=rs.flatMap(r=>r.arquivos||[{xml:r.xml,guias:r.guias}]),r={guias:rs.reduce((s,x)=>s+(x.guias||0),0),avisos:[...new Set(rs.flatMap(x=>x.avisos||[]))]};arqs.forEach((a,i)=>setTimeout(()=>download(`gnre-lote-${hoje()}${arqs.length>1?`-parte-${i+1}-de-${arqs.length}`:''}.xml`,a.xml,'application/xml'),i*400));
   st.avisosGnre=r.avisos||[];toast(arqs.length>1?`${r.guias} guias em ${arqs.length} arquivos XML (até ${GNRE_MAX_LOTE} guias cada, o limite do portal), conferidos pelas regras de cada UF. Envie cada arquivo em www.gnre.pe.gov.br › Processar lote, no mesmo dia.`:`XML com ${r.guias} guia(s), conferido pelas regras de cada UF. Envie em www.gnre.pe.gov.br › Processar lote, no mesmo dia.`);b.disabled=false;recarregar();return}
  if(d.dfConsultar!=null){const r=await gnre('consultar');const em=r.resultado.filter(x=>x.status==='emitida'&&!x.teste).length,tst=r.resultado.filter(x=>x.status==='emitida'&&x.teste).length,rj=r.resultado.filter(x=>x.status==='rejeitada').length;toast(em||tst||rj?[em?`${em} emitida(s) e lançada(s) no contas a pagar`:'',tst?`${tst} guia(s) de TESTE emitida(s) (não pagar; as notas voltaram para a fila)`:'',rj?`${rj} rejeitada(s): veja o motivo na lista`:''].filter(Boolean).join(' · ')+'.':'O portal ainda está processando.');await baixarPdfsDe(r.resultado.filter(x=>x.status==='emitida').map(x=>x.id));if(em)await window.Cloud?.reload?.();recarregar();return}
  if(d.dfPdfsel!=null){const gs=st.guias.filter(g=>st.gsel.has(g.id)&&st.gVis.includes(g.id)&&['emitida','paga'].includes(g.status)&&g.recibo),recibos=[...new Set(gs.map(g=>g.recibo))],falha=[];let ok=0,n=0;
   for(const [i,r] of recibos.entries()){b.textContent=`Buscando ${i+1} de ${recibos.length}…`;const p=await pdfDoLote(r).catch(()=>null);const doLote=gs.filter(g=>g.recibo===r);
    if(p){const k=n++;setTimeout(()=>salvarPdf(r,p),k*600);ok+=doLote.length;doLote.forEach(g=>st.gsel.delete(g.id))}else falha.push(...doLote.map(g=>g.id))}
   st.pdfRes={ok,falha};setTimeout(render,n*600+50);return}
  if(d.dfPdf!=null){b.innerHTML='Buscando o PDF…';const p=await pdfDoLote(d.dfPdf);b.innerHTML=`${icon('download')} PDF`;b.disabled=false;
   if(!p){const g=st.guias.find(x=>x.recibo===d.dfPdf&&x.linha_digitavel);if(g)try{await navigator.clipboard.writeText(g.linha_digitavel)}catch(x){}return toast(`O portal GNRE não devolveu o PDF deste lote. A guia vale pela linha digitável${g?' (copiada; também está no contas a pagar)':''}; para imprimir, consulte o lote ${d.dfPdf} em www.gnre.pe.gov.br.`)}
   pdfsBaixados.add(d.dfPdf);salvarPdf(d.dfPdf,p);render();return}
  if(d.dfLevarlote!=null){const ids=st.guias.filter(g=>st.gsel.has(g.id)&&st.gVis.includes(g.id)&&vaiAoBanco(g)).map(g=>g.id);if(!ids.length)return;
   if(b.dataset.conf!=='1'){b.disabled=false;b.dataset.conf='1';b.textContent=`Confirmar: ${ids.length} guia(s) para um lote do Itaú`;b.classList.add('danger');return}
   const c=fcfg(),{data:lote,error}=await Cloud.client.rpc('gnre_lote_do_jarvis',{ws:Cloud.ws,ids,cnpj:String(c.cnpj||''),razao:c.razao||c.emitente?.razao||''});if(error)throw error;
   ids.forEach(id=>st.gsel.delete(id));audit('GNRE: guias levadas para Lotes importados',`${ids.length} guia(s)`);toast(`${ids.length} guia(s) no lote, em Lotes importados. Lá, selecione o lote e gere a remessa do Itaú.`);
   await carregarNoLote();window.GnreLotes?.recarregar?.();st.aba='lotes';render();return}
  if(d.dfEstornar){if(b.dataset.conf!=='1'){b.disabled=false;b.dataset.conf='1';b.textContent=d.emitida?'Confirmar estorno: sai do contas a pagar (não pague a guia antiga)':'Confirmar estorno';b.classList.add('danger');return}
   const r=await gnre('estornar',{id:d.dfEstornar});st.gsel.delete(d.dfEstornar);toast(`Guia estornada: ${r.notas} nota(s) de volta para Sem guia${r.titulo_cancelado?' e o título saiu do contas a pagar. Não pague a guia antiga':''}.`);if(r.titulo_cancelado)await window.Cloud?.reload?.();recarregar();return}
  if(d.dfFcp){const ids=d.dfFcp.split(',').filter(Boolean),r=await gnre('complementar_fcp',{ids});toast(r.guias.length?`${r.guias.length} guia(s) do FCP preparada(s) em rascunho (${money(r.guias.reduce((x,g)=>x+Number(g.total),0))}). Marque e envie ao Portal GNRE.`:'Nada a complementar: essas guias já cobram o FCP ou já têm a guia do FCP.');recarregar();return}
  if(d.dfCancelar){await gnre('cancelar_rascunho',{id:d.dfCancelar});st.gsel.delete(d.dfCancelar);recarregar();return}
  if(d.dfMensal){const r=await gnre('preparar',{mensal:{uf:d.dfMensal,mes:month}});toast(`Guia mensal de ${d.dfMensal} preparada: ${money(r.guias[0]?.total||0)}.`);st.aba='guias';recarregar();return}
  if(d.dfCfg){const r=await gnre('config_uf',{uf:d.dfCfg});modal(`Exigências de ${d.dfCfg} (receita 100102)`,`<pre style="white-space:pre-wrap;font-size:12px">${esc(JSON.stringify(r,null,1))}</pre><div class="modalfoot"><button class="primary" data-action="close">Fechar</button></div>`);b.disabled=false;return}
  if(d.dfLerdia!=null){b.innerHTML='Lendo no Bling…';const r=await integ('difal_sync',{dia:st.dia});toast(`${new Date(st.dia+'T12:00').toLocaleDateString('pt-BR')}: ${r.lidas} nota(s) nova(s) lida(s), ${r.com_difal} com DIFAL${r.completo?'':'. Ainda faltam notas deste dia: clique de novo'}.`);recarregar();return}
  if(d.dfLer!=null){const desde=$('#dfDesde').value;const r=await integ('difal_sync',{desde});toast(`${r.lidas} nota(s) lida(s) · ${r.com_difal} com DIFAL. O restante segue pelo cron.`);recarregar();return}
 }catch(x){b.disabled=false;
  // Certificado recusado no ambiente de teste: o CNPJ costuma estar habilitado no webservice só em produção.
  const dica=/conex[aã]o segura|certificado/i.test(x.message||'')&&st.diag?.ambiente==='homologacao'?' A GNRE desta empresa está em HOMOLOGAÇÃO (teste). Se o CNPJ foi habilitado no webservice só em produção, troque em DIFAL e GNRE › Configuração › Ambiente da GNRE › Produção.':'';
  toast(x.message+dica)}});
document.addEventListener('change',e=>{const x=e.target;
 if(x.matches('[data-df="de"]')){escolherPeriodo(x.value,st.ate||x.value);return}
 if(x.matches('[data-df="ate"]')){escolherPeriodo(st.dia||x.value,x.value);return}
 if(x.matches('[data-df-gbanco]')){st.gbanco=['lote','falta'].includes(x.value)?x.value:'';render();return}
 if(x.matches('[data-df-pagmodo]')){st.pag=x.value==='fixa'?'fixa':'auto';if(st.pag==='fixa'&&!st.pagData)st.pagData=hoje();render();return}
 if(x.matches('[data-df-pagdata]')){st.pagData=x.value;render();return}
 if(x.matches('[data-df-ag="ligada"]')){const a=salvarAgenda({ligada:x.checked});audit('GNRE automática',x.checked?'ligada: '+resumoAgenda(a)+(a.modo==='enviar'?' (prepara e envia)':' (só prepara)'):'desligada');toast(x.checked?'GNRE automática ligada: '+resumoAgenda(a)+'.':'GNRE automática desligada.');render();return}
 if(x.matches('[data-df-ag="modo"]')){const a=salvarAgenda({modo:x.value==='enviar'?'enviar':'preparar'});audit('GNRE automática',a.modo==='enviar'?'prepara e envia ao portal sozinho':'só prepara os rascunhos');toast(a.modo==='enviar'?'A GNRE automática vai preparar e enviar ao portal sozinha.':'A GNRE automática só vai preparar os rascunhos.');render();return}
 if(x.matches('[data-df-agdia]')){const a0=agendaGnre(fcfg()),d=Number(x.dataset.dfAgdia),dias=x.checked?[...a0.dias,d]:a0.dias.filter(y=>y!==d);const a=salvarAgenda({dias:[...new Set(dias)].sort((p,q)=>p-q)});audit('GNRE automática','agenda: '+resumoAgenda(a));render();return}
 if(x.matches('[data-df-aghora]')){const a0=agendaGnre(fcfg()),h=[...a0.horas];if(HORA_OK.test(x.value)){h[Number(x.dataset.dfAghora)]=x.value;const a=salvarAgenda({horas:h});audit('GNRE automática','agenda: '+resumoAgenda(a))}render();return}
 if(x.matches('[data-df-ufchk]')){const u=x.dataset.dfUfchk;if(x.checked)st.ufs.add(u);else st.ufs.delete(u);st.ufAberto=true;st.sel.clear();render();return}
 if(x.matches('[data-df-uftodas]')){st.ufs.clear();st.ufAberto=true;st.sel.clear();render();return}
 if(x.matches('[data-df="sit"]')){st.sit=x.value;st.sel.clear();render();return}
 if(x.matches('[data-df="plat"]')){st.plat=x.value;st.sel.clear();render();return}
 if(x.matches('[data-df-sel]')){x.checked?st.sel.add(x.dataset.dfSel):st.sel.delete(x.dataset.dfSel);render();return}
 if(x.matches('[data-df-todas]')){const q=st.notas.filter(n=>noDia(n)&&(!st.ufs.size||st.ufs.has(n.uf))&&n.situacao==='pendente');if(x.checked)q.forEach(n=>st.sel.add(n.chave));else st.sel.clear();render();return}
 if(x.matches('[data-df-gsel]')){x.checked?st.gsel.add(x.dataset.dfGsel):st.gsel.delete(x.dataset.dfGsel);render();return}
 if(x.matches('[data-df-em]')){salvarFiscal({emitente:{...(fcfg().emitente||{}),[x.dataset.dfEm]:x.value.trim()}});toast('Salvo.');return}
 const u=x.dataset.dfIe||x.dataset.dfDia||x.dataset.dfFcp;if(u){const D={...duf()},v={...(D[u]||{})};if(x.dataset.dfIe)v.ie=x.value.replace(/[^\dA-Za-z]/g,'');else if(x.dataset.dfDia)v.dia=Number(x.value)||null;else v.fcp_separado=x.checked;
  if(!v.ie&&!v.fcp_separado&&!v.dia)delete D[u];else D[u]=v;salvarFiscal({difal_uf:D});if(x.dataset.dfIe&&window.Cloud?.client)Cloud.client.from('difal_notas').update({situacao:v.ie?'mensal':'pendente',updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).eq('uf',u).eq('situacao',v.ie?'pendente':'mensal').then(()=>recarregar());audit('DIFAL: configuração da UF',`${u} · ${v.ie?'IE '+v.ie:'sem IE'}`);toast(`${u} salvo. ${v.ie?'Notas novas dessa UF entram na apuração mensal.':''}`)}});

// ─── Inscrições estaduais (substituto tributário) — também aparece em Regras fiscais ───
const stIe={novo:false};
const redesenhar=()=>setTimeout(render,0); // depois dos outros tratadores de clique da página
function inscricoesHtml(){const D=duf(),ufEmit=fcfg().uf||'',l=Object.entries(D).filter(([,v])=>v?.ie).sort((a,b)=>a[0].localeCompare(b[0])),usadas=new Set(l.map(([u])=>u)),livres=UFS.filter(u=>u!==ufEmit&&!usadas.has(u));
 return `<p class="caption">Nas UFs em que a empresa é inscrita como substituta tributária, o DIFAL das vendas do mês vira uma guia só, no dia de vencimento da UF. Nas demais, uma GNRE por nota. Em "Vale desde", a data em que a inscrição passou a valer: as notas anteriores seguem com GNRE por nota. Marque "FCP separado" se a UF exigir o FCP na receita 100129.</p>
 <div class="tablewrap"><table><thead><tr><th>Estado</th><th>Inscrição estadual</th><th>Vale desde</th><th class="num">Dia do vencimento</th><th>FCP separado</th><th></th></tr></thead><tbody>
 ${l.map(([u,v])=>`<tr><td><strong>${u}</strong></td><td><input class="ufin" data-ie-campo="ie" data-ie-uf="${u}" value="${esc(v.ie)}" style="width:170px" aria-label="Inscrição estadual ${u}"></td><td><input class="ufin" type="date" data-ie-campo="desde" data-ie-uf="${u}" value="${esc(v.desde||'')}" title="Notas emitidas antes desta data seguem com GNRE por nota. Em branco: todas as notas sem guia entram na apuração." aria-label="Inscrição de ${u} vale desde"></td><td class="num"><input class="ufin" type="number" min="1" max="31" data-ie-campo="dia" data-ie-uf="${u}" value="${esc(v.dia||'')}" placeholder="10" style="width:70px" aria-label="Dia do vencimento ${u}"></td><td><input type="checkbox" class="check" data-ie-campo="fcp" data-ie-uf="${u}" ${v.fcp_separado?'checked':''} aria-label="FCP separado ${u}"></td><td><button class="small quiet" data-ie-remover="${u}" title="Remover inscrição de ${u}">${icon('x')}</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">Nenhuma inscrição cadastrada: o DIFAL é pago por nota em todas as UFs.</td></tr>'}
 ${stIe.novo?`<tr><td><select id="ieNovoUf">${livres.map(u=>`<option>${u}</option>`).join('')}</select></td><td><input id="ieNovoNum" class="ufin" placeholder="Número da inscrição" style="width:170px"></td><td><input id="ieNovoDesde" class="ufin" type="date" value="${new Date(Date.now()-3*36e5).toISOString().slice(0,10)}" aria-label="Vale desde"></td><td class="num"><input id="ieNovoDia" class="ufin" type="number" min="1" max="31" placeholder="10" style="width:70px"></td><td><input id="ieNovoFcp" type="checkbox" class="check"></td><td><button class="small primary" data-ie-salvar>Salvar</button> <button class="small quiet" data-ie-cancelar>Cancelar</button></td></tr>`:''}
 </tbody></table></div>${stIe.novo||!pode()?'':`<button class="small" data-ie-add style="margin-top:8px">${icon('plus')} Adicionar outra inscrição</button>`}`}
function gravarIe(u,v,antes){const D={...duf()};if(v)D[u]=v;else delete D[u];salvarFiscal({difal_uf:D});
 /* Reclassifica só notas sem guia: com inscrição, as de "vale desde" em diante vão para a apuração mensal e as anteriores voltam para GNRE por nota. */
 const tinha=!!antes?.ie,tem=!!v?.ie;if((tinha!==tem||(tem&&(antes?.desde||'')!==(v.desde||'')))&&window.Cloud?.client)try{const agora=new Date().toISOString(),up=(para,de)=>Cloud.client.from('difal_notas').update({situacao:para,updated_at:agora}).eq('workspace_id',Cloud.ws).eq('uf',u).eq('situacao',de).is('guia_id',null),ops=[];
  if(tem){let a=up('mensal','pendente');if(v.desde)a=a.gte('emissao',v.desde);ops.push(a);if(v.desde)ops.push(up('pendente','mensal').lt('emissao',v.desde))}else ops.push(up('pendente','mensal'));
  Promise.all(ops).then(()=>{if(page==='difal')recarregar()},()=>{})}catch(e){console.warn('DIFAL: notas não reclassificadas',e)}
 audit('Inscrição estadual (substituto tributário)',`${u} · ${v?.ie?'IE '+v.ie+(v.desde?' desde '+v.desde.split('-').reverse().join('/'):''):'removida'}`)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ie-add],[data-ie-cancelar],[data-ie-salvar],[data-ie-remover]');if(!b)return;const d=b.dataset;
 if(d.ieAdd!=null){stIe.novo=true;redesenhar();setTimeout(()=>$('#ieNovoNum')?.focus(),30);return}
 if(d.ieCancelar!=null){stIe.novo=false;redesenhar();return}
 if(d.ieSalvar!=null){const u=$('#ieNovoUf')?.value,ie=String($('#ieNovoNum')?.value||'').replace(/[^\dA-Za-z]/g,'');if(!u||!ie)return toast('Escolha o estado e informe a inscrição.');
  const desde=$('#ieNovoDesde')?.value||null;gravarIe(u,{ie,desde,dia:Number($('#ieNovoDia')?.value)||null,fcp_separado:!!$('#ieNovoFcp')?.checked},duf()[u]);stIe.novo=false;redesenhar();toast(`Inscrição de ${u} salva. Notas de ${u}${desde?' a partir de '+desde.split('-').reverse().join('/'):''} entram na apuração mensal.`);return}
 if(d.ieRemover){if(b.dataset.conf!=='1'){b.dataset.conf='1';b.textContent='Confirmar';b.classList.add('danger');return}const u=d.ieRemover,antes=duf()[u];gravarIe(u,null,antes);redesenhar();toast(`Inscrição de ${u} removida: o DIFAL de ${u} volta a ser por nota.`)}});
document.addEventListener('change',e=>{const x=e.target.closest('[data-ie-campo]');if(!x)return;const u=x.dataset.ieUf,antes=duf()[u]||{},v={...antes};
 if(x.dataset.ieCampo==='ie'){v.ie=x.value.replace(/[^\dA-Za-z]/g,'');if(!v.ie){x.value=antes.ie||'';return toast('Para tirar a inscrição, use o botão de remover.')}}
 else if(x.dataset.ieCampo==='dia')v.dia=Number(x.value)||null;else if(x.dataset.ieCampo==='desde')v.desde=x.value||null;else v.fcp_separado=x.checked;
 gravarIe(u,v,antes);toast(`${u} salvo.`)});
addPage('difal','guia','DIFAL e GNRE',view,'DIFAL e FCP de cada nota lidos do Bling, guias GNRE por nota ou mensais pelo webservice do portal, e pagamento pelo arquivo do banco.','',()=>{});
window.Difal={carregar,diaUtilSeguinte,pagoMlResumo,pagoMlMarcaveis,PML_ST,conferirUf,conferenciaCsv,restituicoesLista,validarRestituicao,situacaoReenvio,agendaGnre,proximoHorario,SEFAZ_UF,vencimentoGuia,enviarEmBlocos,GNRE_POR_CHAMADA,abrirAba:a=>{if(['notas','guias','naoproc','mensal','conferencia','restituicao','pagoml','lotes','config'].includes(a))st.aba=a},
 carregarDiag:()=>st.diag?Promise.resolve(st.diag):gnre('diagnostico').then(d=>{st.diag=d;return d}).catch(()=>{st.diag={erro:true};return st.diag}),diag:()=>st.diag,definirDiag:d=>{if(d&&typeof d==='object')st.diag=d},inscricoesHtml,dataPagamento,diaUtilSeguinte,valorDoCodigo,faltaNaGuia,avisos:()=>{const p=(st.notas||[]).filter(x=>x.situacao==='pendente');return p.length?[['warn','guia',`${p.length} nota(s) com DIFAL sem guia`,money(p.reduce((s,x)=>s+Number(x.v_difal)+Number(x.v_fcp),0)),'difal']]:[]}};
// Lista de estados: abre/fecha pelo título; clique fora fecha (sem redesenhar a tela).
document.addEventListener('click',e=>{const sum=e.target.closest('.ufsel > summary');if(sum){st.ufAberto=!sum.parentElement.open;return}
 if(st.ufAberto&&!e.target.closest('.ufsel')){st.ufAberto=false;document.querySelectorAll('.ufsel[open]').forEach(d=>d.open=false)}});
// CEP do emitente diferente por estado: só as guias daquela UF usam (ex.: MT exige o CEP do município do emitente).
const cepFmt=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===8?`${d.slice(0,2)}.${d.slice(2,5)}-${d.slice(5)}`:d};
// GNRE automática pela agenda (14/12/2026, pedido do dono): dias da semana, horários e o modo (só preparar, ou preparar
// e enviar ao portal sozinho). Espelho de _shared/gnre_regras.ts › agendaGnre e proximoHorario (o servidor decide).
const AGENDA_PADRAO={ligada:false,modo:'preparar',dias:[0,1,2,3,4,5,6],horas:['06:00']},HORA_OK=/^([01]\d|2[0-3]):[0-5]\d$/;
function agendaGnre(fiscal){const a=fiscal?.gnre_agenda;if(!a||typeof a!=='object')return{...AGENDA_PADRAO,ligada:fiscal?.gnre_auto===true};
 const dias=[...new Set((Array.isArray(a.dias)?a.dias:[]).map(Number).filter(d=>Number.isInteger(d)&&d>=0&&d<=6))].sort((x,y)=>x-y);
 const horas=[...new Set((Array.isArray(a.horas)?a.horas:[]).map(String).filter(h=>HORA_OK.test(h)))].sort().slice(0,12);
 return{ligada:a.ligada===true&&fiscal?.gnre_auto!==false,modo:a.modo==='enviar'?'enviar':'preparar',dias,horas}}
function proximoHorario(a,agoraBR){if(!a.ligada||!a.dias.length||!a.horas.length)return null;
 for(let n=0;n<=7;n++){const d=new Date(agoraBR.getTime()+n*864e5),dia=d.toISOString().slice(0,10);if(!a.dias.includes(d.getUTCDay()))continue;
  const h=a.horas.find(x=>n>0||x>agoraBR.toISOString().slice(11,16));if(h)return`${dia} ${h}`}return null}
const DIAS_SEM=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'],DIAS_LONGO=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const agoraBR=()=>new Date(Date.now()-3*3600e3);
// Rascunho da tela enquanto a pessoa mexe nos horários (o campo de hora vazio não é gravado).
function salvarAgenda(patch){const a={...agendaGnre(fcfg()),...patch};a.horas=[...new Set(a.horas.filter(h=>HORA_OK.test(h)))].sort().slice(0,12);
 salvarFiscal({gnre_agenda:{ligada:a.ligada,modo:a.modo,dias:a.dias,horas:a.horas},gnre_auto:a.ligada});return a}
function resumoAgenda(a){if(!a.dias.length||!a.horas.length)return'Escolha ao menos um dia e um horário.';
 const d=a.dias.length===7?'todo dia':(a.dias.join()==='1,2,3,4,5'?'de segunda a sexta':a.dias.map(x=>DIAS_LONGO[x]).join(', '));
 const hx=h=>h.endsWith(':00')?Number(h.slice(0,2))+' h':h;return`${d}, às ${a.horas.map(hx).join(', ').replace(/, ([^,]*)$/,' e $1')}`}
function autoHtml(){const a=agendaGnre(fcfg()),dis=pode()?'':'disabled',prox=proximoHorario(a,agoraBR());
 const pr=prox?`${DIAS_LONGO[new Date(prox.slice(0,10)+'T12:00:00Z').getUTCDay()]}, ${prox.slice(8,10)}/${prox.slice(5,7)} às ${prox.slice(11)}`:'';
 return `<section class="card dfagenda"><h3>GNRE automática</h3>
 <label class="check-l"><input type="checkbox" class="check" data-df-ag="ligada" ${a.ligada?'checked':''} ${dis}> Ligar a GNRE automática</label>
 <div class="dfag-bloco ${a.ligada?'':'dfag-off'}">
  <div class="dfag-linha"><b>O que fazer</b>
   <label class="check-l"><input type="radio" name="dfagmodo" value="enviar" data-df-ag="modo" ${a.modo==='enviar'?'checked':''} ${dis}> Preparar e enviar ao Portal GNRE sozinho <span class="caption">(o que sair vai ao contas a pagar; o que o portal recusar fica em Não processados)</span></label>
   <label class="check-l"><input type="radio" name="dfagmodo" value="preparar" data-df-ag="modo" ${a.modo==='preparar'?'checked':''} ${dis}> Só preparar os rascunhos <span class="caption">(eu confiro e envio em Guias)</span></label></div>
  <div class="dfag-linha"><b>Dias</b><div class="dfag-dias">${DIAS_SEM.map((n,i)=>`<label class="dfag-dia ${a.dias.includes(i)?'on':''}"><input type="checkbox" data-df-agdia="${i}" ${a.dias.includes(i)?'checked':''} ${dis}>${n}</label>`).join('')}</div>
   <div class="dfag-atalhos"><button class="small quiet" data-df-agdias="todos" ${dis}>Todos os dias</button><button class="small quiet" data-df-agdias="uteis" ${dis}>Segunda a sexta</button></div></div>
  <div class="dfag-linha"><b>Horários</b><div class="dfag-horas">${a.horas.map((h,i)=>`<span class="dfag-hora"><input type="time" value="${esc(h)}" data-df-aghora="${i}" ${dis}><button class="small quiet" title="Tirar este horário" aria-label="Tirar o horário ${esc(h)}" data-df-aghoradel="${i}" ${dis}>✕</button></span>`).join('')}${a.horas.length<12?`<button class="small quiet" data-df-aghoramais ${dis}>+ horário</button>`:''}</div>
   <div class="dfag-atalhos"><button class="small quiet" data-df-agfreq="1" ${dis}>1 vez ao dia (6 h)</button><button class="small quiet" data-df-agfreq="2" ${dis}>2 vezes (6 h e 14 h)</button><button class="small quiet" data-df-agfreq="3" ${dis}>3 vezes (6 h, 12 h e 18 h)</button><button class="small quiet" data-df-agfreq="h2" ${dis}>A cada 2 h (6 h às 20 h)</button></div></div>
  <p class="dfag-prox">${a.ligada?(prox?`Roda ${esc(resumoAgenda(a))}. <b>Próxima vez: ${esc(pr)}.</b>`:esc(resumoAgenda(a))):'Desligada: nada é preparado nem enviado sozinho.'}</p>
 </div>
 <p class="caption">Em cada horário o Jarvis prepara as guias das notas sem guia dos últimos 7 dias, <b>até ontem</b>: a nota emitida hoje só tem a guia criada no dia seguinte (as notas do Bling são lidas a cada 2 minutos) e avisa no celular e no e-mail (marque “Guias GNRE prontas para enviar” em Alertas e relatórios). No modo de enviar sozinho, manda ao portal em lotes pequenos (os grandes travam “em processamento” no portal), consulta o resultado, lança cada guia emitida no contas a pagar e reenvia sozinho as recusas passageiras; acompanhe no Andamento da GNRE e em Não processados. Pagar continua sendo com você: “Levar para o banco (Itaú)” em Guias e a remessa em Lotes importados. Notas de estados com inscrição seguem na apuração mensal.</p></section>`}
// CEP Emitente (ajustado), 15/12/2026 (pedido do dono: "deixe a opção de incluir e remover"): por UF favorecida, o CEP que
// vai no emitente da guia no lugar do CEP do cadastro (MT ainda não reconhece o CEP atual de Timbó: 89120-000). O
// servidor lê o mesmo gnre_cep_uf (cepEmitenteNaGuia em _shared/gnre_regras.ts).
function cepUfHtml(){const m=fcfg().gnre_cep_uf||{},l=Object.entries(m).sort((a,b)=>a[0].localeCompare(b[0])),livres=UFS.filter(u=>!m[u]&&u!==fcfg().uf);
 return `<section class="card"><h3>CEP Emitente (ajustado)</h3><p class="caption">Nas guias dos estados abaixo, o emitente vai com este CEP no lugar do CEP do Emitente na guia (${esc(cepFmt(fcfg().emitente?.cep))}). Use quando a SEFAZ do estado ainda não reconhece o CEP atual do município (por exemplo, MT com 89.120-000). Os outros estados levam o CEP do cadastro.</p>
 <div class="tablewrap"><table><thead><tr><th>Estado</th><th>CEP na guia</th><th></th></tr></thead><tbody>${l.map(([u,c])=>`<tr><td><strong>${u}</strong></td><td>${esc(cepFmt(c))}</td><td>${pode()?`<button class="small quiet" data-cepuf-tirar="${u}">${icon('x')} Remover</button>`:''}</td></tr>`).join('')||'<tr><td colspan="3" class="caption">Nenhum: todas as guias levam o CEP do cadastro.</td></tr>'}</tbody></table></div>
 ${pode()?`<div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:10px"><div class="field"><label for="dfCepUfUf">Estado</label><select id="dfCepUfUf" data-cepuf-uf>${livres.map(u=>`<option value="${u}">${u}</option>`).join('')}</select></div><div class="field"><label for="dfCepUfCep">CEP na guia</label><input id="dfCepUfCep" data-cepuf-cep inputmode="numeric" maxlength="10" placeholder="00.000-000"></div><button class="small" data-cepuf-incluir>${icon('plus')} Incluir</button></div>`:''}</section>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-df-agdias],[data-df-agfreq],[data-df-aghoradel],[data-df-aghoramais]');if(!b||b.disabled||!pode())return;e.preventDefault();
 const a0=agendaGnre(fcfg()),d=b.dataset;let p=null;
 if(d.dfAgdias)p={dias:d.dfAgdias==='uteis'?[1,2,3,4,5]:[0,1,2,3,4,5,6]};
 else if(d.dfAgfreq)p={horas:{1:['06:00'],2:['06:00','14:00'],3:['06:00','12:00','18:00'],h2:['06:00','08:00','10:00','12:00','14:00','16:00','18:00','20:00']}[d.dfAgfreq]};
 else if(d.dfAghoradel!=null)p={horas:a0.horas.filter((_,i)=>i!==Number(d.dfAghoradel))};
 else if(d.dfAghoramais!=null){const ult=a0.horas.at(-1),n=ult?Math.min(23,Number(ult.slice(0,2))+2):6,h=String(n).padStart(2,'0')+':00';p={horas:a0.horas.includes(h)?[...a0.horas,'23:00']:[...a0.horas,h]}}
 if(!p)return;const a=salvarAgenda(p);audit('GNRE automática','agenda: '+resumoAgenda(a));render()});
document.addEventListener('click',e=>{if(e.target.closest('[data-df-avisosfechar]')){st.avisosGnre=[];render();return}
 if(!pode())return;
 if(e.target.closest('[data-cepuf-incluir]')){const u=String($('[data-cepuf-uf]')?.value||'').toUpperCase(),c=String($('[data-cepuf-cep]')?.value||'').replace(/\D/g,'');
  if(!UFS.includes(u))return toast('Escolha o estado.');if(c.length!==8)return toast('O CEP tem 8 dígitos.');
  salvarFiscal({gnre_cep_uf:{...(fcfg().gnre_cep_uf||{}),[u]:c}});audit('GNRE: CEP Emitente (ajustado)',`${u}: ${cepFmt(c)}`);toast(`${u}: as guias levam o CEP ${cepFmt(c)}.`);render();return}
 const b=e.target.closest('[data-cepuf-tirar]');if(!b)return;const m={...(fcfg().gnre_cep_uf||{})};
 const u=b.dataset.cepufTirar;delete m[u];salvarFiscal({gnre_cep_uf:m});audit('GNRE: CEP Emitente (ajustado)',`${u} removido`);toast(`${u} removido: as guias de ${u} levam o CEP do cadastro.`);render()});
})();
