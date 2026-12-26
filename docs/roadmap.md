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

## Next: the wraith's movement and fluid animation

An obstacle course on its own page, using the same movement code as the game. Plain movement first, then polish the animations while going through it.

- [x] Move the player's movement out of `main.js` so the course and the game share it
- [x] Build the course (simple geometric shapes), with a checklist
- [x] Dash, glide (flying into a wall grabs it), roof to wall, wall to adjacent wall
- [x] Show on screen when a nearby wall can be climbed
- [x] Minimap and a marker for the next step, on the course
- [ ] Owner: try the controls and say what feels wrong
- [ ] Animate: run, jump and land, dash, glide, climb and wall moves, blink, slopes

## After that: the dragon's movement

The dragon has only been tried in open sky.

- [ ] Have it move through a place like the game scene
- [ ] Maybe: a controller for the dragon, to understand how it should move

## Then: the dragon fights back

- [ ] Player health, and a way to lose
- [ ] Charged burst: wind-up, warning, damage, throws the player off
- [ ] Fire breath: wind-up, warning, damage
- [ ] Health display that works on phones

## Then: the goal and the world

- [ ] Decide the dragon's objective and put it in the game
- [ ] Decide on the setting (a ruin, castle spires, or the city)
- [ ] A real quest system (the course has only a simple list in a fixed order), and whether the game gets a minimap
- [ ] Win and lose screens

## Revisit later

- [ ] Blink effect: chains and blood imploding and exploding
- [ ] Better warning visuals for the two attacks
- [ ] More detail on the wraith, so it holds up beside the dragon
- [ ] Dagger tips hidden from the top back view
- [ ] Small pale specks along the cloak's seams, seen from above
- [ ] Make the two model demos use the shared code, or retire them

## Ideas not yet agreed

- Wall running on the dragon
- Sound
