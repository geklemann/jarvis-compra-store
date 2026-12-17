// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Gestão: "Contabilidade e Resultado" (razão, balancete, documentos do escritório e DRE gerencial) e
// a importação da planilha de custos e preços (as regras e o simulador estão em Preços e margem).
(()=>{
Object.assign(paths,{
 book:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
 tag:'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z M7.5 7.5h.01',
 sliders:'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
 trash:'M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6',
 save:'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
});
// Regras de preço (tipos de anúncio) do cadastro de canais: as colunas de preço da planilha.
const CANAIS_PRECO=()=>window.Canais?.regras?.().map(r=>r.id)||['Mercado Livre','Mercado Livre Clássico','Shopee','Magalu','Site próprio'];
const pctf=n=>(Number.isFinite(n)?n:0).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const n2=v=>Number(v)||0;
const monthLabel=m=>new Date(m+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'short',year:'2-digit'});
const tabs=(id,cur,list)=>`<div class="segtabs" role="tablist">${list.map(([k,l])=>`<button role="tab" class="${cur===k?'active':''}" data-g-tab="${id}:${k}">${l}</button>`).join('')}</div>`;
const ui={cont:'resultado',prec:'tabela',mapFilter:'pendentes',search:'',detalhe:false,modo:'gerencial',vis:'valores',ajustes:false,classif:false,anexo:'dre'};
window.Reiniciar?.registrar(ui,['cont','prec','mapFilter','search','detalhe','modo','vis','ajustes','classif','anexo']); // estado de tela: volta ao original ao clicar no menu
function ensure(){db.accLines=db.accLines||[];db.accMap=db.accMap||{};db.accDocs=db.accDocs||[];db.products=db.products||[];db.scenarios=db.scenarios||[];db.pricing=db.pricing||defaultsPricing()}

// ═════════════════════════ CONTABILIDADE E RESULTADO ═════════════════════════
// Estrutura igual à DRE gerencial montada no Excel da empresa (Resultado.xlsx): grupos, subtotais, EBITDA e EBIT.
const LINHAS=[
 ['receita','Receita bruta com vendas'],['devolucoes','(−) Devoluções, descontos e abatimentos'],['impostos','(−) Tributos e contribuições s/ vendas'],
 ['cmv','(−) Custo das mercadorias vendidas'],['comerciais','(−) Despesas gerais comerciais'],['trabalhistas','(−) Despesas trabalhistas'],
 ['administrativas','(−) Despesas gerais administrativas'],['outras','(±) Outras receitas e despesas (tributárias e subvenção)'],
 ['depreciacao','(−) Depreciações e amortizações'],['rec_fin','(+) Receitas financeiras'],['desp_fin','(−) Despesas financeiras'],
 ['ir','(−) IRPJ e CSLL'],['ignorar','Não entra na DRE (patrimonial/transitória)']];
const LNAME=Object.fromEntries(LINHAS);
const DRE=[ // [chave, rótulo, tipo, partes] — "linha" soma contas; "total" soma as partes
 ['receita','Receita bruta com vendas','linha'],['devolucoes','(−) Devoluções, descontos e abatimentos','linha'],['impostos','(−) Tributos e contribuições s/ vendas','linha'],
 ['=rl','Receita líquida','total',['receita','devolucoes','impostos']],
 ['cmv','(−) Custo das mercadorias vendidas','linha'],['=mb','Margem bruta','total',['=rl','cmv']],
 ['comerciais','(−) Despesas gerais comerciais','linha'],['trabalhistas','(−) Despesas trabalhistas','linha'],['administrativas','(−) Despesas gerais administrativas','linha'],
 ['outras','(±) Outras receitas e despesas','linha'],
 ['=ebitda','EBITDA','total',['=mb','comerciais','trabalhistas','administrativas','outras']],
 ['depreciacao','(−) Depreciações e amortizações','linha'],['=ebit','EBIT','total',['=ebitda','depreciacao']],
 ['rec_fin','(+) Receitas financeiras','linha'],['desp_fin','(−) Despesas financeiras','linha'],
 ['=lair','Lucro antes do IRPJ/CSLL','total',['=ebit','rec_fin','desp_fin']],
 ['ir','(−) IRPJ e CSLL','linha'],['=ll','Lucro líquido','total',['=lair','ir']]];
// Sugestão pela classificação do plano de contas do escritório (mais confiável) e, na falta, pela descrição.
const PREFIX=[['3.1.01','receita'],['3.1.02.01','devolucoes'],['3.1.02','impostos'],['3.1.03','rec_fin'],['3.1.05','outras'],['3','outras'],
 ['4.1','cmv'],['4.2.01.03.012','depreciacao'],['4.2.01','comerciais'],['4.2.02.01','trabalhistas'],['4.2.02.02','trabalhistas'],['4.2.02','administrativas'],
 ['4.2.03','desp_fin'],['4.2.04','outras'],['4.2.06','outras'],['4.3','ir'],['4','outras'],['1','ignorar'],['2','ignorar']];
const KW=[['depreciacao',/deprecia|amortiza/],['ir',/irpj|csll|imposto de renda|contribui[cç][aã]o social/],['desp_fin',/juros passivos|despesas? banc|tarifas? banc/],['rec_fin',/rendiment|juros ativos|descontos? obtidos?/],
 ['devolucoes',/devolu|abatiment/],['cmv',/\bcmv\b|custo d[ao]s? (mercadoria|produto)|custo das vendas/],['impostos',/icms s|\bpis s|cofins s|simples nacional|difal/],['receita',/receita (bruta|de vendas|com vendas)|revenda de mercad|venda de mercad/],
 ['trabalhistas',/sal[aá]rio|pr[oó].?labore|\binss\b|fgts|f[eé]rias|encargos? soc/],['comerciais',/frete|e-?commerce|comiss|propaganda|publicidade|marketing|alugu[eé]l/]];
function suggest(conta,desc){const c=String(conta).trim();for(const [p,l] of PREFIX)if(c===p||c.startsWith(p+'.'))return l;const d=normalized(desc);for(const [l,re] of KW)if(re.test(d))return l;return /^[12]/.test(c)?'ignorar':'outras'}
const ehTarifa=d=>/e-?commerce|comiss|tarifa|marketplace|mercado ?livre|shopee|magalu/.test(normalized(d));
// Ajustes da visão gerencial: contas excluídas e lançamentos gerenciais (ficam nas premissas do workspace).
const G=()=>{db.gerencial=db.gerencial||{excluir:{},ajustes:[]};db.gerencial.excluir=db.gerencial.excluir||{};db.gerencial.ajustes=db.gerencial.ajustes||[];return db.gerencial};

// Contas analíticas (folhas): exclui as sintéticas para não somar duas vezes.
function leaves(lines){const codes=[...new Set(lines.map(l=>String(l.conta)))];const norm=c=>c.replace(/[^0-9A-Za-z]/g,'');const all=codes.map(norm);return new Set(codes.filter(c=>{const n=norm(c);return !all.some(o=>o!==n&&o.startsWith(n))}))}
// Movimento de resultado por conta no mês: crédito − débito (receitas positivas, despesas negativas), como no Excel.
function movimentos(m){const bal=db.accLines.filter(l=>l.month===m&&l.kind==='balancete'),src=bal.length?bal:db.accLines.filter(l=>l.month===m&&l.kind==='razao');const lv=leaves(src);const out={};
 for(const l of src){if(!lv.has(String(l.conta)))continue;const o=out[l.conta]||(out[l.conta]={conta:l.conta,descricao:l.descricao||'',valor:0});o.valor+=n2(l.credito)-n2(l.debito);if(!o.descricao&&l.descricao)o.descricao=l.descricao}
 for(const o of Object.values(out))o.valor=round(o.valor);return {fonte:bal.length?'balancete':src.length?'razão':'',contas:Object.values(out)}}
function totais(v){for(const [k,,t,parts] of DRE)if(t==='total')v[k]=round(parts.reduce((a,p)=>a+v[p],0));for(const k in v)v[k]=round(v[k]);return v}
function dreMes(m,modo=ui.modo){const {fonte,contas}=movimentos(m);const v=Object.fromEntries(LINHAS.map(([k])=>[k,0])),det={};let pend=0,tarifas=0;const g=G(),ger=modo==='gerencial';
 for(const c of contas){const map=db.accMap[c.conta];const linha=map?.linha||suggest(c.conta,c.descricao);if(!map&&linha!=='ignorar')pend++;if(ger&&g.excluir[c.conta])continue;v[linha]+=c.valor;if(linha!=='ignorar'&&c.valor)(det[linha]=det[linha]||[]).push(c);if(linha==='comerciais'&&ehTarifa(c.descricao))tarifas+=c.valor}
 if(ger&&fonte)for(const a of g.ajustes.filter(a=>a.month===m)){v[a.linha]+=n2(a.valor);(det[a.linha]=det[a.linha]||[]).push({conta:'ajuste',descricao:'Ajuste gerencial: '+a.descricao,valor:n2(a.valor)})}
 return {fonte,v:totais(v),det,pend,contas:contas.length,tarifas:round(tarifas)}}
// DRE estimada pela operação (sem contabilidade do mês): receita, tarifas e CMV dos pedidos; tributos e devoluções pela
// alíquota efetiva dos últimos balancetes (sem eles, a premissa de Preços); despesas LANÇADAS no mês (contas a pagar pelo
// vencimento e saídas do extrato sem título), na linha da conta contábil da categoria; linha ainda sem lançamento = média
// dos últimos meses fechados, proporcional aos dias já passados (mês em andamento) ou à receita (comerciais e IRPJ/CSLL).
const fracDias=m=>{const h=new Date(),k=h.toLocaleDateString('sv-SE').slice(0,7),dm=new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0).getDate();return m<k?{fr:1,dias:dm,dm}:m>k?{fr:0,dias:0,dm}:{fr:h.getDate()/dm,dias:h.getDate(),dm}};
const LINHA_CONTA=[[/^(1\.1\.04|5\.1\.01)$/,null],[/^(5\.1\.02|6\.1)/,'comerciais'],[/^6\.2/,'trabalhistas'],[/^6\.3/,'administrativas'],[/^6\.(4|9)/,'outras'],[/^6\.5/,'desp_fin'],[/^6\.8/,'ir']];
function linhaDaCategoria(cat){const gr=(db.cadastros||[]).find(c=>c.tipo==='cat'&&c.dados?.nome===cat)?.dados?.grupo,OM=window.OrcModelo;
 if(OM?.ignorarCategoria?.(cat,gr))return null;if(gr&&OM?.LINHA_GRUPO&&gr in OM.LINHA_GRUPO){const l=OM.LINHA_GRUPO[gr];return l==='cmv'?null:l}
 const c=window.Contab?.contaCategoria?.(cat);if(!c)return null;const r=LINHA_CONTA.find(([re])=>re.test(c));return r?r[1]:null}
function despesasLancadas(m){const out={},add=(cat,v)=>{const l=linhaDaCategoria(cat||'Sem categoria');if(!l||!v)return;const x=out[l]||(out[l]={total:0,cats:{}});x.total+=v;x.cats[cat]=(x.cats[cat]||0)+v};
 for(const p of db.payables||[])if(p.status!=='cancelado'&&String(p.vencimento||'').startsWith(m))add(p.categoria,n2(p.valor));
 for(const t of db.bankTx||[]){if(!(t.valor<0)||t.status==='ignorado'||t.origem==='espelho'||t.vinculo?.tipo==='payable'||!String(t.data).startsWith(m))continue;const c=t.vinculo?.categoria||t.categoria;if(!c||/a classificar/i.test(c))continue;add(c,-t.valor)}
 return out}
function dreOperacao(m){const rows=db.orders.filter(o=>o.date.startsWith(m)),v=Object.fromEntries(LINHAS.map(([k])=>[k,0])),det={};const P=db.pricing,cost=custoMap();let comCusto=0,itens=0;
 v.receita=round(rows.reduce((a,o)=>a+o.gross,0));const tar=round(rows.reduce((a,o)=>a+(o.feeSource&&o.feeSource!=='Bling'?o.fee:0),0));
 let cmv=0;for(const o of rows)for(const it of o.items||[]){itens++;const c=cost.get(normalized(it.sku));if(c){comCusto++;cmv+=n2(it.qty)*(c.custo+c.embalagem)}}v.cmv=-round(cmv);
 // Referência: até 3 meses fechados pela contabilidade antes deste.
 const ref=mesesContabeis().filter(x=>x<m).map(x=>[x,dreMes(x)]).filter(([,d])=>d.fonte&&d.v.receita>0).slice(-3),rr=ref.reduce((a,[,d])=>a+d.v.receita,0);
 const razao=k=>rr?ref.reduce((a,[,d])=>a+(d.v[k]||0),0)/rr:null,media=k=>ref.length?ref.reduce((a,[,d])=>a+(d.v[k]||0),0)/ref.length:0,{fr,dias,dm}=fracDias(m);
 const nomeRef=ref.length?ref.map(([x])=>monthLabel(x)).join(', '):'',lanc=despesasLancadas(m),usadas=[],medias=[];
 const est=(k,val,desc)=>{v[k]+=round(val);if(Math.abs(val)>=0.005)(det[k]=det[k]||[]).push({conta:'estimativa',descricao:desc,valor:round(val)})};
 // Tributos e devoluções: alíquota efetiva dos balancetes (no Simples, DAS + DIFAL); sem balancete, a premissa de Preços.
 const ri=razao('impostos');if(ri!=null)est('impostos',ri*v.receita,`Alíquota efetiva de ${nomeRef} (${pctf(-ri*100)})`);else est('impostos',-v.receita*n2(P.impostos)/100,`Premissa de Preços (${pctf(n2(P.impostos))})`);
 const rd=razao('devolucoes');if(rd)est('devolucoes',rd*v.receita,`Proporção de ${nomeRef}`);
 // Comerciais: tarifas dos pedidos + o lançado (marketing, fretes, embalagens…); sem lançamento, a proporção dos meses fechados.
 v.comerciais=-tar;if(tar)(det.comerciais=det.comerciais||[]).push({conta:'pedidos',descricao:'Tarifas dos marketplaces (pedidos)',valor:-tar});
 for(const k of ['comerciais','trabalhistas','administrativas','outras','desp_fin','ir']){const x=lanc[k];if(!x)continue;usadas.push(k);for(const [cat,val] of Object.entries(x.cats))(det[k]=det[k]||[]).push({conta:'lançado',descricao:cat,valor:-round(val)});v[k]-=round(x.total)}
 if(!lanc.comerciais){const rc=rr?ref.reduce((a,[,d])=>a+(d.v.comerciais||0)-(d.tarifas||0),0)/rr:null;if(rc!=null){est('comerciais',rc*v.receita,`Marketing, fretes e embalagens: proporção de ${nomeRef}`);medias.push('comerciais')}else est('comerciais',-v.receita*n2(P.ads)/100,`Anúncios: premissa de Preços (${pctf(n2(P.ads))})`)}
 if(ref.length){for(const k of ['trabalhistas','administrativas','outras','depreciacao','rec_fin','desp_fin']){if(lanc[k])continue;const val=media(k)*fr;if(Math.abs(val)>=0.005){est(k,val,`Média de ${nomeRef}${fr<1?` × ${dias}/${dm} dias`:''}`);medias.push(k)}}
  if(!lanc.ir){const r=razao('ir');if(r){est('ir',r*v.receita,`Proporção de ${nomeRef}`);medias.push('ir')}}}
 return {fonte:'operação',v:totais(v),det,tarifas:-tar,cobertura:itens?comCusto/itens*100:0,est:{ref:ref.map(([x])=>x),nomeRef,fr,dias,dm,lancadas:usadas,medias}}}
const custoMap=()=>new Map(db.products.map(p=>[normalized(p.id),{custo:n2(p.custo),embalagem:n2(p.embalagem)}]));
const mesesContabeis=()=>[...new Set(db.accLines.map(l=>l.month))].filter(m=>m>='2000').sort();

// Razão (web/razao.js): a importação com ajuste e validação do arquivo do escritório e a consulta lançamento a lançamento.
// Três abas (17/12/2026): Resultado (a DRE com indicadores e gráficos; antes repetidos em "Visões e indicadores"),
// Competência (o único lugar para importar e anexar os arquivos do escritório, com a conferência do mês e a
// classificação das contas novas; antes "Documentos do mês" e "Contas → DRE") e Razão (só consulta, web/razao.js).
// As chaves antigas (visoes, documentos, plano) continuam abrindo a aba nova certa.
const ABAS_CONT=[['resultado','Resultado'],['competencia','Competência'],['razao','Razão']],ABA_ANTIGA={visoes:'resultado',documentos:'competencia',plano:'competencia'};
function abaCont(){if(ui.cont==='plano')ui.classif=true;const a=ABA_ANTIGA[ui.cont]||ui.cont;return ui.cont=ABAS_CONT.some(([k])=>k===a)?a:'resultado'}
function contabilView(){ensure();const a=abaCont(),s=situacaoMes(month),[tom,txt]=rotSit(s);
 const rot=k=>k==='competencia'&&s.arquivos&&s.pend?`Competência <span class="badge ${tom}">${txt}</span>`:ABAS_CONT.find(([x])=>x===k)[1];
 return `${tabs('cont',a,ABAS_CONT.map(([k])=>[k,rot(k)]))}${faixaAno(s)}${a==='competencia'?competenciaView(s):a==='razao'?(window.Razao?Razao.view(month):''):resultadoView()}`}
const fmtN=x=>x<0?'('+money(-x).replace('R$','').trim()+')':money(x).replace('R$','').trim();

// Ano no topo e os meses numa faixa (pedido do dono, 17/12/2026): o topo da tela escolhe só o ano (o do sistema ao
// abrir), e a faixa logo abaixo das abas mostra janeiro a dezembro desse ano, com a situação de cada mês; clicar num mês
// escolhe o mês das três abas. Antes o topo escolhia o mês, e a aba Resultado ia só até ele (setembro escondia outubro,
// novembro e dezembro). Por dentro, o mês escolhido continua sendo o "month" de sempre (as outras telas usam o mesmo).
const mesHoje=()=>new Date().toLocaleDateString('sv-SE').slice(0,7);
const anoSel=()=>String(month).slice(0,4);
const mesesAno=(a=anoSel())=>Array.from({length:12},(_,i)=>`${a}-${String(i+1).padStart(2,'0')}`);
function anosComDados(){const s=new Set([mesHoje().slice(0,4),anoSel()]);
 for(const l of db.accLines)s.add(String(l.month||'').slice(0,4));for(const d of db.accDocs)s.add(String(d.month||'').slice(0,4));for(const o of db.orders)s.add(String(o.date||'').slice(0,4));
 return [...s].filter(a=>/^\d{4}$/.test(a)&&a>='2000').sort().reverse()}
function seletorAno(){return `<label class="monthsel">${icon('calendar').replace('class="icon"','class="icon" style="width:16px;height:16px"')}<select id="gAno" aria-label="Ano">${anosComDados().map(a=>`<option value="${a}" ${a===anoSel()?'selected':''}>${a}</option>`).join('')}</select></label>`}
// Trocar o ano: o ano de agora abre no mês de agora; um ano passado, no último mês com contabilidade (ou com venda), ou dezembro.
function mesAoTrocarAno(a){const hj=mesHoje();if(a===hj.slice(0,4))return hj;
 const cont=mesesContabeis().filter(m=>m.startsWith(a)),vend=db.orders.map(o=>String(o.date||'').slice(0,7)).filter(m=>m.startsWith(a)).sort();
 return cont.at(-1)||vend.at(-1)||`${a}-12`}
function faixaAno(s){const hj=mesHoje(),a=anoSel();
 return `<div class="ctfaixa" role="group" aria-label="Meses de ${a}">${mesesAno(a).map(m=>{if(m>hj&&m!==month)return `<button class="ctmes futuro" disabled aria-label="${esc(monthLabel(m))}: ainda não chegou"><strong>${monthLabel(m)}</strong><span class="badge">—</span></button>`;
  const [t,l]=fechadaC(m)?['ok','Fechada']:rotSit(m===month?s:situacaoMes(m));
  return `<button class="ctmes ${m===month?'active':''}" data-g-mes="${m}" aria-label="${esc(monthLabel(m)+': '+l)}" ${m===month?'aria-current="true"':''}><strong>${monthLabel(m)}</strong><span class="badge ${t}">${l}</span></button>`}).join('')}</div>`}
// Série da aba Resultado: os meses do ano escolhido (janeiro a dezembro) com balancete ou com venda, e o mês escolhido.
// Mês sem balancete sai da DRE estimada pela operação, marcado como estimado (caso do dono, 18/11/2026: antes um mês
// recente repetia o último balancete). Desde 17/12/2026 a série é o ano todo, e não mais os 12 meses até o escolhido.
function serieVisoes(){const a=anoSel(),cont=new Set(mesesContabeis().filter(m=>m.startsWith(a))),vend=new Set();
 for(const o of db.orders){const m=String(o.date||'').slice(0,7);if(m.startsWith(a))vend.add(m)}
 return mesesAno(a).filter(m=>m===month||cont.has(m)||vend.has(m)).map(m=>{const c=dreMes(m);return [m,c.fonte?c:dreOperacao(m)]})}
// O mês antes do escolhido para a variação dos indicadores: o anterior na série ou, em janeiro, dezembro do ano anterior.
const mesAntes=m=>{const [y,mm]=m.split('-').map(Number);return new Date(y,mm-2,15).toLocaleDateString('sv-SE').slice(0,7)};
function anteriorDe(s,i){if(i>0)return s[i-1];const pm=mesAntes(month),c=dreMes(pm);
 return c.fonte?[pm,c]:db.orders.some(o=>String(o.date||'').startsWith(pm))?[pm,dreOperacao(pm)]:null}

// Valor em R$ curto para os indicadores (o valor exato fica no title).
const compacto=x=>{const a=Math.abs(x),s=x<0?'-':'',f=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});return a>=1e6?`${s}R$ ${f(a/1e6)} mi`:a>=1e4?`${s}R$ ${f(a/1e3)} mil`:money(x)};
// Custos fixos (pessoal, administrativas, depreciação e aluguel) e ponto de equilíbrio (fixos ÷ margem de contribuição).
function estrutura(x){const v=x.v,rb=v.receita||1,alug=Math.max(0,-(x.det?.comerciais||[]).filter(c=>/alugu/.test(normalized(c.descricao))).reduce((a,c)=>a+c.valor,0));
 const fixos=-(v.trabalhistas+v.administrativas+(v.depreciacao||0))+alug,mc=(v['=mb']+v.comerciais+alug)/rb;return {fixos,pe:mc>0?fixos/mc:null}}
// Minilinha dos meses da série num indicador: a linha discreta, o mês escolhido destacado e o valor de cada mês ao passar o mouse.
function spark(s,f,fmt,nome){const p=s.map(([m,x],i)=>({i,m,y:f(x),est:x.fonte==='operação'})).filter(q=>Number.isFinite(q.y));if(p.length<2)return '';
 const W=120,H=32,ys=p.map(q=>q.y),mx=Math.max(...ys),mn=Math.min(...ys),X=i=>3+i*(W-6)/Math.max(1,s.length-1),Y=y=>mx===mn?H/2:H-4-(y-mn)/(mx-mn)*(H-8),fim=p.at(-1),u=p.find(q=>q.m===month)||fim;
 const pts=p.map(q=>`${X(q.i).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ');
 return `<svg class="kspark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nome)} mês a mês em ${anoSel()}"><path d="M${X(p[0].i).toFixed(1)},${H} L${pts.replace(/ /g,' L')} L${X(fim.i).toFixed(1)},${H} Z" fill="var(--accent)" opacity=".08"/><polyline points="${pts}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(u.i).toFixed(1)}" cy="${Y(u.y).toFixed(1)}" r="3" fill="var(--accent)" stroke="var(--panel)" stroke-width="1.5"/>${p.map(q=>`<circle cx="${X(q.i).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="7" fill="transparent"><title>${monthLabel(q.m)}${q.est?' (estimada)':''}: ${fmt(q.y)}</title></circle>`).join('')}</svg>`}

// Resultado (Resultado + Visões e indicadores numa tela só), na série acima. A tabela mostra valores, % da receita
// (análise vertical) ou a variação sobre o mês anterior (análise horizontal).
function resultadoView(){const s=serieVisoes(),iSel=Math.max(0,s.findIndex(([m])=>m===month)),[,d]=s[iSel],usaCont=d.fonte!=='operação',cont=d,v=d.v,rb=v.receita||1,antE=anteriorDe(s,iSel),ant=antE?antE[1]:null;
 const estM=x=>x.fonte==='operação',rot=([m,x])=>monthLabel(m)+(estM(x)?' (estimada)':''),modoT=['av','ah'].includes(ui.vis)?ui.vis:'valores';
 const acum={};for(const [,x] of s)if(!estM(x))for(const [k] of DRE)acum[k]=round((acum[k]||0)+(x.v[k]||0));
 // % RB da coluna ao lado (Acumulado contábil); sem meses contábeis, sobre o mês do cabeçalho.
 const pb=acum.receita?acum:v,pbRb=pb.receita||1;
 const cell=x=>`<td class="num ${x<0?'red':''}">${Math.abs(x)<0.005?'<span class="caption">–</span>':fmtN(x)}</td>`;
 const celula=(val,x,prev)=>{if(modoT==='av')return `<td class="num caption">${x.v.receita?pctf(val/x.v.receita*100):'–'}</td>`;
  if(modoT==='ah')return prev==null||Math.abs(prev)<0.005?'<td class="num caption">–</td>':(p=>`<td class="num ${p<0?'red':''}">${pctf(p)}</td>`)((val-prev)/Math.abs(prev)*100);return cell(val)};
 const contasDe=k=>{const m=new Map();for(const [,x] of s)for(const c of x.det?.[k]||[])m.set(c.conta+'|'+c.descricao,[c.conta,c.descricao]);return [...m.values()]};
 const valorConta=(x,k,conta,desc)=>(x.det?.[k]||[]).filter(c=>c.conta===conta&&c.descricao===desc).reduce((a,c)=>a+c.valor,0);
 const linhaDe=(val)=>s.map(([,x],i)=>celula(val(x),x,i?val(s[i-1][1]):null)).join('');
 const linhas=DRE.flatMap(([k,l,t])=>{const row=`<tr class="${t==='total'?'total':'grupo'}"><td>${l}</td>${linhaDe(x=>x.v[k]||0)}<td class="num">${fmtN(acum[k]||0)}</td><td class="num caption">${pctf((pb[k]||0)/pbRb*100)}</td></tr>`;
  if(t==='total'||!ui.detalhe)return [row];return [row,...contasDe(k).map(([conta,desc])=>{const ac=round(s.filter(([,x])=>!estM(x)).reduce((a,[,x])=>a+valorConta(x,k,conta,desc),0));
   return `<tr class="conta"><td>${esc(desc.trim())} <span class="caption">${conta==='ajuste'?'':esc(conta)}</span></td>${linhaDe(x=>valorConta(x,k,conta,desc))}<td class="num">${fmtN(ac)}</td><td class="num caption">${acum.receita?pctf(ac/pbRb*100):''}</td></tr>`})]});
 const g=G(),exc=Object.keys(g.excluir).filter(k=>g.excluir[k]);
 // Indicadores do mês: valor, variação sobre o mês anterior da série (seta e sinal, cor pelo que é bom) e a linha dos
 // meses da série (a tendência que antes ficava no gráfico "Margens mês a mês").
 const fx=x=>estrutura(x),pctRb=k=>x=>x.v.receita?x.v[k]/x.v.receita*100:NaN,absRb=k=>x=>x.v.receita?Math.abs(x.v[k])/x.v.receita*100:NaN;
 const {fixos,pe}=fx(d),antM=antE?new Date(antE[0]+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'short'}):'';
 const despesas=['cmv','impostos','comerciais','trabalhistas','administrativas','outras'].map(k=>[LNAME[k].replace(/^\(.\)\s*/,''),-v[k]]).filter(([,val])=>val>0);
 const kt=[
  ['Receita bruta',x=>x.v.receita,'%',true,compacto,usaCont?'Contábil':'Estimativa pelos pedidos'],
  ['Margem bruta',pctRb('=mb'),'pp',true,pctf,money(v['=mb'])],
  ['EBITDA',x=>x.v['=ebitda'],'pp',true,compacto,pctf(v['=ebitda']/rb*100)+' da receita',pctRb('=ebitda')],
  ['Lucro líquido',x=>x.v['=ll'],'pp',true,compacto,pctf(v['=ll']/rb*100)+' da receita'+(usaCont?'':' · estimado'),pctRb('=ll')],
  ['Ponto de equilíbrio',x=>fx(x).pe??NaN,'%',false,compacto,'Receita mínima no mês'],
  ['Custos fixos',x=>fx(x).fixos,'%',false,compacto,'Pessoal, adm., aluguel'],
  ['CMV · % da receita',absRb('cmv'),'pp',false,pctf,money(Math.abs(v.cmv))],
  ['Tributos s/ vendas',absRb('impostos'),'pp',false,pctf,money(Math.abs(v.impostos))+' · % da receita']];
 const tiles=kt.map(([l,f,tipo,sobeBom,fmt,sub,fVar],n)=>{const val=f(d),g=fVar||f,a=ant?g(ant):NaN,b=g(d);
  const dif=!ant||!Number.isFinite(a)||!Number.isFinite(b)?null:tipo==='pp'?b-a:a?(b-a)/Math.abs(a)*100:null;
  const tom=dif==null||Math.abs(dif)<0.05?'':(dif>0)===sobeBom?'ok':'bad',txt=dif==null?'':`${tom?(dif>0?'▲':'▼'):'='} ${pctf(tom?Math.abs(dif):0)}${tipo==='pp'?' p.p.':''}`;
  const neg=(l==='EBITDA'||l==='Lucro líquido'||l==='Margem bruta')&&val<0;
  return `<div class="ktile"><div class="klabel">${l}</div><div class="kvalue ${neg?'red':''}" title="${Number.isFinite(val)?(fmt===pctf?pctf(val):money(val)):'—'}">${Number.isFinite(val)?fmt(val):'—'}</div><div class="ksub">${sub}</div>
  <div class="kdelta">${txt?`<span class="badge ${tom}">${txt}</span><span>vs ${antM}</span>`:'<span>sem mês anterior</span>'}</div>${spark(s,f,fmt===pctf?pctf:money,l)}</div>`}).join('');
 const outrosEst=s.filter(([m,x])=>m!==month&&estM(x)).map(([m])=>monthLabel(m));
 return `<div class="row wrap" style="justify-content:space-between;margin-bottom:14px">${tabs('modo',ui.modo,[['contabil','DRE contábil'],['gerencial','DRE gerencial']])}<span class="caption">${ui.modo==='gerencial'?`Gerencial: ${exc.length} conta(s) excluída(s) e ${g.ajustes.length} ajuste(s). <button class="quiet small" data-g="toggle-ajustes">${ui.ajustes?'Fechar os ajustes':'Editar os ajustes'}</button>`:'Contábil: exatamente o balancete do escritório.'}</span></div>
 ${ui.modo==='gerencial'&&ui.ajustes?ajustesView():''}
 <div class="notice">${usaCont?`<strong>Fonte: contabilidade (${cont.fonte}) de ${monthLabel(month)}.</strong> Movimento do mês de cada conta (crédito − débito), na estrutura da DRE gerencial do Excel. ${cont.pend?`${cont.pend} contas ainda sem classificação confirmada — confira em <button class="quiet small" data-g-tab="cont:competencia">Competência</button>.`:'Todas as contas classificadas.'}`:`<strong>Sem contabilidade importada para ${monthLabel(month)}: DRE estimada pela operação, para acompanhar (não para fechar).</strong> Receita, tarifas e CMV dos pedidos (${pctf(d.cobertura)} dos itens com custo); tributos ${d.est?.nomeRef?`pela alíquota efetiva de ${esc(d.est.nomeRef)}`:'pela premissa de Preços'}; ${d.est?.lancadas?.length?`despesas lançadas no mês em ${d.est.lancadas.map(k=>LNAME[k].replace(/^\(.\)\s*/,'').toLowerCase()).join(', ')}`:'nenhuma despesa lançada no mês ainda'}${d.est?.medias?.length?` e, onde ainda não há lançamento, a média dos meses fechados${d.est.fr<1?` proporcional aos ${d.est.dias} de ${d.est.dm} dias já passados`:''}`:''}. Use <button class="quiet small" data-g="toggle-detalhe">Mostrar contas</button> para ver de onde vem cada valor. Os arquivos do escritório entram em <button class="quiet small" data-g-tab="cont:competencia">Competência</button>.`}${outrosEst.length?`<br>Sem balancete de ${outrosEst.join(', ')}: esses meses saem da DRE estimada pela operação, marcados "estimada" — para acompanhar, não para fechar. Quando o balancete chegar, os números se ajustam sozinhos.`:''}</div>
 <div class="kpis" role="group" aria-label="Indicadores de ${monthLabel(month)}">${tiles}</div>
 <div class="tablebox" style="margin-bottom:22px"><div class="tabletop"><div><h2>DRE ${ui.modo==='gerencial'?'gerencial':'contábil'} do e-commerce</h2><p class="caption">${modoT==='av'?'Cada mês em % da sua receita bruta (análise vertical).':modoT==='ah'?'Variação de cada mês sobre o mês anterior (análise horizontal).':'Movimento do mês, em R$.'}</p></div><div class="row wrap">${tabs('vis',modoT,[['valores','Valores'],['av','% da receita'],['ah','Variação']])}<button class="small ${ui.detalhe?'primary':''}" data-g="toggle-detalhe">${ui.detalhe?'Ocultar contas':'Mostrar contas'}</button><button class="small" data-g="export-dre">${icon('download')} Exportar</button></div></div><div class="tablewrap"><table class="dre"><thead><tr><th>Linha</th>${s.map(([m,x])=>`<th class="num ${m===month?'purple':''}">${monthLabel(m)}${estM(x)?`<br><span class="caption">estimada${x.est?.fr>0&&x.est.fr<1?` · parcial (${x.est.dias}/${x.est.dm} dias)`:''}</span>`:''}</th>`).join('')}<th class="num">Acumulado ${anoSel()}<br><span class="caption">contábil</span></th><th class="num">% RB<br><span class="caption">${acum.receita?'do acumulado':monthLabel(month)}</span></th></tr></thead><tbody>${linhas.join('')}</tbody></table></div></div>
 <div class="grid charts"><div class="card"><div class="cardhead"><h2>Cascata de ${monthLabel(month)}</h2>${icon('chart')}</div>${cascata(v)}</div>
 <div class="card"><div class="cardhead"><h2>Para onde vai cada R$ 100 vendidos · ${rot(s[iSel])}</h2></div><div class="hbars">${despesas.map(([l,val])=>`<div class="hbar"><span class="hbarlabel">${l}</span><strong>R$ ${(val/rb*100).toFixed(2).replace('.',',')}</strong><div class="bar"><i style="width:${Math.min(100,val/rb*100)}%;background:var(--accent)"></i></div></div>`).join('')}<div class="hbar"><span class="hbarlabel"><strong>Sobra (lucro líquido)</strong></span><strong class="${v['=ll']<0?'red':'green'}">R$ ${(v['=ll']/rb*100).toFixed(2).replace('.',',')}</strong><div class="bar"><i style="width:${Math.max(0,v['=ll']/rb*100)}%;background:var(--green)"></i></div></div></div></div></div>`}


function confronto(cont,usaCont){const ops=db.orders.filter(o=>o.date.startsWith(month)),nfs=round(ops.reduce((a,o)=>a+o.gross,0)),tarOp=round(ops.reduce((a,o)=>a+(o.feeSource&&o.feeSource!=='Bling'?o.fee:0),0)),rec=round(db.receipts.filter(r=>r.date.startsWith(month)).reduce((a,r)=>a+r.amount,0));
 return `${[['Receita contábil',usaCont?cont.v.receita:null,'NFs no Bling',nfs],['Despesas c/ e-commerce (contábil)',usaCont?-(cont.tarifas):null,'Tarifas das plataformas',tarOp]].map(([a,av,b,bv])=>`<div class="listline"><span>${a}</span><strong>${av==null?'—':money(av)}</strong></div><div class="listline"><span>${b}</span><strong>${money(bv)}</strong></div>${av!=null?`<div class="listline"><span>Diferença</span><strong class="${Math.abs(av-bv)>1?'gold':'green'}">${money(av-bv)}</strong></div>`:''}`).join('<div style="height:8px"></div>')}
 <div class="listline"><span>Repasses recebidos no mês</span><strong>${money(rec)}</strong></div><p class="caption">Diferenças costumam vir de competência (NF × lançamento), devoluções e tarifas lançadas por extrato. A conferência lançamento a lançamento vem com o razão.</p>`}

// Cascata: da receita bruta ao lucro líquido.
function cascata(v){const passos=[['Receita bruta',v.receita,'base'],['Deduções',v.devolucoes+v.impostos],['CMV',v.cmv],['Comerciais',v.comerciais],['Trabalhistas',v.trabalhistas],['Administrativas',v.administrativas],['Outras',v.outras],['Depreciação',v.depreciacao],['Financeiro',v.rec_fin+v.desp_fin],['IR/CSLL',v.ir],['Lucro líquido',v['=ll'],'base']];
 let acc=0;const bars=passos.map(([l,x,t])=>{let from,to;if(t){from=0;to=x;acc=x}else{from=acc;to=acc+x;acc=to}return {l,x,from,to,t}});const max=Math.max(1,...bars.map(b=>Math.max(b.from,b.to))),min=Math.min(0,...bars.map(b=>Math.min(b.from,b.to))),H=180,W=bars.length*56,y=val=>H-((val-min)/(max-min))*H;
 return `<svg viewBox="0 0 ${W} ${H+44}" class="cascata" role="img" aria-label="Cascata da receita bruta ao lucro líquido">${bars.map((b,i)=>{const top=y(Math.max(b.from,b.to)),h=Math.max(1,Math.abs(y(b.from)-y(b.to)));const cor=b.t?(b.x<0?'var(--red)':'var(--accent)'):b.x<0?'var(--red)':'var(--green)';return `<rect x="${i*56+8}" y="${top}" width="40" height="${h}" rx="3" fill="${cor}" opacity="${b.t?1:.8}"><title>${b.l}: ${money(b.x)}</title></rect><text x="${i*56+28}" y="${H+14}" text-anchor="middle">${b.l.split(' ')[0]}</text><text x="${i*56+28}" y="${H+28}" text-anchor="middle" class="${b.x<0?'neg':''}">${Math.abs(b.x)>=1000?(b.x/1000).toFixed(0)+'k':Math.round(b.x)}</text>`}).join('')}<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/></svg>`}

function ajustesView(){const g=G(),{contas}=movimentos(month),opts=LINHAS.filter(([k])=>k!=='ignorar').map(([k,l])=>`<option value="${k}">${l}</option>`).join('');
 const exc=contas.filter(c=>(db.accMap[c.conta]?.linha||suggest(c.conta,c.descricao))!=='ignorar');
 return `<div class="grid two" style="margin-bottom:22px"><div class="card"><div class="cardhead"><div><h2>Contas fora da visão gerencial</h2><p class="caption">Marque o que não deve pesar no resultado gerencial (ex.: perda de crédito de subvenção). A DRE contábil não muda.</p></div></div>
 <div class="tablewrap" style="max-height:340px"><table><tbody>${exc.sort((a,b)=>String(a.conta).localeCompare(String(b.conta))).map(c=>`<tr><td><label class="row" style="margin:0"><input type="checkbox" class="check" data-g-exc="${esc(c.conta)}" ${g.excluir[c.conta]?'checked':''}> ${esc(c.descricao.trim())}</label><span class="caption">${esc(c.conta)} · ${LNAME[db.accMap[c.conta]?.linha||suggest(c.conta,c.descricao)]}</span></td><td class="num ${c.valor<0?'red':''}">${fmtN(c.valor)}</td></tr>`).join('')}</tbody></table></div></div>
 <div class="card"><div class="cardhead"><div><h2>Lançamentos gerenciais de ${monthLabel(month)}</h2><p class="caption">Inclua o que a contabilidade não reflete como você quer ver (valores negativos = despesa).</p></div></div>
 ${g.ajustes.filter(a=>a.month===month).map(a=>`<div class="listline"><span>${esc(a.descricao)}<br><span class="caption">${LNAME[a.linha]}</span></span><div class="row"><strong class="${a.valor<0?'red':'green'}">${money(a.valor)}</strong><button class="small quiet" data-g-delaj="${esc(a.id)}" aria-label="Remover">${icon('trash')}</button></div></div>`).join('')||'<p class="caption">Nenhum ajuste neste mês.</p>'}
 <div class="grid two" style="margin-top:12px"><div><label for="ajLinha">Linha da DRE</label><select id="ajLinha" style="width:100%">${opts}</select></div><div><label for="ajValor">Valor (R$)</label><input id="ajValor" type="text" placeholder="-1.500,00" style="width:100%"></div></div>
 <label for="ajDesc">Descrição</label><input id="ajDesc" style="width:100%" placeholder="Ex.: rateio de despesas da matriz">
 <div class="row" style="margin-top:12px"><button class="primary small" data-g="aj-add">${icon('check')} Incluir ajuste</button><button class="small" data-g="aj-copy">Repetir ajustes do mês anterior</button></div></div></div>`}

// ─── Competência: os arquivos do escritório de um mês, num lugar só, com a conferência do que já existe ───
// A conferência usa só o que já existe: o razão validado na importação (débito = crédito), o balancete com débito =
// crédito nas contas analíticas, o fecho razão × balancete conta a conta (o mesmo da aba Razão) e as contas de resultado
// sem linha da DRE confirmada. "pend" conta o que deixa a DRE do mês menos confiável; o resto é informação.
const igualC=(a,b)=>Math.abs(round(n2(a)-n2(b)))<0.01;
const btnImp=(k,l)=>`<button class="small ${/de novo/.test(l)?'':'primary'}" data-g-import="${k}">${icon('upload')} ${l}</button>`;
const btnRazao=l=>`<button class="small quiet" data-g-tab="cont:razao">${l}</button>`;
function situacaoMes(m){const bal=db.accLines.filter(l=>l.month===m&&l.kind==='balancete'),temRz=db.accLines.some(l=>l.month===m&&l.kind==='razao'),docs=db.accDocs.filter(d=>d.month===m);
 const x=temRz&&window.Razao?Razao.info(m):{carga:null},c=x.carga,itens=[],add=(estado,titulo,detalhe='',acao='')=>itens.push({estado,titulo,detalhe,acao});
 if(!bal.length&&!temRz)add('pend','Razão e balancete não importados','Sem a contabilidade do escritório, a DRE do mês fica estimada pela operação.',btnImp('razao','Importar razão')+btnImp('balancete','Importar balancete'));
 else{
  if(x.carregando)add('info','Razão: carregando a conferência…');
  else if(x.erro)add('erro','Não foi possível abrir o razão',esc(x.erro));
  else if(c){const v=c.validacao||{},dc=igualC(c.total_debito,c.total_credito);
   if(v.ok===false||!dc)add('erro','Razão gravado com diferenças',esc(v.texto||'')+(dc?'':` Débitos ${money(n2(c.total_debito))} × créditos ${money(n2(c.total_credito))}.`),btnRazao('Ver no Razão'));
   else add('ok','Razão conferido',`${Number(c.lancamentos||0).toLocaleString('pt-BR')} lançamentos · débitos = créditos (${money(n2(c.total_debito))})`)}
  else if(temRz)add('pend','Razão da importação antiga','Só os totais por conta entram na DRE. Importe de novo para conferir e consultar lançamento a lançamento.',btnImp('razao','Importar de novo'));
  else add('info','Razão não importado','Opcional: com o razão, o balancete é conferido conta a conta e cada lançamento fica para consulta.',btnImp('razao','Importar razão'));
  if(bal.length){const lv=leaves(bal),fo=bal.filter(l=>lv.has(String(l.conta))),de=round(fo.reduce((a,l)=>a+n2(l.debito),0)),cr=round(fo.reduce((a,l)=>a+n2(l.credito),0)),patrimonial=fo.some(l=>/^[12]/.test(String(l.conta).trim()));
   if(igualC(de,cr))add('ok','Balancete com débitos = créditos',`${fo.length} contas analíticas · ${money(de)}`);
   else if(!patrimonial)add('info','Balancete só com contas de resultado','Sem as contas do ativo e do passivo não dá para conferir débito = crédito. Se o escritório mandar o balancete completo, importe de novo.');
   else add('erro','Balancete com débitos diferentes dos créditos',`Débitos ${money(de)} × créditos ${money(cr)} (diferença ${money(round(de-cr))}) nas contas analíticas. Confira se o arquivo veio completo e importe de novo.`,btnImp('balancete','Importar de novo'))}
  else add('pend','Balancete não importado','A DRE usa o resumo do razão. Com o balancete, o razão é conferido conta a conta.',btnImp('balancete','Importar balancete'));
  if(c&&bal.length&&window.Razao?.fechoAgora){const F=Razao.fechoAgora(m,c.contas_resumo||[]),n=F.diferencas.length+F.soNoBalancete.filter(y=>y.grav==='erro').length;
   add(n?'erro':'ok',n?`Razão × balancete não fecha: ${n} conta(s)`:'Razão × balancete fecha conta a conta',n?'As diferenças estão na aba Razão, conta a conta.':`${F.fecham} de ${F.comparadas} contas comparadas fecham`,btnRazao('Ver o fecho'))}
  const {contas}=movimentos(m),sem=contas.filter(y=>!db.accMap[y.conta]&&suggest(y.conta,y.descricao)!=='ignorar').length;
  if(contas.length)add(sem?'pend':'ok',sem?`${sem} conta(s) de resultado sem linha da DRE confirmada`:'Contas de resultado com linha da DRE confirmada',sem?'A DRE já usa a linha sugerida; confirme ou troque logo abaixo.':'');
  const dre=docs.filter(y=>y.tipo==='dre'),lida=window.Competencia?.dreLida(m),cmp=lida&&window.CompetenciaMotor?CompetenciaMotor.compararDRE(lida,m,mesesEntre(lida.periodo?.de?.slice(0,7)||m,lida.periodo?.ate?.slice(0,7)||m).map(x=>{const d=dreMes(x,'contabil');return [x,{fonte:d.fonte,ll:d.v['=ll'],receita:d.v.receita}]})):null;
  if(cmp){const per=cmp.acumulado?` (acumulado de ${monthLabel(cmp.de)} a ${monthLabel(cmp.ate)})`:'',rec=cmp.receitaEscritorio!=null?` Receita bruta: escritório ${money(cmp.receitaEscritorio)} × daqui ${money(cmp.receitaDaqui)}.`:'';
   if(cmp.falta.length)add('info','DRE do escritório lida'+per,`Lucro líquido do escritório ${money(cmp.escritorio)}. Para comparar, faltam a contabilidade de ${cmp.falta.map(monthLabel).join(', ')}.`);
   else if(cmp.fecha)add('ok','DRE do escritório = DRE daqui'+per,`Lucro líquido ${money(cmp.escritorio)}.${rec}`);
   else add('erro','DRE do escritório diferente da daqui'+per,`Lucro líquido: escritório ${money(cmp.escritorio)} × daqui ${money(cmp.daqui)} (diferença ${money(cmp.dif)}).${rec} Confira as contas classificadas como "ignorar" e as contas novas.`)}
  else add(dre.length?'ok':'info',dre.length?'DRE do escritório anexada':'DRE do escritório não anexada',dre.length?esc(dre.map(y=>y.nome).join(', '))+(dre.some(y=>/\.pdf$/i.test(y.nome))?' · os valores não foram lidos (PDF sem texto ou sem a linha do lucro líquido)':''):'Recomendado: anexe o PDF: os valores são lidos e comparados com a DRE daqui.')}
 const pend=itens.filter(i=>i.estado==='pend'||i.estado==='erro').length;
 return {itens,pend,erro:itens.some(i=>i.estado==='erro'),arquivos:!!(bal.length||temRz||docs.length),carregando:!!x.carregando}}
const rotSit=s=>!s.arquivos?['','Sem arquivos']:s.carregando?['info','Carregando…']:s.pend?[s.erro?'bad':'warn',`${s.pend} pendência${s.pend>1?'s':''}`]:['ok','Conferido'];
const ESTADO_C={ok:['ok','OK'],pend:['warn','Pendente'],erro:['bad','Diferença'],info:['info','Info']};
const TIPOS_DOC=[['dre','DRE do escritório'],['outros','Outros (apurações, guias, folha…)'],['razao','Razão (arquivo)'],['balancete','Balancete (arquivo)']],TIPO_DOC=Object.fromEntries(TIPOS_DOC);
// Os 12 meses que terminam na competência do topo (o mês tem arquivo ou não).
function mesesEntre(de,ate){const out=[];let [y,m]=de.split('-').map(Number);for(let i=0;i<36;i++){const k=`${y}-${String(m).padStart(2,'0')}`;if(k>ate)break;out.push(k);m++;if(m>12){m=1;y++}}return out}
function competenciaView(s){const C=window.Competencia,fx=fechadaC(month),docs=db.accDocs.filter(d=>d.month===month),bal=db.accLines.filter(l=>l.month===month&&l.kind==='balancete'),rz=window.Razao?.lancamentos(month),rzAnt=db.accLines.filter(l=>l.month===month&&l.kind==='razao').length,cloud=window.Cloud?.ws,[tom,txt]=rotSit(s);
 const linhaArq=(t,det,ok,botoes,opcional)=>`<div class="listline"><span><strong>${t}</strong> <span class="badge ${ok?'ok':opcional?'info':'warn'}">${ok?'Recebido':opcional?'Opcional':'Pendente'}</span><br><span class="caption">${det}</span></span><div class="row wrap" style="justify-content:flex-end">${botoes}</div></div>`;
 const temRz=rz!=null||rzAnt>0,va=C?.versaoAtiva(month),so=h=>fx?'':h;
 const arquivos=`<div class="card ctarquivos"><div class="cardhead"><div><h2>Arquivos de ${monthLabel(month)}</h2><p class="caption">Tudo o que o escritório manda para a competência entra aqui.${C&&!fx?' Solte aqui vários arquivos de uma vez (de um ou de vários meses).':''}</p></div>${C&&!fx?`<div class="row wrap" style="justify-content:flex-end">${C.botaoVarios()}</div>`:''}</div>
 ${linhaArq('Razão',rz!=null?`${rz.toLocaleString('pt-BR')} lançamentos, validados na importação`:rzAnt?`${rzAnt.toLocaleString('pt-BR')} linhas da importação antiga (só os totais)`:'Planilha ou PDF do razão de todas as contas',temRz,`${so(btnImp('razao',temRz?'Importar de novo':'Importar razão'))}${rz!=null?btnRazao('Consultar'):''}${temRz?so('<button class="small quiet" data-g-clear="razao">Limpar</button>'):''}`,bal.length>0)}
 ${linhaArq('Balancete',bal.length?`${bal.length.toLocaleString('pt-BR')} contas importadas${va?` · versão ${va.versao}`:''}`:'Planilha do balancete do mês (uma linha por conta), conferida antes de gravar',bal.length>0,`${so(btnImp('balancete',bal.length?'Importar de novo':'Importar balancete'))}${bal.length?so('<button class="small quiet" data-g-clear="balancete">Limpar</button>'):''}`)}
 <div class="listline"><span><strong>Anexos</strong><br><span class="caption">PDFs e planilhas do escritório, guardados com a competência${cloud?'':' · modo local: o anexo fica só registrado (arquivos exigem o modo nuvem)'}</span></span>${so(`<div class="row wrap" style="justify-content:flex-end"><select id="gAnexoTipo" aria-label="Tipo do anexo">${TIPOS_DOC.map(([k,l])=>`<option value="${k}" ${ui.anexo===k?'selected':''}>${l}</option>`).join('')}</select><label class="small upbtn">${icon('file')} Anexar arquivo<input type="file" data-g-attach="escolher" hidden></label></div>`)}</div>
 ${docs.map(x=>`<div class="listline"><span>${icon('file')} ${esc(x.nome)}<br><span class="caption">${esc(TIPO_DOC[x.tipo]||x.tipo||'')} · ${new Date(x.time).toLocaleString('pt-BR')}${x.size?' · '+Math.ceil(x.size/1024)+' KB':''}</span></span><div class="row">${x.path?`<button class="small quiet" data-g-open="${esc(x.id)}">Abrir</button>`:''}${so(`<button class="small quiet" data-g-deldoc="${esc(x.id)}" aria-label="Remover ${esc(x.nome)}">${icon('trash')}</button>`)}</div></div>`).join('')}</div>`;
 const conf=`<div class="card"><div class="cardhead"><div><h2>Conferência de ${monthLabel(month)}</h2><p class="caption">Feita com os arquivos importados. Pendência e diferença deixam a DRE do mês menos confiável.</p></div><div class="row wrap" style="justify-content:flex-end"><span class="badge ${tom}">${txt}</span>${C?C.botaoFechar(month,s):''}</div></div>
 ${s.itens.map(i=>{const [t,l]=ESTADO_C[i.estado];return `<div class="listline"><span><span class="badge ${t}">${l}</span> <strong>${i.titulo}</strong>${i.detalhe?`<br><span class="caption">${i.detalhe}</span>`:''}</span>${i.acao&&!(fx&&/data-g-import/.test(i.acao))?`<div class="row wrap" style="justify-content:flex-end">${i.acao}</div>`:''}</div>`}).join('')}</div>`;
 return `<div class="notice"><strong>Competência de ${monthLabel(month)}.</strong> Importe aqui o razão e o balancete do escritório e anexe os PDFs. A conferência ao lado diz se o mês está pronto para a DRE; clique num mês da faixa acima para trocar.</div>
 ${C?C.fechamentoHtml(month,s,dreMes(month)):''}
 <div class="grid two" style="margin-bottom:22px">${arquivos}${conf}</div>
 ${C?C.historicoHtml(month):''}
 ${planoView(!!ui.classif)}
 <div class="card"><div class="cardhead"><h2>Contabilidade × operação · ${monthLabel(month)}</h2>${icon('link')}</div>${(c=>confronto(c,!!c.fonte))(dreMes(month))}</div>`}

// Classificação das contas: na conferência, só as contas de resultado novas (sem linha confirmada); "Ver todas as
// contas" abre a lista inteira com busca e filtro. A classificação vale para todos os meses.
function planoView(todas){const {contas}=movimentos(month);if(!contas.length)return '';const q=normalized(ui.search);
 let list=contas.map(c=>({...c,map:db.accMap[c.conta],sug:suggest(c.conta,c.descricao)}));
 if(todas){list=list.filter(c=>!q||normalized(c.conta+' '+c.descricao).includes(q));if(ui.mapFilter==='pendentes')list=list.filter(c=>!c.map)}else list=list.filter(c=>!c.map&&c.sug!=='ignorar');
 const head=`<div class="tabletop"><div><h2>${todas?'Classificação de todas as contas':list.length?`Contas novas para classificar (${list.length})`:'Classificação das contas'}</h2><p class="caption">${!todas&&!list.length?`Todas as contas de resultado de ${monthLabel(month)} têm linha da DRE confirmada.`:'Cada conta de resultado vai para uma linha da DRE. A sugestão vem da classificação e do nome da conta; confirme ou troque. Vale para todos os meses.'}</p></div><div class="row wrap"><button class="small" data-g="toggle-classif">${todas?'Só as contas novas':'Ver todas as contas'}</button>${list.some(c=>!c.map)?`<button class="small primary" data-g="accept-all">${icon('check')} Confirmar todas as sugestões</button>`:''}</div></div>`;
 if(!todas&&!list.length)return `<div class="tablebox" style="margin-bottom:22px">${head}</div>`;
 return `<div class="tablebox" style="margin-bottom:22px">${head}${todas?`<div class="filters" style="padding:0 20px"><input type="search" id="gSearch" placeholder="Buscar conta…" value="${esc(ui.search)}"><select id="gMapFilter"><option value="pendentes" ${ui.mapFilter==='pendentes'?'selected':''}>Só não confirmadas</option><option value="todas" ${ui.mapFilter==='todas'?'selected':''}>Todas as contas</option></select></div>`:''}
 <div class="tablewrap"><table><thead><tr><th>Conta</th><th>Descrição</th><th class="num">Movimento no mês</th><th>Linha da DRE</th></tr></thead><tbody>${list.slice(0,600).map(c=>`<tr><td>${esc(c.conta)}</td><td>${esc(c.descricao)}</td><td class="num ${c.valor<0?'red':''}">${money(c.valor)}</td><td><select data-g-map="${esc(c.conta)}" data-desc="${esc(c.descricao)}" aria-label="Linha da DRE de ${esc(c.conta)}">${LINHAS.map(([k,l])=>`<option value="${k}" ${(c.map?.linha||c.sug)===k?'selected':''}>${l}${!c.map&&c.sug===k?' (sugerida)':''}</option>`).join('')}</select></td></tr>`).join('')||'<tr><td colspan="4" class="empty">Todas as contas estão classificadas.</td></tr>'}</tbody></table></div></div>`}


const fechadaC=m=>!!window.Competencia?.fechada(m),avisoFechada=m=>toast(`A competência ${monthLabel(m)} está fechada: reabra (com o motivo) para mudar o que é dela.`);
function importAccounting(kind){const razao=kind==='razao';if(fechadaC(month))return avisoFechada(month);if(razao&&window.Razao)return Razao.importar();if(!razao&&window.Competencia)return Competencia.importar(month);TableImport.open({title:razao?`Importar razão · ${monthLabel(month)}`:`Importar balancete · ${monthLabel(month)}`,
 hint:razao?'Uma linha por lançamento. Se o razão vier agrupado por conta (a conta aparece só no título do bloco), escolha a coluna de conta mesmo assim: linhas sem conta herdam a conta anterior.':'Uma linha por conta. Contas sintéticas (totalizadoras) são ignoradas automaticamente no cálculo.',
 fields:razao?[{key:'conta',label:'Conta',required:true,aliases:['codigo','cod conta','conta contabil','classificacao']},{key:'descricao',label:'Descrição da conta',aliases:['nome da conta','descricao','nome']},{key:'data',label:'Data',aliases:['data lancamento','dt']},{key:'historico',label:'Histórico',aliases:['historico','complemento']},{key:'debito',label:'Débito',required:true,aliases:['debito','valor debito','deb']},{key:'credito',label:'Crédito',required:true,aliases:['credito','valor credito','cred']},{key:'saldo',label:'Saldo',aliases:['saldo','saldo atual']}]
  :[{key:'conta',label:'Conta',required:true,aliases:['codigo','cod conta','conta contabil','classificacao']},{key:'reduzido',label:'Código reduzido (opcional)',aliases:['reduzido','cod reduzido','codigo reduzido','red','conta reduzida']},{key:'descricao',label:'Descrição',required:true,aliases:['nome da conta','descricao','nome']},{key:'saldo_anterior',label:'Saldo anterior',aliases:['saldo anterior','sld anterior']},{key:'debito',label:'Débito',required:true,aliases:['debito','debitos']},{key:'credito',label:'Crédito',required:true,aliases:['credito','creditos']},{key:'saldo',label:'Saldo atual',aliases:['saldo atual','saldo final','sld atual']}],
 confirmLabel:'Importar para a competência',
 onConfirm(rows,meta){let conta='',desc='';const out=[];rows.forEach((r,i)=>{if(r.conta){conta=r.conta;desc=r.descricao||desc}else if(!razao)return;if(!conta)return;const deb=Math.abs(TableImport.num(r.debito)),cred=Math.abs(TableImport.num(r.credito));if(!deb&&!cred&&razao)return;
   out.push({id:`${kind}-${month}-${i}`,month,kind,conta:String(conta).trim(),descricao:r.descricao||desc,data:TableImport.date(r.data)||null,historico:r.historico||'',debito:round(deb),credito:round(cred),saldoAnterior:r.saldo_anterior?TableImport.num(r.saldo_anterior):null,saldo:r.saldo?TableImport.num(r.saldo):null,...(!razao&&r.reduzido?{reduzido:String(r.reduzido).trim()}:{})})});
  if(!out.length)return toast('Nenhuma linha válida encontrada. Confira o mapeamento das colunas.');
  db.accLines=db.accLines.filter(l=>!(l.month===month&&l.kind===kind)).concat(out);audit(`${razao?'Razão':'Balancete'} importado`,`${meta.file}: ${out.length} linhas · ${month}`);render();toast(`${out.length} linhas importadas.`)}})}

async function attach(tipo,file){if(!file)return;if(fechadaC(month))return avisoFechada(month);if(window.Competencia){if(await Competencia.anexar(month,tipo,file)){render();toast('Arquivo anexado.')}return}const id=uid(),doc={id,month,tipo,nome:file.name,size:file.size,time:new Date().toISOString(),path:null};
 if(window.Cloud?.ws){const path=`${Cloud.ws}/${month}/${id}-${file.name.replace(/[^\w.\-]+/g,'_')}`;const {error}=await Cloud.client.storage.from('contabil').upload(path,file,{upsert:false});if(error)return toast('Falha ao enviar: '+error.message);doc.path=path}
 db.accDocs.push(doc);audit('Documento contábil anexado',`${month} · ${tipo} · ${file.name}`);render();toast('Arquivo anexado.')}

// ═════════════════════════ PREÇOS E SIMULADOR ═════════════════════════
function defaultsPricing(){return {impostos:8,ads:3,fixos:5,juros:0,margemAlvo:15,
 canais:{'Mercado Livre':{comissao:16.5,fixa:0,servico:0,frete:0,cupom:0,faixaAte:79,faixaValor:6.75,ativo:true},'Mercado Livre Clássico':{comissao:11.5,fixa:0,servico:0,frete:0,cupom:0,faixaAte:79,faixaValor:6.75,ativo:true},'Shopee':{comissao:14,fixa:4,servico:6,frete:0,cupom:0,faixaAte:0,faixaValor:0,ativo:true},
  'Magalu':{comissao:16,fixa:5,servico:0,frete:0,cupom:0,faixaAte:0,faixaValor:0,ativo:true},'Site próprio':{comissao:0,fixa:0,servico:4,frete:0,cupom:0,faixaAte:0,faixaValor:0,ativo:false}}}}
// Resultado unitário de um preço num canal. Tudo em R$ por unidade.
// Regras e simulador (precos) saiu em 18/11/2026: as regras foram para Preços e margem › Regras de venda e o simulador
// para o painel "A conta" da Formação de preço (web/precificacao.js, web/formacao.js; a conta é web/preco-motor.js).
// Fica aqui só a importação da planilha de custos e preços (Custo do produto e Custos e embalagens).
function importPrecos(){TableImport.open({title:'Importar planilha de preços e custos',hint:'Uma linha por produto. Colunas de preço por canal são opcionais; SKUs já cadastrados são atualizados.',
 fields:[{key:'sku',label:'SKU',required:true,aliases:['codigo','cod','referencia','sku']},{key:'nome',label:'Produto',aliases:['descricao','nome','produto','titulo']},{key:'custo',label:'Custo',required:true,aliases:['custo','custo unitario','preco de custo','cmv','custo medio']},{key:'embalagem',label:'Embalagem',aliases:['embalagem','custo embalagem']},{key:'categoria',label:'Categoria',aliases:['categoria','linha','familia']},
  {key:'Mercado Livre',label:'Preço Mercado Livre',aliases:['mercado livre','ml','preco ml','preco mercado livre']},{key:'Shopee',label:'Preço Shopee',aliases:['shopee','preco shopee']},{key:'Magalu',label:'Preço Magalu',aliases:['magalu','preco magalu']},{key:'Site próprio',label:'Preço site',aliases:['site','loja','preco site','preco venda','preco']},
  ...CANAIS_PRECO().filter(c=>!['Mercado Livre','Mercado Livre Clássico','Shopee','Magalu','Site próprio'].includes(c)).map(c=>({key:c,label:'Preço '+c,aliases:[normalized(c),'preco '+normalized(c)]}))],
 onConfirm(rows,meta){let n=0;for(const r of rows){if(!r.sku)continue;const p=db.products.find(x=>normalized(x.id)===normalized(r.sku))||(db.products.push({id:r.sku.trim(),precos:{}}),db.products.at(-1));p.nome=r.nome||p.nome||'';p.categoria=r.categoria||p.categoria||'';p.custo=round(Math.abs(TableImport.num(r.custo)));if(r.embalagem)p.embalagem=round(Math.abs(TableImport.num(r.embalagem)));p.precos={...(p.precos||{})};for(const c of CANAIS_PRECO())if(r[c])p.precos[c]=round(Math.abs(TableImport.num(r[c])));n++}
  audit('Tabela de preços importada',`${meta.file}: ${n} produtos`);render();toast(`${n} produtos importados.`)}})}

function exportCsv(name,rows){download(`${name}.csv`,csv(rows));toast('Arquivo CSV gerado.')}
function setPath(obj,path,val){const k=path.split('.');let o=obj;while(k.length>1){const x=k.shift();o=o[x]=o[x]||{}}o[k[0]]=val}

// ═════════════════════════ Registro das páginas e eventos ═════════════════════════
addPage('contabil','book','DRE e Contabilidade',contabilView,'Os arquivos do escritório de cada competência viram a DRE gerencial do e-commerce.','produtos',bindGestao);
// A rota antiga #precos leva para Preços e margem › Regras de venda (web/precificacao.js).
function bindGestao(){const s=$('#gSearch');if(s)s.oninput=e=>{ui.search=e.target.value;const pos=e.target.selectionStart;render();const a=$('#gSearch');a.focus();try{a.setSelectionRange(pos,pos)}catch{}};
 const mf=$('#gMapFilter');if(mf)mf.onchange=e=>{ui.mapFilter=e.target.value;render()};
 $$('[data-g-map]').forEach(x=>x.onchange=()=>{db.accMap[x.dataset.gMap]={linha:x.value,descricao:x.dataset.desc};save();if(!ui.classif||ui.mapFilter==='pendentes')render()});
 $$('[data-g-exc]').forEach(x=>x.onchange=()=>{G().excluir[x.dataset.gExc]=x.checked;audit('Visão gerencial',(x.checked?'Excluída':'Incluída de volta')+' a conta '+x.dataset.gExc);render()});
 const at=$('#gAnexoTipo');if(at)at.onchange=()=>{ui.anexo=at.value};
 // soltar vários arquivos no cartão "Arquivos do mês" abre a fila (web/competencia.js)
 const ca=$('.ctarquivos');if(ca&&window.Competencia&&!fechadaC(month)){ca.ondragover=e=>{e.preventDefault();ca.classList.add('soltando')};ca.ondragleave=()=>ca.classList.remove('soltando');
  ca.ondrop=e=>{e.preventDefault();ca.classList.remove('soltando');if(e.dataTransfer?.files?.length)Competencia.abrirFila(e.dataTransfer.files)}}
 $$('[data-g-attach]').forEach(x=>x.onchange=e=>attach(x.dataset.gAttach==='escolher'?($('#gAnexoTipo')?.value||'outros'):x.dataset.gAttach,e.target.files[0]))}

document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.gTab){const [g,k]=d.gTab.split(':');ui[g]=k;ui.search='';closeModal();if(g==='cont'&&page!=='contabil')navigate('contabil');render();return}
 if(d.gMes){month=d.gMes;render();return}
 if(d.gDelaj){if(fechadaC(month))return avisoFechada(month);G().ajustes=G().ajustes.filter(a=>a.id!==d.gDelaj);save();render();return}
 if(d.gImport){importAccounting(d.gImport);return}
 if(d.gClear){modal('Limpar importação',`<p>Remover ${d.gClear==='razao'?'o razão (todos os lançamentos)':'as linhas de balancete'} de ${monthLabel(month)}? Você pode importar de novo depois.</p><div class="modalfoot"><button data-action="close">Cancelar</button><button class="primary" data-g-clearok="${d.gClear}">Remover</button></div>`);return}
 if(d.gClearok){if(fechadaC(month)){closeModal();return avisoFechada(month)}if(d.gClearok==='balancete'&&window.Competencia){if(await Competencia.limpar(month)){closeModal();render()}return}if(d.gClearok==='razao'&&window.Razao&&!(await Razao.limpar(month)))return;db.accLines=db.accLines.filter(l=>!(l.month===month&&l.kind===d.gClearok));audit('Importação contábil removida',`${d.gClearok} · ${month}`);closeModal();render();return}
 if(d.gOpen){const doc=db.accDocs.find(x=>x.id===d.gOpen);if(!doc?.path||!window.Cloud?.client)return;const {data,error}=await Cloud.client.storage.from('contabil').createSignedUrl(doc.path,300);if(error)return toast(error.message);window.open(data.signedUrl,'_blank','noopener');return}
 if(d.gDeldoc){const doc=db.accDocs.find(x=>x.id===d.gDeldoc);if(!doc)return;if(fechadaC(doc.month))return avisoFechada(doc.month);if(doc.path&&window.Cloud?.client)await Cloud.client.storage.from('contabil').remove([doc.path]);db.accDocs=db.accDocs.filter(x=>x.id!==doc.id);audit('Documento contábil removido',`${doc.month} · ${doc.nome}`);render();return}
 switch(d.g){
  case'toggle-detalhe':ui.detalhe=!ui.detalhe;render();break;
  case'toggle-ajustes':ui.ajustes=!ui.ajustes;render();break;
  case'toggle-classif':ui.classif=!ui.classif;ui.search='';render();break;
  case'aj-add':{if(fechadaC(month))return avisoFechada(month);const valor=TableImport.num($('#ajValor').value),desc=$('#ajDesc').value.trim();if(!valor||!desc)return toast('Informe descrição e valor.');G().ajustes.push({id:uid(),month,linha:$('#ajLinha').value,descricao:desc,valor:round(valor)});audit('Ajuste gerencial incluído',month+' · '+desc+' · '+money(valor));render();break}
  case'aj-copy':{if(fechadaC(month))return avisoFechada(month);const [y,mm]=month.split('-').map(Number),prev=new Date(y,mm-2,15).toLocaleDateString('sv-SE').slice(0,7),src=G().ajustes.filter(a=>a.month===prev);if(!src.length)return toast('O mês anterior não tem ajustes.');for(const a of src)G().ajustes.push({...a,id:uid(),month});audit('Ajustes gerenciais repetidos',prev+' → '+month);render();break}
  case'accept-all':{const {contas}=movimentos(month);let n=0;for(const c of contas)if(!db.accMap[c.conta]){db.accMap[c.conta]={linha:suggest(c.conta,c.descricao),descricao:c.descricao};n++}audit('Classificação contábil confirmada',`${n} contas · ${month}`);render();toast(`${n} contas classificadas.`);break}
  case'export-dre':{const ss=serieVisoes();exportCsv(`DRE_${ui.modo}_${anoSel()}`,[['linha',...ss.map(([m,x])=>m+(x.fonte==='operação'?' (estimada)':''))],...DRE.map(([k,l])=>[l,...ss.map(([,x])=>x.v[k]||0)])]);break}
  case'import-precos':importPrecos();break;
 }});
ensure();
// O topo da tela DRE e Contabilidade escolhe o ano (erp.js pergunta a window.SeletorTopo antes do seletor de mês).
window.SeletorTopo=Object.assign(window.SeletorTopo||{},{contabil:seletorAno});
document.addEventListener('change',e=>{const t=e.target;if(t?.id==='gAno'&&/^\d{4}$/.test(t.value)){month=mesAoTrocarAno(t.value);render()}});
window.Gestao={dreMes,dreOperacao,serieVisoes,situacaoMes,mesAoTrocarAno,anosComDados,importarPrecos:()=>importPrecos(),abrirAba:k=>{ui.cont=k;if(page!=='contabil')navigate('contabil');else render()}};
})();
