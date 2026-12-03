# Game trailers

Short, silent gameplay trailers made from a local preview build. Each game's play-check bot plays its Unity build,
Playwright records the page, and ffmpeg cuts the result into a 12–15 s trailer:

1. A 1 s title card shows the game's name and its one-line hook in the chosen locale, over its key art.
2. Up to 5 s from the start of an early stage (stage 2 by default).
3. When those two stages are short, more stages fill the gap (10, 25, 14, 28, in that order) until the trailer reaches 12 s.
4. The rest comes from a later stage (stage 20) and ends on its win screen.
5. A 1.5 s end card shows game.oiyo.net.

There is no music. Add a track only if we own one.

## Outputs

Everything goes to `~/coding/_trailers/<slug>/`, outside the repo. The script refuses to write inside it. Never
commit the mp4s.

| File | What it is |
| --- | --- |
| `<slug>-9x16.mp4` | 1080×1920 H.264, 30 fps, no audio, under 3 MB |
| `<slug>-16x9.mp4` | 1280×720 H.264, the portrait gameplay over a blurred copy of itself |
| `<slug>-poster.jpg` | 1080×1920 frame from the later stage |
| `meta.json` | the name, hook, stages and their results, length, sizes and the CRF used |

Encoding starts at CRF 22 and steps up until the file is under 3 MB. The bitrate is capped at 1.6 Mbit/s.

## Running

1. Build the site and serve the build.

   ```bash
   npm run build
   ```

   ```bash
   npx astro preview --port 4417
   ```

2. Make trailers. With no slugs, it makes every game in `games.json`; each game takes about 20–65 s.

   ```bash
   python3 scripts/trailers/trailer.py --lang ko bee-lines twin-rooms
   ```

3. Put them on one contact sheet. It writes `~/coding/_trailers/contact-sheet.png`.

   ```bash
   python3 scripts/trailers/sheet.py
   ```

You need Python Playwright with Chromium, and ffmpeg built with libx264.

## Adding games

`games.json` says which bot in `bots/` drives each game. These are the same play-check bots that prove stages 1 and
20 clear at 3★. In test mode (`?oiyotest=1&oiyostage=N`), the Unity build logs its state and its next planned input
every frame, and the bot turns that into pointer events.

| Bot | Input |
| --- | --- |
| `tap` | One tap per move |
| `tap2` | Pick up, then put down |
| `swipe` | A flick from one point to another |
| `line` | One line drawn through the planned points |
| `trails` | One trail per pair, drawn square by square |
| `hold` | Press and lift on the plan's cue |
| `steer` | A finger held down that follows the target |

Each entry can also set two optional values:

- `key`: the state counter the bot waits on before its next move. Set it when it differs from the bot's default.
- `pace`: the shortest gap between moves, in ms. The default is 450. The proof bots move as fast as the game
  allows, which looks like a blur on video; the trailers slow them to a human pace.

The name and hook come from the home page catalog in `src/pages/[...lang]/index.astro`. A game not yet listed there
falls back to its built page's `<h1>` and the first sentence of its meta description.

Every pilot game has a Unity build. A game without one would need a React quick-play bot first.

## Shorts and Reels

`short.py` turns a finished trailer into a 12–13 s clip for YouTube Shorts and Instagram Reels:

```bash
python3 scripts/trailers/short.py gulp-hole parking-out
```

- The title card and the first 0.7 s (the "tap to start" hint) are dropped, so the first frame is already play.
- The gameplay sits at 80% over a blurred copy of itself. A question banner from `shorts.json` fills the top 300 px
  from the first frame. Nothing is written in the bottom 330 px, where the apps put their captions.
- The end card stays. An original music bed is synthesized per game (no licensed audio), at -15 LUFS.
- It writes `<slug>-short.mp4` and adds a `short` block (title, description, question) to `meta.json`.

A game needs a question in `shorts.json` before it gets a short. Python Playwright must match the installed
Chromium; in a cloud container use `pip install playwright==<node playwright version>` and
`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. The Unity builds in `public/prototypes/` can be served without a site
build (`cd public && python3 -m http.server 4417`).
