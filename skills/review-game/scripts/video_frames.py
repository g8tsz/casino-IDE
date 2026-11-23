#!/usr/bin/env python3
"""Frame sheet + motion timing for an animation video (benchmark references, or a screen recording of our game).

Usage:
    python video_frames.py <video.mp4> <out_sheet.png> <seconds between frames>

Writes a contact sheet of frames labelled with their time, and prints the average motion per 0.5 s and the
biggest single-frame changes (cuts, flashes, impacts). Use the numbers to compare pacing with the
animation references in _quality-benchmarks (climb-win-banner, rune-pulse). Needs opencv-python, numpy, Pillow.
"""
import sys, cv2, numpy as np
from PIL import Image, ImageDraw
path, out, step = sys.argv[1], sys.argv[2], float(sys.argv[3])
cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS); n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
prev, motion, frames = None, [], []
for i in range(n):
    ok, f = cap.read()
    if not ok: break
    g = cv2.cvtColor(cv2.resize(f, (192, 108)), cv2.COLOR_BGR2GRAY).astype("float32")
    motion.append(0 if prev is None else float(np.abs(g - prev).mean())); prev = g
    t = i / fps
    if abs(t / step - round(t / step)) < 0.5 / fps / step:
        frames.append((t, cv2.cvtColor(f, cv2.COLOR_BGR2RGB)))
W = 300; H = int(W * 1080 / 1920); cols = 6; rows = (len(frames) + cols - 1) // cols
sheet = Image.new("RGB", (cols * W, rows * (H + 16)), (25, 25, 30)); d = ImageDraw.Draw(sheet)
for k, (t, f) in enumerate(frames):
    x, y = (k % cols) * W, (k // cols) * (H + 16)
    sheet.paste(Image.fromarray(f).resize((W, H)), (x, y)); d.text((x + 4, y + H + 2), f"{t:.1f}s", fill=(220, 220, 230))
sheet.save(out)
m = np.array(motion); sec = [round(float(m[int(s*fps):int((s+0.5)*fps)].mean()), 1) for s in np.arange(0, len(m)/fps, 0.5)]
print("motion per 0.5s:", sec)
peaks = sorted(range(len(m)), key=lambda i: -m[i])[:8]; print("biggest single-frame changes at:", sorted(round(p / fps, 2) for p in peaks))
