[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/udinudin893/sunset-strikers-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/udinudin893/sunset-strikers-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunset Strikers — 5-a-side soccer

A complete, original arcade soccer game for the make.fun **best-soccer-game-20261207-1600**
bounty. It runs in a desktop browser from static files only — no network request, no
build step. Open `game/index.html` (or serve `game/` with any static server) and play.

## The game

**Ember FC** (sunset orange) vs **Harbor FC** (harbour teal), 5-a-side under floodlights.
A full 90 minutes plays out in two real minutes: the clock on the scoreboard counts
00:00 → 90:00, then the whistle goes three times and the full-time panel shows the
result with shots, completed passes and possession.

- A marked pitch: halfway line, centre circle, penalty boxes, six-yard boxes, penalty
  spots and arcs, corner arcs — with two goals, nets and posts.
- Two teams of five (goalkeeper, two defenders, a midfielder, a forward), each player
  numbered and named; the scorer is named on the goal banner.
- Passing, charged shooting (hold SPACE — the gold ring fills), sprinting on SHIFT with
  a stamina bar, tackles that can win the ball back, goalkeeper dives and parried saves,
  shots that rise and dip, and a ball that reads at speed with a motion trail.
- Teammates and opponents are driven by their own AI: carriers dribble, pass under
  pressure and shoot in range; defenders press the ball and mark goal-side; keepers
  track the ball and dive at fast shots.
- Feel: a goal stops play for a celebration — confetti, a stadium horn, a crowd swell
  and a `GOAL!` banner — then the conceding team kicks off.
- Sound is synthesised live with WebAudio (boot thump, whistle, crowd, horn, post ping).
  No audio files, no images, no fonts loaded — everything is drawn on canvas.

## Controls

| Input | Action |
|---|---|
| WASD / arrow keys | Move the gold-ringed player |
| SHIFT | Sprint (drains stamina) |
| SPACE (hold, release) | Shoot — hold to charge power, aim with the mouse |
| Click | Shoot at the cursor |
| X or K | Pass to the best teammate in the aim direction |
| Q / Tab | Switch to the teammate nearest the ball |
| P | Pause · M mute · R / ENTER | Restart after full time |

When you do not have the ball, control switches automatically to the Ember player
nearest it; when a teammate receives your pass, you take them over.

The touchlines and goal lines are arena boards, so the ball stays in play and the
match flows; only a ball through a goal mouth scores.

## Files

- `game/index.html` — the page; `game/src/main.js` — the match, state machine and loop
- `game/src/config.js` — teams, pitch geometry and tuning
- `game/src/physics.js` — ball, players, goals, tackles
- `game/src/ai.js` — teammate, opponent and goalkeeper brains
- `game/src/render.js` — stadium, pitch, players, scoreboard and screens
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/input.js` — keyboard and mouse state
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with `vendor/makefun-game.ts` (the kit's library, unchanged)
- `screenshots/` — four real renders of this game's own code (kickoff, attack, goal,
  full time)

## Playtest hooks (maker's own tooling)

`window.__soccer` exposes `phase()`, `snapshot()`, `start()`, `setDuration(s)` and
`demo({...})`, which set up real game states (score, clock, ball position) so the
maker's playtest can drive kickoff → goal → full time. The URL also takes
`?duration=<seconds>` and `?autostart=1`. Nothing here fakes a render: every
screenshot is the game drawing itself.

## License

MIT — see `LICENSE`.
