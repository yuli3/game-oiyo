"""Pixel art for RollerClaim (roller-claim-unity): a 96 x 160 dotted backdrop (roller rink) drawn behind the scene.

The rest of the build is drawn from primitives and the shared OIYO materials. Writes Assets/RollerClaim/Resources/RL/backdrop.png.
Deterministic. Run:  python3 make_art.py   (needs pillow + numpy)
"""
import os
from pixelscene import backdrop

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "Assets", "RollerClaim", "Resources", "RL")
os.makedirs(OUT, exist_ok=True)
backdrop("roller_rink", os.path.join(OUT, "backdrop.png"))
print("art ok")
