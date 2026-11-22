# Simulador de trimado y maniobras del J/80

## Experiencia de regata

El jugador prepara una maniobra para cinco tripulantes, incluido el patrón, y la reproduce en un J/80 en 3D. Puede pausar en el instante en que cambia la forma de una vela, girar la cámara alrededor del barco, acercarse al grátil o a los catavientos y examinar la posición de cada tripulante. Después modifica una orden y compara ambos intentos bajo el mismo viento.

La primera versión se dirige a tripulaciones de regata y cubre ceñida y viradas, navegación con spi asimétrico y trasluchadas, y pasos de boya con izada y arriada. Se propone empezar el desarrollo por una virada, que permite probar timón, mayor, foque y reparto de pesos en un único ejercicio.

## Programación de las maniobras

La pantalla de ordenador combinará la vista 3D en Three.js con una línea de tiempo de cinco filas. Cada tarea tendrá un responsable, una acción y una referencia de inicio. El jugador podrá vincularla al comienzo o al final de otra tarea y aplicar un desfase. Una orden inicial dará origen a la secuencia. Al desplazar una tarea, se actualizarán todas las que dependan de ella.

| Forma de ordenar un ajuste | Ejemplo |
| --- | --- |
| Por cantidad y duración | Largar 10 cm de escota de mayor en 2 s. |
| Por una marca física | Llevar el carro de mayor a crujía desde su posición actual. |
| Por una señal visible | Largar escota de spi hasta que empiece a plegarse el grátil. Otra tarea enlazada podrá recuperar tensión. |

La señal de la vela determinará cuándo termina un ajuste. Si la señal tarda en aparecer, también se retrasarán las tareas vinculadas a su final. Antes de reproducir se señalarán dependencias circulares y tareas incompatibles asignadas a una misma persona. Durante la reproducción se podrá ver si un tripulante sigue actuando, ha terminado o ha llegado al tope de un control.

## Qué debe simular el barco

| Elemento | Controles y respuesta que debe poder observar el jugador |
| --- | --- |
| Mayor y aparejo | Escota, carro, contra, pajarín, cunningham, driza y backstay. Mostrar cómo cambian la profundidad, la posición de la bolsa, la torsión y la apertura de la baluma. Incluir una configuración inicial del aparejo según la guía elegida. |
| Foque | Driza, escotas y posición de los carros. Mostrar el cambio de forma por alturas, los catavientos de ambas caras, la interacción con la mayor y el paso del foque de una banda a otra. |
| Spi asimétrico | Botalón, driza, cabo de amura y escotas. Representar izada, llenado, inicio de pliegue en el grátil, colapso, recuperación, trasluchada y arriada. |
| Viento | Regular intensidad en nudos y dirección. Añadir rachas y roles reproducibles y un perfil vertical de intensidad y dirección. Calcular el viento aparente que recibe cada zona de la vela según el movimiento del barco. |
| Flujo visible | Superponer trazas de aire al modelo y permitir ocultarlas para leer los catavientos. La forma de las velas, sus señales visuales y las fuerzas que mueven el barco deben responder al mismo estado de trimado. |
| Casco, timón y escora | Calcular avance, abatimiento, giro y balance. El viento ejerce un momento escorante y el casco, la quilla y la distribución del peso intervienen en el equilibrio. Cada tripulante tendrá masa, posición y tiempo de desplazamiento entre bandas. |

## Calibración y evaluación

La geometría partirá de las especificaciones de J/Boats. Para calibrar la velocidad estabilizada se compararán distintos rumbos e intensidades de viento con la polar publicada para el J/80. Los ajustes de partida y las tendencias de trimado se contrastarán con guías de velerías identificadas por edición. [Especificaciones de J/Boats](https://jboats.com/j80-tech-specs) · [Polar del manual del J/80, pág. 11](https://yachting.web.cern.ch/documentation/keelboats/files/j80/J80_Owner_Guide.pdf) · [Guía de trimado de North Sails](https://www.northsails.com/en-es/blogs/north-sails-blog/j80-tuning-guide)

La polar describe rendimiento en navegación estabilizada. El tiempo de recuperación tras una virada, el llenado del spi y el flujo local serán estimaciones del modelo dinámico. La revisión de cada ejercicio identificará qué magnitudes tienen referencia publicada y cuáles dependen de esa estimación.

La revisión de la maniobra ofrecerá tres vistas.

- **Rendimiento.** Velocidad mínima, tiempo hasta recuperar el 95 % de la velocidad de entrada y avance efectivo hacia barlovento o la boya, según el ejercicio.
- **Trimado y coordinación.** Eventos en la línea de tiempo que permitan volver al instante exacto, identificar la orden en ejecución y observar la vela, la escora y la velocidad.
- **Comparación de intentos.** Dos repeticiones sincronizadas, con la misma situación inicial y la misma evolución del viento. Se podrán superponer las trayectorias y las curvas de velocidad y escora.

## Hitos de desarrollo y pruebas de aceptación

| Hito | Prueba que debe superar |
| --- | --- |
| 1. Virada completa en ordenador | Programar las cinco filas, ejecutar una virada con mayor y foque, pausar, orbitar y hacer zoom. Repetir adelantando únicamente el cambio de banda y comparar las curvas de escora y velocidad. |
| 2. Trimado y viento | Ejecutar ajustes por cantidad, marca y señal visible. Repetir una racha y un role con el mismo perfil vertical, inspeccionar el flujo a varias alturas y documentar la desviación de velocidad frente a la polar en condiciones estabilizadas. |
| 3. Spi y pasos de boya | Completar una izada en barlovento, una trasluchada y una arriada en sotavento. Cambiar el orden de dos tareas y revisar sus consecuencias en la vela y la trayectoria. |
| 4. Uso sin conexión | Instalar la aplicación, cerrar el navegador, desconectar internet y abrirla de nuevo. Crear, guardar y reabrir una maniobra, ejecutarla y compararla con un intento guardado. |

Se propone una única aplicación web instalable para los dos usos elegidos. El motor de simulación avanzará con un paso de tiempo fijo, independiente de la cámara y del refresco de pantalla. La instalación conservará en el ordenador la aplicación, el modelo 3D y los recursos necesarios. Las maniobras y repeticiones se guardarán localmente.
