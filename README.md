# Calvestine (prototype)

> **AI disclosure:** this project was made with the help of AI (Claude, by Anthropic), including code, 3D models and documentation.

A movement and controls prototype: a cloak-and-dagger assassin who teleports to thrown daggers, over a city of cuboid buildings with a flying dragon. The goal is to slay the dragon before it completes its objective. In this prototype it does not fight back yet.

## Run it

- **Online:** https://adwaithhs.github.io/calvestine/
- **Desktop:** open `dist/index.html` in a browser. The game and view pages work offline; the two earlier demos load Three.js from the internet.
- **Phone:** run `npm run serve`, then open `http://<computer-ip>:8000/` on a phone on the same Wi-Fi.
- **Obstacle course:** `dist/course.html` tries every kind of movement.
- **Preview the touch layout on desktop:** add `#touch` to the game page URL and reload.

## Build

Edit the files in `src/`, not the built file. Then:

    npm install
    npm run build

To rebuild the models after changing a viewer in `assets/viewers/`:

    npx playwright install chromium
    npm run assets

## Layout

| Folder | Holds |
|---|---|
| `src/` | Code. `dragon.js` + `warnings.js` and `hero.js` + `motion.js` are the two characters; `dragon-flight.js` is how the dragon flies and attacks (tried on the pilot page); `play.js` and `movement.js` are what the game and the obstacle course share; `levels/` holds the two levels; `view/` holds the view pages; `pages/` the HTML |
| `assets/models/` | The dragon and wraith as `.glb` (they open in Blender) |
| `assets/viewers/` | The model viewers the `.glb` files are exported from |
| `scripts/` | Build and model export |
| `dist/` | The built pages: menu, game, obstacle course, view pages |
| `docs/` | [where everything is](docs/code-map.md), [dragon flying and attacks](docs/dragon-flight.md), [game design](docs/game-design.md), [roadmap](docs/roadmap.md), [demo controls and logic](docs/demo.md), [assets and licences](docs/assets.md) |

## Working on one part

Build anything that belongs to one character (effects, animation) in its own module and try it on its view page. The game imports the same module.

## Third-party

Three.js 0.160.0, MIT licence (see `docs/licenses/three.txt`).

## Seeing a new build
Each page is one self-contained file. GitHub Pages lets a browser reuse its copy for up to ten minutes; pages show
"New version: tap to update" when the server has a newer one.
