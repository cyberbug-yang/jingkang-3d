/* =====================================================================
   Micro 3D Diorama: Bianjing (Kaifeng) Siege (1126 - 1127)
   - Outer City Wall (罗城), Inner City Wall (内城), Imperial Palace (大内)
   - Bian River (汴河) & Rainbow Bridge (虹桥)
   - Jin siege camps, Qingcheng Altar (青城斋宫)
   - Breach at Xuanhua Gate (宣化门), animated catapult/fire-arrow arcs & smoke
   ===================================================================== */
window.BianjingScene = (function () {
  const { MeshBuilder, projectToScreen } = window.GLEngine;

  const CAMERA_PRESETS = {
    overview: { yaw: 0.52, pitch: 0.60, dist: 21.5, tx: 0, tz: 0 },
    yanyun: { yaw: -0.45, pitch: 0.52, dist: 16.5, tx: -2.0, tz: -2.0 },
    bianjing: { yaw: 0.92, pitch: 0.44, dist: 14.2, tx: 2.8, tz: 3.0 },
    north: { yaw: 0.08, pitch: 0.48, dist: 17.5, tx: 0.0, tz: 3.8 },
    huai: { yaw: 0.0, pitch: 1.08, dist: 20.5, tx: 0.0, tz: 0.0 }
  };

  const POIS = [
    { id: "palace", name: "大内皇城 · 宣德门", x: 0, y: 2.1, z: -0.8, type: "capital",
      desc: "北宋皇权中枢，宣德门前为御街起点。靖康二年春徽钦二帝自此出城赴青城金营，遂成亡国悲剧。" },
    { id: "xuanhua", name: "宣化门 (破城突破口)", x: 4.9, y: 1.5, z: 4.9, type: "battle",
      desc: "外城东南关键城门。闰十一月廿五郭京开宣化门率“六甲神兵”出击溃败，金军趁势登城突破外城防线。" },
    { id: "suanzao", name: "酸枣门 / 封丘门", x: -0.6, y: 1.4, z: -5.4, type: "battle",
      desc: "北侧防线门户。1126年正月李纲坐镇此线，以火炮与神臂弓击退金东路军初次强攻。" },
    { id: "qingcheng", name: "青城斋宫 (金营受降地)", x: 0.4, y: 1.15, z: 8.6, type: "battle",
      desc: "汴京城南金军大营与祭天斋宫。1127年正月至三月钦宗、徽宗先后在此遭扣押、废为庶人并被迫签下屈辱条款。" },
    { id: "hongqiao", name: "汴河 · 虹桥漕运轴线", x: -2.2, y: 0.85, z: 2.5, type: "city",
      desc: "贯穿汴京的漕运命脉。平日万船云集如《清明上河图》；围城时粮道断绝，百万军民陷入饥寒危机。" },
    { id: "jin_east", name: "金东路军营 (宗望)", x: 7.4, y: 1.1, z: -2.6, type: "battle",
      desc: "完颜宗望率领的东路军大营，自河北南下直抵汴京城东与东北侧，两度围城皆为主力。" },
    { id: "jin_west", name: "金西路军营 (宗翰)", x: -7.5, y: 1.1, z: 2.4, type: "battle",
      desc: "完颜宗翰攻陷太原后南下与东路军会师，封锁城西与城南，彻底断绝外援与生路。" },
    { id: "genyue", name: "艮岳 (万岁山)", x: 1.6, y: 1.4, z: -2.4, type: "city",
      desc: "宋徽宗耗费巨资“花石纲”修造的皇家园林假山；围城严冬时官民拆取园中太湖石与木材以充防御与薪炭。" }
  ];

  function create(renderer) {
    const gl = renderer.gl;
    const staticB = new MeshBuilder(true);
    const waterB = new MeshBuilder(false);
    const fxB = new MeshBuilder(false);

    const staticBuf = renderer.createBuffer(new Float32Array(0), gl.STATIC_DRAW);
    const waterBuf = renderer.createBuffer(new Float32Array(0), gl.STATIC_DRAW);
    const fxBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);
    const pBuf = renderer.createBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);

    let staticVerts = 0, waterVerts = 0, fxVerts = 0;

    function addWallLoop(b, halfW, halfD, yBase, h, thick, color, topColor, skipSE = false) {
      // North wall
      b.addBox(0, yBase + h * 0.5, -halfD, halfW * 2 + thick, h, thick, color, topColor);
      // South wall
      b.addBox(0, yBase + h * 0.5, halfD, halfW * 2 + thick, h, thick, color, topColor);
      // West wall
      b.addBox(-halfW, yBase + h * 0.5, 0, thick, h, halfD * 2, color, topColor);
      // East wall (optionally leave gap at SE for Xuanhua breach look)
      if (!skipSE) {
        b.addBox(halfW, yBase + h * 0.5, 0, thick, h, halfD * 2, color, topColor);
      } else {
        b.addBox(halfW, yBase + h * 0.5, -1.2, thick, h, halfD * 2 - 2.4, color, topColor);
      }
      // Corner watchtowers
      const corners = [[-halfW, -halfD], [halfW, -halfD], [-halfW, halfD], [halfW, halfD]];
      corners.forEach(([cx, cz]) => {
        b.addBox(cx, yBase + h * 0.72, cz, thick * 1.9, h * 0.58, thick * 1.9, [0.46, 0.36, 0.28, 1], [0.58, 0.45, 0.34, 1]);
        b.addPyramidRoof(cx, yBase + h * 1.0, cz, thick * 2.5, h * 0.45, thick * 2.5, [0.68, 0.32, 0.22, 1]);
      });
    }

    function buildCity() {
      staticB.clear();
      // Base diorama slab
      staticB.addBox(0, -0.35, 0.5, 22, 0.7, 22, [0.16, 0.17, 0.15, 1], [0.22, 0.23, 0.19, 1]);
      // Gold museum border
      const gold = [0.76, 0.59, 0.28, 1];
      staticB.addBox(0, 0.02, 11.55, 22.3, 0.12, 0.16, gold, gold);
      staticB.addBox(0, 0.02, -10.55, 22.3, 0.12, 0.16, gold, gold);
      staticB.addBox(11.05, 0.02, 0.5, 0.16, 0.12, 22.3, gold, gold);
      staticB.addBox(-11.05, 0.02, 0.5, 0.16, 0.12, 22.3, gold, gold);

      // Outer Wall (罗城)
      const wallC = [0.46, 0.43, 0.38, 1];
      const wallTop = [0.62, 0.58, 0.50, 1];
      addWallLoop(staticB, 5.2, 5.0, 0.0, 0.78, 0.42, wallC, wallTop);

      // Xuanhua Gatehouse (SE) highlighted in vermilion-gold
      staticB.addBox(4.9, 0.55, 4.9, 0.95, 0.95, 0.95, [0.66, 0.28, 0.20, 1], [0.78, 0.36, 0.24, 1]);
      staticB.addPyramidRoof(4.9, 1.02, 4.9, 1.25, 0.48, 1.25, [0.85, 0.65, 0.28, 1]);

      // Inner City Wall (内城)
      addWallLoop(staticB, 3.05, 2.85, 0.0, 0.66, 0.30, [0.54, 0.48, 0.42, 1], [0.68, 0.62, 0.53, 1]);

      // Imperial Palace (大内)
      staticB.addBox(0, 0.42, -0.8, 2.2, 0.52, 1.9, [0.66, 0.22, 0.18, 1], [0.74, 0.28, 0.22, 1]);
      staticB.addBox(0, 0.85, -0.8, 1.5, 0.42, 1.1, [0.82, 0.76, 0.66, 1], [0.86, 0.80, 0.70, 1]);
      staticB.addPyramidRoof(0, 1.06, -0.8, 1.95, 0.75, 1.45, [0.92, 0.73, 0.30, 1]);
      // Side palace pavilions
      staticB.addBox(-1.1, 0.58, -0.2, 0.48, 0.38, 0.48, [0.76, 0.70, 0.60, 1], [0.8, 0.75, 0.66, 1]);
      staticB.addPyramidRoof(-1.1, 0.77, -0.2, 0.68, 0.32, 0.68, [0.86, 0.66, 0.26, 1]);
      staticB.addBox(1.1, 0.58, -0.2, 0.48, 0.38, 0.48, [0.76, 0.70, 0.60, 1], [0.8, 0.75, 0.66, 1]);
      staticB.addPyramidRoof(1.1, 0.77, -0.2, 0.68, 0.32, 0.68, [0.86, 0.66, 0.26, 1]);

      // Genyue garden hill (艮岳)
      staticB.addCylinder(1.6, 0.0, -2.4, 0.82, 0.28, 0.85, 7, [0.24, 0.44, 0.32, 1]);
      staticB.addCylinder(1.6, 0.72, -2.4, 0.30, 0.05, 0.32, 6, [0.32, 0.56, 0.40, 1]);

      // City block houses (deterministic grid)
      for (let gx = -4.2; gx <= 4.2; gx += 0.92) {
        for (let gz = -3.9; gz <= 3.9; gz += 0.92) {
          if (Math.abs(gx) < 2.2 && gz > -2.5 && gz < 1.2) continue; // palace courtyard
          if (Math.abs(gx) < 0.75 && gz > 0.8) continue; // Imperial avenue (御街)
          if (Math.abs(gz - 2.4) < 0.62) continue; // Bian river corridor
          const h = 0.20 + Math.abs(Math.sin(gx * 3.1 + gz * 2.3)) * 0.26;
          const roof = Math.sin(gx * 5 + gz) > 0.3 ? [0.38, 0.42, 0.46, 1] : [0.46, 0.40, 0.34, 1];
          staticB.addBox(gx, h * 0.5, gz, 0.62, h, 0.58, [0.58, 0.54, 0.46, 1], roof);
        }
      }

      // Rainbow Bridge (虹桥)
      staticB.addBox(-2.2, 0.26, 2.45, 0.65, 0.22, 1.15, [0.76, 0.56, 0.30, 1], [0.85, 0.66, 0.38, 1]);
      // Imperial Avenue paving (御街)
      staticB.addBox(0, 0.03, 2.3, 0.95, 0.05, 5.2, [0.64, 0.58, 0.46, 1], [0.70, 0.64, 0.52, 1]);

      // Jin Siege Camps (tents)
      const jinTent = [0.78, 0.26, 0.20, 1];
      const tentTop = [0.92, 0.42, 0.30, 1];
      const camps = [
        [7.4, -2.6], [7.9, -1.6], [6.9, -1.7], [7.6, -3.5], // East camp (宗望)
        [-7.5, 2.4], [-8.0, 1.4], [-6.9, 1.5], [-7.4, 3.3], // West camp (宗翰)
        [0.4, 8.6], [-0.8, 8.4], [1.6, 8.4], [0.4, 9.5],    // Qingcheng camp
        [-0.6, -7.8], [0.6, -7.9], [0.0, -7.0]              // North vanguard
      ];
      camps.forEach(([cx, cz]) => {
        staticB.addCylinder(cx, 0.0, cz, 0.38, 0.32, 0.26, 8, [0.82, 0.78, 0.72, 1]);
        staticB.addCylinder(cx, 0.26, cz, 0.42, 0.02, 0.34, 8, jinTent);
        staticB.addCylinder(cx, 0.58, cz, 0.06, 0.06, 0.28, 4, tentTop);
      });

      // Qingcheng Altar platform
      staticB.addBox(0.4, 0.14, 8.6, 2.4, 0.28, 2.0, [0.45, 0.30, 0.26, 1], [0.58, 0.36, 0.30, 1]);

      renderer.updateBuffer(staticBuf, staticB.toFloat32());
      staticVerts = staticB.vertexCount;

      // Water (moat + Bian river)
      waterB.clear();
      const wCol = [0.16, 0.44, 0.62, 0.85];
      // Outer moat segments
      waterB.addBox(0, 0.04, -5.85, 12.2, 0.03, 0.68, wCol, wCol);
      waterB.addBox(0, 0.04, 5.85, 12.2, 0.03, 0.68, wCol, wCol);
      waterB.addBox(-5.85, 0.04, 0, 0.68, 0.03, 12.2, wCol, wCol);
      waterB.addBox(5.85, 0.04, 0, 0.68, 0.03, 12.2, wCol, wCol);
      // Bian river cutting through south city
      waterB.addBox(0, 0.05, 2.45, 19.5, 0.03, 0.65, [0.18, 0.52, 0.72, 0.88], [0.18, 0.52, 0.72, 0.88]);
      renderer.updateBuffer(waterBuf, waterB.toFloat32());
      waterVerts = waterB.vertexCount;
    }

    function addArc(b, p0, p1, apex, progress, segs, halfW, color) {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) * progress;
        const x = p0[0] + (p1[0] - p0[0]) * u;
        const z = p0[2] + (p1[2] - p0[2]) * u;
        const y = p0[1] + (p1[1] - p0[1]) * u + Math.sin(u * Math.PI) * apex;
        pts.push([x, y, z]);
      }
      b.addPolylineRibbon(pts, halfW, [color[0], color[1], color[2], 0.25], color, 0);
    }

    // Smoke & fire particles
    const P_COUNT = 180;
    const parts = [];
    for (let i = 0; i < P_COUNT; i++) {
      parts.push({
        x: 4.9 + (Math.random() - 0.5) * 1.4,
        y: Math.random() * 4.5,
        z: 4.9 + (Math.random() - 0.5) * 1.4,
        vy: 0.6 + Math.random() * 1.0,
        kind: i < 95 ? "breach" : "snow"
      });
    }
    const pFloat = new Float32Array(P_COUNT * 8);

    function renderFX(t, timeSec, showRoutes, showParticles, dt) {
      fxB.clear();
      const chIdx = t < 0.25 ? 0 : t < 0.52 ? 1 : t < 0.76 ? 2 : 3;

      if (showRoutes) {
        if (chIdx <= 2) {
          // Animated catapult / fire-arrow trajectories
          const salvo = [
            { s: [-0.6, 0.5, -7.2], e: [-0.4, 0.9, -4.9], o: 0.0 },
            { s: [7.2, 0.5, -2.4], e: [5.0, 0.9, -1.8], o: 0.35 },
            { s: [-7.2, 0.5, 2.2], e: [-5.1, 0.9, 1.4], o: 0.62 },
            { s: [6.8, 0.5, 4.8], e: [4.8, 1.0, 4.9], o: 0.20 }
          ];
          salvo.forEach((sv, idx) => {
            if (chIdx === 0 && idx > 1) return;
            const prog = (timeSec * 0.62 + sv.o) % 1.0;
            addArc(fxB, sv.s, sv.e, 3.0, Math.min(1, prog + 0.05), 14, 0.09, [1.0, 0.55, 0.18, 0.92]);
            const ix = sv.s[0] + (sv.e[0] - sv.s[0]) * prog;
            const iz = sv.s[2] + (sv.e[2] - sv.s[2]) * prog;
            const iy = sv.s[1] + (sv.e[1] - sv.s[1]) * prog + Math.sin(prog * Math.PI) * 3.0;
            fxB.addRing(sv.e[0], 0.92, sv.e[2], 0.2, 0.2 + prog * 0.85, 16, [1.0, 0.38, 0.18, (1 - prog) * 0.65]);
            fxB.addArrowHead(ix, iy, iz, sv.e[0] - sv.s[0], sv.e[2] - sv.s[2], 0.18, [1.0, 0.88, 0.42, 0.95]);
          });
        }

        if (chIdx >= 2) {
          // Xuanhua Gate breach pulse
          const p = (timeSec * 1.6) % 1.0;
          fxB.addRing(4.9, 0.12, 4.9, 0.4 + p * 1.8, 0.6 + p * 1.8, 24, [0.98, 0.24, 0.16, (1 - p) * 0.85]);
        }

        if (chIdx === 3) {
          // Imperial deportation route exiting palace south -> Qingcheng -> looping north
          const path = [
            [0, 0.25, 0.1], [0, 0.25, 5.2], [0.4, 0.25, 8.6],
            [4.5, 0.25, 8.2], [7.8, 0.25, 4.0], [8.5, 0.25, -4.5], [7.0, 0.25, -9.2]
          ];
          fxB.addPolylineRibbon(path, 0.22, [0.95, 0.72, 0.32, 0.85], [0.75, 0.85, 1.0, 0.92], 0.08);
          const u = (timeSec * 0.28) % 1.0;
          const idx = Math.min(path.length - 2, Math.floor(u * (path.length - 1)));
          const f = u * (path.length - 1) - idx;
          const a = path[idx], b = path[idx + 1];
          fxB.addArrowHead(a[0] + (b[0] - a[0]) * f, 0.38, a[2] + (b[2] - a[2]) * f, b[0] - a[0], b[2] - a[2], 0.42, [1.0, 0.92, 0.65, 0.95]);
        }
      }

      renderer.updateBuffer(fxBuf, fxB.toFloat32());
      fxVerts = fxB.vertexCount;

      let out = 0;
      if (showParticles) {
        for (let i = 0; i < P_COUNT; i++) {
          const p = parts[i];
          if (p.kind === "breach") {
            p.y += p.vy * dt * (chIdx >= 2 ? 1.4 : 0.7);
            p.x += Math.sin(timeSec + i) * 0.22 * dt;
            if (p.y > 4.2) {
              const target = chIdx >= 2 ? (i % 3 === 0 ? [0, -0.8] : [4.9, 4.9]) : [4.9, 4.9];
              p.x = target[0] + (Math.random() - 0.5) * 1.1;
              p.z = target[1] + (Math.random() - 0.5) * 1.1;
              p.y = 0.5 + Math.random() * 0.5;
            }
            const a = Math.max(0, 1 - p.y / 4.2) * (chIdx >= 2 ? 0.85 : 0.35);
            const isFire = p.y < 1.9;
            pFloat[out * 8 + 0] = p.x;
            pFloat[out * 8 + 1] = p.y;
            pFloat[out * 8 + 2] = p.z;
            pFloat[out * 8 + 3] = isFire ? 0.45 : 0.68;
            pFloat[out * 8 + 4] = isFire ? 1.0 : 0.45;
            pFloat[out * 8 + 5] = isFire ? 0.42 : 0.42;
            pFloat[out * 8 + 6] = isFire ? 0.14 : 0.40;
            pFloat[out * 8 + 7] = a;
            out++;
          } else if (chIdx >= 1) {
            p.y -= dt * 1.1;
            p.x -= dt * 0.5;
            if (p.y < 0.2) {
              p.y = 6.5;
              p.x = (Math.random() - 0.5) * 21;
              p.z = (Math.random() - 0.5) * 21;
            }
            pFloat[out * 8 + 0] = p.x;
            pFloat[out * 8 + 1] = p.y;
            pFloat[out * 8 + 2] = p.z;
            pFloat[out * 8 + 3] = 0.18;
            pFloat[out * 8 + 4] = 0.90;
            pFloat[out * 8 + 5] = 0.94;
            pFloat[out * 8 + 6] = 1.0;
            pFloat[out * 8 + 7] = 0.55;
            out++;
          }
        }
        if (out > 0) renderer.updateBuffer(pBuf, pFloat.subarray(0, out * 8));
      }
      return out;
    }

    buildCity();

    function render(vp, eye, width, height, dpr, dt, timeSec, state) {
      const pCount = renderFX(state.progress, timeSec, state.layers.routes, state.layers.particles, dt);

      renderer.drawLit(staticBuf, staticVerts, vp, eye, {
        contour: false,
        time: timeSec,
        sunDir: [0.55, 0.80, 0.42],
        fogStart: 24,
        fogEnd: 58
      });

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      renderer.drawFlat(waterBuf, waterVerts, vp, { time: timeSec, pulse: false });
      renderer.drawFlat(fxBuf, fxVerts, vp, { time: timeSec, pulse: true });
      if (pCount > 0) renderer.drawPoints(pBuf, pCount, vp, dpr);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      if (!state.layers.labels) return [];
      const labels = [];
      POIS.forEach((p) => {
        const sc = projectToScreen(vp, p.x, p.y, p.z, width, height);
        if (sc) {
          labels.push({
            id: p.id, name: p.name, type: p.type, desc: p.desc,
            x: sc.x, y: sc.y, depth: sc.depth
          });
        }
      });
      return labels;
    }

    return { render, CAMERA_PRESETS };
  }

  return { create, CAMERA_PRESETS };
})();
