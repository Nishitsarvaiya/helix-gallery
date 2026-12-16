#!/usr/bin/env python3
"""Turns HDR sky photos into the tiny maps the beads and cards reflect. Needs ffmpeg with libsvtav1.

  python3 scripts/optimise-skies.py <light theme.hdr> <dark theme.hdr>

The photos are CC0: syferfontein_0d_clear_puresky (Poly Haven, 1k HDR) and NightSkyHDRI016A
(ambientCG, 4K). That one is an EXR; turn it into an .hdr first:
  ffmpeg -i NightSkyHDRI016A_4K_HDR.exr -vf scale=1024:512:flags=area,format=gbrpf32le night.hdr
Each one is shrunk to 256 x 128, turned so its sun is where LightRays.SUN comes from, and
evened out in brightness. Light beyond white is kept by storing c / (1 + c); sky.glsl undoes that.
"""
import math, os, subprocess, sys

WIDTH, HEIGHT = 256, 128
SUN = (-0.6, -0.1)   # x and z of LightRays.SUN
BRIGHTNESS = {'light': 0.45, 'dark': 0.28}    # what the typical bit of sky ends up at
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sky')


def read_hdr(path):
    data = open(path, 'rb').read()
    start = data.index(b'\n\n') + 2
    end = data.index(b'\n', start)
    _, h, _, w = data[start:end].split()
    w, h, at = int(w), int(h), end + 1
    rows = []
    for _ in range(h):
        assert data[at] == 2 and data[at + 1] == 2, 'only run-length encoded files'
        at += 4
        planes = []
        for _ in range(4):
            line = bytearray()
            while len(line) < w:
                n = data[at]
                if n > 128:
                    line += bytes([data[at + 1]]) * (n - 128)
                    at += 2
                else:
                    line += data[at + 1:at + 1 + n]
                    at += 1 + n
            planes.append(line)
        rows.append([tuple(c * 2.0 ** (e - 136) for c in (r, g, b)) if e else (0.0, 0.0, 0.0)
                     for r, g, b, e in zip(*planes)])
    return w, h, rows


def light(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def convert(path, name, ground=True):
    """`ground`: False replaces everything below the horizon with a dim mirror of the sky."""
    w, h, rows = read_hdr(path)
    s = w // WIDTH
    small = [[tuple(sum(rows[y * s + j][x * s + i][k] for j in range(s) for i in range(s)) / (s * s) for k in range(3))
              for x in range(WIDTH)] for y in range(HEIGHT)]
    # The sun: the brightest column, weighted over the whole sky half.
    glow = [sum(light(small[y][x]) ** 2 for y in range(HEIGHT // 2)) for x in range(WIDTH)]
    sun = math.atan2(sum(g * math.sin(2 * math.pi * x / WIDTH) for x, g in enumerate(glow)),
                     sum(g * math.cos(2 * math.pi * x / WIDTH) for x, g in enumerate(glow))) / (2 * math.pi) * WIDTH
    target = (math.atan2(SUN[1], SUN[0]) / (2 * math.pi) + 0.5) * WIDTH
    turn = round(sun - target)
    typical = sorted(light(c) for row in small[:HEIGHT // 2] for c in row)[WIDTH * HEIGHT // 4]
    gain = BRIGHTNESS[name] / typical
    if not ground:
        for y in range(HEIGHT // 2, HEIGHT):
            small[y] = [tuple(v * 0.3 for v in c) for c in small[HEIGHT - 1 - y]]
    raw = bytearray()
    for row in small:
        for x in range(WIDTH):
            for v in row[(x + turn) % WIDTH]:
                # ** 1/2.2: our shaders work in finished screen colours, not linear light.
                v = max(v * gain, 0.0) ** (1 / 2.2)
                raw.append(round(255 * v / (1 + v)))
    os.makedirs(OUT, exist_ok=True)
    target_file = os.path.join(OUT, name + '.avif')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-i', '-',
                    '-vf', 'scale=out_color_matrix=bt709:out_range=pc,format=yuv420p', '-c:v', 'libsvtav1', '-crf', '5', '-preset', '2',
                    '-svtav1-params', 'tune=0:avif=1', '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709',
                    '-color_trc', 'iec61966-2-1', '-frames:v', '1', target_file],
                   input=bytes(raw), check=True, stderr=subprocess.DEVNULL)
    peak = max(light(c) for row in small for c in row) * gain
    print(f'{name}: {os.path.getsize(target_file)} bytes, sun was at column {sun:.0f}, brightest {peak:.1f}x white')


convert(sys.argv[1], 'light')
convert(sys.argv[2], 'dark', ground=False)  # its fields would turn the beads green
