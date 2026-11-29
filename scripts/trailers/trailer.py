"""Make short gameplay trailers from a local preview build.

For each game: the game's play-check bot plays an early stage and a later stage of its Unity build (?oiyotest=1)
while Playwright records the page; ffmpeg then cuts a 12-15 s trailer with a 1 s title card (the game's name and
its one-line hook in the chosen locale) and an end card (game.oiyo.net). No audio.

Outputs, per game, in <out>/<slug>/:
  <slug>-9x16.mp4   1080x1920 H.264
  <slug>-16x9.mp4   1280x720 H.264
  <slug>-poster.jpg 1080x1920 frame from the later stage
  meta.json         timings, sizes, which stages were used

usage:
  python3 scripts/trailers/trailer.py [--base http://localhost:4417] [--lang ko] [--out ~/coding/_trailers] [slug ...]
With no slugs, makes every game in games.json. Needs: python playwright (chromium), ffmpeg, and `npm run build`
served by `npx astro preview --port 4417` (or any static server for dist/).
"""
import argparse, json, re, subprocess, sys, tempfile, time, html
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
INDEX = REPO / "src/pages/[...lang]/index.astro"
LOCALES = ["ko", "en", "ja", "zh", "fr", "es"]
END_TEXT = {"ko": "무료로 바로 플레이", "en": "Play free now", "ja": "無料ですぐ遊べる", "zh": "免费即玩", "fr": "Jouez gratuitement", "es": "Juega gratis ya"}
# gameplay is recorded at 720x1280 (9:16); Playwright records CSS pixels, so the viewport sets the resolution
VW, VH, DPR = 720, 1280, 1
FPS = 30
TITLE_S, END_S, TOTAL_S, MIN_S = 1.0, 1.5, 14.0, 12.0
EARLY_MAX = 5.0
LATER_CAP = 45.0  # seconds of a later stage to record; the trailer keeps its last few seconds, up to the win
EXTRA_STAGES = (10, 25, 14, 28)  # filled in, in this order, when the two main stages are too short
DEFAULT_PACE = 450  # least ms between bot moves: the proof bots move as fast as the game allows, which reads as a blur
MAX_BYTES = 3_000_000


def game_text(slug, lang):
    """The game's catalog name and its new-release hook; a game not in this checkout's catalog falls back to its built page."""
    src = INDEX.read_text()
    name, hook = slug, None
    m = re.search(r'\{ slug: "%s",[^\n]*?name: \{([^}]*)\}' % re.escape(slug), src)
    if m:
        n = re.search(r'%s: "([^"]*)"' % lang, m.group(1))
        if n: name = n.group(1)
    m = re.search(r'slug: "%s",\n\s*tag:[^\n]*\n\s*desc: \{(.*?)\n\s*\},' % re.escape(slug), src, re.S)
    if m:
        n = re.search(r'%s: "([^"]*)"' % lang, m.group(1))
        if n: hook = n.group(1)
    page = REPO / "dist" / lang / slug / "index.html"
    if page.exists() and (name == slug or not hook):
        txt = page.read_text()
        h1 = re.search(r"<h1[^>]*>([^<]*)<", txt)
        if name == slug and h1: name = html.unescape(h1.group(1)).split(" — ")[0].strip()
        d = re.search(r'<meta name="description" content="([^"]*)"', txt)
        if not hook and d: hook = re.split(r"(?<=[.!?。！？])\s*", html.unescape(d.group(1)).strip())[0]
    return name, hook or ""


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-2000:])
        raise SystemExit(f"failed: {' '.join(cmd[:6])} ...")
    return r.stdout


def probe_duration(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).strip())


BOT_HOST = """
(() => {
  window.__plan = null; window.__last = null; window.__acts = [];
  function canvas() { return (window.Module && Module.canvas) || document.getElementById('unity-canvas') || document.querySelector('canvas'); }
  window.__ptr = function (type, fx, fy) {
    const c = canvas(); const r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent(type, { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, pointerId: window.__pid || 5, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0 }));
  };
  %s
  %s
  const orig = console.log.bind(console);
  console.log = function (...a) {
    const t = String(a[0]);
    const i = t.indexOf('OIYOTEST ');
    if (i >= 0) { try {
      const s = JSON.parse(t.slice(t.indexOf('{', i))); const p = window.__last; window.__last = s;
      window.__bot(s, p);
    } catch (e) { orig('BOTERR', e && e.message); } }
    return orig(...a);
  };
})();
"""


def record_stage(browser, base, slug, stage, bot, lang, workdir, cap):
    """Plays one stage with the bot while recording. Returns (video path, play start s, play end s or None, last state)."""
    js = (HERE / "bots" / f"{bot['bot']}.js").read_text()
    extra = f"window.__key = {json.dumps(bot['key'])};" if bot.get("key") else ""
    extra += f"window.__pace = {int(bot.get('pace', DEFAULT_PACE))};"
    ctx = browser.new_context(viewport={"width": VW, "height": VH}, device_scale_factor=DPR,
                              record_video_dir=str(workdir), record_video_size={"width": VW * DPR, "height": VH * DPR})
    pg = ctx.new_page()
    t_open = time.time()
    pg.add_init_script(BOT_HOST % (js, extra))
    pg.goto(f"{base}/prototypes/{slug}-unity/index.html?lang={lang}&oiyotest=1&oiyostage={stage}")
    t0 = time.time()
    while pg.evaluate("window.__last") is None and time.time() - t0 < 120: pg.wait_for_timeout(200)
    if pg.evaluate("window.__last") is None: raise SystemExit(f"{slug}: Unity build never reported state")
    pg.wait_for_timeout(600)
    pg.mouse.click(VW / 2, VH - 4); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
    pg.evaluate("window.__go = true")
    play = end = None
    t0 = time.time()
    while time.time() - t0 < cap + 30:
        s = pg.evaluate("window.__last") or {}
        now = time.time() - t_open
        if play is None and s.get("s") == "Playing": play = now
        if play is not None and s.get("s") not in ("Ready", "Playing"):
            end = now; break
        if play is not None and now - play > cap: break
        pg.wait_for_timeout(100)
    pg.wait_for_timeout(1500)
    final = pg.evaluate("window.__last")
    video = pg.video
    ctx.close()
    if play is None: raise SystemExit(f"{slug}: stage {stage} never started")
    return Path(video.path()), play, end, final


def card_html(kind, name, hook, lang, art_url, w, h):
    big = 0.075 if h > w else 0.085
    small = 0.034 if h > w else 0.040
    if kind == "title":
        body = f'<div class="name">{html.escape(name)}</div><div class="hook">{html.escape(hook)}</div>'
    else:
        body = f'<div class="name">{html.escape(name)}</div><div class="hook">{html.escape(END_TEXT[lang])}</div><div class="url">game.oiyo.net</div>'
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><style>
html,body{{margin:0;width:{w}px;height:{h}px;overflow:hidden;background:#20301c}}
.bg{{position:absolute;inset:-40px;background:url('{art_url}') center/cover;filter:blur(18px) brightness(.55) saturate(1.2)}}
.art{{position:absolute;left:50%;top:{'30%' if h > w else '40%'};transform:translate(-50%,-50%);width:{'78%' if h > w else '38%'};aspect-ratio:16/9;background:url('{art_url}') center/cover;border-radius:{int(h*0.02)}px;box-shadow:0 20px 60px rgba(0,0,0,.45)}}
.txt{{position:absolute;left:6%;right:6%;top:{'52%' if h > w else '66%'};text-align:center;color:#fff;font-family:"Apple SD Gothic Neo","Hiragino Sans","PingFang SC",system-ui,sans-serif}}
.name{{font-size:{int(h*big)}px;font-weight:900;letter-spacing:-.02em;line-height:1.1;text-shadow:0 4px 18px rgba(0,0,0,.5)}}
.hook{{margin-top:{int(h*0.02)}px;font-size:{int(h*small)}px;font-weight:700;line-height:1.3;opacity:.95}}
.url{{margin-top:{int(h*0.03)}px;display:inline-block;padding:{int(h*0.01)}px {int(h*0.025)}px;border-radius:999px;background:#f4f7e8;color:#2c4a22;font-size:{int(h*small*1.1)}px;font-weight:900}}
</style></head><body><div class="bg"></div><div class="art"></div><div class="txt">{body}</div></body></html>"""


def render_cards(browser, base, slug, name, hook, lang, workdir):
    out = {}
    art = f"{base}/games/{slug}-keyart.webp"
    for fmt, (w, h) in {"9x16": (1080, 1920), "16x9": (1280, 720)}.items():
        pg = browser.new_page(viewport={"width": w, "height": h})
        for kind in ("title", "end"):
            pg.set_content(card_html(kind, name, hook, lang, art, w, h), wait_until="load")
            pg.wait_for_timeout(150)
            p = workdir / f"{kind}-{fmt}.png"
            pg.screenshot(path=str(p))
            out[(kind, fmt)] = p
        pg.close()
    return out


def encode(parts, cards, fmt, out_path, crf):
    """parts: [(video, start, dur)] gameplay pieces between the title and end cards."""
    W, H = (1080, 1920) if fmt == "9x16" else (1280, 720)
    inputs, chains, labels = [], [], []
    inputs += ["-loop", "1", "-t", str(TITLE_S), "-i", str(cards[("title", fmt)])]
    for v, ss, d in parts: inputs += ["-ss", f"{ss:.2f}", "-t", f"{d:.2f}", "-i", str(v)]
    inputs += ["-loop", "1", "-t", str(END_S), "-i", str(cards[("end", fmt)])]
    n = len(parts) + 2
    for i in range(n):
        if i in (0, n - 1):
            chains.append(f"[{i}:v]scale={W}:{H},fps={FPS},format=yuv420p,setsar=1[v{i}]")
        elif fmt == "9x16":
            chains.append(f"[{i}:v]scale={W}:{H}:flags=lanczos,fps={FPS},format=yuv420p,setsar=1[v{i}]")
        else:  # the portrait gameplay over a blurred, darkened copy of itself
            chains.append(f"[{i}:v]split[a{i}][b{i}];[a{i}]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=24:2,eq=brightness=-0.18[bg{i}];"
                          f"[b{i}]scale=-2:{H}:flags=lanczos[fg{i}];[bg{i}][fg{i}]overlay=(W-w)/2:0,fps={FPS},format=yuv420p,setsar=1[v{i}]")
        labels.append(f"[v{i}]")
    fc = ";".join(chains) + ";" + "".join(labels) + f"concat=n={n}:v=1:a=0[out]"
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", fc, "-map", "[out]", "-an",
         "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-maxrate", "1.6M", "-bufsize", "3.2M",
         "-profile:v", "high", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_path)])


def make(browser, base, slug, bot, lang, out_root, stages):
    out = out_root / slug
    out.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix=f"trailer-{slug}-"))
    name, hook = game_text(slug, lang)

    def rec(st, cap):
        v, play, end, final = record_stage(browser, base, slug, st, bot, lang, work, cap)
        length = probe_duration(v)
        stop = min(end + 1.2, length - 0.1) if end else length - 0.5
        return {"stage": st, "video": v, "start": max(0, play - 0.3), "stop": stop,
                "result": final and final.get("s"), "stars": final and final.get("stars")}

    # the early clip opens its stage; the later clip closes on its stage's end (the win). Short stages leave room,
    # which extra middle stages fill until the trailer reaches MIN_S.
    play_room = TOTAL_S - TITLE_S - END_S
    e = rec(stages[0], EARLY_MAX + 1)
    l = rec(stages[1], LATER_CAP)
    e_dur = min(EARLY_MAX, e["stop"] - e["start"])
    l_dur = min(play_room - e_dur, l["stop"] - l["start"])
    middle = []
    for st in EXTRA_STAGES:
        have = e_dur + l_dur + sum(d for _, d in middle)
        if have >= MIN_S - TITLE_S - END_S: break
        m = rec(st, LATER_CAP)
        middle.append((m, min(play_room - have, m["stop"] - m["start"])))
    clips = [e] + [m for m, _ in middle] + [l]
    parts = [(e["video"], e["start"], e_dur)] + [(m["video"], m["start"], d) for m, d in middle] + [(l["video"], l["stop"] - l_dur, l_dur)]
    cards = render_cards(browser, base, slug, name, hook, lang, work)
    gameplay = sum(d for _, _, d in parts)
    meta = {"slug": slug, "lang": lang, "name": name, "hook": hook,
            "stages": [{k: c[k] for k in ("stage", "result", "stars")} for c in clips],
            "seconds": round(TITLE_S + gameplay + END_S, 2), "files": {}}
    for fmt in ("9x16", "16x9"):
        p = out / f"{slug}-{fmt}.mp4"
        for crf in (22, 25, 28, 31, 34):
            encode(parts, cards, fmt, p, crf)
            if p.stat().st_size < MAX_BYTES: break
        meta["files"][p.name] = {"bytes": p.stat().st_size, "crf": crf}
    poster = out / f"{slug}-poster.jpg"
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{TITLE_S + gameplay - l_dur * 0.4:.2f}", "-i", str(out / f"{slug}-9x16.mp4"),
         "-frames:v", "1", "-q:v", "3", str(poster)])
    meta["files"][poster.name] = {"bytes": poster.stat().st_size}
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2))
    for f in work.iterdir(): f.unlink()
    work.rmdir()
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:4417")
    ap.add_argument("--lang", default="ko", choices=LOCALES)
    ap.add_argument("--out", default=str(Path.home() / "coding/_trailers"))
    ap.add_argument("slugs", nargs="*")
    a = ap.parse_args()
    cfg = json.loads((HERE / "games.json").read_text())
    slugs = a.slugs or list(cfg["games"])
    out_root = Path(a.out).expanduser()
    if REPO in out_root.resolve().parents or out_root.resolve() == REPO:
        raise SystemExit("write trailers outside the repo (mp4s are never committed)")
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        for slug in slugs:
            bot = cfg["games"].get(slug)
            if not bot: print(slug, "SKIP no bot in games.json"); continue
            stages = bot.get("stages", cfg["defaults"]["stages"])
            t = time.time()
            try:
                m = make(browser, a.base, slug, bot, a.lang, out_root, stages)
                sizes = " ".join(f"{k}={v['bytes'] / 1e6:.2f}MB" for k, v in m["files"].items())
                print(slug, f"{m['seconds']}s", [(s["stage"], s["result"]) for s in m["stages"]], sizes, f"({time.time() - t:.0f}s)", flush=True)
            except SystemExit as e:
                print(slug, "FAIL", e, flush=True)
        browser.close()


if __name__ == "__main__":
    main()
