"""Mashina modellarini yaratadi: python tools/cars.py CHIQISH_PAPKA
Kuzov hajmi yon, ust va old ko'rinish chiziqlaridan (metrda) hisoblanadi, chiroq, oyna va tirqishlar esa teksturaga chiziladi.
x: oldinga, y: yon, z: yuqoriga."""
import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from skimage.measure import marching_cubes
from scipy.interpolate import PchipInterpolator, RegularGridInterpolator
import fast_simplification, trimesh

# body: kaput-belbog'-yukxona yuqori chizig'i [x, z]; cab: [oyna tagi, tom oldi, tom o'rtasi, tom orqasi, orqa oyna tagi]
CARS = {
 'karvon': dict(L=4.48, W=1.735, axF=1.38, axR=-1.24, wr=.318, bot=.24,
   body=[(-2.24,.50),(-2.23,.86),(-2.17,1.05),(-1.70,1.09),(-1.0,1.03),(0,.985),(.85,.975),(1.35,.91),(1.85,.80),(2.12,.70),(2.22,.56),(2.24,.40)],
   cab=[(1.02,.93),(.30,1.42),(-.25,1.505),(-.95,1.46),(-1.72,1.05)], roofw=.60, nose=.24, tail=.15,
   pil=[.36,-.42,-1.22], light='cobalt', grille='split', tl='tall'),
 'saroy': dict(L=4.52, W=1.725, axF=1.36, axR=-1.24, wr=.305, bot=.22,
   body=[(-2.26,.48),(-2.25,.80),(-2.18,.99),(-1.72,1.02),(-1.0,.96),(0,.92),(.85,.90),(1.4,.84),(1.9,.73),(2.16,.62),(2.25,.50),(2.26,.38)],
   cab=[(1.08,.87),(.28,1.36),(-.30,1.44),(-.98,1.39),(-1.76,.98)], roofw=.575, nose=.32, tail=.24,
   pil=[.34,-.42,-1.24], light='slim', grille='bar', tl='wide'),
 'sulton': dict(L=4.93, W=1.855, axF=1.50, axR=-1.33, wr=.345, bot=.20,
   body=[(-2.46,.50),(-2.45,.84),(-2.36,1.03),(-1.95,1.05),(-1.1,1.0),(0,.94),(.95,.92),(1.5,.87),(2.05,.76),(2.34,.64),(2.45,.50),(2.46,.36)],
   cab=[(1.22,.89),(.28,1.38),(-.40,1.46),(-1.15,1.36),(-2.12,1.02)], roofw=.60, nose=.36, tail=.26,
   pil=[.34,-.50,-1.42], light='sharp', grille='big', tl='wide'),
 'chumoli': dict(L=3.64, W=1.60, axF=1.17, axR=-1.21, wr=.295, bot=.21,
   body=[(-1.82,.46),(-1.82,.80),(-1.79,1.02),(-1.3,1.04),(-.6,.99),(.2,.94),(.85,.93),(1.25,.86),(1.58,.74),(1.76,.60),(1.82,.46),(1.82,.36)],
   cab=[(1.02,.90),(.28,1.42),(-.35,1.52),(-1.40,1.45),(-1.78,1.00)], roofw=.60, nose=.30, tail=.16,
   pil=[.36,-.36,-1.12], light='round', grille='split', tl='small', hatch=1),
 'damdor': dict(L=3.49, W=1.40, axF=1.02, axR=-.85, wr=.262, bot=.25,
   body=[(-1.74,.46),(-1.745,.8),(-1.74,1.08),(-1.2,1.10),(-.6,1.10),(0,1.10),(.8,1.10),(1.42,1.08),(1.60,.98),(1.69,.80),(1.74,.56),(1.745,.40)],
   cab=[(1.60,1.02),(1.05,1.70),(.50,1.845),(-1.50,1.86),(-1.735,1.04)], roofw=.60, nose=.14, tail=.05,
   pil=[.82,-.02,-.86], light='box', grille='none', tl='column', hatch=1),
 'burgut': dict(L=4.27, W=1.79, axF=1.31, axR=-1.26, wr=.350, bot=.29,
   body=[(-2.13,.56),(-2.13,.92),(-2.08,1.13),(-1.6,1.14),(-.9,1.09),(0,1.05),(.75,1.04),(1.3,1.00),(1.75,.92),(2.02,.79),(2.12,.62),(2.13,.44)],
   cab=[(.98,1.00),(.32,1.52),(-.30,1.625),(-1.45,1.56),(-2.04,1.10)], roofw=.64, nose=.26, tail=.16,
   pil=[.36,-.42,-1.24], light='sharp', grille='big', tl='wide', hatch=1, clad=1),
}
RES = .015
def poly_sdf(P, A, B):
    """nuqtalar (A,B) uchun ko'pburchakgacha ishorali masofa"""
    P = np.asarray(P, float); d = np.full(A.shape, 1e9); ins = np.zeros(A.shape, bool); n = len(P)
    for i in range(n):
        ax, ay = P[i]; bx, by = P[(i+1) % n]; ex, ey = bx-ax, by-ay; l = ex*ex+ey*ey+1e-12
        t = np.clip(((A-ax)*ex+(B-ay)*ey)/l, 0, 1); d = np.minimum(d, np.hypot(A-ax-t*ex, B-ay-t*ey))
        c = (ay > B) != (by > B); ins ^= c & (A < (bx-ax)*(B-ay)/((by-ay) or 1e-12)+ax)
    return np.where(ins, -d, d)
def smooth(P, n=10):
    """Catmull-Rom orqali silliqlash (ochiq chiziq)"""
    P = np.asarray(P, float); Q = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for i in range(1, len(Q)-2):
        a, b, c, d = Q[i-1:i+3]
        for t in np.linspace(0, 1, n, endpoint=False): out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(out+[P[-1]])
def rmax(ds, r):
    m = np.maximum.reduce(ds); return np.minimum(m+r, 0)+np.sqrt(sum(np.maximum(d+r, 0)**2 for d in ds))-r
def smin(a, b, k):
    h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)

def build(c):
    L, W = c['L'], c['W']/2; H = max(p[1] for p in c['cab'])+.06
    xs, ys, zs = np.arange(-L/2-.06, L/2+.06, RES), np.arange(-.03, W+.19, RES), np.arange(.08, H, RES)
    X2, Z2 = np.meshgrid(xs, zs, indexing='ij'); top = smooth(c['body'], 12); bot = c['bot']
    f, r = c['axF'], c['axR']
    under = [(L/2-.03, bot+.03), (L/2-.12, bot-.03), (f-.4, bot), (r+.4, bot), (-L/2+.25, bot+.02), (-L/2+.03, bot+.12)]
    side = poly_sdf(np.vstack([top, under]), X2, Z2)
    cp = c['cab']; cs = smooth(cp, 12); cab = poly_sdf(np.vstack([cs, [(cp[-1][0]+.02, .7), (cp[0][0]-.05, .7)]]), X2, Z2)
    # ust ko'rinish
    X3, Y3 = np.meshgrid(xs, ys, indexing='ij'); n, t = c['nose'], c['tail']
    half = [(-L/2, 0), (-L/2, W*(.93-t)), (-L/2+.10, W*(.985-t*.4)), (-L/2+.45, W*.985), (-L/2+1.0, W), (0, W), (L/2-1.0, W), (L/2-.50, W*.975), (L/2-.16, W*(1-n*.42)), (L/2-.02, W*(1-n*1.25)), (L/2, W*.35), (L/2, 0)]
    half = np.vstack([half[:1], smooth(half[1:-1], 10), half[-1:]]); full = np.vstack([half, half[1:-1][::-1]*[1, -1]]); plan = poly_sdf(full, X3, Y3)
    belt = np.interp(xs, top[:, 0], top[:, 1]); zc = .30 if c is None else 0
    # kesim: pastdan belbog'gacha bo'rtiq, yelka chizig'i
    def sec(z, b): u = np.clip((z-bot)/(b-bot), 0, 1.2); return np.interp(u, [0, .12, .34, .62, .80, 1, 1.2], [.075, .03, .008, 0, .012, .045, .08])
    S = np.stack([sec(zs, b) for b in belt]) # (x,z)
    d_side = side[:, None, :]; d_plan = plan[:, :, None]+S[:, None, :]
    for ax in (f, r): # g'ildirak qanotlari bo'rtig'i
        q = np.hypot(X2-ax, Z2-c['wr']); d_plan = d_plan-(.020*np.exp(-((q-c['wr']-.09)/.075)**2)*(Z2 > .2))[:, None, :]
    body = rmax([np.broadcast_to(d_side, (len(xs), len(ys), len(zs))), d_plan], .075)
    zr = cp[2][1]; zb = cp[0][1]; hw = np.interp(zs, [zb-.2, zb, zr-.10, zr+.05], [W*.96, W*.925, c['roofw'], c['roofw']-.03])
    slope = np.cos(np.arctan2(W*.925-c['roofw'], zr-zb))
    taper = np.interp(xs, [cp[-1][0], cp[3][0], cp[2][0], cp[1][0], cp[0][0]], [.09, .025, 0, .01, .10])
    bow = lambda y: 0.13*(y/W)**2
    cs3 = np.stack([np.interp(xs+0, xs, xs)]*1)
    # oyna egri: chetlarda orqaga ketadi
    ri = RegularGridInterpolator((xs, zs), cab, bounds_error=False, fill_value=1.)
    XX, YY, ZZ = np.meshgrid(xs, ys, zs, indexing='ij'); mid = (cp[1][0]+cp[3][0])/2
    sh = np.where(XX > mid, bow(YY)*np.clip((XX-mid)/.8, 0, 1), -bow(YY)*.7*np.clip((mid-XX)/.8, 0, 1)); q = ri(np.stack([(XX+sh).ravel(), (ZZ+.035*(YY/W)**2).ravel()], 1)).reshape(XX.shape)
    lat = (YY-hw[None, None, :]+taper[:, None, None])*slope
    cabin = rmax([q, lat], .075)
    d = smin(body, cabin, .035)
    # oynalar biroz ichkarida
    gm = side_glass(c); m = np.asarray(gm.filter(ImageFilter.GaussianBlur(3))).astype(float)/255
    mi = RegularGridInterpolator((np.arange(m.shape[0])/PX, np.arange(m.shape[1])/PX-L/2-.1), m, bounds_error=False, fill_value=0)
    mk = mi(np.stack([(HT-Z2).ravel(), X2.ravel()], 1)).reshape(X2.shape); d = d+.011*mk[:, None, :]*(YY > W*.45)
    # g'ildirak o'rni
    for ax in (f, r):
        cy = np.hypot(XX-ax, ZZ-c['wr'])-(c['wr']+.042); d = np.maximum(d, -np.maximum(cy, (W-.30)-YY))
    # ko'zgu
    mx, mz = cp[0][0]-.36, zb+.105; e = np.sqrt(((XX-mx+(YY-W-.03)*.25)/.075)**2+((YY-W-.045)/.115)**2+((ZZ-mz)/.075)**2); d = smin(d, (e-1)*.075, .02)
    if c.get('clad'): d = np.minimum(d, np.maximum(np.abs(YY-c['roofw']+.05)-.014, np.maximum(np.abs(ZZ-np.interp(XX, cs[::-1, 0], cs[::-1, 1])+.0)-.030, np.abs(XX+.55)-.85)))
    v, fc, _, _ = marching_cubes(d, 0, spacing=(RES,)*3); v += [xs[0], ys[0], zs[0]]
    keep = v[:, 1][fc].min(1) >= -.001; fc = fc[keep]
    v, fc = fast_simplification.simplify(v.astype('f4'), fc, target_reduction=1-min(1, TRIS/2/len(fc)), agg=3)
    g = np.stack(np.gradient(d, RES), -1); gi = RegularGridInterpolator((xs, ys, zs), g, bounds_error=False, fill_value=None)
    nrm = gi(v); nrm[np.abs(v[:, 1]) < .012, 1] = 0; v[np.abs(v[:, 1]) < .012, 1] = 0; nrm /= np.linalg.norm(nrm, axis=1)[:, None]+1e-9
    nv = len(v); V = np.vstack([v, v*[1, -1, 1]]); N = np.vstack([nrm, nrm*[1, -1, 1]]); F = np.vstack([fc, fc[:, ::-1]+nv])
    return V, N, F

# ---------- Tekstura: yon, old, orqa, ust proyeksiyalar bitta atlasda ----------
PX, HT, LEN, A = 380, 1.96, 5.2, 2048
# atlas joylashuvi [x, y, w, h], hammasi 380 px/m
R_MIR, R_PLAIN = (1950, 1950), (1950, 1700)
R_SIDE, R_FRONT, R_REAR, R_TOP = (0, 0), (0, 750), (800, 750), (0, 1500)
def side_glass(c):
    im = Image.new('L', (int(LEN*PX), int(HT*PX)), 0); d = ImageDraw.Draw(im)
    for P in glass_polys(c): d.polygon([((x+c['L']/2+.1)*PX, (HT-z)*PX) for x, z in P], fill=255)
    return im
def glass_polys(c, grow=0):
    cs = smooth(c['cab'], 14); tp = smooth(c['body'], 14); cx, cz = cs[::-1, 0], cs[::-1, 1]
    up = lambda x: np.interp(x, cx, cz)-.085+grow*.4; lo = lambda x: np.interp(x, tp[:, 0], tp[:, 1])+.045-grow*.4
    out = []; a, b, r = c['pil']; x0 = c['cab'][0][0]-.10
    segs = [(b+.035, x0), (r+.03, b-.035), (c['cab'][-1][0]+(.16 if c.get('hatch') else .30), r-.03)]
    if c['L'] < 3.5: segs = [(a+.04, x0-.06), (b+.03, a-.04), (r+.03, b-.03), (c['cab'][-1][0]+.10, r-.03)]
    for s0, s1 in segs:
        s0, s1 = s0-grow, s1+grow; xx = np.linspace(s0, s1, 40); u, l = up(xx), lo(xx); ok = u-l > .03
        if ok.sum() < 3: continue
        xx, u, l = xx[ok], u[ok], l[ok]; out.append(list(zip(xx, u))+list(zip(xx[::-1], l[::-1])))
    return out

def draw(c, name):
    S = 2; mk = lambda col: Image.new('RGBA', (A*S, A*S), col)
    col = mk((22, 22, 24, 255)) # alfa: bo'yoq niqobi
    orm = mk((0, 70, 60, 255))     # R: old chiroq, G: g'adir-budurlik, B: metall, A: 255 - orqa chiroq
    hgt = Image.new('L', (A*S, A*S), 128)
    dc, do, dh = ImageDraw.Draw(col), ImageDraw.Draw(orm), ImageDraw.Draw(hgt); L, W = c['L'], c['W']/2; f, r, wr = c['axF'], c['axR'], c['wr']
    def pt(v, p):
        if v == 'S': q = (R_SIDE[0]+(p[0]+L/2+.1)*PX, R_SIDE[1]+(HT-p[1])*PX)
        elif v == 'F': q = (R_FRONT[0]+(p[0]+1.05)*PX, R_FRONT[1]+(HT-p[1])*PX)
        elif v == 'R': q = (R_REAR[0]+(p[0]+1.05)*PX, R_REAR[1]+(HT-p[1])*PX)
        else: q = (R_TOP[0]+(p[0]+L/2+.1)*PX, R_TOP[1]+(p[1]+.05)*PX)
        return (q[0]*S, q[1]*S)
    def poly(v, P, rgb, paint=0, rough=70, metal=0, head=0, tail=0, h=None, mir=True):
        for sg in ((1, -1) if v in 'FR' and mir else (1,)):
            Q = [pt(v, (p[0]*sg, p[1])) for p in P]; dc.polygon(Q, fill=(*rgb, 255 if paint else 0)); do.polygon(Q, fill=(head, rough, metal, 255-tail))
            if h is not None: dh.polygon(Q, fill=h)
    def line(v, P, w=.006, rgb=(18, 18, 20), h=60, mir=True, **k):
        for sg in ((1, -1) if v in 'FR' and mir else (1,)):
            Q = [pt(v, (p[0]*sg, p[1])) for p in P]; ww = max(2, int(w*PX*S)); dc.line(Q, fill=(*rgb, 0), width=ww, joint='curve'); do.line(Q, fill=(0, k.get('rough', 150), k.get('metal', 0), 255), width=ww); dh.line(Q, fill=h, width=ww+2)
    def ell(v, x, z, a, b, rgb, **k): t = np.linspace(0, 2*np.pi, 40); poly(v, [(x+a*np.cos(q), z+b*np.sin(q)) for q in t], rgb, **k)
    BLK, GL, CR = (14, 14, 16), (9, 13, 16), (205, 208, 212)
    cs = smooth(c['cab'], 14); tp = smooth(c['body'], 14); belt = lambda x: float(np.interp(x, tp[:, 0], tp[:, 1])); cabz = lambda x: float(np.interp(x, cs[::-1, 0], cs[::-1, 1]))
    bot = c['bot']; van = L < 3.5
    dc.rectangle([1760*S, 1760*S, 1840*S, 1840*S], fill=(6, 6, 7, 0)); do.rectangle([1760*S, 1760*S, 1840*S, 1840*S], fill=(0, 240, 0, 255))
    dc.rectangle([1900*S, 1900*S, 2047*S, 2047*S], fill=(150, 156, 162, 0)); do.rectangle([1900*S, 1900*S, 2047*S, 2047*S], fill=(0, 6, 255, 255))
    # --- yon ---
    gp = glass_polys(c); allx = [p for P in gp for p in P]; xm, xM = min(p[0] for p in allx), max(p[0] for p in allx)
    for P in glass_polys(c, .045): poly('S', P, BLK, rough=60) # qora ramka va ustunlar
    for P in gp: poly('S', P, GL, rough=8, h=112)
    if name in ('sulton', 'saroy'): xx = np.linspace(xm-.02, xM+.02, 40); line('S', [(x, belt(x)+.018) for x in xx], .014, CR, 150, rough=40, metal=255)
    a, b, q = c['pil']; sill = bot+.085
    d1 = c['cab'][0][0]-.12 if not van else 1.14; arch = r+wr+.10
    if van:
        for x in (d1-.06, a-.0, b, q): line('S', [(x, bot+.12), (x, belt(x)+.02)])
        line('S', [(a, .93), (-1.5, .93)], .012); 
    else:
        line('S', [(d1+.02, sill+.02), (d1+.04, .6), (d1-.03, belt(d1)+.02)]); line('S', [(b, sill+.0), (b, belt(b)+.02)]); line('S', [(arch+.04, sill), (arch+.03, .52), (q+.02, .74), (q, belt(q)+.02)])
    line('S', [(d1, sill), (arch+.04, sill)] if not van else [(d1-.06, bot+.12), (-.5, bot+.12)])
    for x in ([b+.17, q+.20] if not van else [a+.14, b-.60]): # tutqich
        z = belt(x)-.115; poly('S', [(x-.09, z-.012), (x+.09, z-.012), (x+.09, z+.018), (x-.09, z+.018)], (22, 22, 24), paint=1, h=190); line('S', [(x-.085, z-.02), (x+.085, z-.02)], .009)
    xx = np.linspace(-L/2+.35, L/2-.45, 40); line_z = [(x, belt(x)-.185) for x in xx]; Q = [pt('S', p) for p in line_z]; dh.line(Q, fill=150, width=int(.012*PX*S))
    poly('S', [(-L/2, bot-.1), (L/2, bot-.1), (L/2, bot+(.05 if not c.get('clad') else .15)), (-L/2, bot+(.05 if not c.get('clad') else .15))], (20, 20, 22), rough=190)
    if c.get('clad') or van is None:
        for ax in (f, r): t = np.linspace(-.15, np.pi+.15, 40); poly('S', [(ax+(wr+.115)*np.cos(k), wr+(wr+.115)*np.sin(k)) for k in t]+[(ax+(wr+.01)*np.cos(k), wr+(wr+.01)*np.sin(k)) for k in t[::-1]], (22, 22, 24), rough=190)
    for ax in (f, r): t = np.linspace(-.3, np.pi+.3, 40); line('S', [(ax+(wr+.044)*np.cos(k), wr+(wr+.044)*np.sin(k)) for k in t], .012, (12, 12, 13), 110)
    line('S', [(L/2-.60, bot+.05), (L/2-.47, .56), (L/2-.50, .70)]); line('S', [(-L/2+.52, bot+.05), (-L/2+.42, .56), (-L/2+.40, .74)])
    ell('S', r-.05, belt(r)-.24, .075, .07, (22, 22, 24), paint=1, h=122); ell('S', d1+.23, .73, .035, .014, (225, 120, 20), rough=30)
    # --- old ---
    z0 = belt(L/2-.35); zg = belt(L/2-.12); yw = c['cab'][0]; wz0, wz1 = yw[1]+.045, cabz(c['cab'][1][0])-.045
    wyb, wyt = W*.925-.10, c['roofw']-.085
    poly('F', [(0, wz0-.035), (wyb+.005, wz0-.02), (wyt+.0, wz1+.03), (0, wz1+.045)], BLK, rough=90)
    poly('F', [(0, wz0), (wyb-.035, wz0+.02), (wyt-.035, wz1), (0, wz1+.015)], GL, rough=8, h=118)
    line('F', [(0, zg-.01), (W*.45, zg-.012), (W*.74, zg+.05)], .009)
    fr = lambda zz: bot+zz
    G, lt = c['grille'], c['light']; mesh = []
    def grille(P, bars=6, frame=None):
        if frame: m = np.mean(P, 0); poly('F', [(m[0]+(p[0]-m[0])*1.06+(0.0 if p[0] == 0 else .012), m[1]+(p[1]-m[1])*1.18) for p in P], CR, metal=255, rough=45, h=150)
        poly('F', P, (10, 10, 11), rough=120, h=70); zs_ = [p[1] for p in P]; ym = max(p[0] for p in P)
        for z in np.linspace(min(zs_), max(zs_), bars+2)[1:-1]:
            w = np.interp(z, sorted(zs_), [p[0] for p in sorted(P, key=lambda p: p[1])]); poly('F', [(0, z-.005), (ym*.93, z-.005), (ym*.93, z+.005), (0, z+.005)], (46, 47, 50), rough=80, metal=120, h=150)
    if G == 'split': grille([(0, zg-.13), (W*.46, zg-.12), (W*.52, zg-.05), (0, zg-.045)], 2, 1); grille([(0, zg-.31), (W*.56, zg-.29), (W*.60, zg-.17), (0, zg-.165)], 5, 1)
    if G == 'bar': grille([(0, zg-.14), (W*.36, zg-.12), (W*.44, zg-.04), (0, zg-.035)], 3, 1); grille([(0, fr(.06)), (W*.52, fr(.06)), (W*.46, fr(.15)), (0, fr(.15))], 3)
    if G == 'big': grille([(0, zg-.13), (W*.52, zg-.10), (W*.56, zg-.055), (0, zg-.05)], 1, 1); grille([(0, zg-.36), (W*.48, zg-.33), (W*.62, zg-.18), (0, zg-.175)], 7, 1)
    if G == 'none': poly('F', [(0, .64), (W*.42, .64), (W*.42, .70), (0, .70)], (16, 16, 17), rough=140, h=90); line('F', [(0, .50), (W, .50)], .012)
    else: poly('F', [(0, fr(-.03)), (W*.86, fr(-.03)), (W*.80, fr(.055)), (0, fr(.055))], (16, 16, 17), rough=170, h=100)
    # belgi: markasiz romb
    if G != 'none': zb = zg-.09 if G != 'split' else zg-.148; poly('F', [(0, zb-.035), (.06, zb), (0, zb+.035)], CR, metal=255, rough=40, h=170)
    HL = {'cobalt': [(W*.55, zg-.16), (W*.62, zg+.03), (W*.80, zg+.09), (W*1.0, zg+.10), (W*1.0, zg-.10), (W*.80, zg-.17)],
          'slim': [(W*.50, zg-.10), (W*.56, zg-.01), (W*.80, zg+.065), (W*1.0, zg+.085), (W*1.0, zg-.03), (W*.78, zg-.125)],
          'sharp': [(W*.58, zg-.10), (W*.60, zg-.03), (W*.84, zg+.05), (W*1.0, zg+.085), (W*1.0, zg+.0), (W*.82, zg-.085)],
          'round': [(W*.56, zg-.10), (W*.58, zg+.05), (W*.74, zg+.15), (W*1.0, zg+.19), (W*1.0, zg-.02), (W*.82, zg-.12)],
          'box': [(W*.56, .66), (W*.56, .84), (W*.98, .84), (W*.98, .66)]}[lt]
    m = np.mean(HL, 0); poly('F', [tuple(m+(np.array(p)-m)*1.07) for p in HL], (16, 16, 18), rough=60, h=100); poly('F', HL, (120, 126, 134), rough=10, metal=200, head=40, h=150)
    cz, cy, rr = m[1], m[0], (.062 if lt != 'box' else .075)
    for dy, k in ((-.055, 1.), (.095, .8)) if lt != 'box' else ((0, 1.),):
        zz = cz+dy*.32; ell('F', cy+dy, zz, rr*k, rr*k*(.8 if lt in ('slim', 'sharp') else 1), (28, 30, 34), rough=20, metal=150); ell('F', cy+dy, zz, rr*k*.72, rr*k*.72*(.8 if lt in ('slim', 'sharp') else 1), (245, 247, 250), rough=5, head=255, h=175)
    if lt == 'sharp': line('F', [HL[0], HL[5], HL[4]], .016, (250, 250, 250), 150); [do.line([pt('F', (p[0]*s, p[1])) for p in (HL[0], HL[5], HL[4])], fill=(255, 20, 0, 255), width=int(.016*PX*S)) for s in (1, -1)]
    if not van: ell('F', W*.72, fr(.125), .085, .055, (15, 15, 16), rough=140, h=85); ell('F', W*.72, fr(.125), .042, .042, (225, 228, 232), rough=10, metal=120, head=90, h=160)
    # chiroqning yon tomoni
    xe = L/2; z1, z2 = HL[min(4, len(HL)-1)][1], HL[3][1]; wrap = {'cobalt': .52, 'slim': .56, 'sharp': .60, 'round': .55, 'box': .16}[lt]
    at = lambda P, y, k: float(np.interp(y, *np.array(sorted([p for p in P if (p in (P[1:4] if k else [P[0], *P[4:]]))])).T)) if len(P) > 5 else (.84 if k else .66)
    zl, zh = at(HL, W*.88, 0), at(HL, W*.88, 1)
    poly('S', [(xe-.24, zl-.012), (xe+.02, zl-.02), (xe+.02, zh+.01), (xe-.20, zh+.005), (xe-wrap, belt(xe-wrap)-.04), (xe-wrap+.05, belt(xe-wrap)-.09)] if not van else [(xe-.24, .66), (xe+.02, .66), (xe+.02, .84), (xe-.24, .84)], (125, 131, 138), rough=10, metal=190, head=60, h=140)
    # --- raqam belgisi ---
    def plate(v, z):
        w, h = .26, .056; poly(v, [(0, z-h-.012), (w+.012, z-h-.012), (w+.012, z+h+.012), (0, z+h+.012)], (18, 18, 19), rough=120); poly(v, [(0, z-h), (w, z-h), (w, z+h), (0, z+h)], (238, 239, 240), rough=80, h=165)
        x0, y0 = pt(v, (-w, z+h)); x1, y1 = pt(v, (w, z-h)); t = Image.new('RGBA', (abs(int(x1-x0)), int(y1-y0)), (240, 241, 242, 0)); dt = ImageDraw.Draw(t); F = ImageFont.truetype(FONT, int((y1-y0)*.78))
        dt.text((t.width*.045, t.height*.10), '01', font=ImageFont.truetype(FONT, int((y1-y0)*.60)), fill=(15, 15, 18, 0)); dt.line([(t.width*.21, 0), (t.width*.21, t.height)], fill=(15, 15, 18, 0), width=4); dt.text((t.width*.265, t.height*.10), 'A 777 UZ', font=ImageFont.truetype(FONT, int((y1-y0)*.58)), fill=(15, 15, 18, 0))
        if v == 'R': pass
        col.paste(t, (int(min(x0, x1)), int(y0)))
    plate('F', fr(.17) if G != 'none' else .43)
    # --- orqa ---
    tz = belt(-L/2+.12); rb = c['cab'][-1]; rz0, rz1 = max(rb[1]+.04, tz+.05), cabz(c['cab'][3][0])-.05
    if van: rz1 = 1.70
    poly('R', [(0, rz0-.03), (wyb-.055, rz0-.02), (wyt-.02, rz1+.02), (0, rz1+.03)], BLK, rough=90); poly('R', [(0, rz0), (wyb-.095, rz0+.01), (wyt-.055, rz1), (0, rz1+.01)], GL, rough=8, h=118)
    for z in np.linspace(rz0+.03, rz1-.02, 9): line('R', [(0, z), (wyt-.03, z)], .003, (38, 24, 20), 118)
    TL = {'tall': [(W*.70, tz-.24), (W*.66, tz-.02), (W*1.0, tz+.02), (W*1.0, tz-.26)], 'wide': [(W*.42, tz-.15), (W*.42, tz-.045), (W*1.0, tz-.0), (W*1.0, tz-.19), (W*.72, tz-.19)],
          'small': [(W*.72, tz-.24), (W*.68, tz-.03), (W*1.0, tz+.04), (W*1.0, tz-.24)], 'column': [(W*.80, .62), (W*.80, .92), (W*.99, .92), (W*.99, .62)]}[c['tl']]
    m = np.mean(TL, 0); poly('R', [tuple(m+(np.array(p)-m)*1.05) for p in TL], (20, 8, 8), rough=60, h=105); poly('R', TL, (120, 6, 8), rough=8, tail=150, h=150)
    q = [tuple(m+(np.array(p)-m)*[.62, .5]) for p in TL]; poly('R', q, (190, 20, 18), rough=8, tail=255, h=165); ell('R', m[0]+.02, min(p[1] for p in TL)+.045, .05, .022, (215, 205, 200), rough=10)
    zt1, zt2 = min(p[1] for p in TL)+.02, max(p[1] for p in TL)-.01; dx = {'tall': .30, 'wide': .30, 'small': .22, 'column': .05}[c['tl']]
    poly('S', [(-L/2-.02, zt1), (-L/2+dx*.7, zt1+.03), (-L/2+dx, zt2-.01), (-L/2-.02, zt2)], (130, 8, 10), rough=8, tail=190, h=145)
    tb = tz-.30 if not van else .52; line('R', [(W*.80, tz-.02), (W*.68, tb), (0, tb)] if not van else [(0, tb), (W*.88, tb), (W*.88, 1.72), (0, 1.76)], .009)
    pz = tz-.16 if not van else .70
    if c['tl'] != 'wide' or van: poly('R', [(0, pz-.10), (.33, pz-.10), (.36, pz+.09), (0, pz+.09)], (22, 22, 24), paint=1, h=108)
    if not van: poly('R', [(0, pz+.085), (.34, pz+.085), (.34, pz+.108), (0, pz+.108)], CR, metal=255, rough=45, h=165)
    plate('R', pz if c['tl'] != 'wide' else tz-.22)
    line('R', [(0, tz-.33), (W*.97, tz-.33)], .007, h=40) if not van else None # bamper choki
    dz = .34 if not van else .12; poly('R', [(0, bot-.08), (W*1.05, bot-.08), (W*1.05, bot+dz*.50), (W*.84, bot+dz*.56), (W*.66, bot+dz), (0, bot+dz)], (16, 16, 17), rough=170, h=96)
    for q in np.arange(.10, W*.5, .13): line('R', [(q, bot-.05), (q*.96, bot+dz*.75)], .012, (44, 44, 47), 170)
    line('R', [(0, bot+dz), (W*.66, bot+dz), (W*.84, bot+dz*.56), (W*1.0, bot+dz*.50)], .009, (150, 153, 158), 175, metal=255, rough=60)
    if c['tl'] == 'wide' and not van: poly('R', [(0, tz-.015), (W*.6, tz-.02), (W*.6, tz-.048), (0, tz-.043)], (150, 8, 10), rough=8, tail=235, h=150)
    ez = bot+dz*.48
    for k, cl, m_, hh in ((1, (190, 193, 198), 255, 180), (.78, (6, 6, 7), 0, 30)): ell('R', W*.60, ez, .088*k, .040*k, cl, metal=m_, rough=50 if m_ else 200, h=hh)
    poly('R', [(W*.70, tz-.375), (W*.93, tz-.37), (W*.93, tz-.395), (W*.70, tz-.40)], (130, 8, 8), rough=20, h=140) if not van else None
    if not van: poly('R', [(0, rz1-.045), (.13, rz1-.045), (.13, rz1-.022), (0, rz1-.022)], (110, 6, 8), rough=20, tail=90) # uchinchi stop
    nm = Image.new('L', (int(.36*PX*S), int(.07*PX*S)), 0); ImageDraw.Draw(nm).text((0, 0), name.upper(), font=ImageFont.truetype(FONT, int(.045*PX*S)), fill=255) # model yozuvi
    x0, y0 = pt('R', (-W*.66 if c['tl'] != 'wide' else -W*.70, (tz-.232 if c['tl'] != 'wide' else tz-.245) if not van else 1.0)); x0, y0 = int(x0), int(y0); col.paste((205, 208, 212, 0), (x0, y0), nm); orm.paste((0, 45, 255, 255), (x0, y0), nm); hgt.paste(170, (x0, y0), nm)
    # --- ust ---
    xa, xb, xc, xd = c['cab'][0][0], c['cab'][1][0], c['cab'][3][0], c['cab'][4][0]; bw = lambda y: .13*(y/W)**2
    ys = np.linspace(0, wyb, 12); y2 = np.linspace(0, wyt, 12)
    e0, e1 = xa-.05, xb+.02; w0 = [(e0-bw(y), y) for y in ys]; w1 = [(e1-bw(y), y) for y in y2]
    poly('T', [(e0+.05, 0), *[(p[0]+.05, p[1]+.005) for p in w0], *[(p[0]-.03, p[1]+.0) for p in w1[::-1]], (e1-.03, 0)], BLK, rough=90); poly('T', [*w0, *w1[::-1]], GL, rough=8, h=118)
    if not van:
        e0, e1 = xd+.09, xc-.02; w0 = [(e0+bw(y)*.7, y) for y in ys]; w1 = [(e1+bw(y)*.7, y) for y in y2]
        poly('T', [*[(p[0]-.04, p[1]) for p in w0], *[(p[0]+.03, p[1]) for p in w1[::-1]]], BLK, rough=90); poly('T', [*w0, *w1[::-1]], GL, rough=8, h=118)
        line('T', [(xa+.10, W*.80), (L/2-.45, W*.76), (L/2-.20, W*.45), (L/2-.16, 0)], .010); line('T', [(xa+.11, 0), (xa+.05, W*.8)], .03, (12, 12, 13), 90)
        Q = [pt('T', p) for p in [(xa+.12, W*.42), (L/2-.28, W*.33)]]; dh.line(Q, fill=165, width=int(.03*PX*S))
        if not c.get('hatch'): line('T', [(xd+.02, 0), (xd+.02, W*.76), (-L/2+.10, W*.74), (-L/2+.04, W*.6)], .009)
    if c.get('clad') or name == 'sulton': poly('T', [(xb-.22, 0), (xb-.22, .36), (xb-.85, .36), (xb-.85, 0)], GL, rough=8, h=118)
    for im in (col, orm, hgt): # ust ko'rinishdagi o'rta chiziq choki
        y0 = int((R_TOP[1]+.05*PX)*S)+3; im.paste(im.crop((0, y0, A*S, y0+1)).resize((A*S, y0-R_TOP[1]*S)), (0, R_TOP[1]*S))
    z = (A, A); rs = lambda im: Image.merge('RGBA', [b.resize(z, Image.LANCZOS) for b in im.split()]); col, orm = rs(col), rs(orm)
    h = np.asarray(hgt.resize(z, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1))).astype(float)/255*3.2
    gx, gy = np.gradient(h, axis=1), np.gradient(h, axis=0); n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2)[..., None]
    return col, orm, Image.fromarray(((n*.5+.5)*255).astype('u1'))

FONT = None
for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
    try: ImageFont.truetype(f, 10); FONT = f; break
    except OSError: pass
TRIS = 26000
def uv_split(c, V, N, F):
    """har bir uchburchakni normali bo'yicha ko'rinishga ajratib, UV beradi"""
    L = c['L']; fn = N[F].mean(1); a = np.abs(fn)*[1.0, 1.05, .82]; ax = a.argmax(1); k = np.where(ax == 1, 0, np.where(ax == 2, 3, np.where(fn[:, 0] > 0, 1, 2)))
    # yon oynalar har doim yon ko'rinishda qolsin
    P, Q, U, T, off = [], [], [], [], 0; W = c['W']/2; mir = (np.abs(V[F][:, :, 1]).min(1) > W+.012) & (V[F][:, :, 2].mean(1) > c['cab'][0][1]-.02); k[mir] = 4
    q = V[F].mean(1); liner = np.minimum(np.hypot(q[:, 0]-c['axF'], q[:, 2]-c['wr']), np.hypot(q[:, 0]-c['axR'], q[:, 2]-c['wr'])) < c['wr']+.050; k[liner] = 5
    for v in range(6):
        ff = F[k == v]
        if not len(ff): continue
        ids, inv = np.unique(ff, return_inverse=True); p = V[ids]; x, y, z = p.T
        if v == 0: u = np.stack([(x+L/2+.1)*PX+R_SIDE[0], (HT-z)*PX+R_SIDE[1]], 1)
        elif v == 1: u = np.stack([(y+1.05)*PX*1+R_FRONT[0], (HT-z)*PX+R_FRONT[1]], 1)
        elif v == 2: u = np.stack([(-y+1.05)*PX+R_REAR[0], (HT-z)*PX+R_REAR[1]], 1)
        elif v == 4: u = np.where((np.array(V[ids][:, :1]) < V[ids][:, 0].mean()-.035), [R_MIR], [R_PLAIN])*np.ones((len(ids), 1))
        elif v == 5: u = np.full((len(ids), 2), 1800.)
        else: u = np.stack([(x+L/2+.1)*PX+R_TOP[0], (np.abs(y)+.05)*PX+R_TOP[1]], 1)
        P.append(p); Q.append(N[ids]); U.append(u/A); T.append(inv.reshape(-1, 3)+off); off += len(ids)
    return np.vstack(P), np.vstack(Q), np.vstack(U), np.vstack(T)

if __name__ == '__main__':
    out = sys.argv[1]; only = sys.argv[2:] or CARS; meta = {}
    for name in only:

      for TRIS, ext in ((4600, '.lo'), (26000, '')): # uzoqdagi va yaqindagi model
        c = CARS[name]; V, N, F = build(c); P, Q, U, T = uv_split(c, V, N, F)
        # o'yin o'qlari: +Z oldinga, +Y yuqoriga, +X chapga
        g = lambda a: np.stack([a[:, 1], a[:, 2], a[:, 0]], 1).astype('f4'); T = T.astype('u2' if len(P) < 65536 else 'u4')
        p, n = g(P), g(Q); fnn = np.cross(p[T[:, 1]]-p[T[:, 0]], p[T[:, 2]]-p[T[:, 0]]); s = (fnn*n[T].mean(1)).sum(1).sum()
        if s < 0: T = T[:, ::-1]
        lo = p.min(0); sc = (p.max(0)-lo)/65535; qp = np.round((p-lo)/sc).astype('<u2'); qn = np.round(n*127).astype('i1'); qu = np.round(np.clip(U, 0, 1)*65535).astype('<u2')
        open(f'{out}/{name}{ext}.bin.json', 'w').write(json.dumps(dict(n=len(p), t=len(T), lo=lo.tolist(), sc=sc.tolist(), L=c['L'], W=c['W'], axF=c['axF'], axR=c['axR'], wr=c['wr'], H=float(p[:, 1].max()), pos=__import__('base64').b64encode(qp.tobytes()).decode(), nor=__import__('base64').b64encode(qn.tobytes()).decode(), uv=__import__('base64').b64encode(qu.tobytes()).decode(), idx=__import__('base64').b64encode(T.astype('<u2').tobytes()).decode())))
        a, b, h = draw(c, name); r, gg, bb, al = a.split()
        Image.merge('RGB', (r, gg, bb)).save(f'{out}/{name}_c.jpg', quality=88); 
        hr, hg, hb, ha = b.split(); Image.merge('RGB', (al, hg, hb)).save(f'{out}/{name}_m.jpg', quality=88); Image.merge('RGB', (hr, Image.eval(ha, lambda v: 255-v), hr)).resize((1024, 1024)).save(f'{out}/{name}_e.jpg', quality=85); h.save(f'{out}/{name}_n.jpg', quality=88)
        print(name, len(p), len(T))
