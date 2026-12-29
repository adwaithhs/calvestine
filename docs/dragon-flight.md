# The dragon's flying and attacks

Most of the work on the dragon is in the **flight demo**. Read this before changing how the dragon moves, and before
building anything that drives it. What was decided about how it behaves: [dragon-logic.md](dragon-logic.md).

| | File | Role |
|---|---|---|
| Original | `assets/viewers/dragon.html` | The flight demo: one self-contained page. Also the source of `assets/models/dragon.glb` |
| Shared module | `src/dragon-flight.js` | The demo's logic on the game's model. New uses of the dragon import this |
| Try it | `src/view/pilot.js` (`dist/pilot.html`) | The test page: the module plus controls |
| Model | `src/dragon.js` | Loading, collision, the simple wing clips the game still uses, charge warnings |

The demo flies side-on in one upright plane. The module flies any way round, over ground at height 0, in the demo's units
(the game's model is 2.2 times that size).

## What it can do

"Chosen" means the dragon decides for itself from where the target is (with auto off, see below).

| Behaviour | How it starts | Where in `src/dragon-flight.js` |
|---|---|---|
| Fly to a spot | pointer | `step`, `wanted` |
| Speed: easy, normal, hurrying | chosen | `OPTIONS`, `rollout`, `replan` |
| Dive: wing stroke that tips it over, wings folded, pull out | chosen | `replan`, `tip`, `fold` |
| Turn round: brake, rear up, pivot over a wing, push off | chosen | `man` in `step` |
| Fly backwards | chosen | `backing`, `reverse` |
| Run-up before a steep climb | chosen | `runup`, `back` |
| Flap or glide, slower beat when working less | chosen | `beat`, `effort`, `phase` |
| Hover | on arrival | `step` |
| Claw strike | 1 | `attack`, `attackClock`, `attackPose`, `reachArm` (leg IK) |
| Bite | 2 | same, `aimNeck` (neck IK) |
| Lightning breath (was fire) | 3 | same, `breathe`, `reaches` (where it stops; `solids` gives it the walls) |
| Charged burst (not in the demo): arcs crawl over the hide, then bolts and a ring go out | 4 | `createBurst` in `src/warnings.js`; `warnings`, `dragon.warn` and `dragon.overlay` |
| Click or tap attacks with one of the three at random | click | `attack` |
| Snort (left alone); look at a point (`lookAt`, unused so far) | left alone | `idleClock`, `idlePose`, `snortNod` |

## Telling it what to do (the pilot page)

The view is third person. Keys are laid out as in a game, and the dragon decides for itself how to get there: when to
turn round, dive, back up or glide (`src/view/pilot.js`; `reverse` and `pace` in `src/dragon-flight.js`). The module can
still be told to do these (`setAuto`, `moves`), but the page no longer has controls for it.

| Key | Does | Notes |
|---|---|---|
| W | fly forward, where you look | Let go and it pulls up and hovers |
| S | fly backwards | |
| A D | turn left, right | |
| Space C | up, down | |
| Shift | speed: slow, normal, fast | Each press moves on. Normal leaves the speed to the dragon |
| 1 2 3 4 | claw, bite, breath, burst | Towards where you look; a click or tap attacks that spot |
| X | snort | |
| O P M | slow time, pause, mute | |

### Camera and readout (owner's decisions, 29 Dec 2026)

- The camera follows with a lag (`LAG` in `src/view/pilot.js`), so that the dragon's pushes and stops can be seen.
- It never turns by itself: not in a turn round, not in an attack. Only dragging, the arrows and A D turn it.
- A row of buttons picks where it stands: behind, front, left, right, top, bottom. It stays until changed, and has no
  keys. The sides are relative to the direction you look, not to the dragon, so that it still never turns by itself.
- Q, E, F, R and T were removed. Touch screens keep a "keep flying" button.
- It never jolts. A hit still freezes for a moment and throws shards.
- A panel at the top left shows state, speed, height, climb, heading, pitch, bank, wing effort, flap and tuck, distance
  to the target, camera lag and frame rate. Without numbers the owner could not tell what was happening.

### Course and check

- **Course** (`src/levels/dragon-course.js`): upright blocks as buildings and nine rings to fly through in order. Walls
  stop the dragon and a hit is counted. Buildings in front of the camera are seen through. `buildings` turns it on.
- **Check** (`npm run check:dragon`, `src/check/dragon.js`): flies it without a screen and fails if the downstroke stops
  pushing downward, the wings visibly make too little lift, a wing joint flickers, the head swings nearly as much as the
  body when steered left and right in turn, claw or jaws miss (or have to look steeply down or back away to get there), or an effect is left showing. The lift figure is a rough plate estimate, only good for comparing with level flight.

The A and D figure is how much the head turns against the body: it was about 1.3 before the head was steadied.

## How the movement is made

| Part | What it does | Where |
|---|---|---|
| Centre of mass | Computed from every part; the body moves about it | `mass`, `centreOfMass` |
| Wingbeat | Keyframes over one beat for shoulder, elbow and wrist. Lift and thrust follow the downstroke | `K`, `liftAt` |
| Body physics | Gravity, lift, banked turns, drag, pitch and bank | `step` |
| Secondary motion | Tail passes one signal to its tip; legs, neck and waist lag on springs | `pose`, `soft` |
| Head | Looks down the nose at the target; neck carriage follows the body's pitch | `gaze`, `carriage` |
| Wings never cross the body or each other | Eased towards a safe pose by bisection | `clearWings` |
| Claws kept out of its sight | Forelegs lowered when they rise into view | `clearSight` |
| Impact | Freeze, shake, the limb bounces back, shards | `impact`, `rebound`, `burst` |
| Sound | Made in code: wingbeats, growl, inhale, swipe, thud, lightning, snort | `audio`, `sfx` |

## Keeping to the demo

The module was made from the demo's code, then generalised from a plane to open air. For a target straight ahead or
behind in one plane it should fly much as the demo does; compare there after changing the flying.

Differences on purpose: any direction and a ground, a third-person view with none of the demo's background, lightning
instead of fire, the charged burst, the game's model.

## Head heading (`steady`, `gaze`)

While flying, the head's heading is read where the snout points. In an attack the head rears until the snout is near
vertical, where that reading flips, so it fades over to the head's side-to-side axis. Attacking, `gaze` (tilt) runs
before `steady` (heading); flying, after it, which keeps the head quieter when steering left and right (0.72 of the
body's turning against 0.83).

## Fly the dragon: what it starts in

The buildings course is the default (owner, 29 Dec 2026); its button goes to the open field.
