/**
 * Live2D-Style 60fps WebGL Mesh Deformation Rig for Royal Baccarat Dealer
 * Strictly GLSL ES 1.00 / Windows ANGLE D3D11 compliant (edge0 < edge1 on all smoothstep calls).
 * Deforms a high-density 32x44 UV triangle mesh of assets/dealer-v2.png on GPU:
 * - Organic chest breathing & shoulder rise
 * - Spring-damped head sway, tilt, and interactive cursor / deal-target look-at
 * - Secondary-motion flowing hair physics & dangling earring pendulum
 * - Dedicated outstretched hand/arm bone for shuffling & card dealing flicks
 * - Smooth parametric eye blinking & subtle speaking mouth/glow animation
 */
(function (global) {
  const VERTEX_SHADER_SRC = `
    attribute vec2 aPos;
    attribute vec2 aUv;

    uniform float uTime;
    uniform float uBreath;
    uniform float uHeadX;
    uniform float uHeadY;
    uniform float uHeadRot;
    uniform float uHairWave;
    uniform float uEarringSwing;
    uniform float uHandX;
    uniform float uHandY;
    uniform float uHandRot;
    uniform float uBodyX;
    uniform float uBodyY;
    uniform float uBodyRot;
    uniform float uBounce;

    varying vec2 vUv;

    // Safe inverse smoothstep (always passes edge0 < edge1 for Windows ANGLE/D3D11 safety)
    float invSmooth(float lo, float hi, float x) {
      return 1.0 - smoothstep(lo, hi, x);
    }

    vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
      float c = cos(angle);
      float s = sin(angle);
      vec2 d = p - pivot;
      return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    }

    float gauss(vec2 p, vec2 center, vec2 radius) {
      vec2 d = (p - center) / radius;
      return exp(-dot(d, d));
    }

    void main() {
      vUv = aUv;
      vec2 p = aPos;
      vec2 uv = aUv;

      // 1. Subtle chest & ribcage organic breathing
      float chestW = gauss(uv, vec2(0.54, 0.56), vec2(0.32, 0.22));
      p.y += uBreath * 0.018 * chestW;
      p.x += (uv.x - 0.52) * uBreath * 0.026 * chestW;

      // 2. Shoulder & upper torso gentle lift synced with breath
      float upperW = invSmooth(0.28, 0.92, uv.y);
      p.y += uBreath * 0.010 * upperW;

      // 3. Head tilt, nod & look-at around neck pivot
      float headW = invSmooth(0.25, 0.40, uv.y) * smoothstep(0.02, 0.18, uv.x) * invSmooth(0.62, 0.82, uv.x);
      vec2 neckPivot = vec2(-0.12, 0.32);
      vec2 headRotPos = rotateAround(p, neckPivot, uHeadRot * headW);
      p = mix(p, headRotPos, headW);
      p.x += uHeadX * 0.032 * headW;
      p.y += uHeadY * 0.028 * headW;

      // 4. Flowing hair secondary-motion spring wave (left wavy hair locks)
      float leftHairW = gauss(uv, vec2(0.18, 0.44), vec2(0.20, 0.27)) * invSmooth(0.58, 0.74, uv.y);
      float rightHairW = gauss(uv, vec2(0.62, 0.28), vec2(0.11, 0.14));
      float wave1 = sin(uTime * 2.1 + uv.y * 8.5) * 0.012 + uHairWave * 0.028;
      float wave2 = cos(uTime * 1.65 + uv.y * 6.0) * 0.006;
      p.x += wave1 * leftHairW + wave2 * rightHairW;
      p.y += wave2 * 0.7 * leftHairW;

      // 5. Red tassel earrings gentle pendulum swing
      float earL = gauss(uv, vec2(0.29, 0.295), vec2(0.045, 0.055));
      float earR = gauss(uv, vec2(0.57, 0.285), vec2(0.045, 0.055));
      p.x += uEarringSwing * 0.018 * (earL + earR);

      // 6. Dedicated outstretched dealing hand & forearm bone (uv ~ 0.24, 0.74)
      float handW = gauss(uv, vec2(0.24, 0.74), vec2(0.18, 0.14));
      vec2 wristPivot = vec2(-0.34, -0.44);
      vec2 handRotPos = rotateAround(p, wristPivot, uHandRot * handW);
      p = mix(p, handRotPos, handW);
      p.x += uHandX * 0.068 * handW;
      p.y += uHandY * 0.062 * handW;

      // 7. Full-body graceful waist sway & joyful bounce anchored at bottom waist
      float bodyWeight = invSmooth(0.08, 1.0, uv.y);
      vec2 waistPivot = vec2(0.0, -1.0);
      p = rotateAround(p, waistPivot, uBodyRot * bodyWeight);
      p.x += uBodyX * 0.045 * bodyWeight;
      p.y += (uBodyY * 0.035 + uBounce * 0.055) * bodyWeight;

      gl_Position = vec4(p, 0.0, 1.0);
    }
  `;

  const FRAGMENT_SHADER_SRC = `
    precision mediump float;

    uniform sampler2D uTex;
    uniform float uTime;
    uniform float uBlink;
    uniform float uTalk;
    uniform float uGlow;

    varying vec2 vUv;

    float invSmooth(float lo, float hi, float x) {
      return 1.0 - smoothstep(lo, hi, x);
    }

    void main() {
      vec2 uv = vUv;

      // Subtle speaking lip micro-animation around mouth (0.415, 0.282)
      vec2 mouthCenter = vec2(0.415, 0.282);
      vec2 md = (uv - mouthCenter) / vec2(0.045, 0.018);
      float mouthMask = exp(-dot(md, md));
      if (uTalk > 0.01 && mouthMask > 0.08) {
        float lowerLip = smoothstep(-0.2, 0.6, md.y);
        uv.y -= lowerLip * mouthMask * uTalk * 0.0042;
      }

      vec4 col = texture2D(uTex, uv);
      if (col.a < 0.01) discard;

      // Smooth parametric eye blinking over left & right eyes
      if (uBlink > 0.01) {
        vec2 leftEye = vec2(0.338, 0.200);
        vec2 rightEye = vec2(0.478, 0.193);

        vec2 ld = (uv - leftEye) / vec2(0.042, 0.0145 * max(0.08, uBlink));
        vec2 rd = (uv - rightEye) / vec2(0.042, 0.0145 * max(0.08, uBlink));

        float lMask = invSmooth(0.45, 1.15, length(ld)) * uBlink;
        float rMask = invSmooth(0.45, 1.15, length(rd)) * uBlink;
        float eyeMask = max(lMask, rMask);

        if (eyeMask > 0.01) {
          vec3 lidSkin = texture2D(uTex, uv - vec2(0.0, 0.017)).rgb * 0.94;
          float maxEyeY = max(ld.y, rd.y);
          float lashLine = smoothstep(0.35, 0.85, maxEyeY) * invSmooth(0.72, 1.15, maxEyeY);
          vec3 lidColor = mix(lidSkin, vec3(0.18, 0.09, 0.08), lashLine * 0.65);
          col.rgb = mix(col.rgb, lidColor, eyeMask * 0.94);
        }
      }

      // Warm imperial chandelier shimmer & win celebration aura
      float shimmer = 0.03 * sin(uTime * 2.2 - uv.y * 5.0) * (1.0 - uv.y * 0.4);
      vec3 goldTint = vec3(1.0, 0.86, 0.56);
      col.rgb += goldTint * max(0.0, shimmer + uGlow * 0.14);

      gl_FragColor = col;
    }
  `;

  function springStep(cur, vel, target, stiffness, damping, dt) {
    const force = (target - cur) * stiffness;
    vel = (vel + force * dt) * Math.exp(-damping * dt);
    cur += vel * dt;
    return [cur, vel];
  }

  class DealerLiveRig {
    constructor(canvas, fallbackImg, imageUrl) {
      this.canvas = canvas;
      this.fallbackImg = fallbackImg;
      this.imageUrl = imageUrl;
      this.gl = null;
      this.ready = false;
      this.usingFallback = false;

      // Spring physics targets & current states
      this.mouseX = 0;
      this.mouseY = 0;
      this.speaking = false;

      this.headX = 0; this.vHeadX = 0; this.tHeadX = 0;
      this.headY = 0; this.vHeadY = 0; this.tHeadY = 0;
      this.headRot = 0; this.vHeadRot = 0; this.tHeadRot = 0;

      this.handX = 0; this.vHandX = 0; this.tHandX = 0;
      this.handY = 0; this.vHandY = 0; this.tHandY = 0;
      this.handRot = 0; this.vHandRot = 0; this.tHandRot = 0;

      this.bodyX = 0; this.vBodyX = 0; this.tBodyX = 0;
      this.bodyY = 0; this.vBodyY = 0; this.tBodyY = 0;
      this.bodyRot = 0; this.vBodyRot = 0; this.tBodyRot = 0;
      this.bounce = 0; this.vBounce = 0; this.tBounce = 0;

      this.hairWave = 0; this.vHairWave = 0;
      this.glow = 0; this.tGlow = 0;

      // Blink timer
      this.nextBlinkAt = performance.now() + 2400;
      this.blinkDur = 170;

      // Active timed pose mode
      this.mode = 'idle';
      this.modeUntil = 0;

      this._initPointerTracking();
      this._loadTextureAndStart();
    }

    _activateFallback() {
      this.usingFallback = true;
      this.canvas.classList.add('hidden');
      if (this.fallbackImg) {
        this.fallbackImg.classList.remove('hidden');
      }
      this._lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _initPointerTracking() {
      window.addEventListener('pointermove', (e) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        this.mouseX = Math.max(-1, Math.min(1, nx));
        this.mouseY = Math.max(-1, Math.min(1, ny));
      }, { passive: true });
    }

    _loadTextureAndStart() {
      const img = new Image();
      img.onload = () => {
        this.canvas.width = 522;
        this.canvas.height = 780;
        let ok = false;
        try {
          ok = this._initWebGL(img);
        } catch (err) {
          console.warn('DealerLiveRig WebGL init fallback:', err);
          ok = false;
        }
        if (!ok) {
          this._activateFallback();
          return;
        }
        this.ready = true;
        this._lastTime = performance.now();
        requestAnimationFrame((t) => this._loop(t));
      };
      img.onerror = () => {
        this._activateFallback();
      };
      img.src = this.imageUrl;
    }

    _compileShader(gl, type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('DealerRig shader compile error:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    }

    _initWebGL(img) {
      const gl =
        this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true }) ||
        this.canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: false, antialias: true });
      if (!gl) return false;

      const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) return false;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('DealerRig link error:', gl.getProgramInfoLog(prog));
        return false;
      }

      gl.useProgram(prog);
      this.gl = gl;
      this.prog = prog;

      // Dense 32 x 44 triangle mesh for silky Live2D deformation
      const cols = 32;
      const rows = 44;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const y = 1.0 - v * 2.0;
        for (let c = 0; c <= cols; c++) {
          const u = c / cols;
          const x = u * 2.0 - 1.0;
          positions.push(x * 0.94, y * 0.96);
          uvs.push(u, v);
        }
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i0 = r * (cols + 1) + c;
          const i1 = i0 + 1;
          const i2 = i0 + (cols + 1);
          const i3 = i2 + 1;
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }

      this.indexCount = indices.length;

      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
      const aUv = gl.getAttribLocation(prog, 'aUv');
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

      // Upload transparent PNG texture on TEXTURE0
      gl.activeTexture(gl.TEXTURE0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

      const uNames = [
        'uTex', 'uTime', 'uBreath', 'uHeadX', 'uHeadY', 'uHeadRot',
        'uHairWave', 'uEarringSwing', 'uHandX', 'uHandY', 'uHandRot',
        'uBodyX', 'uBodyY', 'uBodyRot', 'uBounce', 'uBlink', 'uTalk', 'uGlow'
      ];
      this.u = {};
      for (const name of uNames) {
        this.u[name] = gl.getUniformLocation(prog, name);
      }
      gl.uniform1i(this.u.uTex, 0);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      return true;
    }

    // ===== Public Interactive Animation Triggers =====
    setSpeaking(flag) {
      this.speaking = Boolean(flag);
    }

    triggerNod() {
      this.mode = 'nod';
      this.modeUntil = performance.now() + 560;
      this.vHeadY -= 3.2;
      this.vHandY += 1.8;
    }

    triggerGiggle() {
      this.mode = 'giggle';
      this.modeUntil = performance.now() + 850;
      this.vBounce += 3.8;
      this.vHeadRot += 1.6;
      this.tGlow = 0.7;
      setTimeout(() => { this.tGlow = 0; }, 600);
    }

    triggerDeal(targetSide) {
      this.mode = targetSide === 'player' ? 'dealLeft' : 'dealRight';
      this.modeUntil = performance.now() + 480;
      const dir = targetSide === 'player' ? -1 : 1;
      this.vHandX += dir * 6.5;
      this.vHandY -= 4.2;
      this.vHandRot += dir * 2.4;
      this.vHeadX += dir * 2.6;
      this.vBodyRot += dir * 0.45;
    }

    triggerShuffle(durationMs = 2200) {
      this.mode = 'shuffle';
      this.modeUntil = performance.now() + durationMs;
      this.tGlow = 0.55;
      setTimeout(() => { this.tGlow = 0; }, durationMs);
    }

    triggerCelebrate(durationMs = 1350) {
      this.mode = 'celebrate';
      this.modeUntil = performance.now() + durationMs;
      this.vBounce += 6.2;
      this.vHandY += 5.0;
      this.tGlow = 1.0;
      setTimeout(() => { this.tGlow = 0; }, durationMs);
    }

    getPalmViewportPoint() {
      const targetEl = this.usingFallback && this.fallbackImg ? this.fallbackImg : this.canvas;
      const rect = targetEl.getBoundingClientRect();
      return {
        x: rect.left + rect.width * (0.25 + this.handX * 0.04),
        y: rect.top + rect.height * (0.72 - this.handY * 0.04),
      };
    }

    _loop(now) {
      const dt = Math.min(0.05, Math.max(0.004, (now - this._lastTime) / 1000));
      this._lastTime = now;
      const t = now / 1000;

      if (this.mode !== 'idle' && now > this.modeUntil) {
        this.mode = 'idle';
      }

      const breath = Math.sin(t * 1.75) * 0.5 + 0.5;
      const idleSway = Math.sin(t * 0.82);

      this.tHeadX = this.mouseX * 0.55 + idleSway * 0.18;
      this.tHeadY = -this.mouseY * 0.25 + Math.sin(t * 1.1) * 0.12;
      this.tHeadRot = this.mouseX * -0.045 + idleSway * 0.025;

      this.tHandX = idleSway * 0.22;
      this.tHandY = Math.sin(t * 1.75 - 0.5) * 0.22;
      this.tHandRot = Math.sin(t * 1.2) * 0.045;

      this.tBodyX = idleSway * 0.14;
      this.tBodyY = 0;
      this.tBodyRot = idleSway * 0.016;
      this.tBounce = 0;

      if (this.mode === 'nod') {
        this.tHeadY = -0.75;
        this.tHeadRot = -0.04;
        this.tHandY = 0.45;
      } else if (this.mode === 'dealLeft') {
        this.tHeadX = -0.95;
        this.tHeadY = -0.4;
        this.tHeadRot = 0.065;
        this.tHandX = -1.25;
        this.tHandY = -0.55;
        this.tHandRot = 0.18;
        this.tBodyRot = 0.045;
      } else if (this.mode === 'dealRight') {
        this.tHeadX = 0.95;
        this.tHeadY = -0.4;
        this.tHeadRot = -0.065;
        this.tHandX = 1.15;
        this.tHandY = -0.45;
        this.tHandRot = -0.16;
        this.tBodyRot = -0.045;
      } else if (this.mode === 'shuffle') {
        const beat = Math.sin(t * 11.5);
        const beat2 = Math.cos(t * 5.8);
        this.tHandX = beat * 0.9;
        this.tHandY = Math.abs(beat2) * 0.85 - 0.2;
        this.tHandRot = beat * 0.15;
        this.tHeadY = -0.45 + Math.abs(beat2) * 0.2;
        this.tHeadRot = beat2 * 0.05;
        this.tBodyX = beat2 * 0.35;
        this.tBodyRot = beat2 * 0.032;
      } else if (this.mode === 'celebrate') {
        const hop = Math.abs(Math.sin(t * 8.5));
        this.tBounce = hop * 1.15;
        this.tHeadRot = Math.sin(t * 7.0) * 0.085;
        this.tHandY = 0.85 + hop * 0.5;
        this.tHandRot = Math.sin(t * 9.0) * 0.14;
        this.tBodyRot = Math.sin(t * 6.0) * 0.04;
      } else if (this.mode === 'giggle') {
        this.tHeadRot = Math.sin(t * 11.0) * 0.095;
        this.tBounce = Math.abs(Math.sin(t * 9.0)) * 0.55;
        this.tHandY = 0.55;
      }

      [this.headX, this.vHeadX] = springStep(this.headX, this.vHeadX, this.tHeadX, 46, 8.5, dt);
      [this.headY, this.vHeadY] = springStep(this.headY, this.vHeadY, this.tHeadY, 48, 8.5, dt);
      [this.headRot, this.vHeadRot] = springStep(this.headRot, this.vHeadRot, this.tHeadRot, 44, 8.0, dt);

      [this.handX, this.vHandX] = springStep(this.handX, this.vHandX, this.tHandX, 62, 9.2, dt);
      [this.handY, this.vHandY] = springStep(this.handY, this.vHandY, this.tHandY, 62, 9.2, dt);
      [this.handRot, this.vHandRot] = springStep(this.handRot, this.vHandRot, this.tHandRot, 58, 9.0, dt);

      [this.bodyX, this.vBodyX] = springStep(this.bodyX, this.vBodyX, this.tBodyX, 28, 6.5, dt);
      [this.bodyY, this.vBodyY] = springStep(this.bodyY, this.vBodyY, this.tBodyY, 28, 6.5, dt);
      [this.bodyRot, this.vBodyRot] = springStep(this.bodyRot, this.vBodyRot, this.tBodyRot, 28, 6.5, dt);
      [this.bounce, this.vBounce] = springStep(this.bounce, this.vBounce, this.tBounce, 55, 7.2, dt);

      const hairTarget = -this.bodyX * 0.85 - this.headX * 0.45 + Math.sin(t * 1.4) * 0.25;
      [this.hairWave, this.vHairWave] = springStep(this.hairWave, this.vHairWave, hairTarget, 22, 4.2, dt);

      this.glow += (this.tGlow - this.glow) * Math.min(1, dt * 6);

      let blink = 0;
      if (now >= this.nextBlinkAt && now <= this.nextBlinkAt + this.blinkDur) {
        const p = (now - this.nextBlinkAt) / this.blinkDur;
        blink = Math.sin(p * Math.PI);
      } else if (now > this.nextBlinkAt + this.blinkDur) {
        this.nextBlinkAt = now + 2600 + Math.random() * 3400;
      }

      const talk = this.speaking ? (0.45 + 0.55 * Math.abs(Math.sin(t * 14.5) * Math.cos(t * 6.2))) : 0;
      const earringSwing = this.hairWave * 0.9 + Math.sin(t * 2.8) * 0.22;

      if (this.gl) {
        const gl = this.gl;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.uniform1f(this.u.uTime, t);
        gl.uniform1f(this.u.uBreath, breath);
        gl.uniform1f(this.u.uHeadX, this.headX);
        gl.uniform1f(this.u.uHeadY, this.headY);
        gl.uniform1f(this.u.uHeadRot, this.headRot);
        gl.uniform1f(this.u.uHairWave, this.hairWave);
        gl.uniform1f(this.u.uEarringSwing, earringSwing);
        gl.uniform1f(this.u.uHandX, this.handX);
        gl.uniform1f(this.u.uHandY, this.handY);
        gl.uniform1f(this.u.uHandRot, this.handRot);
        gl.uniform1f(this.u.uBodyX, this.bodyX);
        gl.uniform1f(this.u.uBodyY, this.bodyY);
        gl.uniform1f(this.u.uBodyRot, this.bodyRot);
        gl.uniform1f(this.u.uBounce, this.bounce);
        gl.uniform1f(this.u.uBlink, blink);
        gl.uniform1f(this.u.uTalk, talk);
        gl.uniform1f(this.u.uGlow, this.glow);

        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
      } else if (this.usingFallback && this.fallbackImg) {
        // Spring-driven smooth CSS transform fallback on <img> if WebGL is unavailable
        const tx = (this.bodyX * 10 + this.handX * 4).toFixed(2);
        const ty = (-this.bounce * 12 - breath * 3).toFixed(2);
        const rot = (this.bodyRot * 48 + this.headRot * 24).toFixed(2);
        const scY = (1 + breath * 0.018).toFixed(4);
        this.fallbackImg.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg) scaleY(${scY})`;
      }

      requestAnimationFrame((nextT) => this._loop(nextT));
    }
  }

  global.DealerLiveRig = DealerLiveRig;
})(window);
