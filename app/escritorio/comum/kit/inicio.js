// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
// Kit › a tela inicial do Padrão Jarvis 2 (17/12/2026; pedido do dono: "aplicar todas as prévias"), no jeito do Jarvis
// Normas e da Central de comando do Jarvis Reforma: o alto centralizado (o título com o número que importa em destaque,
// a busca grande com os exemplos e o atalho do que mais pesa, a linha das pílulas), os quatro cartões com gráfico e o
// "Agora, nesta ordem" com a caixinha de feito hoje. Cada app (Economia, MEI, Pessoas, Segurança, ERP Simples,
// Escritório) monta os dados dele e desenha com estas peças, nas cores dele (os tokens --jv-* do kit/tela.css).
//   • HTML em texto, como o resto do kit: o que vem de dados entra com esc(). `titulo`, `sub`, `extra`, `selo`,
//     `numero`, `grafico` e `corpo` são HTML da própria tela (quem chama escapa o que for de dados).
//   • A busca do alto abre a busca da casca (Ctrl+K) já com o texto (ctx.buscar); sem a casca, o app passa `aoBuscar`.
//   • Acessível: os gráficos têm role="img" e aria-label; a caixinha é um botão com aria-pressed; com
//     prefers-reduced-motion, nada se mexe (kit/inicio.css).
import { esc, ic } from '../nucleo.js';

/** Liga o CSS da tela inicial (kit/inicio.css) uma vez. Seguro no Node. */
export function garantirCssInicio() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.querySelector('link[data-kit="inicio.css"]') || [...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => String(l.getAttribute('href') || '').split('?')[0].endsWith('kit/inicio.css'))) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.dataset.kit = 'inicio.css';
  try { l.href = new URL('./inicio.css', import.meta.url).href; } catch { l.href = 'comum/kit/inicio.css'; }
  document.head.append(l);
}

// ───────────────────────── Textos ─────────────────────────
export const saudacao = (h = new Date().getHours()) => (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite');
/** O primeiro nome, sem o "(demonstração)" e sem e-mail; "Você" (o usuário da demonstração) não vira nome. */
export const primeiroNome = (nome) => { const n = String(nome || '').replace(/\s*\(.*\)\s*$/, '').trim().split(/\s+/)[0] || ''; return /@/.test(n) || /^voc[eê]$/i.test(n) ? '' : n; };
/** "Bom dia, Paula" (sem nome, só a saudação). */
export const saudar = (nome, h) => `${saudacao(h)}${primeiroNome(nome) ? `, ${primeiroNome(nome)}` : ''}`;
/** O trecho em destaque do título (o gradiente do app). */
export const destaque = (texto) => `<span class="jv-ini-dest">${esc(texto)}</span>`;

/**
 * Uma frase longa (o veredito do ERP e do Escritório) no título: a 1ª frase, com o rótulo antes dos dois-pontos em
 * destaque, e o resto logo abaixo, menor (.jv-ini-resto). HTML; o textContent é o texto inteiro, sem tirar nada.
 */
export function htmlFrase(texto = '') {
  const t = String(texto ?? ''), k = t.indexOf('. ');
  const prim = k >= 0 ? t.slice(0, k + 1) : t, resto = k >= 0 ? t.slice(k + 2) : '';
  const dp = prim.indexOf(':');
  return `${dp > 0 ? `${destaque(prim.slice(0, dp))}${esc(prim.slice(dp))}` : esc(prim)}${resto ? ` <span class="jv-ini-resto">${esc(resto)}</span>` : ''}`;
}
const fmtInt = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });

// ───────────────────────── Alto ─────────────────────────
/**
 * Uma pílula da linha do que falta. cor: 'verm' | 'ouro' | 'azul' | 'verde' | ''. href opcional (vira link).
 */
export function pilula(texto, { cor = '', href = '', icone = '', attr = '' } = {}) {
  const tag = href ? `a href="${esc(href)}"` : 'span';
  return `<${tag} class="jv-ini-pl${cor ? ` jv-c-${esc(cor)}` : ''}" ${attr}>${icone ? ic(icone) : ''}${esc(texto)}</${href ? 'a' : 'span'}>`;
}

/**
 * O alto centralizado. titulo e sub: HTML (o sub pode ter <br>). busca: { placeholder, rotulo, exemplos: [texto],
 * acao: { texto, href, icone } | null } ou null (sem busca). extra: HTML entre o sub e a busca (os botões grandes do MEI).
 * pilulas: HTML (pilula()). escuro: o alto em faixa escura (Segurança), com `lado` (o contador) à esquerda.
 */
export function htmlHeroi({ titulo = '', sub = '', busca = null, extra = '', pilulas = '', escuro = false, lado = '' } = {}) {
  const acao = busca?.acao ? `<a class="jv-ini-acao" data-ini-acao href="${esc(busca.acao.href || '#/')}">${ic(busca.acao.icone || 'raio')} ${esc(busca.acao.texto)}</a>` : '';
  const caixa = busca ? `<div class="jv-ini-busca" data-ini-busca>
      <div class="jv-ini-campo">${ic('busca')}<input type="search" data-ini-q autocomplete="off" spellcheck="false" aria-label="${esc(busca.rotulo || 'Buscar')}" placeholder="${esc(busca.placeholder || 'Buscar…')}"><kbd title="Aperte / para buscar">/</kbd><button type="button" class="jv-ini-ir" data-ini-buscar>${ic('busca')} Buscar</button></div>
      ${acao || (busca.exemplos || []).length ? `<div class="jv-ini-ex">${acao}${(busca.exemplos || []).length ? `<details><summary>Exemplos de busca</summary>${busca.exemplos.map((x) => `<button type="button" data-ini-exemplo="${esc(x)}">${esc(x)}</button>`).join('')}</details>` : ''}</div>` : ''}
    </div>` : '';
  const miolo = `<h1 data-ini-titulo>${titulo}</h1>${sub ? `<p class="jv-ini-sub">${sub}</p>` : ''}${extra}${caixa}`;
  if (escuro) return `<section class="jv-ini-heroi jv-ini-escuro" data-ini-heroi>${lado ? `<div class="jv-ini-lado">${lado}</div>` : ''}<div class="jv-ini-miolo">${miolo}</div></section>${pilulas ? `<div class="jv-ini-l2 jv-ini-l2-esq" data-ini-pilulas>${pilulas}</div>` : ''}`;
  return `<section class="jv-ini-heroi" data-ini-heroi>${miolo}<div class="jv-ini-l2" data-ini-pilulas>${pilulas}</div></section>`;
}

/**
 * Liga a busca do alto: Enter e o botão Buscar mandam o texto para aoBuscar(q) (padrão: ctx.buscar, a busca da casca);
 * os exemplos preenchem e buscam; a tecla / (fora de um campo) põe o foco na busca. Devolve soltar().
 */
export function ligarHeroi(el, ctx, { aoBuscar = null } = {}) {
  const caixa = el?.querySelector?.('[data-ini-busca]');
  if (!caixa) return () => {};
  const inp = caixa.querySelector('[data-ini-q]');
  const ir = (q) => { const t = String(q ?? inp?.value ?? '').trim(); (aoBuscar || ctx?.buscar)?.(t); };
  inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ir(); } });
  caixa.querySelector('[data-ini-buscar]')?.addEventListener('click', () => ir());
  caixa.querySelectorAll('[data-ini-exemplo]').forEach((b) => b.addEventListener('click', () => { if (inp) inp.value = b.dataset.iniExemplo; ir(b.dataset.iniExemplo); }));
  const barra = (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
    if (!el.isConnected) return;
    e.preventDefault(); inp?.focus();
  };
  document.addEventListener('keydown', barra);
  return () => document.removeEventListener('keydown', barra);
}

// ───────────────────────── Gráficos ─────────────────────────
/** A linha com área de uma série (≥ 2 pontos; com menos, ''). cor: uma cor CSS (padrão: a do app). */
export function gSpark(valores = [], { cor = 'var(--jv-cor)', rotulo = '' } = {}) {
  const v = valores.map(Number).filter(Number.isFinite);
  if (v.length < 2) return '';
  const w = 128, h = 44, min = Math.min(...v), max = Math.max(...v), amp = max - min || 1;
  const pts = v.map((x, i) => [((i / (v.length - 1)) * (w - 4) + 2).toFixed(1), (h - 5 - ((x - min) / amp) * (h - 10)).toFixed(1)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  const [ux, uy] = pts.at(-1);
  return `<svg class="jv-g-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(rotulo || 'tendência')}" style="--c:${esc(cor)}"><path d="${d} L${ux} ${h} L2 ${h} Z" class="jv-g-a"/><path d="${d}" class="jv-g-l"/><circle cx="${ux}" cy="${uy}" r="3"/></svg>`;
}

/** As colunas de uma série (a última em destaque por padrão; destaque: -1 nenhuma). Sem nada acima de zero, ''. */
export function gColunas(valores = [], { cor = 'var(--jv-cor)', destaque: d = valores.length - 1, rotulo = '', titulos = [] } = {}) {
  const v = valores.map((x) => Math.max(0, Number(x) || 0));
  if (!v.some((x) => x > 0)) return '';
  const max = Math.max(...v);
  return `<div class="jv-g-cols" role="img" aria-label="${esc(rotulo || 'série por período')}" style="--c:${esc(cor)}">${v.map((x, i) => `<i class="${i === d ? 'jv-g-hj' : ''}${x ? '' : ' jv-g-zero'}" style="height:${x ? Math.max(8, Math.round((100 * x) / max)) : 4}%"${titulos[i] ? ` title="${esc(titulos[i])}"` : ''}></i>`).join('')}</div>`;
}

/** A rosca: partes [[valor, cor]], o texto do meio e o de baixo. Sem total, só o fundo. */
export function gRosca(partes = [], { centro = '', sub = '', rotulo = '', tam = 88, esp = 11 } = {}) {
  const r = (tam - esp) / 2, c = 2 * Math.PI * r, m = tam / 2;
  const tot = partes.reduce((s, [v]) => s + Math.max(0, Number(v) || 0), 0);
  let off = 0;
  const arcos = tot ? partes.filter(([v]) => Number(v) > 0).map(([v, cor]) => {
    const l = (c * Number(v)) / tot;
    const a = `<circle cx="${m}" cy="${m}" r="${r}" fill="none" style="stroke:${esc(cor)}" stroke-width="${esp}" stroke-dasharray="${Math.max(0.5, l - (l < c ? 1.2 : 0)).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${m} ${m})"/>`;
    off += l; return a;
  }).join('') : '';
  return `<svg class="jv-g-rosca" width="${tam}" height="${tam}" viewBox="0 0 ${tam} ${tam}" role="img" aria-label="${esc(rotulo || `${centro} ${sub}`.trim())}"><circle cx="${m}" cy="${m}" r="${r}" fill="none" class="jv-g-fundo" stroke-width="${esp}"/>${arcos}<text x="${m}" y="${m + (sub ? 1 : 6)}" text-anchor="middle" class="jv-g-c">${esc(centro)}</text>${sub ? `<text x="${m}" y="${m + 15}" text-anchor="middle" class="jv-g-s">${esc(sub)}</text>` : ''}</svg>`;
}

/** O anel de um percentual (0 a 100; o texto do meio padrão é o próprio %). */
export function gAnel(pct, { cor = 'var(--jv-cor)', centro = null, sub = '', rotulo = '', tam = 88, esp = 10 } = {}) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  return gRosca([[p, cor], [100 - p, 'transparent']], { centro: centro ?? `${Math.round(p)}%`, sub, rotulo: rotulo || `${Math.round(p)}%`, tam, esp });
}

/** O medidor de 0 a 100 em meia-lua (vermelho, âmbar e verde), com o ponteiro. */
export function gMeiaLua(v, { rotulo = '', tam = 120 } = {}) {
  const val = Math.max(0, Math.min(100, Number(v) || 0));
  const r = tam / 2 - 10, cx = tam / 2, cy = tam / 2 + 2, h = Math.round(tam / 2 + 10);
  const pt = (ang, raio) => [cx - raio * Math.cos((ang * Math.PI) / 180), cy - raio * Math.sin((ang * Math.PI) / 180)];
  const arco = (a0, a1, cls) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" class="${cls}"/>`; };
  const [px, py] = pt((val / 100) * 180, r - 16);
  return `<svg class="jv-g-lua" width="${tam}" height="${h}" viewBox="0 0 ${tam} ${h}" role="img" aria-label="${esc(rotulo || `${Math.round(val)} de 100`)}">${arco(0, 58, 'jv-g-f1')}${arco(61, 119, 'jv-g-f2')}${arco(122, 180, 'jv-g-f3')}<line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" class="jv-g-p"/><circle cx="${cx}" cy="${cy}" r="4.5" class="jv-g-p"/></svg>`;
}

/** As barras horizontais: linhas [{ rotulo, valor, href?, texto? }] (texto: o número formatado à direita). */
export function gBarras(linhas = [], { cor = 'var(--jv-cor)', max = null, rotulo = '' } = {}) {
  const l = linhas.filter((x) => x && Number.isFinite(Number(x.valor)));
  if (!l.length) return '';
  const top = max ?? Math.max(...l.map((x) => Number(x.valor))) ?? 1;
  return `<div class="jv-g-barras" role="list" aria-label="${esc(rotulo || 'barras')}" style="--c:${esc(cor)}">${l.map((x) => {
    const w = top ? Math.max(Number(x.valor) ? 3 : 0, Math.round((100 * Number(x.valor)) / top)) : 0;
    const tag = x.href ? `a href="${esc(x.href)}"` : 'div';
    return `<${tag} class="jv-g-br" role="listitem"><span class="jv-g-r" title="${esc(x.rotulo)}">${esc(x.rotulo)}</span><span class="jv-g-t"><i style="width:${w}%"></i></span><b>${esc(x.texto ?? fmtInt(x.valor))}</b></${x.href ? 'a' : 'div'}>`;
  }).join('')}</div>`;
}

// ───────────────────────── Cartões ─────────────────────────
/**
 * Um cartão com gráfico. cor: a cor da faixa do alto e do ícone ('verm' | 'ouro' | 'verde' | 'azul' | 'roxo' | 'cor'
 * do app). numero (HTML; padrão: valor formatado), sub (texto), grafico (HTML de um g*), selo (HTML), href e abrir (o
 * link do pé). corpo (HTML) troca o número e o gráfico por outra coisa.
 */
export function htmlCartaoG({ rotulo, icone = 'grafico', cor = 'cor', selo = '', valor = null, numero = '', sub = '', grafico = '', corpo = '', href = '', abrir = 'Abrir', attr = '' } = {}) {
  const num = numero || (valor != null ? `<b class="jv-ini-n" data-contar="${esc(valor)}">${esc(fmtInt(valor))}</b>` : '');
  return `<article class="jv-ini-kg jv-c-${esc(cor)}" ${attr}><div class="jv-ini-k">${ic(icone)}<span>${esc(rotulo)}</span>${selo}</div>
    ${corpo || `<div class="jv-ini-m"><div class="jv-ini-v">${num}${sub ? `<span class="jv-ini-d">${esc(sub)}</span>` : ''}</div>${grafico ? `<div class="jv-ini-g">${grafico}</div>` : ''}</div>`}
    ${href ? `<a class="jv-ini-abrir" href="${esc(href)}">${esc(abrir)} ${ic('seta')}</a>` : ''}</article>`;
}
/** O selo do canto do cartão. */
export const seloG = (texto, cor = 'azul') => `<span class="jv-ini-selo jv-c-${esc(cor)}">${esc(texto)}</span>`;
/** A grade dos cartões (até 4 por linha). */
export const htmlCartoes = (cartoes = [], attr = '') => `<div class="jv-ini-kpis" ${attr}>${cartoes.filter(Boolean).join('')}</div>`;

/** O título de uma seção ("Seu mês", "Sua equipe"), com o link à direita. */
export const htmlSecao = (titulo, { href = '', link = '' } = {}) => `<div class="jv-ini-sec"><h2>${esc(titulo)}</h2>${href ? `<a href="${esc(href)}">${esc(link)} ${ic('seta')}</a>` : ''}</div>`;

/** Um cartão de conteúdo (as colunas do corpo): o título com ícone, o texto auxiliar ou o link, e o miolo (HTML). */
export function htmlBloco({ titulo, icone = 'grafico', aux = '', href = '', link = '', miolo = '', attr = '', classe = '' } = {}) {
  return `<section class="jv-ini-bloco ${esc(classe)}" ${attr}><div class="jv-ini-cab"><h3>${ic(icone)} ${esc(titulo)}</h3>${href ? `<a href="${esc(href)}">${esc(link || 'Abrir')} ${ic('seta')}</a>` : aux ? `<span>${esc(aux)}</span>` : ''}</div>${miolo}</section>`;
}

/** O corpo em duas colunas: a esquerda (larga) e a direita (o "Agora, nesta ordem" e o que acompanha). HTML. */
export const htmlCorpo = (esquerda = '', direita = '') => `<div class="jv-ini-corpo"><div class="jv-ini-esq">${esquerda}</div><div class="jv-ini-dir">${direita}</div></div>`;

// ───────────────────────── Listas do corpo ─────────────────────────
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** O quadradinho da data ("18 DEZ") de uma data AAAA-MM-DD. */
export const ladoData = (iso) => { const s = String(iso || ''); return `<span class="jv-ini-data"><b>${esc(s.slice(8, 10))}</b><small>${esc(MESES[Number(s.slice(5, 7)) - 1] || '')}</small></span>`; };
/** A bolinha com as iniciais. */
export const ladoIniciais = (nome) => `<span class="jv-ini-av" aria-hidden="true">${esc(String(nome || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?')}</span>`;
/** O quadradinho com ícone (cor: 'verm' | 'ouro' | ''). */
export const ladoIcone = (icone, cor = '') => `<span class="jv-ini-ic jv-c-${esc(cor)}">${ic(icone)}</span>`;
/**
 * Uma lista do corpo: linhas [{ lado (HTML de um lado*), titulo, sub, dir (HTML), href, attr }]. Sem linhas, o texto vazio.
 */
export function htmlLista(linhas = [], { vazio = '', attr = '' } = {}) {
  const l = linhas.filter(Boolean);
  if (!l.length) return vazio ? `<p class="jv-ini-cap" ${attr}>${esc(vazio)}</p>` : '';
  return `<ul class="jv-ini-lista" ${attr}>${l.map((x) => `<li ${x.attr || ''}>${x.lado || ''}<div class="jv-ini-tx"><b>${x.href ? `<a href="${esc(x.href)}">${esc(x.titulo)}</a>` : esc(x.titulo)}</b>${x.sub ? `<small title="${esc(x.sub)}">${esc(x.sub)}</small>` : ''}</div>${x.dir ? `<span class="jv-ini-vd">${x.dir}</span>` : ''}</li>`).join('')}</ul>`;
}

/**
 * A fita dos indicadores no alto (Economia): itens [{ nome, valor, delta: texto, sentido: 'sobe'|'desce'|'igual',
 * href }]. A fita rola sozinha só se couber mais do que a tela e sem prefers-reduced-motion; o fim diz de quando é.
 */
export function htmlFita(itens = [], { quando = '' } = {}) {
  const l = itens.filter((x) => x && x.valor);
  if (!l.length) return '';
  const um = (x) => `<${x.href ? `a href="${esc(x.href)}"` : 'span'} class="jv-ini-fi"><small>${esc(x.nome)}</small> ${esc(x.valor)}${x.delta ? ` <em class="jv-ini-${esc(x.sentido || 'igual')}">${x.sentido === 'sobe' ? '▲ ' : x.sentido === 'desce' ? '▼ ' : ''}${esc(x.delta)}</em>` : ''}</${x.href ? 'a' : 'span'}>`;
  const grupo = `${l.map(um).join('')}${quando ? `<span class="jv-ini-fi jv-ini-fq">${esc(quando)}</span>` : ''}`;
  // A segunda cópia (escondida do leitor de tela) faz a volta sem emenda.
  return `<div class="jv-ini-fita" data-ini-fita role="region" aria-label="Indicadores de hoje"><div class="jv-ini-ft"><div class="jv-ini-fg">${grupo}</div><div class="jv-ini-fg" aria-hidden="true">${grupo.replaceAll('<a ', '<a tabindex="-1" ')}</div></div></div>`;
}

// ───────────────────────── Agora, nesta ordem ─────────────────────────
const NIVEL_COR = { erro: 'verm', alerta: 'ouro', aviso: '' }; // os níveis do kit/acoes_agora.js
/** O que foi marcado como feito hoje fica por app, empresa e dia, neste navegador. */
export const CHAVE_FEITAS = 'jv-ini-feitas';
const diaBR = (agora) => new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const chaveFeitas = (app, empresaId, agora) => `${CHAVE_FEITAS}:${app || 'app'}:${empresaId || '-'}:${diaBR(agora)}`;
const armazemPadrao = () => { try { return localStorage; } catch { return null; } };
export function lerFeitas({ app, empresaId, armazem = armazemPadrao(), agora = Date.now() } = {}) {
  try { const t = JSON.parse(armazem?.getItem?.(chaveFeitas(app, empresaId, agora)) || '{}'); return t && typeof t === 'object' && !Array.isArray(t) ? t : {}; } catch { return {}; }
}
export function marcarFeita({ app, empresaId, armazem = armazemPadrao(), agora = Date.now() } = {}, acao, feita) {
  const f = lerFeitas({ app, empresaId, armazem, agora });
  if (feita) f[acao.id] = { titulo: acao.titulo, hora: new Date(agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) };
  else delete f[acao.id];
  try { armazem?.setItem?.(chaveFeitas(app, empresaId, agora), JSON.stringify(f)); } catch { /* sem armazenamento */ }
  return f;
}

/**
 * "Agora, nesta ordem": as ações (as do kit/acoes_agora.js: { id, titulo, texto, botao, href }, já ordenadas) com a
 * caixinha de feito hoje e a barra de progresso; o que foi marcado desce riscado, com a hora.
 */
export function htmlAgoraLista(acoes = [], feitas = {}, { carregando = false, vazio = 'Nada pede a sua atenção agora. Quando algo pedir ação, aparece aqui.', todas = '' } = {}) {
  const cab = (n, total) => `<div class="jv-ini-cab"><h3>${ic('raio')} Agora, nesta ordem</h3>${todas ? `<a href="${esc(todas)}">Todas ${ic('seta')}</a>` : `<span>${total ? `${n} de ${total} feita${total === 1 ? '' : 's'} hoje` : 'o Jarvis ordena pelo que pesa mais'}</span>`}</div>
    ${total ? `<div class="jv-ini-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}" aria-label="Feitas hoje"><i style="width:${Math.round((100 * n) / total)}%"></i></div>` : ''}`;
  if (carregando) return `<section class="jv-ini-bloco jv-ini-agora" data-agora data-ini-agora aria-busy="true">${cab(0, 0)}<div class="jv-ini-esq-c"><i></i><i></i><i></i></div></section>`;
  const abertas = acoes.filter((a) => a && !feitas[a.id]);
  const prontas = Object.entries(feitas).map(([id, f]) => ({ id, titulo: f?.titulo || '', hora: f?.hora || '' })).filter((f) => f.titulo);
  const total = abertas.length + prontas.length;
  if (!total) return `<section class="jv-ini-bloco jv-ini-agora" data-agora data-ini-agora>${cab(0, 0)}<div class="jv-ini-certo" data-ini-vazio data-agora-vazio>${ic('ok')}<span><b>Tudo em dia.</b> ${esc(vazio)}</span></div></section>`;
  const caixa = (id, feita, titulo) => `<button type="button" class="jv-ini-check" data-ini-feita="${esc(id)}" aria-pressed="${feita}" aria-label="${esc(`${feita ? 'Desmarcar' : 'Marcar como feito hoje'}: ${titulo}`)}">${feita ? ic('ok') : ''}</button>`;
  return `<section class="jv-ini-bloco jv-ini-agora" data-agora data-ini-agora>${cab(prontas.length, total)}<ol class="jv-ini-tarefas">
    ${abertas.map((a, i) => `<li class="${NIVEL_COR[a.nivel] ? `jv-c-${NIVEL_COR[a.nivel]}` : ''}" data-ini-acao-id="${esc(a.id)}" data-acao-agora="${esc(a.id)}">${caixa(a.id, false, a.titulo)}<span class="jv-ini-nn" aria-hidden="true">${i + 1}</span><div class="jv-ini-tx"><b>${esc(a.titulo)}</b>${a.texto ? `<small title="${esc(a.texto)}">${esc(a.texto)}</small>` : ''}</div>${a.href ? `<a class="btn peq ${i === 0 ? 'pri' : ''}" href="${esc(a.href)}">${esc(a.botao || 'Abrir')}</a>` : ''}</li>`).join('')}
    ${prontas.map((f) => `<li class="jv-ini-feita" data-ini-acao-feita="${esc(f.id)}">${caixa(f.id, true, f.titulo)}<div class="jv-ini-tx"><b>${esc(f.titulo)}</b></div><time>${esc(f.hora)}</time></li>`).join('')}
  </ol></section>`;
}

/**
 * Liga as caixinhas do "Agora, nesta ordem" dentro de `alvo` (o elemento que recebe o HTML). onde: { app, empresaId,
 * armazem }. acoes: as mesmas do desenho. Cada clique grava e redesenha a lista.
 */
export function ligarAgoraLista(alvo, acoes = [], onde = {}, opcoes = {}) {
  if (!alvo) return;
  const desenhar = () => { alvo.innerHTML = htmlAgoraLista(acoes, lerFeitas(onde), opcoes); };
  desenhar();
  alvo.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-ini-feita]');
    if (!b) return;
    const id = b.dataset.iniFeita;
    const feita = b.getAttribute('aria-pressed') !== 'true';
    const acao = acoes.find((a) => a.id === id) || { id, titulo: lerFeitas(onde)[id]?.titulo || id };
    marcarFeita(onde, acao, feita);
    desenhar();
  });
}
