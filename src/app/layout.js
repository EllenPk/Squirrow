import './globals.css';

export const metadata = {
  title: 'Squirrow',
  description: 'Asignación de turnos y asesores por oficina, con pronóstico de demanda, teoría de colas y simulación. Prototipo para Surtigas, Proyecto Retos CUC.',
};

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
