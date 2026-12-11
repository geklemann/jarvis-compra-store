// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
'use strict';
// Lotes de GNRE importados: motor PURO (sem DOM, sem data de hoje, sem banco) da aba Fiscal › DIFAL e GNRE › Lotes
// importados (web/gnre-lotes.js). Traz para o Jarvis as guias geradas FORA dele, com a mesma regra da rotina GNRE/Difal
// do Portal que a empresa usava (especificação recebida em 11/12/2026):
//   • leitura do TXT de pagamento do Portal GNRE (posições fixas, Latin-1), dos PDFs DARE-SP (um por guia) e do PDF
//     consolidado do Bling (uma guia por página, várias UFs);
//   • número de lote sintético dos PDFs: SP|BL + data + 8 hex do SHA-256 dos controles em ordem, unidos por "|";
//   • situação da guia (Pendente | Pago), do lote (Pendente | PagoParcial | Pago | Cancelado), vencida, e o filtro comum
//     dos recortes (Pago/Pendente olham a GUIA; PagoParcial/Cancelado olham o LOTE);
//   • arquivo .rem Itaú SISPAG CNAB 240 (layout 080/030, tributos 22, forma 91, Segmento O), byte a byte igual ao do
//     Portal: código de barras de 44 dígitos (sem os DVs) + 4 brancos, endereço em branco, CNPJ do emissor do lote,
//     seu número = nº de controle da guia;
//   • linhas das planilhas Sintético e Analítico e o CSV das guias de uma seleção de lotes do mesmo emitente.
// O texto dos PDFs vem do pdf.js (textoDasPaginas): os itens são colados sem separador e a quebra de linha do PDF vira
// "\n". As expressões aceitam espaço/quebra entre rótulo e valor, porque o extrator do Portal colava tudo.
(()=>{
const dig=v=>String(v??'').replace(/\D/g,'');
const zeros=d=>d.length>0&&/^0+$/.test(d);
const semZerosEsq=d=>{if(!d)return d;const t=d.replace(/^0+/,'');return t||'0'};
const vazioNulo=v=>{const s=String(v??'').trim();return s?s:null};
const cent=v=>Math.round((Number(v)||0)*100);
const r2=v=>Math.round((Number(v)||0)*100)/100;
const soma=(l,f)=>l.reduce((a,x)=>a+cent(f(x)),0)/100;
const MSG={
 txtVazio:'Arquivo TXT vazio.',
 txtInvalido:'Arquivo TXT inválido: esperado cabeçalho, ao menos uma guia e rodapé.',
 txtSemRodape:'Arquivo TXT inválido: rodapé (tipo 9) ausente.',
 txtSemGuias:'Arquivo TXT sem guias.',
 pdfSemTexto:'PDF sem texto extraível (scan exige OCR — não suportado).'};
const erro=m=>{const e=new Error(m);e.gnre=true;return e};

// ─── Datas e valores ───
// ddMMyyyy → AAAA-MM-DD (data inexistente, zeros ou vazio → null)
function dataDDMMAAAA(s){s=String(s||'');if(!/^\d{8}$/.test(s)||zeros(s))return null;return dataValida(+s.slice(4,8),+s.slice(2,4),+s.slice(0,2))}
// dd/MM/yyyy → AAAA-MM-DD
function dataBR(s){const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s||'').trim());return m?dataValida(+m[3],+m[2],+m[1]):null}
function dataValida(a,m,d){if(m<1||m>12||d<1)return null;const ult=new Date(Date.UTC(a,m,0)).getUTCDate();if(d>ult)return null;return `${String(a).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
// MMyyyy → AAAA-MM (mês 1–12, ano ≥ 2000)
function periodoMMAAAA(s){s=String(s||'').trim();if(!/^\d{6}$/.test(s))return null;const mm=+s.slice(0,2),aa=+s.slice(2);if(mm<1||mm>12||aa<2000)return null;return `${aa}-${String(mm).padStart(2,'0')}`}
// MM/yyyy → AAAA-MM
function periodoBR(s){const m=/^(\d{2})\/(\d{4})$/.exec(String(s||'').trim());if(!m)return null;const mm=+m[1];if(mm<1||mm>12)return null;return `${m[2]}-${m[1]}`}
// "1.234,56" → 1234.56 (pt-BR); inválido → null
function dinheiro(s){s=String(s??'').trim();if(!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(s))return null;return Number(s.replace(/\./g,'').replace(',','.'))}
const centavos15=s=>{const d=dig(s);return d?Number(d)/100:0};

// Linha digitável no agrupamento do PDF GNRE: 11 + DV + 11 + DV + 11 + DV + 11 + DV.
function linhaDigitavel(b){b=dig(b);if(b.length!==48)return null;return [0,1,2,3].map(i=>b.slice(i*12,i*12+11)+' '+b[i*12+11]).join(' ')}

// ─── TXT do Portal GNRE ───
const TAM_GUIA=1224;
const fatia=(l,i,n)=>i>=l.length?'':l.slice(i,i+n);
const RX_ICMS=/ICMS:\s*VALOR\s*TOTAL\s*=\s*R\$\s*([0-9.,]+)/i,RX_FECP=/FECP:\s*VALOR\s*TOTAL\s*=\s*R\$\s*([0-9.,]+)/i;
// Valor das informações complementares: ponto vira vírgula (como no Portal); "1.234,56" fica inválido.
const valorInfo=s=>{const t=String(s).replace(/\./g,',');return /^\d+(,\d+)?$/.test(t)?Number(t.replace(',','.')):null};
function complementares(info){if(!String(info||'').trim())return {chave:null,icms:null,fecp:null,limpa:''};
 const mi=RX_ICMS.exec(info),mf=RX_FECP.exec(info);let chave=null;
 // Chave de 44 dígitos com UF 42 (SC), também quando a UF manda com espaços no meio.
 const c=/42\d{42}/.exec(dig(info));if(c)chave=c[0];else{const s=/42(?:\s*\d){42}/.exec(info);if(s&&dig(s[0]).length===44)chave=dig(s[0])}
 let limpa=info.split('#@#').join(' ').trim();if(limpa.length>500)limpa=limpa.slice(0,500);
 return {chave,icms:mi?valorInfo(mi[1]):null,fecp:mf?valorInfo(mf[1]):null,limpa}}
function guiaDoTxt(l){
 const seq=Number(dig(fatia(l,1,4)))||0,uf=fatia(l,6,2).trim().toUpperCase(),receita=fatia(l,8,6).trim(),cnpj=dig(fatia(l,17,14));
 if(cnpj.length!==14||zeros(cnpj))throw erro(`Guia ${seq}: CNPJ emitente ausente ou inválido no TXT.`);
 const razao=fatia(l,31,60).trim()||cnpj,destRaw=dig(fatia(l,225,14)),docRaw=dig(fatia(l,544,18));
 const {chave,icms,fecp,limpa}=complementares(fatia(l,575,317).trim());
 const principal=centavos15(fatia(l,918,15)),multa=centavos15(fatia(l,933,15)),juros=centavos15(fatia(l,948,15)),atualizacao=centavos15(fatia(l,963,15));
 let barras=dig(fatia(l,978,48));if(barras.length!==48)barras=null;
 let controle=dig(fatia(l,1052,16));if(!controle||zeros(controle))controle=null;
 return {seq,uf,receita,cnpj,razao,endereco:vazioNulo(fatia(l,91,60)),municipioEmit:vazioNulo(fatia(l,151,50)),ufEmit:vazioNulo(fatia(l,201,2).toUpperCase()),cep:vazioNulo(dig(fatia(l,203,8))),
  destDoc:zeros(destRaw)?null:vazioNulo(semZerosEsq(destRaw)),destMun:vazioNulo(fatia(l,239,100)),docOrigem:!docRaw||zeros(docRaw)?null:semZerosEsq(docRaw),controle,chave,
  periodo:periodoMMAAAA(fatia(l,909,6)),venc:dataDDMMAAAA(fatia(l,892,8)),limite:dataDDMMAAAA(fatia(l,900,8)),
  principal,juros,multa,atualizacao,total:(cent(principal)+cent(multa)+cent(juros)+cent(atualizacao))/100,icms,fecp,barras,linha:linhaDigitavel(barras),info:vazioNulo(limpa)}}
// conteudo: texto já decodificado em Latin-1 (TextDecoder('latin1')).
function lerTxt(conteudo){
 if(!String(conteudo||'').trim())throw erro(MSG.txtVazio);
 const linhas=String(conteudo).replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean);
 if(linhas.length<3)throw erro(MSG.txtInvalido);
 const cab=linhas[0],rod=linhas[linhas.length-1];
 if(!rod.length||rod[0]!=='9')throw erro(MSG.txtSemRodape);
 if(rod.length<15)throw erro('Rodapé do TXT inválido.');
 const numeroLote=dig(rod.slice(1,15));if(numeroLote.length!==14)throw erro('Número do lote ausente no rodapé.');
 const hashRodape=rod.length>15?vazioNulo(rod.slice(15)):null;
 const guias=[];
 for(let i=1;i<linhas.length-1;i++){let l=linhas[i];if(!l.length||l[0]!=='1')throw erro(`Linha ${i+1}: esperado registro tipo 1 (guia).`);if(l.length<TAM_GUIA)l=l.padEnd(TAM_GUIA);guias.push(guiaDoTxt(l))}
 if(!guias.length)throw erro(MSG.txtSemGuias);
 // CNPJ do cabeçalho: os 14 dígitos antes do número do lote; senão tipo(0) + tipoId(2) + CNPJ(14).
 const dc=dig(cab),k=dc.indexOf(numeroLote);let cnpj=k>=14?dc.slice(k-14,k):dc.length>=16?dc.slice(2,16):'';
 if(!cnpj.trim())cnpj=guias[0].cnpj;
 return {numeroLote,cnpj,hashRodape,guias,origem:'txt'}}

// ─── PDFs (texto do pdf.js) ───
// paginas: [[{str,hasEOL}]] (getTextContent().items de cada página) → um texto por página.
function textoDasPaginas(paginas){return (paginas||[]).map(it=>(it||[]).map(i=>String(i.str??'')+(i.hasEOL?'\n':'')).join(''))}
// PDF baixado pela Área de Trabalho Remota/Windows App às vezes termina em "%%EO\0" ou "%%EO" + zeros: completa o %%EOF.
function consertarFimPdf(bytes){const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||[]);if(b.length<8)return b;
 const tem=()=>{for(let i=Math.max(0,b.length-64);i<=b.length-5;i++)if(b[i]===37&&b[i+1]===37&&b[i+2]===69&&b[i+3]===79&&b[i+4]===70)return true;return false};
 if(tem())return b;
 const n=b.length;if(b[n-5]===37&&b[n-4]===37&&b[n-3]===69&&b[n-2]===79&&b[n-1]===0){const c=b.slice();c[n-1]=70;return c}
 let t=n;while(t>0&&b[t-1]===0)t--;
 if(t>=4&&b[t-4]===37&&b[t-3]===37&&b[t-2]===69&&b[t-1]===79){const c=new Uint8Array(t+1);c.set(b.subarray(0,t));c[t]=70;return c}
 return b}
const um=(rx,t)=>{const m=rx.exec(t);return m?m[1]:null};

// DARE-SP (São Paulo): um PDF por guia. Nº controle = nº do DARE; receita GNRE do texto (ex.: 10010-2 → 100102).
const DARE={
 numero:/09\s*-\s*N[uú]mero do DARE\s*(\d{10,20})/i,
 linha:/(\d{11}-\d\s+\d{11}-\d\s+\d{11}-\d\s+\d{11}-\d)/,
 cnpj:/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/,
 razao:/01\s*-\s*Nome\s*\/\s*Raz[aã]o Social\s*([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 .,&\-]{2,80}?)\s*(?=\d{11}-\d|Documento|DARE|Emiss|\d{2}\s*-)/i,
 venc:/07\s*-\s*Data de Vencimento\s*(\d{2}\/\d{2}\/\d{4})/i,
 total:/08\s*-\s*Valor Total\s*R\$\s*([\d.]+,\d{2})/i,
 totalAntes:/R\$\s*([\d.]+,\d{2})\s*14\s*-\s*Valor Total/i,
 totalAlt:/14\s*-\s*Valor Total\s*R\$\s*([\d.]+,\d{2})/i,
 jurosAntes:/R\$\s*([\d.]+,\d{2})\s*10\s*-\s*Juros/i,
 juros:/10\s*-\s*Juros de Mora\s*R\$\s*([\d.]+,\d{2})/i,
 multaAntes:/R\$\s*([\d.]+,\d{2})\s*11\s*-\s*Multa/i,
 multa:/11\s*-\s*Multa[^\r\nR$]{0,60}R\$\s*([\d.]+,\d{2})/i,
 receitaGnre:/C[oó]digo GNRE\s*(\d{4,6}-\d)/i,
 receitaSp:/C[oó]digo de Receita[\s\S]{0,80}?(\d{2,4}-\d)/i,
 detalhe:/(\d{15}-\d{4})/,
 refAntes:/(\d{2}\/\d{4})\s*07\s*-\s*Refer/i,
 ref:/07\s*-\s*Refer[eê]ncia\s*(\d{2}\/\d{4})/i,
 endereco:/02\s*-\s*Endere[cç]o\s*(Rua[^0-9]{3,80}?)(?=\d{2}\s*-|Via do|SEFAZ|DARE|$)/i};
function enderecoMunicipioUf(end){if(!end)return {municipio:null,uf:null};const t=end.replace(/\s+/g,' ').trim(),m=/\b([A-Z]{2})\s*$/.exec(t);if(!m)return {municipio:null,uf:null};
 const antes=t.slice(0,m.index).trim().split(' ').filter(Boolean);return {municipio:antes.length?antes[antes.length-1]:null,uf:m[1]}}
function lerDareTexto(texto,seq=1){
 if(!String(texto||'').trim())throw erro('texto vazio.');
 if(!/DARE-SP/i.test(texto)&&!/Documento de Arrecadação de Receitas Estaduais/i.test(texto))throw erro('não é um PDF DARE-SP.');
 const dare=um(DARE.numero,texto);if(!dare)throw erro('número do DARE ausente.');
 const tl=um(DARE.linha,texto);if(!tl)throw erro('linha digitável ausente.');
 const barras=dig(tl);if(barras.length!==48)throw erro(`linha digitável inválida (esperado 48 dígitos; veio ${barras.length}).`);
 const cnpj=dig(um(DARE.cnpj,texto));if(cnpj.length!==14)throw erro('CNPJ emitente ausente ou inválido.');
 const razao=(um(DARE.razao,texto)||'').trim()||cnpj;
 const venc=dataBR(um(DARE.venc,texto));if(!venc)throw erro('data de vencimento ausente.');
 const total=dinheiro(um(DARE.total,texto))??dinheiro(um(DARE.totalAntes,texto))??dinheiro(um(DARE.totalAlt,texto));if(total==null)throw erro('valor total ausente.');
 let juros=dinheiro(um(DARE.jurosAntes,texto))??dinheiro(um(DARE.juros,texto))??0,multa=dinheiro(um(DARE.multaAntes,texto))??dinheiro(um(DARE.multa,texto))??0;
 let principal=(cent(total)-cent(juros)-cent(multa))/100;if(principal<0){principal=total;juros=0;multa=0}
 const rg=um(DARE.receitaGnre,texto),rs=um(DARE.receitaSp,texto),norm=s=>s?dig(s)||null:null,receita=norm(rg)||norm(rs)||'100102';
 const endereco=vazioNulo((um(DARE.endereco,texto)||'').replace(/\s+/g,' ')),{municipio,uf:ufEmit}=enderecoMunicipioUf(endereco);
 const obs=[];if(rs)obs.push(`Receita SP ${rs.trim()}`);if(rg&&norm(rg)!==receita)obs.push(`GNRE ${rg.trim()}`);obs.push('Origem DARE-SP');
 return {seq,uf:'SP',receita,cnpj,razao,endereco,municipioEmit:municipio,ufEmit,cep:null,destDoc:null,destMun:null,docOrigem:um(DARE.detalhe,texto)||`${dare}-0001`,controle:dare,chave:null,
  periodo:periodoBR(um(DARE.refAntes,texto))||periodoBR(um(DARE.ref,texto)),venc,limite:venc,principal,juros,multa,atualizacao:0,total,icms:null,fecp:null,barras,linha:linhaDigitavel(barras),info:obs.join(' · ')}}

// SHA-256 → 8 primeiros hex (4 bytes), minúsculos. crypto.subtle existe no navegador e no Node.
async function hash8(texto){const h=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(texto));return [...new Uint8Array(h).slice(0,4)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function sha256Hex(bytes){const h=await globalThis.crypto.subtle.digest('SHA-256',typeof bytes==='string'?new TextEncoder().encode(bytes):bytes);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()}
// Lote sintético dos PDFs: o mesmo conjunto de guias importado em outro dia gera outro número (quem barra a
// duplicidade é a checagem por nº de controle e código de barras).
async function numeroLoteSintetico(prefixo,controles,dia){const ord=[...controles].sort((a,b)=>a<b?-1:a>b?1:0);return `${prefixo}${String(dia).replace(/-/g,'')}-${await hash8(ord.join('|'))}`}
// pdfs: [{nome, texto}] já com o texto extraído. dia: AAAA-MM-DD (hoje).
async function lerDares(pdfs,dia){
 if(!pdfs?.length)throw erro('Envie ao menos um PDF DARE-SP.');if(pdfs.length>100)throw erro('No máximo 100 PDFs por importação.');
 const guias=[],vistosD=new Set(),vistosB=new Set();
 pdfs.forEach((p,i)=>{const rot=p.nome||`PDF #${i+1}`;try{const g=lerDareTexto(p.texto,i+1);
  if(vistosD.has(g.controle))throw erro(`DARE ${g.controle} repetido no lote.`);vistosD.add(g.controle);
  if(g.barras){if(vistosB.has(g.barras))throw erro(`código de barras repetido (DARE ${g.controle}).`);vistosB.add(g.barras)}
  g.arquivo=p.nome||null;guias.push(g)}catch(e){throw erro(`${rot}: ${e.message}`)}});
 const cnpjs=[...new Set(guias.map(g=>g.cnpj))];if(cnpjs.length!==1)throw erro('Todos os PDFs do lote precisam ser do mesmo CNPJ emitente.');
 return {numeroLote:await numeroLoteSintetico('SP',guias.map(g=>g.controle),dia),cnpj:cnpjs[0],hashRodape:null,guias,origem:'dare'}}

// Bling: PDF consolidado, uma guia por página (cada página repete 3 vias; lê só a 1ª).
const BL={
 ufReceita:/C[oó]digo da Receita\s*([A-Z]{2})\s*(\d{5,7})/i,
 razao:/Raz[aã]o Social\s*CNPJ\/CPF\/Insc\.\s*Est:\s*([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 .,&\-]{2,80}?)\s*(?=\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|CNPJ|Endere|$)/i,
 cnpj:/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/,
 controle:/N[ºo°]\s*de Controle\s*(\d{8,20})/i,
 nosso:/Nosso n[uú]mero\s*(\d{8,20})/i,
 doc:/N[ºo°]\s*Documento de Origem\s*(\d{1,20})/i,
 venc:/Data de Vencimento\s*(\d{2}\/\d{2}\/\d{4})/i,
 validoAte:/pagamento at[eé]\s*(\d{2}\/\d{2}\/\d{4})/i,
 principal:/Valor Principal\s*R\$\s*([\d.]+,\d{2})/i,
 juros:/Juros\s*R\$\s*([\d.]+,\d{2})/i,
 multa:/Multa\s*R\$\s*([\d.]+,\d{2})/i,
 atualizacao:/Atualiza[cç][aã]o Monet[aá]ria\s*R\$\s*([\d.]+,\d{2})/i,
 total:/Total a Recolher\s*R\$\s*([\d.]+,\d{2})/i,
 linha:/(858\d{8}\s*\d\s*\d{11}\s*\d\s*\d{11}\s*\d\s*\d{11}\s*\d)/,
 endereco:/Endere[cç]o:\s*([^M]{3,80}?)(?=Munic[ií]pio:|UF:|CEP:|Telefone:|Dados do Destinat)/i,
 ufEmit:/Dados do Contribuinte Emitente[\s\S]{0,400}?UF:\s*([A-Z]{2})/i,
 cep:/Dados do Contribuinte Emitente[\s\S]{0,400}?CEP:\s*([\d.\-]{8,12})/i,
 munEmit:/Dados do Contribuinte Emitente[\s\S]{0,300}?Munic[ií]pio:\s*([^\n]{1,60}?)\s*(?=UF:|CEP:|Telefone:|Dados do Destinat|\n)/i,
 destDoc:/Dados do Destinat[aá]rio\s*CNPJ\/CPF\/Insc\.\s*Est:\s*([\d.\-/]+)/i,
 destMun:/Dados do Destinat[aá]rio[\s\S]{0,200}?Munic[ií]pio:\s*([A-Za-zÀ-ÿ .'\-]{2,60}?)\s*(?=Reservado|Conv[eê]nio|Produto|Informa)/i};
function pareceBling(t){t=String(t||'');return /bling\.com\.br/i.test(t)||/Bling - GNRE/i.test(t)||(/Guia Nacional de Recolhimento de Tributos Estaduais/i.test(t)&&/Código da Receita/i.test(t)&&/Total a Recolher/i.test(t)&&!/DARE-SP/i.test(t))}
// Corta na marca da via (1ª/2ª via) para não misturar as cópias da mesma guia.
function primeiraVia(t){const m=/[12][ªa] via/i.exec(t);return m&&m.index>80?t.slice(0,m.index):t}
function lerBlingPagina(pagina,seq){
 const t=primeiraVia(String(pagina||''));
 if(!/Guia Nacional de Recolhimento/i.test(t))throw erro('não contém guia GNRE.');
 const ur=BL.ufReceita.exec(t);if(!ur)throw erro('UF favorecida / código da receita ausentes.');
 const uf=ur[1].toUpperCase(),receita=dig(ur[2]);if(receita.length<5||receita.length>7)throw erro('código da receita inválido.');
 const cnpj=dig(um(BL.cnpj,t));if(cnpj.length!==14)throw erro('CNPJ emitente ausente ou inválido.');
 const razao=(um(BL.razao,t)||'').trim()||cnpj;
 let controle=um(BL.controle,t)||um(BL.nosso,t);if(!controle)throw erro('Nº de controle / nosso número ausente.');controle=dig(controle);if(controle.length<8)throw erro('Nº de controle / nosso número inválido.');
 const tl=um(BL.linha,t);if(!tl)throw erro('linha digitável ausente.');const barras=dig(tl);if(barras.length!==48)throw erro(`linha digitável inválida (esperado 48 dígitos; veio ${barras.length}).`);
 const venc=dataBR(um(BL.venc,t)||um(BL.validoAte,t));if(!venc)throw erro('data de vencimento ausente.');
 const total=dinheiro(um(BL.total,t));if(total==null)throw erro('valor total ausente.');
 const cep=dig(um(BL.cep,t)),destDoc=dig(um(BL.destDoc,t)),munRaw=(um(BL.munEmit,t)||'').trim();
 return {seq,uf,receita,cnpj,razao,endereco:vazioNulo((um(BL.endereco,t)||'').replace(/\s+/g,' ')),municipioEmit:/^\d+$/.test(munRaw)?null:vazioNulo(munRaw),ufEmit:(um(BL.ufEmit,t)||'').toUpperCase()||null,
  cep:cep.length===8?cep:null,destDoc:[11,14].includes(destDoc.length)?destDoc:null,destMun:vazioNulo(um(BL.destMun,t)),docOrigem:vazioNulo(um(BL.doc,t)),controle,chave:null,periodo:null,venc,limite:venc,
  principal:dinheiro(um(BL.principal,t))??total,juros:dinheiro(um(BL.juros,t))??0,multa:dinheiro(um(BL.multa,t))??0,atualizacao:dinheiro(um(BL.atualizacao,t))??0,total,icms:null,fecp:null,barras,linha:linhaDigitavel(barras),info:'Origem Bling'}}
// paginas: textos por página (textoDasPaginas). dia: AAAA-MM-DD (hoje).
async function lerBling(paginas,dia){
 const txt=(paginas||[]).filter(p=>String(p||'').trim());if(!txt.length)throw erro(MSG.pdfSemTexto);
 if(txt.length>200)throw erro('No máximo 200 páginas (guias) por PDF Bling.');
 if(!pareceBling(txt.join('\n')))throw erro('não parece um PDF GNRE do Bling (faltam marca Bling / Guia Nacional).');
 const guias=[],vc=new Set(),vb=new Set();
 txt.forEach((p,i)=>{try{const g=lerBlingPagina(p,i+1);
  if(vc.has(g.controle))throw erro(`controle/nosso número ${g.controle} repetido.`);vc.add(g.controle);
  if(g.barras){if(vb.has(g.barras))throw erro(`código de barras repetido (${g.controle}).`);vb.add(g.barras)}
  guias.push(g)}catch(e){throw erro(`página ${i+1}: ${e.message}`)}});
 const cnpjs=[...new Set(guias.map(g=>g.cnpj))];if(cnpjs.length!==1)throw erro('Todas as guias do PDF precisam ser do mesmo CNPJ emitente.');
 return {numeroLote:await numeroLoteSintetico('BL',guias.map(g=>g.controle),dia),cnpj:cnpjs[0],hashRodape:null,guias,origem:'bling'}}

// ─── Lote para gravar: totais são a fotografia da importação ───
function resumoLote(p){const g=p.guias,v=g.map(x=>x.venc).filter(Boolean).sort(),per=[...new Set(g.map(x=>x.periodo))];
 return {numeroLote:p.numeroLote,cnpj:p.cnpj,razao:g[0]?.razao||p.cnpj,ufEmit:g[0]?.ufEmit||null,origem:p.origem,qtd:g.length,
  principal:soma(g,x=>x.principal),juros:soma(g,x=>x.juros),multa:soma(g,x=>x.multa),atualizacao:soma(g,x=>x.atualizacao),total:soma(g,x=>x.total),
  vencMin:v[0]||null,vencMax:v[v.length-1]||null,periodo:per.length===1?per[0]:null,hashRodape:p.hashRodape||null}}
// Emitentes da pré-visualização: razão · CNPJ · quantidade.
function emitentes(guias){const m=new Map();for(const g of guias){const k=g.cnpj;const e=m.get(k)||{cnpj:k,razao:g.razao,qtd:0};e.qtd++;m.set(k,e)}return [...m.values()]}

// ─── Situação ───
// Guia: {pago:boolean, venc} · lote: {cancelado:boolean}. Situação do lote vem das guias, salvo o cancelamento.
function situacaoLote(cancelado,guias){if(cancelado)return 'Cancelado';const n=guias.length,p=guias.filter(g=>g.pago).length;return p===0?'Pendente':p===n?'Pago':'PagoParcial'}
const vencida=(g,loteCancelado,hoje)=>!loteCancelado&&!g.pago&&!!g.venc&&g.venc<hoje;
const ROT={Pendente:'Pendente',PagoParcial:'Pago parcial',Pago:'Pago',Cancelado:'Cancelado',Gerada:'Gerada',Paga:'Paga',Estornada:'Estornada'};
const TOM={Pago:'ok',Paga:'ok',PagoParcial:'warn',Gerada:'warn',Pendente:'info',Cancelado:'',Estornada:''};

// ─── Filtro comum dos recortes ───
// linhas: [{g, l}] com g = guia {uf, cnpj, razao, periodo, controle, chave, destDoc, docOrigem, venc, pago} e
// l = lote {numeroLote, cnpj, razao, status}. f = {status, uf, cnpj, periodo, busca, vencidas}.
function normalizarFiltro(f={}){const t=v=>{const s=String(v??'').trim();return s||null};
 return {status:t(f.status),uf:t(f.uf)?.toUpperCase()||null,cnpj:dig(f.cnpj)||null,periodo:t(f.periodo),busca:t(f.busca),vencidas:!!f.vencidas}}
function ufsDoFiltro(uf){return [...new Set(String(uf||'').split('|').map(s=>s.trim().toUpperCase()).filter(s=>/^[A-Z]{2}$/.test(s)))]}
const emitenteDa=(g,l)=>(String(g.cnpj||'').trim()||l.cnpj);
function filtrar(linhas,f0,{excluirCancelados=true,hoje}={}){
 const f=normalizarFiltro(f0),ufs=f.uf?ufsDoFiltro(f.uf):null,b=f.busca?f.busca.toLowerCase():null,bd=f.busca?(dig(f.busca)||f.busca.toLowerCase()):null;
 const tem=(v,s)=>v!=null&&String(v).toLowerCase().includes(s);
 return linhas.filter(({g,l})=>{
  if(f.status==='Cancelado'){if(l.status!=='Cancelado')return false}
  else{if((excluirCancelados||f.status)&&l.status==='Cancelado')return false;
   if(f.status==='PagoParcial'&&l.status!=='PagoParcial')return false;
   if(f.status==='Pago'&&!g.pago)return false;
   if(f.status==='Pendente'&&g.pago)return false}
  if(f.uf&&!(ufs.length?ufs.includes(g.uf):false))return false;
  if(f.cnpj&&emitenteDa(g,l)!==f.cnpj)return false;
  if(f.periodo&&g.periodo!==f.periodo)return false;
  if(b&&!(tem(l.numeroLote,b)||tem(g.chave,b)||tem(g.destDoc,bd)||tem(g.controle,bd)||tem(g.docOrigem,bd)||tem(l.razao,b)||tem(l.cnpj,bd)||tem(g.razao,b)||tem(g.cnpj,bd)))return false;
  if(f.vencidas&&!(!g.pago&&g.venc&&g.venc<hoje))return false;
  return true})}
// Indicadores e recortes (sempre sobre GUIAS; cancelados fora, salvo filtro Cancelado — já resolvido em filtrar).
function indicadores(linhas,hoje){const r={lotes:new Set(),guias:0,vencidas:0,pendentes:0,pagas:0,vPendente:0,vPago:0,vTotal:0};
 for(const {g,l} of linhas){r.lotes.add(l.id);r.guias++;const c=cent(g.total);r.vTotal+=c;if(g.pago){r.pagas++;r.vPago+=c}else{r.pendentes++;r.vPendente+=c;if(g.venc&&g.venc<hoje)r.vencidas++}}
 return {qtdLotes:r.lotes.size,qtdGuias:r.guias,qtdVencidas:r.vencidas,qtdPendentes:r.pendentes,qtdPagas:r.pagas,valorPendente:r.vPendente/100,valorPago:r.vPago/100,valorTotal:r.vTotal/100}}
function agrupar(linhas,chave){const m=new Map();for(const x of linhas){const k=chave(x);const a=m.get(k)||{chave:k,qtd:0,total:0,pendente:0,itens:[]};a.qtd++;a.total+=cent(x.g.total);if(!x.g.pago)a.pendente+=cent(x.g.total);a.itens.push(x);m.set(k,a)}
 return [...m.values()].map(a=>({...a,total:a.total/100,pendente:a.pendente/100}))}
const porUf=linhas=>agrupar(linhas,x=>x.g.uf).sort((a,b)=>b.total-a.total||String(a.chave).localeCompare(String(b.chave))).slice(0,12).map(({itens,...a})=>a);
const SEM_PERIODO='(sem período)';
const porPeriodo=linhas=>agrupar(linhas,x=>x.g.periodo||SEM_PERIODO).sort((a,b)=>b.chave<a.chave?-1:b.chave>a.chave?1:0).slice(0,12).map(({itens,...a})=>a);
const porEmitente=linhas=>agrupar(linhas,x=>emitenteDa(x.g,x.l)).map(({itens,...a})=>({...a,cnpj:a.chave,razao:itens.map(x=>String(x.g.razao||'').trim()||x.l.razao).sort().pop()||a.chave}))
 .sort((a,b)=>b.pendente-a.pendente||String(a.razao).localeCompare(String(b.razao)));

// ─── Remessa Itaú SISPAG (CNAB 240) ───
// Alfa do CNAB: maiúsculas, sem acento, só letras/dígitos/espaço e - / . &; o resto sai (espaço ASCII vira espaço).
function ascii(v,n){const s=String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'');let o='';for(const ch of s){const c=ch.toUpperCase();if(c.length!==1||c.charCodeAt(0)>127)continue;if(/[A-Z0-9 \-/.&]/.test(c))o+=c;else if(/\s/.test(c))o+=' '}o=o.trim();return o.length>n?o.slice(0,n):o}
const alfa=(v,n)=>ascii(v,n).padEnd(n,' ');
const num=(v,n)=>{let d=dig(v);if(d.length>n)d=d.slice(-n);return d.padStart(n,'0')};
const brancos=n=>' '.repeat(n);
function valorCnab(v,n){if(v<0)throw erro('Valor negativo não permitido no CNAB.');const s=String(cent(v));if(s.length>n)throw erro(`Valor ${v} não cabe no campo numérico de ${n} dígitos.`);return s.padStart(n,'0')}
const ddmmaaaa=d=>d.slice(8,10)+d.slice(5,7)+d.slice(0,4);
const pad2=n=>String(n).padStart(2,'0');
// geradoEm: {data:'AAAA-MM-DD', hora:'HHMMSS'} (hora local) ou Date.
function quando(g){if(g instanceof Date)return {data:`${g.getFullYear()}-${pad2(g.getMonth()+1)}-${pad2(g.getDate())}`,hora:`${pad2(g.getHours())}${pad2(g.getMinutes())}${pad2(g.getSeconds())}`};return g}
// Conta Itaú do emissor: {cnpj, nome (até 30), agencia (1–5), conta (1–12), dac (1)}.
function validarConta(c){
 if(dig(c?.cnpj).length!==14)throw erro('Selecione o emissor (CNPJ do lote / filial).');
 if(!String(c.nome||'').trim())throw erro('Informe o nome da empresa debitada (até 30 caracteres).');
 const a=dig(c.agencia);if(a.length<1||a.length>5)throw erro('Agência Itaú inválida (até 5 dígitos).');
 const k=dig(c.conta);if(k.length<1||k.length>12)throw erro('Conta corrente inválida (até 12 dígitos).');
 if(dig(c.dac).length!==1)throw erro('DAC da agência/conta deve ter 1 dígito.')}
// 48 dígitos (com os DVs de cada bloco) → 44 do código de barras; 44 fica; preenchido com 4 brancos à direita.
function barrasSegmentoO(b,seq){let d=dig(b);if(d.length!==44&&d.length!==48)throw erro(`Guia #${seq} sem código de barras válido (esperado 44 ou 48 dígitos; veio ${d.length}).`);
 if(d.length===48)d=d.slice(0,11)+d.slice(12,23)+d.slice(24,35)+d.slice(36,47);return d.padEnd(48,' ')}
const reg=p=>{const s=p.join('');if(s.length!==240)throw erro(`Registro CNAB com ${s.length} bytes (esperado 240).`);return s};
// itens: [{lote:'número do lote', guia:{seq, uf, razao, venc, total, barras, controle}}] na ordem do arquivo.
// dataPagamento: AAAA-MM-DD (data no arquivo). Devolve {conteudo, nome, qtd, total}.
function remessaItau(conta,itens,dataPagamento,geradoEm){
 if(!itens?.length)throw erro('Nenhuma guia elegível para o arquivo de pagamento.');
 validarConta(conta);const q=quando(geradoEm),cnpj=num(conta.cnpj,14),ag=num(conta.agencia,5),cc=num(conta.conta,12),dac=dig(conta.dac)[0];
 const L=[];
 L.push(reg(['341','0000','0',brancos(6),'080','2',cnpj,brancos(20),ag,' ',cc,' ',dac,alfa(conta.nome,30),alfa('BANCO ITAU SA',30),brancos(10),'1',ddmmaaaa(q.data),q.hora,num('0',9),num('0',5),brancos(69)]));
 L.push(reg(['341','0001','1','C','22','91','030',' ','2',cnpj,brancos(20),ag,' ',cc,' ',dac,alfa(conta.nome,30),brancos(30),brancos(10),brancos(30),num('0',5),brancos(15),brancos(20),num('0',8),brancos(2),brancos(8),brancos(10)]));
 let seq=0,tot=0;
 for(const {lote,guia:g} of itens){seq++;const b=barrasSegmentoO(g.barras,g.seq);if(!g.venc)throw erro(`Guia #${g.seq} sem data de vencimento — obrigatória no Segmento O.`);
  const nome=ascii(String(g.razao||'').trim()?g.razao:`GNRE ${g.uf}`,30),seu=ascii(String(g.controle||'').trim()?String(g.controle).trim():`${lote}-${g.seq}`,20);
  L.push(reg(['341','0001','3',num(seq,5),'O','000',b,alfa(nome,30),ddmmaaaa(g.venc),'REA',num('0',15),valorCnab(g.total,15),ddmmaaaa(dataPagamento),num('0',15),brancos(3),num('0',9),brancos(3),alfa(seu,20),brancos(21),brancos(15),brancos(10)]));
  tot+=cent(g.total)}
 L.push(reg(['341','0001','5',brancos(9),num(itens.length+2,6),valorCnab(tot/100,18),num('0',15),brancos(174),brancos(10)]));
 L.push(reg(['341','9999','9',brancos(9),num(1,6),num(L.length+1,6),brancos(211)]));
 const lotes=new Set(itens.map(i=>i.lote)),carimbo=`${q.data.replace(/-/g,'')}_${q.hora}`;
 const nome=lotes.size===1?`SISPAG_GNRE_${[...lotes][0]}_${carimbo}.rem`:`SISPAG_GNRE_AGRUPADO_${carimbo}.rem`;
 return {conteudo:L.join('\r\n')+'\r\n',nome,qtd:itens.length,total:tot/100}}
// Remessa: lotes em ordem de número, guias por sequência; só as guias pendentes (pedido do dono em 11/12/2026: a guia
// já paga não vai de novo ao banco).
const pendentes=l=>l.guias.filter(g=>!g.pago);
function itensDaRemessa(lotes){return [...lotes].sort((a,b)=>a.numeroLote<b.numeroLote?-1:a.numeroLote>b.numeroLote?1:0).flatMap(l=>pendentes(l).sort((a,b)=>a.seq-b.seq).map(g=>({lote:l.numeroLote,guia:g})))}
// Antes de gerar: lotes ativos, do mesmo emissor, fora de remessa ativa, com guia pendente, e as pendentes com código de
// barras e vencimento.
function conferirRemessa(lotes){const erros=[];
 if(!lotes.length)return ['Selecione ao menos um lote.'];
 const canc=lotes.filter(l=>l.status==='Cancelado');if(canc.length)erros.push(`Lote cancelado não entra em remessa: ${canc.map(l=>l.numeroLote).join(', ')}.`);
 if(new Set(lotes.map(l=>l.cnpj)).size>1)erros.push('Os lotes selecionados têm emitentes (CNPJ) diferentes. Selecione apenas lotes da mesma filial/emissor para gerar o arquivo agrupado.');
 const presos=lotes.filter(l=>l.remessaAtiva);if(presos.length)erros.push(`Lote(s) já vinculados a remessa de pagamento ativa: ${presos.map(l=>`${l.numeroLote} (remessa #${idCurto(l.remessaAtiva)})`).join(', ')}. Estorne a remessa para liberar.`);
 for(const l of lotes){if(!l.guias.length){erros.push(`Lote ${l.numeroLote} sem guias.`);continue}
  const pend=pendentes(l);if(!pend.length){erros.push(`Lote ${l.numeroLote}: todas as guias já estão pagas — tire da seleção.`);continue}
  const sb=pend.filter(g=>![44,48].includes(dig(g.barras).length)).map(g=>'#'+g.seq),sv=pend.filter(g=>!g.venc).map(g=>'#'+g.seq);
  if(sb.length)erros.push(`Lote ${l.numeroLote}: guia(s) sem código de barras válido ${sb.join(', ')}.`);
  if(sv.length)erros.push(`Lote ${l.numeroLote}: guia(s) sem vencimento ${sv.join(', ')}.`)}
 return erros}
// #XXXXXXXX: os 8 primeiros caracteres do id sem hífens, em maiúsculas.
const idCurto=id=>String(id||'').replace(/-/g,'').slice(0,8).toUpperCase();

// ─── Planilhas (Sintético: 1 linha por lote · Analítico: 1 linha por guia) ───
const SINTETICO=['Lote','Emitente','CNPJ','Guias','Pagas','Principal','Juros','Multa','Atualização','Total','Vencimento de','Vencimento até','Período','Status','Importado em','Importado por'];
const ANALITICO=['Lote','Seq','UF','Emitente CNPJ','Emitente','Vencimento','Período','Nº controle','Destinatário município','Destinatário doc','Doc. origem','Principal','Juros','Multa','Atualização','Total','ICMS','FECP','Status','Pago em','Linha digitável','Código barras','Chave NF-e','Receita','Limite','Obs. pagamento'];
const statusTexto=s=>s==='PagoParcial'?'Pago parcial':s;
// lotes: [{numeroLote, razao, cnpj, qtd, principal, juros, multa, atualizacao, total, vencMin, vencMax, periodo, status, importadoEm, importadoPor, guias:[…]}]
function planilhas(lotes){const ord=[...lotes].sort((a,b)=>a.numeroLote<b.numeroLote?-1:a.numeroLote>b.numeroLote?1:0);
 const sint=ord.map(l=>[l.numeroLote,l.razao,l.cnpj,l.qtd,l.guias.filter(g=>g.pago).length,l.principal,l.juros,l.multa,l.atualizacao,l.total,l.vencMin||'',l.vencMax||'',l.periodo||'',statusTexto(l.status),l.importadoEm||'',l.importadoPor||'']);
 const anal=ord.flatMap(l=>[...l.guias].sort((a,b)=>a.seq-b.seq).map(g=>[l.numeroLote,g.seq,g.uf,emitenteDa(g,l),String(g.razao||'').trim()||l.razao,g.venc||'',g.periodo||'',g.controle||'',g.destMun||'',g.destDoc||'',g.docOrigem||'',
  g.principal,g.juros,g.multa,g.atualizacao,g.total,g.icms??'',g.fecp??'',g.pago?'Pago':'Pendente',g.pagoEm||'',g.linha||'',g.barras||'',g.chave||'',g.receita||'',g.limite||'',g.obsPagamento||'']));
 return {sintetico:[SINTETICO,...sint],analitico:[ANALITICO,...anal]}}

// ─── Exportar uma seleção de lotes (Excel analítico e CSV das guias), como os handlers GerarExcelAnalitico e
// GerarArquivoRemessaDados do Portal: lotes de qualquer situação, todas as guias, mesmo emitente (CNPJ). ───
const MSG_EXPORTAR={nenhum:'Selecione ao menos um lote.',
 emitentes:'Os lotes selecionados têm emitentes (CNPJ) diferentes. Selecione apenas lotes da mesma filial/emissor para gerar o arquivo agrupado.',
 cnpj:'CNPJ do emitente inválido nos lotes selecionados.'};
function conferirExportacao(lotes){if(!lotes.length)return MSG_EXPORTAR.nenhum;
 const c=new Set(lotes.map(l=>dig(l.cnpj)).filter(x=>x.length===14));return c.size>1?MSG_EXPORTAR.emitentes:c.size?null:MSG_EXPORTAR.cnpj}
const p2=n=>String(n).padStart(2,'0');
// yyyyMMdd_HHmmss na hora local, o carimbo dos nomes de arquivo do Portal.
const carimbo=(d=new Date())=>`${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
const CSV_GUIAS=['Lote','Sequencia','UF','EmitenteCNPJ','EmitenteRazao','Vencimento','PeriodoReferencia','NumeroControle','DestinatarioMunicipio','DestinatarioDoc','DocumentoOrigem',
 'ValorPrincipal','ValorJuros','ValorMulta','ValorAtualizacao','ValorTotal','ValorIcms','ValorFecp','Status','PagoEm','LinhaDigitavel','CodigoBarras','ChaveNfe','CodigoReceita','DataLimite','ObservacaoPagamento','LoteStatus','ImportadoEm'];
// Aspas só quando há aspas, ponto e vírgula ou quebra de linha (aspas internas dobradas).
const csvCampo=v=>{const s=v==null?'':String(v);return /[";\n\r]/.test(s)?`"${s.replace(/"/g,'""')}"`:s};
const csvValor=n=>n==null||n===''?'':(Math.round(Number(n)*100)/100).toFixed(2).replace('.',',');
const csvData=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v||''));return m?`${m[3]}/${m[2]}/${m[1]}`:String(v||'')};
const csvDataHora=v=>{if(!v)return '';const d=new Date(v);return isNaN(d)?String(v):`${p2(d.getDate())}/${p2(d.getMonth()+1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`};
// O CSV das guias: ";" como separador, UTF-8 com BOM, valores 0,00, datas dd/MM/yyyy; lotes por número, guias por sequência.
function csvGuias(lotes){const ord=[...lotes].sort((a,b)=>a.numeroLote<b.numeroLote?-1:a.numeroLote>b.numeroLote?1:0);
 const linhas=ord.flatMap(l=>[...l.guias].sort((a,b)=>a.seq-b.seq).map(g=>[l.numeroLote,g.seq,g.uf,emitenteDa(g,l),String(g.razao||'').trim()||l.razao,csvData(g.venc),g.periodo,g.controle,g.destMun,g.destDoc,g.docOrigem,
  csvValor(g.principal),csvValor(g.juros),csvValor(g.multa),csvValor(g.atualizacao),csvValor(g.total),csvValor(g.icms),csvValor(g.fecp),g.pago?'Pago':'Pendente',csvData(g.pagoEm),g.linha,g.barras,g.chave,g.receita,csvData(g.limite),g.obsPagamento,l.status,csvDataHora(l.importadoEm)]));
 return '﻿'+[CSV_GUIAS,...linhas].map(r=>r.map(csvCampo).join(';')).join('\r\n')+'\r\n'}

const M={dig,pendentes,r2,linhaDigitavel,dataDDMMAAAA,dataBR,periodoMMAAAA,periodoBR,dinheiro,lerTxt,textoDasPaginas,consertarFimPdf,lerDareTexto,lerDares,pareceBling,lerBlingPagina,lerBling,
 numeroLoteSintetico,sha256Hex,resumoLote,emitentes,situacaoLote,vencida,ROT,TOM,normalizarFiltro,ufsDoFiltro,filtrar,indicadores,porUf,porPeriodo,porEmitente,SEM_PERIODO,
 ascii,validarConta,barrasSegmentoO,remessaItau,itensDaRemessa,conferirRemessa,idCurto,planilhas,SINTETICO,ANALITICO,MSG,
 conferirExportacao,MSG_EXPORTAR,carimbo,CSV_GUIAS,csvGuias};
if(typeof window!=='undefined')window.GnreLotesMotor=M;
if(typeof module!=='undefined'&&module.exports)module.exports=M;
})();
