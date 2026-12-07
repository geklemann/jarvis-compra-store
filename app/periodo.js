// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Período dos relatórios: além do mês (a competência de sempre), um DIA ou um PERÍODO livre (de… até…), para ver uma
// semana, uma quinzena, um trimestre ou qualquer intervalo. Fica no cabeçalho, no lugar do seletor de mês, só nas
// telas que sabem usar o intervalo (COM_PERIODO); nas outras (fechamento, contabilidade, metas…) continua só o mês.
// As telas perguntam Periodo.ok(data) em vez de data.startsWith(month): no modo Mês (ou numa tela só de mês) é a mesma
// conta de antes. A variável global `month` acompanha o período (o mês do fim do intervalo), para as telas de mês.
(()=>{
// Telas que filtram pelo período escolhido.
const COM_PERIODO=new Set(['dashboard','margem','crm','crmclientes','crmprodutos','crmgeo','pagar','compras','receber','vendadireta','tesouraria','concbanco','reconcile','reports']);
const iso=d=>d.toLocaleDateString('sv-SE');
const hoje=()=>iso(new Date());
const dt=s=>new Date(s+'T12:00:00');
const soma=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const fimMes=m=>{const [a,b]=m.split('-').map(Number);return iso(new Date(a,b,0,12))};
const dBR=s=>s?s.split('-').reverse().join('/'):'';
const valida=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))&&!isNaN(dt(s));
const mesAtual=()=>{try{return typeof month==='string'&&/^\d{4}-\d{2}$/.test(month)?month:hoje().slice(0,7)}catch{return hoje().slice(0,7)}};
const pg=()=>{try{return typeof page==='string'?page:''}catch{return ''}};

const st={modo:'mes',de:'',ate:''};// modo: mes | dia | periodo
try{const s=JSON.parse(sessionStorage.getItem('jv_periodo')||'null');if(s&&['mes','dia','periodo'].includes(s.modo)&&valida(s.de)&&valida(s.ate))Object.assign(st,s)}catch{}
const guardar=()=>{try{sessionStorage.setItem('jv_periodo',JSON.stringify(st))}catch{}};

const suporta=(p=pg())=>COM_PERIODO.has(p);
/** O período livre vale nesta tela? (fora das telas que o usam, e no modo Mês, vale o mês do cabeçalho) */
const ativo=(p=pg())=>st.modo!=='mes'&&suporta(p)&&valida(st.de)&&valida(st.ate);
/** Intervalo da tela {de, ate} (datas AAAA-MM-DD, inclusive). */
function intervalo(p){if(ativo(p))return {de:st.de,ate:st.ate};const m=mesAtual();return {de:m+'-01',ate:fimMes(m)}}
/** A data (AAAA-MM-DD ou com hora) está no período da tela? */
function ok(d,p){const s=String(d||'').slice(0,10);if(!ativo(p))return s.startsWith(mesAtual());return s>=st.de&&s<=st.ate}
/** Intervalo anterior, do mesmo tamanho (para comparar): 08/12–14/12 → 01/12–07/12. */
function anterior(I=intervalo()){const n=dias(I).length;return {de:soma(I.de,-n),ate:soma(I.de,-1)}}
/** Todas as datas do intervalo, em ordem. */
function dias(I=intervalo()){const out=[];for(let d=I.de;d<=I.ate&&out.length<3700;d=soma(d,1))out.push(d);return out}
/** Nome do período para títulos: "dezembro de 2026", "07/12/2026" ou "01/12/2026 a 07/12/2026". */
function rotulo(p){if(!ativo(p)){const m=mesAtual();return dt(m+'-15').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}
 return st.modo==='dia'||st.de===st.ate?dBR(st.de):`${dBR(st.de)} a ${dBR(st.ate)}`}

// Atalhos do modo Período. Semana de segunda a domingo; trimestre civil.
function atalho(k){const h=hoje(),d=dt(h),dow=(d.getDay()+6)%7,seg=soma(h,-dow),tri=Math.floor(d.getMonth()/3),a=d.getFullYear();
 const T=(ano,t)=>[iso(new Date(ano,t*3,1,12)),iso(new Date(ano,t*3+3,0,12))];
 return ({hoje:[h,h],ontem:[soma(h,-1),soma(h,-1)],semana:[seg,soma(seg,6)],semana_ant:[soma(seg,-7),soma(seg,-1)],ult7:[soma(h,-6),h],ult30:[soma(h,-29),h],
  mes:[h.slice(0,8)+'01',fimMes(h.slice(0,7))],mes_ant:(()=>{const x=iso(new Date(a,d.getMonth()-1,1,12));return [x,fimMes(x.slice(0,7))]})(),
  tri:T(a,tri),tri_ant:tri?T(a,tri-1):T(a-1,3),ano:[a+'-01-01',a+'-12-31']})[k]}
const ATALHOS=[['semana','Esta semana'],['semana_ant','Semana passada'],['ult7','Últimos 7 dias'],['ult30','Últimos 30 dias'],['mes','Este mês'],['mes_ant','Mês passado'],['tri','Este trimestre'],['tri_ant','Trimestre passado'],['ano','Este ano']];

function definir(modo,de,ate){if(de&&ate&&de>ate)[de,ate]=[ate,de];
 st.modo=modo;if(de)st.de=de;if(ate)st.ate=ate;
 if(modo==='dia')st.ate=st.de;
 if(modo!=='mes'&&valida(st.ate)){try{month=st.ate.slice(0,7)}catch{}}
 guardar();try{render()}catch{}}

/** Controle do cabeçalho: Mês | Dia | Período. `seletorMes` é o <select id="month"> de sempre (o cabeçalho liga). */
function controle(seletorMes){const m=st.modo,esc_=s=>String(s).replace(/"/g,'&quot;');
 const tabs=`<div class="segtabs perseg" role="group" aria-label="Período">${[['mes','Mês'],['dia','Dia'],['periodo','Período']].map(([k,t])=>`<button type="button" class="${m===k?'active':''}" data-per-modo="${k}" aria-pressed="${m===k}">${t}</button>`).join('')}</div>`;
 const campos=m==='mes'?seletorMes
  :m==='dia'?`<input type="date" class="perdata" data-per-dia value="${esc_(st.de)}" aria-label="Dia">`
  :`<input type="date" class="perdata" data-per-de value="${esc_(st.de)}" aria-label="De"><span class="caption">a</span><input type="date" class="perdata" data-per-ate value="${esc_(st.ate)}" aria-label="Até"><select data-per-atalho aria-label="Atalhos de período"><option value="">Atalhos…</option>${ATALHOS.map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select>`;
 return `<div class="persel">${tabs}<span class="percampos">${campos}</span></div>`}

document.addEventListener('click',e=>{const b=e.target.closest?.('[data-per-modo]');if(!b)return;e.preventDefault();const k=b.dataset.perModo;if(k===st.modo)return;
 if(k==='mes'){st.modo='mes';guardar();try{render()}catch{}return}
 // Ao trocar de modo, começa por algo útil: Dia = hoje (ou o último dia escolhido); Período = esta semana.
 if(k==='dia'){const d=valida(st.de)&&st.modo!=='mes'?st.de:hoje();definir('dia',d,d);return}
 if(valida(st.de)&&valida(st.ate)&&st.modo==='dia'){definir('periodo',st.de,st.ate);return}
 const [de,ate]=atalho('semana');definir('periodo',de,ate)});
document.addEventListener('change',e=>{const t=e.target;if(!t.matches?.('[data-per-dia],[data-per-de],[data-per-ate],[data-per-atalho]'))return;
 if(t.matches('[data-per-atalho]')){const r=t.value&&atalho(t.value);if(r)definir('periodo',r[0],r[1]);return}
 if(!valida(t.value))return;
 if(t.matches('[data-per-dia]'))definir('dia',t.value,t.value);
 else if(t.matches('[data-per-de]'))definir('periodo',t.value,valida(st.ate)?st.ate:t.value);
 else definir('periodo',valida(st.de)?st.de:t.value,t.value)});

window.Periodo={COM_PERIODO,suporta,ativo,intervalo,ok,anterior,dias,rotulo,controle,atalho,definir,modo:()=>st.modo,estado:()=>({...st})};
})();
