/* =====================================================================
   Pure WebGL 3D Engine (Zero Dependencies)
   - Song-dynasty topographic relief & contour shader
   - Lit architecture / terrain meshes
   - Translucent glowing ribbons, borders & animated route pulses
   - GPU soft particle system (snow / embers / smoke)
   - Smooth damped orbit camera + 3D->2D HTML label projection
   ===================================================================== */
window.GLEngine = (function () {
  // ---------------- Matrix & Vector Helpers ----------------
  function mat4Identity() {
    return new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ]);
  }

  function mat4Multiply(a, b) {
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

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function vec3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vec3Cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vec3Norm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function vec3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function mat4LookAt(eye, target, up) {
    const zAxis = vec3Norm(vec3Sub(eye, target));
    const xAxis = vec3Norm(vec3Cross(up, zAxis));
    const yAxis = vec3Cross(zAxis, xAxis);
    return new Float32Array([
      xAxis[0], yAxis[0], zAxis[0], 0,
      xAxis[1], yAxis[1], zAxis[1], 0,
      xAxis[2], yAxis[2], zAxis[2], 0,
      -vec3Dot(xAxis, eye), -vec3Dot(yAxis, eye), -vec3Dot(zAxis, eye), 1
    ]);
  }

  function projectToScreen(vp, x, y, z, width, height) {
    const clipX = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const clipY = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const clipW = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (clipW <= 0.1) return null;
    const ndcX = clipX / clipW;
    const ndcY = clipY / clipW;
    if (ndcX < -1.15 || ndcX > 1.15 || ndcY < -1.15 || ndcY > 1.15) return null;
    return {
      x: (ndcX * 0.5 + 0.5) * width,
      y: (1 - (ndcY * 0.5 + 0.5)) * height,
      depth: clipW
    };
  }

  // ---------------- GLSL Shaders ----------------
  const LIT_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec4 aColor;
    uniform mat4 uVP;
    varying vec3 vWorldPos;
    varying vec3 vNorm;
    varying vec4 vColor;
    void main() {
      vWorldPos = aPos;
      vNorm = normalize(aNorm);
      vColor = aColor;
      gl_Position = uVP * vec4(aPos, 1.0);
    }
  `;

  const LIT_FS = `
    precision mediump float;
    varying vec3 vWorldPos;
    varying vec3 vNorm;
    varying vec4 vColor;
    uniform vec3 uCamPos;
    uniform vec3 uSunDir;
    uniform vec3 uFogColor;
    uniform float uFogStart;
    uniform float uFogEnd;
    uniform float uContour;
    uniform float uTime;

    void main() {
      vec3 N = normalize(vNorm);
      vec3 L = normalize(uSunDir);
      vec3 V = normalize(uCamPos - vWorldPos);
      vec3 H = normalize(L + V);

      float diff = max(dot(N, L), 0.0);
      float fill = max(dot(N, normalize(vec3(-0.6, 0.5, -0.4))), 0.0) * 0.35;
      float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.16;
      float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.18;

      vec3 col = vColor.rgb;

      // Subtle topographic gold/ink contour lines for sand-table look
      if (uContour > 0.5 && vWorldPos.y > 0.04) {
        float h = vWorldPos.y * 5.2;
        float line = abs(fract(h) - 0.5);
        float cMask = 1.0 - smoothstep(0.0, 0.055, line);
        col = mix(col, vec3(0.84, 0.68, 0.34), cMask * 0.18);

        // Subtle latitude/longitude grid on terrain
        float gx = abs(fract(vWorldPos.x * 0.45) - 0.5);
        float gz = abs(fract(vWorldPos.z * 0.45) - 0.5);
        float gMask = max(1.0 - smoothstep(0.0, 0.018, gx), 1.0 - smoothstep(0.0, 0.018, gz));
        col = mix(col, vec3(0.82, 0.76, 0.62), gMask * 0.075 * uContour);
      }

      // Gentle specular shimmer on water plane
      if (vWorldPos.y <= 0.025 && col.b > col.r + 0.04) {
        float wave = sin(vWorldPos.x * 3.1 + uTime * 1.4) * cos(vWorldPos.z * 2.7 - uTime * 1.1);
        spec += pow(max(wave, 0.0), 3.0) * 0.14;
      }

      vec3 lit = col * (0.34 + 0.72 * diff + fill) + vec3(1.0, 0.90, 0.72) * spec + vec3(0.32, 0.44, 0.54) * rim;

      float dist = length(uCamPos - vWorldPos);
      float fog = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
      vec3 finalCol = mix(lit, uFogColor, fog * 0.78);
      gl_FragColor = vec4(finalCol, vColor.a);
    }
  `;

  const FLAT_VS = `
    attribute vec3 aPos;
    attribute vec4 aColor;
    uniform mat4 uVP;
    varying vec4 vColor;
    varying vec3 vWorldPos;
    void main() {
      vColor = aColor;
      vWorldPos = aPos;
      gl_Position = uVP * vec4(aPos, 1.0);
    }
  `;

  const FLAT_FS = `
    precision mediump float;
    varying vec4 vColor;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform float uPulse;
    void main() {
      float alpha = vColor.a;
      if (uPulse > 0.5) {
        float p = 0.8 + 0.2 * sin(uTime * 3.2 - vWorldPos.x * 0.5 + vWorldPos.z * 0.5);
        alpha *= p;
      }
      gl_FragColor = vec4(vColor.rgb, alpha);
    }
  `;

  const POINT_VS = `
    attribute vec3 aPos;
    attribute float aSize;
    attribute vec4 aColor;
    uniform mat4 uVP;
    uniform float uDpr;
    varying vec4 vColor;
    void main() {
      vColor = aColor;
      vec4 clip = uVP * vec4(aPos, 1.0);
      gl_Position = clip;
      gl_PointSize = clamp((aSize * uDpr * 180.0) / max(clip.w, 1.0), 1.5, 42.0);
    }
  `;

  const POINT_FS = `
    precision mediump float;
    varying vec4 vColor;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float d = length(c) * 2.0;
      if (d > 1.0) discard;
      float soft = pow(1.0 - d, 1.8);
      gl_FragColor = vec4(vColor.rgb, vColor.a * soft);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  // ---------------- Geometry Builder ----------------
  class MeshBuilder {
    constructor(hasNormals = true) {
      this.hasNormals = hasNormals;
      this.data = [];
    }

    clear() {
      this.data.length = 0;
    }

    pushVertex(x, y, z, nx, ny, nz, r, g, b, a = 1) {
      if (this.hasNormals) {
        this.data.push(x, y, z, nx, ny, nz, r, g, b, a);
      } else {
        this.data.push(x, y, z, r, g, b, a);
      }
    }

    addTri(p1, p2, p3, c1, c2 = c1, c3 = c1, customN = null) {
      let nx = 0, ny = 1, nz = 0;
      if (this.hasNormals) {
        if (customN) {
          nx = customN[0]; ny = customN[1]; nz = customN[2];
        } else {
          const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2];
          const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
          const n = vec3Norm([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
          nx = n[0]; ny = n[1]; nz = n[2];
        }
      }
      this.pushVertex(p1[0], p1[1], p1[2], nx, ny, nz, c1[0], c1[1], c1[2], c1[3] ?? 1);
      this.pushVertex(p2[0], p2[1], p2[2], nx, ny, nz, c2[0], c2[1], c2[2], c2[3] ?? 1);
      this.pushVertex(p3[0], p3[1], p3[2], nx, ny, nz, c3[0], c3[1], c3[2], c3[3] ?? 1);
    }

    addQuad(p1, p2, p3, p4, c1, c2 = c1, c3 = c1, c4 = c1, customN = null) {
      this.addTri(p1, p2, p3, c1, c2, c3, customN);
      this.addTri(p1, p3, p4, c1, c3, c4, customN);
    }

    addBox(cx, cy, cz, w, h, d, color, topColor = color) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const x0 = cx - hw, x1 = cx + hw;
      const y0 = cy - hh, y1 = cy + hh;
      const z0 = cz - hd, z1 = cz + hd;
      const shadeSide = [color[0] * 0.88, color[1] * 0.88, color[2] * 0.88, color[3] ?? 1];
      // Top
      this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], topColor, topColor, topColor, topColor, [0, 1, 0]);
      // Front (+Z)
      this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], shadeSide, shadeSide, color, color, [0, 0, 1]);
      // Back (-Z)
      this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], shadeSide, shadeSide, color, color, [0, 0, -1]);
      // Right (+X)
      this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], shadeSide, shadeSide, color, color, [1, 0, 0]);
      // Left (-X)
      this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], shadeSide, shadeSide, color, color, [-1, 0, 0]);
    }

    addPyramidRoof(cx, baseY, cz, w, h, d, color) {
      const hw = w * 0.5, hd = d * 0.5;
      const apex = [cx, baseY + h, cz];
      const p0 = [cx - hw, baseY, cz + hd];
      const p1 = [cx + hw, baseY, cz + hd];
      const p2 = [cx + hw, baseY, cz - hd];
      const p3 = [cx - hw, baseY, cz - hd];
      this.addTri(p0, p1, apex, color);
      this.addTri(p1, p2, apex, color);
      this.addTri(p2, p3, apex, color);
      this.addTri(p3, p0, apex, color);
    }

    addCylinder(cx, baseY, cz, rBot, rTop, h, segs, color) {
      const y0 = baseY, y1 = baseY + h;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const p0 = [cx + c0 * rBot, y0, cz + s0 * rBot];
        const p1 = [cx + c1 * rBot, y0, cz + s1 * rBot];
        const p2 = [cx + c1 * rTop, y1, cz + s1 * rTop];
        const p3 = [cx + c0 * rTop, y1, cz + s0 * rTop];
        this.addQuad(p0, p1, p2, p3, color);
        if (rTop > 0.001) {
          this.addTri([cx, y1, cz], p3, p2, color, color, color, [0, 1, 0]);
        }
      }
    }

    addRing(cx, y, cz, rInner, rOuter, segs, color) {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * rInner, y, cz + Math.sin(a0) * rInner];
        const p1 = [cx + Math.cos(a0) * rOuter, y, cz + Math.sin(a0) * rOuter];
        const p2 = [cx + Math.cos(a1) * rOuter, y, cz + Math.sin(a1) * rOuter];
        const p3 = [cx + Math.cos(a1) * rInner, y, cz + Math.sin(a1) * rInner];
        this.addQuad(p0, p1, p2, p3, color, color, color, color, [0, 1, 0]);
      }
    }

    // Smooth curved polyline ribbon lying slightly above terrain or arcing in air
    addPolylineRibbon(points, halfWidth, colorStart, colorEnd = colorStart, upY = 0) {
      if (points.length < 2) return;
      const n = points.length;
      for (let i = 0; i < n - 1; i++) {
        const t0 = i / (n - 1);
        const t1 = (i + 1) / (n - 1);
        const a = points[i];
        const b = points[i + 1];
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dz) || 1;
        const px = (-dz / len) * halfWidth;
        const pz = (dx / len) * halfWidth;

        const c0 = [
          colorStart[0] + (colorEnd[0] - colorStart[0]) * t0,
          colorStart[1] + (colorEnd[1] - colorStart[1]) * t0,
          colorStart[2] + (colorEnd[2] - colorStart[2]) * t0,
          (colorStart[3] ?? 1) + ((colorEnd[3] ?? 1) - (colorStart[3] ?? 1)) * t0
        ];
        const c1 = [
          colorStart[0] + (colorEnd[0] - colorStart[0]) * t1,
          colorStart[1] + (colorEnd[1] - colorStart[1]) * t1,
          colorStart[2] + (colorEnd[2] - colorStart[2]) * t1,
          (colorStart[3] ?? 1) + ((colorEnd[3] ?? 1) - (colorStart[3] ?? 1)) * t1
        ];
        this.addQuad(
          [a[0] - px, a[1] + upY, a[2] - pz],
          [a[0] + px, a[1] + upY, a[2] + pz],
          [b[0] + px, b[1] + upY, b[2] + pz],
          [b[0] - px, b[1] + upY, b[2] - pz],
          c0, c0, c1, c1,
          [0, 1, 0]
        );
      }
    }

    addArrowHead(x, y, z, dirX, dirZ, size, color) {
      const len = Math.hypot(dirX, dirZ) || 1;
      const fx = dirX / len, fz = dirZ / len;
      const rx = -fz, rz = fx;
      const tip = [x + fx * size * 1.4, y + 0.04, z + fz * size * 1.4];
      const l = [x - fx * size * 0.5 - rx * size * 0.85, y + 0.02, z - fz * size * 0.5 - rz * size * 0.85];
      const r = [x - fx * size * 0.5 + rx * size * 0.85, y + 0.02, z - fz * size * 0.5 + rz * size * 0.85];
      this.addTri(tip, l, r, color, color, color, [0, 1, 0]);
    }

    toFloat32() {
      return new Float32Array(this.data);
    }

    get vertexCount() {
      return this.data.length / (this.hasNormals ? 10 : 7);
    }
  }

  // ---------------- Orbit Camera ----------------
  class OrbitCamera {
    constructor() {
      this.yaw = 0.08;
      this.pitch = 0.68;
      this.dist = 25;
      this.tx = 0;
      this.tz = 0.5;
      this.ty = 0;

      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this.targetDist = this.dist;
      this.targetTx = this.tx;
      this.targetTz = this.tz;
      this.targetTy = this.ty;
    }

    flyTo(opts) {
      if (opts.yaw !== undefined) this.targetYaw = opts.yaw;
      if (opts.pitch !== undefined) this.targetPitch = Math.max(0.18, Math.min(1.42, opts.pitch));
      if (opts.dist !== undefined) this.targetDist = Math.max(7.5, Math.min(42, opts.dist));
      if (opts.tx !== undefined) this.targetTx = opts.tx;
      if (opts.tz !== undefined) this.targetTz = opts.tz;
      if (opts.ty !== undefined) this.targetTy = opts.ty;
    }

    update(dt) {
      const k = 1 - Math.exp(-Math.min(dt, 0.08) * 6.5);
      this.yaw += (this.targetYaw - this.yaw) * k;
      this.pitch += (this.targetPitch - this.pitch) * k;
      this.dist += (this.targetDist - this.dist) * k;
      this.tx += (this.targetTx - this.tx) * k;
      this.ty += (this.targetTy - this.ty) * k;
      this.tz += (this.targetTz - this.tz) * k;
    }

    getEye() {
      const cp = Math.cos(this.pitch);
      return [
        this.tx + Math.sin(this.yaw) * cp * this.dist,
        this.ty + Math.sin(this.pitch) * this.dist,
        this.tz + Math.cos(this.yaw) * cp * this.dist
      ];
    }

    getVP(aspect) {
      const eye = this.getEye();
      const view = mat4LookAt(eye, [this.tx, this.ty, this.tz], [0, 1, 0]);
      const proj = mat4Perspective((44 * Math.PI) / 180, aspect, 0.4, 140);
      return { vp: mat4Multiply(proj, view), eye };
    }
  }

  // ---------------- WebGL Renderer ----------------
  function createRenderer(canvas) {
    const gl =
      canvas.getContext("webgl", { antialias: true, alpha: false, powerPreference: "high-performance" }) ||
      canvas.getContext("experimental-webgl", { antialias: true, alpha: false });
    if (!gl) return null;

    const litProg = createProgram(gl, LIT_VS, LIT_FS);
    const flatProg = createProgram(gl, FLAT_VS, FLAT_FS);
    const pointProg = createProgram(gl, POINT_VS, POINT_FS);
    if (!litProg || !flatProg || !pointProg) return null;

    const litLoc = {
      aPos: gl.getAttribLocation(litProg, "aPos"),
      aNorm: gl.getAttribLocation(litProg, "aNorm"),
      aColor: gl.getAttribLocation(litProg, "aColor"),
      uVP: gl.getUniformLocation(litProg, "uVP"),
      uCamPos: gl.getUniformLocation(litProg, "uCamPos"),
      uSunDir: gl.getUniformLocation(litProg, "uSunDir"),
      uFogColor: gl.getUniformLocation(litProg, "uFogColor"),
      uFogStart: gl.getUniformLocation(litProg, "uFogStart"),
      uFogEnd: gl.getUniformLocation(litProg, "uFogEnd"),
      uContour: gl.getUniformLocation(litProg, "uContour"),
      uTime: gl.getUniformLocation(litProg, "uTime")
    };

    const flatLoc = {
      aPos: gl.getAttribLocation(flatProg, "aPos"),
      aColor: gl.getAttribLocation(flatProg, "aColor"),
      uVP: gl.getUniformLocation(flatProg, "uVP"),
      uTime: gl.getUniformLocation(flatProg, "uTime"),
      uPulse: gl.getUniformLocation(flatProg, "uPulse")
    };

    const pointLoc = {
      aPos: gl.getAttribLocation(pointProg, "aPos"),
      aSize: gl.getAttribLocation(pointProg, "aSize"),
      aColor: gl.getAttribLocation(pointProg, "aColor"),
      uVP: gl.getUniformLocation(pointProg, "uVP"),
      uDpr: gl.getUniformLocation(pointProg, "uDpr")
    };

    function createBuffer(floatArray, usage = gl.STATIC_DRAW) {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, floatArray, usage);
      return buf;
    }

    function updateBuffer(buf, floatArray) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, floatArray, gl.DYNAMIC_DRAW);
    }

    function setEnabledAttribs(enabledList) {
      const set = new Set(enabledList.filter((x) => x >= 0));
      for (let i = 0; i < 4; i++) {
        if (set.has(i)) gl.enableVertexAttribArray(i);
        else gl.disableVertexAttribArray(i);
      }
    }

    function drawLit(buf, vertexCount, vp, eye, opts = {}) {
      if (!vertexCount) return;
      gl.useProgram(litProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = 10 * 4;
      setEnabledAttribs([litLoc.aPos, litLoc.aNorm, litLoc.aColor]);
      gl.vertexAttribPointer(litLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(litLoc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.vertexAttribPointer(litLoc.aColor, 4, gl.FLOAT, false, stride, 6 * 4);

      gl.uniformMatrix4fv(litLoc.uVP, false, vp);
      gl.uniform3fv(litLoc.uCamPos, eye);
      gl.uniform3fv(litLoc.uSunDir, opts.sunDir || [0.45, 0.85, 0.4]);
      gl.uniform3fv(litLoc.uFogColor, opts.fogColor || [0.048, 0.068, 0.088]);
      gl.uniform1f(litLoc.uFogStart, opts.fogStart ?? 24.0);
      gl.uniform1f(litLoc.uFogEnd, opts.fogEnd ?? 68.0);
      gl.uniform1f(litLoc.uContour, opts.contour ? 1.0 : 0.0);
      gl.uniform1f(litLoc.uTime, opts.time ?? 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    }

    function drawFlat(buf, vertexCount, vp, opts = {}) {
      if (!vertexCount) return;
      gl.useProgram(flatProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = 7 * 4;
      setEnabledAttribs([flatLoc.aPos, flatLoc.aColor]);
      gl.vertexAttribPointer(flatLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(flatLoc.aColor, 4, gl.FLOAT, false, stride, 3 * 4);

      gl.uniformMatrix4fv(flatLoc.uVP, false, vp);
      gl.uniform1f(flatLoc.uTime, opts.time ?? 0.0);
      gl.uniform1f(flatLoc.uPulse, opts.pulse ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    }

    function drawPoints(buf, count, vp, dpr) {
      if (!count) return;
      gl.useProgram(pointProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = 8 * 4;
      setEnabledAttribs([pointLoc.aPos, pointLoc.aSize, pointLoc.aColor]);
      gl.vertexAttribPointer(pointLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(pointLoc.aSize, 1, gl.FLOAT, false, stride, 3 * 4);
      gl.vertexAttribPointer(pointLoc.aColor, 4, gl.FLOAT, false, stride, 4 * 4);

      gl.uniformMatrix4fv(pointLoc.uVP, false, vp);
      gl.uniform1f(pointLoc.uDpr, dpr);
      gl.drawArrays(gl.POINTS, 0, count);
    }

    return {
      gl,
      createBuffer,
      updateBuffer,
      drawLit,
      drawFlat,
      drawPoints
    };
  }

  return {
    MeshBuilder,
    OrbitCamera,
    createRenderer,
    projectToScreen
  };
})();
