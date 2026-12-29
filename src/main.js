// O'yin: sahna, poyga jarayoni, kamera, boshqaruv va ekranlar.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect } from 'postprocessing';
import { GAME as G } from './config.js';
import { U, V, canvasTex } from './gfx.js';
import { buildWorld } from './world.js';
import { makeCar, carTex } from './car.js';
import { SpeedEffect, makeFx, makeFlame, Sound } from './fx.js';
import { track, at, RACE, SPLITS, RAMP, clamp, wrap, spawn, step, pilot, collide, ghostOf, encode, decode, cleanName, simulate } from './track.js';

const $ = id => document.getElementById(id), P = new URLSearchParams(location.search);
const fmt = t => { const c = Math.round(t * 100); return Math.floor(c / 6000) + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0'); };
const store = { get(k) { try { return localStorage.getItem('tp2-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('tp2-' + k, v); } catch { /* xotira yopiq */ } } };
const fail = m => { $('lm').textContent = m; $('load').classList.remove('off'); $('lb').parentNode.style.visibility = 'hidden'; };
const touch = matchMedia('(pointer:coarse)').matches || P.has('touch'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.title = G.name; $('title').textContent = G.name;
if (touch) { document.documentElement.classList.add('touch'); $('pads').hidden = false; }

async function main() {
  let R; try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { return fail("Bu brauzerda 3D grafika (WebGL) o'chirilgan. Boshqa brauzerda ochib ko'ring."); }
  // Sifat darajasi: telefon va kuchsiz videokarta uchun yengilroq
  const gpu = (() => { try { const g = R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; } catch { return ''; } })();
  const tier = P.has('q') ? clamp(+P.get('q'), 0, 2) : touch ? (/Apple GPU|Adreno.*[7-9]\d\d|Mali-G7[1-9]\d|Immortalis/.test(gpu) ? 1 : 0) : /SwiftShader|Intel.*(HD|UHD)|llvmpipe/i.test(gpu) ? 1 : 2;
  const Q = [{ map: 1024, near: 4, trees: 380, shadow: 1024, shadowR: 55, parked: .18, carFar: 90, treeShadow: false, dpr: 1.25, ms: 0, fx: .5, taps: 0, tex: 512, car: 1024 }, { map: 2048, near: 9, trees: 520, shadow: 1536, shadowR: 75, parked: .26, carFar: 130, treeShadow: true, dpr: 1.5, ms: 0, fx: .8, taps: 8, tex: 0, car: 0 }, { map: 2048, near: 16, trees: 620, shadow: 2048, shadowR: 95, parked: .3, carFar: 180, treeShadow: true, dpr: 1.75, ms: 4, fx: 1, taps: 12, tex: 0, car: 0 }][tier];
  carTex.max = Q.car; R.shadowMap.enabled = true; R.shadowMap.type = tier ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; R.toneMapping = THREE.NoToneMapping; R.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .4, 4200); scene.fog = new THREE.FogExp2('#000', .001);
  let done = 0; const tick = () => { done++; $('lb').style.width = Math.min(100, done / 9 * 100) + '%'; };
  await Promise.all(['500', '700', 'italic 900'].map(w => document.fonts.load(`${w} 40px "Exo 2"`, 'O‘A').catch(() => {})));
  const world = await buildWorld(R, scene, Q, tick);
  const cars = await Promise.all(G.cars.map(c => makeCar(c, { low: tier === 0 }))); tick(); let ghost = null;
  cars.forEach(c => scene.add(c));
  // tunda raqiblar oldidagi fara yorug'i
  const beamT = canvasTex(128, 256, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - y / h, u = (x / w - .5) * 2 / (.25 + v * .75), a = Math.max(0, 1 - u * u) * Math.min(1, v * 9) * (1 - v) ** 1.8; im.data.set([255, 244, 222, 255 * a], (y * w + x) * 4); } c.putImageData(im, 0, 0); }), beamM = new THREE.MeshBasicMaterial({ map: beamT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .35, fog: false, polygonOffset: true, polygonOffsetFactor: -6 });
  const beamG = new THREE.PlaneGeometry(9, 24); beamG.rotateX(-Math.PI / 2); beamG.rotateY(Math.PI); cars.forEach(c => { const b = c.beam = new THREE.Mesh(beamG, beamM); b.position.set(0, .06, 14); b.renderOrder = 3; c.add(b); c.flame = makeFlame(); c.flame.position.set(0, .30, -c.dim.L / 2 + .02); c.body.add(c.flame); });
  const fx = makeFx(scene, Q.fx), snd = new Sound();
  // ekran effektlari
  const comp = new EffectComposer(R, { frameBufferType: THREE.HalfFloatType, multisampling: Q.ms }), speed = new SpeedEffect(); speed.defines.set('TAPS', String(calm ? 0 : Q.taps));
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: .25, intensity: .5, radius: .72, levels: tier ? 7 : 5 });
  comp.addPass(new RenderPass(scene, cam)); if (tier === 1) comp.addPass(new EffectPass(cam, new SMAAEffect())); comp.addPass(new EffectPass(cam, speed)); comp.addPass(new EffectPass(cam, bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

  // ---------- Holat ----------
  let state = 'menu', pick = clamp(+store.get('car') || 0, 0, G.cars.length - 1), mode = clamp(store.get('mode') === null ? 1 : +store.get('mode') || 0, 0, G.modes.length - 1), duel = decode(location.hash), all = [], me = null, acc = 0, now = 0, cd = 0, rank = 1, auto = P.has('auto'), menuT = 0, endT = 0, shake = 0, cy = 0, cfov = 62, roll = 0, msgT = 0, prevV = 0, finish = [], camY = 0, lastWarn = 0;
  let muted = store.get('mute') === '1'; snd.on = !muted;
  const key = { l: 0, r: 0, u: 0, b: 0, d: 0, n: 0 }, tp = { l: 0, r: 0, d: 0, n: 0 };
  const best = () => { const v = +store.get('best' + mode); return v > 0 ? v : 0; };
  const say = (t, s = 1.3) => { $('msg').textContent = t; $('msg').classList.add('on'); msgT = s; };

  const mk = (car, slot, o = {}) => ({ ...o, car, slot, o: spawn(G.cars[car], slot), m: cars[car], prev: {}, roll: 0, pitch: 0, wob: Math.random() * 9 });
  function grid() {
    const others = G.cars.map((_, i) => i).filter(i => i !== pick), inv = [1.20, 1.16, 1.12, 1.07, 1.02];
    all = others.map((c, i) => mk(c, i, { name: G.rivals[i], ai: true, skill: 1.1, pow: inv[i], lane: [-3, 3, 0, -5.5, 5.5][i], tl: 0 }));
    all.push(me = mk(pick, 5, { name: 'Siz', me: true })); all.forEach(a => { snap(a); a.m.visible = true; }); finish = []; now = 0; acc = 0; roll = 0; cy = me.o.h; prevV = 0;
  }
  const snap = a => { const o = a.o; a.prev = { x: o.x, y: o.y, z: o.z, h: o.h }; };
  async function useGhost() { if (ghost) { scene.remove(ghost); ghost = null; } if (!duel) return; const g = await makeCar(G.cars[duel.car], { ghost: true }); if (ghost) scene.remove(ghost); ghost = g; g.visible = false; scene.add(g); }
  useGhost();
  function setMode(i) { mode = i; store.set('mode', i); world.setMode(i); const m = G.modes[i]; R.toneMappingExposure = m.exposure; bloom.intensity = m.bloom; beamM.visible = m.head > .3; beamM.opacity = m.head * .3; [...$('modes').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); note(); }
  function note() { $('note').textContent = duel ? `${duel.name} sizni poygaga chaqirdi. Uning vaqti ${fmt(duel.total)}` : best() ? `Rekordingiz: ${fmt(best())}` : `${G.place}, ${G.laps} aylana, ${G.rivals.length} raqib`; }
  function choose(i) { pick = (i + G.cars.length) % G.cars.length; store.set('car', pick); const c = G.cars[pick], mx = k => Math.max(...G.cars.map(q => q[k])), mn = k => Math.min(...G.cars.map(q => q[k])); $('cn').textContent = c.name; $('ca').textContent = c.about; $('st').replaceChildren(...[['Tezlik', 'top'], ['Tezlanish', 'acc'], ['Ushlash', 'grip'], ['Nitro', 'nitro']].flatMap(([n, k]) => { const t = document.createElement('dt'), d = document.createElement('dd'), b = document.createElement('i'); t.textContent = n; b.style.width = 35 + 65 * (c[k] - mn(k)) / (mx(k) - mn(k)) + '%'; d.append(b); return [t, d]; })); showroom(); }
  function showroom() { grid(); all.forEach(a => { a.m.visible = a === me; }); const p = at(26, 0); Object.assign(me.o, { x: p.x, z: p.z, h: p.h, va: p.h }); snap(me); }
  G.modes.forEach((m, i) => { const b = document.createElement('button'); b.textContent = m.name; b.onclick = () => { setMode(i); snd.start(); }; $('modes').append(b); });
  $('prev').onclick = () => choose(pick - 1); $('next').onclick = () => choose(pick + 1);
  const ICON = { on: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.500 9.500l-5 5"/></svg>' };
  const setMute = m => { muted = m; store.set('mute', m ? 1 : 0); snd.mute(m); $('snd').innerHTML = m ? ICON.off : ICON.on; $('snd').setAttribute('aria-label', m ? 'Ovozni yoqish' : "Ovozni o'chirish"); }; setMute(muted); $('snd').onclick = () => { snd.start(); setMute(!muted); };

  function show(s) { state = s; $('menu').hidden = s !== 'menu'; $('hud').hidden = !(s === 'count' || s === 'race'); $('over').hidden = !(s === 'done' || s === 'pause'); if (s !== 'count') { $('cnt').textContent = ''; $('cnt').className = ''; } }
  function start() { snd.start(); if (duel && mode !== duel.mode) setMode(duel.mode); grid(); show('count'); cd = 3.6; $('msg').classList.remove('on'); for (const k in key) key[k] = 0; if (ghost) ghost.visible = true; document.activeElement?.blur?.(); }
  function home() { if (ghost) ghost.visible = false; showroom(); show('menu'); note(); snd.quiet(); }
  function pause() { if (state !== 'race') return; show('pause'); snd.quiet(); $('ot').textContent = 'Pauza'; $('os').textContent = touch ? "Gaz o'zi bosiladi. Burilishda Drift, to'g'ri yo'lda Nitro." : "Yo'nalish: strelkalar yoki WASD. Drift: Probel. Nitro: Shift yoki N. Qaytadan: R."; $('ol').hidden = $('sh').hidden = true; $('again').textContent = 'Davom etish'; }
  const resume = () => { if (state === 'pause') { show('race'); snd.start(); } };
  $('go').onclick = start; $('pz').onclick = pause; $('again').onclick = () => state === 'pause' ? resume() : start(); $('home').onclick = home;
  addEventListener('hashchange', () => { const d = decode(location.hash); if (d) { duel = d; useGhost(); if (state === 'menu') { setMode(d.mode); note(); } } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.quiet(); } });

  function link() { const n = cleanName($('nm').value); const base = /claude/.test(location.hostname) || location.protocol === 'file:' ? G.shareUrl : location.origin + location.pathname; return base + '#' + encode(pick, mode, me.o.splits, n); }
  const relink = () => { const u = link(); $('tg').href = 'https://t.me/share/url?url=' + encodeURIComponent(u) + '&text=' + encodeURIComponent(`${G.name}: vaqtim ${fmt(me.o.splits.at(-1))}. Yutib ko'r!`); };
  $('nm').value = store.get('name') || ''; $('nm').oninput = () => { store.set('name', $('nm').value); relink(); };
  $('cp').onclick = async () => { const u = link(); try { await navigator.clipboard.writeText(u); $('cp').textContent = 'Nusxalandi'; } catch { const i = document.createElement('input'); i.value = u; $('sh').append(i); i.select(); const ok = document.execCommand?.('copy'); i.remove(); $('cp').textContent = ok ? 'Nusxalandi' : 'Nusxalab bo‘lmadi'; } setTimeout(() => { $('cp').textContent = 'Havolani nusxalash'; }, 1800); };
  function results() {
    const t = me.o.splits.at(-1), old = best(), rec = !old || t < old; if (rec) store.set('best' + mode, t);
    const rows = all.map(a => ({ n: a.name, c: G.cars[a.car].name, me: a.me, t: a.o.done ? a.o.splits.at(-1) : a.o.t + Math.max(0, RACE - a.o.prog) / Math.max(35, a.o.prog / a.o.t) })).sort((a, b) => a.t - b.t); rank = rows.findIndex(r => r.me) + 1;
    $('ot').textContent = duel ? (t < duel.total ? `${duel.name} yutqazdi!` : `${duel.name} tezroq`) : rank === 1 ? "G'alaba!" : `${rank}-o'rin`; $('os').textContent = `Vaqtingiz ${fmt(t)}` + (duel ? `, ${duel.name}: ${fmt(duel.total)}` : rec ? (old ? ', yangi rekord!' : '') : `, rekord ${fmt(old)}`);
    $('ol').hidden = $('sh').hidden = false; $('ol').replaceChildren(...rows.map((r, i) => { const l = document.createElement('li'); if (r.me) l.className = 'me'; for (const x of [i + 1, `${r.n}, ${r.c}`, fmt(r.t)]) { const s = document.createElement('span'); s.textContent = x; l.append(s); } return l; })); $('again').textContent = 'Yana poyga'; relink(); show('done'); snd.quiet();
  }

  // ---------- Boshqaruv ----------
  const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'b', KeyS: 'b', Space: 'd', ShiftLeft: 'n', ShiftRight: 'n', KeyN: 'n', ControlLeft: 'n' };
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = KM[e.code]; if (state === 'race' || state === 'count') { if (k) { key[k] = 1; e.preventDefault(); } if (e.code === 'KeyR') start(); if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) pause(); if (e.code === 'KeyM') setMute(!muted); } else if (e.repeat) return; else if (state === 'pause' && (e.code === 'KeyP' || e.code === 'Escape')) resume(); else if (state === 'menu') { if (k === 'l') choose(pick - 1); if (k === 'r') choose(pick + 1); if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') start(); } });
  addEventListener('keyup', e => { const k = KM[e.code]; if (k) key[k] = 0; }); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
  { const pads = [...$('pads').children], pts = new Map(), upd = () => { for (const k in tp) tp[k] = 0; for (const k of pts.values()) if (k) tp[k] = 1; pads.forEach(b => b.classList.toggle('on', !!tp[b.dataset.k])); }, hit = e => { for (const b of pads) { const r = b.getBoundingClientRect(); if (e.clientX > r.left - 14 && e.clientX < r.right + 14 && e.clientY > r.top - 24 && e.clientY < r.bottom + 30) return b.dataset.k; } return null; };
    $('pads').addEventListener('pointerdown', e => { e.preventDefault(); if (e.target.releasePointerCapture && e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId); pts.set(e.pointerId, hit(e)); upd(); }); addEventListener('pointermove', e => { if (pts.has(e.pointerId)) { pts.set(e.pointerId, hit(e)); upd(); } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (pts.delete(e.pointerId)) upd(); }); addEventListener('contextmenu', e => e.preventDefault()); }
  const input = () => { if (auto) { const i = pilot(me.o, 1, 0); i.nitro = me.o.n > .5 || me.o.on; return i; } const l = key.l || tp.l, r = key.r || tp.r, hand = !!(key.d || tp.d); return { steer: (r ? 1 : 0) - (l ? 1 : 0), gas: !!(key.u || (touch && !key.b)), brake: !!key.b, hand, nitro: !!(key.n || tp.n) }; };

  // ---------- Kichik xarita ----------
  const mm = (() => { const xs = track.S.map(p => p.x), zs = track.S.map(p => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), k = 96 / Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0); return (x, z) => [(x - x0) * k + 2, (z - z0) * k + 2]; })();
  $('mp').setAttribute('d', track.S.filter((_, i) => i % 8 === 0).map((p, i) => (i ? 'L' : 'M') + mm(p.x, p.z).map(v => v.toFixed(1)).join(' ')).join('') + 'Z'); const dots = Array.from({ length: 7 }, (_, i) => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', i === 5 ? 5 : 3.4); c.setAttribute('fill', i === 5 ? '#ffb000' : i === 6 ? '#35d4e6' : '#fff'); c.setAttribute('stroke', '#0009'); $('md').append(c); return c; });

  // ---------- Bir qadam ----------
  function tickRace(dt) {
    now += dt;
    for (const a of all) { snap(a); const o = a.o; let inp;
      if (a.me && !o.done) inp = input();
      else { a.tl -= dt; if (a.tl <= 0 || a.tl !== a.tl) { a.tl = .25; let L = a.lane || 0; for (const b of all) if (b !== a) { let ds = b.o.prog - o.prog; if (ds > 0 && ds < 22 && Math.abs(b.o.d - o.d) < 2.3 && b.o.v < o.v + 2) L = b.o.d + (b.o.d > 0 ? -3.8 : 3.8); } a.want = clamp(L + Math.sin(now * .23 + a.wob) * 1.4, -6.6, 6.6); }
        a.cur = (a.cur ?? o.d) + ((a.want ?? 0) - (a.cur ?? o.d)) * Math.min(1, dt * 1.1); inp = pilot(o, a.skill || .9, a.cur); const gap = me.o.prog - o.prog; if (!a.me) { inp.boost = a.pow + clamp(gap / 900, -.16, .10); inp.nitro = o.n > .92 || (o.on && o.n > .3) ? track.S[(o.i + 20) % track.N].k < .008 : false; } else { inp.nitro = false; inp.boost = .75; } }
      step(o, inp, dt); if (o.done && !a.fin) { a.fin = true; finish.push(a); }
      if (a.me) event(o); }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], k = collide(a.o, b.o); if (k && (a.me || b.me)) { const r = a.me ? b : a, dv = me.o.v - r.o.v; if (now - lastWarn > .25) { lastWarn = now; shake = Math.max(shake, k * .8); snd.hit(k); fx.sparks((a.o.x + b.o.x) / 2, .5, (a.o.z + b.o.z) / 2, me.o.va, me.o.v * .8, 12); } if ((me.o.on || dv > 14) && r.o.spin <= 0 && r.o.prog > me.o.prog - 3) { r.o.spin = 1.3; r.o.v *= .62; me.o.n = Math.min(1, me.o.n + .25); say(`${r.name} chetga surildi`); snd.hit(1); } } }
  }
  function event(o) { const e = o.ev; if (!e) return; if (e === 'bottle') { say('Nitro!', .7); snd.beep(880, .12); snd.beep(1320, .22); } else if (e === 'wall') { if (now - lastWarn > .2) { lastWarn = now; snd.hit(clamp(o.hit, .2, 1)); shake = Math.max(shake, o.hit * .9); const p = at(o.s, o.hitSide * (track.wall - .1)); fx.sparks(p.x, .5, p.z, o.va, o.v, 16); } } else if (e === 'land') { shake = Math.max(shake, .7); snd.hit(.8); if (me.trick) { say('Parvoz! Nitro +', 1); o.n = Math.min(1, o.n + .2); me.trick = 0; } } else if (e === 'nitro') shake = Math.max(shake, .25); }

  // ---------- Ko'rinish ----------
  const T = V(0, 0, 0), look = V(0, 0, 0), foc = V(0, 0, 0);
  function pose(a, al, dt, t) {
    const o = a.o, p = a.prev, m = a.m, x = p.x + (o.x - p.x) * al, z = p.z + (o.z - p.z) * al, y = p.y + (o.y - p.y) * al, h = p.h + wrap(o.h - p.h) * al; a.x = x; a.y = y; a.z = z; a.h = h;
    m.position.set(x, .02 + y, z); m.rotation.y = h + (o.spin > 0 ? (1 - (o.spin / 1.3 - 1) ** 2) * 0 + (1 - o.spin / 1.3) ** .7 * 6.283 : 0);
    const air = o.y > .25 && o.air > .05, grade = o.y > .02 && !air ? -Math.atan(RAMP.h / RAMP.len) : air ? clamp(-o.vy * .022, -.16, .16) : 0, dv = (o.v - (a.pv ?? o.v)) / Math.max(dt, .004); a.pv = o.v; a.sa = (a.sa || 0) + (clamp(dv, -30, 26) - (a.sa || 0)) * Math.min(1, dt * 6);
    a.pitch += (grade - a.pitch) * Math.min(1, dt * 12); a.roll += (o.st * Math.min(1, Math.abs(o.v) / 30) * .055 - a.roll) * Math.min(1, dt * 7); if (a.me && air && o.air > .1 && o.vy > 5 && o.on && !a.trick) a.trick = .001; if (a.trick) a.trick = Math.min(1, a.trick + dt / 1.15);
    const tr = a.trick ? a.trick * a.trick * (3 - 2 * a.trick) * 6.2832 : 0; m.rotation.x = a.pitch; m.body.rotation.set(-a.sa * .0011, 0, a.roll + tr); m.body.position.y = tr ? Math.sin(a.trick * Math.PI) * .5 + .7 * (1 - Math.cos(tr)) * .5 : Math.sin(t * 31 + a.wob) * Math.min(1, o.v / 60) * .004;
    for (const w of m.wheels) { w.spin.rotation.x += o.v * dt / w.r; if (w.front) w.w.rotation.y = -o.st * .42 / (1 + Math.abs(o.v) / 40) + clamp(-o.slip, -.35, .35); w.w.visible = !tr; }
    const md = G.modes[mode]; a.br = state === 'race' && dv < -8 ? 1 : 0; m.setLamps(md.head, .25 + md.head * .75, a.br); m.beam.visible = beamM.visible && !air && !a.me; if (!a.me) { const d = (x - cam.position.x) ** 2 + (z - cam.position.z) ** 2; m.lod(d > (tier === 2 ? 1300 : tier ? 500 : 160)); m.visible = m.visible && true; }
    a.fl = (a.fl || 0) + ((o.on ? 1 : 0) - (a.fl || 0)) * Math.min(1, dt * 12); m.flame.set(a.fl, t);
    if (state === 'race' && Math.abs(o.slip) > .17 && o.v > 18 && !air && Math.random() < dt * 70 * Q.fx) for (const s of [-.7, .7]) fx.puff(x - Math.sin(h) * 1.4 + Math.cos(h) * s, z - Math.cos(h) * 1.4 - Math.sin(h) * s, Math.sin(o.va) * o.v, Math.cos(o.va) * o.v, .20 + .2 * Math.abs(o.slip), [.85, .55, .16][mode]);
  }
  function camera(dt, t) {
    const o = me.o; if (state === 'menu') { menuT += dt; const w = innerWidth / innerHeight, a = me.h + 2.55 + Math.sin(menuT * .16) * .75, d = w < .8 ? 8.6 : 5.9; cam.position.set(me.x + Math.sin(a) * d, 1.05 + Math.sin(menuT * .11) * .25, me.z + Math.cos(a) * d); look.set(me.x, w < .8 ? .25 : .55, me.z); cam.fov = w < .8 ? 50 : 40; cam.setViewOffset(innerWidth, innerHeight, w < .8 ? 0 : -innerWidth * .13, w < .8 ? innerHeight * -.04 : 0, innerWidth, innerHeight); cam.lookAt(look); cam.updateProjectionMatrix(); return; }
    if (cam.view) cam.clearViewOffset();
    if (state === 'done') { endT += dt; const a = me.h + 2.5 + endT * .22; cam.position.set(me.x + Math.sin(a) * 6.4, 1.3, me.z + Math.cos(a) * 6.4); look.set(me.x, .7, me.z); cam.fov = 46; cam.lookAt(look); cam.updateProjectionMatrix(); return; } endT = 0;
    const sp = Math.max(0, o.v), k = clamp(sp / 80, 0, 1.1), port = innerWidth < innerHeight, dir = me.h + wrap(o.va - me.h) * .55; cy += wrap(dir - cy) * Math.min(1, dt * (5 + k * 3)); roll += (-o.st * k * .035 - roll) * Math.min(1, dt * 4); camY += (me.y * .8 - camY) * Math.min(1, dt * 6); shake = Math.max(0, shake - dt * 1.6);
    const dist = 5.5 + k * .8 - (me.fl || 0) * .55 + (port ? 1.7 : 0), hgt = 2.0 + (port ? .35 : 0) - k * .22, q = calm ? 0 : shake * .16 + k * k * .010 + (me.fl || 0) * .016, n = f => Math.sin(t * f) * .6 + Math.sin(t * f * 1.7 + 2) * .4;
    let cx = me.x - Math.sin(cy) * dist, cz = me.z - Math.cos(cy) * dist; { const p = track.S[o.i], dx = cx - p.x, dz = cz - p.z, d = -dx * p.tz + dz * p.tx, l = track.wall - .35; if (Math.abs(d) > l) { const e = d - Math.sign(d) * l; cx += p.tz * e; cz -= p.tx * e; } }
    cam.position.set(cx + n(47) * q, hgt + camY + n(53) * q, cz + n(41) * q); look.set(me.x + Math.sin(cy) * 7, 1.02 + me.y * .85, me.z + Math.cos(cy) * 7); cam.lookAt(look); cam.rotateZ(roll);
    const f = (port ? 72 : 60) + k * k * 17 + (me.fl || 0) * 9; cfov += (f - cfov) * Math.min(1, dt * 5); cam.fov = cfov; cam.updateProjectionMatrix();
  }

  let ratio = Math.min(devicePixelRatio || 1, Q.dpr), cw = 0, ch = 0, slow = 0, frames = 0, ft = 0; const size = () => { cw = innerWidth; ch = innerHeight; R.setPixelRatio(ratio); comp.setSize(cw, ch); cam.aspect = cw / ch; cam.updateProjectionMatrix(); fx.setH(ch * ratio / (2 * Math.tan(cam.fov * .0087))); }; addEventListener('resize', size); size();
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); state = 'lost'; $('hud').hidden = $('menu').hidden = $('over').hidden = true; fail('Grafika to‘xtadi. Sahifani yangilang.'); });
  const hudC = {}, put = (id, v) => { if (hudC[id] !== v) { hudC[id] = v; $(id).textContent = v; } };
  function hud() {
    const o = me.o; rank = 1 + all.filter(a => a !== me && (a.fin && !me.fin ? true : a.o.prog > o.prog)).length; put('pn', rank); put('pt', '/' + all.length); put('lap', `${clamp(Math.floor(Math.max(0, o.prog) / track.len) + 1, 1, G.laps)}/${G.laps} aylana`);
    let g = ''; if (duel && o.t > 2) { const d = duel.pos(o.t) - o.prog, s = d / Math.max(15, o.v); g = `\n${duel.name} ${s > 0 ? '−' : '+'}${Math.abs(s).toFixed(1)} s`; } put('time', fmt(o.t) + g); put('sv', Math.round(Math.abs(o.v) * 3.6)); $('nb').style.transform = `scaleX(${o.n.toFixed(3)})`; $('nit').classList.toggle('on', o.on);
    all.forEach((a, i) => { const [x, y] = mm(a.o.x, a.o.z); dots[i].setAttribute('cx', x.toFixed(1)); dots[i].setAttribute('cy', y.toFixed(1)); }); if (ghost && duel) { const p = at(duel.pos(o.t)), [x, y] = mm(p.x, p.z); dots[6].setAttribute('cx', x); dots[6].setAttribute('cy', y); } dots[6].style.display = ghost ? '' : 'none';
    if (Math.abs(wrap(o.h - track.S[o.i].h)) > 2 && o.v > 4 && o.spin <= 0) say("Teskari yo'nalish!", .3);
  }
  let lastT = performance.now(), T0 = 0; const DT = 1 / 120;
  function frame(ts) {
    if (state === 'lost') return; requestAnimationFrame(frame); const raw = Math.max(0, (ts - lastT) / 1000); lastT = ts; const dt = Math.min(raw, .1); T0 += dt; const t = T0;
    // sekin qurilmada piksel zichligini kamaytirish
    if (raw < .25 && state !== 'pause') { ft += raw; if (++frames >= 50) { const f = ft / frames; if (f > 1 / 42 && ratio > .62) { if (++slow > 1) { ratio = Math.max(.6, ratio * .85); size(); slow = 0; } } else slow = 0; frames = 0; ft = 0; } }
    if (state === 'count') { const b = Math.ceil(cd - .6); cd -= dt; const n = Math.ceil(cd - .6); if (n !== b || !$('cnt').textContent) { if (n > 0) { $('cnt').textContent = n; snd.beep(440, .16); } else { $('cnt').innerHTML = '<span>Olg‘a!</span>'; snd.beep(880, .5, .22); state = 'race'; } $('cnt').className = ''; void $('cnt').offsetWidth; $('cnt').className = 'p'; } }
    const pausedNow = state === 'pause'; if (state === 'race' || state === 'done') { acc += dt; let g = 0; while (acc >= DT && g++ < 14) { tickRace(DT); acc -= DT; } if (g >= 14) acc = 0; if (state === 'race' && me.o.done) results(); } else { acc = DT; all.forEach(snap); }
    const al = clamp(acc / DT, 0, 1), vd = pausedNow ? 0 : dt; for (const a of all) if (a.m.visible) pose(a, al, vd, t); camera(vd, t);
    if (ghost && duel && ghost.visible) { const s = duel.pos(me.o.t), p = at(s, 1.2); ghost.position.set(p.x, .02, p.z); ghost.rotation.y = p.h; }
    const o = me.o, md = G.modes[mode], fw = state === 'menu' ? 0 : Q.shadowR * .55; foc.set(me.x + Math.sin(cy) * fw, 0, me.z + Math.cos(cy) * fw); if (state === 'menu') foc.set(me.x, 0, me.z); U.gHead.value = md.head > .3 ? md.head : 0; U.gHeadPos.value.set(me.x + Math.sin(me.h) * 1.6, .75 + me.y, me.z + Math.cos(me.h) * 1.6); U.gHeadDir.value.set(Math.sin(me.h), -.035, Math.cos(me.h)).normalize();
    world.update(cam.position, foc, t, state === 'race' ? o.got : null, o.t); fx.update(vd, cam.position, cy, state === 'race' ? o.v : 0);
    const k = state === 'race' ? clamp((o.v - 25) / 50, 0, 1) : 0; speed.set('amt', k * .75 + (state === 'race' ? (me.fl || 0) * .55 : 0)); speed.set('hit', state === 'race' ? o.hit * .6 : 0); speed.set('nit', state === 'race' ? me.fl || 0 : 0);
    if (state === 'race') { hud(); snd.update(o.v, G.cars[pick].top * 1.05, input().gas, o.y > .3 ? 0 : Math.abs(o.slip), o.on, true); } else if (state === 'count') { hud(); snd.update(0, 60, key.u, 0, false, false); }
    if (msgT > 0 && (msgT -= dt) <= 0) $('msg').classList.remove('on');
    R.info.reset(); comp.render(dt);
  }
  setMode(duel ? duel.mode : mode); choose(pick); pose(me, 1, .016, 0); world.update(cam.position, foc, 0); if (R.compileAsync) await R.compileAsync(scene, cam).catch(() => {}); tick(); show('menu'); $('lb').style.width = '100%'; $('load').classList.add('off'); requestAnimationFrame(ts => { lastT = ts; frame(ts); });
  window.game = { get s() { return { state, rank, now, tier, ratio, v: me.o.v, prog: me.o.prog, d: me.o.d, calls: R.info.render.calls, tris: R.info.render.triangles, race: RACE, n: me.o.n, all: all.map(a => [a.name, Math.round(a.o.prog), +a.o.v.toFixed(1), +a.o.d.toFixed(1)]) }; }, start, home, choose, setMode, warp(f, v = 55) { const s = f * track.len; all.forEach((a, i) => { const p = at(s + (a.me ? 0 : 9 + i * 7), a.me ? 1 : a.lane * .8); Object.assign(a.o, { x: p.x, z: p.z, h: p.h, va: p.h, v, y: 0, s: ((s + (a.me ? 0 : 9 + i * 7)) % track.len + track.len) % track.len, prog: s + (a.me ? 0 : 9 + i * 7) }); a.o.i = Math.round(a.o.s / track.step) % track.N; a.o.d = 0; a.cur = a.lane; }); cy = me.o.h; }, me: () => me.o, sim(sec) { for (let i = 0; i < sec * 120 && !me.o.done; i++) tickRace(DT); return [rank, +me.o.t.toFixed(1), me.o.done]; }, link, auto(v) { auto = v; } };
}
main().catch(e => { console.error(e); fail("O'yin yuklanmadi. Internetni tekshirib, sahifani yangilang."); });
