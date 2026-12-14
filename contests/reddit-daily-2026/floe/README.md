# Floe

A daily ice-sliding puzzle that lives in a Reddit post. Built on Devvit Web for Reddit's Game of the Day hackathon.

Slide the penguin across the ice. It only stops at rocks, on snow, or at the edge of the floe. Catch every fish in the
fewest slides. Every day at 00:00 UTC the app posts three new floes (Pond, Lake, Glacier), the same for everyone.

## What makes it a Reddit game

- **One post a day, made by the app.** A scheduler task posts "Floe #N" each day; old posts stay playable as an archive.
- **One leaderboard per post.** Fewest slides wins, time breaks ties. Your first finish is the one that counts, and the
  server replays your moves before it ranks you.
- **How did everyone do.** After you finish you see where you landed among the community (a histogram of slides over
  par) and the top ten.
- **Post my result.** One tap posts a spoiler-free star line as your own comment under the day's post.
- **Carve a floe.** Anyone can paint their own floe in the editor. The solver checks it and works out par, then the app
  posts it as its own playable post with its own leaderboard, credited to the carver.
- **Streaks** for playing the daily on the day.

## How it is built

| Part | Where | Notes |
| --- | --- | --- |
| Rules, solver, generator | `src/shared/floe.js` | Pure functions shared by the web view, the server and the tests. Daily floes come from a seeded generator; a breadth-first solver sets par and rejects unsolvable boards. |
| Web view | `src/client/` | Plain canvas, no image or font files. Swipe, tap or arrow keys. Honors reduced motion. |
| Server | `src/server/app.js` | Express routes on Devvit Web: Redis sorted sets for leaderboards, hashes for the histogram and streaks, `submitCustomPost` for daily and carved posts. |
| Local stand-in for Reddit | `dev/mock.mjs` | In-memory Redis and a fake Reddit API so the whole game runs without a subreddit. |

## Run it

```bash
npm install
npm test          # rules, generator (120 days), server routes
npm run mock      # build + local mock at http://localhost:5178
npm run dev       # devvit playtest in your dev subreddit
npm run upload    # build + devvit upload
```

Moderators can also post today's floe by hand from the subreddit menu: "Post today's Floe".

## How AI was used

The game was designed and written with Claude Code (planning, code, tests and the canvas art, which is drawn in code).
Every rule is covered by tests and the game was played end to end in a browser before each upload.

## License

MIT
