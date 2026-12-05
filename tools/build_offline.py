"""Writes public/precache.json (files the app needs offline) and stamps a new VERSION into sw.js.
Run after changing any app file:  python tools/build_offline.py
"""
import hashlib
import json
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUB = os.path.join(ROOT, "public")
SKIP_DIRS = {"tools", "assets"}
SKIP_FILES = {"sw.js", "precache.json"}
MEDIA_EXT = (".mp4", ".webm", ".m4a", ".mp3", ".wav")

core, media, h = [], [], hashlib.sha1()
for d, dirs, files in os.walk(PUB):
    rel_dir = os.path.relpath(d, PUB).replace("\\", "/")
    if rel_dir.split("/")[0] in SKIP_DIRS:
        continue
    for f in sorted(files):
        rel = (f if rel_dir == "." else f"{rel_dir}/{f}")
        if f in SKIP_FILES or f.endswith(".md") or f.startswith("."):
            continue
        path = os.path.join(d, f)
        h.update(rel.encode())
        h.update(str(os.path.getsize(path)).encode())
        h.update(str(int(os.path.getmtime(path))).encode())
        (media if f.lower().endswith(MEDIA_EXT) else core).append(rel)

version = h.hexdigest()[:10]
core.sort()
media.sort()
json.dump({"version": version, "core": core, "media": media}, open(os.path.join(PUB, "precache.json"), "w"), indent=1)
sw_path = os.path.join(PUB, "sw.js")
sw = open(sw_path, encoding="utf-8").read()
sw = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version}';", sw)
open(sw_path, "w", encoding="utf-8").write(sw)
size = lambda lst: sum(os.path.getsize(os.path.join(PUB, p)) for p in lst) / 1e6
print(f"version {version}: {len(core)} app files ({size(core):.1f} MB), {len(media)} media files ({size(media):.1f} MB)")
