/**
 * AAA 60fps WebGL + GLSL 3D GPU Card Shuffle VFX Engine (52 Real Bendable 3D Cards + Additive Gold Sparks)
 * Strictly GLSL ES 1.00 / Windows ANGLE D3D11 compliant.
 *
 * 6-Act Cinematic Choreography:
 *   1. Royal Summon & Dual-Stack Rise from Acrylic Shoes
 *   2. Vegas Riffle Bend & Rapid Alternating Interleave (real GPU card bending)
 *   3. Grand 3D Waterfall Bridge Cascade (metallic gold foil specular glints)
 *   4. Imperial Dragon Spiral Ribbon & 360° 3D Orbital Fan
 *   5. Casino Cut & Golden Shockwave Slam
 *   6. Twin Stream Glide into Left & Right Crystal Shoes
 */
(function (global) {
  const CARD_VS = `
    attribute vec3 aPos;   // x in [-0.5, 0.5], y in [-0.5, 0.5], z = 0
    attribute vec2 aUv;

    uniform mat4 uProj;
    uniform mat4 uModel;
    uniform float uBend;      // Parabolic card flex along local X
    uniform float uTwist;     // Subtle ribbon twist along local Y
    uniform vec2 uSize;       // Card world width, height

    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;

    void main() {
      vUv = aUv;
      float lx = aPos.x * uSize.x;
      float ly = aPos.y * uSize.y;

      // Real physical card curvature (riffle flex & bridge arch)
      float bendZ = uBend * (aPos.x * aPos.x - 0.25) * uSize.x;
      float twistZ = uTwist * aPos.x * aPos.y * uSize.x;

      vec3 localPos = vec3(lx, ly, bendZ + twistZ);

      // Analytical surface normal of curved card for metallic specular lighting
      float dZdX = 2.0 * uBend * aPos.x + uTwist * aPos.y;
      float dZdY = uTwist * aPos.x;
      vec3 localNormal = normalize(vec3(-dZdX, -dZdY, 1.0));

      vec4 worldPos = uModel * vec4(localPos, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize((uModel * vec4(localNormal, 0.0)).xyz);

      gl_Position = uProj * worldPos;
    }
  `;

  const CARD_FS = `
    precision mediump float;

    uniform sampler2D uTex;
    uniform float uAlpha;
    uniform float uGoldFlash;

    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;

    void main() {
      vec4 texCol = texture2D(uTex, vUv);
      if (texCol.a < 0.05) discard;

      // Double-sided normal so back & front faces both catch chandelier light cleanly
      vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
      vec3 V = normalize(vec3(0.0, 0.2, 8.0) - vWorldPos);

      // Primary warm overhead chandelier light + secondary rim light
      vec3 L1 = normalize(vec3(0.25, 0.85, 0.95));
      vec3 L2 = normalize(vec3(-0.75, 0.4, 0.55));

      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0);

      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      float spec1 = pow(max(dot(N, H1), 0.0), 28.0);
      float spec2 = pow(max(dot(N, H2), 0.0), 18.0);

      // Gold foil highlights on ornate card edges & emblems
      vec3 goldColor = vec3(1.0, 0.87, 0.48);
      vec3 lit = texCol.rgb * (0.48 + 0.58 * diff1 + 0.22 * diff2);
      lit += goldColor * (spec1 * 0.62 + spec2 * 0.26 + uGoldFlash * 0.28);

      // Subtle crisp rim sheen at glancing angles
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      lit += goldColor * fresnel * 0.24;

      gl_FragColor = vec4(lit, texCol.a * uAlpha);
    }
  `;

  const SPARK_VS = `
    attribute vec3 aPos;
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;

    uniform mat4 uProj;
    uniform float uDpr;

    varying float vAlpha;
    varying vec3 vColor;

    void main() {
      vAlpha = aAlpha;
      vColor = aColor;
      vec4 clip = uProj * vec4(aPos, 1.0);
      gl_Position = clip;
      gl_PointSize = max(1.0, (aSize * uDpr * 6.0) / max(1.0, clip.w));
    }
  `;

  const SPARK_FS = `
    precision mediump float;

    varying float vAlpha;
    varying vec3 vColor;

    void main() {
      vec2 d = gl_PointCoord - vec2(0.5);
      float r = length(d) * 2.0;
      if (r > 1.0) discard;
      float core = exp(-r * r * 3.8);
      float halo = (1.0 - r) * (1.0 - r);
      float a = (core * 0.85 + halo * 0.45) * vAlpha;
      gl_FragColor = vec4(vColor * (1.0 + core * 0.6), a);
    }
  `;

  // ===== Fast Minimal 3D Matrix Math =====
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0,
    ]);
  }

  function mat4FromTRS(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    const cx = Math.cos(rx), sxr = Math.sin(rx);
    const cy = Math.cos(ry), syr = Math.sin(ry);
    const cz = Math.cos(rz), szr = Math.sin(rz);

    // Rotation Z * Y * X
    const r00 = cz * cy;
    const r01 = cz * syr * sxr - szr * cx;
    const r02 = cz * syr * cx + szr * sxr;

    const r10 = szr * cy;
    const r11 = szr * syr * sxr + cz * cx;
    const r12 = szr * syr * cx - cz * sxr;

    const r20 = -syr;
    const r21 = cy * sxr;
    const r22 = cy * cx;

    return new Float32Array([
      r00 * sx, r10 * sx, r20 * sx, 0,
      r01 * sy, r11 * sy, r21 * sy, 0,
      r02 * sz, r12 * sz, r22 * sz, 0,
      tx, ty, tz, 1,
    ]);
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutBack(t) {
    t = clamp01(t);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  /**
   * Generate crisp procedural 256x384 luxury gilded casino card back textures
   */
  function createLuxuryCardTexture(gl, theme) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext('2d');

    // Rounded luxury white-ivory border
    const r = 20;
    ctx.clearRect(0, 0, 256, 384);
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(256 - r, 0); ctx.quadraticCurveTo(256, 0, 256, r);
    ctx.lineTo(256, 384 - r); ctx.quadraticCurveTo(256, 384, 256 - r, 384);
    ctx.lineTo(r, 384); ctx.quadraticCurveTo(0, 384, 0, 384 - r);
    ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.save();
    ctx.clip();

    // Ivory outer stock
    const stockGrad = ctx.createLinearGradient(0, 0, 256, 384);
    stockGrad.addColorStop(0, '#fffdf6');
    stockGrad.addColorStop(1, '#ede2c8');
    ctx.fillStyle = stockGrad;
    ctx.fillRect(0, 0, 256, 384);

    // Rich jewel inner field
    const pad = 14;
    const innerGrad = ctx.createRadialGradient(128, 192, 18, 128, 192, 220);
    if (theme === 'blue') {
      innerGrad.addColorStop(0, '#2c72f5');
      innerGrad.addColorStop(0.55, '#123699');
      innerGrad.addColorStop(1, '#071440');
    } else {
      innerGrad.addColorStop(0, '#e62238');
      innerGrad.addColorStop(0.55, '#8c0c1c');
      innerGrad.addColorStop(1, '#3b030a');
    }
    ctx.fillStyle = innerGrad;
    ctx.fillRect(pad, pad, 256 - pad * 2, 384 - pad * 2);

    // Delicate gold diamond guilloche lattice
    ctx.strokeStyle = 'rgba(255, 222, 130, 0.28)';
    ctx.lineWidth = 1.4;
    for (let i = -384; i < 640; i += 18) {
      ctx.beginPath(); ctx.moveTo(i, pad); ctx.lineTo(i + 360, 384 - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + 360, pad); ctx.lineTo(i, 384 - pad); ctx.stroke();
    }

    // Double 24k metallic gold inner filigree frame
    const goldGrad = ctx.createLinearGradient(0, 0, 256, 384);
    goldGrad.addColorStop(0, '#fff4be');
    goldGrad.addColorStop(0.5, '#e8ac35');
    goldGrad.addColorStop(1, '#fff0ad');
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 4;
    ctx.strokeRect(pad + 5, pad + 5, 256 - (pad + 5) * 2, 384 - (pad + 5) * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad + 13, pad + 13, 256 - (pad + 13) * 2, 384 - (pad + 13) * 2);

    // Corner gold diamonds
    const corners = [[36, 36], [220, 36], [36, 348], [220, 348]];
    ctx.fillStyle = '#ffe58f';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Ornate Center Imperial Medallion
    ctx.beginPath();
    ctx.ellipse(128, 192, 54, 72, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 4, 8, 0.55)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = goldGrad;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(128, 192, 44, 62, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.72)';
    ctx.stroke();

    // Gold Crown + Royal Spade Center Crest
    ctx.fillStyle = '#fff0a8';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♛', 128, 162);
    ctx.font = 'bold 50px Georgia, serif';
    ctx.fillStyle = '#ffd562';
    ctx.fillText(theme === 'blue' ? '♠' : '♦', 128, 212);

    ctx.restore();

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    return tex;
  }

  class Shuffle3DEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ready = false;
      this.running = false;
      this.sparks = [];
      this.maxSparks = 420;
      this._initGL();
    }

    _compile(gl, type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('Shuffle3D shader error:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    }

    _link(gl, vsSrc, fsSrc) {
      const vs = this._compile(gl, gl.VERTEX_SHADER, vsSrc);
      const fs = this._compile(gl, gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      return p;
    }

    _initGL() {
      const gl =
        this.canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) ||
        this.canvas.getContext('experimental-webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
      if (!gl) return;

      this.cardProg = this._link(gl, CARD_VS, CARD_FS);
      this.sparkProg = this._link(gl, SPARK_VS, SPARK_FS);
      if (!this.cardProg || !this.sparkProg) return;

      this.gl = gl;

      // Build subdivided 10x2 bendable card mesh (smooth curved silhouette!)
      const segX = 10, segY = 2;
      const pos = [], uv = [], idx = [];
      for (let r = 0; r <= segY; r++) {
        const v = r / segY;
        const y = 0.5 - v;
        for (let c = 0; c <= segX; c++) {
          const u = c / segX;
          const x = u - 0.5;
          pos.push(x, y, 0);
          uv.push(u, v);
        }
      }
      for (let r = 0; r < segY; r++) {
        for (let c = 0; c < segX; c++) {
          const i0 = r * (segX + 1) + c;
          const i1 = i0 + 1;
          const i2 = i0 + (segX + 1);
          const i3 = i2 + 1;
          idx.push(i0, i2, i1, i1, i2, i3);
        }
      }

      this.cardIdxCount = idx.length;
      this.cardPosBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cardPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);

      this.cardUvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cardUvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);

      this.cardIdxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cardIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

      // Card uniforms & attribs
      this.cu = {
        aPos: gl.getAttribLocation(this.cardProg, 'aPos'),
        aUv: gl.getAttribLocation(this.cardProg, 'aUv'),
        uProj: gl.getUniformLocation(this.cardProg, 'uProj'),
        uModel: gl.getUniformLocation(this.cardProg, 'uModel'),
        uBend: gl.getUniformLocation(this.cardProg, 'uBend'),
        uTwist: gl.getUniformLocation(this.cardProg, 'uTwist'),
        uSize: gl.getUniformLocation(this.cardProg, 'uSize'),
        uTex: gl.getUniformLocation(this.cardProg, 'uTex'),
        uAlpha: gl.getUniformLocation(this.cardProg, 'uAlpha'),
        uGoldFlash: gl.getUniformLocation(this.cardProg, 'uGoldFlash'),
      };

      // Spark dynamic interleaved buffer: x,y,z, size, alpha, r,g,b (8 floats)
      this.sparkData = new Float32Array(this.maxSparks * 8);
      this.sparkBuf = gl.createBuffer();
      this.su = {
        aPos: gl.getAttribLocation(this.sparkProg, 'aPos'),
        aSize: gl.getAttribLocation(this.sparkProg, 'aSize'),
        aAlpha: gl.getAttribLocation(this.sparkProg, 'aAlpha'),
        aColor: gl.getAttribLocation(this.sparkProg, 'aColor'),
        uProj: gl.getUniformLocation(this.sparkProg, 'uProj'),
        uDpr: gl.getUniformLocation(this.sparkProg, 'uDpr'),
      };

      // Procedural Luxury Card Back Textures
      this.texRed = createLuxuryCardTexture(gl, 'red');
      this.texBlue = createLuxuryCardTexture(gl, 'blue');

      this.ready = true;
    }

    _spawnSpark(x, y, z, vx, vy, vz, size, r, g, b, life = 0.8) {
      if (this.sparks.length >= this.maxSparks) this.sparks.shift();
      this.sparks.push({ x, y, z, vx, vy, vz, size, r, g, b, life, maxLife: life });
    }

    _burstRing(cx, cy, cz, count, speed, isGold = true) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
        const sp = speed * (0.65 + Math.random() * 0.65);
        const col = isGold
          ? [1.0, 0.85 + Math.random() * 0.14, 0.35 + Math.random() * 0.3]
          : [1.0, 0.45, 0.55];
        this._spawnSpark(
          cx, cy, cz,
          Math.cos(a) * sp,
          Math.sin(a) * sp * 0.65 + (Math.random() - 0.3) * 0.7,
          (Math.random() - 0.5) * 1.4,
          12 + Math.random() * 14,
          col[0], col[1], col[2],
          0.55 + Math.random() * 0.45
        );
      }
    }

    /**
     * Run the full 6-Act 3D GPU Card Shuffle Show!
     * Returns a Promise that resolves when cards finish gliding into both acrylic shoes.
     */
    play({ turbo = false, onAct = null } = {}) {
      if (!this.ready || this.running) {
        return Promise.resolve();
      }
      this.running = true;
      this.sparks = [];

      const canvas = this.canvas;
      const gl = this.gl;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const resize = () => {
        canvas.width = Math.round(window.innerWidth * dpr);
        canvas.height = Math.round(window.innerHeight * dpr);
      };
      resize();
      canvas.classList.remove('hidden');

      const totalDur = turbo ? 2.35 : 4.25; // seconds
      const numCards = 52;
      const startTime = performance.now();
      let prevTime = startTime;

      const firedActs = new Set();
      const fireAct = (id) => {
        if (firedActs.has(id)) return;
        firedActs.add(id);
        if (onAct) onAct(id);
      };

      return new Promise((resolve) => {
        const render = (now) => {
          const dt = Math.min(0.05, (now - prevTime) / 1000);
          prevTime = now;
          const elapsed = (now - startTime) / 1000;
          const u = clamp01(elapsed / totalDur); // Normalized timeline [0, 1]

          // Trigger synced sound / dealer cues at act transitions
          if (u >= 0.01) fireAct('summon');
          if (u >= 0.16) fireAct('riffle');
          if (u >= 0.37) fireAct('bridge');
          if (u >= 0.56) fireAct('spiral');
          if (u >= 0.77) fireAct('cut');
          if (u >= 0.88) fireAct('toShoes');

          // Camera projection — centered slightly above table felt in front of dealer's hands
          const aspect = canvas.width / Math.max(1, canvas.height);
          const proj = mat4Perspective(42 * Math.PI / 180, aspect, 0.1, 40.0);
          const baseZ = -6.6;
          const centerY = 0.08;

          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

          // Spawn act-specific 3D golden spark FX
          if (u >= 0.16 && u < 0.37 && Math.random() < 0.65) {
            this._spawnSpark(
              (Math.random() - 0.5) * 0.4, centerY + (Math.random() - 0.5) * 0.3, baseZ + 0.4,
              (Math.random() - 0.5) * 2.2, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.0,
              9 + Math.random() * 10, 1.0, 0.86, 0.42, 0.5
            );
          }
          if (u >= 0.37 && u < 0.40 && !firedActs.has('bridgeSpark')) {
            firedActs.add('bridgeSpark');
            this._burstRing(0, centerY + 0.4, baseZ + 0.4, 42, 2.8, true);
          }
          if (u >= 0.56 && u < 0.77) {
            // Swirling dragon spiral trail sparks
            for (let k = 0; k < 4; k++) {
              const ang = elapsed * 6.5 + k * (Math.PI / 2);
              const rad = 2.0 + Math.sin(elapsed * 4 + k) * 0.35;
              this._spawnSpark(
                Math.cos(ang) * rad,
                centerY + Math.sin(ang * 1.5) * 0.55,
                baseZ + Math.sin(ang) * 0.8,
                -Math.sin(ang) * 0.9, 0.4 + Math.random() * 0.5, Math.cos(ang) * 0.6,
                11 + Math.random() * 11, 1.0, 0.88, 0.45, 0.65
              );
            }
          }
          if (u >= 0.82 && !firedActs.has('slamSpark')) {
            firedActs.add('slamSpark');
            this._burstRing(0, centerY, baseZ + 0.6, 56, 3.6, true);
          }

          // ===== 1. Draw 52 Bendable 3D Playing Cards =====
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

          gl.useProgram(this.cardProg);
          gl.uniformMatrix4fv(this.cu.uProj, false, proj);
          gl.uniform2f(this.cu.uSize, 0.82, 1.20);
          gl.activeTexture(gl.TEXTURE0);
          gl.uniform1i(this.cu.uTex, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, this.cardPosBuf);
          gl.enableVertexAttribArray(this.cu.aPos);
          gl.vertexAttribPointer(this.cu.aPos, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, this.cardUvBuf);
          gl.enableVertexAttribArray(this.cu.aUv);
          gl.vertexAttribPointer(this.cu.aUv, 2, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cardIdxBuf);

          for (let i = 0; i < numCards; i++) {
            const isLeft = i % 2 === 0;
            const halfIdx = Math.floor(i / 2); // 0..25
            const halfNorm = halfIdx / 25;     // 0..1
            const fullNorm = i / (numCards - 1); // 0..1

            let x = 0, y = centerY, z = baseZ;
            let rx = 0.28, ry = 0, rz = 0;
            let bend = 0, twist = 0, alpha = 1.0, flash = 0.0;
            let scale = 1.0;

            if (u < 0.16) {
              // ACT 1: Summon & Split into two crisp floating stacks from Shoes
              const p = easeOutBack(clamp01((u - halfNorm * 0.03) / 0.13));
              const startX = isLeft ? -3.4 : 3.4;
              const startY = -0.35;
              const targetX = isLeft ? -1.18 : 1.18;
              const targetY = centerY - 0.18 + halfIdx * 0.016;
              x = lerp(startX, targetX, p);
              y = lerp(startY, targetY, p);
              z = baseZ + lerp(-1.2, halfIdx * 0.014, p);
              rx = lerp(0.95, 0.42, p);
              ry = isLeft ? lerp(-0.6, 0.22, p) : lerp(0.6, -0.22, p);
              rz = isLeft ? lerp(-0.5, -0.14, p) : lerp(0.5, 0.14, p);
              alpha = clamp01(u / 0.05);
            } else if (u < 0.37) {
              // ACT 2: Vegas Riffle Bend & Alternating Interleave
              const actP = (u - 0.16) / 0.21;
              const triggerAt = halfNorm * 0.62 + (isLeft ? 0 : 0.02);
              const cardP = easeInOutCubic(clamp01((actP - triggerAt) / 0.36));

              const startX = isLeft ? -1.18 : 1.18;
              const endX = isLeft ? -0.22 : 0.22;
              const arcLift = Math.sin(cardP * Math.PI) * 0.42;

              x = lerp(startX, endX, cardP);
              y = centerY - 0.18 + i * 0.011 + arcLift;
              z = baseZ + i * 0.011 + Math.sin(cardP * Math.PI) * 0.35;
              rx = 0.42 - Math.sin(cardP * Math.PI) * 0.25;
              ry = isLeft ? lerp(0.22, 0.08, cardP) : lerp(-0.22, -0.08, cardP);
              rz = isLeft ? lerp(-0.14, -0.03, cardP) : lerp(0.14, 0.03, cardP);
              // Physical parabolic thumb-bend during riffle!
              bend = Math.sin(cardP * Math.PI) * (isLeft ? 0.58 : -0.58);
              flash = Math.sin(cardP * Math.PI) * 0.55;
            } else if (u < 0.56) {
              // ACT 3: Grand 3D Waterfall Bridge Cascade
              const actP = (u - 0.37) / 0.19;
              if (actP < 0.42) {
                // Flex upward into dramatic casino bridge arch
                const bp = easeOutCubic(actP / 0.42);
                const archT = (fullNorm * 2 - 1); // -1..1
                x = lerp(isLeft ? -0.22 : 0.22, archT * 0.68, bp);
                y = centerY - 0.18 + i * 0.011 + (1.0 - archT * archT) * 0.68 * bp;
                z = baseZ + 0.45 * bp + i * 0.008;
                rx = lerp(0.42, 0.12, bp);
                ry = archT * -0.45 * bp;
                rz = archT * -0.52 * bp;
                bend = -0.72 * bp;
                flash = 0.4 * bp;
              } else {
                // Silky waterfall drop ripple card by card!
                const wp = (actP - 0.42) / 0.58;
                const dropP = easeInOutCubic(clamp01((wp - fullNorm * 0.52) / 0.48));
                const archT = (fullNorm * 2 - 1);
                x = lerp(archT * 0.68, 0, dropP);
                y = lerp(centerY - 0.18 + i * 0.011 + (1.0 - archT * archT) * 0.68, centerY - 0.24 + i * 0.011, dropP);
                z = baseZ + lerp(0.45, 0.15, dropP) + i * 0.01;
                rx = lerp(0.12, 0.42, dropP);
                ry = lerp(archT * -0.45, 0, dropP);
                rz = lerp(archT * -0.52, 0, dropP);
                bend = lerp(-0.72, 0, dropP);
                flash = Math.sin(dropP * Math.PI) * 0.9;
              }
            } else if (u < 0.77) {
              // ACT 4: Imperial 3D Golden Dragon Double-Helix Spiral Ribbon & 360° Orbital Fan!
              const actP = (u - 0.56) / 0.21;
              const env = Math.sin(actP * Math.PI); // Smooth expand -> peak -> gather
              const smoothEnv = Math.pow(env, 0.62);

              const spiralAngle = fullNorm * Math.PI * 3.2 - actP * Math.PI * 3.4;
              const radiusX = 2.35 * smoothEnv;
              const radiusZ = 1.15 * smoothEnv;
              const waveY = Math.sin(spiralAngle * 1.5 + fullNorm * 4.0) * 0.68 * smoothEnv;

              x = Math.cos(spiralAngle) * radiusX;
              y = centerY + waveY + (1 - smoothEnv) * (-0.24 + i * 0.011);
              z = baseZ + Math.sin(spiralAngle) * radiusZ + 0.55 * smoothEnv;

              rx = lerp(0.42, Math.sin(spiralAngle) * 0.48, smoothEnv);
              ry = spiralAngle + Math.PI * 0.5 * smoothEnv;
              rz = Math.cos(spiralAngle) * 0.52 * smoothEnv;
              bend = 0.36 * Math.sin(spiralAngle) * smoothEnv;
              twist = 0.28 * smoothEnv;
              flash = (0.35 + 0.65 * Math.abs(Math.cos(spiralAngle))) * smoothEnv;
            } else if (u < 0.88) {
              // ACT 5: Sleek Casino One-Handed Cut & Golden Slam
              const actP = (u - 0.77) / 0.11;
              const isTopHalf = i >= 26;
              const cutP = Math.sin(clamp01(actP / 0.75) * Math.PI);
              const slamP = clamp01((actP - 0.68) / 0.32);

              const cutOffsetX = (isTopHalf ? 0.92 : -0.92) * cutP;
              const cutOffsetY = (isTopHalf ? 0.52 : -0.06) * cutP;
              const newOrder = isTopHalf ? i - 26 : i + 26;

              x = cutOffsetX;
              y = centerY - 0.22 + newOrder * 0.011 + cutOffsetY - Math.sin(slamP * Math.PI) * 0.14;
              z = baseZ + 0.35 + newOrder * 0.01;
              rx = 0.36;
              ry = cutP * (isTopHalf ? -0.35 : 0.35);
              rz = cutP * (isTopHalf ? 0.18 : -0.12);
              flash = slamP > 0 ? Math.sin(slamP * Math.PI) * 1.2 : 0.2;
            } else {
              // ACT 6: Twin Stream Glide cleanly into Left & Right Acrylic Shoes
              const actP = (u - 0.88) / 0.12;
              const flyP = easeInOutCubic(clamp01((actP - halfNorm * 0.32) / 0.68));
              const endX = isLeft ? -3.5 : 3.5;
              const endY = -0.32;

              x = lerp(0, endX, flyP);
              y = lerp(centerY - 0.22 + i * 0.011, endY, flyP) + Math.sin(flyP * Math.PI) * 0.45;
              z = baseZ + lerp(0.35, -1.1, flyP);
              rx = lerp(0.36, 0.95, flyP);
              ry = lerp(0, isLeft ? -0.65 : 0.65, flyP);
              rz = lerp(0, isLeft ? -0.55 : 0.55, flyP);
              scale = lerp(1.0, 0.62, flyP);
              alpha = 1.0 - clamp01((flyP - 0.72) / 0.28);
              flash = (1 - flyP) * 0.4;
            }

            if (alpha <= 0.01) continue;

            gl.bindTexture(gl.TEXTURE_2D, isLeft ? this.texBlue : this.texRed);
            const model = mat4FromTRS(x, y, z, rx, ry, rz, scale, scale, scale);
            gl.uniformMatrix4fv(this.cu.uModel, false, model);
            gl.uniform1f(this.cu.uBend, bend);
            gl.uniform1f(this.cu.uTwist, twist);
            gl.uniform1f(this.cu.uAlpha, alpha);
            gl.uniform1f(this.cu.uGoldFlash, flash);
            gl.drawElements(gl.TRIANGLES, this.cardIdxCount, gl.UNSIGNED_SHORT, 0);
          }

          // ===== 2. Update & Render Additive 3D Golden Sparks =====
          let activeSparks = 0;
          for (let i = this.sparks.length - 1; i >= 0; i--) {
            const p = this.sparks[i];
            p.life -= dt;
            if (p.life <= 0) {
              this.sparks.splice(i, 1);
              continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            p.vy -= 1.2 * dt; // Gentle gravity
            const a = clamp01(p.life / p.maxLife);
            const base = activeSparks * 8;
            this.sparkData[base] = p.x;
            this.sparkData[base + 1] = p.y;
            this.sparkData[base + 2] = p.z;
            this.sparkData[base + 3] = p.size * (0.45 + 0.55 * a);
            this.sparkData[base + 4] = a * (u > 0.92 ? (1 - (u - 0.92) / 0.08) : 1);
            this.sparkData[base + 5] = p.r;
            this.sparkData[base + 6] = p.g;
            this.sparkData[base + 7] = p.b;
            activeSparks++;
          }

          if (activeSparks > 0) {
            gl.disable(gl.DEPTH_TEST);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Pure additive golden glow!
            gl.useProgram(this.sparkProg);
            gl.uniformMatrix4fv(this.su.uProj, false, proj);
            gl.uniform1f(this.su.uDpr, dpr);

            gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuf);
            gl.bufferData(gl.ARRAY_BUFFER, this.sparkData.subarray(0, activeSparks * 8), gl.DYNAMIC_DRAW);

            const stride = 8 * 4;
            gl.enableVertexAttribArray(this.su.aPos);
            gl.vertexAttribPointer(this.su.aPos, 3, gl.FLOAT, false, stride, 0);
            gl.enableVertexAttribArray(this.su.aSize);
            gl.vertexAttribPointer(this.su.aSize, 1, gl.FLOAT, false, stride, 3 * 4);
            gl.enableVertexAttribArray(this.su.aAlpha);
            gl.vertexAttribPointer(this.su.aAlpha, 1, gl.FLOAT, false, stride, 4 * 4);
            gl.enableVertexAttribArray(this.su.aColor);
            gl.vertexAttribPointer(this.su.aColor, 3, gl.FLOAT, false, stride, 5 * 4);

            gl.drawArrays(gl.POINTS, 0, activeSparks);
          }

          if (elapsed < totalDur) {
            requestAnimationFrame(render);
          } else {
            gl.clear(gl.COLOR_BUFFER_BIT);
            canvas.classList.add('hidden');
            this.running = false;
            resolve();
          }
        };

        requestAnimationFrame(render);
      });
    }
  }

  global.Shuffle3DEngine = Shuffle3DEngine;
})(window);

