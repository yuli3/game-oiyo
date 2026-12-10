# OpenGame Game Jam #1 entries (2026-11-18 ~ 2026-12-18 PT)

Standalone browser games made during the jam for CHOSEUN's entries.
They do not import anything from the OIYO site code (jam rule: no code from earlier games).

- `lantern/` — INKLIGHT (먹빛 등불): ink-wash 3D roguelite. Static files, open `index.html` via any static server.
- `ssireum/` — SANDPIT KINGS (씨름): physics ssireum wrestling. Village tournament of 5 rivals or 2 players on one keyboard. Rules live in `ssireum/src/sim.js`; `node ssireum/tools/balance.mjs` checks difficulty.

Run locally: `cd jam/opengame-2026/lantern && python3 -m http.server 8765` then open http://localhost:8765/

Third-party: three.js r187 (MIT) vendored in each game's `vendor/` with its license.

Artifact preview: `python3 tools/artifact.py <game> <outdir>`.

Playtest: serve this folder, then `NODE_PATH=<playwright>/node_modules node tools/playtest.cjs ssireum http://127.0.0.1:8812 300 /tmp/out after` (console errors, external requests, fps per window size, screenshots). The 2026-12-10 polish pass results are in `store/polish-2026-12-10/`.

## Jam entries (published 2026-12-10)

| Game | Submission | Track | Models | Public URL |
|---|---|---|---|---|
| INKLIGHT | SUB-8522 (release 4c3ddfbc) | RPG | claude-code | https://opengame.io/g/4igd954227 |
| SANDPIT KINGS | SUB-8524 (release 3f071e63) | Fighting | claude-code | https://opengame.io/g/xpqqf3wwtk |

No sponsor tracks. Publish results: `publish-*.json`; status after publish: `status-*.json`; logged-out first-screen checks: `store/publish-2026-12-10/`.
