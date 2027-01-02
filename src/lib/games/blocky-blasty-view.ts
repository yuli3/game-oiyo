import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
  Rectangle,
} from "pixi.js";
import { BB, BB_SHAPES } from "./blocky-blasty-config";
import {
  bbCanPlace,
  type BBMove,
  type BBState,
  type BBPlaced,
} from "./blocky-blasty";
import { createShake, createHitstop, createPool } from "./juice";

export type BBView = {
  update: () => void;
  destroy: () => void;
  press: (key: string) => void;
};
type Snapshot = {
  state: BBState;
  active: boolean;
  onMove: (m: BBMove) => BBPlaced | null;
  onAim?: (slot: number, x: number, y: number) => void;
};
const W = 512,
  H = 650,
  PAD = 16,
  CELL = 60,
  TOP = 12,
  TRAY = 558;
export async function mountBB(
  host: HTMLDivElement,
  get: () => Snapshot,
): Promise<BBView> {
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  // Pixi autoDensity writes fixed CSS pixels. The responsive host owns display size;
  // retain the backing resolution but let CSS fit all eight columns on phones.
  app.canvas.style.removeProperty("width");
  app.canvas.style.removeProperty("height");
  let texture: Texture | undefined;
  try {
    texture = await Assets.load(BB.sprite);
  } catch {
    /* A shaded geometry fallback keeps missing art from blocking play. */
  }
  const frames: Texture[] = [];
  let boardArt: Texture | undefined;
  try {
    const atlas: Texture = await Assets.load(
      "/assets/sprites/blocky-blasty/clear-atlas-v2.webp",
    );
    for (let i = 0; i < 8; i++)
      frames.push(
        new Texture({
          source: atlas.source,
          frame: new Rectangle(
            (i % 4) * 256,
            Math.floor(i / 4) * 256,
            256,
            256,
          ),
        }),
      );
    boardArt = await Assets.load(
      "/assets/sprites/blocky-blasty/desk-board-v2.webp",
    );
  } catch {
    /* 2027-01-02: optional effects must not interrupt a playable board. */
  }
  // 2027-01-02 graphics diagnosis: independently switch visual features without changing game rules.
  const params = new URLSearchParams(location.search);
  const look = {
    textureMap: params.get("bb-texture") !== "off",
    contactShadow: params.get("bb-shadows") !== "off",
    particles: params.get("bb-particles") !== "off",
    adaptiveQuality: params.get("bb-adaptive") !== "off",
  };
  let lowQuality = false,
    slowFrames = 0;
  host.dataset.bbQuality = "high";
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => motionPreference.matches;
  const shake = createShake({ reducedMotion: reduced }),
    hitstop = createHitstop({ reducedMotion: reduced });
  const root = new Container(),
    base = new Graphics(),
    tiles = new Container(),
    preview = new Graphics(),
    tray = new Container(),
    dragLayer = new Container(),
    fx = new Graphics();
  app.stage.addChild(root);
  if (boardArt && look.textureMap) {
    // Use the ceramic material region as a texture map; the robot remains a separate title actor.
    const material = new Texture({
      source: boardArt.source,
      frame: new Rectangle(128, 224, 480, 480),
    });
    const art = new Sprite(material);
    art.width = 512;
    art.height = 512;
    art.alpha = 0.52;
    root.addChild(art);
  }
  const animations = new Container();
  root.addChild(base, tiles, preview, tray, dragLayer, fx, animations);
  const bursts: { sprite: Sprite; age: number }[] = [];
  const pop = new Text({
    text: "",
    style: {
      fontFamily: "sans-serif",
      fontSize: 27,
      fontWeight: "bold",
      fill: BB.ink,
    },
  });
  pop.anchor.set(0.5);
  root.addChild(pop);
  pop.visible = false;
  // The empty wells are static: the light comes from the upper left throughout.
  for (let i = 0; i < 64; i++) {
    const x = PAD + (i % 8) * CELL,
      y = TOP + Math.floor(i / 8) * CELL;
    base.roundRect(x + 2, y + 2, CELL - 4, CELL - 4, 9).fill(BB.empty);
    base
      .roundRect(x + 3, y + 3, CELL - 6, CELL - 6, 8)
      .stroke({ color: BB.shadow, alpha: 0.08, width: 2 });
  }
  base.moveTo(16, 516).lineTo(496, 516).stroke({ color: BB.empty, width: 2 });
  const particlePool = createPool(
    160,
    () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: 0 }),
    (p) => {
      p.life = 0;
    },
  );
  const liveParticles = new Set<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    color: number;
  }>();
  let selected = -1,
    cursor = { x: 0, y: 0 },
    pointer = -1,
    down = { x: 0, y: 0 },
    dragging = false,
    lastPointer = { x: 0, y: 0 },
    popLife = 0,
    returnLife = 0;
  let destroyed = false,
    downOnBoard = false,
    pointerType = "mouse";
  function pieceGraphic(
    piece: { shape: number; color: number },
    cell: number,
    alpha = 1,
  ): Container {
    const c = new Container();
    for (const [dx, dy] of BB_SHAPES[piece.shape]) {
      if (look.contactShadow) {
        // Layered 2D contact/soft-shadow approximation, not runtime 3D ambient occlusion or PBR.
        c.addChild(
          new Graphics()
            .roundRect(dx * cell + 3, dy * cell + 5, cell - 4, cell - 5, 7)
            .fill({ color: BB.shadow, alpha: 0.06 * alpha })
            .roundRect(dx * cell + 4, dy * cell + 5, cell - 7, cell - 7, 6)
            .fill({ color: BB.shadow, alpha: 0.1 * alpha }),
        );
      }
      if (texture && look.textureMap) {
        const s = new Sprite(texture);
        s.tint = BB.palette[piece.color - 1];
        s.width = cell * 1.07;
        s.height = cell * 1.07;
        s.x = dx * cell - cell * 0.035;
        s.y = dy * cell - cell * 0.035;
        s.alpha = alpha;
        c.addChild(s);
      } else {
        const g = new Graphics()
          .roundRect(dx * cell + 2, dy * cell + 2, cell - 4, cell - 4, 7)
          .fill({ color: BB.palette[piece.color - 1], alpha })
          .moveTo(dx * cell + 7, dy * cell + 7)
          .lineTo((dx + 1) * cell - 9, dy * cell + 7)
          .stroke({ color: 0xffffff, alpha: 0.35, width: 3 });
        c.addChild(g);
      }
    }
    return c;
  }
  function clear(c: Container) {
    for (const child of c.removeChildren()) child.destroy({ children: true });
  }
  function render() {
    if (destroyed) return;
    const { state, active } = get();
    get().onAim?.(selected, cursor.x, cursor.y);
    clear(tiles);
    clear(tray);
    clear(dragLayer);
    preview.clear();
    for (let i = 0; i < 64; i++)
      if (state.board[i]) {
        const c = pieceGraphic({ shape: 0, color: state.board[i] }, CELL);
        c.position.set(PAD + (i % 8) * CELL, TOP + Math.floor(i / 8) * CELL);
        tiles.addChild(c);
      }
    state.hand.forEach((p, slot) => {
      if (!p) return;
      const shape = BB_SHAPES[p.shape],
        width = Math.max(...shape.map((p) => p[0])) + 1,
        height = Math.max(...shape.map((p) => p[1])) + 1;
      const small = 28,
        c = pieceGraphic(p, small, slot === selected && dragging ? 0.2 : 1);
      c.position.set(
        ((slot + 0.5) * W) / 3 - (width * small) / 2,
        TRAY - (height * small) / 2,
      );
      tray.addChild(c);
      if (slot === selected && !dragging) {
        const g = new Graphics()
          .roundRect((slot * W) / 3 + 7, 525, W / 3 - 14, 92, 10)
          .stroke({ color: BB.accent, width: 2 });
        tray.addChild(g);
      }
    });
    const piece = state.hand[selected];
    if (!piece || !active) return;
    const valid = bbCanPlace(state.board, piece, cursor.x, cursor.y);
    const color = valid ? BB.accent : BB.invalid;
    for (const [dx, dy] of BB_SHAPES[piece.shape]) {
      const x = cursor.x + dx,
        y = cursor.y + dy;
      if (x >= 0 && x < 8 && y >= 0 && y < 8)
        preview
          .roundRect(
            PAD + x * CELL + 3,
            TOP + y * CELL + 3,
            CELL - 6,
            CELL - 6,
            8,
          )
          .fill({ color, alpha: 0.24 })
          .stroke({ color, alpha: 0.85, width: 2 });
    }
    // Preview a clear before committing so shape and outcome are both legible.
    if (valid) {
      const board = [...state.board];
      for (const [dx, dy] of BB_SHAPES[piece.shape])
        board[(cursor.y + dy) * 8 + cursor.x + dx] = piece.color;
      for (let i = 0; i < 8; i++) {
        if (
          Array.from({ length: 8 }, (_, j) => board[i * 8 + j]).every(Boolean)
        )
          preview
            .roundRect(PAD, TOP + i * CELL, 480, CELL, 8)
            .stroke({ color: BB.light, width: 4 });
        if (
          Array.from({ length: 8 }, (_, j) => board[j * 8 + i]).every(Boolean)
        )
          preview
            .roundRect(PAD + i * CELL, TOP, CELL, 480, 8)
            .stroke({ color: BB.light, width: 4 });
      }
    }
    if (dragging) {
      const c = pieceGraphic(piece, CELL, 0.85);
      c.position.set(lastPointer.x, lastPointer.y);
      c.scale.set(1.025);
      dragLayer.addChild(c);
    }
  }
  function coords(e: PointerEvent) {
    const r = app.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
    };
  }
  function moveTo(p: { x: number; y: number }) {
    const piece = get().state.hand[selected];
    if (!piece) return;
    const shape = BB_SHAPES[piece.shape],
      w = Math.max(...shape.map((p) => p[0])) + 1,
      h = Math.max(...shape.map((p) => p[1])) + 1;
    const x = p.x - (w * CELL) / 2,
      y = p.y - (pointerType === "touch" ? h * CELL + 35 : (h * CELL) / 2);
    lastPointer = { x, y };
    cursor = {
      x: Math.round((x - PAD) / CELL),
      y: Math.round((y - TOP) / CELL),
    };
  }
  function downEvent(e: PointerEvent) {
    if (!get().active || get().state.over || pointer !== -1) return;
    const p = coords(e);
    pointer = e.pointerId;
    pointerType = e.pointerType;
    down = p;
    dragging = false;
    downOnBoard = p.y < 510;
    if (p.y >= 516) {
      selected = Math.min(2, Math.max(0, Math.floor(p.x / (W / 3))));
    } else if (selected >= 0)
      cursor = {
        x: Math.floor((p.x - PAD) / CELL),
        y: Math.floor((p.y - TOP) / CELL),
      };
    app.canvas.setPointerCapture(pointer);
    host.focus({ preventScroll: true });
    render();
  }
  function moveEvent(e: PointerEvent) {
    if (e.pointerId !== pointer || !get().active) return;
    const p = coords(e);
    if (Math.hypot(p.x - down.x, p.y - down.y) > 6) dragging = true;
    if (dragging) moveTo(p);
    render();
  }
  function commit() {
    if (selected < 0) return;
    const before = get().state;
    const result = get().onMove({ slot: selected, ...cursor });
    if (result) {
      selected = -1;
      if (result.lines) {
        if (!reduced() && look.particles && frames.length)
          for (const i of result.cleared.slice(0, lowQuality ? 8 : 32)) {
            const sprite = new Sprite(frames[0]);
            sprite.anchor.set(0.5);
            sprite.width = 90;
            sprite.height = 90;
            sprite.position.set(
              PAD + ((i % 8) + 0.5) * CELL,
              TOP + (Math.floor(i / 8) + 0.5) * CELL,
            );
            animations.addChild(sprite);
            bursts.push({ sprite, age: 0 });
          }
        shake.kick(result.lines > 1 ? 4 : 2, 160);
        hitstop.trigger(45);
        if (!reduced() && look.particles)
          for (const i of result.cleared.slice(0, lowQuality ? 16 : 48))
            for (let n = 0; n < 3; n++) {
              const p = particlePool.acquire();
              if (!p) break;
              liveParticles.add(p);
              Object.assign(p, {
                x: PAD + ((i % 8) + 0.5) * CELL,
                y: TOP + (Math.floor(i / 8) + 0.5) * CELL,
                vx: (Math.random() - 0.5) * 0.24,
                vy: -0.07 - Math.random() * 0.18,
                life: 520,
                color:
                  BB.palette[Math.max(0, before.board[i] - 1)] ?? BB.accent,
              });
            }
        pop.text = `+${result.gained}${result.state.combo > 1 ? ` · ×${Math.min(result.state.combo, 8)}` : ""}`;
        pop.position.set(256, 245);
        pop.visible = true;
        popLife = 900;
      }
    } else {
      shake.kick(4, 150);
      returnLife = reduced() ? 0 : 160;
    }
    render();
  }
  function upEvent(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (get().active && (dragging || downOnBoard)) commit();
    pointer = -1;
    dragging = false;
    render();
  }
  function cancelEvent() {
    pointer = -1;
    dragging = false;
    selected = -1;
    render();
  }
  function keys(e: KeyboardEvent) {
    if (!get().active || get().state.over) return;
    if (["1", "2", "3"].includes(e.key)) {
      selected = Number(e.key) - 1;
      e.preventDefault();
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      if (selected < 0) selected = 0;
      cursor.x = Math.min(
        7,
        Math.max(
          0,
          cursor.x +
            (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0),
        ),
      );
      cursor.y = Math.min(
        7,
        Math.max(
          0,
          cursor.y + (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0),
        ),
      );
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") cancelEvent();
    render();
  }
  app.canvas.addEventListener("pointerdown", downEvent);
  app.canvas.addEventListener("pointermove", moveEvent);
  app.canvas.addEventListener("pointerup", upEvent);
  app.canvas.addEventListener("pointercancel", cancelEvent);
  host.addEventListener("keydown", keys);
  app.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  const contextLost = (e: Event) => {
    e.preventDefault();
    cancelEvent();
  };
  app.canvas.addEventListener("webglcontextlost", contextLost);
  let painted = false;
  app.ticker.maxFPS = 60;
  app.ticker.add((t) => {
    const dt = Math.min(50, t.deltaMS);
    if (!get().active) {
      if (!painted) {
        cancelEvent();
        painted = true;
      }
      return;
    }
    painted = false;
    if (look.adaptiveQuality && !lowQuality) {
      slowFrames =
        t.deltaMS > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 3);
      if (slowFrames >= 90) {
        lowQuality = true;
        host.dataset.bbQuality = "low";
      }
    }
    const offset = shake.sample(dt);
    root.position.set(offset.x, offset.y);
    const visualDt = hitstop.consume(dt);
    fx.clear();
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += visualDt;
      if (b.age >= 480 || reduced()) {
        b.sprite.destroy();
        bursts.splice(i, 1);
      } else b.sprite.texture = frames[Math.min(7, Math.floor(b.age / 60))];
    }
    liveParticles.forEach((p) => {
      p.life -= visualDt;
      if (p.life <= 0) {
        particlePool.release(p);
        liveParticles.delete(p);
        return;
      }
      p.x += p.vx * visualDt;
      p.y += p.vy * visualDt;
      p.vy += visualDt * 0.00055;
      if (!reduced())
        fx.roundRect(p.x, p.y, 6, 6, 1).fill({
          color: p.color,
          alpha: p.life / 520,
        });
    });
    if (popLife > 0) {
      popLife -= dt;
      pop.alpha = Math.min(1, popLife / 200);
      if (!reduced()) pop.y -= dt * 0.012;
      pop.visible = popLife > 0;
    }
    if (returnLife > 0) {
      returnLife -= dt;
      tray.scale.set(1 + Math.sin((returnLife / 160) * Math.PI) * 0.025);
      if (returnLife <= 0) tray.scale.set(1);
    }
  });
  let lastSeed = get().state.seed;
  let lastMoves = get().state.moves.length;
  let lastMode = get().state.mode;
  host.appendChild(app.canvas);
  render();
  if (!get().active) {
    app.stop();
    app.render();
  }
  return {
    press(key) {
      keys(new KeyboardEvent("keydown", { key }));
    },
    update() {
      const next = get().state;
      if (
        next.seed !== lastSeed ||
        next.mode !== lastMode ||
        next.moves.length < lastMoves
      ) {
        // A new run cannot inherit the previous clear's frozen particles or popup.
        liveParticles.forEach((p) => particlePool.release(p));
        liveParticles.clear();
        for (const b of bursts) b.sprite.destroy();
        bursts.length = 0;
        fx.clear();
        popLife = 0;
        pop.visible = false;
        returnLife = 0;
        tray.scale.set(1);
        selected = -1;
        pointer = -1;
        dragging = false;
        shake.sample(1000);
        hitstop.consume(1000);
        root.position.set(0, 0);
      }
      lastSeed = next.seed;
      lastMoves = next.moves.length;
      lastMode = next.mode;
      if (!get().active) {
        cancelEvent();
        app.stop();
        app.render();
      } else {
        render();
        app.start();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      host.removeEventListener("keydown", keys);
      app.destroy(true, {
        children: true,
        texture: false,
        textureSource: false,
      });
    },
  };
}
