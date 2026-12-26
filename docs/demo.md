# The current demo: controls and logic

> How the build works today. **Nothing in the demo is a design decision.** Decisions are in [game-design.md](game-design.md).

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Move / run on walls | WASD | Left thumb |
| Look | Mouse | Drag open screen |
| Aim a blink | Hold right click, move, release | Hold AIM, drag, lift |
| Cancel aim | Left click | Drag onto CANCEL |
| Rotate / tilt / zoom aim view | A D / W S / wheel | Drag / drag / pinch |
| Blink early during flight | Click | Tap AIM |
| Chain the next aim during flight | Hold right click | Hold AIM |
| Jump / leap off wall | Space | JUMP |
| Climb a wall | Space twice while facing it | JUMP twice |
| Climb down from a roof edge | C | JUMP twice at the edge |
| Dash | Shift | DASH |
| Glide | Hold Space while falling | Hold JUMP |
| Strike | Left click | STRIKE |
| Pause / restart | Esc / R | Pause button, then Restart |

## Design rules

1. The player chooses **where** to go; the game handles how to get there.
2. No auto aim. The target is where the player points.
3. Touch buttons never move or disappear during play. They dim or light up.
4. Slow-mo slows the world; it does not stop it.

## Logic

### Files
`src/play.js` holds input, camera, blinking and HUD; `src/movement.js` holds how the player moves; `src/levels/` holds the city (game) and the obstacle course. A level with `tasks` also gets the checklist, the minimap (`src/minimap.js`) and a star over the next step's place.

### Main loop
`frame` -> `step` (simulation) -> `updateView` (camera, markers, HUD) -> render.
Time runs at `SLOW` (0.25) while aiming or while a dagger is in flight. Input, camera and dagger flight use real time.

### Player states

| State | Stored in | Behaviour |
|---|---|---|
| On ground / riding beast | `ground`, `groundLocal` | Follows the surface it stands on |
| On wall | `wall` | W/S up and down, A/D sideways, relative to the wall |
| Clinging | `cling` | Held in place (underside, dragon) |
| Dashing | `dash` | A short burst, once per time in the air |
| Gliding | `gliding` | Jump held while falling: slow sink, steerable. Flying into a wall grabs it |
| Floating | `hang` | No gravity for 1 s after a blink into open air |
| Falling / jumping | `vel` | Normal gravity |

Positions on moving things are stored in the object's local space, so they follow the dragon's limbs.

### Dragon
`assets/models/dragon.glb` holds the rig and two clips, `flap` and `glide`, recorded from the flight viewer's cruise pose.
It flaps when climbing and mostly glides when sinking (`animate` in `src/dragon.js`).

### Blink
1. `startAim` opens the god's-eye camera (`godPose`) after a 0.15 s hold.
2. `pickAt` turns the pointer position into a target. Range is `RANGE` (110).
3. `arrival` decides where you end up: `LAND`, `WALL`, `RIDE` or `CLING`. A hit within 3.5 units below the top of a wall puts you on the roof.
4. `release` throws only if the pointer has moved, so an accidental press does nothing.
5. `launch` starts the flight. The path is a parabola under the game's gravity (`src/flight.js`); `clearLift` raises it to clear buildings. Flight lasts 0.7 to 2 s, as before.
6. `arrive` places the player. `finishEarly` (available after 0.2 s) blinks to the dagger's current position instead.

### Combat
The dragon has `HEALTH` points. A blink never strikes by itself; `attack` takes one point when the player is within `REACH` of the dragon's hide (`dragon.nearest`).

### Collision
The player is a sphere (radius `R`). On a surface that faces mostly up it is lifted straight up, so it does not creep down slopes. City blocks are oriented boxes; each dragon part is a convex solid tested against its own faces (`collide`, `pushOut`).
On the dragon you can stand on anything that faces up, except the wings: a blink onto a wing clings to it.

### Screen and input
- `measure` and `toGame` turn the picture sideways on an upright touch device and remap touches.
- Desktop uses pointer lock; touch uses pointer events, one role per finger (move, dagger, look).
- Look speed, aim speed, button size, handedness and vibration are saved in `localStorage` (`blinkSens`).

## Tuning

| What | Where |
|---|---|
| Player radius, gravity, blink range, slow-mo speed | `R`, `G`, `RANGE`, `SLOW` |
| Run, jump, dash, glide | `RUN`, `JUMP`, `DASH`, `GLIDE` in `src/movement.js` |
| Flight time | `dur` in `launch` |
| Dragon path and speed | `beast` in `src/levels/` |
| Wingbeat speed | `FLAP_SPEED` in `src/dragon.js` |
| Model sizes | `DRAGON_SCALE`, `WRAITH_SCALE` in `scripts/export-assets.mjs` |
| City layout | the `seed` value in `src/levels/city.js` |
| Course layout and checklist | `src/levels/course.js` |
| Default sensitivity and layout | `sens` |

## Performance
The city is drawn as one mesh and one set of edges, and the dragon and daggers as one mesh per bone or material; the separate solids remain for collision.
The corner panel (`src/debug.js`, on/off in the menu) shows frame rate, script and draw time, and draw calls. Tap it to try without the slow-mo tint or at half resolution.

## Known limitations

- Blinks are unlimited.
- Wall running works on buildings only, not on the dragon.
- While clinging, a beating wing can pass through the player.
- You can target places the character cannot see, and the dagger does not collide in flight.
- You keep falling while aiming, so the target can drift under the pointer.
- Vibration and orientation lock depend on the browser.
- Tested with scripted and emulated-phone checks; comfort needs testing on real devices.

## Possible next steps

See [roadmap.md](roadmap.md).

