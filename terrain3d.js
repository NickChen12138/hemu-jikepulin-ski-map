/* Hemu Jikepulin True-Offline 3D Alpine Terrain Engine (Zero-Dependency WebGL1)
 * Uses real SRTM/NASADEM 16-bit elevation + real physical slope + Esri winter-graded satellite texture
 * + 88 OSM trails + 11 lifts + 9 verified powder zones + 3 avalanche redlines + live GPS beacon.
 */
(function (global) {
  'use strict';

  const DEFAULT_META = {
    bbox: { lonMin: 87.495, lonMax: 87.610, latMin: 48.568, latMax: 48.646 },
    meters: { width: 8480.76, height: 8673.77 },
    dem: { width: 256, height: 256, minEle: 1193.0, maxEle: 2966.22, slopeMaxDeg: 60 }
  };

  // Accurate WGS-84 anchors for the 9 verified powder zones + 3 official avalanche redline groups
  const POWDER_3D_PINS = [
    { id: 'z1', num: '1', name: '净泉谷大白坡', cat: 'top',   region: 'east',   lon: 87.5504, lat: 48.6242 },
    { id: 'z2', num: '2', name: '2150将军山道', cat: 'top',   region: 'east',   lon: 87.5588, lat: 48.6004 },
    { id: 'z3', num: '3', name: '1850野卡峡林', cat: 'top',   region: 'west',   lon: 87.5502, lat: 48.5968 },
    { id: 'z4', num: '4', name: '玫瑰谷',       cat: 'niche', region: 'west',   lon: 87.5428, lat: 48.5974 },
    { id: 'z5', num: '5', name: '柳兰谷树林',   cat: 'niche', region: 'west',   lon: 87.5370, lat: 48.5972 },
    { id: 'z6', num: '6', name: '金莲花谷',     cat: 'niche', region: 'west',   lon: 87.5458, lat: 48.5912 },
    { id: 'z7', num: '7', name: '2800云霄峰',   cat: 'ctrl',  region: 'east',   lon: 87.5568, lat: 48.6264 },
    { id: 'z8', num: '8', name: '彩虹谷',       cat: 'ctrl',  region: 'valley', lon: 87.5646, lat: 48.6134 },
    { id: 'z9', num: '9', name: '凌云谷',       cat: 'ctrl',  region: 'valley', lon: 87.5742, lat: 48.6122 },
    { id: 'zA', num: 'A', name: '白杨崩沟',     cat: 'ban',   region: 'valley', lon: 87.5632, lat: 48.6186 },
    { id: 'zB', num: 'B', name: '2200事故区',   cat: 'ban',   region: 'east',   lon: 87.5538, lat: 48.6098 },
    { id: 'zC', num: 'C', name: '2450青格里崩区', cat: 'ban', region: 'west',   lon: 87.5432, lat: 48.6138 }
  ];

  const REGION_CAMERAS = {
    all:    { lon: 87.5535, lat: 48.6075, yaw: 0.14,  pitch: 0.62, dist: 1.48 },
    west:   { lon: 87.5418, lat: 48.5968, yaw: -0.18, pitch: 0.64, dist: 0.88 },
    east:   { lon: 87.5555, lat: 48.6155, yaw: 0.22,  pitch: 0.60, dist: 0.92 },
    valley: { lon: 87.5695, lat: 48.6130, yaw: 0.48,  pitch: 0.56, dist: 0.82 },
    risk:   { lon: 87.5540, lat: 48.6140, yaw: 0.10,  pitch: 0.72, dist: 1.05 }
  };

  const DIFF_STYLE = {
    easy:         { color: [0.20, 0.85, 0.60], hex: '#34d399', label: '初级绿道', width: 0.0029, dash: 0 },
    intermediate: { color: [0.22, 0.75, 0.98], hex: '#38bdf8', label: '中级蓝道', width: 0.0031, dash: 0 },
    advanced:     { color: [0.97, 0.44, 0.44], hex: '#f87171', label: '高级红黑', width: 0.0032, dash: 0 },
    expert:       { color: [0.98, 0.76, 0.16], hex: '#fbbf24', label: '专家/野雪', width: 0.0035, dash: 0.014 }
  };

  // Minimal 4x4 matrix math (column-major WebGL)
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
  function projectPoint(mvp, x, y, z, w, h) {
    const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
    const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
    const cz = mvp[2] * x + mvp[6] * y + mvp[10] * z + mvp[14];
    const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
    if (cw <= 0.02) return null;
    const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
    if (ndcZ < -1 || ndcZ > 1) return null;
    return {
      x: (ndcX * 0.5 + 0.5) * w,
      y: (0.5 - ndcY * 0.5) * h,
      depth: ndcZ,
      w: cw
    };
  }
  function haversineM(lon1, lat1, lon2, lat2) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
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

  function createShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile: ' + err);
    }
    return sh;
  }
  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, createShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, createShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Program link: ' + gl.getProgramInfoLog(p));
    }
    return p;
  }

  const TERRAIN_VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    attribute vec3 aNorm;
    attribute float aSlope;
    uniform mat4 uMvp;
    uniform float uRelief;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying float vSlope;
    varying vec2 vWorldXZ;
    void main() {
      vec3 p = vec3(aPos.x, aPos.y * uRelief, aPos.z);
      vec3 n = normalize(vec3(aNorm.x * uRelief, max(0.08, aNorm.y), aNorm.z * uRelief));
      vUv = aUv;
      vNorm = n;
      vSlope = aSlope;
      vWorldXZ = aPos.xz;
      gl_Position = uMvp * vec4(p, 1.0);
    }
  `;

  const TERRAIN_FS = `
    precision mediump float;
    uniform sampler2D uTex;
    uniform float uSlopeOn;
    uniform float uDarkMode;
    varying vec2 vUv;
    varying vec3 vNorm;
    varying float vSlope;
    varying vec2 vWorldXZ;
    void main() {
      vec3 tex = texture2D(uTex, vUv).rgb;
      vec3 sunDir = normalize(vec3(-0.48, 0.78, -0.40));
      float ndl = max(dot(normalize(vNorm), sunDir), 0.0);
      float lit = mix(0.74, 1.14, ndl);
      // Slightly deeper slate-blue in dark mode so trails glow; crisp snowlight in day mode
      vec3 mood = mix(vec3(0.95, 0.98, 1.03), vec3(0.72, 0.80, 0.92), uDarkMode);
      vec3 col = tex * lit * mood;

      // Real physical avalanche slope heatmap (B channel = slopeDeg / 60.0)
      if (uSlopeOn > 0.01) {
        float deg = vSlope * 60.0;
        vec3 heat = vec3(0.0);
        float alpha = 0.0;
        if (deg >= 45.0) {
          heat = vec3(0.76, 0.16, 0.84);
          alpha = 0.56;
        } else if (deg >= 35.0) {
          heat = vec3(0.95, 0.24, 0.24);
          alpha = 0.52;
        } else if (deg >= 30.0) {
          heat = vec3(0.98, 0.48, 0.12);
          alpha = 0.44;
        } else if (deg >= 27.0) {
          heat = vec3(0.98, 0.78, 0.16);
          alpha = 0.28;
        }
        col = mix(col, heat, alpha * uSlopeOn);
      }

      // Soft atmospheric horizon mist near outer terrain edge
      float edge = max(abs(vWorldXZ.x), abs(vWorldXZ.y) / 1.0228);
      float fog = smoothstep(0.86, 1.0, edge);
      vec3 skyCol = mix(vec3(0.11, 0.16, 0.24), vec3(0.05, 0.08, 0.14), uDarkMode);
      col = mix(col, skyCol, fog * 0.88);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const RIBBON_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    attribute float aDist;
    attribute float aDash;
    attribute float aLift;
    uniform mat4 uMvp;
    uniform float uRelief;
    varying vec3 vColor;
    varying float vDist;
    varying float vDash;
    void main() {
      vec3 p = vec3(aPos.x, aPos.y * uRelief + aLift, aPos.z);
      vColor = aColor;
      vDist = aDist;
      vDash = aDash;
      gl_Position = uMvp * vec4(p, 1.0);
    }
  `;

  const RIBBON_FS = `
    precision mediump float;
    uniform float uTime;
    uniform float uAlpha;
    varying vec3 vColor;
    varying float vDist;
    varying float vDash;
    void main() {
      if (vDash > 0.001) {
        float phase = fract((vDist - uTime * 0.012) / vDash);
        if (phase > 0.58) discard;
      }
      gl_FragColor = vec4(vColor, uAlpha);
    }
  `;

  function createTerrain3D(opts) {
    const container = opts.container;
    const osmData = opts.osmData;
    const onSelectZone = opts.onSelectZone || function () {};
    const onInfoChange = opts.onInfoChange || function () {};

    const canvas = container.querySelector('#gl3dCanvas');
    const labelsEl = container.querySelector('#gl3dLabels');
    const compassNeedle = container.querySelector('#compassNeedle');
    const infoPill = container.querySelector('#osmInfoPill');
    const searchInput = container.querySelector('#t3dSearch');
    const searchResults = container.querySelector('#t3dSearchResults');
    const btnMode3d = container.querySelector('#btnMode3d');
    const btnMode2d = container.querySelector('#btnMode2d');
    const btnSlope = container.querySelector('#btnSlopeHeat');
    const btnPins = container.querySelector('#btnTogglePins');
    const btnCompass = container.querySelector('#btnCompass');

    let meta = DEFAULT_META;
    let demW = 256, demH = 256;
    let eleGrid = null;   // Float32Array (meters)
    let slopeGrid = null; // Float32Array (degrees 0..60)
    let worldAspectZ = 2.0455;
    let metersPerUnit = 4240.38;

    let gl = null;
    let ctx2dFallback = null;
    let satImage = null;
    let ready = false;
    let active = false;
    let darkMode = document.documentElement.getAttribute('data-theme') === 'dark';

    // Camera state (target + smooth spring current + velocity inertia)
    const cam = {
      tx: 0.0, tz: 0.02, yaw: 0.14, pitch: 0.62, dist: 1.48, relief: 1.35,
      curTx: 0.0, curTz: 0.02, curYaw: 0.14, curPitch: 0.62, curDist: 1.48, curRelief: 1.35,
      vYaw: 0, vPitch: 0, vTx: 0, vTz: 0,
      is2D: false,
      slopeOn: 0, curSlopeOn: 0,
      showPins: true
    };

    // Parsed OSM trails, lifts, stations, peaks, and search index
    const trailItems = [];
    const liftItems = [];
    const peakLabels = [];
    const stationPoints = [];
    let boundaryCoords = [];
    let selectedFeature = null;
    let lastGps = null;
    let simPosition = null, simPin = null;
    let trackPoints = [];

    // WebGL handles
    let progTerrain = null, progRibbon = null;
    let terrainVbo = null, terrainIbo = null, terrainIdxCount = 0;
    let satTex = null;
    let staticRibbonVbo = null, staticRibbonCount = 0;
    let highlightVbo = null, highlightCount = 0;
    let trackVbo = null, trackCount = 0;
    let lastMvp = null;

    // Floating DOM pins
    const pinElements = new Map();
    let gpsPinEl = null;

    function llToUV(lon, lat) {
      const b = meta.bbox;
      return [
        (lon - b.lonMin) / (b.lonMax - b.lonMin),
        (b.latMax - lat) / (b.latMax - b.latMin)
      ];
    }
    function llToWorldXZ(lon, lat) {
      const [u, v] = llToUV(lon, lat);
      return [(u - 0.5) * 2.0, (v - 0.5) * worldAspectZ];
    }
    function sampleEleSlope(lon, lat) {
      if (!eleGrid) return { ele: 2000, slope: 15, yBase: 0.19 };
      const [u, v] = llToUV(lon, lat);
      const fx = Math.max(0, Math.min(demW - 1.001, u * (demW - 1)));
      const fy = Math.max(0, Math.min(demH - 1.001, v * (demH - 1)));
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const i00 = y0 * demW + x0;
      const i10 = i00 + 1;
      const i01 = i00 + demW;
      const i11 = i01 + 1;
      const ele = (eleGrid[i00] * (1 - tx) + eleGrid[i10] * tx) * (1 - ty) +
                  (eleGrid[i01] * (1 - tx) + eleGrid[i11] * tx) * ty;
      const slope = (slopeGrid[i00] * (1 - tx) + slopeGrid[i10] * tx) * (1 - ty) +
                    (slopeGrid[i01] * (1 - tx) + slopeGrid[i11] * tx) * ty;
      return { ele, slope, yBase: (ele - meta.dem.minEle) / metersPerUnit };
    }

    function buildRibbonVertices(coords, color, halfWidth, dashLen, liftOffset, outArr) {
      if (!coords || coords.length < 2) return;
      const pts = [];
      for (let i = 0; i < coords.length; i++) {
        const lon = coords[i][0], lat = coords[i][1];
        const [x, z] = llToWorldXZ(lon, lat);
        const s = sampleEleSlope(lon, lat);
        pts.push({ x, y: s.yBase, z });
      }
      let cumDist = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 1e-6) continue;
        const nx = -dz / segLen * halfWidth;
        const nz = dx / segLen * halfWidth;
        const d0 = cumDist, d1 = cumDist + segLen;
        cumDist = d1;
        // 2 triangles = 6 verts, 8 floats/vert: x,y,z, r,g,b, dist, dash, lift (9 floats!)
        const pushV = (px, py, pz, dist) => {
          outArr.push(px, py, pz, color[0], color[1], color[2], dist, dashLen, liftOffset);
        };
        pushV(a.x - nx, a.y, a.z - nz, d0);
        pushV(a.x + nx, a.y, a.z + nz, d0);
        pushV(b.x + nx, b.y, b.z + nz, d1);

        pushV(a.x - nx, a.y, a.z - nz, d0);
        pushV(b.x + nx, b.y, b.z + nz, d1);
        pushV(b.x - nx, b.y, b.z - nz, d1);
      }
    }

    function parseOsmFeatures() {
      trailItems.length = 0;
      liftItems.length = 0;
      peakLabels.length = 0;
      stationPoints.length = 0;

      const seenName = new Set();
      osmData.features.forEach((f, idx) => {
        const p = f.properties || {}, g = f.geometry;
        if (!g || !g.coordinates) return;
        if (g.type === 'Polygon') {
          boundaryCoords = g.coordinates[0];
        } else if (g.type === 'LineString' && p['piste:type']) {
          const diff = p['piste:difficulty'] || 'intermediate';
          const st = DIFF_STYLE[diff] || DIFF_STYLE.intermediate;
          let lenM = 0, maxSlope = 0, slopeSum = 0;
          const pts3d = [];
          for (let i = 0; i < g.coordinates.length; i++) {
            const [lon, lat] = g.coordinates[i];
            if (i > 0) lenM += haversineM(g.coordinates[i - 1][0], g.coordinates[i - 1][1], lon, lat);
            const [x, z] = llToWorldXZ(lon, lat);
            const es = sampleEleSlope(lon, lat);
            maxSlope = Math.max(maxSlope, es.slope);
            slopeSum += es.slope;
            pts3d.push({ lon, lat, x, yBase: es.yBase, z, ele: es.ele, slope: es.slope });
          }
          const startEle = pts3d[0].ele, endEle = pts3d[pts3d.length - 1].ele;
          const mid = pts3d[Math.floor(pts3d.length / 2)];
          const ref = p['piste:ref'] || '';
          const title = p.name || (ref ? `${ref} 雪道` : `雪道 #${idx}`);
          trailItems.push({
            kind: 'trail',
            id: f.id || ('t-' + idx),
            name: title,
            ref,
            diff,
            style: st,
            coords: g.coordinates,
            pts3d,
            mid,
            lenM: Math.round(lenM),
            startEle: Math.round(Math.max(startEle, endEle)),
            endEle: Math.round(Math.min(startEle, endEle)),
            dropM: Math.round(Math.abs(startEle - endEle)),
            avgSlope: Math.round(slopeSum / Math.max(1, pts3d.length)),
            maxSlope: Math.round(maxSlope)
          });
        } else if (g.type === 'LineString' && p.aerialway) {
          let lenM = 0;
          const pts3d = [];
          for (let i = 0; i < g.coordinates.length; i++) {
            const [lon, lat] = g.coordinates[i];
            if (i > 0) lenM += haversineM(g.coordinates[i - 1][0], g.coordinates[i - 1][1], lon, lat);
            const [x, z] = llToWorldXZ(lon, lat);
            const es = sampleEleSlope(lon, lat);
            pts3d.push({ lon, lat, x, yBase: es.yBase, z, ele: es.ele });
          }
          const mid = pts3d[Math.floor(pts3d.length / 2)];
          const name = p.name || (p.aerialway === 'magic_carpet' ? '魔毯' : '索道');
          liftItems.push({
            kind: 'lift',
            id: f.id || ('l-' + idx),
            name,
            aerialway: p.aerialway,
            coords: g.coordinates,
            pts3d,
            mid,
            lenM: Math.round(lenM),
            startEle: Math.round(Math.min(pts3d[0].ele, pts3d[pts3d.length - 1].ele)),
            endEle: Math.round(Math.max(pts3d[0].ele, pts3d[pts3d.length - 1].ele)),
            dropM: Math.round(Math.abs(pts3d[0].ele - pts3d[pts3d.length - 1].ele))
          });
        } else if (g.type === 'Point' && (p.natural === 'peak' || p.tourism === 'attraction') && p.name) {
          const clean = p.name.replace('禾木吉克普林滑雪场', '').replace('禾木(吉克普林)滑雪场', '西区服务大厅');
          if (seenName.has(clean)) return;
          seenName.add(clean);
          const [lon, lat] = g.coordinates;
          const [x, z] = llToWorldXZ(lon, lat);
          const es = sampleEleSlope(lon, lat);
          peakLabels.push({
            name: p.ele ? `${clean} ${p.ele}m` : clean,
            isPeak: p.natural === 'peak',
            lon, lat, x, yBase: es.yBase, z
          });
        } else if (g.type === 'Point' && p.aerialway === 'station') {
          const [lon, lat] = g.coordinates;
          const [x, z] = llToWorldXZ(lon, lat);
          const es = sampleEleSlope(lon, lat);
          stationPoints.push({ lon, lat, x, yBase: es.yBase, z });
        }
      });
    }

    function buildStaticRibbons() {
      if (!gl) return;
      const verts = [];
      // Resort boundary (subtle red-coral dashed perimeter)
      if (boundaryCoords.length > 2) {
        buildRibbonVertices(boundaryCoords, [0.92, 0.30, 0.34], 0.0026, 0.026, 0.0035, verts);
      }
      // 88 ski runs: sleek dark casing underneath + vibrant colored core on top
      trailItems.forEach(tr => {
        buildRibbonVertices(tr.coords, [0.05, 0.08, 0.14], tr.style.width * 1.48, tr.style.dash, 0.0026, verts);
        buildRibbonVertices(tr.coords, tr.style.color, tr.style.width, tr.style.dash, 0.0046, verts);
      });
      // 11 aerialways / lifts (elevated fine golden dashed cable lines)
      liftItems.forEach(lf => {
        const isMagic = lf.aerialway === 'magic_carpet';
        buildRibbonVertices(lf.coords, [0.08, 0.06, 0.02], isMagic ? 0.0026 : 0.0040, 0.017, isMagic ? 0.0055 : 0.014, verts);
        buildRibbonVertices(lf.coords, [1.0, 0.86, 0.32], isMagic ? 0.0018 : 0.0028, 0.017, isMagic ? 0.0065 : 0.016, verts);
      });

      if (!staticRibbonVbo) staticRibbonVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, staticRibbonVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      staticRibbonCount = verts.length / 9;
    }

    function rebuildHighlightRibbon() {
      if (!gl) return;
      const verts = [];
      if (selectedFeature && selectedFeature.coords) {
        buildRibbonVertices(selectedFeature.coords, [1.0, 1.0, 1.0], 0.0095, 0, 0.010, verts);
        buildRibbonVertices(selectedFeature.coords, [0.15, 0.95, 1.0], 0.0065, 0, 0.012, verts);
      }
      if (!highlightVbo) highlightVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, highlightVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      highlightCount = verts.length / 9;
    }

    function rebuildTrackRibbon() {
      if (!gl) return;
      const verts = [];
      if (trackPoints.length >= 2) {
        const coords = trackPoints.map(p => [p.lon, p.lat]);
        buildRibbonVertices(coords, [0.08, 0.06, 0.02], 0.009, 0, 0.010, verts);
        buildRibbonVertices(coords, [0.99, 0.88, 0.16], 0.006, 0, 0.012, verts);
      }
      if (!trackVbo) trackVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, trackVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      trackCount = verts.length / 9;
    }

    function buildTerrainMesh() {
      const N = 160; // 160x160 = 25,600 vertices (< 65,535 Uint16 limit, zero WebGL extensions required!)
      const verts = new Float32Array(N * N * 9); // x,yBase,z, u,v, nx,ny,nz, slopeNorm
      const minE = meta.dem.minEle;
      const dxWorld = 2.0 / (N - 1);
      const dzWorld = worldAspectZ / (N - 1);

      const hArr = new Float32Array(N * N);
      const sArr = new Float32Array(N * N);

      for (let j = 0; j < N; j++) {
        const v = j / (N - 1);
        const lat = meta.bbox.latMax - v * (meta.bbox.latMax - meta.bbox.latMin);
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const lon = meta.bbox.lonMin + u * (meta.bbox.lonMax - meta.bbox.lonMin);
          const es = sampleEleSlope(lon, lat);
          const idx = j * N + i;
          hArr[idx] = (es.ele - minE) / metersPerUnit;
          sArr[idx] = es.slope / 60.0;
        }
      }

      let ptr = 0;
      for (let j = 0; j < N; j++) {
        const v = j / (N - 1);
        const z = (v - 0.5) * worldAspectZ;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          const x = (u - 0.5) * 2.0;
          const idx = j * N + i;
          const y = hArr[idx];
          const hL = hArr[j * N + Math.max(0, i - 1)];
          const hR = hArr[j * N + Math.min(N - 1, i + 1)];
          const hU = hArr[Math.max(0, j - 1) * N + i];
          const hD = hArr[Math.min(N - 1, j + 1) * N + i];
          const dhdx = (hR - hL) / (2 * dxWorld);
          const dhdz = (hD - hU) / (2 * dzWorld);
          let nx = -dhdx, ny = 1.0, nz = -dhdz;
          const nlen = Math.hypot(nx, ny, nz) || 1;
          nx /= nlen; ny /= nlen; nz /= nlen;
          verts[ptr++] = x; verts[ptr++] = y; verts[ptr++] = z;
          verts[ptr++] = u; verts[ptr++] = v;
          verts[ptr++] = nx; verts[ptr++] = ny; verts[ptr++] = nz;
          verts[ptr++] = sArr[idx];
        }
      }

      const indices = new Uint16Array((N - 1) * (N - 1) * 6);
      let ip = 0;
      for (let j = 0; j < N - 1; j++) {
        for (let i = 0; i < N - 1; i++) {
          const a = j * N + i;
          const b = a + 1;
          const c = a + N;
          const d = c + 1;
          indices[ip++] = a; indices[ip++] = c; indices[ip++] = b;
          indices[ip++] = b; indices[ip++] = c; indices[ip++] = d;
        }
      }

      terrainVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

      terrainIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      terrainIdxCount = indices.length;
    }

    function createFloatingPins() {
      labelsEl.innerHTML = '';
      pinElements.clear();

      // Landmarks (peaks & service halls)
      peakLabels.forEach((pk, i) => {
        const el = document.createElement('div');
        el.className = 'gl3d-landmark' + (pk.isPeak ? ' is-peak' : '');
        el.textContent = pk.name;
        labelsEl.appendChild(el);
        pinElements.set('pk-' + i, { el, kind: 'landmark', x: pk.x, yBase: pk.yBase, z: pk.z, lift: 0.025 });
      });

      // Lift name badges
      liftItems.forEach(lf => {
        if (!lf.name || lf.aerialway === 'magic_carpet') return;
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'gl3d-lift-tag';
        el.textContent = lf.name;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          selectItem(lf, true);
        });
        labelsEl.appendChild(el);
        pinElements.set('lf-' + lf.id, { el, kind: 'lift', x: lf.mid.x, yBase: lf.mid.yBase, z: lf.mid.z, lift: 0.032 });
      });

      // 9 Verified Powder Zones + 3 Avalanche Redline 3D pins
      POWDER_3D_PINS.forEach(pin => {
        const [x, z] = llToWorldXZ(pin.lon, pin.lat);
        const es = sampleEleSlope(pin.lon, pin.lat);
        const el = document.createElement('button');
        el.type = 'button';
        el.className = `gl3d-zone-pin cat-${pin.cat}`;
        el.innerHTML = `<span class="gl3d-pin-num">${pin.num}</span><span class="gl3d-pin-name">${pin.name}</span>`;
        el.title = `${pin.name} · 约 ${Math.round(es.ele)}m · 坡度 ${Math.round(es.slope)}°`;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          flyToLonLat(pin.lon, pin.lat, 0.72);
          infoPill.textContent = `${pin.num} ${pin.name}（约 ${Math.round(es.ele)}m · 实测坡度 ${Math.round(es.slope)}°）`;
          onSelectZone(pin.id);
        });
        labelsEl.appendChild(el);
        pinElements.set('zn-' + pin.id, { el, kind: 'zone', pin, x, yBase: es.yBase, z, lift: 0.038 });
      });

      // Live GPS/BeiDou pulsing beacon
      gpsPinEl = document.createElement('div');
      gpsPinEl.className = 'gl3d-gps-pin';
      gpsPinEl.innerHTML = '<span class="gl3d-gps-ring"></span><span class="gl3d-gps-dot"></span><span class="gl3d-gps-tag">我的位置</span>';
      gpsPinEl.style.display = 'none';
      labelsEl.appendChild(gpsPinEl);
      simPin = document.createElement('div');
      simPin.id = 'simMapPin';
      simPin.className = 'gl3d-gps-pin';
      simPin.innerHTML = '<span class="gl3d-gps-dot"></span><span class="gl3d-gps-tag">模拟位置</span>';
      labelsEl.appendChild(simPin);
    }

    function selectItem(item, fly) {
      selectedFeature = item;
      rebuildHighlightRibbon();
      opts.onSelectTrail?.(item.kind === 'trail' ? item : null);
      if (item.kind === 'trail') {
        const refTxt = item.ref ? `${item.ref} · ` : '';
        const msg = `${refTxt}${item.name}（${item.style.label} · ${item.lenM}m · ${item.startEle}→${item.endEle}m 落差${item.dropM}m · 均坡${item.avgSlope}°/最大${item.maxSlope}°）`;
        infoPill.textContent = msg;
        onInfoChange(msg);
      } else if (item.kind === 'lift') {
        const msg = `${item.name}（缆车 · ${item.lenM}m · ${item.startEle}→${item.endEle}m 爬升${item.dropM}m）`;
        infoPill.textContent = msg;
        onInfoChange(msg);
      }
      if (fly && item.mid) {
        flyToLonLat(item.mid.lon, item.mid.lat, 0.78);
      }
    }

    function flyToLonLat(lon, lat, dist) {
      const [x, z] = llToWorldXZ(lon, lat);
      cam.tx = Math.max(-0.85, Math.min(0.85, x));
      cam.tz = Math.max(-0.85, Math.min(0.85, z));
      if (dist != null) cam.dist = Math.max(0.32, Math.min(2.3, dist));
      cam.vYaw = cam.vPitch = cam.vTx = cam.vTz = 0;
    }

    function flyToRegion(key) {
      const cfg = REGION_CAMERAS[key] || REGION_CAMERAS.all;
      const aspect = (canvas.clientWidth || window.innerWidth || 1200) / Math.max(1, (canvas.clientHeight || window.innerHeight || 800));
      const isPortrait = aspect < 0.85;
      const latAdj = (isPortrait && key === 'all') ? 0.0035 : 0;
      const distMul = isPortrait ? 1.48 : 1.0;
      const [x, z] = llToWorldXZ(cfg.lon, cfg.lat + latAdj);
      cam.tx = x; cam.tz = z;
      cam.yaw = cfg.yaw;
      cam.pitch = cam.is2D ? 1.50 : cfg.pitch;
      cam.dist = Math.min(2.35, cfg.dist * distMul);
      cam.vYaw = cam.vPitch = cam.vTx = cam.vTz = 0;
    }

    function set2DMode(is2d) {
      cam.is2D = !!is2d;
      if (btnMode3d) btnMode3d.classList.toggle('active', !cam.is2D);
      if (btnMode2d) btnMode2d.classList.toggle('active', cam.is2D);
      if (cam.is2D) {
        cam.pitch = 1.51;
        cam.relief = 0.05;
        cam.yaw = 0;
      } else {
        cam.pitch = 0.62;
        cam.relief = 1.35;
        cam.yaw = 0.14;
      }
    }

    function toggleSlopeHeat() {
      cam.slopeOn = cam.slopeOn > 0.5 ? 0 : 1;
      if (btnSlope) {
        btnSlope.classList.toggle('primary', cam.slopeOn > 0.5);
        btnSlope.setAttribute('aria-pressed', String(cam.slopeOn > 0.5));
      }
      if (cam.slopeOn > 0.5) {
        infoPill.textContent = '坡度热力：黄27–30° · 橙30–35° · 红35–45°雪崩带 · 紫>45°陡崖';
      } else {
        infoPill.textContent = '3D 雪场 · 88段雪道 / 11条缆车 · 点选雪道看真实落差与坡度';
      }
    }

    function togglePins() {
      cam.showPins = !cam.showPins;
      if (btnPins) {
        btnPins.classList.toggle('primary', cam.showPins);
        btnPins.setAttribute('aria-pressed', String(cam.showPins));
      }
    }

    function hitTestScreen(px, py) {
      if (!lastMvp) return null;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      let best = null, bestDist = 20;
      const checkList = [...trailItems, ...liftItems];
      for (let i = 0; i < checkList.length; i++) {
        const it = checkList[i];
        const liftOff = it.kind === 'lift' ? 0.016 : 0.005;
        let prev = null;
        for (let k = 0; k < it.pts3d.length; k++) {
          const pt = it.pts3d[k];
          const sp = projectPoint(lastMvp, pt.x, pt.yBase * cam.curRelief + liftOff, pt.z, w, h);
          if (sp && prev) {
            // Distance from (px, py) to 2D segment prev->sp
            const vx = sp.x - prev.x, vy = sp.y - prev.y;
            const len2 = vx * vx + vy * vy || 1;
            const t = Math.max(0, Math.min(1, ((px - prev.x) * vx + (py - prev.y) * vy) / len2));
            const d = Math.hypot(px - (prev.x + t * vx), py - (prev.y + t * vy));
            if (d < bestDist) { bestDist = d; best = it; }
          }
          prev = sp;
        }
      }
      return best;
    }

    function setupSearch() {
      if (!searchInput || !searchResults) return;
      function renderResults(q) {
        const term = (q || '').trim().toLowerCase();
        if (!term) { searchResults.hidden = true; searchResults.innerHTML = ''; return; }
        const hits = [];
        POWDER_3D_PINS.forEach(p => {
          if (p.name.toLowerCase().includes(term) || p.num.toLowerCase() === term) {
            hits.push({ kind: 'zone', title: `${p.num} ${p.name}`, sub: '粉雪/红线区域', data: p });
          }
        });
        liftItems.forEach(l => {
          if (l.name.toLowerCase().includes(term)) {
            hits.push({ kind: 'lift', title: l.name, sub: `缆车 · ${l.lenM}m · 爬升${l.dropM}m`, data: l });
          }
        });
        const seenTrail = new Set();
        trailItems.forEach(t => {
          const hay = `${t.ref} ${t.name} ${t.style.label}`.toLowerCase();
          if (hay.includes(term) && !seenTrail.has(t.name + t.ref)) {
            seenTrail.add(t.name + t.ref);
            hits.push({
              kind: 'trail',
              title: t.ref ? `${t.ref} · ${t.name}` : t.name,
              sub: `${t.style.label} · ${t.lenM}m · 落差${t.dropM}m · 均坡${t.avgSlope}°`,
              data: t
            });
          }
        });

        if (!hits.length) {
          searchResults.innerHTML = '<div class="t3d-sr-empty">未找到匹配雪道、缆车或粉雪区</div>';
          searchResults.hidden = false;
          return;
        }
        searchResults.innerHTML = '';
        hits.slice(0, 8).forEach(hit => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 't3d-sr-item';
          btn.innerHTML = `<strong>${hit.title}</strong><span>${hit.sub}</span>`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            searchResults.hidden = true;
            searchInput.blur();
            if (hit.kind === 'zone') {
              flyToLonLat(hit.data.lon, hit.data.lat, 0.72);
              onSelectZone(hit.data.id);
            } else {
              selectItem(hit.data, true);
            }
          });
          searchResults.appendChild(btn);
        });
        searchResults.hidden = false;
      }
      searchInput.addEventListener('input', () => renderResults(searchInput.value));
      searchInput.addEventListener('focus', () => { if (searchInput.value.trim()) renderResults(searchInput.value); });
      document.addEventListener('click', (e) => {
        if (!container.querySelector('.t3d-search-wrap')?.contains(e.target)) searchResults.hidden = true;
      });
    }

    function setupInteractions() {
      const pointers = new Map();
      let isDrag = false, dragMoved = false, dragMode = 'orbit';
      let lastX = 0, lastY = 0;
      let prevPinchDist = 0, prevPinchMid = null;

      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('pointerdown', (e) => {
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        cam.vYaw = cam.vPitch = cam.vTx = cam.vTz = 0;
        if (pointers.size === 1) {
          isDrag = true; dragMoved = false;
          lastX = e.clientX; lastY = e.clientY;
          // In 3D mode: left-drag = orbit, right-drag/shift = pan; in 2D plan mode: left-drag = pan
          dragMode = (cam.is2D || e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
        } else if (pointers.size === 2) {
          const arr = Array.from(pointers.values());
          prevPinchDist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
          prevPinchMid = { x: (arr[0].x + arr[1].x) / 2, y: (arr[0].y + arr[1].y) / 2 };
          dragMoved = true;
        }
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.size === 2) {
          const arr = Array.from(pointers.values());
          const dist = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
          const mid = { x: (arr[0].x + arr[1].x) / 2, y: (arr[0].y + arr[1].y) / 2 };
          if (prevPinchDist > 8) {
            const ratio = prevPinchDist / Math.max(8, dist);
            cam.dist = Math.max(0.28, Math.min(2.4, cam.dist * ratio));
          }
          if (prevPinchMid) {
            const dx = mid.x - prevPinchMid.x, dy = mid.y - prevPinchMid.y;
            const panSpeed = cam.dist * 0.0022;
            const cosY = Math.cos(cam.curYaw), sinY = Math.sin(cam.curYaw);
            cam.tx = Math.max(-0.92, Math.min(0.92, cam.tx - (dx * cosY + dy * sinY) * panSpeed));
            cam.tz = Math.max(-0.92, Math.min(0.92, cam.tz - (dy * cosY - dx * sinY) * panSpeed));
          }
          prevPinchDist = dist; prevPinchMid = mid;
          return;
        }

        if (!isDrag) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        if (Math.hypot(dx, dy) > 2.5) dragMoved = true;
        if (!dragMoved) return;

        if (dragMode === 'orbit') {
          const dYaw = -dx * 0.0068;
          const dPitch = dy * 0.0055;
          cam.yaw += dYaw;
          cam.pitch = Math.max(0.28, Math.min(1.50, cam.pitch + dPitch));
          cam.vYaw = dYaw * 0.65;
          cam.vPitch = dPitch * 0.50;
        } else {
          const panSpeed = cam.dist * 0.0022;
          const cosY = Math.cos(cam.curYaw), sinY = Math.sin(cam.curYaw);
          const stepX = -(dx * cosY + dy * sinY) * panSpeed;
          const stepZ = -(dy * cosY - dx * sinY) * panSpeed;
          cam.tx = Math.max(-0.92, Math.min(0.92, cam.tx + stepX));
          cam.tz = Math.max(-0.92, Math.min(0.92, cam.tz + stepZ));
          cam.vTx = stepX * 0.55;
          cam.vTz = stepZ * 0.55;
        }
      });

      function endPtr(e) {
        const wasSingleTap = pointers.size === 1 && !dragMoved;
        pointers.delete(e.pointerId);
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        if (pointers.size < 2) { prevPinchDist = 0; prevPinchMid = null; }
        if (pointers.size === 0) {
          isDrag = false;
          if (wasSingleTap) {
            const rect = canvas.getBoundingClientRect();
            const hit = hitTestScreen(e.clientX - rect.left, e.clientY - rect.top);
            if (hit) selectItem(hit, false);
          }
        }
      }
      canvas.addEventListener('pointerup', endPtr);
      canvas.addEventListener('pointercancel', endPtr);

      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.12 : 0.89;
        cam.dist = Math.max(0.28, Math.min(2.4, cam.dist * factor));
      }, { passive: false });

      if (btnMode3d) btnMode3d.addEventListener('click', () => set2DMode(false));
      if (btnMode2d) btnMode2d.addEventListener('click', () => set2DMode(true));
      if (btnSlope) btnSlope.addEventListener('click', toggleSlopeHeat);
      if (btnPins) btnPins.addEventListener('click', togglePins);
      if (btnCompass) btnCompass.addEventListener('click', () => { cam.yaw = 0; cam.vYaw = 0; });

      const btnIn = container.querySelector('#btnOsmIn');
      const btnOut = container.querySelector('#btnOsmOut');
      const btnReset = container.querySelector('#btnOsmReset');
      const btnCenter = container.querySelector('#btnOsmCenter');
      if (btnIn) btnIn.addEventListener('click', () => { cam.dist = Math.max(0.28, cam.dist * 0.76); });
      if (btnOut) btnOut.addEventListener('click', () => { cam.dist = Math.min(2.4, cam.dist * 1.32); });
      if (btnReset) btnReset.addEventListener('click', () => { selectedFeature = null; opts.onSelectTrail?.(null); rebuildHighlightRibbon(); flyToRegion('all'); });
      if (btnCenter) btnCenter.addEventListener('click', () => {
        if (!lastGps) { infoPill.textContent = '请先点击「离线定位」'; return; }
        flyToLonLat(lastGps.lon, lastGps.lat, 0.55);
      });
    }

    function draw2DFallback() {
      if (!ctx2dFallback || !satImage) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w < 10 || h < 10) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      const ctx = ctx2dFallback;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(0, 0, w, h);
      const s = Math.min(w, h) * 0.96;
      const ox = (w - s) / 2, oy = (h - s) / 2;
      ctx.drawImage(satImage, ox, oy, s, s);
      trailItems.forEach(tr => {
        ctx.beginPath();
        tr.coords.forEach((c, idx) => {
          const [u, v] = llToUV(c[0], c[1]);
          if (idx === 0) ctx.moveTo(ox + u * s, oy + v * s);
          else ctx.lineTo(ox + u * s, oy + v * s);
        });
        ctx.strokeStyle = tr.style.hex; ctx.lineWidth = 2; ctx.stroke();
      });
    }

    function renderFrame(nowMs) {
      requestAnimationFrame(renderFrame);
      if (!ready || !active) return;

      // Apply physical inertia & exponential damping
      if (Math.abs(cam.vYaw) > 1e-4) { cam.yaw += cam.vYaw; cam.vYaw *= 0.89; } else cam.vYaw = 0;
      if (Math.abs(cam.vPitch) > 1e-4) { cam.pitch = Math.max(0.28, Math.min(1.50, cam.pitch + cam.vPitch)); cam.vPitch *= 0.88; } else cam.vPitch = 0;
      if (Math.abs(cam.vTx) > 1e-5) { cam.tx = Math.max(-0.92, Math.min(0.92, cam.tx + cam.vTx)); cam.vTx *= 0.88; } else cam.vTx = 0;
      if (Math.abs(cam.vTz) > 1e-5) { cam.tz = Math.max(-0.92, Math.min(0.92, cam.tz + cam.vTz)); cam.vTz *= 0.88; } else cam.vTz = 0;

      // Smooth damped spring interpolation
      const lerp = 0.16;
      cam.curTx += (cam.tx - cam.curTx) * lerp;
      cam.curTz += (cam.tz - cam.curTz) * lerp;
      cam.curYaw += (cam.yaw - cam.curYaw) * lerp;
      cam.curPitch += (cam.pitch - cam.curPitch) * lerp;
      cam.curDist += (cam.dist - cam.curDist) * lerp;
      cam.curRelief += (cam.relief - cam.curRelief) * lerp;
      cam.curSlopeOn += (cam.slopeOn - cam.curSlopeOn) * 0.18;

      if (compassNeedle) {
        const deg = (cam.curYaw * 180 / Math.PI).toFixed(1);
        compassNeedle.style.transform = `rotate(${deg}deg)`;
      }

      if (!gl) { draw2DFallback(); return; }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
      if (cssW < 10 || cssH < 10) return;
      const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw; canvas.height = bh;
      }

      gl.viewport(0, 0, bw, bh);
      if (darkMode) gl.clearColor(0.05, 0.08, 0.14, 1.0);
      else gl.clearColor(0.11, 0.16, 0.24, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const centerY = (simPosition ? sampleEleSlope(simPosition.lon,simPosition.lat).yBase : 0.16) * cam.curRelief;
      const horiz = Math.cos(cam.curPitch) * cam.curDist;
      const eye = [
        cam.curTx + Math.sin(cam.curYaw) * horiz,
        centerY + Math.sin(cam.curPitch) * cam.curDist,
        cam.curTz + Math.cos(cam.curYaw) * horiz
      ];
      const proj = mat4Perspective(42 * Math.PI / 180, cssW / cssH, 0.04, 14.0);
      const view = mat4LookAt(eye, [cam.curTx, centerY, cam.curTz], [0, 1, 0]);
      const mvp = mat4Mul(proj, view);
      lastMvp = mvp;

      // 1. Draw 3D DEM Terrain
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(progTerrain);
      gl.uniformMatrix4fv(gl.getUniformLocation(progTerrain, 'uMvp'), false, mvp);
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uRelief'), cam.curRelief);
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uSlopeOn'), cam.curSlopeOn);
      gl.uniform1f(gl.getUniformLocation(progTerrain, 'uDarkMode'), darkMode ? 1.0 : 0.0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, satTex);
      gl.uniform1i(gl.getUniformLocation(progTerrain, 'uTex'), 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terrainIbo);
      const strideT = 9 * 4;
      const aPosT = gl.getAttribLocation(progTerrain, 'aPos');
      const aUvT = gl.getAttribLocation(progTerrain, 'aUv');
      const aNormT = gl.getAttribLocation(progTerrain, 'aNorm');
      const aSlopeT = gl.getAttribLocation(progTerrain, 'aSlope');
      gl.enableVertexAttribArray(aPosT); gl.vertexAttribPointer(aPosT, 3, gl.FLOAT, false, strideT, 0);
      gl.enableVertexAttribArray(aUvT); gl.vertexAttribPointer(aUvT, 2, gl.FLOAT, false, strideT, 12);
      gl.enableVertexAttribArray(aNormT); gl.vertexAttribPointer(aNormT, 3, gl.FLOAT, false, strideT, 20);
      gl.enableVertexAttribArray(aSlopeT); gl.vertexAttribPointer(aSlopeT, 1, gl.FLOAT, false, strideT, 32);
      gl.drawElements(gl.TRIANGLES, terrainIdxCount, gl.UNSIGNED_SHORT, 0);

      // 2. Draw 3D Trails, Lifts, Highlight & GPS Track Ribbons
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(progRibbon);
      gl.uniformMatrix4fv(gl.getUniformLocation(progRibbon, 'uMvp'), false, mvp);
      gl.uniform1f(gl.getUniformLocation(progRibbon, 'uRelief'), cam.curRelief);
      gl.uniform1f(gl.getUniformLocation(progRibbon, 'uTime'), nowMs * 0.001);

      const drawRibbons = (vbo, count, alpha) => {
        if (!vbo || !count) return;
        gl.uniform1f(gl.getUniformLocation(progRibbon, 'uAlpha'), alpha);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const stride = 9 * 4;
        const aP = gl.getAttribLocation(progRibbon, 'aPos');
        const aC = gl.getAttribLocation(progRibbon, 'aColor');
        const aD = gl.getAttribLocation(progRibbon, 'aDist');
        const aDa = gl.getAttribLocation(progRibbon, 'aDash');
        const aL = gl.getAttribLocation(progRibbon, 'aLift');
        gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, stride, 12);
        gl.enableVertexAttribArray(aD); gl.vertexAttribPointer(aD, 1, gl.FLOAT, false, stride, 24);
        gl.enableVertexAttribArray(aDa); gl.vertexAttribPointer(aDa, 1, gl.FLOAT, false, stride, 28);
        gl.enableVertexAttribArray(aL); gl.vertexAttribPointer(aL, 1, gl.FLOAT, false, stride, 32);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      };

      drawRibbons(staticRibbonVbo, staticRibbonCount, 0.94);
      if (trackCount > 0) drawRibbons(trackVbo, trackCount, 0.98);
      if (highlightCount > 0) {
        gl.disable(gl.DEPTH_TEST);
        drawRibbons(highlightVbo, highlightCount, 0.98);
        gl.enable(gl.DEPTH_TEST);
      }

      // 3. Project crisp Retina 3D HTML pins
      const showLiftTags = cam.curDist < 1.35;
      pinElements.forEach(item => {
        if (item.kind === 'zone' && !cam.showPins) { item.el.style.display = 'none'; return; }
        if (item.kind === 'lift' && !showLiftTags) { item.el.style.display = 'none'; return; }
        const sp = projectPoint(mvp, item.x, item.yBase * cam.curRelief + item.lift, item.z, cssW, cssH);
        if (!sp || sp.x < -30 || sp.x > cssW + 30 || sp.y < -20 || sp.y > cssH + 20) {
          item.el.style.display = 'none';
          return;
        }
        item.el.style.display = '';
        item.el.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
        item.el.style.zIndex = String(Math.round((1 - sp.depth) * 100));
      });

      if (simPin && simPosition) {
        const {lon,lat} = simPosition;
        const [x,z] = llToWorldXZ(lon,lat);
        const y = sampleEleSlope(lon,lat).yBase * cam.curRelief;
        const sp = projectPoint(mvp,x,y+.004,z,cssW,cssH);
        simPin.style.display = sp ? 'flex' : 'none';
        if (sp) simPin.style.transform = `translate3d(${sp.x-7}px,${sp.y}px,0) translateY(-50%)`;
      }
      if (gpsPinEl && lastGps) {
        const [gx, gz] = llToWorldXZ(lastGps.lon, lastGps.lat);
        const es = sampleEleSlope(lastGps.lon, lastGps.lat);
        const sp = projectPoint(mvp, gx, es.yBase * cam.curRelief + 0.025, gz, cssW, cssH);
        if (sp) {
          gpsPinEl.style.display = 'flex';
          gpsPinEl.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        } else {
          gpsPinEl.style.display = 'none';
        }
      }
    }

    async function init() {
      try {
        try {
          const resp = await fetch('./terrain-meta.json');
          if (resp.ok) meta = await resp.json();
        } catch (_) {}

        worldAspectZ = 2.0 * (meta.meters.height / meta.meters.width);
        metersPerUnit = meta.meters.width / 2.0;

        const [demImg, satImg] = await Promise.all([
          loadImage('./terrain-dem.png'),
          loadImage('./terrain-sat.jpg')
        ]);
        satImage = satImg;

        // Decode 16-bit elevation (R*256 + G) and physical slope degrees (B)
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

        parseOsmFeatures();

        gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
          || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });

        if (gl) {
          progTerrain = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
          progRibbon = createProgram(gl, RIBBON_VS, RIBBON_FS);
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

          buildStaticRibbons();
          rebuildTrackRibbon();
        } else {
          ctx2dFallback = canvas.getContext('2d');
        }

        createFloatingPins();
        setupSearch();
        setupInteractions();
        if (simPosition) flyToLonLat(simPosition.lon,simPosition.lat,.65);
        else flyToRegion('all');
        cam.curTx = cam.tx; cam.curTz = cam.tz; cam.curYaw = cam.yaw; cam.curPitch = cam.pitch; cam.curDist = cam.dist;

        ready = true;
        if (infoPill) infoPill.textContent = '3D 雪场 · 88段雪道 / 11条缆车 · 点选雪道看真实落差与坡度';
        requestAnimationFrame(renderFrame);
      } catch (err) {
        if (infoPill) infoPill.textContent = '3D 地形加载失败：' + (err && err.message ? err.message : err);
      }
    }

    init();

    return {
      setActive(on) { active = !!on; },
      setDarkMode(isDark) { darkMode = !!isDark; },
      flyToRegion,
      flyToZone(zid) {
        const pin = POWDER_3D_PINS.find(p => p.id === zid);
        if (pin) flyToLonLat(pin.lon, pin.lat, 0.72);
      },
      setSimulatorPosition(pos) {
        simPosition = pos;
        if (pos && ready) flyToLonLat(pos.lon,pos.lat,.65);
        else if (simPin) simPin.style.display = 'none';
      },
      setPosition(pos) {
        lastGps = pos;
      },
      setTrack(pts) {
        trackPoints = pts || [];
        if (ready) rebuildTrackRibbon();
      },
      getStats() {
        return { ready, webgl: !!gl, trails: trailItems.length, lifts: liftItems.length, pins: POWDER_3D_PINS.length, minEle: meta.dem.minEle, maxEle: meta.dem.maxEle };
      }
    };
  }

  global.createHemuTerrain3D = createTerrain3D;
})(window);
