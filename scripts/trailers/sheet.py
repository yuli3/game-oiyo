"""Contact sheet of made trailers: one row per game, frames spread over the gameplay of the 9:16 cut, plus sizes.

usage: python3 scripts/trailers/sheet.py [--out ~/coding/_trailers] [--png sheet.png] [--frames 6] [slug ...]
"""
import argparse, base64, html, json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright


def frames(mp4, n):
    """n frames spread over the gameplay part (skips the title and end cards), as small JPEG data URLs."""
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp4)],
                               capture_output=True, text=True).stdout)
    out = []
    for k in range(n):
        t = 1.2 + (dur - 2.9) * k / max(1, n - 1)
        jpg = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", str(mp4), "-frames:v", "1", "-vf", "scale=135:240",
                              "-f", "image2", "-c:v", "mjpeg", "-q:v", "5", "-"], capture_output=True).stdout
        out.append("data:image/jpeg;base64," + base64.b64encode(jpg).decode())
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path.home() / "coding/_trailers"))
    ap.add_argument("--png", default=None)
    ap.add_argument("--frames", type=int, default=6)
    ap.add_argument("slugs", nargs="*")
    a = ap.parse_args()
    root = Path(a.out).expanduser()
    slugs = a.slugs or sorted(p.name for p in root.iterdir() if (p / "meta.json").exists())
    rows, total = [], 0
    for slug in slugs:
        meta = json.loads((root / slug / "meta.json").read_text())
        size = {k: v["bytes"] for k, v in meta["files"].items()}
        total += sum(size.values())
        imgs = "".join(f'<img src="{u}">' for u in frames(root / slug / f"{slug}-9x16.mp4", a.frames))
        label = "<br>".join(f"{k.split(slug + '-')[1]} {v / 1e6:.2f} MB" for k, v in size.items())
        stages = " → ".join(str(s["stage"]) for s in meta["stages"])
        rows.append(f'<div class="row"><div class="cap"><b>{html.escape(meta["name"])}</b><br>{slug}<br>'
                    f'{meta["seconds"]} s · stages {stages}<br>{label}</div>{imgs}</div>')
    page = f"""<!doctype html><meta charset="utf-8"><style>
body{{margin:0;padding:12px;background:#111;color:#ddd;font:12px system-ui,"Apple SD Gothic Neo",sans-serif}}
.row{{display:flex;gap:4px;margin-bottom:6px;align-items:center}} img{{width:135px;height:240px;display:block}}
.cap{{width:180px;line-height:1.5}} h1{{font-size:15px;margin:0 0 10px}}</style>
<h1>{len(slugs)} trailers · {total / 1e6:.1f} MB in all (9:16 + 16:9 + poster)</h1>{''.join(rows)}"""
    png = Path(a.png).expanduser() if a.png else root / "contact-sheet.png"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 24 + 180 + a.frames * 139, "height": 400})
        pg.set_content(page)
        pg.screenshot(path=str(png), full_page=True)
        b.close()
    print(png, f"{total / 1e6:.1f} MB for {len(slugs)} games")


if __name__ == "__main__":
    main()
