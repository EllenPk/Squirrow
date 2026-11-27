'use client';
import { useState } from 'react';
import { Leyenda, TablaOculta, Tooltip, marcas, saltoEtiquetas, useAncho } from './base.jsx';
import { num } from '../../lib/formato.js';

/**
 * Líneas con puntos y guía vertical al pasar el cursor.
 * @param {{id, nombre, color, valores:(number|null)[], guiones?:boolean}[]} series
 */
export default function Lineas({ categorias, series, alto = 220, formato = (v) => num(v), titulo = 'Datos del gráfico', unidad = '', maxY }) {
  const [ref, ancho] = useAncho();
  const [hover, setHover] = useState(null);
  const m = { izq: 40, der: 12, arr: 10, aba: 26 };
  const w = ancho - m.izq - m.der;
  const h = alto - m.arr - m.aba;
  const valores = series.flatMap((s) => s.valores.filter((v) => Number.isFinite(v)));
  const ys = marcas(Math.max(1, maxY ?? 0, ...valores));
  const tope = ys[ys.length - 1];
  const paso = categorias.length > 1 ? w / (categorias.length - 1) : 0;
  const x = (i) => m.izq + i * paso;
  const y = (v) => m.arr + h - (Math.min(v, tope) / tope) * h;
  const saltoEtiqueta = saltoEtiquetas(categorias, paso);

  const tramos = (vals) => {
    const out = [];
    let actual = [];
    vals.forEach((v, i) => {
      if (Number.isFinite(v)) actual.push([x(i), y(v)]);
      else if (actual.length) { out.push(actual); actual = []; }
    });
    if (actual.length) out.push(actual);
    return out;
  };

  return (
    <div className="grafico" ref={ref}>
      <Leyenda series={series.map((s) => ({ ...s, tipo: 'linea' }))} />
      <svg width={ancho} height={alto} role="img" aria-label={titulo}>
        {ys.map((v) => (
          <g key={v}>
            <line className={v === 0 ? 'eje-linea' : 'rejilla-linea'} x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} />
            <text x={m.izq - 6} y={y(v)} dy="0.32em" textAnchor="end">{formato(v)}</text>
          </g>
        ))}
        {categorias.map((c, i) => (i % saltoEtiqueta === 0 ? (
          <text key={c} x={x(i)} y={alto - 8} textAnchor="middle">{c}</text>
        ) : null))}
        {hover != null && <line className="guia" x1={x(hover)} x2={x(hover)} y1={m.arr} y2={m.arr + h} />}
        {series.map((s) => (
          <g key={s.id}>
            {tramos(s.valores).map((t, k) => (
              <polyline
                key={k}
                points={t.map((p) => p.join(',')).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.guiones ? '5 4' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {s.valores.map((v, i) => (Number.isFinite(v) ? (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v)}
                r={hover === i ? 5 : 3.5}
                fill={s.guiones ? 'var(--surface)' : s.color}
                stroke={s.guiones ? s.color : 'var(--surface)'}
                strokeWidth={s.guiones ? 2 : 1.5}
              />
            ) : null))}
          </g>
        ))}
        {categorias.map((c, i) => (
          <rect
            key={c}
            className="zona-hover"
            x={x(i) - paso / 2}
            y={m.arr}
            width={Math.max(paso, 16)}
            height={h + m.aba}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover != null && (
        <Tooltip
          x={x(hover)}
          y={m.arr}
          ancho={ancho}
          titulo={categorias[hover]}
          filas={series.map((s) => ({
            nombre: s.nombre,
            color: s.color,
            valor: Number.isFinite(s.valores[hover]) ? `${formato(s.valores[hover])}${unidad}` : '—',
          }))}
        />
      )}
      <TablaOculta
        titulo={titulo}
        columnas={['', ...series.map((s) => s.nombre)]}
        filas={categorias.map((c, i) => [c, ...series.map((s) => (Number.isFinite(s.valores[i]) ? formato(s.valores[i]) : '—'))])}
      />
    </div>
  );
}
