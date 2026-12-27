"""Gera numeros/<x>-<y>.json (números das ruas, um arquivo por bloco de vias) a partir dos endereços da Overture Maps.
Origem em São Paulo: IBGE, Cadastro Nacional de Endereços para Fins Estatísticos (via OpenAddresses). Atribuição obrigatória ao IBGE.
Uso: python3 numeros/gerar.py sp.parquet   (colunas street, number, city, lat, lon)"""
import json, math, os, re, sys, unicodedata
from collections import defaultdict
import numpy as np, pyarrow.parquet as pq

here = os.path.dirname(os.path.abspath(__file__))
ix = json.load(open(os.path.join(here, '..', 'vias', 'index.json')))
tiles = set(ix['tiles'] if isinstance(ix.get('tiles'), list) else ix['tiles'].keys())
ABBR = {'r':'rua','av':'avenida','al':'alameda','tv':'travessa','trav':'travessa','pc':'praca','pca':'praca','rod':'rodovia','est':'estrada','dr':'doutor','prof':'professor','eng':'engenheiro','cel':'coronel','sen':'senador','pres':'presidente','pe':'padre','sto':'santo','sta':'santa'}
TOL = 25  # m: só guarda os números em que a interpolação erraria mais que isso

def norm(s):
    s = unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()
    w = re.sub(r'[^a-z0-9]+', ' ', s).split()
    return ' '.join(ABBR.get(x, x) if len(w) > 1 else x for x in w)

def enc(vals):
    out = []
    for v in vals:
        v = ~(v << 1) if v < 0 else v << 1
        while v >= 32:
            out.append(chr((32 | (v & 31)) + 63)); v >>= 5
        out.append(chr(v + 63))
    return ''.join(out)

def simplifica(pts):  # pts: [(numero, lat, lon)] em ordem de número
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    pilha = [(0, len(pts) - 1)]
    k = math.cos(math.radians(pts[0][1] / 1e5))
    while pilha:
        a, b = pilha.pop()
        if b - a < 2: continue
        na, ya, xa = pts[a]; nb, yb, xb = pts[b]; pior, onde = 0, 0
        for i in range(a + 1, b):
            n, y, x = pts[i]; t = (n - na) / (nb - na)
            d = math.hypot((y - ya - (yb - ya) * t) * 1.1054, (x - xa - (xb - xa) * t) * 1.1132 * k)
            if d > pior: pior, onde = d, i
        if pior > TOL:
            keep[onde] = True; pilha += [(a, onde), (onde, b)]
    return [p for p, v in zip(pts, keep) if v]

grupos = defaultdict(lambda: defaultdict(list))  # bloco -> (rua, cidade) -> [(número, lat, lon)]
nomes = {}
f = pq.ParquetFile(sys.argv[1]); n = 2 ** 12
for lote in f.iter_batches(batch_size=500000):
    ruas, nums, cids = (lote.column(c).to_pylist() for c in ('street', 'number', 'city'))
    lat = lote.column('lat').to_numpy(zero_copy_only=False); lon = lote.column('lon').to_numpy(zero_copy_only=False)
    tx = ((lon + 180) / 360 * n).astype(int); r = np.radians(lat)
    ty = ((1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n).astype(int)
    for i, (rua, num, cid) in enumerate(zip(ruas, nums, cids)):
        m = re.match(r'\s*(\d{1,6})', num or '')
        if not m or not rua or int(m[1]) == 0: continue
        bloco = f'{tx[i]}-{ty[i]}'
        if bloco not in tiles: continue
        chave = nomes.get(rua)
        if chave is None: chave = nomes[rua] = norm(rua)
        if chave: grupos[bloco][(chave, cid or '')].append((int(m[1]), round(float(lat[i]) * 1e5), round(float(lon[i]) * 1e5)))

total = bytes_ = 0
for bloco, ruas in grupos.items():
    x, y = map(int, bloco.split('-'))
    ox = round((x / n * 360 - 180) * 1e5); oy = round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n)))) * 1e5)
    cidades, saida = [], {}
    for (rua, cid), pts in sorted(ruas.items()):
        por = defaultdict(list)
        for num, la, lo in pts: por[num].append((la, lo))
        uni = []
        for num in sorted(por):  # o mesmo número (apartamentos, casas de fundo): o ponto do meio
            p = sorted(por[num]); uni.append((num, *p[len(p) // 2]))
        uni = simplifica(uni) if len(uni) > 2 else uni
        if cid not in cidades: cidades.append(cid)
        pn, pa, po, d = 0, oy, ox, []
        for num, la, lo in uni:
            d += [num - pn, la - pa, lo - po]; pn, pa, po = num, la, lo
        saida.setdefault(rua, []).append([cidades.index(cid), enc(d)]); total += len(uni)
    p = os.path.join(here, bloco + '.json')
    json.dump({'c': cidades, 's': saida}, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    bytes_ += os.path.getsize(p)
json.dump({'blocos': sorted(grupos)}, open(os.path.join(here, 'index.json'), 'w'), separators=(',', ':'))
print(len(grupos), 'blocos;', total, 'pontos;', bytes_ // 1048576, 'MB')
