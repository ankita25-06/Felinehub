import * as THREE from "three";

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- procedural fuzzy fur texture ---------- */
function makeFurTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 145;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

const put = (parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], shadow = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = shadow;
  parent.add(m);
  return m;
};

const curveTube = (pts, r, mat, seg = 20) => {
  const curve = pts.length === 3 ? new THREE.QuadraticBezierCurve3(...pts) : new THREE.CatmullRomCurve3(pts);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 8, false), mat);
};

/* ---------- the cat, built to match the reference picture ---------- */
export function buildCat() {
  const fur = new THREE.MeshStandardMaterial({ color: 0xf5e6b9, roughness: 1, bumpMap: makeFurTexture(), bumpScale: 2 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xee9a8c, roughness: 0.85 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf2b4c2, roughness: 1 });
  const ink = new THREE.MeshStandardMaterial({ color: 0x2a1b1d, roughness: 0.6 });
  const whiskerMat = new THREE.MeshStandardMaterial({ color: 0x4a3433, roughness: 0.7 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xb4544c, roughness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9a4b, roughness: 0.6 });

  const root = new THREE.Group();

  /* body (pear shaped) + haunches + hind paws */
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const profile = new THREE.SplineCurve([
    new THREE.Vector2(0.001, 0.02),
    new THREE.Vector2(0.7, 0.04),
    new THREE.Vector2(0.92, 0.4),
    new THREE.Vector2(0.85, 0.95),
    new THREE.Vector2(0.62, 1.45),
    new THREE.Vector2(0.52, 1.8),
    new THREE.Vector2(0.001, 1.95),
  ]).getPoints(40);
  put(bodyGroup, new THREE.LatheGeometry(profile, 48), fur);
  for (const s of [-1, 1]) {
    put(bodyGroup, new THREE.SphereGeometry(0.6, 32, 24), fur, [s * 0.62, 0.6, -0.05], [0.85, 1, 1.1]);
    put(bodyGroup, new THREE.SphereGeometry(0.26, 24, 16), fur, [s * 0.95, 0.12, 0.35], [1, 0.55, 1.4]);
  }

  /* front legs (pivot at shoulder so they can swat) */
  const paws = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.33, 1.05, 0.55);
    put(pivot, new THREE.CapsuleGeometry(0.27, 0.6, 8, 20), fur, [0, -0.57, 0]);
    put(pivot, new THREE.SphereGeometry(0.3, 24, 16), fur, [0, -0.93, 0.15], [1.05, 0.6, 1.3]);
    root.add(pivot);
    paws.push(pivot);
  }

  /* tail */
  const tail = new THREE.Group();
  tail.position.set(0, 0.35, -0.7);
  const tailMesh = curveTube([V(0, 0, 0), V(0.4, 0, -0.35), V(0.95, 0.05, -0.1), V(1.05, 0.45, 0.35)], 0.15, fur, 32);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  put(tail, new THREE.SphereGeometry(0.15, 16, 12), fur, [1.05, 0.45, 0.35]);
  root.add(tail);

  /* head */
  const head = new THREE.Group();
  head.position.set(0, 2.3, 0);
  root.add(head);
  put(head, new THREE.SphereGeometry(1, 48, 32), fur, [0, 0, 0], [1.18, 0.98, 1]);

  const ears = [];
  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(s * 0.78, 0.72, 0);
    put(ear, new THREE.ConeGeometry(0.42, 0.85, 24), fur, [0, 0.38, 0], [1, 1, 0.5]);
    put(ear, new THREE.ConeGeometry(0.3, 0.66, 24), pink, [0, 0.3, 0.1], [1, 1, 0.4], [0, 0, 0], false);
    if (s === -1) {
      const leaf = new THREE.Group();
      leaf.position.set(0.08, 0.45, 0.25);
      const leafGeo = new THREE.SphereGeometry(0.12, 16, 12);
      put(leaf, leafGeo, leafMat, [0.12, 0.1, 0], [1.9, 0.6, 0.25], [0, 0, 0.9], false);
      put(leaf, leafGeo, leafMat, [-0.12, 0.02, 0], [1.9, 0.6, 0.25], [0, 0, 2.7], false);
      ear.add(leaf);
    }
    head.add(ear);
    ears.push(ear);
  }

  /* happy closed eyes with lashes */
  const eyes = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.add(curveTube([V(-0.15, -0.05, 0), V(0, 0.17, 0), V(0.15, -0.05, 0)], 0.022, ink));
    g.add(curveTube([V(s * 0.14, -0.03, 0), V(s * 0.2, -0.02, 0), V(s * 0.235, 0.04, 0)], 0.014, ink, 8));
    g.add(curveTube([V(s * 0.13, -0.045, 0), V(s * 0.2, -0.06, 0), V(s * 0.24, -0.03, 0)], 0.014, ink, 8));
    g.position.set(s * 0.42, 0.1, 0.94);
    g.rotation.y = s * 0.45;
    head.add(g);
    eyes.push(g);
  }

  /* cheeks */
  for (const s of [-1, 1]) {
    put(head, new THREE.SphereGeometry(0.23, 24, 16), cheekMat, [s * 0.62, -0.14, 0.83], [1, 1, 0.25], [0, s * 0.65, 0], false);
  }

  /* nose + mouth */
  put(head, new THREE.SphereGeometry(0.075, 16, 12), noseMat, [0, -0.1, 0.97], [1.3, 0.95, 0.8], [0, 0, 0], false);
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.2, 0.965);
  mouth.add(curveTube([V(0, 0.04, 0), V(0, 0.02, 0), V(0, 0, 0)], 0.014, ink, 6));
  mouth.add(curveTube([V(0, 0, 0), V(-0.1, -0.17, 0), V(-0.2, 0.02, 0)], 0.014, ink, 12));
  mouth.add(curveTube([V(0, 0, 0), V(0.1, -0.17, 0), V(0.2, 0.02, 0)], 0.014, ink, 12));
  head.add(mouth);

  /* whiskers */
  for (const s of [-1, 1]) {
    head.add(curveTube([V(s * 0.85, -0.08, 0.68), V(s * 1.4, 0.03, 0.7), V(s * 1.95, -0.02, 0.55)], 0.008, whiskerMat, 12));
    head.add(curveTube([V(s * 0.85, -0.2, 0.66), V(s * 1.4, -0.3, 0.7), V(s * 1.85, -0.55, 0.5)], 0.008, whiskerMat, 12));
  }

  return { root, bodyGroup, head, ears, eyes, tail, paws };
}


export function buildBowl() {
  const group = new THREE.Group();
  put(group, new THREE.CylinderGeometry(0.55, 0.36, 0.32, 40), new THREE.MeshStandardMaterial({ color: 0xc8d9e6, roughness: 0.5 }), [0, 0.16, 0]);
  const kibble = new THREE.Group();
  const kMat = new THREE.MeshStandardMaterial({ color: 0xc98b5a, roughness: 0.8 });
  const kGeo = new THREE.SphereGeometry(0.075, 10, 8);
  for (let i = 0; i < 16; i++) {
    const ang = Math.random() * TAU;
    const r = Math.random() * 0.36;
    put(kibble, kGeo, kMat, [Math.cos(ang) * r, 0.34 + Math.random() * 0.08, Math.sin(ang) * r], [1, 0.8, 1], [0, 0, 0], false);
  }
  group.add(kibble);
  return { group, kibble };
}