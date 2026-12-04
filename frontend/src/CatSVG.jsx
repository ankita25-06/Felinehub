import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildCat, clamp, damp } from './catModel3D';

/**
 * The 3D cat, as a drop-in replacement for the old cartoon CatSVG.
 * Every place that renders <CatSVG /> now shows the 3D cat, so
 * CatCompanion.jsx and anything else keeps working without changes.
 *
 * - `pupilRef`: the old eye-tracking hook. Parents that call
 *   pupilRef.current.setAttribute('transform', 'translate(x y)') now make
 *   the 3D cat turn her head toward that point instead.
 * - If a parent (or ancestor) has the class `cat-walking`, she walks.
 * - The canvas fills its parent's width and stays square, like the old SVG.
 */
export default function CatSVG({ pupilRef, className = 'cat-svg' }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    /* eye-tracking shim: parses translate(x y) into a head turn */
    const look = { x: 0, y: 0 };
    const shim = {
      setAttribute(name, val) {
        if (name !== 'transform') return;
        const m = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(val);
        if (m) {
          look.x = clamp(parseFloat(m[1]) / 4, -1, 1);
          look.y = clamp(parseFloat(m[2]) / 3, -1, 1);
        }
      },
    };
    if (pupilRef) {
      if (typeof pupilRef === 'function') pupilRef(shim);
      else pupilRef.current = shim;
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 1.95, 8.8);
    camera.lookAt(0, 1.95, 0);
    scene.add(new THREE.HemisphereLight(0xfff6f0, 0x567c8d, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 9, 6);
    scene.add(sun);
    const rim = new THREE.PointLight(0xc8d9e6, 50);
    rim.position.set(-5, 4, -4);
    scene.add(rim);

    const cat = buildCat();
    scene.add(cat.root);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || w;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let onScreen = true;
    const io = new IntersectionObserver(([e]) => (onScreen = e.isIntersecting));
    io.observe(host);

    const v = { rx: 0, ry: 0, tailAmp: 0.25, pawL: 0, pawR: 0 };
    const clock = new THREE.Clock();
    let t = 0, walkPhase = 0, tailPhase = 0, twAt = 3, twStart = -9, twSide = 0;
    let raf = 0;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!onScreen) return;
      t += dt;

      const walking = !!host.closest('.cat-walking');
      let hop = 0, pawL = 0, pawR = 0, tailAmp = 0.25, tailSpd = 1.6;
      if (walking) {
        walkPhase += dt * 9;
        hop = Math.abs(Math.sin(walkPhase)) * 0.12;
        pawL = Math.sin(walkPhase) * 0.5;
        pawR = -Math.sin(walkPhase) * 0.5;
        tailAmp = 0.4;
        tailSpd = 4;
      }

      v.ry = damp(v.ry, look.x * 0.5 + Math.sin(t * 0.45) * 0.08, 9, dt);
      v.rx = damp(v.rx, look.y * 0.3, 9, dt);
      v.tailAmp = damp(v.tailAmp, tailAmp, 5, dt);
      v.pawL = damp(v.pawL, pawL, 16, dt);
      v.pawR = damp(v.pawR, pawR, 16, dt);

      if (t > twAt) {
        twStart = t;
        twAt = t + 3 + Math.random() * 4;
        twSide = Math.random() < 0.5 ? 0 : 1;
      }
      const tw = t - twStart;
      const twitch = tw < 0.3 ? Math.sin((tw / 0.3) * Math.PI * 3) * 0.15 : 0;

      const br = Math.sin(t * 2.2) * 0.016;
      cat.root.position.y = hop;
      cat.bodyGroup.scale.set(1 + br * 0.5, 1 + br, 1 + br * 0.5);
      cat.head.position.y = 2.3 + br * 1.9;
      cat.head.rotation.set(v.rx, v.ry, Math.sin(t * 0.7) * 0.04);
      cat.ears[0].rotation.z = 0.4 + (twSide === 0 ? twitch : 0);
      cat.ears[1].rotation.z = -0.4 - (twSide === 1 ? twitch : 0);
      cat.paws[0].rotation.x = v.pawL;
      cat.paws[1].rotation.x = v.pawR;
      tailPhase += dt * tailSpd;
      cat.tail.rotation.y = Math.sin(tailPhase) * v.tailAmp;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      if (pupilRef && typeof pupilRef === 'object') pupilRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} className={className} style={{ width: '100%', aspectRatio: '1 / 1' }} aria-hidden="true" />;
}