"""Vetoriza a amostra de fonte (Anexo 1) e monta um arquivo de fonte (TTF + WOFF2).
Passos por glifo: recorte -> ampliação 16x -> (letras: alinha e soma as amostras maiúscula e minúscula,
que são o mesmo desenho renderizado em outra posição) -> suavização -> limiar 50% -> potrace -> curvas.
"""
import numpy as np, potrace, json
from PIL import Image, ImageFilter
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.ttLib import TTFont

SRC = 'amostra-anexo1.png'   # imagem da amostra enviada pela usuária (não versionada)
UP = 16                       # fator de ampliação
img = np.array(Image.open(SRC).convert('L')).astype(np.float32)
ink = 1.0 - img / 255.0       # 1 = tinta

# faixas (y0, y1) e posições x (início, fim) medidas na amostra
bands = {
 'AK': ((28, 52), [(8,35),(41,68),(74,104),(106,133),(139,171),(173,205),(208,237),(241,270),(274,289),(294,322),(326,355)]),
 'LU': ((87, 113), [(7,30),(41,79),(85,112),(119,144),(151,178),(184,210),(216,243),(250,279),(287,311),(318,345)]),
 'VZ': ((145, 169), [(7,36),(41,80),(84,113),(121,145),(153,181)]),
 'ak': ((215, 238), [(7,34),(41,68),(74,104),(107,134),(140,171),(174,205),(208,237),(241,270),(275,290),(295,322),(327,355)]),
 'lu': ((273, 299), [(7,30),(41,79),(85,113),(119,144),(151,178),(184,210),(216,244),(250,280),(286,311),(318,346)]),
 'vz': ((331, 355), [(7,36),(41,80),(84,113),(121,145),(152,181)]),
 '09': ((401, 424), [(7,33),(40,55),(60,87),(93,120),(129,151),(162,190),(195,223),(229,255),(261,287),(294,321)]),
}
chars = {'AK': 'ABCDEFGHIJK', 'LU': 'LMNOPQRSTU', 'VZ': 'VWXYZ', 'ak': 'ABCDEFGHIJK', 'lu': 'LMNOPQRSTU', 'vz': 'VWXYZ', '09': '0123456789'}

def baseline_of(y0, y1, spans):
    """linha de base: a última linha com tinta mais comum entre os glifos da faixa"""
    bottoms = []
    for x0, x1 in spans:
        col = ink[y0:y1, x0:x1].max(1)
        rows = np.where(col > 0.35)[0]
        bottoms.append(y0 + rows.max())
    vals, cnt = np.unique(bottoms, return_counts=True)
    return vals[cnt.argmax()]

MARGIN = 3
samples = {}
for b, ((y0, y1), spans) in bands.items():
    base = baseline_of(y0, y1, spans)
    for ch, (x0, x1) in zip(chars[b], spans):
        crop = ink[y0 - MARGIN:y1 + MARGIN, x0 - MARGIN:x1 + MARGIN]
        big = np.array(Image.fromarray(crop).resize((crop.shape[1] * UP, crop.shape[0] * UP), Image.BICUBIC))
        # origem: canto esquerdo do recorte; baseline em coordenadas ampliadas
        samples.setdefault(ch, []).append({'img': big, 'ox': (x0 - MARGIN) * UP, 'base': (base - (y0 - MARGIN) + 0.5) * UP})

def align(a, b):
    """deslocamento inteiro (em px ampliados) que melhor alinha b sobre a (correlação por FFT)"""
    H = max(a.shape[0], b.shape[0]) + 64; W = max(a.shape[1], b.shape[1]) + 64
    A = np.zeros((H, W), np.float32); B = np.zeros((H, W), np.float32)
    A[:a.shape[0], :a.shape[1]] = a; B[:b.shape[0], :b.shape[1]] = b
    c = np.fft.irfft2(np.fft.rfft2(A) * np.conj(np.fft.rfft2(B)), s=(H, W))
    dy, dx = np.unravel_index(np.argmax(c), c.shape)
    if dy > H // 2: dy -= H
    if dx > W // 2: dx -= W
    return dy, dx

def merged(ch):
    s = samples[ch]
    if len(s) == 1:
        return s[0]['img'], s[0]['base']
    a, b = s[0]['img'], s[1]['img']
    dy, dx = align(a, b)
    if abs(dy) > 3 * UP or abs(dx) > 3 * UP:        # alinhamento suspeito: usa só a primeira amostra
        return a, s[0]['base']
    H, W = a.shape
    acc = a.copy(); cnt = np.ones_like(a)
    ys, xs = slice(max(0, dy), min(H, b.shape[0] + dy)), slice(max(0, dx), min(W, b.shape[1] + dx))
    bys, bxs = slice(ys.start - dy, ys.stop - dy), slice(xs.start - dx, xs.stop - dx)
    acc[ys, xs] += b[bys, bxs]; cnt[ys, xs] += 1
    return acc / cnt, s[0]['base']

CAP_PX = 19.0                         # altura das maiúsculas na amostra
UPM = 1000; CAP = 700
K = CAP / (CAP_PX * UP)               # unidades de fonte por px ampliado

def trace(ch):
    m, base = merged(ch)
    sm = np.array(Image.fromarray((m * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(UP * 0.55))) / 255.0
    bm = sm > 0.5
    path = potrace.Bitmap(~bm).trace(  # potracer: 0/False = tinta
    turdsize=UP * UP // 2, turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY, alphamax=1.0, opticurve=True, opttolerance=0.4)
    curves = []
    for c in path:
        segs = []
        for s in c.segments:
            P=lambda q:(float(q.x),float(q.y))
            if s.is_corner:
                segs.append(('L', P(s.c))); segs.append(('L', P(s.end_point)))
            else:
                segs.append(('C', P(s.c1), P(s.c2), P(s.end_point)))
        curves.append(((float(c.start_point.x),float(c.start_point.y)), segs))
    return curves, base

def to_units(p, base, x0):
    return ((p[0] - x0) * K, (base - p[1]) * K)

glyph_data = {}
for ch in samples:
    curves, base = trace(ch)
    pts = [p for st, segs in curves for p in [st] + [q for s in segs for q in s[1:]]]
    xmin = min(p[0] for p in pts)
    glyph_data[ch] = (curves, base, xmin)

# inclinação (itálico): borda esquerda do "I" em cima e embaixo
def slant_from_I():
    m, base = merged('I'); bm = m > 0.5
    rows = np.where(bm.any(1))[0]; top, bot = rows.min() + UP, rows.max() - UP
    lt = np.where(bm[top])[0].min(); lb = np.where(bm[bot])[0].min()
    return (lt - lb) / (bot - top)
SLANT = slant_from_I()

fb = FontBuilder(UPM, isTTF=True)
order = ['.notdef', 'space'] + [c for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'] + ['zero','one','two','three','four','five','six','seven','eight','nine'] + ['colon','period','comma','hyphen','plus','slash','uni2212']
dnames = dict(zip('0123456789', ['zero','one','two','three','four','five','six','seven','eight','nine']))
fb.setupGlyphOrder(order)
cmap = {32: 'space', ord(':'): 'colon', ord('.'): 'period', ord(','): 'comma', ord('-'): 'hyphen', ord('+'): 'plus', ord('/'): 'slash', 0x2212: 'uni2212'}
for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
    cmap[ord(c)] = c; cmap[ord(c.lower())] = c          # minúsculas usam o mesmo desenho (como na amostra)
for d, n in dnames.items(): cmap[ord(d)] = n
fb.setupCharacterMap(cmap)

glyphs, metrics = {}, {}
SB = 45
def draw_traced(ch, shift_x):
    curves, base, xmin = glyph_data[ch]
    pen = TTGlyphPen(None); cp = Cu2QuPen(pen, max_err=1.0, reverse_direction=True)
    for st, segs in curves:
        cp.moveTo(tuple(v + (shift_x if i == 0 else 0) for i, v in enumerate(to_units(st, base, xmin))))
        for s in segs:
            if s[0] == 'L':
                x, y = to_units(s[1], base, xmin); cp.lineTo((x + shift_x, y))
            else:
                p1 = to_units(s[1], base, xmin); p2 = to_units(s[2], base, xmin); p3 = to_units(s[3], base, xmin)
                cp.curveTo((p1[0] + shift_x, p1[1]), (p2[0] + shift_x, p2[1]), (p3[0] + shift_x, p3[1]))
        cp.closePath()
    return pen.glyph()

def width_of(ch):
    curves, base, xmin = glyph_data[ch]
    xs = [to_units(p, base, xmin)[0] for st, segs in curves for p in [st] + [q for s in segs for q in s[1:]]]
    return max(xs)

for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
    w = width_of(c); glyphs[c] = draw_traced(c, 20); metrics[c] = (int(round(w * 0.86 + 40)), 20)   # itálico: o avanço pode ser menor que a caixa

# algarismos tabulares: mesma largura para o tempo não "pular"
dw = max(width_of(d) for d in '0123456789')
DADV = int(round(dw * 0.84 + 30))
for d, n in dnames.items():
    w = width_of(d); off = (DADV - w) / 2
    glyphs[n] = draw_traced(d, off); metrics[n] = (DADV, int(round(off)))

def poly(points):
    pen = TTGlyphPen(None)
    pen.moveTo(points[0])
    for p in points[1:]: pen.lineTo(p)
    pen.closePath(); return pen.glyph()
def para(x, y, w, h):            # paralelogramo inclinado como os glifos
    s = SLANT
    return [(round(x + y * s), round(y)), (round(x + w + y * s), round(y)), (round(x + w + (y + h) * s), round(y + h)), (round(x + (y + h) * s), round(y + h))]
STROKE = 150
def multi(rects):
    pen = TTGlyphPen(None)
    for r in rects:
        pts = para(*r); pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    return pen.glyph()
glyphs['colon'] = multi([(10, 90, STROKE, STROKE), (10, 470, STROKE, STROKE)]); metrics['colon'] = (int(10 + STROKE + 470 * SLANT), 10)
glyphs['period'] = multi([(60, 0, STROKE, STROKE)]); metrics['period'] = (int(60 * 2 + STROKE + 150 * SLANT), 60)
glyphs['comma'] = multi([(60, -110, 110, 260)]); metrics['comma'] = (int(60 * 2 + 110 + 150 * SLANT), 60)
glyphs['hyphen'] = multi([(50, 280, 360, 130)]); metrics['hyphen'] = (int(50 * 2 + 360 + 410 * SLANT), 50)
glyphs['uni2212'] = multi([(50, 280, 420, 130)]); metrics['uni2212'] = (int(50 * 2 + 420 + 410 * SLANT), 50)
glyphs['plus'] = multi([(50, 280, 420, 130), (50 + 145, 140, 130, 410)]); metrics['plus'] = (int(50 * 2 + 420 + 550 * SLANT), 50)
glyphs['slash'] = poly([(0, -40), (150, -40), (round(150 + 780 * 0.9), 740), (round(780 * 0.9), 740)]); metrics['slash'] = (int(150 + 780 * 0.9 + 40), 0)
glyphs['space'] = TTGlyphPen(None).glyph(); metrics['space'] = (300, 0)
nd = TTGlyphPen(None); nd.moveTo((50, 0)); nd.lineTo((450, 0)); nd.lineTo((450, 700)); nd.lineTo((50, 700)); nd.closePath()
nd.moveTo((100, 50)); nd.lineTo((100, 650)); nd.lineTo((400, 650)); nd.lineTo((400, 50)); nd.closePath()
glyphs['.notdef'] = nd.glyph(); metrics['.notdef'] = (500, 50)

fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=900, descent=-200)
fb.setupNameTable({'familyName': 'Garagem Cronometro', 'styleName': 'Regular', 'uniqueFontIdentifier': 'GaragemCronometro-Regular-1.0', 'fullName': 'Garagem Cronometro', 'psName': 'GaragemCronometro-Regular', 'version': 'Version 1.000',
                   'description': 'Vetorizada a partir da amostra enviada pela usuaria (Anexo 1), para uso pessoal no app Garagem da Familia Delgado Rocha.'})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, usWinAscent=950, usWinDescent=250, sCapHeight=700, sxHeight=700, fsType=0, achVendID='GDRC')
fb.setupPost(italicAngle=-round(np.degrees(np.arctan(SLANT)), 1))
fb.setupDummyDSIG = None
fb.save('GaragemCronometro.ttf')
f = TTFont('GaragemCronometro.ttf'); f.flavor = 'woff2'; f.save('GaragemCronometro.woff2')
print('slant', round(SLANT, 3), 'digit advance', DADV, 'glyphs', len(order))
