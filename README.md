# Rotate Four

A Connect Four variant in your browser. Two-player hot-seat. Standard rules — drop discs, line up four — with one twist: every 25–60 seconds the entire board rotates 90° (clockwise or counter-clockwise, randomly), and gravity reapplies. Pieces cascade into new positions, and the rotation can create — or break — winning lines for either player.

**Play it live:** https://anwanaships.github.io/rotate-four/

## How it works

- 7×7 grid (square so rotation conserves every piece).
- Click a column or press <kbd>1</kbd>–<kbd>7</kbd> to drop a disc into the lowest empty cell of that column.
- Red plays first; players alternate.
- Win check runs after every move **and** after every rotation+settle.
- If a rotation creates four-in-a-row for both colors simultaneously, the round is a draw.

## Stack

Vanilla HTML, CSS, JavaScript. No build step, no framework, no backend.

```
index.html   — markup and layout
style.css    — visuals, animations, responsive rules
game.js      — board model, rotation/gravity math, win detection, UI wiring
```

## Local development

Just open `index.html` in a browser, or serve the directory:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

To exercise the pure game logic headlessly:

```bash
node test_logic.mjs
```

## Deployment

Hosted on GitHub Pages from `main`. Every push to `main` redeploys automatically.
