/* =====================================================================
   Macro 3D Historical Sand Table: Northern & Central China (1004 - 1141)
   ===================================================================== */
window.ChinaScene = (function () {
  const { geoToWorld, CITIES } = window.JK_DATA;
  const { MeshBuilder, projectToScreen } = window.GLEngine;

  // Helpers for smooth topographic heightmap
  function gauss(x, z, cx, cz, sx, sz, amp) {
    const dx = (x - cx) / sx;
    const dz = (z - cz) / sz;
    return amp * Math.exp(-(dx * dx + dz * dz));
  }

  function ridge(lon, lat, lon1, lat1, lon2, lat2, width, amp) {
    const vx = lon2 - lon1, vy = lat2 - lat1;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((lon - lon1) * vx + (lat - lat1) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = lon1 + t * vx, py = lat1 + t * vy;
    const d = Math.hypot((lon - px) / width, (lat - py) / (width * 0.85));
    return amp * Math.exp(-d * d);
  }

  // Approximate coastline (returns < 0 if sea: Bohai, Yellow Sea, East China Sea)
  function coastMask(lon, lat) {
    // Bohai Bay indentation around 118-122E, 37.2-40.8N
    if (lon > 117.7 && lon < 121.3 && lat > 37.2 && lat < 40.5) {
      // Leave Liaodong peninsula landmass around (121.2-123.5, 39.2-41.5)
      const inLiao = lon > 121.0 && lat > 39.0;
      if (!inLiao) {
        const edge = Math.min(lon - 117.7, lat - 37.2, 40.5 - lat);
        if (edge > 0.28) return -0.35;
      }
    }
    // Shandong east peninsula is land; east of coast slopes to sea
    let coastLon = 122.4;
    if (lat > 38.5) coastLon = 124.5;
    else if (lat > 35.8) coastLon = 122.5; // Shandong tip
    else if (lat > 32.0) coastLon = 119.8 + (lat - 32.0) * 0.55;
    else coastLon = 121.7 - (32.0 - lat) * 0.3;

    // Korean bay gap east of 124.2, below 40N
    if (lon > 123.8 && lat < 39.6 && lat > 36.2) return -0.4;
    if (lon > coastLon) {
      return -Math.min(0.45, (lon - coastLon) * 0.38);
    }
    // South of Hangzhou Bay indentation
    if (lon > 120.7 && lat < 30.7) {
      return -Math.min(0.35, (lon - 120.7) * 0.3);
    }
    return 1;
  }

  function terrainHeight(lon, lat) {
    const sea = coastMask(lon, lat);
    if (sea < 0) return -0.18;

    let h = 0.20;
    // Slight procedural relief noise (deterministic trig sum)
    const n =
      Math.sin(lon * 1.9 + lat * 1.3) * 0.04 +
      Math.cos(lon * 3.7 - lat * 2.9) * 0.025 +
      Math.sin(lon * 6.5 + lat * 5.2) * 0.012;
    h += n;

    // 太行山 Taihang Mountains
    h += ridge(lon, lat, 113.1, 35.2, 115.2, 40.1, 1.05, 0.88);
    // 燕山 Yanshan Mountains (north of Yanjing)
    h += ridge(lon, lat, 115.3, 40.6, 120.4, 41.0, 0.95, 0.82);
    // 吕梁山 & 山西/黄土高原 Loess Plateau
    h += ridge(lon, lat, 110.8, 35.5, 112.1, 39.8, 1.5, 0.72);
    h += gauss(lon, lat, 108.0, 36.8, 4.2, 2.8, 0.56);
    // 秦岭 Qinling
    h += ridge(lon, lat, 103.5, 34.0, 111.5, 33.7, 1.05, 0.92);
    // 长白山 Changbai
    h += ridge(lon, lat, 126.5, 41.2, 129.8, 43.8, 1.35, 0.95);
    // 大兴安岭南段 / 内蒙古高原
    h += ridge(lon, lat, 116.0, 42.5, 121.0, 46.2, 2.1, 0.62);
    // 山东丘陵 Shandong Hills
    h += gauss(lon, lat, 118.2, 36.3, 1.9, 1.05, 0.48);
    // 大别山 Dabie
    h += gauss(lon, lat, 115.6, 31.3, 1.8, 0.8, 0.46);
    // 浙闽丘陵 Southeast hills
    h += gauss(lon, lat, 118.2, 29.2, 3.0, 1.4, 0.48);

    // Flatten North China Plain (Hebei, Henan, Shandong west)
    const plain = gauss(lon, lat, 115.8, 36.0, 2.6, 2.8, 1.0);
    h = h * (1 - plain * 0.48) + 0.14 * (plain * 0.48);

    // Smooth coastal fade
    if (lon > 119.5 && lat < 38.0) h = Math.max(0.08, h * 0.85);
    return Math.max(0.06, h);
  }

  function worldHeight(x, z) {
    const lon = (x / 13.5) * 13.75 + 116.75;
    const lat = (-z / 9.8) * 9.25 + 37.75;
    return terrainHeight(lon, lat);
  }

  // Determine faction tint at (lon, lat) for a given historical progress t [0..1]
  function factionColor(lon, lat, t, baseCol) {
    // Palette in linear-ish muted mineral pigments so map stays gorgeous
    const SONG = [0.24, 0.50, 0.68];
    const LIAO = [0.54, 0.40, 0.68];
    const JIN = [0.76, 0.25, 0.20];
    const XIA = [0.75, 0.58, 0.24];
    const YANYUN = [0.28, 0.64, 0.50];

    // Western Xia roughly west of 109.5E, north of 35.5N
    const isXia = lon < 109.5 - (lat - 37.5) * 0.35 && lat > 35.6 && lat < 42.5;
    if (isXia) {
      return mixCol(baseCol, XIA, 0.42);
    }

    // Yanyun Sixteen Prefectures polygon approximation
    const isYanyun = lon > 112.2 && lon < 118.2 && lat > 38.7 && lat < 40.9;
    // Jin core homeland (northeast)
    const isJinCore = lon > 122.4 && lat > 41.2;

    if (t < 0.16) {
      // 1004-1115: Song, Liao, Xia, Yanyun under Liao
      if (isYanyun) return mixCol(baseCol, YANYUN, 0.52);
      if (lat > 39.2 || (lon > 120.5 && lat > 38.6)) return mixCol(baseCol, LIAO, 0.42);
      if (lat > 38.3 && lon > 114.0 && lon < 117.5) return mixCol(baseCol, LIAO, 0.30);
      return mixCol(baseCol, SONG, 0.40);
    } else if (t < 0.34) {
      // 1115-1123: Jin rises and crushes Liao
      if (isJinCore || lat > 43.2) return mixCol(baseCol, JIN, 0.54);
      if (isYanyun) return mixCol(baseCol, YANYUN, 0.52);
      if (lat > 39.2) return mixCol(baseCol, LIAO, 0.28);
      return mixCol(baseCol, SONG, 0.40);
    } else if (t < 0.50) {
      // 1125-1126.1: Jin replaces Liao and drives into Hebei/Shanxi
      if (lat > 38.4 || (lon > 115.5 && lat > 36.6) || (lon > 111.5 && lon < 113.6 && lat > 37.5)) {
        return mixCol(baseCol, JIN, 0.50);
      }
      return mixCol(baseCol, SONG, 0.40);
    } else if (t < 0.70) {
      // 1126.8-1127.4: Fall of Northern Song down to Yellow River / Bianjing
      const frontLat = 34.4 + (1 - (t - 0.50) / 0.20) * 1.4;
      if (lat > frontLat || (lon > 116.5 && lat > 34.2)) return mixCol(baseCol, JIN, 0.54);
      return mixCol(baseCol, SONG, 0.38);
    } else if (t < 0.85) {
      // 1127.5-1135: Jin + Pseudo-Qi south to Huai, Song regroups south
      if (lat > 33.4 + (lon < 110 ? 1.0 : 0)) return mixCol(baseCol, JIN, 0.50);
      return mixCol(baseCol, SONG, 0.44);
    } else {
      // 1138-1141: Huai River - Dazhai Pass stable frontier
      const huaiLat = lon < 111.5 ? 34.25 : 33.15 + (lon - 115.5) * 0.06;
      if (lat > huaiLat) return mixCol(baseCol, JIN, 0.48);
      return mixCol(baseCol, SONG, 0.46);
    }
  }

  function mixCol(a, b, k) {
    return [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
      1.0
    ];
  }

  function baseElevationColor(h) {
    if (h < 0) return [0.065, 0.16, 0.24]; // Bohai / sea
    if (h < 0.26) return [0.16, 0.22, 0.18]; // fertile lowlands
    if (h < 0.56) return [0.24, 0.24, 0.19]; // rolling hills
    if (h < 0.90) return [0.34, 0.28, 0.21]; // mountain slopes
    return [0.48, 0.43, 0.36]; // high peaks
  }

  // Smooth spline helper for rivers & campaign routes
  function samplePath(coords, steps = 28, arcLift = 0.0) {
    const pts = [];
    const n = coords.length;
    if (n < 2) return pts;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * (n - 1);
      const idx = Math.min(n - 2, Math.floor(u));
      const f = u - idx;
      // Catmull-Rom-ish smooth blend
      const p0 = coords[Math.max(0, idx - 1)];
      const p1 = coords[idx];
      const p2 = coords[idx + 1];
      const p3 = coords[Math.min(n - 1, idx + 2)];
      const f2 = f * f, f3 = f2 * f;
      const lon =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * f +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * f +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3);
      const [x, z] = geoToWorld(lon, lat);
      const ground = Math.max(0.06, terrainHeight(lon, lat));
      const arc = Math.sin((i / steps) * Math.PI) * arcLift;
      pts.push([x, ground + arc, z]);
    }
    return pts;
  }

  // River paths
  const YELLOW_PRE_1128 = [
    [103.5, 36.2], [106.2, 38.4], [108.9, 40.3], [110.9, 39.2],
    [110.3, 35.1], [112.4, 34.85], [114.5, 35.58], [115.6, 36.9],
    [116.8, 38.3], [117.9, 38.9]
  ];
  const YELLOW_POST_1128 = [
    [103.5, 36.2], [106.2, 38.4], [108.9, 40.3], [110.9, 39.2],
    [110.3, 35.1], [112.4, 34.85], [114.5, 35.58], [116.1, 34.4],
    [118.4, 33.4], [120.2, 34.1]
  ];
  const YANGTZE = [
    [103.5, 28.8], [106.5, 29.5], [109.5, 30.8], [112.1, 30.3],
    [114.3, 30.6], [116.0, 29.7], [118.8, 32.05], [121.4, 31.4]
  ];
  const HUAI = [
    [113.5, 32.4], [115.4, 32.4], [117.3, 32.9], [118.6, 33.1], [120.1, 33.6]
  ];

  // Campaign routes keyed by timeline windows
  const ROUTES = [
    // Maritime Alliance diplomacy (1115-1123)
    {
      from: 0.16, to: 0.36, arc: 0.45, width: 0.11,
      c0: [0.35, 0.85, 0.72, 0.92], c1: [0.95, 0.80, 0.35, 0.95],
      coords: [[114.35, 34.80], [117.2, 36.4], [120.76, 37.81], [121.9, 39.3], [124.8, 42.5], [126.96, 45.55]],
      label: "海上之盟航线"
    },
    // Song failed attack on Yanjing (1122)
    {
      from: 0.22, to: 0.36, arc: 0.22, width: 0.11,
      c0: [0.35, 0.65, 0.92, 0.92], c1: [0.55, 0.80, 1.0, 0.92],
      coords: [[114.35, 34.80], [114.6, 37.5], [115.5, 39.2], [116.4, 39.9]],
      label: "童贯攻燕"
    },
    // Jin Eastern Army (宗望) 1125-1127
    {
      from: 0.34, to: 0.72, arc: 0.32, width: 0.16,
      c0: [0.95, 0.34, 0.22, 0.96], c1: [1.0, 0.65, 0.24, 0.98],
      coords: [[126.96, 45.55], [123.5, 42.3], [118.88, 39.88], [116.4, 39.9], [114.57, 38.14], [114.35, 34.80]],
      label: "金东路军(宗望)"
    },
    // Jin Western Army (宗翰) 1125-1127
    {
      from: 0.34, to: 0.72, arc: 0.30, width: 0.15,
      c0: [0.90, 0.24, 0.28, 0.95], c1: [0.98, 0.50, 0.22, 0.98],
      coords: [[119.38, 43.95], [115.5, 41.2], [113.30, 40.08], [112.55, 37.87], [113.4, 35.6], [114.35, 34.80]],
      label: "金西路军(宗翰)"
    },
    // Northern Deportation Route (北狩) 1127
    {
      from: 0.56, to: 0.92, arc: 0.42, width: 0.13,
      c0: [0.85, 0.68, 1.0, 0.92], c1: [0.68, 0.88, 1.0, 0.96],
      coords: [[114.35, 34.80], [114.8, 36.8], [116.4, 39.9], [119.5, 41.8], [125.18, 44.43], [126.96, 45.55], [129.55, 46.30]],
      label: "二帝北狩路线"
    },
    // Zhao Gou Southern Retreat (南渡) 1127-1130
    {
      from: 0.70, to: 1.01, arc: 0.26, width: 0.13,
      c0: [0.36, 0.78, 0.96, 0.94], c1: [0.35, 0.92, 0.72, 0.96],
      coords: [[115.66, 34.41], [118.2, 33.4], [119.4, 32.4], [118.80, 32.06], [120.16, 30.25]],
      label: "赵构南渡"
    },
    // Yue Fei / Han Shizhong Counter-offensive (1134-1140)
    {
      from: 0.82, to: 1.01, arc: 0.28, width: 0.12,
      c0: [0.95, 0.78, 0.30, 0.95], c1: [0.40, 0.90, 0.65, 0.95],
      coords: [[112.12, 32.01], [113.5, 33.4], [114.0, 34.1], [114.35, 34.80]],
      label: "岳家军北伐"
    },
    // 1141 Treaty of Shaoxing Border Line
    {
      from: 0.85, to: 1.01, arc: 0.06, width: 0.14,
      c0: [0.98, 0.82, 0.38, 0.95], c1: [0.98, 0.82, 0.38, 0.95],
      coords: [[107.01, 34.25], [109.8, 33.5], [112.5, 32.9], [115.5, 32.6], [118.54, 33.01], [120.5, 33.7]],
      label: "淮水—大散关界",
      isBorderLine: true
    }
  ];

  // Camera presets for macro scene
  const CAMERA_PRESETS = {
    overview: { yaw: 0.06, pitch: 0.72, dist: 27.5, tx: 0.0, tz: 0.3 },
    yanyun: { yaw: 0.26, pitch: 0.56, dist: 16.5, tx: 0.2, tz: -2.4 },
    bianjing: { yaw: 0.22, pitch: 0.52, dist: 12.8, tx: -2.2, tz: 3.1 },
    north: { yaw: 0.52, pitch: 0.50, dist: 20.5, tx: 4.8, tz: -4.2 },
    huai: { yaw: -0.06, pitch: 0.58, dist: 16.0, tx: 0.6, tz: 4.6 }
  };

  function create(renderer) {
    const gl = renderer.gl;
    const terrainBuilder = new MeshBuilder(true);
    const propsBuilder = new MeshBuilder(true);
    const riverBuilder = new MeshBuilder(false);
    const routeBuilder = new MeshBuilder(false);

    const terrainBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);
    const propsBuf = renderer.createBuffer(new Float32Array(0), gl.STATIC_DRAW);
    const riverBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);
    const routeBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);
    const particleBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);

    let terrainVerts = 0;
    let propsVerts = 0;
    let riverVerts = 0;
    let routeVerts = 0;
    let lastBucket = -1;
    let lastShift = -1;
    let lastBorders = null;

    // Build static miniature citadels & plinth frame
    function buildStaticProps() {
      propsBuilder.clear();
      // Museum sand-table plinth walls (dark bronze-slate base with gold trim)
      const pw = 27.6, pd = 20.2;
      const bronze = [0.13, 0.14, 0.16, 1.0];
      const goldTrim = [0.76, 0.59, 0.28, 1.0];
      propsBuilder.addBox(0, -0.58, 0, pw, 0.96, pd, bronze, bronze);
      propsBuilder.addBox(0, -0.06, pd * 0.5 + 0.08, pw + 0.2, 0.12, 0.18, goldTrim, goldTrim);
      propsBuilder.addBox(0, -0.06, -pd * 0.5 - 0.08, pw + 0.2, 0.12, 0.18, goldTrim, goldTrim);
      propsBuilder.addBox(pw * 0.5 + 0.08, -0.06, 0, 0.18, 0.12, pd + 0.2, goldTrim, goldTrim);
      propsBuilder.addBox(-pw * 0.5 - 0.08, -0.06, 0, 0.18, 0.12, pd + 0.2, goldTrim, goldTrim);

      // Build miniature architectural markers for each city
      CITIES.forEach((city) => {
        const [x, z] = geoToWorld(city.lon, city.lat);
        const y = Math.max(0.08, terrainHeight(city.lon, city.lat));
        const isCap = city.type === "capital";
        const isBattle = city.type === "battle";
        const baseColor =
          city.faction === "song" ? [0.35, 0.62, 0.78, 1] :
          city.faction === "jin" ? [0.85, 0.32, 0.24, 1] :
          city.faction === "liao" ? [0.64, 0.50, 0.80, 1] : [0.86, 0.68, 0.30, 1];
        const roofColor = isCap ? [0.92, 0.74, 0.34, 1] : isBattle ? [0.88, 0.32, 0.22, 1] : [0.82, 0.78, 0.70, 1];

        if (isCap) {
          // Layered imperial palace silhouette
          propsBuilder.addBox(x, y + 0.12, z, 0.62, 0.24, 0.62, baseColor, baseColor);
          propsBuilder.addBox(x, y + 0.32, z, 0.42, 0.18, 0.42, [0.90, 0.86, 0.76, 1], [0.92, 0.88, 0.78, 1]);
          propsBuilder.addPyramidRoof(x, y + 0.41, z, 0.58, 0.34, 0.58, roofColor);
        } else if (isBattle) {
          propsBuilder.addCylinder(x, y, z, 0.24, 0.18, 0.28, 6, baseColor);
          propsBuilder.addCylinder(x, y + 0.28, z, 0.28, 0.01, 0.26, 6, roofColor);
        } else {
          propsBuilder.addBox(x, y + 0.09, z, 0.30, 0.18, 0.30, baseColor, baseColor);
          propsBuilder.addPyramidRoof(x, y + 0.18, z, 0.36, 0.18, 0.36, roofColor);
        }
      });

      const arr = propsBuilder.toFloat32();
      renderer.updateBuffer(propsBuf, arr);
      propsVerts = propsBuilder.vertexCount;
    }

    // Build terrain mesh with dynamic faction coloring
    const GX = 86, GZ = 62;
    const heights = new Float32Array((GX + 1) * (GZ + 1));
    const normals = new Float32Array((GX + 1) * (GZ + 1) * 3);
    const lons = new Float32Array((GX + 1) * (GZ + 1));
    const lats = new Float32Array((GX + 1) * (GZ + 1));
    const wx = new Float32Array((GX + 1) * (GZ + 1));
    const wz = new Float32Array((GX + 1) * (GZ + 1));

    for (let j = 0; j <= GZ; j++) {
      const fz = j / GZ;
      const lat = 47.0 - fz * 18.5;
      for (let i = 0; i <= GX; i++) {
        const fx = i / GX;
        const lon = 103.0 + fx * 27.5;
        const idx = j * (GX + 1) + i;
        lons[idx] = lon;
        lats[idx] = lat;
        const [x, z] = geoToWorld(lon, lat);
        wx[idx] = x;
        wz[idx] = z;
        heights[idx] = terrainHeight(lon, lat);
      }
    }

    // Compute smooth normals
    for (let j = 0; j <= GZ; j++) {
      for (let i = 0; i <= GX; i++) {
        const idx = j * (GX + 1) + i;
        const hL = heights[j * (GX + 1) + Math.max(0, i - 1)];
        const hR = heights[j * (GX + 1) + Math.min(GX, i + 1)];
        const hU = heights[Math.max(0, j - 1) * (GX + 1) + i];
        const hD = heights[Math.min(GZ, j + 1) * (GX + 1) + i];
        const nx = (hL - hR) * 3.1;
        const ny = 1.0;
        const nz = (hU - hD) * 3.1;
        const len = Math.hypot(nx, ny, nz) || 1;
        normals[idx * 3] = nx / len;
        normals[idx * 3 + 1] = ny / len;
        normals[idx * 3 + 2] = nz / len;
      }
    }

    function rebuildTerrain(t, showBorders) {
      terrainBuilder.clear();
      const stride = GX + 1;
      for (let j = 0; j < GZ; j++) {
        for (let i = 0; i < GX; i++) {
          const i00 = j * stride + i;
          const i10 = i00 + 1;
          const i01 = i00 + stride;
          const i11 = i01 + 1;

          const getCol = (idx) => {
            const h = heights[idx];
            const base = baseElevationColor(h);
            if (h < 0 || !showBorders) return [base[0], base[1], base[2], 1.0];
            return factionColor(lons[idx], lats[idx], t, base);
          };

          const v = (idx) => [wx[idx], heights[idx] < 0 ? 0.0 : heights[idx], wz[idx]];
          const n = (idx) => [normals[idx * 3], normals[idx * 3 + 1], normals[idx * 3 + 2]];

          // Two triangles per grid cell
          const c00 = getCol(i00), c10 = getCol(i10), c01 = getCol(i01), c11 = getCol(i11);
          const p00 = v(i00), p10 = v(i10), p01 = v(i01), p11 = v(i11);
          const n00 = n(i00), n10 = n(i10), n01 = n(i01), n11 = n(i11);

          terrainBuilder.pushVertex(p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], c00[0], c00[1], c00[2], 1);
          terrainBuilder.pushVertex(p01[0], p01[1], p01[2], n01[0], n01[1], n01[2], c01[0], c01[1], c01[2], 1);
          terrainBuilder.pushVertex(p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], c10[0], c10[1], c10[2], 1);

          terrainBuilder.pushVertex(p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], c10[0], c10[1], c10[2], 1);
          terrainBuilder.pushVertex(p01[0], p01[1], p01[2], n01[0], n01[1], n01[2], c01[0], c01[1], c01[2], 1);
          terrainBuilder.pushVertex(p11[0], p11[1], p11[2], n11[0], n11[1], n11[2], c11[0], c11[1], c11[2], 1);
        }
      }
      renderer.updateBuffer(terrainBuf, terrainBuilder.toFloat32());
      terrainVerts = terrainBuilder.vertexCount;
    }

    function rebuildRivers(yellowShift) {
      riverBuilder.clear();
      // Interpolate Yellow River between pre-1128 northern course & post-1128 Huai capture course
      const blendCoords = YELLOW_PRE_1128.map((p, i) => {
        const q = YELLOW_POST_1128[i];
        return [p[0] + (q[0] - p[0]) * yellowShift, p[1] + (q[1] - p[1]) * yellowShift];
      });
      const yPts = samplePath(blendCoords, 40, 0.01);
      const yColor = yellowShift > 0.45 ? [0.82, 0.65, 0.28, 0.90] : [0.76, 0.62, 0.32, 0.85];
      riverBuilder.addPolylineRibbon(yPts, 0.13, yColor, yColor, 0.06);

      // Ghost trace of old Yellow River course after 1128
      if (yellowShift > 0.45) {
        const oldPts = samplePath(YELLOW_PRE_1128.slice(6), 16, 0.0);
        riverBuilder.addPolylineRibbon(oldPts, 0.06, [0.42, 0.42, 0.44, 0.42], [0.42, 0.42, 0.44, 0.28], 0.05);
      }

      // Yangtze River
      const ytPts = samplePath(YANGTZE, 36, 0.0);
      riverBuilder.addPolylineRibbon(ytPts, 0.15, [0.22, 0.56, 0.78, 0.90], [0.26, 0.64, 0.86, 0.92], 0.06);

      // Huai River
      const hPts = samplePath(HUAI, 22, 0.0);
      riverBuilder.addPolylineRibbon(hPts, 0.095, [0.28, 0.62, 0.80, 0.84], [0.34, 0.68, 0.84, 0.86], 0.06);

      renderer.updateBuffer(riverBuf, riverBuilder.toFloat32());
      riverVerts = riverBuilder.vertexCount;
    }

    function rebuildDynamicRoutes(t, timeSec, showRoutes) {
      routeBuilder.clear();
      if (showRoutes) {
        ROUTES.forEach((rt) => {
          if (t < rt.from || t > rt.to) return;
          const span = Math.max(0.06, rt.to - rt.from);
          const localP = rt.isBorderLine ? 1.0 : Math.min(1.0, (t - rt.from) / (span * 0.55));
          const fullPts = samplePath(rt.coords, 36, rt.arc);
          const endIdx = Math.max(2, Math.floor(localP * (fullPts.length - 1)));
          const slice = fullPts.slice(0, endIdx + 1);
          routeBuilder.addPolylineRibbon(slice, rt.width, rt.c0, rt.c1, 0.09);

          if (!rt.isBorderLine && slice.length >= 2) {
            const head = slice[slice.length - 1];
            const prev = slice[slice.length - 2];
            routeBuilder.addArrowHead(head[0], head[1] + 0.09, head[2], head[0] - prev[0], head[2] - prev[2], 0.28, rt.c1);

            // Animated marching pulse dot/chevron riding the ribbon
            const pulseU = (timeSec * 0.35) % 1.0;
            const pi = Math.min(slice.length - 2, Math.floor(pulseU * (slice.length - 1)));
            const pp = slice[pi];
            const pq = slice[pi + 1];
            routeBuilder.addArrowHead(pp[0], pp[1] + 0.14, pp[2], pq[0] - pp[0], pq[2] - pp[2], 0.22, [1.0, 0.96, 0.80, 0.95]);
          }
        });
      }

      // Pulsing battle rings on Bianjing & Taiyuan during siege chapters
      const [bx, bz] = geoToWorld(114.35, 34.80);
      const by = worldHeight(bx, bz) + 0.09;
      if (t >= 0.36 && t <= 0.72) {
        const pulse = (timeSec * 1.4) % 1.0;
        const r = 0.45 + pulse * 1.5;
        routeBuilder.addRing(bx, by, bz, r, r + 0.12, 28, [0.95, 0.32, 0.20, (1 - pulse) * 0.82]);
      }
      if (t >= 0.38 && t <= 0.62) {
        const [tx, tz] = geoToWorld(112.55, 37.87);
        const ty = worldHeight(tx, tz) + 0.09;
        const pulse = ((timeSec * 1.2) + 0.5) % 1.0;
        const r = 0.35 + pulse * 1.1;
        routeBuilder.addRing(tx, ty, tz, r, r + 0.10, 24, [0.95, 0.45, 0.22, (1 - pulse) * 0.75]);
      }

      // 1128 Huazhou flood ripple
      if (t >= 0.70 && t <= 0.88) {
        const [hx, hz] = geoToWorld(114.52, 35.58);
        const hy = worldHeight(hx, hz) + 0.09;
        const pulse = (timeSec * 0.95) % 1.0;
        const r = 0.35 + pulse * 1.7;
        routeBuilder.addRing(hx, hy, hz, r, r + 0.11, 24, [0.85, 0.68, 0.28, (1 - pulse) * 0.75]);
      }

      renderer.updateBuffer(routeBuf, routeBuilder.toFloat32());
      routeVerts = routeBuilder.vertexCount;
    }

    // Particle pool (snow / ash / embers)
    const P_COUNT = 220;
    const pData = [];
    for (let i = 0; i < P_COUNT; i++) {
      pData.push({
        x: (Math.random() - 0.5) * 26,
        y: Math.random() * 6 + 0.6,
        z: (Math.random() - 0.5) * 19,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.4 - Math.random() * 0.5,
        vz: (Math.random() - 0.5) * 0.25,
        kind: i < 55 ? "ember" : "snow"
      });
    }
    const pFloat = new Float32Array(P_COUNT * 8);

    function updateParticles(dt, t, showParticles) {
      if (!showParticles) return 0;
      const isCrisis = t >= 0.34 && t <= 0.85;
      const isSnow = t >= 0.48 && t <= 0.84;
      const [bx, bz] = geoToWorld(114.35, 34.80);
      let out = 0;

      for (let i = 0; i < P_COUNT; i++) {
        const p = pData[i];
        if (p.kind === "ember") {
          if (!isCrisis) continue;
          p.y += Math.abs(p.vy) * dt * 1.4;
          p.x += Math.sin(p.y * 2.1 + i) * 0.15 * dt;
          if (p.y > 3.6 || Math.hypot(p.x - bx, p.z - bz) > 1.8) {
            p.x = bx + (Math.random() - 0.5) * 0.9;
            p.z = bz + (Math.random() - 0.5) * 0.9;
            p.y = 0.35 + Math.random() * 0.4;
          }
          const a = Math.max(0, 1 - (p.y - 0.35) / 3.2) * 0.85;
          pFloat[out * 8 + 0] = p.x;
          pFloat[out * 8 + 1] = p.y;
          pFloat[out * 8 + 2] = p.z;
          pFloat[out * 8 + 3] = 0.32;
          pFloat[out * 8 + 4] = 1.0;
          pFloat[out * 8 + 5] = 0.48 + Math.random() * 0.2;
          pFloat[out * 8 + 6] = 0.18;
          pFloat[out * 8 + 7] = a;
          out++;
        } else if (isSnow) {
          p.y += p.vy * dt * 1.2;
          p.x += (p.vx - 0.35) * dt;
          p.z += (p.vz + 0.25) * dt;
          if (p.y < 0.2) {
            p.y = 6.2;
            p.x = (Math.random() - 0.5) * 26;
            p.z = (Math.random() - 0.5) * 19;
          }
          pFloat[out * 8 + 0] = p.x;
          pFloat[out * 8 + 1] = p.y;
          pFloat[out * 8 + 2] = p.z;
          pFloat[out * 8 + 3] = 0.14;
          pFloat[out * 8 + 4] = 0.90;
          pFloat[out * 8 + 5] = 0.93;
          pFloat[out * 8 + 6] = 0.98;
          pFloat[out * 8 + 7] = 0.58;
          out++;
        }
      }
      if (out > 0) renderer.updateBuffer(particleBuf, pFloat.subarray(0, out * 8));
      return out;
    }

    buildStaticProps();
    rebuildTerrain(0.0, true);
    rebuildRivers(0.0);

    function render(vp, eye, width, height, dpr, dt, timeSec, state) {
      const t = state.progress;
      const bucket = Math.floor(t * 20);
      if (bucket !== lastBucket || state.layers.borders !== lastBorders) {
        rebuildTerrain(t, state.layers.borders);
        lastBucket = bucket;
        lastBorders = state.layers.borders;
      }

      const shiftTarget = t >= 0.70 ? Math.min(1, (t - 0.70) / 0.08) : 0.0;
      if (Math.abs(shiftTarget - lastShift) > 0.05) {
        rebuildRivers(shiftTarget);
        lastShift = shiftTarget;
      }

      rebuildDynamicRoutes(t, timeSec, state.layers.routes);
      const pCount = updateParticles(dt, t, state.layers.particles);

      // Draw passes
      renderer.drawLit(terrainBuf, terrainVerts, vp, eye, {
        contour: state.layers.grid,
        time: timeSec,
        fogStart: 28,
        fogEnd: 74
      });
      renderer.drawLit(propsBuf, propsVerts, vp, eye, {
        contour: false,
        time: timeSec,
        fogStart: 28,
        fogEnd: 74
      });

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      renderer.drawFlat(riverBuf, riverVerts, vp, { time: timeSec, pulse: false });
      renderer.drawFlat(routeBuf, routeVerts, vp, { time: timeSec, pulse: true });
      if (pCount > 0) renderer.drawPoints(particleBuf, pCount, vp, dpr);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // Return projected HTML labels for crisp Chinese typography
      if (!state.layers.labels) return [];
      const labels = [];
      CITIES.forEach((c) => {
        const [x, z] = geoToWorld(c.lon, c.lat);
        const y = Math.max(0.1, terrainHeight(c.lon, c.lat)) + (c.type === "capital" ? 0.92 : 0.62);
        const p = projectToScreen(vp, x, y, z, width, height);
        if (p) {
          labels.push({
            id: c.id,
            name: c.name,
            type: c.type,
            desc: c.desc,
            x: p.x,
            y: p.y,
            depth: p.depth
          });
        }
      });
      return labels;
    }

    return { render, CAMERA_PRESETS };
  }

  return { create, CAMERA_PRESETS };
})();
