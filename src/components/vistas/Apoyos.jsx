'use client';
import { fechaLarga, fraccionAgendadaHoy, num, pct } from '../../lib/formato.js';

export default function Apoyos({ datos, fecha, apoyos, citas, supuestos, irA }) {
  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>Apoyos virtuales y citas</h1>
          <p>
            {fechaLarga(fecha)}. Lo que Squirrow coordina entre oficinas y con los clientes, además de la malla de
            cada sede.
          </p>
        </div>
      </div>

      <div className="rejilla r-2">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Apoyos virtuales</h2>
              <p>Un asesor de una oficina con holgura atiende, a distancia, trámites de una oficina congestionada.</p>
            </div>
          </div>
          {apoyos.length ? (
            <div className="tabla-envoltura">
              <table className="tabla">
                <thead>
                  <tr><th>Presta</th><th>Recibe</th><th>Horario</th><th className="der">Asesores</th></tr>
                </thead>
                <tbody>
                  {apoyos.map((a) => (
                    <tr key={`${a.de}-${a.a}`}>
                      <td>{a.deNombre}</td>
                      <td><strong>{a.aNombre}</strong></td>
                      <td>{a.cuando}</td>
                      <td className="der">{a.asesores}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="nota">Con los supuestos actuales no hay apoyos que valgan la pena este día.</p>
          )}
          <h3 style={{ marginTop: 16 }}>Reglas que sigue Squirrow</h3>
          <ul className="lista-simple" style={{ marginTop: 6 }}>
            <li>Solo presta una oficina con <strong>holgura real</strong>: sin fila acumulada y con más asesores de los que necesita para cumplir la meta.</li>
            <li>Ninguna oficina se queda sin asesor en mostrador por prestar.</li>
            <li>En un mismo día, cada oficina <strong>presta o recibe</strong>, nunca las dos cosas.</li>
            <li>La oficina que recibe solo usa el apoyo en trámites que no exigen al cliente presente (supuesto actual: {pct(supuestos.fraccionVirtual)} de los trámites).</li>
          </ul>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Citas a ofrecer</h2>
              <p>Visitas que conviene mover de las horas pico a horas con capacidad libre en la misma oficina.</p>
            </div>
          </div>
          {citas.length ? (
            <div className="tabla-envoltura">
              <table className="tabla">
                <thead>
                  <tr><th>Oficina</th><th className="der">Citas</th><th>Horas de cita</th><th>En lugar de llegar</th></tr>
                </thead>
                <tbody>
                  {citas.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.nombre}</strong></td>
                      <td className="der">{num(c.citas)}</td>
                      <td>{c.detalle.map((d) => `${d.hora} (${d.cupos})`).join(', ')}</td>
                      <td>{c.enLugarDe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="nota">Con los supuestos actuales no hace falta mover visitas este día.</p>
          )}
          <p className="nota" style={{ marginTop: 12 }}>
            Supuesto: {pct(supuestos.fraccionAgendable)} de los clientes de una hora congestionada aceptaría una cita. Hoy el
            canal agendado atiende el {pct(fraccionAgendadaHoy(datos), 1)} de las visitas. Puede cambiar el supuesto en el{' '}
            <a href="#simulador" onClick={(e) => { e.preventDefault(); irA('simulador'); }}>simulador</a>.
          </p>
        </section>
      </div>
    </>
  );
}
