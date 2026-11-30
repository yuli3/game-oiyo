"""Pixel art for PrismHop (prism-hop-unity): a 96 x 160 dotted backdrop (crystal cave) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/PrismHop/Resources/PH/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "PrismHop", "Resources", "PH")
os.makedirs(OUT, exist_ok=True)
backdrop("crystal_cave", os.path.join(OUT, "backdrop.png"))
print("art ok")
