// Effektlar: uchqun, tutun, nitro alangasi, ekran effektlari va ovoz.
import * as THREE from 'three';
import { canvasTex, V } from './gfx.js';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';

export class SpeedEffect extends Effect { // chetlarda harakat xiraligi, rang siljishi, qorayish
  constructor() {
    super('Speed', `uniform float amt, hit, nit, sat; uniform vec2 ctr;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { vec2 d = uv - ctr; float r = length(d * vec2(aspect, 1.0) * 0.8); float k = amt * smoothstep(0.22, 1.05, r); vec3 c = inputColor.rgb;
        #if TAPS > 0
        if (k > 0.002) { float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); c = vec3(0.0); for (int i = 0; i < TAPS; i++) { float t = (float(i) + n) / float(TAPS); c += min(texture2D(inputBuffer, uv - d * k * t * 0.10).rgb, vec3(12.0)); } c /= float(TAPS); }
        #endif
        c.b *= 1.0 + nit * 0.10 * r; c.r *= 1.0 + hit * 0.35 * r; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, sat), 0.0); c *= 1.0 - smoothstep(0.35, 1.25, r) * (0.30 + 0.16 * amt); outputColor = vec4(c, inputColor.a); }`,
      { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.CONVOLUTION, defines: new Map([['TAPS', '8']]), uniforms: new Map([['amt', new THREE.Uniform(0)], ['hit', new THREE.Uniform(0)], ['nit', new THREE.Uniform(0)], ['sat', new THREE.Uniform(1.08)], ['ctr', new THREE.Uniform(new THREE.Vector2(.5, .52))]]) });
  }
  set(k, v) { this.uniforms.get(k).value = v; }
}

const soft = () => canvasTex(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
class Parts { // nuqtali zarralar havzasi
  constructor(scene, n, tex, add, fogless) { this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-999); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.l = new Float32Array(n); this.m = new Float32Array(n).fill(1); this.o = new Float32Array(n * 5); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1)); this.g = g;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: tex }, h: { value: 900 } }, vertexShader: 'attribute vec4 color; attribute float size; varying vec4 c; uniform float h; void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(size * h / max(-m.z, 0.1), 420.0); }', fragmentShader: 'uniform sampler2D t; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(t, gl_PointCoord).a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }); this.o3 = new THREE.Points(g, this.mat); this.o3.frustumCulled = false; this.o3.renderOrder = 5; scene.add(this.o3); }
  emit(x, y, z, vx, vy, vz, life, size, grow, grav, r, g, b, a) { const i = this.i = (this.i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([r, g, b, a], i * 4); this.s[i] = size; this.l[i] = this.m[i] = life; this.o.set([a, grow, grav], i * 5); }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) { this.c[i * 4 + 3] = 0; continue; } this.l[i] -= dt; const k = i * 3; this.v[k + 1] -= this.o[i * 5 + 2] * dt; for (let j = 0; j < 3; j++) this.p[k + j] += this.v[k + j] * dt; if (this.p[k + 1] < .04) { this.p[k + 1] = .04; this.v[k + 1] *= -.35; } this.s[i] += this.o[i * 5 + 1] * dt; this.c[i * 4 + 3] = this.o[i * 5] * Math.max(0, this.l[i] / this.m[i]); } for (const k of ['position', 'color', 'size']) this.g.attributes[k].needsUpdate = true; }
}
export function makeFx(scene, n = 1) {
  const t = soft(), spark = new Parts(scene, Math.round(220 * n), t, true), smoke = new Parts(scene, Math.round(120 * n), t, false), R = Math.random;
  // tezlik chiziqlari: kamera atrofida uchuvchi ingichka izlar
  const L = Math.round(70 * n), lp = new Float32Array(L * 6), lc = new Float32Array(L * 6), lg = new THREE.BufferGeometry(), st = Array.from({ length: L }, () => { const a = R() * 6.28, r = 3.5 + R() * 9; return [Math.cos(a) * r, Math.abs(Math.sin(a) * r * .7) + .3, R() * 90]; }); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5 })); lines.frustumCulled = false; scene.add(lines);
  return { spark, smoke, setH(h) { spark.mat.uniforms.h.value = smoke.mat.uniforms.h.value = h; },
    sparks(x, y, z, h, v, k) { for (let i = 0; i < k; i++) { const q = v * (.4 + R() * .5), a = h + (R() - .5) * .7; spark.emit(x, y + R() * .3, z, Math.sin(a) * q, 1 + R() * 5, Math.cos(a) * q, .25 + R() * .4, .05 + R() * .07, 0, 14, 6, 3 + R() * 1.5, .9, 1); } },
    puff(x, z, vx, vz, a, lum) { smoke.emit(x + (R() - .5) * .3, .25, z + (R() - .5) * .3, vx * .25 + (R() - .5), .5 + R(), vz * .25 + (R() - .5), .8 + R() * .5, .9, 3.4, -.3, lum, lum, lum * 1.03, a); },
    update(dt, cam, h, sp) { spark.update(dt); smoke.update(dt); const o = Math.max(0, Math.min(1, (sp - 48) / 34)), s = Math.sin(h), c = Math.cos(h); lines.visible = o > .02; if (o > .02) st.forEach((q, i) => { q[2] -= sp * dt * 1.25; if (q[2] < -4) q[2] += 90; const len = sp * .055, k = i * 6, br = o * Math.min(1, (90 - q[2]) / 40) * .5; for (let j = 0; j < 2; j++) { const z = q[2] + j * len; lp[k + j * 3] = cam.x + q[0] * c + z * s; lp[k + j * 3 + 1] = q[1]; lp[k + j * 3 + 2] = cam.z - q[0] * s + z * c; } lc.fill(br, k, k + 3); lc.fill(0, k + 3, k + 6); }); lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true; } };
}
// Nitro alangasi: ikki qatlamli konus
export function makeFlame() {
  const g = new THREE.Group(), geo = new THREE.CylinderGeometry(.02, .09, 1, 12, 6, true); geo.translate(0, .5, 0); geo.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 u; uniform float t, k; void main(){ u = uv; vec3 p = position; p.z *= 1.0 + 0.18 * sin(t * 61.0) + 0.1 * sin(t * 97.0); p.xy *= 1.0 + 0.5 * uv.y * (1.0 - uv.y) * 3.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying vec2 u; uniform float t, k; void main(){ float f = 1.0 - u.y; float n = 0.75 + 0.25 * sin(u.y * 26.0 - t * 90.0); vec3 c = mix(vec3(0.15, 0.45, 3.2), vec3(2.6, 3.2, 5.0), f * f); gl_FragColor = vec4(c * n * f * 1.6 * k, 1.0); }' });
  for (const x of [-.5, .5]) { const a = new THREE.Mesh(geo, m); a.position.set(x, 0, 0); a.scale.set(.9, .9, .62); g.add(a); const b = new THREE.Mesh(geo, m); b.position.set(x, 0, 0); b.scale.set(.5, .5, .34); g.add(b); }
  g.visible = false; g.traverse(o => { o.frustumCulled = false; }); return Object.assign(g, { set(k, t) { m.uniforms.k.value = k; m.uniforms.t.value = t; g.visible = k > .02; g.scale.z = .4 + .6 * k; } });
}

// ---------- Ovoz: hammasi WebAudio orqali sintez qilinadi ----------
export class Sound {
  constructor() { this.on = true; }
  start() { if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; } try {
    const a = this.ac = new (window.AudioContext || window.webkitAudioContext)(), g = (v, to) => { const q = a.createGain(); q.gain.value = v; q.connect(to); return q; }, f = (type, fr, to, q = 1) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; b.connect(to); return b; };
    this.master = g(this.on ? .8 : 0, a.destination); const comp = a.createDynamicsCompressor(); comp.connect(this.master);
    const nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const noise = to => { const s = a.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(to); s.start(); return s; }; this.noise = noise; this.f = f; this.g = g; this.comp = comp;
    // motor: yonish impulslari to'lqini + egzoz shovqini
    const N = 64, re = new Float32Array(N), im = new Float32Array(N); for (let i = 1; i < N; i++) { const h = i % 4 === 0 ? 1 : i % 2 === 0 ? .55 : .22; im[i] = h / Math.pow(i, .78) * (1 + .3 * Math.sin(i * 7)); re[i] = .2 * h / i * Math.cos(i * 3); } const w = a.createPeriodicWave(re, im);
    this.eg = g(0, comp); this.lp = f('lowpass', 900, this.eg, .8); const sh = a.createWaveShaper(); sh.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6)); sh.connect(this.lp); this.osc = [1, 1.006].map(k => { const o = a.createOscillator(); o.setPeriodicWave(w); o.frequency.value = 30; o.connect(g(.38, sh)); o.start(); o.k = k; return o; });
    this.xg = g(0, comp); noise(f('bandpass', 260, this.xg, .8)); this.wg = g(0, comp); this.wf = f('bandpass', 700, this.wg, .5); noise(this.wf); this.tg = g(0, comp); this.tf = f('bandpass', 1500, this.tg, 5); noise(this.tf); this.ng = g(0, comp); this.nf = f('bandpass', 1200, this.ng, .7); noise(this.nf); } catch { this.ac = null; } }
  update(v, top, gas, slip, nitro, live) { if (!this.ac) return; const a = this.ac, t = a.currentTime, S = (p, x, k = .06) => p.setTargetAtTime(x, t, k), sp = Math.abs(v), gears = [0, .16, .30, .46, .64, .84, 1.6]; const q = sp / top; let g = 1; while (q > gears[g]) g++; this.gear = g; const u = (q - gears[g - 1]) / (gears[g] - gears[g - 1]), rpm = live ? .30 + (g === 1 ? .0 : .22) + u * (g === 1 ? .7 : .48) : .24; if (g !== this.lg) { this.lg = g; if (live && g > 1) S(this.eg.gain, .02, .01); }
    for (const o of this.osc) S(o.frequency, (22 + rpm * 74) * o.k, .05); S(this.lp.frequency, 380 + rpm * 1500 + (gas ? 1500 : 0) + (nitro ? 1400 : 0)); S(this.eg.gain, live ? (gas ? .30 : .17) : .07, .09); S(this.xg.gain, live && gas ? .12 : .03); S(this.wg.gain, Math.min(.22, sp * sp / 26000)); S(this.wf.frequency, 380 + sp * 14); S(this.tg.gain, live ? Math.min(.16, Math.max(0, slip - .13) * .6) : 0, .04); S(this.tf.frequency, 1300 + slip * 900); S(this.ng.gain, nitro ? .24 : 0, .08); S(this.nf.frequency, nitro ? 1700 : 500, .3); }
  hit(k) { if (!this.ac) return; const t = this.ac.currentTime, g = this.g(0, this.comp), s = this.noise(this.f('lowpass', 900, g)); g.gain.setValueAtTime(.55 * k, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); s.stop(t + .4); }
  beep(f, d = .18, v = .16) { if (!this.ac) return; const t = this.ac.currentTime, g = this.g(0, this.comp), o = this.ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.start(); o.stop(t + d + .02); }
  quiet() { if (this.ac) for (const k of ['eg', 'xg', 'wg', 'tg', 'ng']) this[k].gain.setTargetAtTime(0, this.ac.currentTime, .05); }
  mute(m) { this.on = !m; if (this.ac) this.master.gain.setTargetAtTime(m ? 0 : .8, this.ac.currentTime, .03); }
}
