'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const STANDARD_TYPES = 7;
const LINE_SCORES = [0, 100, 300, 500, 800];
const QUEUE_SIZE = 5;
const MAX_DT = 100; // ms: avoids time jumps after the tab was hidden

// Mechanics check these flags, never the mode name
const MODES = {
  classic: { name: 'Clásico', combos: false, extraPieces: false, powerUps: false, abilities: false },
  modern: { name: 'Moderno', combos: true, extraPieces: true, powerUps: true, abilities: true },
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlayButtons = document.getElementById('overlay-buttons');
const themeToggle = document.getElementById('theme-toggle');

let gridColor = '#22222e';
let shineColor = 'rgba(255,255,255,0.12)';

// state: 'menu' | 'playing' | 'paused' | 'choosing' | 'over'
let state, mode, board, current, queue, score, lines, level, lastTime, dropAccum, dropInterval, animId;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim();
  shineColor = styles.getPropertyValue('--block-shine').trim();
  // Redibujar: fuera de la partida no hay requestAnimationFrame activo
  if (board) { draw(); drawPreviews(); }
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function makePiece(type) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPiece() {
  return makePiece(Math.floor(Math.random() * STANDARD_TYPES) + 1);
}

function fillQueue() {
  while (queue.length < QUEUE_SIZE) queue.push(randomPiece());
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryMove(dx, dy) {
  if (collide(current.shape, current.x + dx, current.y + dy)) return false;
  current.x += dx;
  current.y += dy;
  return true;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function isFullRow(row) {
  return row.every(v => v !== 0);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (isFullRow(board[r])) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  return cleared;
}

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function scoreClear(cleared) {
  if (!cleared) return;
  lines += cleared;
  score += LINE_SCORES[Math.min(cleared, 4)] * level;
  level = Math.floor(lines / 10) + 1;
  dropInterval = speedFor(level);
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (tryMove(0, 1)) score += 1;
  else lockPiece();
}

function lockPiece() {
  merge();
  scoreClear(clearLines());
  updateHUD();
  spawn();
}

function spawn() {
  current = queue.shift();
  fillQueue();
  dropAccum = 0;
  drawPreviews();
  if (collide(current.shape, current.x, current.y)) endGame();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = shineColor;
  context.fillRect(x * size + 1, y * size + 1, size - 2, Math.ceil(size * 0.13));
  context.globalAlpha = 1;
}

function drawShape(context, shape, x, y, size, alpha) {
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(context, x + c, y + r, shape[r][c], size, alpha);
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function drawBoard() {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBoard();

  // no piece in the menu; on game over the piece that didn't fit overlaps the stack
  if (!current || state === 'over') return;

  drawShape(ctx, current.shape, current.x, ghostY(), BLOCK, 0.2);
  drawShape(ctx, current.shape, current.x, current.y, BLOCK);
}

// Draws a piece centred in a 4×4 grid whose top-left corner is (0, top) in cells
function drawPreview(context, piece, cell, top = 0) {
  const offX = Math.floor((4 - piece.shape[0].length) / 2);
  const offY = Math.floor((4 - piece.shape.length) / 2);
  drawShape(context, piece.shape, offX, top + offY, cell);
}

function drawPreviews() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (queue.length) drawPreview(nextCtx, queue[0], 30);
}

function showOverlay(title, text, buttons) {
  overlayTitle.textContent = title;
  overlayScore.textContent = text;
  overlayButtons.replaceChildren(...buttons.map(({ label, action, disabled }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'overlay-btn';
    button.textContent = label;
    button.disabled = Boolean(disabled);
    button.addEventListener('click', action);
    return button;
  }));
  overlay.classList.remove('hidden');
}

function endButtons() {
  return [
    { label: 'Reiniciar', action: () => startGame(mode) },
    { label: 'Menú', action: showMainMenu },
  ];
}

function finishGame(title) {
  state = 'over';
  cancelAnimationFrame(animId);
  draw();
  showOverlay(title, `Puntuación: ${score.toLocaleString()}`, endButtons());
}

function endGame() {
  finishGame('GAME OVER');
}

function pause() {
  state = 'paused';
  cancelAnimationFrame(animId);
  showOverlay('PAUSA', '', [{ label: 'Continuar', action: resume }, ...endButtons()]);
}

function resume() {
  state = 'playing';
  overlay.classList.add('hidden');
  lastTime = performance.now();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

function togglePause() {
  if (state === 'playing') pause();
  else if (state === 'paused') resume();
}

function update(dt) {
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!tryMove(0, 1)) lockPiece();
  }
}

function loop(ts) {
  if (state !== 'playing') return;
  const dt = Math.min(Math.max(ts - lastTime, 0), MAX_DT);
  lastTime = ts;
  update(dt);
  if (state !== 'playing') return; // cancelAnimationFrame can't stop the frame already running
  draw();
  animId = requestAnimationFrame(loop);
}

function resetStats() {
  board = createBoard();
  current = null;
  queue = [];
  score = 0;
  lines = 0;
  level = 1;
  dropInterval = speedFor(level);
  dropAccum = 0;
  updateHUD();
}

function startGame(selected) {
  mode = selected;
  resetStats();
  state = 'playing';
  fillQueue();
  spawn();
  resume();
}

function showMainMenu() {
  state = 'menu';
  cancelAnimationFrame(animId);
  resetStats();
  draw();
  drawPreviews();
  showOverlay('TETRIS', 'Elige un modo',
    Object.values(MODES).map(m => ({ label: m.name, action: () => startGame(m) })));
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (state !== 'playing') return;
  switch (e.code) {
    case 'ArrowLeft':
      tryMove(-1, 0);
      break;
    case 'ArrowRight':
      tryMove(1, 0);
      break;
    case 'ArrowDown':
      e.preventDefault();
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      e.preventDefault();
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

themeToggle.addEventListener('click', () => {
  const isLight = document.documentElement.dataset.theme === 'light';
  applyTheme(isLight ? 'dark' : 'light');
  themeToggle.blur(); // evita que Espacio/Enter reactive el botón durante el juego
});

applyTheme('dark');

showMainMenu();
