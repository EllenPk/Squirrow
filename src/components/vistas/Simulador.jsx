'use client';
import Barras from '../graficos/Barras.jsx';
import { Contador } from '../ui.jsx';
import { ESCENARIOS } from '../../lib/escenario.js';
import { fechaLarga, fraccionAgendadaHoy, nombreReferencia, num, pct, rangoFechas } from '../../lib/formato.js';

function Deslizador({ id, etiqueta, valor, min, max, paso, formato, onCambio, ayuda }) {
  return (
    <div className="deslizador">
      <div className="deslizador-cab">
        <label htmlFor={id}>{etiqueta}</label>
        <output htmlFor={id}>{formato(valor)}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => onCambio(Number(e.target.value))} />
      {ayuda && <span className="nota-chica">{ayuda}</span>}
    </div>
  );
}

export default function Simulador({ datos, ev, fecha, validacion, supuestos, onSupuestos, meta, onMeta, ausencias, onAusencias }) {
  const t = ev.totales;
  const base = t.hoy.horasCliente;
  const sens = validacion.sensibilidad;
  const virtuales = [...new Set(sens.map((s) => s.fraccionVirtual))];
  const agendables = [...new Set(sens.map((s) => s.fraccionAgendable))];
  const escenarios = ESCENARIOS.map((e) => (e.id === 'hoy' ? { ...e, nombre: nombreReferencia(ev), corto: nombreReferencia(ev) } : e));
  const totalAusentes = Object.values(ausencias).reduce((s, x) => s + x, 0);

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>Simulador</h1>
          <p>
            Cambie los supuestos y las ausencias: Squirrow vuelve a pronosticar, rearmar el plan y simular el{' '}
            {fechaLarga(fecha)} completo, oficina por oficina.
          </p>
        </div>
      </div>

      <div className="rejilla r-principal">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Horas de espera de los clientes</h2>
              <p>Cada barra agrega un paso del plan sobre el anterior. Misma gente y mismas horas en todos los casos.</p>
            </div>
          </div>
          <Barras
            titulo="Horas de espera por escenario"
            categorias={escenarios.map((e) => e.corto)}
            etiquetas
            alto={240}
            series={[{ id: 'h', nombre: 'Horas de espera', color: 'var(--serie-squirrow)', valores: escenarios.map((e) => t[e.id].horasCliente) }]}
          />
          <div className="tabla-envoltura" style={{ marginTop: 12 }}>
            <table className="tabla">
              <thead>
                <tr><th>Escenario</th><th className="der">Horas de espera</th><th className="der">Cambio</th><th className="der">Espera promedio</th><th className="der">Se fueron</th></tr>
              </thead>
              <tbody>
                {escenarios.map((e) => (
                  <tr key={e.id}>
                    <td>{e.nombre}</td>
                    <td className="der">{num(t[e.id].horasCliente)}</td>
                    <td className="der">{e.id === 'hoy' ? '—' : `−${pct(1 - t[e.id].horasCliente / base)}`}</td>
                    <td className="der">{num(t[e.id].esperaMedia)} min</td>
                    <td className="der">{num(t[e.id].abandonos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h2>Supuestos</h2>
            <p className="nota" style={{ marginTop: 4 }}>Son las preguntas 3 y 4 que le enviamos a Surtigas. Mientras no lleguen las respuestas, el simulador deja probar cualquier valor.</p>
          </div>
          <Deslizador
            id="s-virtual"
            etiqueta="Trámites que se pueden atender a distancia"
            valor={supuestos.fraccionVirtual}
            min={0}
            max={0.75}
            paso={0.05}
            formato={(v) => pct(v)}
            onCambio={(v) => onSupuestos({ ...supuestos, fraccionVirtual: v })}
            ayuda="Limita cuánto sirve el apoyo virtual en la oficina que lo recibe."
          />
          <Deslizador
            id="s-agenda"
            etiqueta="Clientes de hora pico dispuestos a agendar"
            valor={supuestos.fraccionAgendable}
            min={0}
            max={0.3}
            paso={0.05}
            formato={(v) => pct(v)}
            onCambio={(v) => onSupuestos({ ...supuestos, fraccionAgendable: v })}
            ayuda={`Hoy el canal agendado atiende el ${pct(fraccionAgendadaHoy(datos), 1)} de las visitas.`}
          />
          <Deslizador
            id="s-meta"
            etiqueta="Meta de espera"
            valor={meta}
            min={5}
            max={30}
            paso={5}
            formato={(v) => `${v} min`}
            onCambio={onMeta}
            ayuda="Define cuándo una oficina tiene holgura para prestar y el estado de cada oficina."
          />
        </section>
      </div>

      <div className="rejilla r-2">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Ausencias del día</h2>
              <p>{totalAusentes ? `${totalAusentes} asesor${totalAusentes > 1 ? 'es' : ''} ausente${totalAusentes > 1 ? 's' : ''}.` : 'Sin ausencias simuladas.'} Ambos escenarios pierden la misma gente.</p>
            </div>
            {totalAusentes > 0 && <button type="button" className="boton" onClick={() => onAusencias({})}>Quitar ausencias</button>}
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr><th>Oficina</th><th className="der">Asesores</th><th>Ausentes</th><th className="der">Horas de espera</th></tr>
              </thead>
              <tbody>
                {ev.oficinas.map((o) => (
                  <tr key={o.id}>
                    <td>{o.nombre}</td>
                    <td className="der">{o.insumos.personasReal}</td>
                    <td>
                      <Contador
                        id={`aus-${o.id}`}
                        etiqueta={`Ausentes en ${o.nombre}`}
                        valor={ausencias[o.id] ?? 0}
                        max={Math.max(0, o.insumos.personasReal - 1)}
                        onCambio={(v) => onAusencias({ ...ausencias, [o.id]: v })}
                      />
                    </td>
                    <td className="der">{num(o.resultados.hoy.horasCliente)} → <strong>{num(o.resultados.agenda.horasCliente)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Sensibilidad a los supuestos</h2>
              <p>Reducción de horas de espera en la días de prueba completos ({rangoFechas(...validacion.simulador.diasPrueba).replace(/^del /, '')}).</p>
            </div>
          </div>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead>
                <tr>
                  <th>A distancia ↓ · Agendan →</th>
                  {agendables.map((a) => <th key={a} className="der">{pct(a)}</th>)}
                </tr>
              </thead>
              <tbody>
                {virtuales.map((v) => (
                  <tr key={v}>
                    <td>{pct(v)}</td>
                    {agendables.map((a) => {
                      const s = sens.find((x) => x.fraccionVirtual === v && x.fraccionAgendable === a);
                      const activo = Math.abs(v - supuestos.fraccionVirtual) < 1e-9 && Math.abs(a - supuestos.fraccionAgendable) < 1e-9;
                      const paso = Math.round(s.reduccion * 24);
                      return (
                        <td
                          key={a}
                          className="der"
                          style={{
                            background: `var(--seq-${Math.min(12, Math.max(1, paso))})`,
                            color: paso >= 7 ? 'var(--seq-ink-alto)' : undefined,
                            fontWeight: activo ? 700 : 500,
                            outline: activo ? '2px solid var(--ink)' : undefined,
                            outlineOffset: -2,
                          }}
                        >
                          −{pct(s.reduccion)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nota" style={{ marginTop: 10 }}>
            La esquina superior izquierda es el caso más pesimista: nada se puede atender a distancia y nadie agenda. Aun así la
            malla sola reduce la espera.
          </p>
        </section>
      </div>
    </>
  );
}
