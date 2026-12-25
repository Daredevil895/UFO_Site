import * as THREE from 'three';

// Classic retro flying saucer, procedural geometry only (no textures/models).
// Units: hull radius 2.0 (X width 4.0, round in Z), hull rim at y=0,
// underside y=-0.26, dome top y=1.14, antenna tip y=1.49. Y is up, front is +Z.

const TAU = Math.PI * 2;

function lathe(pairs, segments) {
  return new THREE.LatheGeometry(
    pairs.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  );
}

// Radial-gradient canvas texture used only for additive glow discs (procedural).
function glowTexture(stops) {
  const size = 128;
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

// Tiny procedural cube environment (soft studio blobs + cool gradient) so the
// metallic hull picks up real reflections even if the scene has no env map.
function makeEnvMap() {
  const s = 128;
  const blobsSide = (blobs) => (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0.0, '#7f97bd');
    g.addColorStop(0.45, '#33435f');
    g.addColorStop(0.55, '#1b2638');
    g.addColorStop(1.0, '#070b13');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (const [x, y, r, col] of blobs) {
      const rg = ctx.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, s, s);
    }
  };
  const radial = (inner, outer) => (ctx) => {
    const rg = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.72);
    rg.addColorStop(0, inner);
    rg.addColorStop(1, outer);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, s, s);
  };
  const draws = [
    blobsSide([[0.5, 0.3, 0.38, 'rgba(235,242,255,0.8)']]),
    blobsSide([[0.4, 0.4, 0.4, 'rgba(120,170,255,0.5)']]),
    radial('#e2ecfa', '#4b5c7c'),
    radial('#16243a', '#0a111d'),
    blobsSide([[0.3, 0.28, 0.36, 'rgba(255,250,240,0.95)'], [0.8, 0.45, 0.3, 'rgba(120,180,255,0.5)']]),
    blobsSide([[0.5, 0.35, 0.42, 'rgba(90,150,255,0.45)']]),
  ];
  const images = draws.map((fn) => {
    const c = document.createElement('canvas');
    c.width = c.height = s;
    fn(c.getContext('2d'));
    return c;
  });
  const tex = new THREE.CubeTexture(images);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function glowDisc(map, color, radius, opacity, position) {
  const mat = new THREE.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const d = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), mat);
  d.rotation.x = Math.PI / 2;
  d.position.copy(position);
  return d;
}

export function createSaucer() {
  const group = new THREE.Group();
  group.name = 'Saucer';

  // --- Materials -----------------------------------------------------------
  const env = makeEnvMap();
  // MeshStandardMaterial (no clearcoat layer) keeps the metallic env-map look at lower fill cost.
  const lowerHullMat = new THREE.MeshStandardMaterial({
    color: 0x8f9bab, metalness: 0.8, roughness: 0.32,
    envMap: env, envMapIntensity: 1.0,
  });
  const upperHullMat = new THREE.MeshStandardMaterial({
    color: 0xaab5c4, metalness: 0.82, roughness: 0.26,
    envMap: env, envMapIntensity: 1.0,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x8d99a9, metalness: 0.85, roughness: 0.22,
    envMap: env, envMapIntensity: 1.05,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe8eef6, metalness: 0.92, roughness: 0.12,
    envMap: env, envMapIntensity: 1.35,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x3a4452, metalness: 0.88, roughness: 0.36, envMap: env, envMapIntensity: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfe8ff, metalness: 0.0, roughness: 0.03,
    transparent: true, opacity: 0.38, depthWrite: false,
    emissive: 0x4fb0f0, emissiveIntensity: 1.9,
    envMap: env, envMapIntensity: 1.3,
    side: THREE.FrontSide,
  });
  const rimStripMat = new THREE.MeshStandardMaterial({
    color: 0x86dcff, emissive: 0x58c8ff, emissiveIntensity: 0.62,
    metalness: 0.2, roughness: 0.4,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffd23f, emissive: 0xffbe1a, emissiveIntensity: 1.0,
    metalness: 0.0, roughness: 0.3, toneMapped: false,
  });
  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0xcdf3ff, emissive: 0x8fe2ff, emissiveIntensity: 2.6,
    metalness: 0.0, roughness: 0.35, toneMapped: false,
  });
  const emitterCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, toneMapped: false,
  });
  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xcdf2ff, emissive: 0x8fdcff, emissiveIntensity: 1.0,
    metalness: 0.0, roughness: 0.3,
  });
  const coreOrbMat = new THREE.MeshStandardMaterial({
    color: 0xbff0ff, emissive: 0x6fd8ff, emissiveIntensity: 1.5,
    metalness: 0.0, roughness: 0.3,
  });

  // --- Hull ----------------------------------------------------------------
  // Underside bowl: centre -> rim.
  const lowerHull = new THREE.Mesh(lathe([
    [0.00, -0.260], [0.30, -0.262], [0.63, -0.262], [0.69, -0.252],
    [0.95, -0.238], [1.12, -0.232], [1.25, -0.236], [1.42, -0.225],
    [1.62, -0.192], [1.80, -0.148], [1.92, -0.105], [1.985, -0.068],
    [2.005, -0.040],
  ], 64), lowerHullMat);
  lowerHull.name = 'lowerHull';
  group.add(lowerHull);

  // Upper swept hull: rim -> shoulder.
  const upperHull = new THREE.Mesh(lathe([
    [2.000, -0.020], [2.010, -0.004], [2.000, 0.012], [1.975, 0.030],
    [1.92, 0.052], [1.82, 0.092], [1.68, 0.142], [1.52, 0.190],
    [1.38, 0.226], [1.27, 0.248], [1.20, 0.260], [1.175, 0.262],
  ], 64), upperHullMat);
  upperHull.name = 'upperHull';
  group.add(upperHull);

  // Stepped upper deck (two shallow steps) closing at the dome socket.
  const upperStep = new THREE.Mesh(lathe([
    [1.178, 0.262], [1.172, 0.278], [1.165, 0.300], [1.14, 0.320],
    [1.08, 0.332], [1.03, 0.336], [1.018, 0.350], [1.005, 0.365],
    [0.96, 0.374], [0.86, 0.390], [0.80, 0.396], [0.75, 0.400],
    [0.735, 0.392], [0.72, 0.382], [0.00, 0.382],
  ], 64), stepMat);
  upperStep.name = 'upperStep';
  group.add(upperStep);

  // Polished rim band + shoulder seam.
  const rimTrim = new THREE.Mesh(new THREE.TorusGeometry(1.998, 0.042, 8, 64), chromeMat);
  rimTrim.rotation.x = Math.PI / 2;
  rimTrim.position.y = -0.014;
  rimTrim.name = 'rimTrim';
  group.add(rimTrim);

  const shoulderGroove = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.012, 6, 64), darkMetalMat);
  shoulderGroove.rotation.x = Math.PI / 2;
  shoulderGroove.position.y = 0.236;
  shoulderGroove.name = 'shoulderGroove';
  group.add(shoulderGroove);

  // Subtle emissive rim strips.
  const rimStrips = [];
  const rimStrip = new THREE.Mesh(new THREE.TorusGeometry(1.60, 0.010, 6, 64), rimStripMat);
  rimStrip.rotation.x = Math.PI / 2;
  rimStrip.position.y = 0.171;
  rimStrip.name = 'rimStrip';
  rimStrips.push(rimStrip);
  group.add(rimStrip);

  const stepStrip = new THREE.Mesh(new THREE.TorusGeometry(1.158, 0.011, 6, 64), rimStripMat);
  stepStrip.rotation.x = Math.PI / 2;
  stepStrip.position.y = 0.303;
  stepStrip.name = 'stepStrip';
  rimStrips.push(stepStrip);
  group.add(stepStrip);

  // Hairline radial panel seams on the upper hull.
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x6c798a, metalness: 0.85, roughness: 0.4, envMap: env, envMapIntensity: 0.8,
  });
  const seamGeo = new THREE.BoxGeometry(0.009, 0.012, 0.46);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const seam = new THREE.Mesh(seamGeo, seamMat);
    seam.rotation.order = 'YXZ';
    seam.rotation.set(0.288, a, 0);
    seam.position.set(Math.sin(a) * 1.635, 0.155, Math.cos(a) * 1.635);
    group.add(seam);
  }

  // Small running lights set into the rim shoulder.
  const markers = [];
  const markerGeo = new THREE.SphereGeometry(0.020, 8, 6);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 10;
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.position.set(Math.sin(a) * 1.925, 0.052, Math.cos(a) * 1.925);
    markers.push(m);
    group.add(m);
  }

  // --- Glass dome ----------------------------------------------------------
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 48, 24, 0, TAU, 0, Math.PI * 0.60),
    glassMat
  );
  dome.position.y = 0.42;
  dome.renderOrder = 4;
  dome.name = 'dome';
  group.add(dome);

  // Additive fresnel shell: bright glass edge without relying on an env map.
  const domeRimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(0x5fb8f0) } },
    vertexShader: [
      'varying vec3 vN; varying vec3 vV;',
      'void main() {',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vN = normalize(normalMatrix * normal);',
      '  vV = normalize(-mv.xyz);',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uColor; varying vec3 vN; varying vec3 vV;',
      'void main() {',
      '  float f = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 2.3);',
      '  gl_FragColor = vec4(uColor * f, 1.0);',
      '}',
    ].join('\n'),
  });
  const domeRim = new THREE.Mesh(dome.geometry, domeRimMat);
  domeRim.position.y = 0.42;
  domeRim.scale.setScalar(1.004);
  domeRim.renderOrder = 5;
  domeRim.name = 'domeRim';
  group.add(domeRim);

  // Dark floor + chrome seat ring under the glass.
  const deck = new THREE.Mesh(new THREE.CircleGeometry(0.74, 48), darkMetalMat);
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = 0.386;
  deck.name = 'domeDeck';
  group.add(deck);

  const domeSeat = new THREE.Mesh(new THREE.TorusGeometry(0.728, 0.030, 8, 64), chromeMat);
  domeSeat.rotation.x = Math.PI / 2;
  domeSeat.position.y = 0.402;
  domeSeat.name = 'domeSeat';
  group.add(domeSeat);

  // Pilot glow inside the dome.
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.17, 0.10, 16), darkMetalMat);
  pedestal.position.y = 0.436;
  group.add(pedestal);
  const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), coreOrbMat);
  coreOrb.position.y = 0.565;
  coreOrb.name = 'coreOrb';
  group.add(coreOrb);

  // --- Antenna -------------------------------------------------------------
  const antenna = new THREE.Group();
  antenna.name = 'antenna';
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.085, 0.07, 16), darkMetalMat);
  ferrule.position.y = 1.152;
  antenna.add(ferrule);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.024, 0.30, 8), chromeMat);
  mast.position.y = 1.30;
  antenna.add(mast);
  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), rimStripMat);
  antennaTip.position.y = 1.458;
  antennaTip.name = 'antennaTip';
  antenna.add(antennaTip);
  group.add(antenna);

  // --- Underside emitter ---------------------------------------------------
  const emitterGroup = new THREE.Group();
  emitterGroup.name = 'emitter';
  emitterGroup.position.y = -0.262;

  const emitterHousing = new THREE.Mesh(new THREE.TorusGeometry(0.615, 0.055, 8, 48), darkMetalMat);
  emitterHousing.rotation.x = Math.PI / 2;
  emitterGroup.add(emitterHousing);

  const emitterTrim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.022, 6, 48), chromeMat);
  emitterTrim.rotation.x = Math.PI / 2;
  emitterTrim.position.y = -0.012;
  emitterGroup.add(emitterTrim);

  const emitterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.53, 48), emitterMat);
  emitterDisc.rotation.x = Math.PI / 2;
  emitterDisc.position.y = -0.014;
  emitterDisc.name = 'emitterDisc';
  emitterGroup.add(emitterDisc);

  const emitterCore = new THREE.Mesh(new THREE.CircleGeometry(0.25, 32), emitterCoreMat);
  emitterCore.rotation.x = Math.PI / 2;
  emitterCore.position.y = -0.02;
  emitterCore.name = 'emitterCore';
  emitterGroup.add(emitterCore);

  // Underside structural trim ring.
  const underRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.026, 6, 64), darkMetalMat);
  underRing.rotation.x = Math.PI / 2;
  underRing.position.y = 0.028;
  emitterGroup.add(underRing);

  const outerUnderRing = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.011, 6, 64), darkMetalMat);
  outerUnderRing.rotation.x = Math.PI / 2;
  outerUnderRing.position.y = 0.074;
  emitterGroup.add(outerUnderRing);

  group.add(emitterGroup);

  // --- Underside lamps + glow pools ---------------------------------------
  const glowYellow = glowTexture([
    [0.0, 'rgba(255,246,214,1)'], [0.25, 'rgba(255,224,136,0.8)'],
    [0.58, 'rgba(255,196,80,0.25)'], [1.0, 'rgba(255,180,60,0)'],
  ]);
  const glowCyan = glowTexture([
    [0.0, 'rgba(255,255,255,1)'], [0.3, 'rgba(196,240,255,0.72)'],
    [0.62, 'rgba(120,214,255,0.22)'], [1.0, 'rgba(90,190,255,0)'],
  ]);

  const lampLenses = [];
  const lampGlows = [];
  const lampHousingGeo = new THREE.TorusGeometry(0.208, 0.036, 6, 32);
  const lampLensGeo = new THREE.SphereGeometry(0.185, 16, 12);
  const lampY = -0.232;
  const lampPositions = [
    [0.90, lampY, 0.90], [-0.90, lampY, 0.90],
    [-0.90, lampY, -0.90], [0.90, lampY, -0.90],
  ];
  for (const [x, y, z] of lampPositions) {
    const housing = new THREE.Mesh(lampHousingGeo, darkMetalMat);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(x, y - 0.009, z);
    group.add(housing);

    const lens = new THREE.Mesh(lampLensGeo, lampMat);
    lens.scale.set(1, 0.42, 1);
    lens.position.set(x, y - 0.012, z);
    lens.name = 'lampLens';
    lampLenses.push(lens);
    group.add(lens);

    const glow = glowDisc(glowYellow, 0xffd878, 0.40, 0.9, new THREE.Vector3(x, -0.246, z));
    lampGlows.push(glow);
    group.add(glow);
  }

  const emitterGlow = glowDisc(glowCyan, 0xc8f3ff, 0.90, 0.75, new THREE.Vector3(0, -0.292, 0));
  emitterGlow.name = 'emitterGlow';
  group.add(emitterGlow);

  group.userData = {
    hull: [lowerHull, upperHull, upperStep],
    dome,
    domeRim,
    glassMaterial: glassMat,
    envMap: env,
    emitter: emitterDisc,
    emitterCore,
    emitterGlow,
    emitterGroup,
    lampLenses,
    lampGlows,
    lampMaterial: lampMat,
    rimStrips,
    markers,
    antenna,
    antennaTip,
    coreOrb,
  };

  return group;
}
