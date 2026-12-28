"""Codifica los países de América (sin México) para dar contexto a los mapas.

Fuente: © colaboradores de OpenStreetMap (ODbL), a través de geo-maps «countries-land», resolución de 1 km:
  https://registry.npmjs.org/@geo-maps/countries-land-1km/-/countries-land-1km-0.6.0.tgz  → package/map.geo.json
México NO se toma de aquí: siempre se dibuja con el Marco Geoestadístico de INEGI.

Uso:  pip install shapely numpy
      python3 scripts/paises/codificar.py <map.geo.json> <carpeta_datos_del_repo>

Salida: paises.json.gz  {q, fuente, n:[nombre], g:[[[x0,y0,dx,dy,...], ...]]}  (solo contornos exteriores)

Los vecinos se extienden unos kilómetros bajo la frontera con México. Como México se dibuja encima, la línea
que se ve es la de INEGI y no quedan huecos entre las dos fuentes.
"""
import gzip
import json
import os
import sys

import numpy as np
import shapely

ORIGEN, DATOS = sys.argv[1], sys.argv[2]
Q = 200
# código: (nombre, tolerancia en grados, superficie mínima en grados²)
PAISES = {
    "USA": ("Estados Unidos", 0.012, 0.004), "GTM": ("Guatemala", 0.008, 0.001), "BLZ": ("Belice", 0.008, 0.001),
    "HND": ("Honduras", 0.015, 0.002), "SLV": ("El Salvador", 0.015, 0.002), "NIC": ("Nicaragua", 0.02, 0.002),
    "CRI": ("Costa Rica", 0.02, 0.002), "PAN": ("Panamá", 0.02, 0.002), "CUB": ("Cuba", 0.015, 0.002),
    "JAM": ("Jamaica", 0.02, 0.002), "HTI": ("Haití", 0.02, 0.002), "DOM": ("República Dominicana", 0.02, 0.002),
    "BHS": ("Bahamas", 0.02, 0.004), "PRI": ("Puerto Rico", 0.02, 0.002), "CYM": ("Islas Caimán", 0.01, 0.001),
    "CAN": ("Canadá", 0.06, 0.05), "COL": ("Colombia", 0.05, 0.01), "VEN": ("Venezuela", 0.05, 0.01),
    "ECU": ("Ecuador", 0.05, 0.01), "PER": ("Perú", 0.06, 0.02), "BRA": ("Brasil", 0.08, 0.05),
    "GUY": ("Guyana", 0.06, 0.02), "SUR": ("Surinam", 0.06, 0.02), "BOL": ("Bolivia", 0.08, 0.05),
}
VECINOS = ("USA", "GTM", "BLZ")
VENTANA = shapely.box(-170, -25, -34, 72)


def anillo(xy):
    xy = np.round(xy * Q).astype(int)
    xy = xy[np.r_[True, np.any(np.diff(xy, axis=0) != 0, axis=1)]]
    if len(xy) < 4:
        return None
    return np.diff(xy, axis=0, prepend=np.zeros((1, 2), dtype=int)).ravel().tolist()


def sin_huecos(g):
    """Solo los contornos exteriores de más de ~1 km² (los lagos no hacen falta como contexto)."""
    ps = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    ps = [shapely.make_valid(shapely.Polygon(p[0])) for p in ps if len(p[0]) > 3]
    return shapely.union_all([p for p in ps if p.area > 0.0001])


def main():
    geo = {f["properties"]["A3"]: sin_huecos(f["geometry"]) for f in json.load(open(ORIGEN))["features"] if f["properties"]["A3"] in PAISES or f["properties"]["A3"] == "MEX"}
    mex = geo["MEX"]
    out = {"q": Q, "fuente": "© colaboradores de OpenStreetMap (ODbL), vía geo-maps", "n": [], "g": []}
    for cod, (nombre, tol, minimo) in PAISES.items():
        g = shapely.intersection(geo[cod], VENTANA)
        if cod in VECINOS:
            cerca = shapely.simplify(shapely.intersection(g, shapely.box(*(np.array(mex.bounds) + [-0.5, -0.5, 0.5, 0.5]))), 0.005)
            franja = shapely.intersection(shapely.buffer(cerca, 0.05, quad_segs=2), mex)  # solo hacia tierra mexicana, no hacia el mar
            g = shapely.union(g, franja)
        partes = [shapely.Polygon(p.exterior) for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area >= minimo]
        rs = [anillo(shapely.get_coordinates(shapely.simplify(p, tol).exterior)) for p in partes]
        rs = [r for r in rs if r]
        out["n"].append(nombre)
        out["g"].append(rs)
        print(f"{nombre:22s} polígonos={len(rs):4d} vértices={sum(len(r) // 2 for r in rs)}")
    ruta = os.path.join(DATOS, "paises.json.gz")
    with open(ruta, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", compresslevel=9, mtime=0) as z:
        z.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode())
    print(f"{os.path.getsize(ruta) / 1024:.0f} KB")


main()
