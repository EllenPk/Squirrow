'use client';
import Barras from '../graficos/Barras.jsx';
import Dispersion from '../graficos/Dispersion.jsx';
import Lineas from '../graficos/Lineas.jsx';
import { ESCENARIOS } from '../../lib/escenario.js';
import { fechaCorta, num, pct, rangoFechas } from '../../lib/formato.js';
import { vieneDeFestivo } from '../../lib/calendario.js';

export default function Metodo({ datos, validacion }) {
  const { pronostico, simulador, resultados } = validacion;
  const sem = resultados.semana;
  const nombres = Object.fromEntries(datos.oficinas.map((o) => [o.id, o.nombre]));
  const periodo = rangoFechas(datos.dias[0].fecha, datos.dias[datos.dias.length - 1].fecha);
  const meses = new Set(datos.dias.map((d) => d.fecha.slice(0, 7))).size;
  const postFestivo = pronostico.dias.find((d) => vieneDeFestivo(d.fecha));
  const red = (k) => 1 - sem[k].horasCliente / sem.hoy.horasCliente;

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>Cómo funciona Squirrow</h1>
          <p>
            Qué hace cada pieza, con qué se validó y qué supuestos quedan por confirmar. Todo sale del reporte del Digiturno {periodo}:
            {' '}{num(datos.meta.turnos)} visitas en {datos.oficinas.length} oficinas.
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-cab"><h2>El recorrido de un plan</h2></div>
        <div className="flujo">
          <div className="paso"><h3>Lee el Digiturno</h3><p>Llegadas, tiempos de atención y asesores activos por oficina y hora. Sin datos personales.</p></div>
          <div className="paso"><h3>Pronostica mañana</h3><p>Demanda por oficina y hora, con el nivel reciente, el día de la semana y el horario de ese día.</p></div>
          <div className="paso"><h3>Arma la malla</h3><p>Con la misma gente, decide en qué horas está cada uno en mostrador. Teoría de colas con arrastre de fila.</p></div>
          <div className="paso"><h3>Coordina apoyos</h3><p>Oficinas con holgura apoyan virtualmente a las congestionadas, con reglas operativas.</p></div>
          <div className="paso"><h3>Propone citas</h3><p>Mueve visitas de la hora pico a horas libres de la misma oficina.</p></div>
          <div className="paso"><h3>Lo pone a prueba</h3><p>Simulación de eventos discretos, calibrada con la operación real, antes de recomendar.</p></div>
        </div>
      </section>

      <div className="rejilla r-2">
        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Validación del pronóstico</h2>
              <p>Cada día se pronosticó solo con los días anteriores, como en la operación real.</p>
            </div>
          </div>
          <div className="cifras">
            <div><div className="cifra-valor">{pct(pronostico.modelo.errorDia, 1)}</div><div className="cifra-texto">error del total diario (referencia: {pct(pronostico.ingenuo.errorDia, 1)})</div></div>
            <div><div className="cifra-valor">{pct(pronostico.modelo.errorOficinaDia, 1)}</div><div className="cifra-texto">error por oficina y día (referencia: {pct(pronostico.ingenuo.errorOficinaDia, 1)})</div></div>
            <div><div className="cifra-valor">{pct(pronostico.modelo.errorOficinaHora, 1)}</div><div className="cifra-texto">error por oficina y hora (referencia: {pct(pronostico.ingenuo.errorOficinaHora, 1)})</div></div>
          </div>
          <Lineas
            titulo="Turnos por día: real y pronósticos"
            categorias={pronostico.dias.map((d) => fechaCorta(d.fecha).slice(4))}
            series={[
              { id: 'real', nombre: 'Llegaron', color: 'var(--serie-real)', valores: pronostico.dias.map((d) => d.real) },
              { id: 'mod', nombre: 'Squirrow', color: 'var(--serie-squirrow)', valores: pronostico.dias.map((d) => d.modelo) },
              { id: 'ing', nombre: 'Referencia: mismo día de la semana anterior', color: 'var(--serie-ref)', valores: pronostico.dias.map((d) => d.ingenuo), guiones: true },
            ]}
          />
          <p className="nota" style={{ marginTop: 8 }}>
            Error medido como desviación absoluta sobre el total real.
            {postFestivo && <> El {fechaCorta(postFestivo.fecha)}, día siguiente a un festivo, la demanda se sale de lo normal.</>}
            {meses < 3
              ? ' Con pocos meses no se aprende bien el efecto de los festivos ni el ciclo de facturación: cada mes que se cargue mejora esto.'
              : ` Con ${meses} meses cargados el pronóstico ya ve varios ciclos de facturación.`}
          </p>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Validación del simulador</h2>
              <p>Calibrado del {fechaCorta(simulador.diasCalibracion[0])} al {fechaCorta(simulador.diasCalibracion[1])}; probado del {fechaCorta(simulador.diasPrueba[0])} al {fechaCorta(simulador.diasPrueba[1])}.</p>
            </div>
          </div>
          <div className="cifras">
            <div><div className="cifra-valor">{num(simulador.prueba.correlacion, 2)}</div><div className="cifra-texto">correlación entre espera real y simulada ({num(simulador.prueba.correlacionSinCalibrar, 2)} sin calibrar)</div></div>
            <div><div className="cifra-valor">{num(simulador.prueba.errorAbsolutoMedio, 1)} min</div><div className="cifra-texto">error promedio por oficina y día</div></div>
            <div><div className="cifra-valor">{pct(Math.abs(simulador.prueba.horasSimuladas / simulador.prueba.horasReal - 1), 1)}</div><div className="cifra-texto">diferencia en horas de espera de la semana</div></div>
          </div>
          <Dispersion
            titulo="Espera real contra espera simulada"
            ejeX="Espera real (min)"
            ejeY="Espera simulada (min)"
            puntos={simulador.pares.map((p) => ({ x: p.real, y: p.simulada, etiqueta: `${nombres[p.oficina]} · ${fechaCorta(p.fecha)}` }))}
          />
          <p className="nota" style={{ marginTop: 8 }}>
            Cada punto es una oficina en un día de la semana de prueba, simulada con sus llegadas reales y los asesores que realmente
            atendieron. Sobre la línea punteada, el acierto es perfecto.
          </p>
        </section>
      </div>

      <section className="panel">
        <div className="panel-cab">
          <div>
            <h2>Resultado en la semana de prueba</h2>
            <p>{rangoFechas(...simulador.diasPrueba).replace(/^del /, 'Del ').replace(/^el /, 'El ')}: días que ni el pronóstico ni la calibración vieron. Misma gente y mismas horas que en la realidad.</p>
          </div>
        </div>
        <div className="rejilla r-2">
          <Barras
            titulo="Horas de espera en la semana de prueba"
            categorias={ESCENARIOS.map((e) => e.corto)}
            etiquetas
            alto={240}
            series={[{ id: 'h', nombre: 'Horas de espera', color: 'var(--serie-squirrow)', valores: ESCENARIOS.map((e) => sem[e.id].horasCliente) }]}
          />
          <div>
            <div className="cifras">
              <div><div className="cifra-valor">−{pct(red('malla'))}</div><div className="cifra-texto">solo con la malla, sin ningún supuesto</div></div>
              <div><div className="cifra-valor">−{pct(red('pool'))}</div><div className="cifra-texto">sumando el pool virtual</div></div>
              <div><div className="cifra-valor">−{pct(red('agenda'))}</div><div className="cifra-texto">sumando el agendamiento</div></div>
            </div>
            <ul className="lista-simple">
              <li>Espera promedio: <strong>{num(sem.hoy.esperaMedia, 1)} → {num(sem.agenda.esperaMedia, 1)} min</strong>.</li>
              <li>Clientes que se fueron sin atención: <strong>{num(sem.hoy.abandonos)} → {num(sem.agenda.abandonos)}</strong> (simulados).</li>
              <li>El pool supone que {pct(validacion.parametros.fraccionVirtual)} de los trámites se puede atender a distancia, y el agendamiento que {pct(validacion.parametros.fraccionAgendable)} de los clientes de hora pico aceptaría una cita. La tabla de sensibilidad del simulador muestra otros valores.</li>
            </ul>
          </div>
        </div>
      </section>

      <div className="rejilla r-2">
        <section className="panel">
          <div className="panel-cab"><h2>Reglas para que la comparación sea justa</h2></div>
          <ul className="lista-simple">
            <li>Squirrow <strong>no agrega personal</strong>: cada oficina usa las mismas personas y las mismas horas de mostrador que tuvo ese día.</li>
            <li>El plan se arma con el pronóstico, pero se evalúa con las <strong>llegadas reales</strong> de ese día.</li>
            <li>Los dos escenarios se simulan con el mismo modelo calibrado y las mismas semillas aleatorias.</li>
            <li>Una ausencia simulada le quita la misma persona a los dos escenarios.</li>
            <li>Los viernes se atiende hasta la 1 p. m.: el plan respeta el horario de cada día.</li>
          </ul>
        </section>
        <section className="panel">
          <div className="panel-cab"><h2>Lo que falta para pasar a operación</h2></div>
          <ul className="lista-simple">
            <li><strong>Registro de ausencias</strong>: hoy se simulan a mano; con el registro, Squirrow las tomaría solo.</li>
            <li><strong>Más meses de histórico</strong>: para aprender festivos y el ciclo de facturación.</li>
            <li><strong>Malla de turnos real</strong>: para medir la utilización exacta en vez de aproximarla con asesores activos.</li>
            <li><strong>Qué trámites admiten atención virtual</strong> y <strong>cómo funciona hoy el agendamiento</strong>: fijan los dos supuestos.</li>
            <li><strong>Conexión en tiempo real con el Digiturno</strong>: el prototipo lee el reporte exportado; en operación leería la fila del momento.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
