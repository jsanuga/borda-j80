# Borda · Simulador de regata J/80

Aplicación local de Three.js para programar cinco tripulantes, reproducir maniobras y comparar el rendimiento con idénticas condiciones de partida. Incluye virada por avante, trasluchada con spi, izada en barlovento y arriada en sotavento.

## Abrir en este equipo

En la carpeta del proyecto, ejecuta `npm start` y abre [Borda en el navegador](http://localhost:4180/). El comando compila los archivos y sirve la aplicación en el puerto 4180 de la interfaz local. Las dependencias ya instaladas permiten arrancar sin internet. Para preparar una copia nueva desde el código fuente, instala Node.js 22 y ejecuta `npm ci` una vez.

Para instalarla en el portátil del club, abre esa misma dirección en Chrome o Edge. Espera al indicador **Disponible sin conexión** e instala Borda desde el menú del navegador. Conserva el mismo perfil y dirección al volver a abrirla. El servicio de caché conserva todos los módulos, iconos y recursos del visor. Las maniobras, el borrador y los intentos se guardan en ese perfil.

## Compartir la versión 1

En la carpeta `compartir`, **Borda-J80-v1.html** contiene el simulador completo y se abre directamente en un navegador con WebGL 2. **Borda-J80-v1.exe** abre esa misma copia con el navegador predeterminado de Windows. Cada persona guarda sus ejercicios en su propio navegador. Para regenerar los archivos, ejecuta `npm run share`. En Windows se generan ambos formatos y en otros sistemas se genera el HTML.

Para ofrecer la copia portátil mediante GitHub Pages, sube el HTML con el nombre `index.html` a la raíz de un repositorio público. En **Settings → Pages**, elige **Deploy from a branch**, selecciona `main` y `/(root)` y guarda. GitHub mostrará la dirección pública. Para distribuir la versión web instalable, puedes subir el contenido de `dist` a esa misma raíz después de ejecutar `npm run build`. [Publicar desde una rama en GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Primer ejercicio

En **Navegación continua** puedes partir de cualquier rumbo de compás o elegir ceñida, través, largo, aleta o popa respecto al viento real. Prepara el viento, el trimado de cada vela y la posición de los cinco tripulantes. **Reproducir** aplica los cambios. Al editar de nuevo se pausa el reloj y el siguiente ajuste se ejecuta desde la posición, velocidad y escora alcanzadas.

El timón corrige hacia el rumbo de compás seleccionado. Si cambia la dirección del viento, cambia el ángulo que recibe el barco. Al pasar el viento de una amura a otra, el modo continuo cambia la escota de trabajo del foque. **Respuesta al ajuste** conserva las lecturas previas y muestra los cambios de velocidad, viento aparente, escora y rumbo, con una gráfica del último minuto. **Nueva navegación** prepara una salida en equilibrio en las condiciones elegidas para la próxima reproducción.

Desde **Viento**, **Velas** o **Tripulación**, pulsa **Restablecer viento, velas y tripulación** y después **Reproducir**. La referencia usa el ángulo de viento real y la amura del instante en que pulsas el botón, al grado más próximo. Si has preparado otro rumbo o dirección de viento, usa esa selección. Recupera 12 kn de viento estable con esa orientación, el aparejo y los cinco puestos con sus pesos y posiciones de referencia. Por ejemplo, un largo de 120° lleva mayor y spi, y al cambiar de amura se invierte el reparto de peso. Los ángulos intermedios tienen su propio ajuste por interpolación. Las marcas y el cambio a spi a partir de 110° son referencias de entrenamiento del simulador.

### Maniobras programadas

1. Abre **Virada por avante** y pulsa **Reproducir**. Usa la rueda para acercarte y arrastra el visor para orbitar. Puedes pausar y recorrer la maniobra con el cursor de tiempo.
2. Selecciona **Cambiar de banda** en la fila de proa. Aumenta un segundo el retraso respecto a la orden del patrón. También puedes arrastrar horizontalmente la tarea.
3. Pulsa **Solución canónica** junto a la línea de tiempo. La ficha muestra la secuencia de referencia del simulador, con el responsable, la consigna, las dependencias y los tiempos de cada orden. **Comparar con mi intento** abre las métricas y las curvas bajo las mismas condiciones iniciales. En **Comparar órdenes de la tripulación** puedes ver el segundo de retraso. **Comparar en 3D** reproduce ambos barcos con un reloj y una cámara comunes.
4. **Guardar** conserva una maniobra editable. **Guardar intento** conserva una configuración para reproducir ese resultado. Los intentos completados durante la reproducción también quedan registrados.

En **Configuración**, pulsa **Restablecer viento, velas y tripulación** para recuperar el viento, el trimado, el aparejo y los cinco puestos iniciales de la maniobra. Se conserva la secuencia de órdenes que hayas programado. Para recuperar también la secuencia original, abre **Solución canónica → Restablecer maniobra completa**.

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

