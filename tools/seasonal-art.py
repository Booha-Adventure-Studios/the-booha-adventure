#!/usr/bin/env python3
"""Seasonal room art pipeline for Karasuki (local tool, not deployed).

Seasonal room images are edited copies of the default rooms, so they line up
with the defaults pixel for pixel. This tool uses that to:

  match   pair image-generation PNGs with their rooms and report confidence;
          stops when any pairing is ambiguous
  masks   draft two greyscale light masks per room from the default art:
          room_NN-crossroads.png (soft path lighting, 768x512) and
          room_NN-glow.png (signature glows and lamps, 768x512)
  build   restore the default room's lights through those masks, patch the
          room 1 door for the January lights look, encode lossy WebP q75,
          and write review sheets plus a size report

Outputs go to "Booha outputs/seasonal/" (git-ignored). Nothing is written to
assets/. Requires Python 3 with numpy and Pillow.

  python3 tools/seasonal-art.py match generated_images
  python3 tools/seasonal-art.py masks
  python3 tools/seasonal-art.py build generated_images [--skip-lights 13,..]

--skip-lights leaves named rooms out of the lights look (for a room whose
image must be regenerated); the run stops for any other problem.

  python3 tools/seasonal-art.py hub lights:background-1=FILE.png ...

hub builds the seasonal hub, homework and Maze backgrounds. Name every input
as look:image=file (images: background-1, hw-background-1, maze). Each file is
checked against the image it claims to be; the Maze must keep its glowing
lines in place. Output: Booha outputs/seasonal/<look>/hub/<image>.webp.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULTS = os.path.join(ROOT, 'assets', 'img', 'karasuki')
SNOW_SOURCE = os.path.join(ROOT, '_drafts', 'seasonal-snow')   # high-quality snow WebPs (ignored)
MASKS = os.path.join(ROOT, 'tools', 'seasonal-masks')
OUT = os.path.join(ROOT, 'Booha outputs', 'seasonal')
ROOMS = ['%02d' % n for n in range(1, 16)]
SIZE = (1536, 1024)
WEBP = dict(quality=75, method=6)

# Matching thresholds (structure correlation on a 768x512 working copy).
MIN_SCORE = 0.30        # best room score below this: no match
MIN_MARGIN = 0.08       # best minus second-best room score
MAX_TILE_DRIFT = 8      # px at full size; any tile beyond this stops the run
MIN_BULB_RATIO = 2.0    # lights vs snow-only candidate for the same room

# Light restoration strengths.
CROSSROADS_STRENGTH = 0.55
CROSSROADS_GAMMA = 1.6       # >1 keeps the pool's edge soft and its core from clipping
CROSSROADS_TINT = np.array([1.0, 0.9, 0.75])   # warm lamplight, no green
GLOW_STRENGTH = 0.8

# Room 1 January door: copied from the snow room (no wreath), soft-edged.
DOOR_PATCH = dict(room='01', cx=555, cy=275, rx=34, ry=56, feather=10)


def load_rgb(path):
    im = Image.open(path).convert('RGB')
    if im.size != SIZE:
        raise SystemExit('%s is %dx%d, expected %dx%d' % ((path,) + im.size + SIZE))
    return im


def structure(im):
    """Local-contrast map that ignores brightness and colour changes."""
    g = im.convert('L').resize((768, 512))
    a = np.asarray(g, float)
    mean = np.asarray(g.filter(ImageFilter.GaussianBlur(12)), float)
    dev = Image.fromarray(np.clip(np.abs(a - mean) * 4, 0, 255).astype('uint8'))
    spread = np.asarray(dev.filter(ImageFilter.GaussianBlur(12)), float) / 4 + 4
    return (a - mean) / spread


def corr(a, b):
    return float(np.corrcoef(a.ravel(), b.ravel())[0, 1])


def shift(a, b):
    win = np.hanning(a.shape[0])[:, None] * np.hanning(a.shape[1])[None]
    fa, fb = np.fft.fft2(a * win), np.fft.fft2(b * win)
    r = fa * np.conj(fb)
    r /= np.abs(r) + 1e-9
    peak = np.unravel_index(np.argmax(np.real(np.fft.ifft2(r))), a.shape)
    dy, dx = [(v if v < s // 2 else v - s) for v, s in zip(peak, a.shape)]
    return dx * 2, dy * 2   # full-size pixels


def tile_drift(a, b):
    worst = 0
    for ty in range(3):
        for tx in range(4):
            y0, x0 = ty * 170, tx * 192
            dx, dy = shift(a[y0:y0 + 170, x0:x0 + 192], b[y0:y0 + 170, x0:x0 + 192])
            worst = max(worst, int(round(np.hypot(dx, dy))))
    return worst


def bulb_count(im):
    """Small warm point lights in the upper part of the picture."""
    small = im.resize((768, 512))
    a = np.asarray(small, float) / 255
    grey = small.convert('L')
    lum = np.asarray(grey, float) / 255
    blur = np.asarray(grey.filter(ImageFilter.GaussianBlur(5)), float) / 255
    peak = np.asarray(grey.filter(ImageFilter.MaxFilter(9)), float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    pts = (lum >= peak - 1e-6) & ((lum - blur) > 0.12) & (r > g * 1.1) & (r > b * 1.35)
    pts[300:] = False
    return int(pts.sum())


def match(folder, skip=()):
    defaults = {r: structure(load_rgb(os.path.join(DEFAULTS, 'room_%s.webp' % r))) for r in ROOMS}
    rows, stop = [], []
    for path in sorted(glob.glob(os.path.join(folder, '*.png'))):
        name = os.path.basename(path)
        im = Image.open(path).convert('RGB')
        if im.size != SIZE:
            rows.append(dict(file=name, room=None, note='skipped: %dx%d' % im.size))
            continue
        s = structure(im)
        scores = sorted(((corr(defaults[r], s), r) for r in ROOMS), reverse=True)
        (best, room), (second, _) = scores[0], scores[1]
        row = dict(file=name, room=room, score=round(best, 3), margin=round(best - second, 3))
        if best < MIN_SCORE:
            row.update(room=None, note='no match')
            rows.append(row)
            continue
        row['drift'] = tile_drift(defaults[room], s)
        row['bulbs'] = bulb_count(im)
        if room in skip:
            row['set'] = 'skipped (regenerate)'
            row['path'] = path
            rows.append(row)
            continue
        if row['margin'] < MIN_MARGIN:
            stop.append('%s: room %s vs next %.3f apart' % (name, room, row['margin']))
        if row['drift'] > MAX_TILE_DRIFT:
            stop.append('%s: room %s drifts %d px' % (name, room, row['drift']))
        row['path'] = path
        rows.append(row)

    # One lights image per room; a second candidate must be clearly snow-only.
    by_room = {}
    for row in rows:
        if row.get('room') and row['room'] not in skip:
            by_room.setdefault(row['room'], []).append(row)
    for room, cands in by_room.items():
        cands.sort(key=lambda c: -c['bulbs'])
        cands[0]['set'] = 'lights'
        for other in cands[1:]:
            other['set'] = 'snow-only (unused)'
            if cands[0]['bulbs'] < other['bulbs'] * MIN_BULB_RATIO:
                stop.append('room %s: cannot tell lights from snow-only (%s %d vs %s %d bulbs)' % (
                    room, cands[0]['file'], cands[0]['bulbs'], other['file'], other['bulbs']))
    missing = [r for r in ROOMS if r not in by_room and r not in skip]
    if missing:
        stop.append('no lights image for rooms ' + ', '.join(missing))
    return rows, by_room, stop


def print_match(rows, stop):
    for row in rows:
        if not row.get('room'):
            print('  %-48s %s' % (row['file'], row.get('note')))
            continue
        print('  %-48s room %s  score %.3f  margin %.3f  drift %2d px  bulbs %3d  %s' % (
            row['file'], row['room'], row['score'], row['margin'], row['drift'], row['bulbs'], row.get('set', '')))
    if stop:
        print('\nSTOPPED:')
        for line in stop:
            print('  - ' + line)


def draft_masks():
    os.makedirs(MASKS, exist_ok=True)
    for r in ROOMS:
        im = load_rgb(os.path.join(DEFAULTS, 'room_%s.webp' % r))
        grey = im.convert('L')
        # Crossroads: broad, soft pools of path light.
        pool = np.asarray(grey.resize((768, 512)).filter(ImageFilter.GaussianBlur(10)), float) / 255
        cross = np.clip((pool - 0.12) / 0.30, 0, 1)
        cross_im = Image.fromarray((cross * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(8))
        cross_im.save(os.path.join(MASKS, 'room_%s-crossroads.png' % r), optimize=True)
        # Glow: coloured lights, lamps and windows. Pale, textured ground under
        # the path light is left to the crossroads mask.
        a = np.asarray(im, float) / 255
        lum = np.asarray(grey, float) / 255
        local = np.asarray(grey.filter(ImageFilter.GaussianBlur(14)), float) / 255
        vmax, vmin = a.max(-1), a.min(-1)
        sat = (vmax - vmin) / (vmax + 1e-6)
        lift = np.clip((lum - local - 0.04) / 0.12, 0, 1)
        coloured = np.clip((sat - 0.45) / 0.2, 0, 1) * np.clip((vmax - 0.35) / 0.2, 0, 1)
        bright = np.clip((vmax - 0.78) / 0.12, 0, 1)
        glow = lift * np.maximum(coloured, bright)
        glow_im = Image.fromarray((glow * 255).astype('uint8'))
        glow_im = glow_im.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(5))
        glow_im = glow_im.resize((768, 512), Image.LANCZOS)
        glow_im.save(os.path.join(MASKS, 'room_%s-glow.png' % r), optimize=True)
    print('Drafted %d masks in %s' % (len(ROOMS) * 2, os.path.relpath(MASKS, ROOT)))


def read_mask(r, kind):
    m = Image.open(os.path.join(MASKS, 'room_%s-%s.png' % (r, kind))).convert('L').resize(SIZE, Image.BILINEAR)
    return np.asarray(m, float)[..., None] / 255


def restore(base, default, r):
    b = np.asarray(base, float) / 255
    d = np.asarray(default, float) / 255
    lum = d.mean(-1, keepdims=True)
    light = np.clip(lum ** CROSSROADS_GAMMA * CROSSROADS_TINT * read_mask(r, 'crossroads') * CROSSROADS_STRENGTH
                    + d * read_mask(r, 'glow') * GLOW_STRENGTH, 0, 1)
    out = 1 - (1 - b) * (1 - light)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype('uint8'))


def patch_door(target, source):
    p = DOOR_PATCH
    mask = Image.new('L', SIZE, 0)
    ImageDraw.Draw(mask).ellipse((p['cx'] - p['rx'], p['cy'] - p['ry'], p['cx'] + p['rx'], p['cy'] + p['ry']), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(p['feather']))
    return Image.composite(source, target, mask)


def save_webp(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', **WEBP)   # Pillow writes no EXIF/XMP unless given
    return os.path.getsize(path)


def sheet(rows, path, labels):
    w, h = 512, 341
    canvas = Image.new('RGB', (w * len(labels), (h + 24) * len(rows)), (12, 12, 16))
    draw = ImageDraw.Draw(canvas)
    for i, (title, images) in enumerate(rows):
        for j, im in enumerate(images):
            canvas.paste(im.resize((w, h)), (j * w, i * (h + 24) + 24))
            draw.text((j * w + 6, i * (h + 24) + 6), '%s  %s' % (title, labels[j]), fill=(255, 220, 90))
    canvas.save(path, quality=88)


def build(folder, skip=()):
    rows, by_room, stop = match(folder, skip)
    for r in ROOMS:
        drift = tile_drift(structure(load_rgb(os.path.join(DEFAULTS, 'room_%s.webp' % r))),
                           structure(load_rgb(os.path.join(SNOW_SOURCE, 'room_%s.webp' % r))))
        if drift > MAX_TILE_DRIFT:
            stop.append('snow room %s drifts %d px' % (r, drift))
    print_match(rows, stop)
    if stop:
        sys.exit(1)
    review = os.path.join(OUT, 'review')
    os.makedirs(review, exist_ok=True)
    sizes, sheet_rows = {}, {'lights': [], 'snow': []}
    snow_src = {}
    for r in ROOMS:
        default = load_rgb(os.path.join(DEFAULTS, 'room_%s.webp' % r))
        # Snow look (source: the high-quality snow WebPs).
        snow_raw = load_rgb(os.path.join(SNOW_SOURCE, 'room_%s.webp' % r))
        snow_src[r] = snow_raw
        snow = restore(snow_raw, default, r)
        sizes['snow/room_%s.webp' % r] = save_webp(snow, os.path.join(OUT, 'snow', 'room_%s.webp' % r))
        sheet_rows['snow'].append(('room ' + r, [default, snow_raw, snow]))
        if r in skip:
            continue
        # Lights look.
        lights_raw = load_rgb(by_room[r][0]['path'])
        lights = restore(lights_raw, default, r)
        if r == DOOR_PATCH['room']:
            sizes['lights-wreath/room_01.webp'] = save_webp(lights, os.path.join(OUT, 'lights-wreath', 'room_01.webp'))
            lights = patch_door(lights, snow)
        sizes['lights/room_%s.webp' % r] = save_webp(lights, os.path.join(OUT, 'lights', 'room_%s.webp' % r))
        sheet_rows['lights'].append(('room ' + r, [default, lights_raw, lights]))
    labels = ['default', 'generated', 'lights restored']
    for look, rws in sheet_rows.items():
        for k in range(0, len(rws), 5):
            sheet(rws[k:k + 5], os.path.join(review, '%s-%02d.jpg' % (look, k // 5 + 1)), labels)
    report = {
        'skipped_lights': sorted(skip),
        'settings': dict(webp=WEBP, crossroads=CROSSROADS_STRENGTH, gamma=CROSSROADS_GAMMA, glow=GLOW_STRENGTH, door=DOOR_PATCH),
        'match': [{k: v for k, v in row.items() if k != 'path'} for row in rows],
        'bytes': sizes,
        'totals_mib': {
            look: round(sum(v for k, v in sizes.items() if k.startswith(look + '/')) / 1048576, 3)
            for look in ('lights', 'lights-wreath', 'snow')
        },
    }
    with open(os.path.join(OUT, 'report.json'), 'w') as f:
        json.dump(report, f, indent=2)
    print('\nTotals (MiB):', report['totals_mib'])
    print('Largest file: %d KB' % (max(sizes.values()) // 1024))


# ── Hub, homework and Maze backgrounds ────────────────────────────────────
HUB_IMAGES = ('background-1', 'hw-background-1', 'maze')
HUB_LOOKS = {'lights': ('background-1', 'hw-background-1'),   # lights reuses the snow Maze
             'snow': ('background-1', 'hw-background-1', 'maze')}
HUB_SCORE_MIN = 0.40
# The hub background carries buttons and text; keep it near its default
# brightness (mean luminance at most this multiple of the original).
HUB_BRIGHTNESS_CAP = {'background-1': 1.15}
MAZE_LINE_MATCH = 0.98      # share of glowing maze-line pixels within 2 px


def maze_lines(im):
    a = np.asarray(im, float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    v = a.max(-1)
    s = (v - a.min(-1)) / (v + 1e-6)
    return (v > 0.55) & (s > 0.5) & (r > g) & (g > b) & (r - b > 0.35)


def grow(mask, size):
    return np.asarray(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(size))) > 0


# Where the glowing maze sits on assets/img/maze.webp (x0, y0, x1, y1). The
# default art also has sunlit leaves and sunbeams in the same colours, so the
# line check only looks inside the maze itself.
MAZE_REGION = (340, 360, 1270, 720)


def maze_line_match(default, candidate):
    x0, y0, x1, y1 = MAZE_REGION
    d = maze_lines(default)[y0:y1, x0:x1]
    n = maze_lines(candidate)[y0:y1, x0:x1]
    # Dense line strokes only; isolated bright leaves are not maze.
    dense = np.asarray(Image.fromarray((d * 255).astype('uint8')).filter(ImageFilter.BoxBlur(3)), float) > 110
    kept = (dense & grow(n, 5)).sum() / max(1, dense.sum())
    placed = (n & grow(d, 5)).sum() / max(1, n.sum())
    return float(kept), float(placed)


def mean_luma(im):
    return float(np.asarray(im.convert('L'), float).mean())


def cap_brightness(im, target):
    current = mean_luma(im)
    if current <= target:
        return im, 1.0
    k = target / current
    out = np.clip(np.asarray(im, float) * k, 0, 255)
    return Image.fromarray((out + 0.5).astype('uint8')), k


def hub(pairs):
    wanted = {(look, name) for look, names in HUB_LOOKS.items() for name in names}
    given, stop = {}, []
    for pair in pairs:
        try:
            key, path = pair.split('=', 1)
            look, name = key.split(':', 1)
        except ValueError:
            raise SystemExit('expected look:image=file, got %r' % pair)
        if (look, name) not in wanted:
            raise SystemExit('unknown slot %s:%s (expected one of %s)' % (
                look, name, ', '.join('%s:%s' % w for w in sorted(wanted))))
        given[(look, name)] = os.path.join(ROOT, path)
    missing = sorted(wanted - set(given))
    if missing:
        raise SystemExit('missing ' + ', '.join('%s:%s' % m for m in missing))

    defaults = {n: load_rgb(os.path.join(ROOT, 'assets', 'img', n + '.webp')) for n in HUB_IMAGES}
    shapes = {n: structure(im) for n, im in defaults.items()}
    rows, built, sizes = [], {}, {}
    for (look, name), path in sorted(given.items()):
        im = load_rgb(path)
        s = structure(im)
        scores = sorted(((corr(shapes[n], s), n) for n in HUB_IMAGES), reverse=True)
        best, best_name = scores[0]
        row = dict(slot='%s:%s' % (look, name), file=os.path.basename(path), score=round(best, 3),
                   drift=tile_drift(shapes[name], s))
        if best_name != name or best < HUB_SCORE_MIN:
            stop.append('%s looks like %s (score %.3f), not %s' % (row['file'], best_name, best, name))
        if row['drift'] > MAX_TILE_DRIFT:
            stop.append('%s drifts %d px' % (row['slot'], row['drift']))
        if name == 'maze':
            kept, placed = maze_line_match(defaults['maze'], im)
            row.update(maze_lines_kept=round(kept, 3), maze_lines_placed=round(placed, 3))
            if min(kept, placed) < MAZE_LINE_MATCH:
                stop.append('%s: maze lines moved (kept %.1f%%, placed %.1f%%)' % (row['slot'], kept * 100, placed * 100))
        before = mean_luma(im)
        if name in HUB_BRIGHTNESS_CAP:
            im, k = cap_brightness(im, mean_luma(defaults[name]) * HUB_BRIGHTNESS_CAP[name])
            row['exposure'] = round(k, 3)
        row['brightness'] = '%.0f -> %.0f (default %.0f)' % (before, mean_luma(im), mean_luma(defaults[name]))
        built[(look, name)] = im
        rows.append(row)
    for row in rows:
        print('  ' + '  '.join('%s %s' % (k, v) for k, v in row.items()))
    if stop:
        print('\nSTOPPED:')
        for line in stop:
            print('  - ' + line)
        sys.exit(1)

    for (look, name), im in sorted(built.items()):
        sizes['%s/hub/%s.webp' % (look, name)] = save_webp(im, os.path.join(OUT, look, 'hub', name + '.webp'))
    review = os.path.join(OUT, 'review')
    os.makedirs(review, exist_ok=True)
    sheet([(n, [defaults[n]] + [built.get((look, n)) or built.get(('snow', n)) or defaults[n] for look in ('lights', 'snow')])
           for n in HUB_IMAGES], os.path.join(review, 'hub.jpg'), ['default', 'lights', 'snow'])
    with open(os.path.join(OUT, 'hub-report.json'), 'w') as f:
        json.dump({'rows': rows, 'bytes': sizes, 'webp': WEBP}, f, indent=2)
    print('\nTotal %.3f MiB; largest %d KB' % (sum(sizes.values()) / 1048576, max(sizes.values()) // 1024))


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('match', 'masks', 'build', 'hub'):
        print(__doc__)
        sys.exit(2)
    cmd = sys.argv[1]
    args = sys.argv[2:]
    if cmd == 'hub':
        hub(args)
        return
    skip = ()
    if '--skip-lights' in args:
        i = args.index('--skip-lights')
        skip = tuple(v.strip().zfill(2) for v in args[i + 1].split(',') if v.strip())
        del args[i:i + 2]
    folder = os.path.join(ROOT, args[0]) if args else os.path.join(ROOT, 'generated_images')
    if cmd == 'match':
        rows, _, stop = match(folder, skip)
        print_match(rows, stop)
        sys.exit(1 if stop else 0)
    if cmd == 'masks':
        draft_masks()
    if cmd == 'build':
        build(folder, skip)


if __name__ == '__main__':
    main()
