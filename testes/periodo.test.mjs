// © 2026 GK Soluções Empresariais LTDA (CNPJ 60.180.675/0001-91) · Todos os direitos reservados. Veja LICENSE e AUTORIA.md.
// Período dos relatórios (app/periodo.js): Mês (como antes), Dia e Período livre; período anterior do mesmo tamanho;
// telas que não usam o período continuam no mês do cabeçalho.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fonte = fs.readFileSync(path.join(RAIZ, 'app', 'periodo.js'), 'utf8');

function carregar(pagina = 'dashboard', mes = '2026-12') {
  const ctx = { window: {}, document: { addEventListener() {} }, sessionStorage: { getItem: () => null, setItem() {} }, console };
  vm.createContext(ctx);
  vm.runInContext(`var page=${JSON.stringify(pagina)},month=${JSON.stringify(mes)},renders=0;function render(){renders++}`, ctx);
  vm.runInContext(fonte, ctx);
  return { P: ctx.window.Periodo, ctx };
}

test('modo Mês: mesma regra de antes (data começa com o mês do cabeçalho)', () => {
  const { P } = carregar();
  assert.equal(P.ativo(), false);
  assert.equal(P.ok('2026-12-01'), true);
  assert.equal(P.ok('2026-12-31T23:00:00'), true);
  assert.equal(P.ok('2026-11-30'), false);
  assert.deepEqual({ ...P.intervalo() }, { de: '2026-12-01', ate: '2026-12-31' });
});

test('modo Período: intervalo inclusivo, anterior do mesmo tamanho e mês do cabeçalho acompanhando', () => {
  const { P, ctx } = carregar();
  P.definir('periodo', '2026-11-01', '2026-12-07');
  assert.equal(P.ativo(), true);
  assert.equal(P.ok('2026-11-01'), true);
  assert.equal(P.ok('2026-12-07'), true);
  assert.equal(P.ok('2026-12-08'), false);
  assert.equal(P.ok('2026-10-31'), false);
  assert.equal(P.dias().length, 37);
  assert.deepEqual({ ...P.anterior() }, { de: '2026-09-25', ate: '2026-10-31' });
  assert.equal(vm.runInContext('month', ctx), '2026-12');
  assert.equal(P.rotulo(), '01/11/2026 a 07/12/2026');
  assert.ok(vm.runInContext('renders', ctx) >= 1);
});

test('datas invertidas são trocadas; modo Dia é um dia só', () => {
  const { P } = carregar();
  P.definir('periodo', '2026-12-10', '2026-12-01');
  assert.deepEqual({ ...P.intervalo() }, { de: '2026-12-01', ate: '2026-12-10' });
  P.definir('dia', '2026-12-05');
  assert.deepEqual({ ...P.intervalo() }, { de: '2026-12-05', ate: '2026-12-05' });
  assert.deepEqual({ ...P.anterior() }, { de: '2026-12-04', ate: '2026-12-04' });
  assert.equal(P.rotulo(), '05/12/2026');
});

test('tela só de mês (ex.: fechamento) ignora o período livre', () => {
  const { P } = carregar('closing', '2026-12');
  P.definir('periodo', '2026-11-01', '2026-11-15');
  assert.equal(P.suporta(), false);
  assert.equal(P.ativo(), false);
  // o cabeçalho foi para o mês do fim do intervalo, e a tela de mês usa o mês inteiro
  assert.equal(P.ok('2026-11-20'), true);
  assert.equal(P.ok('2026-12-01'), false);
});

test('atalhos: semana (segunda a domingo), trimestre e mês passado', () => {
  const { P } = carregar();
  const [de, ate] = P.atalho('semana');
  assert.equal(new Date(de + 'T12:00:00').getDay(), 1);
  assert.equal(new Date(ate + 'T12:00:00').getDay(), 0);
  const [t0, t1] = P.atalho('tri');
  assert.match(t0, /-(01|04|07|10)-01$/);
  assert.match(t1, /-(03-31|06-30|09-30|12-31)$/);
  const [m0, m1] = P.atalho('mes_ant');
  assert.match(m0, /-01$/);
  assert.ok(m1 < P.atalho('mes')[0]);
});
