#!/usr/bin/env python3
"""sheet.py OUT.jpg COLUMNS WIDTH PICTURE…: puts pictures side by side with their names below."""
import sys, os
from PIL import Image, ImageDraw
out, cols, width = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = [f for f in sys.argv[4:] if os.path.exists(f)]
cells = []
for f in files:
    try: im = Image.open(f).convert('RGB')
    except Exception as e: print('no picture', f, e); continue
    im = im.resize((width, max(1, round(im.height * width / im.width))), Image.LANCZOS); cells.append((f, im))
rows = [cells[i:i + cols] for i in range(0, len(cells), cols)]
h = sum(max(c[1].height for c in r) + 16 for r in rows)
sheet = Image.new('RGB', (cols * width, h), (16, 16, 16)); d = ImageDraw.Draw(sheet); y = 0
for r in rows:
    m = max(c[1].height for c in r)
    for i, (f, im) in enumerate(r):
        sheet.paste(im, (i * width, y)); d.text((i * width + 4, y + im.height + 2), '/'.join(f.split('/')[-2:]), fill=(230, 230, 230))
    y += m + 16
sheet.save(out, quality=86); print(out, sheet.size)
