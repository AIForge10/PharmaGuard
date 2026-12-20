// Owner: P1 · 3D map
// Shared helpers for the Playwright specs: tolerant selectors, error collection, and a minimal PNG decoder for pixel checks.
import { inflateSync } from 'node:zlib';

// Accept the shared data-testids once the integrator adds them; fall back to today's markup.
export const CANVAS = '[data-testid=pg-canvas] canvas, canvas[data-testid=pg-canvas], canvas';
export const NOTICE = '[data-testid=pg-notice], footer[role=note]';

export const BACKGROUND = [0x1d, 0x4d, 0x61]; // the water around the land (WATER in geo/relief.js)

// Collects console errors and uncaught page errors from the moment it is called.
export function collectErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

// Waits until the canvas has a size and the renderer has had a few frames to draw.
export async function waitForCanvas(page) {
  const canvas = page.locator(CANVAS).first();
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(
    () => {
      const c = document.querySelector('canvas');
      return c && c.width > 0 && c.height > 0;
    },
    null,
    { timeout: 15_000 },
  );
  // Two rAF ticks after sizing so the first real frame is on screen.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await page.waitForTimeout(300);
  return canvas;
}

// Minimal PNG decoder (8-bit greyscale/RGB/RGBA, non-interlaced: what Chromium screenshots produce).
export function decodePng(buffer) {
  const sig = '89504e470d0a1a0a';
  if (buffer.subarray(0, 8).toString('hex') !== sig) throw new Error('Not a PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const channelsByType = { 0: 1, 2: 3, 4: 2, 6: 4 };
  const channels = channelsByType[colorType];
  if (bitDepth !== 8 || !channels || interlace !== 0) {
    throw new Error(`Unsupported PNG: bitDepth=${bitDepth} colorType=${colorType} interlace=${interlace}`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = v & 0xff;
    }
    for (let x = 0; x < width; x += 1) {
      const src = x * channels;
      const dst = (y * width + x) * 4;
      if (channels === 1 || channels === 2) {
        out[dst] = out[dst + 1] = out[dst + 2] = line[src];
        out[dst + 3] = channels === 2 ? line[src + 1] : 255;
      } else {
        out[dst] = line[src];
        out[dst + 1] = line[src + 1];
        out[dst + 2] = line[src + 2];
        out[dst + 3] = channels === 4 ? line[src + 3] : 255;
      }
    }
    prev = line;
  }
  return { width, height, pixels: out };
}

// Counts colour buckets (quantised to 16 levels per channel) and how many pixels differ clearly from `background`.
export function analysePixels({ width, height, pixels }, background = BACKGROUND, tolerance = 40) {
  const buckets = new Map();
  let foreground = 0;
  for (let i = 0; i < width * height * 4; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
    const diff = Math.abs(r - background[0]) + Math.abs(g - background[1]) + Math.abs(b - background[2]);
    if (diff > tolerance) foreground += 1;
  }
  const total = width * height;
  return { total, foreground, foregroundRatio: foreground / total, distinctColours: buckets.size };
}

// Screenshot the canvas element and analyse it. Screenshots read the composited frame, so preserveDrawingBuffer does not matter.
export async function canvasPixels(page) {
  const canvas = page.locator(CANVAS).first();
  const png = await canvas.screenshot({ animations: 'allow' });
  return analysePixels(decodePng(png));
}

// The store is exposed in mock mode by the integrator (window.__PG_STORE__).
export async function storeState(page) {
  return page.evaluate(() => {
    const s = window.__PG_STORE__?.getState();
    if (!s) return null;
    return JSON.parse(JSON.stringify(s, (k, v) => (typeof v === 'function' ? undefined : v)));
  });
}

export async function waitForStoreReady(page) {
  await page.waitForFunction(() => window.__PG_STORE__?.getState().status === 'ready', null, { timeout: 15_000 });
}
