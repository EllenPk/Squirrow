/**
 * Punto de entrada de la versión de demostración (un solo archivo JS).
 * Usa el mismo componente App que la aplicación Next.js; la única diferencia
 * es que aquí los datos se descargan junto a la página en vez de ir dentro
 * del paquete.
 */
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

async function iniciar() {
  const raiz = document.getElementById('squirrow');
  try {
    const [datos, validacion] = await Promise.all([
      fetch('datos/ejemplo.json').then((r) => r.json()),
      fetch('datos/ejemplo-validacion.json').then((r) => r.json()),
    ]);
    createRoot(raiz).render(<App datos={datos} validacion={validacion} />);
  } catch (e) {
    raiz.textContent = 'No se pudieron cargar los datos de Squirrow. Recargue la página.';
    console.error(e);
  }
}

iniciar();
