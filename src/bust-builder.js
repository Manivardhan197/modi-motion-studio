/**
 * Dual-view orthographic contour-lofted 3D bust builder & custom GLSL shader.
 * Projects exact front.png and side.png orthographic views seamlessly onto a
 * sculpted head + neck + Nehru jacket bust with real-time vertex + fragment lip-sync,
 * blinking, brow expression, head articulation, and 3D rimless glasses.
 */
import * as THREE from 'three';

// Measured exact landmarks from the 1774x887 orthographic front + side turnaround
export const LANDMARKS = {
  frontCenterX: 0.503,
  sideCenterX: 0.500,
  eyeY: 0.321,
  leftEyeX: 0.4051,  // viewer left (subject right)
  rightEyeX: 0.5994, // viewer right (subject left)
  sideEyeX: 0.2917,
  noseTipY: 0.424,
  noseTipSideX: 0.1454,
  lipSeamY: 0.524,
  lipLeftX: 0.402,
  lipRightX: 0.602,
  browY: 0.268,
  chinBottomY: 0.625,
  collarTopY: 0.635,
  neckPivotY: 0.62,
  // World-space pivot for head rotation (in bust units, height = 2.0)
  worldPivot: new THREE.Vector3(0, -0.24, -0.02),
};

const nxToX = (nx) => (nx - LANDMARKS.frontCenterX) * 2.0;
const nyToY = (ny) => (0.5 - ny) * 2.0;
const sxToZ = (sx) => (LANDMARKS.sideCenterX - sx) * 2.0;

/**
 * Cleans and interpolates raw contour samples from contours.json so white hair
 * edges near the neutral gray background never leave inward dents.
 */
function buildCleanProfile(rows, sideMode = false) {
  const valid = rows
    .filter((r) => r.minX !== null && r.maxX !== null)
    .map((r) => ({ y: r.y, minX: r.minX, maxX: r.maxX }));

  if (!valid.length) return () => ({ minX: 0.3, maxX: 0.7 });

  // Fill white-hair notches inside the crown/hair band (y < 0.30) using local max envelope
  const cleaned = valid.map((p, i) => {
    let minX = p.minX;
    let maxX = p.maxX;
    if (!sideMode && p.y > 0.04 && p.y < 0.31) {
      // Enforce near-bilateral hair fullness if one side dips into background gray
      const leftSpan = LANDMARKS.frontCenterX - minX;
      const rightSpan = maxX - LANDMARKS.frontCenterX;
      const span = Math.max(leftSpan, rightSpan);
      if (Math.abs(leftSpan - rightSpan) > 0.035) {
        minX = Math.min(minX, LANDMARKS.frontCenterX - span * 0.96);
        maxX = Math.max(maxX, LANDMARKS.frontCenterX + span * 0.96);
      }
    }
    // Gentle 5-tap median/weighted clamp for residual hair noise
    if (p.y < 0.32 && i >= 2 && i < valid.length - 2) {
      const win = valid.slice(i - 2, i + 3);
      const medMin = win.map((w) => w.minX).sort((a, b) => a - b)[2];
      const medMax = win.map((w) => w.maxX).sort((a, b) => a - b)[2];
      if (minX > medMin + 0.015) minX = medMin;
      if (maxX < medMax - 0.015) maxX = medMax;
    }
    return { y: p.y, minX, maxX };
  });

  // 3-pass binomial smooth (lighter near chin-to-collar shelf in side view)
  let pts = cleaned;
  for (let pass = 0; pass < 3; pass++) {
    pts = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return p;
      const prev = pts[i - 1];
      const next = pts[i + 1];
      // Preserve crisp jaw/beard-to-collar step on side profile
      const steepFront = sideMode && Math.abs(next.minX - prev.minX) > 0.045;
      return {
        y: p.y,
        minX: steepFront ? p.minX : prev.minX * 0.25 + p.minX * 0.5 + next.minX * 0.25,
        maxX: prev.maxX * 0.25 + p.maxX * 0.5 + next.maxX * 0.25,
      };
    });
  }

  return function sample(ny) {
    if (ny <= pts[0].y) return { minX: pts[0].minX, maxX: pts[0].maxX };
    if (ny >= pts[pts.length - 1].y) {
      const last = pts[pts.length - 1];
      return { minX: last.minX, maxX: last.maxX };
    }
    let lo = 0;
    let hi = pts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].y <= ny) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[hi];
    const t = (ny - a.y) / Math.max(1e-6, b.y - a.y);
    return {
      minX: a.minX + (b.minX - a.minX) * t,
      maxX: a.maxX + (b.maxX - a.maxX) * t,
    };
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss2(x, y, cx, cy, sx, sy) {
  const dx = (x - cx) / sx;
  const dy = (y - cy) / sy;
  return Math.exp(-(dx * dx + dy * dy));
}

/**
 * Generates a high-detail two-zone lofted bust BufferGeometry:
 *  - Upper zone (head, beard, ears, hair): elliptical/anatomical cross section
 *  - Lower zone (collar, shoulders, Modi jacket): tailored broad superellipse torso
 */
function buildBustGeometry(contours, radialSegs = 128, heightSegs = 112) {
  const sampleFront = buildCleanProfile(contours.front, false);
  const sampleSide = buildCleanProfile(contours.side, true);

  const yTop = 0.012;
  const yBot = 0.986;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const vNorm = iy / heightSegs;
    // Slightly denser sampling near the face/eyes/mouth band
    const ny = yTop + (yBot - yTop) * vNorm;
    const wy = nyToY(ny);

    const f = sampleFront(ny);
    const s = sampleSide(ny);

    // Front horizontal half-width and center
    const xMin = nxToX(f.minX);
    const xMax = nxToX(f.maxX);
    let rx = Math.max(0.015, (xMax - xMin) * 0.5);
    const cx = (xMin + xMax) * 0.5;

    // Side depth front (+Z) and back (-Z)
    let zFront = sxToZ(s.minX);
    let zBack = sxToZ(s.maxX);

    // Smoothly tuck the REAL beard underside (measured at y=0.695..0.709) into the collar (no floating shelf!)
    if (ny > 0.66 && ny < 0.735) {
      const k = smoothstep(0.66, 0.728, ny);
      const collarFront = sxToZ(0.354);
      zFront = zFront * (1 - k) + collarFront * k;
    }

    // Clamp extreme ear width bulge in front profile so 3/4 ear side stays crisp
    if (!isNaN(rx) && ny > 0.28 && ny < 0.45) {
      rx = Math.min(rx, 0.485);
    }

    const cz = (zFront + zBack) * 0.5;
    let rzF = Math.max(0.015, zFront - cz);
    let rzB = Math.max(0.015, cz - zBack);

    // Taper smoothly at the very crown to close cleanly without pinching
    let capScale = 1.0;
    if (iy === 0) capScale = 0.002;
    else if (iy === 1) capScale = 0.52;
    else if (iy === 2) capScale = 0.80;

    // Smooth blend from anatomical head (0) to tailored broad jacket shoulders (1)
    const torsoBlend = smoothstep(0.625, 0.745, ny);

    // In the side profile the chest stops shorter than a full rounded ellipsoid;
    // keep shoulders wider across the chest using a superellipse exponent.
    const superPow = 1.0 * (1 - torsoBlend) + 0.56 * torsoBlend;

    // Base taper slightly closes the bottom edge
    if (iy === heightSegs) {
      rx *= 0.992;
      rzF *= 0.992;
      rzB *= 0.992;
    }

    for (let ix = 0; ix <= radialSegs; ix++) {
      const uNorm = ix / radialSegs;
      const theta = uNorm * Math.PI * 2.0; // 0 = +Z front, PI/2 = +X subject left, PI = -Z back

      const sT = Math.sin(theta);
      const cT = Math.cos(theta);

      // Superellipse shaping for crisp shoulder front/back flatness while head stays organic
      const sx = Math.sign(sT) * Math.pow(Math.abs(sT), superPow);
      const sz = Math.sign(cT) * Math.pow(Math.abs(cT), superPow);

      let px = cx + sx * rx * capScale;
      const rz = cT >= 0 ? rzF : rzB;
      let pz = cz + sz * rz * capScale;

      // ---- Anatomical 3D facial relief sculpting (aligned to measured landmarks) ----
      const frontMask = Math.max(0, cT);
      const headMask = 1.0 - smoothstep(0.58, 0.68, ny);

      // 1. Subtle nose bridge polish ONLY — the side contour already contains the exact nose silhouette!
      // (Pushing beyond zFront would exit side.png and sample background gray.)
      if (frontMask > 0.1 && headMask > 0.05) {
        const noseBridge = gauss2(px, ny, 0.0, 0.365, 0.052, 0.065);
        const noseTip = gauss2(px, ny, 0.0, LANDMARKS.noseTipY, 0.044, 0.028);
        pz += (noseBridge * 0.008 + noseTip * 0.006) * frontMask * headMask;

        // 2. Subtle eye socket concavity & brow ridge convexity
        const eyeL = gauss2(px, ny, nxToX(LANDMARKS.leftEyeX), LANDMARKS.eyeY, 0.088, 0.038);
        const eyeR = gauss2(px, ny, nxToX(LANDMARKS.rightEyeX), LANDMARKS.eyeY, 0.088, 0.038);
        const browL = gauss2(px, ny, nxToX(LANDMARKS.leftEyeX), LANDMARKS.browY, 0.105, 0.028);
        const browR = gauss2(px, ny, nxToX(LANDMARKS.rightEyeX), LANDMARKS.browY, 0.105, 0.028);
        pz -= (eyeL + eyeR) * 0.018 * frontMask * headMask;
        pz += (browL + browR) * 0.014 * frontMask * headMask;

        // 3. Gentle cheekbone fullness
        const cheekL = gauss2(px, ny, -0.23, 0.395, 0.12, 0.062);
        const cheekR = gauss2(px, ny, 0.23, 0.395, 0.12, 0.062);
        pz += (cheekL + cheekR) * 0.014 * frontMask * headMask;

        // 4. Subtle lip seam recess
        const lipCrease = gauss2(px, ny, 0.0, LANDMARKS.lipSeamY, 0.11, 0.012);
        pz -= lipCrease * 0.008 * frontMask * headMask;
      }

      // 5. Tailored Modi jacket subtle front button placket & collar ridge
      if (torsoBlend > 0.1) {
        const collar = Math.exp(-Math.pow((ny - 0.675) / 0.04, 2)) * Math.exp(-Math.pow(px / 0.32, 2));
        pz += collar * 0.022 * frontMask * torsoBlend;
        const btn = gauss2(px, ny, 0.015, 0.865, 0.045, 0.032);
        pz += btn * 0.018 * frontMask * torsoBlend;
      }

      positions.push(px, wy, pz);
      uvs.push(uNorm, 1.0 - vNorm);
    }
  }

  const rowStride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Flat solid cap at the bottom of the bust so orbiting low looks clean & finished
  const baseCenterIdx = positions.length / 3;
  const botStart = heightSegs * rowStride;
  positions.push(0, nyToY(yBot), -0.22);
  uvs.push(0.5, 0.0);
  for (let ix = 0; ix < radialSegs; ix++) {
    indices.push(botStart + ix, baseCenterIdx, botStart + ix + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  // Subtle smooth pass to eliminate any sharp chin-to-neck edge seam on mesh vertices
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds refined, toggleable 3D rimless glasses positioned right in front of the eyes
 * and curving smoothly back toward the ears so orbiting catches subtle glass glints.
 */
function buildRimlessGlasses() {
  const group = new THREE.Group();
  group.name = 'RimlessGlasses';

  const metalMat = new THREE.MeshBasicMaterial({
    color: 0xe6edf5,
    transparent: true,
    opacity: 0.72,
  });

  const lensMat = new THREE.MeshBasicMaterial({
    color: 0xdff0ff,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const eyeY = nyToY(LANDMARKS.eyeY + 0.004);
  const leftX = nxToX(LANDMARKS.leftEyeX);
  const rightX = nxToX(LANDMARKS.rightEyeX);
  const lensZ = sxToZ(0.214); // just in front of eyes, behind nose tip

  // Slightly rounded rectangular rimless lens shape
  const mkLens = (cx, mirrorSign) => {
    const w = 0.148;
    const h = 0.095;
    const r = 0.024;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

    const g = new THREE.ShapeGeometry(shape, 12);
    // Subtle wrap-around curvature
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      pos.setZ(i, -(lx * lx) * 1.15);
    }
    g.computeVertexNormals();
    const lens = new THREE.Mesh(g, lensMat);
    lens.position.set(cx, eyeY - 0.004, lensZ);
    lens.rotation.y = mirrorSign * -0.11;
    group.add(lens);

    // Subtle rimless bevel edge line
    const edgePts = shape.getPoints(28).map((p) => {
      const pz = -(p.x * p.x) * 1.15;
      return new THREE.Vector3(p.x, p.y, pz);
    });
    const edgeLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(edgePts),
      new THREE.LineBasicMaterial({ color: 0xdce6f2, transparent: true, opacity: 0.42 })
    );
    edgeLine.position.copy(lens.position);
    edgeLine.rotation.copy(lens.rotation);
    group.add(edgeLine);

    // Temple hinge + arm curving gracefully toward the ear
    const hingeX = cx + mirrorSign * 0.088;
    const earZ = sxToZ(0.575);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hingeX, eyeY + 0.012, lensZ - 0.015),
      new THREE.Vector3(hingeX + mirrorSign * 0.145, eyeY + 0.018, lensZ - 0.19),
      new THREE.Vector3(hingeX + mirrorSign * 0.215, eyeY + 0.02, earZ + 0.05),
      new THREE.Vector3(hingeX + mirrorSign * 0.21, eyeY - 0.032, earZ - 0.075),
    ]);
    const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 20, 0.0055, 8, false), metalMat);
    group.add(armMesh);
  };

  mkLens(leftX - 0.004, -1);
  mkLens(rightX + 0.004, 1);

  // Curved titanium nose bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(leftX + 0.072, eyeY + 0.01, lensZ - 0.01),
    new THREE.Vector3(0, eyeY + 0.024, lensZ + 0.026),
    new THREE.Vector3(rightX - 0.072, eyeY + 0.01, lensZ - 0.01),
  ]);
  const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 16, 0.006, 8, false), metalMat);
  group.add(bridge);

  return group;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uJawOpen;
  uniform float uSmile;
  uniform float uPucker;
  uniform float uFunnel;
  uniform float uBrowUp;
  uniform float uBreath;
  uniform float uHeadYaw;
  uniform float uHeadPitch;
  uniform float uHeadRoll;
  uniform vec3  uPivot;

  varying vec3 vRestPos;
  varying vec3 vRestNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  mat3 rotX(float a) {
    float c = cos(a), s = sin(a);
    return mat3(1.0, 0.0, 0.0,  0.0, c, -s,  0.0, s, c);
  }
  mat3 rotY(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c, 0.0, s,  0.0, 1.0, 0.0,  -s, 0.0, c);
  }
  mat3 rotZ(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c, -s, 0.0,  s, c, 0.0,  0.0, 0.0, 1.0);
  }

  void main() {
    vRestPos = position;
    vRestNormal = normalize(normal);

    vec3 p = position;
    float ny = 0.5 - p.y * 0.5;
    float frontW = smoothstep(-0.15, 0.48, vRestNormal.z);

    // 1. Subtle chest breathing expansion on torso zone
    float chestMask = smoothstep(0.64, 0.86, ny) * (1.0 - smoothstep(0.95, 1.0, ny));
    p.z += uBreath * 0.022 * chestMask * max(0.0, vRestNormal.z);
    p.y += uBreath * 0.011 * chestMask;

    // 2. Jaw & beard hinged articulation (rotates downward from below ears)
    float jawRegion = smoothstep(0.512, 0.548, ny) * (1.0 - smoothstep(0.625, 0.695, ny));
    float jawLat = exp(-pow(p.x / 0.285, 2.0));
    float jawW = jawRegion * jawLat * smoothstep(-0.05, 0.42, vRestNormal.z);
    vec3 jawPivot = vec3(0.0, 0.06, 0.14);
    float jawAngle = uJawOpen * 0.19;
    vec3 relJaw = p - jawPivot;
    p = mix(p, jawPivot + rotX(jawAngle) * relJaw, jawW);

    // 3. Lower lip rounding & funnel push
    float mouthY = exp(-pow((ny - 0.525) / 0.036, 2.0));
    float mouthX = exp(-pow(p.x / 0.145, 2.0));
    float mouthMask = mouthY * mouthX * frontW;
    p.z += (uPucker * 0.038 + uFunnel * 0.024) * mouthMask;
    p.x *= 1.0 - uPucker * 0.09 * mouthMask;

    // 4. Cheek lift & mouth corner widen on smile
    float smileRegion = exp(-pow((ny - 0.49) / 0.09, 2.0)) * smoothstep(0.04, 0.22, abs(p.x)) * (1.0 - smoothstep(0.28, 0.42, abs(p.x)));
    p.y += uSmile * 0.024 * smileRegion * frontW;
    p.z += uSmile * 0.020 * smileRegion * frontW;

    // 5. Subtle brow ridge lift
    float browRegion = exp(-pow((ny - 0.268) / 0.045, 2.0)) * exp(-pow(p.x / 0.28, 2.0)) * frontW;
    p.y += uBrowUp * 0.024 * browRegion;

    // 6. Smooth neck-to-head rotation (zero seam with jacket collar!)
    float headWeight = 1.0 - smoothstep(0.555, 0.695, ny);
    mat3 headMat = rotY(uHeadYaw * headWeight) * rotX(uHeadPitch * headWeight) * rotZ(uHeadRoll * headWeight);
    p = uPivot + headMat * (p - uPivot);
    vec3 n = normalize(headMat * normal);

    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uFrontMap;
  uniform sampler2D uSideMap;
  uniform float uJawOpen;
  uniform float uUpperLipUp;
  uniform float uLowerLipDown;
  uniform float uSmile;
  uniform float uPucker;
  uniform float uFunnel;
  uniform float uBlinkL;
  uniform float uBlinkR;
  uniform float uBrowUp;
  uniform float uBlendSharp;
  uniform float uWarmth;
  uniform vec3  uKeyColor;
  uniform vec3  uKeyDir;
  uniform vec3  uFillColor;
  uniform vec3  uRimColor;
  uniform float uAmbient;

  varying vec3 vRestPos;
  varying vec3 vRestNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  vec3 toLin(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  vec3 sampleDual(vec3 rp, vec3 rn, vec2 fOffset, vec2 sOffset) {
    vec2 uvF = vec2(${LANDMARKS.frontCenterX.toFixed(4)} + rp.x * 0.5, 0.5 + rp.y * 0.5) + fOffset;
    vec2 uvS = vec2(${LANDMARKS.sideCenterX.toFixed(4)} - rp.z * 0.5, 0.5 + rp.y * 0.5) + sOffset;

    uvF = clamp(uvF, vec2(0.002), vec2(0.998));
    uvS = clamp(uvS, vec2(0.002), vec2(0.998));

    vec3 cFront = texture2D(uFrontMap, uvF).rgb;
    vec3 cSide  = texture2D(uSideMap,  uvS).rgb;

    // Clean, natural angle blend + soft chin-to-collar tuck
    float ny = 0.5 - rp.y * 0.5;
    float isJacket = smoothstep(0.665, 0.725, ny);

    float sideMixFace = smoothstep(0.56, 0.22, rn.z);
    float sideMixJacket = smoothstep(0.44, 0.14, rn.z);
    float sideMix = mix(sideMixFace, sideMixJacket, isJacket);

    vec3 col = mix(cFront, cSide, sideMix);

    float backMask = smoothstep(-0.02, -0.48, rn.z);
    vec3 backFallback = mix(cSide, cSide * 0.90, 0.28);
    vec3 slateBack = toLin(vec3(0.30, 0.34, 0.40)) * (0.92 + 0.08 * sin(rp.x * 110.0) * sin(rp.y * 110.0));
    backFallback = mix(backFallback, slateBack, isJacket * 0.68);
    col = mix(col, backFallback, backMask * 0.85);

    // Replace any accidental background gray leaks at hair silhouettes or beard underside
    vec3 bgLin = toLin(vec3(0.737, 0.737, 0.741));
    float bgDist = length(col - bgLin);
    float hairEdgeLeak = smoothstep(0.055, 0.012, bgDist) * (1.0 - smoothstep(0.32, 0.38, ny));
    col = mix(col, toLin(vec3(0.84, 0.84, 0.85)), hairEdgeLeak);

    float underChinMask = smoothstep(0.64, 0.68, ny) * (1.0 - smoothstep(0.725, 0.755, ny));
    float chinShadowLeak = smoothstep(0.085, 0.015, bgDist) * underChinMask;
    col = mix(col, toLin(vec3(0.28, 0.25, 0.23)), chinShadowLeak * 0.86);
    return col;
  }

  void main() {
    vec3 rp = vRestPos;
    vec3 rn = normalize(vRestNormal);
    vec3 wn = normalize(vWorldNormal);
    float ny = 0.5 - rp.y * 0.5;
    float nx = ${LANDMARKS.frontCenterX.toFixed(4)} + rp.x * 0.5;

    // ---------------- Facial UV warping for lip-sync, blinks & brows ----------------
    vec2 fOff = vec2(0.0);
    vec2 sOff = vec2(0.0);

    // Smile corner pull
    float mouthMaskX = exp(-pow((nx - ${LANDMARKS.frontCenterX.toFixed(4)}) / 0.13, 2.0));
    float cornerX = smoothstep(0.03, 0.11, abs(nx - ${LANDMARKS.frontCenterX.toFixed(4)})) * exp(-pow((abs(nx - ${LANDMARKS.frontCenterX.toFixed(4)}) - 0.095) / 0.055, 2.0));
    float cornerY = exp(-pow((ny - ${LANDMARKS.lipSeamY.toFixed(4)}) / 0.035, 2.0));
    fOff.y -= cornerX * cornerY * uSmile * 0.013;
    fOff.x -= sign(nx - ${LANDMARKS.frontCenterX.toFixed(4)}) * cornerX * cornerY * uSmile * 0.008;

    // Lip pucker / round contraction horizontally
    float puckerZone = exp(-pow((ny - ${LANDMARKS.lipSeamY.toFixed(4)}) / 0.038, 2.0)) * mouthMaskX;
    fOff.x += (nx - ${LANDMARKS.frontCenterX.toFixed(4)}) * puckerZone * (uPucker * 0.24 + uFunnel * 0.12);

    // Eyebrow lift
    float browZone = exp(-pow((ny - ${LANDMARKS.browY.toFixed(4)}) / 0.038, 2.0)) * exp(-pow((nx - ${LANDMARKS.frontCenterX.toFixed(4)}) / 0.155, 2.0));
    fOff.y -= browZone * uBrowUp * 0.016;
    sOff.y -= browZone * uBrowUp * 0.014;

    // Upper & lower eyelid blink closure
    float eyeY = ${LANDMARKS.eyeY.toFixed(4)};
    float lx = ${LANDMARKS.leftEyeX.toFixed(4)};
    float rx = ${LANDMARKS.rightEyeX.toFixed(4)};
    float eyeWidth = 0.044;
    float eyeHeight = 0.024;
    float dL = length(vec2((nx - lx) / eyeWidth, (ny - eyeY) / eyeHeight));
    float dR = length(vec2((nx - rx) / eyeWidth, (ny - eyeY) / eyeHeight));
    float blinkMaskL = (1.0 - smoothstep(0.45, 1.05, dL)) * step(0.15, rn.z);
    float blinkMaskR = (1.0 - smoothstep(0.45, 1.05, dR)) * step(0.15, rn.z);

    // ---------------- Real-time mouth opening & recessed teeth/cavity ----------------
    // Tighter oval rounding on O/U vowels (matching natural reference speech frames)
    float roundAmt = clamp(uPucker * 0.9 + uFunnel * 0.35, 0.0, 1.0);
    float mouthHalfW = mix(0.090, 0.048, roundAmt) * (1.0 + uSmile * 0.14);
    float mx = (nx - ${LANDMARKS.frontCenterX.toFixed(4)}) / max(0.022, mouthHalfW);
    float seam = ${LANDMARKS.lipSeamY.toFixed(4)} - uSmile * 0.006 * (mx * mx);

    float openAmount = clamp(uJawOpen * 0.068 + uUpperLipUp * 0.018 + uLowerLipDown * 0.028 + uFunnel * 0.018, 0.0, 0.084);
    float lipCurve = max(0.0, 1.0 - mx * mx);
    lipCurve = mix(pow(lipCurve, 0.72), pow(lipCurve, 0.44), roundAmt);
    float halfOpen = openAmount * lipCurve;

    float inMouthWidth = smoothstep(1.08, 0.70, abs(mx));
    float aboveSeam = step(ny, seam);
    float frontFaceMask = smoothstep(0.28, 0.58, rn.z);

    // Part upper/lower lip UVs outward so the real mustache & lip texture wrap cleanly around the opening
    float lipWarpBand = exp(-pow((ny - seam) / 0.060, 2.0)) * inMouthWidth * frontFaceMask;
    if (aboveSeam > 0.5) {
      fOff.y -= halfOpen * 0.56 * lipWarpBand;
    } else {
      fOff.y += halfOpen * 0.86 * lipWarpBand;
    }

    vec3 albedo = sampleDual(rp, rn, fOff, sOff);

    // Subtle animated specular glint directly aligned over the photo's rimless glasses lenses
    float lensGlowL = (1.0 - smoothstep(0.55, 1.0, length(vec2((nx - lx) / 0.068, (ny - eyeY) / 0.046)))) * frontFaceMask;
    float lensGlowR = (1.0 - smoothstep(0.55, 1.0, length(vec2((nx - rx) / 0.068, (ny - eyeY) / 0.046)))) * frontFaceMask;
    vec3 gView = normalize(cameraPosition - vWorldPos);
    float glint = pow(max(0.0, dot(reflect(-normalize(uKeyDir), normalize(vWorldNormal)), gView)), 18.0);
    albedo += vec3(0.055, 0.06, 0.07) * (lensGlowL + lensGlowR) * (0.25 + glint * 0.75);

    // Composite natural upper/lower eyelid skin + soft lash line on blink (in linear space)
    vec3 lidSkin = toLin(vec3(0.71, 0.53, 0.43)) * vec3(uWarmth, 1.0, 2.0 - uWarmth);
    float lashLineL = exp(-pow((ny - (eyeY + 0.006)) / 0.0052, 2.0)) * (1.0 - smoothstep(0.5, 1.0, abs(nx - lx) / (eyeWidth * 0.85)));
    float lashLineR = exp(-pow((ny - (eyeY + 0.006)) / 0.0052, 2.0)) * (1.0 - smoothstep(0.5, 1.0, abs(nx - rx) / (eyeWidth * 0.85)));
    vec3 closedL = mix(lidSkin * 0.88, toLin(vec3(0.14, 0.10, 0.09)), lashLineL * 0.82);
    vec3 closedR = mix(lidSkin * 0.88, toLin(vec3(0.14, 0.10, 0.09)), lashLineR * 0.82);
    albedo = mix(albedo, closedL, blinkMaskL * uBlinkL);
    albedo = mix(albedo, closedR, blinkMaskR * uBlinkR);

    // Composite deep recessed mouth interior, softly shaded individual teeth & warm tongue
    if (openAmount > 0.002 && abs(mx) < 1.04 && frontFaceMask > 0.08) {
      float innerYTop = seam - halfOpen * 0.58;
      float innerYBot = seam + halfOpen * 0.88;
      float relY = (ny - innerYTop) / max(0.0001, innerYBot - innerYTop);

      float edgeAA = smoothstep(0.0, 0.11, relY) * smoothstep(1.0, 0.87, relY) * smoothstep(1.03, 0.80, abs(mx));
      float mouthAlpha = edgeAA * frontFaceMask * smoothstep(0.0018, 0.0055, openAmount);

      if (mouthAlpha > 0.001) {
        // Deep shadowed cavity (matches real indoor video depth)
        vec3 cavity = toLin(vec3(0.10, 0.032, 0.034));

        // Warm tongue sitting behind lower teeth
        float tongueMask = smoothstep(0.55, 0.84, relY) * smoothstep(0.76, 0.18, abs(mx));
        vec3 tongue = toLin(vec3(0.46, 0.19, 0.19)) * (0.62 + 0.38 * relY);
        vec3 interior = mix(cavity, tongue, tongueMask * 0.85);

        // Recessed upper teeth with realistic individual tooth divisions & mouth-corner falloff
        float teethVis = (1.0 - roundAmt * 0.72) * smoothstep(0.005, 0.018, openAmount);
        float upperTeethBand = smoothstep(0.05, 0.15, relY) * smoothstep(0.39, 0.25, relY) * smoothstep(0.78, 0.30, abs(mx));
        float toothCoord = abs(mx) * 3.8; // ~7-8 visible front teeth across width
        float toothSep = 0.74 + 0.26 * smoothstep(0.0, 0.42, abs(sin(toothCoord * 3.14159)));
        float centerMidline = 0.78 + 0.22 * smoothstep(0.0, 0.06, abs(mx));
        float cornerShade = smoothstep(0.95, 0.22, abs(mx));
        vec3 ivory = toLin(vec3(0.73, 0.67, 0.58)) * toothSep * centerMidline * (0.58 + 0.42 * cornerShade);
        interior = mix(interior, ivory, upperTeethBand * teethVis * 0.88);

        // Subtle recessed lower teeth hint on open vowels (matching reference frame 00:35 / 01:05)
        float lowerTeethBand = smoothstep(0.79, 0.89, relY) * smoothstep(0.98, 0.90, relY) * smoothstep(0.62, 0.20, abs(mx));
        float lowSep = 0.76 + 0.24 * smoothstep(0.0, 0.45, abs(sin(toothCoord * 3.14159 + 0.25)));
        interior = mix(interior, ivory * lowSep * 0.56, lowerTeethBand * smoothstep(0.36, 0.78, uJawOpen) * (1.0 - roundAmt * 0.6) * 0.62);

        // Strong upper-lip overhang shadow inside cavity + mouth corner ambient occlusion
        interior *= mix(0.30, 1.0, smoothstep(0.0, 0.32, relY));
        interior *= mix(0.45, 1.0, smoothstep(1.02, 0.48, abs(mx)));

        // Soft warm inner-lip transition border
        float lipRim = smoothstep(0.0, 0.16, edgeAA) * (1.0 - smoothstep(0.16, 0.46, edgeAA));
        albedo = mix(albedo, toLin(vec3(0.38, 0.16, 0.15)), lipRim * 0.60 * mouthAlpha);
        albedo = mix(albedo, interior, mouthAlpha);
      }
    }

    // ---------------- Upgraded studio lighting & material response ----------------
    // Subtle warm/skin chroma detection for subsurface warmth wrap (in linear space)
    vec3 srgbApprox = pow(max(albedo, vec3(0.0)), vec3(1.0 / 2.2));
    float skinMask = smoothstep(0.06, 0.18, srgbApprox.r - srgbApprox.b) * smoothstep(0.25, 0.55, srgbApprox.r);
    float hairMask = smoothstep(0.68, 0.88, dot(srgbApprox, vec3(0.333))) * (1.0 - skinMask) * (1.0 - smoothstep(0.62, 0.70, ny));

    albedo *= mix(vec3(1.0), vec3(uWarmth, 1.0, 2.0 - uWarmth), skinMask * 0.72);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 keyDir = normalize(uKeyDir);
    vec3 fillDir = normalize(vec3(0.85, 0.22, 0.75));
    vec3 rimDir = normalize(vec3(-0.35, 0.55, -0.85));

    // Soft wrap diffuse keeps baked portrait photography crisp while adding real 3D form!
    float ndlKey = max(0.0, dot(wn, keyDir));
    float wrapKey = clamp((dot(wn, keyDir) + 0.55) / 1.55, 0.0, 1.0);
    float wrapFill = clamp((dot(wn, fillDir) + 0.5) / 1.5, 0.0, 1.0);
    float rim = pow(1.0 - max(0.0, dot(wn, viewDir)), 2.8) * max(0.0, dot(wn, rimDir) + 0.35);

    // Subtle specular sheen: natural skin oil + crisp silver-hair glint
    vec3 halfKey = normalize(keyDir + viewDir);
    float specPow = mix(22.0, 48.0, hairMask);
    float spec = pow(max(0.0, dot(wn, halfKey)), specPow) * (skinMask * 0.045 + hairMask * 0.09);

    // Gentle SSS blush wrap on skin terminator
    vec3 sssTint = toLin(vec3(0.95, 0.42, 0.24)) * skinMask * smoothstep(0.0, 0.45, wrapKey) * (1.0 - ndlKey) * 0.08;

    // Blend baked photo lighting with live 3D studio lighting so lights react clearly without over-darkening!
    vec3 liveLight = vec3(uAmbient)
                   + uKeyColor * wrapKey * 0.62
                   + uFillColor * wrapFill * 0.30
                   + uRimColor * rim * (0.28 + hairMask * 0.26);

    vec3 lit = albedo * mix(vec3(1.0), liveLight, 0.72) + sssTint + uKeyColor * spec;

    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function createModiBust() {
  const loader = new THREE.TextureLoader();
  const [contours, frontTex, sideTex] = await Promise.all([
    fetch('./assets/contours.json').then((r) => r.json()),
    loader.loadAsync('./assets/front.png'),
    loader.loadAsync('./assets/side.png'),
  ]);

  for (const t of [frontTex, sideTex]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
  }

  const geometry = buildBustGeometry(contours, 128, 112);

  const uniforms = {
    uFrontMap: { value: frontTex },
    uSideMap: { value: sideTex },
    uJawOpen: { value: 0 },
    uUpperLipUp: { value: 0 },
    uLowerLipDown: { value: 0 },
    uSmile: { value: 0.08 },
    uPucker: { value: 0 },
    uFunnel: { value: 0 },
    uBlinkL: { value: 0 },
    uBlinkR: { value: 0 },
    uBrowUp: { value: 0 },
    uBreath: { value: 0 },
    uHeadYaw: { value: 0 },
    uHeadPitch: { value: 0 },
    uHeadRoll: { value: 0 },
    uPivot: { value: LANDMARKS.worldPivot.clone() },
    uBlendSharp: { value: 2.8 },
    uWarmth: { value: 1.03 },
    uKeyColor: { value: new THREE.Color(0xfff4e6) },
    uKeyDir: { value: new THREE.Vector3(-0.55, 0.45, 0.92).normalize() },
    uFillColor: { value: new THREE.Color(0xdbe8ff) },
    uRimColor: { value: new THREE.Color(0xffd7a3) },
    uAmbient: { value: 0.56 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });

  const bustMesh = new THREE.Mesh(geometry, material);
  bustMesh.name = 'ModiDualViewBust';

  // Wireframe overlay for topology inspection
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xe58e49,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
    visible: false,
  });
  const wireMesh = new THREE.Mesh(geometry, wireMat);
  wireMesh.scale.setScalar(1.002);

  // Glasses pivot parented so they rotate identically with the vertex-shader head matrix.
  // Off by default because front.png/side.png already contain sharp photorealistic rimless glasses.
  const glassesPivot = new THREE.Group();
  glassesPivot.position.copy(LANDMARKS.worldPivot);
  const glasses = buildRimlessGlasses();
  glasses.position.sub(LANDMARKS.worldPivot);
  glassesPivot.add(glasses);
  glassesPivot.visible = false;

  const root = new THREE.Group();
  root.name = 'ModiBustRoot';
  root.add(bustMesh, wireMesh, glassesPivot);

  return {
    root,
    bustMesh,
    glassesPivot,
    wireMat,
    uniforms,
    vertexCount: geometry.attributes.position.count,
    setHeadPose(yaw, pitch, roll) {
      uniforms.uHeadYaw.value = yaw;
      uniforms.uHeadPitch.value = pitch;
      uniforms.uHeadRoll.value = roll;
      // Match shader's Y * X * Z euler order for exact glasses lock!
      glassesPivot.rotation.set(pitch, yaw, roll, 'YXZ');
    },
    setGlassesVisible(v) {
      glassesPivot.visible = v;
    },
    setWireframe(v) {
      wireMat.visible = v;
    },
  };
}
