// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// DRE e Contabilidade › Competência: motor PURO (sem DOM) da conferência do balancete antes de gravar (web/competencia.js).
// Pedido do dono (17/12/2026): "um local só para importar todos os arquivos por competência… fácil de conferir,
// visualizar e que seja 100% seguro e correto". Antes de gravar uma versão do balancete, confere:
//   • o mês do arquivo (o período do cabeçalho, "01/11/2026 a 30/11/2026") × a competência escolhida: mês diferente
//     não grava (a tela oferece gravar no mês do arquivo); período de mais de um mês (balancete acumulado) é diferença;
//   • débitos = créditos nas contas analíticas (as sintéticas, totalizadoras, ficam de fora);
//   • por conta: saldo anterior + débitos − créditos = saldo atual (aceita o saldo credor mostrado positivo);
//   • o saldo anterior de cada conta × o saldo atual dela no balancete do mês anterior (em janeiro só ativo e passivo,
//     e como aviso: as contas de resultado zeram na virada do ano);
//   • as contas novas (que não estavam no mês anterior nem têm linha da DRE) e a versão que já existe (fica no histórico).
// "erro" exige marcar "conferi" para gravar; "bloqueio" não grava; "aviso" e "info" só informam.
(()=>{
const r2=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const igual=(a,b)=>Math.abs(r2(a)-r2(b))<0.005;
const n2=v=>{const x=Number(v);return Number.isFinite(x)?x:0};
const txt=v=>v==null?'':String(v).replace(/\s+/g,' ').trim();
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const nomeMes=m=>{const x=/^(\d{4})-(\d{2})$/.exec(m||'');return x?`${MESES[+x[2]-1]} de ${x[1]}`:String(m||'')};
const brl=n=>Number(r2(n)).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const chave=c=>String(c??'').replace(/[^0-9A-Za-z]/g,'');
const ehComp=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m||'');
function mesAnterior(m){const [y,mm]=m.split('-').map(Number);return mm===1?`${y-1}-12`:`${y}-${String(mm-1).padStart(2,'0')}`}

// Contas analíticas: as que nenhuma outra conta do arquivo "continua" (1.1 é sintética se existe 1.1.01…).
function folhas(linhas){const cods=[...new Set(linhas.map(l=>chave(l.conta)))];return new Set(cods.filter(c=>!cods.some(o=>o!==c&&o.startsWith(c))))}
const ehFolha=(F,l)=>F.has(chave(l.conta));

function dataBR(s){const m=/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);if(!m)return null;const y=m[3].length===2?2000+Number(m[3]):Number(m[3]),mo=Number(m[2]),d=Number(m[1]);
 if(mo<1||mo>12||d<1||d>31)return null;return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
// O período do arquivo, nas linhas antes dos títulos das colunas: "Período: 01/11/2026 a 30/11/2026" (ou "-", "até")
// ou "Competência: 11/2026". Devolve {de, ate, mes} (o mês é o do fim do período) ou null.
function periodoDoArquivo(cabecalho){const linhas=(cabecalho||[]).map(r=>Array.isArray(r)?r.map(txt).join(' '):txt(r));
 for(const s of linhas){const d=s.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})\s*(?:-|–|a|até|ate|à)\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
  if(d){const de=dataBR(d[1]),ate=dataBR(d[2]);if(de&&ate)return {de,ate,mes:ate.slice(0,7)}}}
 for(const s of linhas){const c=s.match(/compet[eê]ncia\s*:?\s*(0?[1-9]|1[0-2])\s*\/\s*(\d{4})/i);
  if(c){const mes=`${c[2]}-${String(c[1]).padStart(2,'0')}`;const fim=new Date(Number(c[2]),Number(c[1]),0).getDate();return {de:mes+'-01',ate:`${mes}-${fim}`,mes}}}
 return null}

// As linhas do mapeamento (TableImport) viram as linhas do balancete do mês, como accounting_lines. A ordem do arquivo
// dá o id (balancete-AAAA-MM-i, igual à importação antiga). Linha sem conta fica de fora (contada).
function linhasDoBalancete(rows,competencia,num){const out=[];let semConta=0;
 (rows||[]).forEach((r,i)=>{const conta=txt(r.conta);if(!conta){if(Object.values(r).some(v=>txt(v)))semConta++;return}
  const sa=txt(r.saldo_anterior),s=txt(r.saldo),red=txt(r.reduzido);
  out.push({id:`balancete-${competencia}-${i}`,month:competencia,kind:'balancete',conta,descricao:txt(r.descricao),data:null,historico:'',
   debito:r2(Math.abs(num(r.debito))),credito:r2(Math.abs(num(r.credito))),saldoAnterior:sa?num(sa):null,saldo:s?num(s):null,...(red?{reduzido:red}:{})})});
 return {linhas:out,semConta}}

// Confere o balancete antes de gravar. o = {linhas, competencia, cabecalho, anterior (linhas do balancete do mês anterior),
// mapa (classificação das contas: db.accMap), versao ({versao, contas} da versão em uso do mês, ou null), semConta}.
function conferir(o){const L=o.linhas||[],comp=o.competencia,itens=[],add=(estado,titulo,detalhe='',lista=[])=>itens.push({estado,titulo,detalhe,lista});
 const F=folhas(L),fo=L.filter(l=>ehFolha(F,l)),deb=r2(fo.reduce((a,l)=>a+n2(l.debito),0)),cred=r2(fo.reduce((a,l)=>a+n2(l.credito),0));
 const patrimonial=fo.some(l=>/^[12]/.test(txt(l.conta)));
 // 1. o mês do arquivo
 const per=periodoDoArquivo(o.cabecalho);let bloqueio=null;
 if(!per)add('info','O arquivo não diz o período','Não achei "01/11/2026 a 30/11/2026" no cabeçalho: confira que o balancete é de '+nomeMes(comp)+'.');
 else if(per.mes!==comp){bloqueio={texto:`O arquivo é de ${nomeMes(per.mes)} (período ${per.de.split('-').reverse().join('/')} a ${per.ate.split('-').reverse().join('/')}), não de ${nomeMes(comp)}.`,mes:per.mes};
  add('erro','Arquivo de outro mês',bloqueio.texto)}
 else if(per.de.slice(0,7)!==per.ate.slice(0,7))add('erro','Balancete acumulado (mais de um mês)',`O período vai de ${per.de.split('-').reverse().join('/')} a ${per.ate.split('-').reverse().join('/')}: os débitos e créditos seriam do período inteiro e a DRE do mês sairia errada. Peça ao escritório o balancete só de ${nomeMes(comp)}.`);
 else add('ok','Arquivo do mês certo',`Período ${per.de.split('-').reverse().join('/')} a ${per.ate.split('-').reverse().join('/')}`);
 // 2. débitos = créditos
 if(!fo.length)add('erro','Nenhuma conta no arquivo','Confira o mapeamento das colunas.');
 else if(igual(deb,cred))add('ok','Débitos = créditos',`${fo.length} contas analíticas · R$ ${brl(deb)}`);
 else if(!patrimonial)add('info','Só contas de resultado','Sem o ativo e o passivo não dá para conferir débitos = créditos.');
 else add('erro','Débitos diferentes dos créditos',`Débitos R$ ${brl(deb)} × créditos R$ ${brl(cred)} (diferença R$ ${brl(deb-cred)}) nas contas analíticas. O arquivo veio completo? As colunas de débito e crédito estão certas?`);
 // 3. saldo anterior + D − C = saldo, por conta
 const comSaldo=fo.filter(l=>l.saldoAnterior!=null&&l.saldo!=null);
 if(comSaldo.length){const nao=comSaldo.filter(l=>{const sa=n2(l.saldoAnterior),s=Math.abs(n2(l.saldo)),mov=n2(l.debito)-n2(l.credito);return !(igual(s,Math.abs(sa+mov))||igual(s,Math.abs(-sa+mov)))});
  if(nao.length)add('erro',`Saldo que não fecha em ${nao.length} conta(s)`,'Saldo anterior + débitos − créditos deveria dar o saldo atual. Confira as colunas de saldo.',
   nao.slice(0,50).map(l=>`${l.conta} · ${l.descricao}: ${brl(l.saldoAnterior)} + ${brl(l.debito)} − ${brl(l.credito)} ≠ ${brl(l.saldo)}`));
  else add('ok','Saldos fecham conta a conta',`${comSaldo.length} contas: saldo anterior + débitos − créditos = saldo atual`)}
 else add('info','Sem as colunas de saldo','Sem o saldo anterior e o atual, o saldo inicial não é conferido com o mês anterior.');
 // 4. saldo anterior × saldo final do mês anterior
 const ant=o.anterior||[],ma=mesAnterior(comp);
 if(!ant.length)add('info',`Sem balancete de ${nomeMes(ma)}`,'O saldo inicial é conferido quando o mês anterior tem balancete.');
 else{const Fa=folhas(ant),fim=new Map(ant.filter(l=>ehFolha(Fa,l)&&l.saldo!=null).map(l=>[chave(l.conta),n2(l.saldo)])),jan=comp.endsWith('-01');
  const cmp=comSaldo.filter(l=>fim.has(chave(l.conta))&&(!jan||/^[12]/.test(txt(l.conta))));
  const dif=cmp.filter(l=>!igual(Math.abs(n2(l.saldoAnterior)),Math.abs(fim.get(chave(l.conta)))));
  if(!cmp.length)add('info',`Saldo inicial não comparado com ${nomeMes(ma)}`,fim.size?'Nenhuma conta com saldo nos dois meses.':'O balancete do mês anterior não tem a coluna de saldo atual.');
  else if(dif.length)add(jan?'aviso':'erro',`Saldo inicial diferente de ${nomeMes(ma)} em ${dif.length} conta(s)`,`O saldo anterior de ${nomeMes(comp)} deveria ser o saldo final de ${nomeMes(ma)}.${jan?' Na virada do ano o escritório pode ter feito o encerramento: confira.':' O escritório refez o mês anterior? Importe o balancete novo de '+nomeMes(ma)+' também.'}`,
   dif.slice(0,50).map(l=>`${l.conta} · ${l.descricao}: saldo anterior ${brl(l.saldoAnterior)} × final de ${nomeMes(ma)} ${brl(fim.get(chave(l.conta)))}`));
  else add('ok',`Saldo inicial = saldo final de ${nomeMes(ma)}`,`${cmp.length} contas comparadas`)}
 // 5. contas novas
 const antes=new Set(ant.map(l=>chave(l.conta))),mapa=o.mapa||{};
 const novas=fo.filter(l=>!antes.has(chave(l.conta))&&!mapa[txt(l.conta)]&&!/^[12]/.test(txt(l.conta)));
 if(novas.length)add('info',`${novas.length} conta(s) de resultado nova(s)`,'Depois de gravar, confirme a linha da DRE delas em "Contas novas para classificar".',novas.slice(0,50).map(l=>`${l.conta} · ${l.descricao}`));
 const rep=[...fo.reduce((m,l)=>m.set(chave(l.conta),(m.get(chave(l.conta))||0)+1),new Map())].filter(([,q])=>q>1);
 if(rep.length)add('aviso',`${rep.length} conta(s) repetida(s) no arquivo`,'A mesma conta aparece em mais de uma linha: as duas entram na DRE.',rep.slice(0,50).map(([c,q])=>`${c}: ${q} linhas`));
 if(o.semConta)add('info',`${o.semConta} linha(s) sem conta ficaram de fora`,'Títulos, totais e linhas em branco do arquivo.');
 // 6. a versão que já existe
 const v=o.versao;
 if(v&&v.versao)add('info',`Já existe a versão ${v.versao} de ${nomeMes(comp)}`,`Esta vira a versão ${v.versao+1} e passa a valer; a versão ${v.versao} (${v.contas} contas) fica no histórico e pode voltar.`);
 const erros=itens.filter(i=>i.estado==='erro').length;
 return {itens,bloqueio,periodo:per,erros,avisos:itens.filter(i=>i.estado==='aviso').length,
  totais:{linhas:L.length,contas:fo.length,debito:deb,credito:cred},ok:!bloqueio&&!erros,
  validacao:{ok:!bloqueio&&!erros,erros,periodo:per,debito:deb,credito:cred,contas:fo.length,itens:itens.map(i=>({estado:i.estado,titulo:i.titulo}))}}}

// ───────── Etapa 3: vários arquivos de uma vez ─────────
// O tipo de cada arquivo do escritório pelas primeiras linhas (título e títulos das colunas) e, sem título, pelo jeito
// das linhas: razão (lançamentos: data, histórico; ou "em blocos", a conta numa linha), balancete (uma linha por conta,
// com débito, crédito e saldo), DRE (demonstração do resultado) ou outro anexo. O mês vem do período do arquivo e, sem
// ele, do nome do arquivo ("balancete 11-2026.xlsx", "DRE_nov_2026.pdf").
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const MESES_CURTOS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function mesDoNome(nome){const n=norm(nome).replace(/\.[a-z0-9]+$/,'');let m;
 if((m=n.match(/(20\d\d)[\s._-]?(0[1-9]|1[0-2])(?!\d)/)))return `${m[1]}-${m[2]}`;
 if((m=n.match(/(?<!\d)(0?[1-9]|1[0-2])[\s._/-](20\d\d)(?!\d)/)))return `${m[2]}-${String(m[1]).padStart(2,'0')}`;
 if((m=n.match(/(?<!\d)(0[1-9]|1[0-2])(20\d\d)(?!\d)/)))return `${m[2]}-${m[1]}`;
 const nomes=MESES.map(x=>norm(x));
 if((m=n.match(/(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*[\s._/-]*(?:de[\s._-]*)?(20\d\d|\d\d)(?!\d)/))){
  const i=Math.max(nomes.indexOf(m[1]),MESES_CURTOS.indexOf(m[1].slice(0,3)));const y=m[2].length===2?'20'+m[2]:m[2];if(i>=0)return `${y}-${String(i+1).padStart(2,'0')}`}
 return null}
// linhas: as primeiras linhas do arquivo (células); ext: a extensão. Devolve {tipo, mes, periodo, motivo}.
function classificarArquivo({nome='',linhas=[],ext=''}){const L=(linhas||[]).slice(0,80).map(r=>(Array.isArray(r)?r:[r]).map(v=>norm(v)));
 const topo=L.slice(0,15).map(r=>r.join(' ')).join(' | '),cab=L.find(r=>r.some(c=>/^(debito|debitos|credito|creditos)$/.test(c)))||[];
 const tem=re=>cab.some(c=>re.test(c)),nm=norm(nome);
 const per=periodoDoArquivo(linhas.slice(0,30)),mes=per?.mes||mesDoNome(nome);let tipo='outros',motivo='';
 const contaBloco=L.filter(r=>/^conta\s*(:|\s\d)/.test(r.find(c=>c)||'')).length,datas=L.filter(r=>r.some(c=>/^\d{2}\/\d{2}\/\d{2,4}$/.test(c))).length;
 if(/demonstracao d[oe] resultado|\bd\.?r\.?e\.?\b/.test(topo)&&!/balancete|razao/.test(topo)){tipo='dre';motivo='título "Demonstração do resultado"'}
 else if(/\brazao\b/.test(topo)){tipo='razao';motivo='título "Razão"'}
 else if(/balancete/.test(topo)){tipo='balancete';motivo='título "Balancete"'}
 else if(contaBloco>=1&&datas>=1){tipo='razao';motivo='lançamentos agrupados por conta'}
 else if(cab.length&&tem(/^historico/)&&tem(/^data/)){tipo='razao';motivo='colunas de data e histórico'}
 else if(cab.length&&tem(/^saldo/)){tipo='balancete';motivo='colunas de débito, crédito e saldo'}
 else if(/\bdre\b|resultado/.test(nm)){tipo='dre';motivo='nome do arquivo'}
 else if(/razao/.test(nm)){tipo='razao';motivo='nome do arquivo'}
 else if(/balancete/.test(nm)){tipo='balancete';motivo='nome do arquivo'}
 else motivo=ext==='pdf'?'PDF sem título reconhecido':'sem título reconhecido';
 return {tipo,mes,periodo:per,motivo,origemMes:per?'período do arquivo':mes?'nome do arquivo':''}}

// A DRE do escritório (PDF ou planilha): os valores das linhas principais. Com as colunas "Mês" e "Acumulado", vale a do
// mês; com uma coluna só, a única. Prejuízo vem negativo ("(1.234,56)", "-1.234,56" ou "1.234,56-").
const RX_VALOR=/\(?-?\s?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}\)?-?(?:\s?[DC](?![a-z]))?/gi;
const LINHAS_DRE=[['receita_bruta',/receita(s)? (operaciona(l|is) )?bruta|faturamento bruto/],['deducoes',/deduc/],['receita_liquida',/receita(s)? (operaciona(l|is) )?liquida/],
 ['cmv',/custo d[aeo]s? (mercadorias|produtos|vendas|servicos)|^\W*cmv\b/],['lucro_bruto',/(lucro|resultado) (operacional )?bruto/],['despesas_operacionais',/despesas operaciona/],
 ['resultado_antes_ir',/antes d[aeo]s? (ir\b|irpj|imposto|provis|contribui)/],['ir_csll',/imposto de renda|\birpj\b|\bcsll\b|contribuicao social/],
 ['lucro_liquido',/(lucro|resultado|prejuizo)( \(prejuizo\))? (liquido|do exercicio|do periodo)|(lucro|resultado) \(?prejuizo\)? liquido/]];
function lerDRE(linhas,num){const rows=(linhas||[]).map(r=>(Array.isArray(r)?r:[r]).map(v=>v==null?'':String(v)));let colMes=0,coluna='unica';
 for(const r of rows.slice(0,40)){const n=r.map(norm),iM=n.findIndex(c=>/^(mes|do mes|no mes|valor do mes)$/.test(c)),iA=n.findIndex(c=>/acumulad/.test(c));
  if(iM>=0&&iA>=0){colMes=iM<iA?0:1;coluna='mes';break}}
 const valores={},achadas=[];
 for(const r of rows){const t=r.join(' ').replace(/\s+/g,' ').trim();const vs=[...t.matchAll(RX_VALOR)];if(!vs.length)continue;
  const rot=norm(t.slice(0,vs[0].index)).replace(/^[\s(+\-=)]*/,'').replace(/[\s.:]+$/,'');if(!rot||rot.length<3)continue;
  const tok=vs[Math.min(colMes,vs.length-1)][0];let v=num(tok.replace(/\s/g,''));
  for(const [k,re] of LINHAS_DRE){if(!re.test(rot))continue;if(k==='ir_csll'&&/antes/.test(rot))continue;if(k==='lucro_liquido'&&/antes/.test(rot))continue;
   if(k==='lucro_liquido'&&/prejuizo/.test(rot)&&!/lucro/.test(rot)&&v>0)v=-v;
   if(k==='lucro_liquido'||valores[k]==null){valores[k]=r2(v);achadas.push({chave:k,rotulo:t.slice(0,vs[0].index).trim(),valor:r2(v)})}break}}
 const per=periodoDoArquivo(rows.slice(0,30));
 return {ok:valores.lucro_liquido!=null,valores,periodo:per,acumulado:!!per&&per.de.slice(0,7)!==per.ate.slice(0,7),coluna:coluna==='mes'?'mes':vsColunas(rows),achadas}}
function vsColunas(rows){return rows.some(r=>[...r.join(' ').matchAll(RX_VALOR)].length>1)?'primeira':'unica'}
// DRE do escritório × daqui: o lucro líquido do período da DRE (um mês ou o acumulado de vários).
// serie: [[mes, {fonte, ll, receita}], …] dos meses do período (a DRE contábil daqui).
function compararDRE(dados,mes,serie){const v=dados?.valores||{};if(v.lucro_liquido==null)return null;
 const de=dados.periodo?.de?.slice(0,7)||mes,ate=dados.periodo?.ate?.slice(0,7)||mes,ms=serie.filter(([m])=>m>=de&&m<=ate),falta=ms.filter(([,x])=>!x.fonte).map(([m])=>m);
 const daqui=r2(ms.reduce((a,[,x])=>a+(x.ll||0),0)),rb=r2(ms.reduce((a,[,x])=>a+(x.receita||0),0));
 return {de,ate,acumulado:de!==ate,falta,escritorio:v.lucro_liquido,daqui,dif:r2(daqui-v.lucro_liquido),fecha:!falta.length&&Math.abs(daqui-v.lucro_liquido)<1,
  receitaEscritorio:v.receita_bruta??null,receitaDaqui:rb}}

// O que a competência tem para fechar: a conferência da tela (situacaoMes) e a DRE do momento.
function resumoFechamento(sit,dre){const itens=sit.itens||[];return {itens:itens.length,ok:itens.filter(i=>i.estado==='ok').length,pendencias:sit.pend||0,
 dre:dre?{fonte:dre.fonte||'',receita:r2(dre.v?.receita||0),ebitda:r2(dre.v?.['=ebitda']||0),ll:r2(dre.v?.['=ll']||0)}:null}}

const M={mesDoNome,classificarArquivo,lerDRE,compararDRE,folhas,periodoDoArquivo,linhasDoBalancete,conferir,resumoFechamento,mesAnterior,nomeMes,ehComp,chave,r2,igual};
if(typeof window!=='undefined')window.CompetenciaMotor=M;
if(typeof module!=='undefined'&&module.exports)module.exports=M;
})();
