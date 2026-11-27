# Guion de la demostración (8 a 9 minutos)

Antes de empezar: en la pestaña **Datos**, pulsar **Volver al ejemplo** si quedó algo cargado de un ensayo, y
tener a mano el archivo `Historicos_Turnos_MAY2026.xlsx`. La aplicación abre en el **martes 26 de mayo**,
un día de prueba que el modelo no vio.

## 1. El problema, con sus datos (1 min) · pestaña Tablero

- Activar **"Como se operó"** en el mapa de calor. Cartagena, Sincelejo y Montería en azul oscuro de 8 a 11.
- Frase: *"Esto es su reporte del Digiturno de mayo, procesado. Cada celda es la espera promedio en esa
  oficina y esa hora."*

## 2. Lo que hace Squirrow (1 min) · mismo lugar

- Cambiar a **"Con Squirrow"**. Señalar los indicadores: horas de espera −48 %, espera promedio de 34 a 18 min.
- Frase clave: *"Con la misma gente y las mismas horas. Squirrow no agrega personal, reorganiza."*

## 3. Un caso concreto (2 min) · clic en Cartagena

- Gráfico **Asesores en mostrador**: *"Ese día había 5 asesores a las 7 de la mañana con 51 clientes llegando,
  y 10 a las 3 de la tarde con 11. Squirrow pone 10 en la mañana."*
- Gráfico **Demanda por hora**: el pronóstico de la tarde anterior contra lo que llegó.
- Subir **Ausencias del día** a 2: *"Si entran dos incapacidades a las 7:40, Squirrow recalcula en un
  segundo. Hoy eso se resuelve a punta de llamadas."*

## 4. Sus propios Excel (1 min) · botón Cargar Excel

- Arrastrar `Historicos_Turnos_MAY2026.xlsx`. En unos 3 segundos lo lee, agrupa, recalibra y valida.
- Frase: *"Es el mismo archivo que ustedes exportan. No sale de este computador: se procesa en el navegador
  y solo quedan totales por oficina y hora. Cada mes suben el nuevo y Squirrow se reajusta."*
- Señalar: *"22.609 filas son 20.273 visitas: cuando un cliente hace dos trámites, el Digiturno escribe dos
  filas."*
- **Ver el plan**: plan para el **lunes 1 de junio**, el siguiente día hábil. *"Un lunes habitual tendría
  1.140 horas de espera; con el plan, unas 744."* Mostrar **Copiar plan**: el texto listo para WhatsApp.

## 5. Apoyos y citas (1 min) · pestaña Apoyos y citas

- Quién presta, quién recibe, a qué hora. Leer las reglas: solo presta quien tiene holgura, nadie se queda solo.
- Citas: cuántas ofrecer y en qué horas.

## 6. La validación (1,5 min) · pestaña Cómo funciona

- *"El simulador, calibrado con los días anteriores, predijo la última semana con correlación de 0,92."*
- *"La semana de prueba son días que el modelo no vio: −19 % solo con la malla, −42 % con todo."*

## 7. Lo que necesitamos de ustedes (1 min) · pestaña Simulador

- Mover los dos deslizadores a cero: *"En el peor caso, sin atención virtual y sin citas, la malla sola baja
  la espera 18 %."*
- *"Para fijar estos números necesitamos sus respuestas: qué trámites admiten atención virtual y por qué el
  agendamiento atiende solo el 1,1 % de las visitas."*
- Cerrar con la vista del cliente si hay tiempo: página web y WhatsApp, sin app.

## Preguntas probables

- **¿Por qué no una app?** Nadie la instala para un trámite de dos veces al año; WhatsApp ya lo tienen todos.
- **¿De dónde salen los asesores extra de la mañana?** De las horas de la tarde: las mismas horas totales,
  repartidas donde está la demanda.
- **¿Qué pasa con junio?** Se sube el Excel de junio marcando *Sumar a los datos actuales*; con más meses el
  pronóstico aprende el ciclo de facturación y los festivos.
- **¿Qué falta para operar?** Registro de ausencias, más meses de histórico, la malla real y la conexión en
  tiempo real con el Digiturno.
