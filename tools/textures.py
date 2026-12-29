"""Fasad, zamin va osmon teksturalari: python tools/textures.py CHIQISH HDRI_PAPKA ASFALT_PAPKA"""
import sys, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, zoom
out, hd, asp = sys.argv[1:4]; rng = np.random.default_rng(5); S = 1024
def noise(s, sig, seed=0, shape=(S, S)): n = gf(np.random.default_rng(seed).standard_normal(shape), sig, mode='wrap'); return n/n.std()
class Fac:
    """balandlik xaritasi (m) va ranglardan fasad; modul o'lchami metrda"""
    def __init__(s, w, h, base, rough=.8): s.w, s.h = w, h; s.H = np.zeros((S, S)); s.C = np.ones((S, S, 3))*base; s.R = np.full((S, S), rough); s.M = np.zeros((S, S)); s.E = np.zeros((S, S, 3))
    def box(s, x0, y0, x1, y1, z=None, col=None, rough=None, metal=None, dz=None, em=None):
        a, b = sorted((int(round(S-y1/s.h*S)), int(round(S-y0/s.h*S)))); c, d = int(round(x0/s.w*S)), int(round(x1/s.w*S)); q = (slice(max(a, 0), b), slice(max(c, 0), d))
        if z is not None: s.H[q] = z
        if dz: s.H[q] += dz
        if col is not None: s.C[q] = col
        if rough is not None: s.R[q] = rough
        if metal is not None: s.M[q] = metal
        if em is not None: s.E[q] = em
        return q
    def win(s, x0, y0, x1, y1, fr=(.2, .2, .22), z=-.18, lit=.4, mull=(1, 1), seed=0, tint=(.05, .065, .08)):
        r = np.random.default_rng(int(x0*97+y0*1013+seed)); s.box(x0, y0, x1, y1, z+.05, fr, .5, 0); f = .05; nx, ny = mull; on = True; warm = np.array([(1., .72, .42), (1., .82, .6), (.85, .92, 1.), (1., .62, .3)][r.integers(4)])*r.uniform(.35, 1)
        for i in range(nx):
            for j in range(ny):
                xa, xb = x0+f+(x1-x0-f)*i/nx, x0+(x1-x0-f)*(i+1)/nx; ya, yb = y0+f+(y1-y0-f)*j/ny, y0+(y1-y0-f)*(j+1)/ny
                q = s.box(xa, ya, xb, yb, z, tint, .06, .55); hh, ww = s.H[q].shape
                if r.random() < .55: # parda
                    k = max(1, int(ww*r.uniform(.15, .5))); p = (q[0], slice(q[1].start, q[1].start+k)); s.C[p] = np.array([.42, .39, .34])*r.uniform(.4, .8); s.M[p] = .1
                if on: g = np.linspace(1, .55, hh)[:, None]*(.8+.2*np.sin(np.linspace(0, 9, ww))[None]); s.E[q] = (g[..., None]*warm)
    def save(s, name, grime=.10):
        k = S/s.w; ao = np.clip(1-2.2*np.maximum(gf(s.H, .22*k, mode='wrap')-s.H, 0)-1.1*np.maximum(gf(s.H, .7*k, mode='wrap')-s.H, 0), .28, 1)
        sh = np.zeros_like(s.H); 
        for d in (.1, .25, .45, .7): sh = np.maximum(sh, np.clip((np.roll(s.H, int(d*k), 0)-s.H-d*.55)*3, 0, 1)) # yuqoridagi chiqiq soyasi
        g = 1+grime*(.45*noise(S, (60, 3), 3)+.5*noise(S, 40, 4)+.35*noise(S, 1.2, 5)); m = s.M < .3
        c = s.C*(np.where(m, g, 1)*ao*(1-.45*sh))[..., None]
        dy, dx = np.gradient(gf(s.H, .8)*k); n = np.dstack([-dx, dy, np.ones_like(dx)]); n /= np.linalg.norm(n, axis=2)[..., None]
        sv = lambda a, f, q=86: Image.fromarray((np.clip(a, 0, 1)*255).astype('u1')).save(f'{out}/{f}.jpg', quality=q)
        sv(np.clip(c, 0, 1)**(1/2.2), name+'_c'); sv(n*.5+.5, name+'_n', 88); sv(np.dstack([ao, np.clip(s.R+np.where(m, .05*noise(S, 3, 9), 0), .03, 1), s.M]), name+'_m'); sv(gf(s.E, (.6, .6, 0))**(1/2.2), name+'_e', 82)

# A: klassik oq-krem turar joy (4 oraliq x 3 qavat)
f = Fac(14.4, 10.2, (.74, .68, .58))
for j in range(3):
    y = j*3.4; f.box(0, y, 14.4, y+.16, .12, (.80, .75, .66)); f.box(0, y+.16, 14.4, y+.24, .06)
    for i in range(4):
        x = i*3.6; f.box(x-.0, y+.24, x+.28, y+3.4, .10, (.80, .75, .66)); f.box(x+3.32, y+.24, x+3.6, y+3.4, .10, (.80, .75, .66)); f.box(x+.98, y+.55, x+2.62, y+3.02, .07, (.84, .80, .72)); f.box(x+.86, y+2.94, x+2.74, y+3.10, .16, (.82, .77, .69)); f.win(x+1.15, y+.42, x+2.45, y+2.86, (.17, .13, .10), mull=(2, 1), seed=1)
        if (i+j) % 2 == 0: # frantsuz balkoni
            f.box(x+.75, y+.36, x+2.85, y+.46, .34, (.62, .57, .5))
            for q in np.arange(x+.80, x+2.82, .12): f.box(q, y+.46, q+.035, y+1.38, .30, (.03, .03, .035), .4, .1)
            f.box(x+.78, y+1.36, x+2.82, y+1.42, .33, (.03, .03, .035), .4, .1)
f.save('classic')
# B: zamonaviy, shisha balkonli
f = Fac(16, 9.6, (.70, .69, .67))
for j in range(3):
    y = j*3.2
    f.box(0, y, 16, y+.32, .10, (.76, .75, .73)); f.box(5.4, y+.3, 7.3, y+3.2, .02, (.25, .13, .09)); f.box(13.4, y+.3, 14.2, y+3.2, .02, (.25, .13, .09))
    for x0, x1 in ((.4, 5.1), (8.6, 13.1)): f.box(x0, y+.3, x1, y+3.2, -1.0, (.40, .39, .38)); [f.win(x0+.25+k*(x1-x0-.3)/3, y+.4, x0+.1+(k+1)*(x1-x0-.3)/3, y+2.95, (.07, .07, .08), -1.05, .42, seed=2) for k in range(3)]; f.box(x0-.08, y+.08, x1+.08, y+.32, .25, (.80, .79, .77)); f.box(x0, y+.34, x1, y+1.42, .22, (.16, .21, .23), .08, .5); f.box(x0, y+1.40, x1, y+1.47, .26, (.12, .12, .13), .35, .6); [f.box(q, y+.32, q+.05, y+1.45, .25, (.12, .12, .13), .35, .6) for q in np.linspace(x0, x1-.05, 4)]
    f.win(5.7, y+.55, 7.0, y+2.8, (.06, .06, .07), mull=(2, 1), seed=3); f.win(14.5, y+.9, 15.7, y+2.7, (.06, .06, .07), seed=4); f.win(7.6, y+1.2, 8.3, y+2.6, (.06, .06, .07), seed=5)
f.save('modern')
# C: ko'k oynali minora
for nm, tint, fin, ro in (('glass', (.045, .070, .105), (.12, .14, .17), .05), ('gold', (.10, .075, .05), (.38, .26, .16), .07)):
    f = Fac(12, 14.4, tint, ro); f.M[:] = .92; r = np.random.default_rng(8)
    for j in range(4):
        y = j*3.6; f.box(0, y, 12, y+.75, 0, np.array(tint)*.55, .22, .8); f.box(0, y+.72, 12, y+.80, .05, fin, .3, .9)
        run = 0
        for i in range(8):
            x = i*1.5; q = f.box(x, y+.8, x+1.5, y+3.6, 0, np.array(tint)*r.uniform(.75, 1.25)); f.H[q] += np.linspace(-1, 1, f.H[q].shape[1])[None]*r.uniform(-.006, .006)+np.linspace(-1, 1, f.H[q].shape[0])[:, None]*r.uniform(-.006, .006)
            if run <= 0: run = r.integers(1, 5); cc = np.array([(1., .86, .66), (.8, .9, 1.)][r.integers(2)])*r.uniform(.3, .9)
            if run > 0: f.E[q] = cc*np.linspace(1, .35, f.E[q].shape[0])[:, None, None]; run -= 1
    for i in range(8): f.box(i*1.5-.03, 0, i*1.5+.03, 14.4, .10 if nm == 'glass' else .22, fin, .3, .9)
    f.save(nm, .02)
# D: panel uy
f = Fac(12.8, 8.4, (.62, .47, .34))
for j in range(3):
    y = j*2.8; f.box(0, y, 12.8, y+.05, -.03, (.3, .23, .18))
    for i in range(4):
        x = i*3.2; f.box(x-.025, y, x+.025, y+2.8, -.03, (.3, .23, .18)); 
        if i in (1, 2): f.box(x+.3, y+.05, x+2.9, y+2.6, -.7, (.30, .23, .18)); f.win(x+.5, y+.9, x+2.7, y+2.4, (.6, .58, .54), -.72, .4, (3, 1), seed=6); f.box(x+.2, y+.05, x+3.0, y+1.15, .1, (.70, .58, .45)); 
        else: f.win(x+.75, y+.85, x+2.45, y+2.35, (.62, .6, .57), -.12, .4, (2, 1), seed=7)
        if (i*3+j) % 4 == 0: f.box(x+.3, y+.35, x+1.1, y+.8, .35, (.66, .66, .64), .5)
f.save('panel', .16)
# E: birinchi qavat do'konlari
f = Fac(20, 5, (.36, .34, .32), .6); r = np.random.default_rng(11)
for i in range(4):
    x = i*5; q = f.box(x+.35, .25, x+4.65, 3.5, -.35, (.06, .07, .08), .05, .5); hh, ww = f.E[q].shape[:2]; w = np.array([(1., .84, .62), (1., .93, .82), (.86, .94, 1.), (1., .78, .5)][i]); sh = np.ones((hh, ww))
    for k in range(3): a = int(hh*(.25+.25*k)); sh[a:a+6] = .35
    for k in range(14): a, b = int(r.integers(ww-30)), int(r.integers(int(hh*.3), hh-40)); sh[b:b+int(r.integers(15, 40)), a:a+int(r.integers(8, 30))] *= r.uniform(.2, .8)
    f.E[q] = (sh*np.linspace(1, .5, hh)[:, None])[..., None]*w*.85; [f.box(x+.35+k*1.075-.03, .25, x+.35+k*1.075+.03, 3.5, -.28, (.05, .05, .055), .35, .7) for k in range(5)]
    c = [(.02, .22, .45), (.55, .05, .06), (.03, .30, .16), (.65, .32, .02)][i]; q = f.box(x+.3, 3.7, x+4.7, 4.5, .15, c, .3); f.E[q] = np.array(c)*1.1
    for k in range(r.integers(5, 9)): a = x+.9+k*.42; q = f.box(a, 3.92, a+.26, 4.28, .2, (.95, .95, .95), .3); f.E[q] = 1; q = f.box(a+.08, 3.92 if k % 2 else 4.05, a+.18, 4.18, .15, c); f.E[q] = np.array(c)
f.save('shop', .05)

# Plitka va maysa
def ground(name, C, H, R, px=500):
    dy, dx = np.gradient(H*px); n = np.dstack([-dx, dy, np.ones_like(dx)]); n /= np.linalg.norm(n, axis=2)[..., None]
    for a, s_ in ((np.clip(C, 0, 1)**(1/2.2), '_c'), (n*.5+.5, '_n')): Image.fromarray((a*255).astype('u1')).save(f'{out}/{name}{s_}.jpg', quality=85)
y, x = np.mgrid[:S, :S]; row = y//64; xx = (x+row % 2*64) % 128; edge = np.minimum(np.minimum(xx, 127-xx), np.minimum(y % 64, 63-y % 64)); idn = np.random.default_rng(2).random((16, 9))[row, ((x+row % 2*64)//128) % 8]
j = np.clip(edge/3, 0, 1); C = np.array([.40, .385, .36])*(.78+.32*idn+.05*noise(S, 1, 1)+.05*noise(S, 20, 2))[..., None]*(.45+.55*j)[..., None]; ground('paving', C, .004*gf(j, 1)+.0004*noise(S, 1.5, 3), None)
bl = np.zeros((S, S)); 
for k, (a, b) in enumerate(((1, 5), (4, 1.2), (2.5, 3), (1, 2))): bl = np.maximum(bl, noise(S, (a, b), 20+k))
bl = gf(bl, .5); t = np.clip((bl-.2)/2.2, 0, 1)[..., None]; p = np.clip(.5+.22*noise(S, 45, 30), 0, 1)[..., None]
ground('grass', (np.array([.018, .045, .010])*(1-t)+np.array([.13, .20, .045])*t)*(.8+.4*p)+np.array([.03, .015, 0])*(1-p)*.6, bl*.0025, None, 420)
for a, b in (('diff', 'c'), ('nor_gl', 'n'), ('rough', 'r')): Image.open(f'{asp}/asphalt_track/1k/asphalt_track_{a}_1k.jpg').convert('RGB').save(f'{out}/asphalt_{b}.jpg', quality=86)

# ---------- Osmon ----------
def rd(p):
    d = open(p, 'rb').read(); i = d.index(b'\n\n')+2; e = d.index(b'\n', i); t = d[i:e].split(); h, w = int(t[1]), int(t[3]); b = np.frombuffer(d, 'u1', offset=e+1); o = np.zeros((h, w, 4), 'u1'); k = 0
    for r_ in range(h):
        assert b[k] == 2 and b[k+1] == 2; k += 4
        for c in range(4):
            q = 0
            while q < w:
                n = int(b[k]); k += 1
                if n > 128: o[r_, q:q+n-128, c] = b[k]; k += 1; q += n-128
                else: o[r_, q:q+n, c] = b[k:k+n]; k += n; q += n
    return o[..., :3]*np.exp2(o[..., 3:].astype(float)-136)
meta = {}
def sky(name, A, gain, bright=None):
    h, w = A.shape[:2]; A = A*gain; L = A.mean(2); s = gf(L, 3, mode=('nearest', 'wrap')); i, k = np.unravel_index(s[:h//2].argmax(), (h//2, w)); meta[name] = dict(u=k/w, v=i/h)
    B = np.asarray(Image.fromarray((np.clip(np.sqrt(np.clip(A, 0, 6)/6), 0, 1)*255).astype('u1')).crop((0, 0, w, int(h*.56)))); Image.fromarray(B).save(f'{out}/sky_{name}.jpg', quality=90)
    E = np.dstack([zoom(np.clip(A[..., c], 0, 24), (128/h, 256/w), order=1, prefilter=False) if h < 200 else np.clip(A[..., c], 0, 24).reshape(128, h//128, 256, w//256).mean((1, 3)) for c in range(3)])
    if bright: E = bright(E)
    g = np.array([.22, .20, .18])*E[40:62].mean((0, 1)); E[66:] = E[66:]*.0+g # pastki yarim: shahar zamini
    M = np.clip(np.ceil(E.max(2)/16*255), 1, 255); rgb = E/(M[..., None]/255*16); Image.fromarray((np.vstack([np.clip(rgb, 0, 1), np.repeat((M/255)[..., None], 3, 2)])*255).round().astype('u1')).save(f'{out}/env_{name}.png')
P = lambda n: rd(f'{hd}/{n}_puresky/{n}_puresky_2k.hdr')
sky('kun', P('kloofendal_48d_partly_cloudy'), 1.0)
A = P('belfast_sunset'); sky('shom', A*np.array([1.12, 1, .98]), .9/np.percentile(A[400:500], 60))
A = P('qwantani_dusk_2'); L = A.mean(2, keepdims=True); A = (A*.3+L*.7); A /= A.max(); h, w = A.shape[:2]; el = np.clip(1-np.arange(h)/(h/2), 0, 1)[:, None, None]
N = np.array([.010, .016, .036])*(.6+.9*gf(np.random.default_rng(1).standard_normal((h, w)), (30, 90), mode='wrap')[..., None]*30*.2)+np.array([.20, .105, .045])*np.exp(-el*9)*.55
r = np.random.default_rng(3); st = np.zeros((h, w)); q = r.integers(0, h//2-90, 1500), r.integers(0, w, 1500); st[q] = r.random(1500)**9*0; N = N+gf(st, .5)[..., None]*np.array([.9, .95, 1])
def lamps(E):
    r = np.random.default_rng(4); E = E.copy()
    for k in range(90): i, j = r.integers(48, 64), r.integers(0, 256); E[i:i+2, j:j+r.integers(1, 3)] += np.array([(1, .66, .34), (1, .8, .55), (.6, .8, 1)][r.integers(3)])*r.uniform(1, 7)
    return E
sky('tun', np.clip(N, 0, None), 1.0, lamps); json.dump(meta, open(f'{out}/sky.json', 'w')); print(meta)
