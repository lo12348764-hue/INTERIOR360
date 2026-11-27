/* Простой self-hosted 360-вьюер для эквиректангулярных панорам (WebGL2, без зависимостей).
   Использование:
     const v = new PanoViewer(canvas, { onStatus });
     v.load("/images/panoramas/pano-forest-3584.jpg");
   Управление: тянуть мышью/пальцем, колесо или щипок — зум, двойной клик — сброс, стрелки — поворот.
*/
(function () {
  const VERT = `#version 300 es
  in vec2 pos;
  out vec2 vUV;
  void main() { vUV = pos; gl_Position = vec4(pos, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
  precision highp float;
  in vec2 vUV;
  uniform sampler2D tex;
  uniform float yaw, pitch, fov, aspect, exposure;
  out vec4 outColor;
  const float PI = 3.14159265358979;
  void main() {
    float tanF = tan(radians(fov) * 0.5);
    vec3 dir = normalize(vec3(vUV.x * tanF * aspect, vUV.y * tanF, -1.0));
    float cp = cos(pitch), sp = sin(pitch);
    vec3 d1 = vec3(dir.x, dir.y * cp - dir.z * sp, dir.y * sp + dir.z * cp);
    float cy = cos(yaw), sy = sin(yaw);
    vec3 d2 = vec3(d1.x * cy - d1.z * sy, d1.y, d1.x * sy + d1.z * cy);
    float lon = atan(d2.x, -d2.z);
    float lat = asin(clamp(d2.y, -1.0, 1.0));
    vec2 uv = vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI);
    vec3 srgb = texture(tex, uv).rgb;
    vec3 lin = pow(srgb, vec3(2.2)) * exposure;
    outColor = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
  }`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "shader error");
    }
    return sh;
  }

  class PanoViewer {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.options = options || {};
      this.yaw = 0;
      this.pitch = 0;
      this.fov = this.options.fov || 75;
      this.targetYaw = 0;
      this.targetPitch = 0;
      this.targetFov = this.fov;
      this.paused = false;
      this.dragging = false;
      this.texture = null;
      this.ready = false;
      this.currentSrc = null;

      const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
      if (!gl) {
        this.failed = true;
        this.status("nogl");
        return;
      }
      this.gl = gl;

      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        this.failed = true;
        this.status("nogl");
        return;
      }
      this.prog = prog;
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "pos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.uYaw = gl.getUniformLocation(prog, "yaw");
      this.uPitch = gl.getUniformLocation(prog, "pitch");
      this.uFov = gl.getUniformLocation(prog, "fov");
      this.uAspect = gl.getUniformLocation(prog, "aspect");
      this.uExposure = gl.getUniformLocation(prog, "exposure");
      this.exposure = 1;

      this.bindEvents();
      this.resize();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    status(state) {
      if (typeof this.options.onStatus === "function") this.options.onStatus(state);
    }

    resize() {
      if (!this.gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, w, h);
      this.aspect = w / h;
    }

    load(src) {
      if (!this.gl || this.failed) return;
      if (this.currentSrc === src) return;
      this.currentSrc = src;
      this.ready = false;
      this.status("loading");

      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(gl.getUniformLocation(this.prog, "tex"), 0);
        if (this.texture) gl.deleteTexture(this.texture);
        this.texture = tex;
        this.ready = true;
        this.status("ready");
      };
      img.onerror = () => this.status("error");
      img.src = src;
    }

    bindEvents() {
      const el = this.canvas;
      let lastX = 0, lastY = 0, pinchDist = 0;

      const start = (x, y) => { this.dragging = true; lastX = x; lastY = y; el.classList.add("is-dragging"); };
      const move = (x, y) => {
        if (!this.dragging) return;
        const dx = x - lastX, dy = y - lastY;
        lastX = x; lastY = y;
        const sensitivity = this.options.sensitivity || 1;
        const k = ((this.fov * Math.PI) / 180) / Math.max(1, this.canvas.clientHeight) * 0.75 * sensitivity;
        this.targetYaw -= dx * k;
        this.targetPitch = Math.max(-1.45, Math.min(1.45, this.targetPitch + dy * k));
      };
      const end = () => { this.dragging = false; el.classList.remove("is-dragging"); };

      el.addEventListener("pointerdown", (e) => {
        el.setPointerCapture?.(e.pointerId);
        start(e.clientX, e.clientY);
      });
      el.addEventListener("pointermove", (e) => {
        move(e.clientX, e.clientY);
      });
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
      el.addEventListener("pointerleave", end);

      el.addEventListener("wheel", (e) => {
        e.preventDefault();
        this.targetFov = Math.max(35, Math.min(105, this.targetFov + Math.sign(e.deltaY) * 4));
      }, { passive: false });

      el.addEventListener("dblclick", () => { this.targetFov = 75; });

      el.addEventListener("touchstart", (e) => {
        if (e.touches.length === 2) {
          pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        }
      }, { passive: true });

      el.addEventListener("touchmove", (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
          if (pinchDist) this.targetFov = Math.max(35, Math.min(105, this.targetFov + (pinchDist - d) * 0.15));
          pinchDist = d;
        }
      }, { passive: false });

      el.addEventListener("keydown", (e) => {
        const step = 0.12;
        if (e.key === "ArrowLeft") this.targetYaw += step;
        else if (e.key === "ArrowRight") this.targetYaw -= step;
        else if (e.key === "ArrowUp") this.targetPitch = Math.min(1.45, this.targetPitch + step);
        else if (e.key === "ArrowDown") this.targetPitch = Math.max(-1.45, this.targetPitch - step);
        else return;
        e.preventDefault();
      });

      window.addEventListener("resize", () => this.resize());
    }

    setExposure(ev) {
      this.exposure = Math.min(4, Math.max(0.2, Math.pow(2, Number(ev) || 0)));
    }

    setPaused(value) {
      this.paused = !!value;
    }

    resetView() {
      this.targetYaw = 0;
      this.targetPitch = 0;
      this.targetFov = this.options.fov || 75;
    }

    loop() {
      if (!this.gl) return;
      if (this.ready && !this.paused) {
        this.yaw += (this.targetYaw - this.yaw) * 0.18;
        this.pitch += (this.targetPitch - this.pitch) * 0.18;
        this.fov += (this.targetFov - this.fov) * 0.16;

        const gl = this.gl;
        this.resize();
        gl.uniform1f(this.uYaw, this.yaw);
        gl.uniform1f(this.uPitch, this.pitch);
        gl.uniform1f(this.uFov, this.fov);
        gl.uniform1f(this.uExposure, this.exposure || 1);
        gl.uniform1f(this.uAspect, this.aspect || 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      requestAnimationFrame(this.loop);
    }
  }

  window.PanoViewer = PanoViewer;
})();
