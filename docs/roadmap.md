# Roadmap

## Done

- [x] Dragon and wraith models in the game, with the dragon's wingbeat
- [x] Collision with the dragon's actual shape; riding and clinging
- [x] Published on GitHub Pages
- [x] Direct strikes on the dragon, with a health bar
- [x] Scene colours chosen around the dragon
- [x] Thrown dagger is easy to follow, and flies as if under gravity
- [x] Menu page, and a view page for each character
- [x] First pass at cloak sway, dagger lag, strike and blink effects

## Next: a controller for the dragon

The dragon has only been tried in open sky. The controller is a test tool for its logic; the final game will probably
not have a playable dragon.

- [ ] Controller UI for the dragon: pilot.html now runs the flight demo's flying and attacks on the game's dragon, with
      lightning breath, the charged burst, a lagging camera and a readout and camera views (owner is trying it). The game's own dragon still uses its simple wing clips
- [ ] Wing membranes come apart at the joints when seen from behind or above (the demo only showed the side)
- [x] A flying course of buildings and rings on pilot.html, and a flight check (`npm run check:dragon`)
- [x] The claw strike no longer falls short
- [x] Fluid torso, steady head (owner to judge the feel)
- [ ] Have it move through a place like the game scene
- [ ] Walking all over the moving dragon, tested on its own course like this one

## In progress: the wraith's movement and fluid animation

An obstacle course on its own page, using the same movement code as the game. Plain movement first, then polish the animations.

Decided: the wraith has no legs to speak of, the cloak is the body. Walking into a wall goes up it (no button), and any face of a block can be walked on, ceilings included. Direction of travel bends with the surface. Dash, jump and glide are one button: tap to surge, hold to glide.

- [x] Shared movement code, course with checklist, minimap and next-step marker
- [x] Surface walking and surge-and-glide
- [x] Autoplay round the course, with pause, single frame and frame number
- [x] Cloak hugs walls and slopes: upper body upright, the rest trailing along the surface and round corners
- [x] Edges with too little beyond them to lie on (thin slopes and slabs) are walked off
- [x] Corners walk like a quarter-circle ramp; the cloak follows the surface's angle without touching it
- [x] Slower climbing and corners, calmer camera, no resting on a corner, no cloak folding in turns, every corner on the wraith's page
- [x] Camera independent of movement: tips with the surface, never turns by itself; no cloak stretch after a blink or a jump in position
- [x] Owner: tried the controls, and they are fine
- [ ] Cloak animation: flowing lower body on the flat, gradual spread into the glide (first pass in; owner to judge)

## Then: the dragon fights back

All of its attacks are themed around lightning.

- [ ] Player health, and a way to lose
- [ ] Charged burst: wind-up, warning, damage, throws the player off
- [ ] Lightning breath: wind-up, warning, damage
- [ ] Health display that works on phones

## Then: the goal and the world

- [ ] Decide the dragon's objective and put it in the game
- [ ] Decide on the setting (a ruin, castle spires, or the city)
- [ ] A real quest system (the course has only a simple list in a fixed order), and whether the game gets a minimap
- [ ] Win and lose screens

## Revisit later

- [ ] Typography and text alignment across the pages
- [ ] Blink and attack animation
- [ ] Blink effect: chains and blood imploding and exploding
- [ ] Better warning visuals for the two attacks
- [ ] More detail on the wraith, so it holds up beside the dragon
- [ ] Dagger tips hidden from the top back view
- [ ] Small pale specks along the cloak's seams, seen from above
- [ ] Make the two model demos use the shared code, or retire them

## Ideas not yet agreed

- Wall running on the dragon
- Sound
