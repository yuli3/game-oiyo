import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// UnityMainShell shows its own loading screen and retry button from the messages that
// public/prototypes/unity-frame-bridge.js sends. A rebuilt Unity build that lost the
// tag would leave the page stuck on its loading screen until the fallback timer.
const root = join(process.cwd(), "public/prototypes");
const builds = readdirSync(root).filter((dir) => dir.endsWith("-unity") && existsSync(join(root, dir, "index.html")));

describe("Unity WebGL builds load the page bridge", () => {
  it("finds the Unity builds", () => {
    expect(builds.length).toBeGreaterThanOrEqual(30);
  });
  it.each(builds)("%s/index.html has the bridge in <head> (run node scripts/unity/patch-unity-index.mjs)", (dir) => {
    const html = readFileSync(join(root, dir, "index.html"), "utf8");
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain('<script src="../unity-frame-bridge.js"></script>');
  });
});

// unity-touch-pad.js draws on-screen controls for keyboard-only builds. A renamed build
// folder would silently lose its pad.
describe("Unity touch pad layouts", () => {
  const pad = readFileSync(join(root, "unity-touch-pad.js"), "utf8");
  const names = [...pad.matchAll(/"([a-z0-9-]+-unity)":/g)].map((m) => m[1]);
  it("lists keyboard-only builds", () => {
    expect(names.length).toBeGreaterThanOrEqual(5);
  });
  it.each(names)("%s exists", (dir) => {
    expect(existsSync(join(root, dir, "index.html"))).toBe(true);
  });
  it("is loaded by the bridge", () => {
    expect(readFileSync(join(root, "unity-frame-bridge.js"), "utf8")).toContain("../unity-touch-pad.js");
  });
});

// Unity 6000.6's WebGL template wraps the canvas in #unity-fullscreen-container and pins it
// to 960x600 on desktop. Our builds stretch the canvas to the frame, so without this rule the
// game sat 110 px down inside the page frame with its bottom cut off (audit 2026-11-30).
describe("Unity 6000.6 builds fill the page frame", () => {
  const wrapped = builds.filter((dir) => readFileSync(join(root, dir, "index.html"), "utf8").includes('id="unity-fullscreen-container"'));
  it.each(wrapped)("%s/index.html stretches #unity-fullscreen-container", (dir) => {
    const html = readFileSync(join(root, dir, "index.html"), "utf8");
    expect(html).toContain("#unity-fullscreen-container{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;}");
  });
});
