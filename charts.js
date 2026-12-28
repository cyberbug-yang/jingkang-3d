/* =====================================================================
   Interactive SVG Charts & Historiography Credibility Matrix
   ===================================================================== */
window.JKCharts = (function () {
  const D = window.JK_DATA;
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function showTip(evt, html) {
    const tip = document.getElementById("tooltip");
    if (!tip) return;
    tip.innerHTML = html;
    tip.classList.remove("hidden");
    const pad = 14;
    const x = Math.min(window.innerWidth - 295, evt.clientX + pad);
    const y = Math.min(window.innerHeight - 130, evt.clientY + pad);
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = Math.max(8, y) + "px";
  }

  function hideTip() {
    const tip = document.getElementById("tooltip");
    if (tip) tip.classList.add("hidden");
  }

  function bindTip(node, htmlFn) {
    node.addEventListener("mouseenter", (e) => showTip(e, htmlFn()));
    node.addEventListener("mousemove", (e) => showTip(e, htmlFn()));
    node.addEventListener("mouseleave", hideTip);
  }

  // 1. Causal DAG Interactive Diagram
  function renderDAG(container) {
    container.innerHTML = "";
    const W = 980, H = 320;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "dag-svg" }, container);

    const defs = el("defs", {}, svg);
    const marker = el("marker", {
      id: "arrow", viewBox: "0 0 10 10", refX: "8", refY: "5",
      markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse"
    }, defs);
    el("path", { d: "M 0 1 L 10 5 L 0 9 z", fill: "rgba(212,168,79,0.75)" }, marker);

    const colX = [108, 360, 610, 862];
    const rowY = (r) => 56 + r * 68;
    const catCol = {
      cause: { fill: "rgba(83,148,181,0.18)", stroke: "#5394b5", tag: "结构前因" },
      trigger: { fill: "rgba(212,168,79,0.18)", stroke: "#d4a84f", tag: "导火索/误判" },
      event: { fill: "rgba(217,82,59,0.28)", stroke: "#e26752", tag: "核心事件" },
      effect: { fill: "rgba(90,163,141,0.18)", stroke: "#5aa38d", tag: "历史后果" }
    };

    // Column titles
    ["深层结构前因", "战略误判与导火索", "爆发节点", "中长期后果"].forEach((lbl, i) => {
      const t = el("text", {
        x: colX[i], y: 20, "text-anchor": "middle",
        fill: "#b9b19f", "font-size": 12, "font-weight": 600
      }, svg);
      t.textContent = lbl;
    });

    const nodeMap = {};
    D.DAG_NODES.forEach((n) => {
      nodeMap[n.id] = { ...n, x: colX[n.col], y: rowY(n.row) };
    });

    const edgesG = el("g", {}, svg);
    const edgeEls = [];
    D.DAG_EDGES.forEach(([aId, bId]) => {
      const a = nodeMap[aId], b = nodeMap[bId];
      const dx = (b.x - a.x) * 0.48;
      const d = `M ${a.x + 84} ${a.y} C ${a.x + 84 + dx} ${a.y}, ${b.x - 84 - dx} ${b.y}, ${b.x - 84} ${b.y}`;
      const path = el("path", {
        d, fill: "none", stroke: "rgba(212,168,79,0.42)", "stroke-width": 1.6,
        "marker-end": "url(#arrow)", class: "dag-edge", "data-from": aId, "data-to": bId
      }, edgesG);
      edgeEls.push({ el: path, from: aId, to: bId });
    });

    const nodesG = el("g", {}, svg);
    const nodeEls = [];
    Object.values(nodeMap).forEach((n) => {
      const st = catCol[n.cat];
      const g = el("g", { class: "dag-node", "data-id": n.id }, nodesG);
      const w = n.cat === "event" ? 172 : 168;
      const h = n.cat === "event" ? 58 : 44;
      el("rect", {
        x: n.x - w / 2, y: n.y - h / 2, width: w, height: h, rx: 8,
        fill: st.fill, stroke: st.stroke, "stroke-width": n.cat === "event" ? 2.2 : 1.3
      }, g);

      const lines = n.label.split("\n");
      lines.forEach((ln, idx) => {
        const tx = el("text", {
          x: n.x,
          y: n.y + (lines.length === 1 ? 4 : idx === 0 ? -4 : 13),
          "text-anchor": "middle",
          fill: "#efe8d8",
          "font-size": n.cat === "event" ? 13 : 12,
          "font-weight": n.cat === "event" ? 700 : 500
        }, g);
        tx.textContent = ln;
      });

      g.addEventListener("click", () => selectNode(n.id));
      bindTip(g, () => `<strong>${n.label.replace("\n", " ")}</strong><span style="color:#d4a84f">[${st.tag}]</span><br/>${n.detail}`);
      nodeEls.push({ el: g, node: n });
    });

    function selectNode(id) {
      const related = new Set([id]);
      const up = [], down = [];
      edgeEls.forEach((e) => {
        if (e.from === id) { related.add(e.to); down.push(nodeMap[e.to].label.replace("\n", " ")); }
        if (e.to === id) { related.add(e.from); up.push(nodeMap[e.from].label.replace("\n", " ")); }
      });

      nodeEls.forEach(({ el: g, node }) => {
        g.classList.toggle("dimmed", !related.has(node.id));
      });
      edgeEls.forEach((e) => {
        const hit = e.from === id || e.to === id;
        e.el.classList.toggle("active", hit);
        e.el.classList.toggle("dimmed", !hit);
        e.el.setAttribute("stroke", hit ? "#f6c96e" : "rgba(212,168,79,0.22)");
      });

      const n = nodeMap[id];
      const insp = document.getElementById("dag-inspector");
      if (insp) {
        insp.innerHTML =
          `<strong>${n.label.replace("\n", " ")}</strong> <span style="color:#b9b19f;font-size:12px;">（${catCol[n.cat].tag}）</span>` +
          `<div style="margin:5px 0 6px;">${n.detail}</div>` +
          `<div style="font-size:12px;color:#b9b19f;">` +
          `上游诱因：${up.length ? up.join("、") : "（起点结构因素）"} &nbsp;|&nbsp; ` +
          `直接下游：${down.length ? down.join("、") : "（长期演化结果）"}</div>`;
      }
    }

    const resetBtn = document.getElementById("btn-reset-dag");
    if (resetBtn) {
      resetBtn.onclick = () => {
        nodeEls.forEach(({ el: g }) => g.classList.remove("dimmed"));
        edgeEls.forEach((e) => {
          e.el.classList.remove("active", "dimmed");
          e.el.setAttribute("stroke", "rgba(212,168,79,0.42)");
        });
        const insp = document.getElementById("dag-inspector");
        if (insp) {
          insp.innerHTML = `<span class="dag-hint">点击上方任意因果节点，查看它如何推动靖康之变并塑造南宋格局。</span>`;
        }
      };
    }
  }

  // 2. Fiscal Structure & Tribute Timeline
  function renderFiscal(container, mode = "structure") {
    container.innerHTML = "";
    const W = 520, H = 265;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);

    if (mode === "structure") {
      // Horizontal proportional bars
      const startY = 30, rowH = 44, barX = 148, maxW = 300;
      const tHead = el("text", { x: 10, y: 18, fill: "#b9b19f", "font-size": 11.5 }, svg);
      tHead.textContent = "北宋典型年度财政支出占比估算（%）";

      D.FISCAL_STRUCTURE.forEach((item, i) => {
        const y = startY + i * rowH;
        const lbl = el("text", { x: barX - 10, y: y + 18, "text-anchor": "end", fill: "#efe8d8", "font-size": 12 }, svg);
        lbl.textContent = item.label;

        el("rect", { x: barX, y: y + 4, width: maxW, height: 22, rx: 4, fill: "rgba(255,255,255,0.06)" }, svg);
        const barW = Math.max(6, (item.val / 80) * maxW);
        const bar = el("rect", { x: barX, y: y + 4, width: barW, height: 22, rx: 4, fill: item.color }, svg);
        const valT = el("text", { x: barX + barW + 8, y: y + 19, fill: "#f3d58d", "font-size": 12, "font-weight": 700 }, svg);
        valT.textContent = item.val + "%";

        const hit = el("rect", { x: 0, y, width: W, height: 34, fill: "transparent", style: "cursor:pointer" }, svg);
        bindTip(hit, () => `<strong>${item.label}：约 ${item.val}%</strong>${item.note}`);
      });
    } else {
      // Grouped stacked bars for Tribute + 1123 Yanjing ransom spike
      const padL = 52, padB = 56, padT = 28, padR = 20;
      const cw = W - padL - padR, ch = H - padT - padB;
      const maxVal = 160;
      for (let g = 0; g <= 4; g++) {
        const v = (maxVal / 4) * g;
        const y = padT + ch - (v / maxVal) * ch;
        el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "rgba(237,230,214,0.1)" }, svg);
        const t = el("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#7f878f", "font-size": 10.5 }, svg);
        t.textContent = v;
      }

      const step = cw / D.TRIBUTE_TIMELINE.length;
      D.TRIBUTE_TIMELINE.forEach((d, i) => {
        const cx = padL + step * i + step * 0.5;
        const bw = 38;
        let curY = padT + ch;

        const segs = [
          { v: d.silver, c: "#5394b5", name: "银(万两)" },
          { v: d.silk, c: "#5aa38d", name: "绢(万匹)" },
          { v: d.extra, c: "#d9523b", name: "茶/燕京代税钱(万贯)" }
        ];
        segs.forEach((s) => {
          if (!s.v) return;
          const sh = (s.v / maxVal) * ch;
          el("rect", { x: cx - bw / 2, y: curY - sh, width: bw, height: sh, rx: 2, fill: s.c }, svg);
          curY -= sh;
        });

        const tot = Math.round((d.silver + d.silk + d.extra) * 10) / 10;
        const vt = el("text", { x: cx, y: curY - 5, "text-anchor": "middle", fill: "#f3d58d", "font-size": 10.5, "font-weight": 700 }, svg);
        vt.textContent = tot;

        const xl = el("text", { x: cx, y: padT + ch + 18, "text-anchor": "middle", fill: "#b9b19f", "font-size": 10.2 }, svg);
        xl.textContent = d.year.split(" ")[0];
        const xl2 = el("text", { x: cx, y: padT + ch + 32, "text-anchor": "middle", fill: "#7f878f", "font-size": 9.8 }, svg);
        xl2.textContent = d.year.split(" ").slice(1).join("");

        const hit = el("rect", { x: cx - step / 2, y: padT, width: step, height: ch + 40, fill: "transparent", style: "cursor:pointer" }, svg);
        bindTip(hit, () => `<strong>${d.year}</strong>${d.note}`);
      });

      // Legend
      [["#5394b5", "银"], ["#5aa38d", "绢"], ["#d9523b", "代税钱/茶"]].forEach(([c, l], idx) => {
        el("rect", { x: padL + idx * 82, y: 6, width: 10, height: 10, rx: 2, fill: c }, svg);
        const t = el("text", { x: padL + idx * 82 + 14, y: 15, fill: "#b9b19f", "font-size": 10.5 }, svg);
        t.textContent = l;
      });
    }
  }

  // 3. Army Growth Area/Line Chart
  function renderArmy(container) {
    container.innerHTML = "";
    const W = 520, H = 265;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);
    const padL = 48, padR = 24, padT = 30, padB = 52;
    const cw = W - padL - padR, ch = H - padT - padB;
    const maxV = 140;

    for (let g = 0; g <= 4; g++) {
      const v = (maxV / 4) * g;
      const y = padT + ch - (v / maxV) * ch;
      el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "rgba(237,230,214,0.1)" }, svg);
      const t = el("text", { x: padL - 8, y: y + 4, "text-anchor": "end", fill: "#7f878f", "font-size": 10.5 }, svg);
      t.textContent = v + "万";
    }

    const ptsT = D.ARMY_GROWTH.map((d, i) => [
      padL + (i / (D.ARMY_GROWTH.length - 1)) * cw,
      padT + ch - (d.total / maxV) * ch
    ]);
    const ptsI = D.ARMY_GROWTH.map((d, i) => [
      padL + (i / (D.ARMY_GROWTH.length - 1)) * cw,
      padT + ch - (d.imperial / maxV) * ch
    ]);

    const areaD = `M ${ptsT[0][0]} ${padT + ch} ` + ptsT.map((p) => `L ${p[0]} ${p[1]}`).join(" ") + ` L ${ptsT[ptsT.length - 1][0]} ${padT + ch} Z`;
    el("path", { d: areaD, fill: "rgba(217,82,59,0.16)" }, svg);
    el("path", { d: ptsT.map((p, i) => (i ? "L " : "M ") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: "#d9523b", "stroke-width": 2.4 }, svg);
    el("path", { d: ptsI.map((p, i) => (i ? "L " : "M ") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: "#d4a84f", "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);

    D.ARMY_GROWTH.forEach((d, i) => {
      const [x, yt] = ptsT[i];
      const [, yi] = ptsI[i];
      const c1 = el("circle", { cx: x, cy: yt, r: 4.5, fill: "#d9523b", stroke: "#0b1014", "stroke-width": 1.5, style: "cursor:pointer" }, svg);
      el("circle", { cx: x, cy: yi, r: 3.5, fill: "#d4a84f" }, svg);
      const lbl = d.era.split("\n")[0];
      const tl = el("text", { x, y: padT + ch + 18, "text-anchor": "middle", fill: "#b9b19f", "font-size": 10.2 }, svg);
      tl.textContent = lbl;
      const vt = el("text", { x, y: yt - 9, "text-anchor": "middle", fill: "#ffc2b5", "font-size": 10.5, "font-weight": 600 }, svg);
      vt.textContent = d.total;
      bindTip(c1, () => `<strong>${d.era.replace("\n", " ")}</strong>总兵额：${d.total}万｜禁军：${d.imperial}万<br/>${d.note}`);
    });

    // Legend
    el("line", { x1: padL, y1: 12, x2: padL + 18, y2: 12, stroke: "#d9523b", "stroke-width": 2.5 }, svg);
    const l1 = el("text", { x: padL + 23, y: 16, fill: "#b9b19f", "font-size": 11 }, svg);
    l1.textContent = "在册总兵额";
    el("line", { x1: padL + 98, y1: 12, x2: padL + 116, y2: 12, stroke: "#d4a84f", "stroke-width": 2, "stroke-dasharray": "4 2" }, svg);
    const l2 = el("text", { x: padL + 121, y: 16, fill: "#b9b19f", "font-size": 11 }, svg);
    l2.textContent = "其中禁军";
  }

  // 4. Loot Quota vs Actual
  function renderLoot(container, mode = "gold") {
    container.innerHTML = "";
    const info = D.LOOT_DATA[mode];
    const W = 520, H = 265;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);

    const maxVal = Math.max(...info.items.map((x) => Math.max(x.demand, x.actual))) * 1.15;
    const barX = 160, maxW = 285;

    const head = el("text", { x: 10, y: 18, fill: "#b9b19f", "font-size": 11.5 }, svg);
    head.textContent = `单位：${info.unit}（红=金方索额，金=史载估算实际搜刮额）`;

    info.items.forEach((it, i) => {
      const y = 44 + i * 94;
      const lbl = el("text", { x: 10, y: y + 26, fill: "#efe8d8", "font-size": 12, "font-weight": 600 }, svg);
      lbl.textContent = it.phase;

      // Demand
      const wD = Math.max(6, (it.demand / maxVal) * maxW);
      el("rect", { x: barX, y: y + 2, width: maxW, height: 22, rx: 4, fill: "rgba(255,255,255,0.05)" }, svg);
      el("rect", { x: barX, y: y + 2, width: wD, height: 22, rx: 4, fill: "#d9523b" }, svg);
      const tD = el("text", { x: barX + wD + 8, y: y + 17, fill: "#ffb4a6", "font-size": 11.5, "font-weight": 700 }, svg);
      tD.textContent = it.demand.toLocaleString();

      // Actual
      const wA = Math.max(4, (it.actual / maxVal) * maxW);
      el("rect", { x: barX, y: y + 32, width: maxW, height: 22, rx: 4, fill: "rgba(255,255,255,0.05)" }, svg);
      el("rect", { x: barX, y: y + 32, width: wA, height: 22, rx: 4, fill: "#d4a84f" }, svg);
      const tA = el("text", { x: barX + wA + 8, y: y + 47, fill: "#f5d790", "font-size": 11.5, "font-weight": 700 }, svg);
      tA.textContent = `约 ${it.actual.toLocaleString()}`;

      const hit = el("rect", { x: 0, y: y - 4, width: W, height: 70, fill: "transparent", style: "cursor:pointer" }, svg);
      bindTip(hit, () => `<strong>${it.phase}</strong>${it.note}`);
    });

    const note = el("text", { x: 10, y: 242, fill: "#9aa3ac", "font-size": 11 }, svg);
    note.textContent = info.hint.length > 44 ? info.hint.slice(0, 44) + "…" : info.hint;
  }

  // 5. Captives Breakdown
  function renderCaptives(container) {
    container.innerHTML = "";
    const W = 520, H = 265;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);

    const col = { high: "#5aa38d", med: "#d4a84f", low: "#d9523b" };
    const colLabel = { high: "正史互证较可靠", med: "区间估计", low: "晚出孤证/争议大" };
    const barX = 162, maxW = 240, maxC = 6500;

    // Legend
    [["high", "正史互证"], ["med", "区间估计"], ["low", "细目存疑"]].forEach(([k, l], idx) => {
      el("rect", { x: 12 + idx * 96, y: 6, width: 10, height: 10, rx: 2, fill: col[k] }, svg);
      const t = el("text", { x: 26 + idx * 96, y: 15, fill: "#b9b19f", "font-size": 10.8 }, svg);
      t.textContent = l;
    });

    D.CAPTIVES_DATA.forEach((d, i) => {
      const y = 34 + i * 44;
      const lbl = el("text", { x: barX - 10, y: y + 18, "text-anchor": "end", fill: "#efe8d8", "font-size": 11.5 }, svg);
      lbl.textContent = d.group;

      el("rect", { x: barX, y: y + 4, width: maxW, height: 22, rx: 4, fill: "rgba(255,255,255,0.05)" }, svg);
      const w = Math.max(8, (d.count / maxC) * maxW);
      el("rect", { x: barX, y: y + 4, width: w, height: 22, rx: 4, fill: col[d.level], opacity: d.level === "low" ? 0.78 : 0.94 }, svg);

      const vt = el("text", { x: barX + maxW + 10, y: y + 19, fill: "#b9b19f", "font-size": 10.5 }, svg);
      vt.textContent = d.level === "high" ? "~" + d.count + "人" : "存疑区间";

      const hit = el("rect", { x: 0, y, width: W, height: 36, fill: "transparent", style: "cursor:pointer" }, svg);
      bindTip(hit, () => `<strong>${d.group}</strong><span style="color:${col[d.level]}">[${colLabel[d.level]}]</span><br/>口径：${d.range}<br/>${d.note}`);
    });
  }

  // 6. Population Shift Chart
  function renderPop(container, mode = "ratio") {
    container.innerHTML = "";
    const W = 960, H = 265;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);
    const padL = 62, padR = 32, padT = 32, padB = 56;
    const cw = W - padL - padR, ch = H - padT - padB;

    const maxV = mode === "ratio" ? 100 : 1500;
    for (let g = 0; g <= 4; g++) {
      const v = (maxV / 4) * g;
      const y = padT + ch - (v / maxV) * ch;
      el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "rgba(237,230,214,0.1)" }, svg);
      const t = el("text", { x: padL - 10, y: y + 4, "text-anchor": "end", fill: "#7f878f", "font-size": 11 }, svg);
      t.textContent = mode === "ratio" ? v + "%" : Math.round(v) + "万";
    }

    const xs = D.POP_SHIFT.map((_, i) => padL + (i / (D.POP_SHIFT.length - 1)) * cw);
    const yFn = (val) => padT + ch - (val / maxV) * ch;

    const nPts = D.POP_SHIFT.map((d, i) => [xs[i], yFn(mode === "ratio" ? d.northPct : d.northH)]);
    const sPts = D.POP_SHIFT.map((d, i) => [xs[i], yFn(mode === "ratio" ? d.southPct : d.southH)]);

    el("path", { d: nPts.map((p, i) => (i ? "L " : "M ") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: "#d9523b", "stroke-width": 2.8 }, svg);
    el("path", { d: sPts.map((p, i) => (i ? "L " : "M ") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: "#5aa38d", "stroke-width": 2.8 }, svg);

    // Highlight Jingkang transition band between 1080 (idx 2) and 1187 (idx 3)
    const jx1 = xs[2] + (xs[3] - xs[2]) * 0.28;
    const jx2 = xs[2] + (xs[3] - xs[2]) * 0.56;
    el("rect", { x: jx1, y: padT, width: jx2 - jx1, height: ch, fill: "rgba(212,168,79,0.12)" }, svg);
    const jt = el("text", { x: (jx1 + jx2) / 2, y: padT + 14, "text-anchor": "middle", fill: "#f3d58d", "font-size": 10.8, "font-weight": 600 }, svg);
    jt.textContent = "靖康之变 · 南渡转折";

    D.POP_SHIFT.forEach((d, i) => {
      const nv = mode === "ratio" ? d.northPct + "%" : d.northH + "万户";
      const sv = mode === "ratio" ? d.southPct + "%" : d.southH + "万户";
      const nc = el("circle", { cx: nPts[i][0], cy: nPts[i][1], r: 5.5, fill: "#d9523b", stroke: "#0b1014", "stroke-width": 1.6, style: "cursor:pointer" }, svg);
      const sc = el("circle", { cx: sPts[i][0], cy: sPts[i][1], r: 5.5, fill: "#5aa38d", stroke: "#0b1014", "stroke-width": 1.6, style: "cursor:pointer" }, svg);

      const nlt = el("text", { x: nPts[i][0], y: nPts[i][1] - 10, "text-anchor": "middle", fill: "#ffb4a6", "font-size": 11, "font-weight": 600 }, svg);
      nlt.textContent = mode === "ratio" ? d.northPct + "%" : d.northH;
      const slt = el("text", { x: sPts[i][0], y: sPts[i][1] - 10, "text-anchor": "middle", fill: "#bde7d9", "font-size": 11, "font-weight": 600 }, svg);
      slt.textContent = mode === "ratio" ? d.southPct + "%" : d.southH;

      const lines = d.era.split("\n");
      lines.forEach((ln, li) => {
        const tl = el("text", { x: xs[i], y: padT + ch + 20 + li * 14, "text-anchor": "middle", fill: li === 0 ? "#efe8d8" : "#7f878f", "font-size": li === 0 ? 11.2 : 10 }, svg);
        tl.textContent = ln;
      });

      const tipFn = () => `<strong>${d.era.replace("\n", " ")}</strong>北方：${nv}<br/>南方：${sv}`;
      bindTip(nc, tipFn);
      bindTip(sc, tipFn);
    });

    el("line", { x1: padL, y1: 12, x2: padL + 20, y2: 12, stroke: "#d9523b", "stroke-width": 3 }, svg);
    el("text", { x: padL + 26, y: 16, fill: "#efe8d8", "font-size": 11.5 }, svg).textContent = "北方地区";
    el("line", { x1: padL + 98, y1: 12, x2: padL + 118, y2: 12, stroke: "#5aa38d", "stroke-width": 3 }, svg);
    el("text", { x: padL + 124, y: 16, fill: "#efe8d8", "font-size": 11.5 }, svg).textContent = "南方地区（含江南、两浙、淮南、川蜀等）";
  }

  // 7. Credibility Matrix Scatter Plot (for Myth/Historiography Chapter)
  function renderCredibilityMatrix(container, onSelectMyth) {
    container.innerHTML = "";
    const W = 960, H = 290;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, container);
    const padL = 62, padR = 40, padT = 26, padB = 46;
    const cw = W - padL - padR, ch = H - padT - padB;

    // Background quadrant zones
    el("rect", { x: padL, y: padT, width: cw * 0.42, height: ch, fill: "rgba(217,82,59,0.07)" }, svg);
    el("rect", { x: padL + cw * 0.42, y: padT, width: cw * 0.24, height: ch, fill: "rgba(212,168,79,0.07)" }, svg);
    el("rect", { x: padL + cw * 0.66, y: padT, width: cw * 0.34, height: ch, fill: "rgba(90,163,141,0.07)" }, svg);

    const zones = [
      { x: padL + cw * 0.21, lbl: "晚出孤证 / 附会高危区", c: "#ffaba0" },
      { x: padL + cw * 0.54, lbl: "学术界长期争论区", c: "#f4d68c" },
      { x: padL + cw * 0.83, lbl: "核心事实较可靠（注意去夸大）", c: "#9adac5" }
    ];
    zones.forEach((z) => {
      el("text", { x: z.x, y: padT + 16, "text-anchor": "middle", fill: z.c, "font-size": 11, "font-weight": 600 }, svg).textContent = z.lbl;
    });

    // Axes
    el("line", { x1: padL, y1: padT + ch, x2: W - padR, y2: padT + ch, stroke: "rgba(237,230,214,0.28)" }, svg);
    el("line", { x1: padL, y1: padT, x2: padL, y2: padT + ch, stroke: "rgba(237,230,214,0.28)" }, svg);

    el("text", { x: padL + cw / 2, y: H - 10, "text-anchor": "middle", fill: "#b9b19f", "font-size": 11.8 }, svg).textContent =
      "正史互证与现代史学采信度 →（越靠左越可能是后人附会或晚出孤证）";
    el("text", { x: 18, y: padT + ch / 2, "text-anchor": "middle", fill: "#b9b19f", "font-size": 11.5, transform: `rotate(-90 18 ${padT + ch / 2})` }, svg).textContent =
      "大众流传热度";

    const catColor = {
      forged: "#d9523b",
      legend: "#9a7bbd",
      debate: "#d4a84f",
      nuance: "#5aa38d"
    };

    const shortLabels = {
      baishi: "牵羊礼/洗衣院细目",
      tribute_myth: "岁币拖垮宋财政",
      qinzong_death: "钦宗马球踩死",
      manjianghong: "满江红真伪公案",
      gold_quota: "金1千万锭实交",
      guojing: "郭京六甲神兵",
      song_weak: "宋军天生不能打",
      qinhui_retro: "秦桧倒推罪魁",
      yuefei_huanglong: "直捣黄龙必胜",
      huizong_poems: "徽宗北狩血书诗"
    };

    D.MYTHS.forEach((m) => {
      const cx = padL + (m.credibility / 100) * cw;
      const cy = padT + ch - ((m.popularity - 50) / 52) * ch;
      const g = el("g", { style: "cursor:pointer" }, svg);
      el("circle", { cx, cy, r: 9, fill: catColor[m.category], stroke: "#fff5dc", "stroke-width": 1.6, opacity: 0.92 }, g);
      const t = el("text", {
        x: cx, y: cy - 13, "text-anchor": m.credibility > 75 ? "end" : "middle",
        fill: "#efe8d8", "font-size": 10.6
      }, g);
      t.textContent = shortLabels[m.id] || m.id;
      g.addEventListener("click", () => onSelectMyth && onSelectMyth(m.id));
      bindTip(g, () => `<strong>${m.title}</strong><span style="color:${catColor[m.category]}">[${m.badge}]</span><br/>史学采信度：${m.credibility}%｜点击定位详解`);
    });
  }

  return {
    renderDAG,
    renderFiscal,
    renderArmy,
    renderLoot,
    renderCaptives,
    renderPop,
    renderCredibilityMatrix
  };
})();
