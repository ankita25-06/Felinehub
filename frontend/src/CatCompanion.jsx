import React, { useEffect, useRef } from 'react';
import CatSVG from './CatSVG';

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

/**
 * A cat fixed to the viewport, sitting behind the page content.
 * - follows the cursor (or finger) with a lazy, smooth delay
 * - its eyes look at the cursor
 * - wanders around by itself when nothing moves for a few seconds
 * - because it is position: fixed it stays with you while you scroll
 */
export default function CatCompanion() {
  const wrapRef = useRef(null);
  const innerRef = useRef(null);
  const pupilRef = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const inner = innerRef.current;
    const pupils = pupilRef.current;
    if (!wrap || !inner) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      wrap.classList.add('cat-static');
      return undefined;
    }

    const getSize = () => (window.innerWidth < 640 ? 110 : 150);

    const pos = { x: window.innerWidth * 0.75, y: window.innerHeight * 0.6 };
    const target = { ...pos };
    const mouse = { x: pos.x, y: pos.y };
    let lastMove = performance.now();
    let lastWander = 0;
    let dir = 1;
    let raf = 0;

    const aim = (x, y) => {
      const s = getSize();
      mouse.x = x;
      mouse.y = y;
      // trail slightly behind and below the pointer
      target.x = x - s / 2 + 70;
      target.y = y - s / 2 + 60;
      lastMove = performance.now();
    };

    const onPointer = (e) => aim(e.clientX, e.clientY);
    const onTouch = (e) => {
      const t = e.touches[0];
      if (t) aim(t.clientX, t.clientY);
    };

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('touchmove', onTouch, { passive: true });

    wrap.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;

    const tick = (now) => {
      const s = getSize();
      const maxX = window.innerWidth - s;
      const maxY = window.innerHeight - s;

      // Nothing moved for 4s -> wander to a random spot every 3s
      if (now - lastMove > 4000 && now - lastWander > 3000) {
        lastWander = now;
        target.x = Math.random() * maxX;
        target.y = Math.random() * maxY;
        mouse.x = target.x + s / 2;
        mouse.y = target.y + s / 2;
      }

      const tx = clamp(target.x, 0, maxX);
      const ty = clamp(target.y, 0, maxY);
      const dx = tx - pos.x;
      const dy = ty - pos.y;
      pos.x += dx * 0.05;
      pos.y += dy * 0.05;
      const speed = Math.hypot(dx, dy);

      if (Math.abs(dx) > 10) dir = dx > 0 ? 1 : -1;

      wrap.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      inner.style.transform = `scaleX(${dir})`;
      inner.classList.toggle('cat-walking', speed > 30);

      if (pupils) {
        // multiply by dir because the whole cat is mirrored when it turns
        const lx = clamp((mouse.x - (pos.x + s / 2)) / 160, -1, 1) * dir;
        const ly = clamp((mouse.y - (pos.y + s / 2)) / 160, -1, 1);
        pupils.setAttribute('transform', `translate(${lx * 4} ${ly * 3})`);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('touchmove', onTouch);
    };
  }, []);

  return (
    <div className="cat-companion" ref={wrapRef} aria-hidden="true">
      <div className="cat-inner" ref={innerRef}>
        <CatSVG pupilRef={pupilRef} />
      </div>
    </div>
  );
}