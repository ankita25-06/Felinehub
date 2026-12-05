import * as THREE from 'three';
import SPEC from './catRig.json';
import POSE_DATA from './catPoses.json';

/* ------------------------------------------------------------------ *
 *  helpers
 * ------------------------------------------------------------------ */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
export const angleDelta = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export const getPose = (name) => ({ ...POSE_DATA.default, ...(POSE_DATA.poses[name] || {}) });


/* ------------------------------------------------------------------ *
 *  cosy "Heartopia"-style tabby: cream-white body, soft taupe tabby
 *  saddle with stripes on the back, striped forehead, white muzzle /
 *  chest / paws and a fluffy orange-brown ringed tail
 * ------------------------------------------------------------------ */
const hash3 = (x, y, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const vnoise = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const c = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(
    L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy),
    L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz
  );
};
const fbm = (x, y, z) => 0.65 * vnoise(x, y, z) + 0.35 * vnoise(x * 2.03 + 17, y * 2.03 + 17, z * 2.03 + 17);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// change these hex values to re-colour the cat
const FUR = {
  white: rgb(0xfdf8f1),   // chest, muzzle, paws
  cream: rgb(0xf4e8d9),   // soft shading on the white fur
  ginger: rgb(0xe0c9b0),  // light tan (tabby base)
  amber: rgb(0xc2a48b),   // taupe
  brown: rgb(0x8d6f5d),   // tabby stripes
  dark: rgb(0x5f4a3f),    // tail rings / tail tip
  orange: rgb(0xd9a070),  // warm orange-brown of the tail
};

/** colour of the fur at a point of the rig in its rest pose (x lateral, y up, z forward) */
function furColor(part, x, y, z, hc) {
  const n1 = fbm(x * 1.7 + 3.1, y * 1.7 + 1.3, z * 1.7 + 7.7);
  const n2 = fbm(x * 5 + 11, y * 5 + 5, z * 5 + 2);
  const base = mixc(FUR.white, FUR.cream, n2 * 0.35);
  if (part === 'tuft' || part === 'white') return base;
  if (part === 'torso' || part === 'haunch') {
    // mostly white underneath, a tabby "saddle" on the back
    const chest = sstep(1.35, 1.85, z) * (1 - sstep(0.3, 0.7, y));
    const m = n1 * 0.5 + 0.1 + y * 0.9 - chest + (part === 'haunch' && Math.abs(x) > 0.45 ? 0.1 : 0);
    const o = sstep(0.55, 0.68, m);
    const s = sstep(0.62, 0.82, Math.sin(z * 11 + n2 * 4 + x * 3) * 0.5 + 0.5);
    let patch = mixc(FUR.ginger, FUR.brown, s * 0.75);
    patch = mixc(patch, FUR.amber, n2 * 0.25);
    return mixc(base, patch, o);
  }
  if (part === 'hindUp') {
    const m = sstep(-0.8, -0.4, y) * (0.55 + 0.7 * n1);
    return mixc(base, mixc(FUR.ginger, FUR.amber, n2 * 0.4), sstep(0.35, 0.5, m));
  }
  if (part === 'tail') {
    const u = clamp((0.02 - z) / 1.35, 0, 1);
    let c = mixc(FUR.orange, FUR.brown, sstep(0.1, 1, u) * 0.7);
    const ring = Math.sin(u * 26 + n2 * 2) * 0.5 + 0.5;
    c = mixc(c, FUR.dark, sstep(0.72, 0.92, ring) * 0.55);
    return mixc(c, FUR.dark, sstep(0.9, 1, u) * 0.45);
  }
  const hx = x - hc.x, hy = y - hc.y, hz = z - hc.z;
  if (part === 'ear') {
    return mixc(base, mixc(FUR.ginger, FUR.amber, n2 * 0.4), sstep(1.05, 1.55, hy) * 0.6);
  }
  if (part === 'head') {
    const ey = hy / 0.93, ez = hz / 1.02;
    const top = ey * 0.9 + 0.25 * (n1 - 0.5) - 0.35 * Math.max(ez - 0.2, 0) * (1 - sstep(0.55, 0.9, ey));
    const o = sstep(0.2, 0.36, top);
    let st = 0;
    if (ey > 0.2 && ez > 0.1 && Math.abs(hx) >= 0.1) {
      st = sstep(0.8, 0.93, Math.abs(Math.sin(hx * 13 + n2 * 1.5))) * sstep(0.25, 0.5, ey);
    }
    const patch = mixc(mixc(FUR.ginger, FUR.amber, n2 * 0.3), FUR.brown, st * 0.75);
    return mixc(base, patch, o * 0.9);
  }
  return base;
}

const partOf = (node, sh) => {
  if (sh.paint === 'tuft') return 'tuft';
  if (node === 'torso') return 'torso';
  if (node.startsWith('haunch')) return 'haunch';
  if (node.startsWith('tail')) return 'tail';
  if (node === 'head') return 'head';
  if (node.startsWith('ear')) return 'ear';
  if (node.endsWith('_hip') && node[0] === 'H') return 'hindUp';
  return 'white';
};
const FLUFF = { torso: 0.035, haunch: 0.03, tail: 0.05, head: 0.025, white: 0.02, hindUp: 0.02, ear: 0, tuft: 0 };

/** bake the fur pattern into vertex colours and roughen the silhouette a little */
function paintFur(mesh, part, hc) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const amp = FLUFF[part] || 0;
  const disp = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const c = furColor(part, v.x, v.y, v.z, hc);
    colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
    disp.push(amp ? (fbm(v.x * 8, v.y * 8, v.z * 8) - 0.5) * 2 * amp : 0);
  }
  if (amp) {
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * disp[i], pos.getY(i) + nor.getY(i) * disp[i], pos.getZ(i) + nor.getZ(i) * disp[i]);
    }
    pos.needsUpdate = true;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function makeFurTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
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

function geometryFor(sh) {
  switch (sh.t) {
    case 'sphere': return new THREE.SphereGeometry(sh.r, 32, 24);
    case 'capsule': return new THREE.CapsuleGeometry(sh.r, sh.len, 6, 16);
    case 'cone': return new THREE.ConeGeometry(sh.r, sh.h, 24);
    case 'cyl': return new THREE.CylinderGeometry(sh.rt, sh.rb, sh.h, 16);
    case 'lathe': {
      const pts = new THREE.SplineCurve(sh.profile.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(40);
      return new THREE.LatheGeometry(pts, 48);
    }
    case 'tube': {
      const v = sh.pts.map((p) => new THREE.Vector3(...p));
      const curve = v.length === 3 ? new THREE.QuadraticBezierCurve3(v[0], v[1], v[2]) : new THREE.CatmullRomCurve3(v);
      return new THREE.TubeGeometry(curve, sh.seg, sh.r, 8, false);
    }
    default: throw new Error('unknown shape ' + sh.t);
  }
}

/* ------------------------------------------------------------------ *
 *  the cat rig: a jointed skeleton (spine, 4 two-bone legs, 3-bone
 *  tail, neck + head).  Every behaviour is just a set of joint angles.
 * ------------------------------------------------------------------ */
export function createCat() {
  const M = {
    fur: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, bumpMap: makeFurTexture(), bumpScale: 2 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xf2a7ad, roughness: 0.85 }),   // inside of the ears
    cheek: new THREE.MeshStandardMaterial({ color: 0xf8b9bc, roughness: 1 }),     // blush
    ink: new THREE.MeshStandardMaterial({ color: 0x3b2523, roughness: 0.6 }),     // mouth + closed-eye lines
    whisker: new THREE.MeshStandardMaterial({ color: 0xfaf6f0, roughness: 0.7 }),
    nose: new THREE.MeshStandardMaterial({ color: 0xeb8a98, roughness: 0.5 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x3f9a4b, roughness: 0.6 }),
    tongue: new THREE.MeshStandardMaterial({ color: 0xf07885, roughness: 0.6 }),
    eyeRim: new THREE.MeshStandardMaterial({ color: 0x120d0c, roughness: 0.4 }),     // dark edge of the eye
    iris: new THREE.MeshStandardMaterial({ color: 0x1d1413, roughness: 0.3 }),     // near-black layer
    iris2: new THREE.MeshStandardMaterial({ color: 0x33241f, roughness: 0.3 }),    // soft warm glow at the bottom of the eye
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x0a0707, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }), // big glossy black eye
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),                       // sparkle highlights
  };

  const root = new THREE.Group();
  const nodes = { root };
  const furMeshes = [];
  for (const nd of SPEC.nodes) {
    const g = new THREE.Group();
    g.name = nd.name;
    g.rotation.order = nd.order;
    g.position.set(...nd.pos);
    g.rotation.set(...nd.rot);
    g.scale.set(...nd.scale);
    nodes[nd.parent].add(g);
    nodes[nd.name] = g;
    for (const sh of nd.shapes) {
      const mesh = new THREE.Mesh(geometryFor(sh), M[sh.m]);
      if (sh.pos) mesh.position.set(...sh.pos);
      if (sh.rot) mesh.rotation.set(...sh.rot);
      if (sh.scale) mesh.scale.set(...sh.scale);
      mesh.castShadow = sh.shadow !== false;
      g.add(mesh);
      if (sh.m === 'fur') furMeshes.push({ mesh, part: partOf(nd.name, sh) });
    }
  }

  // paint the tabby pattern in the rest pose, before any joint moves
  root.updateMatrixWorld(true);
  const headRest = nodes.head.getWorldPosition(new THREE.Vector3());
  for (const f of furMeshes) paintFur(f.mesh, f.part, headRest);

  const anchors = SPEC.anchors.map(([name, pos, r, key]) => ({
    node: nodes[name],
    local: new THREE.Vector3(...pos),
    r,
    sz: key === 'sz',
  }));

  const qHead = new THREE.Quaternion();
  const eHead = new THREE.Euler(0, 0, 0, 'YXZ');
  const v3 = new THREE.Vector3();

  /** write a pose (joint angles) onto the skeleton */
  function apply(p) {
    nodes.hub.rotation.set(p.hubPitch, p.hubYaw, p.hubRoll);
    nodes.hub.position.z = p.hubZ;
    nodes.torso.scale.set(p.sx, p.sl, p.sz);
    for (const k of ['FN', 'FP', 'HN', 'HP']) {
      const splay = k[0] === 'F' ? p.splayF : p.splayH;
      nodes[k + '_hip'].rotation.set(p[k + '_h'], 0, (k[1] === 'N' ? -1 : 1) * splay);
      nodes[k + '_knee'].rotation.set(p[k + '_k'], 0, 0);
      nodes[k + '_paw'].rotation.set(p[k + '_p'], 0, 0);
    }
    nodes.tail1.rotation.set(p.t1, p.ty, 0);
    nodes.tail2.rotation.set(p.t2, p.ty2, 0);
    nodes.tail3.rotation.set(p.t3, p.ty3, 0);
    // head orientation is given relative to the world (root), so it stays
    // level when the body rolls or pitches
    eHead.set(p.hp, p.hy, p.hr, 'YXZ');
    qHead.setFromEuler(eHead);
    nodes.neck.quaternion.copy(nodes.hub.quaternion).invert().multiply(qHead);
    nodes.head.position.set(0, p.hUp, p.hFwd);
    nodes.earN.rotation.z = p.eN;
    nodes.earP.rotation.z = p.eP;
    // eye: 1 = big open eyes, 0 = closed (sleeping, lid line curves down),
    // -1 = happy closed (lid line curves up, like  ^ ^ )
    const open = clamp(p.eye, 0, 1);
    const lid = p.eye >= 0 ? -1 : clamp(-1 + 2 * -p.eye, -1, 1);
    for (const e of ['N', 'P']) {
      nodes['eyeball' + e].scale.y = Math.max(open, 0.04);
      nodes['eyeball' + e].visible = open > 0.05;
      nodes['lid' + e].scale.y = (1 - open) * lid;
    }
    nodes.tongue.scale.setScalar(Math.max(p.tongue, 0.001));
  }

  /** lowest point of the body in root space, so the cat always rests on the floor */
  function groundOffset(p) {
    nodes.body.position.y = 0;
    root.updateMatrixWorld(true);
    let mn = Infinity;
    for (const a of anchors) {
      v3.copy(a.local);
      a.node.localToWorld(v3);
      root.worldToLocal(v3);
      const low = v3.y - (a.sz ? a.r * p.sz : a.r);
      if (low < mn) mn = low;
    }
    return -mn;
  }

  return { root, nodes, apply, groundOffset };
}

export function createBowl() {
  const group = new THREE.Group();
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.36, 0.32, 40),
    new THREE.MeshStandardMaterial({ color: 0xc8d9e6, roughness: 0.5 })
  );
  bowl.position.y = 0.16;
  bowl.castShadow = true;
  group.add(bowl);
  const kibble = new THREE.Group();
  const kMat = new THREE.MeshStandardMaterial({ color: 0xc98b5a, roughness: 0.8 });
  const kGeo = new THREE.SphereGeometry(0.075, 10, 8);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU;
    const r = Math.random() * 0.36;
    const k = new THREE.Mesh(kGeo, kMat);
    k.position.set(Math.cos(a) * r, 0.34 + Math.random() * 0.08, Math.sin(a) * r);
    k.scale.set(1, 0.8, 1);
    kibble.add(k);
  }
  group.add(kibble);
  return { group, kibble };
}

/* ------------------------------------------------------------------ *
 *  behaviour: a small state machine that drives the rig
 *
 *  loops:     idle (sitting), walk, sleep
 *  one-shots: pounce, jump, eat, wake, happy, back (belly-up),
 *             groom (licks paw), spin (revolves chasing its tail)
 * ------------------------------------------------------------------ */
const DUR = { pounce: 1.0, jump: 1.15, eat: 4.2, wake: 1.5, happy: 0.9, back: 4.8, groom: 3.4, spin: 3.2 };
const SIDE_YAW = 1.35; // 3/4 side view when walking sideways

export class CatActor {
  /**
   * @param cat       result of createCat()
   * @param opts.ambient  let her groom / spin by herself now and then
   */
  constructor(cat, { ambient = true } = {}) {
    this.cat = cat;
    this.ambient = ambient;
    this.p = getPose('sit');
    this.t = 0;
    this.state = { name: 'idle', t: 0, dur: Infinity, opt: {} };
    this.asleep = false;
    this.dir = 1;
    this.yaw = 0;
    this.spinYaw = 0;
    this.phase = 0;
    this.air = 0;
    this.idleT = 0;
    this.nextAmbient = 8 + Math.random() * 8;
    this.twAt = 3;
    this.twStart = -9;
    this.twSide = 0;
    this.blinkAt = 2;
    this.blinkStart = -9;
    this._hit = false;
    this.onEvent = null; // (type, name) => void   types: 'done', 'hit'
  }

  get busy() { return this.state.dur !== Infinity; }
  get canMove() { return !this.asleep && !this.busy; }
  get name() { return this.state.name; }

  _set(name, dur, opt = {}) {
    this.state = { name, t: 0, dur, opt };
    this._hit = false;
  }
  _emit(type, name) { if (this.onEvent) this.onEvent(type, name); }

  play(name, opt = {}) {
    if (this.asleep) return false;
    if (opt.dir) this.dir = opt.dir;
    this._set(name, DUR[name], opt);
    return true;
  }
  sleep() {
    this.asleep = true;
    this._set('sleep', Infinity);
  }
  wake() {
    if (!this.asleep) return;
    this.asleep = false;
    this._set('wake', DUR.wake);
  }
  /** extra wiggle while she is on her back */
  boost() { if (this.state.name === 'back') this.state.opt.boost = 1; }

  _finish(st) {
    if (st.name === 'spin') this.spinYaw = 0;
    if (st.name === 'jump') this.spinYaw = 0;
    this._set('idle', Infinity);
    this.idleT = 0;
    this._emit('done', st.name);
  }

  _walkPose(phi, base = 'stand') {
    const p = getPose(base);
    const offs = { FN: 0, HP: 0, FP: Math.PI, HN: Math.PI }; // diagonal pairs
    for (const k of Object.keys(offs)) {
      const front = k[0] === 'F';
      const A = front ? 0.55 : 0.5;
      const s = Math.sin(phi + offs[k]);
      const c = Math.cos(phi + offs[k]);
      const hip = A * s;
      const knee = (front ? 0.1 : 0.2) + 0.95 * Math.max(0, -c); // lift in the swing phase
      p[k + '_h'] = hip;
      p[k + '_k'] = knee;
      p[k + '_p'] = -(hip + knee) * 0.8;
    }
    p.hubRoll = 0.05 * Math.sin(phi);
    p.hubYaw = 0.06 * Math.cos(phi);
    p.hp = -0.15 + 0.03 * Math.sin(2 * phi);
    p.t1 = 1.2 + 0.1 * Math.sin(phi);
    p.ty = 0.25 * Math.sin(phi * 0.5);
    p.ty2 = 0.2 * Math.sin(phi * 0.5 - 0.8);
    return p;
  }

  /** mirror the left/right parts of a pose (sign = +1 keeps it, -1 flips it) */
  _mirror(p, sign) {
    for (const k of ['hy', 'hr', 'ty', 'ty2', 'ty3']) p[k] *= sign;
    return p;
  }

  /**
   * @param dt   seconds since last frame
   * @param ctx  { moving, speed, heading, lookX, lookY }
   *   moving   is the host moving her this frame
   *   speed    movement speed in px/frame (sets her step rate)
   *   heading  yaw she should face while moving (0 = toward camera, PI = away)
   *   lookX/Y  -1..1, where she looks
   */
  update(dt, ctx = {}) {
    const { moving = false, speed = 0, heading = null, lookX = 0, lookY = 0 } = ctx;
    this.t += dt;
    let st = this.state;
    if (st.dur !== Infinity) {
      st.t += dt;
      if (st.t >= st.dur) {
        this._finish(st);
        st = this.state;
      }
    }

    // idle <-> walk
    if (!this.asleep && !this.busy) {
      if (moving && st.name !== 'walk') { this._set('walk', Infinity); st = this.state; }
      else if (!moving && st.name === 'walk') { this._set('idle', Infinity); st = this.state; }
    }

    // she sometimes grooms or chases her tail on her own
    if (st.name === 'idle' && !this.asleep) {
      this.idleT += dt;
      if (this.ambient && this.idleT > this.nextAmbient) {
        this.idleT = 0;
        this.nextAmbient = 8 + Math.random() * 8;
        if (Math.random() < 0.55) this.play('groom');
        else this.play('spin', { side: Math.random() < 0.5 ? -1 : 1, turns: 1 + (Math.random() < 0.4 ? 1 : 0) });
        st = this.state;
      }
    } else if (st.name !== 'idle') this.idleT = 0;

    const n = st.name;
    const t = st.t;
    const pr = st.dur === Infinity ? 0 : t / st.dur;
    const dir = this.dir;
    let tp;
    let lam = 10;
    let yawT = this.yaw;
    let air = 0;

    switch (n) {
      case 'walk': {
        this.phase += dt * (5 + speed * 1.4);
        tp = this._walkPose(this.phase);
        tp.hy = clamp(lookX, -1, 1) * 0.2;
        lam = 28;
        if (heading !== null) {
          yawT = heading;
          if (Math.abs(Math.sin(heading)) > 0.5) this.dir = Math.sign(Math.sin(heading));
        } else yawT = dir * SIDE_YAW;
        break;
      }
      case 'sleep': {
        tp = this._mirror(getPose('sleep'), -dir);
        tp.eye = 0; // eyes closed, lid line curves down  ︶
        yawT = dir * 1.1;
        lam = 6;
        break;
      }
      case 'wake': {
        if (pr < 0.55) {
          tp = getPose('crouch'); // stretch with the bum in the air
          tp.hubPitch = 0.38; tp.FN_h = tp.FP_h = -1.4; tp.FN_k = tp.FP_k = 0.1;
          tp.eye = pr < 0.35 ? 0 : 1; // still sleepy at first
        } else {
          tp = getPose('sit');
          air = Math.sin(((pr - 0.55) / 0.45) * Math.PI) * 0.5;
        }
        yawT = dir * 0.9;
        break;
      }
      case 'happy': {
        tp = getPose('sit');
        tp.eye = -1; // happy eyes
        tp.hr = Math.sin(pr * Math.PI * 4) * 0.22;
        tp.ty = 0.9 + Math.sin(t * 25) * 0.25;
        air = Math.sin(pr * Math.PI) * 0.35;
        break;
      }
      case 'pounce': {
        yawT = dir * SIDE_YAW;
        lam = 16;
        if (pr < 0.3) {
          tp = getPose('crouch');
          tp.hubYaw = Math.sin(t * 40) * 0.05; // bum wiggle before the leap
        } else if (pr < 0.65) {
          tp = getPose('leap');
          air = Math.sin(((pr - 0.3) / 0.35) * Math.PI) * 1.6;
        } else {
          tp = getPose('swat');
          tp.FN_h = -1.3 + Math.sin(((pr - 0.65) / 0.35) * Math.PI * 2) * 0.35;
          if (!this._hit) { this._hit = true; this._emit('hit', 'pounce'); }
        }
        break;
      }
      case 'jump': {
        lam = 16;
        if (pr < 0.2) {
          tp = getPose('crouch');
          tp.sz = 1 - (pr / 0.2) * 0.12;
        } else if (pr < 0.85) {
          const q = (pr - 0.2) / 0.65;
          tp = getPose('leap');
          air = Math.sin(q * Math.PI) * 2.3;
          this.spinYaw = easeInOut(q) * TAU;
        } else {
          tp = getPose('crouch');
          this.spinYaw = 0;
        }
        yawT = dir * 0.9;
        break;
      }
      case 'eat': {
        tp = getPose('eat');
        tp.hp = 0.85 + Math.sin(t * 10) * 0.1;
        yawT = dir * SIDE_YAW;
        break;
      }
      case 'groom': {
        tp = getPose('groom');
        tp.hp = 0.4 + Math.sin(t * 9) * 0.07;
        tp.FP_k = -1.6 + Math.sin(t * 9) * 0.15;
        tp.tongue = 0.5 + 0.5 * Math.sin(t * 9);
        tp.eye = -1; // content, happy closed eyes while she licks her paw
        yawT = 0;
        break;
      }
      case 'spin': {
        const side = st.opt.side || 1;
        const turns = st.opt.turns || 1;
        this.phase += dt * 9;
        tp = this._walkPose(this.phase);
        tp.hy = side * 1.0; // head leads toward the tail
        tp.t1 = 0.3; tp.ty = -side * 0.9; tp.ty2 = -side * 1.0; tp.ty3 = -side * 1.0;
        lam = 24;
        this.spinYaw = side * TAU * turns * easeInOut(pr);
        break;
      }
      case 'back': {
        tp = getPose('back');
        tp.eye = -1; // happy eyes while she rolls on her back
        if (pr > 0.15 && pr < 0.9) {
          const w = 1 + (st.opt.boost ? 0.5 : 0);
          tp.FN_h += Math.sin(t * 7) * 0.35 * w;
          tp.FP_h += Math.sin(t * 7 + 1.2) * 0.35 * w;
          tp.HN_k += Math.sin(t * 6 + 1) * 0.3 * w;
          tp.HP_k += Math.sin(t * 6 + 2) * 0.3 * w;
          tp.hr += Math.sin(t * 2) * 0.15;
        }
        if (pr > 0.9) tp = getPose('sit');
        yawT = dir * 0.9;
        lam = 6;
        break;
      }
      default: { // idle, sitting
        tp = getPose('sit');
        tp.hy = clamp(lookX, -1, 1) * 0.35;
        tp.hp += clamp(lookY, -1, 1) * 0.25;
        tp.hr = Math.sin(this.t * 0.7) * 0.04;
        yawT = clamp(lookX, -1, 1) * 0.5;
      }
    }

    // ears twitch now and then
    if (!this.asleep && this.t > this.twAt) {
      this.twStart = this.t;
      this.twAt = this.t + 3 + Math.random() * 4;
      this.twSide = Math.random() < 0.5 ? 0 : 1;
    }
    const tw = this.t - this.twStart;
    const twitch = tw < 0.3 ? Math.sin((tw / 0.3) * Math.PI * 3) * 0.15 : 0;

    // blend toward the target pose
    const p = this.p;
    for (const key in tp) p[key] = damp(p[key], tp[key], lam, dt);
    this.yaw += angleDelta(this.yaw, yawT) * (1 - Math.exp(-8 * dt));

    // breathing + twitch go on top
    const br = Math.sin(this.t * (this.asleep ? 1.3 : 2.2)) * (this.asleep ? 0.03 : 0.016);
    if (!this.asleep && this.t > this.blinkAt) {
      this.blinkStart = this.t;
      this.blinkAt = this.t + 2.5 + Math.random() * 3.5;
    }
    const out = { ...p };
    if (this.t - this.blinkStart < 0.14 && p.eye > 0.5) out.eye = 0; // blink
    out.sx *= 1 + br * 0.5;
    out.sz *= 1 + br;
    out.eN += this.twSide === 0 ? twitch : 0;
    out.eP -= this.twSide === 1 ? twitch : 0;

    this.cat.apply(out);
    this.cat.root.rotation.y = this.yaw + this.spinYaw;
    const lift = this.cat.groundOffset(out);
    this.cat.nodes.body.position.y = lift + air;
    this.air = air;
  }
}