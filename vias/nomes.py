"""Gera vias/nomes.json (nome da rua -> um ponto por trecho contínuo) a partir dos blocos de ruas do app.
Uso: python3 vias/nomes.py"""
import glob, json, math, os, re
here = os.path.dirname(os.path.abspath(__file__))

def deltas(s):
    v, i = [], 0
    while i < len(s):
        sh = r = 0
        while True:
            b = ord(s[i]) - 63; i += 1
            r |= (b & 31) << sh; sh += 5
            if b < 32 or i >= len(s): break
        v.append(~(r >> 1) if r & 1 else r >> 1)
    return v

cells = {}  # nome -> {quadrado de ~500 m: [pontos]}
for f in sorted(glob.glob(os.path.join(here, '*.json'))):
    m = re.match(r'(\d+)-(\d+)\.json$', os.path.basename(f))
    if not m: continue
    x, y = int(m[1]), int(m[2]); n = 2 ** 12
    ox = round((x / n * 360 - 180) * 1e5); oy = round(math.atan(math.sinh(math.pi * (1 - 2 * y / n))) * 180 / math.pi * 1e5)
    j = json.load(open(f, encoding='utf-8'))
    for c, k, ni, fl, s in j['w']:
        name = j['n'][ni] if 0 <= ni < len(j['n']) else ''
        if not name: continue
        d = deltas(s); la, lo = oy, ox
        for i in range(0, len(d) - 1, 2):
            la += d[i]; lo += d[i + 1]
            cells.setdefault(name, {}).setdefault((la // 500, lo // 500), []).append((la, lo))

names, pts = [], []
for name in sorted(cells):
    left = dict(cells[name]); idx = len(names); names.append(name)
    while left:  # trechos vizinhos são a mesma rua; separados são homônimas
        k = next(iter(left)); stack = [k]; group = left.pop(k)
        while stack:
            a, b = stack.pop()
            for da in (-1, 0, 1):
                for db in (-1, 0, 1):
                    q = (a + da, b + db)
                    if q in left: group += left.pop(q); stack.append(q)
        ca = sum(p[0] for p in group) / len(group); co = sum(p[1] for p in group) / len(group)
        la, lo = min(group, key=lambda p: (p[0] - ca) ** 2 + (p[1] - co) ** 2)
        pts.append([idx, la, lo])
out = os.path.join(here, 'nomes.json')
json.dump({'n': names, 'p': pts}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(names), 'nomes;', len(pts), 'trechos;', os.path.getsize(out) // 1024, 'KB')
