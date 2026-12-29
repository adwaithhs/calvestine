# How the dragon decides and moves

Written at the end of the work on the flight demo, and brought into the repository from that work's `LOGIC.md`. The
numbers still match `assets/viewers/dragon.html` and `src/dragon-flight.js`. Where the code lives:
[dragon-flight.md](dragon-flight.md).

Changed since, on the pilot page: it flies in any direction, without the demo's background; the breath is lightning
instead of fire; there is a charged burst (`4`); the view never jolts or turns by itself. The attack keys and idle
behaviour are as before.

The goal is a natural, heavy, proud creature. It is not an aerodynamic simulation. Numbers below are the current values.

## The rule: nothing moves without a visible cause
Most of the work on the flight demo went into making the dragon less mechanical, the wings above all. Magic and dragons
give some leeway, but it must not move like a 3D paper cutout.

- Every turn, climb, stop or burst of speed has a force the eye can see: a wingbeat, wings catching the air, a bank,
  the body's own swing, or gravity.
- Still wings can only glide: they sink, and the sinking is what keeps it moving.
- Stopping rears the body up with the wings forward. Flying backwards is done by beating.
- Check any new move against this before calling it done.

## The feel: "Tyrant of the Skies"
Owner, 29 Dec 2026: disdainful but graceful. The body is fluid and the head moves little, mostly looking down on its
target (doing it literally expresses it best). Before this, tapping A and D made it look like a drunk elephant, mostly
from the head: it turned more than the body did, and the torso was rigid.

Discussed, and how it is done:
- The head holds its own heading in the world, moving slowly and leading a turn; the neck takes up the body's swing.
- The torso curves towards the turn, chest before waist, and each wingbeat runs from chest to tail.
- Heavy: slower into and out of a turn and a bank.
- Fluid needs a cause (agreed): the torso moves only from a wingbeat, a turn or a strike. Anything added on top turns
  into wobble, which is the drunk look again.
- Attacking, it gets above its target first (decided during the flight demo, confirmed 29 Dec 2026). That is also the
  answer when the target is above: climb, then look down on it.

## What the owner asked for
Said while the flight demo was being made (copied back by the owner, 29 Dec 2026). Only what the sections below do not
already say, or say without the reason. Check changes against these too.

**The whole body**
- Flight only: no standing or walking animation.
- Wings and limbs act with the body, never independently of it, and the centre of gravity has to work right.
- Not every pose is horizontal: the flight animation has upright ones too.
- The spine makes a streamlined curve, seen from the side.
- The torso gives a little with the tail and neck (not much). The tail should look as if it is helping to balance.
- Front legs must not look limp.

**Wings**
- Use all the room there is for a flap, without touching the body.
- A sudden change of direction needs the matching wing movement.
- Going from hover to plunge looked wrong because it was fast and nothing visibly drove it; the opposite looked fine
  because a flap came with it.
- No twitching (once they flickered between two poses).

**Choosing how to move**
- Easiest way first: for a point just below, flap slower instead of diving.
- Fly backwards when that is easier than turning round, flying on and turning back.
- It once seemed always to turn right, never left: watch for this.
- The dive may be slower than expected (owner not sure).

**Attacks**
- A hulking figure, not an agile fighter: keep the claw strike's motion restrained, but with visible force.
- The other hand moves too during a strike.
- The hand must not bend back at an unnatural angle at the elbow.
- The bite uses the neck muscles, and must not look as if it hurts the neck.

**Character**
- The head shows arrogance and disdain: always looking down on the target, above all in the bite.
- The neck stays steady: little jerking up, down or sideways.

Also noted then, low priority: the target sometimes jumped to the dragon's centre instead of following the mouse.
The owner can run long simulations on their own machine if one is ever needed.

## The model
- Disjoint convex solids on a skeleton. The fingers are the non-convex exception.
- The centre of mass comes from the part volumes, and all forces act on it.

## Each frame
1. Run the attack clock and the idle clock.
2. Pick the point to fly to: the pointer, or the attack position.
3. Decide on heading: keep facing, back up, or turn round.
4. Ask the planner for a speed, and whether to dive.
5. Apply lift, thrust, drag and weight to the body.
6. Pose wings, body, legs and tail, then the attack and idle layers.
7. Correct the neck, the hands and the wings, then aim the head and limbs.

## Flight
- **Lift** follows the wing's downward stroke. Over one beat at normal effort it carries the weight.
- **Effort** sets how hard and how fast it flaps. Low effort means gliding.
- **Stroke plane:** stays near level when the body tips up in a climb or a hover, because a wing only lifts by pushing
  air down (owner, 29 Dec 2026). `STROKE` in `src/dragon-flight.js`.
- **Planner:** every 0.2 s it tries speeds 6, 9, 12 and 17, with and without a dive, 3.2 s ahead. It picks the cheapest, weighted **80% least effort, 20% fastest arrival**, with small penalties for switching plans.
- **Dive:** starts with a wing stroke that throws the body over, then the wings tuck.
- **Climb:** if the target is steeply above, it first aims up to 7 units behind itself, then sweeps up and forward.

## Heading
| Situation | What it does |
|---|---|
| Target ahead | Flies to it |
| Target behind, less than 14 units | Flies backwards without turning |
| Target behind, 14 or more | Reversal: brake, rear up, pivot, push off (2.1 s) |

- **Turning momentum:** it keeps its turning direction only while turning, or within 0.35 s after. Otherwise it takes the shortest way round, which for a reversal is through the side facing the viewer.

## Attacks

- The head must not snap or flick in an attack, wind-up included (owner, 29 Dec 2026). It keeps facing the target
  while the breath pours. `check:dragon` holds it to 3 degrees of sideways swing a frame.
Click for a random one, or press `1`, `2`, `3`. Afterwards it stays where the fight took it.

| | Claw | Bite | Breath |
|---|---|---|---|
| Distance kept | close | close | far, and well above |
| Wind-up | 0.66 s | 0.72 s | 0.8 s |
| Strike | 0.23 s | 0.19 s | 0.2 s, then 1 s of breath |
| Recovery | 0.8 s | 0.75 s | 0.65 s |
| Aimed by | shoulder and elbow | neck | head |

- It faces the prey without turning if the prey is ahead. The breath is fired from well above.
- **Claw and bite** first perch up and back (`PERCH`), then come down that slant onto the target, winding up on the way,
  and let themselves drop. The target stays in front and below, never under the chest, and they never back off for a
  run at it (owner, 29 Dec 2026: going straight over it and lowering was counter-intuitive).
- **One deliberate beat** for the blow: the wings are raised by the shorter way, not flapped round.
- The elbow is a one-way hinge, so the arm bends like an animal's front leg.
- **Hit or miss:** claw and bite must get within 1.6 units of the orb's centre.
  - Hit: short freeze, rebound, recoil, view jolt, burst.
  - Miss: the body carries on through and there is no rebound.
- The breath always connects, and does not stop there: it runs on through the target until the ground or a building,
  where it breaks up. It should feel unrestrained (owner, 29 Dec 2026).

**Charged burst** (warns whoever is riding it): arcs crawl over the whole hide from the head outwards, thicker and
faster, then bolts go out every way with a jagged flat ring (owner picked this, 29 Dec 2026; a shell around it looked
like an egg).

## Neck and head
- One neck posture in every non-attack state: an arched S with the head looking down.
- The head's heading: `HEAD` in `src/dragon-flight.js` (how fast, how far the neck goes). It does not turn to what the
  dragon is backing away from.
- In a dive it dips a little with the body.
- The head looks down its nose at the target, and holds steady while the body rocks.
- Side-to-side swing is kept small, as for an animal with eyes on the sides of its head.

## Body, limbs and tail
- The tail counters pitch, wingbeat and turns. The movement starts at the hips and travels to the tip. Its far half
  trails more and bends more, so that it is not stiff (owner, 29 Dec 2026).
- The chest and waist flex slightly with the neck, tail and wingbeat.
- Forelegs paddle slowly, like swimming. Fingers stay still except when braking or clawing.
- A hand that drifts into the view ahead of the eyes is lowered.
- **Wing clearance:** the wings are treated as thicker than they are. A wing that comes too close to the body is eased towards a safe pose.

## Idle
After 4 s without pointer movement, while hovering, it sometimes snorts a puff of smoke. It no longer looks at the
viewer (owner, 29 Dec 2026); the neck turn is kept as `lookAt(point)` for later use.

## Sound
All sounds are generated in code and start after the first click or key press. `M` mutes.

## Known limits
- Lift is scripted, not aerodynamic.
- The reversal and launch of a dive are choreographed.
- When to back up, reverse or take a run-up is decided by fixed rules, not by the planner.
- Wing clearance leaves out the wing socket, head and front paws.
