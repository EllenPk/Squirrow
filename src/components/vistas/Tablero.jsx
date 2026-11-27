'use client';
import { useMemo, useState } from 'react';
import MapaCalor, { LeyendaRampa } from '../graficos/MapaCalor.jsx';
import { Estado, Kpi, Segmentado, clasificar } from '../ui.jsx';
import { etiquetaHora, fechaLarga, nombreReferencia, num, pct, suma } from '../../lib/formato.js';
import { impactoOficina, resumenOficina, textoPlanCompleto } from '../../lib/plan-texto.js';

export default function Tablero({ datos, ev, fecha, meta, apoyos, citas, onOficina }) {
  const [escenario, setEscenario] = useState('agenda');
  const [copiado, setCopiado] = useState(null);
  const ref = nombreReferencia(ev, { minuscula: true });
  const columnas = datos.horas.map((_, h) => etiquetaHora(h));
  const t = ev.totales;

  const previsto = suma(ev.oficinas.map((o) => suma(o.plan.lambda)));
  const real = suma(ev.oficinas.map((o) => o.resultados.hoy.turnos));

  const filas = useMemo(
    () =>
      [...ev.oficinas]
        .sort((a, b) => b.resultados.hoy.horasCliente - a.resultados.hoy.horasCliente)
        .map((o) => ({
          id: o.id,
          nombre: o.nombre,
          valores: o.resultados[escenario].esperaPorHora,
          extra: <Estado tipo={clasificar(o.resultados[escenario].esperaMedia, meta)} />,
        })),
    [ev, escenario, meta],
  );

  const abiertas = useMemo(() => {
    const { ini, fin } = ev.oficinas[0].plan.malla.ventana;
    return datos.horas.map((_, h) => h >= ini && h <= fin);
  }, [ev, datos]);

  const acciones = useMemo(
    () =>
      ev.oficinas
        .map((o) => ({ o, impacto: impactoOficina(o) }))
        .filter((a) => a.impacto > 1)
        .sort((a, b) => b.impacto - a.impacto),
    [ev],
  );

  async function copiar() {
    const texto = textoPlanCompleto(ev, apoyos, citas, fechaLarga(fecha));
    let ok = false;
    try {
      await navigator.clipboard.writeText(texto);
      ok = true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = texto;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        area.remove();
      } catch {
        ok = false;
      }
    }
    setCopiado(ok ? 'ok' : 'error');
    setTimeout(() => setCopiado(null), 2500);
  }

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>{ev.futuro ? 'Plan para el' : 'Plan del'} {fechaLarga(fecha)}</h1>
          <p>
            {ev.futuro
              ? 'Squirrow armó este plan con todos los datos cargados. Las cifras comparan la operación habitual de ese día de la semana (mediana de las últimas semanas, misma gente) con lo que se espera siguiendo el plan, simuladas con la demanda pronosticada.'
              : 'Squirrow armó este plan con los datos hasta el día anterior, como lo haría la tarde antes. Las cifras comparan cómo se operó ese día con lo que habría pasado siguiendo el plan, simuladas con las llegadas reales y la misma gente.'}
          </p>
        </div>
        <button type="button" className="boton" onClick={copiar}>
          {copiado === 'ok' ? 'Plan copiado' : copiado === 'error' ? 'No se pudo copiar' : 'Copiar plan'}
        </button>
      </div>

      <section className="kpis" aria-label="Resumen del día">
        <Kpi
          titulo="Demanda prevista"
          valor={previsto}
          unidad="visitas"
          pie={ev.futuro ? <>Pronóstico para {datos.oficinas.length} oficinas</> : <>Llegaron {num(real)} · error {pct(Math.abs(previsto / real - 1))}</>}
        />
        <Kpi titulo="Horas de espera de clientes" valor={t.agenda.horasCliente} unidad="h" antes={t.hoy.horasCliente} referencia={ref} />
        <Kpi titulo="Se fueron sin ser atendidos" valor={t.agenda.abandonos} unidad="clientes" antes={t.hoy.abandonos} referencia={ref} />
        <Kpi titulo="Espera promedio" valor={t.agenda.esperaMedia} unidad="min" antes={t.hoy.esperaMedia} referencia={ref} />
      </section>

      <div className="rejilla r-principal">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Espera promedio por oficina y hora</h2>
              <p>Minutos, por hora de llegada del cliente. Toque una oficina para ver su plan.</p>
            </div>
            <Segmentado
              etiqueta="Escenario"
              valor={escenario}
              onCambio={setEscenario}
              opciones={[{ id: 'hoy', nombre: nombreReferencia(ev) }, { id: 'agenda', nombre: 'Con Squirrow' }]}
            />
          </div>
          <MapaCalor filas={filas} columnas={columnas} max={90} abiertas={abiertas} onElegir={onOficina} titulo="Espera promedio por oficina y hora" />
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
            <LeyendaRampa max={90} />
            <span className="nota-chica">Estado según la espera promedio del día frente a la meta de {meta} min.</span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Qué hacer en cada oficina</h2>
              <p>Ordenadas por horas de espera que se evitan.</p>
            </div>
          </div>
          <div className="acciones">
            {acciones.slice(0, 8).map(({ o, impacto }) => (
              <div className="accion" key={o.id}>
                <span className="accion-titulo">
                  <a href="#oficina" onClick={(e) => { e.preventDefault(); onOficina(o.id); }}>{o.nombre}</a>
                </span>
                <span className="accion-impacto">−{num(impacto)} h de espera</span>
                <span className="accion-texto">{resumenOficina(o, apoyos)}</span>
              </div>
            ))}
            {acciones.length === 0 && <p className="nota">Con los supuestos actuales el plan no cambia nada relevante este día.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
