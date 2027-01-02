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
  '#f06292', // + - pink
  '#4db6ac', // U - teal
  '#dce775', // Y - lime
  '#b0bec5', // 1×1 - silver
  '#a1887f', // 3×3 hollow - brown
  '#78909c', // garbage / fixed blocks - slate
  '#ff4081', // wildcard - magenta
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
  [[0,8,0],[8,8,8],[0,8,0]],                  // +
  [[9,0,9],[9,9,9],[0,0,0]],                  // U
  [[0,0,0,0],[0,10,0,0],[10,10,10,10],[0,0,0,0]], // Y
  [[11]],                                     // 1×1
  [[12,12,12],[12,0,12],[12,12,12]],          // 3×3 hollow
];

const STANDARD_TYPES = 7;
const EXTRA_TYPES = [8, 9, 10, 12]; // random spawns; 1×1 is only a reward
const SINGLE_TYPE = 11;
const EXTRA_CHANCE = 0.1;
const GARBAGE = 13;
const WILD = 14;
const POWERS = {
  bomb: { name: 'BOMBA', icon: '💣' },
  ray: { name: 'RAYO', icon: '⚡' },
  dye: { name: 'TINTE', icon: '🎨' },
  gravity: { name: 'GRAVEDAD', icon: '⬇️' },
  freeze: { name: 'CONGELAR', icon: '❄️' },
};
const LINES_PER_POWER = 10;
const DESTROYED_CELL_SCORE = 10;
const FREEZE_TIME = 5000; // ms
const MAX_ENERGY = 100;
const ENERGY_PER_LINE = 10;
const PEEK_PIECES = 10;
const SLOW_TIME = 10000; // ms
const SLOW_FACTOR = 2.5;
// Order defines the 1–5 keys; use() returns false when it can't be applied
const ABILITIES = [
  { name: 'Hold (reservar)', cost: 25, ready: () => !holdUsed, use: holdCurrent },
  { name: 'Ver 5 piezas', cost: 40, ready: () => !peekLeft, use: () => { peekLeft = PEEK_PIECES; return true; } },
  { name: 'Cambiar pieza', cost: 50, ready: () => true, use: swapCurrent },
  { name: 'Ralentizar 10s', cost: 60, ready: () => !slowTime, use: () => { slowTime = SLOW_TIME; return true; } },
  { name: 'Deshacer', cost: 75, ready: () => Boolean(undoSnapshot), use: undo },
];
const HOLD = ABILITIES[0];
const LINE_SCORES = [0, 100, 300, 500, 800];
const TSPIN_SCORES = [400, 800, 1200, 1600]; // 0–3 lines
const T_TYPE = 3;
const MAX_COMBO = 10;
const B2B_MULTIPLIER = 1.5;
const PERFECT_CLEAR_SCORE = 2000;
const FX_TIME = 1200;   // ms a floating message stays on screen
const FLASH_TIME = 200; // ms
const QUEUE_SIZE = 5;
const MAX_DT = 100; // ms: avoids time jumps after the tab was hidden

// Mechanics check these flags, never the mode name
const MODES = {
  classic: { name: 'Clásico', combos: false, extraPieces: false, powerUps: false, abilities: false },
  modern: { name: 'Moderno', combos: true, extraPieces: true, powerUps: true, abilities: true },
};

const CHALLENGES = [
  { name: 'Sprint', goal: '40 líneas en 2:00', lines: 40, timeLimit: 120000 },
  { name: 'Basura', goal: 'sobrevive 2:00', survive: 120000, garbageEvery: 10000 },
  { name: 'Bloques fijos', goal: 'elimina los grises', prefill: true },
  { name: 'Invisible', goal: '20 líneas', lines: 20, invisible: true },
  { name: 'Rotación inversa', goal: '30 líneas', lines: 30, startLevel: 5, reverseFrom: 6 },
];
// Bottom rows of the fixed-blocks challenge ('#' = block)
const PREFILL = [
  '#..#...#..',
  '..#...#..#',
  '.#...#..#.',
  '#...#..#..',
  '..#..#...#',
];

function challengeMode(challenge) {
  return { name: challenge.name, combos: true, extraPieces: false, powerUps: false, abilities: false, challenge };
}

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
const goalSection = document.getElementById('goal-section');
const goalEl = document.getElementById('goal');
const abilityPanel = document.getElementById('ability-panel');
const energyBar = document.getElementById('energy-bar');
const energyEl = document.getElementById('energy');
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas.getContext('2d');
const queueSection = document.getElementById('queue-section');
const queueCanvas = document.getElementById('queue-canvas');
const queueCtx = queueCanvas.getContext('2d');
const abilityControls = document.getElementById('ability-controls');
const themeToggle = document.getElementById('theme-toggle');

let gridColor = '#22222e';
let shineColor = 'rgba(255,255,255,0.12)';
let accentColor = '#7aa2f7';
let boardBgColor = '#1a1a25';

// state: 'menu' | 'playing' | 'paused' | 'choosing' | 'over'
let state, mode, board, current, queue, score, lines, level, lastTime, dropAccum, dropInterval, animId;
let combo, b2b, lastMoveRotate, fx, flashTime, freezeTime;
let energy, hold, holdUsed, peekLeft, slowTime, undoSnapshot;
let elapsed, garbageTimer;
let audioCtx, muted = false;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim();
  shineColor = styles.getPropertyValue('--block-shine').trim();
  accentColor = styles.getPropertyValue('--accent').trim();
  boardBgColor = styles.getPropertyValue('--board-bg').trim();
  // Redibujar: fuera de la partida no hay requestAnimationFrame activo
  if (board) { draw(); drawPreviews(); }
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function makePiece(type, power) {
  const shape = PIECES[type].map(row => [...row]);
  return { type, power, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPowerPiece() {
  const keys = Object.keys(POWERS);
  return makePiece(randomStandardType(), keys[Math.floor(Math.random() * keys.length)]);
}

// Filled cell closest to the piece's centre: carries the icon and centres the effect
function powerCell(shape) {
  const cells = shape.flatMap((row, r) => row.flatMap((v, c) => (v ? [{ r, c }] : [])));
  const mr = cells.reduce((sum, cell) => sum + cell.r, 0) / cells.length;
  const mc = cells.reduce((sum, cell) => sum + cell.c, 0) / cells.length;
  const distance = cell => (cell.r - mr) ** 2 + (cell.c - mc) ** 2;
  return cells.reduce((best, cell) => (distance(cell) < distance(best) ? cell : best));
}

// Runs after merge() and before clearLines()
function applyPower(piece) {
  const cell = powerCell(piece.shape);
  const cx = piece.x + cell.c, cy = piece.y + cell.r;
  let destroyed = 0;
  const destroy = (x, y) => {
    if (board[y]?.[x]) {
      board[y][x] = 0;
      destroyed++;
    }
  };

  if (piece.power === 'bomb') {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) destroy(cx + dx, cy + dy);
  } else if (piece.power === 'ray') {
    for (let x = 0; x < COLS; x++) destroy(x, cy);
    for (let y = 0; y < ROWS; y++) destroy(cx, y);
  } else if (piece.power === 'dye') {
    const counts = {};
    board.flat().forEach(v => { if (v && v !== WILD) counts[v] = (counts[v] || 0) + 1; });
    const [top] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    board = board.map(row => row.map(v => (v === Number(top) ? WILD : v)));
  } else if (piece.power === 'gravity') {
    for (let x = 0; x < COLS; x++) {
      const stack = board.map(row => row[x]).filter(v => v);
      for (let y = ROWS - 1; y >= 0; y--) board[y][x] = stack.pop() || 0;
    }
  } else if (piece.power === 'freeze') {
    freezeTime = FREEZE_TIME;
  }

  score += destroyed * DESTROYED_CELL_SCORE;
  showFx([POWERS[piece.power].name], [880, 440, 220]);
}

function randomStandardType() {
  return Math.floor(Math.random() * STANDARD_TYPES) + 1;
}

function randomPiece() {
  if (mode.extraPieces && Math.random() < EXTRA_CHANCE) {
    return makePiece(EXTRA_TYPES[Math.floor(Math.random() * EXTRA_TYPES.length)]);
  }
  return makePiece(randomStandardType());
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
  lastMoveRotate = false;
  return true;
}

function tryRotate() {
  const reversed = level >= mode.challenge?.reverseFrom;
  const rotated = reversed ? rotateCW(rotateCW(rotateCW(current.shape))) : rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      lastMoveRotate = true;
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

// A row holding a wildcard also clears when a single cell is missing
function isFullRow(row) {
  const empty = row.filter(v => !v).length;
  return empty === 0 || (empty === 1 && row.includes(WILD));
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

// T piece whose last move was a rotation, with 3+ of its 4 corners occupied
function isTSpin() {
  if (current.type !== T_TYPE || !lastMoveRotate) return false;
  const filled = [[0, 0], [2, 0], [0, 2], [2, 2]].filter(([dx, dy]) => {
    const x = current.x + dx, y = current.y + dy;
    return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x]);
  });
  return filled.length >= 3;
}

function addLines(cleared) {
  if (mode.abilities) energy = Math.min(MAX_ENERGY, energy + cleared * ENERGY_PER_LINE);
  lines += cleared;
  level = startLevel() + Math.floor(lines / 10);
  dropInterval = speedFor(level);
}

function startLevel() {
  return mode?.challenge?.startLevel || 1;
}

function fixedBlocksLeft() {
  return board.flat().filter(v => v === GARBAGE).length;
}

function goalReached() {
  const challenge = mode.challenge;
  if (challenge?.lines) return lines >= challenge.lines;
  return Boolean(challenge?.prefill) && !fixedBlocksLeft();
}

// Pushes the stack up with a garbage row that has one hole
function addGarbage() {
  if (board[0].some(v => v)) return endGame();
  const row = new Array(COLS).fill(GARBAGE);
  row[Math.floor(Math.random() * COLS)] = 0;
  board.shift();
  board.push(row);
  while (collide(current.shape, current.x, current.y)) current.y--;
}

function updateChallenge(dt) {
  const challenge = mode.challenge;
  if (!challenge) return;
  elapsed += dt;
  if (challenge.timeLimit && elapsed >= challenge.timeLimit) finishGame('TIEMPO AGOTADO');
  else if (challenge.survive && elapsed >= challenge.survive) finishGame('¡VICTORIA!');
  else if (challenge.garbageEvery && (garbageTimer += dt) >= challenge.garbageEvery) {
    garbageTimer -= challenge.garbageEvery;
    addGarbage();
  }
  updateGoal();
}

function formatTime(ms) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function updateGoal() {
  const challenge = mode?.challenge;
  goalSection.classList.toggle('hidden', !challenge);
  if (!challenge) return;
  const limit = challenge.timeLimit || challenge.survive;
  const parts = [];
  if (challenge.lines) parts.push(`${lines}/${challenge.lines} líneas`);
  if (challenge.prefill) parts.push(`${fixedBlocksLeft()} bloques`);
  if (limit) parts.push(formatTime(Math.max(0, limit - elapsed)));
  goalEl.textContent = parts.join(' · ');
}

function scoreClear(cleared, tspin) {
  if (!mode.combos) {
    if (!cleared) return;
    score += LINE_SCORES[Math.min(cleared, 4)] * level;
    addLines(cleared);
    return;
  }

  if (!cleared) {
    combo = 0; // a T-spin without lines scores but doesn't break back-to-back
    if (tspin) {
      score += TSPIN_SCORES[0] * level;
      showFx(['T-SPIN'], [523, 784]);
    }
    return;
  }

  combo++;
  const difficult = tspin || cleared >= 4;
  const backToBack = difficult && b2b;
  const base = tspin ? TSPIN_SCORES[Math.min(cleared, 3)] : LINE_SCORES[Math.min(cleared, 4)];
  const multiplier = Math.min(combo, MAX_COMBO) * (backToBack ? B2B_MULTIPLIER : 1);
  score += Math.round(base * level * multiplier);
  b2b = difficult;

  const messages = [];
  if (tspin) messages.push('T-SPIN');
  else if (cleared >= 4) messages.push('TETRIS');
  if (backToBack) messages.push('BACK-TO-BACK');
  if (combo > 1) messages.push(`COMBO x${Math.min(combo, MAX_COMBO)}`);
  if (board.every(row => row.every(v => !v))) {
    score += PERFECT_CLEAR_SCORE * level;
    messages.push('PERFECT CLEAR');
  }
  addLines(cleared);

  const root = 330 * 2 ** (Math.min(combo, MAX_COMBO) / 12); // pitch rises with the combo
  showFx(messages, difficult ? [root, root * 1.25, root * 1.5, root * 2] : [root, root * 1.5]);
  flashTime = FLASH_TIME;
}

function showFx(messages, notes) {
  if (messages.length) {
    const previous = fx?.time === FX_TIME ? fx.messages : []; // same lock: stack them
    fx = { messages: [...previous, ...messages], time: FX_TIME };
  }
  playSound(notes);
}

function playSound(notes) {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (muted || !AudioContextClass) return;
  audioCtx ||= new AudioContextClass();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  notes.forEach((frequency, i) => {
    const start = audioCtx.currentTime + i * 0.07;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.06, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.12);
  });
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  if (gy !== current.y) lastMoveRotate = false;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (tryMove(0, 1)) score += 1;
  else lockPiece();
}

function pieceInfo({ type, power }) {
  return { type, power };
}

// Swaps the falling piece with the held one (or the next one)
function holdCurrent() {
  const incoming = hold ? makePiece(hold.type, hold.power) : queue[0];
  if (collide(incoming.shape, incoming.x, incoming.y)) return false;
  if (!hold) {
    queue.shift();
    fillQueue();
  }
  hold = pieceInfo(current);
  current = incoming;
  holdUsed = true;
  lastMoveRotate = false;
  dropAccum = 0;
  return true;
}

function swapCurrent() {
  let type;
  do type = randomStandardType(); while (type === current.type);
  const piece = makePiece(type, current.power);
  if (collide(piece.shape, piece.x, piece.y)) return false;
  current = piece;
  lastMoveRotate = false;
  dropAccum = 0;
  return true;
}

// Everything the last placement can change (energy is never refunded)
function takeSnapshot() {
  return {
    board: board.map(row => [...row]),
    current: pieceInfo(current),
    queue: queue.map(pieceInfo),
    hold, holdUsed, score, lines, level, combo, b2b, peekLeft, freezeTime,
  };
}

function undo() {
  const saved = undoSnapshot;
  ({ board, hold, holdUsed, score, lines, level, combo, b2b, peekLeft, freezeTime } = saved);
  current = makePiece(saved.current.type, saved.current.power);
  queue = saved.queue.map(p => makePiece(p.type, p.power));
  dropInterval = speedFor(level);
  dropAccum = 0;
  lastMoveRotate = false;
  fx = null;
  undoSnapshot = null;
  return true;
}

function canUse(ability) {
  return energy >= ability.cost && ability.ready();
}

function useAbility(ability) {
  if (!mode.abilities || !canUse(ability) || !ability.use()) return false;
  energy -= ability.cost;
  updateHUD();
  drawPreviews();
  return true;
}

function openAbilities() {
  state = 'choosing';
  cancelAnimationFrame(animId);
  showOverlay('HABILIDADES', `Energía: ${energy}`, [
    ...ABILITIES.map((ability, i) => ({
      label: `${i + 1}. ${ability.name} · ${ability.cost}`,
      disabled: !canUse(ability),
      action: () => chooseAbility(ability),
    })),
    { label: 'Cancelar (E)', action: resume },
  ]);
}

function chooseAbility(ability) {
  if (useAbility(ability)) resume();
}

function lockPiece() {
  if (mode.abilities) undoSnapshot = takeSnapshot();
  const tspin = mode.combos && isTSpin();
  // garbage can push the falling piece over the top
  if (current.shape.some((row, r) => row.some(v => v) && current.y + r < 0)) return endGame();
  merge();
  if (current.power) applyPower(current);
  const cleared = clearLines();
  const linesBefore = lines;
  scoreClear(cleared, tspin);
  if (mode.extraPieces && cleared >= 4) queue.unshift(makePiece(SINGLE_TYPE));
  const milestone = n => Math.floor(n / LINES_PER_POWER);
  if (mode.powerUps && milestone(lines) > milestone(linesBefore)) queue.unshift(randomPowerPiece());
  updateHUD();
  if (goalReached()) finishGame('¡VICTORIA!');
  else spawn();
}

function spawn() {
  current = queue.shift();
  fillQueue();
  dropAccum = 0;
  lastMoveRotate = false;
  holdUsed = false;
  if (peekLeft) peekLeft--;
  updateHUD();
  drawPreviews();
  if (collide(current.shape, current.x, current.y)) endGame();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  updateGoal();
  updateAbilityPanel();
}

function updateAbilityPanel() {
  abilityPanel.classList.toggle('hidden', !mode?.abilities);
  abilityControls.classList.toggle('hidden', !mode?.abilities);
  energyBar.style.width = `${(energy / MAX_ENERGY) * 100}%`;
  energyEl.textContent = `${energy}/${MAX_ENERGY}`;
  holdCanvas.classList.toggle('dim', holdUsed || energy < HOLD.cost);
  queueSection.classList.toggle('hidden', !peekLeft);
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
  if (colorIndex === WILD) drawIcon(context, '★', x, y, size);
  context.globalAlpha = 1;
}

function drawIcon(context, icon, x, y, size) {
  context.fillStyle = '#fff';
  context.font = `${Math.round(size * 0.65)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(icon, (x + 0.5) * size, (y + 0.55) * size);
  context.textBaseline = 'alphabetic';
}

function drawPiece(context, piece, x, y, size) {
  drawShape(context, piece.shape, x, y, size);
  if (!piece.power) return;
  const cell = powerCell(piece.shape);
  drawIcon(context, POWERS[piece.power].icon, x + cell.c, y + cell.r, size);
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
  // invisible challenge: locked blocks and ghost stay hidden until the game ends
  const invisible = mode?.challenge?.invisible && state !== 'over';
  if (!invisible) drawBoard();

  // no piece in the menu; on game over the piece that didn't fit overlaps the stack
  if (!current || state === 'over') return;

  if (!invisible) drawShape(ctx, current.shape, current.x, ghostY(), BLOCK, 0.2);
  drawPiece(ctx, current, current.x, current.y, BLOCK);
  drawEffects();
}

function drawEffects() {
  if (flashTime > 0) {
    ctx.globalAlpha = 0.25 * (flashTime / FLASH_TIME);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }
  if (freezeTime > 0) drawStatus(`❄️ ${Math.ceil(freezeTime / 1000)}s`, 0);
  if (slowTime > 0) drawStatus(`🐢 ${Math.ceil(slowTime / 1000)}s`, 1);
  if (!fx) return;
  ctx.globalAlpha = Math.min(1, fx.time / 400);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = boardBgColor;
  ctx.fillStyle = accentColor;
  const rise = (FX_TIME - fx.time) / 40;
  fx.messages.forEach((message, i) => {
    const y = canvas.height / 3 + i * 32 - rise;
    ctx.strokeText(message, canvas.width / 2, y);
    ctx.fillText(message, canvas.width / 2, y);
  });
  ctx.globalAlpha = 1;
}

function drawStatus(text, index) {
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = accentColor;
  ctx.fillText(text, 8, 20 + index * 20);
}

// Draws a piece centred in a 4×4 grid whose top-left corner is (0, top) in cells
function drawPreview(context, piece, cell, top = 0) {
  const offX = Math.floor((4 - piece.shape[0].length) / 2);
  const offY = Math.floor((4 - piece.shape.length) / 2);
  drawPiece(context, piece, offX, top + offY, cell);
}

function drawPreviews() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (queue.length) drawPreview(nextCtx, queue[0], 30);
  holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (hold) drawPreview(holdCtx, makePiece(hold.type, hold.power), 20);
  queueCtx.clearRect(0, 0, queueCanvas.width, queueCanvas.height);
  queue.slice(0, QUEUE_SIZE).forEach((piece, i) => drawPreview(queueCtx, piece, 12, i * 4));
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
  updateHUD();
  const time = mode.challenge ? ` · Tiempo: ${formatTime(elapsed)}` : '';
  showOverlay(title, `Puntuación: ${score.toLocaleString()}${time}`, endButtons());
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
  updateChallenge(dt);
  if (state !== 'playing') return;
  flashTime = Math.max(0, flashTime - dt);
  if (fx && (fx.time -= dt) <= 0) fx = null;
  if (freezeTime > 0) {
    freezeTime = Math.max(0, freezeTime - dt);
    return;
  }
  const interval = slowTime > 0 ? dropInterval * SLOW_FACTOR : dropInterval;
  slowTime = Math.max(0, slowTime - dt);
  dropAccum += dt;
  if (dropAccum >= interval) {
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
  level = startLevel();
  elapsed = 0;
  garbageTimer = 0;
  if (mode?.challenge?.prefill) {
    PREFILL.forEach((row, i) => {
      board[ROWS - PREFILL.length + i] = [...row].map(cell => (cell === '#' ? GARBAGE : 0));
    });
  }
  dropInterval = speedFor(level);
  dropAccum = 0;
  combo = 0;
  b2b = false;
  lastMoveRotate = false;
  fx = null;
  flashTime = 0;
  freezeTime = 0;
  energy = 0;
  hold = null;
  holdUsed = false;
  peekLeft = 0;
  slowTime = 0;
  undoSnapshot = null;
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
  mode = null;
  resetStats();
  draw();
  drawPreviews();
  showOverlay('TETRIS', 'Elige un modo', [
    ...Object.values(MODES).map(m => ({ label: m.name, action: () => startGame(m) })),
    { label: 'Desafíos', action: showChallengeMenu },
  ]);
}

function showChallengeMenu() {
  showOverlay('DESAFÍOS', 'Elige uno', [
    ...CHALLENGES.map(c => ({ label: `${c.name}: ${c.goal}`, action: () => startGame(challengeMode(c)) })),
    { label: 'Volver', action: showMainMenu },
  ]);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (e.code === 'KeyM') { muted = !muted; return; }
  if (e.code === 'KeyE') {
    if (e.repeat) return;
    if (state === 'choosing') resume();
    else if (state === 'playing' && mode.abilities) openAbilities();
    return;
  }
  if (state === 'choosing') {
    const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    if (e.code === 'Escape') resume();
    else if (digit) chooseAbility(ABILITIES[digit[1] - 1]);
    return;
  }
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
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      if (!e.repeat) useAbility(HOLD);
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
