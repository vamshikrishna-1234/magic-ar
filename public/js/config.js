// ---------------------------------------------------------------------------
// App configuration. Edit this file to plug in your own content.
// Any asset URL that doesn't exist yet falls back to the built-in demo content.
// ---------------------------------------------------------------------------
export const CONFIG = {
  // Mode 1: a person (e.g. a leader giving a speech) standing in your room.
  speech: {
    // Put a green-screen video here. Portrait 1080x1920 MP4 (H.264 + AAC) works best.
    videoUrl: 'assets/videos/speech.mp4',
    title: 'Leader speech',
    heightMeters: 1.75,            // life-size height of the video frame when placed
    chroma: {                      // green-screen removal
      enabled: true,
      color: '#00ff00',            // the background colour to remove
      similarity: 0.32,            // higher = removes more
      smoothness: 0.08,            // edge softness
      spill: 0.12,                 // green fringe suppression
    },
  },

  // Mode 2: scan the keychain and a 3D deity appears and blesses you.
  blessing: {
    // `version` is the cache key for the compiled scan data. Bump it when you swap the target images.
    target: { name: 'keychain', version: '1', images: ['targets/keychain.png'] },
    modelUrl: 'assets/models/god.glb',   // optional: your licensed 3D deity (.glb, rigged/animated is fine)
    audioUrl: 'assets/audio/blessing.mp3', // optional: mantra / aarti audio. Falls back to synthesised bell + Om.
    scale: 1.4,                          // size relative to the keychain's width
    orientation: 'upright',              // 'upright' = stands in front of the keychain; 'popup' = rises out of a flat surface
    message: 'Shubh Aarambh! May your new work be blessed with success.',
  },

  // Mode 3: scan a page in a book and see the picture in 3D.
  book: {
    target: {
      name: 'book', version: '1',
      images: ['targets/book_solar.png', 'targets/book_molecule.png', 'targets/book_volcano.png'],
    },
    orientation: 'popup',
    // one entry per target image, same order as above
    pages: [
      {
        model: 'solar', modelUrl: 'assets/models/solar.glb', scale: 0.75,
        title: 'Our Solar System',
        text: 'The Sun is at the centre. Eight planets travel around it in orbits. Earth is the third planet from the Sun. Jupiter is the biggest planet, and Saturn has beautiful rings.',
      },
      {
        model: 'molecule', modelUrl: 'assets/models/molecule.glb', scale: 1,
        title: 'The Water Molecule (H₂O)',
        text: 'A water molecule has one oxygen atom, shown in red, and two hydrogen atoms, shown in white. They join at an angle of about 104.5 degrees.',
      },
      {
        model: 'volcano', modelUrl: 'assets/models/volcano.glb', scale: 1,
        title: 'How a Volcano Erupts',
        text: 'Hot melted rock called magma rises up through the volcano and bursts out of the crater. When it reaches the surface it is called lava. Lava cools down and becomes new rock.',
      },
    ],
  },
};
