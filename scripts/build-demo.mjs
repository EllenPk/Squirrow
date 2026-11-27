/**
 * Arma la versión de demostración en demo/: una página con el mismo
 * componente App y el mismo motor que la aplicación Next.js, empaquetados con
 * esbuild en un solo archivo, más los datos agregados al lado.
 *
 * Uso:  npm run demo
 */
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';

rmSync('demo', { recursive: true, force: true });
mkdirSync('demo/datos', { recursive: true });

await build({
  entryPoints: ['src/components/demo.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'demo/squirrow.js',
  legalComments: 'none',
});

copyFileSync('src/datos/ejemplo.json', 'demo/datos/ejemplo.json');
copyFileSync('src/datos/ejemplo-validacion.json', 'demo/datos/ejemplo-validacion.json');

const css = readFileSync('src/app/globals.css', 'utf8');
const html = `<title>Squirrow</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="Asignación de turnos y asesores por oficina. Prototipo para Surtigas, Proyecto Retos CUC.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&display=swap">
<style>
${css}
#squirrow:empty::before { content: 'Cargando Squirrow…'; display: block; padding: 48px 16px; text-align: center; color: var(--muted); }
</style>
<div id="squirrow"></div>
<script src="squirrow.js"></script>
`;
writeFileSync('demo/index.html', html);

// Copia local con documento completo, para abrirla en un navegador o servidor.
writeFileSync('demo/local.html', `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${html.replace('<div id="squirrow"></div>', '</head><body><div id="squirrow"></div>')}</body></html>`);
console.log('Demostración lista en demo/');
