/*
 * Rotate Four — a Connect Four variant with periodic board rotation.
 *
 * Board model: 6 rows × 7 columns. row 0 is the visual top; gravity
 * pulls toward the maximum-index row. After a 90° rotation we rebuild
 * the matrix in the new orientation and then re-apply gravity, which
 * may produce new four-in-a-row lines for either or both players.
 */

// Square 7×7 board: keeps the Connect-Four feel (7 columns, gravity,
// 4-in-a-row) while letting 90° rotations preserve every piece. A
// rectangular 6×7 board would either lose a row of discs or distort
// dimensions on each spin.
const ROWS = 7;
const COLS = 7;
const EMPTY = 0;
const RED = 1;
const YELLOW = 2;
const PLAYER_INFO = {
  [RED]: { name: 'Red', cls: 'red' },
  [YELLOW]: { name: 'Yellow', cls: 'yellow' },
};

const ROTATION_MIN_MS = 25_000;
const ROTATION_MAX_MS = 60_000;
const ROTATION_WARNING_MS = 5_000;
const ROTATION_ANIM_MS = 700;
const SETTLE_DELAY_MS = 220; // small pause after rotation before re-checking wins

// ── Board helpers ─────────────────────────────────────────────────────────
function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

/** Drop a disc of `player` into `col`. Returns the row landed in, or -1
 *  if the column is full. */
function dropDisc(board, col, player) {
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r][col] === EMPTY) {
      board[r][col] = player;
      return r;
    }
  }
  return -1;
}

/** Re-apply gravity: every disc falls to the lowest empty cell in its
 *  column. Used after a rotation. Returns the new board. */
function applyGravity(board) {
  const next = emptyBoard();
  for (let c = 0; c < COLS; c += 1) {
    let writeRow = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r -= 1) {
      if (board[r][c] !== EMPTY) {
        next[writeRow][c] = board[r][c];
        writeRow -= 1;
      }
    }
  }
  return next;
}

/** Rotate the board 90° clockwise or counter-clockwise. Because the
 *  board is square (ROWS === COLS), no piece is lost in the rotation. */
function rotateBoard(board, direction /* 'cw' | 'ccw' */) {
  const N = ROWS;
  const rotated = Array.from({ length: N }, () => Array(N).fill(EMPTY));
  for (let r = 0; r < N; r += 1) {
    for (let c = 0; c < N; c += 1) {
      if (direction === 'cw') {
        rotated[c][N - 1 - r] = board[r][c];
      } else {
        rotated[N - 1 - c][r] = board[r][c];
      }
    }
  }
  return rotated;
}

/** Collapse so every column's discs are at the bottom (caller invariant
 *  before rotating). Useful so rotation doesn't try to carry "floating"
 *  pieces sideways into off-frame space. */
function collapse(board) {
  return applyGravity(board);
}

// ── Win detection ────────────────────────────────────────────────────────
const DIRS = [
  [0, 1],   // horizontal
  [1, 0],   // vertical
  [1, 1],   // diag ↘
  [1, -1],  // diag ↙
];

/** Scan the board for four-in-a-row. Returns an array of wins:
 *  { player, cells: [[r,c], …] }. May contain multiple wins (e.g. after
 *  rotation both colors line up). */
function findAllWins(board) {
  const wins = [];
  const seen = new Set();
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (p === EMPTY) continue;
      for (const [dr, dc] of DIRS) {
        const cells = [[r, c]];
        for (let k = 1; k < 4; k += 1) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) break;
          if (board[rr][cc] !== p) break;
          cells.push([rr, cc]);
        }
        if (cells.length >= 4) {
          const key = cells.map(([a, b]) => `${a},${b}`).join('|') + `:${p}`;
          if (!seen.has(key)) {
            seen.add(key);
            wins.push({ player: p, cells });
          }
        }
      }
    }
  }
  return wins;
}

function isBoardFull(board) {
  for (let c = 0; c < COLS; c += 1) {
    if (board[0][c] === EMPTY) return false;
  }
  return true;
}

// ── Game state ───────────────────────────────────────────────────────────
const state = {
  board: emptyBoard(),
  currentPlayer: RED,
  status: 'idle', // 'idle' | 'playing' | 'rotating' | 'over'
  rotationDeadline: null,
  rotationTimerId: null,
  rotationTickerId: null,
  totalRotation: 0, // accumulated visual rotation in deg
  scores: { [RED]: 0, [YELLOW]: 0 },
  rotationPaused: false,
  lastWinCells: new Set(),
};

// ── DOM refs ────────────────────────────────────────────────────────────
const els = {
  board: document.getElementById('board'),
  boardFrame: document.getElementById('board-frame'),
  rotationOverlay: document.getElementById('rotation-overlay'),
  turnDisc: document.getElementById('turn-disc'),
  turnName: document.getElementById('turn-name'),
  rotationTime: document.getElementById('rotation-time'),
  scoreRed: document.getElementById('score-red'),
  scoreYellow: document.getElementById('score-yellow'),
  banner: document.getElementById('banner'),
  btnStart: document.getElementById('btn-start'),
  btnRestart: document.getElementById('btn-restart'),
  btnPause: document.getElementById('btn-pause'),
};

// ── Rendering ───────────────────────────────────────────────────────────
function buildCells() {
  els.board.innerHTML = '';
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      cell.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}, empty`);
      cell.addEventListener('click', onCellClick);
      cell.addEventListener('mouseenter', onCellHover);
      cell.addEventListener('mouseleave', onCellLeave);
      els.board.appendChild(cell);
    }
  }
}

function renderBoard() {
  const cells = els.board.children;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const cell = cells[r * COLS + c];
      const value = state.board[r][c];
      cell.innerHTML = '';
      cell.classList.remove('disabled');
      if (value !== EMPTY) {
        const disc = document.createElement('div');
        disc.className = `disc ${PLAYER_INFO[value].cls}`;
        if (state.lastWinCells.has(`${r},${c}`)) disc.classList.add('win');
        cell.appendChild(disc);
        cell.setAttribute(
          'aria-label',
          `Row ${r + 1}, column ${c + 1}, ${PLAYER_INFO[value].name}`,
        );
      } else {
        cell.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}, empty`);
      }
      if (state.status !== 'playing') cell.classList.add('disabled');
    }
  }
}

function renderTurn() {
  const info = PLAYER_INFO[state.currentPlayer];
  els.turnDisc.classList.remove('red', 'yellow');
  els.turnDisc.classList.add(info.cls);
  els.turnName.textContent = info.name;
}

function renderScore() {
  els.scoreRed.textContent = String(state.scores[RED]);
  els.scoreYellow.textContent = String(state.scores[YELLOW]);
}

function setBanner(text, variantCls) {
  els.banner.hidden = false;
  els.banner.className = `banner ${variantCls || ''}`.trim();
  els.banner.textContent = text;
}

function clearBanner() {
  els.banner.hidden = true;
  els.banner.textContent = '';
  els.banner.className = 'banner';
}

// ── Hover preview ───────────────────────────────────────────────────────
function findLandingRow(col) {
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (state.board[r][col] === EMPTY) return r;
  }
  return -1;
}

function clearPreviews() {
  for (const c of els.board.querySelectorAll('.cell.preview')) {
    c.classList.remove('preview');
    const ghost = c.querySelector('.disc.preview');
    if (ghost) ghost.remove();
  }
}

function onCellHover(e) {
  if (state.status !== 'playing') return;
  const col = Number(e.currentTarget.dataset.col);
  const landing = findLandingRow(col);
  if (landing < 0) return;
  clearPreviews();
  const cell = els.board.children[landing * COLS + col];
  cell.classList.add('preview');
  const ghost = document.createElement('div');
  ghost.className = `disc preview ${PLAYER_INFO[state.currentPlayer].cls}`;
  cell.appendChild(ghost);
}

function onCellLeave() {
  clearPreviews();
}

// ── Player actions ──────────────────────────────────────────────────────
function onCellClick(e) {
  if (state.status !== 'playing') return;
  const col = Number(e.currentTarget.dataset.col);
  attemptMove(col);
}

function attemptMove(col) {
  if (state.status !== 'playing') return;
  const landed = dropDisc(state.board, col, state.currentPlayer);
  if (landed < 0) return; // column full
  renderBoard();
  const wins = findAllWins(state.board);
  if (wins.length > 0) {
    endRound(wins);
    return;
  }
  if (isBoardFull(state.board)) {
    endRound([]);
    return;
  }
  state.currentPlayer = state.currentPlayer === RED ? YELLOW : RED;
  renderTurn();
}

// ── Rotation ────────────────────────────────────────────────────────────
function scheduleRotation() {
  clearRotationTimers();
  if (state.rotationPaused || state.status !== 'playing') return;
  const delay = ROTATION_MIN_MS + Math.random() * (ROTATION_MAX_MS - ROTATION_MIN_MS);
  state.rotationDeadline = Date.now() + delay;
  state.rotationTimerId = window.setTimeout(performRotation, delay);
  state.rotationTickerId = window.setInterval(tickRotation, 200);
  tickRotation();
}

function clearRotationTimers() {
  if (state.rotationTimerId) {
    clearTimeout(state.rotationTimerId);
    state.rotationTimerId = null;
  }
  if (state.rotationTickerId) {
    clearInterval(state.rotationTickerId);
    state.rotationTickerId = null;
  }
  state.rotationDeadline = null;
}

function tickRotation() {
  if (!state.rotationDeadline) {
    els.rotationTime.textContent = state.rotationPaused ? 'paused' : '--s';
    els.rotationTime.classList.remove('warning');
    return;
  }
  const remaining = Math.max(0, state.rotationDeadline - Date.now());
  els.rotationTime.textContent = `${Math.ceil(remaining / 1000)}s`;
  els.rotationTime.classList.toggle('warning', remaining <= ROTATION_WARNING_MS);
}

function performRotation() {
  if (state.status !== 'playing') return;
  state.status = 'rotating';
  clearRotationTimers();
  const direction = Math.random() < 0.5 ? 'cw' : 'ccw';

  // Visual spin: rotate the frame 90° in chosen direction. Accumulate
  // total rotation so consecutive spins continue smoothly without snap.
  const delta = direction === 'cw' ? 90 : -90;
  state.totalRotation += delta;

  els.boardFrame.style.transform = `rotate(${state.totalRotation}deg)`;
  els.rotationOverlay.classList.add('show');

  // After the visual rotation completes, swap the logical board to the
  // rotated state, reset the frame transform to 0 (without animation),
  // re-render, then settle under gravity.
  window.setTimeout(() => {
    // 1. Collapse first so any "floating" discs are at the bottom of
    //    their column before we transform the matrix. (In normal play
    //    pieces are always settled; this is belt-and-braces.)
    let next = collapse(state.board);
    // 2. Geometrically rotate.
    next = rotateBoard(next, direction);
    // 3. Reapply gravity in the new orientation.
    next = applyGravity(next);
    state.board = next;

    // Disable transition for the snap-back, then restore.
    els.boardFrame.style.transition = 'none';
    state.totalRotation = 0;
    els.boardFrame.style.transform = 'rotate(0deg)';
    // Force reflow before re-enabling transitions.
    void els.boardFrame.offsetWidth;
    els.boardFrame.style.transition = '';

    renderBoard();
    els.rotationOverlay.classList.remove('show');

    window.setTimeout(() => {
      const wins = findAllWins(state.board);
      if (wins.length > 0) {
        endRound(wins);
        return;
      }
      if (isBoardFull(state.board)) {
        endRound([]);
        return;
      }
      state.status = 'playing';
      renderBoard();
      scheduleRotation();
    }, SETTLE_DELAY_MS);
  }, ROTATION_ANIM_MS);
}

// ── Round lifecycle ─────────────────────────────────────────────────────
function endRound(wins) {
  state.status = 'over';
  clearRotationTimers();
  els.rotationTime.textContent = '—';
  els.rotationTime.classList.remove('warning');

  state.lastWinCells = new Set();
  const winners = new Set();
  for (const w of wins) {
    winners.add(w.player);
    for (const [r, c] of w.cells) state.lastWinCells.add(`${r},${c}`);
  }
  renderBoard();

  if (winners.size === 0) {
    setBanner("It's a draw — the board filled with no four-in-a-row.", 'draw');
  } else if (winners.size > 1) {
    setBanner('Double four-in-a-row from the rotation — round called a draw.', 'draw');
  } else {
    const winner = [...winners][0];
    state.scores[winner] += 1;
    renderScore();
    const info = PLAYER_INFO[winner];
    setBanner(`${info.name} wins! Connect four.`, `win-${info.cls}`);
  }

  els.btnPause.disabled = true;
  els.btnRestart.disabled = false;
}

function startGame() {
  state.board = emptyBoard();
  state.currentPlayer = RED;
  state.status = 'playing';
  state.lastWinCells = new Set();
  state.totalRotation = 0;
  els.boardFrame.style.transform = 'rotate(0deg)';
  clearBanner();
  renderBoard();
  renderTurn();
  els.btnStart.disabled = true;
  els.btnRestart.disabled = false;
  els.btnPause.disabled = false;
  scheduleRotation();
}

function restartGame() {
  // Same as start but keep the running scoreboard.
  startGame();
}

function togglePauseRotation() {
  state.rotationPaused = !state.rotationPaused;
  els.btnPause.textContent = state.rotationPaused ? 'Resume rotation' : 'Pause rotation';
  if (state.rotationPaused) {
    clearRotationTimers();
    els.rotationTime.textContent = 'paused';
    els.rotationTime.classList.remove('warning');
  } else if (state.status === 'playing') {
    scheduleRotation();
  }
}

// ── Wire up ─────────────────────────────────────────────────────────────
function init() {
  buildCells();
  renderBoard();
  renderTurn();
  renderScore();
  els.btnStart.addEventListener('click', startGame);
  els.btnRestart.addEventListener('click', restartGame);
  els.btnPause.addEventListener('click', togglePauseRotation);

  document.addEventListener('keydown', (e) => {
    if (state.status !== 'playing') return;
    if (e.key >= '1' && e.key <= '7') {
      attemptMove(Number(e.key) - 1);
    }
  });
}

document.addEventListener('DOMContentLoaded', init);

// Expose a few hooks for ad-hoc console testing.
window.__rotateFour = {
  state,
  emptyBoard,
  rotateBoard,
  applyGravity,
  findAllWins,
  dropDisc,
};
