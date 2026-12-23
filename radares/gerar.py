"""Gera radares/base.json a partir do conjunto Pardal (https://github.com/Murkiriel/pardal, ODbL 1.0).
Uso: python3 radares/gerar.py <pasta do pardal>"""
import csv, json, os, sys
src = sys.argv[1]
T = {'FIXED': 'v', 'SECTION': 't', 'RED_LIGHT': 's'}
data = json.load(open(os.path.join(src, 'catalogo.json'), encoding='utf-8'))['built_at'][:10]
rows, pa, po = [], 0, 0
with open(os.path.join(src, 'brasil', 'radares.csv'), encoding='utf-8', newline='') as f:
    pts = sorted({(round(float(r['lat']) * 1e5), round(float(r['lng']) * 1e5), T[r['kind']],
                   int(r['limit_kmh'] or 0), int(r['direction_deg']) if r['direction_deg'] else -1,
                   1 if r['source'] == 'INMETRO' else 2 if '+' in r['source'] else 0) for r in csv.DictReader(f) if r['active'] == '1'})
for a, o, t, l, h, x in pts:  # posições em diferenças (1e-5 grau), para o arquivo ficar pequeno
    rows.append([a - pa, o - po, t, l, h] + ([x] if x else []))
    pa, po = a, o
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'base.json')
json.dump({'data': data, 'fonte': 'Pardal, ODbL 1.0', 'p': rows}, open(out, 'w', encoding='utf-8'), separators=(',', ':'))
print(len(rows), 'radares', os.path.getsize(out) // 1024, 'KB', data)
