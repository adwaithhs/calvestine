# Calvestine (prototype)

> **AI disclosure:** this project was made with the help of AI (Claude, by Anthropic), including code, 3D models and documentation.

A movement and controls prototype: a cloak-and-dagger assassin who teleports to thrown daggers, over a city of cuboid buildings with a flying dragon. The goal is to slay the dragon before it completes its objective. In this prototype it does not fight back yet.

## Run it

- **Online:** https://adwaithhs.github.io/calvestine/
- **Desktop:** open `dist/calvestine.html` in a browser. It works offline.
- **Phone:** run `npm run serve`, then open `http://<computer-ip>:8000/calvestine.html` on a phone on the same Wi-Fi.
- **Preview the touch layout on desktop:** add `#touch` to the URL and reload.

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
| `src/` | Game code: `main.js` (loop, movement, blink, input), `dragon.js`, `hero.js`, `template.html` |
| `assets/models/` | The dragon and wraith as `.glb` (they open in Blender) |
| `assets/viewers/` | The model viewers the `.glb` files are exported from |
| `scripts/` | Build and model export |
| `dist/` | The built game |
| `docs/` | [game design](docs/game-design.md), [roadmap](docs/roadmap.md), [demo controls and logic](docs/demo.md), [assets and licences](docs/assets.md) |

## Third-party

Three.js 0.160.0, MIT licence (see `docs/licenses/three.txt`).
