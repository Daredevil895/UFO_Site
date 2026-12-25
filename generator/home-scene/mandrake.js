import * as THREE from 'three';

// Mandrake — luminous blue spirit creature for the home scene.
// One seamless organic mesh polygonised from a smooth-blended SDF (marching
// tetrahedra, analytic gradient normals), with a fresnel-lit core and an
// additive billboard aura. Local space: origin at the feet, y up, facing +Z,
// height 2.15.

const HEIGHT = 2.15;

// ---------------------------------------------------------------------------
// SDF
// ---------------------------------------------------------------------------

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const x = (px - cx) / rx;
  const y = (py - cy) / ry;
  const z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const x1 = x / rx;
  const y1 = y / ry;
  const z1 = z / rz;
  return (k0 * (k0 - 1)) / Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1);
}

// Exact round cone between a (radius r1) and b (radius r2).
function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const qx = pax * l2 - bax * y;
  const qy = pay * l2 - bay * y;
  const qz = paz * l2 - baz * y;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

function sdf(x, y, z) {
  const ax = x < 0 ? -x : x;

  // big round head, slender torso, pear belly: blended into one egg silhouette
  let d = sdEllipsoid(x, y, z, 0, 1.735, 0.02, 0.395, 0.415, 0.385);
  d = smin(d, sdEllipsoid(x, y, z, 0, 0.95, 0.01, 0.25, 0.41, 0.225), 0.085);
  d = smin(d, sdEllipsoid(x, y, z, 0, 0.5, 0.02, 0.33, 0.4, 0.3), 0.16);

  // two little root feet (mirrored)
  d = smin(d, sdEllipsoid(ax, y, z, 0.072, 0.088, 0.055, 0.058, 0.088, 0.098), 0.05);

  // arms: spread out, drooping slightly, tips a touch forward
  let arm = sdRoundCone(ax, y, z, 0.19, 1.055, 0.015, 0.48, 0.995, 0.06, 0.07, 0.052);
  arm = smin(arm, sdRoundCone(ax, y, z, 0.48, 0.995, 0.06, 0.8, 0.87, 0.1, 0.052, 0.03), 0.035);
  d = smin(d, arm, 0.045);

  return d;
}

function gradient(x, y, z, out) {
  const e = 0.0035;
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
  const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
  const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
}

// ---------------------------------------------------------------------------
// Marching tetrahedra over a regular grid (Kuhn split, edge-cached vertices)
// ---------------------------------------------------------------------------

const CUBE = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
];
const TETS = [
  [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6],
  [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6],
];

function buildGeometry() {
  const h = 0.032;
  // x bounds are a whole number of cells each side so the mesh is exactly mirrored
  const min = [-0.96, -0.06, -0.44];
  const max = [0.96, 2.22, 0.48];
  const nx = Math.ceil((max[0] - min[0]) / h) + 1;
  const ny = Math.ceil((max[1] - min[1]) / h) + 1;
  const nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const total = nx * ny * nz;
  const vals = new Float32Array(total);

  for (let k = 0; k < nz; k++) {
    const z = min[2] + k * h;
    for (let j = 0; j < ny; j++) {
      const y = min[1] + j * h;
      const row = nx * (j + ny * k);
      for (let i = 0; i < nx; i++) vals[row + i] = sdf(min[0] + i * h, y, z);
    }
  }

  const positions = [];
  const vertOf = new Map();
  const tris = [];
  const cg = new Int32Array(8);
  const cv = new Float32Array(8);

  const pa = [0, 0, 0];
  const pb = [0, 0, 0];
  const gridPoint = (g, out) => {
    const i = g % nx;
    const r = (g - i) / nx;
    const j = r % ny;
    const k = (r - j) / ny;
    out[0] = min[0] + i * h;
    out[1] = min[1] + j * h;
    out[2] = min[2] + k * h;
  };

  const vertexOnEdge = (ga, gb) => {
    const key = ga < gb ? ga * total + gb : gb * total + ga;
    const hit = vertOf.get(key);
    if (hit !== undefined) return hit;
    gridPoint(ga, pa);
    gridPoint(gb, pb);
    const t = vals[ga] / (vals[ga] - vals[gb]);
    positions.push(pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t);
    const id = positions.length / 3 - 1;
    vertOf.set(key, id);
    return id;
  };

  const tri = (a, b, c) => tris.push(a, b, c);
  const ins = [];
  const outs = [];

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let neg = 0;
        // mirror the Kuhn diagonal on the left half so the mesh tessellation (not just the SDF) is symmetric
        const flip = i * 2 < nx - 1 ? 1 : 0;
        for (let n = 0; n < 8; n++) {
          const c = CUBE[n ^ flip];
          const g = i + c[0] + nx * (j + c[1] + ny * (k + c[2]));
          cg[n] = g;
          const v = vals[g];
          cv[n] = v;
          if (v < 0) neg++;
        }
        if (neg === 0 || neg === 8) continue;

        for (let t = 0; t < 6; t++) {
          const tet = TETS[t];
          ins.length = 0;
          outs.length = 0;
          for (let n = 0; n < 4; n++) {
            const c = tet[n];
            if (cv[c] < 0) ins.push(c);
            else outs.push(c);
          }
          const ni = ins.length;
          if (ni === 0 || ni === 4) continue;
          if (ni === 1) {
            const a = ins[0];
            tri(vertexOnEdge(cg[a], cg[outs[0]]), vertexOnEdge(cg[a], cg[outs[1]]), vertexOnEdge(cg[a], cg[outs[2]]));
          } else if (ni === 3) {
            const a = outs[0];
            tri(vertexOnEdge(cg[a], cg[ins[0]]), vertexOnEdge(cg[a], cg[ins[1]]), vertexOnEdge(cg[a], cg[ins[2]]));
          } else {
            const i0 = ins[0];
            const i1 = ins[1];
            const o0 = outs[0];
            const o1 = outs[1];
            const a = vertexOnEdge(cg[i0], cg[o0]);
            const b = vertexOnEdge(cg[i0], cg[o1]);
            const c = vertexOnEdge(cg[i1], cg[o1]);
            const d = vertexOnEdge(cg[i1], cg[o0]);
            tri(a, b, c);
            tri(a, c, d);
          }
        }
      }
    }
  }

  // smooth normals from the SDF gradient
  const count = positions.length / 3;
  const normals = new Float32Array(positions.length);
  const g = [0, 0, 0];
  for (let v = 0; v < count; v++) {
    gradient(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2], g);
    normals[v * 3] = g[0];
    normals[v * 3 + 1] = g[1];
    normals[v * 3 + 2] = g[2];
  }

  // marching tables give no winding: orient each face along the gradient
  const index = new Uint32Array(tris.length);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t];
    const b = tris[t + 1];
    const c = tris[t + 2];
    const axp = positions[a * 3], ayp = positions[a * 3 + 1], azp = positions[a * 3 + 2];
    const bx = positions[b * 3] - axp, by = positions[b * 3 + 1] - ayp, bz = positions[b * 3 + 2] - azp;
    const cx = positions[c * 3] - axp, cy = positions[c * 3 + 1] - ayp, cz = positions[c * 3 + 2] - azp;
    const fnx = by * cz - bz * cy;
    const fny = bz * cx - bx * cz;
    const fnz = bx * cy - by * cx;
    const gnx = normals[a * 3] + normals[b * 3] + normals[c * 3];
    const gny = normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1];
    const gnz = normals[a * 3 + 2] + normals[b * 3 + 2] + normals[c * 3 + 2];
    if (fnx * gnx + fny * gny + fnz * gnz < 0) {
      index[t] = a; index[t + 1] = c; index[t + 2] = b;
    } else {
      index[t] = a; index[t + 1] = b; index[t + 2] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBreath;
  uniform float uShell;
  varying vec3 vN;
  varying vec3 vWPos;
  varying vec3 vRest;

  void main() {
    vRest = position;
    vec3 p = position;
    // gentle breathing swell, strongest around chest and arms
    float w = 0.3 + 0.7 * smoothstep(0.2, 1.1, position.y);
    float wave = sin(uTime * 1.7 - position.y * 1.9 + position.x * 1.3);
    p += normal * (uShell + wave * uBreath * w);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWPos = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CORE_FRAG = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uLight;
  uniform vec3 uRim;
  uniform float uTime;
  uniform float uGain;
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vWPos;
  varying vec3 vRest;

  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);

    // baked key + fill: deep saturated shade, cyan where the inner light reaches
    vec3 L1 = normalize(vec3(-0.5, 0.72, 0.58));
    vec3 L2 = normalize(vec3(0.75, -0.15, 0.25));
    float key = clamp(dot(N, L1), 0.0, 1.0);
    float fill = clamp(dot(N, L2), 0.0, 1.0);
    float hy = clamp(vRest.y / 2.15, 0.0, 1.0);

    float shade = key * 0.8 + fill * 0.2 + smoothstep(0.2, 0.95, hy) * 0.14 + 0.04;
    vec3 col = mix(uDeep, uMid, smoothstep(0.08, 0.78, shade));
    col = mix(col, uLight, smoothstep(0.55, 1.0, shade) * 0.42);

    // inner heart light, pulsing slowly
    vec3 hp = vRest - vec3(0.0, 0.84, 0.12);
    float heart = exp(-dot(hp, hp) * 8.0);
    float pulse = 1.0 + 0.12 * sin(uTime * 2.1);
    col += uLight * heart * (0.2 + 0.8 * ndv) * 0.5 * pulse;

    // glowing root tips
    col += uMid * smoothstep(0.4, 0.06, hy) * 0.45;
    col += uLight * pow(smoothstep(0.22, 0.02, hy), 2.0) * 0.25;

    // soft glossy sheen
    col += uRim * pow(key, 9.0) * 0.35;

    // luminous edge: wide cyan glow, then a hot rim
    float fres = 1.0 - ndv;
    col += uLight * pow(fres, 1.7) * 0.4;
    col = mix(col, uRim, smoothstep(0.1, 0.9, pow(fres, 2.3)) * 0.9);

    gl_FragColor = vec4(col * uGain, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Normal-expanded additive glow shell hugging the silhouette.
const GLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uStrength;
  varying vec3 vN;
  varying vec3 vWPos;
  varying vec3 vRest;

  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWPos);
    float f = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
    // fade out before the shell's own silhouette so the fringe has no hard edge
    float glow = pow(f, uPower) * smoothstep(1.0, 0.78, f) * uStrength;
    glow *= smoothstep(-0.02, 0.4, vRest.y);
    gl_FragColor = vec4(uColor * glow, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Camera-facing additive aura: gaussian bloom around the creature.
const AURA_VERT = /* glsl */ `
  uniform vec2 uSize;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 center = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 mv = viewMatrix * center;
    mv.xy += position.xy * uSize;
    gl_Position = projectionMatrix * mv;
  }
`;

const AURA_FRAG = /* glsl */ `
  uniform vec3 uColorIn;
  uniform vec3 uColorOut;
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float g = max(exp(-r * r * 5.0) - 0.0067, 0.0) * 1.0067;
    vec3 col = mix(uColorIn, uColorOut, smoothstep(0.05, 0.7, r));
    gl_FragColor = vec4(col * g * uStrength, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export function createMandrake() {
  const geometry = buildGeometry();

  const uTime = { value: 0 };
  const uBreath = { value: 0.011 };

  const coreMaterial = new THREE.ShaderMaterial({
    name: 'MandrakeCore',
    uniforms: {
      uTime,
      uBreath,
      uShell: { value: 0 },
      uDeep: { value: new THREE.Color(0x0b34a8) },
      uMid: { value: new THREE.Color(0x1c7cf0) },
      uLight: { value: new THREE.Color(0x5cc8ff) },
      uRim: { value: new THREE.Color(0xeafcff) },
      uGain: { value: 1.02 },
      uOpacity: { value: 0.97 },
    },
    vertexShader: VERT,
    fragmentShader: CORE_FRAG,
    transparent: true,
    depthWrite: true,
  });

  const core = new THREE.Mesh(geometry, coreMaterial);
  core.name = 'MandrakeCore';
  core.renderOrder = 0;

  const glowMaterial = new THREE.ShaderMaterial({
    name: 'MandrakeGlow',
    uniforms: {
      uTime,
      uBreath,
      uShell: { value: 0.022 },
      uColor: { value: new THREE.Color(0x66d4ff) },
      uPower: { value: 1.7 },
      uStrength: { value: 1.0 },
    },
    vertexShader: VERT,
    fragmentShader: GLOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(geometry, glowMaterial);
  glow.name = 'MandrakeGlow';
  glow.renderOrder = 1;

  const auraMaterial = new THREE.ShaderMaterial({
    name: 'MandrakeAura',
    uniforms: {
      uSize: { value: new THREE.Vector2(2.9, 3.7) },
      uColorIn: { value: new THREE.Color(0x8fdcff) },
      uColorOut: { value: new THREE.Color(0x1f6cff) },
      uStrength: { value: 0.13 },
    },
    vertexShader: AURA_VERT,
    fragmentShader: AURA_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), auraMaterial);
  aura.name = 'MandrakeAura';
  aura.position.set(0, 1.02, 0);
  aura.frustumCulled = false;
  aura.renderOrder = -1;

  const group = new THREE.Group();
  group.name = 'Mandrake';
  group.add(aura, core, glow);

  group.userData = {
    kind: 'mandrake',
    height: HEIGHT,
    core,
    glow,
    aura,
    uniforms: { time: uTime, breath: uBreath },
    // Optional idle shimmer/breathing; transforms stay free for the caller's bob/sway.
    update(time) {
      uTime.value = time;
    },
  };

  return group;
}
