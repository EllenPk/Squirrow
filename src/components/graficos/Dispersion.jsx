'use client';
import { useState } from 'react';
import { TablaOculta, Tooltip, marcas, useAncho } from './base.jsx';
import { num } from '../../lib/formato.js';

/**
 * Dispersión de real (x) contra simulado (y), con la diagonal y = x:
 * los puntos sobre la diagonal son aciertos perfectos.
 */
export default function Dispersion({ puntos, alto = 320, ejeX, ejeY, titulo = 'Datos del gráfico', color = 'var(--serie-squirrow)' }) {
  const [ref, ancho] = useAncho();
  const [hover, setHover] = useState(null);
  const m = { izq: 44, der: 12, arr: 10, aba: 40 };
  const lado = Math.min(ancho - m.izq - m.der, alto - m.arr - m.aba);
  const max = Math.max(1, ...puntos.flatMap((p) => [p.x, p.y]));
  const ts = marcas(max);
  const tope = ts[ts.length - 1];
  const sx = (v) => m.izq + (v / tope) * lado;
  const sy = (v) => m.arr + lado - (v / tope) * lado;
  const p = hover != null ? puntos[hover] : null;

  return (
    <div className="grafico" ref={ref}>
      <svg width={ancho} height={lado + m.arr + m.aba} role="img" aria-label={titulo}>
        {ts.map((v) => (
          <g key={v}>
            <line className="rejilla-linea" x1={m.izq} x2={m.izq + lado} y1={sy(v)} y2={sy(v)} />
            <line className="rejilla-linea" x1={sx(v)} x2={sx(v)} y1={m.arr} y2={m.arr + lado} />
            <text x={m.izq - 6} y={sy(v)} dy="0.32em" textAnchor="end">{num(v)}</text>
            <text x={sx(v)} y={m.arr + lado + 16} textAnchor="middle">{num(v)}</text>
          </g>
        ))}
        <line x1={sx(0)} y1={sy(0)} x2={sx(tope)} y2={sy(tope)} stroke="var(--line-2)" strokeDasharray="4 4" />
        <text x={m.izq + lado / 2} y={m.arr + lado + 34} textAnchor="middle">{ejeX}</text>
        <text transform={`translate(12 ${m.arr + lado / 2}) rotate(-90)`} textAnchor="middle">{ejeY}</text>
        {puntos.map((pt, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={sx(pt.x)} cy={sy(pt.y)} r={hover === i ? 6 : 4.5} fill={color} fillOpacity={0.75} stroke="var(--surface)" strokeWidth={1.5} />
            <circle cx={sx(pt.x)} cy={sy(pt.y)} r={10} fill="transparent" />
          </g>
        ))}
      </svg>
      {p && (
        <Tooltip
          x={sx(p.x)}
          y={sy(p.y)}
          ancho={ancho}
          titulo={p.etiqueta}
          filas={[
            { nombre: ejeX, valor: `${num(p.x, 1)} min` },
            { nombre: ejeY, valor: `${num(p.y, 1)} min` },
          ]}
        />
      )}
      <TablaOculta titulo={titulo} columnas={['Caso', ejeX, ejeY]} filas={puntos.map((pt) => [pt.etiqueta, num(pt.x, 1), num(pt.y, 1)])} />
    </div>
  );
}
