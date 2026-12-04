import React, { useEffect, useRef, useState } from 'react';
import CatSVG from './CatSVG';

const BALL_R = 24;
const FLOOR_H = 18;
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

/**
 * Play area shown at the end of each page.
 * - drag the yarn ball and let go: it rolls and bounces
 * - tap anywhere in the arena to drop the ball there
 * - the cat chases the ball and pounces on it
 */
export default function PlayZone() {
  const zoneRef = useRef(null);
  const arenaRef = useRef(null);
  const ballRef = useRef(null);
  const catRef = useRef(null);
  const catInnerRef = useRef(null);
  const pupilRef = useRef(null);

  const sim = useRef({
    bx: 300, by: 60, vx: 0, vy: 0,
    dragging: false, lastMoveT: 0,
    cx: 120, dir: 1, cooldown: 0,
    visible: false, rot: 0,
  });

  const [pounces, setPounces] = useState(0);
  const [hearts, setHearts] = useState([]);

  const spawnHeart = (x, y) => {
    const id = Math.random().toString(36).slice(2);
    setHearts((h) => [...h.slice(-6), { id, x, y }]);
    setTimeout(() => setHearts((h) => h.filter((i) => i.id !== id)), 1100);
  };

  useEffect(() => {
    const arena = arenaRef.current;
    const ball = ballRef.current;
    const cat = catRef.current;
    const catInner = catInnerRef.current;
    const pupils = pupilRef.current;
    const s = sim.current;
    if (!arena || !ball || !cat || !catInner) return undefined;

    // Hide the background cat while the play zone is on screen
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

    let raf = 0;

    const tick = () => {
      if (s.visible) {
        const w = arena.clientWidth;
        const h = arena.clientHeight;
        const floor = h - FLOOR_H;
        const catSize = cat.offsetWidth || 130;

        // ---- ball physics ----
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
            s.vx *= 0.985; // rolling friction
            if (Math.abs(s.vx) < 0.05) s.vx = 0;
          }
          s.rot += s.vx * 3;
        }

        // ---- cat behaviour ----
        const dx = s.bx - s.cx;
        const stopDist = s.dragging ? 110 : 20;
        let moving = false;
        if (Math.abs(dx) > stopDist) {
          const step = Math.min(Math.abs(dx) * 0.04 + 1.2, 4.5) * Math.sign(dx);
          s.cx += step;
          s.dir = dx > 0 ? 1 : -1;
          moving = true;
        }
        s.cx = clamp(s.cx, catSize / 2, w - catSize / 2);

        s.cooldown = Math.max(0, s.cooldown - 1);
        if (
          !s.dragging &&
          s.cooldown === 0 &&
          Math.abs(s.bx - s.cx) < catSize * 0.55 &&
          s.by > floor - 110
        ) {
          // pounce: kick the ball away
          s.cooldown = 70;
          s.vx = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
          s.vy = -(9 + Math.random() * 4);
          setPounces((p) => p + 1);
          spawnHeart(s.bx, s.by - 30);
          catInner.classList.add('cat-pounce');
          setTimeout(() => catInner.classList.remove('cat-pounce'), 450);
        }

        // ---- draw ----
        const catY = floor - catSize * 0.97;
        cat.style.transform = `translate3d(${s.cx - catSize / 2}px, ${catY}px, 0)`;
        catInner.style.transform = `scaleX(${s.dir})`;
        catInner.classList.toggle('cat-walking', moving);

        if (pupils) {
          const lx = clamp((s.bx - s.cx) / 150, -1, 1) * s.dir;
          const ly = clamp((s.by - (catY + catSize * 0.45)) / 100, -1, 1);
          pupils.setAttribute('transform', `translate(${lx * 4} ${ly * 3})`);
        }

        ball.style.transform = `translate3d(${s.bx - BALL_R}px, ${s.by - BALL_R}px, 0) rotate(${s.rot}deg)`;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.body.classList.remove('playzone-active');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- ball dragging ----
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

  // ---- tap the arena to drop the ball there ----
  const onArenaDown = (e) => {
    if (e.target.closest('.yarn-ball')) return;
    const s = sim.current;
    const r = arenaRef.current.getBoundingClientRect();
    s.bx = clamp(e.clientX - r.left, BALL_R, r.width - BALL_R);
    s.by = clamp(e.clientY - r.top, BALL_R, r.height - FLOOR_H - BALL_R);
    s.vx = 0;
    s.vy = 0;
  };

  return (
    <section className="play-zone" ref={zoneRef}>
      <div className="play-head">
        <h2>🧶 Play Time!</h2>
        <p>Drag the yarn ball and let go, or tap anywhere to drop it. Watch the cat chase it!</p>
        <span className="pounce-badge">Pounces: {pounces}</span>
      </div>

      <div className="play-arena" ref={arenaRef} onPointerDown={onArenaDown}>
        <div className="play-window" />
        <span className="play-paw paw-1">🐾</span>
        <span className="play-paw paw-2">🐾</span>
        <span className="play-paw paw-3">🐾</span>

        <div className="play-cat" ref={catRef}>
          <div className="cat-inner" ref={catInnerRef}>
            <CatSVG pupilRef={pupilRef} />
          </div>
        </div>

        <div
          className="yarn-ball"
          ref={ballRef}
          onPointerDown={onBallDown}
          onPointerMove={onBallMove}
          onPointerUp={onBallUp}
          onPointerCancel={onBallUp}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="22" fill="#567C8D" />
            <path
              d="M6 20 Q24 8 42 20 M4 28 Q24 14 44 28 M8 36 Q24 22 40 36 M14 8 Q30 24 14 42"
              stroke="#C8D9E6"
              strokeWidth="2.5"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="24" cy="24" r="22" fill="none" stroke="#2F4156" strokeWidth="2" />
          </svg>
        </div>

        {hearts.map((h) => (
          <span key={h.id} className="play-heart" style={{ left: h.x, top: h.y }}>
            💙
          </span>
        ))}

        <div className="play-floor" />
      </div>
    </section>
  );
}