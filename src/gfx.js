// Umumiy yorug'lik: tuman, ko'cha chiroqlari xaritasi, faralar. Barcha materiallarga qo'shiladi.
import * as THREE from 'three';
export const U = {
  gTime: { value: 0 }, gSunDir: { value: new THREE.Vector3(0, 1, 0) }, gFogA: { value: new THREE.Color() }, gFogB: { value: new THREE.Color() }, gFogD: { value: 0.001 },
  gMap: { value: null }, gMapS: { value: 1 / 1280 }, gLampCol: { value: new THREE.Color('#ffc995') }, gLamp: { value: 0 }, gLit: { value: 0 }, gWet: { value: 0 },
  gHead: { value: 0 }, gHeadPos: { value: new THREE.Vector3() }, gHeadDir: { value: new THREE.Vector3(0, 0, 1) }, gL: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -99, 0)) }
};
export const patch = s => { Object.assign(s.uniforms, U); };
THREE.Material.prototype.onBeforeCompile = patch;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vGW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vGW = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vGW; uniform vec3 gSunDir, gFogA, gFogB, gLampCol, gHeadPos, gHeadDir, gL[6]; uniform float gTime, gFogD, gMapS, gLamp, gLit, gWet, gHead; uniform sampler2D gMap;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 fogCol(vec3 d){ float s = max(dot(normalize(d), gSunDir), 0.0); return mix(gFogA, gFogB, pow(s, 5.0)); }
#endif`;
C.fog_fragment = '#ifdef USE_FOG\n float gd = length(vGW); float gf = 1.0 - exp(-pow(gd * gFogD, 1.35)); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol(vGW) FOGMUL, gf);\n#endif';
C.fog_fragment = C.fog_fragment.replace(' FOGMUL', '');
C.lights_fragment_end += `
#if defined(USE_FOG) && defined(RE_IndirectDiffuse)
{ vec3 wp = vGW + cameraPosition, nW = inverseTransformDirection(geometryNormal, viewMatrix); vec4 lm = texture2D(gMap, wp.xz * gMapS + 0.5);
  reflectedLight.indirectDiffuse *= mix(1.0 - lm.g * 0.72, 1.0, smoothstep(0.0, 3.5, wp.y));
  vec3 irr = gLampCol * (lm.r * lm.r * 5.0) * gLamp * smoothstep(12.5, 7.0, wp.y) * (0.30 + 0.70 * max(nW.y, 0.0));
  irr += vec3(1.0, 0.82, 0.58) * lm.b * gLit * 2.4 * smoothstep(6.0, 0.0, wp.y);
  vec3 hd = wp - gHeadPos; float hz = dot(hd, gHeadDir), hl = length(hd); if (gHead > 0.01 && hz > 0.3) { vec3 side = cross(gHeadDir, vec3(0.0, 1.0, 0.0)); float ax = dot(hd, side) / hz, ay = hd.y / hz; float cone = exp(-ax * ax * 7.0) * smoothstep(0.16, -0.02, ay) + 0.10 * exp(-ax * ax * 2.0) * smoothstep(0.5, 0.0, ay);
    irr += vec3(1.0, 0.95, 0.86) * gHead * cone * 9.0 / (1.0 + hz * hz * 0.0022) * (0.12 + 0.88 * smoothstep(0.0, 0.35, dot(nW, -hd / hl))) * smoothstep(0.3, 5.0, hz); }
  reflectedLight.directDiffuse += irr * material.diffuseColor;
  #ifdef GLINT
  { vec3 vv = normalize(-vGW); float a = max(material.roughness * material.roughness, 0.012) * GLINT; a *= a; for (int i = 0; i < 6; i++) { vec3 l = gL[i] - wp; float d2 = dot(l, l); l /= sqrt(d2); vec3 hh = normalize(l + vv); float nh = max(dot(nW, hh), 0.0), nl = max(dot(nW, l), 0.0), q = nh * nh * (a - 1.0) + 1.0; float fr = 0.04 + 0.96 * pow(1.0 - max(dot(hh, vv), 0.0), 5.0); reflectedLight.directSpecular += gLampCol * gLamp * min(a / (3.1416 * q * q), 60.0) * fr * nl * 190.0 / (d2 + 30.0); } }
  #endif
}
#endif`;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tl = new THREE.TextureLoader();
// Telefon xotirasini tejash: katta teksturani kichraytirish
export const fit = (t, max) => { const i = t.image; if (max && i.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = Math.round(i.height * max / i.width); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } return t; };
export const loadTex = (url, { srgb = false, repeat = true, aniso = 8, flip = true, max = 0 } = {}) => new Promise((ok, no) => tl.load(url, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = flip; ok(fit(t, max)); }, undefined, () => no(new Error(url))));
export function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

// Ko'p qutini bitta geometriyaga yig'uvchi (kam draw call)
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, uv, col = [1, 1, 1]) { // soat miliga teskari
    const k = this.p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    this.p.push(...a, ...b, ...c, ...d); this.n.push(...n, ...n, ...n, ...n); this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.c.push(...col, ...col, ...col, ...col); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // quti: f = {x,z,r} markaz va burilish; mod = [m, m] tekstura moduli
  box(f, x, y, z, w, h, d, { mod, col, off = [0, 0], top = true, bottom = false } = {}) {
    const c = Math.cos(f.r), s = Math.sin(f.r), P = (a, b, e) => [f.x + (x + a) * c + (z + e) * s, y + b, f.z - (x + a) * s + (z + e) * c], W = w / 2, D = d / 2, m = mod || [1, 1], uv = l => [off[0], off[1], off[0] + l / m[0], off[1] + h / m[1]];
    this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), uv(w), col); this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, -D), P(W, h, -D), uv(w), col);
    this.quad(P(W, 0, D), P(W, 0, -D), P(W, h, -D), P(W, h, D), uv(d), col); this.quad(P(-W, 0, -D), P(-W, 0, D), P(-W, h, D), P(-W, h, -D), uv(d), col);
    if (top) this.quad(P(-W, h, D), P(W, h, D), P(W, h, -D), P(-W, h, -D), [0, 0, w / m[0], d / m[1]], col); if (bottom) this.quad(P(-W, 0, -D), P(W, 0, -D), P(W, 0, D), P(-W, 0, D), [0, 0, w / m[0], d / m[1]], col);
  }
  // ko'p qirrali minora: pts [[x,z]...]
  prism(f, pts, y, h, { mod, col, off = [0, 0], smooth = false } = {}) {
    const c = Math.cos(f.r), s = Math.sin(f.r), q = pts.map(([a, b]) => [f.x + a * c + b * s, f.z - a * s + b * c]), n = q.length, L = q.map((a, i) => Math.hypot(q[(i + 1) % n][0] - a[0], q[(i + 1) % n][1] - a[1])), T = L.reduce((a, b) => a + b), k = Math.max(1, Math.round(T / mod[0])) / T; let u = off[0];
    for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n], st = this.n.length; this.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], [u, off[1], u + L[i] * k, off[1] + h / mod[1]], col); u += L[i] * k; if (smooth) { const na = [a[0] - f.x, a[1] - f.z], nb = [b[0] - f.x, b[1] - f.z], la = Math.hypot(...na), lb = Math.hypot(...nb); [na, nb, nb, na].forEach((v, j) => { const l = j === 0 || j === 3 ? la : lb; this.n[st + j * 3] = v[0] / l; this.n[st + j * 3 + 1] = 0; this.n[st + j * 3 + 2] = v[1] / l; }); } }
  }
  geo() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); g.setIndex(this.i); return g; }
}
