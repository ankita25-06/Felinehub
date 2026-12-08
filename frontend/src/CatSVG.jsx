import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { loadCat, createCat, CatActor, clamp } from './catModel3D';

/**
 * The 3D cat, as a drop-in replacement for the old cartoon CatSVG.
 * Every place that renders <CatSVG /> now shows the 3D cat, so
 * CatCompanion.jsx and anything else keeps working without changes.
 *
 * - `pupilRef`: the old eye-tracking hook. Parents that call
 *   pupilRef.current.setAttribute('transform', 'translate(x y)') now make
 *   the 3D cat turn her head toward that point.
 * - If a parent (or ancestor) has the class `cat-walking`, she walks in side
 *   view. If the parent mirrors her with scaleX(-1) she walks the other way.
 * - When she is just sitting she sometimes licks her paw or spins around.
 * - The canvas fills its parent's width and stays square, like the old SVG.
 */
export default function CatSVG({ pupilRef, className = 'cat-svg' }) {
  const hostRef = useRef(null);

  useEffect(() => {
    let disposed = false;
    let teardown = null;
    loadCat().then((assets) => {
      if (!disposed) teardown = setup(assets);
    });
    return () => {
      disposed = true;
      if (teardown) teardown();
    };

    function setup(assets) {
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
    camera.position.set(0, 0.85, 6.6);
    camera.lookAt(0, 0.85, 0);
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

    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!onScreen) return;
      const walking = !!host.closest('.cat-walking');
      actor.update(dt, { moving: walking, speed: 2.5, heading: 1.35, lookX: look.x, lookY: look.y });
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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} className={className} style={{ width: '100%', aspectRatio: '1 / 1' }} aria-hidden="true" />;
}