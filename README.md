# FitnesApp

App personal para registrar entrenamientos (ejercicio → series → peso → repeticiones), comparar semana contra semana y llevar peso, calorías y alimentos. Interfaz limpia estilo Apple, modo oscuro automático, funciona en celular y computadora.

## Cómo usarla

Sin instalación ni dependencias:

```bash
python3 -m http.server 8080   # o: npm start
# abre http://localhost:8080
```

También puedes abrir `index.html` directo en el navegador (el modo sin conexión/instalable requiere servirla por http).

## Qué incluye

- **Resumen**: avance de la meta semanal, estado por ejercicio y cambio vs la semana pasada.
- **Entreno**: por ejercicio, cada serie con su peso, meta y repeticiones. Lo capturas una vez; cada semana nueva se crea sola con la misma estructura (pesos y metas) y las repeticiones vacías. La semana pasada aparece como referencia en cada casilla. Botón "Meta +1" y sugerencia automática cuando cumpliste todo.
- **Progreso**: totales por semana (reps o volumen), tabla semana vs semana y gráfica por ejercicio. La comparación solo usa series llenadas en ambas semanas.
- **Nutrición**: peso diario con tendencia, registro de comidas (gramos o piezas) con calorías y macros, plan de calorías para llegar a un peso meta (Mifflin-St Jeor, ritmo suave/moderado/rápido) y base de alimentos por 100 g editable.
- **Ajustes**: respaldo/importación en JSON.

## Datos

Se guardan en `localStorage` del navegador (solo en ese dispositivo). Para pasarlos a otro: Ajustes → Descargar respaldo → Importar en el otro.

## Estructura

```
index.html, css/styles.css
js/foods.js    alimentos base
js/logic.js    lógica pura (semanas, comparaciones, calorías)
js/store.js    guardado y respaldo
js/charts.js   gráficas SVG
js/views.js    pantallas
js/app.js      eventos y arranque
tests/         npm test
```

## Ideas pendientes

Temporizador de descanso, notas por serie, fotos de progreso, alimentos con código de barras, sincronización entre dispositivos.

Publicada en https://mytdjournal.github.io/FitnesApp/
