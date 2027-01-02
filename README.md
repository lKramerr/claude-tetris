# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `game.js`](#3-gamejs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) con colores diferenciados.
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Niveles** que aumentan cada 10 líneas y aceleran la caída.
- **Pausa** y **Game Over** con opción de reinicio o vuelta al menú.
- **Modo claro / oscuro**.

Al abrir el juego se elige un modo:

| Modo     | Qué incluye                                                  |
| -------- | ------------------------------------------------------------ |
| Clásico  | Solo las reglas clásicas de arriba                           |
| Moderno  | Combos, piezas nuevas, power-ups y habilidades (con Hold)    |
| Desafíos | Puntuación con combos más un objetivo concreto               |

### Combos (Moderno y Desafíos)

`puntos = base × nivel × combo × B2B`

- **Combo**: limpiar en turnos consecutivos multiplica x2, x3… (máximo x10).
- **T-spin**: base 400 / 800 / 1200 / 1600 (0–3 líneas).
- **Back-to-back** (Tetris o T-spin seguidos): ×1.5.
- **Perfect Clear**: +2000 × nivel.

### Piezas nuevas (Moderno)

`+`, `U`, `Y` y `3×3` hueca aparecen el 10 % de las veces. Tras un Tetris se recibe una pieza `1×1`.

### Power-ups (Moderno)

Cada 10 líneas llega una pieza con icono. El efecto se activa al fijarse, centrado en la celda del icono. Cada celda destruida vale 10 puntos.

| Icono | Efecto                                                                                      |
| ----- | ------------------------------------------------------------------------------------------- |
| 💣    | Destruye un área 3×3                                                                        |
| ⚡    | Limpia su fila y su columna                                                                 |
| 🎨    | Convierte el color más abundante en comodines; una fila con comodín se limpia aunque le falte 1 celda |
| ⬇️    | Compacta los huecos de cada columna                                                         |
| ❄️    | Detiene la caída 5 s                                                                        |

### Habilidades (Moderno)

Cada línea suma 10 de energía (máximo 100). `E` abre el selector.

| Tecla | Habilidad                                         | Costo |
| ----- | ------------------------------------------------- | ----- |
| `1`   | Hold (también con `C` / `Shift`), 1 vez por pieza | 25    |
| `2`   | Ver las siguientes 5 piezas (durante 10 piezas)   | 40    |
| `3`   | Cambiar la pieza actual por otra                  | 50    |
| `4`   | Ralentizar la caída 10 s                          | 60    |
| `5`   | Deshacer la última colocación                     | 75    |

### Desafíos

| Desafío          | Objetivo                                                              |
| ---------------- | --------------------------------------------------------------------- |
| Sprint           | 40 líneas en 2 minutos                                                |
| Basura           | Sobrevivir 2 minutos con una fila de basura cada 10 s                 |
| Bloques fijos    | Eliminar todos los bloques grises pre-colocados                       |
| Invisible        | 20 líneas; las piezas desaparecen al fijarse                          |
| Rotación inversa | 30 líneas desde el nivel 5; desde el nivel 6 la rotación se invierte  |

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar la pieza en sentido horario |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `P`       | Pausar / reanudar                 |
| `M`       | Activar / silenciar sonido        |
| `E`       | Habilidades (Moderno)             |
| `C` / `Shift` | Hold (Moderno)                |

---

## Cómo funciona

El juego se compone de tres archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, objetivo del desafío, vista de la siguiente pieza y la lista de controles.
- Una columna con el selector de tema, la energía, el Hold y la cola de piezas.
- Un overlay para el menú, la pausa, las habilidades y el fin de partida.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_: fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays.

### 3. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Estados y modos**: `state` (`menu`, `playing`, `paused`, `choosing`, `over`) y flags por modo en `MODES`.
- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color: 1–12 piezas, 13 basura/bloques fijos, 14 comodín.
- **Piezas**: definidas como matrices cuadradas. Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima.
- **Puntuación**: en Clásico usa la tabla `[0, 100, 300, 500, 800]` multiplicada por el nivel actual (en los otros modos se añaden combos); el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila.
- **Nivel y velocidad**: el nivel sube cada 10 líneas; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2`.

### Flujo del juego

```
showMainMenu() → startGame(modo)
  ├─ resetStats()                   → tablero y contadores
  ├─ fillQueue()                    → cola de 5 piezas
  ├─ spawn()                        → saca current de la cola
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ update(dt): temporizadores, desafío y gravedad (o lockPiece())
     ├─ draw()  (grid + tablero + ghost + pieza actual + efectos)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa / hold / habilidades
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), o se fija por encima del tablero, se dispara `endGame()` y se muestra el overlay de **Game Over**.

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color, `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html      # Estructura del DOM y canvas
├── style.css       # Estilos del juego (dark theme)
├── game.js         # Toda la lógica del Tetris (~900 líneas)
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js`:

| Constante      | Significado                              | Por defecto           |
| -------------- | ---------------------------------------- | --------------------- |
| `COLS`         | Columnas del tablero                     | `10`                  |
| `ROWS`         | Filas del tablero                        | `20`                  |
| `BLOCK`        | Tamaño en píxeles de cada celda          | `30`                  |
| `COLORS`       | Paleta de colores por tipo de celda      | 14 colores            |
| `EXTRA_CHANCE` | Probabilidad de pieza especial           | `0.1`                 |
| `LINES_PER_POWER` | Líneas entre power-ups                | `10`                  |
| `ENERGY_PER_LINE` | Energía por línea                     | `10`                  |
| `ABILITIES`    | Habilidades y sus costos                 | 25 – 75               |
| `CHALLENGES`   | Objetivos de cada desafío                | 5 desafíos            |
| `LINE_SCORES`  | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]` |
| `dropInterval` | Velocidad inicial de caída en ms         | `1000`                |

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
