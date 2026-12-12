# Twinfire

A co-op space shooter for two players on one phone. Lay the phone flat between you, face to face. Each player gets a joystick and two ability buttons on their own edge of the screen.

Two players is the default. **Play solo** on player 1's side starts a one-ship game with the whole screen and 0.55× the enemies per wave.

Plain JavaScript (ES modules), one canvas, no libraries, no build step. All sprites are drawn in code and all sounds are synthesized with WebAudio.

## Play locally

ES modules don't load from `file://`, so serve the folder:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. To try it on your phone, use your computer's LAN IP on the same Wi-Fi.

On a computer, player 1 uses WASD, Q (dash) and E (nova). Player 2 uses the arrow keys, K and L. P or Esc pauses and Enter starts.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repo. It can be the repo root or a `docs/` folder.
2. In the repo, go to **Settings → Pages**, choose **Deploy from a branch**, and pick the branch and folder.
3. Open `https://<user>.github.io/<repo>/`. All paths are relative, so it works under a sub-path.

`.nojekyll` is included so Pages serves the files exactly as they are.

On iOS, use **Share → Add to Home Screen** to run it fullscreen without the Safari toolbars. Android Chrome offers **Install app**.

## Layout on different phones

The arena is always the strip between the two players' control panels:

- On a tall phone held portrait, the players sit at the top and bottom edges.
- On a wide screen (landscape or an unfolded dual-screen phone), the players sit at the left and right edges.
- The world scales so its short side is always 400 units. Gameplay feels the same on every screen and resizing mid-game doesn't break anything.
- Safe-area insets (notch, home bar) are respected on each player's edge.

## Code map

| File | What it does |
| --- | --- |
| `js/main.js` | Boot, game loop, menus (title, pause, game over), how-to-play panel |
| `js/game.js` | Simulation: ships, firing, abilities, collisions, waves, pickups, scoring |
| `js/enemies.js` | Enemy types (stats + AI) and the wave builder |
| `js/powerups.js` | Power-up definitions |
| `js/cards.js` | Upgrade cards offered after each boss wave, and how hands are dealt |
| `js/render.js` | All canvas drawing, including both rotated control strips |
| `js/sprites.js` | Vector sprites for ships, enemies, pickups, icons |
| `js/input.js` | Multi-touch floating joysticks, buttons, keyboard |
| `js/layout.js` | Screen geometry and per-player rotated frames |
| `js/audio.js` | Synthesized sound effects and vibration |

## Tuning

Most balance numbers sit near the top of each definition:

- Enemy stats (`hp`, `score`, `minWave`, `weight`, `drop`): `TYPES` in `js/enemies.js`
- Wave size: `budget` in `buildWave`; late-wave growth in enemy count and health: `LATE_WAVE`, `lateCount`, `lateHp` in `js/enemies.js`
- Ability cooldowns and lives: constants at the top of `js/game.js`
- Power-up durations, effects and level caps: `js/powerups.js`
- Wave density: `DENSITY` in `js/enemies.js`
- Upgrade cards (effects, stack limits, rarity odds): `CARDS` and `RARITY` in `js/cards.js`
