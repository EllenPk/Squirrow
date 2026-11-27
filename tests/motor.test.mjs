import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { construirMalla, asignarPool, asignarAgenda } from '../src/lib/asignacion.js';
import { pronosticarDia, evaluarPronosticos, horarioDia } from '../src/lib/pronostico.js';
import { evaluarDia, moverLlegadas } from '../src/lib/escenario.js';

const suma = (xs) => xs.reduce((s, x) => s + x, 0);
const RUTA = new URL('../src/datos/ejemplo.json', import.meta.url);
const VALID = new URL('../src/datos/ejemplo-validacion.json', import.meta.url);
const datos = existsSync(RUTA) ? JSON.parse(readFileSync(RUTA, 'utf8')) : null;

test('la malla usa exactamente las horas disponibles y nunca más gente de la que hay', () => {
  const lambda = [30, 40, 40, 30, 15, 8, 12, 20, 15, 3];
  const m = construirMalla({ lambda, mu: 6, personas: 6, horas: 52 });
  assert.equal(suma(m.mostrador), 52);
  assert.ok(m.mostrador.every((c) => c >= 0 && c <= 6));
  // Las salidas del mostrador deben caer donde hay menos demanda, no en el pico.
  const pico = m.fuera[1] + m.fuera[2];
  const valle = m.fuera[5] + m.fuera[6];
  assert.ok(valle >= pico);
});

test('la malla respeta el horario del día', () => {
  const lambda = [20, 20, 20, 20, 10, 5, 2, 0, 0, 0];
  const m = construirMalla({ lambda, mu: 6, personas: 3, horas: 18, ventana: { ini: 0, fin: 6 } });
  assert.deepEqual(m.mostrador.slice(7), [0, 0, 0]);
});

test('el pool virtual no crea ni pierde asesores', () => {
  const oficinas = [
    { lambda: [40, 40, 10], mu: 5, mostrador: [6, 6, 6] },
    { lambda: [5, 5, 5], mu: 6, mostrador: [4, 4, 4] },
  ];
  const p = asignarPool(oficinas, 0.5);
  for (let h = 0; h < 3; h++) assert.equal(p.sale[0][h] + p.sale[1][h], p.entra[0][h] + p.entra[1][h]);
  assert.ok(p.movimientos.length > 0);
  assert.ok(p.movimientos.every((m) => m.de === 1 && m.a === 0));
});

test('el agendamiento conserva la demanda y respeta el tope de clientes dispuestos', () => {
  const lambda = [40, 45, 40, 30, 10, 6, 8, 10, 8, 2];
  const a = asignarAgenda({ lambda, mu: 6, capacidad: [6, 6, 6, 6, 5, 5, 5, 6, 6, 3], fraccionAgendable: 0.15 });
  assert.ok(Math.abs(suma(a.sale) - suma(a.entra)) < 1e-9);
  a.sale.forEach((s, h) => assert.ok(s <= 0.15 * lambda[h] + 1e-9));
  assert.ok(a.total > 0);
});

test('mover llegadas no pierde clientes', () => {
  const llegadas = [5, 10, 20, 30, 40, 50, 65, 70, 80, 130, 250];
  const agenda = { sale: [3, 1, 0, 0, 0], entra: [0, 0, 0, 2, 2] };
  const r = moverLlegadas(llegadas, agenda, 0.5);
  assert.equal(r.llegadas.length, llegadas.length);
  assert.ok(r.movidas <= 4);
});

test('con datos reales: el pronóstico respeta la jornada corta de los viernes', { skip: !datos }, () => {
  const viernes = datos.dias.findIndex((d, i) => i >= 10 && d.dow === 5);
  const h = horarioDia(datos, viernes);
  assert.ok(h.fin <= 7, 'los viernes se atiende hasta la 1 p. m.');
  const { lambda } = pronosticarDia(datos, viernes);
  const tarde = suma(lambda.map((o) => suma(o.slice(8))));
  assert.ok(tarde < 2);
});

test('con datos reales: el pronóstico le gana a la referencia ingenua', { skip: !datos }, () => {
  const e = evaluarPronosticos(datos, 10);
  assert.ok(e.modelo.errorDia < e.ingenuo.errorDia);
  assert.ok(e.modelo.errorOficinaHora < e.ingenuo.errorOficinaHora);
});

test('con datos reales: el plan reduce la espera en la semana de prueba', { skip: !datos || !existsSync(VALID) }, () => {
  const { simulador } = JSON.parse(readFileSync(VALID, 'utf8'));
  let hoy = 0;
  let squirrow = 0;
  for (let i = 14; i < datos.dias.length; i++) {
    const r = evaluarDia(datos, i, simulador.factores, { replicas: 4 });
    hoy += r.totales.hoy.horasCliente;
    squirrow += r.totales.agenda.horasCliente;
    // Regla de comparación justa: nunca más horas de mostrador que las reales.
    for (const o of r.oficinas) assert.ok(suma(o.plan.malla.mostrador) <= Math.round(o.insumos.horas) + 0.5);
  }
  assert.ok(squirrow < hoy);
});
