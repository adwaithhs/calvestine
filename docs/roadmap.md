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

An obstacle course on its own page, using the same movement code as the game. Polish the animations while going through it.

- [ ] Move the player's movement out of `main.js` so the course and the game share it
- [ ] Build the course (simple geometric shapes)

The course must test:

| What | Today |
|---|---|
| Movement | Works, needs animation |
| Jumping | Works, needs animation |
| Dashing | New |
| Gliding when falling or jumping from height (the cloak lets them) | New |
| Climbing a wall | Works, needs animation |
| Wall to roof | Works, needs animation |
| Roof to wall | New |
| Wall to adjacent wall | New |
| Every type of blink (onto ground or roof, wall, ride, cling, mid-air) | Works, needs animation |
| Slanted surfaces | Untested |

- [ ] Show on screen when a nearby wall can be climbed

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
