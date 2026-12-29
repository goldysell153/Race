// Trassa geometriyasi va haydash fizikasi. Grafikadan mustaqil, Node ichida ham ishlaydi.
import { GAME as G } from './config.js';
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const track = (() => { // yopiq Catmull-Rom, bir xil oraliqli nuqtalar
  const P = G.track.points, n = P.length, raw = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < 80; j++) {
    const t = j / 80, a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
    raw.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  const acc = [0]; for (let i = 1; i <= raw.length; i++) { const p = raw[i - 1], q = raw[i % raw.length]; acc.push(acc[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const len = acc[raw.length], N = Math.round(len / 2), S = []; let k = 0;
  for (let i = 0; i < N; i++) { const s = i * len / N; while (acc[k + 1] < s) k++; const f = (s - acc[k]) / (acc[k + 1] - acc[k]), p = raw[k], q = raw[(k + 1) % raw.length]; S.push({ x: p[0] + (q[0] - p[0]) * f, z: p[1] + (q[1] - p[1]) * f }); }
  S.forEach((p, i) => { const a = S[(i + N - 1) % N], b = S[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.h = Math.atan2(p.tx, p.tz); });
  S.forEach((p, i) => { p.sk = wrap(S[(i + 5) % N].h - S[(i + N - 5) % N].h) / (10 * len / N); p.k = Math.abs(p.sk); });
  const half = G.track.width / 2;
  return { S, N, len, step: len / N, half, wall: half + 2.6 };
})();
// chetga siljish o'ng tomonga (oldinga qaraganda): (-tz, tx)
export const at = (s, d = 0) => { const f = ((s / track.step) % track.N + track.N) % track.N, i = Math.floor(f), u = f - i, a = track.S[i], b = track.S[(i + 1) % track.N], tx = a.tx + (b.tx - a.tx) * u, tz = a.tz + (b.tz - a.tz) * u; return { x: a.x + (b.x - a.x) * u - tz * d, z: a.z + (b.z - a.z) * u + tx * d, h: a.h + wrap(b.h - a.h) * u, tx, tz, k: a.k, sk: a.sk }; };
export const RACE = track.len * G.laps, SPLITS = 16, GRAV = 13;

// Tramplinlar va nitro ballonlar
export const RAMP = { len: 17, h: 1.75, w: 3.1 };
export const ramps = G.track.ramps.map((f, i) => ({ s: f * track.len, d: i % 2 ? -4 : 4 }));
export const bottles = Array.from({ length: G.track.bottles }, (_, i) => ({ s: (i + 0.6) * track.len / G.track.bottles, d: [-5.2, 0, 5.2, 2.6, -2.6][(i * 3) % 5] }));
const rampAt = (s, d) => { for (const r of ramps) { const u = s - r.s; if (u >= 0 && u <= RAMP.len && Math.abs(d - r.d) < RAMP.w) return u / RAMP.len * RAMP.h; } return 0; };

export const spawn = (c, slot = 0) => { const s = -14 - slot * 7.5, d = [-4.4, 4.4][slot % 2], p = at(s, d); return { c, x: p.x, z: p.z, y: 0, vy: 0, h: p.h, va: p.h, v: 0, st: 0, i: ((Math.round(s / track.step) % track.N) + track.N) % track.N, s: ((s % track.len) + track.len) % track.len, prog: s, d, t: 0, splits: [], hit: 0, hitSide: 0, n: 0.35, on: false, slip: 0, spin: 0, air: 0, drift: 0, got: new Float32Array(bottles.length).fill(-1e4), done: false }; };

export function step(o, inp, dt) {
  const c = o.c; o.t += dt; o.hit = Math.max(0, o.hit - dt * 3); o.ev = '';
  o.st += clamp(inp.steer - o.st, -dt * 5.5, dt * 5.5);
  if (o.spin > 0) { o.spin = Math.max(0, o.spin - dt); o.v -= o.v * 1.5 * dt; }
  const grd = o.y <= 0.001, off = Math.abs(o.d) > track.half;
  // nitro: bosib turilsa ishlaydi, driftda va havoda to'ladi
  if (inp.nitro && o.n > 0.04 && !o.on && o.spin <= 0) { o.on = true; o.ev = 'nitro'; } if (!inp.nitro || o.n <= 0) o.on = false;
  if (o.on) o.n = Math.max(0, o.n - dt * 0.24);
  const top = c.top * (o.on ? 1 + 0.27 * c.nitro : 1) * (off ? 0.72 : 1) * (inp.boost || 1), acc = c.acc * (o.on ? 2.1 * c.nitro : 1);
  if (grd) {
    if (inp.brake) o.v -= 34 * dt * (o.v > 0 ? 1 : 0.25); else if (inp.gas) o.v += acc * (1 - Math.max(0, o.v) / top) * (o.v > top ? 1.1 : 1.3) * dt; else o.v -= o.v * 0.35 * dt;
    o.v = clamp(o.v, -8, 100);
    const sp = Math.abs(o.v), g = c.grip * (off ? 0.8 : 1), turn = Math.min(sp / 7, g * (inp.hand ? 1.7 : 1.12) / Math.max(sp, 9));
    o.h -= o.st * turn * dt * Math.sign(o.v || 1);
    const sl = wrap(o.h - o.va); o.va += sl * Math.min(1, dt * (inp.hand ? 2.1 : g * 0.22)); o.slip = wrap(o.h - o.va);
    o.v -= o.v * Math.min(0.55, Math.abs(o.slip)) * (inp.hand ? 0.36 : 0.45) * dt;
    o.drift = Math.abs(o.slip) > 0.16 && sp > 18 ? o.drift + dt : 0; if (o.drift > 0.15) o.n = Math.min(1, o.n + dt * 0.26 * Math.min(1, Math.abs(o.slip) * 2.4));
  } else { o.air += dt; o.n = Math.min(1, o.n + dt * 0.18); }
  const px = Math.sin(o.va) * o.v * dt, pz = Math.cos(o.va) * o.v * dt; o.x += px; o.z += pz;
  let best = 1e9, bi = o.i;
  for (let k = -5; k <= 6; k++) { const i = (o.i + k + track.N) % track.N, p = track.S[i], q = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (q < best) { best = q; bi = i; } }
  o.i = bi; const p = track.S[bi], dx = o.x - p.x, dz = o.z - p.z; o.d = -dx * p.tz + dz * p.tx;
  const lim = track.wall - 1.05;
  if (Math.abs(o.d) > lim) {
    const sg = Math.sign(o.d), ov = Math.abs(o.d) - lim; o.x += p.tz * ov * sg; o.z -= p.tx * ov * sg; o.d = lim * sg;
    const a = wrap(o.va - p.h), out = -Math.sin(a) * sg * Math.sign(o.v);
    if (out > 0) { if (out > 0.05) { o.hit = Math.max(o.hit, Math.min(1, out * 2 + 0.2)); o.hitSide = sg; o.ev = o.ev || 'wall'; } o.v *= 1 - Math.min(0.55, out * 0.7); const goal = Math.cos(a) >= 0 ? p.h : p.h + Math.PI; o.va = goal + sg * 0.03; o.h += wrap(goal + sg * 0.03 - o.h) * 0.35; }
  }
  const s = bi * track.step + dx * p.tx + dz * p.tz; let ds = s - o.s; if (ds > track.len / 2) ds -= track.len; if (ds < -track.len / 2) ds += track.len;
  o.s = s; o.prog += ds;
  // balandlik: tramplin va parvoz
  const gy = rampAt(((s % track.len) + track.len) % track.len, o.d);
  if (o.y <= gy + 0.001 && !(o.vy > 0.5 && gy === 0)) { if (o.air > 0.25) o.ev = 'land'; const rise = (gy - o.y) / dt; o.vy = gy > 0 ? clamp(rise, 0, o.v * 0.11) : 0; o.y = gy; o.air = 0; if (gy > RAMP.h * 0.93) { o.y = gy; o.vy = o.v * 0.108; o.y += 0.01; } }
  else { o.vy -= GRAV * dt; o.y = Math.max(gy, o.y + o.vy * dt); }
  for (let i = 0; i < bottles.length; i++) { const b = bottles[i]; let q = s - b.s; if (q > track.len / 2) q -= track.len; if (Math.abs(q) < 2.6 && Math.abs(o.d - b.d) < 2 && o.t - o.got[i] > 12) { o.got[i] = o.t; o.n = Math.min(1, o.n + 0.34); o.ev = 'bottle'; o.gotI = i; } }
  while (o.splits.length < SPLITS && o.prog >= RACE * (o.splits.length + 1) / SPLITS) o.splits.push(o.t - (o.prog - RACE * (o.splits.length + 1) / SPLITS) / Math.max(5, o.v));
  if (o.splits.length === SPLITS) o.done = true;
}
// Kompyuter haydovchi. lane: yo'lakdagi o'rni, skill: 0..1
export function pilot(o, skill, lane = 0) {
  const a = at(o.s + 9 + o.v * 0.36, lane), want = Math.atan2(a.x - o.x, a.z - o.z); let lim = 200;
  for (let m = 0; m < 130; m += 5) { const k = track.S[(o.i + Math.round(m / track.step)) % track.N].k; lim = Math.min(lim, Math.sqrt(o.c.grip * 0.98 / Math.max(k, 0.0015) + 2 * 22 * m)); }
  return { steer: clamp(-wrap(want - o.h) * 3.4, -1, 1), gas: o.v < lim * skill, brake: o.v > lim * skill + 2.5, hand: false, nitro: false };
}
export function simulate(car, skill) { const o = spawn(car); while (!o.done && o.t < 400) { const i = pilot(o, skill); i.nitro = o.n > 0.5 || o.on; step(o, i, 1 / 120); } return o; }

// Mashinalar to'qnashuvi: yonma-yon turtish
export function collide(a, b) {
  if (Math.abs(a.y - b.y) > 1.1) return 0;
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 30) return 0;
  const fx = Math.sin(a.h), fz = Math.cos(a.h), lon = dx * fx + dz * fz, lat = -dx * fz + dz * fx, W = 1.86, L = 4.35; // lat > 0: b o'ngda
  if (Math.abs(lat) >= W || Math.abs(lon) >= L) return 0;
  if (W - Math.abs(lat) < (L - Math.abs(lon)) * 0.8) { const sg = Math.sign(lat) || 1, p = (W - Math.abs(lat)) / 2 + 0.01; a.x += fz * p * sg; a.z -= fx * p * sg; b.x -= fz * p * sg; b.z += fx * p * sg; const f = 0.05; a.va += sg * f; b.va -= sg * f; a.h += sg * f * 0.6; b.h -= sg * f * 0.6; return 0.35; }
  const sg = Math.sign(lon), p = (L - Math.abs(lon)) / 2 + 0.01; a.x -= fx * p * sg; a.z -= fz * p * sg; b.x += fx * p * sg; b.z += fz * p * sg;
  const front = sg > 0 ? b : a, back = sg > 0 ? a : b, dv = back.v - front.v; if (dv > 0) { front.v += dv * 0.62; back.v -= dv * 0.42; } return Math.min(1, 0.2 + Math.abs(dv) / 25);
}

// ---------- Do'st soyasi: 16 ta oraliq vaqt havola ichida ----------
export function ghostOf(name, car, splits, mode = 0) {
  const t = [0, ...splits], n = t.length, y = t.map((_, i) => i ? RACE * i / SPLITS : -14), m = [], sl = i => (y[i + 1] - y[i]) / (t[i + 1] - t[i]);
  for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? sl(n - 2) : 2 * sl(i - 1) * sl(i) / (sl(i - 1) + sl(i)));
  return { name, car, splits, mode, total: t[n - 1], pos(q) { if (q >= t[n - 1]) return RACE + (q - t[n - 1]) * 25; let i = 0; while (t[i + 1] < q) i++; const h = t[i + 1] - t[i], u = clamp((q - t[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1]; } };
}
export const cleanName = s => (s || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
export const encode = (car, mode, splits, name) => { let p = 0; return ['duel2', car, mode, ...splits.map(v => { const c = Math.round(v * 100), d = c - p; p = c; return d.toString(36); }), cleanName(name) || 'Dost'].join('-'); };
export function decode(h) {
  const a = (h || '').replace(/^#/, '').split('-'); if (a[0] !== 'duel2' || a.length !== SPLITS + 4 || !/^\d$/.test(a[1]) || !/^\d$/.test(a[2])) return null;
  const car = +a[1], mode = +a[2]; if (!G.cars[car] || !G.modes[mode]) return null; let p = 0; const sp = [];
  for (const q of a.slice(3, -1)) { if (!/^[0-9a-z]{1,5}$/.test(q)) return null; const v = parseInt(q, 36); if (v < 50) return null; sp.push((p += v) / 100); }
  return ghostOf(cleanName(a.at(-1)) || "Do'st", car, sp, mode);
}
