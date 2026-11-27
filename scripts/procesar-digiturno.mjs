/**
 * Convierte uno o varios reportes del Digiturno (Excel) en los datos
 * agregados que trae Squirrow por defecto.
 *
 * Uso:  npm run datos -- data/abril.xlsx data/mayo.xlsx
 *
 * Es la misma lógica que corre en la aplicación al subir un Excel; este
 * script sirve para dejar fijo el conjunto de ejemplo. Después corra
 * `npm run validar`.
 *
 * Privacidad: la salida no contiene nombres, documentos ni teléfonos.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { procesarReportes } from '../src/lib/digiturno.js';

const SALIDA = 'src/datos/ejemplo.json';
const entradas = process.argv.slice(2);
if (!entradas.length) {
  console.error('Indique uno o más archivos .xlsx, por ejemplo: npm run datos -- data/Historicos_Turnos_MAY2026.xlsx');
  process.exit(1);
}

const t0 = Date.now();
const { datos, resumen, descartados, repetidos, tramitesExtra } = procesarReportes(
  entradas.map((ruta) => ({ nombre: basename(ruta), datos: readFileSync(ruta) })),
);
datos.meta.fuente = 'Reporte histórico del Digiturno, Surtigas S.A. E.S.P.';
writeFileSync(SALIDA, JSON.stringify(datos));

for (const r of resumen) console.log(`${r.nombre}: ${r.filas} filas, ${r.visitas} visitas, ${r.desde} a ${r.hasta} (hoja "${r.hoja}")`);
console.log(`Listo en ${((Date.now() - t0) / 1000).toFixed(1)} s: ${datos.meta.turnos} visitas (${tramitesExtra} trámites adicionales dentro de una misma visita), ${datos.oficinas.length} oficinas, ${datos.dias.length} días -> ${SALIDA}`);
if (descartados) console.log(`Registros sin fecha legible: ${descartados}`);
if (repetidos) console.log(`Turnos repetidos quitados: ${repetidos}`);
