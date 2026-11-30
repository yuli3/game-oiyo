"""Pixel art for CartonFlip (carton-flip-unity): a 96 x 160 dotted backdrop (kitchen) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/CartonFlip/Resources/CF/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "CartonFlip", "Resources", "CF")
os.makedirs(OUT, exist_ok=True)
backdrop("kitchen", os.path.join(OUT, "backdrop.png"))
print("art ok")
