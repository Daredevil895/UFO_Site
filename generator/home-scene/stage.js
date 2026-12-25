import * as THREE from 'three';
import { createSaucer } from './saucer.js';
import { createMandrake } from './mandrake.js';
import { createBeam } from './beam.js';

// The 3D homepage stage: starfield + backdrop, saucer, volumetric beam, mandrake.
// `apply(t, look)` poses everything for timeline time t (seconds); `render()` draws.
// Used by the live DOM controller (scene.js) and by the offline fallback still renderer.

const FOV = 30;
const TARGET_ASPECT = 1.62;
const D0 = 10.49; // camera distance at TARGET_ASPECT; visible height 5.62 world units
const BASE_X = 1.95;
const SAUCER_Y = 1.05;
const MANDRAKE_FEET_Y = -2.18;
const STAR_COUNT = 1700;

// Intro timeline (seconds since start).
export const TIMELINE = {
  starsEnd: 0.6,
  saucerStart: 0.65,
  saucerEnd: 2.4,
  beamStart: 2.05,
  beamEnd: 2.9,
  mandrakeStart: 2.45,
  mandrakeEnd: 3.4,
  particlesStart: 2.9,
  particlesEnd: 3.4,
};

// Saucer resting pose: pitched nose-up + yawed so the camera (below-left) sees the lit underside.
const SAUCER_ROT = { x: -0.02, y: -0.5, z: 0.055 };

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const easeOutCubic = (v) => 1 - Math.pow(1 - clamp01(v), 3);
const easeOutBack = (v) => {
  const t = clamp01(v);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

function makeBackdropTexture() {
  const w = 1024;
  const h = 576;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#02040a');
  base.addColorStop(0.55, '#050c17');
  base.addColorStop(1, '#03060d');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const radial = (cx, cy, r, stops) => {
    const rg = g.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r * w);
    for (const [t, col] of stops) rg.addColorStop(t, col);
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  };
  // Cool nebula behind the saucer / beam.
  radial(0.72, 0.42, 0.55, [[0, 'rgba(30,84,168,0.34)'], [0.42, 'rgba(20,56,126,0.17)'], [1, 'rgba(8,20,52,0)']]);
  radial(0.70, 0.32, 0.26, [[0, 'rgba(64,132,220,0.14)'], [1, 'rgba(36,88,180,0)']]);
  // Violet haze bottom-left, behind the copy column.
  radial(0.08, 0.95, 0.44, [[0, 'rgba(66,40,142,0.22)'], [0.5, 'rgba(38,24,94,0.1)'], [1, 'rgba(16,10,48,0)']]);
  // Deep vignette toward the edges.
  const vg = g.createRadialGradient(w * 0.55, h * 0.5, h * 0.25, w * 0.55, h * 0.5, w * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const STAR_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTw;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uViewScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * aTw + aPhase);
    vAlpha = uOpacity * twinkle;
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.0, aSize * uViewScale / max(-mv.z, 1.0));
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;
    float halo = pow(1.0 - d, 2.6);
    float core = smoothstep(0.42, 0.0, d);
    float v = halo * 0.42 + core * 0.75;
    gl_FragColor = vec4(vColor * (v * vAlpha), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createStars() {
  let s = 90210;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 4294967296);
  const n = STAR_COUNT;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const aSize = new Float32Array(n);
  const aPhase = new Float32Array(n);
  const aTw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = -13 - Math.pow(rnd(), 1.3) * 80;
    const dist = 10.5 - z;
    pos[i * 3] = (rnd() * 2 - 1) * dist * 0.62;
    pos[i * 3 + 1] = (rnd() * 2 - 1) * dist * 0.34;
    pos[i * 3 + 2] = z;
    const r = rnd();
    let cr = 0.86 + rnd() * 0.14;
    let cg = 0.9 + rnd() * 0.1;
    let cb = 1.0;
    if (r < 0.14) { cr = 1.0; cg = 0.88; cb = 0.76; }
    else if (r < 0.5) { cr = 0.7; cg = 0.85; cb = 1.0; }
    const bright = 0.3 + Math.pow(rnd(), 2.2) * 0.95;
    col[i * 3] = cr * bright;
    col[i * 3 + 1] = cg * bright;
    col[i * 3 + 2] = cb * bright;
    aSize[i] = 0.022 + Math.pow(rnd(), 4.5) * 0.12;
    aPhase[i] = rnd() * 6.283;
    aTw[i] = 0.6 + rnd() * 1.8;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
  geo.setAttribute('aTw', new THREE.BufferAttribute(aTw, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uViewScale: { value: 1600 },
    },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -50;
  return { points, mat, geo };
}

export function createHomeStage(canvas, options = {}) {
  const maxPixelRatio = options.maxPixelRatio || 1.25;
  const framing = { focusX: 0, focusY: 0, zoom: 1, ...(options.framing || {}) };

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: options.antialias !== false,
    alpha: false,
    depth: true,
    stencil: false,
    powerPreference: 'default',
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x03060c, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03060c);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 260);

  // --- Backdrop (deep-space gradient + nebula) ---------------------------------
  const backdropTex = makeBackdropTexture();
  const backdropMat = new THREE.MeshBasicMaterial({
    map: backdropTex,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(170, 96), backdropMat);
  backdrop.position.set(0, 0, -48);
  backdrop.renderOrder = -100;
  backdrop.frustumCulled = false;
  scene.add(backdrop);

  // --- Stars --------------------------------------------------------------------
  const stars = createStars();
  const starPoints = stars.points;
  scene.add(starPoints);

  // --- Lights (saucer PBR materials; no lights ship inside saucer.js) -----------
  scene.add(new THREE.HemisphereLight(0x9db9ff, 0x0c111e, 0.55));
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
  keyLight.position.set(-4.2, 5.2, 6.4);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x6fb4ff, 2.6);
  rimLight.position.set(5.5, 2.5, -5);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0x93b0e6, 0.85);
  fillLight.position.set(4.5, -1.2, 5.8);
  scene.add(fillLight);
  const beamLight = new THREE.PointLight(0x9fe4ff, 0, 13, 2);
  beamLight.position.set(BASE_X, SAUCER_Y - 1.25, 1.15);
  scene.add(beamLight);

  // --- Models & beam ------------------------------------------------------------
  const rig = new THREE.Group();
  rig.name = 'Rig';
  scene.add(rig);

  const saucer = createSaucer();
  rig.add(saucer);

  const mandrake = createMandrake();
  rig.add(mandrake);
  const mU = mandrake.userData;
  const coreU = mU.core.material.uniforms;
  const glowU = mU.glow.material.uniforms;
  const auraU = mU.aura.material.uniforms;
  const emitterGlowMat = saucer.userData.emitterGlow.material;
  const lampGlowMats = saucer.userData.lampGlows.map((m) => m.material);
  mandrake.visible = false;

  const beam = createBeam();
  beam.group.position.set(BASE_X, SAUCER_Y - 0.29, 0.05);
  rig.add(beam.group);

  // Cache saucer materials once so the intro can fade them in and restore opaque state after.
  const saucerMats = [];
  saucer.traverse((obj) => {
    if (!obj.isMesh || !obj.material || Array.isArray(obj.material)) return;
    if (saucerMats.some((entry) => entry.mat === obj.material)) return;
    saucerMats.push({
      mat: obj.material,
      transparent: obj.material.transparent,
      opacity: obj.material.opacity,
      depthWrite: obj.material.depthWrite,
    });
  });
  let saucerFade = 1;
  function setSaucerFade(alpha) {
    if (alpha >= 0.999) {
      if (saucerFade < 0.999) {
        for (const e of saucerMats) {
          e.mat.transparent = e.transparent;
          e.mat.opacity = e.opacity;
          e.mat.depthWrite = e.depthWrite;
        }
      }
      saucerFade = 1;
      return;
    }
    saucerFade = alpha;
    for (const e of saucerMats) {
      e.mat.transparent = true;
      e.mat.opacity = e.opacity * alpha;
    }
  }

  let aspect = 1.6;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let viewScalePx = 1600;
  let lastT = 0;
  const info = { beamPower: 0, beamLight: 0 };

  function resize(w, h, pr) {
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    pixelRatio = Math.min(pr || 1, maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    aspect = width / height;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    viewScalePx = (height * pixelRatio) / (2 * Math.tan((FOV * Math.PI) / 360));
    stars.mat.uniforms.uViewScale.value = viewScalePx;
  }

  function setFraming(next) {
    Object.assign(framing, next);
  }

  function apply(t, look = {}) {
    const px = look.px || 0;
    const py = look.py || 0;
    const scroll = look.scroll || 0;
    lastT = t;

    // --- Stars & backdrop fade in -----------------------------------------------
    stars.mat.uniforms.uOpacity.value = easeOutCubic(clamp01(t / TIMELINE.starsEnd));
    stars.mat.uniforms.uTime.value = t;

    // --- Saucer flies in from upper-right / far, then hovers ---------------------
    const pS = clamp01((t - TIMELINE.saucerStart) / (TIMELINE.saucerEnd - TIMELINE.saucerStart));
    const eS = easeOutCubic(pS);
    const oneS = 1 - eS;
    const settleP = clamp01((t - 2.05) / 0.95);
    const settle = Math.sin(settleP * Math.PI * 2) * Math.pow(1 - settleP, 2);
    const idleS = smooth01((t - 2.45) / 1.35);
    const sAlpha = smooth01(pS / 0.2);
    saucer.visible = t >= TIMELINE.saucerStart;
    if (saucer.visible) {
      saucer.position.set(
        BASE_X + oneS * 3.5 - settle * 0.04,
        SAUCER_Y + oneS * 2.9 - settle * 0.12 + Math.sin(t * 0.9 + 0.4) * 0.065 * idleS,
        oneS * -4.6
      );
      saucer.scale.setScalar(0.66 + 0.34 * easeOutCubic(clamp01(pS / 0.86)) + settle * 0.02);
      saucer.rotation.set(
        SAUCER_ROT.x + oneS * 0.24 + Math.sin(t * 0.53 + 1.0) * 0.02 * idleS,
        SAUCER_ROT.y - oneS * 0.5 + Math.sin(t * 0.41 + 0.3) * 0.035 * idleS,
        SAUCER_ROT.z + oneS * 0.42 + settle * 0.05 + Math.sin(t * 0.62) * 0.035 * idleS
      );
      setSaucerFade(sAlpha);
      if (sAlpha >= 0.999) {
        // Underside emitter pool follows the beam; lamps get a faint warm flicker.
        emitterGlowMat.opacity = 0.75 * (0.55 + 0.45 * Math.min(1, info.beamPower * 1.2)) * (1 + 0.14 * Math.sin(t * 2.3));
        for (let i = 0; i < lampGlowMats.length; i++) {
          lampGlowMats[i].opacity = 0.9 * (0.86 + 0.14 * Math.sin(t * 1.6 + i * 1.4));
        }
      }
    }

    // --- Beam ignites from the emitter -------------------------------------------
    const pB = clamp01((t - TIMELINE.beamStart) / (TIMELINE.beamEnd - TIMELINE.beamStart));
    const eB = easeOutCubic(pB);
    const flash = pB > 0 ? Math.pow(1 - pB, 2.0) : 0;
    const breath = 0.93 + 0.07 * Math.sin(t * 1.45);
    const beamPower = pB > 0 ? eB * breath : 0;
    const pP = smooth01((t - TIMELINE.particlesStart) / (TIMELINE.particlesEnd - TIMELINE.particlesStart));
    const particleAlpha = pP * (0.86 + 0.14 * Math.sin(t * 1.15));
    beam.setState({
      time: t,
      stretch: eB,
      power: beamPower,
      flash,
      particleAlpha: pP > 0 ? particleAlpha : 0,
      viewScale: viewScalePx,
    });
    beam.group.visible = beamPower > 0.0005 || pP > 0;
    beamLight.intensity = beamPower * (15 + 4.5 * Math.sin(t * 1.45 + 0.6)) * (1 + 0.8 * flash);
    info.beamPower = beamPower;
    info.beamLight = beamLight.intensity;

    // --- Mandrake descends inside the beam, then bobs and sways ------------------
    mandrake.visible = t > TIMELINE.mandrakeStart;
    if (mandrake.visible) {
      const pM = clamp01((t - TIMELINE.mandrakeStart) / (TIMELINE.mandrakeEnd - TIMELINE.mandrakeStart));
      const oneM = 1 - easeOutCubic(pM);
      const msP = clamp01((t - 2.95) / 0.75);
      const mSettle = Math.sin(msP * Math.PI * 2) * Math.pow(1 - msP, 2);
      const alpha = smooth01(pM / 0.42);
      const idleM = smooth01((t - 3.25) / 1.1);
      mandrake.position.set(
        BASE_X - 0.03 + Math.sin(t * 0.5 + 1.3) * 0.05 * idleM,
        MANDRAKE_FEET_Y + oneM * 1.35 - mSettle * 0.05 + Math.sin(t * 1.25 + 0.7) * 0.075 * idleM,
        0.38
      );
      mandrake.scale.setScalar(0.5 + 0.5 * easeOutBack(pM));
      mandrake.rotation.set(
        Math.sin(t * 0.7 + 0.5) * 0.028 * idleM,
        Math.sin(t * 0.5 + 1.1) * 0.085 * idleM,
        Math.sin(t * 0.85 + 0.2) * 0.045 * idleM
      );
      coreU.uOpacity.value = 0.97 * alpha;
      coreU.uGain.value = 0.94 + 0.6 * Math.pow(1 - pM, 2) + 0.02 * Math.sin(t * 2.1) * idleM;
      glowU.uStrength.value = 1.0 * alpha * (1 + 0.5 * (1 - pM));
      auraU.uStrength.value = 0.13 * alpha * (1 + 0.8 * (1 - pM));
      mU.update(t);
    }

    // --- Camera: framing zoom + pointer/scroll parallax --------------------------
    const zoom = Math.max(1, TARGET_ASPECT / aspect) * framing.zoom;
    const dist = D0 * zoom;
    camera.position.set(framing.focusX + px * 0.36, framing.focusY - py * 0.22 + scroll * 0.04, dist);
    camera.lookAt(framing.focusX + px * 0.11, framing.focusY - py * 0.055, 0);
    rig.position.y = scroll * 0.36;
    starPoints.rotation.y = -px * 0.03;
    starPoints.rotation.x = py * 0.02;
    starPoints.position.y = scroll * 0.12;
  }

  function render() {
    renderer.render(scene, camera);
  }

  function getState() {
    return {
      time: lastT,
      width,
      height,
      aspect,
      pixelRatio,
      camera: [camera.position.x, camera.position.y, camera.position.z],
      rigY: rig.position.y,
      starsOpacity: stars.mat.uniforms.uOpacity.value,
      beamPower: info.beamPower,
      beamLight: info.beamLight,
      saucer: {
        visible: saucer.visible,
        x: saucer.position.x,
        y: saucer.position.y,
        z: saucer.position.z,
        scale: saucer.scale.x,
        rotX: saucer.rotation.x,
        rotY: saucer.rotation.y,
        rotZ: saucer.rotation.z,
      },
      mandrake: {
        visible: mandrake.visible,
        y: mandrake.position.y,
        scale: mandrake.scale.x,
        opacity: coreU.uOpacity.value,
      },
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
  }

  function dispose() {
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) m.dispose();
    });
    backdropTex.dispose();
    renderer.dispose();
  }

  return { renderer, scene, camera, resize, setFraming, apply, render, getState, dispose };
}
