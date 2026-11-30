"""Pixel art for PocketShot (pocket-shot-unity): a 96 x 160 dotted backdrop (pool hall) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/PocketShot/Resources/PS/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "PocketShot", "Resources", "PS")
os.makedirs(OUT, exist_ok=True)
backdrop("pool_hall", os.path.join(OUT, "backdrop.png"))
print("art ok")
