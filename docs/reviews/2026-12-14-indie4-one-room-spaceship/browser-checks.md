# One-Room Spaceship: browser checks (indie round 4)

All checks ran in the Claude desktop app's built-in Chromium against a local static build served with
`python3 -m http.server` on port 8995 from this worktree's `dist/` (provenance: `lighthouse-provenance.txt`).
Each block gives the commit of the build, what was done, and the value the page returned, copied from the tool output.

## 207e94ca, 375×667, first screen
Page loaded at `/en/one-room-spaceship/`, scrolled to the top, then:

```js
const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Launch');
const r=b.getBoundingClientRect(); const g=document.querySelector('[role=grid]').getBoundingClientRect();
({innerH:innerHeight, scrollY, launchTop:r.top, launchBottom:r.bottom, gridTop:g.top})
```
Returned `{"innerH":667,"scrollY":0,"launchTop":491,"launchBottom":535,"gridTop":299}`.

## 207e94ca, Split view (Duo on, before launch)
Duo, then Split view, then the console grid labels; then Crew view and the labels again:
- Captain view: `["1. Oxygen 75%. nobody is here.","2. Cooling hidden. the crew is here.","3. Power hidden. nobody is here.","4. Engine 0/53. the captain is here."]`
- Crew view: `["1. Oxygen hidden. nobody is here.","2. Cooling 25%. the crew is here.","3. Power 75%. nobody is here.","4. Engine hidden. the captain is here."]`
- At 375×667 with Split view on: `scrollWidth` 375; Split view / Captain view / Crew view buttons 111×44 each.

## 207e94ca, first input records `played`
`localStorage.clear()` and reload, then read `oiyo:game-achievement-events:v1`:
- Before any input: `null`. A real click on Launch: `{"one-room-spaceship":{"opened":0,"played":1,"cleared":0,"personal-best":0}}`. Key `1` after it: still `played: 1`.
- Key alone (fresh clear and reload): focusing a console cell left it `null`; pressing `M` wrote `played: 1`.

## 13a00675, 375×667
- Resume: injected `{mode:'stage',stage:1,crewMode:'computer',beat:30,actions:[{b:29,c:'power'},{b:30,c:'thrust'}]}` as the flight in
  `oiyo:one-room-spaceship:v1`, reloaded: "A flight is waiting · 10 beats left · Route 46/53", "Picked up your flight where you left it,
  paused." Resume flight → "Home!" ★★★, beats 34/40, alarms 1/1, score 139, New best!; the save then held stars[0]=3, best 139, run null.
- Fail: `?stage=5`, Launch, no move: "Missed the cooling alarm. Heavy damage. Cooling is in the red! Ship lost: The cabin overheated."
- Size: `scrollWidth` 375, board 339×373, console grid 339×261, Launch 128×44, smallest font 12 px.
