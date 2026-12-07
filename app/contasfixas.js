// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Financeiro › Contas fixas: despesas e receitas que se repetem todo mês (aluguel, energia, internet, pró-labore,
// contador, sistemas, mensalidades de clientes…). Cada conta fixa é um cadastro (tabela cadastros, tipo 'contafixa');
// o Jarvis gera sozinho o título do mês corrente e do seguinte: a pagar em Contas a pagar (id FIX-<conta>-<AAAA-MM>)
// e a receber em Contas a receber (id fx-<conta>-<AAAA-MM>). O id fixo por mês impede título repetido, mesmo com duas
// pessoas abertas ao mesmo tempo; antes de criar, confere no servidor o que já existe (a cópia local pode ser antiga).
// Conta de valor variável (energia, água): o título nasce com o valor ESTIMADO (média dos últimos meses), marcado como
// estimado até alguém informar o valor real ou o boleto chegar (e-mail, DDA, SEFAZ) — aí o Jarvis sugere trocar.
// Também sugere contas fixas a partir das saídas que se repetem no extrato. Nada é pago ou baixado sozinho.
(()=>{
Object.assign(paths,{repeat:'M17 2l4 4-4 4 M3 11V9a3 3 0 0 1 3-3h15 M7 22l-4-4 4-4 M21 13v2a3 3 0 0 1-3 3H3'});
const hoje=()=>new Date().toLocaleDateString('sv-SE');
const mesAtual=()=>hoje().slice(0,7);
const somaMes=(ym,n)=>{const [a,m]=ym.split('-').map(Number),d=new Date(Date.UTC(a,m-1+n,1));return d.toISOString().slice(0,7)};
const ultimoDia=ym=>{const [a,m]=ym.split('-').map(Number);return new Date(Date.UTC(a,m,0)).getUTCDate()};
const somaDias=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const dBR=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const mesBR=ym=>{const s=new Date(ym+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'short',year:'numeric'}).replace('.','').replace(' de ','/');return s.charAt(0).toUpperCase()+s.slice(1)};
const dig=s=>String(s||'').replace(/\D/g,'');
const num=v=>window.TableImport?.num?TableImport.num(v):Number(String(v??'').replace(/\./g,'').replace(',','.'))||0;
const r2=v=>Math.round((Number(v)||0)*100)/100;
// Dia útil (fins de semana e feriados nacionais, como na GNRE).
function pascoa(ano){const a=ano%19,b=Math.floor(ano/100),c=ano%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1;return `${ano}-${String(mes).padStart(2,'0')}-${String(dia).padStart(2,'0')}`}
const feriado=iso=>{const p=pascoa(Number(iso.slice(0,4)));return ['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].includes(iso.slice(5,10))||[-48,-47,-2,60].some(n=>somaDias(p,n)===iso)};
const diaUtil=iso=>{const w=new Date(iso+'T12:00:00Z').getUTCDay();return w!==0&&w!==6&&!feriado(iso)};
function ajustar(iso,modo){if(modo==='manter')return iso;let d=iso;while(!diaUtil(d))d=somaDias(d,modo==='antes'?-1:1);return d}
const vencimentoDe=(c,ym)=>ajustar(`${ym}-${String(Math.min(Math.max(1,Number(c.dados.dia)||1),ultimoDia(ym))).padStart(2,'0')}`,c.dados.ajuste||'depois');

const CF=()=>(db.cadastros||(db.cadastros=[])).filter(c=>c.tipo==='contafixa');
const ativas=()=>CF().filter(c=>c.ativo!==false);
const P=()=>db.payables||(db.payables=[]);
const R=()=>window.VendaDireta?.titulos?.()||[];
const lado=c=>c.dados.lado==='receber'?'receber':'pagar';
const idTitulo=(c,ym)=>lado(c)==='receber'?`fx-${c.id}-${ym}`:`FIX-${c.id}-${ym}`;
// Título → conta fixa e mês (o id do cadastro tem hífens: o mês é sempre o fim do id).
function deTitulo(t){const id=String(t?.id||'');const m=/^(?:FIX|fx)-(.+)-(\d{4}-\d{2})$/.exec(id);if(!m)return null;const c=CF().find(x=>x.id===m[1]);return c?{c,ym:m[2]}:{c:null,ym:m[2]}}
const tituloDoMes=(c,ym)=>lado(c)==='receber'?R().find(r=>r.id===idTitulo(c,ym)):P().find(t=>t.id===idTitulo(c,ym));
const pago=t=>lado2(t)==='receber'?['recebido'].includes(t.status):t.status==='pago';
const lado2=t=>String(t.id).startsWith('fx-')?'receber':'pagar';
const saldoT=t=>lado2(t)==='receber'?r2(Number(t.valor)-Number(t.valor_recebido||0)):r2(Math.max(0,t.valor+(t.juros||0)-(t.desconto||0)-(t.valorPago||0)));
// Estimado: título de conta variável ainda com o valor que o Jarvis calculou (mudou o valor ou pagou = confirmado).
function estimado(t){if(!t||t.status==='cancelado'||pago(t)||Number(t.valorPago||t.valor_recebido||0)>0)return false;const x=deTitulo(t);const e=x?.c?.dados?.estimados?.[x.ym];return e!=null&&Math.abs(Number(t.valor)-Number(e))<0.005}
const pode=()=>(window.Acesso?window.Acesso.permite(['owner','member','financeiro'],['financeiro:w']):true)&&!window.Perfis?.somenteLeitura?.('fixas');
const gravarCad=c=>{c.dados={...c.dados};save()};

// Valor do mês: o fixo; na variável, a média dos últimos 3 meses já confirmados (pago ou valor informado).
function valorPara(c,ym){const d=c.dados;if(!d.variavel)return r2(d.valor);
 const lista=(lado(c)==='receber'?R():P()).filter(t=>{const x=deTitulo(t);return x?.c?.id===c.id&&x.ym<ym&&t.status!=='cancelado'&&!estimado(t)}).sort((a,b)=>String(b.id).localeCompare(String(a.id))).slice(0,3);
 const vals=lista.map(t=>Number(t.valorPago||t.valor_recebido)||Number(t.valor)).filter(v=>v>0);return vals.length?r2(vals.reduce((s,v)=>s+v,0)/vals.length):r2(d.valor)}
// Meses a gerar: do início (ou do mês atual, o que vier depois) até o mês seguinte, respeitando o fim.
function meses(c){const d=c.dados,atual=mesAtual(),ate=somaMes(atual,1);let m=d.inicio&&d.inicio>atual?d.inicio:atual;const out=[];
 while(m<=ate&&(!d.fim||m<=d.fim)){out.push(m);m=somaMes(m,1)}return out}

// ─── Geração dos títulos ───
let gerando=false,ultima=0,wsUltima=null;
async function gerar({forcar=false}={}){
 if(gerando||!window.Cloud?.client||!Cloud.ws||!pode())return 0;
 if(!forcar&&wsUltima===Cloud.ws&&Date.now()-ultima<30*60e3)return 0;
 const cs=ativas();if(!cs.length){ultima=Date.now();wsUltima=Cloud.ws;return 0}
 gerando=true;let n=0;
 try{const alvo=cs.flatMap(c=>meses(c).map(ym=>({c,ym,id:idTitulo(c,ym)})));if(!alvo.length)return 0;
  const existe=new Set(P().map(t=>t.id));
  for(const [tab,ids] of [['payables',alvo.filter(a=>lado(a.c)==='pagar').map(a=>a.id)],['recebiveis',alvo.filter(a=>lado(a.c)==='receber').map(a=>a.id)]]){
   for(let i=0;i<ids.length;i+=200){if(!ids.length)break;const {data,error}=await Cloud.client.from(tab).select('id').eq('workspace_id',Cloud.ws).in('id',ids.slice(i,i+200));if(error)throw error;(data||[]).forEach(r=>existe.add(r.id))}}
  const criados=[],recebiveis=[];
  for(const a of alvo){if(existe.has(a.id))continue;const d=a.c.dados,v=valorPara(a.c,a.ym),venc=vencimentoDe(a.c,a.ym);if(!(v>0))continue;
   if(d.variavel){d.estimados={...(d.estimados||{}),[a.ym]:v};gravarCad(a.c)}
   if(lado(a.c)==='receber'){recebiveis.push({id:a.id,origem:'recorrente',referencia:a.c.id,cliente:d.parte||d.nome,cliente_doc:d.doc||null,descricao:`${d.nome} · ${mesBR(a.ym)}`,documento:null,parcela:1,parcelas:1,emissao:hoje(),vencimento:venc,valor:v,valor_recebido:0,status:'aberto',categoria:d.categoria||'Outras receitas',conta:d.conta||null,observacao:d.observacao||null})}
   else{const t={id:a.id,origem:'recorrente',fornecedor:d.parte||d.nome,fornecedorDoc:d.doc||'',descricao:`${d.nome} · ${mesBR(a.ym)}`,documento:'',categoria:d.categoria||'',centroCusto:d.centroCusto||'',conta:d.conta||'',observacao:d.observacao||'',valor:v,vencimento:venc,emissao:hoje(),parcela:1,parcelas:1,juros:0,desconto:0,valorPago:0,status:'aberto',createdBy:'Contas fixas'};
    P().push(window.Pagamentos?.marcar?Pagamentos.marcar(t):t)}
   criados.push(`${d.nome} ${mesBR(a.ym)} ${money(v)}${d.variavel?' (estimado)':''}`);n++}
  if(recebiveis.length){const agora=new Date().toISOString();const {error}=await Cloud.client.from('recebiveis').upsert(recebiveis.map(r=>({...r,workspace_id:Cloud.ws,updated_at:agora})),{onConflict:'workspace_id,id',ignoreDuplicates:true});if(error)throw error;window.VendaDireta?.carregar?.()}
  if(n)audit('Contas fixas: títulos do mês gerados',criados.slice(0,10).join(' · ')+(criados.length>10?` · +${criados.length-10}`:''))}
 catch(e){console.warn('Contas fixas:',e);if(forcar)toast('Contas fixas: '+(e.message||e))}
 finally{gerando=false;ultima=Date.now();wsUltima=Cloud.ws}
 if(n&&['pagar','fixas','receber','agenda'].includes(page))render();return n}
// Gera sozinho: ao abrir o Jarvis (depois que os dados chegam) e de meia em meia hora enquanto estiver aberto.
setInterval(()=>{if(window.Cloud?.ws&&Cloud.state&&Cloud.state!=='loading'&&(db.cadastros||[]).some(c=>c.tipo==='contafixa'))gerar()},60e3);

// ─── Boleto que chegou para uma conta fixa (e-mail, DDA, SEFAZ, nota de entrada) ───
const nomeN=s=>normalized(String(s||'')).replace(/\b(ltda|me|epp|eireli|s\/?a|sa|cia|comercio|servicos)\b/g,' ').replace(/\s+/g,' ').trim();
function bate(c,t){const d=c.dados,da=dig(d.doc),db_=dig(t.fornecedorDoc);if(da&&db_)return da===db_;const a=nomeN(d.parte),b=nomeN(t.fornecedor);return a.length>=5&&b.length>=5&&(a.includes(b)||b.includes(a))}
function boletosChegaram(){const cfg=config(),out=[];
 const fixos=P().filter(t=>String(t.id).startsWith('FIX-')&&t.status!=='cancelado'&&t.status!=='pago'&&!(t.valorPago>0));
 const novos=P().filter(t=>['email','dda','sefaz','nfe'].includes(t.origem)&&!['cancelado'].includes(t.status)&&!(cfg.ignorados||[]).includes(t.id));
 for(const f of fixos){const x=deTitulo(f);if(!x?.c||x.c.ativo===false)continue;const ym=x.ym;
  const b=novos.find(t=>t.vencimento?.slice(0,7)===ym&&bate(x.c,t)&&!out.some(o=>o.boleto.id===t.id));if(b)out.push({fixo:f,boleto:b,c:x.c,ym})}
 return out}
function usarBoleto(fixoId,boletoId){const f=P().find(t=>t.id===fixoId),b=P().find(t=>t.id===boletoId);if(!f||!b)return;const x=deTitulo(f);
 f.status='cancelado';f.observacao=[f.observacao,`Substituído pelo boleto que chegou (${b.origem==='email'?'e-mail':b.origem==='dda'?'DDA':b.origem==='sefaz'?'SEFAZ':'nota de entrada'}) de ${money(b.valor)}, venc. ${dBR(b.vencimento)}.`].filter(Boolean).join(' ');
 if(!b.categoria&&x?.c?.dados.categoria)b.categoria=x.c.dados.categoria;if(!b.centroCusto&&x?.c?.dados.centroCusto)b.centroCusto=x.c.dados.centroCusto;
 if(x?.c?.dados?.estimados?.[x.ym]!=null){const e={...x.c.dados.estimados};delete e[x.ym];x.c.dados.estimados=e;gravarCad(x.c)}
 audit('Conta fixa: boleto no lugar do lançamento do mês',`${x?.c?.dados.nome||f.descricao} · ${mesBR(x?.ym||'')} · ${money(f.valor)} → ${money(b.valor)}`);render();toast('Pronto: vale o boleto que chegou; o lançamento da conta fixa foi cancelado.')}

// ─── Sugestões do extrato: saídas que se repetem em 3 ou mais dos últimos 6 meses ───
const ORIGEM_NAO_FIXA=['nfe','sefaz','dda','email','gnre','folha'];
function chaveExtrato(s){return normalized(String(s||'')).replace(/[0-9]+/g,' ').replace(/\b(pix|ted|doc|pagto|pagamento|pag|boleto|debito|deb|aut|autom|automatico|envio|enviado|transf|compra|cartao|tit|titulo|cobranca)\b/g,' ').replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim().split(' ').filter(w=>w.length>2).slice(0,3).join(' ')}
function sugestoes(){const cfg=config(),ini=somaMes(mesAtual(),-6)+'-01',grupos=new Map(),pagos=new Map(P().map(t=>[t.id,t]));
 for(const t of db.bankTx||[]){if(!(t.valor<0)||!t.data||t.data<ini)continue;if(/transf|aplica|resgate|entre contas|invest/i.test(t.descricao||''))continue;
  const vid=t.vinculo?.tipo==='payable'?(t.vinculo.id||t.vinculo.ids?.[0]):null,pt=vid&&pagos.get(vid);if(pt&&(String(pt.id).startsWith('FIX-')||ORIGEM_NAO_FIXA.includes(pt.origem)))continue;
  const k=chaveExtrato(t.descricao);if(k.length<4)continue;const g=grupos.get(k)||{k,tx:[]};g.tx.push(t);grupos.set(k,g)}
 const ja=ativas().filter(c=>lado(c)==='pagar').map(c=>[chaveExtrato(c.dados.nome),chaveExtrato(c.dados.parte)]).flat().filter(Boolean);
 const med=l=>{const s=[...l].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2};
 return [...grupos.values()].map(g=>{const ms=new Set(g.tx.map(t=>t.data.slice(0,7)));const vs=g.tx.map(t=>-t.valor),m=med(vs);
  return {k:g.k,meses:ms.size,valor:r2(m),variavel:m>0&&(Math.max(...vs)-Math.min(...vs))/m>0.05,dia:Math.round(med(g.tx.map(t=>Number(t.data.slice(8,10))))),nome:g.k.split(' ').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' '),exemplo:String(g.tx.sort((a,b)=>b.data.localeCompare(a.data))[0].descricao||'').replace(/\s+/g,' ').trim().slice(0,70),n:g.tx.length}})
  .filter(s=>s.meses>=3&&s.n<=s.meses*2&&s.valor>=10&&!ja.some(j=>j&&(j.includes(s.k)||s.k.includes(j)))&&!(cfg.ignorarSug||[]).includes(s.k)).sort((a,b)=>b.valor-a.valor).slice(0,8)}
// Preferências da tela (sugestões e boletos descartados): um cadastro só, da empresa.
function config(){return (db.cadastros||[]).find(c=>c.id==='contafixa-config')?.dados||{}}
function gravarConfig(m){const l=db.cadastros||(db.cadastros=[]);let c=l.find(x=>x.id==='contafixa-config');if(!c){c={id:'contafixa-config',tipo:'contafixa_cfg',dados:{},ativo:true};l.push(c)}c.dados={...c.dados,...m};save()}

// ─── Tela ───
const st={aba:'pagar'};
window.Reiniciar?.registrar(st,['aba']);
const CATS_RECEITA=['Mensalidades','Aluguéis recebidos','Serviços prestados','Outras receitas'];
function categorias(l){if(l==='receber')return [...new Set([...CATS_RECEITA,...R().map(r=>r.categoria).filter(Boolean)])];const cad=(db.cadastros||[]).filter(c=>c.tipo==='cat'&&c.ativo!==false).map(c=>c.dados.nome);
 return [...new Set([...(cad.length?cad:['Aluguel','Água, luz e internet','Pró-labore','Salários e encargos','Impostos e taxas','Serviços de terceiros','Contabilidade','Sistemas e softwares','Tarifas bancárias','Empréstimos e juros','Marketing e anúncios','Outras despesas']),...P().map(t=>t.categoria).filter(Boolean)])]}
const contasBanco=()=>[...new Set((db.bankAccounts||[]).filter(a=>a.ativo!==false).map(a=>a.nome).filter(Boolean))];
function situacaoMes(c,ym){const t=tituloDoMes(c,ym);if(!t)return {txt:meses(c).includes(ym)?'A gerar':'—',tom:''};
 if(t.status==='cancelado')return {t,txt:'Cancelado',tom:''};if(pago(t))return {t,txt:lado(c)==='receber'?'Recebido':'Pago',tom:'ok'};
 if(estimado(t))return {t,txt:'Valor estimado',tom:'warn'};return {t,txt:t.vencimento<hoje()?'Vencido':'Em aberto',tom:t.vencimento<hoje()?'bad':'info'}}
function view(){const l=CF().filter(c=>lado(c)===st.aba).sort((a,b)=>(a.ativo===false)-(b.ativo===false)||(Number(a.dados.dia)||0)-(Number(b.dados.dia)||0)),at=l.filter(c=>c.ativo!==false),ym=mesAtual(),prox=somaMes(ym,1);
 const total=at.reduce((s,c)=>s+valorPara(c,ym),0),varPend=at.filter(c=>estimado(tituloDoMes(c,ym))||estimado(tituloDoMes(c,prox))),bol=st.aba==='pagar'?boletosChegaram():[],sug=st.aba==='pagar'?sugestoes():[];
 const ehP=st.aba==='pagar';
 return `<div class="crmbar"><div class="segtabs">${[['pagar','Despesas fixas'],['receber','Receitas fixas']].map(([k,t])=>`<button class="${st.aba===k?'active':''}" data-cf-aba="${k}">${t}</button>`).join('')}</div><div style="flex:1"></div>${pode()?`<button class="small" data-cf-gerar title="Confere e gera agora os títulos do mês atual e do próximo">${icon('refresh')} Gerar títulos agora</button><button class="primary small" data-cf-nova>${icon('plus')} Nova ${ehP?'despesa':'receita'} fixa</button>`:''}</div>
 <p class="caption" style="margin:-4px 0 12px">Cadastre uma vez e o Jarvis lança sozinho o título de cada mês em ${ehP?'Contas a pagar':'Contas a receber'} (o do mês atual e o do próximo). Contas de valor variável entram com o valor estimado pela média dos últimos meses, até você informar o valor real ou o boleto chegar. O pagamento continua sendo seu.</p>
 <div class="grid kpis4"><div class="card kpi"><span class="kpil">${ehP?'Despesas':'Receitas'} fixas por mês</span><span class="kpiv">${money(r2(total))}</span><span class="kpis">${at.length} ativa(s)</span></div>
 <div class="card kpi"><span class="kpil">Valor a confirmar</span><span class="kpiv ${varPend.length?'gold':''}">${varPend.length}</span><span class="kpis">conta(s) variável(is) com valor estimado</span></div>
 <div class="card kpi"><span class="kpil">Em aberto em ${mesBR(ym)}</span><span class="kpiv">${money(r2(at.map(c=>tituloDoMes(c,ym)).filter(t=>t&&t.status!=='cancelado'&&!pago(t)).reduce((s,t)=>s+saldoT(t),0)))}</span><span class="kpis">títulos das contas fixas</span></div>
 <div class="card kpi"><span class="kpil">${mesBR(prox)}</span><span class="kpiv">${money(r2(at.reduce((s,c)=>s+(meses(c).includes(prox)?valorPara(c,prox):0),0)))}</span><span class="kpis">previsto para o próximo mês</span></div></div>
 ${bol.length?`<section class="card" style="margin-bottom:12px"><h3>${icon('receipt')} Boletos que chegaram para contas fixas</h3><p class="caption">O boleto de uma conta fixa chegou (e-mail, DDA, SEFAZ ou nota de entrada). Use o boleto e o lançamento automático do mês é cancelado, para não pagar duas vezes.</p>
  <div class="tablewrap"><table><thead><tr><th>Conta fixa</th><th>Lançado pelo Jarvis</th><th>Boleto que chegou</th><th></th></tr></thead><tbody>${bol.map(x=>`<tr><td><strong>${esc(x.c.dados.nome)}</strong><br><span class="caption">${mesBR(x.ym)}</span></td><td>${money(x.fixo.valor)}${estimado(x.fixo)?' <span class="badge warn">estimado</span>':''}<br><span class="caption">venc. ${dBR(x.fixo.vencimento)}</span></td><td><strong>${money(x.boleto.valor)}</strong> · ${esc(x.boleto.fornecedor||'')}<br><span class="caption">venc. ${dBR(x.boleto.vencimento)}${x.boleto.linhaDigitavel?' · com linha digitável':''}</span></td><td>${pode()?`<div class="row" style="gap:6px;justify-content:flex-end"><button class="small primary" data-cf-usarboleto="${esc(x.fixo.id)}|${esc(x.boleto.id)}">Usar o boleto</button><button class="small quiet" data-cf-ignorarboleto="${esc(x.boleto.id)}">Não é desta conta</button></div>`:''}</td></tr>`).join('')}</tbody></table></div></section>`:''}
 <div class="tablebox"><div class="tablewrap"><table><thead><tr><th>Conta</th><th>${ehP?'Fornecedor':'Cliente'}</th><th>Categoria</th><th class="num">Dia</th><th class="num">Valor</th><th>${mesBR(ym)}</th><th>${mesBR(prox)}</th><th></th></tr></thead><tbody>
 ${l.map(c=>{const d=c.dados,a=situacaoMes(c,ym),b=situacaoMes(c,prox),cel=s=>s.t?`<span class="badge ${s.tom}">${s.txt}</span><br><span class="caption">${money(s.t.valor)} · ${dBR(s.t.vencimento)}</span>${estimado(s.t)&&pode()?`<br><button class="small" data-cf-valor="${esc(s.t.id)}">Informar valor</button> <button class="small quiet" data-cf-confirmar="${esc(s.t.id)}" title="O valor estimado é o valor certo">Confirmar</button>`:''}`:`<span class="caption">${s.txt}</span>`;
  return `<tr class="${c.ativo===false?'muted':''}"><td><strong>${esc(d.nome)}</strong>${d.variavel?' <span class="badge info" title="Valor muda todo mês: entra estimado">variável</span>':''}${c.ativo===false?' <span class="badge">encerrada</span>':''}${d.fim?`<br><span class="caption">até ${mesBR(d.fim)}</span>`:''}</td><td>${esc(d.parte||'—')}${d.doc?`<br><span class="caption">${esc(d.doc)}</span>`:''}</td><td class="caption">${esc(d.categoria||'—')}</td><td class="num">${esc(d.dia||'')}</td><td class="num">${d.variavel?`~${money(valorPara(c,ym))}`:money(d.valor)}</td><td>${c.ativo===false?'':cel(a)}</td><td>${c.ativo===false?'':cel(b)}</td><td>${pode()?`<button class="small quiet" data-cf-editar="${esc(c.id)}">Editar</button>`:''}</td></tr>`}).join('')||`<tr><td colspan="8" class="empty">Nenhuma ${ehP?'despesa':'receita'} fixa cadastrada. ${pode()?`<button class="small primary" data-cf-nova>${icon('plus')} Cadastrar a primeira</button>`:''}</td></tr>`}</tbody></table></div></div>
 ${sug.length&&pode()?`<section class="card" style="margin-top:12px"><h3>${icon('spark')} Parecem contas fixas (pelo extrato)</h3><p class="caption">Saídas que se repetem em 3 ou mais dos últimos 6 meses e ainda não são uma conta fixa. Cadastre e o Jarvis passa a lançar todo mês.</p>
  <div class="tablewrap"><table><thead><tr><th>No extrato</th><th class="num">Meses</th><th class="num">Dia (médio)</th><th class="num">Valor (mediana)</th><th></th></tr></thead><tbody>${sug.map(s=>`<tr><td><strong>${esc(s.nome)}</strong>${s.variavel?' <span class="badge info">varia</span>':''}<br><span class="caption">${esc(s.exemplo)}</span></td><td class="num">${s.meses}</td><td class="num">${s.dia}</td><td class="num">${money(s.valor)}</td><td><div class="row" style="gap:6px;justify-content:flex-end"><button class="small primary" data-cf-sug="${esc(s.k)}">Cadastrar</button><button class="small quiet" data-cf-sugnao="${esc(s.k)}">Não é fixa</button></div></td></tr>`).join('')}</tbody></table></div></section>`:''}`}

function form(c,pre={}){const d=c?.dados||{lado:st.aba,dia:10,ajuste:'depois',inicio:mesAtual(),...pre},l=d.lado||'pagar',bancos=contasBanco(),partes=[...new Set((l==='receber'?R().map(r=>r.cliente):P().map(t=>t.fornecedor)).filter(Boolean))].slice(0,300);
 return `<div class="grid two" style="gap:0 16px">
 <div><label for="cfLado">Tipo</label><select id="cfLado" style="width:100%" ${c?'disabled':''}><option value="pagar" ${l==='pagar'?'selected':''}>Despesa (a pagar)</option><option value="receber" ${l==='receber'?'selected':''}>Receita (a receber)</option></select></div>
 <div><label for="cfNome">Nome da conta</label><input id="cfNome" value="${esc(d.nome||'')}" placeholder="Ex.: Aluguel do galpão, Energia, Contador" style="width:100%"></div>
 <div><label for="cfParte">${l==='receber'?'Cliente':'Fornecedor'}</label><input id="cfParte" value="${esc(d.parte||'')}" list="cfPartes" style="width:100%"><datalist id="cfPartes">${partes.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="cfDoc">CNPJ/CPF</label><input id="cfDoc" value="${esc(d.doc||'')}" style="width:100%" placeholder="ajuda a reconhecer o boleto quando chegar"></div>
 <div><label for="cfCat">Categoria</label><input id="cfCat" value="${esc(d.categoria||'')}" list="cfCats" style="width:100%"><datalist id="cfCats">${categorias(l).map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="cfCC">Centro de custo</label><input id="cfCC" value="${esc(d.centroCusto||'')}" style="width:100%" placeholder="opcional"></div>
 <div><label for="cfValor">${d.variavel?'Valor de referência':'Valor por mês'}</label><input id="cfValor" inputmode="decimal" value="${d.valor!=null&&d.valor!==''?String(d.valor).replace('.',','):''}" style="width:100%"></div>
 <div><label for="cfDia">Dia do vencimento</label><input id="cfDia" type="number" min="1" max="31" value="${esc(d.dia||'')}" style="width:100%"></div>
 <div style="grid-column:1/-1"><label class="check-l" style="margin-top:8px"><input type="checkbox" class="check" id="cfVar" ${d.variavel?'checked':''}> O valor muda todo mês (energia, água, telefone…): lançar com o valor estimado pela média dos últimos meses e pedir o valor real</label></div>
 <div><label for="cfAjuste">Se cair em fim de semana ou feriado</label><select id="cfAjuste" style="width:100%">${[['depois','Vence no dia útil seguinte'],['antes','Vence no dia útil anterior'],['manter','Manter a data']].map(([k,t])=>`<option value="${k}" ${(d.ajuste||'depois')===k?'selected':''}>${t}</option>`).join('')}</select></div>
 <div><label for="cfConta">Conta bancária</label><input id="cfConta" value="${esc(d.conta||'')}" list="cfContas" style="width:100%" placeholder="opcional"><datalist id="cfContas">${bancos.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
 <div><label for="cfIni">Começa em</label><input id="cfIni" type="month" value="${esc(d.inicio||mesAtual())}" style="width:100%"></div>
 <div><label for="cfFim">Termina em <span class="caption">(em branco: sem fim)</span></label><input id="cfFim" type="month" value="${esc(d.fim||'')}" style="width:100%"></div></div>
 <label for="cfObs">Observação</label><textarea id="cfObs" style="min-height:50px">${esc(d.observacao||'')}</textarea>
 ${c?`<label class="check-l" style="margin-top:8px"><input type="checkbox" class="check" id="cfAplicar" checked> Aplicar as mudanças aos títulos em aberto já gerados desta conta (valor, vencimento, categoria)</label>`:''}`}
function lerForm(){return {lado:$('#cfLado').value,nome:$('#cfNome').value.trim(),parte:$('#cfParte').value.trim(),doc:$('#cfDoc').value.trim(),categoria:$('#cfCat').value.trim(),centroCusto:$('#cfCC').value.trim(),valor:r2(num($('#cfValor').value)),dia:Math.min(31,Math.max(1,parseInt($('#cfDia').value)||0)),variavel:$('#cfVar').checked,ajuste:$('#cfAjuste').value,conta:$('#cfConta').value.trim(),inicio:$('#cfIni').value||mesAtual(),fim:$('#cfFim').value||null,observacao:$('#cfObs').value.trim()}}
function abrir(id,pre){const c=id?CF().find(x=>x.id===id):null;
 modal(c?`Conta fixa · ${esc(c.dados.nome)}`:'Nova conta fixa',`${form(c,pre)}<div class="modalfoot" style="justify-content:space-between"><div class="row">${c?(c.ativo===false?`<button class="quiet" data-cf-reativar="${esc(c.id)}">Reativar</button>`:`<button class="quiet" data-cf-encerrar="${esc(c.id)}">Encerrar</button>`):''}</div><div class="row"><button data-action="close">Cancelar</button><button class="primary" data-cf-salvar="${esc(c?.id||'')}">${icon('check')} Salvar</button></div></div>`)}
async function salvar(id){const f=lerForm();if(!f.nome)return toast('Informe o nome da conta.');if(!(f.valor>0))return toast(f.variavel?'Informe um valor de referência (a média de um mês normal).':'Informe o valor por mês.');if(!f.dia)return toast('Informe o dia do vencimento.');if(f.fim&&f.fim<f.inicio)return toast('O fim vem antes do início.');
 const l=db.cadastros||(db.cadastros=[]);let c=id?l.find(x=>x.id===id):null;
 if(c){const aplicar=$('#cfAplicar')?.checked;c.dados={...c.dados,...f,lado:c.dados.lado};
  if(aplicar){let n=0;for(const ym of meses(c)){const t=tituloDoMes(c,ym);if(!t||t.status==='cancelado'||pago(t)||Number(t.valorPago||t.valor_recebido||0)>0)continue;const eraEst=estimado(t);
    // Variável: o estimado é recalculado; o valor que alguém já informou fica. Fixa: vale o valor novo.
    const est={...(c.dados.estimados||{})};delete est[ym];c.dados.estimados=est;const v=f.variavel?(eraEst?valorPara(c,ym):Number(t.valor)):f.valor,venc=vencimentoDe(c,ym);
    if(f.variavel&&eraEst)c.dados.estimados={...est,[ym]:v};
    if(lado(c)==='receber'){const {error}=await Cloud.client.from('recebiveis').update({valor:v,vencimento:venc,categoria:f.categoria||null,cliente:f.parte||f.nome,cliente_doc:f.doc||null,conta:f.conta||null,updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).eq('id',t.id);if(error)throw error}
    else Object.assign(t,{valor:v,vencimento:venc,categoria:f.categoria,centroCusto:f.centroCusto,fornecedor:f.parte||f.nome,fornecedorDoc:f.doc,conta:f.conta});n++}
   if(n&&lado(c)==='receber')window.VendaDireta?.carregar?.()}
  audit('Conta fixa alterada',`${f.nome} · ${money(f.valor)} · dia ${f.dia}`)}
 else{c={id:'cf-'+uid(),tipo:'contafixa',ativo:true,dados:{...f,estimados:{}}};l.push(c);audit('Conta fixa cadastrada',`${f.lado==='receber'?'Receita':'Despesa'} · ${f.nome} · ${f.variavel?'variável, ref. ':''}${money(f.valor)} · dia ${f.dia}`)}
 save();closeModal();st.aba=lado(c);const n=await gerar({forcar:true});render();toast(n?`Salvo. ${n} título(s) lançado(s) em ${lado(c)==='receber'?'Contas a receber':'Contas a pagar'}.`:'Salvo.')}
function informarValor(id){const t=P().find(x=>x.id===id)||R().find(x=>x.id===id);if(!t)return;const x=deTitulo(t);
 modal(`Valor real · ${esc(x?.c?.dados.nome||t.descricao||'')}`,`<p class="caption">${esc(t.descricao||'')} · vence ${dBR(t.vencimento)} · estimado ${money(t.valor)}</p><div class="grid two" style="gap:0 16px"><div><label for="cfvValor">Valor da conta</label><input id="cfvValor" inputmode="decimal" style="width:100%" autofocus></div><div><label for="cfvVenc">Vencimento</label><input id="cfvVenc" type="date" value="${esc(t.vencimento)}" style="width:100%"></div></div><div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-cf-valorok="${esc(id)}">${icon('check')} Salvar</button></div>`)}
async function gravarValor(id){const v=r2(num($('#cfvValor').value)),venc=$('#cfvVenc').value;if(!(v>0))return toast('Informe o valor.');if(!venc)return toast('Informe o vencimento.');
 const t=P().find(x=>x.id===id),r=R().find(x=>x.id===id),x=deTitulo(t||r);
 if(t)Object.assign(t,{valor:v,vencimento:venc});else if(r){const {error}=await Cloud.client.from('recebiveis').update({valor:v,vencimento:venc,updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).eq('id',id);if(error)throw error;Object.assign(r,{valor:v,vencimento:venc})}
 if(x?.c?.dados.estimados?.[x.ym]!=null){const e={...x.c.dados.estimados};delete e[x.ym];x.c.dados.estimados=e;gravarCad(x.c)}
 audit('Conta fixa: valor do mês informado',`${x?.c?.dados.nome||id} · ${mesBR(x?.ym||'')} · ${money(v)}`);closeModal();render();toast('Valor salvo.')}
function confirmarValor(id){const t=P().find(x=>x.id===id)||R().find(x=>x.id===id),x=deTitulo(t);if(!x?.c)return;const e={...(x.c.dados.estimados||{})};delete e[x.ym];x.c.dados.estimados=e;gravarCad(x.c);audit('Conta fixa: valor estimado confirmado',`${x.c.dados.nome} · ${mesBR(x.ym)} · ${money(t.valor)}`);render()}
async function encerrar(id,cancelarAbertos){const c=CF().find(x=>x.id===id);if(!c)return;c.ativo=false;c.dados={...c.dados,fim:c.dados.fim&&c.dados.fim<mesAtual()?c.dados.fim:somaMes(mesAtual(),-1)};let n=0;
 if(cancelarAbertos)for(const ym of [mesAtual(),somaMes(mesAtual(),1)]){const t=tituloDoMes(c,ym);if(!t||t.status==='cancelado'||pago(t)||Number(t.valorPago||t.valor_recebido||0)>0)continue;
  if(lado(c)==='receber'){await Cloud.client.from('recebiveis').update({status:'cancelado',updated_at:new Date().toISOString()}).eq('workspace_id',Cloud.ws).eq('id',t.id);t.status='cancelado'}else t.status='cancelado';n++}
 save();audit('Conta fixa encerrada',`${c.dados.nome}${n?` · ${n} título(s) em aberto cancelado(s)`:''}`);closeModal();render();toast(n?`Encerrada. ${n} título(s) em aberto cancelado(s).`:'Encerrada: o Jarvis não lança mais esta conta.')}

document.addEventListener('click',async e=>{const b=e.target.closest('[data-cf-aba],[data-cf-nova],[data-cf-gerar],[data-cf-editar],[data-cf-salvar],[data-cf-encerrar],[data-cf-encerrarok],[data-cf-reativar],[data-cf-valor],[data-cf-valorok],[data-cf-confirmar],[data-cf-usarboleto],[data-cf-ignorarboleto],[data-cf-sug],[data-cf-sugnao]');if(!b)return;const d=b.dataset;
 try{
  if(d.cfAba){st.aba=d.cfAba;render();return}
  if(d.cfNova!==undefined){abrir(null);return}
  if(d.cfEditar){abrir(d.cfEditar);return}
  if(d.cfSalvar!==undefined){b.disabled=true;await salvar(d.cfSalvar||null);b.disabled=false;return}
  if(d.cfGerar!==undefined){b.disabled=true;const n=await gerar({forcar:true});b.disabled=false;toast(n?`${n} título(s) lançado(s).`:'Tudo em dia: os títulos do mês atual e do próximo já existem.');return}
  if(d.cfEncerrar){const c=CF().find(x=>x.id===d.cfEncerrar);modal(`Encerrar · ${esc(c?.dados.nome||'')}`,`<p>O Jarvis deixa de lançar esta conta a partir de agora. O histórico continua.</p><div class="modalfoot"><button data-action="close">Voltar</button><button data-cf-encerrarok="${esc(d.cfEncerrar)}|0">Encerrar e manter os títulos em aberto</button><button class="primary danger" data-cf-encerrarok="${esc(d.cfEncerrar)}|1">Encerrar e cancelar os títulos em aberto</button></div>`);return}
  if(d.cfEncerrarok){const [id,c]=d.cfEncerrarok.split('|');await encerrar(id,c==='1');return}
  if(d.cfReativar){const c=CF().find(x=>x.id===d.cfReativar);if(!c)return;c.ativo=true;c.dados={...c.dados,fim:null,inicio:c.dados.inicio>mesAtual()?c.dados.inicio:mesAtual()};save();audit('Conta fixa reativada',c.dados.nome);closeModal();await gerar({forcar:true});render();return}
  if(d.cfValor){informarValor(d.cfValor);return}
  if(d.cfValorok){await gravarValor(d.cfValorok);return}
  if(d.cfConfirmar){confirmarValor(d.cfConfirmar);return}
  if(d.cfUsarboleto){const [f,bo]=d.cfUsarboleto.split('|');usarBoleto(f,bo);return}
  if(d.cfIgnorarboleto){gravarConfig({ignorados:[...(config().ignorados||[]),d.cfIgnorarboleto].slice(-500)});render();return}
  if(d.cfSug){const s=sugestoes().find(x=>x.k===d.cfSug);if(!s)return;st.aba='pagar';abrir(null,{nome:s.nome,valor:s.valor,dia:s.dia,variavel:s.variavel,lado:'pagar'});return}
  if(d.cfSugnao){gravarConfig({ignorarSug:[...(config().ignorarSug||[]),d.cfSugnao].slice(-300)});render();return}
 }catch(x){b.disabled=false;toast(x.message||String(x))}});
// O tipo (despesa/receita) muda os rótulos e as listas do formulário.
document.addEventListener('change',e=>{if(e.target.id==='cfLado')abrir(null,lerForm())});
// O botão de conta fixa no topo de Contas a pagar e os selos nos títulos (Contas a pagar e a receber).
function selo(t){if(!/^(FIX|fx)-/.test(String(t?.id||'')))return '';return ` <span class="badge" title="Lançado pela conta fixa">${icon('repeat')} fixa</span>${estimado(t)?' <span class="badge warn" title="Valor estimado pela média dos últimos meses: informe o valor real em Contas fixas">valor estimado</span>':''}`}
function avisos(){const h=hoje(),lim=somaDias(h,7),l=[...P(),...R()].filter(t=>estimado(t)&&t.vencimento<=lim),b=P().length?boletosChegaram():[];const out=[];
 if(l.length)out.push(['warn','repeat',`${l.length} conta(s) fixa(s) vencendo com valor estimado`,'Informe o valor real (ou espere o boleto)','fixas']);
 if(b.length)out.push(['info','receipt',`${b.length} boleto(s) de conta fixa chegaram`,'Use o boleto no lugar do lançamento do mês','fixas']);return out}
addPage('fixas','repeat','Contas fixas',view,'Aluguel, energia, internet, pró-labore, mensalidades: cadastre uma vez e o Jarvis lança o título de cada mês, a pagar e a receber.','',()=>{});
window.ContasFixas={abrirAba:a=>{if(['pagar','receber'].includes(a))st.aba=a},gerar,estimado,selo,avisos,sugestoes,boletosChegaram,valorPara,vencimentoDe,meses,deTitulo};
})();
