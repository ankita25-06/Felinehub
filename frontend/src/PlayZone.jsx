import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadCat, createCat, createBowl, CatActor, clamp } from './catModel3D';
import './PlayZone3D.css';

const BALL_R = 24;
const FLOOR_H = 18;
const CAM_DIST = 10.5;
const CAM_FOV = 32;
const CAT_UNITS_TALL = 2.0;
const ZMAX = 1.0; // how far toward the camera she walks when she comes to say hi

/**
 * Play area shown at the end of each page, with the 3D cat.
 *
 * She walks (side view and front view), pounces on the toy, sleeps curled up,
 * flops on her back, licks her paw and sometimes spins around chasing her tail.
 *
 *  - drag the toy and let go: it rolls and bounces, she chases it
 *  - tap anywhere in the arena to drop the toy there
 *  - tap the cat: she flops on her back (tap again for more wiggles)
 *  - double-tap the cat: she curls up and sleeps; tap her to wake her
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
    cx: 120, cz: 0, dir: 1, cooldown: 0,
    visible: false, rot: 0,
    idleFor: 0, greet: null, lastTap: 0, queued: null,
  });

  const [pounces, setPounces] = useState(0);
  const [hearts, setHearts] = useState([]);
  const [sleeping, setSleeping] = useState(false);
  const [activity, setActivity] = useState('idle');
  const [helpOpen, setHelpOpen] = useState(false);
  const [toy, setToy] = useState('wool');
  const [msg, setMsg] = useState('Drag the toy and let go. The cat will chase it.');

  const spawnHeart = (x, y) => {
    const id = Math.random().toString(36).slice(2);
    setHearts((h) => [...h.slice(-6), { id, x, y }]);
    setTimeout(() => setHearts((h) => h.filter((i) => i.id !== id)), 1100);
  };

  useEffect(() => {
    let disposed = false;
    let teardown = null;
    // the cat mesh is a small binary file that loads once
    loadCat().then((assets) => {
      if (!disposed) teardown = setup(assets);
    });
    return () => {
      disposed = true;
      if (teardown) teardown();
    };

    function setup(assets) {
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

    const cat = createCat(assets);
    scene.add(cat.root);
    const actor = new CatActor(cat, { ambient: true });
    const bowl = createBowl();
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

    const geom = () => {
      const h = arena.clientHeight;
      const catH = clamp(h * 0.62, 130, 240);
      return { floor: h - FLOOR_H, catH, catSize: catH * 0.6 };
    };

    /* ---------- game actions ---------- */
    const wakeUp = () => {
      actor.wake();
      setSleeping(false);
      setMsg('Big stretch!');
    };
    const ensureAwake = (fn) => {
      if (actor.asleep) {
        s.queued = fn;
        wakeUp();
      } else fn();
    };
    const api = {
      feed() {
        ensureAwake(() => {
          s.greet = null;
          setMsg('Crunch, crunch, crunch.');
          actor.play('eat', { dir: s.dir });
        });
      },
      jump() {
        ensureAwake(() => {
          setMsg('Boing!');
          actor.play('jump', { dir: s.dir });
        });
      },
      groom() {
        ensureAwake(() => {
          setMsg('Time for a wash.');
          actor.play('groom');
        });
      },
      spin() {
        ensureAwake(() => {
          setMsg('Round and round she goes.');
          actor.play('spin', { side: Math.random() < 0.5 ? -1 : 1, turns: 2 });
        });
      },
      sleep() {
        s.greet = null;
        actor.sleep();
        setSleeping(true);
        setMsg('Shh, she is asleep. Tap her to wake her up.');
      },
      toggleSleep() {
        if (actor.asleep) wakeUp();
        else api.sleep();
      },
      dropToy() {
        ensureAwake(() => {
          const w = arena.clientWidth;
          s.dragging = false;
          s.bx = BALL_R + Math.random() * (w - BALL_R * 2);
          s.by = BALL_R;
          s.vx = (Math.random() - 0.5) * 8;
          s.vy = 0;
          setMsg('Here it comes!');
        });
      },
      /* returns true when the tap landed on the cat */
      tapAt(clientX, clientY) {
        const r = arena.getBoundingClientRect();
        const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        camera.updateMatrixWorld();
        ray.setFromCamera(ndc, camera);
        if (!ray.intersectObject(cat.root, true).length) return false;

        const { floor, catH } = geom();
        const now = performance.now();
        const isDouble = now - s.lastTap < 320;
        s.lastTap = now;

        if (actor.asleep) {
          s.lastTap = 0;
          wakeUp();
        } else if (actor.name === 'wake') {
          s.lastTap = 0;
        } else if (isDouble) {
          s.lastTap = 0;
          api.sleep();
        } else {
          spawnHeart(s.cx, floor - catH * 0.7);
          if (actor.name === 'back') {
            actor.boost();
            setMsg('More belly rubs!');
          } else {
            s.greet = null;
            if (actor.play('back', { dir: s.dir })) setMsg('She flops on her back. Belly rub time!');
          }
        }
        return true;
      },
    };
    apiRef.current = api;

    actor.onEvent = (type, name) => {
      const { floor, catH, catSize } = geom();
      if (type === 'hit') {
        // the pounce lands: kick the toy away
        if (Math.abs(s.bx - s.cx) < catSize * 1.3) {
          s.vx = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
          s.vy = -(9 + Math.random() * 4);
        }
        setPounces((p) => p + 1);
        spawnHeart(s.bx, s.by - 30);
      } else if (type === 'done') {
        if (name === 'eat') {
          spawnHeart(s.cx, floor - catH * 0.85);
          setMsg('Full belly, happy cat.');
        } else if (name === 'back') {
          setMsg('Back on her feet.');
        } else if (name === 'wake' && s.queued) {
          const q = s.queued;
          s.queued = null;
          q();
        } else if (name === 'happy' && s.greet && s.greet.stage === 'hello') {
          s.greet.stage = 'return';
        }
      }
    };

    /* ---------- loop ---------- */
    const clock = new THREE.Clock();
    let raf = 0;
    let lastName = '';
    let lastAsleep = false;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!s.visible) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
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

      /* ---- where is the cat going ---- */
      const dx = s.bx - s.cx;
      let moving = false;
      let speed = 0;
      let heading = null;

      if (actor.canMove) {
        const g = s.greet;
        if (g) {
          if (s.dragging) g.stage = 'return';
          if (g.stage === 'out') {
            s.cz = Math.min(ZMAX, s.cz + 0.02); // walks toward the camera
            moving = true; speed = 2; heading = 0;
            if (s.cz >= ZMAX) {
              g.stage = 'hello';
              actor.play('happy');
              spawnHeart(s.cx, floor - catH * 0.9);
              setMsg('Hi there!');
            }
          } else if (g.stage === 'return') {
            s.cz = Math.max(0, s.cz - 0.02); // walks away from the camera
            moving = true; speed = 2; heading = Math.PI;
            if (s.cz <= 0) s.greet = null;
          }
        } else if (s.cz > 0.02) {
          s.cz = Math.max(0, s.cz - 0.025);
          moving = true; speed = 2; heading = Math.PI;
        } else {
          const stopDist = s.dragging ? 110 : 20;
          if (Math.abs(dx) > stopDist) {
            speed = Math.min(Math.abs(dx) * 0.04 + 1.2, 4.5);
            s.cx += speed * Math.sign(dx);
            s.dir = dx > 0 ? 1 : -1;
            moving = true;
            heading = s.dir * 1.35;
          }
        }
      }
      s.cx = clamp(s.cx, catSize / 2, w - catSize / 2);

      s.cooldown = Math.max(0, s.cooldown - 1);
      if (actor.canMove && !s.greet && s.cz < 0.02 && !s.dragging && s.cooldown === 0 &&
          Math.abs(s.bx - s.cx) < catSize * 0.8 && s.by > floor - 110) {
        s.cooldown = 70;
        s.dir = s.bx >= s.cx ? 1 : -1;
        actor.play('pounce', { dir: s.dir });
      }

      /* ---- say hi to the camera when nothing has happened for a while ---- */
      const resting = Math.abs(s.vx) < 0.05 && Math.abs(s.vy) < 0.5 && !s.dragging;
      if (actor.name === 'idle' && resting && !s.greet) {
        s.idleFor += dt;
        if (s.idleFor > 14) {
          s.idleFor = 0;
          s.greet = { stage: 'out' };
        }
      } else if (actor.name !== 'idle' && actor.name !== 'walk') s.idleFor = 0;

      /* ---- map pixels to the 3D scene ---- */
      const k = visH / h;
      const sc = (catH * k) / CAT_UNITS_TALL;
      const camY = (floor - h / 2) * k;
      camera.position.set(0, camY, CAM_DIST);
      camera.lookAt(0, camY, 0);
      const wx = (s.cx - w / 2) * k;
      const wz = s.cz * sc;
      cat.root.position.set(wx, 0, wz);
      cat.root.scale.setScalar(sc);

      const headPxY = floor - catH * 0.59;
      actor.update(dt, {
        moving,
        speed,
        heading,
        lookX: clamp(dx / 250, -1, 1),
        lookY: clamp((s.by - headPxY) / 300, -1, 1),
      });

      /* ---- UI state follows the cat ---- */
      if (actor.name !== lastName) {
        lastName = actor.name;
        setActivity(lastName);
      }
      if (actor.asleep !== lastAsleep) {
        lastAsleep = actor.asleep;
        setSleeping(lastAsleep);
      }

      /* ---- shadow, bowl, zzz, toy ---- */
      blob.position.set(wx, 0.01, wz);
      blob.scale.setScalar(sc * 1.1);
      blob.material.opacity = 0.3 * (1 - Math.min(actor.air / 2.5, 0.7));

      let bowlS = 0;
      if (actor.name === 'eat') {
        const st = actor.state;
        bowlS = clamp(Math.min(st.t / 0.35, (st.dur - st.t) / 0.4), 0, 1);
        bowl.kibble.scale.y = Math.max(0.05, 1 - (st.t / st.dur) * 0.95);
      }
      bowl.group.visible = bowlS > 0;
      bowl.group.position.set(wx + s.dir * 1.95 * sc, 0, wz);
      bowl.group.scale.setScalar(Math.max(bowlS * sc * 0.65, 0.0001));

      if (zzz) zzz.style.transform = `translate3d(${s.cx + catSize * 0.2}px, ${floor - catH * 0.55}px, 0)`;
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
    }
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

        <div className="pz-cat3d" ref={hostRef} role="img" aria-label="Interactive 3D cat. Tap to give her a belly rub, double-tap to put her to sleep." />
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
        <button type="button" onClick={call('groom')} aria-pressed={activity === 'groom'}>👅 Wash</button>
        <button type="button" onClick={call('spin')} aria-pressed={activity === 'spin'}>🌀 Spin</button>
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
            <li><b>Drag the toy</b> and let go. It rolls and bounces, and the cat chases it, then crouches and pounces.</li>
            <li><b>Tap the arena</b> to drop the toy where you tapped.</li>
            <li><b>Tap the cat</b> and she flops on her back for a belly rub. Tap again for more wiggles.</li>
            <li><b>Double-tap the cat</b> and she curls up to sleep. Tap her to wake her.</li>
            <li><b>Feed</b> brings out a bowl. <b>Jump</b> is a big hop with a twirl.</li>
            <li><b>Wash</b> makes her lick her paw. <b>Spin</b> makes her revolve, chasing her tail. She does both on her own now and then.</li>
            <li>If you leave her alone for a while she walks up to the screen to say hi.</li>
            <li><b>Use ball / Use wool</b> swaps the toy.</li>
          </ul>
        </div>
      )}
      <p className="pz-credit">
        Cat model: <a href="https://sketchfab.com/3d-models/munchkin-cat-58873374a64d482ca1ad7130c2f7e586" target="_blank" rel="noreferrer">“Munchkin Cat”</a>{' '}
        by <a href="https://sketchfab.com/Nyilonelycompany" target="_blank" rel="noreferrer">Nyilonelycompany</a>,{' '}
        <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>. Modified: rigged and animated.
      </p>
    </section>
  );
}