import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { leerXlsx, indiceColumna } from '../src/lib/xlsx.js';
import { leerFechaHora, normalizarFilas, agruparVisitas, quitarRepetidos, agregarTurnos, combinarDatos, procesarReportes, COLUMNAS_REQUERIDAS } from '../src/lib/digiturno.js';
import { festivosColombia, siguienteDiaHabil, vieneDeFestivo } from '../src/lib/calendario.js';
import { evaluarDiaFuturo } from '../src/lib/escenario.js';

const suma = (xs) => xs.reduce((s, x) => s + x, 0);
const EXCEL = new URL('../data/Historicos_Turnos_MAY2026.xlsx', import.meta.url);

/** Arma un .xlsx mínimo en memoria: textos compartidos, texto en línea y números. */
function xlsxDePrueba(filas, { hojaVaciaPrimero = false } = {}) {
  const compartidos = [];
  const idx = (t) => { let i = compartidos.indexOf(t); if (i < 0) { compartidos.push(t); i = compartidos.length - 1; } return i; };
  const letra = (c) => { let s = ''; c++; while (c > 0) { const r = (c - 1) % 26; s = String.fromCharCode(65 + r) + s; c = Math.floor((c - 1) / 26); } return s; };
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const filasXml = filas.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => {
    if (v == null) return '';
    const ref = `${letra(c)}${r + 1}`;
    if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
    if (String(v).startsWith('inline:')) return `<c r="${ref}" t="inlineStr"><is><t>${esc(v.slice(7))}</t></is></c>`;
    return `<c r="${ref}" t="s"><v>${idx(v)}</v></c>`;
  }).join('')}</row>`).join('');
  const hoja = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${filasXml}</sheetData></worksheet>`;
  const vacia = '<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Notas</t></is></c></row></sheetData></worksheet>';
  const sst = `<?xml version="1.0"?><sst>${compartidos.map((t) => `<si><t>${esc(t)}</t></si>`).join('')}</sst>`;
  const hojas = hojaVaciaPrimero ? [['Notas', 'sheet1.xml', vacia], ['Turnos', 'sheet2.xml', hoja]] : [['Turnos', 'sheet1.xml', hoja]];
  const libro = `<workbook><sheets>${hojas.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  const rels = `<Relationships>${hojas.map(([, f], i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/${f}"/>`).join('')}</Relationships>`;
  const archivos = { 'xl/workbook.xml': strToU8(libro), 'xl/_rels/workbook.xml.rels': strToU8(rels), 'xl/sharedStrings.xml': strToU8(sst) };
  for (const [, f, x] of hojas) archivos[`xl/worksheets/${f}`] = strToU8(x);
  return zipSync(archivos);
}

const CAB = ['IdOficina', 'IdTurno', 'Secuencia', ...COLUMNAS_REQUERIDAS, 'NombreCola'];
const fila = (o) => CAB.map((c) => o[c] ?? null);

test('indiceColumna convierte letras de Excel', () => {
  assert.equal(indiceColumna('A'), 0);
  assert.equal(indiceColumna('Z'), 25);
  assert.equal(indiceColumna('AA'), 26);
  assert.equal(indiceColumna('DL'), 115);
});

test('el lector encuentra la hoja con los títulos y lee textos compartidos, en línea y números', () => {
  const xlsx = xlsxDePrueba([
    CAB,
    fila({ IdOficina: 8, IdTurno: 1, Secuencia: 1, NombreOficina: 'Oficina Surtigas - Sede Cartagena', Estado: 'FIN', TiempoInicioEspera: '4/05/2026 8:09:38 a. m.', TiempoEspera: 2797, TiempoInicioAtencion: 'inline:4/05/2026 8:56:17 a. m.', TiempoAtencion: 27, NombreOperador: 'asesora uno', NombreCola: 'Cola & <otra>' }),
  ], { hojaVaciaPrimero: true });
  const r = leerXlsx(xlsx, { requeridas: COLUMNAS_REQUERIDAS, opcionales: ['NombreCola'] });
  assert.equal(r.hoja, 'Turnos');
  assert.equal(r.filas.length, 1);
  assert.equal(r.filas[0].TiempoEspera, 2797);
  assert.equal(r.filas[0].TiempoInicioAtencion, '4/05/2026 8:56:17 a. m.');
  assert.equal(r.filas[0].NombreCola, 'Cola & <otra>');
});

test('el lector reporta las columnas que faltan', () => {
  const xlsx = xlsxDePrueba([['NombreOficina', 'Estado', 'Otra'], ['A', 'FIN', 1]]);
  const r = leerXlsx(xlsx, { requeridas: COLUMNAS_REQUERIDAS });
  assert.ok(r.faltantes.includes('TiempoEspera'));
  assert.equal(r.filas.length, 0);
});

test('un archivo que no es .xlsx da un error claro', () => {
  assert.throws(() => leerXlsx(strToU8('a,b,c'), { requeridas: ['a'] }), /no es un Excel/);
});

test('leerFechaHora acepta los formatos del reporte', () => {
  assert.deepEqual(leerFechaHora('4/05/2026 8:09:38 a. m.'), { fecha: '2026-05-04', minutos: 489 + 38 / 60 });
  assert.equal(leerFechaHora('29/05/2026 3:08:19 p. m.').minutos, 15 * 60 + 8 + 19 / 60);
  assert.equal(leerFechaHora('12/05/2026 12:30:00 p. m.').minutos, 750);
  assert.equal(leerFechaHora('12/05/2026 12:30:00 a. m.').minutos, 30);
  assert.equal(leerFechaHora('2026-05-04 08:09:38').fecha, '2026-05-04');
  assert.equal(leerFechaHora(46146.5).fecha, '2026-05-04');
  assert.equal(leerFechaHora(46146.5).minutos, 720);
  assert.equal(leerFechaHora('sin fecha'), null);
});

test('las filas de un mismo turno son una sola visita con la atención sumada', () => {
  const base = { IdOficina: 9, IdTurno: 50, NombreOficina: 'Sede Montería', Estado: 'FIN', TiempoAtencion: 300, NombreOperador: 'x' };
  const { turnos } = normalizarFilas([
    { ...base, Secuencia: 2, TiempoInicioEspera: '4/05/2026 8:11:58 a. m.', TiempoEspera: 0, TiempoInicioAtencion: '4/05/2026 8:11:58 a. m.' },
    { ...base, Secuencia: 1, TiempoInicioEspera: '4/05/2026 7:36:37 a. m.', TiempoEspera: 1787, TiempoInicioAtencion: '4/05/2026 8:06:24 a. m.' },
  ]);
  const { visitas, tramitesExtra } = agruparVisitas(turnos);
  assert.equal(visitas.length, 1);
  assert.equal(tramitesExtra, 1);
  assert.equal(Math.round(visitas[0].llegadaMin), 7 * 60 + 37);
  assert.equal(Math.round(visitas[0].esperaMin), 30);
  assert.equal(visitas[0].atencionMin, 10);
  assert.equal(visitas[0].oficina, 'Montería');
});

test('subir el mismo archivo dos veces no duplica turnos', () => {
  const t = { IdOficina: 1, IdTurno: 7, Secuencia: 1, NombreOficina: 'Sede Lorica', Estado: 'FIN', TiempoInicioEspera: '4/05/2026 8:00:00 a. m.', TiempoEspera: 60 };
  const { turnos } = normalizarFilas([t, t]);
  assert.equal(quitarRepetidos(turnos).turnos.length, 1);
});

test('festivos de Colombia 2026 y días hábiles', () => {
  const f = festivosColombia(2026);
  for (const d of ['2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16']) {
    assert.ok(f.has(d), `${d} debería ser festivo`);
  }
  assert.equal(f.size, 18);
  assert.equal(siguienteDiaHabil('2026-05-29'), '2026-06-01');
  assert.equal(siguienteDiaHabil('2026-06-05'), '2026-06-09');
  assert.equal(vieneDeFestivo('2026-05-19'), 'Ascensión del Señor');
});

test('con el Excel real: 22.609 filas son 20.273 visitas y combinar dos mitades da lo mismo que el total', { skip: !existsSync(EXCEL) }, () => {
  const { datos, tramitesExtra } = procesarReportes([{ nombre: 'mayo.xlsx', datos: readFileSync(EXCEL) }]);
  assert.equal(datos.meta.filas, 22609);
  assert.equal(datos.meta.turnos, 20273);
  assert.equal(tramitesExtra, 2336);
  assert.equal(datos.oficinas.length, 14);
  const s = JSON.stringify(datos);
  assert.ok(!/ronal|NumeroCelular|Identificacion/i.test(s), 'sin datos personales');

  // Dividir por fecha, agregar cada mitad y volver a combinar.
  const corte = '2026-05-15';
  const leido = leerXlsx(readFileSync(EXCEL), { requeridas: COLUMNAS_REQUERIDAS, opcionales: ['IdTurno', 'IdOficina', 'Secuencia', 'NombreCola', 'NombreElementoNodoNivel4', 'OrigenTurno'] });
  const { visitas } = agruparVisitas(quitarRepetidos(normalizarFilas(leido.filas).turnos).turnos);
  const a = agregarTurnos(visitas.filter((v) => v.fecha <= corte));
  const b = agregarTurnos(visitas.filter((v) => v.fecha > corte));
  const c = combinarDatos(a, b);
  assert.equal(c.dias.length, datos.dias.length);
  for (const o of datos.oficinas) {
    const oc = c.oficinas.find((x) => x.id === o.id);
    assert.deepEqual(oc.dias.map((d) => d.llegadas), o.dias.map((d) => d.llegadas));
    assert.equal(oc.atencion.n, o.atencion.n);
  }
  assert.equal(c.paciencia.abandonos, datos.paciencia.abandonos);
});

test('plan de un día futuro: no usa más horas que la operación habitual', () => {
  const datos = JSON.parse(readFileSync(new URL('../src/datos/ejemplo.json', import.meta.url), 'utf8'));
  const val = JSON.parse(readFileSync(new URL('../src/datos/ejemplo-validacion.json', import.meta.url), 'utf8'));
  const fecha = siguienteDiaHabil(datos.dias[datos.dias.length - 1].fecha);
  const ev = evaluarDiaFuturo(datos, fecha, val.simulador.factores, { replicas: 3 });
  assert.ok(ev.futuro);
  assert.ok(ev.demandaPrevista > 0);
  for (const o of ev.oficinas) assert.ok(suma(o.plan.malla.mostrador) <= Math.round(o.insumos.horas) + 0.5);
  assert.ok(ev.totales.agenda.horasCliente < ev.totales.hoy.horasCliente);
});
