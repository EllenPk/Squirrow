/**
 * Festivos de Colombia y días hábiles.
 *
 * Se calculan para cualquier año: los fijos, los que la ley 51 de 1983
 * (ley Emiliani) traslada al lunes siguiente, y los que dependen de la
 * Pascua.
 */

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fecha = (a, m, d) => new Date(Date.UTC(a, m - 1, d));
const masDias = (d, n) => new Date(d.getTime() + n * 86400000);

/** Domingo de Pascua (algoritmo anónimo gregoriano). */
export function pascua(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(anio, mes, dia);
}

/** Traslada al lunes siguiente si no cae en lunes (ley Emiliani). */
function alLunes(d) {
  const dow = d.getUTCDay();
  return dow === 1 ? d : masDias(d, (8 - dow) % 7);
}

const cache = {};

/** @returns {Map<string, string>} fecha ISO -> nombre del festivo */
export function festivosColombia(anio) {
  if (cache[anio]) return cache[anio];
  const p = pascua(anio);
  const lista = [
    [fecha(anio, 1, 1), 'Año Nuevo'],
    [alLunes(fecha(anio, 1, 6)), 'Reyes Magos'],
    [alLunes(fecha(anio, 3, 19)), 'San José'],
    [masDias(p, -3), 'Jueves Santo'],
    [masDias(p, -2), 'Viernes Santo'],
    [fecha(anio, 5, 1), 'Día del Trabajo'],
    [alLunes(masDias(p, 39)), 'Ascensión del Señor'],
    [alLunes(masDias(p, 60)), 'Corpus Christi'],
    [alLunes(masDias(p, 68)), 'Sagrado Corazón'],
    [alLunes(fecha(anio, 6, 29)), 'San Pedro y San Pablo'],
    [fecha(anio, 7, 20), 'Día de la Independencia'],
    [fecha(anio, 8, 7), 'Batalla de Boyacá'],
    [alLunes(fecha(anio, 8, 15)), 'Asunción de la Virgen'],
    [alLunes(fecha(anio, 10, 12)), 'Día de la Raza'],
    [alLunes(fecha(anio, 11, 1)), 'Todos los Santos'],
    [alLunes(fecha(anio, 11, 11)), 'Independencia de Cartagena'],
    [fecha(anio, 12, 8), 'Inmaculada Concepción'],
    [fecha(anio, 12, 25), 'Navidad'],
  ];
  cache[anio] = new Map(lista.map(([d, n]) => [iso(d), n]));
  return cache[anio];
}

export function esFestivo(fechaIso) {
  return festivosColombia(Number(fechaIso.slice(0, 4))).get(fechaIso) ?? null;
}

export function diaSemana(fechaIso) {
  return new Date(`${fechaIso}T12:00:00Z`).getUTCDay();
}

/**
 * Próximo día de atención después de `fechaIso`: salta festivos y los días
 * de la semana en que no se atiende (por defecto, sábado y domingo).
 * @param {number[]} diasAtencion días de la semana con atención (0 = domingo)
 */
export function siguienteDiaHabil(fechaIso, diasAtencion = [1, 2, 3, 4, 5]) {
  let d = new Date(`${fechaIso}T12:00:00Z`);
  for (let i = 0; i < 30; i++) {
    d = masDias(d, 1);
    const f = iso(d);
    if (diasAtencion.includes(d.getUTCDay()) && !esFestivo(f)) return f;
  }
  return iso(masDias(new Date(`${fechaIso}T12:00:00Z`), 1));
}

/** ¿El día anterior de atención fue festivo? (la demanda suele subir después) */
export function vieneDeFestivo(fechaIso) {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  for (let i = 1; i <= 4; i++) {
    const prev = masDias(d, -i);
    const f = iso(prev);
    if (esFestivo(f)) return esFestivo(f);
    if (prev.getUTCDay() !== 0 && prev.getUTCDay() !== 6) return null;
  }
  return null;
}
