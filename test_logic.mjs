// Headless smoke test of the pure game logic. Not part of the deployed app.
// Run with: node test_logic.mjs

const ROWS = 7;
const COLS = 7;
const EMPTY = 0;
const RED = 1;
const YELLOW = 2;

function emptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
}

function dropDisc(board, col, player) {
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r][col] === EMPTY) {
      board[r][col] = player;
      return r;
    }
  }
  return -1;
}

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

function rotateBoard(board, direction) {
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

const DIRS = [[0,1],[1,0],[1,1],[1,-1]];

function findAllWins(board) {
  const wins = [];
  const seen = new Set();
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (p === EMPTY) continue;
      for (const [dr, dc] of DIRS) {
        const cells = [[r,c]];
        for (let k = 1; k < 4; k += 1) {
          const rr = r + dr*k, cc = c + dc*k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) break;
          if (board[rr][cc] !== p) break;
          cells.push([rr,cc]);
        }
        if (cells.length >= 4) {
          const key = cells.map(([a,b])=>`${a},${b}`).join('|')+':'+p;
          if (!seen.has(key)) { seen.add(key); wins.push({player:p, cells}); }
        }
      }
    }
  }
  return wins;
}

function countPieces(b) {
  let n = 0;
  for (const row of b) for (const v of row) if (v !== EMPTY) n += 1;
  return n;
}

function printBoard(b, label) {
  console.log(`-- ${label} --`);
  const sym = { 0: '.', 1: 'R', 2: 'Y' };
  for (const row of b) console.log(row.map(v => sym[v]).join(' '));
}

let pass = 0, fail = 0;
function assert(cond, msg) {
  if (cond) { pass += 1; console.log(`  ✓ ${msg}`); }
  else      { fail += 1; console.log(`  ✗ ${msg}`); }
}

// ── Test 1: basic drop and gravity ────────────────────────────────────────
console.log('test: basic drop puts disc at bottom row');
{
  const b = emptyBoard();
  const r1 = dropDisc(b, 3, RED);
  const r2 = dropDisc(b, 3, YELLOW);
  assert(r1 === ROWS - 1, 'first disc lands at row 6');
  assert(r2 === ROWS - 2, 'second disc stacks at row 5');
  assert(b[ROWS-1][3] === RED && b[ROWS-2][3] === YELLOW, 'positions correct');
}

// ── Test 2: full column rejection ─────────────────────────────────────────
console.log('test: full column returns -1');
{
  const b = emptyBoard();
  for (let i = 0; i < ROWS; i += 1) dropDisc(b, 0, RED);
  const r = dropDisc(b, 0, YELLOW);
  assert(r === -1, 'no room in column → -1');
}

// ── Test 3: horizontal win ────────────────────────────────────────────────
console.log('test: horizontal win is detected');
{
  const b = emptyBoard();
  b[6][0] = b[6][1] = b[6][2] = b[6][3] = RED;
  const wins = findAllWins(b);
  assert(wins.length >= 1 && wins[0].player === RED, 'one RED win found');
}

// ── Test 4: vertical win ──────────────────────────────────────────────────
console.log('test: vertical win is detected');
{
  const b = emptyBoard();
  b[3][2] = b[4][2] = b[5][2] = b[6][2] = YELLOW;
  const wins = findAllWins(b);
  assert(wins.length >= 1 && wins[0].player === YELLOW, 'one YELLOW win found');
}

// ── Test 5: diagonal ↘ ────────────────────────────────────────────────────
console.log('test: diagonal ↘ win is detected');
{
  const b = emptyBoard();
  b[0][0] = b[1][1] = b[2][2] = b[3][3] = RED;
  const wins = findAllWins(b);
  assert(wins.length >= 1 && wins[0].player === RED, 'diag win');
}

// ── Test 6: rotation preserves piece count ────────────────────────────────
console.log('test: rotation conserves pieces');
{
  const b = emptyBoard();
  dropDisc(b, 0, RED); dropDisc(b, 1, YELLOW); dropDisc(b, 2, RED);
  dropDisc(b, 3, YELLOW); dropDisc(b, 6, RED);
  const before = countPieces(b);
  const cw = rotateBoard(b, 'cw');
  const ccw = rotateBoard(b, 'ccw');
  assert(countPieces(cw) === before, `CW preserves ${before} pieces`);
  assert(countPieces(ccw) === before, `CCW preserves ${before} pieces`);
  assert(countPieces(applyGravity(cw)) === before, 'CW + gravity preserves count');
  assert(countPieces(applyGravity(ccw)) === before, 'CCW + gravity preserves count');
}

// ── Test 7: rotation geometry ─────────────────────────────────────────────
console.log('test: rotation geometry — bottom-left CW becomes top-left');
{
  const b = emptyBoard();
  b[6][0] = RED;  // bottom-left
  const cw = rotateBoard(b, 'cw');
  // bottom-left (r=6, c=0) under CW → (c, N-1-r) = (0, 0): top-left
  assert(cw[0][0] === RED, 'bottom-left → top-left under CW');
  const ccw = rotateBoard(b, 'ccw');
  // bottom-left (r=6, c=0) under CCW → (N-1-c, r) = (6, 6): bottom-right
  assert(ccw[6][6] === RED, 'bottom-left → bottom-right under CCW');
}

// ── Test 8: gravity after rotation collapses a sideways stack ────────────
console.log('test: rotation creates a horizontal stack that gravity collapses');
{
  // Vertical stack of 4 RED in column 0, bottom 4 rows.
  const b = emptyBoard();
  b[3][0] = b[4][0] = b[5][0] = b[6][0] = RED;
  // CW: that column-stack becomes a row at row 0, cols 0..3.
  const rotated = rotateBoard(b, 'cw');
  assert(rotated[0][0] === RED && rotated[0][1] === RED &&
         rotated[0][2] === RED && rotated[0][3] === RED,
    'vertical stack rotates to horizontal at top');
  // After gravity, that horizontal row falls to the bottom, each in its own column.
  const settled = applyGravity(rotated);
  assert(settled[6][0] === RED && settled[6][1] === RED &&
         settled[6][2] === RED && settled[6][3] === RED,
    'gravity makes them fall to the bottom row');
  // And that's a horizontal four-in-a-row.
  const wins = findAllWins(settled);
  assert(wins.length >= 1 && wins[0].player === RED, 'rotation-induced win detected');
}

// ── Test 9: simultaneous wins after rotation → draw signal ────────────────
console.log('test: rotation can yield wins for both players');
{
  const b = emptyBoard();
  // Two vertical 4-stacks side by side, one RED one YELLOW.
  b[3][0] = b[4][0] = b[5][0] = b[6][0] = RED;
  b[3][1] = b[4][1] = b[5][1] = b[6][1] = YELLOW;
  const settled = applyGravity(rotateBoard(b, 'cw'));
  const wins = findAllWins(settled);
  const winners = new Set(wins.map(w => w.player));
  assert(winners.has(RED) && winners.has(YELLOW), 'both colors have wins after rotation');
}

// ── Test 10: 4 rotations CW returns to original ───────────────────────────
console.log('test: 4× CW rotation is identity');
{
  const b = emptyBoard();
  dropDisc(b, 0, RED); dropDisc(b, 3, YELLOW); dropDisc(b, 6, RED);
  let r = b;
  for (let i = 0; i < 4; i += 1) r = rotateBoard(r, 'cw');
  let same = true;
  for (let i = 0; i < ROWS; i += 1)
    for (let j = 0; j < COLS; j += 1)
      if (r[i][j] !== b[i][j]) { same = false; break; }
  assert(same, '4× CW = identity (matrix equality)');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
