// Adapted from the storefront's three/looks.ts. Each preview owns its textures.
import { CanvasTexture, SRGBColorSpace, type Texture } from "three";
type LookCrop = "garment" | "panel";
/** Longest side of the working image: enough for prints and logos, small enough to process quickly. */
const MAX_SIDE = 768;
/** A background pixel is within this of the photo's border colour (per channel)… */
const BG_TOLERANCE = 36;
/** …and within this of the background pixel next to it, so soft gradients count but garment edges don't. */
const BG_STEP = 16;

/**
 * Finds the product in a catalogue photo: the background is whatever touches the border and is close
 * to the border's colour (white, grey, a soft gradient). Returns null for photos without a plain
 * background (a model wearing it, a room), which are then used whole.
 */
function findGarment(px: Uint8ClampedArray, w: number, h: number) {
  const at = (x: number, y: number) => (y * w + x) * 4;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(at(x, 0), at(x, h - 1));
  for (let y = 1; y < h - 1; y++) border.push(at(0, y), at(w - 1, y));
  const median = (c: number) => border.map((i) => px[i + c]).sort((a, b) => a - b)[border.length >> 1];
  const ref = [median(0), median(1), median(2)];
  const dist = (i: number, c: number[] | number) =>
    typeof c === "number" ? Math.max(Math.abs(px[i] - px[c]), Math.abs(px[i + 1] - px[c + 1]), Math.abs(px[i + 2] - px[c + 2]))
      : Math.max(Math.abs(px[i] - c[0]), Math.abs(px[i + 1] - c[1]), Math.abs(px[i + 2] - c[2]));
  const isBg = (i: number) => px[i + 3] < 128 || dist(i, ref) <= BG_TOLERANCE;
  if (border.filter(isBg).length < border.length * 0.6) return null; // busy border: no plain background

  // Flood the background in from the border.
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  for (const i of border) if (isBg(i)) { bg[i >> 2] = 1; stack.push(i >> 2); }
  while (stack.length) {
    const p = stack.pop()!; const x = p % w, y = (p / w) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const q = ny * w + nx;
      if (bg[q] || !isBg(q * 4) || (px[q * 4 + 3] >= 128 && dist(q * 4, p * 4) > BG_STEP)) continue;
      bg[q] = 1; stack.push(q);
    }
  }

  // The garment's box, from row and column counts so stray specks and noise don't stretch it.
  const cols = new Uint32Array(w), rows = new Uint32Array(h);
  let fg = 0, r = 0, g = 0, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (bg[y * w + x]) continue;
    const i = at(x, y); cols[x]++; rows[y]++; fg++; r += px[i]; g += px[i + 1]; b += px[i + 2];
  }
  if (fg < w * h * 0.03) return null; // nothing found (a white product on white): use the photo whole
  const minCol = Math.max(3, h * 0.01), minRow = Math.max(3, w * 0.01);
  let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
  while (x0 < x1 && cols[x0] < minCol) x0++;
  while (x1 > x0 && cols[x1] < minCol) x1--;
  while (y0 < y1 && rows[y0] < minRow) y0++;
  while (y1 > y0 && rows[y1] < minRow) y1--;
  return { bg, x0, x1, y0, y1, color: [r / fg, g / fg, b / fg].map(Math.round) };
}

/**
 * The photo as a texture, cropped to the product, with its background painted in the product's main
 * colour so the garment doesn't come out grey or white where the photo is empty. Needs CORS; without
 * it, no texture.
 */
export function photoTexture(url: string, crop: LookCrop): Promise<Texture | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
        const work = document.createElement("canvas"); work.width = w; work.height = h;
        const ctx = work.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h); const px = data.data;
        const found = findGarment(px, w, h);

        let box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
        let color = [246, 246, 244];
        if (found) {
          box = { x0: found.x0, y0: found.y0, x1: found.x1, y1: found.y1 };
          color = found.color;
          if (crop === "panel") {
            // The body's width two thirds of the way down, below the sleeves: walk out from the centre.
            const row = Math.round(found.y0 + (found.y1 - found.y0) * 0.65), mid = Math.round((found.x0 + found.x1) / 2);
            const solid = (x: number) => !found.bg[row * w + x];
            if (solid(mid)) {
              let l = mid, r = mid;
              while (l > found.x0 && solid(l - 1)) l--;
              while (r < found.x1 && solid(r + 1)) r++;
              if (r - l > (found.x1 - found.x0) * 0.3) box = { ...box, x0: l, x1: r };
            }
          }
          for (let i = 0; i < w * h; i++) if (found.bg[i]) { px[i * 4] = color[0]; px[i * 4 + 1] = color[1]; px[i * 4 + 2] = color[2]; px[i * 4 + 3] = 255; }
          ctx.putImageData(data, 0, 0);
        }

        const cw = box.x1 - box.x0 + 1, ch = box.y1 - box.y0 + 1;
        const canvas = document.createElement("canvas"); canvas.width = cw; canvas.height = ch;
        canvas.getContext("2d")!.drawImage(work, box.x0, box.y0, cw, ch, 0, 0, cw, ch);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 8;
        resolve(texture);
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
