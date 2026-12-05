"""Print-ready PDFs with QR codes that open the web app (no app install needed).

  python tools/build_print.py --base https://your-domain.example

Writes to ../print/ :
  god_cards_A4_duplex.pdf   9 cards per A4 (2.5 x 3.5 in): page 1 fronts (God photo), page 2 backs (QR), print double-sided
  god_album_A4.pdf          one God per A4 page with QR (album / photo frame)
  storybook_A5.pdf          cover + 6 story pages + back cover
  *_preview.png             quick previews
"""
import argparse
import json
import os

import qrcode
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.abspath(os.path.join(ROOT, "..", "print"))
SRC = os.path.join(ROOT, "source_images")
DPI = 300
F = "C:/Windows/Fonts/"
MAROON, GOLD, CREAM, DARK = (92, 14, 22), (232, 180, 70), (255, 244, 214), (40, 6, 10)


def font(name, size):
    try:
        return ImageFont.truetype(F + name, size)
    except OSError:
        return ImageFont.truetype(F + "arial.ttf", size)


def qr_img(url, px):
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2, box_size=10)
    q.add_data(url)
    q.make(fit=True)
    return q.make_image(fill_color="black", back_color="white").convert("RGB").resize((px, px), Image.NEAREST)


def contain(im, w, h):
    s = min(w / im.width, h / im.height)
    return im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)


def ornate_border(d, box, w=10, color=GOLD):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, radius=w * 3, outline=color, width=w)
    i = w * 2
    d.rounded_rectangle((x0 + i, y0 + i, x1 - i, y1 - i), radius=w * 2, outline=color, width=max(2, w // 3))
    for cx, cy in ((x0 + i, y0 + i), (x1 - i, y0 + i), (x0 + i, y1 - i), (x1 - i, y1 - i)):
        r = w * 1.6
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)


def wrap(d, text, f, maxw):
    words, lines, line = text.split(), [], ""
    for wd in words:
        t = (line + " " + wd).strip()
        if d.textlength(t, font=f) > maxw and line:
            lines.append(line)
            line = wd
        else:
            line = t
    return lines + ([line] if line else [])


def save_pdf(pages, name):
    path = os.path.join(OUT, name)
    pages[0].save(path, save_all=True, append_images=pages[1:], resolution=DPI)
    prev = pages[0].copy()
    prev.thumbnail((1000, 1400))
    prev.save(path.replace(".pdf", "_preview.png"))
    print("wrote", path)


# ----------------------------------------------------------------- God cards
def card_front(god):
    W, H = 750, 1050
    im = Image.new("RGB", (W, H), MAROON)
    d = ImageDraw.Draw(im)
    photo = contain(Image.open(os.path.join(SRC, god["image"])).convert("RGB"), W - 90, H - 175)
    px = (W - photo.width) // 2
    im.paste(photo, (px, 42))
    d.rectangle((px - 4, 38, px + photo.width + 3, 42 + photo.height + 3), outline=GOLD, width=4)
    ornate_border(d, (8, 8, W - 9, H - 9), w=6)
    d.text((W / 2, H - 92), god["name"], font=font("georgiab.ttf", 40), fill=GOLD, anchor="mm")
    d.text((W / 2, H - 50), "Scan the QR on the back for Abhishekam", font=font("arial.ttf", 20), fill=CREAM, anchor="mm")
    return im


def card_back(god, url):
    W, H = 750, 1050
    im = Image.new("RGB", (W, H), MAROON)
    d = ImageDraw.Draw(im)
    ornate_border(d, (8, 8, W - 9, H - 9), w=6)
    d.text((W / 2, 120), "\u0950", font=font("Nirmala.ttc", 130), fill=GOLD, anchor="mm")
    d.text((W / 2, 235), "Divya Abhishekam", font=font("georgiab.ttf", 46), fill=GOLD, anchor="mm")
    q = qr_img(url, 380)
    d.rounded_rectangle(((W - 420) // 2, 290, (W + 420) // 2, 710), radius=24, fill="white")
    im.paste(q, ((W - 380) // 2, 310))
    f = font("arialbd.ttf", 28)
    for i, t in enumerate(["1. Open your phone camera", "2. Scan this QR code", "3. Point at the God's photo"]):
        d.text((W / 2, 770 + i * 44), t, font=f, fill=CREAM, anchor="mm")
    d.text((W / 2, 925), "No app needed  ·  Sound on", font=font("arial.ttf", 24), fill=GOLD, anchor="mm")
    d.text((W / 2, 985), god["name"], font=font("ariali.ttf", 22), fill=(220, 190, 160), anchor="mm")
    return im


def crop_marks(d, x, y, w, h, L=30):
    for (cx, cy) in ((x, y), (x + w, y), (x, y + h), (x + w, y + h)):
        d.line((cx - L - 10 if cx == x else cx + 10, cy, cx - 10 if cx == x else cx + L + 10, cy), fill=(120, 120, 120), width=2)
        d.line((cx, cy - L - 10 if cy == y else cy + 10, cx, cy - 10 if cy == y else cy + L + 10), fill=(120, 120, 120), width=2)


def god_cards(gods, url):
    A4 = (2480, 3508)
    cw, ch = 750, 1050
    gx, gy = (A4[0] - 3 * cw) // 2, (A4[1] - 3 * ch) // 2
    order = [gods[i % len(gods)] for i in range(9)]
    fronts, backs = Image.new("RGB", A4, "white"), Image.new("RGB", A4, "white")
    df, db = ImageDraw.Draw(fronts), ImageDraw.Draw(backs)
    for i, g in enumerate(order):
        r, c = divmod(i, 3)
        x, y = gx + c * cw, gy + r * ch
        fronts.paste(card_front(g), (x, y))
        crop_marks(df, x, y, cw, ch)
        bx = gx + (2 - c) * cw          # mirrored column for long-edge duplex
        backs.paste(card_back(g, url), (bx, y))
        crop_marks(db, bx, y, cw, ch)
    for d, label in ((df, "FRONT: God photos"), (db, "BACK: QR (print double-sided, flip on long edge)")):
        d.text((A4[0] / 2, 80), f"Magic AR God Cards (2.5 x 3.5 in): {label}", font=font("arial.ttf", 34), fill=(90, 90, 90), anchor="mm")
    save_pdf([fronts, backs], "god_cards_A4_duplex.pdf")


def album_cover(gods, url):
    W, H = 2480, 3508
    im = Image.new("RGB", (W, H), (250, 238, 210))
    d = ImageDraw.Draw(im)
    ornate_border(d, (60, 60, W - 61, H - 61), w=18, color=(176, 120, 40))
    d.text((W / 2, 330), "Divya Darshan", font=font("georgiab.ttf", 190), fill=MAROON, anchor="mm")
    d.text((W / 2, 520), "A Magic AR Photo Album", font=font("georgiai.ttf", 90), fill=(120, 70, 30), anchor="mm")
    tw, th = 760, 840
    for i, g in enumerate(gods[:4]):
        r, c = divmod(i, 2)
        t = contain(Image.open(os.path.join(SRC, g["image"])).convert("RGB"), tw, th)
        x = 440 + c * (tw + 80) + (tw - t.width) // 2
        y = 680 + r * (th + 70) + (th - t.height) // 2
        im.paste(t, (x, y))
        d.rectangle((x - 8, y - 8, x + t.width + 7, y + t.height + 7), outline=(176, 120, 40), width=8)
    y0 = H - 920
    d.rounded_rectangle((300, y0, 300 + 600, y0 + 600), radius=30, fill="white")
    im.paste(qr_img(url, 540), (330, y0 + 30))
    f = font("arialbd.ttf", 66)
    for i, t in enumerate(["1. Scan this code once", "2. Point your phone at", "    any God in this album", "3. Abhishekam & blessing!"]):
        d.text((1000, y0 + 40 + i * 110), t, font=f, fill=DARK)
    d.text((1000, y0 + 520), "No app needed · Sound on", font=font("arial.ttf", 50), fill=(120, 70, 30))
    return im


def god_album(gods, url):
    pages = [album_cover(gods, url)]
    for g in gods:
        W, H = 2480, 3508
        im = Image.new("RGB", (W, H), CREAM)
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, W, H), fill=(250, 238, 210))
        ornate_border(d, (60, 60, W - 61, H - 61), w=18, color=(176, 120, 40))
        photo = contain(Image.open(os.path.join(SRC, g["image"])).convert("RGB"), W - 420, H - 900)
        px = (W - photo.width) // 2
        shadow = Image.new("RGB", (photo.width + 40, photo.height + 40), (150, 120, 90)).filter(ImageFilter.GaussianBlur(14))
        im.paste(shadow, (px - 10, 230))
        im.paste(photo, (px, 220))
        d.rectangle((px - 14, 206, px + photo.width + 13, 220 + photo.height + 13), outline=(176, 120, 40), width=14)
        y = 220 + photo.height + 90
        d.text((W / 2, y), g["name"], font=font("georgiab.ttf", 110), fill=MAROON, anchor="mm")
        d.text((W / 2, H - 420), "Point your phone at the photo to watch the Abhishekam",
               font=font("ariali.ttf", 54), fill=(120, 70, 30), anchor="mm")
        pages.append(im)
    save_pdf(pages, "god_album_A4.pdf")


# ----------------------------------------------------------------- Storybook
def storybook(stories, url):
    W, H = 1748, 2480   # A5 @ 300dpi
    NAVY, INK = (26, 35, 80), (35, 30, 30)
    pages = []
    # cover
    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    ornate_border(d, (40, 40, W - 41, H - 41), w=12)
    d.text((W / 2, 230), "Divine Stories", font=font("georgiab.ttf", 150), fill=GOLD, anchor="mm")
    d.text((W / 2, 370), "A Magic AR Storybook", font=font("georgiai.ttf", 70), fill=CREAM, anchor="mm")
    thumbs = [Image.open(os.path.join(SRC, s["image"])).convert("RGB") for s in stories]
    tw, th = 420, 560
    for i, t in enumerate(thumbs):
        r, c = divmod(i, 3)
        t = t.copy()
        t.thumbnail((tw, th))
        x = 140 + c * (tw + 64) + (tw - t.width) // 2
        y = 480 + r * (th + 50)
        im.paste(t, (x, y))
        d.rectangle((x - 4, y - 4, x + t.width + 3, y + t.height + 3), outline=GOLD, width=5)
    y0 = 480 + 2 * (th + 50) + 30
    q = qr_img(url, 430)
    d.rounded_rectangle((120, y0, 120 + 470, y0 + 470), radius=24, fill="white")
    im.paste(q, (140, y0 + 20))
    f = font("arialbd.ttf", 52)
    for i, t in enumerate(["1. Scan this QR code", "2. Point your phone at", "    any picture inside", "3. Watch it come alive!"]):
        d.text((650, y0 + 40 + i * 92), t, font=f, fill=CREAM)
    d.text((650, y0 + 420), "No app needed · Sound on", font=font("arial.ttf", 40), fill=GOLD)
    pages.append(im)

    for n, s in enumerate(stories, 1):
        im = Image.new("RGB", (W, H), (253, 249, 238))
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, W, 210), fill=NAVY)
        d.text((90, 105), f"Story {n}", font=font("arialbd.ttf", 56), fill=GOLD, anchor="lm")
        d.text((W - 90, 105), "Scan the picture to watch", font=font("ariali.ttf", 44), fill=CREAM, anchor="rm")
        tf = font("georgiab.ttf", 84)
        tlines = wrap(d, s["title"], tf, W - 180)
        for i, t in enumerate(tlines):
            d.text((W / 2, 300 + i * 96), t, font=tf, fill=NAVY, anchor="mm")
        top = 300 + len(tlines) * 96
        photo = contain(Image.open(os.path.join(SRC, s["image"])).convert("RGB"), W - 260, 1500)
        if photo.width < 900:   # low-resolution source: upscale gently
            photo = photo.resize((photo.width * 2, photo.height * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.5, 80, 2))
            photo = contain(photo, W - 260, 1500)
        px = (W - photo.width) // 2
        im.paste(photo, (px, top))
        d.rectangle((px - 8, top - 8, px + photo.width + 7, top + photo.height + 7), outline=GOLD, width=8)
        y = top + photo.height + 60
        bf = font("georgia.ttf", 46)
        for t in wrap(d, s["summary"], bf, W - 220):
            d.text((110, y), t, font=bf, fill=INK)
            y += 60
        y += 14
        for t in wrap(d, "Moral: " + s["moral"], font("georgiai.ttf", 44), W - 220):
            d.text((110, y), t, font=font("georgiai.ttf", 44), fill=(150, 40, 30))
            y += 58
        d.text((W / 2, H - 70), f"- {n} -", font=font("arial.ttf", 38), fill=(110, 110, 110), anchor="mm")
        pages.append(im)

    im = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(im)
    ornate_border(d, (40, 40, W - 41, H - 41), w=12)
    d.text((W / 2, 400), "\u0950", font=font("Nirmala.ttc", 260), fill=GOLD, anchor="mm")
    f = font("arial.ttf", 44)
    lines = ["Paintings by Raja Ravi Varma (1848-1906)", "and the Ravi Varma Press, public domain.", "",
             "Stories retold for children.", "", "Magic AR: scan, watch, learn."]
    for i, t in enumerate(lines):
        d.text((W / 2, 900 + i * 70), t, font=f, fill=CREAM, anchor="mm")
    q = qr_img(url, 400)
    im.paste(q, ((W - 400) // 2, 1500))
    pages.append(im)
    save_pdf(pages, "storybook_A5.pdf")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://vamshikrishna-1234.github.io/magic-ar", help="public https address of the app")
    a = ap.parse_args()
    base = a.base.rstrip("/")
    os.makedirs(OUT, exist_ok=True)
    data = json.load(open(os.path.join(ROOT, "content", "stories.json"), encoding="utf-8"))
    god_cards(data["gods"], f"{base}/abhishekam.html?scan")
    god_album(data["gods"], f"{base}/abhishekam.html?scan")
    storybook(data["stories"], f"{base}/story.html?scan")
    open(os.path.join(OUT, "QR_LINKS.txt"), "w").write(
        f"QR codes in these PDFs point to:\n  God cards / album: {base}/abhishekam.html?scan\n  Storybook: {base}/story.html?scan\n"
        f"Regenerate with a different address: python ar-app/tools/build_print.py --base https://your-domain\n")


if __name__ == "__main__":
    main()
