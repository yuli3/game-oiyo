"""Pixel art for PaintFlood (paint-flood-unity): a 96 x 160 dotted backdrop (paint studio) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/PaintFlood/Resources/PF/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "PaintFlood", "Resources", "PF")
os.makedirs(OUT, exist_ok=True)
backdrop("paint_studio", os.path.join(OUT, "backdrop.png"))
print("art ok")
