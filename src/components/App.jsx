'use client';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { evaluarDia, evaluarDiaFuturo, PARAMETROS_INICIALES } from '../lib/escenario.js';
import { siguienteDiaHabil, vieneDeFestivo } from '../lib/calendario.js';
import { apoyosVirtuales, citasPorOficina } from '../lib/plan-texto.js';
import { fechaCorta, num, rangoFechas } from '../lib/formato.js';
import { leerFuente } from '../lib/guardado.js';
import { Logo } from './ui.jsx';
import Tablero from './vistas/Tablero.jsx';
import Oficina from './vistas/Oficina.jsx';
import Apoyos from './vistas/Apoyos.jsx';
import Simulador from './vistas/Simulador.jsx';
import Cliente from './vistas/Cliente.jsx';
import Metodo from './vistas/Metodo.jsx';
import Datos from './vistas/Datos.jsx';

const VISTAS = [
  { id: 'tablero', nombre: 'Tablero' },
  { id: 'oficina', nombre: 'Oficina' },
  { id: 'apoyos', nombre: 'Apoyos y citas' },
  { id: 'simulador', nombre: 'Simulador' },
  { id: 'cliente', nombre: 'Vista del cliente' },
  { id: 'metodo', nombre: 'Cómo funciona' },
  { id: 'datos', nombre: 'Datos' },
];

function vistaDelHash() {
  if (typeof window === 'undefined') return null;
  const h = window.location.hash.replace('#', '');
  return VISTAS.some((v) => v.id === h) ? h : null;
}

export default function App({ datos: datosEjemplo, validacion: validacionEjemplo }) {
  const ejemplo = useMemo(() => ({ datos: datosEjemplo, validacion: validacionEjemplo, origen: 'ejemplo' }), [datosEjemplo, validacionEjemplo]);
  const [fuente, setFuente] = useState(ejemplo);
  const { datos, validacion } = fuente;

  const diasPrueba = useMemo(
    () => Array.from({ length: datos.dias.length - validacion.corte }, (_, i) => validacion.corte + i),
    [datos, validacion],
  );
  const fechaFutura = useMemo(() => {
    const dows = [...new Set(datos.dias.map((d) => d.dow))];
    return siguienteDiaHabil(datos.dias[datos.dias.length - 1].fecha, dows);
  }, [datos]);

  const [seleccion, setSeleccion] = useState(validacionEjemplo.corte + 1);
  const [vista, setVista] = useState('tablero');
  const [oficinaId, setOficinaId] = useState('cartagena');
  const [meta, setMeta] = useState(PARAMETROS_INICIALES.meta);
  const [supuestos, setSupuestos] = useState({
    fraccionVirtual: PARAMETROS_INICIALES.fraccionVirtual,
    fraccionAgendable: PARAMETROS_INICIALES.fraccionAgendable,
  });
  const [ausencias, setAusencias] = useState({});
  const sup = useDeferredValue(supuestos);
  const metaD = useDeferredValue(meta);

  useEffect(() => {
    const sincronizar = () => {
      const v = vistaDelHash();
      if (v) setVista(v);
    };
    sincronizar();
    window.addEventListener('hashchange', sincronizar);
    const g = leerFuente();
    if (g) {
      setFuente(g);
      setSeleccion('futuro');
    }
    return () => window.removeEventListener('hashchange', sincronizar);
  }, []);

  const irA = useCallback((v) => {
    setVista(v);
    try {
      if (window.location.hash !== `#${v}`) window.location.hash = v;
      window.scrollTo({ top: 0 });
    } catch {
      /* sin acceso a la ubicación: la vista igual cambia */
    }
  }, []);

  const verOficina = useCallback((id) => { setOficinaId(id); irA('oficina'); }, [irA]);

  /** Nuevos datos desde la vista Datos (o volver al ejemplo). */
  const usarDatos = useCallback((nueva) => {
    const f = nueva ?? ejemplo;
    setFuente(f);
    setAusencias({});
    setSeleccion(f.origen === 'ejemplo' ? f.validacion.corte + 1 : 'futuro');
    if (!f.datos.oficinas.some((o) => o.id === oficinaId)) setOficinaId(f.datos.oficinas[0].id);
  }, [ejemplo, oficinaId]);

  const esFuturo = seleccion === 'futuro';
  const idx = esFuturo ? null : Math.min(Number(seleccion), datos.dias.length - 1);
  const fecha = esFuturo ? fechaFutura : datos.dias[idx].fecha;

  const ev = useMemo(() => {
    const p = { meta: metaD, ...sup, replicas: 6 };
    return esFuturo
      ? evaluarDiaFuturo(datos, fechaFutura, validacion.simulador.factores, p, { ausencias })
      : evaluarDia(datos, idx, validacion.simulador.factores, p, { ausencias });
  }, [datos, validacion, esFuturo, fechaFutura, idx, metaD, sup, ausencias]);
  const nombres = useMemo(() => Object.fromEntries(datos.oficinas.map((o) => [o.id, o.nombre])), [datos]);
  const apoyos = useMemo(() => apoyosVirtuales(ev, nombres), [ev, nombres]);
  const citas = useMemo(() => citasPorOficina(ev), [ev]);

  const comunes = { datos, ev, idx, fecha, meta, apoyos, citas };
  const primerDia = datos.dias[0].fecha;
  const ultimoDia = datos.dias[datos.dias.length - 1].fecha;
  const festivoPrevio = esFuturo ? vieneDeFestivo(fecha) : null;

  return (
    <div className="app">
      <header className="barra">
        <div className="barra-interior">
          <div className="marca">
            <span className="logo-ficha"><Logo tamano={36} /></span>
            <div>
              <div className="marca-nombre">Squirrow</div>
              <div className="marca-sub">Turnos y asesores por oficina · prototipo para <strong>Surtigas</strong></div>
            </div>
          </div>
          <div className="controles">
            <label className="control" htmlFor="sel-dia">
              Día
              <select
                id="sel-dia"
                value={String(seleccion)}
                onChange={(e) => setSeleccion(e.target.value === 'futuro' ? 'futuro' : Number(e.target.value))}
              >
                <option value="futuro">Plan para el {fechaCorta(fechaFutura)}</option>
                <optgroup label="Días de prueba (ya ocurrieron)">
                  {diasPrueba.map((d) => <option key={d} value={String(d)}>{fechaCorta(datos.dias[d].fecha)}</option>)}
                </optgroup>
              </select>
            </label>
            <label className="control" htmlFor="sel-meta">
              Meta de espera
              <select id="sel-meta" value={meta} onChange={(e) => setMeta(Number(e.target.value))}>
                {[10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            </label>
            <button type="button" className="boton" onClick={() => irA('datos')}>Cargar Excel</button>
          </div>
          <nav className="pestanas" aria-label="Vistas">
            {VISTAS.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                className="pestana"
                aria-current={vista === v.id ? 'page' : undefined}
                onClick={(e) => { e.preventDefault(); irA(v.id); }}
              >
                {v.nombre}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="contenido">
        {vista !== 'datos' && (
          <div className="aviso">
            <span>
              {fuente.origen === 'ejemplo' ? (
                <>
                  <strong>Datos de ejemplo:</strong> reporte del Digiturno {rangoFechas(primerDia, ultimoDia)}.{' '}
                  <a href="#datos" onClick={(e) => { e.preventDefault(); irA('datos'); }}>Suba el Excel del mes</a> para planear con
                  información actual.{' '}
                </>
              ) : (
                <>
                  <strong>Datos cargados:</strong> {num(datos.meta.turnos)} visitas {rangoFechas(primerDia, ultimoDia)}.{' '}
                </>
              )}
              {esFuturo
                ? <>El plan de mañana es una estimación: se compara con la operación habitual de ese día de la semana, porque aún no hay llegadas reales.</>
                : <>Este es un día de prueba: el modelo no lo vio al calibrarse, y el plan se compara con lo que de verdad pasó.</>}
              {festivoPrevio && <> <strong>Viene de festivo ({festivoPrevio}):</strong> la demanda suele superar el pronóstico.</>}
            </span>
          </div>
        )}

        {vista === 'tablero' && <Tablero {...comunes} onOficina={verOficina} />}
        {vista === 'oficina' && (
          <Oficina {...comunes} oficinaId={oficinaId} onOficina={setOficinaId} ausencias={ausencias} onAusencias={setAusencias} />
        )}
        {vista === 'apoyos' && <Apoyos {...comunes} supuestos={supuestos} irA={irA} />}
        {vista === 'simulador' && (
          <Simulador
            {...comunes}
            validacion={validacion}
            supuestos={supuestos}
            onSupuestos={setSupuestos}
            onMeta={setMeta}
            ausencias={ausencias}
            onAusencias={setAusencias}
          />
        )}
        {vista === 'cliente' && <Cliente {...comunes} />}
        {vista === 'metodo' && <Metodo datos={datos} validacion={validacion} />}
        {vista === 'datos' && <Datos fuente={fuente} ejemplo={ejemplo} onUsar={usarDatos} irA={irA} fechaFutura={fechaFutura} />}
      </main>

      <footer className="pie">
        <div className="pie-interior">
          <span>Squirrow · Proyecto Retos CUC · Juan Ávila, Alejandro Echeverria, Alan Monterroza y Juan D. Salas</span>
          <span>Datos: reporte del Digiturno {rangoFechas(primerDia, ultimoDia)}. Solo agregados por oficina y hora, sin datos personales.</span>
        </div>
      </footer>
    </div>
  );
}
