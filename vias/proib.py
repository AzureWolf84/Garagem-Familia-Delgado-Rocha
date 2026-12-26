"""Gera vias/proib.json: conversões proibidas do estado de São Paulo, do Overture Maps (mesma versão das ruas).
Uso: python3 vias/proib.py   (precisa de pyarrow, shapely e numpy)
Formato: {"data":versão,"p":{"lat,lon":[chegada,saida,chegada,saida,...]}}; o ponto é o cruzamento (graus x 1e5) e os
ângulos são o rumo em que se chega e o rumo proibido de saída (0 = leste, anti-horário)."""
import os, re, json, math
from urllib.parse import urlparse
import numpy as np, shapely, pyarrow.dataset as ds, pyarrow.fs as pafs, pyarrow.compute as pc
aqui = os.path.dirname(os.path.abspath(__file__))
# mesma versão e mesmo acesso usados em gerar.py
fonte = open(os.path.join(aqui, 'gerar.py'), encoding='utf-8').read()
exec(fonte[fonte.index('REL = '):fonte.index('out = sys.argv[1]')])
SP = (-53.12, -25.36, -44.13, -19.76)
dentro = (pc.field('bbox', 'xmin') < SP[2]) & (pc.field('bbox', 'xmax') > SP[0]) & (pc.field('bbox', 'ymin') < SP[3]) & (pc.field('bbox', 'ymax') > SP[1]) & (pc.field('subtype') == 'road')
data = ds.dataset(base + 'transportation/type=segment', filesystem=FS, format='parquet')
cols = ['id', 'geometry', 'connectors', 'prohibited_transitions']
de = data.to_table(columns=cols, filter=dentro & pc.field('prohibited_transitions').is_valid()).to_pylist()
alvos = sorted({p['sequence'][0]['segment_id'] for r in de for p in r['prohibited_transitions']})
print(len(de), 'trechos com proibição,', len(alvos), 'destinos', flush=True)
para = {r['id']: r for r in data.to_table(columns=cols[:3], filter=dentro & pc.field('id').isin(alvos)).to_pylist()}

def linha(r):
    g = shapely.from_wkb(r['geometry']); xy = shapely.get_coordinates(g)
    k = math.cos(math.radians(xy[0, 1]))
    ac = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xy[:, 0]) * k, np.diff(xy[:, 1])))])
    return xy, ac, {c['connector_id']: c.get('at', 0) for c in r['connectors'] or []}

def ponto(xy, ac, d):
    d = min(max(d, 0), ac[-1])
    return np.interp(d, ac, xy[:, 0]), np.interp(d, ac, xy[:, 1])

def rumo(a, b):
    if abs(a[0] - b[0]) < 1e-7 and abs(a[1] - b[1]) < 1e-7:
        return None
    return int(round(math.degrees(math.atan2(b[1] - a[1], (b[0] - a[0]) * math.cos(math.radians(a[1])))))) % 360

D = 8 / 111320
out = {}; fora = {'varios_passos': 0, 'condicional': 0, 'sem_destino': 0}
for r in de:
    a = linha(r)
    for p in r['prohibited_transitions']:
        w = p.get('when') or {}
        modos = w.get('mode') or []
        if w.get('during') or w.get('using') or w.get('recognized') or w.get('vehicle') or (modos and not {'car', 'motor_vehicle'} & set(modos)) or p.get('between'):
            fora['condicional'] += 1; continue
        if len(p['sequence']) != 1:
            fora['varios_passos'] += 1; continue
        passo = p['sequence'][0]; t = para.get(passo['segment_id']); c = passo['connector_id']
        if not t or c not in a[2]:
            fora['sem_destino'] += 1; continue
        b = linha(t)
        if c not in b[2]:
            fora['sem_destino'] += 1; continue
        d = a[2][c] * a[1][-1]; e = b[2][c] * b[1][-1]; P = ponto(a[0], a[1], d)
        for ida in ([w['heading']] if w.get('heading') else ['forward', 'backward']):
            antes = ponto(a[0], a[1], d - D if ida == 'forward' else d + D)
            depois = ponto(b[0], b[1], e + D if p.get('final_heading') == 'forward' else e - D)
            i, o = rumo(antes, P), rumo(P, depois)
            if i is None or o is None:
                continue
            k = f'{int(np.round(P[1] * 1e5))},{int(np.round(P[0] * 1e5))}'
            v = out.setdefault(k, [])
            if (i, o) not in zip(v[::2], v[1::2]):
                v += [i, o]
json.dump({'data': REL[:10], 'p': out}, open(os.path.join(aqui, 'proib.json'), 'w'), separators=(',', ':'))
print('pronto:', len(out), 'cruzamentos,', sum(len(v) // 2 for v in out.values()), 'proibições; de fora:', fora)
