import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCat, buildBowl, clamp, damp, easeInOut, TAU } from './catModel3D';
import './PlayZone3D.css';

const BALL_R = 24;
const FLOOR_H = 18;
const CAM_DIST = 10.5;
const CAM_FOV = 32;
const CAT_UNITS_TALL = 3.9;

/**
 * Play area shown at the end of each page, now with the 3D cat.
 * - drag the toy and let go: it rolls and bounces, the cat chases and pounces
 * - tap anywhere in the arena to drop the toy there
 * - tap the cat to pet her, double-tap to put her to sleep, tap again to wake her
 * - Feed, Jump, Drop toy, Wool/Ball and Sleep buttons below the arena
 */
export default function PlayZone() {
  const zoneRef = useRef(null);
  const arenaRef = useRef(null);
  const ballRef = useRef(null);
  const hostRef = useRef(null);
  const zzzRef = useRef(null);
  const apiRef = useRef(null);

  const sim = useRef({
    bx: 300, by: 60, vx: 0, vy: 0,
    dragging: false, lastMoveT: 0,
    cx: 120, dir: 1, cooldown: 0,
    visible: false, rot: 0,
    time: 0, mode: 'awake', act: null, queued: null,
    walkPhase: 0, tailPhase: 0, twAt: 3, twStart: -9, twSide: 0,
  });

  const [pounces, setPounces] = useState(0);
  const [hearts, setHearts] = useState([]);
  const [sleeping, setSleeping] = useState(false);
  const [activity, setActivity] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toy, setToy] = useState('wool');
  const [msg, setMsg] = useState('Drag the toy and let go. The cat will chase it.');

  const spawnHeart = (x, y) => {
    const id = Math.random().toString(36).slice(2);
    setHearts((h) => [...h.slice(-6), { id, x, y }]);
    setTimeout(() => setHearts((h) => h.filter((i) => i.id !== id)), 1100);
  };

  useEffect(() => {
    const arena = arenaRef.current;
    const ball = ballRef.current;
    const host = hostRef.current;
    const zzz = zzzRef.current;
    const s = sim.current;
    if (!arena || !ball || !host) return undefined;

    /* ---------- visibility (also hides the background cat) ---------- */
    const io = new IntersectionObserver(
      ([entry]) => {
        s.visible = entry.isIntersecting;
        document.body.classList.toggle('playzone-active', entry.intersectionRatio > 0.3);
      },
      { threshold: [0, 0.3] }
    );
    io.observe(zoneRef.current);

    s.bx = arena.clientWidth * 0.7;
    s.by = 60;
    s.cx = arena.clientWidth * 0.25;

    /* ---------- three.js ---------- */
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(CAM_FOV, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff6f0, 0x567c8d, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 9, 6);
    scene.add(sun);
    const rim = new THREE.PointLight(0xc8d9e6, 50);
    rim.position.set(-5, 4, -4);
    scene.add(rim);

    const cat = buildCat();
    scene.add(cat.root);
    const bowl = buildBowl();
    bowl.group.visible = false;
    scene.add(bowl.group);
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(1.3, 32),
      new THREE.MeshBasicMaterial({ color: 0x2f4156, transparent: true, opacity: 0.3, depthWrite: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.01;
    scene.add(blob);

    const visH = 2 * CAM_DIST * Math.tan(THREE.MathUtils.degToRad(CAM_FOV / 2));
    const resize = () => {
      const w = arena.clientWidth || 1;
      const h = arena.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(arena);

    /* ---------- game actions ---------- */
    const startAct = (type, dur, extra = {}) => {
      s.act = { type, t0: s.time, dur, ...extra };
      setActivity(type);
    };
    const stopAct = () => {
      s.act = null;
      setActivity(null);
    };
    const geom = () => {
      const h = arena.clientHeight;
      const catH = clamp(h * 0.62, 130, 240);
      return { floor: h - FLOOR_H, catH, catSize: catH * 0.6 };
    };
    const api = {
      pet() {
        const { floor, catH } = geom();
        spawnHeart(s.cx, floor - catH * 0.85);
        setMsg('Purr purr purr.');
        if (!s.act) startAct('happy', 0.9);
      },
      jump() {
        api.ensureAwake(() => {
          setMsg('Boing!');
          startAct('jump', 1.15);
        });
      },
      feed() {
        api.ensureAwake(() => {
          setMsg('Crunch, crunch, crunch.');
          startAct('eat', 4.2);
        });
      },
      sleep() {
        stopAct();
        s.mode = 'sleep';
        setSleeping(true);
        setMsg('Shh, she is asleep. Tap her to wake her up.');
      },
      wake() {
        if (s.mode !== 'sleep') return;
        s.mode = 'awake';
        setSleeping(false);
        setMsg('Big stretch!');
        startAct('wake', 1.5);
      },
      toggleSleep() {
        if (s.mode === 'sleep') api.wake();
        else api.sleep();
      },
      dropToy() {
        api.ensureAwake(() => {
          const w = arena.clientWidth;
          s.dragging = false;
          s.bx = BALL_R + Math.random() * (w - BALL_R * 2);
          s.by = BALL_R;
          s.vx = (Math.random() - 0.5) * 8;
          s.vy = 0;
          setMsg('Here it comes!');
        });
      },
      ensureAwake(fn) {
        if (s.mode === 'sleep') {
          s.queued = fn;
          api.wake();
        } else fn();
      },
      /* returns true when the tap landed on the cat */
      tapAt(clientX, clientY) {
        const r = arena.getBoundingClientRect();
        const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        camera.updateMatrixWorld();
        ray.setFromCamera(ndc, camera);
        if (!ray.intersectObject(cat.root, true).length) return false;
        const now = performance.now();
        const isDouble = now - (s.lastTap || 0) < 320;
        s.lastTap = now;
        if (s.mode === 'sleep') {
          s.lastTap = 0;
          api.wake();
        } else if (s.act && s.act.type === 'wake') {
          s.lastTap = 0;
        } else if (isDouble) {
          s.lastTap = 0;
          api.sleep();
        } else api.pet();
        return true;
      },
    };
    apiRef.current = api;

    const finishAct = (a) => {
      stopAct();
      if (a.type === 'eat') {
        const { floor, catH } = geom();
        spawnHeart(s.cx, floor - catH * 0.85);
        setMsg('Full belly, happy cat.');
      } else if (a.type === 'wake') {
        if (s.queued) {
          const q = s.queued;
          s.queued = null;
          q();
        } else setMsg('Awake and ready to play!');
      }
    };

    /* ---------- loop ---------- */
    const V0 = { headRX: 0, headRY: 0, headRZ: 0, headDY: 0, headDZ: 0, lean: 0, sq: 0, eye: 1, tailAmp: 0.25, tailSpd: 1.6, earDroop: 0, faceY: 0, pawL: 0, pawR: 0, rootRY: 0 };
    const clock = new THREE.Clock();
    let raf = 0;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!s.visible) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      s.time += dt;
      const t = s.time;
      const w = arena.clientWidth;
      const h = arena.clientHeight;
      if (!w || !h) return;
      const { floor, catH, catSize } = geom();

      /* ---- ball physics (unchanged) ---- */
      if (!s.dragging) {
        s.vy += 0.45;
        s.bx += s.vx;
        s.by += s.vy;
        if (s.bx < BALL_R) { s.bx = BALL_R; s.vx *= -0.8; }
        if (s.bx > w - BALL_R) { s.bx = w - BALL_R; s.vx *= -0.8; }
        if (s.by < BALL_R) { s.by = BALL_R; s.vy *= -0.6; }
        if (s.by > floor - BALL_R) {
          s.by = floor - BALL_R;
          s.vy *= -0.65;
          if (Math.abs(s.vy) < 1) s.vy = 0;
        }
        if (s.by >= floor - BALL_R - 0.5) {
          s.vx *= 0.985;
          if (Math.abs(s.vx) < 0.05) s.vx = 0;
        }
        s.rot += s.vx * 3;
      }

      /* ---- act bookkeeping ---- */
      let act = s.act;
      let lt = act ? t - act.t0 : 0;
      if (act && lt >= act.dur) {
        finishAct(act);
        act = s.act;
        lt = act ? t - act.t0 : 0;
      }
      const free = s.mode === 'awake' && !act;

      /* ---- cat chases the toy ---- */
      const dx = s.bx - s.cx;
      const stopDist = s.dragging ? 110 : 20;
      let moving = false;
      let speed = 0;
      if (free && Math.abs(dx) > stopDist) {
        speed = Math.min(Math.abs(dx) * 0.04 + 1.2, 4.5);
        s.cx += speed * Math.sign(dx);
        s.dir = dx > 0 ? 1 : -1;
        moving = true;
      }
      s.cx = clamp(s.cx, catSize / 2, w - catSize / 2);

      s.cooldown = Math.max(0, s.cooldown - 1);
      if (free && !s.dragging && s.cooldown === 0 && Math.abs(s.bx - s.cx) < catSize * 0.55 && s.by > floor - 110) {
        s.cooldown = 70;
        s.vx = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
        s.vy = -(9 + Math.random() * 4);
        setPounces((p) => p + 1);
        spawnHeart(s.bx, s.by - 30);
        startAct('pounce', 0.45);
        act = s.act;
        lt = 0;
      }
      const p = act ? lt / act.dur : 0;

      /* ---- animation targets ---- */
      let hopY = 0, twirl = 0, sq = 0;
      let headRX = 0, headRY = Math.sin(t * 0.45) * 0.1, headRZ = Math.sin(t * 0.7) * 0.04;
      let headDY = 0, headDZ = 0, lean = 0, eye = 1, tailAmp = 0.25, tailSpd = 1.6, earDroop = 0;
      let pawL = 0, pawR = 0, faceY = 0;
      let breathAmp = 0.016, breathSpd = 2.2;

      if (s.mode === 'sleep') {
        eye = -1; headRX = 0.5; headRY = 0; headRZ = -0.22; headDY = -0.5; headDZ = 0.25; sq = 0.12;
        breathAmp = 0.03; breathSpd = 1.3; tailAmp = 0.08; tailSpd = 0.6; earDroop = 0.25;
      } else if (free) {
        faceY = moving ? s.dir * 0.85 : clamp(dx / 300, -1, 1) * 0.4;
        const headPxY = floor - catH * 0.59;
        headRX = clamp((s.by - headPxY) / 300, -0.3, 0.35);
        headRY = clamp(dx / 200, -1, 1) * 0.5 - faceY * 0.4;
        if (moving) {
          s.walkPhase += dt * (6 + speed * 1.5);
          hopY = Math.abs(Math.sin(s.walkPhase)) * 0.12;
          pawL = Math.sin(s.walkPhase) * 0.5;
          pawR = -Math.sin(s.walkPhase) * 0.5;
          tailAmp = 0.4; tailSpd = 4;
        }
      }

      if (act) {
        switch (act.type) {
          case 'pounce': {
            const w2 = Math.sin(p * Math.PI);
            hopY = w2 * 0.6; headRX = 0.35 * w2; pawL = pawR = -1.1 * w2; sq = 0.08 * w2;
            faceY = s.dir * 0.5; tailAmp = 0.6; tailSpd = 6;
            break;
          }
          case 'happy': {
            hopY = Math.sin(p * Math.PI) * 0.35;
            headRZ = Math.sin(p * Math.PI * 4) * 0.22;
            tailAmp = 0.5; tailSpd = 6;
            break;
          }
          case 'jump': {
            const a0 = 0.2, a1 = 0.85;
            if (p < a0) {
              sq = (p / a0) * 0.22; headDY = -0.1 * (p / a0);
            } else if (p < a1) {
              const q = (p - a0) / (a1 - a0);
              hopY = Math.sin(q * Math.PI) * 2.3;
              sq = -Math.sin(q * Math.PI) * 0.12;
              twirl = easeInOut(q) * TAU;
              pawL = pawR = -Math.sin(q * Math.PI) * 0.9;
              tailAmp = 0.6; tailSpd = 6;
            } else {
              sq = 0.2 * Math.sin(((p - a1) / (1 - a1)) * Math.PI);
            }
            break;
          }
          case 'eat': {
            const ramp = clamp(Math.min(lt / 0.4, (act.dur - lt) / 0.4), 0, 1);
            headRX = ramp * (0.5 + Math.sin(lt * 10) * 0.1);
            headDY = -0.7 * ramp; headDZ = 0.7 * ramp; lean = 0.1 * ramp; headRY = 0; headRZ = 0;
            tailAmp = 0.5; tailSpd = 5;
            break;
          }
          case 'wake': {
            if (p < 0.45) {
              const q = Math.sin((p / 0.45) * Math.PI);
              sq = -0.12 * q; headRX = -0.3 * q; pawL = pawR = -1.0 * q;
            } else {
              const q = (p - 0.45) / 0.55;
              hopY = Math.sin(q * Math.PI) * 0.5;
              headRZ = Math.sin(q * Math.PI * 3) * 0.15;
            }
            break;
          }
          default:
            break;
        }
      }

      /* ears twitch */
      if (s.mode === 'awake' && t > s.twAt) {
        s.twStart = t;
        s.twAt = t + 3 + Math.random() * 4;
        s.twSide = Math.random() < 0.5 ? 0 : 1;
      }
      const tw = t - s.twStart;
      const twitch = tw < 0.3 ? Math.sin((tw / 0.3) * Math.PI * 3) * 0.15 : 0;

      /* smooth */
      const v = V0;
      v.headRX = damp(v.headRX, headRX, 9, dt);
      v.headRY = damp(v.headRY, headRY, 9, dt);
      v.headRZ = damp(v.headRZ, headRZ, 9, dt);
      v.headDY = damp(v.headDY, headDY, 9, dt);
      v.headDZ = damp(v.headDZ, headDZ, 9, dt);
      v.lean = damp(v.lean, lean, 9, dt);
      v.sq = damp(v.sq, sq, 14, dt);
      v.eye = damp(v.eye, eye, 12, dt);
      v.tailAmp = damp(v.tailAmp, tailAmp, 5, dt);
      v.tailSpd = damp(v.tailSpd, tailSpd, 5, dt);
      v.earDroop = damp(v.earDroop, earDroop, 6, dt);
      v.faceY = damp(v.faceY, faceY, 8, dt);
      v.pawL = damp(v.pawL, pawL, 16, dt);
      v.pawR = damp(v.pawR, pawR, 16, dt);

      /* ---- map pixels to the 3D scene ---- */
      const k = visH / h;
      const sc = (catH * k) / CAT_UNITS_TALL;
      const camY = (floor - h / 2) * k;
      camera.position.set(0, camY, CAM_DIST);
      camera.lookAt(0, camY, 0);
      const wx = (s.cx - w / 2) * k;

      const br = Math.sin(t * breathSpd) * breathAmp;
      cat.root.position.set(wx, hopY * sc, 0);
      cat.root.scale.set(sc * (1 + v.sq * 0.5), sc * (1 - v.sq), sc * (1 + v.sq * 0.5));
      cat.root.rotation.set(v.lean, twirl + v.faceY, 0);
      cat.bodyGroup.scale.set(1 + br * 0.5, 1 + br, 1 + br * 0.5);
      cat.head.position.set(0, 2.3 + v.headDY + br * 1.9, v.headDZ);
      cat.head.rotation.set(v.headRX, v.headRY, v.headRZ);
      cat.eyes.forEach((e) => (e.scale.y = v.eye));
      cat.ears[0].rotation.z = 0.4 + v.earDroop + (s.twSide === 0 ? twitch : 0);
      cat.ears[1].rotation.z = -(0.4 + v.earDroop) - (s.twSide === 1 ? twitch : 0);
      cat.paws[0].rotation.x = v.pawL;
      cat.paws[1].rotation.x = v.pawR;
      s.tailPhase += dt * v.tailSpd;
      cat.tail.rotation.y = Math.sin(s.tailPhase) * v.tailAmp;

      blob.position.x = wx;
      blob.scale.setScalar(sc * 1.1);
      blob.material.opacity = 0.3 * (1 - Math.min(hopY / 2.5, 0.7));

      const bowlS = act && act.type === 'eat' ? clamp(Math.min(lt / 0.35, (act.dur - lt) / 0.4), 0, 1) : 0;
      bowl.group.visible = bowlS > 0;
      bowl.group.position.set(wx, 0, 1.55 * sc);
      bowl.group.scale.setScalar(Math.max(bowlS * sc, 0.0001));
      bowl.kibble.scale.y = act && act.type === 'eat' ? Math.max(0.05, 1 - p * 0.95) : 1;

      if (zzz) zzz.style.transform = `translate3d(${s.cx + catSize * 0.15}px, ${floor - catH * 0.95}px, 0)`;
      ball.style.transform = `translate3d(${s.bx - BALL_R}px, ${s.by - BALL_R}px, 0) rotate(${s.rot}deg)`;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.body.classList.remove('playzone-active');
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- toy dragging (unchanged) ----
  const onBallDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const s = sim.current;
    s.dragging = true;
    s.vx = 0;
    s.vy = 0;
    s.lastMoveT = performance.now();
  };
  const onBallMove = (e) => {
    const s = sim.current;
    if (!s.dragging) return;
    const r = arenaRef.current.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, BALL_R, r.width - BALL_R);
    const y = clamp(e.clientY - r.top, BALL_R, r.height - FLOOR_H - BALL_R);
    s.vx = (x - s.bx) * 0.8 + s.vx * 0.2;
    s.vy = (y - s.by) * 0.8 + s.vy * 0.2;
    s.bx = x;
    s.by = y;
    s.lastMoveT = performance.now();
  };
  const onBallUp = () => {
    const s = sim.current;
    if (!s.dragging) return;
    s.dragging = false;
    if (performance.now() - s.lastMoveT > 90) {
      s.vx = 0;
      s.vy = 0;
    }
    s.vx = clamp(s.vx, -22, 22);
    s.vy = clamp(s.vy, -22, 22);
  };

  // ---- tap the cat, or tap the arena to drop the toy ----
  const onArenaDown = (e) => {
    if (e.target.closest('.yarn-ball')) return;
    if (apiRef.current && apiRef.current.tapAt(e.clientX, e.clientY)) return;
    const s = sim.current;
    const r = arenaRef.current.getBoundingClientRect();
    s.bx = clamp(e.clientX - r.left, BALL_R, r.width - BALL_R);
    s.by = clamp(e.clientY - r.top, BALL_R, r.height - FLOOR_H - BALL_R);
    s.vx = 0;
    s.vy = 0;
  };

  const call = (name) => () => apiRef.current && apiRef.current[name]();

  return (
    <section className="play-zone" ref={zoneRef}>
      <div className="play-head">
        <h2>🧶 Play Time!</h2>
        <p>Drag the toy and let go, or tap anywhere to drop it. Watch the cat chase it!</p>
        <span className="pounce-badge">Pounces: {pounces}</span>
      </div>

      <div className="play-arena" ref={arenaRef} onPointerDown={onArenaDown}>
        <div className="play-window" />
        <span className="play-paw paw-1">🐾</span>
        <span className="play-paw paw-2">🐾</span>
        <span className="play-paw paw-3">🐾</span>

        <div className="pz-cat3d" ref={hostRef} role="img" aria-label="Interactive 3D cat. Tap to pet, double-tap to sleep." />
        <div className={`pz-zzz${sleeping ? ' on' : ''}`} ref={zzzRef} aria-hidden="true">
          <span>z</span><span>z</span><span>z</span>
        </div>

        <div
          className="yarn-ball"
          ref={ballRef}
          onPointerDown={onBallDown}
          onPointerMove={onBallMove}
          onPointerUp={onBallUp}
          onPointerCancel={onBallUp}
        >
          {toy === 'wool' ? (
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="22" fill="#567C8D" />
              <path d="M6 20 Q24 8 42 20 M4 28 Q24 14 44 28 M8 36 Q24 22 40 36 M14 8 Q30 24 14 42" stroke="#C8D9E6" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              <circle cx="24" cy="24" r="22" fill="none" stroke="#2F4156" strokeWidth="2" />
            </svg>
          ) : (
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="22" fill="#C8D9E6" />
              <path d="M3 24 Q24 38 45 24" stroke="#567C8D" strokeWidth="5" fill="none" />
              <circle cx="24" cy="24" r="22" fill="none" stroke="#2F4156" strokeWidth="2" />
            </svg>
          )}
        </div>

        {hearts.map((h) => (
          <span key={h.id} className="play-heart" style={{ left: h.x, top: h.y }}>
            💙
          </span>
        ))}

        <div className="play-floor" />
      </div>

      <p className="pz-msg" aria-live="polite">{msg}</p>

      <div className="pz-actions">
        <button type="button" onClick={call('feed')} aria-pressed={activity === 'eat'}>🍗 Feed</button>
        <button type="button" onClick={call('jump')} aria-pressed={activity === 'jump'}>🦘 Jump</button>
        <button type="button" onClick={call('dropToy')}>⬇️ Drop toy</button>
        <button type="button" onClick={() => setToy((t) => (t === 'wool' ? 'ball' : 'wool'))}>
          {toy === 'wool' ? '⚽ Use ball' : '🧶 Use wool'}
        </button>
        <button type="button" onClick={call('toggleSleep')} aria-pressed={sleeping}>
          {sleeping ? '☀️ Wake up' : '😴 Sleep'}
        </button>
        <button type="button" onClick={() => setHelpOpen((o) => !o)} aria-expanded={helpOpen} aria-controls="pz-help">
          ❓ How to play
        </button>
      </div>

      {helpOpen && (
        <div className="pz-help" id="pz-help">
          <h3>How to play</h3>
          <ul>
            <li><b>Drag the toy</b> and let go. It rolls and bounces, and the cat chases it.</li>
            <li><b>Tap the arena</b> to drop the toy where you tapped.</li>
            <li><b>Tap the cat</b> to pet her.</li>
            <li><b>Double-tap the cat</b> and she curls up to sleep.</li>
            <li><b>Tap her while she sleeps</b> and she wakes, stretches and goes back to playing.</li>
            <li><b>Feed</b> brings out a bowl. <b>Jump</b> makes her hop and twirl.</li>
            <li><b>Use ball / Use wool</b> swaps the toy.</li>
          </ul>
        </div>
      )}
    </section>
  );
}