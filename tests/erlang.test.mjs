import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probEspera, esperaMediaMin, asesoresNecesarios, nivelServicio, costoDia, filaPorFranja, llegadasAdmisibles } from '../src/lib/erlang.js';

test('Erlang C coincide con el valor conocido de M/M/2 con carga 1', () => {
  // C(2, 1) = 1/3 y Wq = C / (c·mu - lambda) = 1/3 h = 20 min
  assert.ok(Math.abs(probEspera(2, 1) - 1 / 3) < 1e-12);
  assert.ok(Math.abs(esperaMediaMin(1, 1, 2) - 20) < 1e-9);
});

test('M/M/1 coincide con la fórmula cerrada rho / (mu - lambda)', () => {
  const lambda = 30;
  const mu = 40;
  const esperado = (lambda / mu / (mu - lambda)) * 60;
  assert.ok(Math.abs(esperaMediaMin(lambda, mu, 1) - esperado) < 1e-9);
});

test('una oficina saturada tiene espera infinita y probabilidad de espera 1', () => {
  assert.equal(esperaMediaMin(50, 10, 4), Infinity);
  assert.equal(probEspera(4, 5), 1);
  assert.equal(nivelServicio(50, 10, 4, 10), 0);
});

test('más asesores nunca empeoran la espera', () => {
  let anterior = Infinity;
  for (let c = 3; c < 12; c++) {
    const w = esperaMediaMin(25, 9, c);
    assert.ok(w <= anterior);
    anterior = w;
  }
});

test('asesoresNecesarios devuelve el mínimo que cumple la meta', () => {
  const c = asesoresNecesarios(40, 6, 15);
  assert.ok(esperaMediaMin(40, 6, c) <= 15);
  assert.ok(esperaMediaMin(40, 6, c - 1) > 15);
  assert.equal(asesoresNecesarios(0, 6, 15), 0);
});

test('llegadasAdmisibles es la demanda máxima que cumple la meta', () => {
  const l = llegadasAdmisibles(6, 5, 10);
  assert.ok(esperaMediaMin(l, 6, 5) <= 10 + 1e-6);
  assert.ok(esperaMediaMin(l + 0.5, 6, 5) > 10);
});

test('la fila se arrastra entre franjas cuando la oficina no da abasto', () => {
  const fila = filaPorFranja([30, 30, 0], 10, [2, 2, 2]);
  assert.deepEqual(fila, [0, 10, 20]);
});

test('costoDia: cero sin clientes, mayor con menos gente y ve el arrastre', () => {
  assert.equal(costoDia([0, 0, 0], 8, [1, 1, 1]), 0);
  const lambda = [30, 30, 10, 10];
  assert.ok(costoDia(lambda, 8, [3, 3, 3, 3]) > costoDia(lambda, 8, [4, 4, 3, 3]));
  // Igual demanda en la hora 3, pero en el primer caso hereda fila: debe costar más.
  const conFila = costoDia([40, 5], 10, [2, 2]);
  const sinFila = costoDia([15, 5], 10, [2, 2]);
  assert.ok(conFila > sinFila);
});
