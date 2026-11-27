/**
 * Motor de asignación de Squirrow.
 *
 * Tres pasos, en este orden:
 *   1. Malla de la oficina: con las mismas personas y horas del día, decide
 *      cuántos entran temprano (7 a 16) o tarde (8 a 17), a qué hora almuerza
 *      cada uno y en qué franjas conviene hacer trabajo interno.
 *   2. Pool virtual: mueve asesores de oficinas con holgura a oficinas
 *      congestionadas, por franjas, para atender trámites que no exigen al
 *      cliente presente.
 *   3. Agendamiento: si aún queda congestión, propone cuántas citas ofrecer
 *      en franjas con capacidad libre de la misma oficina.
 *
 * Todas las decisiones minimizan los minutos totales de espera del día,
 * estimados con un modelo de colas que arrastra la fila entre franjas
 * (ver costoDia). La evaluación final se hace con el simulador.
 */
import { asesoresNecesarios, costoDia, esperaMediaMin, filaPorFranja } from './erlang.js';

export const FRANJAS = 10; // 7:00 a 16:59
export const FRANJAS_ALMUERZO = [4, 5, 6, 7]; // 11, 12, 13 y 14 h
export const PRIMERA_FRANJA_CITAS = 4; // las citas se ofrecen desde las 11 h

const suma = (xs) => xs.reduce((s, x) => s + x, 0);

/**
 * Paso 1. Malla de la oficina.
 *
 * Usa exactamente las mismas personas y las mismas horas de mostrador que la
 * oficina tuvo ese día; lo único que decide es en qué franjas caen las salidas
 * del mostrador (almuerzos, pausas, trabajo interno, entradas y salidas
 * escalonadas). Parte de todos en el mostrador en todas las franjas abiertas y
 * va quitando, de a una, la hora que menos espera agrega al día. Como la
 * espera crece de forma convexa al quitar asesores, este procedimiento
 * voraz encuentra el mejor reparto.
 *
 * Reglas operativas (se relajan solo si no hay otra forma de cuadrar las horas):
 *  - Mientras la oficina está abierta queda al menos un asesor en mostrador,
 *    salvo en oficinas de una sola persona, que sí cierran para almorzar.
 *  - En las horas intermedias no sale del mostrador más de la mitad del
 *    equipo a la vez. En la apertura y el cierre sí puede haber más fuera:
 *    son las entradas tardías y las salidas tempranas de los turnos.
 *
 * @param {object} p
 * @param {number[]} p.lambda   llegadas esperadas por franja
 * @param {number}   p.mu       atenciones por hora de un asesor
 * @param {number}   p.personas asesores que trabajan ese día
 * @param {number}   p.horas    horas de mostrador disponibles en el día
 * @param {{ini:number, fin:number}} [p.ventana] franjas de atención del día
 */
export function construirMalla({ lambda, mu, personas, horas, ventana = { ini: 0, fin: FRANJAS - 1 } }) {
  const { ini, fin } = ventana;
  const mostrador = lambda.map((_, h) => (h >= ini && h <= fin ? Math.max(0, personas) : 0));
  let quitar = Math.max(0, Math.round(suma(mostrador) - horas));
  let costo = costoDia(lambda, mu, mostrador);
  const minimo = personas >= 2 ? 1 : 0;
  const minimoIntermedio = Math.max(minimo, Math.floor(personas / 2));
  const permitido = (h, estricto) => {
    if (mostrador[h] <= 0) return false;
    if (!estricto) return true;
    const piso = h > ini && h < fin ? minimoIntermedio : minimo;
    return mostrador[h] - 1 >= piso;
  };
  while (quitar > 0) {
    let mejorH = -1;
    let mejorCosto = Infinity;
    const estricto = Array.from({ length: fin - ini + 1 }, (_, k) => ini + k).some((h) => permitido(h, true));
    for (let h = ini; h <= fin; h++) {
      if (!permitido(h, estricto)) continue;
      mostrador[h]--;
      // Entre opciones casi iguales se prefiere sacar en hora de almuerzo.
      const k = costoDia(lambda, mu, mostrador) - (FRANJAS_ALMUERZO.includes(h) ? 1e-6 : 0);
      mostrador[h]++;
      if (k < mejorCosto) { mejorCosto = k; mejorH = h; }
    }
    if (mejorH < 0) break;
    mostrador[mejorH]--;
    costo = costoDia(lambda, mu, mostrador);
    quitar--;
  }
  const fuera = mostrador.map((c, h) => (h >= ini && h <= fin ? personas - c : 0));
  return {
    personas,
    ventana,
    mostrador,
    fuera,
    entranDespues: fuera[ini], // personas que conviene que entren después de la apertura
    salenAntes: fuera[fin], // personas que conviene que terminen antes del cierre
    almuerzos: FRANJAS_ALMUERZO.map((h) => ({ franja: h, personas: fuera[h] })).filter((a) => a.personas > 0),
    costo,
  };
}

/**
 * Paso 2. Pool virtual entre oficinas.
 * En cada iteración elige el movimiento (franja, oficina que presta, oficina
 * que recibe) que más minutos de espera ahorra en el sistema completo.
 *
 * Reglas operativas:
 *  - Solo presta una oficina con holgura real en esa franja: sin fila
 *    acumulada y con más asesores de los que necesita para cumplir la meta.
 *    Nunca se queda sola.
 *  - En un mismo día cada oficina presta o recibe, no las dos cosas.
 *  - Una oficina recibe solo los asesores que puede ocupar con trámites que
 *    admiten atención virtual.
 *
 * @param {object[]} oficinas [{ lambda, mu, mostrador }]
 * @param {number} fraccionVirtual fracción de la demanda que se puede atender a distancia
 * @param {object} [opciones]
 * @param {number} [opciones.meta] minutos de espera objetivo, para definir holgura
 * @param {number} [opciones.umbral] minutos-cliente mínimos que debe ahorrar un movimiento
 */
export function asignarPool(oficinas, fraccionVirtual, { meta = 15, umbral = 30, maxMovimientos = 200 } = {}) {
  const sale = oficinas.map((o) => o.lambda.map(() => 0));
  const entra = oficinas.map((o) => o.lambda.map(() => 0));
  const movimientos = [];
  if (fraccionVirtual <= 0) return { sale, entra, movimientos };

  const cap = (i) => oficinas[i].mostrador.map((c, h) => c - sale[i][h] + entra[i][h]);
  const costo = oficinas.map((o, i) => costoDia(o.lambda, o.mu, cap(i)));
  const necesarios = oficinas.map((o) => o.lambda.map((l) => asesoresNecesarios(l, o.mu, meta)));
  const rol = oficinas.map(() => null); // 'presta' | 'recibe'

  for (let n = 0; n < maxMovimientos; n++) {
    let mejor = null;
    // Lo que ganaría cada oficina recibiendo un asesor virtual en cada franja.
    const ganancias = oficinas.map((o, j) => {
      if (rol[j] === 'presta') return o.lambda.map(() => -Infinity);
      const c = cap(j);
      const fila = filaPorFranja(o.lambda, o.mu, c);
      return o.lambda.map((l, h) => {
        if (sale[j][h] > 0) return -Infinity;
        const utiles = Math.ceil((fraccionVirtual * (l + fila[h])) / o.mu);
        if (entra[j][h] >= utiles) return -Infinity;
        c[h]++;
        const g = costo[j] - costoDia(o.lambda, o.mu, c);
        c[h]--;
        return g;
      });
    });
    for (let h = 0; h < FRANJAS; h++) {
      oficinas.forEach((orig, i) => {
        if (rol[i] === 'recibe') return;
        const c = cap(i);
        if (c[h] <= 1) return; // la oficina que presta no se queda sola
        if (c[h] - 1 < necesarios[i][h]) return; // sin holgura no presta
        if (filaPorFranja(orig.lambda, orig.mu, c)[h] > 0) return; // con fila acumulada no presta
        c[h]--;
        const pierde = costoDia(orig.lambda, orig.mu, c) - costo[i];
        c[h]++;
        oficinas.forEach((_, j) => {
          if (j === i) return;
          const neto = ganancias[j][h] - pierde;
          if (neto > umbral && (!mejor || neto > mejor.neto)) mejor = { h, i, j, neto };
        });
      });
    }
    if (!mejor) break;
    sale[mejor.i][mejor.h]++;
    entra[mejor.j][mejor.h]++;
    rol[mejor.i] = 'presta';
    rol[mejor.j] = 'recibe';
    costo[mejor.i] = costoDia(oficinas[mejor.i].lambda, oficinas[mejor.i].mu, cap(mejor.i));
    costo[mejor.j] = costoDia(oficinas[mejor.j].lambda, oficinas[mejor.j].mu, cap(mejor.j));
    movimientos.push({ franja: mejor.h, de: mejor.i, a: mejor.j, ahorro: mejor.neto });
  }
  return { sale, entra, movimientos };
}

/**
 * Paso 3. Agendamiento: mueve visitas, de a una, de la franja donde más
 * espera generan a la franja de cita donde menos, mientras eso reduzca la
 * espera total del día.
 * @param {number} fraccionAgendable fracción de clientes de una franja dispuestos a agendar
 */
export function asignarAgenda({ lambda, mu, capacidad, fraccionAgendable, umbral = 5, paso = 1 }) {
  const sale = lambda.map(() => 0);
  const entra = lambda.map(() => 0);
  if (fraccionAgendable <= 0) return { sale, entra, total: 0 };

  const actual = [...lambda];
  let costo = costoDia(actual, mu, capacidad);
  for (let it = 0; it < 500; it++) {
    let mejor = null;
    for (let o = 0; o < actual.length; o++) {
      if (sale[o] + paso > fraccionAgendable * lambda[o]) continue;
      for (let d = PRIMERA_FRANJA_CITAS; d < actual.length; d++) {
        if (d === o || capacidad[d] <= 0 || sale[d] > 0) continue;
        actual[o] -= paso;
        actual[d] += paso;
        const k = costoDia(actual, mu, capacidad);
        actual[o] += paso;
        actual[d] -= paso;
        const ahorro = costo - k;
        if (ahorro > umbral * paso && (!mejor || ahorro > mejor.ahorro)) mejor = { o, d, k, ahorro };
      }
    }
    if (!mejor) break;
    actual[mejor.o] -= paso;
    actual[mejor.d] += paso;
    sale[mejor.o] += paso;
    entra[mejor.d] += paso;
    costo = mejor.k;
  }
  return { sale, entra, total: suma(entra) };
}

/**
 * Plan completo del día para todas las oficinas.
 * @param {object} p
 * @param {object[]} p.oficinas [{ id, nombre, lambda, mu, personas, horas }]
 * @param {number} p.meta minutos de espera objetivo (para el semáforo)
 * @param {number} p.fraccionVirtual
 * @param {number} p.fraccionAgendable
 * @param {object[]} [p.mallas] mallas ya calculadas, para no repetir el paso 1
 */
export function planificar({ oficinas, meta = 15, fraccionVirtual = 0.5, fraccionAgendable = 0.15, mallas }) {
  const ms = mallas ?? oficinas.map((o) => construirMalla(o));
  const pool = asignarPool(
    oficinas.map((o, i) => ({ lambda: o.lambda, mu: o.mu, mostrador: ms[i].mostrador })),
    fraccionVirtual,
    { meta },
  );
  const resultado = oficinas.map((o, i) => {
    const m = ms[i];
    const capacidad = m.mostrador.map((c, h) => c - pool.sale[i][h] + pool.entra[i][h]);
    const agenda = asignarAgenda({ lambda: o.lambda, mu: o.mu, capacidad, fraccionAgendable });
    const lambdaFinal = o.lambda.map((l, h) => l - agenda.sale[h] + agenda.entra[h]);
    const fila = filaPorFranja(lambdaFinal, o.mu, capacidad);
    // Espera estimada por franja: la fila heredada más la espera aleatoria.
    const espera = lambdaFinal.map((l, h) => {
      const cap = capacidad[h] * o.mu;
      const porFila = cap > 0 ? (fila[h] / cap) * 60 : fila[h] > 0 ? 600 : 0;
      const base = esperaMediaMin(l, o.mu, capacidad[h]);
      return Number.isFinite(base) ? porFila + base : Math.max(porFila, 60);
    });
    return {
      id: o.id,
      nombre: o.nombre,
      personas: o.personas,
      lambda: o.lambda,
      malla: m,
      virtualSale: pool.sale[i],
      virtualEntra: pool.entra[i],
      capacidad,
      agenda,
      lambdaFinal,
      espera,
      enRiesgo: espera.filter((e) => e > meta).length,
    };
  });
  return {
    oficinas: resultado,
    mallas: ms,
    movimientos: pool.movimientos.map((mv) => ({
      franja: mv.franja,
      de: oficinas[mv.de].id,
      a: oficinas[mv.a].id,
      ahorro: mv.ahorro,
    })),
  };
}
