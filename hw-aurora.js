/*
 * Aurora Flow background for the On-Premise Infrastructure section (#hardware-infrastructure).
 * Plain-JS port of the Framer "Aurora Flow" WebGL2 component: glowing ribbons that twist,
 * plus a gentle swirl under the pointer. Falls back to the CSS gradient on .hw-aurora
 * when WebGL2 is unavailable; pauses off-screen; holds a still frame for reduced motion.
 */
(function () {
  'use strict';

  var host = document.querySelector('.hw-aurora');
  if (!host) return;
  var canvas = host.querySelector('canvas');
  if (!canvas) return;

  var CONFIG = {
    background: '#ffffff', // white: shader switches to its light ("paper") blend
    color1: '#4f7df0',     // mid blue
    color2: '#f7924a',     // brand orange
    speed: 0.7,            // 1 = Framer default (speed 50)
    size: 1.0,
    angle: -Math.PI,       // -180deg, Framer default
    hover: 1.0,
    reach: 240,            // px radius of the pointer swirl
    scale: 0.5,            // internal render resolution for the heavy pass
    ink: 0.85,             // white background only: max ribbon opacity (0-1)
    maxDpr: 2
  };

  var LAYERS = 84, TWIST = 1.25, DRAG = 0.18;

  var VERT = '#version 300 es\n' +
    'const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));\n' +
    'void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }\n';

  var FIELD = '#version 300 es\n' +
    'precision highp float;\n' +
    'uniform vec2 uRes; uniform float uTime; uniform vec3 uC1; uniform vec3 uC2;\n' +
    'uniform float uSize; uniform float uAngle; uniform vec2 uMouse; uniform float uOn;\n' +
    'uniform float uReach; uniform vec2 uVel;\n' +
    'out vec4 o;\n' +
    'const float LAYERS = ' + LAYERS.toFixed(1) + ';\n' +
    'const float TWIST = ' + TWIST.toFixed(3) + ';\n' +
    'const float DRAG = ' + DRAG.toFixed(3) + ';\n' +
    'const float GAIN = 0.62;\n' +
    'const vec2 CENTRE = vec2(-0.62, 0.24);\n' +
    'const float TILT = 0.6; const float ZOOM = 1.05; const float THETA = 2.13;\n' +
    'const float SHEAR = 0.963; const float SHRINK = 0.953;\n' +
    'const vec2 WARP_FREQ = vec2(0.42, 2.4); const vec2 WARP_AMP = vec2(0.13, 0.027);\n' +
    'const vec2 ASPECT = vec2(2.1, 0.17); const float OFFSET = 0.36;\n' +
    'const float GLOW = 0.0021; const float SOFT = 0.0019; const float FALLOFF = 0.37;\n' +
    'const float PHASE = 12.0; const float CYCLE = 0.16; const float HUE_TRAVEL = 2.0;\n' +
    'mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }\n' +
    'void main() {\n' +
    '  vec2 R = uRes;\n' +
    '  vec2 pos = (gl_FragCoord.xy - 0.5 * R) / R.y;\n' +
    '  vec2 d = pos - uMouse;\n' +
    '  float w = uOn * exp(-dot(d, d) / (uReach * uReach));\n' +
    '  if (w > 1e-4) pos = uMouse + rot(w * TWIST) * d * (1.0 - 0.3 * min(w, 1.0)) - uVel * min(w, 1.0) * DRAG;\n' +
    '  pos = rot(uAngle) * pos / uSize;\n' +
    '  float t = uTime * 0.49 + PHASE;\n' +
    '  float breath = (-sin(uTime * 0.735) + sin(uTime * 0.49 + 1.0)) * 0.25 + 0.5;\n' +
    '  vec2 u = rot(TILT) * ((pos - CENTRE) * (ZOOM - breath * 0.085));\n' +
    '  mat2 fold = mat2(cos(THETA), sin(THETA), -SHEAR, cos(THETA));\n' +
    '  vec3 col = vec3(0.0);\n' +
    '  for (float i = 1.0; i <= LAYERS; i += 1.0) {\n' +
    '    u.x -= sin(u.y * WARP_FREQ.x + t + i * 0.007) * WARP_AMP.x;\n' +
    '    u.y -= sin(u.x * WARP_FREQ.y - t + i * 0.02) * WARP_AMP.y;\n' +
    '    u = fold * u * SHRINK;\n' +
    '    vec2 q = (u - vec2(OFFSET + breath * 0.1, 0.0)) * ASPECT;\n' +
    '    float g = GLOW / (dot(q, q) + SOFT) * (0.25 + breath * 0.4);\n' +
    '    float r = length(u);\n' +
    '    float k = sin(i * CYCLE + t * 1.2 + r * HUE_TRAVEL) * 0.5 + 0.5;\n' +
    '    col += g * mix(uC1, uC2, k) * (0.62 + 0.5 * k) * exp2(-r * FALLOFF);\n' +
    '  }\n' +
    '  vec3 x = max(col * GAIN, 0.0);\n' +
    '  col = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);\n' +
    '  col = pow(clamp(col, 0.0, 1.0), vec3(0.85, 0.92, 0.98));\n' +
    '  col *= 1.0 - smoothstep(0.5, 1.6, length(pos)) * 0.07;\n' +
    '  o = vec4(col, 1.0);\n' +
    '}\n';

  var FINISH = '#version 300 es\n' +
    'precision highp float;\n' +
    'uniform sampler2D uField; uniform vec2 uRes; uniform float uTime; uniform vec3 uBg; uniform float uPaper;\n' +
    'out vec4 o;\n' +
    'float ign(vec2 p, float f) { p += 5.588238 * mod(f, 64.0); return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y)); }\n' +
    'void main() {\n' +
    '  vec2 frag = gl_FragCoord.xy;\n' +
    '  vec3 L = max(texture(uField, frag / uRes).rgb, 0.0);\n' +
    '  vec3 dark = uBg + L * (1.0 - uBg);\n' +
    '  float strength = clamp(max(L.r, max(L.g, L.b)), 0.0, 1.0);\n' +
    // Light backgrounds: tint the page with the ribbon's own hue (normalised, so bright
    // cores stay coloured instead of blowing out to white), capped at INK opacity.
    '  vec3 hue = L / max(strength, 1e-3);\n' +
    '  vec3 paper = mix(uBg, hue * 0.96, pow(strength, 0.6) * ' + CONFIG.ink.toFixed(2) + ');\n' +
    '  vec3 col = mix(dark, paper, uPaper);\n' +
    '  col += (ign(frag, floor(uTime * 24.0)) - 0.5) / 255.0;\n' + // dither: no banding
    '  o = vec4(clamp(col, 0.0, 1.0), 1.0);\n' +
    '}\n';

  function hex(h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }

  var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false });
  if (!gl) { host.classList.add('hw-aurora--static'); return; }

  function link(fragSrc) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('hw-aurora shader:', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('hw-aurora link:', gl.getProgramInfoLog(p)); return null; }
    return p;
  }

  var field = link(FIELD), finish = link(FINISH);
  if (!field || !finish) { host.classList.add('hw-aurora--static'); return; }

  function locs(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
  var uf = locs(field, ['uRes', 'uTime', 'uC1', 'uC2', 'uSize', 'uAngle', 'uMouse', 'uOn', 'uReach', 'uVel']);
  var un = locs(finish, ['uField', 'uRes', 'uTime', 'uBg', 'uPaper']);
  gl.bindVertexArray(gl.createVertexArray());

  // Off-screen target for the heavy pass (half-float when supported, else 8-bit).
  var fbo = gl.createFramebuffer(), tex = null, tw = 0, th = 0;
  var half = !!gl.getExtension('EXT_color_buffer_float');
  function resizeTarget(w, h) {
    if (w === tw && h === th && tex) return;
    for (var attempt = 0; attempt < 2; attempt++) {
      if (tex) gl.deleteTexture(tex);
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (ok || !half) break;
      half = false;
    }
    tw = w; th = h;
  }

  var C1 = hex(CONFIG.color1), C2 = hex(CONFIG.color2), BG = hex(CONFIG.background);
  var bgLum = 0.2126 * BG[0] + 0.7152 * BG[1] + 0.0722 * BG[2];
  var PAPER = Math.min(Math.max((bgLum - 0.35) / 0.3, 0), 1);

  // Size cache
  var cw = host.clientWidth || 1, ch = host.clientHeight || 1, dirty = true;
  new ResizeObserver(function () { cw = host.clientWidth || 1; ch = host.clientHeight || 1; dirty = true; }).observe(host);

  // Pointer (smoothed position + velocity, eased in/out as it enters/leaves)
  var ptr = { x: 0, y: 0, inside: false };
  function readPointer(e) {
    var r = host.getBoundingClientRect();
    ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
    ptr.inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }
  window.addEventListener('pointermove', readPointer, { passive: true });
  window.addEventListener('pointerdown', readPointer, { passive: true });
  document.addEventListener('pointerout', function (e) { if (!e.relatedTarget) ptr.inside = false; });
  // The section moves under a still pointer while scrolling; treat scroll as leaving.
  window.addEventListener('scroll', function () { ptr.inside = false; }, { passive: true });

  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var visible = true;
  new IntersectionObserver(function (entries) { visible = entries[entries.length - 1].isIntersecting; }).observe(host);

  var mx = 0, my = 0, vx = 0, vy = 0, on = 0, clock = 0, last = -1;

  function draw(dt) {
    var still = reduceMq.matches;
    if (!still) clock = (clock + dt * CONFIG.speed) % 3600;

    var dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
    var bw = Math.max(1, Math.round(cw * dpr)), bh = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    resizeTarget(Math.max(1, Math.round(bw * CONFIG.scale)), Math.max(1, Math.round(bh * CONFIG.scale)));

    var present = ptr.inside && !still ? 1 : 0;
    if (present && on < 0.02) { mx = ptr.x; my = ptr.y; }
    on += (present - on) * (1 - Math.exp(-dt * 5));
    var k = 1 - Math.exp(-dt * 16);
    var nx = mx + (ptr.x - mx) * k, ny = my + (ptr.y - my) * k;
    if (dt > 0) {
      var kv = 1 - Math.exp(-dt * 8);
      vx += ((nx - mx) / dt - vx) * kv;
      vy += ((ny - my) / dt - vy) * kv;
    }
    mx = nx; my = ny;
    var vLen = Math.hypot(vx, vy) / ch, vCap = vLen > 3 ? 3 / vLen : 1;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, tw, th);
    gl.useProgram(field);
    gl.uniform2f(uf.uRes, tw, th);
    gl.uniform1f(uf.uTime, clock);
    gl.uniform3f(uf.uC1, C1[0], C1[1], C1[2]);
    gl.uniform3f(uf.uC2, C2[0], C2[1], C2[2]);
    gl.uniform1f(uf.uSize, CONFIG.size);
    gl.uniform1f(uf.uAngle, CONFIG.angle);
    gl.uniform2f(uf.uMouse, (mx - cw / 2) / ch, (ch / 2 - my) / ch);
    gl.uniform1f(uf.uOn, on * CONFIG.hover);
    gl.uniform1f(uf.uReach, CONFIG.reach / ch);
    gl.uniform2f(uf.uVel, vx / ch * vCap, -vy / ch * vCap);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, bw, bh);
    gl.useProgram(finish);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(un.uField, 0);
    gl.uniform2f(un.uRes, bw, bh);
    gl.uniform1f(un.uTime, clock);
    gl.uniform3f(un.uBg, BG[0], BG[1], BG[2]);
    gl.uniform1f(un.uPaper, PAPER);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var lost = false;
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; host.classList.add('hw-aurora--static'); });

  function frame(now) {
    requestAnimationFrame(frame);
    if (lost) return;
    if (!visible || document.hidden) { last = -1; return; }
    var dt = last < 0 ? 0 : Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    // Reduced motion: draw only when the size changed.
    if (reduceMq.matches && on < 0.01) { if (!dirty) return; }
    dirty = false;
    draw(dt);
    host.classList.add('hw-aurora--live');
  }
  requestAnimationFrame(frame);
})();
