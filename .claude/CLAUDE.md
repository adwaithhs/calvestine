# Calvestine: working notes

- Read `docs/game-design.md` and `docs/roadmap.md` first, and update them when something is decided or finished.
- The demo's mechanics are placeholders. Do not treat them as design decisions.
- Character and scene art: simple geometric low-poly shapes. Too much detail looks bad.
- The wraith's cloak is based on the owner's own Blender mesh. Ask before moving its vertices.
- Check models from all views, including top and top back, before calling them done.
- Use packages where they help; do not reinvent, and do not add one for a few lines of code.
- Edit `src/`, then `npm run build`. `dist/` is committed. Pushing `main` publishes to GitHub Pages.
- The owner may push changes too: pull before editing.
- Show visual changes to the owner in chat (screenshots or video) before pushing them.
- Work modularly: anything that belongs to one character is built and shown on its view page (`src/view/`), not through the game. The game imports the same module.
- The front page only links to pages; it loads no scene.
