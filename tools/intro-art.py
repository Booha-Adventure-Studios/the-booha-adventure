#!/usr/bin/env python3
"""Intro art pipeline (local tool, not deployed).

Turns the intro PNGs (1536x1024) into the lossy WebP files the intro player
loads from assets/intro/<look>/<world>.webp.

Source names: <world>_<look>.png, or <world>_<look>_interior.png for Mister
Happy's hall. Worlds: hub, maze, karasuki, happy_house, utsuroba, muenba,
millersburg, grimmerglen, akiya. Looks: default, christmas, winter, and
year_end and new_year, which fill the new-year slot (Utsuroba, Muenba and Akiya use
Japanese year-end art) and new_year both fill the new-year slot (Utsuroba,
Muenba and Akiya use their year-end art there).

Every file must be exactly 1536x1024. Output is WebP q80, method 6, no
metadata, written to "Booha outputs/intro/<look>/<world>.webp" (git-ignored)
with a size report. Promote by copying the built files into assets/intro/
as they are; do not re-encode them.

  python3 tools/intro-art.py SOURCE_DIR
"""
import glob
import json
import os
import re
import sys

from PIL import Image

WORLDS = {'hub', 'maze', 'karasuki', 'happy_house', 'utsuroba', 'muenba',
          'millersburg', 'grimmerglen', 'akiya'}
LOOK_ALIASES = {'year_end': 'new_year'}
SIZE = (1536, 1024)
QUALITY = 80
OUT = os.path.join('Booha outputs', 'intro')
NAME = re.compile(r'^(?P<world>[a-z_]+?)_(?P<look>default|christmas|winter|year_end|new_year)(?P<inside>_interior)?\.png$')


def target(name):
    m = NAME.match(name)
    if not m or m.group('world') not in WORLDS:
        return None
    world = m.group('world').replace('_', '-')
    if m.group('inside'):
        if world != 'happy-house':
            return None
        world = 'happy-house-inside'
    look = LOOK_ALIASES.get(m.group('look'), m.group('look')).replace('_', '-')
    return look, world


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = sys.argv[1]
    files = sorted(glob.glob(os.path.join(src, '*.png')))
    plan, problems = {}, []
    for path in files:
        t = target(os.path.basename(path))
        if not t:
            problems.append(f'unrecognised name: {os.path.basename(path)}')
            continue
        if t in plan:
            problems.append(f'two sources for {t[0]}/{t[1]}: {os.path.basename(plan[t])}, {os.path.basename(path)}')
        plan[t] = path
    for path in plan.values():
        with Image.open(path) as im:
            if im.size != SIZE:
                problems.append(f'{os.path.basename(path)} is {im.size[0]}x{im.size[1]}, not 1536x1024')
    if problems:
        sys.exit('Stopped:\n  ' + '\n  '.join(problems))
    report = []
    for (look, world), path in sorted(plan.items()):
        out = os.path.join(OUT, look, world + '.webp')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with Image.open(path) as im:
            im.convert('RGB').save(out, 'WEBP', quality=QUALITY, method=6)
        size = os.path.getsize(out)
        report.append({'look': look, 'world': world, 'source': os.path.basename(path), 'bytes': size})
        print(f'{look:10s} {world:20s} {size / 1024:6.0f} KiB  <- {os.path.basename(path)}')
    total = sum(r['bytes'] for r in report)
    print(f'{len(report)} files, {total / 1048576:.2f} MiB, largest {max(r["bytes"] for r in report) / 1024:.0f} KiB')
    with open(os.path.join(OUT, 'report.json'), 'w') as fh:
        json.dump(report, fh, indent=2)


if __name__ == '__main__':
    main()
