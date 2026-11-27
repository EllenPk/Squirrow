/**
 * Simulación de eventos discretos de una oficina durante un día.
 *
 * - Fila única, atención por orden de llegada.
 * - La cantidad de asesores cambia por franja horaria (almuerzos, turnos).
 *   Quien está atendiendo al cerrar su franja termina con ese cliente.
 * - Asesores virtuales: apoyan desde otra oficina y solo pueden atender
 *   trámites que no exigen al cliente presente (fracción configurable).
 * - Abandono: cada cliente tiene una paciencia aleatoria (exponencial,
 *   estimada con el histórico). Si su espera la supera, se va.
 * - Tiempos de atención: se toman de la distribución real de la oficina.
 *
 * Los tiempos se miden en minutos desde la apertura (7:00).
 */

/** Generador pseudoaleatorio con semilla (mulberry32), para resultados repetibles. */
export function crearAzar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convierte los cuantiles de tiempo de atención en un muestreador. */
export function muestreadorAtencion(cuantiles) {
  const n = cuantiles.length - 1;
  return (u) => {
    const pos = u * n;
    const i = Math.floor(pos);
    if (i >= n) return cuantiles[n];
    return cuantiles[i] + (cuantiles[i + 1] - cuantiles[i]) * (pos - i);
  };
}

/** Llegadas de un proceso de Poisson con tasa distinta en cada franja. */
export function generarLlegadas(lambdaPorHora, azar) {
  const llegadas = [];
  lambdaPorHora.forEach((lam, h) => {
    if (lam <= 0) return;
    let t = h * 60;
    for (;;) {
      t += (-Math.log(1 - azar()) / lam) * 60;
      if (t >= (h + 1) * 60) break;
      llegadas.push(t);
    }
  });
  return llegadas;
}

/**
 * Primer instante >= t en que el asesor k está de turno según `cap`.
 * Después de la última franja con gente, quienes estaban de turno siguen
 * atendiendo hasta vaciar la fila.
 */
function proximaDisponibilidad(k, t, cap) {
  let ultima = cap.length - 1;
  while (ultima > 0 && cap[ultima] <= 0) ultima--;
  let h = Math.min(Math.max(Math.floor(t / 60), 0), ultima);
  if (k < cap[h]) return t;
  for (h = h + 1; h <= ultima; h++) if (k < cap[h]) return h * 60;
  return Infinity;
}

/**
 * Simula un día de una oficina.
 * @param {object} p
 * @param {number[]} p.llegadas        minutos desde las 7:00, ordenados
 * @param {number[]} p.capacidad       asesores locales en cada franja
 * @param {number[]} [p.virtuales]     asesores virtuales que apoyan en cada franja
 * @param {number}   [p.fraccionVirtual] fracción de trámites atendibles virtualmente
 * @param {number[]} p.cuantiles       cuantiles del tiempo de atención (min)
 * @param {number}   p.pacienciaMedia  minutos
 * @param {number}   [p.factorCapacidad] calibración de la oficina: >1 si rinde menos
 *                   que lo que sugiere el número de asesores activos, <1 si rinde más
 * @param {number}   [p.semilla]
 */
export function simularOficina(p) {
  const {
    llegadas,
    capacidad,
    virtuales = capacidad.map(() => 0),
    fraccionVirtual = 0,
    cuantiles,
    pacienciaMedia,
    factorCapacidad = 1,
    semilla = 1,
  } = p;
  const azar = crearAzar(semilla);
  const base = muestreadorAtencion(cuantiles);
  const atencion = (u) => base(u) * factorCapacidad;
  const nLocal = Math.max(0, ...capacidad);
  const nVirtual = Math.max(0, ...virtuales);
  const libreLocal = new Array(nLocal).fill(-Infinity);
  const libreVirtual = new Array(nVirtual).fill(-Infinity);
  const franjas = capacidad.length;

  const esperas = [];
  const esperaHora = Array.from({ length: franjas }, () => [0, 0]);
  let abandonos = 0;
  let minutosCliente = 0;
  let atendidosVirtual = 0;

  for (const t0 of llegadas) {
    const esVirtualizable = azar() < fraccionVirtual;
    const paciencia = -pacienciaMedia * Math.log(1 - azar());
    const duracion = atencion(azar());

    let mejor = Infinity;
    let elegido = null;
    for (let k = 0; k < nLocal; k++) {
      const s = proximaDisponibilidad(k, Math.max(t0, libreLocal[k]), capacidad);
      if (s < mejor) { mejor = s; elegido = ['L', k]; }
    }
    if (esVirtualizable) {
      for (let k = 0; k < nVirtual; k++) {
        const s = proximaDisponibilidad(k, Math.max(t0, libreVirtual[k]), virtuales);
        if (s < mejor) { mejor = s; elegido = ['V', k]; }
      }
    }

    const espera = mejor - t0;
    if (!elegido || espera > paciencia) {
      abandonos++;
      minutosCliente += Math.min(paciencia, 600);
      continue;
    }
    if (elegido[0] === 'L') libreLocal[elegido[1]] = mejor + duracion;
    else { libreVirtual[elegido[1]] = mejor + duracion; atendidosVirtual++; }

    esperas.push(espera);
    minutosCliente += espera;
    const h = Math.min(Math.max(Math.floor(t0 / 60), 0), franjas - 1);
    esperaHora[h][0] += espera;
    esperaHora[h][1] += 1;
  }

  esperas.sort((a, b) => a - b);
  const n = llegadas.length;
  return {
    turnos: n,
    atendidos: esperas.length,
    abandonos,
    atendidosVirtual,
    abandonoPct: n ? abandonos / n : 0,
    esperaMedia: esperas.length ? esperas.reduce((s, x) => s + x, 0) / esperas.length : 0,
    esperaP90: esperas.length ? esperas[Math.floor(0.9 * (esperas.length - 1))] : 0,
    horasCliente: minutosCliente / 60,
    esperaPorHora: esperaHora.map(([s, c]) => (c ? s / c : null)),
  };
}

/** Promedio de varias corridas (mismas o distintas llegadas). */
export function promediarCorridas(corridas) {
  const n = corridas.length;
  const prom = (f) => corridas.reduce((s, c) => s + f(c), 0) / n;
  const franjas = corridas[0].esperaPorHora.length;
  return {
    turnos: prom((c) => c.turnos),
    atendidos: prom((c) => c.atendidos),
    abandonos: prom((c) => c.abandonos),
    atendidosVirtual: prom((c) => c.atendidosVirtual),
    abandonoPct: prom((c) => c.abandonoPct),
    esperaMedia: prom((c) => c.esperaMedia),
    esperaP90: prom((c) => c.esperaP90),
    horasCliente: prom((c) => c.horasCliente),
    esperaPorHora: Array.from({ length: franjas }, (_, h) => {
      const v = corridas.map((c) => c.esperaPorHora[h]).filter((x) => x != null);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
    }),
  };
}

/** Promedio de varias corridas con las mismas llegadas y semillas distintas. */
export function simularReplicas(p, replicas = 10) {
  return promediarCorridas(Array.from({ length: replicas }, (_, i) => simularOficina({ ...p, semilla: (p.semilla ?? 1) * 1000 + i + 1 })));
}
