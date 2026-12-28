"""Corrige los centros de municipios que caen fuera de su propio territorio (de ellos sale el lugar del nombre).

Reemplaza solo esos por un punto interior del municipio (shapely representative_point) y deja los demás igual.
Uso: python3 scripts/marco/centros.py <carpeta_datos_del_repo>     (requiere shapely)
"""
import gzip
import json
import os
import sys

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.validation import make_valid

ruta = os.path.join(sys.argv[1], "municipios.json.gz")
M = json.loads(gzip.open(ruta).read())
q = M["q"]


def anillo(f):
    x, y = f[0], f[1]
    out = [(x / q, y / q)]
    for i in range(2, len(f), 2):
        x += f[i]
        y += f[i + 1]
        out.append((x / q, y / q))
    return out


n = 0
for i, clave in enumerate(M["k"]):
    pol = unary_union([make_valid(Polygon(anillo(r))) for r in M["g"][i] if len(r) >= 8])
    la, lo = M["c"][i]
    if pol.is_empty or pol.distance(Point(lo / 1e3, la / 1e3)) < 0.002:
        continue
    p = max(getattr(pol, "geoms", [pol]), key=lambda g: g.area).representative_point()
    M["c"][i] = [round(p.y * 1e3), round(p.x * 1e3)]
    n += 1
    print(clave, M["nm"][i], (la, lo), "→", tuple(M["c"][i]))
with open(ruta, "wb") as f:
    f.write(gzip.compress(json.dumps(M, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0))
print(n, "centros corregidos")
