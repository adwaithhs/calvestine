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

The view is third person, behind the dragon. Drag (or arrow keys) to look round, and it flies where you look; `F`
stops it flying on, so that it arrives and hovers. A click or tap attacks that spot. With **auto** on (the default) it
decides how to get there; with auto off it does only the moves asked for (`moves` and `setAuto` in
`src/dragon-flight.js`; the camera is in `src/view/pilot.js`).

| Key | Move | Notes |
|---|---|---|
| A | auto on or off | Any move or speed also turns it off |
| F | keep flying on or off | |
| D | dive | Needs the target well below; ends near the target's height |
| T | turn round | It no longer turns by itself |
| B | backwards | Only towards a target behind it |
| G | glide | Needs some speed; always sinks; ends when too slow or near an edge |
| H | hover | Stops where it is and stays |
| Z X C | easy, normal, hurry | |
| L N | look at me, snort | |
| 1 2 3 4 | claw, bite, breath, burst | An attack turns round by itself if it has to, and ends a glide or hover |

S slow motion, Space pause, M mute.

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
