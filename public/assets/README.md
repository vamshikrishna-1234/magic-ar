# Your content goes here

Each of these files is optional. The app uses its built-in demo content when a file is missing.

| File | Used by | Spec |
|---|---|---|
| `videos/speech.mp4` | Speech at Home | Person filmed **full body, standing, in front of a plain green screen**. Portrait 1080×1920, MP4 (H.264 video + AAC audio), under ~50 MB. Even lighting, no green clothes. |
| `models/god.glb` | Blessing Keychain | Your licensed / commissioned 3D deity model in glTF binary format. Can include animations (they play automatically). Keep it under ~10 MB and ~100k triangles for phones. |
| `audio/blessing.mp3` | Blessing Keychain | Mantra, aarti or bell audio, 5–15 seconds. |
| `models/solar.glb`, `models/molecule.glb`, `models/volcano.glb` | 3D Book | Replace the demo models for each book page. |

To add more book pages: put the page image in `public/targets/`, add it to `CONFIG.book.target.images` and `CONFIG.book.pages` in `js/config.js`, bump `version`, then run **Compile all** on `tools/compile.html`.
