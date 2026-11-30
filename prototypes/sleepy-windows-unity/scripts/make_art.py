"""Pixel art for SleepyWindows (sleepy-windows-unity): a 96 x 160 dotted backdrop (night town) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/SleepyWindows/Resources/SW/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "SleepyWindows", "Resources", "SW")
os.makedirs(OUT, exist_ok=True)
backdrop("night_town", os.path.join(OUT, "backdrop.png"))
print("art ok")
