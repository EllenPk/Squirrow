'use client';
import { LOGO_PNG } from './logo-datos.js';
import { num, pct } from '../lib/formato.js';

/** Marca de Squirrow: una ardilla geométrica con la cola enroscada. */
/** Logo de Squirrow: la ardilla del equipo en azul y verde. */
export function Logo({ tamano = 32 }) {
  return <img src={LOGO_PNG} width={tamano} height={tamano} alt="" style={{ display: 'block' }} />;
}

const ESTADOS = {
  bien: { texto: 'En meta', color: 'var(--good)', icono: (c) => <circle cx="6" cy="6" r="5" fill={c} /> },
  vigilar: { texto: 'Vigilar', color: 'var(--warn)', icono: (c) => <path d="M6 1L11.2 10.5H0.8Z" fill={c} /> },
  critica: { texto: 'Crítica', color: 'var(--crit)', icono: (c) => <rect x="1.5" y="1.5" width="9" height="9" rx="1" fill={c} /> },
};

export function clasificar(espera, meta) {
  if (!Number.isFinite(espera) || espera <= meta) return 'bien';
  if (espera <= 2 * meta) return 'vigilar';
  return 'critica';
}

/** Estado con ícono y etiqueta: el color nunca va solo. */
export function Estado({ tipo }) {
  const e = ESTADOS[tipo];
  return (
    <span className="estado">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">{e.icono(e.color)}</svg>
      {e.texto}
    </span>
  );
}

/** Indicador con comparación contra la referencia (como se operó, u operación habitual). */
export function Kpi({ titulo, valor, unidad, antes, decimales = 0, pie, menorEsMejor = true, referencia = 'como se operó' }) {
  let delta = null;
  if (antes != null && Number.isFinite(antes) && antes > 0) {
    const cambio = valor / antes - 1;
    const mejora = menorEsMejor ? cambio < 0 : cambio > 0;
    delta = (
      <span className={`delta ${mejora ? 'baja' : 'sube'}`}>
        {cambio > 0 ? '+' : '−'}{pct(Math.abs(cambio))}
      </span>
    );
  }
  return (
    <div className="kpi">
      <span className="kpi-titulo">{titulo}</span>
      <span className="kpi-valor">
        {num(valor, decimales)}
        {unidad && <span className="kpi-unidad">{unidad}</span>}
      </span>
      <span className="kpi-pie">
        {antes != null ? (
          <>
            {delta} frente a {num(antes, decimales)} {unidad} {referencia}
          </>
        ) : (
          pie
        )}
      </span>
    </div>
  );
}

export function Contador({ valor, min = 0, max, onCambio, etiqueta, id }) {
  return (
    <span className="contador" role="group" aria-label={etiqueta}>
      <button type="button" onClick={() => onCambio(Math.max(min, valor - 1))} disabled={valor <= min} aria-label="Quitar uno">−</button>
      <output id={id} aria-live="polite">{valor}</output>
      <button type="button" onClick={() => onCambio(Math.min(max, valor + 1))} disabled={valor >= max} aria-label="Agregar uno">+</button>
    </span>
  );
}

export function Segmentado({ opciones, valor, onCambio, etiqueta }) {
  return (
    <div className="segmentado" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => onCambio(o.id)}>
          {o.nombre}
        </button>
      ))}
    </div>
  );
}
