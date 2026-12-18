// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
// Núcleo das telas do Jarvis Contábil: escape, formatação, ícones, toast, modal, confirmação e paleta de comandos.
// Usado pelo Escritório e pelo portal Simples. Única dependência: a autoria do Jarvis (web/autoria.js), que os 4 apps em
// ES modules (Escritório, ERP, Reforma e Normas) recebem por aqui e a casca mostra no rodapé da barra lateral.
import { AUTORIA, registrarAutoria } from '../../autoria.js';
export { AUTORIA, registrarAutoria };

// ── Trava de endereço (trava 2, docs/seguranca/PROTECAO-DO-CODIGO.md) — reverificação independente da de trava-local.js ──
// O núcleo comum das telas em ES modules (Escritório, ERP, Reforma, Normas e Pessoas) confere por conta própria: tirar a
// trava de um ponto não desliga os outros. A lista vem do build (ops/trava-build.mjs carimba o marcador abaixo).
const TRAVA_HOSTS = ['jaarvis.com.br', 'www.jaarvis.com.br', 'localhost', '127.0.0.1']; // JARVIS_TRAVA_HOSTS
(function travarEndereco() {
  try {
    if (typeof location === 'undefined' || !location) return;         // Node/testes
    const p = String(location.protocol || '');
    if (p === 'file:' || p === 'about:' || p === 'blob:' || !location.hostname) return; // dev/testes/demonstração
    const h = String(location.hostname).toLowerCase();
    if (TRAVA_HOSTS.includes(h)) return;
    globalThis.__jarvisTravado = true;
    const d = globalThis.document;
    if (d && d.getElementById && !d.getElementById('jarvis-trava-aviso')) {
      const box = d.createElement('div');
      box.id = 'jarvis-trava-aviso';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0c0e13;color:#e5e7eb;display:flex;align-items:center;justify-content:center;padding:24px;font:500 15px/1.5 system-ui,sans-serif;text-align:center';
      box.innerHTML = '<div style="max-width:520px"><div style="font-size:40px;margin-bottom:14px">⛔</div><h1 style="font-size:20px;margin:0 0 10px">Cópia não autorizada do Jarvis</h1><p style="margin:0 0 8px;color:#9aa4b2">Este sistema só pode ser executado nos endereços autorizados pela titular.</p><p style="margin:0;color:#6b7280;font-size:13px">© 2026 GK Soluções Empresariais LTDA · Todos os direitos reservados (Lei 9.609/1998 e 9.610/1998).</p></div>';
      if (d.body) d.body.appendChild(box); else d.addEventListener?.('DOMContentLoaded', () => d.body && d.body.appendChild(box));
    }
    throw new Error('Jarvis: endereço não autorizado.');
  } catch (e) { if (globalThis.__jarvisTravado) throw e; }
})();

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtNum = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const brl = (v) => fmtBRL.format(Number(v) || 0);
export const num = (v) => fmtNum.format(Number(v) || 0);
export const pct = (v, casas = 2) => `${((Number(v) || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
export const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
export const compBR = (c) => (c ? `${c.slice(5, 7)}/${c.slice(0, 4)}` : '');
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const compExtenso = (c) => (c ? `${MESES_LONGOS[Number(c.slice(5, 7)) - 1]} de ${c.slice(0, 4)}` : '');
export const mesCurto = (iso) => MESES[Number(String(iso).slice(5, 7)) - 1];
export const hojeIso = () => new Date().toLocaleDateString('sv-SE');
export const compAtual = () => hojeIso().slice(0, 7);
export function compSomar(c, n) {
  const [a, m] = c.split('-').map(Number), t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export const fimDoMes = (c) => { const [a, m] = c.split('-').map(Number); return `${c}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
export const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const soDigitos = (s) => String(s ?? '').replace(/\D/g, '');
export function cnpjFmt(s) {
  const d = String(s ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  return s || '';
}
/** Lê número digitado no padrão brasileiro ("1.234,56") ou americano. */
export function lerNum(s) {
  if (typeof s === 'number') return s;
  let t = String(s ?? '').trim().replace(/[R$\s]/g, '');
  if (!t) return 0;
  const neg = /^\(.*\)$/.test(t) || t.startsWith('-');
  t = t.replace(/[()-]/g, '');
  const ultVirg = t.lastIndexOf(','), ultPonto = t.lastIndexOf('.');
  if (ultVirg > ultPonto) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const v = Number(t);
  return Number.isFinite(v) ? (neg ? -v : v) : 0;
}
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
export const iniciais = (s) => String(s || '?').replace(/\([^)]*\)/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((p) => p.length > 2 || /^\p{Lu}/u.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
const CORES = ['#2f6fed', '#6d4fd8', '#13865a', '#b26b00', '#cf2f3f', '#0f7c90', '#8a3fb5', '#3d5a80'];
export const corDe = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CORES[h % CORES.length]; };
export const avatar = (nome) => `<span class="av" style="background:${corDe(nome)}">${esc(iniciais(nome))}</span>`;

// Ícones (traço, 24×24), desenhados aqui para não depender de biblioteca.
const P = {
  painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  predio: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10"/><path d="M8 7h4M8 11h4M8 15h4M3 21h18"/>',
  agenda: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  tarefa: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 5.5 5"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  calc: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M8 6.5h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v4M8 19h4"/>',
  livro: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  doc: '<path d="M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5z"/><path d="M14 2.5v6h6M8 13h8M8 17h5"/>',
  banco: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  cadeado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  grafico: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  alerta: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  ok: '<circle cx="12" cy="12" r="9.5"/><path d="M8 12.5l2.6 2.6L16 9.6"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4.5M12 8h.01"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  seta: '<path d="M9 18l6-6-6-6"/>',
  voltar: '<path d="M15 18l-6-6 6-6"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  raio: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 1 1 21 11.5z"/>',
  lixo: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  lapis: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  migrar: '<path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/>',
  carrinho: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 3h3l2.6 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21.5 7H6.4"/>',
  escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  relogio: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
  pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  pasta: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  estrela: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>',
  analise: '<path d="M13 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h5"/><path d="M13 2.5v5h5V10"/><path d="M8 12h4M8 16h2"/><circle cx="16.5" cy="16.5" r="3.5"/><path d="M21 21l-2-2"/>',
  faisca: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  radar: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><path d="M12 12l6.2-6.2"/><circle cx="12" cy="12" r="1.3"/>',
  sino: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  tabela: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 15h18M9.5 9.5V20"/>',
  carta: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  // Jarvis Pessoas: o organograma (quem responde a quem) e o aniversário
  arvore: '<rect x="9" y="3" width="6" height="4.5" rx="1.2"/><rect x="3" y="16.5" width="6" height="4.5" rx="1.2"/><rect x="15" y="16.5" width="6" height="4.5" rx="1.2"/><path d="M12 7.5V12M6 16.5V12h12v4.5"/>',
  bolo: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16.5c1.4 1 2.6 1 4 0s2.6-1 4 0 2.6 1 4 0 1.4-.5 2-.8"/><path d="M12 12V8.5M12 5.5c-.9-.8-.9-1.9 0-3 .9 1.1.9 2.2 0 3z"/>',
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  grade: '<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>',
  coracao: '<path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3.2 5 6.5 5c2 0 3.3 1.1 4 2.2h3C14.2 6.1 15.5 5 17.5 5c3.3 0 5.2 3.4 3.7 6.4C19 15.6 12 20 12 20z"/>',
  // O capacete e a cruz da saúde ocupacional
  capacete: '<path d="M3 17.5h18M4.5 17.5a7.5 7.5 0 0 1 15 0"/><path d="M10 10.5V6.5a2 2 0 0 1 4 0v4"/><path d="M3.5 17.5v1.5a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-1.5"/>',
  cruz: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7.5v9M7.5 12h9"/>',
};
export const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.info}</svg>`;

// ── Toast ──
export function toast(msg, tipo = '') {
  let box = document.getElementById('toast');
  if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.append(box); }
  // O leitor de tela lê o aviso sem tirar o foco de onde está (o de erro, na hora).
  if (!box.hasAttribute('aria-live')) { box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); }
  const d = document.createElement('div');
  d.className = tipo; d.textContent = msg;
  if (tipo === 'erro') d.setAttribute('role', 'alert');
  box.append(d);
  setTimeout(() => d.remove(), tipo === 'erro' ? 6000 : 3200);
}
// A trava da degustação (casca/degustacao_tela.js) já mostrou o convite: sem o toast de erro por cima.
export const erro = (e) => { if (e?.code === 'DEGUSTACAO' && e.convite) return; console.error(e); toast(traduzErro(e), 'erro'); };
export function traduzErro(e) {
  const m = String(e?.message ?? e ?? 'Erro');
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  if (/JWT|not authenticated|401/i.test(m)) return 'Sua sessão expirou. Entre de novo.';
  if (/row-level security|permission denied|42501/i.test(m)) return 'Sem permissão para esta ação.';
  if (/duplicate key|23505/i.test(m)) return 'Já existe um registro com esses dados.';
  if (/relation .* does not exist|42P01|PGRST205/i.test(m)) return 'O banco do Jarvis Contábil ainda não foi instalado. Use a demonstração por enquanto.';
  // Mensagens técnicas viram uma frase que a pessoa entende (o detalhe segue no console para o suporte).
  if (/timeout|timed out|AbortError|aborted/i.test(m)) return 'O servidor demorou para responder. Tente de novo em instantes.';
  if (/\b(500|502|503|504)\b|Internal Server Error|Bad Gateway|Service Unavailable/i.test(m)) return 'O servidor do Jarvis está com um problema agora. Tente de novo em alguns minutos.';
  if (/\b(413)\b|payload too large|too large/i.test(m)) return 'O arquivo ou os dados enviados são grandes demais. Envie em partes menores.';
  if (/\b(429)\b|rate limit|too many requests/i.test(m)) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (/violates (foreign key|not-null|check) constraint|2350[23]|23514/i.test(m)) return 'Faltou um dado obrigatório ou ele não vale aqui. Confira os campos e tente de novo.';
  if (/Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(m)) return 'O Jarvis foi atualizado. Recarregue a página (F5) para usar a versão nova.';
  if (/^(TypeError|ReferenceError|SyntaxError|RangeError)\b|Cannot read propert|is not a function|is not defined/i.test(m)) return 'Algo deu errado nesta tela. Recarregue a página; se continuar, avise o suporte.';
  return m.replace(/^Error:\s*/, '');
}

// ── Modal ──
/** Abre um modal. `corpo` é HTML; `acoes` = [{rotulo, classe, valor}]. Devolve Promise com o valor do botão (ou null) e o elemento. */
const janelas = []; // as janelas do modal() abertas, a de cima por último (só ela atende Esc, Enter e o Tab)
const FOCAVEIS_MODAL = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/**
 * Abre um modal. `corpo` é HTML; `acoes` = [{rotulo, classe, valor}]. Devolve Promise com o valor do botão (ou null).
 * Acessível: role=dialog com o título ligado (aria-labelledby), o Tab preso na janela, Esc fecha, Enter num campo
 * confirma a ação principal (classe "pri"; a de perigo nunca vai pelo Enter) e o foco volta para onde estava. Com um
 * campo alterado, fechar sem gravar (Esc, X, clique fora) pergunta antes de descartar (perguntarAlteracoes: false desliga).
 */
export function modal({ titulo, corpo, acoes = [{ rotulo: 'Fechar', valor: null }], larg = false, aoAbrir, validar, perguntarAlteracoes = true } = {}) {
  return new Promise((resolve) => {
    const anterior = document.activeElement;
    const idTit = `mh-${Math.random().toString(36).slice(2, 8)}`;
    const f = document.createElement('div');
    f.className = 'fundo';
    f.innerHTML = `<div class="modal ${larg ? 'larg' : ''}" role="dialog" aria-modal="true" aria-labelledby="${idTit}" tabindex="-1"><div class="mh"><h2 id="${idTit}">${esc(titulo)}</h2><button class="btn fant peq" data-x aria-label="Fechar" title="Fechar (Esc)">${ic('x')}</button></div><div class="mc">${corpo}</div>${acoes.length ? `<div class="mr">${acoes.map((a, i) => `<button type="button" class="btn ${a.classe || ''}" data-i="${i}">${a.rotulo}</button>`).join('')}</div>` : ''}</div>`;
    const caixa = f.querySelector('.modal');
    let sujo = false, perguntando = false;
    const eu = { f };
    const noTopo = () => janelas[janelas.length - 1] === eu;
    const devolverFoco = () => {
      // Outra janela já abriu por cima (ex.: o PDV abre a "Venda concluída" logo depois de pagar): o foco fica nela.
      if (janelas.length || document.querySelector('.fundo')) return;
      const alvo = anterior && anterior.isConnected && anterior !== document.body ? anterior : document.getElementById('conteudo');
      try { alvo?.focus?.({ preventScroll: true }); } catch { /* ok */ }
    };
    const fechar = (v) => {
      f.remove(); document.removeEventListener('keydown', tecla, true);
      const i = janelas.indexOf(eu); if (i >= 0) janelas.splice(i, 1);
      resolve(v); setTimeout(devolverFoco, 0);
    };
    /** Fechar sem escolher (Esc, X, clique fora): com campo alterado, pergunta antes. */
    const pedirFechar = async () => {
      if (perguntando) return;
      if (sujo && perguntarAlteracoes && caixa.querySelector('input,select,textarea')) {
        perguntando = true;
        const ok = await confirmar('Descartar o que foi digitado?', 'Há campos preenchidos nesta janela que ainda não foram gravados.', 'Descartar', true);
        perguntando = false;
        if (!ok) { try { (caixa.querySelector('input,select,textarea') || caixa).focus(); } catch { /* ok */ } return; }
      }
      fechar(null);
    };
    const tecla = (e) => {
      if (!noTopo() || perguntando) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setTimeout(pedirFechar, 0); return; } // depois do evento: a pergunta que abre não recebe este mesmo Esc
      if (e.key === 'Tab') {
        const lista = [...caixa.querySelectorAll(FOCAVEIS_MODAL)].filter((x) => !x.closest('[hidden]'));
        if (!lista.length) { e.preventDefault(); return; }
        const i = lista.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); lista[lista.length - 1].focus(); }
        else if (!e.shiftKey && (i === lista.length - 1 || i < 0)) { e.preventDefault(); lista[0].focus(); }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && e.target?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]),select')) {
        const k = acoes.findIndex((a) => /\bpri\b/.test(a.classe || ''));
        const b = k >= 0 ? caixa.querySelector(`[data-i="${k}"]`) : null;
        // Depois do evento: se a própria tela já tratou o Enter (o PDV confirma o pagamento pelo Enter e abre a "Venda
        // concluída"), não confirma de novo — só quando a janela continua aberta, no topo e o Enter não foi tratado.
        if (b && !b.disabled) setTimeout(() => { if (!e.defaultPrevented && f.isConnected && noTopo() && !b.disabled) b.click(); }, 0);
      }
    };
    caixa.addEventListener('input', () => { sujo = true; });
    caixa.addEventListener('change', () => { sujo = true; });
    f.addEventListener('mousedown', (e) => { if (e.target === f) pedirFechar(); });
    f.querySelector('[data-x]').onclick = () => pedirFechar();
    f.querySelectorAll('[data-i]').forEach((b) => (b.onclick = async () => {
      const a = acoes[Number(b.dataset.i)];
      if (a.valor != null && validar) {
        try { b.disabled = true; const ok = await validar(a.valor, f); b.disabled = false; if (ok === false) return; }
        catch (e) { b.disabled = false; erro(e); return; }
      }
      fechar(a.valor === undefined ? null : a.valor);
    }));
    document.addEventListener('keydown', tecla, true);
    janelas.push(eu);
    document.body.append(f);
    aoAbrir?.(f);
    // O foco vai ao primeiro campo; sem campo, à ação principal (na de perigo, ao Cancelar: Enter por engano não apaga).
    setTimeout(() => {
      const perigo = acoes.some((a) => /\bperigo\b/.test(a.classe || ''));
      const alvo = caixa.querySelector('input:not([type=hidden]),select,textarea') || (perigo ? caixa.querySelector('.mr [data-i]') : caixa.querySelector('.mr .pri')) || caixa.querySelector('.mr [data-i]') || caixa;
      try { alvo.focus(); } catch { /* ok */ }
    }, 30);
  });
}
export const confirmar = (titulo, texto, rotulo = 'Confirmar', perigo = false) =>
  modal({ titulo, corpo: `<p>${texto}</p>`, acoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo, classe: perigo ? 'perigo' : 'pri', valor: true }] }).then((v) => v === true);

/** Formulário em modal: devolve objeto com os valores (name → value), ou null. */
export function formulario({ titulo, campos, valores = {}, rotulo = 'Salvar', colunas = 2, larg = false, validar, aoAbrir }) {
  const corpo = `<form class="form c${colunas}" onsubmit="return false">${campos.map((c) => campoHtml(c, valores[c.nome])).join('')}</form>`;
  let dados = null;
  return modal({
    titulo, corpo, larg, aoAbrir: aoAbrir ? (f) => aoAbrir(f.querySelector('form'), f) : undefined, acoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo, classe: 'pri', valor: 'ok' }],
    validar: async (_, f) => { dados = lerForm(f.querySelector('form'), campos); if (validar) return validar(dados); return true; },
  }).then((v) => (v === 'ok' ? dados : null));
}
export function campoHtml(c, v) {
  const val = v ?? c.padrao ?? '';
  const cls = c.largura === 'tudo' ? 'lg-all' : c.largura === 2 ? 'lg2' : '';
  const req = c.obrigatorio ? 'required' : '';
  let ctl;
  if (c.tipo === 'select') ctl = `<select name="${c.nome}" ${req}>${c.opcoes.map((o) => { const [k, r] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(k) === String(val) ? 'selected' : ''}>${esc(r)}</option>`; }).join('')}</select>`;
  else if (c.tipo === 'textarea') ctl = `<textarea name="${c.nome}" placeholder="${esc(c.dica || '')}">${esc(val)}</textarea>`;
  else if (c.tipo === 'check') return `<label class="chk ${cls}"><input type="checkbox" name="${c.nome}" ${val ? 'checked' : ''}> ${esc(c.rotulo)}</label>`;
  else ctl = `<input name="${c.nome}" type="${c.tipo || 'text'}" value="${esc(val)}" placeholder="${esc(c.dica || '')}" ${req} ${c.passo ? `step="${c.passo}"` : ''} ${c.lista ? `list="${c.lista}"` : ''}>`;
  return `<label class="campo ${cls}"><span>${esc(c.rotulo)}${c.obrigatorio ? ' *' : ''}</span>${ctl}${c.ajuda ? `<small>${esc(c.ajuda)}</small>` : ''}</label>`;
}
export function lerForm(form, campos) {
  const o = {};
  for (const c of campos) {
    const el = form.elements[c.nome];
    if (!el) continue;
    if (c.tipo === 'check') o[c.nome] = el.checked;
    else if (c.tipo === 'valor') o[c.nome] = lerNum(el.value);
    else if (c.tipo === 'number') o[c.nome] = el.value === '' ? null : Number(el.value);
    else o[c.nome] = el.value.trim();
    if (c.obrigatorio && (o[c.nome] === '' || o[c.nome] == null)) throw new Error(`Preencha: ${c.rotulo}.`);
  }
  return o;
}

// ── Paleta de comandos (Ctrl+K) ──
let paletas = 0;
/**
 * Busca universal (Ctrl+K / ⌘K e o "Buscar tela…" da barra lateral). itens: [{ titulo, sub, chave, icone, href | acao, grupo,
 * recente, favorito }]. Os resultados saem agrupados (Favoritos, Recentes, Telas, Empresas, Cadastros, Ações…); com a caixa
 * vazia aparecem os favoritos, os recentes e as ações; ">" no começo procura só ações. A busca olha o título, o `sub` (a
 * seção) e a `chave` (sinônimos e o que a tela faz), sem acento; o título que começa com o que foi digitado vem antes.
 * Setas escolhem, Enter abre, Esc fecha (o foco volta para onde estava). Um item com `livre(texto)` não aparece sozinho:
 * a cada tecla ele pode devolver um item feito do texto digitado (o "Perguntar ao Jarvis" do ERP), que vem no topo.
 * Acessibilidade: diálogo modal com o foco preso na caixa (combobox com aria-activedescendant sobre a lista de opções) e o
 * número de resultados dito ao leitor de tela.
 * opcoes.q: a busca já vem escrita (a busca grande da tela inicial, kit/inicio.js, abre a paleta com o que foi digitado).
 */
export function paleta(itens, { q = '' } = {}) {
  const livres = itens.filter((i) => typeof i.livre === 'function');
  itens = itens.filter((i) => typeof i.livre !== 'function');
  const n0 = ++paletas, idRes = `pl-res-${n0}`, idOp = (k) => `pl-op-${n0}-${k}`;
  const f = document.createElement('div');
  f.className = 'fundo pl-fundo';
  f.innerHTML = `<div class="modal paleta" role="dialog" aria-modal="true" aria-label="Buscar tela, empresa ou ação">
    <label class="pl-busca">${ic('busca')}<input placeholder="Tela, empresa, cadastro ou o que você quer fazer…" aria-label="Buscar tela, empresa ou ação" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${idRes}" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label>
    <div class="res" role="listbox" id="${idRes}" aria-label="Resultados"></div>
    <p class="pl-vivo" role="status" aria-live="polite"></p>
    <div class="pl-pe"><span><kbd>↑</kbd><kbd>↓</kbd> escolher</span><span><kbd>Enter</kbd> abrir</span><span><kbd>&gt;</kbd> só ações</span><span><kbd>Esc</kbd> fechar</span></div></div>`;
  const inp = f.querySelector('input'), res = f.querySelector('.res'), vivo = f.querySelector('.pl-vivo');
  if (typeof q === 'string' && q.trim()) inp.value = q.trim();
  let sel = 0, vis = [], tVivo = null;
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ORDEM = ['Perguntar ao Jarvis', 'Favoritos', 'Recentes', 'Telas', 'Empresas', 'Cadastros', 'Ações'];
  const grupoDe = (i) => i.grupo || (/^a[cç][aã]o$/i.test(i.sub || '') ? 'Ações' : 'Telas');
  /**
   * A ordem dentro do grupo: 0 o título começa com o que foi digitado; 1 uma palavra do título começa com ele; 2 tudo
   * está no título; 3 achou só na seção ou nos sinônimos. No empate, a ordem de chegada.
   */
  const nota = (i, q) => {
    const t = norm(i.titulo), noTitulo = q.every((p) => t.includes(p));
    if (t.startsWith(q.join(' '))) return 0;
    if (noTitulo && t.split(/[^a-z0-9]+/).some((w) => w.startsWith(q[0]))) return 1;
    return noTitulo ? 2 : 3;
  };
  const desenhar = () => {
    const bruto = inp.value.trim();
    const soAcoes = bruto.startsWith('>');
    const q = norm(bruto.replace(/^>/, '')).split(/\s+/).filter(Boolean);
    let lista = itens.filter((i) => (!soAcoes || grupoDe(i) === 'Ações') && q.every((p) => norm(i.titulo + ' ' + (i.sub || '') + ' ' + (i.chave || '')).includes(p)));
    if (q.length) lista = lista.map((i, k) => [nota(i, q), k, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
    if (!q.length && !soAcoes) lista = [...itens.filter((i) => i.favorito).map((i) => ({ ...i, grupo: 'Favoritos' })), ...itens.filter((i) => i.recente).map((i) => ({ ...i, grupo: 'Recentes' })), ...itens.filter((i) => grupoDe(i) === 'Ações').slice(0, 8)];
    if (q.length && !soAcoes) for (const g of livres) { try { const x = g.livre(bruto); if (x) lista.unshift(x); } catch { /* o item livre falhou: segue sem ele */ } }
    // Até 8 por grupo (40 no total), na ordem dos grupos.
    const porGrupo = new Map();
    for (const i of lista) { const g = grupoDe(i); if (!porGrupo.has(g)) porGrupo.set(g, []); if (porGrupo.get(g).length < 8) porGrupo.get(g).push(i); }
    const grupos = [...porGrupo].sort((x, y) => (ORDEM.indexOf(x[0]) + 1 || 9) - (ORDEM.indexOf(y[0]) + 1 || 9));
    vis = grupos.flatMap(([, l]) => l).slice(0, 40);
    sel = Math.min(sel, Math.max(0, vis.length - 1));
    let k = 0;
    res.innerHTML = vis.length ? grupos.map(([g, l], gi) => `<div class="pl-grupo" role="group" aria-labelledby="${idRes}-g${gi}"><div class="pl-rot" id="${idRes}-g${gi}">${esc(g)}</div>${l.map((i) => { const n = k++; return n >= 40 ? '' : `<a href="${esc(i.href || '#')}" id="${idOp(n)}" data-k="${n}" role="option" tabindex="-1" aria-selected="${n === sel}" class="${n === sel ? 'sel' : ''}"><span class="pl-ic">${ic(i.icone || 'seta')}</span><span class="pl-txt"><b>${esc(i.titulo)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span></a>`; }).join('')}</div>`).join('')
      : `<div class="vazio">Nada encontrado para “${esc(bruto)}”. Tente o código da empresa, o nome da tela ou do cadastro.</div>`;
    if (vis.length) inp.setAttribute('aria-activedescendant', idOp(sel)); else inp.removeAttribute('aria-activedescendant');
    res.querySelector('a.sel')?.scrollIntoView?.({ block: 'nearest' });
    // O leitor de tela ouve quantos resultados há (com um respiro, para não falar a cada tecla).
    clearTimeout(tVivo);
    tVivo = setTimeout(() => { vivo.textContent = !bruto ? '' : vis.length ? `${vis.length} ${vis.length === 1 ? 'resultado' : 'resultados'}. Primeiro: ${vis[0].titulo}${vis[0].sub ? `, ${vis[0].sub}` : ''}.` : 'Nada encontrado.'; }, 350);
  };
  const anterior = document.activeElement;
  const fechar = () => { clearTimeout(tVivo); f.remove(); document.removeEventListener('keydown', tecla, true); try { if (anterior?.isConnected) anterior.focus({ preventScroll: true }); } catch { /* ok */ } };
  const ir = (i) => { fechar(); if (i?.acao) i.acao(); else if (i?.href) location.hash = i.href.replace(/^#/, ''); };
  const tecla = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, vis.length - 1); desenhar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); desenhar(); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); sel = 0; desenhar(); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); sel = Math.max(0, vis.length - 1); desenhar(); }
    else if (e.key === 'Enter') { e.preventDefault(); ir(vis[sel]); }
    // O foco fica preso no diálogo: Tab e Shift+Tab voltam para a caixa (as opções se escolhem pelas setas).
    else if (e.key === 'Tab') { e.preventDefault(); inp.focus(); }
  };
  inp.oninput = () => { sel = 0; desenhar(); };
  res.onclick = (e) => { const a = e.target.closest('a[data-k]'); if (a) { e.preventDefault(); ir(vis[Number(a.dataset.k)]); } };
  f.addEventListener('mousedown', (e) => { if (e.target === f) fechar(); });
  document.addEventListener('keydown', tecla, true);
  document.body.append(f);
  desenhar(); inp.focus();
}

// ── Utilidades de arquivo ──
export function baixar(nome, conteudo, tipo = 'text/plain;charset=utf-8') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export const lerArquivoTexto = (file, codificacao = 'utf-8') => new Promise((ok, falha) => {
  const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => falha(r.error); r.readAsText(file, codificacao);
});
/** Lê texto tentando UTF-8; se aparecer o caractere de substituição, relê como Windows-1252 (OFX e CSV de bancos e do Domínio). */
export async function lerTextoAuto(file) {
  const t = await lerArquivoTexto(file, 'utf-8');
  return t.includes('�') ? lerArquivoTexto(file, 'windows-1252') : t;
}
export function csv(linhas, sep = ';') {
  const q = (v) => { const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? ''); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + linhas.map((l) => l.map(q).join(sep)).join('\r\n');
}

/** Tema claro/escuro lembrado neste navegador. */
export function iniciarTema() {
  try { const t = localStorage.getItem('ctb-tema'); if (t) document.documentElement.dataset.tema = t; } catch { /* sem armazenamento */ }
}
export function alternarTema() {
  const atual = document.documentElement.dataset.tema || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro');
  const novo = atual === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = novo;
  try { localStorage.setItem('ctb-tema', novo); } catch { /* sem armazenamento */ }
}
