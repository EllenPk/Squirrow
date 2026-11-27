'use client';
import { useRef, useState } from 'react';
import { combinarDatos, procesarReportes, COLUMNAS_REQUERIDAS } from '../../lib/digiturno.js';
import { validarDatos, DIAS_MINIMOS } from '../../lib/validacion.js';
import { borrarFuente, guardarFuente } from '../../lib/guardado.js';
import { fechaCorta, fechaLarga, num, pct, rangoFechas } from '../../lib/formato.js';

const pausa = () => new Promise((r) => setTimeout(r, 30));

function Resumen({ fuente }) {
  const { datos, validacion } = fuente;
  const s = validacion.resultados.semana;
  const red = s.hoy.horasCliente ? 1 - s.agenda.horasCliente / s.hoy.horasCliente : 0;
  const archivos = datos.meta.archivos ?? [];
  const primer = datos.dias[0].fecha;
  const ultimo = datos.dias[datos.dias.length - 1].fecha;
  return (
    <>
      <div className="cifras">
        <div><div className="cifra-valor">{num(datos.meta.turnos)}</div><div className="cifra-texto">visitas de clientes</div></div>
        <div><div className="cifra-valor">{datos.dias.length}</div><div className="cifra-texto">días de atención</div></div>
        <div><div className="cifra-valor">{datos.oficinas.length}</div><div className="cifra-texto">oficinas</div></div>
        <div><div className="cifra-valor">−{pct(red)}</div><div className="cifra-texto">horas de espera con Squirrow en los días de prueba</div></div>
      </div>
      <ul className="lista-simple">
        <li>Periodo: <strong>{rangoFechas(primer, ultimo)}</strong>. Días de prueba: {rangoFechas(...validacion.simulador.diasPrueba)}.</li>
        {datos.meta.filas > datos.meta.turnos && (
          <li>
            El reporte trae {num(datos.meta.filas)} filas: {num(datos.meta.tramitesExtra)} son trámites adicionales de un mismo cliente en la
            misma visita, que Squirrow agrupa.
          </li>
        )}
        <li>
          Validación: pronóstico con {pct(validacion.pronostico.modelo.errorDia, 1)} de error diario (referencia{' '}
          {pct(validacion.pronostico.ingenuo.errorDia, 1)}); simulador con correlación {num(validacion.simulador.prueba.correlacion, 2)} contra la
          espera real.
        </li>
        {datos.meta.descartados > 0 && <li>{num(datos.meta.descartados)} registros sin fecha legible quedaron por fuera.</li>}
        {datos.meta.repetidos > 0 && <li>{num(datos.meta.repetidos)} turnos repetidos se contaron una sola vez.</li>}
      </ul>
      {archivos.length > 0 && (
        <div className="tabla-envoltura" style={{ marginTop: 12 }}>
          <table className="tabla">
            <thead>
              <tr><th>Archivo</th><th>Hoja</th><th className="der">Visitas</th><th>Desde</th><th>Hasta</th></tr>
            </thead>
            <tbody>
              {archivos.map((a, i) => (
                <tr key={`${a.nombre}-${i}`}>
                  <td style={{ wordBreak: 'break-all' }}>{a.nombre}</td>
                  <td>{a.hoja}</td>
                  <td className="der">{num(a.visitas ?? a.turnos)}</td>
                  <td>{fechaCorta(a.desde)}</td>
                  <td>{fechaCorta(a.hasta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Datos({ fuente, ejemplo, onUsar, irA, fechaFutura }) {
  const [estado, setEstado] = useState({ fase: 'espera' });
  const [sumar, setSumar] = useState(fuente.origen === 'archivos');
  const [arrastrando, setArrastrando] = useState(false);
  const entrada = useRef(null);
  const ocupado = estado.fase === 'trabajando';

  async function procesar(lista) {
    const archivos = [...lista].filter((f) => /\.xlsx$/i.test(f.name));
    if (!archivos.length) {
      setEstado({ fase: 'error', error: 'Elija uno o más archivos .xlsx. Si el reporte está en .xls o .csv, ábralo en Excel y guárdelo como .xlsx.' });
      return;
    }
    try {
      setEstado({ fase: 'trabajando', paso: `Leyendo ${archivos.length === 1 ? archivos[0].name : `${archivos.length} archivos`}`, avance: 0.02 });
      await pausa();
      const contenidos = [];
      for (const f of archivos) contenidos.push({ nombre: f.name, datos: new Uint8Array(await f.arrayBuffer()) });
      setEstado({ fase: 'trabajando', paso: 'Agrupando turnos por oficina, día y hora', avance: 0.04 });
      await pausa();
      const res = procesarReportes(contenidos);
      let datos = res.datos;
      if (sumar && fuente.datos) datos = combinarDatos(fuente.datos, datos);
      if (datos.dias.length < DIAS_MINIMOS) {
        throw new Error(
          `Con ${datos.dias.length} días de atención no alcanza: Squirrow necesita al menos ${DIAS_MINIMOS} para calibrarse y probarse. Suba un mes completo o sume este archivo a los datos que ya tiene.`,
        );
      }
      const validacion = await validarDatos(datos, {
        alAvanzar: (paso, avance) => setEstado({ fase: 'trabajando', paso, avance: 0.05 + avance * 0.95 }),
      });
      const nueva = { datos, validacion, origen: 'archivos', cargado: new Date().toISOString().slice(0, 10) };
      const guardado = guardarFuente(nueva);
      onUsar(nueva);
      setSumar(true);
      setEstado({ fase: 'listo', guardado, resumen: res });
    } catch (e) {
      console.error(e);
      setEstado({ fase: 'error', error: e.message || 'No se pudo leer el archivo.' });
    } finally {
      if (entrada.current) entrada.current.value = '';
    }
  }

  function volverAlEjemplo() {
    borrarFuente();
    onUsar(null);
    setSumar(false);
    setEstado({ fase: 'espera' });
  }

  return (
    <>
      <div className="encabezado-vista">
        <div>
          <h1>Datos del Digiturno</h1>
          <p>
            Suba el reporte histórico de turnos que exporta el Digiturno, uno o varios meses a la vez. Squirrow lo lee, se recalibra con esa
            operación, se valida y arma el plan del próximo día hábil.
          </p>
        </div>
      </div>

      <div className="rejilla r-principal">
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2>Cargar reportes</h2>
          <label
            htmlFor="archivos-excel"
            className={`zona-carga${arrastrando ? ' activa' : ''}${ocupado ? ' ocupada' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); if (!ocupado) procesar(e.dataTransfer.files); }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path d="M14 3v5h5" />
              <path d="M12 17v-6M9.5 13.5 12 11l2.5 2.5" />
            </svg>
            <span className="zona-titulo">Arrastre aquí los archivos .xlsx o toque para elegirlos</span>
            <span className="nota-chica">Por ejemplo Historicos_Turnos_JUN2026.xlsx. Puede elegir varios meses.</span>
            <input
              ref={entrada}
              id="archivos-excel"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              multiple
              disabled={ocupado}
              onChange={(e) => procesar(e.target.files)}
            />
          </label>

          <label className="control" htmlFor="sumar-datos" style={{ alignItems: 'flex-start' }}>
            <input id="sumar-datos" type="checkbox" checked={sumar} onChange={(e) => setSumar(e.target.checked)} disabled={ocupado} style={{ marginTop: 3 }} />
            <span>
              Sumar a los datos actuales ({rangoFechas(fuente.datos.dias[0].fecha, fuente.datos.dias[fuente.datos.dias.length - 1].fecha)}).
              Con más meses el pronóstico aprende mejor la semana y la quincena.
            </span>
          </label>

          {estado.fase === 'trabajando' && (
            <div className="progreso" role="status" aria-live="polite">
              <div className="progreso-texto">
                <span>{estado.paso}…</span>
                <span className="num">{pct(estado.avance)}</span>
              </div>
              <div className="progreso-barra"><span style={{ width: `${Math.round(estado.avance * 100)}%` }} /></div>
            </div>
          )}

          {estado.fase === 'error' && (
            <div className="alerta" role="alert">
              <strong>No se pudieron usar esos datos.</strong> {estado.error}
            </div>
          )}

          {estado.fase === 'listo' && (
            <div className="exito" role="status">
              <strong>Datos cargados y validados.</strong> Squirrow ya tiene el plan para el {fechaLarga(fechaFutura)}.
              {!estado.guardado && ' No se pudieron guardar en este navegador: al recargar la página volverá a los datos de ejemplo.'}
              <div style={{ marginTop: 10 }}>
                <button type="button" className="boton boton-primario" onClick={() => irA('tablero')}>Ver el plan</button>
              </div>
            </div>
          )}

          <div className="nota" style={{ display: 'flex', gap: 8 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ flex: 'none', marginTop: 2 }}>
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span>
              El archivo se lee en este navegador y no se envía a ningún servidor. Squirrow conserva solo totales por oficina, día y hora: ni
              nombres de asesores, ni documentos, ni teléfonos.
            </span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-cab">
            <div>
              <h2>Datos en uso</h2>
              <p>
                {fuente.origen === 'ejemplo'
                  ? 'Ejemplo incluido en Squirrow.'
                  : `Cargados en este navegador${fuente.cargado ? ` el ${fechaLarga(fuente.cargado)}` : ''}.`}
              </p>
            </div>
            {fuente.origen === 'archivos' && (
              <button type="button" className="boton" onClick={volverAlEjemplo} disabled={ocupado}>Volver al ejemplo</button>
            )}
          </div>
          <Resumen fuente={fuente} />
        </section>
      </div>

      <section className="panel">
        <div className="panel-cab">
          <div>
            <h2>Qué debe tener el archivo</h2>
            <p>El formato del reporte histórico de turnos del Digiturno. El orden de las columnas y el nombre de la hoja no importan.</p>
          </div>
        </div>
        <div className="rejilla r-2">
          <div>
            <h3>Columnas obligatorias</h3>
            <ul className="lista-simple" style={{ marginTop: 6 }}>
              {COLUMNAS_REQUERIDAS.map((c) => <li key={c}><code>{c}</code></li>)}
            </ul>
          </div>
          <div>
            <h3>Columnas que mejoran el resultado</h3>
            <ul className="lista-simple" style={{ marginTop: 6 }}>
              <li><code>IdTurno</code>, <code>IdOficina</code> y <code>Secuencia</code>: agrupan los trámites de un mismo cliente y evitan contar dos veces un mes subido dos veces.</li>
              <li><code>NombreCola</code>: identifica las citas agendadas.</li>
              <li><code>NombreElementoNodoNivel4</code>: el tipo de trámite.</li>
              <li><code>OrigenTurno</code>: si el turno se pidió en el atril o a distancia.</li>
            </ul>
            <p className="nota" style={{ marginTop: 10 }}>
              Squirrow necesita al menos {DIAS_MINIMOS} días de atención. Fechas como «4/05/2026 8:09:38 a. m.», «04/05/2026 20:09» o fechas
              nativas de Excel se leen igual.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
