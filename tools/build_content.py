"""Builds all generated content for the AR app from content/stories.json:

  public/gods/<id>.jpg          scan images for God photo cards / album (abhishekam)
  public/stories/<id>.jpg       scan images for storybook pages
  public/videos/story_<id>.mp4  narrated story videos (Ken Burns + subtitles + tanpura)
  public/audio/bless_<id>.m4a   spoken blessing for each God
  public/js/content.js          data module the app reads

Usage:  python tools/build_content.py [--only krishna,dhruva] [--skip-video]
Needs: Pillow, numpy, imageio-ffmpeg; Windows TTS voice "Microsoft Heera" (tools/tts.ps1).
"""
import argparse
import json
import math
import os
import random
import subprocess
import tempfile
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import imageio_ffmpeg

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC = os.path.join(ROOT, "source_images")
PUB = os.path.join(ROOT, "public")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 32000           # audio sample rate
FPS = 25
VW = 720             # video width
FONT_B = "C:/Windows/Fonts/arialbd.ttf"
FONT_TITLE = "C:/Windows/Fonts/georgiab.ttf"

for d in ("gods", "stories", "videos", "audio"):
    os.makedirs(os.path.join(PUB, d), exist_ok=True)


# ----------------------------------------------------------------- helpers
def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.truetype("C:/Windows/Fonts/arial.ttf", size)


def save_target(src_name, out_path, width=900):
    im = Image.open(os.path.join(SRC, src_name)).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(out_path, quality=90)
    return im.size


def tts(items, voice="Heera", rate=0.88):
    """items: list of (wav_path, text). Generates all wavs in one PowerShell call."""
    todo = [(p, t) for p, t in items if not os.path.exists(p)]
    if todo:
        tsv = tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False, encoding="utf-8")
        for p, t in todo:
            tsv.write(f"{p}\t{t}\n")
        tsv.close()
        subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
                        os.path.join(ROOT, "tools", "tts.ps1"), "-InFile", tsv.name, "-Voice", voice,
                        "-Rate", str(rate)], check=True, stdout=subprocess.DEVNULL)
        os.unlink(tsv.name)


def read_wav(path):
    with wave.open(path) as w:
        sr, n, ch = w.getframerate(), w.getnframes(), w.getnchannels()
        data = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    # trim leading/trailing silence
    idx = np.where(np.abs(data) > 0.01)[0]
    if len(idx):
        data = data[max(0, idx[0] - int(0.05 * sr)): idx[-1] + int(0.1 * sr)]
    t_old = np.arange(len(data)) / sr
    t_new = np.arange(int(len(data) * SR / sr)) / SR
    return np.interp(t_new, t_old, data).astype(np.float32)


def tanpura(seconds, sa=138.6):
    """Soft synthetic tanpura drone: Pa - Sa' - Sa' - Sa, repeating."""
    n = int(seconds * SR)
    out = np.zeros(n + SR * 4, dtype=np.float32)
    notes = [sa * 0.75, sa, sa, sa / 2]   # Pa (low), Sa, Sa, Sa (low)
    step = 0.95
    t = np.arange(int(SR * 4)) / SR
    env = np.exp(-t * 0.9)
    k = 0
    pos = 0.0
    while pos < seconds:
        f = notes[k % 4]
        tone = np.zeros_like(t)
        for h in range(1, 12):  # rich harmonics ~ jawari buzz
            tone += (1.0 / h ** 1.1) * np.sin(2 * np.pi * f * h * t + h) * (1 + 0.3 * np.sin(2 * np.pi * 0.7 * t * h))
        i = int(pos * SR)
        out[i:i + len(t)] += (tone * env).astype(np.float32)
        pos += step
        k += 1
    out = out[:n]
    return out / (np.abs(out).max() + 1e-6)


def write_wav(path, data):
    data = np.clip(data, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((data * 32767).astype(np.int16).tobytes())


def wrap(draw, text, fnt, maxw):
    words, lines, line = text.split(), [], ""
    for wd in words:
        t = (line + " " + wd).strip()
        if draw.textlength(t, font=fnt) > maxw and line:
            lines.append(line)
            line = wd
        else:
            line = t
    if line:
        lines.append(line)
    return lines


def subtitle_overlay(size, text, title=False):
    W, H = size
    ov = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    if title:
        f = font(FONT_TITLE, int(W / 13))
        lines = wrap(d, text, f, W * 0.86)
        lh = int(f.size * 1.2)
        bh = lh * len(lines) + 50
        y0 = H - bh - int(H * 0.06)
        band = Image.new("RGBA", (W, bh), (60, 8, 16, 200))
        ov.alpha_composite(band, (0, y0))
        d.line([(0, y0), (W, y0)], fill=(255, 200, 90, 255), width=4)
        d.line([(0, y0 + bh), (W, y0 + bh)], fill=(255, 200, 90, 255), width=4)
        for i, ln in enumerate(lines):
            d.text((W / 2, y0 + 25 + i * lh + lh / 2), ln, font=f, fill=(255, 214, 102, 255), anchor="mm",
                   stroke_width=2, stroke_fill=(40, 0, 0, 255))
        return ov
    f = font(FONT_B, int(W / 25))
    lines = wrap(d, text, f, W * 0.9)
    lh = int(f.size * 1.25)
    bh = lh * len(lines) + 24
    y0 = H - bh - 18
    band = Image.new("RGBA", (W - 24, bh), (0, 0, 0, 165))
    ov.alpha_composite(band, (12, y0))
    for i, ln in enumerate(lines):
        d.text((W / 2, y0 + 12 + i * lh + lh / 2), ln, font=f, fill=(255, 255, 255, 255), anchor="mm")
    return ov


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


# ----------------------------------------------------------------- story video
def build_story(story, tmp):
    src = Image.open(os.path.join(SRC, story["image"])).convert("RGB")
    VH = round(VW * src.height / src.width / 2) * 2
    big = src.resize((VW * 2, VH * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    BW, BH = big.size

    segs = [(story["title"], 0.5, 0.5, 1.0, "", True)] + [tuple(l) + (False,) for l in story["lines"]]
    wavs = [os.path.join(tmp, f"{story['id']}_{i}.wav") for i in range(len(segs))]
    tts(list(zip(wavs, [s[0] for s in segs])))

    # audio timeline
    GAP, LEAD, TAIL = 0.55, 0.8, 1.8
    voice, starts, durs = [np.zeros(int(LEAD * SR), np.float32)], [], []
    t = LEAD
    for w in wavs:
        a = read_wav(w)
        starts.append(t)
        durs.append(len(a) / SR + GAP)
        voice += [a, np.zeros(int(GAP * SR), np.float32)]
        t += len(a) / SR + GAP
    total = t + TAIL
    voice = np.concatenate(voice)
    voice = np.pad(voice, (0, int(total * SR) - len(voice)))
    music = tanpura(total) * 0.07
    fade = np.minimum(1, np.minimum(np.arange(len(music)) / (SR * 1.5), (len(music) - np.arange(len(music))) / (SR * 2.0)))
    mix = voice * 0.95 + music * fade
    wav_path = os.path.join(tmp, f"{story['id']}_mix.wav")
    write_wav(wav_path, mix)

    overlays = [subtitle_overlay((VW, VH), s[0], title=s[5]) for s in segs]
    end_ov = subtitle_overlay((VW, VH), "The End", title=True)
    rnd = random.Random(story["id"])
    stars = [(rnd.random(), rnd.random(), rnd.random() * 6.28, rnd.uniform(1.5, 4)) for _ in range(90)]

    out = os.path.join(PUB, "videos", f"story_{story['id']}.mp4")
    cmd = [FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{VW}x{VH}", "-r", str(FPS),
           "-i", "-", "-i", wav_path, "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-maxrate", "1200k", "-bufsize", "2400k", "-pix_fmt", "yuv420p",
           "-profile:v", "main", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "96k", "-shortest", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    nframes = int(total * FPS)
    cam_prev = (0.5, 0.5, 1.0)
    for fi in range(nframes):
        tt = fi / FPS
        si = max([i for i, s in enumerate(starts) if s - 0.25 <= tt] or [0])
        seg = segs[si]
        prev = segs[si - 1] if si > 0 else segs[0]
        local = tt - (starts[si] - 0.25)
        k = ease(local / min(1.8, durs[si] * 0.5))
        fx = prev[1] + (seg[1] - prev[1]) * k
        fy = prev[2] + (seg[2] - prev[2]) * k
        z = prev[3] + (seg[3] - prev[3]) * k
        z *= 1 + 0.035 * min(1, local / max(durs[si], 0.1))          # slow push-in
        if tt > total - TAIL:                                          # ease back to whole painting at the end
            e = ease((tt - (total - TAIL)) / 1.2)
            fx, fy, z = fx + (0.5 - fx) * e, fy + (0.5 - fy) * e, z + (1 - z) * e
        if tt < LEAD:
            fx, fy, z = 0.5, 0.5, 1.0
        cw, ch = BW / z, BH / z
        cx = min(max(fx * BW, cw / 2), BW - cw / 2)
        cy = min(max(fy * BH, ch / 2), BH - ch / 2)
        frame = big.resize((VW, VH), Image.BILINEAR, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)).convert("RGBA")

        eff = seg[4]
        if eff:
            fx_s = (fx * BW - (cx - cw / 2)) / cw * VW
            fy_s = (fy * BH - (cy - ch / 2)) / ch * VH
            fxl = Image.new("RGBA", (VW, VH), (0, 0, 0, 0))
            d = ImageDraw.Draw(fxl)
            amp = ease(local / 1.2)
            if eff == "glow":
                for r in range(10, 0, -1):
                    rr = r * VW * 0.045 * (1 + 0.05 * math.sin(tt * 3))
                    d.ellipse([fx_s - rr, fy_s - rr, fx_s + rr, fy_s + rr], fill=(255, 210, 110, int(16 * amp)))
            elif eff == "stars":
                for (sx, sy, ph, sz) in stars:
                    a = (0.5 + 0.5 * math.sin(tt * 4 + ph)) * amp
                    x, y = sx * VW, sy * VH * 0.8
                    s = sz * (0.6 + a)
                    d.ellipse([x - s, y - s, x + s, y + s], fill=(255, 250, 220, int(230 * a)))
                    d.line([(x - s * 3, y), (x + s * 3, y)], fill=(255, 240, 200, int(120 * a)), width=1)
            elif eff == "water":
                for i in range(26):
                    x = fx_s + (i - 13) * 6 + math.sin(i * 1.7) * 10
                    y = ((tt * 260 + i * 53) % (VH * 0.6))
                    d.line([(x, y), (x, y + 60)], fill=(220, 240, 255, int(120 * amp)), width=3)
            frame.alpha_composite(fxl)

        # subtitles (hidden during the lead-in so the first frame matches the printed page exactly)
        if tt >= LEAD - 0.1 and tt < total - TAIL + 0.3:
            ov = overlays[si]
            alpha = min(1, (tt - (starts[si] - 0.25)) / 0.3)
            frame.alpha_composite(ov if alpha >= 1 else Image.blend(Image.new("RGBA", ov.size, (0, 0, 0, 0)), ov, alpha))
        elif tt >= total - TAIL + 0.3:
            frame.alpha_composite(end_ov)
        proc.stdin.write(frame.convert("RGB").tobytes())
    proc.stdin.close()
    proc.wait()
    return {"duration": round(total, 2), "width": VW, "height": VH}


# ----------------------------------------------------------------- blessing audio
def build_blessing(god, tmp):
    wav = os.path.join(tmp, f"bless_{god['id']}.wav")
    tts([(wav, god["blessing"])], rate=0.82)
    v = read_wav(wav)
    lead = np.zeros(int(0.3 * SR), np.float32)
    v = np.concatenate([lead, v, np.zeros(int(1.2 * SR), np.float32)])
    m = tanpura(len(v) / SR) * 0.06
    mix_path = os.path.join(tmp, f"bless_{god['id']}_mix.wav")
    write_wav(mix_path, v + m)
    out = os.path.join(PUB, "audio", f"bless_{god['id']}.m4a")
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", mix_path, "-c:a", "aac", "-b:a", "80k", out], check=True)


# ----------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--skip-video", action="store_true")
    args = ap.parse_args()
    only = set(filter(None, args.only.split(",")))
    data = json.load(open(os.path.join(ROOT, "content", "stories.json"), encoding="utf-8"))
    meta_path = os.path.join(ROOT, "content", "video_meta.json")
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}

    with tempfile.TemporaryDirectory() as tmp:
        for g in data["gods"]:
            w, h = save_target(g["image"], os.path.join(PUB, "gods", f"{g['id']}.jpg"))
            g["aspect"] = round(h / w, 4)
            build_blessing(g, tmp)
            print("god", g["id"], "ok")
        for s in data["stories"]:
            w, h = save_target(s["image"], os.path.join(PUB, "stories", f"{s['id']}.jpg"))
            s["aspect"] = round(h / w, 4)
            if not args.skip_video and (not only or s["id"] in only):
                meta[s["id"]] = build_story(s, tmp)
                print("story", s["id"], meta[s["id"]])
    json.dump(meta, open(meta_path, "w"), indent=1)

    gods = [{"id": g["id"], "name": g["name"], "image": f"gods/{g['id']}.jpg", "aspect": g["aspect"],
             "head": g["head"], "width": g["width"], "blessing": g["blessing"],
             "audio": f"audio/bless_{g['id']}.m4a"} for g in data["gods"]]
    stories = [{"id": s["id"], "title": s["title"], "summary": s["summary"], "moral": s["moral"],
                "image": f"stories/{s['id']}.jpg", "aspect": s["aspect"], "video": f"videos/story_{s['id']}.mp4",
                "duration": meta.get(s["id"], {}).get("duration", 0)} for s in data["stories"]]
    js = ("// GENERATED by tools/build_content.py from content/stories.json. Do not edit by hand.\n"
          f"export const GODS = {json.dumps(gods, indent=2, ensure_ascii=False)};\n\n"
          f"export const STORIES = {json.dumps(stories, indent=2, ensure_ascii=False)};\n")
    open(os.path.join(PUB, "js", "content.js"), "w", encoding="utf-8").write(js)
    print("wrote public/js/content.js")


if __name__ == "__main__":
    main()
