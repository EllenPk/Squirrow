/**
 * Pronóstico de demanda por oficina y franja horaria.
 *
 * Modelo (multiplicativo):
 *   llegadas(oficina, día, hora) = total(día) x participación(oficina) x perfil(oficina, hora)
 *
 *   total(día)        nivel reciente del sistema x factor del día de la semana
 *   participación     peso de la oficina en las últimas semanas
 *   perfil            cómo se reparte la demanda de la oficina a lo largo del día
 *
 * Solo usa días anteriores al día pronosticado, igual que ocurriría en la
 * operación real: Squirrow pronostica mañana con lo que pasó hasta hoy.
 */

const suma = (xs) => xs.reduce((s, x) => s + x, 0);
const promedio = (xs) => (xs.length ? suma(xs) / xs.length : 0);

export function totalDia(datos, d) {
  return suma(datos.oficinas.map((o) => suma(o.dias[d].llegadas)));
}

/** Factor de cada día de la semana respecto al promedio, con los días de la historia. */
export function factoresDiaSemana(datos, historia) {
  const totales = historia.map((d) => totalDia(datos, d));
  const media = promedio(totales);
  const porDow = {};
  historia.forEach((d, i) => {
    const dow = datos.dias[d].dow;
    (porDow[dow] ??= []).push(totales[i]);
  });
  const factores = {};
  for (const dow of [1, 2, 3, 4, 5, 6]) {
    factores[dow] = porDow[dow] ? promedio(porDow[dow]) / media : 1;
  }
  return factores;
}

/**
 * Pronóstico para el día de índice `idx`. Si `idx` es igual al número de
 * días cargados, se pronostica el día siguiente a los datos: hay que indicar
 * su día de la semana en `dow`.
 * @returns {{ lambda: number[][], total: number, nivel: number, factorDia: number }}
 *   lambda[oficina][franja] = llegadas esperadas en esa hora
 */
export function pronosticarDia(datos, idx, { diasNivel = 5, diasParticipacion = 10, dow } = {}) {
  const dowObjetivo = dow ?? datos.dias[idx].dow;
  const historia = Array.from({ length: idx }, (_, i) => i);
  if (historia.length === 0) throw new Error('Se necesita al menos un día de historia');

  const factores = factoresDiaSemana(datos, historia);
  const recientes = historia.slice(-diasNivel);
  const nivel = promedio(recientes.map((d) => totalDia(datos, d) / factores[datos.dias[d].dow]));
  const factorDia = factores[dowObjetivo];
  const total = nivel * factorDia;

  const ventana = historia.slice(-diasParticipacion);
  const totalVentana = suma(ventana.map((d) => totalDia(datos, d)));

  // El perfil horario se toma de los días con el mismo día de la semana,
  // porque el horario cambia (los viernes se atiende solo hasta la 1 p. m.).
  const mismoDia = historia.filter((d) => datos.dias[d].dow === dowObjetivo);
  const baseHoraria = mismoDia.length ? mismoDia : historia;

  const lambda = datos.oficinas.map((o) => {
    const participacion = suma(ventana.map((d) => suma(o.dias[d].llegadas))) / totalVentana;
    let porHora = datos.horas.map((_, h) => suma(baseHoraria.map((d) => o.dias[d].llegadas[h])));
    if (suma(porHora) === 0) porHora = datos.horas.map((_, h) => suma(historia.map((d) => o.dias[d].llegadas[h])));
    const totalOf = suma(porHora) || 1;
    return porHora.map((x) => total * participacion * (x / totalOf));
  });

  return { lambda, total, nivel, factorDia, horario: horarioDia(datos, idx, 0.01, dowObjetivo) };
}

/**
 * Franjas de atención del día, deducidas de la historia del mismo día de la
 * semana: una franja está abierta si recibe al menos el 1 % de la demanda.
 * @returns {{ ini: number, fin: number }} índices de la primera y la última franja
 */
export function horarioDia(datos, idx, umbral = 0.01, dow = datos.dias[idx]?.dow) {
  const historia = Array.from({ length: idx }, (_, i) => i);
  const mismoDia = historia.filter((d) => datos.dias[d].dow === dow);
  const base = mismoDia.length ? mismoDia : historia;
  const porHora = datos.horas.map((_, h) => suma(base.map((d) => suma(datos.oficinas.map((o) => o.dias[d].llegadas[h])))));
  const total = suma(porHora) || 1;
  const abiertas = porHora.map((x, h) => (x / total >= umbral ? h : -1)).filter((h) => h >= 0);
  return { ini: abiertas[0] ?? 0, fin: abiertas[abiertas.length - 1] ?? datos.horas.length - 1 };
}

/** Referencia ingenua: lo mismo que pasó el mismo día de la semana anterior. */
export function pronosticoIngenuo(datos, idx) {
  const dow = datos.dias[idx].dow;
  let ref = -1;
  for (let d = idx - 1; d >= 0; d--) if (datos.dias[d].dow === dow) { ref = d; break; }
  if (ref < 0) ref = idx - 1;
  return { lambda: datos.oficinas.map((o) => [...o.dias[ref].llegadas]), referencia: ref };
}

/** Error absoluto ponderado: suma |real - previsto| / suma real. */
export function wape(reales, previstos) {
  const den = suma(reales);
  return den ? suma(reales.map((r, i) => Math.abs(r - previstos[i]))) / den : 0;
}

/**
 * Validación con origen móvil: para cada día desde `desde`, se pronostica con
 * los días anteriores y se compara con lo que pasó.
 */
export function evaluarPronosticos(datos, desde = 10) {
  const filas = [];
  const acum = { modelo: { dia: [[], []], oficina: [[], []], hora: [[], []] }, ingenuo: { dia: [[], []], oficina: [[], []], hora: [[], []] } };

  for (let d = desde; d < datos.dias.length; d++) {
    const real = datos.oficinas.map((o) => o.dias[d].llegadas);
    const mod = pronosticarDia(datos, d).lambda;
    const ing = pronosticoIngenuo(datos, d).lambda;
    const fila = { fecha: datos.dias[d].fecha, real: totalDia(datos, d) };

    for (const [nombre, prev] of [['modelo', mod], ['ingenuo', ing]]) {
      const a = acum[nombre];
      a.dia[0].push(fila.real);
      a.dia[1].push(suma(prev.map(suma)));
      real.forEach((r, o) => {
        a.oficina[0].push(suma(r));
        a.oficina[1].push(suma(prev[o]));
        r.forEach((x, h) => { a.hora[0].push(x); a.hora[1].push(prev[o][h]); });
      });
      fila[nombre] = Math.round(suma(prev.map(suma)));
    }
    filas.push(fila);
  }

  const resumen = (a) => ({
    errorDia: wape(...a.dia),
    errorOficinaDia: wape(...a.oficina),
    errorOficinaHora: wape(...a.hora),
  });
  return { dias: filas, modelo: resumen(acum.modelo), ingenuo: resumen(acum.ingenuo) };
}
