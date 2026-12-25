import * as THREE from 'three';

// Volumetric tractor beam: additive layered cones + origin glow + drifting dust.
// Local space: origin at the saucer's underside emitter, extending down -Y.

export const BEAM = { length: 6.4, topRadius: 0.52, spread: 0.32 };

const LENGTH = BEAM.length;
const DUST_COUNT = 170;

function glowTexture(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) g.addColorStop(t, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const NOISE_GLSL = /* glsl */ `
  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
`;

const CONE_VERT = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const CONE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uLen;
  uniform float uBodyPow;
  uniform float uCorePow;
  uniform vec3 uColorHot;
  uniform vec3 uColorCool;
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vV;
  ${NOISE_GLSL}
  void main() {
    float v = clamp(-vPos.y / uLen, 0.0, 1.0);
    float facing = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);

    // A ray through the middle of the cone crosses the most "volume"; silhouette edges fade out.
    float body = pow(facing, uBodyPow);
    float core = pow(facing, uCorePow);

    // Slow drifting 3D noise gives soft filaments (one octave; the beam is fill-rate bound).
    vec3 q = vec3(vPos.xz * 1.35, vPos.y * 0.75 + uTime * 0.5);
    float n1 = vnoise(q + vec3(0.0, 0.0, uTime * 0.11));
    float filaments = 0.68 + 0.36 * n1;

    // Faint scan bands sliding down the beam.
    float bands = 0.94 + 0.06 * sin(v * 34.0 - uTime * 1.9 + n1 * 3.0);

    float startFade = smoothstep(0.0, 0.05, v + 0.015);
    float distFade = mix(1.12, 0.34, smoothstep(0.0, 0.9, v));
    float endFade = 1.0 - smoothstep(0.82, 1.0, v);

    float glow = (body * 0.82 + core * 0.55) * filaments * bands * distFade * startFade * endFade;

    vec3 col = mix(uColorCool, uColorHot, clamp(pow(facing, 3.5) * (1.1 - v * 0.45), 0.0, 1.0));
    col = mix(col, uColorHot, core * 0.6);

    gl_FragColor = vec4(col * (glow * uIntensity), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const DUST_VERT = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uViewScale;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    float life = fract(aSeed + uTime * aSpeed * 0.085);
    vec3 p = position;
    p.y += (life - 0.5) * 1.5;
    p.x += sin(uTime * 0.7 + aSeed * 40.0) * 0.13;
    p.z += cos(uTime * 0.55 + aSeed * 23.0) * 0.13;
    float fade = smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.72, 1.0, life));
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.6 + aSeed * 91.0);
    vAlpha = fade * twinkle * uAlpha;
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.0, aSize * uViewScale / max(-mv.z, 0.6));
  }
`;

const DUST_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = length(c);
    if (d > 1.0) discard;
    float a = pow(1.0 - d, 2.4);
    vec3 col = mix(vec3(0.42, 0.78, 1.0), vec3(1.0), smoothstep(0.55, 0.95, vSeed));
    gl_FragColor = vec4(col * (a * vAlpha * 1.35), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function coneGeometry(rTop, rBottom) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, LENGTH, 64, 12, true);
  geo.translate(0, -LENGTH / 2, 0);
  return geo;
}

function coneMaterial(opts) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uLen: { value: LENGTH },
      uBodyPow: { value: opts.bodyPow },
      uCorePow: { value: opts.corePow },
      uColorHot: { value: new THREE.Color(opts.hot) },
      uColorCool: { value: new THREE.Color(opts.cool) },
    },
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

export function createBeam() {
  const group = new THREE.Group();
  group.name = 'Beam';

  // Outer volume.
  const outerMat = coneMaterial({ hot: 0xd9f6ff, cool: 0x2f7dff, bodyPow: 2.2, corePow: 6.5 });
  const outer = new THREE.Mesh(coneGeometry(BEAM.topRadius, BEAM.topRadius + BEAM.spread * LENGTH), outerMat);
  outer.frustumCulled = false;
  outer.renderOrder = 10;
  group.add(outer);

  // Hot inner column.
  const innerMat = coneMaterial({ hot: 0xffffff, cool: 0x8fe6ff, bodyPow: 1.5, corePow: 8.0 });
  const inner = new THREE.Mesh(coneGeometry(0.17, 0.17 + 0.075 * LENGTH), innerMat);
  inner.frustumCulled = false;
  inner.renderOrder = 11;
  group.add(inner);

  // Emitter glow: wide soft halo + tight white-hot blob.
  const haloTex = glowTexture(256, [
    [0.0, 'rgba(255,255,255,1)'],
    [0.22, 'rgba(214,246,255,0.78)'],
    [0.5, 'rgba(116,206,255,0.3)'],
    [0.78, 'rgba(60,140,255,0.08)'],
    [1.0, 'rgba(40,110,255,0)'],
  ]);
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, -0.02, 0.22);
  halo.renderOrder = 13;
  group.add(halo);

  const hotTex = glowTexture(128, [
    [0.0, 'rgba(255,255,255,1)'],
    [0.35, 'rgba(236,251,255,0.85)'],
    [0.7, 'rgba(150,225,255,0.22)'],
    [1.0, 'rgba(110,195,255,0)'],
  ]);
  const hotMat = new THREE.SpriteMaterial({
    map: hotTex, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  });
  const hot = new THREE.Sprite(hotMat);
  hot.position.set(0, -0.03, 0.28);
  hot.renderOrder = 14;
  group.add(hot);

  // Dust / sparks drifting inside the cone.
  let seed = 20261216;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 4294967296);
  const pos = new Float32Array(DUST_COUNT * 3);
  const aSeed = new Float32Array(DUST_COUNT);
  const aSize = new Float32Array(DUST_COUNT);
  const aSpeed = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i++) {
    const depth = 0.2 + rnd() * 5.3;
    const radius = (BEAM.topRadius + BEAM.spread * depth) * (0.12 + 0.74 * Math.sqrt(rnd()));
    const angle = rnd() * Math.PI * 2;
    pos[i * 3] = Math.cos(angle) * radius;
    pos[i * 3 + 1] = -depth;
    pos[i * 3 + 2] = Math.sin(angle) * radius * 0.85;
    aSeed[i] = rnd();
    aSize[i] = 0.016 + Math.pow(rnd(), 2.2) * 0.05;
    aSpeed[i] = 0.45 + rnd() * 0.75;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uViewScale: { value: 1600 },
    },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 12;
  group.add(dust);

  const HALO_W = 3.8;
  const HALO_H = 2.25;

  return {
    group,
    LENGTH,
    // stretch 0..1: ignite reach; power: beam brightness (0 when off); flash: 0..1 ignition flash;
    // particleAlpha 0..1; viewScale: pixels-per-world-unit factor for dust sprites.
    setState({ time, stretch, power, flash, particleAlpha, viewScale }) {
      const e = Math.min(1, Math.max(0, stretch));
      const sy = 0.03 + 0.97 * e;
      const sxz = 0.5 + 0.5 * e;
      outer.scale.set(sxz, sy, sxz);
      inner.scale.set(0.42 + 0.58 * e, sy, 0.42 + 0.58 * e);
      outerMat.uniforms.uTime.value = time;
      innerMat.uniforms.uTime.value = time;
      outerMat.uniforms.uIntensity.value = power * (0.125 + 0.2 * flash);
      innerMat.uniforms.uIntensity.value = power * (0.06 + 0.3 * flash);
      outer.visible = power > 0.0005;
      inner.visible = power > 0.0005;

      const appear = Math.min(1, power * 1.35);
      const haloK = (0.34 + 0.66 * e) * (1 + 0.38 * flash);
      halo.scale.set(HALO_W * haloK, HALO_H * haloK, 1);
      haloMat.opacity = Math.min(1, appear * (0.28 + 0.3 * flash));
      halo.visible = appear > 0.002;
      const hotK = (0.28 + 0.72 * e) * (1 + 0.5 * flash);
      hot.scale.set(1.35 * hotK, 0.86 * hotK, 1);
      hotMat.opacity = Math.min(1, appear * (0.55 + 0.35 * flash));
      hot.visible = appear > 0.002;

      dustMat.uniforms.uTime.value = time;
      dustMat.uniforms.uAlpha.value = particleAlpha;
      dustMat.uniforms.uViewScale.value = viewScale;
      dust.visible = particleAlpha > 0.001;
    },
    dispose() {
      for (const obj of [outer, inner, dust]) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
      haloTex.dispose();
      hotTex.dispose();
      haloMat.dispose();
      hotMat.dispose();
      dustGeo.dispose();
    },
  };
}
