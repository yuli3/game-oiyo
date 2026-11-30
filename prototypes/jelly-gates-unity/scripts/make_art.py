"""Pixel art for JellyGates (jelly-gates-unity): a 96 x 160 dotted backdrop (jelly lab) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/JellyGates/Resources/JG/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "JellyGates", "Resources", "JG")
os.makedirs(OUT, exist_ok=True)
backdrop("jelly_lab", os.path.join(OUT, "backdrop.png"))
print("art ok")
