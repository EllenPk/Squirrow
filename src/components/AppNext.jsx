'use client';
import App from './App.jsx';
import datos from '../datos/ejemplo.json';
import validacion from '../datos/ejemplo-validacion.json';

/** Punto de entrada en Next.js: los datos van dentro del paquete. */
export default function AppNext() {
  return <App datos={datos} validacion={validacion} />;
}
