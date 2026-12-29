# Calvestine: working notes

- Read `docs/code-map.md`, `docs/game-design.md` and `docs/roadmap.md` first, and update them when something is decided or finished or moves.
- Before building something, find the earlier work in the code map and start from it. Anything about how the dragon moves: `docs/dragon-logic.md` (decisions) and `docs/dragon-flight.md` (code).
- The demo's mechanics are placeholders. Do not treat them as design decisions.
- Character and scene art: simple geometric low-poly shapes. Too much detail looks bad.
- The wraith's cloak is based on the owner's own Blender mesh. Ask before moving its vertices.
- Check models from all views, including top and top back, before calling them done.
- Use packages where they help; do not reinvent, and do not add one for a few lines of code.
- Edit `src/`, then `npm run build`. `dist/` is committed. Pushing `main` publishes to GitHub Pages.
- The owner may push changes too: pull before editing.
- The owner has given standing permission to push without asking first (old code is in the history). Still say what changed, and show visual changes in chat.
- `npm run check` measures the wraith's shape (stretch, creases, going into blocks) in every still pose. Run it after changing the body or cloak.
- Work modularly: anything that belongs to one character is built and shown on its view page (`src/view/`), not through the game. The game imports the same module.
- The front page only links to pages; it loads no scene.
- Lay every page and menu out for desktop as well as phone (owner, 29 Dec 2026: some looked phone-only). Text must be
  easy to read: crimson headings on near black were not, on the front page.
- The UI look lives in `src/pages/theme.css` (after SlRvb's ITS dark theme for Obsidian). Pages only lay things out. Colours follow that theme everywhere, 3D skies and scenery included: slate, near black, crimson, blue. No orange, tan, peach or pink.
