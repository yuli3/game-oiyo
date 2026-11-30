"""Pixel art for PinRoll (pin-roll-unity): a 96 x 160 dotted backdrop (bowling) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/PinRoll/Resources/PR/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "PinRoll", "Resources", "PR")
os.makedirs(OUT, exist_ok=True)
backdrop("bowling", os.path.join(OUT, "backdrop.png"))
print("art ok")
