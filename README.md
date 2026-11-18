# Dino Drift (ずりずりダイノ)

A sliding-continent puzzle made for **GitHub Game Off 2026** (theme: **SHIFT**).

Two dinos are stranded on separate bits of land. Shift rows and columns of the
map to join the land and bring them together. 20 levels, in English and Japanese.

## How to play

- The board is a square grid of **sea** (blue) and **land** (green).
- **Rows and columns with a dino are locked** (rocky edge and a padlock). Every
  other row and column can be shifted one cell at a time.
- Tiles that slide off one edge come back on the other side.
- Shifting a column also carries the cells that sit in a dino's row. The dinos
  themselves never move.
- Connect the two dinos with land tiles that touch up/down/left/right (not
  diagonally) to clear the level.
- Each level shows its minimum number of shifts. There is no move limit; clear
  it in exactly the minimum to earn a crown.

### Controls

- Tap / click the arrows around the board, or drag a row sideways / a column up
  and down (one shift per cell dragged).
- **Undo**: button, `Z` or `Ctrl+Z` (as many times as you like).
- **Restart**: button or `R`.
- **Level select**: button or `Esc`.

All 20 levels can be chosen from the start.

## Running it

No build step and no dependencies. ES modules need to be served over HTTP, so
start any static server in the repository folder, for example:

```sh
npx serve .
# or
python -m http.server 8000
```

Then open the printed URL (e.g. `http://localhost:3000/`).

## Tests

```sh
npm test
```

Runs `scripts/check.js` with Node.js only. It checks the shift / wrap / lock /
connection rules, undo and restart, saving (including broken save data), that
English and Japanese text have the same keys, and runs an exhaustive
breadth-first search on all 20 levels to confirm each listed minimum and sample
answer.

## Checking parameters

| Parameter | Effect |
|---|---|
| `?level=N` | Start directly at level N (1–20). |
| `?lang=en` / `?lang=ja` | Force the language. |
| `?reset` | Delete the saved progress first. |
| `?demo=1` | Play the level's sample answer automatically (one shift every 0.6 s) until the clear screen. Use with `?level=N`; level 1 if omitted. |

Example: `index.html?level=20&demo=1&lang=ja`

Progress is saved in `localStorage` under the key `zurizuri-dino:v1`.

## Credits and AI use

- Design and direction: Rakko & Manabu (ラッコとまなぶ)
- Code: written with Claude (Anthropic) from the author's design notes; reviewed and play-tested by the author
- Levels: generated and verified by an exhaustive solver, then chosen by hand
- Made for GitHub Game Off 2026 (theme: SHIFT)

## License

- **Source code**: MIT License — see [LICENSE](LICENSE).
- **Artwork and the game's written text**: © 2026 Rakko & Manabu, All rights reserved.
