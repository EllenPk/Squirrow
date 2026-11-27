'use client';
import Barras from '../graficos/Barras.jsx';
import Lineas from '../graficos/Lineas.jsx';
import { Contador, Estado, Kpi, clasificar } from '../ui.jsx';
import { etiquetaHora, fechaLarga, nombreReferencia, num, suma } from '../../lib/formato.js';
import { textoMalla } from '../../lib/plan-texto.js';

export default function Oficina({ datos, ev, idx, fecha, meta, oficinaId, onOficina, ausencias, onAusencias, apoyos, citas }) {
  const o = ev.oficinas.find((x) => x.id === oficinaId) ?? ev.oficinas[0];
  const real = ev.futuro ? null : datos.oficinas.find((x) => x.id === o.id).dias[idx];
  const refNombre = nombreReferencia(ev);
  const ref = nombreReferencia(ev, { minuscula: true });
  const columnas = datos.horas.map((_, h) => etiquetaHora(h));
  const r = o.resultados;
  const pl = o.plan;
  const recibe = apoyos.filter((a) => a.a === o.id);
  const presta = apoyos.filter((a) => a.de === o.id);
  const cita = citas.find((c) => c.id === o.id);
  const ausentes = ausencias[o.id] ?? 0;

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>{o.nombre}</h1>
          <p>{fechaLarga(fecha)} · {o.insumos.personasReal} asesores {ev.futuro ? 'habituales ese día de la semana' : 'ese día'} · horario {etiquetaHora(pl.malla.ventana.ini)} a {pl.malla.ventana.fin + 8}:00</p>
        </div>
        <label className="control" htmlFor="sel-oficina">
          Oficina
          <select id="sel-oficina" value={o.id} onChange={(e) => onOficina(e.target.value)}>
            {[...datos.oficinas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((x) => (
              <option key={x.id} value={x.id}>{x.nombre}</option>
            ))}
          </select>
        </label>
      </div>

      <section className="kpis" aria-label={`Resumen de ${o.nombre}`}>
        <Kpi titulo="Espera promedio" valor={r.agenda.esperaMedia} unidad="min" antes={r.hoy.esperaMedia} referencia={ref} />
        <Kpi titulo="Horas de espera de clientes" valor={r.agenda.horasCliente} unidad="h" antes={r.hoy.horasCliente} referencia={ref} />
        <Kpi titulo="Se fueron sin ser atendidos" valor={r.agenda.abandonos} unidad="clientes" antes={r.hoy.abandonos} referencia={ref} />
        <div className="kpi">
          <span className="kpi-titulo">Ausencias del día</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <Contador
              id="aus-oficina"
              etiqueta={`Asesores ausentes en ${o.nombre}`}
              valor={ausentes}
              max={Math.max(0, o.insumos.personasReal - 1)}
              onCambio={(v) => onAusencias({ ...ausencias, [o.id]: v })}
            />
            <Estado tipo={clasificar(r.agenda.esperaMedia, meta)} />
          </span>
          <span className="kpi-pie">Simule una incapacidad: Squirrow recalcula el plan.</span>
        </div>
      </section>

      <div className="rejilla r-2">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Asesores en mostrador</h2>
              <p>Con Squirrow incluye el apoyo virtual que recibe y descuenta el que presta.</p>
            </div>
          </div>
          <Barras
            titulo={`Asesores en mostrador en ${o.nombre}`}
            categorias={columnas}
            series={[
              { id: 'hoy', nombre: refNombre, color: 'var(--serie-hoy)', valores: o.capacidadHoy },
              { id: 'sq', nombre: 'Con Squirrow', color: 'var(--serie-squirrow)', valores: pl.capacidad },
            ]}
          />
          <p className="nota" style={{ marginTop: 8 }}>
            Las mismas {num(suma(pl.malla.mostrador))} horas de mostrador en los dos casos. Lo que cambia es en qué horas está cada asesor.
          </p>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Espera promedio por hora de llegada</h2>
              <p>Minutos, simulados con las llegadas reales del día.</p>
            </div>
          </div>
          <Lineas
            titulo={`Espera por hora en ${o.nombre}`}
            categorias={columnas}
            unidad=" min"
            series={[
              { id: 'hoy', nombre: refNombre, color: 'var(--serie-hoy)', valores: r.hoy.esperaPorHora },
              { id: 'sq', nombre: 'Con Squirrow', color: 'var(--serie-squirrow)', valores: r.agenda.esperaPorHora },
            ]}
          />
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Demanda por hora</h2>
              <p>{ev.futuro ? 'Visitas por hora que Squirrow espera para ese día.' : 'Visitas por hora: el pronóstico de la tarde anterior contra lo que llegó.'}</p>
            </div>
          </div>
          <Lineas
            titulo={`Demanda por hora en ${o.nombre}`}
            categorias={columnas}
            series={[
              ...(real ? [{ id: 'real', nombre: 'Llegaron', color: 'var(--serie-real)', valores: real.llegadas }] : []),
              { id: 'pron', nombre: 'Pronóstico de Squirrow', color: 'var(--serie-squirrow)', valores: pl.lambda.map((v) => Math.round(v * 10) / 10), guiones: true },
            ]}
          />
        </section>

        <section className="panel">
          <div className="panel-cab">
            <h2>Plan para {o.nombre}</h2>
          </div>
          <div className="acciones">
            <div className="accion">
              <span className="etiqueta">Malla</span>
              <ul className="lista-simple accion-texto">
                {textoMalla(o).map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
            <div className="accion">
              <span className="etiqueta">Apoyo virtual</span>
              <div className="accion-texto">
                {recibe.length === 0 && presta.length === 0 && 'Ni presta ni recibe apoyo este día.'}
                {recibe.map((a) => <p key={a.de}>Recibe de {a.deNombre}: {a.asesores} asesor{a.asesores > 1 ? 'es' : ''}, {a.cuando}.</p>)}
                {presta.map((a) => <p key={a.a}>Presta a {a.aNombre}: {a.asesores} asesor{a.asesores > 1 ? 'es' : ''}, {a.cuando}.</p>)}
              </div>
            </div>
            <div className="accion">
              <span className="etiqueta">Citas</span>
              <div className="accion-texto">
                {cita
                  ? <>Ofrecer {num(cita.citas)} citas: {cita.detalle.map((d) => `${d.cupos} a las ${d.hora}`).join(', ')}. Dirigidas a clientes que llegarían {cita.enLugarDe}.</>
                  : 'No necesita mover visitas este día.'}
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
