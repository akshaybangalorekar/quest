#!/usr/bin/env python3
"""Cut a figure out of a page image into bank/figures/.

  python3 tools/crop_figure.py PAGE.jpg X Y W H OUT_NAME

X, Y, W, H are fractions (0–1) of the page width/height. OUT_NAME like 7_120.jpg.
Saves a greyscale JPEG at most 700 px wide. Look at the result before using it.
"""
import sys, os
from PIL import Image
page, x, y, w, h, name = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
im = Image.open(page).convert("L"); W, H = im.size
c = im.crop((int(x * W), int(y * H), int((x + w) * W), int((y + h) * H)))
if c.width > 700: c = c.resize((700, int(c.height * 700 / c.width)))
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "bank", "figures", name)
c.save(out, quality=72); print(out, c.size)
