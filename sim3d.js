/* Hemu Jikepulin 3D Snowboard Physics Simulator (Zero-Dependency WebGL1)
 * Rides on real SRTM DEM elevation + real slope gradients + Esri winter snow texture
 * + 88 real OSM trails, with Newtonian gravity, carving edge grip, powder drag,
 * ballistic jump/ollie airtime, autopilot S-turn preview, and 3 camera perspectives.
 */
(function (global) {
  'use strict';

  const DEFAULT_META = {
    bbox: { lonMin: 87.495, lonMax: 87.610, latMin: 48.568, latMax: 48.646 },
    meters: { width: 8480.76, height: 8673.77 },
    dem: { width: 256, height: 256, minEle: 1193.0, maxEle: 2966.22, slopeMaxDeg: 60 }
  };

  // 7 curated real Jikepulin drop-in runs built directly from real OSM trail way IDs
  const SIM_ROUTES = [
    {
      id: 'jingquangu',
      label: '① 净泉谷大白坡 → 6索',
      tag: '首选粉雪',
      ways: ['way/1127891878'],
      snowBias: 'powder',
      desc: '云霄峰 2750m 切入大白坡，流畅粉雪汇入 6 索下站'
    },
    {
      id: 'keketuohai',
      label: '② 云霄峰 → 可可托海道',
      tag: '高海拔长滑',
      ways: ['way/1127891929', 'way/1127891928'],
      snowBias: 'groomed',
      desc: '从 2800 主峰沿可可托海道全景 S 弯下切至望云台'
    },
    {
      id: 'jiangjun',
      label: '③ 2150 将军山道 → 东区',
      tag: '林间陡坡',
      ways: ['way/1127891922'],
      snowBias: 'mixed',
      desc: '望云台出发，体验 2150 陡坡与东区山脚回程'
    },
    {
      id: 'kanas',
      label: '④ 1850 飞云台 → 喀纳斯/玫瑰谷',
      tag: '西区热身',
      ways: ['way/1060081276'],
      snowBias: 'groomed',
      desc: '西区经典畅滑中级道，紧邻玫瑰谷粉雪区'
    },
    {
      id: 'qinggeli',
      label: '⑤ 2450 观云台 → 青格里全程',
      tag: '大落差巡航',
      ways: ['way/1127891885', 'way/1127891887'],
      snowBias: 'mixed',
      desc: '2450m 一路冲回 1382m 西区大厅，注意避开上段雪崩红线'
    },
    {
      id: 'caihong',
      label: '⑥ 彩虹谷山脊线（高阶）',
      tag: '陡坡野雪',
      ways: ['way/1595946570'],
      snowBias: 'powder',
      desc: '高陡度天然野雪脊线，临近 A1/A2 官方雪崩阴影区'
    },
    {
      id: 'lingyun',
      label: '⑦ 凌云谷 · 泰加林大谷',
      tag: '旗舰野雪',
      ways: ['way/1127891903'],
      snowBias: 'powder',
      desc: '阿西麦里峰下东区旗舰大谷，长距离粉雪与树林地形'
    }
  ];

  // Official avalanche redline warning centers (WGS-84)
  const DANGER_ZONES = [
    { name: 'A1 白杨-花楸崩沟', lon: 87.5632, lat: 48.6186, rM: 260 },
    { name: 'B1/B2 2200事故区', lon: 87.5538, lat: 48.6098, rM: 280 },
    { name: 'C 2450青格里崩区', lon: 87.5432, lat: 48.6138, rM: 310 }
  ];

  const DIFF_COLOR = {
    easy:         [0.20, 0.85, 0.60],
    intermediate: [0.22, 0.75, 0.98],
    advanced:     [0.97, 0.44, 0.44],
    expert:       [0.98, 0.76, 0.16]
  };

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
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1; xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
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
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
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

  const TERRAIN_VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    attribute vec3 aNorm;
    uniform mat4 uMvp;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vPos;
    void main() {
      vUv = aUv;
      vNorm = aNorm;
      vPos = aPos;
      gl_Position = uMvp * vec4(aPos, 1.0);
    }
  `;

  const TERRAIN_FS = `
    precision mediump float;
    uniform sampler2D uTex;
    uniform vec3 uCamPos;
    uniform float uDarkMode;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying vec3 vPos;
    void main() {
      vec3 tex = texture2D(uTex, vUv).rgb;
      vec3 sun = normalize(vec3(-0.45, 0.80, -0.38));
      float ndl = max(dot(normalize(vNorm), sun), 0.0);
      float lit = mix(0.76, 1.16, ndl);
      vec3 mood = mix(vec3(0.98, 1.01, 1.06), vec3(0.74, 0.82, 0.94), uDarkMode);
      vec3 col = tex * lit * mood;
      // Fine crisp snow surface sparkle (no coarse grid up close)
      float grain = fract(sin(dot(floor(vPos.xz * 1800.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * 0.018;
      // Alpine aerial perspective fog
      float dist = length(vPos - uCamPos);
      float fog = smoothstep(0.65, 2.35, dist);
      vec3 sky = mix(vec3(0.68, 0.78, 0.89), vec3(0.08, 0.13, 0.22), uDarkMode);
      col = mix(col, sky, fog * 0.82);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const COLOR_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    uniform mat4 uMvp;
    varying vec3 vColor;
    void main() {
      vColor = aColor;
      gl_Position = uMvp * vec4(aPos, 1.0);
    }
  `;

  const COLOR_FS = `
    precision mediump float;
    uniform float uAlpha;
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, uAlpha);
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
      gl_PointSize = clamp(aSize / max(0.08, p.w), 2.0, 22.0);
    }
  `;

  const PARTICLE_FS = `
    precision mediump float;
    varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r = length(c);
      if (r > 0.5) discard;
      float soft = smoothstep(0.5, 0.08, r);
      gl_FragColor = vec4(0.95, 0.98, 1.0, soft * vAlpha);
    }
  `;

  function createSkiSimulator(opts) {
    const container = opts.container;
    const osmData = opts.osmData;

    const canvas = container.querySelector('#simCanvas');
    const radarCanvas = container.querySelector('#simRadar');
    const routeSelect = container.querySelector('#simRouteSelect');
    const btnAuto = container.querySelector('#simBtnAuto');
    const btnCam = container.querySelector('#simBtnCam');
    const btnReset = container.querySelector('#simBtnReset');
    const btnPause = container.querySelector('#simBtnPause');
    const padLeft = container.querySelector('#simPadLeft');
    const padRight = container.querySelector('#simPadRight');
    const padJump = container.querySelector('#simPadJump');
    const padBrake = container.querySelector('#simPadBrake');

    const elSpd = container.querySelector('#simValSpd');
    const elAlt = container.querySelector('#simValAlt');
    const elSlope = container.querySelector('#simValSlope');
    const elDrop = container.querySelector('#simValDrop');
    const elSurface = container.querySelector('#simSurfaceBadge');
    const elAlert = container.querySelector('#simAlertBanner');
    const elAir = container.querySelector('#simAirBadge');
    const elRouteHint = container.querySelector('#simRouteHint');

    let meta = DEFAULT_META;
    let demW = 256, demH = 256;
    let eleGrid = null;
    let slopeGrid = null;
    let worldW = 2.0, worldD = 2.0455;
    let metersPerUnit = 4240.38;
    const RELIEF = 1.25; // Slight vertical boost for dramatic 3D alpine sensation

    let gl = null;
    let progTerrain = null, progColor = null, progParticle = null;
    let terrainVbo = null, terrainIbo = null, terrainIdxCount = 0;
    let satTex = null;
    let trailVbo = null, trailCount = 0;
    let guideVbo = null, guideCount = 0;
    let trackVbo = null, trackCount = 0;
    let riderVbo = null;
    let particleVbo = null;

    let ready = false;
    let active = false;
    let paused = false;
    let darkMode = document.documentElement.getAttribute('data-theme') === 'dark';

    // Camera modes: 0 = Chase 3rd-person, 1 = FPV helmet cam, 2 = Drone follow
    const CAM_LABELS = ['追尾视角', '第一人称', '高空跟拍'];
    let camMode = 0;
    let camEye = [0, 0.5, 0.5];
    let camLook = [0, 0.4, 0.4];

    // Physics state (in REAL meters relative to bbox origin, then mapped to world units)
    const rider = {
      lon: 87.5542, lat: 48.6294,
      xM: 0, zM: 0,        // meters from bbox center (+X East, +Z South)
      vx: 0, vz: 0,        // m/s
      heading: Math.PI * 0.75, // radians: 0 = +X East, +PI/2 = +Z South
      lean: 0,             // -1 (left carve) .. +1 (right carve)
      airY: 0, vy: 0,      // meters above snow surface, vertical m/s
      airTime: 0, peakAir: 0, lastAirMsgTimer: 0,
      startEle: 2750, curEle: 2750, curSlope: 18,
      maxSpdKmh: 0, distM: 0,
      surface: 'powder',
      autopilot: true,
      routeIdx: 0,
      wpIdx: 0
    };

    const input = { left: false, right: false, tuck: false, brake: false, jumpQueued: false, dragSteer: 0 };
    const carvedPath = []; // { x, y, z }
    const particles = [];  // { x, y, z, vx, vy, vz, life, maxLife, size }
    let activeRoutePts = []; // [{ lon, lat, xM, zM }]
    const allTrailSegs = []; // for fast on-piste / off-piste surface check
    let lastTime = 0;

    function llToMeters(lon, lat) {
      const b = meta.bbox;
      const u = (lon - b.lonMin) / (b.lonMax - b.lonMin);
      const v = (b.latMax - lat) / (b.latMax - b.latMin);
      return [(u - 0.5) * meta.meters.width, (v - 0.5) * meta.meters.height];
    }
    function metersToLL(xM, zM) {
      const b = meta.bbox;
      const u = xM / meta.meters.width + 0.5;
      const v = zM / meta.meters.height + 0.5;
      return [
        b.lonMin + u * (b.lonMax - b.lonMin),
        b.latMax - v * (b.latMax - b.latMin)
      ];
    }
    function metersToWorld(xM, eleM, zM, liftM) {
      return [
        xM / metersPerUnit,
        ((eleM - meta.dem.minEle) * RELIEF + (liftM || 0)) / metersPerUnit,
        zM / metersPerUnit
      ];
    }

    function sampleDemMeters(xM, zM) {
      if (!eleGrid) return { ele: 2000, gx: 0, gz: 0, slope: 15 };
      const u = Math.max(0.002, Math.min(0.998, xM / meta.meters.width + 0.5));
      const v = Math.max(0.002, Math.min(0.998, zM / meta.meters.height + 0.5));
      const fx = u * (demW - 1), fy = v * (demH - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const i00 = y0 * demW + x0;
      const ele = (eleGrid[i00] * (1 - tx) + eleGrid[i00 + 1] * tx) * (1 - ty) +
                  (eleGrid[i00 + demW] * (1 - tx) + eleGrid[i00 + demW + 1] * tx) * ty;
      const slope = (slopeGrid[i00] * (1 - tx) + slopeGrid[i00 + 1] * tx) * (1 - ty) +
                    (slopeGrid[i00 + demW] * (1 - tx) + slopeGrid[i00 + demW + 1] * tx) * ty;
      // Central-difference gradient in meters/meter (dh/dxM, dh/dzM)
      const eps = 18;
      const eR = sampleEleOnly(xM + eps, zM), eL = sampleEleOnly(xM - eps, zM);
      const eD = sampleEleOnly(xM, zM + eps), eU = sampleEleOnly(xM, zM - eps);
      return { ele, gx: (eR - eL) / (2 * eps), gz: (eD - eU) / (2 * eps), slope };
    }
    function sampleEleOnly(xM, zM) {
      const u = Math.max(0.001, Math.min(0.999, xM / meta.meters.width + 0.5));
      const v = Math.max(0.001, Math.min(0.999, zM / meta.meters.height + 0.5));
      const fx = u * (demW - 1), fy = v * (demH - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const i00 = y0 * demW + x0;
      return (eleGrid[i00] * (1 - tx) + eleGrid[i00 + 1] * tx) * (1 - ty) +
             (eleGrid[i00 + demW] * (1 - tx) + eleGrid[i00 + demW + 1] * tx) * ty;
    }

    function pushRibbon(coords, color, halfW, liftM, out) {
      if (!coords || coords.length < 2) return;
      const pts = coords.map(c => {
        const [xM, zM] = llToMeters(c[0], c[1]);
        const e = sampleEleOnly(xM, zM);
        return metersToWorld(xM, e, zM, liftM);
      });
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const nx = -dz / l * halfW, nz = dx / l * halfW;
        const v = (x, y, z) => out.push(x, y, z, color[0], color[1], color[2]);
        v(a[0] - nx, a[1], a[2] - nz); v(a[0] + nx, a[1], a[2] + nz); v(b[0] + nx, b[1], b[2] + nz);
        v(a[0] - nx, a[1], a[2] - nz); v(b[0] + nx, b[1], b[2] + nz); v(b[0] - nx, b[1], b[2] - nz);
      }
    }

    function buildTerrainMesh() {
      const N = 160;
      const verts = new Float32Array(N * N * 8); // x,y,z, u,v, nx,ny,nz
      const dxW = worldW / (N - 1), dzW = worldD / (N - 1);
      const hArr = new Float32Array(N * N);

      for (let j = 0; j < N; j++) {
        const v = j / (N - 1);
        const zM = (v - 0.5) * meta.meters.height;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const xM = (u - 0.5) * meta.meters.width;
          hArr[j * N + i] = ((sampleEleOnly(xM, zM) - meta.dem.minEle) * RELIEF) / metersPerUnit;
        }
      }

      let p = 0;
      for (let j = 0; j < N; j++) {
        const v = j / (N - 1), z = (v - 0.5) * worldD;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1), x = (u - 0.5) * worldW;
          const y = hArr[j * N + i];
          const hL = hArr[j * N + Math.max(0, i - 1)], hR = hArr[j * N + Math.min(N - 1, i + 1)];
          const hU = hArr[Math.max(0, j - 1) * N + i], hD = hArr[Math.min(N - 1, j + 1) * N + i];
          let nx = -(hR - hL) / (2 * dxW), ny = 1.0, nz = -(hD - hU) / (2 * dzW);
          const nl = Math.hypot(nx, ny, nz) || 1;
          verts[p++] = x; verts[p++] = y; verts[p++] = z;
          verts[p++] = u; verts[p++] = v;
          verts[p++] = nx / nl; verts[p++] = ny / nl; verts[p++] = nz / nl;
        }
      }

      const idx = new Uint16Array((N - 1) * (N - 1) * 6);
      let ip = 0;
      for (let j = 0; j < N - 1; j++) {
        for (let i = 0; i < N - 1; i++) {
          const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
          idx[ip++] = a; idx[ip++] = c; idx[ip++] = b;
          idx[ip++] = b; idx[ip++] = c; idx[ip++] = d;
        }
      }

      terrainVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      terrainIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      terrainIdxCount = idx.length;
    }

    function buildOsmTrails() {
      const verts = [];
      allTrailSegs.length = 0;
      osmData.features.forEach(f => {
        const p = f.properties || {}, g = f.geometry;
        if (!g || g.type !== 'LineString') return;
        if (p['piste:type']) {
          const col = DIFF_COLOR[p['piste:difficulty']] || DIFF_COLOR.intermediate;
          pushRibbon(g.coordinates, col, 0.0020, 4.5, verts);
          for (let i = 0; i < g.coordinates.length - 1; i++) {
            const a = llToMeters(g.coordinates[i][0], g.coordinates[i][1]);
            const b = llToMeters(g.coordinates[i + 1][0], g.coordinates[i + 1][1]);
            allTrailSegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], diff: p['piste:difficulty'] || 'intermediate' });
          }
        } else if (p.aerialway) {
          pushRibbon(g.coordinates, [1.0, 0.84, 0.25], 0.0018, 18.0, verts);
        }
      });
      trailVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, trailVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      trailCount = verts.length / 6;
    }

    function loadRoute(idx) {
      rider.routeIdx = ((idx % SIM_ROUTES.length) + SIM_ROUTES.length) % SIM_ROUTES.length;
      const rt = SIM_ROUTES[rider.routeIdx];
      if (routeSelect) routeSelect.value = rt.id;
      if (elRouteHint) elRouteHint.textContent = `${rt.tag} · ${rt.desc}`;

      // Assemble real OSM coordinates from way IDs
      const coords = [];
      rt.ways.forEach(wid => {
        const feat = osmData.features.find(f => f.id === wid);
        if (feat && feat.geometry && feat.geometry.coordinates) {
          feat.geometry.coordinates.forEach(c => {
            if (!coords.length || Math.hypot(c[0] - coords[coords.length - 1][0], c[1] - coords[coords.length - 1][1]) > 1e-5) {
              coords.push(c);
            }
          });
        }
      });
      activeRoutePts = coords.map(c => {
        const [xM, zM] = llToMeters(c[0], c[1]);
        return { lon: c[0], lat: c[1], xM, zM };
      });

      // Build glowing neon guide ribbon for the selected drop-in line
      if (gl && coords.length >= 2) {
        const gVerts = [];
        pushRibbon(coords, [0.16, 0.96, 0.98], 0.0038, 7.5, gVerts);
        if (!guideVbo) guideVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, guideVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gVerts), gl.STATIC_DRAW);
        guideCount = gVerts.length / 6;
      }

      resetRider();
    }

    function resetRider() {
      if (!activeRoutePts.length) return;
      const p0 = activeRoutePts[0];
      const p1 = activeRoutePts[Math.min(1, activeRoutePts.length - 1)];
      rider.xM = p0.xM;
      rider.zM = p0.zM;
      rider.heading = Math.atan2(p1.zM - p0.zM, p1.xM - p0.xM);
      const initSpeed = 9.5; // gentle drop-in push (~34 km/h)
      rider.vx = Math.cos(rider.heading) * initSpeed;
      rider.vz = Math.sin(rider.heading) * initSpeed;
      rider.lean = 0;
      rider.airY = 0; rider.vy = 0; rider.airTime = 0; rider.peakAir = 0;
      const dem = sampleDemMeters(rider.xM, rider.zM);
      rider.startEle = dem.ele;
      rider.curEle = dem.ele;
      rider.curSlope = dem.slope;
      rider.maxSpdKmh = 0;
      rider.distM = 0;
      rider.wpIdx = 1;
      carvedPath.length = 0;
      particles.length = 0;
      trackCount = 0;

      // Snap camera cleanly behind rider on reset
      const posW = metersToWorld(rider.xM, rider.curEle, rider.zM, 0);
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      camEye = [posW[0] - fx * 0.075, posW[1] + 0.040, posW[2] - fz * 0.075];
      camLook = [posW[0] + fx * 0.09, posW[1] - 0.010, posW[2] + fz * 0.09];
    }

    function isNearGroomedTrail(xM, zM) {
      let minD2 = Infinity;
      for (let i = 0; i < allTrailSegs.length; i++) {
        const s = allTrailSegs[i];
        const vx = s.bx - s.ax, vz = s.bz - s.az;
        const l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((xM - s.ax) * vx + (zM - s.az) * vz) / l2));
        const dx = xM - (s.ax + t * vx), dz = zM - (s.az + t * vz);
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) {
          minD2 = d2;
          if (d2 < 36 * 36 && s.diff !== 'expert') return true;
        }
      }
      return false;
    }

    function spawnSpray(count, intensity) {
      const posW = metersToWorld(rider.xM, rider.curEle + rider.airY, rider.zM, 3.0);
      const bx = -Math.cos(rider.heading), bz = -Math.sin(rider.heading);
      const sx = -Math.sin(rider.heading), sz = Math.cos(rider.heading);
      for (let i = 0; i < count; i++) {
        if (particles.length > 160) particles.shift();
        const spread = (Math.random() - 0.5) * 0.018;
        const sideKick = rider.lean * (0.008 + Math.random() * 0.014);
        particles.push({
          x: posW[0] + sx * spread * 0.4,
          y: posW[1] + 0.002,
          z: posW[2] + sz * spread * 0.4,
          vx: (bx * 0.014 + sx * (sideKick + spread)) * intensity,
          vy: (0.012 + Math.random() * 0.018) * intensity,
          vz: (bz * 0.014 + sz * (sideKick + spread)) * intensity,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.35,
          size: 2.2 + Math.random() * 3.0 * intensity
        });
      }
    }

    function stepPhysics(dt) {
      const dem = sampleDemMeters(rider.xM, rider.zM);
      const prevEle = rider.curEle;
      rider.curEle = dem.ele;
      rider.curSlope = dem.slope;

      // Determine snow surface: groomed run vs deep powder
      const rt = SIM_ROUTES[rider.routeIdx];
      const onGroomed = (rt.snowBias !== 'powder') && isNearGroomedTrail(rider.xM, rider.zM);
      rider.surface = rider.airY > 0.35 ? 'air' : (onGroomed ? 'groomed' : 'powder');

      // Manual input overrides autopilot seamlessly
      const manualAct = input.left || input.right || input.brake || input.tuck || Math.abs(input.dragSteer) > 0.08;
      if (manualAct && rider.autopilot) {
        rider.autopilot = false;
        if (btnAuto) {
          btnAuto.classList.remove('primary');
          btnAuto.textContent = '手动中';
        }
      }

      // Compute desired steer & speed control
      let steer = 0;
      let braking = input.brake;
      let tucking = input.tuck;

      if (rider.autopilot && activeRoutePts.length > 1) {
        // Advance waypoint when within 45m
        while (rider.wpIdx < activeRoutePts.length - 1) {
          const wp = activeRoutePts[rider.wpIdx];
          if (Math.hypot(wp.xM - rider.xM, wp.zM - rider.zM) < 48) rider.wpIdx++;
          else break;
        }
        const wp = activeRoutePts[rider.wpIdx];
        const distEnd = Math.hypot(wp.xM - rider.xM, wp.zM - rider.zM);
        if (rider.wpIdx === activeRoutePts.length - 1 && distEnd < 40) {
          // Loop smoothly back to summit drop-in
          resetRider();
          return;
        }
        const targetH = Math.atan2(wp.zM - rider.zM, wp.xM - rider.xM);
        // Add natural snowboard S-turn carving oscillation when cruising fast
        const sCurve = Math.sin(rider.distM * 0.022) * 0.32;
        const diffH = wrapAngle(targetH + sCurve - rider.heading);
        steer = Math.max(-1, Math.min(1, diffH * 2.2));
        const spd = Math.hypot(rider.vx, rider.vz);
        if (spd > 19.5) braking = true;
        if (spd < 11.5) tucking = true;
      } else {
        if (input.left) steer -= 1;
        if (input.right) steer += 1;
        if (Math.abs(input.dragSteer) > 0.05) steer = Math.max(-1, Math.min(1, input.dragSteer));
      }

      // Smooth board edge lean
      rider.lean += (steer - rider.lean) * Math.min(1, dt * 8.5);
      const speed = Math.hypot(rider.vx, rider.vz);

      // Steering rate depends on edge engagement & speed
      const turnRate = rider.airY > 0.2 ? 0.85 : (1.55 + Math.min(1.0, speed / 18) * 0.65);
      rider.heading = wrapAngle(rider.heading + rider.lean * turnRate * dt);

      // Real Newtonian downslope gravity along DEM gradient (-gx, -gz)
      const gSlope = 9.81;
      const gBoost = 1.65; // slightly snappy alpine feel for mobile screen scale
      const axGrav = -dem.gx * gSlope * gBoost;
      const azGrav = -dem.gz * gSlope * gBoost;

      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);

      if (rider.airY <= 0.01) {
        // Grounded carving physics
        let ax = axGrav, az = azGrav;

        // Forward tuck / gentle alpine push on flat cat-tracks
        if (tucking || speed < 5.5) {
          const push = tucking ? 4.4 : 2.8;
          ax += fx * push;
          az += fz * push;
        }

        // Snow drag + aerodynamic drag + edge carving friction
        const snowDrag = onGroomed ? 0.012 : 0.022;
        const aeroDrag = tucking ? 0.0022 : 0.0042;
        const carveDrag = Math.abs(rider.lean) * 0.38 + (braking ? 1.85 : 0);
        const totalDrag = snowDrag * speed + aeroDrag * speed * speed + carveDrag * Math.min(1, speed / 6);
        if (speed > 0.1) {
          ax -= (rider.vx / speed) * totalDrag;
          az -= (rider.vz / speed) * totalDrag;
        }

        rider.vx += ax * dt;
        rider.vz += az * dt;

        // Edge grip aligns velocity toward board heading (carve bite vs powder drift!)
        const newSpd = Math.min(31.0, Math.hypot(rider.vx, rider.vz)); // cap ~111 km/h
        const grip = onGroomed ? 0.82 : 0.64; // powder feels surfy & floaty!
        const blend = Math.min(1, dt * 7.5 * grip);
        const targetVx = fx * newSpd, targetVz = fz * newSpd;
        rider.vx += (targetVx - rider.vx) * blend;
        rider.vz += (targetVz - rider.vz) * blend;

        // Ollie / Jump trigger!
        if (input.jumpQueued) {
          input.jumpQueued = false;
          rider.vy = 4.9 + Math.min(2.2, speed * 0.09);
          rider.airY = 0.05;
          rider.airTime = 0;
          rider.peakAir = 0;
          spawnSpray(10, 1.3);
        }

        // Kick up powder spray when carving hard, braking, or riding deep powder
        if (speed > 6 && (Math.abs(rider.lean) > 0.35 || braking || !onGroomed)) {
          const cnt = braking ? 4 : (!onGroomed ? 2 : 1);
          spawnSpray(cnt, braking ? 1.35 : (onGroomed ? 0.7 : 1.05));
        }
      } else {
        // Ballistic airborne physics
        rider.vy -= 9.81 * dt;
        rider.airY += rider.vy * dt;
        rider.airTime += dt;
        rider.peakAir = Math.max(rider.peakAir, rider.airY);
        if (rider.airY <= 0) {
          rider.airY = 0;
          rider.vy = 0;
          if (rider.airTime > 0.25) {
            rider.lastAirMsgTimer = 2.0;
            spawnSpray(14, 1.5);
          }
        }
      }

      // Integrate horizontal motion (1.65x exhilarating alpine pace across the 8.5km massif)
      const pace = 1.65;
      const dxM = rider.vx * dt * pace, dzM = rider.vz * dt * pace;
      rider.xM += dxM;
      rider.zM += dzM;
      rider.distM += Math.hypot(dxM, dzM);

      // Keep inside massif bounds
      const maxX = meta.meters.width * 0.44, maxZ = meta.meters.height * 0.44;
      if (Math.abs(rider.xM) > maxX || Math.abs(rider.zM) > maxZ) {
        resetRider();
        return;
      }

      // Natural crest launch if riding very fast over a steep drop-off
      const nextDem = sampleDemMeters(rider.xM, rider.zM);
      const dropRate = (prevEle - nextDem.ele) / Math.max(0.008, dt);
      if (rider.airY <= 0.01 && speed > 18 && dropRate > 9.5 && nextDem.slope > 27) {
        rider.vy = 2.6;
        rider.airY = 0.06;
        rider.airTime = 0;
        rider.peakAir = 0;
      }

      // Record snow carve trail ribbon when grounded
      if (rider.airY <= 0.05) {
        const wPt = metersToWorld(rider.xM, nextDem.ele, rider.zM, 2.2);
        const prev = carvedPath[carvedPath.length - 1];
        if (!prev || Math.hypot(wPt[0] - prev[0], wPt[2] - prev[2]) > 0.0022) {
          carvedPath.push(wPt);
          if (carvedPath.length > 260) carvedPath.shift();
          rebuildCarveBuffer();
        }
      }

      // Step snow spray particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        pt.vy -= 0.036 * dt;
      }

      if (rider.lastAirMsgTimer > 0) rider.lastAirMsgTimer = Math.max(0, rider.lastAirMsgTimer - dt);

      // Update live telemetry HUD
      const kmh = Math.hypot(rider.vx, rider.vz) * 3.6;
      rider.maxSpdKmh = Math.max(rider.maxSpdKmh, kmh);
      if (elSpd) elSpd.textContent = Math.round(kmh);
      if (elAlt) elAlt.textContent = Math.round(nextDem.ele);
      if (elSlope) elSlope.textContent = `${Math.round(nextDem.slope)}°`;
      if (elDrop) elDrop.textContent = `${Math.max(0, Math.round(rider.startEle - nextDem.ele))}m`;
      if (elSurface) {
        if (rider.airY > 0.3) {
          elSurface.textContent = `腾空中 ${rider.airY.toFixed(1)}m`;
          elSurface.className = 'sim-surface air';
        } else if (onGroomed) {
          elSurface.textContent = '机压雪道 · 刻滑';
          elSurface.className = 'sim-surface groomed';
        } else {
          elSurface.textContent = '深粉雪区 · 浮力';
          elSurface.className = 'sim-surface powder';
        }
      }
      if (elAir) {
        if (rider.lastAirMsgTimer > 0) {
          elAir.hidden = false;
          elAir.textContent = `落地成功 · 腾空 ${rider.airTime.toFixed(2)}s / 高 ${rider.peakAir.toFixed(1)}m`;
        } else {
          elAir.hidden = true;
        }
      }

      // Avalanche slope & redline proximity warning
      if (elAlert) {
        const [lon, lat] = metersToLL(rider.xM, rider.zM);
        let hitDanger = null;
        for (let i = 0; i < DANGER_ZONES.length; i++) {
          const dz = DANGER_ZONES[i];
          if (haversineM(lon, lat, dz.lon, dz.lat) < dz.rM) { hitDanger = dz.name; break; }
        }
        if (hitDanger) {
          elAlert.hidden = false;
          elAlert.textContent = `⛔ 已进入官方雪崩红线附近：${hitDanger}（实山严禁切入）`;
        } else if (nextDem.slope >= 32) {
          elAlert.hidden = false;
          elAlert.textContent = `⚠️ 脚下陡坡 ${Math.round(nextDem.slope)}° · 处于 30°–45° 雪崩高发坡度带`;
        } else {
          elAlert.hidden = true;
        }
      }
    }

    function rebuildCarveBuffer() {
      if (!gl || carvedPath.length < 2) return;
      const verts = [];
      const halfW = 0.0018;
      for (let i = 0; i < carvedPath.length - 1; i++) {
        const a = carvedPath[i], b = carvedPath[i + 1];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const nx = -dz / l * halfW, nz = dx / l * halfW;
        const fade = 0.45 + 0.55 * (i / carvedPath.length);
        const col = [0.82 * fade, 0.96 * fade, 1.0];
        const push = (x, y, z) => verts.push(x, y, z, col[0], col[1], col[2]);
        push(a[0] - nx, a[1], a[2] - nz); push(a[0] + nx, a[1], a[2] + nz); push(b[0] + nx, b[1], b[2] + nz);
        push(a[0] - nx, a[1], a[2] - nz); push(b[0] + nx, b[1], b[2] + nz); push(b[0] - nx, b[1], b[2] - nz);
      }
      if (!trackVbo) trackVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, trackVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      trackCount = verts.length / 6;
    }

    function buildRiderGeometry() {
      // Sleek proportioned 3D snowboard + carving rider silhouette with helmet & board edges
      const posW = metersToWorld(rider.xM, rider.curEle + rider.airY, rider.zM, 2.2);
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      const rx = -fz, rz = fx;
      const lean = rider.lean;
      const bLen = 0.0046, bWid = 0.0014;
      const rH = 0.0056;

      const verts = [];
      const addTri = (p1, p2, p3, c) => {
        verts.push(p1[0], p1[1], p1[2], c[0], c[1], c[2]);
        verts.push(p2[0], p2[1], p2[2], c[0], c[1], c[2]);
        verts.push(p3[0], p3[1], p3[2], c[0], c[1], c[2]);
      };

      // Snowboard deck (glacier cyan nose + navy tail, tilts with toe/heel edge lean)
      const nose = [posW[0] + fx * bLen, posW[1] + 0.0008, posW[2] + fz * bLen];
      const tail = [posW[0] - fx * bLen, posW[1] + 0.0004, posW[2] - fz * bLen];
      const lft  = [posW[0] + rx * bWid, posW[1] + 0.0005 + lean * 0.0007, posW[2] + rz * bWid];
      const rgt  = [posW[0] - rx * bWid, posW[1] + 0.0005 - lean * 0.0007, posW[2] - rz * bWid];
      addTri(nose, lft, rgt, [0.14, 0.92, 0.98]);
      addTri(tail, rgt, lft, [0.06, 0.45, 0.84]);

      // Rider torso & helmet leaning smoothly into the carve
      const leanOff = lean * 0.0024;
      const hip  = [posW[0] + rx * leanOff * 0.45, posW[1] + rH * 0.40, posW[2] + rz * leanOff * 0.45];
      const neck = [posW[0] + rx * leanOff * 0.88, posW[1] + rH * 0.80, posW[2] + rz * leanOff * 0.88];
      const head = [posW[0] + rx * leanOff,        posW[1] + rH * 1.05, posW[2] + rz * leanOff];
      const shL  = [posW[0] + rx * (leanOff + 0.0018) + fx * 0.0007, posW[1] + rH * 0.72, posW[2] + rz * (leanOff + 0.0018) + fz * 0.0007];
      const shR  = [posW[0] + rx * (leanOff - 0.0018) - fx * 0.0007, posW[1] + rH * 0.72, posW[2] + rz * (leanOff - 0.0018) - fz * 0.0007];

      // Dark snow pants (board -> hip)
      addTri(lft, rgt, hip, [0.10, 0.14, 0.22]);
      // Alpine coral jacket (hip -> shoulders -> neck)
      addTri(hip, shL, shR, [0.98, 0.36, 0.22]);
      addTri(shL, shR, neck, [1.0, 0.46, 0.26]);
      // Matte dark helmet
      addTri(shL, neck, head, [0.12, 0.16, 0.24]);
      addTri(neck, shR, head, [0.18, 0.22, 0.30]);

      return new Float32Array(verts);
    }

    function drawMiniRadar() {
      if (!radarCanvas) return;
      const ctx = radarCanvas.getContext('2d');
      const w = radarCanvas.width, h = radarCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(12, 20, 36, 0.84)';
      ctx.fillRect(0, 0, w, h);

      // Scale: show 2200m radius centered on rider
      const scale = (w * 0.46) / 1400;
      const cx = w / 2, cy = h / 2;
      const toR = (xM, zM) => [cx + (xM - rider.xM) * scale, cy + (zM - rider.zM) * scale];

      // Nearby OSM trails
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.beginPath();
      for (let i = 0; i < allTrailSegs.length; i++) {
        const s = allTrailSegs[i];
        if (Math.abs(s.ax - rider.xM) > 1600 && Math.abs(s.bx - rider.xM) > 1600) continue;
        const a = toR(s.ax, s.az), b = toR(s.bx, s.bz);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();

      // Target guide route
      if (activeRoutePts.length >= 2) {
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#22d3ee';
        ctx.beginPath();
        activeRoutePts.forEach((p, idx) => {
          const [px, py] = toR(p.xM, p.zM);
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }

      // Avalanche danger circles
      DANGER_ZONES.forEach(dz => {
        const [dx, dzM] = llToMeters(dz.lon, dz.lat);
        const [px, py] = toR(dx, dzM);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, dz.rM * scale, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      });

      // Rider heading arrow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rider.heading);
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(7, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-2.5, 0); ctx.lineTo(-5, 4.5); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    function renderFrame(now) {
      requestAnimationFrame(renderFrame);
      if (!ready || !active) { lastTime = now; return; }
      const dt = Math.min(0.05, Math.max(0.001, (now - (lastTime || now)) / 1000));
      lastTime = now;

      if (!paused) stepPhysics(dt);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
      if (cssW < 10 || cssH < 10) return;
      const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }

      gl.viewport(0, 0, bw, bh);
      if (darkMode) gl.clearColor(0.08, 0.13, 0.22, 1.0);
      else gl.clearColor(0.66, 0.77, 0.89, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Compute smooth spring camera from rider position
      const posW = metersToWorld(rider.xM, rider.curEle + rider.airY, rider.zM, 0);
      const fx = Math.cos(rider.heading), fz = Math.sin(rider.heading);
      const rx = -fz, rz = fx;
      const speed = Math.hypot(rider.vx, rider.vz);

      let targetEye, targetLook, fovDeg = 54;
      if (camMode === 0) {
        // Chase 3rd-person (crisp close action follow)
        const backDist = 0.044 + Math.min(0.018, speed * 0.0006);
        const camH = 0.022 + rider.airY / metersPerUnit * 0.5;
        targetEye = [posW[0] - fx * backDist + rx * rider.lean * 0.009, posW[1] + camH, posW[2] - fz * backDist + rz * rider.lean * 0.009];
        targetLook = [posW[0] + fx * 0.085, posW[1] - 0.010, posW[2] + fz * 0.085];
        fovDeg = 54 + Math.min(12, speed * 0.38);
      } else if (camMode === 1) {
        // First-person helmet GoPro
        targetEye = [posW[0] + fx * 0.005, posW[1] + 0.014, posW[2] + fz * 0.005];
        targetLook = [posW[0] + fx * 0.14, posW[1] - 0.028, posW[2] + fz * 0.14];
        fovDeg = 64 + Math.min(10, speed * 0.32);
      } else {
        // High drone follow cam
        targetEye = [posW[0] - fx * 0.18 + rx * 0.06, posW[1] + 0.14, posW[2] - fz * 0.18 + rz * 0.06];
        targetLook = [posW[0] + fx * 0.06, posW[1], posW[2] + fz * 0.06];
        fovDeg = 46;
      }

      const camLerp = camMode === 1 ? 0.35 : Math.min(1, dt * 7.5);
      for (let k = 0; k < 3; k++) {
        camEye[k] += (targetEye[k] - camEye[k]) * camLerp;
        camLook[k] += (targetLook[k] - camLook[k]) * camLerp;
      }
      // Keep camera above terrain
      const camDemEle = sampleEleOnly(camEye[0] * metersPerUnit, camEye[2] * metersPerUnit);
      const minCamY = ((camDemEle - meta.dem.minEle) * RELIEF + 18) / metersPerUnit;
      if (camEye[1] < minCamY) camEye[1] = minCamY;

      const proj = mat4Perspective(fovDeg * Math.PI / 180, cssW / cssH, 0.004, 6.0);
      const roll = camMode === 1 ? rider.lean * 0.14 : rider.lean * 0.05;
      const upVec = [Math.sin(roll) * (-fz), Math.cos(roll), Math.sin(roll) * fx];
      const view = mat4LookAt(camEye, camLook, upVec);
      const mvp = mat4Mul(proj, view);

      // 1. Render Terrain
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(progTerrain);
      gl.uniformMatrix4fv(gl.getUniformLocation(progTerrain, 'uMvp'), false, mvp);
      gl.uniform3fv(gl.getUniformLocation(progTerrain, 'uCamPos'), new Float32Array(camEye));
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uDarkMode'), darkMode ? 1.0 : 0.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, satTex);
      gl.uniform1i(gl.getUniformLocation(progTerrain, 'uTex'), 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      const sT = 8 * 4;
      const aPT = gl.getAttribLocation(progTerrain, 'aPos');
      const aUT = gl.getAttribLocation(progTerrain, 'aUv');
      const aNT = gl.getAttribLocation(progTerrain, 'aNorm');
      gl.enableVertexAttribArray(aPT); gl.vertexAttribPointer(aPT, 3, gl.FLOAT, false, sT, 0);
      gl.enableVertexAttribArray(aUT); gl.vertexAttribPointer(aUT, 2, gl.FLOAT, false, sT, 12);
      gl.enableVertexAttribArray(aNT); gl.vertexAttribPointer(aNT, 3, gl.FLOAT, false, sT, 20);
      gl.drawElements(gl.TRIANGLES, terrainIdxCount, gl.UNSIGNED_SHORT, 0);

      // 2. Render OSM Trails, Selected Guide Line, Carved Snow Track & 3D Rider
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(progColor);
      gl.uniformMatrix4fv(gl.getUniformLocation(progColor, 'uMvp'), false, mvp);

      const drawColored = (vbo, count, alpha) => {
        if (!vbo || !count) return;
        gl.uniform1f(gl.getUniformLocation(progColor, 'uAlpha'), alpha);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const aP = gl.getAttribLocation(progColor, 'aPos');
        const aC = gl.getAttribLocation(progColor, 'aColor');
        gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 24, 12);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      };

      drawColored(trailVbo, trailCount, 0.76);
      drawColored(guideVbo, guideCount, 0.92);
      drawColored(trackVbo, trackCount, 0.90);

      if (camMode !== 1) {
        const rVerts = buildRiderGeometry();
        if (!riderVbo) riderVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, riderVbo);
        gl.bufferData(gl.ARRAY_BUFFER, rVerts, gl.DYNAMIC_DRAW);
        drawColored(riderVbo, rVerts.length / 6, 1.0);
      }

      // 3. Render 3D Powder Spray Particles
      if (particles.length > 0) {
        const pData = new Float32Array(particles.length * 5);
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pData[i * 5 + 0] = pt.x;
          pData[i * 5 + 1] = pt.y;
          pData[i * 5 + 2] = pt.z;
          pData[i * 5 + 3] = pt.size;
          pData[i * 5 + 4] = Math.max(0, 1 - pt.life / pt.maxLife) * 0.85;
        }
        if (!particleVbo) particleVbo = gl.createBuffer();
        gl.useProgram(progParticle);
        gl.uniformMatrix4fv(gl.getUniformLocation(progParticle, 'uMvp'), false, mvp);
        gl.bindBuffer(gl.ARRAY_BUFFER, particleVbo);
        gl.bufferData(gl.ARRAY_BUFFER, pData, gl.DYNAMIC_DRAW);
        const aPP = gl.getAttribLocation(progParticle, 'aPos');
        const aPS = gl.getAttribLocation(progParticle, 'aSize');
        const aPA = gl.getAttribLocation(progParticle, 'aAlpha');
        gl.enableVertexAttribArray(aPP); gl.vertexAttribPointer(aPP, 3, gl.FLOAT, false, 20, 0);
        gl.enableVertexAttribArray(aPS); gl.vertexAttribPointer(aPS, 1, gl.FLOAT, false, 20, 12);
        gl.enableVertexAttribArray(aPA); gl.vertexAttribPointer(aPA, 1, gl.FLOAT, false, 20, 16);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, particles.length);
        gl.depthMask(true);
      }

      drawMiniRadar();
    }

    function bindControls() {
      if (routeSelect) {
        routeSelect.innerHTML = SIM_ROUTES.map(r => `<option value="${r.id}">${r.label}</option>`).join('');
        routeSelect.addEventListener('change', () => {
          const i = SIM_ROUTES.findIndex(r => r.id === routeSelect.value);
          if (i >= 0) loadRoute(i);
        });
      }
      if (btnAuto) {
        btnAuto.addEventListener('click', () => {
          rider.autopilot = !rider.autopilot;
          btnAuto.classList.toggle('primary', rider.autopilot);
          btnAuto.textContent = rider.autopilot ? '自动巡航' : '手动操控';
        });
      }
      if (btnCam) {
        btnCam.addEventListener('click', () => {
          camMode = (camMode + 1) % CAM_LABELS.length;
          btnCam.textContent = CAM_LABELS[camMode];
        });
      }
      if (btnReset) btnReset.addEventListener('click', resetRider);
      if (btnPause) {
        btnPause.addEventListener('click', () => {
          paused = !paused;
          btnPause.textContent = paused ? '继续' : '暂停';
        });
      }

      const holdBtn = (el, key) => {
        if (!el) return;
        const set = (v) => (e) => { e.preventDefault(); input[key] = v; el.classList.toggle('pressed', v); };
        el.addEventListener('pointerdown', set(true));
        el.addEventListener('pointerup', set(false));
        el.addEventListener('pointercancel', set(false));
        el.addEventListener('pointerleave', set(false));
      };
      holdBtn(padLeft, 'left');
      holdBtn(padRight, 'right');
      holdBtn(padBrake, 'brake');
      if (padJump) {
        padJump.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          input.jumpQueued = true;
          padJump.classList.add('pressed');
          setTimeout(() => padJump.classList.remove('pressed'), 160);
        });
      }

      // Direct thumb slide on canvas to carve smoothly!
      let dragStartX = null;
      canvas.addEventListener('pointerdown', (e) => { dragStartX = e.clientX; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => {
        if (dragStartX === null) return;
        input.dragSteer = Math.max(-1, Math.min(1, (e.clientX - dragStartX) / 80));
      });
      const endDrag = (e) => { dragStartX = null; input.dragSteer = 0; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);

      // Keyboard controls when simulator is active
      window.addEventListener('keydown', (e) => {
        if (!active) return;
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = true;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.tuck = true;
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') input.brake = true;
        if (e.code === 'Space') { e.preventDefault(); input.jumpQueued = true; }
        if (e.key === 'c' || e.key === 'C') { camMode = (camMode + 1) % CAM_LABELS.length; if (btnCam) btnCam.textContent = CAM_LABELS[camMode]; }
        if (e.key === 'r' || e.key === 'R') resetRider();
      });
      window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = false;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') input.tuck = false;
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
        slopeGrid = new Float32Array(demW * demH);
        const minE = meta.dem.minEle, spanE = meta.dem.maxEle - minE;
        const slopeMax = meta.dem.slopeMaxDeg || 60;
        for (let i = 0, p = 0; i < eleGrid.length; i++, p += 4) {
          eleGrid[i] = minE + ((raw[p] * 256 + raw[p + 1]) / 65535.0) * spanE;
          slopeGrid[i] = (raw[p + 2] / 255.0) * slopeMax;
        }

        gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
          || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
        if (!gl) throw new Error('设备不支持 WebGL');

        progTerrain = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
        progColor = createProgram(gl, COLOR_VS, COLOR_FS);
        progParticle = createProgram(gl, PARTICLE_VS, PARTICLE_FS);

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

        buildOsmTrails();
        bindControls();
        loadRoute(0);

        ready = true;
        requestAnimationFrame(renderFrame);
      } catch (err) {
        if (elRouteHint) elRouteHint.textContent = '模拟器初始化失败：' + (err && err.message ? err.message : err);
      }
    }

    let initialized = false;
    return {
      setActive(on) {
        active = !!on;
        if (active && !initialized) {
          initialized = true;
          init();
        }
      },
      setDarkMode(isDark) { darkMode = !!isDark; },
      selectRouteById(id) {
        const i = SIM_ROUTES.findIndex(r => r.id === id);
        if (i >= 0 && ready) loadRoute(i);
      },
      triggerJump() { input.jumpQueued = true; },
      setCameraMode(m) {
        camMode = ((m % CAM_LABELS.length) + CAM_LABELS.length) % CAM_LABELS.length;
        if (btnCam) btnCam.textContent = CAM_LABELS[camMode];
      },
      getState() {
        return {
          ready,
          active,
          route: SIM_ROUTES[rider.routeIdx]?.id,
          speedKmh: Math.round(Math.hypot(rider.vx, rider.vz) * 3.6),
          ele: Math.round(rider.curEle),
          slope: Math.round(rider.curSlope),
          surface: rider.surface,
          camMode: CAM_LABELS[camMode],
          autopilot: rider.autopilot
        };
      }
    };
  }

  global.createHemuSkiSimulator = createSkiSimulator;
})(window);
