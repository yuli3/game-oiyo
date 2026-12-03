"""Turn a trailer into a YouTube Shorts / Instagram Reels clip (쇼츠팀, 2026-12-03).

Takes `<out>/<slug>/<slug>-9x16.mp4` made by trailer.py and writes `<out>/<slug>/<slug>-short.mp4`:
  - drops the 1 s title card, so the first frame is already gameplay;
  - shows the gameplay at 80% over a blurred copy of itself, with a question banner in the top 300 px
    from the very first frame (the hook), and no text in the bottom 330 px that the app's caption covers;
  - keeps the end card (game.oiyo.net);
  - adds an original synthesized music bed (no licensed audio), -15 LUFS.

usage:
  python3 scripts/trailers/short.py [--out ~/coding/_trailers] slug ...
Questions live in shorts.json (one per game, Korean). Needs python playwright (chromium), numpy, ffmpeg.
"""
import argparse, base64, json, subprocess, tempfile, wave, html
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
TITLE_S, END_S = 1.0, 1.5
SKIP_S = 0.7  # the first moments of a stage still show the "tap to start" hint
W, H, TOP, SCALE = 1080, 1920, 300, 0.8
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/jua/Jua-Regular.ttf"
SR = 44100


def run(cmd):
    subprocess.run(cmd, check=True)


def duration(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)]).strip())


def font_b64():
    p = Path(tempfile.gettempdir()) / "Jua-Regular.ttf"
    if not p.exists():
        run(["curl", "-sSfL", "-o", str(p), FONT_URL])
    return base64.b64encode(p.read_bytes()).decode()


def banner(page, question, name, color, path):
    page.set_content(f"""<!doctype html><meta charset="utf-8"><style>
@font-face{{font-family:Jua;src:url(data:font/ttf;base64,{font_b64()})}}
html,body{{margin:0;width:{W}px;height:{H}px;background:transparent;font-family:Jua,sans-serif}}
.b{{position:absolute;left:40px;right:40px;top:48px;height:{TOP - 80}px;border-radius:40px;background:{color};
  border:6px solid #2b2b2b;box-shadow:0 12px 0 #2b2b2b;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}}
.q{{font-size:70px;line-height:1.15;color:#1f1f1f;word-break:keep-all;padding:0 30px}}
.n{{font-size:38px;color:#1f1f1f;opacity:.7;margin-top:8px}}
</style><div class="b"><div class="q">{html.escape(question)}</div><div class="n">{html.escape(name)} · game.oiyo.net</div></div>""")
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(path), omit_background=True)


def pluck(f, dur, amp, rng):
    n = int(SR * dur)
    period = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, period)
    out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % period]
        buf[i % period] = 0.996 * 0.5 * (buf[i % period] + buf[(i + 1) % period])
    return out * amp


def music(total, path, seed):
    """A bouncy original loop: plucked I-V-vi-IV arpeggio, soft bass, light hat. Seeded per game."""
    rng = np.random.default_rng(seed)
    beat = 60 / 118
    track = np.zeros(int(SR * (total + 1)))
    hz = lambda n: 440 * 2 ** ((n - 69) / 12)
    root = 60 + seed % 5
    chords = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]]
    t = 0.0
    bar = 0
    while t < total:
        ch = chords[bar % 4]
        for step in range(8):
            n = root + ch[[0, 1, 2, 1, 2, 1, 0, 2][step]] + (12 if step % 4 == 2 else 0)
            s = pluck(hz(n), beat, 0.2, rng)
            i = int((t + step * beat / 2) * SR)
            track[i:i + len(s)] += s[: max(0, len(track) - i)]
            hat = rng.uniform(-1, 1, int(SR * 0.03)) * np.exp(-np.arange(int(SR * 0.03)) / (SR * 0.006)) * 0.05
            track[i:i + len(hat)] += hat[: max(0, len(track) - i)]
        bl = np.arange(int(SR * beat * 4)) / SR
        bass = np.sin(2 * np.pi * hz(root - 24 + ch[0]) * bl) * np.exp(-bl * 0.9) * 0.18
        i = int(t * SR)
        track[i:i + len(bass)] += bass[: max(0, len(track) - i)]
        t += beat * 4
        bar += 1
    track = track[: int(SR * total)]
    fade = int(SR * 1.2)
    track[-fade:] *= np.linspace(1, 0, fade)
    track = np.tanh(track * 1.3)
    track = track / np.max(np.abs(track)) * 0.7
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((track * 32767).astype(np.int16).tobytes())


def make(page, out_root, slug, spec):
    d = out_root / slug
    src = d / f"{slug}-9x16.mp4"
    meta = json.loads((d / "meta.json").read_text())
    total = duration(src) - TITLE_S - SKIP_S
    work = Path(tempfile.mkdtemp(prefix=f"short-{slug}-"))
    png, wav = work / "banner.png", work / "music.wav"
    banner(page, spec["q"], meta["name"], spec.get("color", "#ffe27a"), png)
    music(total, wav, sum(map(ord, slug)))
    fw, fh = int(W * SCALE), int(H * SCALE)
    play_end = total - END_S
    fc = (f"[0:v]split[a][b];[a]scale={W}:{H},boxblur=28:2,eq=brightness=-0.22[bg];[b]scale={fw}:{fh}:flags=lanczos[fg];"
          f"[bg][fg]overlay=({W}-{fw})/2:{TOP}[g];[g][1:v]overlay=0:0:enable='lt(t,{play_end:.2f})'[m];"
          f"[0:v]scale={W}:{H}[full];[m][full]overlay=0:0:enable='gte(t,{play_end:.2f})',fps=30,format=yuv420p[v]")
    out = d / f"{slug}-short.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-ss", str(TITLE_S + SKIP_S), "-i", str(src), "-loop", "1", "-i", str(png), "-i", str(wav),
         "-filter_complex", fc, "-map", "[v]", "-map", "2:a", "-t", f"{total:.2f}",
         "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-maxrate", "2.4M", "-bufsize", "4.8M",
         "-af", "loudnorm=I=-15:TP=-1.5:LRA=7", "-ar", "44100", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out)])
    meta["short"] = {"file": out.name, "seconds": round(total, 2), "question": spec["q"], "bytes": out.stat().st_size,
                     "title": f"{spec['q']} | {meta['name']} #shorts",
                     "description": f"{meta['name']}: {meta.get('hook', '')}\n무료로 바로 플레이: https://game.oiyo.net/ko/{slug}/\n\n배경음: 직접 합성한 원곡\n#게임 #모바일게임 #퍼즐게임 #오이요게임"}
    (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2))
    for f in work.iterdir(): f.unlink()
    work.rmdir()
    return meta["short"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path.home() / "coding/_trailers"))
    ap.add_argument("slugs", nargs="+")
    a = ap.parse_args()
    specs = json.loads((HERE / "shorts.json").read_text())["games"]
    out_root = Path(a.out).expanduser()
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": W, "height": H})
        for slug in a.slugs:
            if slug not in specs: raise SystemExit(f"{slug}: no question in shorts.json")
            s = make(page, out_root, slug, specs[slug])
            print(slug, s["seconds"], "s", round(s["bytes"] / 1e6, 2), "MB", s["question"])
        b.close()


if __name__ == "__main__":
    main()
