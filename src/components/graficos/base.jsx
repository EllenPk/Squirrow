'use client';
import { useEffect, useRef, useState } from 'react';

/** Ancho real del contenedor, para dibujar en píxeles y no escalar el texto. */
export function useAncho(inicial = 640) {
  const ref = useRef(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setAncho(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho];
}

/** Marcas "redondas" del eje: 0, 10, 20… o 0, 25, 50… */
export function marcas(max, n = 4) {
  if (!(max > 0)) return [0, 1];
  const paso0 = max / n;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const norm = paso0 / mag;
  const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const tope = Math.ceil(max / paso - 1e-9) * paso;
  const out = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

export function Leyenda({ series }) {
  if (!series || series.length < 2) return null;
  return (
    <div className="leyenda" aria-hidden="true">
      {series.map((s) => (
        <span key={s.id}>
          <i className={s.tipo === 'linea' ? (s.guiones ? 'linea guiones' : 'linea') : ''} style={{ background: s.color, borderColor: s.color }} />
          {s.nombre}
        </span>
      ))}
    </div>
  );
}

export function Tooltip({ x, y, ancho, titulo, filas }) {
  if (x == null) return null;
  const izquierda = Math.min(Math.max(x + 12, 0), Math.max(0, ancho - 190));
  return (
    <div className="tooltip" style={{ left: izquierda, top: Math.max(0, y - 10) }} role="status">
      <div className="tooltip-titulo">{titulo}</div>
      {filas.map((f) => (
        <div className="tooltip-fila" key={f.nombre}>
          <span>
            {f.color && <i style={{ background: f.color }} />}
            {f.nombre}
          </span>
          <b>{f.valor}</b>
        </div>
      ))}
    </div>
  );
}

/** Cada cuántas categorías poner etiqueta para que no se pisen. */
export function saltoEtiquetas(categorias, paso, pxPorCaracter = 6.4) {
  const largo = Math.max(...categorias.map((c) => String(c).length)) * pxPorCaracter + 10;
  return Math.max(1, Math.ceil(largo / Math.max(paso, 1)));
}

/** Barra con las esquinas de arriba redondeadas (4 px) y la base plana sobre el eje. */
export function rutaBarra(x, y, w, h, r = 4) {
  if (h <= 0 || w <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** Tabla accesible con los mismos datos del gráfico, oculta a la vista. */
export function TablaOculta({ titulo, columnas, filas }) {
  return (
    <div style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>
    <table>
      <caption>{titulo}</caption>
      <thead>
        <tr>{columnas.map((c) => <th key={c}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i}>{f.map((v, j) => <td key={j}>{v}</td>)}</tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
