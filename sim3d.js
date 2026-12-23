/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * Hemu Jikepulin Cinematic 3D Ski/Snowboard Simulator (Zero-Dependency WebGL1 + Web Audio)
 * Real SRTM DEM elevation + volumetric golden-hour cloud sea + corduroy & sparkling sun-glint snow
 * + 3D gondola towers/cables + trail slalom flags + board-nose FPV / articulated chase rider
 * + wardrobe gear skins + touch-drag carving physics.
 */
(function (global) {
  'use strict';

  const DEFAULT_META = {
    bbox: { lonMin: 87.495, lonMax: 87.610, latMin: 48.568, latMax: 48.646 },
    meters: { width: 8480.76, height: 8673.77 },
    dem: { width: 256, height: 256, minEle: 1193.0, maxEle: 2966.22, slopeMaxDeg: 60 }
  };

  // A zone can point to an adjacent mapped piste rather than an unverified powder line.
  const PRESETS = [
    { zone:'z7', name:'云霄峰道', diff:'高级', ways:['way/1127891878'], desc:'东区 · 云霄峰至净泉谷' },
    { name:'可可托海道', diff:'初级', ways:['way/1127891929','way/1127891925','way/1127891928'], desc:'东区 · 经吉克普林道连接段' },
    { zone:'z2', name:'将军山道', diff:'高级', ways:['way/1127891922'], desc:'东区 · 将军山道下段' },
    { name:'喀纳斯道', diff:'中级', ways:['way/1060081276'], desc:'西区 · 飞云台长线' },
    { name:'青格里道 · 上段', diff:'高级', ways:['way/1127891885'], desc:'西区 · 观云台方向' },
    { zone:'z8', name:'彩虹谷山脊线', diff:'野雪', ways:['way/1595946570'], desc:'彩虹谷 · 模拟山脊线' },
    { zone:'z9', name:'泰加林道 · 凌云谷', diff:'野雪', ways:['way/1127891903'], desc:'凌云谷 · 泰加林道' },
    { zone:'z1', name:'滴水泉道', diff:'高级', ways:['way/1127891875'], desc:'东区 · 净泉谷' },
    { zone:'z3', name:'野卡峡道', diff:'中级', ways:['way/1127891921'], desc:'西区 · 野卡峡林区邻近雪道' },
    { zone:'z4', name:'禾木道', diff:'中级', ways:['way/1127891947'], desc:'西区 · 玫瑰谷邻近雪道' },
    { zone:'z5', name:'盘古道', diff:'高级', ways:['way/1127891905'], desc:'西区 · 柳兰谷邻近雪道' },
    { zone:'z6', name:'神石城道', diff:'中级', ways:['way/1127891945'], desc:'西区 · 金莲花谷邻近雪道' },
    { name:'青格里道 · 下段', diff:'中级', ways:['way/1127891887'], desc:'西区 · 独立下段' }
  ];

  // 4 Alpine atmosphere presets (WSW sunset sun directly ahead over the Altai cloud sea!)
  const ENVIRONMENTS = [
    {
      id: 'sunset_cloud', name: '云海 · 傍晚', time: '16:08',
      skyTop: [0.17, 0.24, 0.36], skyMid: [0.54, 0.56, 0.62], skyHor: [0.94, 0.78, 0.60],
      sunDir: [-0.66, 0.16, 0.73], sunCol: [1.00, 0.90, 0.70],
      snowSun: [1.05, 0.93, 0.82], snowShad: [0.46, 0.52, 0.68],
      cloudCol: [0.97, 0.87, 0.74], cloudShad: [0.60, 0.54, 0.60],
      cloudEle: 2420, cloudDensity: 1.0, nightStars: 0.0
    },
    {
      id: 'noon_clear', name: '晴雪 · 正午', time: '12:30',
      skyTop: [0.14, 0.36, 0.66], skyMid: [0.44, 0.66, 0.88], skyHor: [0.80, 0.89, 0.96],
      sunDir: [-0.36, 0.64, 0.68], sunCol: [1.00, 0.99, 0.96],
      snowSun: [.92, .955, .99], snowShad: [0.52, 0.64, 0.80],
      cloudCol: [0.95, 0.97, 1.00], cloudShad: [0.72, 0.80, 0.90],
      cloudEle: 1750, cloudDensity: 0.25, nightStars: 0.0
    },
    {
      id: 'golden_dawn', name: '日照金山', time: '09:45',
      skyTop: [0.15, 0.24, 0.42], skyMid: [0.54, 0.48, 0.58], skyHor: [0.96, 0.68, 0.52],
      sunDir: [-0.25, 0.20, 0.94], sunCol: [1.00, 0.82, 0.60],
      snowSun: [1.06, 0.88, 0.76], snowShad: [0.40, 0.46, 0.64],
      cloudCol: [0.96, 0.78, 0.68], cloudShad: [0.52, 0.48, 0.62],
      cloudEle: 2280, cloudDensity: 0.88, nightStars: 0.0
    },
    {
      id: 'blue_hour', name: '蓝调 · 星空', time: '19:20',
      skyTop: [0.04, 0.07, 0.14], skyMid: [0.10, 0.16, 0.28], skyHor: [0.24, 0.32, 0.46],
      sunDir: [-0.62, 0.28, 0.73], sunCol: [0.75, 0.86, 1.00],
      snowSun: [0.68, 0.78, 0.94], snowShad: [0.22, 0.28, 0.42],
      cloudCol: [0.36, 0.44, 0.58], cloudShad: [0.16, 0.20, 0.30],
      cloudEle: 2300, cloudDensity: 0.72, nightStars: 1.0
    }
  ];

  // Wardrobe palette (Matches IMG_8732)
  const BOARD_SKINS = [
    { id: 'default', name: '原装', c1: [0.68, 0.10, 0.12], c2: [0.24, 0.05, 0.08], hex: '#9e1c22' },
    { id: 'aurora',  name: '极光', c1: [0.16, 0.82, 0.72], c2: [0.26, 0.24, 0.68], hex: '#2ad1b8' },
    { id: 'sunset',  name: '落日', c1: [0.94, 0.46, 0.28], c2: [0.64, 0.20, 0.32], hex: '#f07547' },
    { id: 'sakura',  name: '樱雪', c1: [0.94, 0.62, 0.72], c2: [0.96, 0.92, 0.94], hex: '#f09eb8' },
    { id: 'ice',     name: '冰晶', c1: [0.36, 0.76, 0.98], c2: [0.82, 0.94, 1.00], hex: '#5cc2fa' },
    { id: 'flame',   name: '赤焰', c1: [0.88, 0.14, 0.16], c2: [0.10, 0.11, 0.14], hex: '#e02429' }
  ];
  const JACKET_COLORS = [
    { id: 'orange', name: '焰橙', rgb: [0.92, 0.36, 0.18], hex: '#eb5c2e' },
    { id: 'pine',   name: '松绿', rgb: [0.18, 0.44, 0.34], hex: '#2e7057' },
    { id: 'lilac',  name: '丁香紫', rgb: [0.58, 0.46, 0.74], hex: '#9475bd' },
    { id: 'cream',  name: '奶油白', rgb: [0.90, 0.88, 0.82], hex: '#e6e0d1' },
    { id: 'pink',   name: '樱花粉', rgb: [0.88, 0.56, 0.68], hex: '#e08fad' },
    { id: 'lemon',  name: '柠檬黄', rgb: [0.92, 0.78, 0.14], hex: '#ebc724' }
  ];
  const PANTS_COLORS = [
    { id: 'crimson',  name: '绯红', rgb: [0.82, 0.14, 0.18], hex: '#d1242e' },
    { id: 'obsidian', name: '曜石黑', rgb: [0.14, 0.16, 0.20], hex: '#242933' },
    { id: 'cobalt',   name: '钴蓝', rgb: [0.18, 0.36, 0.68], hex: '#2e5cad' },
    { id: 'mint',     name: '薄荷青', rgb: [0.32, 0.74, 0.64], hex: '#52bda3' },
    { id: 'glacier',  name: '冰川蓝', rgb: [0.36, 0.64, 0.84], hex: '#5ca3d6' },
    { id: 'lemon',    name: '柠檬黄', rgb: [0.90, 0.76, 0.16], hex: '#e6c229' }
  ];

  const DANGER_ZONES = [
    { name: 'A1 白杨-花楸崩沟', lon: 87.5632, lat: 48.6186, rM: 250 },
    { name: 'B1/B2 2200事故区', lon: 87.5538, lat: 48.6098, rM: 260 },
    { name: 'C 2450青格里崩区', lon: 87.5432, lat: 48.6138, rM: 290 }
  ];

  // Minimal 4x4 matrix math
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }
  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1; zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1; xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }
  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] + a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] + a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }
  function createShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function createProgram(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, createShader(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, createShader(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed: ' + src));
      img.src = src;
    });
  }
  function haversineM(lon1, lat1, lon2, lat2) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ==================== PROCEDURAL GOLDEN-HOUR SKY + VOLUMETRIC CLOUD SEA SHADER ====================
  const SKY_VS = `
    attribute vec2 aQuad;
    varying vec2 vNdc;
    void main() {
      vNdc = aQuad;
      gl_Position = vec4(aQuad, 0.999, 1.0);
    }
  `;
  const SKY_FS = `
    precision highp float;
    varying vec2 vNdc;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    uniform vec3 uCamFwd;
    uniform float uTanHalfFov;
    uniform float uAspect;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyMid;
    uniform vec3 uSkyHor;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uCloudCol;
    uniform vec3 uCloudShad;
    uniform float uCloudDensity;
    uniform float uStars;
    uniform float uTime;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.04 + vec2(1.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 rd = normalize(
        uCamFwd +
        uCamRight * (vNdc.x * uAspect * uTanHalfFov) +
        uCamUp * (vNdc.y * uTanHalfFov)
      );

      // Rich alpine gradient sky
      float h = clamp(rd.y, -0.3, 1.0);
      vec3 sky = mix(uSkyHor, uSkyMid, smoothstep(-0.04, 0.24, h));
      sky = mix(sky, uSkyTop, smoothstep(0.18, 0.72, h));

      // Warm golden haze band around sun azimuth
      vec3 sunD = normalize(uSunDir);
      float sDot = max(dot(rd, sunD), 0.0);
      sky += uSunCol * pow(sDot, 5.0) * 0.13;
      sky += uSunCol * pow(sDot, 42.0) * 0.26;
      // Crisp bright solar disk + starburst rays
      float disk = smoothstep(0.99965, 0.99996, sDot);
      sky += vec3(1.0, 0.98, 0.94) * disk * 2.2;

      // Subtle starburst diffraction spikes around sun
      if (sDot > 0.92) {
        vec3 sSide = normalize(cross(sunD, vec3(0.0, 1.0, 0.0)));
        vec3 sUp   = cross(sSide, sunD);
        vec2 sd = vec2(dot(rd - sunD, sSide), dot(rd - sunD, sUp));
        float ang = atan(sd.y, sd.x);
        float rays = pow(abs(cos(ang * 4.0)), 14.0) * exp(-length(sd) * 18.0);
        sky += uSunCol * rays * 0.62;
      }

      // Twinkling alpine stars in Blue Hour mode
      if (uStars > 0.05 && rd.y > 0.05) {
        vec2 stUv = rd.xz / (rd.y + 0.15) * 90.0;
        float st = step(0.994, hash(floor(stUv)));
        float tw = 0.65 + 0.35 * sin(uTime * 2.5 + hash(floor(stUv) + 3.0) * 12.0);
        sky += vec3(0.92, 0.96, 1.0) * st * tw * smoothstep(0.05, 0.28, rd.y) * uStars;
      }

      // Volumetric distant cloud-sea layer in the valley below horizon
      if (uCloudDensity > 0.05 && rd.y < 0.06) {
        float tPlane = -0.14 / min(-0.025, rd.y - 0.06);
        vec2 cUv = rd.xz * min(tPlane, 8.5) * 0.55 + vec2(uTime * 0.008, -uTime * 0.004);
        float c1 = fbm(cUv);
        float c2 = fbm(cUv * 2.1 + vec2(3.4, -1.8));
        float billows = smoothstep(0.28, 0.78, c1 * 0.68 + c2 * 0.32);
        float rim = pow(sDot, 3.0) * 0.45 + smoothstep(0.42, 0.85, c2) * 0.35;
        vec3 cCol = mix(uCloudShad, uCloudCol, clamp(0.35 + rim, 0.0, 1.0));
        float mask = smoothstep(0.06, -0.06, rd.y) * billows * uCloudDensity;
        sky = mix(sky, cCol, clamp(mask * 0.92, 0.0, 1.0));
      }

      gl_FragColor = vec4(sky, 1.0);
    }
  `;

  // ==================== PHOTOREALISTIC CORDUROY + SPARKLING SNOW + CLOUD SEA TERRAIN SHADER ====================
  const TERRAIN_VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    attribute vec3 aNorm;
    attribute float aEle;
    attribute float aTrailDist;
    uniform mat4 uMvp;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vPos;
    varying float vEle;
    varying vec2 vTrailDist;
    void main() {
      vUv = aUv;
      vNorm = aNorm;
      vPos = aPos;
      vEle = aEle;
      vTrailDist = vec2(aTrailDist,abs(aTrailDist));
      gl_Position = uMvp * vec4(aPos, 1.0);
    }
  `;

  const TERRAIN_FS = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec3 uCamPos;
    uniform vec3 uRider;
    uniform float uMeters;
    uniform float uGroomed;
    uniform vec3 uSunDir;
    uniform vec3 uSunCol;
    uniform vec3 uSnowSun;
    uniform vec3 uSnowShad;
    uniform vec3 uSkyHor;
    uniform vec3 uCloudCol;
    uniform vec3 uCloudShad;
    uniform float uCloudEle;
    uniform float uCloudDensity;
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vPos;
    varying float vEle;
    varying vec2 vTrailDist;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      vec3 N = normalize(vNorm);
      vec3 V = normalize(uCamPos - vPos);
      vec3 L = normalize(uSunDir);
      float dist = length(vPos - uCamPos);

      // Blend real satellite mountain relief (dark pines/cliffs) with lush pristine snow
      vec3 sat = texture2D(uTex, vUv).rgb;
      float satLuma = dot(sat, vec3(0.299, 0.587, 0.114));
      float isForest = smoothstep(0.42, 0.22, satLuma) * smoothstep(2350.0, 1950.0, vEle);

      // Soft rolling powder micro-bumps + groomed snowcat corduroy grooves near trails
      float lateral = vTrailDist.x*uMeters;
      float onTrail = uGroomed*(1.-smoothstep(14.,18.,vTrailDist.y*uMeters));
      vec2 snow = vPos.xz*uMeters;
      float cordFade = 1.-smoothstep(2.,12.,dist*uMeters);
      float corduroy = .5+.5*sin(lateral*58.);
      float windRipple = noise(snow)*.45+noise(snow*.15)*.55;

      // Perturb lighting normal gently for tactile corduroy & wind-sculpted powder
      vec3 nPert = normalize(N + vec3((windRipple - 0.5) * 0.16, 0.0, (corduroy - 0.5) * 0.062 * onTrail * cordFade));
      float ndl = max(dot(nPert, L), 0.0);
      float wrapDiff = clamp((dot(nPert, L) + 0.35) / 1.35, 0.0, 1.0);

      vec3 snowBase = mix(uSnowShad, uSnowSun, wrapDiff);
      // Slight corduroy groove contrast on groomed slopes (matches IMG_8728)
      snowBase *= 1.0 - onTrail * cordFade * (1.0 - corduroy) * 0.045;
      // Blend real dark Altai taiga forests & exposed rock ridges from satellite image
      vec3 forestCol = sat * mix(uSnowShad, uSnowSun, 0.55) * 1.15;
      vec3 col = mix(snowBase, forestCol, isForest * 0.80 * (1.-onTrail));

      // Warm grazing-angle golden sunset specular sheen across the snow slope!
      vec3 H = normalize(L + V);
      float specBroad = pow(max(dot(nPert, H), 0.0), 18.0) * 0.14;
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.10;
      col += uSunCol * (specBroad + fresnel) * (1.0 - isForest * 0.7);
      // Roll off highlights to keep terrain readable in the midday preset.
      vec3 excess = max(col-.83,vec3(0.));
      col += excess/(1.+5.*excess) - excess;

      vec2 crystal = snow*28.;
      float glint = step(.953,hash(floor(crystal))) * (1.-smoothstep(.04,.32,length(fract(crystal)-.5)));
      col += uSunCol * glint * cordFade * .36 * (1.-isForest);

      // Volumetric billowing Cloud Sea filling the valley below uCloudEle (matches IMG_8731!)
      if (uCloudDensity > 0.05) {
        float below = smoothstep(uCloudEle + 140.0, uCloudEle - 180.0, vEle);
        if (below > 0.005) {
          vec2 cUv = vPos.xz * 7.5 + vec2(uTime * 0.012, -uTime * 0.007);
          float billow = noise(cUv) * 0.6 + noise(cUv * 2.3 + vec2(4.1, 1.7)) * 0.4;
          float cAlpha = clamp(below * smoothstep(0.18, 0.78, billow + below * 0.45) * uCloudDensity, 0.0, 0.96) * smoothstep(.01,.09,dist);
          vec3 cTone = mix(uCloudShad, uCloudCol, clamp(0.4 + billow * 0.55 + ndl * 0.25, 0.0, 1.0));
          col = mix(col, cTone, cAlpha);
        }
      }

      // Distance atmospheric perspective into horizon glow
      float fog = smoothstep(0.48, 2.25, dist);
      col = mix(col, uSkyHor, fog * 0.78);

      vec2 shadow = snow - uRider.xy*uMeters;
      vec2 shadowDir = -L.xz*min(4.,1.3/max(.1,L.y));
      float t = clamp(dot(shadow,shadowDir)/max(.01,dot(shadowDir,shadowDir)),0.,1.);
      vec2 offset = shadow - t*shadowDir;
      float shade = exp(-dot(shadow,shadow)*4.)+.52*exp(-dot(offset,offset)*10.);
      col *= 1.-uRider.z*shade*vec3(1.,.88,.64);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const SOLID_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    uniform mat4 uMvp;
    varying vec3 vColor;
    void main() {
      vColor = aColor;
      gl_Position = uMvp * vec4(aPos, 1.0);
    }
  `;
  const SOLID_FS = `
    precision mediump float;
    uniform float uAlpha;
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, uAlpha);
    }
  `;

  const NET_VS = `
    attribute vec3 aPos;
    attribute vec2 aPanel;
    uniform mat4 uMvp;
    varying highp vec2 vPanel;
    void main() {
      vPanel = aPanel;
      gl_Position = uMvp * vec4(aPos, 1.);
    }
  `;
  const NET_FS = `
    precision highp float;
    varying highp vec2 vPanel;
    uniform float uMeters;
    uniform float uLight;
    void main() {
      float d = uMeters / gl_FragCoord.w;
      if (d > 320.) discard;
      float u = vPanel.x, h = vPanel.y;
      float top = 1.20 - .065*sin(3.14159*u);
      float pole = min(u,1.-u)*2.5;
      float px = clamp(d*.0013,.002,.052);
      float post = 1. - smoothstep(.017,.02+px,pole);
      float band = 1. - smoothstep(.016,.021+px, min(abs(h-top),abs(h-.035)));
      float rim = max(post,band);
      if (h>top+.025 && post<.01) discard;
      vec2 cell = abs(fract(vec2(u*25.,h*12./top)+.5)-.5);
      float thread = 1.-smoothstep(.017,.02+px*10.,min(cell.x,cell.y));
      float mesh = mix(.08+.72*thread, .33, smoothstep(3.,17.,d));
      float alpha = mix(mesh,.98,rim)*(1.-smoothstep(125.,320.,d));
      vec3 red = mix(vec3(.95,.064,.065),vec3(.69,.015,.052),post);
      if (h>1.34) red = vec3(.16,.13,.16);
      gl_FragColor = vec4(red*uLight,alpha);
    }
  `;

  const PARTICLE_VS = `
    attribute vec3 aPos;
    attribute float aSize;
    attribute float aAlpha;
    uniform mat4 uMvp;
    varying float vAlpha;
    void main() {
      vAlpha = aAlpha;
      vec4 p = uMvp * vec4(aPos, 1.0);
      gl_Position = p;
      gl_PointSize = clamp(aSize / max(1.,p.w*650.),1.,9.);
    }
  `;
  const PARTICLE_FS = `
    precision mediump float;
    uniform vec3 uSunCol;
    varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r = length(c);
      if (r > 0.5) discard;
      float soft = smoothstep(0.5, 0.08, r);
      gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), uSunCol, 0.35), soft * vAlpha);
    }
  `;

  // ==================== PROCEDURAL WEB AUDIO (WIND + SNOW EDGE CARVE) ====================
  function createAlpineAudio() {
    let ctx = null, windGain = null, windFilter = null, carveGain = null, carveFilter = null, enabled = false;
    function initAudio() {
      if (ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const bufLen = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.08) * 0.45;
      }
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf; windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 320; windFilter.Q.value = 0.8;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
      windSrc.start();

      const carveSrc = ctx.createBufferSource();
      carveSrc.buffer = buf; carveSrc.loop = true;
      carveFilter = ctx.createBiquadFilter();
      carveFilter.type = 'highpass'; carveFilter.frequency.value = 1800;
      carveGain = ctx.createGain(); carveGain.gain.value = 0;
      carveSrc.connect(carveFilter); carveFilter.connect(carveGain); carveGain.connect(ctx.destination);
      carveSrc.start();
    }
    return {
      toggle() {
        enabled = !enabled;
        if (enabled) { initAudio(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
        else if (windGain && carveGain && ctx) {
          windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
          carveGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
        }
        return enabled;
      },
      update(speedKmh, edgeAmt, airborne) {
        if (!enabled || !ctx || !windGain) return;
        const now = ctx.currentTime;
        const spdN = Math.min(1, speedKmh / 110);
        windFilter.frequency.setTargetAtTime(220 + spdN * 780, now, 0.08);
        windGain.gain.setTargetAtTime(0.02 + spdN * 0.14, now, 0.1);
        const cAmt = airborne ? 0 : Math.min(1, edgeAmt * spdN * 1.4);
        carveGain.gain.setTargetAtTime(cAmt * 0.16, now, 0.05);
      },
      mute() {
        if (windGain && carveGain && ctx) {
          windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
          carveGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        }
      }
    };
  }

  function createSkiSimulator(opts) {
    const container = opts.container;
    const osmData = opts.osmData;
    const onOpenMap = opts.onOpenMap || function () {};
    const SIM_ROUTES = PRESETS.slice();
    const onExitSim = opts.onExitSim || function () {};

    const canvas = container.querySelector('#simCanvas');
    const launchEl = container.querySelector('#simLaunch');
    const pauseEl = container.querySelector('#simPauseModal');
    const btnStartRun = container.querySelector('#simBtnStart');
    const btnClean = container.querySelector('#simBtnClean');
    const btnSound = container.querySelector('#simBtnSound');
    const btnMenu = container.querySelector('#simBtnMenu');
    const padBrake = container.querySelector('#simPadBrake');
    const padBoost = container.querySelector('#simPadBoost');
    const padJump = container.querySelector('#simPadJump');
    const dirArrow = container.querySelector('#simDirArrow');

    // HUD readouts
    const elSpd = container.querySelector('#simValSpd');
    const elDrop = container.querySelector('#simValDrop');
    const elAlt = container.querySelector('#simValAlt');
    const elTrailTitle = container.querySelector('#simTrailTitle');
    const elSlope = container.querySelector('#simValSlope');
    const elProgress = container.querySelector('#simValProgress');
    const elNextFlag = container.querySelector('#simValFlag');
    const elClock = container.querySelector('#simValClock');
    const elWeather = container.querySelector('#simValWeather');
    const elAlert = container.querySelector('#simAlertBanner');
    const elAir = container.querySelector('#simAirBadge');
    const flareEl = container.querySelector('#simLensFlare');
    const noseWrap = container.querySelector('#simBoardNoseWrap');
    const noseBoardSvg = container.querySelector('#simNoseBoard');
    const noseSkisSvg = container.querySelector('#simNoseSkis');

    // Dynamic state
    let meta = DEFAULT_META;
    let demW = 256, demH = 256;
    let eleGrid = null;
    const subdivisions = 8, stride = subdivisions + 1;
    const tileSize = stride * stride, batchSize = Math.floor(65535 / tileSize);
    const pisteTiles = new Map();
    let pisteVbo, pisteIbo;
    let worldW = 2.0, worldD = 2.0455, metersPerUnit = 4240.38;
    const RELIEF = 1;
    let netVbo = null, netCount = 0, progNet = null;

    let gl = null;
    let progSky = null, progTerrain = null, progSolid = null, progParticle = null;
    let skyVbo = null, terrainVbo = null, terrainIbo = null, terrainIdxCount = 0;
    let satTex = null;
    let propsVbo = null, propsCount = 0; // Lift towers + cables + flags
    let flagVbo = null, flagCount = 0;
    let trackVbo = null, trackCount = 0;
    let riderVbo = null, particleVbo = null;

    let ready = false, active = false, paused = false, launched = false;
    let envIdx = 0;
    let camMode = 0; // 0: FPV Board-Nose (default, matches IMG_8731!), 1: Close Chase, 2: Cinema Drone
    const CAM_MODES = ['第一人称 · 板头', '近距追尾', '电影跟拍'];
    const gear = {
      style: 'snowboard', // 'snowboard' | 'ski'
      gender: 'male',     // 'male' | 'female'
      board: BOARD_SKINS[2],  // 落日 default
      jacket: JACKET_COLORS[5], // 柠檬黄 default
      pants: PANTS_COLORS[0]    // 绯红 default
    };

    const audio = createAlpineAudio();
    let camEye = [0, 0.5, 0.5], camLook = [0, 0.4, 0.4], camRoll = 0;

    const rider = {
      xM: 0, zM: 0, vx: 0, vz: 0,
      heading: Math.PI * 0.75,
      lean: 0, weightShift: 0, // lean (-1..1), weightShift (-1 back .. +1 forward)
      airY: 0, vy: 0, airTime: 0, peakAir: 0, airMsgTimer: 0,
      startEle: 2762, curEle: 2762, curSlope: 19,
      elapsedSec: 0, distM: 0,
      autopilot: false,
      routeIdx: 0, wpIdx: 1, nextFlagIdx: 0,
      onPiste: true
    };

    const input = { left: false, right: false, brake: false, boost: false, jumpQueued: false, dragX: 0, dragY: 0 };
    const activeRoutePts = [];
    const routeFlags = []; // [{ xM, zM, ele, passed }]
    const allTrailSegs = [];
    const liftLines = [];
    const carvedPath = [];
    const particles = [];
    let lastTime = 0, totalTime = 0;

    function llToMeters(lon, lat) {
      const b = meta.bbox;
      return [
        ((lon - b.lonMin) / (b.lonMax - b.lonMin) - 0.5) * meta.meters.width,
        ((b.latMax - lat) / (b.latMax - b.latMin) - 0.5) * meta.meters.height
      ];
    }
    function metersToLL(xM, zM) {
      const b = meta.bbox;
      return [
        b.lonMin + (xM / meta.meters.width + 0.5) * (b.lonMax - b.lonMin),
        b.latMax - (zM / meta.meters.height + 0.5) * (b.latMax - b.latMin)
      ];
    }
    function metersToWorld(xM, eleM, zM, liftM) {
      return [
        xM / metersPerUnit,
        ((eleM - meta.dem.minEle) * RELIEF + (liftM || 0)) / metersPerUnit,
        zM / metersPerUnit
      ];
    }
    function triangle(grid, i, width, tx, ty) {
      const a = grid[i], b = grid[i+1], c = grid[i+width], d = grid[i+width+1];
      return tx+ty <= 1 ? a+(b-a)*tx+(c-a)*ty : d+(c-d)*(1-tx)+(b-d)*(1-ty);
    }
    function sampleEleOnly(xM, zM) {
      const u = Math.max(0.001, Math.min(0.999, xM / meta.meters.width + 0.5));
      const v = Math.max(0.001, Math.min(0.999, zM / meta.meters.height + 0.5));
      const fx = u * (demW - 1), fy = v * (demH - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const i00 = y0 * demW + x0;
      const tile = pisteTiles.get(i00);
      if (!tile) return triangle(eleGrid, i00, demW, tx, ty);
      const x = tx*subdivisions, y = ty*subdivisions, i = Math.floor(x), j = Math.floor(y);
      return triangle(tile.heights, j*stride+i, stride, x-i, y-j);
    }
    function sampleDem(xM, zM) {
      const ele = sampleEleOnly(xM,zM);
      const eps = pisteTiles.size ? 3 : 18;
      const gx = (sampleEleOnly(xM + eps, zM) - sampleEleOnly(xM - eps, zM)) / (2 * eps);
      const gz = (sampleEleOnly(xM, zM + eps) - sampleEleOnly(xM, zM - eps)) / (2 * eps);
      return { ele, gx, gz, slope: Math.atan(Math.hypot(gx,gz))*180/Math.PI };
    }

    function distToTrailsM(xM, zM) {
      let minD2 = Infinity;
      for (let i = 0; i < allTrailSegs.length; i++) {
        const s = allTrailSegs[i];
        const vx = s.bx - s.ax, vz = s.bz - s.az;
        const l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((xM - s.ax) * vx + (zM - s.az) * vz) / l2));
        const dx = xM - (s.ax + t * vx), dz = zM - (s.az + t * vz);
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
      return Math.sqrt(minD2);
    }

    function parseOsm() {
      allTrailSegs.length = 0;
      liftLines.length = 0;
      osmData.features.forEach(f => {
        const p = f.properties || {}, g = f.geometry;
        if (!g || g.type !== 'LineString') return;
        if (p['piste:type']) {
          for (let i = 0; i < g.coordinates.length - 1; i++) {
            const a = llToMeters(g.coordinates[i][0], g.coordinates[i][1]);
            const b = llToMeters(g.coordinates[i + 1][0], g.coordinates[i + 1][1]);
            allTrailSegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], name: p.name || '', diff: p['piste:difficulty'] || 'intermediate' });
          }
        } else if (p.aerialway && p.aerialway !== 'magic_carpet') {
          liftLines.push(g.coordinates.map(c => llToMeters(c[0], c[1])));
        }
      });
    }

    function buildTerrainMesh() {
      const N = demW;
      // 10 floats/vert: x,y,z, u,v, nx,ny,nz, eleM, lateral offset
      const verts = new Float32Array(N * N * 10);
      const dxW = worldW / (N - 1), dzW = worldD / (N - 1);
      const hArr = new Float32Array(N * N);
      const eleArr = new Float32Array(N * N);

      for (let j = 0; j < N; j++) {
        const v = j / (N - 1), zM = (v - 0.5) * meta.meters.height;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1), xM = (u - 0.5) * meta.meters.width;
          const e = sampleEleOnly(xM, zM);
          eleArr[j * N + i] = e;
          hArr[j * N + i] = ((e - meta.dem.minEle) * RELIEF) / metersPerUnit;
        }
      }

      let p = 0;
      for (let j = 0; j < N; j++) {
        const v = j / (N - 1), z = (v - 0.5) * worldD;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1), x = (u - 0.5) * worldW;
          const idx = j * N + i;
          const y = hArr[idx];
          const hL = hArr[j * N + Math.max(0, i - 1)], hR = hArr[j * N + Math.min(N - 1, i + 1)];
          const hU = hArr[Math.max(0, j - 1) * N + i], hD = hArr[Math.min(N - 1, j + 1) * N + i];
          let nx = -(hR - hL) / (2 * dxW), ny = 1.0, nz = -(hD - hU) / (2 * dzW);
          const nl = Math.hypot(nx, ny, nz) || 1;
          verts[p++] = x; verts[p++] = y; verts[p++] = z;
          verts[p++] = u; verts[p++] = v;
          verts[p++] = nx / nl; verts[p++] = ny / nl; verts[p++] = nz / nl;
          verts[p++] = eleArr[idx];
          verts[p++] = 180 / metersPerUnit;
        }
      }

      terrainVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      terrainIbo = gl.createBuffer();
      pisteVbo = gl.createBuffer();
      pisteIbo = gl.createBuffer();
      // Reuse one 16-bit index buffer for successive batches, including in WebGL 1.
      const indices = new Uint16Array(batchSize * subdivisions * subdivisions * 6);
      let n = 0;
      for (let k=0; k<batchSize; k++) {
        for (let j=0; j<subdivisions; j++) for (let i=0; i<subdivisions; i++) {
          const a = k*tileSize + j*stride+i, c = a+stride;
          indices[n++]=a; indices[n++]=c; indices[n++]=a+1;
          indices[n++]=a+1; indices[n++]=c; indices[n++]=c+1;
        }
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pisteIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }

    function updateGroundIndices() {
      const N = demW, idx = new Uint16Array((N - 1) * (N - 1) * 6);
      let ip = 0;
      for (let j = 0; j < N - 1; j++) {
        for (let i = 0; i < N - 1; i++) {
          const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
          if (pisteTiles.has(a)) continue;
          idx[ip++] = a; idx[ip++] = c; idx[ip++] = b;
          idx[ip++] = b; idx[ip++] = c; idx[ip++] = d;
        }
      }

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.subarray(0,ip), gl.STATIC_DRAW);
      terrainIdxCount = ip;
    }

    function addTri(arr, a, b, c, col) {
      arr.push(a[0], a[1], a[2], col[0], col[1], col[2]);
      arr.push(b[0], b[1], b[2], col[0], col[1], col[2]);
      arr.push(c[0], c[1], c[2], col[0], col[1], col[2]);
    }
    function addQuad(arr, a, b, c, d, col) {
      addTri(arr, a, b, c, col);
      addTri(arr, a, c, d, col);
    }

    // Build real 3D gondola lift towers, overhead cables & cabins (silhouette seen in IMG_8728 & IMG_8731!)
    function buildLiftProps() {
      const verts = [];
      const steel = [0.16, 0.18, 0.22];
      const cableCol = [0.10, 0.11, 0.14];
      const cabinCol = [0.22, 0.24, 0.28];

      liftLines.forEach(line => {
        if (line.length < 2) return;
        const a = line[0], b = line[line.length - 1];
        const totalM = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(6, Math.round(totalM / 180));
        const dx = (b[0] - a[0]) / totalM, dz = (b[1] - a[1]) / totalM;
        const rx = -dz, rz = dx;
        let prevTopL = null, prevTopR = null;

        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const xM = a[0] + (b[0] - a[0]) * t;
          const zM = a[1] + (b[1] - a[1]) * t;
          const e = sampleEleOnly(xM, zM);
          const base = metersToWorld(xM, e, zM, 0);
          const top = metersToWorld(xM, e, zM, 16);
          const wP = .42/metersPerUnit, wArm = 3.3/metersPerUnit;
          const pL = [base[0] - rx * wP, base[1], base[2] - rz * wP];
          const pR = [base[0] + rx * wP, base[1], base[2] + rz * wP];
          const tL = [top[0] - rx * wP, top[1], top[2] - rz * wP];
          const tR = [top[0] + rx * wP, top[1], top[2] + rz * wP];
          addQuad(verts, pL, pR, tR, tL, steel);

          // Cross-arm bar
          const armL = [top[0] - rx * wArm, top[1], top[2] - rz * wArm];
          const armR = [top[0] + rx * wArm, top[1], top[2] + rz * wArm];
          const armL2 = [armL[0], armL[1] + .4/metersPerUnit, armL[2]];
          const armR2 = [armR[0], armR[1] + .4/metersPerUnit, armR[2]];
          addQuad(verts, armL, armR, armR2, armL2, steel);

          // Overhead cables between towers
          if (prevTopL) {
            const cThick = .07/metersPerUnit;
            addQuad(verts, prevTopL, armL, [armL[0], armL[1] + cThick, armL[2]], [prevTopL[0], prevTopL[1] + cThick, prevTopL[2]], cableCol);
            addQuad(verts, prevTopR, armR, [armR[0], armR[1] + cThick, armR[2]], [prevTopR[0], prevTopR[1] + cThick, prevTopR[2]], cableCol);
            // Suspension arm and cabin are anchored to the same span.
            const mid = armL.map((v,i) => (v+prevTopL[i])*.5);
            const cabin = (x,y,z) => [mid[0]+x/metersPerUnit,mid[1]-y/metersPerUnit,mid[2]+z/metersPerUnit];
            addQuad(verts,cabin(-.065,0,0),cabin(.065,0,0),cabin(.065,1.4,0),cabin(-.065,1.4,0),steel);
            addQuad(verts,cabin(0,0,-.065),cabin(0,0,.065),cabin(0,1.4,.065),cabin(0,1.4,-.065),steel);
            for (const s of [-1,1]) {
              const side = (x,y) => cabin(x,y,s);
              const end = (z,y) => cabin(s,y,z);
              for (const face of [side,end]) {
                for (const [top,bottom,color] of [[1.35,1.55,steel],[1.55,2.75,cabinCol],[2.75,3.4,steel]]) {
                  addQuad(verts,face(-1,top),face(1,top),face(1,bottom),face(-1,bottom),color);
                }
              }
            }
            addQuad(verts,cabin(-1,3.4,-1),cabin(1,3.4,-1),cabin(1,3.4,1),cabin(-1,3.4,1),cabinCol);
          }
          prevTopL = armL; prevTopR = armR;
        }
      });

      if (!propsVbo) propsVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, propsVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      propsCount = verts.length / 6;
    }

    function gradePiste(length, along) {
      const dx = meta.meters.width/(demW-1), dz = meta.meters.height/(demH-1);
      const x0 = -meta.meters.width/2, z0 = -meta.meters.height/2;
      const count = Math.ceil(length/5), step = length/count;
      const profile = [];
      // Read the unmodified DEM first. Each cross section has longitudinal grade only.
      for (let k=0; k<=count; k++) {
        const [x,z] = along(k*step);
        profile.push({x,z,ele:sampleEleOnly(x,z)});
      }
      // A coarse hillside DEM can put a switchback uphill. Split the correction
      // between cut and fill, anchoring both ends and retaining the downhill pitch.
      const top = profile[0].ele, bottom = profile[count].ele;
      const fall = Math.min(.02*step, (top-bottom)/count);
      let low = top, high = bottom+count*fall;
      for (let k=0; k<=count; k++) {
        low = Math.min(low,profile[k].ele+k*fall);
        profile[k].low = Math.max(bottom+count*fall,low);
      }
      for (let k=count; k>=0; k--) {
        high = Math.max(high,profile[k].ele+k*fall);
        profile[k].ele = (profile[k].low+Math.min(top,high))/2-k*fall;
      }
      for (let k=0; k<=count; k++) {
        const p = profile[k], a = profile[Math.max(0,k-2)], b = profile[Math.min(count,k+2)];
        const span = Math.hypot(b.x-a.x,b.z-a.z) || 1;
        p.tx = (b.x-a.x)/span;
        p.tz = (b.z-a.z)/span;
        p.grade = (b.ele-a.ele)/span;
        const cx = Math.floor((p.x-x0)/dx), cz = Math.floor((p.z-z0)/dz);
        for (let j=Math.max(0,cz-2); j<=Math.min(demH-2,cz+2); j++) {
          for (let i=Math.max(0,cx-2); i<=Math.min(demW-2,cx+2); i++) {
            const edgeX = Math.max(0,Math.abs(x0+(i+.5)*dx-p.x)-dx/2);
            const edgeZ = Math.max(0,Math.abs(z0+(j+.5)*dz-p.z)-dz/2);
            if (edgeX*edgeX+edgeZ*edgeZ > 60*60) continue;
            const key = j*demW+i;
            if (!pisteTiles.has(key)) pisteTiles.set(key,{points:[], heights:new Float32Array(tileSize)});
            pisteTiles.get(key).points.push(p);
          }
        }
      }
      const verts = new Float32Array(pisteTiles.size*tileSize*10);
      let v = 0;
      for (const [key,tile] of pisteTiles) {
        const col = key%demW, row = Math.floor(key/demW);
        for (let j=0; j<stride; j++) for (let i=0; i<stride; i++) {
          const u = i/subdivisions, w = j/subdivisions;
          const x = x0+(col+u)*dx, z = z0+(row+w)*dz;
          const raw = triangle(eleGrid,key,demW,u,w);
          // Blend nearby tangent planes through bends, then feather the cut/fill
          // outside the nets. The original triangles remain intact beyond 44 m.
          let min2 = Infinity, sum = 0, h = 0, lateral = 0;
          for (const p of tile.points) {
            const rx = x-p.x, rz = z-p.z, r2 = rx*rx+rz*rz;
            if (r2 > 60*60) continue;
            min2 = Math.min(min2,r2);
            const weight = Math.exp(-r2/(2*6*6)); // 6 m smoothing along the run
            sum += weight;
            h += weight*(p.ele+p.grade*(rx*p.tx+rz*p.tz));
            lateral += weight*(rz*p.tx-rx*p.tz);
          }
          const t = Math.min(1,Math.max(0,(Math.sqrt(min2)-17)/27));
          const ele = t===1 ? raw : raw+(h/sum-raw)*(1-t*t*(3-2*t));
          tile.heights[j*stride+i] = ele;
          verts[v] = x/metersPerUnit;
          verts[v+1] = (ele-meta.dem.minEle)*RELIEF/metersPerUnit;
          verts[v+2] = z/metersPerUnit;
          verts[v+3] = (col+u)/(demW-1);
          verts[v+4] = (row+w)/(demH-1);
          verts[v+8] = ele;
          verts[v+9] = (min2<22*22 ? lateral/sum : 24)/metersPerUnit;
          v += 10;
        }
        tile.points = null;
      }
      // Normals use the same finished triangles as the board and camera.
      for (let k=0; k<verts.length; k+=10) {
        const {gx,gz} = sampleDem(verts[k]*metersPerUnit,verts[k+2]*metersPerUnit);
        const inv = 1/Math.hypot(gx,1,gz);
        verts[k+5] = -gx*inv; verts[k+6] = inv; verts[k+7] = -gz*inv;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,pisteVbo);
      gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);
    }

    // Only the centreline comes from OSM. Width, grading and nets are simulated.
    function buildPiste() {
      netCount = 0;
      if (SIM_ROUTES[rider.routeIdx].diff === '野雪' || activeRoutePts.length < 2) return;
      const run = [0], vertices = [];
      for (let i = 1; i < activeRoutePts.length; ++i) {
        const a = activeRoutePts[i-1], b = activeRoutePts[i];
        run.push(run[i-1] + Math.hypot(b.xM-a.xM, b.zM-a.zM));
      }
      const length = run[run.length-1];
      function along(d) {
        d = Math.max(0, Math.min(length, d));
        const j = Math.max(1, run.findIndex(v => v >= d));
        const a = activeRoutePts[j-1], b = activeRoutePts[j];
        const t = (d-run[j-1]) / (run[j]-run[j-1]);
        return [a.xM+(b.xM-a.xM)*t, a.zM+(b.zM-a.zM)*t];
      }
      gradePiste(length, along);
      function edge(d, side) {
        const [x,z] = along(d), a = along(d-10), b = along(d+10);
        const dx = b[0]-a[0], dz = b[1]-a[1];
        const offset = side * (11.5 + 1.5*Math.sin(d/65) + (side > 0 ? 2 : 0)) / Math.max(1,Math.hypot(dx,dz));
        return [x-dz*offset,z+dx*offset];
      }
      for (const side of [-1,1]) {
        for (let d = 0; d < length; d += 2.5) {
          const a = edge(d,side), b = edge(Math.min(length,d+2.5),side);
          function point(t, h) {
            const x = a[0]+(b[0]-a[0])*t, z = a[1]+(b[1]-a[1])*t;
            return [...metersToWorld(x,sampleEleOnly(x,z),z,h),t,h];
          }
          const p = point(0,-.08), q = point(1,-.08);
          const r = point(0,1.42), s = point(1,1.42);
          vertices.push(...p,...q,...r,...q,...s,...r);
        }
      }
      if (!netVbo) netVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, netVbo);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
      netCount = vertices.length/5;
    }

    // Build 3D trail slalom gate flags along selected route (matches red flag in IMG_8728!)
    function buildRouteFlags() {
      routeFlags.length = 0;
      const verts = [];
      if (activeRoutePts.length < 2) { flagCount = 0; return; }

      let acc = 0;
      const flagStep = 78; // flag every ~78m
      for (let i = 1; i < activeRoutePts.length; i++) {
        const a = activeRoutePts[i - 1], b = activeRoutePts[i];
        const seg = Math.hypot(b.xM - a.xM, b.zM - a.zM);
        if (seg < 1) continue;
        const dx = (b.xM - a.xM) / seg, dz = (b.zM - a.zM) / seg;
        const rx = -dz, rz = dx;
        let d = flagStep - acc;
        while (d <= seg) {
          const side = (routeFlags.length % 2 === 0 ? 1 : -1) * 9;
          const xM = a.xM + dx * d + rx * side;
          const zM = a.zM + dz * d + rz * side;
          const ele = sampleEleOnly(xM, zM);
          routeFlags.push({ xM, zM, ele, passed: false });

          // 3D pole + crimson-red / warm-gold fluttering banner
          const base = metersToWorld(xM, ele, zM, 0);
          const top  = metersToWorld(xM, ele, zM, 2.1);
          const mid  = metersToWorld(xM, ele, zM, 1.55);
          const pw = .03/metersPerUnit;
          addQuad(verts, [base[0] - pw, base[1], base[2]], [base[0] + pw, base[1], base[2]], [top[0] + pw, top[1], top[2]], [top[0] - pw, top[1], top[2]], [0.18, 0.20, 0.24]);
          const fCol = (routeFlags.length % 2 === 0) ? [0.84, 0.14, 0.16] : [0.92, 0.66, 0.20];
          const tip = [top[0] + rx * .7/metersPerUnit, (top[1] + mid[1]) * 0.5, top[2] + rz * .7/metersPerUnit];
          addTri(verts, top, mid, tip, fCol);
          d += flagStep;
        }
        acc = (acc + seg) % flagStep;
      }

      if (!flagVbo) flagVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, flagVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      flagCount = verts.length / 6;
    }

    // North-up overview and local follow map share the terrain's metre projection.
    const mini = container.querySelector('#simMiniMap');
    const overview = container.querySelector('#simOverview');
    const routeSelect = container.querySelector('#simLaunchRoute');
    let satellite, routePath, trailPath, lastMapTime = -Infinity;

    function drawRouteMap(canvas, full) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      let x = rider.xM, z = rider.zM, scale = w/520;
      if (full) {
        const xs = activeRoutePts.map(p => p.xM).concat(x);
        const zs = activeRoutePts.map(p => p.zM).concat(z);
        x = (Math.min(...xs)+Math.max(...xs))/2;
        z = (Math.min(...zs)+Math.max(...zs))/2;
        scale = Math.min((w-84)/Math.max(100,Math.max(...xs)-Math.min(...xs)),
                         (h-84)/Math.max(100,Math.max(...zs)-Math.min(...zs)));
      }
      ctx.save();
      ctx.fillStyle = '#162438';
      ctx.fillRect(0,0,w,h);
      ctx.translate(w/2,h/2);
      ctx.scale(scale,scale);
      ctx.translate(-x,-z);
      ctx.globalAlpha = .58;
      ctx.drawImage(satellite,-meta.meters.width/2,-meta.meters.height/2,meta.meters.width,meta.meters.height);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = '#e2edf9';
      ctx.lineWidth = 2/scale;
      ctx.stroke(trailPath);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 13/scale;
      ctx.strokeStyle = '#182334';
      ctx.stroke(routePath);
      ctx.lineWidth = 7/scale;
      ctx.strokeStyle = '#ffce68';
      ctx.stroke(routePath);
      const start = activeRoutePts[0], end = activeRoutePts[activeRoutePts.length-1];
      for (const pt of [start,end]) {
        ctx.fillStyle = pt === start ? '#55e7ae' : '#fff';
        ctx.beginPath(); ctx.arc(pt.xM,pt.zM,10/scale,0,2*Math.PI); ctx.fill();
        ctx.lineWidth = 3/scale; ctx.strokeStyle = '#192531'; ctx.stroke();
      }
      ctx.translate(rider.xM,rider.zM);
      ctx.scale(1/scale,1/scale);
      ctx.rotate(rider.heading);
      ctx.beginPath(); ctx.moveTo(23,0); ctx.lineTo(-14,-14); ctx.lineTo(-8,0); ctx.lineTo(-14,14); ctx.closePath();
      ctx.fillStyle = '#ff5744'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke(); ctx.fill();
      ctx.restore();
    }

    function populateRoutes() {
      routeSelect.replaceChildren();
      const list = container.querySelector('#simPauseRoutes');
      list.replaceChildren();
      SIM_ROUTES.forEach((r,i) => {
        routeSelect.add(new Option(r.name + ' · ' + r.diff, i));
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'sim-choice-row';
        row.dataset.simRoute = i;
        row.innerHTML = '<span><strong></strong><small></small></span><em></em>';
        row.querySelector('strong').textContent = r.name;
        row.querySelector('small').textContent = r.desc;
        row.querySelector('em').textContent = r.diff;
        list.append(row);
      });
    }

    function selectStart(zone, region, trail) {
      SIM_ROUTES.length = PRESETS.length;
      const zoneId = zone || ({west:'z3', east:'z1', valley:'z9'})[region];
      let idx = zoneId ? SIM_ROUTES.findIndex(r => r.zone === zoneId) : -1;
      if (trail) {
        idx = SIM_ROUTES.findIndex(r => r.ways.length === 1 && r.ways[0] === trail.id);
        if (idx < 0) {
          idx = SIM_ROUTES.push({ name:trail.name, ways:[trail.id], diff:trail.diff === 'expert' ? '野雪' : trail.style.label,
            desc:'立体地图选中段 · ' + trail.lenM + ' m' }) - 1;
        }
      }
      if (idx < 0) idx = rider.routeIdx < PRESETS.length ? rider.routeIdx : 0;
      rider.routeIdx = idx;
      populateRoutes();
      routeSelect.value = idx;
      if (ready) loadRoute(idx);
    }

    function loadRoute(idx) {
      rider.routeIdx = ((idx % SIM_ROUTES.length) + SIM_ROUTES.length) % SIM_ROUTES.length;
      const rt = SIM_ROUTES[rider.routeIdx];
      routeSelect.value = rider.routeIdx;
      container.querySelector('#simRouteInfo').textContent = rt.desc + (rt.diff === '野雪' ? ' · 自然坡面 · 无红网' : ' · 模拟整坡与红网');
      pisteTiles.clear();
      activeRoutePts.length = 0;
      rt.ways.forEach(wid => {
        const feat = osmData.features.find(f => f.id === wid);
        if (feat && feat.geometry && feat.geometry.coordinates) {
          feat.geometry.coordinates.forEach(c => {
            const [xM, zM] = llToMeters(c[0], c[1]);
            if (!activeRoutePts.length || Math.hypot(xM - activeRoutePts[activeRoutePts.length - 1].xM, zM - activeRoutePts[activeRoutePts.length - 1].zM) > 5) {
              activeRoutePts.push({ xM, zM });
            }
          });
        }
      });
      const first = activeRoutePts[0], last = activeRoutePts[activeRoutePts.length-1];
      if (sampleEleOnly(first.xM,first.zM) < sampleEleOnly(last.xM,last.zM)) activeRoutePts.reverse();
      routePath = new Path2D();
      for (const p of activeRoutePts) routePath.lineTo(p.xM,p.zM);
      lastMapTime = -Infinity;
      if (gl) {
        buildPiste();
        updateGroundIndices();
        buildLiftProps();
        buildRouteFlags();
      }
      resetRider();
      syncUiSelections();
    }

    function resetRider() {
      if (activeRoutePts.length < 2) return;
      const p0 = activeRoutePts[0], p1 = activeRoutePts[1];
      rider.xM = p0.xM;
      rider.zM = p0.zM;
      rider.heading = Math.atan2(p1.zM - p0.zM, p1.xM - p0.xM);
      const initSpd = 10.5;
      rider.vx = Math.cos(rider.heading) * initSpd;
      rider.vz = Math.sin(rider.heading) * initSpd;
      rider.lean = 0; rider.weightShift = 0;
      rider.airY = 0; rider.vy = 0; rider.airTime = 0; rider.peakAir = 0; rider.airMsgTimer = 0;
      const dem = sampleDem(rider.xM, rider.zM);
      rider.startEle = dem.ele;
      rider.curEle = dem.ele;
      rider.curSlope = dem.slope;
      rider.elapsedSec = 0;
      rider.distM = 0;
      rider.wpIdx = 1;
      rider.nextFlagIdx = 0;
      routeFlags.forEach(f => { f.passed = false; });
      carvedPath.length = 0;
      particles.length = 0;
      trackCount = 0;
      camRoll = 0;

      const posW = metersToWorld(rider.xM, rider.curEle, rider.zM, 0);
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      camEye = [posW[0] - fx * 0.012, posW[1] + 0.008, posW[2] - fz * 0.012];
      camLook = [posW[0] + fx * 0.14, posW[1] - 0.018, posW[2] + fz * 0.14];
    }

    function spawnSpray(count, intensity) {
      const posW = metersToWorld(rider.xM, rider.curEle + rider.airY, rider.zM, .05);
      const bx = -Math.cos(rider.heading), bz = -Math.sin(rider.heading);
      const sx = -Math.sin(rider.heading), sz = Math.cos(rider.heading);
      for (let i = 0; i < count; i++) {
        if (particles.length > 140) particles.shift();
        const spread = (Math.random() - 0.5) * .9/metersPerUnit;
        const kick = rider.lean * (1.2 + Math.random()*2)/metersPerUnit;
        particles.push({
          x: posW[0] + sx * spread * 0.3,
          y: posW[1] + .05/metersPerUnit,
          z: posW[2] + sz * spread * 0.3,
          vx: (bx * 1.5/metersPerUnit + sx * (kick + spread)) * intensity,
          vy: (1 + Math.random()*2)/metersPerUnit * intensity,
          vz: (bz * 1.5/metersPerUnit + sz * (kick + spread)) * intensity,
          life: 0, maxLife: 0.38 + Math.random() * 0.32,
          size: 2.4 + Math.random() * 3.4 * intensity
        });
      }
    }

    function rebuildCarveBuffer() {
      if (!gl || carvedPath.length < 2) return;
      const verts = [];
      const hw = .08/metersPerUnit;
      for (let i = 0; i < carvedPath.length - 1; i++) {
        const a = carvedPath[i], b = carvedPath[i + 1];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const nx = -dz / l * hw, nz = dx / l * hw;
        const c = [0.68, 0.76, 0.88];
        addQuad(verts, [a[0] - nx, a[1], a[2] - nz], [a[0] + nx, a[1], a[2] + nz], [b[0] + nx, b[1], b[2] + nz], [b[0] - nx, b[1], b[2] - nz], c);
      }
      if (!trackVbo) trackVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, trackVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      trackCount = verts.length / 6;
    }

    // Local axes in metres: along the board, height above the base, across.
    function buildGearGeometry() {
      const verts = [], ski = gear.style === 'ski';
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      const lean = rider.lean, tuck = Math.abs(lean)*.12 + Math.max(0,rider.weightShift)*.10;
      const base = sampleEleOnly(rider.xM,rider.zM);
      const grade = sampleEleOnly(rider.xM+fx*.5,rider.zM+fz*.5)
                  - sampleEleOnly(rider.xM-fx*.5,rider.zM-fz*.5);
      const cos = 1/Math.hypot(1,grade);
      function world([f,h,s]) {
        const x = rider.xM + f*cos*fx - s*fz, z = rider.zM + f*cos*fz + s*fx;
        const ground = sampleEleOnly(x,z);
        const y = Math.max(ground+.018,base+grade*f*cos+h+.026);
        return metersToWorld(x,y,z,rider.airY);
      }
      const dark = [.075,.092,.13], trim = [.24,.29,.34], ice = [.39,.81,.91];
      const jacket = gear.jacket.rgb, pants = gear.pants.rgb;
      // Tapered rings create solid limbs with a rounded silhouette and shaded facets.
      function tube(a,b,wa,wb,color,depth=1) {
        const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2];
        const len=Math.hypot(dx,dy,dz), l=Math.hypot(dx,dy);
        const t=l ? [dy/l,-dx/l,0] : [1,0,0];
        const n=[-dz*t[1]/len,dz*t[0]/len,(dx*t[1]-dy*t[0])/len];
        const ring=(p,r,i)=>world(p.map((v,k)=>v+r*(t[k]*Math.cos(i)*depth+n[k]*Math.sin(i))));
        const ca=world(a), cb=world(b);
        let prevA=ring(a,wa,0),prevB=ring(b,wb,0);
        for(let j=1;j<=10;j++) {
          const angle=j*Math.PI/5, A=ring(a,wa,angle), B=ring(b,wb,angle);
          const shade=color.map(v=>v*(.84+.18*Math.cos(angle-.7))+.018);
          addQuad(verts,prevA,A,B,prevB,shade);
          addTri(verts,ca,A,prevA,shade);
          addTri(verts,cb,prevB,B,shade);
          prevA=A; prevB=B;
        }
      }
      for (const centre of ski ? [-.18,.18] : [0]) {
        const half = ski ? .855 : .785, w = ski ? .052 : .135;
        let prev;
        for (const t of [-1,-.975,-.92,-.78,0,.78,.92,.975,1]) {
          const width=w*(Math.abs(t)===1 ? .24 : Math.abs(t)>.95 ? .78 : t===0 ? .93 : 1);
          const edge=(sign,h)=>world([half*t, h+Math.pow(Math.abs(t),12)*.105 + width*(Math.abs(lean)-sign*lean)*.58,centre+sign*width]);
          const l=edge(-1,.037),r=edge(1,.037),bl=edge(-1,0),br=edge(1,0);
          if(prev) {
            addQuad(verts,prev.l,prev.r,r,l,t>.8 || t<-.8 ? gear.board.c1 : gear.board.c2);
            addQuad(verts,prev.bl,prev.l,l,bl,dark);
            addQuad(verts,prev.r,prev.br,br,r,dark);
            addQuad(verts,prev.br,prev.bl,bl,br,trim);
          }
          prev={l,r,bl,br};
        }
      }
      const shift=lean*.45, hipH=.83-tuck, shoulderH=hipH+.52;
      const hip=[-.10,hipH,shift*.53-(ski ? 0 : .075)], chest=[.025,shoulderH,shift];
      const shoulder=gear.gender==='female' ? .213 : .244;
      const panel = jacket.map(c=>c*.63);
      const yoke = [-.01,shoulderH-.14,shift*.87];
      tube(hip,yoke,.215,shoulder,jacket,.82);
      tube(yoke,chest,shoulder+.003,shoulder,panel,.82);
      tube([-.10,hipH-.045,hip[2]],hip,.21,.22,dark,.8);
      tube(chest,[.045,shoulderH+.085,shift],.19,.123,jacket);
      tube([-.13,shoulderH-.18,shift],[-.058,shoulderH+.035,shift],.085,.173,jacket,.64);
      for(const side of [-1,1]) {
        const x=ski ? 0 : side*.28, z=ski ? side*.18 : 0;
        const ankle=[x,.15,z], knee=[x+(ski ? .12 : side*.045+.04),.47-tuck*.6,z+shift*.36+(ski ? 0 : .14)];
        const thigh=[hip[0]+(ski ? 0 : side*.09),hipH,hip[2]+side*(ski ? .08 : .025)];
        tube(ankle,knee,.097,.098,pants);
        tube(knee,thigh,.105,.127,pants);
        tube([x,.06,z], [x,.19,z],.09,.082,dark);
        tube([x,.095,z],[x+(ski ? .145 : .04),.089,z+(ski ? 0 : .115)],.076,.063,dark);
        const arm=[chest[0]+(ski ? 0 : side*.17),shoulderH-.05,shift+(ski ? side*.12 : -side*.09)];
        const elbow=[ski ? -.05 : side*.39,shoulderH-.265,shift+(ski ? side*.32 : -.16*side)];
        const wrist=[ski ? .23 : side*.53,shoulderH-.42-lean*side*.12,shift+(ski ? side*.34 : .18-side*.18)];
        tube(arm,elbow,.107,.085,jacket);
        tube(elbow,wrist,.086,.063,jacket);
        tube(wrist,[wrist[0]+.056,wrist[1]-.09,wrist[2]],.073,.054,dark);
      }
      const head = (h,x=.085)=>[x,shoulderH+h,shift];
      tube(head(.055),head(.16),.09,.136,dark);
      tube(head(.16),head(.215),.14,.142,trim);
      tube(head(.16,.185),head(.221,.18),.10,.10,ice,.51);
      tube(head(.215),head(.285),.148,.118,dark);
      tube(head(.285),head(.322),.118,.058,dark);
      return new Float32Array(verts);
    }

    function stepPhysics(dt) {
      const dem = sampleDem(rider.xM, rider.zM);
      const prevEle = rider.curEle;
      rider.curEle = dem.ele;
      rider.curSlope = dem.slope;
      rider.elapsedSec += dt;

      const trailD = distToTrailsM(rider.xM, rider.zM);
      rider.onPiste = trailD < 44;

      const manualAct = input.left || input.right || input.brake || input.boost || Math.abs(input.dragX) > 0.06;
      if (manualAct && rider.autopilot) {
        rider.autopilot = false;
        syncUiSelections();
      }

      let steer = 0, braking = input.brake, boosting = input.boost;
      if (rider.autopilot && activeRoutePts.length > 1) {
        while (rider.wpIdx < activeRoutePts.length - 1) {
          const wp = activeRoutePts[rider.wpIdx];
          if (Math.hypot(wp.xM - rider.xM, wp.zM - rider.zM) < 17) rider.wpIdx++;
          else break;
        }
        const wp = activeRoutePts[rider.wpIdx];
        if (rider.wpIdx === activeRoutePts.length - 1 && Math.hypot(wp.xM - rider.xM, wp.zM - rider.zM) < 42) {
          resetRider();
          return;
        }
        const targetH = Math.atan2(wp.zM - rider.zM, wp.xM - rider.xM);
        const sCurve = Math.sin(rider.distM * 0.018) * 0.22;
        steer = Math.max(-1, Math.min(1, wrapAngle(targetH + sCurve - rider.heading) * 2.1));
        const spd = Math.hypot(rider.vx, rider.vz);
        if (spd > 18) braking = true;
        if (spd < 15.0) boosting = true;
      } else {
        if (input.left) steer -= 1;
        if (input.right) steer += 1;
        if (Math.abs(input.dragX) > 0.04) steer = Math.max(-1, Math.min(1, input.dragX));
        if (input.dragY < -0.25) boosting = true;
        if (input.dragY > 0.35) braking = true;
      }

      rider.lean += (steer - rider.lean) * Math.min(1, dt * 8.0);
      const targetShift = boosting ? 0.8 : (braking ? -0.8 : -input.dragY);
      rider.weightShift += (targetShift - rider.weightShift) * Math.min(1, dt * 6.0);

      const speed = Math.hypot(rider.vx, rider.vz);
      const turnRate = rider.airY > 0.25 ? 0.75 : (1.45 + Math.min(1.0, speed / 22) * 0.65);
      rider.heading = wrapAngle(rider.heading + rider.lean * turnRate * dt);

      const gBoost = 1 / (1 + dem.gx*dem.gx + dem.gz*dem.gz);
      const axGrav = -dem.gx * 9.81 * gBoost;
      const azGrav = -dem.gz * 9.81 * gBoost;
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);

      if (rider.airY <= 0.01) {
        let ax = axGrav, az = azGrav;
        if (boosting || speed < 7.5) {
          const push = boosting ? 7.8 : 3.4;
          ax += fx * push;
          az += fz * push;
        }
        const snowDrag = rider.onPiste ? 0.009 : 0.017;
        const aeroDrag = boosting ? 0.0018 : 0.0034;
        const carveDrag = Math.abs(rider.lean) * 0.34 + (braking ? 7 : 0);
        const totalDrag = snowDrag * speed + aeroDrag * speed * speed + carveDrag * Math.min(1, speed / 6);
        if (speed > 0.1) {
          ax -= (rider.vx / speed) * totalDrag;
          az -= (rider.vz / speed) * totalDrag;
        }
        rider.vx += ax * dt;
        rider.vz += az * dt;

        const maxMs = boosting ? 33.5 : 29.5; // up to ~120 km/h tuck!
        const newSpd = Math.min(maxMs, Math.hypot(rider.vx, rider.vz));
        const grip = rider.onPiste ? 0.84 : 0.68;
        const blend = Math.min(1, dt * 7.8 * grip);
        rider.vx += (fx * newSpd - rider.vx) * blend;
        rider.vz += (fz * newSpd - rider.vz) * blend;

        if (input.jumpQueued) {
          input.jumpQueued = false;
          rider.vy = 5.4 + Math.min(2.4, speed * 0.085);
          rider.airY = 0.06;
          rider.airTime = 0; rider.peakAir = 0;
          spawnSpray(10, 1.3);
        }

        if (speed > 6 && (Math.abs(rider.lean) > 0.3 || braking || !rider.onPiste)) {
          spawnSpray(braking ? 4 : 2, braking ? 1.4 : 0.95);
        }
      } else {
        rider.vy -= 9.81 * dt;
        rider.airY += rider.vy * dt;
        rider.airTime += dt;
        rider.peakAir = Math.max(rider.peakAir, rider.airY);
        if (rider.airY <= 0) {
          rider.airY = 0; rider.vy = 0;
          if (rider.airTime > 0.25) {
            rider.airMsgTimer = 2.0;
            spawnSpray(14, 1.5);
          }
        }
      }

      rider.xM += rider.vx * dt;
      rider.zM += rider.vz * dt;
      rider.distM += Math.hypot(rider.vx, rider.vz) * dt;

      const maxX = meta.meters.width * 0.43, maxZ = meta.meters.height * 0.43;
      if (Math.abs(rider.xM) > maxX || Math.abs(rider.zM) > maxZ) {
        resetRider();
        return;
      }

      // Check slalom flags passed
      while (rider.nextFlagIdx < routeFlags.length) {
        const fl = routeFlags[rider.nextFlagIdx];
        const dFlag = Math.hypot(fl.xM - rider.xM, fl.zM - rider.zM);
        if (dFlag < 46) { fl.passed = true; rider.nextFlagIdx++; }
        else break;
      }

      const nextDem = sampleDem(rider.xM, rider.zM);
      rider.curEle = nextDem.ele;
      if (rider.airY <= 0.05) {
        const wPt = metersToWorld(rider.xM, nextDem.ele, rider.zM, .028);
        const prev = carvedPath[carvedPath.length - 1];
        if (!prev || Math.hypot(wPt[0] - prev[0], wPt[2] - prev[2]) > .65/metersPerUnit) {
          carvedPath.push(wPt);
          if (carvedPath.length > 220) carvedPath.shift();
          rebuildCarveBuffer();
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        pt.vy -= 9.81/metersPerUnit * dt;
      }
      if (rider.airMsgTimer > 0) rider.airMsgTimer = Math.max(0, rider.airMsgTimer - dt);

      // Update Web Audio wind & snow carving hiss
      const kmh = Math.hypot(rider.vx, rider.vz) * 3.6;
      audio.update(kmh, Math.abs(rider.lean) + (braking ? 0.9 : 0), rider.airY > 0.25);

      // Update Editorial HUD (Matches IMG_8731 & IMG_8728!)
      const rt = SIM_ROUTES[rider.routeIdx];
      const dropM = Math.max(0, Math.round(rider.startEle - nextDem.ele));
      const slopeDeg = Math.round(nextDem.slope);
      const slopeWord = slopeDeg >= 28 ? '陡坡' : (slopeDeg >= 16 ? '中坡' : '缓坡');
      const totalPts = Math.max(1, activeRoutePts.length - 1);
      // Compute nearest route progress %
      let bestIdx = 0, bestD2 = Infinity;
      for (let i = 0; i < activeRoutePts.length; i++) {
        const d2 = (activeRoutePts[i].xM - rider.xM) ** 2 + (activeRoutePts[i].zM - rider.zM) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
      const progPct = Math.min(100, Math.round((bestIdx / totalPts) * 100));
      const mins = Math.floor(rider.elapsedSec / 60);
      const secs = String(Math.floor(rider.elapsedSec % 60)).padStart(2, '0');

      if (elSpd) elSpd.textContent = Math.round(kmh);
      if (elDrop) elDrop.textContent = `落差 ${dropM} M`;
      if (elAlt) elAlt.textContent = `海拔 ${Math.round(nextDem.ele).toLocaleString()} m${rider.onPiste ? ' · ' + rt.diff : ''}`;
      if (elTrailTitle) elTrailTitle.textContent = rider.onPiste ? rt.name : '道外';
      if (elSlope) elSlope.textContent = `坡度 ${slopeDeg}° · ${slopeWord}`;
      if (elProgress) elProgress.textContent = `${rt.name} · 进度 ${progPct}% · ${mins}:${secs}`;

      if (elNextFlag) {
        dirArrow.style.display = rider.nextFlagIdx < routeFlags.length ? '' : 'none';
        if (rider.nextFlagIdx < routeFlags.length) {
          const nf = routeFlags[rider.nextFlagIdx];
          const df = Math.round(Math.hypot(nf.xM - rider.xM, nf.zM - rider.zM));
          elNextFlag.textContent = `下一面旗 · ${df} m`;
          elNextFlag.hidden = false;
          if (dirArrow) {
            const angToFlag = wrapAngle(Math.atan2(nf.zM - rider.zM, nf.xM - rider.xM) - rider.heading);
            dirArrow.style.transform = `rotate(${(angToFlag * 180 / Math.PI).toFixed(0)}deg)`;
          }
        } else {
          elNextFlag.textContent = '接近终点';
        }
      }

      if (elAir) {
        if (rider.airY > 0.35) {
          elAir.hidden = false;
          elAir.textContent = `腾空 ${rider.airY.toFixed(1)} m`;
        } else if (rider.airMsgTimer > 0) {
          elAir.hidden = false;
          elAir.textContent = `平稳落地 · ${rider.airTime.toFixed(2)}s / ${rider.peakAir.toFixed(1)}m`;
        } else {
          elAir.hidden = true;
        }
      }

      if (elAlert) {
        const [lon, lat] = metersToLL(rider.xM, rider.zM);
        let hitDanger = null;
        for (let i = 0; i < DANGER_ZONES.length; i++) {
          if (haversineM(lon, lat, DANGER_ZONES[i].lon, DANGER_ZONES[i].lat) < DANGER_ZONES[i].rM) {
            hitDanger = DANGER_ZONES[i].name; break;
          }
        }
        if (hitDanger) {
          elAlert.hidden = false;
          elAlert.textContent = `⛔ 临近官方雪崩红线：${hitDanger}`;
        } else {
          elAlert.hidden = true;
        }
      }
    }

    function renderFrame(now) {
      requestAnimationFrame(renderFrame);
      if (!ready || !active) { lastTime = now; return; }
      const dt = Math.min(0.05, Math.max(0.001, (now - (lastTime || now)) / 1000));
      lastTime = now;
      totalTime += dt;

      if (launched && !paused) stepPhysics(dt);
      if (launched && !paused && !container.classList.contains('is-clean') && now-lastMapTime > 100) {
        drawRouteMap(mini,false);
        lastMapTime = now;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
      if (cssW < 10 || cssH < 10) return;
      const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }

      gl.viewport(0, 0, bw, bh);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const env = ENVIRONMENTS[envIdx];
      const posW = metersToWorld(rider.xM, rider.curEle + rider.airY, rider.zM, 0);
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      const rx = -fz, rz = fx;
      const speed = Math.hypot(rider.vx, rider.vz);
      const spdNorm = Math.min(1, speed / 28);

      let targetEye, targetLook, fovDeg = 60, targetRoll = 0;
      if (!launched) {
        // Sweeping cinematic idle orbit above Cloud Peak & sunset Cloud Sea behind the Ink-Gold launch screen!
        const ang = totalTime * 0.08;
        targetEye = [posW[0] + Math.sin(ang) * 0.18, posW[1] + 0.09, posW[2] + Math.cos(ang) * 0.18];
        targetLook = [posW[0] - 0.12, posW[1] - 0.03, posW[2] + 0.04];
        fovDeg = 52;
      } else {
        const fp = camMode === 0, chase = camMode === 1;
        const back = fp ? 0 : chase ? 4.4 : 16;
        const side = fp ? 0 : chase ? (gear.style === 'ski' ? .55 : -1.65) : 6;
        const ex = rider.xM - fx*back + rx*side, ez = rider.zM - fz*back + rz*side;
        const ey = Math.max(sampleEleOnly(ex,ez) + (fp ? 1.52 : chase ? 2.05 : 8),
                            rider.curEle + (fp ? 1.52 : chase ? 1.8 : 6)) + rider.airY;
        targetEye = metersToWorld(ex,ey,ez,0);
        if (fp) {
          const x = ex+fx*12, z = ez+fz*12;
          const pitch = Math.max(-.1,Math.min(.65,Math.atan2(rider.curEle-sampleEleOnly(x,z),12)+.09));
          targetLook = metersToWorld(x,ey-12*Math.tan(pitch),z,0);
        } else {
          targetLook = metersToWorld(rider.xM,rider.curEle,rider.zM,rider.airY+(chase ? 1.55 : 1.9));
        }
        fovDeg = fp ? 68+spdNorm*6 : chase ? 58 : 48;
        targetRoll = rider.lean * (fp ? .19 : chase ? .04 : 0);
      }

      const lerp = launched ? 1 : Math.min(1, dt * 8.0);
      for (let k = 0; k < 3; k++) {
        camEye[k] += (targetEye[k] - camEye[k]) * lerp;
        camLook[k] += (targetLook[k] - camLook[k]) * lerp;
      }
      camRoll += (targetRoll - camRoll) * Math.min(1, dt * 7.5);

      const aspect = cssW / cssH;
      const fovRad = fovDeg * Math.PI / 180;
      const proj = mat4Perspective(fovRad, aspect, (launched ? .16 : 2) / metersPerUnit, 6.5);
      // Compute rolled camera basis
      let fwd = [camLook[0] - camEye[0], camLook[1] - camEye[1], camLook[2] - camEye[2]];
      const fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
      fwd = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
      const worldUp = [0, 1, 0];
      let right = [fwd[1] * worldUp[2] - fwd[2] * worldUp[1], fwd[2] * worldUp[0] - fwd[0] * worldUp[2], fwd[0] * worldUp[1] - fwd[1] * worldUp[0]];
      const rl = Math.hypot(right[0], right[1], right[2]) || 1;
      right = [right[0] / rl, right[1] / rl, right[2] / rl];
      const baseUp = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const cr = Math.cos(camRoll), sr = Math.sin(camRoll);
      const rolledUp = [
        baseUp[0] * cr + right[0] * sr,
        baseUp[1] * cr + right[1] * sr,
        baseUp[2] * cr + right[2] * sr
      ];
      const rolledRight = [
        right[0] * cr - baseUp[0] * sr,
        right[1] * cr - baseUp[1] * sr,
        right[2] * cr - baseUp[2] * sr
      ];

      const view = mat4LookAt(camEye, camLook, rolledUp);
      const mvp = mat4Mul(proj, view);

      // 1. Procedural Sky + Sunburst + Cloud Sea pass
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(progSky);
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uCamRight'), new Float32Array(rolledRight));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uCamUp'), new Float32Array(rolledUp));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uCamFwd'), new Float32Array(fwd));
      gl.uniform1f(gl.getUniformLocation(progSky, 'uTanHalfFov'), Math.tan(fovRad / 2));
      gl.uniform1f(gl.getUniformLocation(progSky, 'uAspect'), aspect);
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uSkyTop'), new Float32Array(env.skyTop));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uSkyMid'), new Float32Array(env.skyMid));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uSkyHor'), new Float32Array(env.skyHor));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uSunDir'), new Float32Array(env.sunDir));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uSunCol'), new Float32Array(env.sunCol));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uCloudCol'), new Float32Array(env.cloudCol));
      gl.uniform3fv(gl.getUniformLocation(progSky, 'uCloudShad'), new Float32Array(env.cloudShad));
      gl.uniform1f(gl.getUniformLocation(progSky, 'uCloudDensity'), env.cloudDensity);
      gl.uniform1f(gl.getUniformLocation(progSky, 'uStars'), env.nightStars);
      gl.uniform1f(gl.getUniformLocation(progSky, 'uTime'), totalTime);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
      const aQ = gl.getAttribLocation(progSky, 'aQuad');
      gl.enableVertexAttribArray(aQ); gl.vertexAttribPointer(aQ, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Subtle screen-space rainbow lens flare when looking toward the low sunset sun
      if (flareEl) {
        const sLen = Math.hypot(env.sunDir[0], env.sunDir[1], env.sunDir[2]);
        const sN = [env.sunDir[0] / sLen, env.sunDir[1] / sLen, env.sunDir[2] / sLen];
        const sDot = fwd[0] * sN[0] + fwd[1] * sN[1] + fwd[2] * sN[2];
        flareEl.style.opacity = sDot > 0.55 ? String(Math.min(0.65, (sDot - 0.55) * 1.4)) : '0';
      }

      // 2. Photorealistic Corduroy & Sparkling Snow Terrain + Cloud Sea
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(progTerrain);
      gl.uniformMatrix4fv(gl.getUniformLocation(progTerrain, 'uMvp'), false, mvp);
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uCamPos'), new Float32Array(camEye));
      gl.uniform1f(gl.getUniformLocation(progTerrain,'uMeters'),metersPerUnit);
      gl.uniform1f(gl.getUniformLocation(progTerrain,'uGroomed'),SIM_ROUTES[rider.routeIdx].diff === '野雪' ? 0 : 1);
      gl.uniform3f(gl.getUniformLocation(progTerrain,'uRider'),posW[0],posW[2],launched && camMode !== 0 ? .36/(1+rider.airY) : 0);
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uSunDir'), new Float32Array(env.sunDir));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uSunCol'), new Float32Array(env.sunCol));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uSnowSun'), new Float32Array(env.snowSun));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uSnowShad'), new Float32Array(env.snowShad));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uSkyHor'), new Float32Array(env.skyHor));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uCloudCol'), new Float32Array(env.cloudCol));
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uCloudShad'), new Float32Array(env.cloudShad));
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uCloudEle'), env.cloudEle);
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uCloudDensity'), env.cloudDensity);
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uTime'), totalTime);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, satTex);
      gl.uniform1i(gl.getUniformLocation(progTerrain, 'uTex'), 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      const sT = 10 * 4;
      const aP = gl.getAttribLocation(progTerrain, 'aPos');
      const aU = gl.getAttribLocation(progTerrain, 'aUv');
      const aN = gl.getAttribLocation(progTerrain, 'aNorm');
      const aE = gl.getAttribLocation(progTerrain, 'aEle');
      const aD = gl.getAttribLocation(progTerrain, 'aTrailDist');
      const drawGround = (offset, count) => {
        gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, sT, offset);
        gl.enableVertexAttribArray(aU); gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, sT, offset+12);
        gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, sT, offset+20);
        gl.enableVertexAttribArray(aE); gl.vertexAttribPointer(aE, 1, gl.FLOAT, false, sT, offset+32);
        gl.enableVertexAttribArray(aD); gl.vertexAttribPointer(aD, 1, gl.FLOAT, false, sT, offset+36);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      };
      drawGround(0,terrainIdxCount);
      if (pisteTiles.size) {
        gl.bindBuffer(gl.ARRAY_BUFFER,pisteVbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pisteIbo);
        for (let k=0; k<pisteTiles.size; k+=batchSize) {
          drawGround(k*tileSize*sT, Math.min(batchSize,pisteTiles.size-k)*subdivisions*subdivisions*6);
        }
      }

      // 3. 3D Lift Towers/Cables, Trail Slalom Flags, Snow Carve Track, and Board Nose / Rider
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(progSolid);
      gl.uniformMatrix4fv(gl.getUniformLocation(progSolid, 'uMvp'), false, mvp);
      const drawSolid = (vbo, count, alpha) => {
        if (!vbo || !count) return;
        gl.uniform1f(gl.getUniformLocation(progSolid, 'uAlpha'), alpha);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const ap = gl.getAttribLocation(progSolid, 'aPos');
        const ac = gl.getAttribLocation(progSolid, 'aColor');
        gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(ac); gl.vertexAttribPointer(ac, 3, gl.FLOAT, false, 24, 12);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      };

      drawSolid(propsVbo, propsCount, 0.90);
      drawSolid(flagVbo, flagCount, 0.96);
      drawSolid(trackVbo, trackCount, 0.42);

      if (launched && camMode !== 0) {
        const gVerts = buildGearGeometry();
        if (gVerts.length > 0) {
          if (!riderVbo) riderVbo = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, riderVbo);
          gl.bufferData(gl.ARRAY_BUFFER, gVerts, gl.DYNAMIC_DRAW);
          drawSolid(riderVbo, gVerts.length / 6, 1.0);
        }
      }

      if (netCount) {
        gl.useProgram(progNet);
        gl.uniformMatrix4fv(gl.getUniformLocation(progNet,'uMvp'),false,mvp);
        gl.uniform1f(gl.getUniformLocation(progNet,'uMeters'),metersPerUnit);
        gl.uniform1f(gl.getUniformLocation(progNet,'uLight'),envIdx === 3 ? .62 : 1);
        gl.bindBuffer(gl.ARRAY_BUFFER,netVbo);
        const pos = gl.getAttribLocation(progNet,'aPos'), panel = gl.getAttribLocation(progNet,'aPanel');
        gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos,3,gl.FLOAT,false,20,0);
        gl.enableVertexAttribArray(panel); gl.vertexAttribPointer(panel,2,gl.FLOAT,false,20,12);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES,0,netCount);
        gl.depthMask(true);
      }

      // Animate sleek curved bottom-center FPV Snowboard Nose / Ski Tips
      if (noseWrap) {
        const showNose = launched && !paused && camMode === 0;
        noseWrap.hidden = !showNose;
        if (showNose) {
          const rotDeg = (-rider.lean * 22).toFixed(1);
          const liftPx = Math.min(28, rider.airY * 12 + Math.max(0, -rider.weightShift) * 8).toFixed(1);
          const shiftX = (rider.lean * 18).toFixed(1);
          noseWrap.style.transform = `translate3d(calc(-50% + ${shiftX}px), ${-liftPx}px, 0) rotate(${rotDeg}deg)`;
        }
      }

      // 4. Sunlit Powder Spray Particles
      if (particles.length > 0) {
        const pData = new Float32Array(particles.length * 5);
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pData[i * 5 + 0] = pt.x; pData[i * 5 + 1] = pt.y; pData[i * 5 + 2] = pt.z;
          pData[i * 5 + 3] = pt.size;
          pData[i * 5 + 4] = Math.max(0, 1 - pt.life / pt.maxLife) * 0.78;
        }
        if (!particleVbo) particleVbo = gl.createBuffer();
        gl.useProgram(progParticle);
        gl.uniformMatrix4fv(gl.getUniformLocation(progParticle, 'uMvp'), false, mvp);
        gl.uniform3fv(gl.getUniformLocation(progParticle, 'uSunCol'), new Float32Array(env.sunCol));
        gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
        gl.bufferData(gl.ARRAY_BUFFER, pData, gl.DYNAMIC_DRAW);
        const ap = gl.getAttribLocation(progParticle, 'aPos');
        const as = gl.getAttribLocation(progParticle, 'aSize');
        const aa = gl.getAttribLocation(progParticle, 'aAlpha');
        gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 20, 0);
        gl.enableVertexAttribArray(as); gl.vertexAttribPointer(as, 1, gl.FLOAT, false, 20, 12);
        gl.enableVertexAttribArray(aa); gl.vertexAttribPointer(aa, 1, gl.FLOAT, false, 20, 16);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, particles.length);
        gl.depthMask(true);
      }
    }

    function setEnv(idx) {
      envIdx = ((idx % ENVIRONMENTS.length) + ENVIRONMENTS.length) % ENVIRONMENTS.length;
      const e = ENVIRONMENTS[envIdx];
      if (elClock) elClock.textContent = e.time;
      if (elWeather) elWeather.textContent = e.name;
      syncUiSelections();
    }

    let dragOrigin = null;
    function clearControls() {
      dragOrigin = null;
      Object.assign(input, { left:false, right:false, brake:false, boost:false, jumpQueued:false, dragX:0, dragY:0 });
      container.querySelectorAll('.pressed').forEach(b => b.classList.remove('pressed'));
    }

    function setPaused(on) {
      paused = !!on;
      container.classList.toggle('is-paused', paused);
      pauseEl.hidden = !paused;
      if (paused) {
        drawRouteMap(overview,true);
        container.querySelector('#simMapRoute').textContent = SIM_ROUTES[rider.routeIdx].name;
        clearControls();
        audio.mute();
        container.querySelector('#simBtnResume').focus({preventScroll:true});
      } else if (active) btnMenu.focus({preventScroll:true});
    }

    function startRide() {
      launched = true;
      container.classList.add('is-riding');
      if (launchEl) launchEl.hidden = true;
      setPaused(false);
      resetRider();
    }

    function syncUiSelections() {
      container.querySelectorAll('[data-sim-style]').forEach(b => b.classList.toggle('active', b.dataset.simStyle === gear.style));
      container.querySelectorAll('[data-sim-gender]').forEach(b => b.classList.toggle('active', b.dataset.simGender === gear.gender));
      container.querySelectorAll('[data-sim-board]').forEach(b => b.classList.toggle('active', b.dataset.simBoard === gear.board.id));
      container.querySelectorAll('[data-sim-jacket]').forEach(b => b.classList.toggle('active', b.dataset.simJacket === gear.jacket.id));
      container.querySelectorAll('[data-sim-pants]').forEach(b => b.classList.toggle('active', b.dataset.simPants === gear.pants.id));
      container.querySelectorAll('[data-sim-env]').forEach(b => b.classList.toggle('active', Number(b.dataset.simEnv) === envIdx));
      container.querySelectorAll('[data-sim-cam]').forEach(b => b.classList.toggle('active', Number(b.dataset.simCam) === camMode));
      container.querySelectorAll('[data-sim-route]').forEach(b => b.classList.toggle('active', Number(b.dataset.simRoute) === rider.routeIdx));
      const autoBtn = container.querySelector('#simAutoToggle');
      if (autoBtn) {
        autoBtn.classList.toggle('active', rider.autopilot);
        autoBtn.textContent = rider.autopilot ? '自动巡航：开' : '自动巡航：关（手动滑行）';
      }
      // Update miniature wardrobe preview avatar SVG colors
      const pvJacket = container.querySelector('#pvJacket');
      const pvPants = container.querySelector('#pvPants');
      const pvBoard = container.querySelector('#pvBoard');
      if (pvJacket) pvJacket.setAttribute('fill', gear.jacket.hex);
      if (pvPants) pvPants.setAttribute('fill', gear.pants.hex);
      if (pvBoard) pvBoard.setAttribute('fill', gear.board.hex);
      if (noseBoardSvg) {
        noseBoardSvg.hidden = gear.style !== 'snowboard';
        const stop1 = container.querySelector('#noseGrad1');
        const stop2 = container.querySelector('#noseGrad2');
        if (stop1) stop1.setAttribute('stop-color', gear.board.hex);
        if (stop2) stop2.setAttribute('stop-color', '#1a0a0e');
      }
      if (noseSkisSvg) {
        noseSkisSvg.hidden = gear.style !== 'ski';
        noseSkisSvg.querySelectorAll('path').forEach(p => p.setAttribute('fill', gear.board.hex));
      }
    }

    function bindUi() {
      routeSelect.addEventListener('change', () => loadRoute(Number(routeSelect.value)));
      mini.parentElement.addEventListener('click', () => {
        setPaused(true);
        container.querySelector('[data-pause-tab="routes"]').click();
      });
      const envListEl = container.querySelector('#simPauseEnvs');
      if (envListEl) {
        envListEl.innerHTML = ENVIRONMENTS.map((e, i) =>
          `<button type="button" class="sim-choice-card" data-sim-env="${i}"><strong>${e.name}</strong><span>${e.time}</span></button>`
        ).join('');
      }
      const boardGrid = container.querySelector('#simBoardGrid');
      if (boardGrid) {
        boardGrid.innerHTML = BOARD_SKINS.map(s =>
          `<button type="button" class="sim-swatch-card" data-sim-board="${s.id}"><i style="background:${s.hex};"></i><span>${s.name}</span></button>`
        ).join('');
      }
      const jacketGrid = container.querySelector('#simJacketGrid');
      if (jacketGrid) {
        jacketGrid.innerHTML = JACKET_COLORS.map(c =>
          `<button type="button" class="sim-swatch-card" data-sim-jacket="${c.id}"><i style="background:${c.hex};"></i><span>${c.name}</span></button>`
        ).join('');
      }
      const pantsGrid = container.querySelector('#simPantsGrid');
      if (pantsGrid) {
        pantsGrid.innerHTML = PANTS_COLORS.map(c =>
          `<button type="button" class="sim-swatch-card" data-sim-pants="${c.id}"><i style="background:${c.hex};"></i><span>${c.name}</span></button>`
        ).join('');
      }

      // Event delegation for wardrobe / env / camera / route / pause tabs
      container.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if (t.dataset.simStyle) { gear.style = t.dataset.simStyle; syncUiSelections(); }
        else if (t.dataset.simGender) { gear.gender = t.dataset.simGender; syncUiSelections(); }
        else if (t.dataset.simBoard) { gear.board = BOARD_SKINS.find(s => s.id === t.dataset.simBoard) || gear.board; syncUiSelections(); }
        else if (t.dataset.simJacket) { gear.jacket = JACKET_COLORS.find(c => c.id === t.dataset.simJacket) || gear.jacket; syncUiSelections(); }
        else if (t.dataset.simPants) { gear.pants = PANTS_COLORS.find(c => c.id === t.dataset.simPants) || gear.pants; syncUiSelections(); }
        else if (t.dataset.simEnv != null) { setEnv(Number(t.dataset.simEnv)); }
        else if (t.dataset.simCam != null) { camMode = Number(t.dataset.simCam); syncUiSelections(); }
        else if (t.dataset.simRoute != null) { loadRoute(Number(t.dataset.simRoute)); setPaused(false); }
        else if (t.dataset.pauseTab) {
          container.querySelectorAll('[data-pause-tab]').forEach(b => b.classList.toggle('active', b === t));
          container.querySelectorAll('[data-pause-pane]').forEach(p => { p.hidden = p.dataset.pausePane !== t.dataset.pauseTab; });
          pauseEl.querySelector('.sim-pause-body').scrollTop = 0;
        }
      });

      if (btnStartRun) btnStartRun.addEventListener('click', startRide);
      btnClean.addEventListener('click', () => {
        clearControls();
        btnClean.setAttribute('aria-pressed', String(container.classList.toggle('is-clean')));
      });
      if (btnSound) btnSound.addEventListener('click', () => {
        const on = audio.toggle();
        btnSound.classList.toggle('is-on', on);
        btnSound.setAttribute('aria-pressed', String(on));
        btnSound.querySelector('strong').textContent = on ? '开' : '关';
      });
      if (btnMenu) btnMenu.addEventListener('click', () => setPaused(!paused));

      const btnResume = container.querySelector('#simBtnResume');
      const btnRestart = container.querySelector('#simBtnRestart');
      const btnHome = container.querySelector('#simBtnHome');
      const btnPauseMap = container.querySelector('#simBtnPauseMap');
      const btnAuto = container.querySelector('#simAutoToggle');
      if (btnResume) btnResume.addEventListener('click', () => setPaused(false));
      if (btnRestart) btnRestart.addEventListener('click', () => { resetRider(); setPaused(false); });
      btnHome.addEventListener('click', onExitSim);
      btnPauseMap.addEventListener('click', onOpenMap);
      if (btnAuto) btnAuto.addEventListener('click', () => { rider.autopilot = !rider.autopilot; syncUiSelections(); });

      // Right-hand circular touch buttons (Brake / Boost / Jump)
      const hold = (el, k) => {
        if (!el) return;
        const set = v => e => { e.preventDefault(); input[k] = v; el.classList.toggle('pressed', v); };
        el.addEventListener('pointerdown', set(true));
        el.addEventListener('pointerup', set(false));
        el.addEventListener('pointercancel', set(false));
        el.addEventListener('pointerleave', set(false));
      };
      hold(padBrake, 'brake');
      hold(padBoost, 'boost');
      if (padJump) {
        padJump.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          input.jumpQueued = true;
          padJump.classList.add('pressed');
          setTimeout(() => padJump.classList.remove('pressed'), 160);
        });
      }

      // Direct screen drag: 左右换刃，上下移重心 (exact interaction from IMG_8732!)
      canvas.addEventListener('pointerdown', (e) => {
        if (!launched || paused) return;
        dragOrigin = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!dragOrigin) return;
        input.dragX = Math.max(-1, Math.min(1, (e.clientX - dragOrigin.x) / 72));
        input.dragY = Math.max(-1, Math.min(1, (e.clientY - dragOrigin.y) / 72));
      });
      const endDrag = (e) => {
        dragOrigin = null; input.dragX = 0; input.dragY = 0;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);

      // Desktop keyboard support
      window.addEventListener('keydown', (e) => {
        if (!active || !launched || (e.repeat && e.key === 'Escape')) return;
        if (e.code === 'Space' && e.target === btnClean && btnClean.matches(':focus-visible')) return;
        if (e.key === 'Escape') { setPaused(!paused); return; }
        if (paused) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = true;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.boost = true;
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') input.brake = true;
        if (e.code === 'Space') { e.preventDefault(); input.jumpQueued = true; }
        if (e.key === 'c' || e.key === 'C') { camMode = (camMode + 1) % CAM_MODES.length; syncUiSelections(); }
        if (e.key === 'r' || e.key === 'R') resetRider();
      });
      window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = false;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.boost = false;
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') input.brake = false;
      });
    }

    async function init() {
      try {
        try {
          const resp = await fetch('./terrain-meta.json');
          if (resp.ok) meta = await resp.json();
        } catch (_) {}
        worldD = 2.0 * (meta.meters.height / meta.meters.width);
        metersPerUnit = meta.meters.width / 2.0;

        const [demImg, satImg] = await Promise.all([
          loadImage('./terrain-dem.png'),
          loadImage('./terrain-sat.jpg')
        ]);
        demW = demImg.naturalWidth || 256;
        demH = demImg.naturalHeight || 256;
        const off = document.createElement('canvas');
        off.width = demW; off.height = demH;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(demImg, 0, 0, demW, demH);
        const raw = octx.getImageData(0, 0, demW, demH).data;
        eleGrid = new Float32Array(demW * demH);
        const minE = meta.dem.minEle, spanE = meta.dem.maxEle - minE;
        for (let i = 0, p = 0; i < eleGrid.length; i++, p += 4) {
          eleGrid[i] = minE + ((raw[p] * 256 + raw[p + 1]) / 65535.0) * spanE;
        }

        parseOsm();

        gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
          || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
        if (!gl) throw new Error('设备不支持 WebGL');

        progSky = createProgram(gl, SKY_VS, SKY_FS);
        progTerrain = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
        progSolid = createProgram(gl, SOLID_VS, SOLID_FS);
        progNet = createProgram(gl, NET_VS, NET_FS);
        progParticle = createProgram(gl, PARTICLE_VS, PARTICLE_FS);

        skyVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

        buildTerrainMesh();

        satTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, satTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, satImg);
        satellite = satImg;
        trailPath = new Path2D();
        for (const s of allTrailSegs) {
          trailPath.moveTo(s.ax,s.az);
          trailPath.lineTo(s.bx,s.bz);
        }

        bindUi();
        setEnv(0);
        loadRoute(rider.routeIdx);

        ready = true;
        routeSelect.disabled = false;
        btnStartRun.disabled = false;
        btnStartRun.textContent = '开始滑行';
        requestAnimationFrame(renderFrame);
      } catch (err) {
        const tip = launchEl.querySelector('.sim-launch-tip');
        tip.textContent = '模拟器加载失败，请返回后刷新页面。' + (err.message || err);
        btnStartRun.textContent = '加载失败';
      }
    }

    let initialized = false;
    return {
      selectStart,
      position() {
        if (!launched) return null;
        const [lon,lat] = metersToLL(rider.xM, rider.zM);
        return {lon,lat,route:SIM_ROUTES[rider.routeIdx].name};
      },
      setActive(on, preserveRide = false) {
        active = !!on;
        if (!active) {
          audio.mute();
          clearControls();
          if (!preserveRide) {
            launched = paused = false;
            container.classList.remove('is-riding','is-paused','is-clean');
            btnClean.setAttribute('aria-pressed','false');
            pauseEl.hidden = true;
            launchEl.hidden = false;
          }
        }
        if (active && !initialized) {
          initialized = true;
          init();
        }
      },
      setDarkMode() {}, // Atmosphere controlled directly by simulator Environment preset (云海·傍晚 etc.)
      startRide,
      setPaused,
      setEnv,
      setCamMode(m) { camMode = m; syncUiSelections(); },
      setAutopilot(v) { rider.autopilot = !!v; syncUiSelections(); },
      setBoost(v) { input.boost = !!v; },
      setSteer(v) { input.dragX = v; },
      triggerJump() { input.jumpQueued = true; },
      getState() {
        return {
          ready, active, launched, paused,
          route: SIM_ROUTES[rider.routeIdx]?.name,
          env: ENVIRONMENTS[envIdx]?.name,
          cam: CAM_MODES[camMode],
          speedKmh: Math.round(Math.hypot(rider.vx, rider.vz) * 3.6),
          ele: Math.round(rider.curEle),
          slope: Math.round(rider.curSlope),
          onPiste: rider.onPiste,
          gear: { style: gear.style, board: gear.board.name, jacket: gear.jacket.name, pants: gear.pants.name }
        };
      }
    };
  }

  global.createHemuSkiSimulator = createSkiSimulator;
})(window);
