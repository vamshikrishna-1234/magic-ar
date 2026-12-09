# Magic AR

Scan a printed product with your phone and it comes alive. **No app to install**: the QR code on the product opens a web link. The same link can be **installed as an app and works offline**.

## Products

| Product | Printed item | What happens when scanned |
|---|---|---|
| 🙏 **Divya Abhishekam** | ₹25 God card, photo album page, poster (`print/god_cards_A4_duplex.pdf`, `print/god_album_A4.pdf`) | A copper kalash pours onto the God's head on the photo: water, milk, curd, honey, turmeric, sandalwood. A flower shower and a Mangala aarti follow. Then the photo rises out of the card with golden rays, a "Tathastu" title and a spoken blessing. |
| 📖 **Magic Storybook** | A5 storybook (`print/storybook_A5.pdf`) | Each picture turns into a narrated video right on the page: zooms, subtitles and a tanpura background. A different story plays for each page. |
| 🛕 **Ghar Darshan** (markerless) | Nothing: just the link, e.g. shared on WhatsApp (`darshan.html?god=ganesha`) | The God stands in your room on a small altar and the same abhishekam and blessing happen there. Android Chrome: finds the floor or a table and stays fixed (WebXR). iPhone and others: over the camera view, held in place by the gyro. |
| 🪔 Blessing Keychain | `public/targets/keychain.png` | A 3D deity rises and blesses. |
| 🔬 3D Science Book | `public/targets/book_*.png` | Solar system, water molecule and volcano in 3D. |
| 🎤 Speech at Home | (any video) | A life-size person in your room. |

**God photos:** Lakshmi, Saraswati, Ganesha, Shiva-Parvati. **Stories:** Krishna, Dhruva, Ganga, Rama and the Ocean, Hanuman, Markandeya.
All paintings are by Raja Ravi Varma or the Ravi Varma Press. They are **public domain** (see `source_images/CREDITS.md`), so they are safe to print and sell. The story text, narration and music were made for this project.

## How "no app" + "offline app" works

1. **Link mode (one scan):** the customer scans the QR and the page opens with the camera already on (the printed links end in `?scan`). The phone is already pointing at the card, so the picture comes alive straight away. One tap anywhere turns on sound, because phones block sound until the user taps.
2. **App mode:** on the home page they tap **Install app** (Android) or Share → Add to Home Screen (iPhone), then **Save for offline**, about 55 MB. After that everything works without internet. A service worker stores the pages, 3D engine, scan data, videos and audio on the phone.

## Run locally

```bash
cd E:\ar_vr_product\ar-app
npm start                       # https://<laptop-ip>:8443 for phones, http://localhost:8080 on the laptop
```

## Put it online (needed so printed QR codes work anywhere)

Upload the `public/` folder to any HTTPS static host, such as GitHub Pages, Netlify, Cloudflare Pages or Firebase Hosting. Then rebuild the PDFs so the QR codes point at the real address:

```bash
python tools/build_print.py --base https://YOUR-DOMAIN
```

Live now at **https://vamshikrishna-1234.github.io/magic-ar/** (the `gh-pages` branch holds the contents of `public/`). The current PDFs point there. One-page sheet for a single God: `python tools/build_one_page.py lakshmi`.

## Rebuilding content

| Change | Command |
|---|---|
| Edit stories, God names, blessings, head positions | edit `content/stories.json`, then `python tools/build_content.py` (re-records narration and re-renders videos, ~2 min per story) |
| Changed or added scan images | open `http://localhost:8080/tools/compile.html` → **Compile all** |
| Any app file changed (before publishing) | `python tools/build_offline.py` (updates the offline file list + version) |
| New QR address / print files | `python tools/build_print.py --base https://...` |

`head` in `stories.json` is where the abhishekam pours, as fractions of the photo from the top-left. `[0.5, 0.075]` means the centre, 7.5% down.

## Tested

- Headless Chrome with a fake camera:
  - All pages load with no errors.
  - All scan data compiles: 4 Gods, 6 stories, keychain, science book.
  - The camera starts on every AR page.
  - The full abhishekam sequence runs all 10 stages and ends with the blessing card.
  - Story videos play.
  - Offline: after "Save for offline" and with the network cut, the pages load and videos play from the saved copy.
- **Still needs a real-phone test:**
  - Tracking printed cards and pages.
  - Sound on iPhone.
  - Installing the app.

## Limits / next steps

- Narration is English (Indian voice). Telugu/Hindi narration needs a recorded voice or a TTS voice for that language.
- **Play Store app:** once the site is on a real domain, PWABuilder.com can wrap it into an Android APK/AAB (Trusted Web Activity) with no code changes.
- Printing: cards are 2.5 × 3.5 in on A4, 9 per sheet. Print double-sided and flip on the long edge so the QR backs line up. A matte finish scans better than glossy.
