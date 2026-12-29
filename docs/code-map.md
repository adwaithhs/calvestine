# Where everything is

Read this first. Before building something, look here for whether it already exists.

## Earlier work that is easy to forget

| What | File | Holds |
|---|---|---|
| **Dragon flight demo** | `assets/viewers/dragon.html` | The most developed work on the dragon: flying, wingbeat, turns, dives, attacks, idle, sound. Decisions in [dragon-logic.md](dragon-logic.md), code mapped in [dragon-flight.md](dragon-flight.md) |
| Wraith model demo | `assets/viewers/wraith.html` | The wraith as built: the owner's Blender mesh, chains painted onto the cloak, rope darts, emblem, eyes, daggers with runes |

Both `.glb` files in `assets/models/` are exported from these two (`scripts/export-assets.mjs`, `npm run assets`).

## Dragon

| What | Where | Tried on |
|---|---|---|
| Model, wing clips, collision | `src/dragon.js` | `dragon.html` |
| Dragon's flying course | `src/levels/dragon-course.js` | `pilot.html` |
| Dragon's flight check | `src/check/dragon.js` | `npm run check:dragon` |
| Flying and attacks | `src/dragon-flight.js` | `pilot.html` |
| Charge warnings | `src/warnings.js` | `dragon.html` |
| Lightning bolt shapes | `src/bolt.js` | `bolt.html` |

## Wraith

| What | Where | Tried on |
|---|---|---|
| Model, daggers, the thrown dagger | `src/hero.js` | `wraith.html` |
| Movement over the world | `src/movement.js` | `course.html` |
| Upper body movement logic | `src/body.js` | `wraith.html` |
| Cloak trail logic | `src/cloak-trail.js` | `wraith.html` |
| Cloak sway, dagger lag, strike and blink effects | `src/motion.js` | `wraith.html` |
| Still poses, and corners to watch | `src/view/stills.js`, `src/view/climbs.js` | `wraith.html` |
| Shape measurements | `src/check/poses.js` (`npm run check`) | |

## Game and course

| What | Where |
|---|---|
| Input, camera, blinking, HUD | `src/play.js` (controls and logic: [demo.md](demo.md)) |
| Dagger flight path | `src/flight.js` |
| Levels | `src/levels/` |
| Autoplay, minimap, performance panel | `src/autoplay.js`, `src/minimap.js`, `src/debug.js` |

## Pages and look

| What | Where |
|---|---|
| Page templates | `src/pages/` |
| Shared theme | `src/pages/theme.css` (`demo.css` lays it over the two demos) |
| Sky and lights in 3D pages | `src/stage.js` |
| Frame for view pages | `src/view/stage.js` |
| Build | `scripts/build.mjs` |
