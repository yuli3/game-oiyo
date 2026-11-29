"""Original art for Cog Clock (cog-clock-unity).

Procedural only, from the web game's sprites (src/lib/games/cog-clock-art.ts, copied to sprites.json): writes
key.png, hand.png, bolt.png, cw.png, ccw.png and ring.png into Assets/CogClock/Resources/CG/. Deterministic.
Run:  python3 make_art.py   (needs pillow + numpy)
"""
import json, os
from artkit import save
from pixelbead import bead_sprite

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "CogClock", "Resources", "CG")
os.makedirs(OUT, exist_ok=True)
art = json.load(open(os.path.join(HERE, "sprites.json")))
for name in art:
    save(bead_sprite(art[name]["rows"], art[name]["palette"], 16), os.path.join(OUT, f"{name}.png"))
print("art ok")
