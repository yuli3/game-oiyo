"""Pixel art for SunMoon (sun-moon-unity): a 96 x 160 dotted backdrop (sun moon sky) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/SunMoon/Resources/SM/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "SunMoon", "Resources", "SM")
os.makedirs(OUT, exist_ok=True)
backdrop("sun_moon_sky", os.path.join(OUT, "backdrop.png"))
print("art ok")
