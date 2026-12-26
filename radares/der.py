"""Confere radares/base.json com o cadastro oficial do DER-SP e corrige a base.
Entrada: https://dersp.der.sp.gov.br/Upload/XML/radares.xml
Uso: python3 radares/der.py <radares.xml>   (rode depois de radares/gerar.py)
Só valem os radares fixos (Controlador e Redutor) marcados "em operação". Limite: o de veículos leves."""
import collections, datetime, json, math, os, sys
import xml.etree.ElementTree as E

aqui = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'base.json')
B = json.load(open(aqui, encoding='utf-8'))
a = o = 0; P = []
for p in B['p']:
    a += p[0]; o += p[1]
    P.append([a, o, p[2], p[3], p[4], p[5] if len(p) > 5 else 0])

def metros(p, la, lo):
    return math.hypot((p[0] / 1e5 - la) * 110540, (p[1] / 1e5 - lo) * 111320 * math.cos(math.radians(la)))

grade = collections.defaultdict(list)
for i, p in enumerate(P):
    grade[(p[0] // 1000, p[1] // 1000)].append(i)

def perto(la, lo, m):
    k, j = round(la * 1e5) // 1000, round(lo * 1e5) // 1000
    out = [(metros(P[i], la, lo), i) for x in (-1, 0, 1) for y in (-1, 0, 1) for i in grade.get((k + x, j + y), ())]
    return sorted((d, i) for d, i in out if d <= m and P[i][2] in 'vta')

st = collections.Counter(); confere = set(); quer = collections.defaultdict(set)
for r in E.parse(sys.argv[1]).getroot().findall('radares'):
    t = lambda k: (r.findtext(k) or '').strip()
    if t('TipoRadar') not in ('Controlador', 'Redutor') or t('trc_em_operacao') != 'true':
        continue
    try:
        la, lo = float(t('Latitude')), float(t('Longitude'))
        kmh = int(t('rad_vel_regul').split('/')[0])
    except ValueError:
        st['sem coordenada ou limite'] += 1; continue
    if not (-25.4 < la < -19.7 and -53.2 < lo < -44.1 and 10 <= kmh <= 130):
        st['fora do estado'] += 1; continue
    h = perto(la, lo, 200)
    if not h:
        p = [round(la * 1e5), round(lo * 1e5), 'v', kmh, -1, 0]
        grade[(p[0] // 1000, p[1] // 1000)].append(len(P)); P.append(p); st['incluídos'] += 1
    else:
        iguais = [i for _, i in h if P[i][3] == kmh]
        if iguais:
            confere.update(iguais); st['já certos'] += 1
        else:
            n = P[h[0][1]]
            for _, i in h:
                if metros(P[i], n[0] / 1e5, n[1] / 1e5) <= 40:
                    quer[i].add(kmh)
# um ponto que já confere com algum registro do DER não muda; nos demais vale o menor limite cadastrado ali
for i, v in quer.items():
    if i in confere or P[i][3] in v:
        continue
    st['limite preenchido' if not P[i][3] else 'limite corrigido'] += 1
    P[i][3] = min(v)

rows, pa, po = [], 0, 0
for la, lo, t, l, h, x in sorted(P):
    rows.append([la - pa, lo - po, t, l, h] + ([x] if x else [])); pa, po = la, lo
B.update(p=rows, data=datetime.date.today().isoformat(), fonte='Pardal (ODbL 1.0) conferido com o DER-SP')
json.dump(B, open(aqui, 'w', encoding='utf-8'), separators=(',', ':'))
print(dict(st), len(rows), 'radares')
