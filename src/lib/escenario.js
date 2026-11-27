/**
 * Evaluación de un día: qué habría pasado si Squirrow hubiera planeado.
 *
 * 1. Con los días anteriores, Squirrow pronostica la demanda y arma el plan.
 * 2. Ese plan se pone a prueba contra las llegadas REALES de ese día, en el
 *    simulador calibrado, y se compara con la forma en que se operó.
 *
 * Regla de comparación justa: cada oficina usa las mismas personas y las
 * mismas horas-asesor que tuvo ese día en la realidad.
 */
import { pronosticarDia } from './pronostico.js';
import { planificar } from './asignacion.js';
import { crearAzar, generarLlegadas, promediarCorridas, simularOficina, simularReplicas } from './simulacion.js';
import { diaSemana } from './calendario.js';

export const PARAMETROS_INICIALES = {
  meta: 15, // minutos de espera promedio objetivo
  fraccionVirtual: 0.5, // supuesto: trámites que se pueden atender a distancia
  fraccionAgendable: 0.15, // supuesto: clientes de una franja congestionada dispuestos a agendar
  replicas: 8,
};

export const ESCENARIOS = [
  { id: 'hoy', nombre: 'Como se operó', corto: 'Como se operó' },
  { id: 'malla', nombre: 'Malla de Squirrow', corto: 'Malla' },
  { id: 'pool', nombre: 'Malla + pool virtual', corto: '+ Apoyo virtual' },
  { id: 'agenda', nombre: 'Malla + pool + agendamiento', corto: '+ Citas' },
];

const suma = (xs) => xs.reduce((s, x) => s + x, 0);

/** Insumos del plan para cada oficina en el día `idx`. */
export function prepararOficinas(datos, idx, factores, ausencias = {}) {
  const { lambda, horario } = pronosticarDia(datos, idx);
  return datos.oficinas.map((o, i) => {
    const d = o.dias[idx];
    const factor = factores[o.id] ?? 1;
    const personasReal = d.asesores || o.plantilla;
    const horasReal = suma(d.activos) || personasReal * 8;
    const ausentes = Math.min(ausencias[o.id] ?? 0, personasReal);
    const personas = personasReal - ausentes;
    return {
      id: o.id,
      nombre: o.nombre,
      lambda: lambda[i],
      mu: 60 / (o.atencion.media * factor),
      personas,
      horas: personasReal ? (horasReal * personas) / personasReal : 0,
      ventana: horario,
      factor,
      ausentes,
      personasReal,
    };
  });
}

/** Mueve llegadas reales de franjas congestionadas a las franjas de la cita. */
export function moverLlegadas(llegadas, agenda, fraccionAgendable, semilla = 7) {
  const azar = crearAzar(semilla);
  const quedan = [];
  const movidas = [];
  const porFranja = agenda.sale.map(() => []);
  for (const t of llegadas) {
    const h = Math.min(Math.max(Math.floor(t / 60), 0), agenda.sale.length - 1);
    porFranja[h].push(t);
  }
  porFranja.forEach((lista, h) => {
    const k = Math.min(Math.round(agenda.sale[h]), Math.floor(lista.length * fraccionAgendable));
    const orden = lista.map((t) => [azar(), t]).sort((a, b) => a[0] - b[0]);
    orden.forEach(([, t], i) => (i < k ? movidas : quedan).push(t));
  });
  const totalEntra = suma(agenda.entra);
  if (movidas.length && totalEntra > 0) {
    let asignadas = 0;
    agenda.entra.forEach((e, h) => {
      const cupo = h === agenda.entra.length - 1 ? movidas.length - asignadas : Math.round((e / totalEntra) * movidas.length);
      for (let i = 0; i < cupo && asignadas < movidas.length; i++, asignadas++) {
        quedan.push(h * 60 + ((i + 0.5) / cupo) * 60); // citas repartidas en la franja
      }
    });
  } else {
    quedan.push(...movidas);
  }
  return { llegadas: quedan.sort((a, b) => a - b), movidas: movidas.length };
}

function totales(lista) {
  const atendidos = suma(lista.map((r) => r.atendidos));
  return {
    turnos: suma(lista.map((r) => r.turnos)),
    atendidos,
    abandonos: suma(lista.map((r) => r.abandonos)),
    horasCliente: suma(lista.map((r) => r.horasCliente)),
    esperaMedia: atendidos ? suma(lista.map((r) => r.esperaMedia * r.atendidos)) / atendidos : 0,
  };
}

/**
 * Plan y evaluación completos de un día.
 * @returns {{ plan, oficinas: object[], totales: object, movidasAgenda: number }}
 */
export function evaluarDia(datos, idx, factores, parametros = {}, { ausencias = {} } = {}) {
  const p = { ...PARAMETROS_INICIALES, ...parametros };
  const insumos = prepararOficinas(datos, idx, factores, ausencias);
  const plan = planificar({ oficinas: insumos, meta: p.meta, fraccionVirtual: p.fraccionVirtual, fraccionAgendable: p.fraccionAgendable });
  const paciencia = datos.paciencia.mediaMin;
  let movidasAgenda = 0;

  const oficinas = datos.oficinas.map((o, i) => {
    const d = o.dias[idx];
    const ins = insumos[i];
    const pl = plan.oficinas[i];
    const comun = { cuantiles: o.atencion.cuantiles, pacienciaMedia: paciencia, factorCapacidad: ins.factor };
    const proporcion = ins.personasReal ? ins.personas / ins.personasReal : 0;
    const capHoy = d.activos.map((c) => Math.round(c * proporcion));
    const capLocal = pl.malla.mostrador.map((c, h) => c - pl.virtualSale[h]);
    const agendadas = moverLlegadas(d.llegadasMin, pl.agenda, p.fraccionAgendable, 11 + i);
    movidasAgenda += agendadas.movidas;

    const correr = (extra) => simularReplicas({ ...comun, llegadas: d.llegadasMin, ...extra }, p.replicas);
    const resultados = {
      hoy: correr({ capacidad: capHoy }),
      malla: correr({ capacidad: pl.malla.mostrador }),
      pool: correr({ capacidad: capLocal, virtuales: pl.virtualEntra, fraccionVirtual: p.fraccionVirtual }),
      agenda: correr({ capacidad: capLocal, virtuales: pl.virtualEntra, fraccionVirtual: p.fraccionVirtual, llegadas: agendadas.llegadas }),
    };
    return { id: o.id, nombre: o.nombre, plan: pl, insumos: ins, capacidadHoy: capHoy, agendadas: agendadas.movidas, resultados };
  });

  const tot = Object.fromEntries(
    ['hoy', 'malla', 'pool', 'agenda'].map((k) => [k, totales(oficinas.map((o) => o.resultados[k]))]),
  );
  return { plan, oficinas, totales: tot, movidasAgenda, parametros: p };
}

const mediana = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? v[Math.floor((v.length - 1) / 2)] : 0;
};

/**
 * Operación habitual de una oficina en un día de la semana: la mediana de
 * las últimas semanas (asesores y asesores en mostrador por hora). Es la
 * referencia contra la que se compara el plan de un día que todavía no pasó.
 */
export function operacionHabitual(datos, oficina, dow, { semanas = 4 } = {}) {
  let idx = datos.dias.map((d, i) => (d.dow === dow && oficina.dias[i].real.turnos > 0 ? i : -1)).filter((i) => i >= 0).slice(-semanas);
  if (!idx.length) idx = datos.dias.map((_, i) => i).filter((i) => oficina.dias[i].real.turnos > 0).slice(-5);
  if (!idx.length) return { personas: 0, activos: datos.horas.map(() => 0), dias: [] };
  return {
    personas: mediana(idx.map((i) => oficina.dias[i].asesores)) || oficina.plantilla,
    activos: datos.horas.map((_, h) => mediana(idx.map((i) => oficina.dias[i].activos[h]))),
    dias: idx.map((i) => datos.dias[i].fecha),
  };
}

/**
 * Plan para un día que todavía no ocurrió (por ejemplo, mañana).
 *
 * No hay llegadas reales: el plan y la operación habitual se simulan con
 * llegadas aleatorias generadas a partir del pronóstico, varias veces, y se
 * promedian. Las cifras son estimaciones; el día de prueba es el que mide.
 */
export function evaluarDiaFuturo(datos, fecha, factores, parametros = {}, { ausencias = {} } = {}) {
  const p = { ...PARAMETROS_INICIALES, ...parametros };
  const dow = diaSemana(fecha);
  const n = datos.dias.length;
  const { lambda, horario, total } = pronosticarDia(datos, n, { dow });
  const habitual = datos.oficinas.map((o) => operacionHabitual(datos, o, dow));
  const insumos = datos.oficinas.map((o, i) => {
    const h = habitual[i];
    const factor = factores[o.id] ?? 1;
    const personasReal = h.personas || o.plantilla;
    const ausentes = Math.min(ausencias[o.id] ?? 0, personasReal);
    const personas = personasReal - ausentes;
    const horasHab = suma(h.activos) || personasReal * 8;
    return {
      id: o.id,
      nombre: o.nombre,
      lambda: lambda[i],
      mu: 60 / (o.atencion.media * factor),
      personas,
      horas: personasReal ? (horasHab * personas) / personasReal : 0,
      ventana: horario,
      factor,
      ausentes,
      personasReal,
    };
  });
  const plan = planificar({ oficinas: insumos, meta: p.meta, fraccionVirtual: p.fraccionVirtual, fraccionAgendable: p.fraccionAgendable });
  const paciencia = datos.paciencia.mediaMin;
  let movidasAgenda = 0;

  const oficinas = datos.oficinas.map((o, i) => {
    const ins = insumos[i];
    const pl = plan.oficinas[i];
    const proporcion = ins.personasReal ? ins.personas / ins.personasReal : 0;
    const capHoy = habitual[i].activos.map((c) => Math.round(c * proporcion));
    const capLocal = pl.malla.mostrador.map((c, h) => c - pl.virtualSale[h]);
    const comun = { cuantiles: o.atencion.cuantiles, pacienciaMedia: paciencia, factorCapacidad: ins.factor };
    const corridas = { hoy: [], malla: [], pool: [], agenda: [] };
    let movidas = 0;
    for (let r = 0; r < p.replicas; r++) {
      const llegadas = generarLlegadas(ins.lambda, crearAzar(7919 * (i + 1) + r));
      const semilla = 31 * (i + 1) + r;
      const ag = moverLlegadas(llegadas, pl.agenda, p.fraccionAgendable, 11 + i + r);
      movidas += ag.movidas;
      corridas.hoy.push(simularOficina({ ...comun, llegadas, capacidad: capHoy, semilla }));
      corridas.malla.push(simularOficina({ ...comun, llegadas, capacidad: pl.malla.mostrador, semilla }));
      corridas.pool.push(simularOficina({ ...comun, llegadas, capacidad: capLocal, virtuales: pl.virtualEntra, fraccionVirtual: p.fraccionVirtual, semilla }));
      corridas.agenda.push(simularOficina({ ...comun, llegadas: ag.llegadas, capacidad: capLocal, virtuales: pl.virtualEntra, fraccionVirtual: p.fraccionVirtual, semilla }));
    }
    const agendadas = Math.round(movidas / p.replicas);
    movidasAgenda += agendadas;
    const resultados = Object.fromEntries(Object.entries(corridas).map(([k, v]) => [k, promediarCorridas(v)]));
    return { id: o.id, nombre: o.nombre, plan: pl, insumos: ins, capacidadHoy: capHoy, agendadas, resultados, habitual: habitual[i].dias };
  });

  const tot = Object.fromEntries(['hoy', 'malla', 'pool', 'agenda'].map((k) => [k, totales(oficinas.map((o) => o.resultados[k]))]));
  return { plan, oficinas, totales: tot, movidasAgenda, parametros: p, futuro: true, fecha, demandaPrevista: total };
}
