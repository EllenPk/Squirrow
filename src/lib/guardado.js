/**
 * Recordar en este navegador los datos que se cargaron (solo agregados, sin
 * datos personales). Si el navegador no lo permite, la aplicación funciona
 * igual: al recargar vuelve a los datos de ejemplo.
 */
const CLAVE = 'squirrow.datos.v2';

export function guardarFuente(fuente) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(fuente));
    return true;
  } catch {
    return false;
  }
}

export function leerFuente() {
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    if (!crudo) return null;
    const g = JSON.parse(crudo);
    return g?.datos?.oficinas && g?.validacion?.simulador ? { ...g, origen: 'archivos' } : null;
  } catch {
    return null;
  }
}

export function borrarFuente() {
  try {
    window.localStorage.removeItem(CLAVE);
  } catch {
    /* nada que borrar */
  }
}
