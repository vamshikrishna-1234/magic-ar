"""One A4 page: a single God photo (the exact scan image) with a QR code below it.

    python tools/build_one_page.py lakshmi --base https://vamshikrishna-1234.github.io/magic-ar
Writes ../print/<id>_abhishekam_A4.pdf. The QR opens the scanner with the camera already on (?scan),
so the phone, already pointed at the page, picks up the photo straight away: one scan.
"""
import argparse, json, pathlib
from PIL import Image, ImageDraw, ImageFont
import qrcode

ROOT = pathlib.Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("god", nargs="?", default="lakshmi")
ap.add_argument("--base", default="https://vamshikrishna-1234.github.io/magic-ar")
a = ap.parse_args()
god = next(g for g in json.load(open(ROOT / "content/stories.json", encoding="utf-8"))["gods"] if g["id"] == a.god)

def font(size, bold=False):
    for f in (["C:/Windows/Fonts/segoeuib.ttf"] if bold else []) + ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]:
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()

W, H = 2480, 3508  # A4 at 300 dpi
page = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(page)
photo = Image.open(ROOT / f"public/gods/{a.god}.jpg").convert("RGB")  # uncropped: must match the scan data
s = min((W - 400) / photo.width, 2600 / photo.height)
photo = photo.resize((int(photo.width * s), int(photo.height * s)), Image.LANCZOS)
x, y = (W - photo.width) // 2, 170
d.rectangle([x - 24, y - 24, x + photo.width + 24, y + photo.height + 24], outline=(170, 110, 20), width=10)
page.paste(photo, (x, y))

qy = H - 620
qr = qrcode.make(f"{a.base}/abhishekam.html?scan", box_size=14, border=2).convert("RGB").resize((520, 520), Image.NEAREST)
page.paste(qr, (200, qy))
d.text((800, qy - 10), god["name"], fill=(120, 40, 10), font=font(100, True))
lines = ["Scan the QR with your phone camera,", "open the link, allow the camera,", "and keep pointing at the photo.", "Tap the screen once for sound."]
for i, line in enumerate(lines):
    d.text((800, qy + 140 + i * 95), line, fill=(40, 25, 10), font=font(62, i == 0))

out = ROOT.parent / "print" / f"{a.god}_abhishekam_A4.pdf"
page.save(out, resolution=300)
page.resize((620, 877)).save(out.with_name(f"{a.god}_abhishekam_preview.png"))
print("wrote", out)
