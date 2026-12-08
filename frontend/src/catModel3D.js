import * as THREE from 'three';
import SPEC from './catRig.json';
import POSE_DATA from './catPoses.json';
import meshUrl from './catMesh.bin?url';
import bodyTexUrl from './catBody.jpg?url';
import tailTexUrl from './catTail.webp?url';

/*
 *  Cat model: "Munchkin Cat" by Nyilonelycompany
 *  https://sketchfab.com/3d-models/munchkin-cat-58873374a64d482ca1ad7130c2f7e586
 *  Licensed CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
 *  Modified: the mesh was re-aligned, rigged to a skeleton and its textures compressed.
 *  This adapted model (catMesh.bin, catBody.jpg, catTail.webp, catRig.json) is shared
 *  under the same CC BY-NC-SA 4.0 license.
 */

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

/* where the head sits on the neck at rest (matches the skeleton the skin was built on) */
const HEAD_REST = SPEC.nodes.find((n) => n.name === 'head').pos;

/* ------------------------------------------------------------------ *
 *  assets: one small binary (mesh + skin weights) and two textures
 * ------------------------------------------------------------------ */
let assetsPromise = null;
export function loadCat() {
  if (!assetsPromise) {
    const loader = new THREE.TextureLoader();
    const tex = (url) =>
      loader.loadAsync(url).then((t) => {
        t.flipY = false; // UVs follow the glTF convention
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
      });
    assetsPromise = Promise.all([fetch(meshUrl).then((r) => r.arrayBuffer()), tex(bodyTexUrl), tex(tailTexUrl)]).then(
      ([buf, bodyTex, tailTex]) => {
        const hdrLen = new DataView(buf).getUint32(0, true);
        const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hdrLen)));
        const base = 4 + hdrLen;
        const part = (k, Ctor, n) => new Ctor(buf, base + meta.offsets[k][0], n);
        const nV = meta.nV;
        const w8 = part('w4', Uint8Array, nV * 4);
        const skinW = new Float32Array(nV * 4);
        for (let i = 0; i < nV * 4; i++) skinW[i] = w8[i] / 255;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(part('pos', Float32Array, nV * 3)), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(part('nor', Float32Array, nV * 3)), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part('uv', Float32Array, nV * 2)), 2));
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(part('idx4', Uint8Array, nV * 4)), 4));
        geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinW, 4));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(part('faces', Uint16Array, meta.nF * 3)), 1));
        // the tail strands come first in the index list (own texture with transparency)
        geo.addGroup(0, meta.nTailF * 3, 0);
        geo.addGroup(meta.nTailF * 3, (meta.nF - meta.nTailF) * 3, 1);
        return { geometry: geo, bones: meta.bones, bodyTex, tailTex };
      }
    );
  }
  return assetsPromise;
}

function geometryFor(sh) {
  switch (sh.t) {
    case 'sphere': return new THREE.SphereGeometry(sh.r, 24, 18);
    case 'tube': {
      const v = sh.pts.map((p) => new THREE.Vector3(...p));
      const curve = v.length === 3 ? new THREE.QuadraticBezierCurve3(v[0], v[1], v[2]) : new THREE.CatmullRomCurve3(v);
      return new THREE.TubeGeometry(curve, sh.seg, sh.r, 6, false);
    }
    default: throw new Error('unknown shape ' + sh.t);
  }
}

/* ------------------------------------------------------------------ *
 *  the cat: skeleton + skinned, textured body + rigid face details
 *  (eyelids, whiskers, tongue).  Every behaviour is a set of joint
 *  angles written onto the skeleton.
 * ------------------------------------------------------------------ */
export function createCat(assets) {
  const M = {
    lid: new THREE.MeshStandardMaterial({ color: 0x1b1613, roughness: 0.9 }),
    lidline: new THREE.MeshStandardMaterial({ color: 0xc9b89c, roughness: 0.8 }),
    whisker: new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.6 }),
    tongue: new THREE.MeshStandardMaterial({ color: 0xe8707e, roughness: 0.5 }),
  };

  const root = new THREE.Group();
  const nodes = { root };
  for (const nd of SPEC.nodes) {
    const g = nd.bone ? new THREE.Bone() : new THREE.Group();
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
      g.add(mesh);
    }
  }

  // skinned body: group 0 = tail strands (cut-out), group 1 = the body
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(assets.bones.map((n) => nodes[n]));
  const bodyMat = new THREE.MeshStandardMaterial({ map: assets.bodyTex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  const tailMat = new THREE.MeshStandardMaterial({ map: assets.tailTex, roughness: 1, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  const skinned = new THREE.SkinnedMesh(assets.geometry, [tailMat, bodyMat]);
  skinned.frustumCulled = false;
  root.add(skinned);
  skinned.bind(skeleton, new THREE.Matrix4());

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
    nodes.torsoB.scale.set(p.sx, p.sz, p.sl); // squash and stretch: lateral, vertical, length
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
    nodes.head.position.set(HEAD_REST[0], HEAD_REST[1] + (p.hUp - 0.35) * 0.6, HEAD_REST[2] + (p.hFwd - 0.45) * 0.6);
    nodes.earN.rotation.z = p.eN;
    nodes.earP.rotation.z = p.eP;
    // eye: 1 = open, 0 = closed (sleeping, lid line curves down),
    // -1 = happy closed (lid line curves up).  The eyes are painted on the
    // texture, so closing them means pulling a lid over them.
    const open = clamp(p.eye, 0, 1);
    const sign = p.eye >= 0 ? -1 : clamp(-1 + 2 * -p.eye, -1, 1);
    for (const e of ['N', 'P']) {
      const sy = (1 - open) * sign; // negative = lid line curves down, positive = up
      nodes['lid' + e].scale.y = Math.abs(sy) < 0.001 ? 0.001 : sy;
      nodes['lid' + e].visible = 1 - open > 0.05;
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
    new THREE.CylinderGeometry(0.4, 0.27, 0.24, 40),
    new THREE.MeshStandardMaterial({ color: 0xc8d9e6, roughness: 0.5 })
  );
  bowl.position.y = 0.12;
  group.add(bowl);
  const kibble = new THREE.Group();
  const kMat = new THREE.MeshStandardMaterial({ color: 0xc98b5a, roughness: 0.8 });
  const kGeo = new THREE.SphereGeometry(0.055, 10, 8);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU;
    const r = Math.random() * 0.26;
    const k = new THREE.Mesh(kGeo, kMat);
    k.position.set(Math.cos(a) * r, 0.25 + Math.random() * 0.06, Math.sin(a) * r);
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