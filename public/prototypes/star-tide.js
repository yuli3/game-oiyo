const strings = {
  ko: [
    "별무리 항해",
    "행성을 드래그하거나 방향키로 움직이세요.\n황금별 24개를 모으고 붉은 운석은 피하세요.",
    "항해 시작",
    "잠시 멈춤",
    "계속하기",
    "항해 성공",
    "보호막 소진",
    "다시 도전",
    "최고",
    "다른 게임",
    "불러오기 실패 · 새로고침",
  ],
  en: [
    "Star Tide",
    "Drag your planet or use the arrow keys.\nGather 24 gold stars. Dodge red meteors.",
    "Set sail",
    "Paused",
    "Resume",
    "Voyage complete",
    "Shields lost",
    "Play again",
    "Best",
    "More games",
    "Load failed · Reload",
  ],
  fr: [
    "Marée stellaire",
    "Glissez ou utilisez les flèches.\nAttrapez 24 étoiles et évitez les météores rouges.",
    "Jouer",
    "Pause",
    "Continuer",
    "Victoire",
    "Bouclier épuisé",
    "Rejouer",
    "Record",
    "Autres jeux",
    "Erreur · Actualiser",
  ],
  es: [
    "Marea estelar",
    "Arrastra o usa las flechas.\nRecoge 24 estrellas y evita los meteoros rojos.",
    "Jugar",
    "Pausa",
    "Continuar",
    "Victoria",
    "Sin escudo",
    "Reintentar",
    "Récord",
    "Más juegos",
    "Error · Recargar",
  ],
  ja: [
    "星の潮流",
    "ドラッグか矢印キーで惑星を動かそう。\n金の星を24個集め、赤い隕石をよけよう。",
    "出発",
    "一時停止",
    "続ける",
    "航海成功",
    "シールド切れ",
    "もう一度",
    "ベスト",
    "他のゲーム",
    "エラー · 再読込",
  ],
  zh: [
    "星潮",
    "拖动行星或使用方向键。\n收集24颗金星，避开红色陨石。",
    "启航",
    "暂停",
    "继续",
    "航行成功",
    "护盾耗尽",
    "再试一次",
    "最高分",
    "更多游戏",
    "加载失败 · 刷新",
  ],
};
const locale =
    new URLSearchParams(location.search).get("lang") ||
    navigator.language.slice(0, 2),
  lang = Object.hasOwn(strings, locale) ? locale : "en",
  s = strings[lang];
const $ = (q) => document.querySelector(q),
  canvas = $("#field"),
  c = canvas.getContext("2d"),
  sky = $("#sky"),
  bg = sky.getContext("2d"),
  go = $("#go"),
  pause = $("#pause"),
  sound = $("#sound");
document.documentElement.lang = lang;
document.title = s[0] + " · OIYO";
$("a").href = "/" + lang + "/";
$("a").textContent = s[9] + " ↗";
pause.ariaLabel = s[3];
const tau = Math.PI * 2,
  gold = "#ffce5b",
  red = "#ff535c",
  mint = "#72ffe6",
  reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (x, a, b) => Math.max(a, Math.min(x, b)),
  rand = (lo, hi) => lo + (hi - lo) * Math.random();
let w,
  h,
  scale,
  sim,
  body,
  particles,
  mode = "intro",
  count = 0,
  life = 3,
  score = 0,
  best = 0,
  combo = 0,
  cool = 0,
  immune = 0,
  time = 0,
  elapsed = 0,
  coast = 0,
  tx,
  ty,
  frame = 0,
  prev = 0,
  audio,
  enabled = false;
const keys = new Set(),
  dust = [],
  comets = Array.from({ length: 18 }, (_, i) => ({
    bad: i % 4 === 3,
    trail: [],
  }));
try {
  best = Number(localStorage.starTideBest) || 0;
} catch {}
function tone(f) {
  if (!enabled || !audio) return;
  const a = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  a.frequency.value = f;
  a.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.14);
  g.gain.setValueAtTime(0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  a.connect(g).connect(audio.destination);
  a.start();
  a.stop(t + 0.32);
}
sound.onclick = () => {
  audio ??= new AudioContext();
  audio.resume();
  enabled = !enabled;
  sound.textContent = enabled ? "♫" : "🔇";
  sound.setAttribute("aria-pressed", String(enabled));
  tone(600);
  sound.blur();
};
function circle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}
function halo(ctx, x, y, r, col) {
  let g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  circle(ctx, x, y, r, g);
}
function star(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    let l = i % 2 ? r * 0.34 : r;
    ctx.lineTo(
      x + l * Math.cos((i * tau) / 8),
      y + l * Math.sin((i * tau) / 8),
    );
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function resize() {
  const oldW = w,
    oldH = h;
  const dpr = Math.min(devicePixelRatio, 2);
  scale = Math.min(innerWidth, innerHeight) / 540;
  w = innerWidth / scale;
  h = innerHeight / scale;
  for (const el of [canvas, sky]) {
    el.width = innerWidth * dpr;
    el.height = innerHeight * dpr;
    el.getContext("2d").scale(scale * dpr, scale * dpr);
  }
  bg.fillStyle = "#060a24";
  bg.fillRect(0, 0, w, h);
  bg.globalCompositeOperation = "lighter";
  for (let i = 0; i < 190; i++) {
    const x = rand(0, w);
    halo(
      bg,
      x,
      h * (0.7 - (0.45 * x) / w + 0.1 * Math.sin(x / 164)) + rand(-120, 120),
      rand(40, 235),
      i % 2 ? "#09245a0d" : "#4419810f",
    );
  }
  for (let i = 0; i < (w * h) / 300; i++) {
    const x = rand(0, w),
      y = rand(0, h);
    circle(bg, x, y, rand(0.2, 1.25), "#9bbfee80");
    if (i % 49 === 0) {
      halo(bg, x, y, 14, "#56bfff77");
      star(bg, x, y, rand(2, 5), "#c7eaff");
    }
  }
  bg.globalCompositeOperation = "source-over";
  if (body && (mode === "play" || mode === "pause")) {
    tx = body[0] *= w / oldW;
    ty = body[1] *= h / oldH;
    comets.forEach((o, i) => {
      particles[i * 4] *= w / oldW;
      particles[i * 4 + 1] *= h / oldH;
      o.trail.length = 0;
    });
    panel("pause");
  }
}
function planet(x, y, r, t) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.37);
  halo(c, 0, 0, r * 1.8, "#29fff589");
  function rings(a, b) {
    for (const [k, l, col] of [
      [1.74, 0.04, "#65feeb8c"],
      [1.55, 0.12, "#73e6ea72"],
      [1.46, 0.016, "#e0fffc"],
      [1.88, 0.009, "#87fadc"],
    ]) {
      c.beginPath();
      c.ellipse(0, 0, r * k, r * k * 0.25, 0, a, b);
      c.strokeStyle = col;
      c.lineWidth = l * r;
      c.stroke();
    }
  }
  rings(Math.PI, tau);
  c.save();
  circle(c, 0, 0, r, "#13babd");
  c.clip();
  for (let j = -12; j <= 12; j++) {
    c.beginPath();
    for (let i = -1; i <= 1.05; i += 0.035)
      c.lineTo(
        i * r,
        r *
          (j * 0.09 +
            0.08 * (1 - i * i) +
            0.02 * Math.sin(i * 9 + t + j * 0.4)),
      );
    c.strokeStyle = ["#8effd994", "#288dc8aa", "#33d9ca99", "#91f2dd80"][
      (j + 12) & 3
    ];
    c.lineWidth = r * 0.065;
    c.stroke();
  }
  const g = c.createRadialGradient(-r * 0.35, -r * 0.52, r * 0.05, 0, 0, r);
  ["#fffff496", "#82fbe624", "#07358eb0", "#080e3df1", "#5adec9"].forEach(
    (v, i) => g.addColorStop([0, 0.4, 0.66, 0.96, 1][i], v),
  );
  circle(c, 0, 0, r, g);
  c.restore();
  rings(0, Math.PI);
  circle(
    c,
    1.74 * r * Math.cos(t),
    0.435 * r * Math.sin(t),
    r * 0.064,
    "#fffce4",
  );
  c.restore();
}
function spawn(i, initial = false) {
  const o = comets[i],
    v = (o.bad ? 110 : 125) + Math.floor(count / 8) * 31;
  o.trail.length = 0;
  particles.set(
    [
      initial ? rand(35, w - 20) : rand(w + 20, w + 180),
      rand(85, h - 35),
      -v * rand(0.84, 1.16),
      rand(-33, 33),
    ],
    4 * i,
  );
  if (
    initial &&
    Math.hypot(particles[4 * i] - tx, particles[4 * i + 1] - ty) < 120
  )
    particles[4 * i] = w + 50;
}
function panel(next) {
  mode = next;
  keys.clear();
  $("main").hidden = mode === "play";
  pause.hidden = mode !== "play";
  $("header").hidden = mode === "intro";
  if (mode === "play") return;
  $("h1").textContent = s[{ intro: 0, pause: 3, win: 5, loss: 6 }[mode]];
  $("p").textContent =
    mode === "intro" || mode === "pause"
      ? s[1]
      : "✦ " + count + " / 24   ·   " + score.toLocaleString() + " pts";
  $("#best").textContent = s[8] + "   " + best.toLocaleString();
  go.textContent = s[mode === "pause" ? 4 : mode === "intro" ? 2 : 7];
}
go.onclick = () => {
  if (mode === "pause") {
    panel("play");
    return;
  }
  score = count = combo = cool = immune = elapsed = 0;
  life = 3;
  coast = frame = 0;
  $("#life").textContent = "♥♥♥";
  $("#progress").textContent = "✦ 0/24";
  $("#score").textContent = "0";
  dust.length = 0;
  sim.set_counts(1, comets.length);
  body.set([(tx = w * 0.36), (ty = h * 0.53), 0, 0, 265000, 23, 1, 0]);
  comets.forEach((_, i) => spawn(i, true));
  particles.set([tx + 115, ty, -115, 0], 0);
  panel("play");
  tone(440);
};
pause.onclick = () => panel("pause");
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "play") panel("pause");
});
window.onblur = () => {
  if (mode === "play") panel("pause");
};
window.onkeydown = (e) => {
  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    keys.add(e.key);
  }
  if (e.repeat) return;
  if (e.key === "Escape" || e.key === "p") {
    if (mode === "play") panel("pause");
    else if (mode === "pause") go.click();
  }
  if (
    (e.key === "Enter" || e.key === " ") &&
    mode !== "play" &&
    !e.target.closest("button,a")
  ) {
    e.preventDefault();
    go.click();
  }
};
window.onkeyup = (e) => keys.delete(e.key);
function aim(e) {
  if (mode === "play") {
    tx = e.clientX / scale;
    ty = e.clientY / scale - (e.pointerType === "touch" ? 40 : 0);
  }
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  aim(e);
};
canvas.onpointermove = (e) => {
  if (e.buttons || e.pointerType === "mouse") aim(e);
};
function tick() {
  let dx = keys.has("ArrowRight") - keys.has("ArrowLeft"),
    dy = keys.has("ArrowDown") - keys.has("ArrowUp");
  tx = clamp(tx + dx * 6, 32, w - 32);
  ty = clamp(ty + dy * 6, 74, h - 32);
  // A stationary planet previously won four of 80 idle replays. Require
  // steering to launch and freeze the simulation after coasting (2026-12-22).
  if (Math.hypot(tx - body[0], ty - body[1]) > 2) coast = 240;
  if (!coast) return;
  coast--;
  elapsed += 1 / 60;
  cool--;
  immune--;
  let speed = Math.min(10, 480 / (Math.hypot(tx - body[0], ty - body[1]) || 1));
  body[2] = (tx - body[0]) * speed;
  body[3] = (ty - body[1]) * speed;
  // Four 240 Hz substeps form one swept particle interval in Gravity Atlas.
  sim.step(1 / 240, 4);
  for (let i = 0; i < comets.length; i++) {
    const j = i * 4,
      x = particles[j],
      y = particles[j + 1],
      o = comets[i];
    if (x > 1e8) {
      if (!o.bad || immune <= 0) {
        if (o.bad) {
          life--;
          immune = 90;
          combo = 0;
          tone(90);
        } else {
          count++;
          combo = cool > 0 ? Math.min(combo + 1, 5) : 1;
          cool = 130;
          score += 100 * combo;
          tone(420 + combo * 90);
        }
        for (let n = 0; n < (reduce ? 0 : 25); n++)
          dust.push({
            x: body[0],
            y: body[1],
            dx: rand(-5, 5),
            dy: rand(-5, 5),
            age: 25,
            col: o.bad ? red : gold,
          });
      }
      spawn(i);
      if (!life || count === 24) {
        if (life)
          score += life * 500 + Math.max(0, 3000 - Math.round(elapsed * 50));
        best = Math.max(best, score);
        try {
          localStorage.starTideBest = String(best);
        } catch {}
        panel(life ? "win" : "loss");
        break;
      }
    } else if (x < -50 || y < 30 || y > h + 40 || x > w + 210) spawn(i);
    else {
      o.trail.unshift([x, y]);
      if (o.trail.length > 25) o.trail.pop();
    }
  }
  for (let i = dust.length - 1; i >= 0; i--) {
    let d = dust[i];
    d.x += d.dx;
    d.y += d.dy;
    if (--d.age <= 0) dust.splice(i, 1);
  }
  $("#life").textContent = "♥".repeat(life) + "♡".repeat(3 - life);
  $("#progress").textContent = "✦ " + count + "/24";
  $("#score").textContent =
    score + " " + (cool > 0 && combo > 1 ? "×" + combo : "");
}
function comet(x, y, bad, trail, r) {
  const col = bad ? red : gold;
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 1; i < trail.length; i++) {
    c.strokeStyle = col;
    c.globalAlpha = 0.75 * (1 - i / trail.length);
    c.lineWidth = (1 - i / trail.length) * r * 0.65;
    c.beginPath();
    c.moveTo(...trail[i - 1]);
    c.lineTo(...trail[i]);
    c.stroke();
  }
  c.globalAlpha = 1;
  halo(c, x, y, r * 3.1, col + "b0");
  c.restore();
  if (bad) {
    c.save();
    c.translate(x, y);
    c.rotate(time * 1.7);
    star(c, 0, 0, r * 1.4, red);
    c.rotate(0.78);
    star(c, 0, 0, r * 1.4, red);
    circle(c, 0, 0, r * 0.8, "#6b1737");
    star(c, 0, 0, r * 0.55, "#ffaba2");
    c.restore();
  } else {
    star(c, x, y, r * 1.4, gold);
    circle(c, x, y, r * 0.39, "#fffde1");
  }
}
function draw(now) {
  const dt = Math.min(0.08, (now - prev) / 1000);
  prev = now;
  if (!reduce && mode !== "pause") time += dt;
  c.clearRect(0, 0, w, h);
  $("#cue").hidden = true;
  if (mode === "play") {
    frame += dt;
    while (frame >= 1 / 60 && mode === "play") {
      tick();
      frame -= 1 / 60;
    }
    c.save();
    if (!reduce && immune > 77) c.translate(Math.sin(immune * 5) * 3, 0);
    comets.forEach((o, i) =>
      comet(
        particles[i * 4],
        particles[i * 4 + 1],
        o.bad,
        o.trail,
        o.bad ? 11 : 9,
      ),
    );
    for (let d of dust) circle(c, d.x, d.y, d.age / 8, d.col);
    if (immune > 0) halo(c, body[0], body[1], 62, "#ff5360bd");
    planet(body[0], body[1], 23, time);
    if (!coast) {
      const cue = $("#cue");
      cue.textContent = s[1].split("\n")[0];
      cue.hidden = false;
    }
    c.restore();
  } else {
    const x = w > h ? w * 0.73 : w * 0.5,
      y = w > h ? h * 0.49 : h * 0.27;
    for (let j = 0; j < 4; j++) {
      c.beginPath();
      c.ellipse(x, y, 222 + j * 45, 94 + j * 22, -0.46, 0, tau);
      c.strokeStyle = "#9fd2ff35";
      c.lineWidth = 1;
      c.stroke();
    }
    for (let j = 0; j < 7; j++) {
      const path = Array.from({ length: 45 }, (_, i) => {
        const a = j * 0.89 + time * 0.23 - i * 0.012,
          rx = (222 + (j % 4) * 45) * Math.cos(a),
          ry = (94 + (j % 4) * 22) * Math.sin(a);
        return [x + 0.896 * rx + 0.444 * ry, y - 0.444 * rx + 0.896 * ry];
      });
      comet(...path[0], j === 3 || j === 6, path, 12);
    }
    planet(x, y, 116 + Math.sin(time) * 3, time);
  }
  requestAnimationFrame(draw);
}
resize();
window.onresize = resize;
panel("intro");
requestAnimationFrame(draw);
try {
  const { instance } = await WebAssembly.instantiate(
    await (
      await fetch("/games/gravity-atlas/sim.wasm?v=bd5b15e3")
    ).arrayBuffer(),
  );
  sim = instance.exports;
  body = new Float64Array(sim.memory.buffer, sim.bodies_ptr(), 8);
  particles = new Float32Array(
    sim.memory.buffer,
    sim.particles_ptr(),
    comets.length * 4,
  );
  go.disabled = false;
} catch {
  go.textContent = s[10];
  go.disabled = false;
  go.onclick = () => location.reload();
}
