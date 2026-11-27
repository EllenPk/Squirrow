/**
 * Teoría de colas: modelo M/M/c (Erlang C).
 *
 * Convenciones:
 *   lambda  llegadas por hora
 *   mu      atenciones por hora de un asesor (60 / minutos promedio de atención)
 *   c       asesores atendiendo
 * Los tiempos que devuelven estas funciones están en minutos.
 */

/** Probabilidad de que un cliente tenga que esperar (fórmula de Erlang C). */
export function probEspera(c, carga) {
  if (carga <= 0) return 0;
  if (c <= 0 || carga >= c) return 1;
  // Erlang B por recurrencia, numéricamente estable para c grandes.
  let b = 1;
  for (let k = 1; k <= c; k++) b = (carga * b) / (k + carga * b);
  return b / (1 - (carga / c) * (1 - b));
}

/** Espera promedio en cola, en minutos. Infinito si la oficina no da abasto. */
export function esperaMediaMin(lambda, mu, c) {
  if (lambda <= 0) return 0;
  if (c <= 0 || lambda >= c * mu) return Infinity;
  return (probEspera(c, lambda / mu) / (c * mu - lambda)) * 60;
}

/** Fracción de clientes que espera menos de `tMin` minutos. */
export function nivelServicio(lambda, mu, c, tMin) {
  if (lambda <= 0) return 1;
  if (c <= 0 || lambda >= c * mu) return 0;
  const pw = probEspera(c, lambda / mu);
  return 1 - pw * Math.exp(-(c * mu - lambda) * (tMin / 60));
}

/** Mínimo de asesores para que la espera promedio no pase de `metaMin`. */
export function asesoresNecesarios(lambda, mu, metaMin, maximo = 60) {
  if (lambda <= 0) return 0;
  for (let c = Math.max(1, Math.floor(lambda / mu)); c <= maximo; c++) {
    if (esperaMediaMin(lambda, mu, c) <= metaMin) return c;
  }
  return maximo;
}

/**
 * Llegadas por hora que una oficina puede absorber con `c` asesores
 * sin pasar de la meta de espera. Se usa para saber cuánta demanda
 * conviene mover a otra franja.
 */
export function llegadasAdmisibles(mu, c, metaMin) {
  if (c <= 0) return 0;
  let lo = 0;
  let hi = c * mu;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (esperaMediaMin(mid, mu, c) <= metaMin) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Fila acumulada al iniciar cada franja (modelo de fluido).
 * Cuando llegan más clientes de los que se alcanzan a atender, la diferencia
 * queda esperando y pasa a la franja siguiente.
 */
export function filaPorFranja(lambda, mu, c) {
  const fila = [];
  let q = 0;
  for (let h = 0; h < lambda.length; h++) {
    fila.push(q);
    q = Math.max(0, q + lambda[h] - c[h] * mu);
  }
  return fila;
}

/**
 * Minutos totales de espera de un día en una oficina.
 *
 * Combina dos efectos:
 *  - Arrastre de fila (fluido): si en una franja llegan más clientes de los
 *    que se atienden, la fila crece y se hereda a la franja siguiente.
 *  - Espera aleatoria (Erlang C, con tope): la que existe aunque en promedio
 *    alcance la capacidad. En una franja desbordada vale el tope.
 * A diferencia de evaluar cada hora por separado, esto ve que la fila de las
 * 8 a. m. todavía está ahí a las 11 a. m. Es una estimación para comparar
 * planes entre sí; la cifra precisa la da el simulador. Por construcción,
 * agregar un asesor en cualquier franja nunca aumenta el costo.
 */
export function costoDia(lambda, mu, c, { esperaMaxMin = 120 } = {}) {
  let q = 0;
  let clienteHoras = 0;
  let minutos = 0;
  for (let h = 0; h < lambda.length; h++) {
    const neto = lambda[h] - c[h] * mu;
    if (neto >= 0) {
      clienteHoras += q + neto / 2;
      q += neto;
    } else {
      const r = -neto;
      const t = q > 0 ? Math.min(1, q / r) : 0; // fracción de la hora hasta vaciar la fila
      clienteHoras += q * t - (r * t * t) / 2;
      q = Math.max(0, q - r);
    }
    if (lambda[h] > 0) {
      const w = esperaMediaMin(lambda[h], mu, c[h]);
      minutos += lambda[h] * (Number.isFinite(w) ? Math.min(w, esperaMaxMin) : esperaMaxMin);
    }
  }
  // La fila que queda al final de la última franja se atiende después del cierre.
  const capFinal = c[c.length - 1] * mu;
  if (q > 0) clienteHoras += capFinal > 0 ? (q * q) / (2 * capFinal) : q * 10;
  return clienteHoras * 60 + minutos;
}

/**
 * Costo de una franja para el optimizador: minutos totales de espera que
 * genera (llegadas x espera promedio). Cuando la franja está saturada la
 * fórmula de Erlang da infinito; en ese caso se usa una penalización
 * creciente con la saturación, para que el optimizador siga distinguiendo
 * entre "muy saturada" y "un poco saturada".
 */
export function costoFranja(lambda, mu, c) {
  if (lambda <= 0) return 0;
  const w = esperaMediaMin(lambda, mu, c);
  if (Number.isFinite(w)) return lambda * Math.min(w, 240);
  const rho = c > 0 ? lambda / (c * mu) : 3;
  return lambda * (240 + 300 * (rho - 1));
}
