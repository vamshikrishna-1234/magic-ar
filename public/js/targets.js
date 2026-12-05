// Loads MindAR image-target data.
// 1. Uses a precompiled targets/<name>.mind file if one exists (fastest).
// 2. Otherwise compiles the target images in the browser once and caches the
//    result in IndexedDB, so later scans start instantly.
import { Compiler } from 'mindar-image';

const DB = 'ar-app-targets';
const STORE = 'mind';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const r = db.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(undefined);
    });
  } catch { return undefined; }
}

async function idbSet(key, value) {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = tx.onerror = () => resolve();
    });
  } catch { /* private mode etc. - just recompile next time */ }
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load target image ${src}`));
    img.src = src;
  });
}

/** Compile images (URLs or <img> elements) into .mind bytes (Uint8Array). */
export async function compileTargets(images, onProgress) {
  const imgs = await Promise.all(images.map((i) => (typeof i === 'string' ? loadImage(i) : i)));
  const compiler = new Compiler();
  await compiler.compileImageTargets(imgs, (p) => onProgress?.(p));
  return compiler.exportData();
}

/** Returns a URL MindAR can load for the given target config {name, version, images}. */
export async function getTargetSrc(target, onProgress) {
  try {
    const res = await fetch(`targets/${target.name}.mind`, { cache: 'no-cache' });
    const type = res.headers.get('content-type') || '';
    if (res.ok && !type.includes('text/html')) return URL.createObjectURL(await res.blob());
  } catch { /* fall through to compile */ }

  const key = `${target.name}@${target.version}`;
  let data = await idbGet(key);
  if (!data) {
    data = await compileTargets(target.images, onProgress);
    await idbSet(key, data);
  }
  return URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
}
