/**
 * Calibración y validación del simulador contra la operación real.
 *
 * El número de "asesores activos" por hora sale de contar quién inició al
 * menos una atención en esa hora. No equivale a una hora completa atendiendo:
 * hay pausas, tareas internas y atenciones virtuales. Por eso cada oficina
 * tiene un factor de capacidad efectiva que se ajusta para que el simulador
 * reproduzca la espera real en los días de calibración. Después se comprueba
 * en días que el ajuste no vio.
 */
import { simularReplicas } from './simulacion.js';

const promedio = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

function simularDiaReal(oficina, dia, paciencia, factor, replicas) {
  return simularReplicas(
    {
      llegadas: dia.llegadasMin,
      capacidad: dia.activos,
      cuantiles: oficina.atencion.cuantiles,
      pacienciaMedia: paciencia,
      factorCapacidad: factor,
    },
    replicas,
  );
}

/** Factor que iguala la espera media simulada y la real en los días dados. */
export function calibrarOficina(oficina, indices, paciencia, { replicas = 6, min = 0.3, max = 3 } = {}) {
  const dias = indices.map((i) => oficina.dias[i]).filter((d) => d.real.atendidos > 0);
  if (!dias.length) return 1;
  const real = promedio(dias.map((d) => d.real.esperaMedia));
  const sim = (f) => promedio(dias.map((d) => simularDiaReal(oficina, d, paciencia, f, replicas).esperaMedia));
  let lo = min;
  let hi = max;
  if (sim(lo) >= real) return lo;
  if (sim(hi) <= real) return hi;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (sim(mid) < real) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1000) / 1000;
}

function correlacion(a, b) {
  const ma = promedio(a);
  const mb = promedio(b);
  let n = 0;
  let da = 0;
  let db = 0;
  a.forEach((x, i) => {
    n += (x - ma) * (b[i] - mb);
    da += (x - ma) ** 2;
    db += (b[i] - mb) ** 2;
  });
  return da && db ? n / Math.sqrt(da * db) : 0;
}

/**
 * Calibra con los días [0, corte) y valida con [corte, fin).
 * Devuelve los factores por oficina y las métricas de validación.
 */
export function calibrarYValidar(datos, corte, { replicas = 8, desde = 0 } = {}) {
  const paciencia = datos.paciencia.mediaMin;
  const calib = Array.from({ length: corte - desde }, (_, i) => desde + i);
  const prueba = Array.from({ length: datos.dias.length - corte }, (_, i) => corte + i);

  const factores = {};
  const pares = [];
  const sinCalibrar = [];
  for (const o of datos.oficinas) {
    factores[o.id] = calibrarOficina(o, calib, paciencia);
    for (const i of prueba) {
      const d = o.dias[i];
      if (!d.real.atendidos) continue;
      const s = simularDiaReal(o, d, paciencia, factores[o.id], replicas);
      const s0 = simularDiaReal(o, d, paciencia, 1, replicas);
      pares.push({
        oficina: o.id,
        fecha: datos.dias[i].fecha,
        real: d.real.esperaMedia,
        simulada: Math.round(s.esperaMedia * 10) / 10,
        abandonoReal: d.real.abandonos / d.real.turnos,
        abandonoSim: s.abandonoPct,
        horasReal: d.real.horasCliente,
        horasSim: s.horasCliente,
      });
      sinCalibrar.push(s0.esperaMedia);
    }
  }

  const R = pares.map((p) => p.real);
  const S = pares.map((p) => p.simulada);
  return {
    diasCalibracion: [datos.dias[desde].fecha, datos.dias[corte - 1].fecha],
    diasPrueba: [datos.dias[corte].fecha, datos.dias[datos.dias.length - 1].fecha],
    factores,
    prueba: {
      casos: pares.length,
      correlacion: correlacion(R, S),
      errorAbsolutoMedio: promedio(pares.map((p) => Math.abs(p.real - p.simulada))),
      esperaReal: promedio(R),
      esperaSimulada: promedio(S),
      horasReal: pares.reduce((s, p) => s + p.horasReal, 0),
      horasSimuladas: pares.reduce((s, p) => s + p.horasSim, 0),
      abandonoReal: promedio(pares.map((p) => p.abandonoReal)),
      abandonoSimulado: promedio(pares.map((p) => p.abandonoSim)),
      correlacionSinCalibrar: correlacion(R, sinCalibrar),
      errorSinCalibrar: promedio(R.map((r, i) => Math.abs(r - sinCalibrar[i]))),
    },
    pares,
  };
}
