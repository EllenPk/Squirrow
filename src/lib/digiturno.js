/**
 * Del reporte del Digiturno a los datos agregados de Squirrow.
 *
 * Funciona igual en el navegador (al subir el Excel en la aplicación) y en
 * Node (script `npm run datos`).
 *
 * Privacidad: los nombres de asesores solo se usan en memoria para contar
 * cuántas personas distintas atendieron por oficina y hora. Nada de lo que
 * devuelven estas funciones contiene nombres, documentos ni teléfonos.
 */
import { leerXlsx } from './xlsx.js';

export const HORA_INICIO = 7;
export const HORAS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]; // 16 agrupa 16:00 en adelante
export const COLUMNAS_REQUERIDAS = [
  'NombreOficina',
  'Estado',
  'TiempoInicioEspera',
  'TiempoEspera',
  'TiempoInicioAtencion',
  'TiempoAtencion',
  'NombreOperador',
];
export const COLUMNAS_OPCIONALES = ['NombreCola', 'NombreElementoNodoNivel4', 'OrigenTurno', 'IdTurno', 'IdOficina', 'Secuencia'];

const ATENCION_MAX_MIN = 60; // atenciones más largas se tratan como atípicas
const ANCHO_CLASE = 0.5; // minutos por clase del histograma de atención
const CLASES = ATENCION_MAX_MIN / ANCHO_CLASE;
const USUARIOS_SISTEMA = /^(administrador|admin|sistema|system)\b/i;

const NOMBRES = {
  'Carmen de Bolivar': 'Carmen de Bolívar',
  Cerete: 'Cereté',
  Magangue: 'Magangué',
  Monteria: 'Montería',
  Sahagun: 'Sahagún',
  Tolu: 'Tolú',
};

const pad = (n) => String(n).padStart(2, '0');
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const suma = (xs) => xs.reduce((s, x) => s + x, 0);

/**
 * Fecha y hora en cualquiera de los formatos que puede traer el reporte:
 *   "4/05/2026 8:09:38 a. m."   "04/05/2026 20:09"   "2026-05-04 08:09:38"
 *   número de serie de Excel (46146.34)   objeto Date
 * Las fechas con barras se leen como día/mes/año, como en Colombia.
 * @returns {{ fecha: string, minutos: number } | null}
 */
export function leerFechaHora(valor) {
  if (valor == null || valor === '') return null;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return {
      fecha: `${valor.getFullYear()}-${pad(valor.getMonth() + 1)}-${pad(valor.getDate())}`,
      minutos: valor.getHours() * 60 + valor.getMinutes() + valor.getSeconds() / 60,
    };
  }
  if (typeof valor === 'number') {
    if (!(valor > 20000 && valor < 80000)) return null;
    const dias = Math.floor(valor);
    const d = new Date(Date.UTC(1899, 11, 30) + dias * 86400000);
    return {
      fecha: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
      minutos: Math.round((valor - dias) * 1440 * 60) / 60,
    };
  }
  const t = String(valor).trim().replace(/ /g, ' ');
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?$/i);
  let a;
  let mes;
  let d;
  let h;
  let mi;
  let s;
  let ap;
  if (m) [, d, mes, a, h, mi, s, ap] = m;
  else {
    m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    [, a, mes, d, h, mi, s] = m;
  }
  let hora = Number(h);
  if (ap) hora = (hora % 12) + (ap.toLowerCase() === 'p' ? 12 : 0);
  if (Number(mes) < 1 || Number(mes) > 12 || Number(d) < 1 || Number(d) > 31 || hora > 23) return null;
  return { fecha: `${a}-${pad(mes)}-${pad(d)}`, minutos: hora * 60 + Number(mi) + Number(s ?? 0) / 60 };
}

export function nombreOficina(crudo) {
  const base = String(crudo ?? '').replace(/^Oficina\s+Surtigas\s*-\s*/i, '').replace(/^Sede\s+/i, '').trim();
  return NOMBRES[base] ?? base;
}

export function slug(nombre) {
  return nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function franja(minutos) {
  return Math.min(Math.max(Math.floor(minutos / 60), HORAS[0]), HORAS[HORAS.length - 1]);
}

function segundos(v) {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Normaliza las filas leídas del Excel.
 * @returns {{ turnos: object[], descartados: number }}
 */
export function normalizarFilas(filas) {
  const turnos = [];
  let descartados = 0;
  for (const f of filas) {
    const llegada = leerFechaHora(f.TiempoInicioEspera);
    const oficina = nombreOficina(f.NombreOficina);
    if (!llegada || !oficina) { descartados++; continue; }
    const atencion = leerFechaHora(f.TiempoInicioAtencion);
    const operador = f.NombreOperador ? String(f.NombreOperador).trim() : null;
    const secuencia = Number(f.Secuencia ?? 1) || 1;
    turnos.push({
      visita: f.IdTurno != null ? `${f.IdOficina ?? oficina}|${f.IdTurno}|${llegada.fecha}` : null,
      clave: f.IdTurno != null ? `${f.IdOficina ?? oficina}|${f.IdTurno}|${llegada.fecha}|${secuencia}` : null,
      secuencia,
      oficina,
      estado: String(f.Estado ?? '').trim().toUpperCase(),
      fecha: llegada.fecha,
      llegadaMin: llegada.minutos,
      esperaMin: segundos(f.TiempoEspera) / 60,
      atencionMin: segundos(f.TiempoAtencion) / 60,
      inicioAtencionMin: atencion && atencion.fecha === llegada.fecha ? atencion.minutos : null,
      operador: operador && !USUARIOS_SISTEMA.test(operador) ? operador : null,
      cola: String(f.NombreCola ?? ''),
      tramite: String(f.NombreElementoNodoNivel4 ?? '').replace('*Sin Asignar', '') || 'Sin categoría',
      origen: String(f.OrigenTurno ?? ''),
    });
  }
  return { turnos, descartados };
}

/** Quita turnos repetidos (el mismo mes subido dos veces, o meses que se traslapan). */
export function quitarRepetidos(turnos) {
  const vistos = new Set();
  const out = [];
  let repetidos = 0;
  for (const t of turnos) {
    if (t.clave) {
      if (vistos.has(t.clave)) { repetidos++; continue; }
      vistos.add(t.clave);
    }
    out.push(t);
  }
  return { turnos: out, repetidos };
}

/**
 * Agrupa las filas de un mismo turno en una sola visita.
 *
 * Cuando un cliente hace varios trámites seguidos, el Digiturno registra una
 * fila por trámite con el mismo IdTurno y la columna Secuencia 1, 2, 3…
 * Las filas siguientes empiezan cuando termina la anterior, con espera cero.
 * Para las colas, el cliente es UNA llegada (la de la secuencia 1, con su
 * espera) y su tiempo de atención es la suma de todos sus trámites.
 */
export function agruparVisitas(filas) {
  const grupos = new Map();
  const sueltas = [];
  for (const t of filas) {
    if (!t.visita) { sueltas.push([t]); continue; }
    const g = grupos.get(t.visita);
    if (g) g.push(t);
    else grupos.set(t.visita, [t]);
  }
  const visitas = [];
  let tramitesExtra = 0;
  for (const g of [...grupos.values(), ...sueltas]) {
    g.sort((a, b) => a.secuencia - b.secuencia || a.llegadaMin - b.llegadaMin);
    const p = g[0];
    tramitesExtra += g.length - 1;
    const fin = g.filter((t) => t.estado === 'FIN');
    visitas.push({
      ...p,
      estado: p.estado === 'FIN' || fin.length ? (p.estado === 'ABA' || p.estado === 'CAN' ? p.estado : 'FIN') : p.estado,
      atencionMin: fin.reduce((s, t) => s + t.atencionMin, 0),
      tramites: g.length,
      atenciones: fin
        .filter((t) => t.operador && t.inicioAtencionMin != null)
        .map((t) => ({ operador: t.operador, inicioMin: t.inicioAtencionMin })),
    });
  }
  return { visitas, tramitesExtra };
}

export function cuantilesDeHistograma(hist, partes = 40) {
  const total = suma(hist);
  if (!total) return Array.from({ length: partes + 1 }, () => 0);
  const acum = [];
  let s = 0;
  for (const c of hist) { s += c; acum.push(s); }
  return Array.from({ length: partes + 1 }, (_, i) => {
    const objetivo = (i / partes) * total;
    let k = acum.findIndex((x) => x >= objetivo);
    if (k < 0) k = hist.length - 1;
    const antes = k > 0 ? acum[k - 1] : 0;
    const dentro = hist[k] ? (objetivo - antes) / hist[k] : 0;
    return r2((k + Math.min(1, Math.max(0, dentro))) * ANCHO_CLASE);
  });
}

function resumenAtencion(hist, sumaMin, n) {
  const cu = cuantilesDeHistograma(hist);
  return { media: r2(n ? sumaMin / n : 0), mediana: cu[20], p90: cu[36], cuantiles: cu, histograma: hist, suma: r2(sumaMin), n };
}

function diaVacio() {
  return {
    llegadas: HORAS.map(() => 0),
    activos: HORAS.map(() => 0),
    asesores: 0,
    llegadasMin: [],
    real: { turnos: 0, atendidos: 0, abandonos: 0, esperaMedia: 0, esperaP90: 0, horasCliente: 0, esperaPorHora: HORAS.map(() => null) },
  };
}

function cuantil(ordenado, q) {
  if (!ordenado.length) return 0;
  const pos = (ordenado.length - 1) * q;
  const i = Math.floor(pos);
  return ordenado[i] + (ordenado[Math.min(i + 1, ordenado.length - 1)] - ordenado[i]) * (pos - i);
}

function plantillaMediana(dias) {
  const v = dias.map((d) => d.asesores).filter((x) => x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 1;
}

/**
 * Turnos normalizados -> datos agregados por oficina, día y hora.
 * @param {object[]} turnos
 * @param {object} [meta] información de origen para mostrar en la aplicación
 */
export function agregarTurnos(turnos, meta = {}) {
  const fechas = [...new Set(turnos.map((t) => t.fecha))].sort();
  const dias = fechas.map((f) => ({ fecha: f, dow: new Date(`${f}T12:00:00Z`).getUTCDay() }));
  const nombres = [...new Set(turnos.map((t) => t.oficina))].sort((a, b) => a.localeCompare(b, 'es'));
  const indiceFecha = Object.fromEntries(fechas.map((f, i) => [f, i]));

  const enCola = turnos.filter((t) => t.estado === 'FIN' || t.estado === 'ABA');
  const abandonos = turnos.filter((t) => t.estado === 'ABA').length;
  const sumaEspera = suma(enCola.map((t) => t.esperaMin));

  const porOficina = {};
  for (const t of turnos) (porOficina[t.oficina] ??= []).push(t);

  const oficinas = nombres.map((nombre) => {
    const propios = porOficina[nombre];
    const hist = Array.from({ length: CLASES }, () => 0);
    let sumaAt = 0;
    let nAt = 0;
    for (const t of propios) {
      if (t.estado !== 'FIN' || !(t.atencionMin > 0) || t.atencionMin > ATENCION_MAX_MIN) continue;
      hist[Math.min(CLASES - 1, Math.floor(t.atencionMin / ANCHO_CLASE))]++;
      sumaAt += t.atencionMin;
      nAt++;
    }
    const tramites = {};
    for (const t of propios) tramites[t.tramite] = (tramites[t.tramite] ?? 0) + 1;

    const porDia = fechas.map(() => []);
    for (const t of propios) porDia[indiceFecha[t.fecha]].push(t);

    const diasOf = porDia.map((delDia) => {
      if (!delDia.length) return diaVacio();
      const atend = delDia.filter((t) => t.estado === 'FIN');
      const llegadas = HORAS.map(() => 0);
      for (const t of delDia) llegadas[HORAS.indexOf(franja(t.llegadaMin))]++;
      const porHora = HORAS.map(() => new Set());
      const personas = new Set();
      for (const t of delDia) {
        for (const a of t.atenciones ?? (t.operador && t.inicioAtencionMin != null ? [{ operador: t.operador, inicioMin: t.inicioAtencionMin }] : [])) {
          porHora[HORAS.indexOf(franja(a.inicioMin))].add(a.operador);
          personas.add(a.operador);
        }
      }
      const esperas = atend.map((t) => t.esperaMin).sort((a, b) => a - b);
      const esperaPorHora = HORAS.map((h) => {
        const e = atend.filter((t) => franja(t.llegadaMin) === h).map((t) => t.esperaMin);
        return e.length ? r1(suma(e) / e.length) : null;
      });
      return {
        llegadas,
        activos: porHora.map((s) => s.size),
        asesores: personas.size,
        llegadasMin: delDia.map((t) => Math.round((t.llegadaMin - HORA_INICIO * 60) * 10) / 10).sort((a, b) => a - b),
        real: {
          turnos: delDia.length,
          atendidos: atend.length,
          abandonos: delDia.filter((t) => t.estado === 'ABA').length,
          esperaMedia: esperas.length ? r1(suma(esperas) / esperas.length) : 0,
          esperaP90: r1(cuantil(esperas, 0.9)),
          horasCliente: r1(suma(delDia.filter((t) => t.estado !== 'CAN').map((t) => t.esperaMin)) / 60),
          esperaPorHora,
        },
      };
    });

    return {
      id: slug(nombre),
      nombre,
      plantilla: plantillaMediana(diasOf),
      atencion: resumenAtencion(hist, sumaAt, nAt),
      tramites: Object.fromEntries(Object.entries(tramites).sort((a, b) => b[1] - a[1])),
      agendados: propios.filter((t) => /agendad/i.test(t.cola)).length,
      remotos: propios.filter((t) => /digiturno|web|remot/i.test(t.origen)).length,
      dias: diasOf,
    };
  });

  return {
    meta: {
      fuente: meta.fuente ?? 'Reporte histórico del Digiturno',
      archivos: meta.archivos ?? [],
      periodo: fechas.length ? `${fechas[0]} a ${fechas[fechas.length - 1]}` : '',
      generado: meta.generado ?? new Date().toISOString().slice(0, 10),
      turnos: turnos.length,
      descartados: meta.descartados ?? 0,
      repetidos: meta.repetidos ?? 0,
      filas: meta.filas ?? turnos.length,
      tramitesExtra: meta.tramitesExtra ?? 0,
      privacidad: 'Solo agregados por oficina, día y hora. Sin nombres, documentos ni teléfonos.',
    },
    horaInicio: HORA_INICIO,
    horas: HORAS,
    dias,
    paciencia: {
      mediaMin: Math.round(abandonos ? sumaEspera / abandonos : 600),
      sumaEsperaMin: Math.round(sumaEspera),
      abandonos,
      metodo: 'Exponencial censurada (máxima verosimilitud)',
    },
    oficinas,
  };
}

/**
 * Suma dos conjuntos de datos ya agregados (por ejemplo, abril cargado antes
 * y mayo cargado ahora). Si un día aparece en los dos, gana el más nuevo (b).
 */
export function combinarDatos(a, b) {
  const fechas = [...new Set([...a.dias, ...b.dias].map((d) => d.fecha))].sort();
  const dias = fechas.map((f) => ({ fecha: f, dow: new Date(`${f}T12:00:00Z`).getUTCDay() }));
  const ids = [...new Set([...a.oficinas, ...b.oficinas].map((o) => o.id))];
  const porId = (datos, id) => datos.oficinas.find((o) => o.id === id);
  const diaDe = (datos, of, fecha) => {
    if (!of) return null;
    const i = datos.dias.findIndex((d) => d.fecha === fecha);
    return i >= 0 && of.dias[i].real.turnos > 0 ? of.dias[i] : null;
  };
  const oficinas = ids
    .map((id) => {
      const oa = porId(a, id);
      const ob = porId(b, id);
      const base = ob ?? oa;
      const histA = oa?.atencion.histograma ?? [];
      const histB = ob?.atencion.histograma ?? [];
      const hist = Array.from({ length: CLASES }, (_, i) => (histA[i] ?? 0) + (histB[i] ?? 0));
      const tramites = { ...(oa?.tramites ?? {}) };
      for (const [k, v] of Object.entries(ob?.tramites ?? {})) tramites[k] = (tramites[k] ?? 0) + v;
      const diasOf = fechas.map((f) => diaDe(b, ob, f) ?? diaDe(a, oa, f) ?? diaVacio());
      return {
        id,
        nombre: base.nombre,
        plantilla: plantillaMediana(diasOf),
        atencion: resumenAtencion(hist, (oa?.atencion.suma ?? 0) + (ob?.atencion.suma ?? 0), (oa?.atencion.n ?? 0) + (ob?.atencion.n ?? 0)),
        tramites: Object.fromEntries(Object.entries(tramites).sort((x, y) => y[1] - x[1])),
        agendados: (oa?.agendados ?? 0) + (ob?.agendados ?? 0),
        remotos: (oa?.remotos ?? 0) + (ob?.remotos ?? 0),
        dias: diasOf,
      };
    })
    .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
  const sumaEspera = (a.paciencia.sumaEsperaMin ?? 0) + (b.paciencia.sumaEsperaMin ?? 0);
  const abandonos = (a.paciencia.abandonos ?? 0) + (b.paciencia.abandonos ?? 0);
  return {
    meta: {
      ...b.meta,
      archivos: [...(a.meta.archivos ?? []), ...(b.meta.archivos ?? [])],
      periodo: `${fechas[0]} a ${fechas[fechas.length - 1]}`,
      turnos: suma(oficinas.flatMap((o) => o.dias.map((d) => d.real.turnos))),
      descartados: (a.meta.descartados ?? 0) + (b.meta.descartados ?? 0),
      repetidos: (a.meta.repetidos ?? 0) + (b.meta.repetidos ?? 0),
      filas: (a.meta.filas ?? 0) + (b.meta.filas ?? 0),
      tramitesExtra: (a.meta.tramitesExtra ?? 0) + (b.meta.tramitesExtra ?? 0),
    },
    horaInicio: b.horaInicio,
    horas: b.horas,
    dias,
    paciencia: { ...b.paciencia, mediaMin: Math.round(abandonos ? sumaEspera / abandonos : 600), sumaEsperaMin: sumaEspera, abandonos },
    oficinas,
  };
}

/**
 * Lee uno o varios reportes del Digiturno (contenido de los archivos) y
 * devuelve los datos agregados, con un resumen por archivo.
 * @param {{ nombre: string, datos: ArrayBuffer|Uint8Array }[]} archivos
 */
export function procesarReportes(archivos) {
  const todos = [];
  const resumen = [];
  let descartados = 0;
  for (const a of archivos) {
    const leido = leerXlsx(a.datos, { requeridas: COLUMNAS_REQUERIDAS, opcionales: COLUMNAS_OPCIONALES });
    if (leido.faltantes.length) {
      const e = new Error(`"${a.nombre}" no parece un reporte del Digiturno: le faltan las columnas ${leido.faltantes.join(', ')}.`);
      e.archivo = a.nombre;
      e.faltantes = leido.faltantes;
      throw e;
    }
    const { turnos, descartados: d } = normalizarFilas(leido.filas);
    if (!turnos.length) throw new Error(`"${a.nombre}" no tiene turnos con fecha legible.`);
    descartados += d;
    const fechas = turnos.map((t) => t.fecha).sort();
    const nVisitas = new Set(turnos.map((t) => t.visita ?? Math.random())).size;
    resumen.push({ nombre: a.nombre, hoja: leido.hoja, filas: turnos.length, visitas: nVisitas, desde: fechas[0], hasta: fechas[fechas.length - 1], descartados: d });
    todos.push(...turnos);
  }
  const { turnos: filas, repetidos } = quitarRepetidos(todos);
  const { visitas, tramitesExtra } = agruparVisitas(filas);
  const datos = agregarTurnos(visitas, { archivos: resumen, descartados, repetidos, filas: filas.length, tramitesExtra });
  return { datos, resumen, descartados, repetidos, tramitesExtra };
}
