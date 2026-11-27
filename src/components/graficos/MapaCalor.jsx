'use client';
import { useState } from 'react';
import { num } from '../../lib/formato.js';

const PASOS = 13;

/** Paso de la rampa secuencial (0 a 12) para un valor entre 0 y `max`. */
export function pasoRampa(v, max) {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.max(1, Math.min(PASOS - 1, Math.round((v / max) * (PASOS - 1))));
}

export function LeyendaRampa({ max, unidad = 'min' }) {
  return (
    <div className="leyenda-rampa">
      <span>0</span>
      <span className="rampa" aria-hidden="true">
        {Array.from({ length: PASOS }, (_, i) => <span key={i} style={{ background: `var(--seq-${i})` }} />)}
      </span>
      <span>{num(max)}+ {unidad}</span>
    </div>
  );
}

/**
 * Mapa de calor de filas (oficinas) por columnas (franjas).
 * @param {{id, nombre, valores:(number|null)[], extra?:React.ReactNode}[]} filas
 * @param {boolean[]} abiertas franjas en que la oficina atiende
 */
export default function MapaCalor({ filas, columnas, max = 90, abiertas, onElegir, formato = (v) => num(v), titulo }) {
  const [hover, setHover] = useState(null);
  return (
    <div className="calor-envoltura">
      <div className="calor" role="table" aria-label={titulo}>
        <div role="row" style={{ display: 'contents' }}>
          <div className="calor-cab" role="columnheader" style={{ textAlign: 'left' }}>Oficina</div>
          {columnas.map((c) => <div key={c} className="calor-cab" role="columnheader">{c}</div>)}
        </div>
        {filas.map((f) => (
          <div role="row" key={f.id} style={{ display: 'contents' }}>
            <button type="button" className="calor-fila" role="rowheader" onClick={() => onElegir?.(f.id)} title={`Ver ${f.nombre}`}>
              <span className="calor-nombre">{f.nombre}</span>
              {f.extra}
            </button>
            {f.valores.map((v, h) => {
              const cerrada = abiertas && !abiertas[h];
              const paso = pasoRampa(v, max);
              const activo = hover && hover[0] === f.id && hover[1] === h;
              return (
                <div
                  key={h}
                  role="cell"
                  className={`calor-celda${cerrada ? ' cerrado' : ''}${paso >= 8 ? ' alto' : ''}`}
                  style={cerrada ? undefined : { background: `var(--seq-${paso})`, outline: activo ? '2px solid var(--ink)' : undefined }}
                  onMouseEnter={() => setHover([f.id, h])}
                  onMouseLeave={() => setHover(null)}
                  title={cerrada ? `${f.nombre}, ${columnas[h]}: cerrado` : `${f.nombre}, ${columnas[h]}: ${Number.isFinite(v) ? formato(v) + ' min' : 'sin clientes'}`}
                >
                  {cerrada ? '' : Number.isFinite(v) ? formato(v) : '·'}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
