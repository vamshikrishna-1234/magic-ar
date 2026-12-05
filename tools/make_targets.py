"""Generate printable demo target images for the AR app.

Usage:  python tools/make_targets.py
Writes PNGs into public/targets/. Replace them with your real keychain art /
book page scans later (then re-run tools/compile.html to rebuild .mind files).

Image-tracking tip: targets need lots of detail and asymmetry (text, edges,
varied shapes). Plain or symmetric images track badly.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "targets")
os.makedirs(OUT, exist_ok=True)
FONTS = "C:/Windows/Fonts/"


def font(name, size):
    for n in (name, "arial.ttf"):
        try:
            return ImageFont.truetype(FONTS + n, size)
        except OSError:
            continue
    return ImageFont.load_default()


def scatter(d, rnd, box, n, palette, smin=4, smax=14):
    x0, y0, x1, y1 = box
    for _ in range(n):
        x, y = rnd.randint(x0, x1), rnd.randint(y0, y1)
        s = rnd.randint(smin, smax)
        c = rnd.choice(palette)
        k = rnd.random()
        if k < 0.4:
            d.ellipse([x, y, x + s, y + s], fill=c)
        elif k < 0.7:
            d.rectangle([x, y, x + s, y + s // 2], fill=c)
        else:
            d.polygon([(x, y + s), (x + s // 2, y), (x + s, y + s)], fill=c)


def paragraph(d, x, y, w, text, f, fill=(30, 30, 30), lh=34):
    words, line = text.split(), ""
    for wd in words:
        t = (line + " " + wd).strip()
        if d.textlength(t, font=f) > w:
            d.text((x, y), line, font=f, fill=fill)
            y += lh
            line = wd
        else:
            line = t
    if line:
        d.text((x, y), line, font=f, fill=fill)
        y += lh
    return y


# ---------------------------------------------------------------- keychain
def keychain():
    rnd = random.Random(7)
    S = 1024
    im = Image.new("RGB", (S, S), (110, 16, 24))
    d = ImageDraw.Draw(im)
    gold = [(232, 180, 60), (255, 214, 102), (200, 140, 40), (255, 240, 180)]
    scatter(d, rnd, (0, 0, S, S), 900, gold + [(170, 40, 50), (90, 10, 20)], 3, 12)
    cx, cy = S // 2, S // 2 + 20
    for r, w in ((440, 14), (400, 4), (360, 10)):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=gold[0], width=w)
    # lotus petals (deliberately uneven sizes/colours -> asymmetric features)
    for i in range(16):
        a = i * math.tau / 16 + 0.1
        L = 330 + rnd.randint(-25, 25)
        px, py = cx + math.cos(a) * L * 0.62, cy + math.sin(a) * L * 0.62
        pts = [(cx + math.cos(a) * 120, cy + math.sin(a) * 120),
               (px + math.cos(a + 1.57) * 48, py + math.sin(a + 1.57) * 48),
               (cx + math.cos(a) * L, cy + math.sin(a) * L),
               (px - math.cos(a + 1.57) * 48, py - math.sin(a + 1.57) * 48)]
        d.polygon(pts, fill=rnd.choice([(240, 120, 40), (250, 160, 60), (220, 70, 60)]), outline=gold[3])
    d.ellipse([cx - 175, cy - 175, cx + 175, cy + 175], fill=(255, 226, 150), outline=gold[2], width=8)
    om = font("Nirmala.ttc", 250)
    d.text((cx, cy - 10), "\u0950", font=om, fill=(140, 20, 30), anchor="mm")
    f = font("arialbd.ttf", 64)
    d.text((S // 2, 58), "SHUBH AARAMBH", font=f, fill=gold[1], anchor="mm")
    d.text((70, S - 70), "Scan for blessings", font=font("arial.ttf", 38), fill=gold[3], anchor="lm")
    d.rectangle([S - 250, S - 110, S - 40, S - 30], fill=gold[0])
    d.text((S - 145, S - 70), "AR #108", font=font("arialbd.ttf", 40), fill=(110, 16, 24), anchor="mm")
    d.rectangle([6, 6, S - 7, S - 7], outline=gold[1], width=12)
    im.save(os.path.join(OUT, "keychain.png"))


# ---------------------------------------------------------------- book pages
def page(name, title, chapter, body, draw_fig, seed):
    rnd = random.Random(seed)
    W, H = 1000, 1300
    im = Image.new("RGB", (W, H), (252, 250, 243))
    d = ImageDraw.Draw(im)
    d.rectangle([20, 20, W - 21, H - 21], outline=(40, 60, 120), width=6)
    d.rectangle([20, 20, W - 21, 130], fill=(40, 60, 120))
    d.text((50, 75), chapter, font=font("arialbd.ttf", 40), fill="white", anchor="lm")
    d.text((W - 50, 75), "Class 6 Science", font=font("ariali.ttf", 30), fill=(220, 230, 255), anchor="rm")
    d.text((50, 175), title, font=font("arialbd.ttf", 58), fill=(20, 30, 70), anchor="lm")
    # figure box
    box = (50, 230, W - 50, 800)
    d.rectangle(box, fill=(255, 255, 255), outline=(120, 120, 120), width=3)
    draw_fig(d, box, rnd)
    d.text((W - 70, 780), "Scan with AR app", font=font("ariali.ttf", 26), fill=(180, 40, 40), anchor="rb")
    y = paragraph(d, 60, 830, W - 120, body, font("georgia.ttf", 28))
    d.text((W // 2, H - 55), f"- {seed} -", font=font("arial.ttf", 26), fill=(90, 90, 90), anchor="mm")
    im.save(os.path.join(OUT, f"{name}.png"))


def fig_solar(d, box, rnd):
    x0, y0, x1, y1 = box
    cy = (y0 + y1) // 2
    for i in range(160):
        x, y = rnd.randint(x0 + 5, x1 - 5), rnd.randint(y0 + 5, y1 - 5)
        d.point((x, y), fill=(60, 60, 90))
    d.ellipse([x0 + 10, cy - 120, x0 + 250, cy + 120], fill=(255, 190, 40), outline=(230, 120, 20), width=6)
    d.text((x0 + 130, cy), "SUN", font=font("arialbd.ttf", 40), fill=(150, 60, 0), anchor="mm")
    planets = [("Mercury", 14, (150, 140, 130)), ("Venus", 22, (230, 190, 120)), ("Earth", 24, (60, 120, 220)),
               ("Mars", 18, (210, 90, 50)), ("Jupiter", 52, (210, 170, 120)), ("Saturn", 44, (230, 210, 150))]
    x = x0 + 290
    for i, (n, r, c) in enumerate(planets):
        py = cy + (60 if i % 2 else -60)
        d.arc([x0 - 300, cy - (300 + i * 20), x + r + 40, cy + (300 + i * 20)], -20, 20, fill=(170, 170, 200), width=2)
        d.ellipse([x, py - r, x + 2 * r, py + r], fill=c, outline=(40, 40, 40), width=2)
        if n == "Saturn":
            d.ellipse([x - 20, py - 10, x + 2 * r + 20, py + 10], outline=(150, 120, 60), width=4)
        d.text((x + r, py + r + 22), n, font=font("arial.ttf", 22), fill=(30, 30, 30), anchor="mm")
        x += 2 * r + 50


def fig_molecule(d, box, rnd):
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2 + 10
    hx = [(cx - 190, cy + 130), (cx + 190, cy + 130)]
    for h in hx:
        d.line([(cx, cy), h], fill=(90, 90, 90), width=22)
    d.ellipse([cx - 110, cy - 110, cx + 110, cy + 110], fill=(220, 40, 40), outline=(120, 0, 0), width=5)
    d.text((cx, cy), "O", font=font("arialbd.ttf", 90), fill="white", anchor="mm")
    for (x, y) in hx:
        d.ellipse([x - 70, y - 70, x + 70, y + 70], fill=(235, 235, 245), outline=(100, 100, 120), width=5)
        d.text((x, y), "H", font=font("arialbd.ttf", 64), fill=(40, 40, 60), anchor="mm")
    d.arc([cx - 150, cy - 40, cx + 150, cy + 260], 40, 140, fill=(20, 120, 40), width=4)
    d.text((cx, cy + 200), "104.5\u00b0", font=font("arialbd.ttf", 34), fill=(20, 120, 40), anchor="mm")
    d.text((x0 + 30, y0 + 40), "H\u2082O", font=font("arialbd.ttf", 70), fill=(20, 60, 160), anchor="lm")
    d.text((x1 - 30, y0 + 40), "Bond: 0.96 \u00c5", font=font("arial.ttf", 30), fill=(60, 60, 60), anchor="rm")
    for i in range(40):
        x, y = rnd.randint(x0 + 20, x1 - 20), rnd.randint(y1 - 120, y1 - 20)
        r = rnd.randint(6, 16)
        d.ellipse([x - r, y - r, x + r, y + r], outline=(120, 170, 230), width=2)


def fig_volcano(d, box, rnd):
    x0, y0, x1, y1 = box
    d.rectangle([x0 + 3, y0 + 3, x1 - 3, y0 + 330], fill=(200, 225, 250))
    for i in range(6):
        cx, cy = rnd.randint(x0 + 60, x1 - 60), rnd.randint(y0 + 30, y0 + 120)
        for j in range(3):
            d.ellipse([cx + j * 30 - 40, cy - 20, cx + j * 30 + 30, cy + 25], fill=(160, 160, 165))
    base, top = y1 - 40, y0 + 200
    cx = (x0 + x1) // 2
    d.polygon([(x0 + 40, base), (cx - 70, top), (cx + 70, top), (x1 - 40, base)], fill=(110, 80, 60), outline=(60, 40, 30))
    for i in range(7):
        sx = cx + rnd.randint(-50, 50)
        pts = [(sx, top)]
        y = top
        while y < base - 20:
            y += rnd.randint(30, 60)
            pts.append((sx + rnd.randint(-70, 70) * (y - top) / 300, y))
        d.line(pts, fill=(255, 90 + rnd.randint(0, 80), 20), width=rnd.randint(8, 16))
    for i in range(30):
        x, y = cx + rnd.randint(-120, 120), top - rnd.randint(10, 160)
        r = rnd.randint(5, 14)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, rnd.randint(60, 200), 0))
    d.rectangle([x0 + 3, base, x1 - 3, y1 - 3], fill=(90, 140, 60))
    lbl = font("arial.ttf", 26)
    for txt, pt, tgt in (("Crater", (x1 - 240, top - 40), (cx + 60, top)),
                         ("Lava flow", (x0 + 60, top + 140), (cx - 120, top + 200)),
                         ("Magma chamber", (x1 - 280, base - 60), (cx + 90, base - 30))):
        d.line([pt, tgt], fill=(0, 0, 0), width=2)
        d.text(pt, txt, font=lbl, fill=(0, 0, 0), anchor="lb")


keychain()
page("book_solar", "Our Solar System", "Chapter 1",
     "The Sun is a star at the centre of our solar system. Eight planets move around it in "
     "paths called orbits. Mercury is closest to the Sun and Neptune is the farthest. Earth is "
     "the third planet and the only one known to support life. Jupiter is the largest planet, "
     "and Saturn is famous for its beautiful rings made of ice and rock.", fig_solar, 12)
page("book_molecule", "The Water Molecule", "Chapter 4",
     "Water is made of molecules. Each molecule of water has one oxygen atom joined to two "
     "hydrogen atoms, so its formula is H2O. The two hydrogen atoms are not in a straight line; "
     "they make an angle of about 104.5 degrees. This bent shape gives water many special "
     "properties, like dissolving salt and sugar easily.", fig_molecule, 47)
page("book_volcano", "How a Volcano Erupts", "Chapter 9",
     "Deep under the ground, rock melts into a hot liquid called magma. Magma collects in a "
     "magma chamber. When pressure builds up, magma rises through a vent and bursts out of the "
     "crater. Once magma reaches the surface we call it lava. Lava cools and hardens into new "
     "rock, which is how volcanoes grow taller over time.", fig_volcano, 83)
print("Wrote targets to", os.path.abspath(OUT))
