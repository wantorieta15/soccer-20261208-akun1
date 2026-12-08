# Walta Street Cup — 5v5 Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/wantorieta15/soccer-20261208-akun1/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/wantorieta15/soccer-20261208-akun1/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original 5-a-side street soccer game for the
[Make the best soccer game](https://make.fun/c/best-soccer-game-20261207-1600)
bounty. Static files only — open `game/index.html` in desktop Chrome and play,
no network request, no build step.

## The game

- **5-a-side, 3-minute matches** — first whistle to full time, with a live
  scoreboard and clock in the HUD.
- **12 original teams** (Walta United, Rival Rovers, Bintang Timur, …) with
  attack/defense ratings, and **3 difficulties** (Amateur, Semi-Pro, Pro).
- **4 skills that matter**: pass, shoot, sprint and tackle — plus stamina
  that punishes mindless sprinting and rewards shaping a move.
- **Real soccer**: formation play, pressing defenders, a diving goalkeeper,
  charged shots that rise off the turf, passes to space, kick-offs after
  every goal, and a full-time result with shots, on-target and possession.
- **Feel**: a crowd that jumps when the ball crosses the line, confetti,
  synthesized whistle/kick/cheer sounds (WebAudio, no audio files).

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrows | Move (auto-switches to the teammate nearest the ball) |
| Hold Space, release | Charge then shoot — longer hold, harder and higher |
| X, or click on the pitch | Pass (click picks the teammate nearest your click) |
| Shift | Sprint (drains stamina) |
| Q | Switch controlled player |
| P / M / Esc | Pause / mute / back to menu |

## Play it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Screenshot presets (deterministic states, same render code as the game):

```
http://localhost:8080/?shot=menu
http://localhost:8080/?shot=kickoff
http://localhost:8080/?shot=play
http://localhost:8080/?shot=goal
http://localhost:8080/?shot=fulltime
```

`?demo=1` lets the AI play both sides.

## Engineering

- Fixed seed RNG (`src/random.js`, mulberry32) + fixed 1/60 s timestep —
  the same seed and inputs always replay the same match. The simulation
  never uses `Math.random`, `Date.now` or `performance.now`.
- Reviser pass (8 Dec 2026, Akun 1): keeper save window 20 → 26 px in
  `world.js` (at ~600 px/s a shot crossed the old window in ~2 ticks, so
  the difficulty's `gkSave` barely mattered); AI rethinks immediately on a
  loose ball instead of holding a stale anchor plan in `ai.js`; the ball
  draws bigger with pentagon patches plus a gold pulse while loose, and
  players wear a kit sash in their away colour (`render.js`, render-only).
  Measured over 10 seeded demo matches per difficulty: conversion
  Amateur 81% → 78%, Semi-Pro 65% → 64%, Pro 53% → 41%; goals/match
  14.3 → 10.7 / 8.9 → 10.3 / 6.2 → 4.6; chaser-passive ticks/match
  37 → 27 / 40 → 27 / 30 → 26. Determinism re-verified: two runs write
  byte-identical snapshots and dossiers.
- Source split by job: `config` (numbers), `random` (seeded chance),
  `audio` (synthesized sound), `input` (keyboard + mouse), `physics`
  (ball, players, posts, goals), `ai` (pressing, runs, keeper), `world`
  (match state machine), `render` (pitch, crowd, HUD, menus), `shots`
  (screenshot presets), `main` (loop + wiring).
- `main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to
  `$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` with the
  kit's vendored `buildDossier`. Two runs write byte-identical output.

## License

MIT — see `LICENSE`.
