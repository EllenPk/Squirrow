# Squirrow

Asignación de turnos y asesores por oficina, con pronóstico de demanda, teoría de colas y simulación.
Prototipo para el reto *Más allá del turno* de Surtigas S.A. E.S.P. — Proyecto Retos CUC.

Equipo: Juan Ávila, Alejandro Echeverria, Alan Monterroza y Juan D. Salas.

## Qué hace

Cada mes, el coordinador sube a Squirrow el reporte histórico de turnos del Digiturno (el mismo .xlsx que ya
exportan). Squirrow lo lee en el navegador, se recalibra con esa operación, se valida y arma el plan del
próximo día hábil (salta fines de semana y festivos de Colombia) para las 14 oficinas:

1. **Pronostica** cuántos clientes llegarán a cada oficina en cada hora.
2. **Arma la malla**: con las mismas personas y horas, decide en qué franjas está cada asesor en mostrador
   y en cuáles salen a almorzar, pausar o hacer trabajo interno.
3. **Coordina apoyos virtuales**: oficinas con holgura atienden a distancia trámites de oficinas congestionadas.
4. **Propone citas**: cuántas visitas conviene mover de la hora pico a horas libres de la misma oficina.
5. **Pone a prueba el plan** en un simulador calibrado con la operación real antes de recomendarlo.

La aplicación muestra el plan, lo compara con la operación habitual (o, en los días de prueba, con cómo se
operó de verdad), deja simular ausencias y cambiar supuestos, y copia el plan como texto para enviarlo.

### Cargar los Excel de cada mes

En la pestaña **Datos** se arrastran uno o varios reportes .xlsx. Se pueden sumar meses: con más historia el
pronóstico aprende la semana y el ciclo de facturación. El archivo **no sale del navegador**; Squirrow solo
guarda (en el mismo navegador) totales por oficina, día y hora. El mes de mayo se procesa en unos 3 segundos.

Una fila del reporte no es un cliente: cuando un cliente hace dos trámites en la misma visita, el Digiturno
escribe una fila por trámite con el mismo `IdTurno`. Squirrow agrupa esas filas en una sola visita. En mayo:
22.609 filas = 20.273 visitas.

## Resultados con los datos de mayo de 2026

Semana de prueba: 25 al 29 de mayo, días que ni el pronóstico ni la calibración vieron.
Squirrow usa **las mismas personas y las mismas horas de mostrador** que cada oficina tuvo en la realidad.

| | Horas de espera de clientes | Cambio |
|---|---:|---:|
| Como se operó | 3.342 | — |
| Malla de Squirrow | 2.699 | −19 % |
| + Apoyo virtual | 2.346 | −30 % |
| + Citas | 1.936 | −42 % |

- Clientes que se fueron sin atención: 402 → 233 (simulados).
- Con supuestos pesimistas (nada se atiende a distancia, nadie agenda) la reducción es del 18 %; con los más
  optimistas probados, del 46 %.
- Plan para el lunes 1 de junio: 1.140 horas de espera con la operación habitual de un lunes contra 744 con
  Squirrow (−35 %).

Validación de los modelos:

| Modelo | Prueba | Resultado |
|---|---|---|
| Pronóstico | Error del total diario (origen móvil) | 10,5 % (referencia ingenua: 16,2 %) |
| Pronóstico | Error por oficina y hora | 36,0 % (referencia: 42,7 %) |
| Simulador | Correlación espera real / simulada, semana de prueba | 0,92 (0,68 sin calibrar) |
| Simulador | Error promedio por oficina y día | 7,6 minutos |

## Cómo correrlo

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev          # aplicación en http://localhost:3000
```

Otros comandos:

```bash
npm test             # 34 pruebas automáticas (modelos, lectura de Excel, festivos)
npm run validar      # recalcula la validación de ejemplo (src/datos/ejemplo-validacion.json)
npm run build        # versión estática en out/, lista para publicar
npm run demo         # versión de un solo archivo en demo/ (la del enlace compartible)
```

### Cambiar los datos de ejemplo (opcional)

Lo normal es cargar los Excel desde la pestaña Datos. Para cambiar el ejemplo que viene incluido:

```bash
npm run datos -- ruta/mayo.xlsx ruta/junio.xlsx
npm run validar
```

El reporte debe tener las columnas del formato actual del Digiturno (`NombreOficina`, `Estado`,
`TiempoInicioEspera`, `TiempoEspera`, `TiempoInicioAtencion`, `TiempoAtencion`, `NombreOperador`,
y opcionalmente `IdTurno`, `IdOficina`, `Secuencia`, `NombreCola`, `NombreElementoNodoNivel4`, `OrigenTurno`).
El orden de las columnas y el nombre de la hoja no importan.

### Publicar

`npm run build` genera la carpeta `out/` con archivos estáticos: se publica en Vercel, Netlify, GitHub Pages
o cualquier servidor web, sin backend. En Vercel basta con importar el repositorio.

## Privacidad

El reporte original trae nombres de asesores, documentos y celulares de clientes. **No se versiona**
(`data/*.xlsx` está en `.gitignore`) y el script de procesamiento no escribe ninguno de esos campos:
los nombres de asesores solo se usan en memoria para contar cuántas personas distintas atendieron en cada
oficina y hora. `src/datos/ejemplo.json` contiene solo conteos, tiempos y promedios agregados. En la aplicación, el Excel
se procesa en el navegador del usuario y nunca se envía a un servidor.

## Estructura

```
src/lib/                 el motor (JavaScript puro; fflate para descomprimir el .xlsx)
  xlsx.js                lector de Excel liviano
  digiturno.js           de filas del reporte a visitas y agregados por oficina, día y hora
  calendario.js          festivos de Colombia y próximo día hábil
  validacion.js          recalibración y validación con los datos cargados
  guardado.js            recuerda los datos en el navegador
  erlang.js              teoría de colas: Erlang C y costo del día con arrastre de fila
  pronostico.js          pronóstico de demanda y su validación
  simulacion.js          simulación de eventos discretos de una oficina
  calibracion.js         calibración del simulador contra la operación real
  asignacion.js          motor de asignación: malla, apoyo virtual y citas
  escenario.js           plan y evaluación de un día completo
  plan-texto.js          traduce el plan a instrucciones para el coordinador
src/components/          interfaz (React)
  App.jsx                estado, navegación y cálculo del plan
  vistas/                Tablero, Oficina, Apoyos, Simulador, Cliente, Cómo funciona, Datos
  graficos/              barras, líneas, dispersión y mapa de calor en SVG
src/app/                 Next.js (App Router)
src/datos/               datos agregados y resultados de validación
scripts/                 procesamiento, validación y versión de demostración
tests/                   pruebas automáticas (node --test)
```

## Decisiones de modelado

- **Pronóstico multiplicativo**: nivel reciente del sistema × factor del día de la semana × peso de la oficina
  × perfil horario del mismo día de la semana. Se valida con origen móvil: cada día se pronostica solo con
  los anteriores.
- **Horario por día**: los viernes las oficinas atienden hasta la 1 p. m.; el horario se deduce del histórico.
- **Costo del día con arrastre de fila**: Erlang C supone que cada hora empieza sin fila. En las oficinas
  congestionadas no es así, y por eso el optimizador usa un modelo que hereda la fila de una franja a la
  siguiente y suma la espera aleatoria de Erlang. Agregar un asesor nunca aumenta el costo.
- **Malla voraz**: parte de todos en mostrador y quita, de a una, la hora que menos espera agrega. Con un
  costo convexo, esto da el mejor reparto.
- **Simulación de eventos discretos**: fila única, asesores que cambian por franja, tiempos de atención
  tomados de la distribución real de cada oficina, abandono por paciencia exponencial estimada con máxima
  verosimilitud, y asesores virtuales que solo atienden trámites que admiten atención a distancia.
- **Calibración**: un factor de capacidad efectiva por oficina, ajustado con los días anteriores a los de prueba (los últimos 5 días cargados).
  "Asesor activo en la hora" no equivale a una hora completa atendiendo.

## Supuestos y límites

- **Trámites atendibles a distancia** (50 % por defecto) y **clientes dispuestos a agendar** (15 % por
  defecto) son supuestos. Son las preguntas 3 y 4 enviadas a Surtigas. El simulador permite cambiarlos.
- Con un solo mes no se aprenden bien los festivos ni el ciclo de facturación; cada mes que se cargue ayuda.
- El plan del próximo día se compara con la operación habitual (mediana de las últimas 4 semanas de ese día
  de la semana), porque aún no hay llegadas reales.
- Las ausencias se simulan a mano; con el registro de ausencias se tomarían solas.
- El prototipo lee el reporte exportado; en operación leería la fila del Digiturno en tiempo real.
- La simulación subestima un poco el abandono (3,5 % simulado contra 6,1 % real en la semana de prueba).
  Los dos escenarios usan el mismo modelo, así que la comparación entre ellos no se sesga.
