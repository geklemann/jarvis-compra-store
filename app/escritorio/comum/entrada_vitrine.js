// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
// A vitrine viva da tela de entrada (pedido do dono em 25/11/2026: "a tela de login específica de cada um… é muito feia.
// Deixe ela mais interativa, animada e com um visual surreal também"). Só apresentação: o login, o cadastro, a 2ª etapa e
// a licença continuam em entrada.js e casca/licenca.js, sem mudança de regra.
//   • o fundo vivo: um <canvas> sem biblioteca, na cor do produto (as --ev-a/b/c de kit/entrada.css), com quatro desenhos
//     (malha, partículas, ondas e aurora) e o brilho que segue o cursor; o conteúdo da vitrine anda um pouco com o mouse
//     (parallax pelas variáveis --ev-mx/--ev-my);
//   • a mini-animação de cada produto (HTML + CSS, sem números de tamanho do produto: esses só por numeros_venda.js);
//   • leve: UM laço requestAnimationFrame por fundo, parado com a aba oculta, desligado sozinho quando o canvas sai da
//     tela, 30 quadros por segundo e menos elementos no celular; com prefers-reduced-motion, um quadro parado e nada se
//     mexe. Sem canvas (o DOM simulado dos testes), nada roda e a tela continua inteira.
// Sem dependência: o E-Commerce do site da GK também usa (web/entrada-loja.js, só do site da GK).

/** O desenho do fundo e a mini-animação de cada app (pelo data-app do <html>; o E-Commerce pelo entrada-loja.js). */
export const TEMAS = Object.freeze({
  reforma: Object.freeze({ campo: 'malha', mini: 'conferencia' }),
  normas: Object.freeze({ campo: 'aurora', mini: 'livros' }),
  erp: Object.freeze({ campo: 'ondas', mini: 'grafico' }),
  escritorio: Object.freeze({ campo: 'particulas', mini: 'carteira' }),
  pessoas: Object.freeze({ campo: 'particulas', mini: 'pessoas' }),
  seguranca: Object.freeze({ campo: 'malha', mini: 'escudo' }),
  mei: Object.freeze({ campo: 'ondas', mini: 'celular' }),
  economia: Object.freeze({ campo: 'aurora', mini: 'indicadores' }),
  ecommerce: Object.freeze({ campo: 'aurora', mini: 'pedidos' }),
});
const PADRAO = Object.freeze({ campo: 'malha', mini: '' });
/** O tema do app (um app sem tema próprio fica com a malha neutra e sem mini-animação). */
export const temaDoApp = (app) => TEMAS[app] || PADRAO;

/**
 * O medidor da senha nova no cadastro, pela `forca` comum (motor/senhas_vazadas.js, 0 a 4): as barras acesas (1 a 4;
 * 0 com o campo vazio), o rótulo e a dica. Só a apresentação: a regra continua "pelo menos 8" + a conferência da vazada.
 */
export function medidorSenha(senha, forca) {
  const s = String(senha || '');
  if (!s) return { barras: 0, texto: 'Pelo menos 8 caracteres.' };
  const r = forca(s);
  const rotulo = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'][r.nivel] || 'Fraca';
  const dica = s.length < 8 ? 'use pelo menos 8 caracteres' : r.falta?.[0] || '';
  return { barras: Math.max(1, r.nivel), texto: `Senha ${rotulo.toLowerCase()}${dica ? ` · ${dica}` : ''}` };
}

/** A tela está no tema claro? Pela cor do fundo do body (vale para a casca e para o E-Commerce). */
export function telaClara() {
  try {
    const c = getComputedStyle(document.body).backgroundColor || '';
    const m = c.match(/[\d.]+/g);
    if (m && m.length >= 3 && !(m.length >= 4 && Number(m[3]) === 0)) {
      const [r, g, b] = m.map(Number);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5;
    }
  } catch { /* sem estilo calculado */ }
  try { return !matchMedia('(prefers-color-scheme: dark)').matches; } catch { return true; }
}

const midia = (q) => { try { return !!matchMedia(q).matches; } catch { return false; } };
/** Sem animação (a pessoa pediu ao sistema). */
export const semMovimento = () => midia('(prefers-reduced-motion: reduce)');
/** Celular ou tela estreita: o fundo fica mais leve. */
export const telaLeve = () => midia('(max-width: 900px)') || midia('(pointer: coarse)');

// ── As mini-animações (decorativas: aria-hidden; o texto que importa está na vitrine) ──
const v = (i) => `style="--i:${i}"`;
const MINIS = {
  // Reforma (10/12/2026, pedido do dono: "mais animada, mais top, mais interativa"): a conferência ao vivo de 3 notas
  // fictícias (NOTAS_VITRINE), uma de cada vez, com a linha do tempo da Reforma embaixo. Começa na 1ª nota já inteira
  // (sem JavaScript e com prefers-reduced-motion fica assim); ligarConferencia() troca as notas e liga as abas.
  conferencia: () => `<div class="ev-cf-topo"><span class="ev-cf-luz"></span><b>Conferência ao vivo</b>
      <span class="ev-cf-abas">${NOTAS_VITRINE.map((n, i) => `<span class="ev-cf-aba${i ? '' : ' ativa'}" data-cf="${i}">${n.doc}</span>`).join('')}</span></div>
    <div class="ev-cf-palco">${palcoDaNota(NOTAS_VITRINE[0])}</div>
    <div class="ev-cf-linha"><i class="ev-cf-trilho"><b></b></i>${LINHA_REFORMA.map(([ano, txt, p], i) => `<span class="ev-cf-marco${i ? '' : ' agora'}" style="--p:${p}"><b>${ano}</b><small>${txt}</small></span>`).join('')}</div>`,
  livros: () => `<div class="ev-estante">${[['CPC 00', 86], ['CPC 06', 100], ['CPC 25', 78], ['CPC 47', 94], ['ICPC 01', 72], ['NBC TG', 88], ['IFRS 18', 97]].map(([t, h], i) => `<span class="ev-livro" style="--i:${i};--h:${h}%"><b>${t}</b></span>`).join('')}</div>
    <div class="ev-pagina"><span class="ev-pag-tit">Lançamento</span><i class="d"><b>D</b> Estoques</i><i class="c"><b>C</b> Fornecedores</i><em>CPC 16 · item 10</em></div>`,
  grafico: () => `<div class="ev-barras">${[38, 52, 46, 64, 58, 76, 88].map((h, i) => `<span style="--i:${i};--h:${h}%"></span>`).join('')}
      <svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 40 L17 32 L31 35 L46 24 L60 28 L75 16 L98 6"/></svg></div>
    <div class="ev-estoque"><span class="ev-estoque-tit">Estoque</span>${[0, 1, 2].map((i) => `<i ${v(i)}></i>`).join('')}<em>+120 un.</em></div>`,
  carteira: () => `<div class="ev-carteira">${[['Padaria Sol', 'Simples'], ['Oficina Alfa', 'Presumido'], ['Studio Lua', 'MEI'], ['Mercado Bom', 'Real']].map(([n, r], i) => `<div class="ev-emp" ${v(i)}><span class="ev-emp-av">${n[0]}</span><b>${n}</b><small>${r}</small><em class="ev-emp-st"></em></div>`).join('')}</div>`,
  pessoas: () => `<div class="ev-9box">${Array.from({ length: 9 }, (_, i) => `<span ${v(i)}></span>`).join('')}
      ${[['AN', 1], ['BR', 2], ['CA', 3]].map(([t, k]) => `<b class="ev-av ev-av${k}">${t}</b>`).join('')}</div>
    <div class="ev-pessoas-lado"><span class="ev-pl" ${v(0)}>Avaliação 360°</span><span class="ev-pl" ${v(1)}>PDI</span><span class="ev-pl" ${v(2)}>eNPS</span></div>`,
  escudo: () => `<div class="ev-escudo"><i class="ev-onda"></i><i class="ev-onda" style="--i:1"></i>
      <svg viewBox="0 0 64 72" aria-hidden="true"><path class="ev-esc-f" d="M32 3 L59 13 V35 C59 52 47 63 32 69 C17 63 5 52 5 35 V13 Z"/><path class="ev-esc-ok" pathLength="1" d="M20 36 L29 45 L45 27"/></svg></div>
    <div class="ev-epis">${['Capacete', 'Luvas', 'Óculos', 'ASO em dia'].map((t, i) => `<span ${v(i)}><em>✓</em>${t}</span>`).join('')}</div>`,
  celular: () => `<div class="ev-cel"><span class="ev-cel-topo">Hoje</span>${[['09:00', 'Corte · Ana'], ['10:30', 'Escova · Bia'], ['14:00', 'Unhas · Carla']].map(([h, t], i) => `<span class="ev-ag" ${v(i)}><b>${h}</b>${t}</span>`).join('')}</div>
    <div class="ev-cel-lado"><span class="ev-pix">Pix recebido<b>R$ 80,00</b></span><span class="ev-das"><em>✓</em>DAS do mês pago</span></div>`,
  // Economia: o painel com os indicadores que sobem e descem (rótulos sem números: a vitrine é decorativa, nada de dado inventado)
  indicadores: () => `<div class="ev-ind">${[['Selic', 'igual'], ['IPCA', 'sobe'], ['Dólar', 'desce'], ['PIB', 'sobe']].map(([t, s], i) => `<span class="ev-ind-c ${s}" ${v(i)}><b>${t}</b><i></i><em>${s === 'sobe' ? '▲' : s === 'desce' ? '▼' : '•'}</em></span>`).join('')}</div>
    <div class="ev-ind-graf"><svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M2 34 L14 30 L26 36 L38 24 L50 28 L62 18 L74 22 L86 12 L98 16"/></svg><span class="ev-ind-tit">Focus · FMI</span></div>`,
  // Canais genéricos, sem nome de plataforma (o Jarvis conecta todas; pedido do dono em 18/12/2026)
  pedidos: () => `<div class="ev-pedidos">${[['Marketplace', '#2041', '189,90'], ['Loja virtual', '#8832', '74,50'], ['Atacado', '#5530', '259,00']].map(([p, n, val], i) => `<div class="ev-ped" ${v(i)}><span class="ev-ped-pl">${p}</span><b>${n}</b><span>R$ ${val}</span><em>✓</em></div>`).join('')}</div>
    <div class="ev-margem"><span>Margem real</span><i><b></b></i></div>`,
};
/**
 * As notas da conferência ao vivo do Jarvis Reforma (fictícias: a Loja Modelo e os parceiros dela). O que cada uma mostra
 * é o que o motor confere de verdade, sem número de tamanho do catálogo. `achados`: [situação, texto, fundamento];
 * situação ok | erro | aviso | futuro ("vai valer").
 */
export const NOTAS_VITRINE = Object.freeze([
  Object.freeze({ doc: 'NF-e 4.512', parte: 'Loja Modelo → Mercado Bom', item: 'Arroz tipo 1 · 5 kg', campos: [['NCM', '1006.30'], ['CST', '200'], ['Redução', '100%']],
    achados: [['ok', 'Cesta básica: o NCM está no Anexo I', 'LC 214/2025'], ['ok', 'IBS e CBS zerados, como manda a redução', 'Reforma'], ['ok', 'ICMS, PIS e Cofins de hoje', 'Hoje']],
    fim: ['ok', 'Conferida: tudo certo'] }),
  Object.freeze({ doc: 'NF-e 7.102', parte: 'Fornecedor Modelo → Loja Modelo', item: 'Rolamento 6204', campos: [['NCM', '8482.10'], ['CST', '200'], ['Redução', '60%']],
    achados: [['ok', 'ICMS, IPI, PIS e Cofins de hoje', 'Hoje'], ['erro', 'Redução de 60%, mas o NCM não está no anexo', 'LC 214/2025'], ['aviso', 'Crédito de IBS e CBS errado na entrada', 'Apuração']],
    fim: ['erro', '1 apontamento: o relatório para o fornecedor sai pronto'] }),
  Object.freeze({ doc: 'NFS-e 318', parte: 'Oficina Alfa → Loja Modelo', item: 'Manutenção de equipamentos', campos: [['CST', '000'], ['cClassTrib', '000001'], ['CBS', '0,9%']],
    achados: [['ok', 'CST 000 com o cClassTrib 000001', 'Reforma'], ['ok', 'CBS 0,9% e IBS 0,1%: o teste de 2026', 'LC 214/2025'], ['futuro', 'A regra da Nota Técnica que ainda não vale', 'vai valer']],
    fim: ['ok', 'Conferida: o que muda já aparece com a data'] }),
]);
/** A linha do tempo da Reforma Tributária: [ano, o que muda, posição de 0 a 1 entre 2026 e 2033]. */
export const LINHA_REFORMA = Object.freeze([['2026', 'o teste', 0], ['2027', 'a CBS', 1 / 7], ['2029', 'ICMS e ISS caem', 3 / 7], ['2033', 'só IBS e CBS', 1]]);
const SINAL = { ok: '✓', erro: '!', aviso: '!', futuro: '◷' };
/** O miolo de uma nota da conferência ao vivo (o documento, o feixe que lê, os achados em sequência e o resultado). */
function palcoDaNota(n) {
  return `<div class="ev-cf-doc"><div class="ev-cf-cab"><b>${n.doc}</b><small>${n.parte}</small></div>
      <div class="ev-cf-item">${n.item}</div>
      <div class="ev-cf-campos">${n.campos.map(([k, val], i) => `<span ${v(i)}><small>${k}</small><b>${val}</b></span>`).join('')}</div>
      <span class="ev-cf-feixe"></span></div>
    <ul class="ev-cf-achados">${n.achados.map(([st, t, f], i) => `<li class="${st}" ${v(i)}><em>${SINAL[st]}</em><span>${t}</span><small>${f}</small></li>`).join('')}</ul>
    <div class="ev-cf-fim ${n.fim[0]}"><em>${SINAL[n.fim[0]]}</em>${n.fim[1]}</div>`;
}

/**
 * Liga a conferência ao vivo (se a vitrine tem uma): troca de nota a cada `passo` ms, pausa com o mouse em cima, e a aba
 * clicada mostra aquela nota. Parada (prefers-reduced-motion): fica na 1ª nota, sem troca. Devolve { parar() }.
 */
export function ligarConferencia(vitrine, { parado = false, passo = 6800 } = {}) {
  const raiz = vitrine?.querySelector?.('.ev-m-conferencia');
  const palco = raiz?.querySelector?.('.ev-cf-palco');
  if (!raiz || !palco) return { parar() {} };
  let atual = 0, tempo = 0, pausa = false, vivo = true;
  const mostrar = (n) => {
    atual = (n + NOTAS_VITRINE.length) % NOTAS_VITRINE.length;
    palco.innerHTML = palcoDaNota(NOTAS_VITRINE[atual]);
    raiz.querySelectorAll('.ev-cf-aba').forEach((a) => a.classList.toggle('ativa', Number(a.dataset.cf) === atual));
  };
  const agendar = () => {
    clearTimeout(tempo);
    if (!vivo || parado) return;
    tempo = setTimeout(() => {
      if (!raiz.isConnected) { parar(); return; }
      if (!pausa && !document.hidden && !raiz.closest?.('details:not([open])')) mostrar(atual + 1);
      agendar();
    }, passo);
    tempo?.unref?.(); // no Node (os testes), o relógio não segura o processo
  };
  const aoClicar = (e) => { const a = e.target?.closest?.('.ev-cf-aba'); if (a) { mostrar(Number(a.dataset.cf)); agendar(); } };
  const aoEntrar = () => { pausa = true; };
  const aoSair = () => { pausa = false; };
  raiz.addEventListener('click', aoClicar);
  raiz.addEventListener('pointerenter', aoEntrar);
  raiz.addEventListener('pointerleave', aoSair);
  function parar() {
    vivo = false; clearTimeout(tempo);
    raiz.removeEventListener('click', aoClicar); raiz.removeEventListener('pointerenter', aoEntrar); raiz.removeEventListener('pointerleave', aoSair);
  }
  agendar();
  return { parar, mostrar, get atual() { return atual; } };
}

/**
 * O ano do título que conta até o fim da transição (<span data-ev-ano="2026">2033</span>: de 2026 ao número escrito).
 * Parado, ou sem o atributo, fica o número escrito. Devolve { parar() }.
 */
export function contarAno(vitrine, { parado = false, inicio = 700, duracao = 1400 } = {}) {
  const el = vitrine?.querySelector?.('[data-ev-ano]');
  if (!el || parado) return { parar() {} };
  const de = Number(el.dataset.evAno), ate = Number(el.textContent);
  if (!(de < ate)) return { parar() {} };
  const passos = ate - de, tempos = [];
  el.textContent = String(de);
  for (let k = 1; k <= passos; k++) tempos.push(setTimeout(() => { el.textContent = String(de + k); if (k === passos) el.classList.add('chegou'); }, inicio + (duracao * k * k) / (passos * passos)));
  tempos.forEach((t) => t?.unref?.());
  return { parar() { tempos.forEach(clearTimeout); el.textContent = String(ate); } };
}

/** O HTML da mini-animação do app ('' quando não há). */
export function miniAnimacao(app) {
  const t = temaDoApp(app);
  const f = MINIS[t.mini];
  return f ? `<div class="ev-mini ev-m-${t.mini}" aria-hidden="true">${f()}</div>` : '';
}

// ── O fundo vivo ──
const rgb = (hex, pad) => {
  const h = String(hex || '').trim().replace('#', '');
  const x = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(x)) return pad;
  return [0, 2, 4].map((k) => parseInt(x.slice(k, k + 2), 16));
};
const cor = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * Liga o fundo animado num <canvas>. opções: { campo, cores: [a, b, c] (hex), claro, leve, parado, alvo (o elemento que
 * ouve o mouse) , aoMover(mx, my) }. Devolve { parar() }. Sem contexto 2D (DOM simulado): não faz nada.
 */
export function montarFundo(canvas, { campo = 'malha', cores = [], claro = false, leve = false, parado = false, alvo = null, aoMover = null } = {}) {
  let ctx = null;
  try { ctx = canvas?.getContext?.('2d') || null; } catch { ctx = null; }
  if (!ctx) return { parar() {} };
  const [A, B, C] = [rgb(cores[0], [126, 166, 255]), rgb(cores[1], [47, 91, 234]), rgb(cores[2], [167, 139, 250])];
  const forca = claro ? 0.55 : 1; // no claro, tudo mais suave (o texto escuro por cima continua legível)
  let w = 1, h = 1, dpr = 1, raf = 0, vivo = true, ult = 0, pontos = [];
  const m = { x: 0.62, y: 0.38, tx: 0.62, ty: 0.38 };

  const semear = () => {
    pontos = [];
    if (campo === 'particulas') {
      const n = Math.round(Math.min(leve ? 34 : 78, (w * h) / (leve ? 9000 : 11000)));
      for (let i = 0; i < n; i++) pontos.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25, r: 0.8 + Math.random() * 1.8 });
    } else if (campo === 'aurora' && !claro) {
      for (let i = 0; i < (leve ? 40 : 90); i++) pontos.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.2, f: Math.random() * 6 });
    }
  };
  const medir = () => {
    const r = canvas.getBoundingClientRect?.() || { width: 300, height: 150 };
    dpr = leve ? 1 : Math.min(2, globalThis.devicePixelRatio || 1);
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    semear();
  };

  const brilho = () => {
    const R = Math.max(w, h) * 0.55;
    const g = ctx.createRadialGradient(m.x * w, m.y * h, 0, m.x * w, m.y * h, R);
    g.addColorStop(0, cor(A, 0.30 * forca)); g.addColorStop(0.45, cor(B, 0.10 * forca)); g.addColorStop(1, cor(B, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };

  const malha = (t) => {
    const passo = leve ? 58 : 44;
    const cols = Math.ceil(w / passo) + 2, lins = Math.ceil(h / passo) + 2;
    const px = (m.x - 0.5) * 26, py = (m.y - 0.5) * 18;
    const P = [];
    for (let j = 0; j < lins; j++) {
      const linha = [];
      for (let i = 0; i < cols; i++) {
        const x0 = (i - 1) * passo, y0 = (j - 1) * passo;
        const z = Math.sin(x0 * 0.011 + t * 0.55) * Math.cos(y0 * 0.013 - t * 0.42);
        const dx = x0 - m.x * w, dy = y0 - m.y * h;
        const perto = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / (Math.max(w, h) * 0.42));
        linha.push([x0 + px * (0.4 + z) , y0 + z * 12 - perto * 16 + py * (0.4 + z), z, perto]);
      }
      P.push(linha);
    }
    ctx.lineWidth = 1;
    for (let j = 0; j < lins; j++) for (let i = 0; i < cols; i++) {
      const [x, y, z, p] = P[j][i];
      const a = (0.06 + (z + 1) * 0.05 + p * 0.35) * forca;
      ctx.strokeStyle = cor(p > 0.25 ? A : B, a);
      ctx.beginPath();
      if (i + 1 < cols) { ctx.moveTo(x, y); ctx.lineTo(P[j][i + 1][0], P[j][i + 1][1]); }
      if (j + 1 < lins) { ctx.moveTo(x, y); ctx.lineTo(P[j + 1][i][0], P[j + 1][i][1]); }
      ctx.stroke();
      if (p > 0.05 || z > 0.6) { ctx.fillStyle = cor(z > 0.6 ? C : A, (0.25 + p * 0.75) * forca); ctx.beginPath(); ctx.arc(x, y, 1.2 + p * 2.2, 0, 6.283); ctx.fill(); }
    }
  };

  const particulas = () => {
    const mx = m.x * w, my = m.y * h, L = leve ? 96 : 118;
    for (const q of pontos) {
      const dx = mx - q.x, dy = my - q.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 220) { q.vx += (dx / d) * 0.006; q.vy += (dy / d) * 0.006; }
      q.vx *= 0.985; q.vy *= 0.985;
      q.vx += (Math.random() - 0.5) * 0.02; q.vy += (Math.random() - 0.5) * 0.02;
      q.x += q.vx; q.y += q.vy;
      if (q.x < -10) q.x = w + 10; if (q.x > w + 10) q.x = -10; if (q.y < -10) q.y = h + 10; if (q.y > h + 10) q.y = -10;
    }
    ctx.lineWidth = 1;
    for (let i = 0; i < pontos.length; i++) {
      const p = pontos[i];
      for (let k = i + 1; k < pontos.length; k++) {
        const q = pontos[k], dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
        if (d2 < L * L) { ctx.strokeStyle = cor(B, (1 - Math.sqrt(d2) / L) * 0.32 * forca); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      }
      const dm = Math.hypot(p.x - mx, p.y - my);
      if (dm < 170) { ctx.strokeStyle = cor(A, (1 - dm / 170) * 0.55 * forca); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mx, my); ctx.stroke(); }
      ctx.fillStyle = cor(dm < 170 ? A : C, (0.5 + (dm < 170 ? 0.5 : 0)) * forca);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    }
  };

  const ondas = (t) => {
    const n = leve ? 4 : 6, passo = leve ? 16 : 10;
    for (let k = 0; k < n; k++) {
      const base = h * (0.42 + k * 0.085), amp = 18 + k * 7, f = 0.006 + k * 0.0012, vel = 0.35 + k * 0.08;
      const c = k % 3 === 0 ? A : k % 3 === 1 ? B : C;
      ctx.beginPath();
      for (let x = -passo; x <= w + passo; x += passo) {
        const dx = (x - m.x * w) / w;
        const puxa = Math.exp(-dx * dx * 18) * (m.y - 0.5) * 60;
        const y = base + Math.sin(x * f + t * vel + k) * amp + Math.sin(x * f * 2.3 - t * vel * 0.7) * amp * 0.35 + puxa;
        if (x === -passo) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = cor(c, (0.22 + 0.05 * k) * forca); ctx.lineWidth = 1.4; ctx.stroke();
      ctx.lineTo(w + passo, h); ctx.lineTo(-passo, h); ctx.closePath();
      ctx.fillStyle = cor(c, 0.035 * forca); ctx.fill();
    }
  };

  const aurora = (t) => {
    const blobs = [[A, 0.3, 0.3, 0.33, 0.21], [B, 0.7, 0.6, 0.27, 0.17], [C, 0.5, 0.85, 0.21, 0.29], [A, 0.85, 0.2, 0.19, 0.23]];
    ctx.globalCompositeOperation = claro ? 'source-over' : 'lighter';
    for (const [c, bx, by, fx, fy] of blobs) {
      const x = (bx + Math.sin(t * fx) * 0.18 + (m.x - 0.5) * 0.12) * w, y = (by + Math.cos(t * fy) * 0.14 + (m.y - 0.5) * 0.1) * h;
      const R = Math.max(w, h) * 0.42;
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, cor(c, 0.34 * forca)); g.addColorStop(1, cor(c, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const s of pontos) { ctx.fillStyle = `rgba(255,255,255,${(0.25 + 0.35 * Math.sin(t * 1.3 + s.f) ** 2).toFixed(3)})`; ctx.fillRect(s.x * w, s.y * h, s.r, s.r); }
  };

  const desenhar = (t) => {
    m.x += (m.tx - m.x) * 0.06; m.y += (m.ty - m.y) * 0.06;
    ctx.clearRect(0, 0, w, h);
    if (campo === 'aurora') aurora(t); else brilho();
    if (campo === 'malha') malha(t); else if (campo === 'particulas') particulas(t); else if (campo === 'ondas') ondas(t);
    aoMover?.(m.x, m.y);
  };

  const passo = (ts) => {
    raf = 0;
    if (!vivo) return;
    if (!canvas.isConnected) { parar(); return; }
    if (document.hidden) return; // volta no visibilitychange
    if (!leve || ts - ult >= 32) { ult = ts; desenhar(ts / 1000); }
    raf = requestAnimationFrame(passo);
  };
  const aoVer = () => { if (!canvas.isConnected) { parar(); return; } if (vivo && !parado && !document.hidden && !raf) raf = requestAnimationFrame(passo); };
  const aoMexer = (e) => {
    const r = (alvo || canvas).getBoundingClientRect();
    m.tx = Math.min(1.1, Math.max(-0.1, (e.clientX - r.left) / (r.width || 1)));
    m.ty = Math.min(1.1, Math.max(-0.1, (e.clientY - r.top) / (r.height || 1)));
  };
  const aoSair = () => { m.tx = 0.62; m.ty = 0.38; };
  let ro = null;
  const aoRedimensionar = () => { if (!canvas.isConnected) { parar(); return; } medir(); if (parado) desenhar(0); };
  function parar() {
    vivo = false;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    document.removeEventListener('visibilitychange', aoVer);
    (alvo || canvas).removeEventListener('pointermove', aoMexer);
    (alvo || canvas).removeEventListener('pointerleave', aoSair);
    try { ro?.disconnect(); } catch { /* ok */ }
    globalThis.removeEventListener?.('resize', aoRedimensionar);
  }

  medir();
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(aoRedimensionar); ro.observe(canvas); } else globalThis.addEventListener?.('resize', aoRedimensionar);
  if (parado) { m.x = m.tx; m.y = m.ty; desenhar(0); return { parar }; }
  document.addEventListener('visibilitychange', aoVer);
  (alvo || canvas).addEventListener('pointermove', aoMexer, { passive: true });
  (alvo || canvas).addEventListener('pointerleave', aoSair);
  raf = requestAnimationFrame(passo);
  return { parar };
}

/**
 * Liga a vitrine já desenhada (o elemento com o <canvas class="ev-fundo">): o fundo na cor do produto e o parallax.
 * `escopo` = o elemento que tem as --ev-* (a .entrada.ev ou a .auth.ev). Devolve { parar() }.
 */
export function montarVitrine(vitrine, { app = '', claro = telaClara(), escopo = null } = {}) {
  const canvas = vitrine?.querySelector?.('canvas.ev-fundo');
  if (!canvas) return { parar() {} };
  let est = null;
  try { est = getComputedStyle(escopo || vitrine); } catch { est = null; }
  const ler = (k) => { try { return String(est?.getPropertyValue?.(k) || '').trim(); } catch { return ''; } };
  const porta = vitrine.querySelector('.ev-porta');
  const botao = porta && document.createElement('button');
  let fundo, conferencia, ano;
  function montar(parado) {
    fundo?.parar(); conferencia?.parar(); ano?.parar();
    conferencia = ligarConferencia(vitrine, { parado });
    ano ??= contarAno(vitrine, { parado });
    fundo = montarFundo(canvas, {
      campo: temaDoApp(app).campo, cores: [ler('--ev-a'), ler('--ev-b'), ler('--ev-c')], claro, leve: telaLeve(), parado, alvo: vitrine,
      aoMover: parado ? null : (x, y) => { vitrine.style.setProperty('--ev-mx', x.toFixed(3)); vitrine.style.setProperty('--ev-my', y.toFixed(3)); },
    });
    if (!botao) return;
    porta.classList.toggle('ev-congelada', parado);
    botao.setAttribute('aria-pressed', String(parado));
    botao.title = parado ? 'Retomar animações' : 'Pausar animações';
  }
  if (botao) {
    botao.type = 'button';
    botao.className = 'ev-frear';
    botao.setAttribute('aria-label', 'Pausar animações');
    botao.onclick = () => montar(!porta.classList.contains('ev-congelada'));
    porta.appendChild(botao);
  }
  montar(semMovimento());
  return { parar() { fundo.parar(); conferencia.parar(); ano.parar(); botao?.remove(); } };
}
