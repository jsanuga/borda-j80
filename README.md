# Borda · Simulador de regata J/80

Aplicación local de Three.js para programar cinco tripulantes, reproducir maniobras y comparar el rendimiento con idénticas condiciones de partida. Incluye virada por avante, trasluchada con spi, izada en barlovento y arriada en sotavento.

## Abrir en este equipo

En la carpeta del proyecto, ejecuta `npm start` y abre [Borda en el navegador](http://localhost:4180/). El comando compila los archivos y sirve la aplicación en el puerto 4180 de la interfaz local. Las dependencias ya instaladas permiten arrancar sin internet. Para preparar una copia nueva desde el código fuente, instala Node.js 22 y ejecuta `npm ci` una vez.

La aplicación se abre en **Regata**. Puedes pasar a **Maniobras** desde la cabecera o pulsar **?** para consultar la ayuda de ambas pantallas.

Para instalarla en el portátil del club, abre esa misma dirección en Chrome o Edge e instala Borda desde el menú del navegador. Conserva el mismo perfil y dirección al volver a abrirla. El servicio de caché conserva todos los módulos, iconos y recursos del visor. Las maniobras, el borrador y los intentos se guardan en ese perfil.

## Compartir la versión 2

En la carpeta `compartir`, **Borda-J80-v2.html** contiene el simulador completo y se abre directamente en un navegador con WebGL 2. **Borda-J80-v2.exe** abre esa misma copia con el navegador predeterminado de Windows. Cada persona guarda sus ejercicios en su propio navegador. Para regenerar los archivos, ejecuta `npm run share`. En Windows se generan ambos formatos y en otros sistemas se genera el HTML.

Para ofrecer la copia portátil mediante GitHub Pages, sube el HTML con el nombre `index.html` a la raíz de un repositorio público. En **Settings → Pages**, elige **Deploy from a branch**, selecciona `main` y `/(root)` y guarda. GitHub mostrará la dirección pública. Para distribuir la versión web instalable, puedes subir el contenido de `dist` a esa misma raíz después de ejecutar `npm run build`. [Publicar desde una rama en GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Primer ejercicio

En **Regata**, pulsa **Iniciar presalida** para abrir el minuto de preparación. Busca posición al sur de la línea y crúzala hacia el norte después de la señal. Si sales antes de tiempo, un aviso indica que debes volver al lado de presalida y cruzar de nuevo. Al completar la segunda vuelta, el reloj se detiene en la línea de llegada y se abre el resultado. Puedes volver a consultarlo con **Resultado**. En pantallas pequeñas usa los botones inferiores para alternar entre visor, carta, trimado y gobierno. La boya de barlovento está a 1.852 m del centro de la línea. Deja por babor las boyas de barlovento, sotavento y barlovento, en ese orden. Termina la segunda popa cruzando entre los extremos de la línea hacia el sur. La carta permite alternar entre proximidad y recorrido. El reloj admite 1×, 5×, 15× y 30×.

Las flechas izquierda y derecha ajustan el rumbo objetivo en pasos de 5°. **Gobierno manual** permite introducir un rumbo de compás. **M**, **F** y **S** cazan las escotas de mayor, foque y spi. Con **Mayús** las largan. **Atajos** abre la tabla completa de los 15 controles. En regata cada pulsación modifica la consigna en cinco puntos mientras el barco sigue navegando.

Cada salida sortea un viento que evoluciona suavemente durante todo el recorrido, entre 7,5 y 16,5 kn y hasta 16° a cada lado del norte. **Nueva regata → Mismo viento** repite la secuencia completa. En meta se comparan los tiempos desde la señal en la salida, las tres boyas y la llegada. El J/80 de referencia sale de tu posición y usa el mismo viento, controles, inercia y reglas. Navega dos alternativas con distintos márgenes de rodeo y muestra el recorrido válido más rápido. La carta superpone las dos estelas. La columna **Ideal de polar** estima el mejor tiempo teórico desde la misma posición, con maniobras instantáneas y boyas puntuales, en pasos de un segundo.

### Biblioteca de maniobras

En **Maniobras** hay cuatro secuencias canónicas y doce rumbos de partida. Ceñida, descuartelar, través, largo y aleta están disponibles por las dos amuras, además de popa y proa al viento. Todas las tarjetas se programan a 12 kn del 325°, con el mismo perfil vertical. Las maniobras guardadas en versiones anteriores adoptan ese viento al abrir la biblioteca.

- **Consultar solución** muestra el trimado, la distribución de pesos y la secuencia de la tarjeta.
- **Simulador** abre el barco y la línea de tiempo. La primera edición de una plantilla crea una copia en **Mis maniobras**. Los ajustes posteriores se guardan en esa copia. **Guardar** permite darle nombre.
- **Análisis** compara la maniobra con su plantilla canónica y con los intentos compatibles guardados en su tarjeta. Puedes sincronizar los barcos en 3D y volver al simulador desde cualquier evento.
- **Nueva maniobra basada en esta** crea inmediatamente una tarjeta en **Mis maniobras**. Puedes usar otra copia personal como punto de partida.

**Regata → Gobierno** ofrece los doce rumbos y las cuatro maniobras canónicas. Los rumbos amurados a estribor están en verde, los de babor en rojo y los dos sobre el eje del viento en blanco. Al pulsar una maniobra, el barco busca su rumbo de entrada y ejecuta las órdenes de timón, velas y tripulación. El botón se rellena según avanzan las órdenes. Al terminar se marca el rumbo canónico más próximo al ángulo de salida y se muestra el ángulo que sigue el barco respecto al viento. Si la regata está en pausa, reanuda el reloj para ver el movimiento. **Trimado y pesos** permite ajustar las velas y la tripulación durante la ejecución. **Gobierno manual** devuelve el timón al patrón.

En el simulador, **Restablecer velas y tripulación** recupera el aparejo, las velas y los cinco puestos de la plantilla. Para recuperar también las órdenes originales, abre **Solución canónica → Restablecer maniobra completa**.

Cada tarea indica responsable, control y referencia de comienzo. Los movimientos de banda van de −100 % (babor) a +100 % (estribor). Las órdenes de cabo admiten centímetros o marcas de recorrido. Las escotas también admiten una señal que pone fin al ajuste. Las tareas dependientes siguen el comienzo o el final efectivo de su referencia. La línea de tiempo señala órdenes incompatibles y ciclos.

## Modelo y referencias

El motor avanza en pasos de 0,1 s. El rumbo y la velocidad modifican el viento aparente. El trimado modifica la apertura, la torsión, la profundidad y la eficiencia de las velas. La escora responde al momento del viento y al reparto del peso. La velocidad tiende hacia la polar según el trimado, el abatimiento y la pérdida durante el giro. El viento puede tener un pulso de intensidad y dirección, y un perfil vertical. La lectura del viento real se refiere a 5 m de altura.

La tabla de velocidad usa datos ORC de 6 a 20 kn. Por debajo de ese intervalo se interpola hasta la calma y por encima se conserva la referencia de 20 kn. La matriz North Sails sirve para configurar los obenques en escala Loos B. Las dimensiones principales proceden del fabricante. [Certificado ORC J/80 de 2022](https://data.orc.org/public/od/2022/j80.od.html?nav=1) · [Guía de trimado North Sails](https://www.northsails.com/en-es/blogs/north-sails-blog/j80-tuning-guide) · [Especificaciones de J/Boats](https://jboats.com/j80-tech-specs)

Las secciones del casco, la deformación de los paños, la interacción entre velas y las trazas del viento son aproximaciones. La dinámica de giro, llenado del spi, balance y movimiento de los tripulantes usa parámetros de entrenamiento. La validación cuantitativa con telemetría durante maniobras reales queda pendiente.

### Comprobación de las condiciones iniciales

Velocidades en nudos con los cinco pesos y el trimado inicial de cada plantilla, viento estable, mar plano y obenques de referencia para cada intensidad. El objetivo ORC se interpola al ángulo indicado. La diferencia muestra cuánto se aparta esa configuración concreta de la polar.

| Viento real | Ceñida 46°, modelo / polar | Diferencia | Portante 143°, modelo / polar | Diferencia |
| --- | --- | --- | --- | --- |
| 6 kn | 4,61 / 4,55 | +1,4 % | 4,24 / 4,62 | −8,2 % |
| 12 kn | 6,30 / 6,14 | +2,6 % | 6,97 / 7,03 | −0,9 % |
| 20 kn | 5,26 / 6,33 | −16,9 % | 10,83 / 11,22 | −3,5 % |

Para el balance, el motor combina la presión dinámica, el área desplegada y el brazo de cada vela con el peso y el brazo transversal de cada tripulante. Para estimar la rigidez inicial utiliza el momento adrizante a un grado. [Documentación del VPP de ORC, sección 4.4.4](https://orc.org/uploads/files/ORC-VPP-Documentation-2023.pdf)

## Desarrollo

- `npm test` comprueba polares, maniobras, dependencias entre acciones, escora y repetibilidad.
- `npm run build` genera la aplicación instalable con sus dependencias en `dist`. El identificador de caché se calcula a partir del contenido compilado.
- `npm start` vuelve a compilar y arranca el servidor local. Para probar cambios con el servidor abierto, ejecuta `npm run build` y vuelve a cargar el navegador cuando se active la nueva versión del servicio de caché.
