/**
 * Sculpted 3D Saffron-Jacket Bust Engine (Tripo H3.5 Studio Cutout Edition).
 * Uses the exact transparent 600x778 studio cutout (`./assets/saffron_bust.webp`)
 * projected cleanly onto a dense 160x160 anatomically sculpted 2.5D curved bust
 * with zero projection seams, ear smears, or chin gaps.
 *
 * Includes real-time GLSL lip-sync (recessed spaced teeth, dark oral cavity,
 * warm tongue, rounded O/U vowels), hinged jaw/beard motion, aligned eyelid
 * blinks, brow lifts, rimless glasses glints, head tilt/nod, and breathing.
 */
import * as THREE from 'three';

// Pixel-verified landmarks from saffron_bust.webp (600x778, ny=0 at top, ny=1 at bottom)
export const LANDMARKS = {
  aspect: 600 / 778, // ~0.7712
  cropCenterX: 0.495,
  cropCenterY: 0.575,
  headCenterX: 0.418,
  leftEye: { x: 0.348, y: 0.419, w: 0.041, h: 0.017 },
  rightEye: { x: 0.478, y: 0.415, w: 0.043, h: 0.017 },
  browY: 0.388,
  noseTip: { x: 0.410, y: 0.472 },
  mouth: { x: 0.418, y: 0.506, halfW: 0.068, tilt: -0.04 },
  chinY: 0.592,
  neckPivotY: 0.615,
};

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
 * Generates an anatomical curved depth-relief heightfield in local 3D space so
 * orbiting ±28° yields crisp, convincing 3D parallax across the head, nose,
 * beard, collar, and rounded saffron shoulders.
 */
function computeReliefZ(nx, ny) {
  // Broad torso cylinder (white sleeves + saffron Nehru jacket, ny=0.55..0.92)
  const torsoMask = smoothstep(0.54, 0.64, ny);
  const tx = (nx - 0.50) / 0.44;
  const torsoDome = Math.sqrt(Math.max(0, 1 - tx * tx * 0.88)) * 0.34 * torsoMask;

  // Slightly forward chest/buttons ridge
  const chestRidge = gauss2(nx, ny, 0.46, 0.72, 0.24, 0.16) * 0.09 * torsoMask;

  // Head & hair elliptical dome (nx centered ~0.418, ny=0.25..0.60)
  const hx = (nx - LANDMARKS.headCenterX) / 0.185;
  const hy = (ny - 0.425) / 0.185;
  const headR2 = hx * hx + hy * hy;
  const headDome = Math.sqrt(Math.max(0, 1 - headR2 * 0.82)) * 0.38 * smoothstep(1.25, 0.45, headR2);

  // Anatomical facial features (keeps nose/brow/beard slightly proud of cheeks)
  const noseBridge = gauss2(nx, ny, 0.412, 0.435, 0.028, 0.044) * 0.055;
  const noseTip = gauss2(nx, ny, LANDMARKS.noseTip.x, LANDMARKS.noseTip.y, 0.028, 0.022) * 0.088;
  const browL = gauss2(nx, ny, LANDMARKS.leftEye.x, LANDMARKS.browY, 0.042, 0.016) * 0.022;
  const browR = gauss2(nx, ny, LANDMARKS.rightEye.x, LANDMARKS.browY, 0.042, 0.016) * 0.022;
  const eyeSocketL = -gauss2(nx, ny, LANDMARKS.leftEye.x, LANDMARKS.leftEye.y, 0.032, 0.018) * 0.020;
  const eyeSocketR = -gauss2(nx, ny, LANDMARKS.rightEye.x, LANDMARKS.rightEye.y, 0.032, 0.018) * 0.020;
  const cheeks = (gauss2(nx, ny, 0.34, 0.475, 0.055, 0.036) + gauss2(nx, ny, 0.50, 0.475, 0.055, 0.036)) * 0.032;
  const beard = gauss2(nx, ny, 0.422, 0.548, 0.095, 0.052) * 0.046;

  // Collar transition
  const collar = gauss2(nx, ny, 0.455, 0.618, 0.13, 0.036) * 0.035;

  return Math.max(torsoDome + chestRidge, headDome) + noseBridge + noseTip + browL + browR + eyeSocketL + eyeSocketR + cheeks + beard + collar;
}

function buildSculptedPortraitGeometry(segX = 152, segY = 168) {
  const height = 2.68;
  const width = height * LANDMARKS.aspect; // ~2.067

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;          // 0 bottom, 1 top
    const ny = 1.0 - v;           // 0 top, 1 bottom (matches image coords!)
    const wy = (v - (1.0 - LANDMARKS.cropCenterY)) * height;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;        // 0 left, 1 right
      const nx = u;
      const wx = (u - LANDMARKS.cropCenterX) * width;
      const wz = computeReliefZ(nx, ny) - 0.18;

      positions.push(wx, wy, wz);
      uvs.push(u, v);
    }
  }

  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return { geom, width, height };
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

  varying vec2 vUv;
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
    vUv = uv;
    float nx = uv.x;
    float ny = 1.0 - uv.y;

    vec3 p = position;
    vec3 n = normal;

    // 1. Subtle chest breathing on saffron jacket & shoulders
    float chestMask = smoothstep(0.60, 0.78, ny) * (1.0 - smoothstep(0.88, 0.94, ny));
    p.z += uBreath * 0.022 * chestMask;
    p.y += uBreath * 0.011 * chestMask;

    // 2. Smooth jaw & beard drop — glides IN FRONT of the white collar (no backplate clip!)
    float jawMask = smoothstep(0.506, 0.538, ny) * (1.0 - smoothstep(0.576, 0.608, ny))
                  * exp(-pow((nx - ${LANDMARKS.mouth.x.toFixed(4)}) / 0.112, 2.0));
    p.y -= uJawOpen * 0.026 * jawMask;
    p.z += uJawOpen * 0.018 * jawMask;

    // 3. Subtle O/U lip rounding push
    float mouthRound = exp(-pow((ny - ${LANDMARKS.mouth.y.toFixed(4)}) / 0.028, 2.0))
                     * exp(-pow((nx - ${LANDMARKS.mouth.x.toFixed(4)}) / 0.068, 2.0));
    p.z += (uPucker * 0.032 + uFunnel * 0.020) * mouthRound;

    // 4. Cheek lift on smile
    float cheekL = exp(-pow((nx - 0.34) / 0.055, 2.0)) * exp(-pow((ny - 0.485) / 0.045, 2.0));
    float cheekR = exp(-pow((nx - 0.50) / 0.055, 2.0)) * exp(-pow((ny - 0.485) / 0.045, 2.0));
    p.y += uSmile * 0.014 * (cheekL + cheekR);
    p.z += uSmile * 0.012 * (cheekL + cheekR);

    // 5. Brow lift
    float browMask = exp(-pow((ny - ${LANDMARKS.browY.toFixed(4)}) / 0.025, 2.0))
                   * exp(-pow((nx - ${LANDMARKS.headCenterX.toFixed(4)}) / 0.12, 2.0));
    p.y += uBrowUp * 0.015 * browMask;

    // 6. Smooth neck-to-head articulation pivoting right from the white collar
    float headW = 1.0 - smoothstep(0.560, 0.635, ny);
    mat3 headMat = rotY(uHeadYaw * headW) * rotX(uHeadPitch * headW) * rotZ(uHeadRoll * headW);
    p = uPivot + headMat * (p - uPivot);
    n = normalize(headMat * n);

    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uJawOpen;
  uniform float uUpperLipUp;
  uniform float uLowerLipDown;
  uniform float uSmile;
  uniform float uPucker;
  uniform float uFunnel;
  uniform float uBlinkL;
  uniform float uBlinkR;
  uniform float uBrowUp;
  uniform float uWarmth;
  uniform vec3  uKeyColor;
  uniform vec3  uKeyDir;
  uniform vec3  uFillColor;
  uniform vec3  uRimColor;
  uniform float uAmbient;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  vec3 toLin(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  void main() {
    float nx = vUv.x;
    float ny = 1.0 - vUv.y;

    // Discard fully transparent background pixels cleanly with smooth edge AA
    float alphaRaw = texture2D(uMap, vUv).a;
    if (alphaRaw < 0.08) discard;
    float alpha = smoothstep(0.08, 0.65, alphaRaw);

    vec2 uvOff = vec2(0.0);

    // Smile corner pull
    float dxM = nx - ${LANDMARKS.mouth.x.toFixed(4)};
    float cornerX = smoothstep(0.025, 0.068, abs(dxM)) * exp(-pow((abs(dxM) - 0.062) / 0.032, 2.0));
    float cornerY = exp(-pow((ny - ${LANDMARKS.mouth.y.toFixed(4)}) / 0.024, 2.0));
    uvOff.y += cornerX * cornerY * uSmile * 0.008;
    uvOff.x -= sign(dxM) * cornerX * cornerY * uSmile * 0.005;

    // Tight lip rounding horizontal squeeze for O/U
    float roundAmt = clamp(uPucker * 0.90 + uFunnel * 0.35, 0.0, 1.0);
    float puckerZone = exp(-pow((ny - ${LANDMARKS.mouth.y.toFixed(4)}) / 0.026, 2.0)) * exp(-pow(dxM / 0.078, 2.0));
    uvOff.x += dxM * puckerZone * (roundAmt * 0.24);

    // Eyebrow lift UV warp (v=1 is top in WebGL, so +uvOff.y pulls eyebrows UP!)
    float browZone = exp(-pow((ny - ${LANDMARKS.browY.toFixed(4)}) / 0.024, 2.0))
                   * exp(-pow((nx - ${LANDMARKS.headCenterX.toFixed(4)}) / 0.11, 2.0));
    uvOff.y -= browZone * uBrowUp * 0.011;

    // Real-time mouth opening aligned cleanly with subtle 3/4 portrait smile tilt
    float mouthHalfW = mix(${LANDMARKS.mouth.halfW.toFixed(4)}, 0.036, roundAmt) * (1.0 + uSmile * 0.12);
    float mx = dxM / max(0.018, mouthHalfW);
    float seam = ${LANDMARKS.mouth.y.toFixed(4)} + dxM * ${LANDMARKS.mouth.tilt.toFixed(4)} - uSmile * 0.004 * (mx * mx);

    float openAmount = clamp(uJawOpen * 0.030 + uUpperLipUp * 0.008 + uLowerLipDown * 0.014 + uFunnel * 0.009, 0.0, 0.044);
    float lipCurve = max(0.0, 1.0 - mx * mx);
    lipCurve = mix(pow(lipCurve, 0.72), pow(lipCurve, 0.44), roundAmt);
    float halfOpen = openAmount * lipCurve;

    float inMouthW = smoothstep(1.06, 0.68, abs(mx));
    float aboveSeam = step(ny, seam);
    float lipWarpBand = exp(-pow((ny - seam) / 0.032, 2.0)) * inMouthW;
    if (aboveSeam > 0.5) {
      // Shift upper mustache/lip upward (sampling lower ny -> higher WebGL v)
      uvOff.y += halfOpen * 0.42 * lipWarpBand;
    } else {
      // Shift lower lip & beard downward (sampling higher ny -> lower WebGL v)
      uvOff.y -= halfOpen * 0.72 * lipWarpBand;
    }

    vec2 sampleUv = clamp(vUv + uvOff, vec2(0.002), vec2(0.998));
    vec3 albedo = texture2D(uMap, sampleUv).rgb;

    // Subtle animated specular glint directly on his crisp rimless glasses lenses
    float lx = ${LANDMARKS.leftEye.x.toFixed(4)}, ly = ${LANDMARKS.leftEye.y.toFixed(4)};
    float rx = ${LANDMARKS.rightEye.x.toFixed(4)}, ry = ${LANDMARKS.rightEye.y.toFixed(4)};
    float lensL = 1.0 - smoothstep(0.55, 1.0, length(vec2((nx - lx) / 0.050, (ny - ly) / 0.029)));
    float lensR = 1.0 - smoothstep(0.55, 1.0, length(vec2((nx - rx) / 0.052, (ny - ry) / 0.029)));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 keyDir = normalize(uKeyDir);
    vec3 wn = normalize(vWorldNormal);
    float glint = pow(max(0.0, dot(reflect(-keyDir, wn), viewDir)), 18.0);
    albedo += vec3(0.055, 0.06, 0.07) * (lensL + lensR) * (0.22 + glint * 0.78);

    // Aligned upper/lower eyelid blinks matching his warm portrait skin tone
    float dL = length(vec2((nx - lx) / ${LANDMARKS.leftEye.w.toFixed(4)}, (ny - ly) / ${LANDMARKS.leftEye.h.toFixed(4)}));
    float dR = length(vec2((nx - rx) / ${LANDMARKS.rightEye.w.toFixed(4)}, (ny - ry) / ${LANDMARKS.rightEye.h.toFixed(4)}));
    float blinkMaskL = 1.0 - smoothstep(0.45, 1.04, dL);
    float blinkMaskR = 1.0 - smoothstep(0.45, 1.04, dR);
    vec3 lidSkin = toLin(vec3(0.73, 0.56, 0.44)) * vec3(uWarmth, 1.0, 2.0 - uWarmth);
    float lashL = exp(-pow((ny - (ly + 0.004)) / 0.0038, 2.0)) * (1.0 - smoothstep(0.5, 1.0, abs(nx - lx) / 0.036));
    float lashR = exp(-pow((ny - (ry + 0.004)) / 0.0038, 2.0)) * (1.0 - smoothstep(0.5, 1.0, abs(nx - rx) / 0.038));
    albedo = mix(albedo, mix(lidSkin * 0.90, toLin(vec3(0.14, 0.10, 0.09)), lashL * 0.80), blinkMaskL * uBlinkL);
    albedo = mix(albedo, mix(lidSkin * 0.90, toLin(vec3(0.14, 0.10, 0.09)), lashR * 0.80), blinkMaskR * uBlinkR);

    // Composite deep recessed mouth interior, individually spaced teeth & warm tongue
    if (openAmount > 0.002 && abs(mx) < 1.03) {
      float innerYTop = seam - halfOpen * 0.46;
      float innerYBot = seam + halfOpen * 0.78;
      float relY = (ny - innerYTop) / max(0.0001, innerYBot - innerYTop);

      float edgeAA = smoothstep(0.0, 0.12, relY) * smoothstep(1.0, 0.86, relY) * smoothstep(1.02, 0.78, abs(mx));
      float mouthAlpha = edgeAA * smoothstep(0.0018, 0.005, openAmount);

      if (mouthAlpha > 0.001) {
        vec3 cavity = toLin(vec3(0.11, 0.036, 0.038));
        float tongueMask = smoothstep(0.46, 0.78, relY) * smoothstep(0.78, 0.18, abs(mx));
        vec3 tongue = toLin(vec3(0.60, 0.25, 0.23)) * (0.68 + 0.32 * relY);
        vec3 interior = mix(cavity, tongue, tongueMask * 0.90);

        float teethVis = (1.0 - roundAmt * 0.72) * smoothstep(0.004, 0.013, openAmount);
        float upperTeethBand = smoothstep(0.06, 0.16, relY) * smoothstep(0.42, 0.26, relY) * smoothstep(0.78, 0.28, abs(mx));
        float toothCoord = abs(mx) * 3.8;
        float toothSep = 0.74 + 0.26 * smoothstep(0.0, 0.42, abs(sin(toothCoord * 3.14159)));
        float centerMid = 0.78 + 0.22 * smoothstep(0.0, 0.06, abs(mx));
        float cornerShade = smoothstep(0.95, 0.22, abs(mx));
        vec3 ivory = toLin(vec3(0.76, 0.70, 0.61)) * toothSep * centerMid * (0.58 + 0.42 * cornerShade);
        interior = mix(interior, ivory, upperTeethBand * teethVis * 0.90);

        float lowerTeethBand = smoothstep(0.78, 0.89, relY) * smoothstep(0.98, 0.90, relY) * smoothstep(0.62, 0.20, abs(mx));
        float lowSep = 0.76 + 0.24 * smoothstep(0.0, 0.45, abs(sin(toothCoord * 3.14159 + 0.25)));
        interior = mix(interior, ivory * lowSep * 0.54, lowerTeethBand * smoothstep(0.38, 0.78, uJawOpen) * (1.0 - roundAmt * 0.6) * 0.60);

        interior *= mix(0.32, 1.0, smoothstep(0.0, 0.30, relY));
        interior *= mix(0.48, 1.0, smoothstep(1.02, 0.48, abs(mx)));

        float lipRim = smoothstep(0.0, 0.16, edgeAA) * (1.0 - smoothstep(0.16, 0.48, edgeAA));
        albedo = mix(albedo, toLin(vec3(0.40, 0.17, 0.16)), lipRim * 0.58 * mouthAlpha);
        albedo = mix(albedo, interior, mouthAlpha);
      }
    }

    // Subtle studio lighting wrap so light presets react naturally across skin & saffron jacket
    vec3 srgbApprox = pow(max(albedo, vec3(0.0)), vec3(1.0 / 2.2));
    float skinMask = smoothstep(0.08, 0.22, srgbApprox.r - srgbApprox.b)
                   * (1.0 - smoothstep(0.55, 0.72, ny))
                   * smoothstep(0.28, 0.55, srgbApprox.r);
    albedo *= mix(vec3(1.0), vec3(uWarmth, 1.0, 2.0 - uWarmth), skinMask * 0.65);

    vec3 fillDir = normalize(vec3(0.85, 0.25, 0.75));
    vec3 rimDir = normalize(vec3(-0.35, 0.55, -0.75));
    float wrapKey = clamp((dot(wn, keyDir) + 0.62) / 1.62, 0.0, 1.0);
    float wrapFill = clamp((dot(wn, fillDir) + 0.55) / 1.55, 0.0, 1.0);
    float rim = pow(1.0 - max(0.0, dot(wn, viewDir)), 2.6) * max(0.0, dot(wn, rimDir) + 0.42);
    float spec = pow(max(0.0, dot(wn, normalize(keyDir + viewDir))), 28.0) * (skinMask * 0.035 + 0.015);

    vec3 liveLight = vec3(uAmbient)
                   + uKeyColor * wrapKey * 0.56
                   + uFillColor * wrapFill * 0.28
                   + uRimColor * rim * 0.22;

    vec3 lit = albedo * mix(vec3(1.0), liveLight, 0.56) + uKeyColor * spec;

    gl_FragColor = vec4(lit, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export async function createModiBust() {
  const loader = new THREE.TextureLoader();
  const tex = await loader.loadAsync('./assets/saffron_bust.webp');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  const { geom, width, height } = buildSculptedPortraitGeometry(152, 168);

  const pivotLocal = new THREE.Vector3(
    (LANDMARKS.headCenterX - LANDMARKS.cropCenterX) * width,
    ((1.0 - LANDMARKS.neckPivotY) - (1.0 - LANDMARKS.cropCenterY)) * height,
    -0.02
  );

  const uniforms = {
    uMap: { value: tex },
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
    uPivot: { value: pivotLocal },
    uWarmth: { value: 1.02 },
    uKeyColor: { value: new THREE.Color(0xfff1dc) },
    uKeyDir: { value: new THREE.Vector3(-0.28, 0.58, 0.85).normalize() },
    uFillColor: { value: new THREE.Color(0xf4eadb) },
    uRimColor: { value: new THREE.Color(0xffd7a3) },
    uAmbient: { value: 0.68 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: THREE.FrontSide,
  });

  const bustMesh = new THREE.Mesh(geom, material);
  bustMesh.name = 'ModiSaffronBust';

  // Soft volumetric dark rimmed backplate directly behind the cutout so wide angles feel solid
  const backMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        float a = texture2D(uMap, vUv).a;
        if (a < 0.15) discard;
        gl_FragColor = vec4(0.11, 0.12, 0.14, 0.92);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const backPlate = new THREE.Mesh(geom, backMat);
  backPlate.position.z = -0.08;
  backPlate.scale.set(0.992, 0.992, 0.85);

  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xe58e49,
    wireframe: true,
    transparent: true,
    opacity: 0.15,
    visible: false,
  });
  const wireMesh = new THREE.Mesh(geom, wireMat);
  wireMesh.position.z = 0.004;

  const root = new THREE.Group();
  root.name = 'ModiBustRoot';
  root.add(backPlate, bustMesh, wireMesh);

  return {
    root,
    bustMesh,
    wireMat,
    uniforms,
    vertexCount: geom.attributes.position.count,
    setHeadPose(yaw, pitch, roll) {
      // Gentle physical parallax rotation of the whole sculpted bust + stronger head pivot!
      uniforms.uHeadYaw.value = yaw * 0.72;
      uniforms.uHeadPitch.value = pitch * 0.78;
      uniforms.uHeadRoll.value = roll * 0.75;
    },
    setGlassesVisible() {
      // Glasses are natively integrated in the saffron Tripo H3.5 portrait with animated glints.
    },
    setWireframe(v) {
      wireMat.visible = v;
    },
  };
}
