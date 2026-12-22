# Weirdmas

Christmas mysteries in Gravity Falls. Each night brings a new case: search a snowy spot in town for coded notes, crack them with the Journal's key, pick who did it, then stake out the woods and photograph the culprit before it sneaks up on you. Each solved case unlocks pieces for your own Christmas village around the Mystery Shack. Book 2, the Winter Notebook (mysteries 8–14), opens after the Book 1 finale with original culprits, new codes and a raccoon decoy in every stakeout. Book 3, the Moon Almanac (mysteries 15–23), opens after the Book 2 finale with nine more original culprits and places and missing-number codes.

A private fan game for one kid. It uses the show's characters, so the repo is private and has no open-source license. Brief: #1.

## Run it

- `bun server.ts` (or `npm start`) serves it on http://127.0.0.1:4893
- `npm run check` runs both gates. If Chromium closes itself on launch, use `TMPDIR=$HOME/.cache/pw-tmp npm run check`.
- Deploy: `npx -y wrangler@4 deploy`, then compare `sha256sum public/index.html` with `curl -s https://weirdmas.mattgwagner.workers.dev | sha256sum`.

## How it's built

Everything is in `public/index.html`: Canvas 2D drawn in a 1600×900 space scaled to the window, HTML buttons on top, and Web Audio for sound and music. No image or audio files, and the page makes no requests.

- **Cases** (`CASES`): 23 of them in three books (`book: 2` / `book: 3` mark the later ones; `finale: true` ends each book; `BOOKS` holds each book's icon and name), each with a place, a code, 6 props to search, 3 clue words with notes, 3 suspects, a culprit and 2 reward pieces. Which 3 props hide notes is shuffled on every play. After 22 seconds without a find, the notes sparkle.
- **Codes** (`encode` / `decodeTok`): `num` (A=1), `math` (A=1 behind a small sum: 3+5, 2×4, 9−1), `shift1`, `shift3`, `mirror` (A↔Z) and `sym` (`SYM`, 26 symbols). Book 2 adds `rev` (Z=1), `shift2`, `grid` (row·column, six to a row), `morse` (`MORSE`), `dbl` (doubled numbers) and `math2` (times first, then plus or minus). Book 3 adds `miss` (a missing number in a plus or minus fact: `?+7=19`, `20−?=8`) and `missx` (a missing times or divide number: `3×?=12`, `?÷2=6`); the missing number is the letter. Book 3 cases also set their own stakeout `covers`. The finale gives each clue its own code. A wrong letter shakes and gets a hint from Dipper or Mabel. After two misses the key lights up the answer (and, for shifts, the starting letter).
- **Stakeout**: 5 hiding spots. A culprit rustles (panned left or right) for 0.7 s, then peeks for 1.55 s (1.35 s for Bill) times the hidden ease. A click on that spot, or keys 1–5, takes a photo. A click on an empty spot recharges the camera for 0.6 s, so spam-clicking doesn't work. In Books 2 and 3, 30% of peeks (never two in a row, never the first) are a raccoon: letting it go is free, snapping it is a step closer. Each missed peek is a step closer, and 3 steps is a catch: it pops up, honks, laughs and does the L. No jumpscare.
- **Hidden ease**: each catch makes peeks 15% longer (capped at 1.75×). A solve takes 8% back. Nothing on screen says so.
- **Village**: 36 plots on two pages (`LOTS`). Page 1 is the original 18 around the fixed Mystery Shack, and page 2 is the open lot next door; ◀ ▶ buttons in the bottom bar (or the arrow keys) switch pages. Plot indexes never move. The save loader pads `plots` and `solved` to the current length and never resets them. Pick a piece from the tray, click a plot, or use the 🧹 remove tool. The lights switch dims every window and lamp. A train station starts a little train along the bottom.
- **Music**: three original loops (music box, mystery, sneaky) scheduled on the audio clock, with a 🎵 switch separate from 🔊.
- **Who am I?**: each player has a save in `localStorage` (`weirdmas.players`, `weirdmas.v1.<id>`), and every read and write is in try/catch. `?test` uses `weirdmas.test.*`.
- **Hooks**: `?debug` or `?test` exposes `window.__wm`. `?test=<screen>[case 1-23]` opens a screen directly (title, who, village, build, lot, journal, intro, search, decode, decoded, accuse, stakeintro, stake, rustle, pop, caught, solved, finale). `&freeze` stops the frame loop so tests can step time with `__wm.pump(ms)`.

## Tests

- `e2e/fuzz.mjs`: audits every code (each word round-trips 60 times, every sum lands in 1–26), plays mystery 1 by clicking (an empty spot, backing out of a note, wrong letters and the lit key, a wrong suspect, getting caught and retrying, an empty-spot photo, placing the reward), checks a reload keeps progress, plays mysteries 2–23 through all three finales (snapping and skipping a raccoon, and a wrong missing-number letter, on the way), checks an old 7-mystery save keeps everything and opens mystery 8, loads a pre-Book-3 save (14 solved, 31 pieces, a full 18-plot village) and checks every piece stays put, opens mystery 15 and builds on page 2, replays one from the Journal, and adds and deletes a player. Fails on any console error.
- `e2e/play.mjs`: screenshots 89 screens at 1920×1080 and 1366×768, checks every button is inside the window and no card scrolls, and runs a photographer bot that snaps 0.6, 1.2 and 1.7 s into each peek on cases 1, 7, 9, 14, 15, 19 and 23 (1.2 s must clear on the first try, and everyone within 6). Screenshots go in `shots/`.
