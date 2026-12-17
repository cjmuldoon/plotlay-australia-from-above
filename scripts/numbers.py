"""Recompute every number on getplotlay.com/showcase/australia-from-above from data/colours_sa2.csv.

Green share is green / (red + green + blue) of an area's average colour: the green chromatic coordinate used by
phenology cameras, so a lighter or darker picture of the same ground scores the same. An area "barely changed" when
its green share moved by less than 1 point across the four dates. Land shares weight each SA2 by its ABS area.
Latitude bands use each SA2's label point (data/sa2_points.csv). Standard library only.

    python3 scripts/numbers.py          prints the figures and writes data/numbers.json
"""
import csv, json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data')
DATES = ['2020-04-12', '2020-07-12', '2020-10-12', '2020-12-12']

by, info = {}, {}
for r in csv.DictReader(open(os.path.join(DATA, 'colours_sa2.csv'), encoding='utf-8')):
    by.setdefault(r['sa2_code'], {})[r['date']] = (int(r['red']), int(r['green']), int(r['blue']))
    info[r['sa2_code']] = (r['sa2_name'], r['state'], float(r['area_km2'] or 0))
lat = {r['sa2_code']: float(r['lat']) for r in csv.DictReader(open(os.path.join(DATA, 'sa2_points.csv')))}

keys = [k for k in by if all(d in by[k] for d in DATES)]
area = lambda k: info[k][2]
gcc = lambda c: c[1] / sum(c)
swing = lambda k: max(gcc(by[k][d]) for d in DATES) - min(gcc(by[k][d]) for d in DATES)
greenest = lambda k: max(DATES, key=lambda d: (gcc(by[k][d]), -DATES.index(d)))
share = lambda ks, of: round(100 * sum(map(area, ks)) / sum(map(area, of)), 1)

still = [k for k in keys if swing(k) < 0.01]
moving = [k for k in keys if swing(k) >= 0.01]

def band(lo, hi):
    ks = [k for k in moving if lo <= lat[k] < hi]
    return {'areas': len(ks), **{d: {'areas': len(g), 'share': share(g, ks)} for d in DATES for g in [[k for k in ks if greenest(k) == d]]}}

def lab(c):
    def lin(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = map(lin, c)
    X, Y, Z = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return 116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))

def colour_range(k):  # the largest CIE76 difference between any two of the four dates
    L = [lab(by[k][d]) for d in DATES]
    return max(math.dist(L[i], L[j]) for i in range(4) for j in range(i + 1, 4))

hexc = lambda c: '#%02x%02x%02x' % c
biggest = sorted(keys, key=colour_range, reverse=True)[:5]
out = {
    'areas': len(keys),
    'barely_changed': {'areas': len(still), 'land_share': share(still, keys)},
    'changed': {'areas': len(moving), 'land_share': share(moving, keys)},
    'tropics_north_of_23_44S': band(-23.44, 0),
    'between_30S_and_23_44S': band(-30, -23.44),
    'south_of_30S': band(-90, -30),
    'biggest_change': [{'sa2': info[k][0], 'state': info[k][1], 'range': round(colour_range(k), 1),
                        'colours': {d: hexc(by[k][d]) for d in DATES}} for k in biggest],
}
json.dump(out, open(os.path.join(DATA, 'numbers.json'), 'w'), indent=1)
print(json.dumps(out, indent=1))
