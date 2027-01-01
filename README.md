# Afec Gambit

Live: https://gambit.playtraderscity.com (mirror: https://quantikz.github.io/Afec-gambit/)

An Android-first chess coach built on the Stockfish engine. It teaches you to think, not just which move to play.

## What it does

- **One decision at a time.** The board screen has the board, one short coach message and one main button in reach of your thumb. The bottom menu is Today, Play, Practice and You.
- **The coach talks first**: what they just played, and what to look at before you move. If something looks free but is a trap, it says so.
- **Hints in three steps**: the idea, then the piece, then Stockfish's best move with the reason. *Settings > Show the best move straight away* skips to the last step.
- **Every move is checked before it counts.** A good move gets a short reason and *Play*. A mistake turns the message orange, shows the reply it allows, and offers *Take it back*.
- **More help** (the three dots): their threat, think ahead move by move, the full explanation with other options and a common mistake to avoid, and free questions answered on the device.
- **Review**: after a game, the mistakes that cost the most, one at a time on the board, then *Try it again* as a puzzle.
- **Puzzles**: 10,169 rated puzzles in 43 themes from the Lichess database, with every move of the solution. A 12-puzzle test finds your level, then each answer moves it. Daily puzzle and a 3-minute, 3-life Rush that gets harder.
- **Course**: 52 lessons in 8 parts, from how the pieces move to strategy, endgames and thinking. Tactics lessons use real games.
- **Openings**: 10 openings, 24 lines, with a reason for every move. Learn with arrows, play from memory, repeat after 1, 3, 7, 14 and 30 days.
- **Endgames**: 16 positions against full-strength Stockfish. **Famous games**: find the winner's moves in 8 classics. **Board vision**: 30-second square drills.
- **You**: a skill bar for every area, and a backup you can save or move to another phone.
- **Accounts** (optional): name and password, no email. Progress saves itself, works offline and merges between phones. A recovery code replaces email reset.
- **Play it out**: continue any position from a review against Stockfish. **Your clock** (in Your patterns) shows whether bad moves come from rushing.
- **Today** holds a daily plan made from your own repeated mistakes (checked Chess.com games first, coached games otherwise). It is fixed for the day and ticks itself off.
- **Puzzles that come back**: a missed puzzle, or one solved with help, returns after 1 day, then 3, then 7. Three clean answers and it is learned; a miss starts it again. Kept on the device (`gb-srs`).
- **Chess.com games** (Play or Practice): type a username, filter by rapid, blitz, bullet or daily, by result, and by the last 10 to 100 games or a date range. Tap any game for a full review, or turn the whole range into puzzles (mistakes, missed wins, best moves). Checked games and puzzles are kept on the device. **Refresh** looks for games played since the last check; it also happens by itself when you come back after two minutes or more.
- **Your patterns** (from the Chess.com screen, 3 or more checked games): accuracy over time, weakest phase, the mistakes you repeat with puzzles for each, openings, results by colour and how games are lost. Games under 8 moves are left out of the averages.
- **Talk me through it**: the coach steps through a game's key moments and says each one. **Check it deeper** repeats the review at depth 18.
- **Game review labels**: brilliant, great, best, excellent, good, book, only move, inaccuracy, mistake, miss, blunder, plus accuracy overall and by phase. The cut-offs are the ones Chess.com publishes (2, 5, 10 and 20 percent of winning chance); its exact formulas are private, so labels and accuracy can differ. Its "Tricky" label is not included. Every game is checked at depth 18; there is no quicker setting. Accuracy is fitted to 316 Chess.com games that carry Chess.com's own number (`strict` in `server/classify.js`, off by about 4 points on average). "Played like" compares the game with the usual accuracy of players of the same rating, fitted to 1,192 scores of rated players (`gameRating`); without a rating it is a careful guess from 900.
- Friend games with clocks and ratings, rankings, full-game analysis, drag or tap to move, sounds, three board themes. Progress is saved on the device. On an unfolded phone or a tablet held wide, the board sits beside the coach.

## Engine

- **Main:** native **Stockfish 19** runs on our server (`server/engine-server.js`, a small dependency-free Node service under pm2 as `afec-gambit-engine`) and the page talks to it over HTTPS: `POST /engine/analyse` and `GET /engine/health`.
- **Offline fallback:** if the server can't be reached, the page switches to **Stockfish 19 lite** (single-threaded WASM, 1.8 MB, `stockfish-19-lite-single.js/.wasm`) running in the browser. It needs no special headers, so it also works on GitHub Pages.
- **Watchdog:** a stuck engine (server or browser) is killed and restarted and the analysis is retried once; as a last resort the app plays a legal move so a game never freezes. `ucinewgame` is sent at the start of every game, puzzle, drill and lesson.
- **Strength:** levels 0 to 3 are deliberately weak: a very shallow search, then a random pick among the top moves, with an occasional plain blunder (measured against Stockfish's 1320 limiter: roughly 450, 650, 850 and 1100). Levels 4 to 19 use Stockfish's rating limiter (1320 up to 3075). Level 20 is full strength.

### API

`POST /engine/analyse` with JSON `{fen, movetime and/or depth (or nodes), multipv, searchmoves (1 to 4 legal UCI moves), elo, newgame}`. Limits: movetime 10 to 3000 ms, depth up to 22, nodes up to 3,000,000, multipv up to 12, elo 1320 to 3190, body under 2 KB. Reply: `{ok, bestmove, ponder, depth, score:{type,value}, nodes, nps, pv, lines:[{multipv,depth,score,pv}], ms, engine}`. Errors: 400 (invalid input), 403 (origin), 429 (rate limit), 503 (busy), 504 (engine timeout). The server keeps a pool of 2 engine processes (1 thread, 32 MB hash each) at nice 15 and pinned to two CPU cores, a per-client token bucket (2.5 requests per second, burst 12, at most 3 in flight) and a bounded queue.

### Game review and Chess.com import

- `POST /mp/api/analyze` `{pgn|moves, depth}`: Stockfish with two lines per position, depth 8 to 18, at most about 80 seconds a game (`server/analyze.js`), labels in `server/classify.js`, opening book in `server/openings.json` (built by `tools/build-openings.js` from the CC0 [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)).
- The page reads Chess.com's public API directly. If that fails it uses `GET /mp/api/chesscom/<user>/(stats|games/archives|games/YYYY/MM)` (`server/chesscom.js`): one request at a time, cached, no other URLs.
- Limits per client and hour: 150 analyses, 300 import requests. Variants such as Chess960 are skipped.
- Brilliant: a piece (or the exchange) is offered on purpose, the move is the best or within 1% of it, the player was not already about six pawns up without it, and a second, deeper search agrees. Leaving an attacked piece only counts when no other move comes close. Rules in `server/classify.js`; `v` in the answer goes up when labels change, and `RV` in `ga.js` then offers old games for a new check.
- Tests: `node server/review-test.js`. Content: `SF_BIN=... node tools/check-content.js` checks every lesson, drill, opening line and famous game with Stockfish. `tools/build-puzzles.js` rebuilds `data/pz/` and the lesson examples from the CC0 [Lichess puzzle database](https://database.lichess.org/#puzzles).
- Accounts: `server/accounts.js` (API and storage rules at the top) and `src/account.js` (sync and screens). Data lives in `/opt/afec-gambit/data/accounts/` on the VPS, outside the repo, with a daily off-site backup (below). Test with `node server/accounts-test.js`.
- Backup: `server/backup.js`, run by the Telegram bot. The owner sends `/backup <setup code>` to the bot once; then one locked file a day goes to that chat (`/backup`, `/backup now`, `/backup off`). Restore on the VPS: `node tools/restore-backup.js backup.gbk key.txt out/` writes the files to a new folder; stop `afec-gambit-mp`, copy them into `/opt/afec-gambit/data/`, start it again. Test: `node server/backup-test.js`.
- Changing `accounts.js`, `analyze.js`, `classify.js`, `chesscom.js` or `openings.json`? Also bump `REVIEW` in `server/mp-server.js`: the VPS deploy script restarts the service only when that file changes. `GET /mp/health` shows the running number.

## Run it

The page is static. For the offline engine only, serve the folder with any web server (Web Workers do not run from `file://`):

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

To run the engine service yourself: put the Stockfish 19 binary at `/opt/afec-gambit/bin/stockfish19` (falls back to `stockfish18`, then `stockfish17`) (or set `SF_BIN`), then `node server/engine-server.js` (or `pm2 start ecosystem.config.js`). Put a reverse proxy in front that forwards `/engine/` to port 3040. GitHub Pages works as a mirror (Settings › Pages › `main` branch root); it uses the hosted engine, or the browser engine if that is unreachable.

## Voice

- **Natural voice (default):** [Piper](https://github.com/rhasspy/piper) neural text-to-speech running on the device in WebAssembly (espeak-ng for phonemes, onnxruntime-web for the model). The voice is *LJ Speech (medium)*, a public-domain US English female voice. The first time the coach speaks, the page downloads the voice once (about 63 MB model plus about 29 MB of runtime, roughly 90 MB) and keeps it in the browser cache, so later visits work offline. While it downloads, and if it ever fails, the coach uses the browser's own speech, picking the most natural English voice installed. Settings › Voice lets you turn the download off, pick the faster *Kathleen (low)* voice for older phones, or delete the downloaded voice (it reports the space freed). No API key, no cost.
- **Voice moves:** use the browser's speech recognition where it exists (Chrome on Android). Chrome sends the audio to its own speech service, so this needs internet. Where it is missing, the mic button opens *Ask the coach* instead.

## Offline and install

A service worker (`sw.js`) caches the app after the first visit, and there is a web app manifest, so Chrome can add it to the home screen. When you ship a new build, bump `V` in `sw.js`.

## Develop

Edit `src/app.src.html` (app), `src/train.js` (trainers) or `src/course.js` (lessons, openings, endgames, games), `src/account.js` (accounts), `src/back.js` (the phone's back gesture: one step back inside the app), or `src/glass.css` and `src/glass.js` (the look: your board under glass), then run `python3 build.py` to regenerate `index.html` with the pieces inlined. `tts-worker.js` is the Piper worker; `vendor/` holds onnxruntime-web (MIT) and the espeak-ng phonemizer (GPLv3). The voice model, the onnxruntime WASM binaries and the phonemizer data load at runtime from Hugging Face, cdnjs and jsDelivr.

## Credits and licences

- Engine: [Stockfish](https://stockfishchess.org) 18 on the server and [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 (lite, single-threaded WASM) in the browser, both GPLv3 (`COPYING-stockfish.txt`). This project is released under the GPLv3 (see `LICENSE`); the server source is in `server/`.
- Pieces: cburnett set by Colin M.L. Burnett (GPLv2+), via [lichess](https://github.com/lichess-org/lila).
- Rules: [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 (BSD-2-Clause).
- Font: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL OFL 1.1), served from `assets/fonts/`.
- Voice: [Piper](https://github.com/rhasspy/piper) (MIT), voice model en_US-ljspeech-medium trained on the public-domain [LJ Speech](https://keithito.com/LJ-Speech-Dataset/) dataset; [onnxruntime-web](https://github.com/microsoft/onnxruntime) 1.18 (MIT); espeak-ng phonemizer via [piper-wasm](https://github.com/diffusionstudio/piper-wasm) (GPLv3).

## Telegram Mini App
Bot: @Letsplaychessbot. The menu button and the /start and /play replies open https://gambit.playtraderscity.com as a Mini App.
- Client: `src/app.src.html` loads `telegram-web-app.js` only inside Telegram (ready, expand, fullscreen, header/background colors, BackButton, haptics on moves).
- Bot listener: `server/tg-bot.js`, pm2 app `afec-gambit-bot` on 127.0.0.1:3042. Caddy proxies `POST /tg/webhook` to it. Secrets live only in `/opt/afec-gambit/bot.env` (chmod 600) on the VPS: `TG_BOT_TOKEN`, `TG_WEBHOOK_SECRET`. The webhook is registered with `secret_token`, so requests without the `X-Telegram-Bot-Api-Secret-Token` header get 401.
- Caddy `/etc/caddy/gambit.caddy` sends `Content-Security-Policy: frame-ancestors 'self' https://*.telegram.org`.
