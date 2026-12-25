"""Gera os blocos de ruas (z12) do estado de São Paulo a partir do Overture Maps.
Uso: python3 vias/gerar.py <pasta de saída> [--teste]   (precisa de pyarrow, shapely e numpy)
Depois: copie os blocos para vias/, mantenha a lista "core" no index.json e rode python3 vias/nomes.py"""
import sys, os, math, json, time
from urllib.parse import urlparse
import numpy as np, shapely, pyarrow.dataset as ds, pyarrow.fs as pafs, pyarrow.compute as pc

REL = '2026-12-16.0'
CLS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road']
UF = 'ABCEFGMPRST'
pr = urlparse(os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy') or '')
kw = dict(anonymous=True, region='us-west-2', connect_timeout=30, request_timeout=120)
if pr.hostname:
    kw['proxy_options'] = {'scheme': 'http', 'host': pr.hostname, 'port': pr.port, **({'username': pr.username, 'password': pr.password} if pr.username else {})}
if os.path.exists('/root/.ccr/ca-bundle.crt'):
    kw['tls_ca_file_path'] = '/root/.ccr/ca-bundle.crt'
FS = pafs.S3FileSystem(**kw)
base = f'overturemaps-us-west-2/release/{REL}/theme='
out = sys.argv[1]
teste = '--teste' in sys.argv
SP = (-53.12, -25.36, -44.13, -19.76)
if teste:
    SP = (-46.75, -24.05, -46.30, -23.70)

def box(b):
    return (pc.field('bbox', 'xmin') < b[2]) & (pc.field('bbox', 'xmax') > b[0]) & (pc.field('bbox', 'ymin') < b[3]) & (pc.field('bbox', 'ymax') > b[1])

t0 = time.time()
divisa = None
if not teste:
    d = ds.dataset(base + 'divisions/type=division_area', filesystem=FS, format='parquet')
    for batch in d.to_batches(columns=['geometry', 'subtype', 'region', 'class'], filter=box(SP) & (pc.field('region') == 'BR-SP') & (pc.field('subtype') == 'region')):
        for wkb, c in zip(batch.column('geometry').to_pylist(), batch.column('class').to_pylist()):
            if c != 'maritime':
                g = shapely.from_wkb(wkb)
                divisa = g if divisa is None or g.area > divisa.area else divisa
    divisa = shapely.buffer(divisa, 0.02).simplify(0.002)
    shapely.prepare(divisa)
    print('divisa ok', int(time.time() - t0), 's', flush=True)

N = 4096
def tx(lon): return (lon + 180) / 360 * N
def ty(lat):
    r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * N
def origin(x, y):
    return round((x / N * 360 - 180) * 1e5), round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N)))) * 1e5)
def enc(v, o):
    v = ~(v << 1) if v < 0 else v << 1
    while v >= 32:
        o.append(chr((32 | (v & 31)) + 63)); v >>= 5
    o.append(chr(v + 63))

tiles = {}
def grava(cls, kmh, nome, flags, xy):
    xs, ys = xy[:, 0], xy[:, 1]
    m = 0.005
    x1, x2 = int(tx(xs.min() - m)), int(tx(xs.max() + m))
    y1, y2 = int(ty(ys.max() + m)), int(ty(ys.min() - m))
    pts = np.round(xy * 1e5).astype(np.int64)
    keep = np.ones(len(pts), bool); keep[1:] = np.any(pts[1:] != pts[:-1], axis=1)
    pts = pts[keep]
    if len(pts) < 2:
        return
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            ox, oy = origin(x, y)
            o = []; px, py = ox, oy
            for X, Y in pts.tolist():
                enc(Y - py, o); enc(X - px, o); px, py = X, Y
            nomes, ws = tiles.setdefault((x, y), ({}, []))
            ni = nomes.setdefault(nome, len(nomes)) if nome else -1
            ws.append((cls, kmh, ni, flags, ''.join(o)))

def kmh_de(s):
    v = (s or {}).get('max_speed') or {}
    n = v.get('value')
    if not n:
        return 0
    return int(round(n * 1.609344)) if v.get('unit') == 'mph' else int(n)

def rod(routes):
    for r in routes or []:
        ref = str(r.get('ref') or '').upper(); net = str(r.get('network') or '').upper()
        if net.startswith('BR') or (len(ref) > 3 and ref[:2].isalpha() and ref[2] in '- '):
            return True
    return False

data = ds.dataset(base + 'transportation/type=segment', filesystem=FS, format='parquet')
print('arquivos', len(data.files), int(time.time() - t0), 's', flush=True)
flt = box(SP) & (pc.field('subtype') == 'road') & pc.field('class').isin(CLS)
cols = ['geometry', 'class', 'names', 'connectors', 'speed_limits', 'road_surface', 'road_flags', 'subclass', 'access_restrictions', 'routes']
tem = set(data.schema.names)
total = 0; lotes = 0
for batch in data.to_batches(columns=[c for c in cols if c in tem], filter=flt, batch_size=20000, fragment_readahead=8):
    if not batch.num_rows:
        continue
    col = {c: batch.column(c).to_pylist() for c in batch.schema.names}
    geo = shapely.from_wkb(np.array(col['geometry'], dtype=object))
    dentro = shapely.intersects(divisa, geo) if divisa is not None else np.ones(len(geo), bool)
    for i in np.nonzero(dentro)[0]:
        g = geo[i]
        if g.geom_type != 'LineString':
            continue
        xy = shapely.get_coordinates(g)
        nome = ((col['names'][i] or {}).get('primary') or '').strip()[:80]
        flags = 0
        if col.get('subclass', [None] * (i + 1))[i] == 'link':
            flags |= 1
        sup = [s.get('value') for s in (col.get('road_surface', [None] * (i + 1))[i] or [])]
        if any(s in ('unpaved', 'gravel', 'dirt') for s in sup):
            flags |= 2
        sentido = 0
        for a in col.get('access_restrictions', [None] * (i + 1))[i] or []:
            w = a.get('when') or {}
            if a.get('access_type') == 'denied' and w.get('heading') and not (w.get('mode') or w.get('using') or w.get('recognized') or w.get('vehicle') or w.get('during')) and not a.get('between'):
                sentido = 1 if w['heading'] == 'backward' else -1
        if sentido:
            flags |= 4
        if rod(col.get('routes', [None] * (i + 1))[i]):
            flags |= 8
        # comprimento acumulado (para cortar nos cruzamentos e nas trocas de limite)
        k = math.cos(math.radians(xy[0, 1]))
        seg = np.hypot(np.diff(xy[:, 0]) * k, np.diff(xy[:, 1]))
        ac = np.concatenate([[0], np.cumsum(seg)])
        L = ac[-1]
        if L <= 0:
            continue
        lim = col.get('speed_limits', [None] * (i + 1))[i] or []
        trocas = sorted({round(t, 6) for s in lim for t in (s.get('between') or []) if 0 < t < 1})
        con = sorted({round(c['at'], 6) for c in (col.get('connectors', [None] * (i + 1))[i] or []) if 0 < c.get('at', 0) < 1})
        def ponto(t):
            d = t * L
            return (np.interp(d, ac, xy[:, 0]), np.interp(d, ac, xy[:, 1]))
        faixas = [0] + trocas + [1]
        for a, b in zip(faixas, faixas[1:]):
            meio = (a + b) / 2
            vals = [kmh_de(s) for s in lim if not s.get('between') or s['between'][0] <= meio <= s['between'][1]]
            vals = [v for v in vals if 10 <= v <= 130]
            kmh = min(vals) if vals else 0
            cortes = [a] + [c for c in con if a < c < b] + [b]
            linha = []
            for c0, c1 in zip(cortes, cortes[1:]):
                miolo = xy[(ac > c0 * L + 1e-9) & (ac < c1 * L - 1e-9)]
                parte = np.vstack([ponto(c0), miolo, ponto(c1)]) if len(miolo) else np.array([ponto(c0), ponto(c1)])
                if len(parte) > 2:
                    parte = shapely.get_coordinates(shapely.simplify(shapely.linestrings(parte), 2.5e-5))
                linha.extend(parte.tolist() if not linha else parte.tolist()[1:])
            linha = np.array(linha)
            if sentido < 0:
                linha = linha[::-1]
            grava(CLS.index(col['class'][i]), kmh, nome, flags, linha)
        total += 1
    lotes += 1
    if lotes % 25 == 0:
        print(total, 'trechos', len(tiles), 'blocos', int(time.time() - t0), 's', flush=True)

os.makedirs(out, exist_ok=True)
nomes_blocos = []
for (x, y), (nomes, ws) in sorted(tiles.items()):
    if divisa is not None:
        n = 4096
        lon = lambda v: v / n * 360 - 180
        lat = lambda v: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v / n))))
        if not divisa.intersects(shapely.box(lon(x), lat(y + 1), lon(x + 1), lat(y))):
            continue
    with open(f'{out}/{x}-{y}.json', 'w', encoding='utf-8') as f:
        json.dump({'n': list(nomes), 'w': ws}, f, ensure_ascii=False, separators=(',', ':'))
    nomes_blocos.append(f'{x}-{y}')
json.dump({'z': 12, 'fonte': f'Overture Maps {REL} (dados © OpenStreetMap, ODbL)', 'data': REL[:10], 'tiles': nomes_blocos}, open(f'{out}/index.json', 'w', encoding='utf-8'), separators=(',', ':'))
print('pronto', total, 'trechos', len(nomes_blocos), 'blocos', int(time.time() - t0), 's')
