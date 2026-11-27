/**
 * Valida los modelos con los datos de ejemplo y guarda el resultado que
 * muestra la aplicación. Es la misma validación que corre en la aplicación
 * cuando se sube un Excel.
 *
 * Uso:  npm run validar
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { validarDatos } from '../src/lib/validacion.js';

const ENTRADA = 'src/datos/ejemplo.json';
const SALIDA = 'src/datos/ejemplo-validacion.json';

const datos = JSON.parse(readFileSync(ENTRADA, 'utf8'));
let ultimo = '';
const v = await validarDatos(datos, {
  alAvanzar: (paso) => { if (paso !== ultimo) { console.log(`· ${paso}`); ultimo = paso; } },
});
writeFileSync(SALIDA, JSON.stringify(v, null, 1));

const s = v.resultados.semana;
const red = (k) => `${((1 - s[k].horasCliente / s.hoy.horasCliente) * 100).toFixed(1)} %`;
console.log(`
Pronóstico, error diario: ${(v.pronostico.modelo.errorDia * 100).toFixed(1)} % (referencia ${(v.pronostico.ingenuo.errorDia * 100).toFixed(1)} %)
Simulador en los días de prueba: correlación ${v.simulador.prueba.correlacion.toFixed(2)}, error ${v.simulador.prueba.errorAbsolutoMedio.toFixed(1)} min
Horas de espera en los días de prueba: hoy ${s.hoy.horasCliente} | malla ${red('malla')} | +apoyo ${red('pool')} | +citas ${red('agenda')}
Guardado en ${SALIDA}`);
