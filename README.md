# Afec Gambit

An Android-first chess coach built on the Stockfish engine. It teaches you to think, not just which move to play.

## What it does

- **Coach talks first, every move**: explains the opponent's last move, tells you what to focus on, lists your checks and captures, and suggests Stockfish's best move with the reason and the line ahead.
- **Explains a move before you commit it**: try a move, get a verdict (best, good, inaccuracy, mistake, blunder) with Stockfish's refutation, then choose *Play it* or *Try another*.
- **Think ahead**: step through Stockfish's main line move by move with arrows, guessing each reply.
- **Their threats**: what the opponent would do if it were their move.
- **Ask the coach**: free questions answered by Claude, grounded in Stockfish's analysis (only inside a Claude artifact).
- **Basics course** (11 lessons), **puzzles** (including positions from your own mistakes, Daily, 3-minute Rush), **endgame drills**, **game reports** with accuracy and an eval graph, and a **7-day plan**.
- Clocks, drag or tap to move, move sounds, three board themes, progress saved on the device.

## Run it

It is a static site. Serve the folder with any web server (Web Workers do not run from `file://`):

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

GitHub Pages works too: Settings › Pages › deploy from the `main` branch root.

## Voice

The coach speaks through Claude's voice when run as a Claude artifact, otherwise through the browser's built-in speech (works in Chrome on Android). Voice moves and *Ask the coach* need the Claude artifact runtime; outside it the app falls back gracefully.

## Develop

Edit `src/app.src.html`, then run `python3 build.py` to regenerate `index.html` with the pieces inlined.

## Credits and licences

- Engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 10 (asm.js build), GPLv3. This project is released under the GPLv3 (see `LICENSE`).
- Pieces: cburnett set by Colin M.L. Burnett (GPLv2+), via [lichess](https://github.com/lichess-org/lila).
- Rules: [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 (BSD-2-Clause).
