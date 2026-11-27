import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAzar, generarLlegadas, muestreadorAtencion, simularOficina, simularReplicas } from '../src/lib/simulacion.js';
import { esperaMediaMin } from '../src/lib/erlang.js';

// Cuantiles de una exponencial de media 1,5 minutos.
const cuantilesExp = Array.from({ length: 41 }, (_, i) => {
  const q = Math.min(i / 40, 0.999);
  return -1.5 * Math.log(1 - q);
});

test('el generador con semilla es repetible', () => {
  const a = crearAzar(42);
  const b = crearAzar(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test('el muestreador respeta los cuantiles', () => {
  const m = muestreadorAtencion([1, 2, 3]);
  assert.equal(m(0), 1);
  assert.equal(m(0.5), 2);
  assert.equal(m(0.75), 2.5);
});

test('con capacidad de sobra nadie espera', () => {
  const r = simularOficina({ llegadas: [0, 5, 10, 15], capacidad: [10], cuantiles: [1, 1, 1], pacienciaMedia: 100 });
  assert.equal(r.atendidos, 4);
  assert.equal(r.esperaMedia, 0);
});

test('sin asesores todos los clientes abandonan', () => {
  const r = simularOficina({ llegadas: [1, 2, 3], capacidad: [0, 0], cuantiles: [5, 5, 5], pacienciaMedia: 30 });
  assert.equal(r.abandonos, 3);
  assert.equal(r.atendidos, 0);
});

test('quienes están de turno al cierre terminan de atender la fila', () => {
  // 3 clientes a las 7:59 y un solo asesor que solo trabaja la primera franja.
  const r = simularOficina({ llegadas: [59, 59, 59], capacidad: [1, 0], cuantiles: [10, 10, 10], pacienciaMedia: 1e6 });
  assert.equal(r.atendidos, 3);
});

test('los asesores virtuales solo atienden trámites virtualizables', () => {
  const base = { llegadas: [0, 0, 0, 0], capacidad: [0], virtuales: [4], cuantiles: [1, 1, 1], pacienciaMedia: 1e6 };
  assert.equal(simularOficina({ ...base, fraccionVirtual: 0 }).atendidos, 0);
  assert.equal(simularOficina({ ...base, fraccionVirtual: 1 }).atendidos, 4);
});

test('una M/G/1 simulada se acerca a la fórmula de Pollaczek–Khinchine', () => {
  // Momentos exactos del tiempo de atención que produce el muestreador.
  const m = muestreadorAtencion(cuantilesExp);
  const pasos = 20000;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < pasos; i++) {
    const x = m((i + 0.5) / pasos) / 60; // en horas
    s1 += x / pasos;
    s2 += (x * x) / pasos;
  }
  const lambda = 30;
  const rho = lambda * s1;
  const teoria = ((lambda * s2) / (2 * (1 - rho))) * 60; // minutos
  const franjas = 300;
  const llegadas = generarLlegadas(Array(franjas).fill(lambda), crearAzar(7));
  const r = simularReplicas({ llegadas, capacidad: Array(franjas).fill(1), cuantiles: cuantilesExp, pacienciaMedia: 1e9 }, 6);
  assert.ok(Math.abs(r.esperaMedia - teoria) / teoria < 0.1, `simulada ${r.esperaMedia.toFixed(2)} vs teoría ${teoria.toFixed(2)}`);
});

test('con servicio casi exponencial, Erlang C y P-K coinciden en M/M/1', () => {
  // Control de la fórmula: con servicio exponencial de media 1,5 min, P-K = Erlang.
  const lambda = 30;
  const mu = 40;
  const pk = ((lambda * (2 / mu ** 2)) / (2 * (1 - lambda / mu))) * 60;
  assert.ok(Math.abs(esperaMediaMin(lambda, mu, 1) - pk) < 1e-9);
});
