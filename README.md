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
- **Hint**: button or `H`. Lights the arrow of the next move of a shortest
  answer from the board as it is now (press again after moving for a new one).
  A level cleared after using a hint gets the ✓ but no crown; **Restart** clears
  that, so the crown can be won again on a fresh try. If no answer is found
  within 10 moves, it suggests starting over instead.
- **Level select**: button or `Esc`.

All 20 levels can be chosen from the start.

When the land connects, the path lights up from one dino to the other, and the
two dinos walk along the shortest path and meet in the middle. Tap anywhere to
skip straight to the result. With *reduce motion* turned on in the system
settings, only the path lights up.

### Eras

The levels are grouped into three eras, each with its own colours and its own
pair of dinos (A / B):

| Era | Levels | Look | Dinos |
|---|---|---|---|
| Triassic (三畳紀) | 1–6 | red-brown land, deep blue-green sea — the continents are still joined | Coelophysis / Plateosaurus |
| Jurassic (ジュラ紀) | 7–13 | dark green land, blue sea | Stegosaurus / Brachiosaurus |
| Cretaceous (白亜紀) | 14–20 | bright green land with flowers, light blue sea | Triceratops / T. rex |

The two dinos always face each other. If a sticker image cannot be loaded, a
simple round dino is drawn instead.

The era's name is shown briefly when its first level opens. After all 20 levels
are cleared, one last screen follows.

### Sound

Sound is **on** by default and can be switched off on the title screen or with
the speaker button while playing (the choice is saved). Browsers only allow
audio after the first tap or key press. All sounds — the shifting thud, the
locked knock, the rising notes of the path, the meeting chime and a very quiet
sea-wave ambience during play — are synthesized at run time with the Web Audio
API. There is no music and there are no audio files.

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
connection rules, undo and restart, saving (including broken save data and the
sound setting), that English and Japanese text have the same keys, and runs an
exhaustive breadth-first search on all 20 levels to confirm each listed minimum
and sample answer, and that following the hint from the start and from a few
wandering moves clears every level in the fewest moves. It also checks the meeting path (shortest, one orthogonal
step at a time, on all 20 levels), where the dinos stop for odd and even path
lengths, the era of every level, the shift easing's overshoot, and that the
sound code runs silently without Web Audio.

## Checking parameters

| Parameter | Effect |
|---|---|
| `?level=N` | Start directly at level N (1–20). |
| `?lang=en` / `?lang=ja` | Force the language. |
| `?reset` | Delete the saved progress first. |
| `?demo=1` | Play the level's sample answer automatically (one shift every 0.6 s) until the clear screen. Use with `?level=N`; level 1 if omitted. If that clear completes all 20 levels, it moves on to the final screen. |

Example: `index.html?level=20&demo=1&lang=ja`

Progress is saved in `localStorage` under the key `zurizuri-dino:v1`.

## Credits and AI use

- Design and direction: Rakko & Manabu (ラッコとまなぶ)
- Code: written with Claude (Anthropic) from the author's design notes; reviewed and play-tested by the author
- Levels: generated and verified by an exhaustive solver, then chosen by hand
- Art: dinosaur stickers generated with Google Gemini, then cut out and resized by hand-written scripts
- Sound: synthesized at run time with the Web Audio API; no recorded samples
- Made for GitHub Game Off 2026 (theme: SHIFT)

## License

- **Source code**: MIT License — see [LICENSE](LICENSE).
- **Artwork and the game's written text**: © 2026 Rakko & Manabu, All rights reserved.
