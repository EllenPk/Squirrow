/**
 * Validación completa de Squirrow sobre un conjunto de datos: la misma en el
 * script `npm run validar` y en la aplicación cuando se sube un Excel.
 *
 * Divide los días cargados en dos: los últimos (hasta 5) son la semana de
 * prueba; los anteriores sirven para calibrar. Nada de la semana de prueba
 * se usa para ajustar los modelos.
 */
import { evaluarPronosticos } from './pronostico.js';
import { calibrarYValidar } from './calibracion.js';
import { evaluarDia, PARAMETROS_INICIALES } from './escenario.js';

export const DIAS_MINIMOS = 11;
const DIAS_CALIBRACION = 15;

const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const pausa = () => new Promise((res) => setTimeout(res, 0));

/** Días hábiles con atención (descarta días cargados sin turnos). */
export function diasConAtencion(datos) {
  return datos.dias.filter((_, i) => datos.oficinas.some((o) => o.dias[i].real.turnos > 0)).length;
}

export function dividirDias(n) {
  const prueba = Math.min(5, n - 10);
  return { corte: n - prueba, prueba };
}

/**
 * @param {object} datos datos agregados
 * @param {object} [opciones]
 * @param {(paso:string, avance:number)=>void} [opciones.alAvanzar]
 * @param {boolean} [opciones.sensibilidad] calcular la tabla de sensibilidad
 * @param {number} [opciones.replicas]
 */
export async function validarDatos(datos, { alAvanzar = () => {}, sensibilidad = true, replicas = 12 } = {}) {
  const n = datos.dias.length;
  if (n < DIAS_MINIMOS) {
    throw new Error(`Squirrow necesita al menos ${DIAS_MINIMOS} días de atención para calibrarse y probarse; el reporte tiene ${n}.`);
  }
  const { corte } = dividirDias(n);

  alAvanzar('Validando el pronóstico', 0.05);
  await pausa();
  const desde = Math.max(5, corte - 4);
  const pron = evaluarPronosticos(datos, desde);

  alAvanzar('Calibrando el simulador con la operación real', 0.15);
  await pausa();
  const cal = calibrarYValidar(datos, corte, { desde: Math.max(0, corte - DIAS_CALIBRACION) });

  const pasos = ['hoy', 'malla', 'pool', 'agenda'];
  const dias = [];
  for (let i = corte; i < n; i++) {
    alAvanzar('Probando el plan en los días de prueba', 0.35 + (0.35 * (i - corte)) / (n - corte));
    await pausa();
    const ev = evaluarDia(datos, i, cal.factores, { replicas });
    dias.push({
      fecha: datos.dias[i].fecha,
      agendadas: ev.movidasAgenda,
      movimientosPool: ev.plan.movimientos.length,
      totales: Object.fromEntries(pasos.map((k) => [k, Object.fromEntries(Object.entries(ev.totales[k]).map(([a, b]) => [a, r(b, 1)]))])),
    });
  }
  const semana = Object.fromEntries(
    pasos.map((k) => {
      const t = dias.map((d) => d.totales[k]);
      const atendidos = t.reduce((s, x) => s + x.atendidos, 0);
      return [k, {
        horasCliente: r(t.reduce((s, x) => s + x.horasCliente, 0), 0),
        abandonos: r(t.reduce((s, x) => s + x.abandonos, 0), 0),
        turnos: t.reduce((s, x) => s + x.turnos, 0),
        esperaMedia: atendidos ? r(t.reduce((s, x) => s + x.esperaMedia * x.atendidos, 0) / atendidos, 1) : 0,
      }];
    }),
  );

  const tabla = [];
  if (sensibilidad) {
    const valores = [[0, 0.25, 0.5, 0.75], [0, 0.05, 0.15, 0.25]];
    let k = 0;
    for (const fraccionVirtual of valores[0]) {
      for (const fraccionAgendable of valores[1]) {
        alAvanzar('Midiendo la sensibilidad a los supuestos', 0.7 + (0.3 * k++) / 16);
        await pausa();
        let hoy = 0;
        let con = 0;
        for (let i = corte; i < n; i++) {
          const ev = evaluarDia(datos, i, cal.factores, { fraccionVirtual, fraccionAgendable, replicas: Math.max(3, Math.round(replicas / 3)) });
          hoy += ev.totales.hoy.horasCliente;
          con += ev.totales.agenda.horasCliente;
        }
        tabla.push({ fraccionVirtual, fraccionAgendable, reduccion: r(hoy ? 1 - con / hoy : 0) });
      }
    }
  }
  alAvanzar('Listo', 1);

  return {
    generado: new Date().toISOString().slice(0, 10),
    corte,
    parametros: PARAMETROS_INICIALES,
    pronostico: {
      modelo: Object.fromEntries(Object.entries(pron.modelo).map(([k, v]) => [k, r(v)])),
      ingenuo: Object.fromEntries(Object.entries(pron.ingenuo).map(([k, v]) => [k, r(v)])),
      dias: pron.dias,
    },
    simulador: {
      diasCalibracion: cal.diasCalibracion,
      diasPrueba: cal.diasPrueba,
      factores: cal.factores,
      prueba: Object.fromEntries(Object.entries(cal.prueba).map(([k, v]) => [k, r(v)])),
      pares: cal.pares.map((p) => ({ oficina: p.oficina, fecha: p.fecha, real: p.real, simulada: p.simulada })),
    },
    resultados: { dias, semana },
    sensibilidad: tabla,
  };
}
