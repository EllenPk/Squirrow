/** Utilidades de formato para la interfaz (es-CO). */

export const HORA_APERTURA = 7;

export const etiquetaHora = (franja) => `${HORA_APERTURA + franja}:00`;

export function rangoHoras(desde, hasta) {
  return `${etiquetaHora(desde)} a ${HORA_APERTURA + hasta + 1}:00`;
}

export function num(x, decimales = 0) {
  if (x == null || !Number.isFinite(x)) return '—';
  return x.toLocaleString('es-CO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

export const pct = (x, decimales = 0) => (x == null || !Number.isFinite(x) ? '—' : `${num(x * 100, decimales)} %`);

export const minutos = (x) => (x == null || !Number.isFinite(x) ? '—' : `${num(x)} min`);

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-05-26" -> "martes 26 de mayo" (sin depender de la zona horaria). */
export function fechaLarga(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return `${DIAS[dow]} ${d} de ${MESES[m - 1]}`;
}

export function fechaCorta(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return `${DIAS[dow].slice(0, 3)} ${d} ${MESES[m - 1].slice(0, 3)}`;
}

/** Agrupa franjas consecutivas: [0,1,2,5] -> [[0,2],[5,5]] */
export function agruparFranjas(franjas) {
  const orden = [...new Set(franjas)].sort((a, b) => a - b);
  const grupos = [];
  for (const f of orden) {
    const ult = grupos[grupos.length - 1];
    if (ult && f === ult[1] + 1) ult[1] = f;
    else grupos.push([f, f]);
  }
  return grupos;
}

export function textoFranjas(franjas) {
  const g = agruparFranjas(franjas).map(([a, b]) => rangoHoras(a, b));
  if (g.length <= 1) return g[0] ?? '';
  return `${g.slice(0, -1).join(', ')} y ${g[g.length - 1]}`;
}

export const suma = (xs) => xs.reduce((s, x) => s + x, 0);

/** "del 4 al 22 de mayo de 2026", "del 20 de abril al 22 de mayo de 2026" */
export function rangoFechas(desde, hasta) {
  const [a1, m1, d1] = desde.split('-').map(Number);
  const [a2, m2, d2] = hasta.split('-').map(Number);
  if (desde === hasta) return `el ${d1} de ${MESES[m1 - 1]} de ${a1}`;
  if (a1 === a2 && m1 === m2) return `del ${d1} al ${d2} de ${MESES[m1 - 1]} de ${a1}`;
  if (a1 === a2) return `del ${d1} de ${MESES[m1 - 1]} al ${d2} de ${MESES[m2 - 1]} de ${a1}`;
  return `del ${d1} de ${MESES[m1 - 1]} de ${a1} al ${d2} de ${MESES[m2 - 1]} de ${a2}`;
}

/** Nombre de la referencia con la que se compara el plan. */
export function nombreReferencia(ev, { minuscula = false } = {}) {
  const t = ev?.futuro ? 'Operación habitual' : 'Como se operó';
  return minuscula ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

/** Fracción de visitas que hoy llegan con cita agendada. */
export function fraccionAgendadaHoy(datos) {
  const ag = datos.oficinas.reduce((s, o) => s + (o.agendados ?? 0), 0);
  return datos.meta.turnos ? ag / datos.meta.turnos : 0;
}
