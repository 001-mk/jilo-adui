// Adapted from frontend/src/components/shop/three/model.ts for the same two CC0 GLBs.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { ModelGender, Piece } from "./outfit";
import { photoTexture } from "./texture";

export const MODEL_URL: Record<ModelGender, string> = { male: "/models/mannequin-male.glb", female: "/models/mannequin-female.glb" };

const ANCHORS = ["head", "headTop", "neck", "chest", "hips", "shoulderL", "shoulderR", "elbowL", "elbowR", "wristL", "wristR", "kneeL", "kneeR", "ankleL", "ankleR", "toeL", "toeR"] as const;
type Anchor = (typeof ANCHORS)[number];

export interface Body {
  geometry: THREE.BufferGeometry;
  pos: ArrayLike<number>; nrm: ArrayLike<number>; limb: ArrayLike<number>; index: ArrayLike<number>;
  at: Record<Anchor, THREE.Vector3>;
}

const bodies = new Map<ModelGender, Promise<Body>>();

/** Loads (once per gender) and checks the model: it needs normals, the `_limb` attribute and every anchor. */
export function loadBody(gender: ModelGender): Promise<Body> {
  let p = bodies.get(gender);
  if (p) return p;
  p = new GLTFLoader().loadAsync(MODEL_URL[gender]).then((gltf) => {
    let mesh: THREE.Mesh | null = null; let extras: Record<string, unknown> = {};
    gltf.scene.traverse((o) => {
      if (!mesh && o instanceof THREE.Mesh) { mesh = o; extras = { ...o.parent?.userData, ...o.userData }; }
    });
    const m = mesh as THREE.Mesh | null;
    const geometry = m?.geometry;
    const raw = extras.anchors as Record<string, [number, number, number]> | undefined;
    if (!geometry?.index || !geometry.attributes.normal || !geometry.attributes._limb || !raw || ANCHORS.some((a) => !raw[a])) {
      throw new Error(`${MODEL_URL[gender]}: not a mannequin export (missing normals, _limb or anchors)`);
    }
    geometry.userData.shared = true; // cached: never disposed with a scene
    const at = Object.fromEntries(ANCHORS.map((a) => [a, new THREE.Vector3(...raw[a])])) as Record<Anchor, THREE.Vector3>;
    return { geometry, pos: geometry.attributes.position.array, nrm: geometry.attributes.normal.array, limb: geometry.attributes._limb.array, index: geometry.index.array, at };
  });
  p.catch(() => bodies.delete(gender)); // let a later visit try again
  bodies.set(gender, p);
  return p;
}

// ---------------------------------------------------------------- measuring the body

interface Extent { minX: number; maxX: number; minZ: number; maxZ: number; n: number }
/** Horizontal extent of the vertices that pass `keep`. */
function extent(b: Body, keep: (i: number) => boolean): Extent {
  const e = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, n: 0 };
  for (let i = 0; i < b.pos.length / 3; i++) {
    if (!keep(i)) continue;
    const x = b.pos[i * 3], z = b.pos[i * 3 + 2];
    e.minX = Math.min(e.minX, x); e.maxX = Math.max(e.maxX, x); e.minZ = Math.min(e.minZ, z); e.maxZ = Math.max(e.maxZ, z); e.n++;
  }
  return e;
}
const y = (b: Body, i: number) => b.pos[i * 3 + 1];
const arm = (b: Body, i: number) => b.limb[i * 4];
const armPos = (b: Body, i: number) => b.limb[i * 4 + 1];
const leg = (b: Body, i: number) => b.limb[i * 4 + 2];
const legPos = (b: Body, i: number) => b.limb[i * 4 + 3];
/** Torso-and-head vertices within `h` of height `at`. */
const slice = (b: Body, at: number, h = 0.012) => extent(b, (i) => arm(b, i) < 0.2 && leg(b, i) < 0.5 && Math.abs(y(b, i) - at) < h);

// ---------------------------------------------------------------- garments cut from the body

/**
 * Clip triangles at the zero contour of the garment, then offset along the body normals.
 * UVs: the photo is projected from the front over [x0, x1] × [y0, y1] with a separate back panel.
 */
function shell(b: Body, distance: (i: number) => number, offset: number, box: Box, back: boolean) {
  const map = new Int32Array(b.pos.length / 3).fill(-1);
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  const margin = Float32Array.from(map, (_, i) => distance(i));
  const vert = (i: number, j = i) => {
    if (i === j && map[i] >= 0) return map[i];
    const index = pos.length / 3;
    if (i === j) map[i] = index;
    const ratio = i === j ? 0 : margin[i] / (margin[i] - margin[j]);
    for (let axis = 0; axis < 3; axis++) {
      const from = 3 * i + axis, to = 3 * j + axis;
      const normal = THREE.MathUtils.lerp(b.nrm[from], b.nrm[to], ratio);
      nrm.push(normal);
      pos.push(THREE.MathUtils.lerp(b.pos[from], b.pos[to], ratio) + offset * normal);
    }
    const u = (pos[index * 3] - box.x0) / (box.x1 - box.x0);
    uv.push(back ? 1 - u : u, (pos[index * 3 + 1] - box.y0) / (box.y1 - box.y0));
    return index;
  };
  for (let t = 0; t < b.index.length; t += 3) {
    const [a, c, d] = [b.index[t], b.index[t + 1], b.index[t + 2]];
    const facingBack = b.nrm[a * 3 + 2] + b.nrm[c * 3 + 2] + b.nrm[d * 3 + 2] < 0;
    if (facingBack !== back) continue;
    if (margin[a] >= 0 && margin[c] >= 0 && margin[d] >= 0) {
      idx.push(vert(a), vert(c), vert(d));
      continue;
    }
    if (margin[a] < 0 && margin[c] < 0 && margin[d] < 0) continue;
    // A cut triangle leaves either a triangle or a quad. Keep the original winding.
    const corners = [a, c, d], polygon: number[] = [];
    for (let i = 0; i < 3; i++) {
      const from = corners[i], to = corners[(i + 1) % 3];
      if (margin[from] >= 0) polygon.push(vert(from));
      if (margin[from] * margin[to] < 0) polygon.push(vert(from, to));
    }
    for (let i = 2; i < polygon.length; i++) idx.push(polygon[0], polygon[i - 1], polygon[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

type Box = { x0: number; x1: number; y0: number; y1: number };

export function buildFigure(body: Body, top: Piece | undefined, bottom: Piece | undefined, redraw: () => void, failed: () => void) {
  const figure = new THREE.Group();
  const { at } = body;
  figure.add(new THREE.Mesh(body.geometry, new THREE.MeshStandardMaterial({ color: "#e8ded1", roughness: 0.48 })));
  // Neutral separates keep the mannequin dressed while either slot is empty.
  for (const isTop of [true, false]) {
    const piece = isTop ? top : bottom;
    const cross = slice(body, isTop ? at.chest.y - 0.12 : at.hips.y, 0.03);
    const width = Math.max(Math.abs(cross.minX), cross.maxX) * 1.08;
    const box = { x0: -width, x1: width, y0: isTop ? at.hips.y - 0.06 : at.ankleL.y, y1: isTop ? at.neck.y + 0.012 : at.hips.y + 0.075 };
    const end = piece?.sleeve === "Sleeveless" ? -1 : piece?.sleeve === "Three-quarter" ? 1.4 :
      piece?.sleeve === "Long" || (!piece?.sleeve && piece?.garment === "Shirt") ? 1.96 : 0.55;
    const distance = (i: number) => {
      if (arm(body, i) > 0.5) return isTop ? (end - armPos(body, i)) * 0.3 : -0.05;
      if (isTop) return Math.min(y(body, i) - box.y0, box.y1 - y(body, i));
      return Math.min(box.y1 - y(body, i), leg(body, i) < 0.5 ? 1 : (1.93 - legPos(body, i)) * 0.4);
    };
    for (const back of [false, true]) {
      const geometry = shell(body, distance, isTop ? 0.012 : 0.007, box, back);
      const material = new THREE.MeshStandardMaterial({ color: isTop ? "#b2bbc6" : "#35445a", roughness: 0.85 });
      figure.add(new THREE.Mesh(geometry, material));
      const url = back ? piece?.back : piece?.front;
      if (!url) continue;
      let disposed = false;
      material.addEventListener("dispose", () => { disposed = true; material.map?.dispose(); });
      photoTexture(url, isTop ? "panel" : "garment").then(texture => {
        if (disposed) { texture?.dispose(); return; }
        if (!texture) { failed(); return; }
        material.map = texture;
        material.color.set("#ffffff");
        material.needsUpdate = true;
        redraw();
      });
    }
  }
  return figure;
}

export function disposeFigure(figure: THREE.Group) {
  for (const mesh of figure.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
