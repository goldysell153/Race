import * as THREE from 'three';
import { fit } from './gfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const b64 = s => { const r = atob(s), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; };
const loader = new THREE.TextureLoader();
const tex = (url, srgb) => new Promise((ok, no) => loader.load(url, t => { t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; ok(fit(t, carTex.max)); }, undefined, no));
const cache = new Map();
export const carTex = { max: 0 };

// Model fayli: kvantlangan nuqtalar + 4 ta tekstura (rang, material, chiroq, relyef)
const geo = async url => {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const d = await r.json();
  const q = new Uint16Array(b64(d.pos)), nr = new Int8Array(b64(d.nor)), pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = q[i] * d.sc[i % 3] + d.lo[i % 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b64(d.uv)), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64(d.idx)), 1)); g.computeBoundingSphere();
  return { d, g };
};
export function loadCar(name, base = 'assets/cars/') {
  if (!cache.has(name)) cache.set(name, (async () => {
    const [{ d, g }, lo, c, m, e, n] = await Promise.all([geo(`${base}${name}.bin.json`), geo(`${base}${name}.lo.bin.json`), tex(`${base}${name}_c.jpg`, true), tex(`${base}${name}_m.jpg`), tex(`${base}${name}_e.jpg`), tex(`${base}${name}_n.jpg`)]);
    return { name, d, g, lo: lo.g, c, m, e, n };
  })());
  return cache.get(name);
}

export function bodyMaterial(k, color) {
  const u = { paint: { value: new THREE.Color(color) }, maskMap: { value: k.m }, lampMap: { value: k.e }, head: { value: 0.25 }, brake: { value: 0 }, tail: { value: 0.12 } };
  const m = new THREE.MeshPhysicalMaterial({ map: k.c, normalMap: k.n, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1 });
  m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paint; uniform sampler2D maskMap, lampMap; uniform float head, brake, tail; varying vec3 vObj; vec3 carMask;')
      .replace('#include <map_fragment>', `carMask = texture2D(maskMap, vMapUv).rgb;
        vec4 tc = texture2D(map, vMapUv); float low = smoothstep(0.12, 0.62, vObj.y);
        diffuseColor.rgb = mix(tc.rgb, paint, smoothstep(0.4, 0.6, carMask.r)) * mix(0.45, 1.0, low);`)
      .replace('#include <roughnessmap_fragment>', 'float pm = smoothstep(0.4, 0.6, carMask.r); float roughnessFactor = mix(max(carMask.g, 0.04), 0.42, pm);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(carMask.b, 0.35, pm);')
      .replace('#include <emissivemap_fragment>', `vec3 lm = texture2D(lampMap, vMapUv).rgb; float hl = smoothstep(0.1, 1.0, lm.r), tl = smoothstep(0.35, 1.0, lm.g);
        totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * hl * hl * head * 9.0 + vec3(1.0, 0.03, 0.02) * tl * (tail * 2.2 + brake * 7.0);`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n clearcoatNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= max(pm, 1.0 - smoothstep(0.15, 0.4, carMask.g)) * mix(0.3, 1.0, low);');
  };
  return m;
}

// ---------- G'ildiraklar ----------
const tyreM = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.88 }), discM = new THREE.MeshStandardMaterial({ color: '#6d6f73', roughness: 0.4, metalness: 0.9 }), darkM = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9 });
const rims = { silver: new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.24, metalness: 0.95 }), dark: new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.3, metalness: 0.9 }) };
function wheel(r, w, style, spokes, low) {
  const g = new THREE.Group(), rr = r * (style === 'steel' ? 0.62 : 0.70), P = (a, b) => new THREE.Vector2(a, b), seg = low ? 20 : 40;
  const tp = [P(rr, -w * .42), P(rr + .02, -w * .48), P(r * .9, -w * .5), P(r * .97, -w * .44), P(r, -w * .34), P(r, w * .34), P(r * .97, w * .44), P(r * .9, w * .5), P(rr + .02, w * .48), P(rr, w * .42)];
  const lay = m => { m.rotation.z = -Math.PI / 2; return m; }; // o'q +X tomonga
  const tyre = lay(new THREE.Mesh(new THREE.LatheGeometry(tp, seg), tyreM)); g.add(tyre);
  const rim = rims[style === 'dark' ? 'dark' : 'silver'];
  g.add(lay(new THREE.Mesh(new THREE.LatheGeometry([P(rr, w * .42), P(rr - .012, w * .46), P(rr - .028, w * .42), P(rr - .034, w * .1), P(rr - .034, -w * .42)], seg), rim)));
  const back = lay(new THREE.Mesh(new THREE.CircleGeometry(rr - .02, seg), darkM)); back.rotation.set(0, Math.PI / 2, 0); back.position.x = -w * .05; g.add(back);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rr * .72, rr * .72, .02, seg), discM); disc.rotation.z = Math.PI / 2; g.add(disc);
  const a = rr * .16, b = rr - .02, s = new THREE.Shape(), tw = style === 'steel' ? .06 : (Math.PI * rr / spokes) * .36; s.moveTo(-tw * 1.25, a); s.quadraticCurveTo(-tw * .55, (a + b) / 2, -tw * .95, b); s.lineTo(tw * .95, b); s.quadraticCurveTo(tw * .55, (a + b) / 2, tw * 1.25, a); s.closePath();
  const eg = new THREE.ExtrudeGeometry(s, { depth: .018, bevelSize: .006, bevelThickness: .008, bevelSegments: low ? 1 : 2, curveSegments: 6 });
  { const p = eg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - .03 * (1 - (p.getY(i) - a) / (b - a))); eg.computeVertexNormals(); }
  const sp = new THREE.InstancedMesh(eg, rim, spokes), o = new THREE.Object3D(), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  for (let i = 0; i < spokes; i++) { o.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), i * Math.PI * 2 / spokes).multiply(qx); o.position.x = w * .42; o.updateMatrix(); sp.setMatrixAt(i, o.matrix); } g.add(sp);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rr * .15, rr * .2, .05, 20), rim); hub.rotation.z = -Math.PI / 2; hub.position.x = w * .40; g.add(hub);
  // bir xil materialli qismlarni birlashtirish: g'ildirakka 3 ta draw call
  const by = new Map(), out = new THREE.Group(), put = (m, q) => { q = q.index ? q.toNonIndexed() : q; if (!by.has(m)) by.set(m, []); by.get(m).push(q); };
  g.updateMatrixWorld(true); const im = new THREE.Matrix4(); g.children.forEach(o => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); put(o.material, o.geometry.clone().applyMatrix4(im)); } else put(o.material, o.geometry.clone().applyMatrix4(o.matrix)); });
  for (const [m, l] of by) out.add(new THREE.Mesh(mergeGeometries(l.map(q => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; })), m));
  return out;
}
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'), im = g.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const u = Math.max(0, Math.abs(x / 127 - .5) * 2 - .55) / .45, v = Math.max(0, Math.abs(y / 255 - .5) * 2 - .74) / .26, d = Math.min(1, Math.hypot(u, v)); im.data[(y * 128 + x) * 4 + 3] = 255 * (1 - d) ** 1.6; } g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c); })();

export async function makeCar(cfg, { low = false, ghost = false, color } = {}) {
  const k = await loadCar(cfg.model), d = k.d, g = new THREE.Group(), body = new THREE.Group(), mat = ghost ? new THREE.MeshStandardMaterial({ color: '#7fe9ff', emissive: '#1b8fae', emissiveIntensity: .7, transparent: true, opacity: .3, depthWrite: false }) : bodyMaterial(k, color || cfg.color);
  const m = new THREE.Mesh(k.g, mat); m.castShadow = !ghost; m.receiveShadow = !ghost; body.add(m); g.add(body);
  if (!ghost) { const under = new THREE.Mesh(new THREE.BoxGeometry(d.W * .62, .3, d.L * .86), darkM); under.position.y = .42; body.add(under); }
  const wheels = [];
  if (!ghost) for (const z of [d.axF, d.axR]) for (const x of [1, -1]) { const w = new THREE.Group(), s = wheel(d.wr, .205 * d.W / 1.75 + .01, cfg.rim || 'silver', cfg.spokes || 10, low); if (x < 0) s.rotation.y = Math.PI; const spin = new THREE.Group(); spin.add(s); w.add(spin); w.position.set(x * (d.W / 2 - .118), d.wr, z); s.children.forEach(c => { c.castShadow = false; }); s.children[0].castShadow = true; g.add(w); wheels.push({ w, spin, front: z > 0, r: d.wr }); }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(d.W * 1.45, d.L * 1.22), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0, transparent: true, opacity: ghost ? .2 : .78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; sh.renderOrder = 2; g.add(sh);
  return Object.assign(g, { body, mesh: m, lod(far) { m.geometry = far ? k.lo : k.g; }, wheels, dim: d, lamps: mat.userData.u || null, paint: mat, setLamps(head, tail, brake) { const u = mat.userData.u; if (u) { u.head.value = head; u.tail.value = tail; u.brake.value = brake; } } });
}
