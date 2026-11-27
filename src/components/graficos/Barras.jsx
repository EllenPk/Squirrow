'use client';
import { useState } from 'react';
import { Leyenda, TablaOculta, Tooltip, marcas, rutaBarra, saltoEtiquetas, useAncho } from './base.jsx';
import { num } from '../../lib/formato.js';

/**
 * Barras verticales agrupadas.
 * @param {string[]} categorias
 * @param {{id:string, nombre:string, color:string, valores:number[]}[]} series
 * @param {boolean} [etiquetas] muestra el valor encima de cada barra (solo con pocas barras)
 */
export default function Barras({ categorias, series, alto = 220, formato = (v) => num(v), etiquetas = false, titulo = 'Datos del gráfico', unidad = '' }) {
  const [ref, ancho] = useAncho();
  const [hover, setHover] = useState(null);
  const m = { izq: 40, der: 8, arr: etiquetas ? 22 : 10, aba: 26 };
  const w = ancho - m.izq - m.der;
  const h = alto - m.arr - m.aba;
  const max = Math.max(1, ...series.flatMap((s) => s.valores.filter(Number.isFinite)));
  const ys = marcas(max);
  const tope = ys[ys.length - 1];
  const y = (v) => m.arr + h - (v / tope) * h;
  const banda = w / categorias.length;
  const huecoGrupo = Math.min(banda * 0.28, 24);
  const separacion = 2;
  const anchoBarra = Math.max(2, (banda - huecoGrupo - separacion * (series.length - 1)) / series.length);
  const saltoEtiqueta = saltoEtiquetas(categorias, banda);

  return (
    <div className="grafico" ref={ref}>
      <Leyenda series={series} />
      <svg width={ancho} height={alto} role="img" aria-label={titulo}>
        {ys.map((v) => (
          <g key={v}>
            <line className={v === 0 ? 'eje-linea' : 'rejilla-linea'} x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} />
            <text x={m.izq - 6} y={y(v)} dy="0.32em" textAnchor="end">{formato(v)}</text>
          </g>
        ))}
        {categorias.map((c, i) => {
          const x0 = m.izq + i * banda + huecoGrupo / 2;
          return (
            <g key={c}>
              {hover === i && <rect x={m.izq + i * banda} y={m.arr} width={banda} height={h} fill="var(--surface-2)" />}
              {series.map((s, k) => {
                const v = s.valores[i];
                if (!Number.isFinite(v) || v <= 0) return null;
                const x = x0 + k * (anchoBarra + separacion);
                return (
                  <g key={s.id}>
                    <path d={rutaBarra(x, y(v), anchoBarra, y(0) - y(v))} fill={s.color} />
                    {etiquetas && (
                      <text className="etiqueta-dato" x={x + anchoBarra / 2} y={y(v) - 6} textAnchor="middle">{formato(v)}</text>
                    )}
                  </g>
                );
              })}
              {i % saltoEtiqueta === 0 && (
                <text x={m.izq + i * banda + banda / 2} y={alto - 8} textAnchor="middle">{c}</text>
              )}
              <rect
                className="zona-hover"
                x={m.izq + i * banda}
                y={m.arr}
                width={banda}
                height={h + m.aba}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <Tooltip
          x={m.izq + hover * banda + banda}
          y={m.arr}
          ancho={ancho}
          titulo={categorias[hover]}
          filas={series.map((s) => ({ nombre: s.nombre, color: s.color, valor: `${formato(s.valores[hover])}${unidad}` }))}
        />
      )}
      <TablaOculta
        titulo={titulo}
        columnas={['', ...series.map((s) => s.nombre)]}
        filas={categorias.map((c, i) => [c, ...series.map((s) => formato(s.valores[i]))])}
      />
    </div>
  );
}
