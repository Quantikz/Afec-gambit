# Afec Gambit

An Android-first chess coach built on the Stockfish engine. It teaches you to think, not just which move to play.

## What it does

- **Coach talks first, every move**: explains the opponent's last move, tells you what to focus on, lists your checks and captures, and suggests Stockfish's best move with the reason and the line ahead.
- **Explains a move before you commit it**: try a move, get a verdict (best, good, inaccuracy, mistake, blunder) with Stockfish's refutation, then choose *Play it* or *Try another*.
- **Think ahead**: step through Stockfish's main line move by move with arrows, guessing each reply.
- **Their threats**: what the opponent would do if it were their move.
- **Ask the coach**: free questions (best move, why, threats, who is winning, castling, opening, endgame, how to find moves) answered on the device from Stockfish's analysis plus templates. No account, works offline.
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

- **Natural voice (default):** [Piper](https://github.com/rhasspy/piper) neural text-to-speech running on the device in WebAssembly (espeak-ng for phonemes, onnxruntime-web for the model). The voice is *LJ Speech (medium)*, a public-domain US English female voice. The first time the coach speaks, the page downloads the voice once (about 63 MB model plus about 29 MB of runtime, roughly 90 MB) and keeps it in the browser cache, so later visits work offline. While it downloads, and if it ever fails, the coach uses the browser's own speech, picking the most natural English voice installed. Settings › Voice lets you turn the download off or pick the faster *Kathleen (low)* voice for older phones. No API key, no cost.
- **Voice moves:** use the browser's speech recognition where it exists (Chrome on Android). Chrome sends the audio to its own speech service, so this needs internet. Where it is missing, the mic button opens *Ask the coach* instead.

## Offline and install

A service worker (`sw.js`) caches the app after the first visit, and there is a web app manifest, so Chrome can add it to the home screen. When you ship a new build, bump `V` in `sw.js`.

## Develop

Edit `src/app.src.html`, then run `python3 build.py` to regenerate `index.html` with the pieces inlined. `tts-worker.js` is the Piper worker; `vendor/` holds onnxruntime-web (MIT) and the espeak-ng phonemizer (GPLv3). The voice model, the onnxruntime WASM binaries and the phonemizer data load at runtime from Hugging Face, cdnjs and jsDelivr.

## Credits and licences

- Engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 10 (asm.js build), GPLv3. This project is released under the GPLv3 (see `LICENSE`).
- Pieces: cburnett set by Colin M.L. Burnett (GPLv2+), via [lichess](https://github.com/lichess-org/lila).
- Rules: [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 (BSD-2-Clause).
- Voice: [Piper](https://github.com/rhasspy/piper) (MIT), voice model en_US-ljspeech-medium trained on the public-domain [LJ Speech](https://keithito.com/LJ-Speech-Dataset/) dataset; [onnxruntime-web](https://github.com/microsoft/onnxruntime) 1.18 (MIT); espeak-ng phonemizer via [piper-wasm](https://github.com/diffusionstudio/piper-wasm) (GPLv3).
