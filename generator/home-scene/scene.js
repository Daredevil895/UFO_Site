import { createHomeStage } from './stage.js';

// Live controller for the homepage 3D hero:
// - WebGL runs only on desktop (>=1000px) without prefers-reduced-motion; everywhere else the
//   static rendered fallback <img> stays visible.
// - Single rAF loop, paused when the hero leaves the viewport or the tab is hidden.
// - Fallback shows until the first WebGL frame is drawn, and again on context loss/failure.

const hero = document.querySelector('[data-home-scene]');
const canvas = hero ? hero.querySelector('[data-scene-canvas]') : null;

if (hero && canvas) init();

function init() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const MAX_DPR = 1.25;
  const IDLE_AFTER = 3.6; // intro done; idle motion can drop to IDLE_FPS
  const IDLE_FPS = 20;
  const desktopQuery = window.matchMedia('(min-width: 1000px)');

  let stage = null;
  let stageUnavailable = false;
  let contextLost = false;
  let hasFrame = false;
  let raf = 0;
  let last = 0;
  let elapsed = 0;
  let inView = true;
  let held = false;
  let webglProbe;
  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;
  let lastDraw = 0;
  let activeUntil = 0;

  const look = { tx: 0, ty: 0, px: 0, py: 0, scroll: 0 };

  function webgl2Available() {
    if (webglProbe !== undefined) return webglProbe;
    try {
      const probe = document.createElement('canvas');
      webglProbe = !!(window.WebGL2RenderingContext && probe.getContext('webgl2'));
    } catch {
      webglProbe = false;
    }
    return webglProbe;
  }

  function wantsWebGL() {
    return desktopQuery.matches && !reduceMotion.matches;
  }

  function resizeStage(force) {
    if (!stage) return;
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    if (!w || !h) return;
    if (!force && w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w;
    lastH = h;
    lastDpr = dpr;
    stage.resize(w, h, dpr);
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    stopLoop();
    hero.classList.remove('is-webgl');
    hero.classList.add('is-lost');
  }

  function onContextRestored() {
    contextLost = false;
    hero.classList.remove('is-lost');
    resizeStage(true);
    last = 0;
    syncRun();
  }

  function ensureStage() {
    if (stage) return true;
    if (stageUnavailable) return false;
    if (!webgl2Available()) {
      stageUnavailable = true;
      return false;
    }
    try {
      // MSAA is redundant once the backing store is already supersampled.
      stage = createHomeStage(canvas, {
        maxPixelRatio: MAX_DPR,
        antialias: (window.devicePixelRatio || 1) < 1.3,
      });
    } catch {
      stageUnavailable = true;
      stage = null;
      return false;
    }
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    resizeStage(true);
    return true;
  }

  function canRun() {
    return !!stage && !contextLost && !held && inView && !document.hidden && wantsWebGL();
  }

  function stopLoop() {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function syncRun() {
    if (!canRun()) {
      stopLoop();
      return;
    }
    if (hasFrame) hero.classList.add('is-webgl');
    if (!raf) {
      last = 0;
      raf = window.requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    raf = 0;
    if (!canRun()) {
      syncMode();
      return;
    }
    // After the intro, idle hover/sway doesn't need display refresh rate.
    if (elapsed > IDLE_AFTER && now > activeUntil && now - lastDraw < 1000 / IDLE_FPS - 1) {
      raf = window.requestAnimationFrame(frame);
      return;
    }
    lastDraw = now;
    if (!last) last = now;
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.25);
    last = now;
    elapsed += dt;
    const k = 1 - Math.exp(-dt * 5.2);
    look.px += (look.tx - look.px) * k;
    look.py += (look.ty - look.py) * k;
    if (Math.abs(look.tx - look.px) < 0.0008) look.px = look.tx;
    if (Math.abs(look.ty - look.py) < 0.0008) look.py = look.ty;
    stage.apply(elapsed, look);
    stage.render();
    if (!hasFrame) {
      hasFrame = true;
      hero.classList.add('is-webgl');
    }
    if (canRun()) raf = window.requestAnimationFrame(frame);
  }

  function syncMode() {
    if (wantsWebGL() && ensureStage()) {
      resizeStage(false);
      if (hasFrame && !contextLost) hero.classList.add('is-webgl');
      syncRun();
      return;
    }
    stopLoop();
    hero.classList.remove('is-webgl');
    if (!desktopQuery.matches || reduceMotion.matches) {
      look.tx = 0;
      look.ty = 0;
      look.px = 0;
      look.py = 0;
    }
  }

  function updateScroll() {
    const total = hero.offsetHeight || 1;
    const top = hero.getBoundingClientRect().top;
    look.scroll = Math.max(0, Math.min(1, -top / total));
    activeUntil = performance.now() + 1200;
  }

  function onPointerMove(event) {
    if (!finePointer.matches || !desktopQuery.matches || reduceMotion.matches) return;
    activeUntil = performance.now() + 1200;
    const rect = hero.getBoundingClientRect();
    if (rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    look.tx = Math.max(-1, Math.min(1, nx));
    look.ty = Math.max(-1, Math.min(1, ny));
  }

  function resetPointer() {
    look.tx = 0;
    look.ty = 0;
  }

  hero.addEventListener('pointermove', onPointerMove, { passive: true });
  hero.addEventListener('pointerleave', resetPointer);
  hero.addEventListener('pointercancel', resetPointer);
  window.addEventListener('blur', resetPointer);

  window.addEventListener('scroll', updateScroll, { passive: true });
  window.addEventListener('resize', () => {
    updateScroll();
    if (wantsWebGL()) resizeStage(false);
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (wantsWebGL()) resizeStage(false);
    }).observe(hero);
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) inView = entry.isIntersecting;
        syncRun();
      },
      { threshold: 0 }
    ).observe(hero);
  } else {
    const checkView = () => {
      const rect = hero.getBoundingClientRect();
      inView = rect.bottom > 0 && rect.top < window.innerHeight;
      syncRun();
    };
    window.addEventListener('scroll', checkView, { passive: true });
    checkView();
  }

  document.addEventListener('visibilitychange', syncRun);

  const onMediaChange = () => {
    if (!wantsWebGL()) {
      look.tx = 0;
      look.ty = 0;
      look.px = 0;
      look.py = 0;
    }
    syncMode();
    // Some engines deliver the change event before .matches settles; re-sync once on the next frame.
    window.requestAnimationFrame(syncMode);
  };
  reduceMotion.addEventListener?.('change', onMediaChange);
  desktopQuery.addEventListener?.('change', onMediaChange);
  finePointer.addEventListener?.('change', () => {
    if (!finePointer.matches) resetPointer();
  });

  updateScroll();
  syncMode();

  // Small debug/test hook (used by the Playwright verification harness).
  window.__homeScene = {
    seek(t) {
      if (!wantsWebGL() || !ensureStage()) return false;
      held = true;
      stopLoop();
      elapsed = Math.max(0, Number(t) || 0);
      look.px = look.tx;
      look.py = look.ty;
      resizeStage(true);
      stage.apply(elapsed, look);
      stage.render();
      hasFrame = true;
      hero.classList.add('is-webgl');
      return true;
    },
    play() {
      held = false;
      last = 0;
      syncRun();
      return true;
    },
    skipTo(t) {
      if (!ensureStage()) return false;
      elapsed = Math.max(0, Number(t) || 0);
      return true;
    },
    state() {
      const base = {
        mode: hero.classList.contains('is-webgl') ? 'webgl' : 'fallback',
        running: !!raf,
        held,
        elapsed,
        hasFrame,
        contextLost,
        stageUnavailable,
        look: { px: look.px, py: look.py, tx: look.tx, ty: look.ty, scroll: look.scroll },
        desktop: desktopQuery.matches,
        reduced: reduceMotion.matches,
        fine: finePointer.matches,
      };
      return stage ? Object.assign(base, { stage: stage.getState() }) : base;
    },
  };
}
