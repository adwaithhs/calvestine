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
| Lightning breath (was fire) | 3 | same, `breathe` |
| Charged burst (not in the demo) | 4 | `warnings`, `dragon.warn` and `dragon.overlay` in `src/dragon.js` |
| Click or tap attacks with one of the three at random | click | `attack` |
| Look at the viewer, snort | left alone | `idleClock`, `idlePose`, `snortNod` |

## Telling it what to do (the pilot page)

The view is third person, behind the dragon. Keys are laid out as in a game. With **auto** on (the default) it decides
how to get there; pressing turn round, glide or dive turns it off (`src/view/pilot.js`; `moves`, `reverse` and `pace`
in `src/dragon-flight.js`).

| Key | Does | Notes |
|---|---|---|
| W | fly forward, where you look | Let go and it pulls up and hovers |
| S | fly backwards | |
| A D | turn left, right | |
| Space C | up, down | |
| Shift | speed: slow, normal, fast | Each press moves on. Normal leaves the speed to the dragon |
| Q | turn round | The view stays. With auto on, looking back and pressing W does the same |
| E | glide | Needs some speed; always sinks |
| F | dive | Needs height. With auto on, looking down and pressing W does the same |
| R | keep flying | On by default on touch screens |
| 1 2 3 4 | claw, bite, breath, burst | Towards where you look; a click or tap attacks that spot |
| X | snort | |
| T | auto on or off | |
| O P M | slow time, pause, mute | |

### Camera and readout (owner's decisions, 29 Dec 2026)

- The camera follows with a lag (`LAG` in `src/view/pilot.js`), so that the dragon's pushes and stops can be seen.
- It never turns by itself: not in a turn round, not in an attack. Only dragging, the arrows and A D turn it.
- It never jolts. A hit still freezes for a moment and throws shards.
- A panel at the top left shows state, speed, height, climb, heading, pitch, bank, wing effort, flap and tuck, distance
  to the target, camera lag and frame rate. Without numbers the owner could not tell what was happening.

Asked and not yet decided: whether Q, E, F, R and T are needed at all. Q, F and gliding happen by themselves with auto
on; R is the same as holding W; T only matters if Q, E and F stay.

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
