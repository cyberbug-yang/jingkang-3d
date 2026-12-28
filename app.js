/* =====================================================================
   Main Application Controller
   - WebGL render loop + Orbit/Pan/Zoom pointer interaction
   - Fallback Canvas 2D notice if WebGL unavailable
   - Chapter timeline playback, layer toggles, story panel updates
   - Tabs: Sandtable / Charts / Myths & Historiography / Chronology
   ===================================================================== */
(function () {
  const D = window.JK_DATA;

  const state = {
    section: "sandtable",
    scene: "china", // "china" | "bianjing"
    progress: 0.56, // Start right around the dramatic Jingkang Incident climax!
    playing: false,
    speed: 1.0,
    lastChapterId: -1,
    selectedPoi: null,
    layers: {
      borders: true,
      routes: true,
      labels: true,
      particles: true,
      grid: true,
      autocam: true
    }
  };

  // DOM refs
  const canvas = document.getElementById("gl-canvas");
  const fallbackCanvas = document.getElementById("fallback-canvas");
  const wrap = document.getElementById("canvas-wrap");
  const labelsLayer = document.getElementById("labels-layer");
  const slider = document.getElementById("timeline-slider");
  const playBtn = document.getElementById("btn-play");
  const playIcon = document.getElementById("play-icon");
  const playLabel = document.getElementById("play-label");

  // Initialize WebGL
  const renderer = window.GLEngine.createRenderer(canvas);
  const camera = new window.GLEngine.OrbitCamera();
  let chinaScene = null;
  let bianjingScene = null;

  if (renderer) {
    chinaScene = window.ChinaScene.create(renderer);
    bianjingScene = window.BianjingScene.create(renderer);
    const gl = renderer.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.044, 0.064, 0.084, 1.0);
  } else {
    canvas.classList.add("hidden");
    fallbackCanvas.classList.remove("hidden");
    drawFallback();
  }

  function drawFallback() {
    const ctx = fallbackCanvas.getContext("2d");
    const r = wrap.getBoundingClientRect();
    fallbackCanvas.width = r.width;
    fallbackCanvas.height = r.height;
    ctx.fillStyle = "#0e151c";
    ctx.fillRect(0, 0, r.width, r.height);
    ctx.fillStyle = "#d4a84f";
    ctx.font = "16px serif";
    ctx.textAlign = "center";
    ctx.fillText("当前浏览器未启用 WebGL，请使用新版 Chrome / Safari / Edge 观看三维沙盘", r.width / 2, r.height / 2);
  }

  function getChapters() {
    return state.scene === "china" ? D.CHINA_CHAPTERS : D.BIANJING_CHAPTERS;
  }

  function getCurrentChapter() {
    const chs = getChapters();
    for (let i = chs.length - 1; i >= 0; i--) {
      if (state.progress >= chs[i].tStart) return chs[i];
    }
    return chs[0];
  }

  // ---------------- UI Population ----------------
  function buildStoryPillsAndTicks() {
    const chs = getChapters();
    const pillsWrap = document.getElementById("story-pills");
    const dotsWrap = document.getElementById("chapter-dots");
    pillsWrap.innerHTML = "";
    dotsWrap.innerHTML = "";
    pillsWrap.style.gridTemplateColumns = `repeat(${chs.length <= 4 ? chs.length : 3}, 1fr)`;

    chs.forEach((ch) => {
      const btn = document.createElement("button");
      btn.className = "story-pill";
      btn.dataset.id = ch.id;
      btn.innerHTML = `<span class="sp-year">${ch.yearLabel.split("–")[0]}</span>${ch.shortTitle}`;
      btn.addEventListener("click", () => jumpToChapter(ch.id));
      pillsWrap.appendChild(btn);

      const tick = document.createElement("button");
      tick.className = "chapter-tick";
      tick.dataset.id = ch.id;
      const pct = Math.min(97, Math.max(3, ch.tStart * 100));
      tick.style.left = pct + "%";
      tick.textContent = ch.shortTitle;
      tick.addEventListener("click", () => jumpToChapter(ch.id));
      dotsWrap.appendChild(tick);
    });
  }

  function updateStoryPanel(forceCam = false) {
    const ch = getCurrentChapter();
    if (!ch) return;

    document.getElementById("hud-year").textContent = ch.yearLabel;
    document.getElementById("hud-reign").textContent = ch.reign;
    document.getElementById("hud-title").textContent = ch.shortTitle;

    if (ch.id !== state.lastChapterId || forceCam) {
      state.lastChapterId = ch.id;
      document.getElementById("story-tag").textContent = ch.tag;
      document.getElementById("story-date").textContent = ch.yearLabel;
      document.getElementById("story-heading").textContent = ch.title;
      document.getElementById("story-summary").textContent = ch.summary;
      document.getElementById("story-caveat").textContent = ch.caveat;

      const kpiWrap = document.getElementById("story-kpis");
      kpiWrap.innerHTML = ch.kpis
        .map((k) => `<div class="kpi-box"><div class="kpi-val">${k.val}</div><div class="kpi-lbl">${k.lbl}</div></div>`)
        .join("");

      const ptsWrap = document.getElementById("story-points");
      ptsWrap.innerHTML = ch.points.map((p) => `<li>${p}</li>`).join("");

      document.querySelectorAll(".story-pill").forEach((el) => el.classList.toggle("active", Number(el.dataset.id) === ch.id));
      document.querySelectorAll(".chapter-tick").forEach((el) => el.classList.toggle("active", Number(el.dataset.id) === ch.id));

      if ((state.layers.autocam || forceCam) && ch.camera) {
        camera.flyTo(ch.camera);
      }
    }
  }

  function jumpToChapter(id) {
    const chs = getChapters();
    const ch = chs.find((c) => c.id === id);
    if (!ch) return;
    state.progress = Math.min(0.999, ch.tStart + 0.005);
    slider.value = Math.round(state.progress * 1000);
    updateStoryPanel(true);
  }

  function setScene(sceneName) {
    if (state.scene === sceneName) return;
    state.scene = sceneName;
    document.getElementById("btn-scene-china").classList.toggle("active", sceneName === "china");
    document.getElementById("btn-scene-bianjing").classList.toggle("active", sceneName === "bianjing");
    document.getElementById("hud-legend").classList.toggle("hidden", sceneName === "bianjing");

    // Update camera preset button labels
    const presetLabels =
      sceneName === "china"
        ? { overview: "全景", yanyun: "燕云防线", bianjing: "汴京", north: "北狩寒途", huai: "淮河对峙" }
        : { overview: "全城鸟瞰", yanyun: "北城防线", bianjing: "宣化门突破", north: "青城金营", huai: "垂直俯视" };
    document.querySelectorAll("#camera-presets .chip-btn").forEach((btn) => {
      if (presetLabels[btn.dataset.cam]) btn.textContent = presetLabels[btn.dataset.cam];
    });

    state.progress = sceneName === "china" ? 0.56 : 0.58;
    slider.value = Math.round(state.progress * 1000);
    state.lastChapterId = -1;
    buildStoryPillsAndTicks();
    updateStoryPanel(true);
    document.getElementById("poi-detail").textContent =
      "点击沙盘上的任意城池或关隘标注，查看其在当前历史阶段的战略地位与史实记录。";
    state.selectedPoi = null;
  }

  // ---------------- Projected Labels Pool ----------------
  const labelNodes = new Map();
  function syncLabels(labels) {
    const alive = new Set();
    labels.forEach((lb) => {
      alive.add(lb.id);
      let node = labelNodes.get(lb.id);
      if (!node) {
        node = document.createElement("div");
        node.className = `map-label ${lb.type || ""}`;
        node.innerHTML = `<span class="label-tag">${lb.name}</span><span class="label-dot"></span>`;
        node.addEventListener("pointerdown", (e) => e.stopPropagation());
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          state.selectedPoi = lb.id;
          document.getElementById("poi-detail").innerHTML = `<strong>${lb.name}</strong><div style="margin-top:4px;">${lb.desc}</div>`;
          syncLabelSelection();
        });
        labelsLayer.appendChild(node);
        labelNodes.set(lb.id, node);
      }
      node.style.display = "flex";
      node.style.left = lb.x.toFixed(1) + "px";
      node.style.top = lb.y.toFixed(1) + "px";
      node.style.zIndex = String(Math.max(1, Math.round(200 - lb.depth * 3)));
      node.classList.toggle("selected", state.selectedPoi === lb.id);
    });
    for (const [id, node] of labelNodes.entries()) {
      if (!alive.has(id)) {
        node.remove();
        labelNodes.delete(id);
      }
    }
  }

  function syncLabelSelection() {
    for (const [id, node] of labelNodes.entries()) {
      node.classList.toggle("selected", state.selectedPoi === id);
    }
  }

  // ---------------- Pointer Controls for 3D Orbit ----------------
  let dragging = false;
  let lastX = 0, lastY = 0;
  wrap.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".hud-layers") || e.target.closest(".map-label")) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (e.shiftKey || e.buttons === 2) {
      const scale = camera.dist * 0.0014;
      const cosY = Math.cos(camera.yaw), sinY = Math.sin(camera.yaw);
      camera.targetTx -= (dx * cosY + dy * sinY) * scale;
      camera.targetTz -= (-dx * sinY + dy * cosY) * scale;
    } else {
      camera.targetYaw -= dx * 0.0065;
      camera.targetPitch = Math.max(0.22, Math.min(1.40, camera.targetPitch + dy * 0.0055));
    }
  });
  wrap.addEventListener("pointerup", () => { dragging = false; });
  wrap.addEventListener("pointercancel", () => { dragging = false; });
  wrap.addEventListener("contextmenu", (e) => e.preventDefault());
  wrap.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      camera.targetDist = Math.max(8.0, Math.min(40, camera.targetDist + e.deltaY * 0.015));
    },
    { passive: false }
  );

  // ---------------- Bind Navigation & Controls ----------------
  function switchSection(sec) {
    state.section = sec;
    document.querySelectorAll(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.section === sec));
    document.querySelectorAll(".view-section").forEach((s) => s.classList.toggle("active", s.id === `section-${sec}`));
    if (sec === "sandtable") resizeCanvas();
  }

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchSection(tab.dataset.section));
  });

  document.getElementById("btn-scene-china").addEventListener("click", () => setScene("china"));
  document.getElementById("btn-scene-bianjing").addEventListener("click", () => setScene("bianjing"));
  document.getElementById("btn-jump-myth").addEventListener("click", () => switchSection("myths"));

  document.querySelectorAll("#camera-presets .chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const presets = state.scene === "china" ? chinaScene.CAMERA_PRESETS : bianjingScene.CAMERA_PRESETS;
      const p = presets[btn.dataset.cam];
      if (p) camera.flyTo(p);
    });
  });

  slider.addEventListener("input", () => {
    state.progress = Number(slider.value) / 1000;
    updateStoryPanel(false);
  });

  playBtn.addEventListener("click", () => {
    state.playing = !state.playing;
    if (state.playing && state.progress >= 0.99) state.progress = 0;
    playIcon.textContent = state.playing ? "⏸" : "▶";
    playLabel.textContent = state.playing ? "暂停演播" : "自动演播";
  });

  document.getElementById("play-speed").addEventListener("change", (e) => {
    state.speed = Number(e.target.value) || 1;
  });

  document.getElementById("btn-prev").addEventListener("click", () => {
    const ch = getCurrentChapter();
    jumpToChapter(Math.max(0, ch.id - 1));
  });
  document.getElementById("btn-next").addEventListener("click", () => {
    const chs = getChapters();
    const ch = getCurrentChapter();
    jumpToChapter(Math.min(chs.length - 1, ch.id + 1));
  });

  document.getElementById("btn-toggle-layers").addEventListener("click", () => {
    document.getElementById("layers-menu").classList.toggle("hidden");
  });

  const layerMap = {
    "layer-borders": "borders",
    "layer-routes": "routes",
    "layer-labels": "labels",
    "layer-particles": "particles",
    "layer-grid": "grid",
    "layer-autocam": "autocam"
  };
  Object.entries(layerMap).forEach(([elId, key]) => {
    document.getElementById(elId).addEventListener("change", (e) => {
      state.layers[key] = e.target.checked;
    });
  });

  // ---------------- Populate Charts Section ----------------
  function initCharts() {
    window.JKCharts.renderDAG(document.getElementById("chart-dag"));
    window.JKCharts.renderFiscal(document.getElementById("chart-fiscal"), "structure");
    window.JKCharts.renderArmy(document.getElementById("chart-army"));
    window.JKCharts.renderLoot(document.getElementById("chart-loot"), "gold");
    window.JKCharts.renderCaptives(document.getElementById("chart-captives"));
    window.JKCharts.renderPop(document.getElementById("chart-pop"), "ratio");

    // Segmented controls
    document.querySelectorAll("#fiscal-mode .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#fiscal-mode .seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        window.JKCharts.renderFiscal(document.getElementById("chart-fiscal"), b.dataset.mode);
      });
    });
    document.querySelectorAll("#loot-mode .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#loot-mode .seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        window.JKCharts.renderLoot(document.getElementById("chart-loot"), b.dataset.mode);
      });
    });
    document.querySelectorAll("#pop-mode .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#pop-mode .seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        window.JKCharts.renderPop(document.getElementById("chart-pop"), b.dataset.mode);
      });
    });

    // Chart group filter buttons
    document.querySelectorAll("[data-chart-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-chart-jump]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        const grp = btn.dataset.chartJump;
        document.querySelectorAll("[data-chart-group]").forEach((card) => {
          card.classList.toggle("hidden", grp !== "all" && card.dataset.chartGroup !== grp);
        });
      });
    });
  }

  // ---------------- Populate Dedicated Myths Chapter ----------------
  function initMyths() {
    window.JKCharts.renderCredibilityMatrix(document.getElementById("chart-credibility"), (id) => {
      // Ensure visible & scroll highlight
      document.querySelector('[data-filter="all"]').click();
      const card = document.getElementById(`myth-${id}`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        document.querySelectorAll(".myth-card").forEach((c) => c.classList.remove("highlighted"));
        card.classList.add("highlighted");
        const det = card.querySelector(".myth-detail");
        if (det) det.classList.remove("hidden");
        setTimeout(() => card.classList.remove("highlighted"), 2600);
      }
    });

    const grid = document.getElementById("myth-grid");
    const catCol = { forged: "#d9523b", legend: "#9a7bbd", debate: "#d4a84f", nuance: "#5aa38d" };
    grid.innerHTML = D.MYTHS.map((m) => `
      <article class="myth-card" id="myth-${m.id}" data-category="${m.category}">
        <div class="myth-top">
          <span class="verdict-badge verdict-${m.category}">${m.badge}</span>
          <div class="conf-meter">
            <span>采信度 ${m.credibility}%</span>
            <div class="conf-bar">
              <div class="conf-fill" style="width:${m.credibility}%;background:${catCol[m.category]};"></div>
            </div>
          </div>
        </div>
        <h3>${m.title}</h3>
        <div class="myth-block claim"><strong>流行说法：</strong>${m.claim}</div>
        <div class="myth-block truth"><strong>核查结论：</strong>${m.truth}</div>
        <button class="myth-expand-btn" data-target="detail-${m.id}">展开详细史学辨析 ▾</button>
        <div class="myth-detail hidden" id="detail-${m.id}">${m.detail}</div>
        <div class="myth-source"><strong>主要依据与溯源：</strong>${m.source}</div>
      </article>
    `).join("");

    grid.querySelectorAll(".myth-expand-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tgt = document.getElementById(btn.dataset.target);
        const hidden = tgt.classList.toggle("hidden");
        btn.textContent = hidden ? "展开详细史学辨析 ▾" : "收起辨析 ▴";
      });
    });

    document.querySelectorAll("#myth-filters .filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll("#myth-filters .filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        const f = pill.dataset.filter;
        grid.querySelectorAll(".myth-card").forEach((card) => {
          card.classList.toggle("hidden", f !== "all" && card.dataset.category !== f);
        });
      });
    });
  }

  // ---------------- Populate Chronology Section ----------------
  function initChronology() {
    const list = document.getElementById("chrono-list");
    list.innerHTML = D.CHRONOLOGY.map((c) => `
      <div class="chrono-item ${c.crisis ? "crisis" : ""}">
        <div class="chrono-date">${c.date}</div>
        <div class="chrono-title">${c.title}</div>
        <div class="chrono-desc">${c.desc}</div>
      </div>
    `).join("");
  }

  // ---------------- Resize & Main Loop ----------------
  let width = 800, height = 520, dpr = 1;
  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (renderer) renderer.gl.viewport(0, 0, canvas.width, canvas.height);
  }
  window.addEventListener("resize", resizeCanvas);

  let prevTime = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    if (state.section === "sandtable" && renderer) {
      if (state.playing) {
        state.progress += dt * 0.032 * state.speed;
        if (state.progress >= 1.0) {
          state.progress = 1.0;
          state.playing = false;
          playIcon.textContent = "▶";
          playLabel.textContent = "自动演播";
        }
        slider.value = Math.round(state.progress * 1000);
        updateStoryPanel(false);
      }

      camera.update(dt);
      const gl = renderer.gl;
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const { vp, eye } = camera.getVP(width / Math.max(1, height));
      const scene = state.scene === "china" ? chinaScene : bianjingScene;
      const labels = scene.render(vp, eye, width, height, dpr, dt, now / 1000, state);
      syncLabels(labels);
    }

    requestAnimationFrame(tick);
  }

  // Boot
  buildStoryPillsAndTicks();
  slider.value = Math.round(state.progress * 1000);
  updateStoryPanel(true);
  initCharts();
  initMyths();
  initChronology();
  resizeCanvas();
  requestAnimationFrame(tick);
})();
