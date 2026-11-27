'use client';
import { useMemo, useState } from 'react';
import { Logo } from '../ui.jsx';
import { etiquetaHora, num } from '../../lib/formato.js';

/**
 * Maqueta del canal del cliente: una página web liviana y avisos por
 * WhatsApp. No es una app para descargar.
 */
export default function Cliente({ datos, ev }) {
  const ordenadas = useMemo(() => [...ev.oficinas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [ev]);
  const [oficinaId, setOficinaId] = useState('cartagena');
  const [hora, setHora] = useState(1);
  const [eleccion, setEleccion] = useState(null);
  const o = ev.oficinas.find((x) => x.id === oficinaId) ?? ev.oficinas[0];
  const { ini, fin } = o.plan.malla.ventana;
  const esperas = o.resultados.agenda.esperaPorHora;
  const ahora = esperas[hora];
  const opciones = esperas
    .map((e, h) => ({ h, e }))
    .filter((x) => x.h > hora && x.h <= fin && x.h >= ini && Number.isFinite(x.e) && o.plan.capacidad[x.h] > 0)
    .sort((a, b) => a.e - b.e)
    .slice(0, 3)
    .sort((a, b) => a.h - b.h);
  const turno = `${o.nombre.slice(0, 1).toUpperCase()}-${String(40 + hora * 7).padStart(3, '0')}`;

  let mensaje = null;
  if (eleccion === 'remoto') {
    mensaje = `Tu turno en la oficina de ${o.nombre} es el ${turno}. Hay ${Math.max(1, Math.round((ahora ?? 0) / 4))} personas antes que tú. Te escribimos cuando falten 15 minutos, no necesitas esperar en la sala.`;
  } else if (typeof eleccion === 'number') {
    mensaje = `Tu cita en la oficina de ${o.nombre} quedó para hoy a las ${etiquetaHora(eleccion)}. Llega 5 minutos antes y presenta este mensaje en el atril. Si no puedes asistir, responde CANCELAR.`;
  }

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>Vista del cliente</h1>
          <p>
            Maqueta de cómo vería el cliente lo que Squirrow sabe: cuánto va a esperar y en qué horas le conviene ir. Es una página
            web liviana con avisos por WhatsApp; no hay que instalar nada.
          </p>
        </div>
      </div>

      <div className="cliente-lienzo">
        <div className="telefono" aria-label="Maqueta de la pantalla del cliente">
          <div className="telefono-pantalla">
            <div className="telefono-cab"><Logo tamano={22} /> Turnos en oficina</div>

            <label className="control" htmlFor="c-oficina" style={{ justifyContent: 'space-between' }}>
              Oficina
              <select id="c-oficina" value={oficinaId} onChange={(e) => { setOficinaId(e.target.value); setEleccion(null); }}>
                {ordenadas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </label>

            <div className="tarjeta-cliente">
              <span className="nota-chica">Si llegas a las {etiquetaHora(hora)}, la espera estimada es</span>
              <span className="espera-grande">{Number.isFinite(ahora) ? `${num(ahora)} min` : 'sin fila'}</span>
              <button type="button" className="boton boton-primario" onClick={() => setEleccion('remoto')}>Tomar turno sin hacer fila</button>
            </div>

            <div className="tarjeta-cliente">
              <span style={{ fontWeight: 600, fontSize: 'var(--t-sm)' }}>Mejores horas para ir hoy</span>
              {opciones.length === 0 && <span className="nota-chica">No quedan horas disponibles hoy.</span>}
              {opciones.map((x) => (
                <button key={x.h} type="button" className="franja-opcion" aria-pressed={eleccion === x.h} onClick={() => setEleccion(x.h)}>
                  <span>Cita a las {etiquetaHora(x.h)}</span>
                  <span className="num">≈ {num(x.e)} min</span>
                </button>
              ))}
            </div>

            {mensaje && (
              <div className="burbuja" role="status">
                <div className="burbuja-de">WhatsApp · Squirrow</div>
                {mensaje}
              </div>
            )}
          </div>
        </div>

        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="deslizador">
            <div className="deslizador-cab">
              <label htmlFor="c-hora">Hora en que el cliente abre la página</label>
              <output htmlFor="c-hora">{etiquetaHora(hora)}</output>
            </div>
            <input id="c-hora" type="range" min={ini} max={Math.max(ini, fin - 1)} step={1} value={hora} onChange={(e) => { setHora(Number(e.target.value)); setEleccion(null); }} />
          </div>
          <div>
            <h2>Por qué una página y WhatsApp, y no una app</h2>
            <ul className="lista-simple" style={{ marginTop: 8 }}>
              <li>Nadie instala una app para un trámite que hace dos veces al año.</li>
              <li>Quien más sufre la espera, por ejemplo los adultos mayores, es quien menos instalaría una app. WhatsApp ya lo tienen todos.</li>
              <li>La espera estimada sale del mismo plan que ve el coordinador, así que el cliente y la oficina miran el mismo número.</li>
              <li>Cada cita que se toma aquí es una visita que sale de la hora pico: es el paso 3 del plan.</li>
            </ul>
          </div>
          <p className="nota">
            En el prototipo las esperas vienen de la simulación del día con el plan de Squirrow. En operación vendrían de la fila real del
            Digiturno en ese momento.
          </p>
        </section>
      </div>
    </>
  );
}
