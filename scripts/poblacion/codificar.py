"""Población municipal para las tasas por 10,000 habitantes.

Fuente: INEGI, Censo de Población y Vivienda 2020, principales resultados por localidad (ITER):
https://www.inegi.org.mx/contenidos/programas/ccpv/2020/datosabiertos/iter/iter_00_cpv2020_csv.zip

Uso:  pip install shapely numpy
      python3 scripts/poblacion/codificar.py <iter_00_cpv2020_csv.zip> <carpeta_datos_del_repo>

Los municipios creados después del Censo se reconstruyen sumando las localidades de 2020 que caen dentro de sus
límites actuales (Marco Geoestadístico 2025), y esa población se resta a su municipio de origen. Si la localidad
que los forma estaba conurbada con otra en 2020 no se puede separar: ese municipio y el de origen quedan sin dato (null).
Salida: poblacion.json.gz {anio, fuente, e: {entidad: habitantes}, p: {CVEGEO: habitantes | null}}
"""
import csv, gzip, io, json, os, re, sys, zipfile
from collections import defaultdict
import numpy as np
import shapely

ZIP, DATOS = sys.argv[1], sys.argv[2]
# Conurbados en 2020: no se pueden separar por localidad (clave nueva → municipio de origen)
NO_SEPARABLES = {"24059": "24028"}


def grados(s):
    d, m, seg, h = re.match(r"\s*(\d+)\D+(\d+)'+\s*([\d.]+)\"?\s*([NSEWO])", s).groups()
    v = int(d) + int(m) / 60 + float(seg) / 3600
    return -v if h in "SWO" else v


def main():
    claves = json.load(gzip.open(os.path.join(DATOS, "municipios.json.gz")))["k"]
    z = zipfile.ZipFile(ZIP)
    nombre = next(n for n in z.namelist() if "/conjunto_de_datos/" in n and n.endswith(".csv"))
    pob, locs = {}, defaultdict(list)
    for r in csv.DictReader(io.TextIOWrapper(z.open(nombre), encoding="utf-8-sig")):
        e, m, l = r["ENTIDAD"].zfill(2), r["MUN"].zfill(3), r["LOC"].zfill(4)
        if m == "000":
            continue
        if l == "0000":
            pob[e + m] = int(r["POBTOT"])
        elif r["LATITUD"].strip():
            locs[e].append((e + m, r["NOM_LOC"], int(r["POBTOT"]), grados(r["LONGITUD"]), grados(r["LATITUD"])))
    total = sum(pob.values())
    ent = defaultdict(int)
    for k, v in pob.items():
        ent[k[:2]] += v
    nuevos = [k for k in claves if k not in pob]
    for k in nuevos:
        if k in NO_SEPARABLES:
            continue
        M = json.load(gzip.open(os.path.join(DATOS, "marco", "mun", f"{k[:2]}.json.gz")))
        anillos = M["g"][M["k"].index(k)]
        poli = shapely.union_all([shapely.make_valid(shapely.Polygon(np.cumsum(np.array(f, float).reshape(-1, 2), axis=0) / M["q"])) for f in anillos])
        dentro = [x for x in locs[k[:2]] if poli.contains(shapely.Point(x[3], x[4]))]
        pob[k] = sum(x[2] for x in dentro)
        for origen, _, p, _, _ in dentro:
            pob[origen] -= p
        print(k, pob[k], "habitantes en", len(dentro), "localidades; origen", {x[0] for x in dentro}, "mayores", sorted(((x[2], x[1]) for x in dentro), reverse=True)[:3])
    assert sum(pob.values()) == total, "la población total cambió"
    for k, origen in NO_SEPARABLES.items():
        pob[k] = pob[origen] = None
    out = {"anio": 2020, "fuente": "INEGI, Censo de Población y Vivienda 2020", "e": dict(ent), "p": {k: pob[k] for k in claves}}
    with gzip.GzipFile(os.path.join(DATOS, "poblacion.json.gz"), "wb", 9, mtime=0) as f:
        f.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode())
    print("total", total, "municipios", len(claves), "KB", os.path.getsize(os.path.join(DATOS, "poblacion.json.gz")) // 1024)


main()
