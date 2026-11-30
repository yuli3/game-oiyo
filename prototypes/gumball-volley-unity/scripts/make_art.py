"""Pixel art for GumballVolley (gumball-volley-unity): a 96 x 160 dotted backdrop (candy shop) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/GumballVolley/Resources/GV/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "GumballVolley", "Resources", "GV")
os.makedirs(OUT, exist_ok=True)
backdrop("candy_shop", os.path.join(OUT, "backdrop.png"))
print("art ok")
