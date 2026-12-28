"""Extrae las casetas de cobro y la tarifa de automóvil de la Red Nacional de Caminos 2026 (INEGI, SICT e IMT).

Fuente: el mismo GeoPackage que scripts/rnc/codificar.py (capas «plaza_cobro» y «tarifas»).
Uso:  python3 scripts/rnc/casetas.py <rnc2026.gpkg> <carpeta_datos_del_repo>      (solo biblioteca estándar)

Salida: rnc/casetas.json.gz  {q, p:[[lat, lng, nombre, administración, tarifa mínima, tarifa máxima]]}
La RNC registra una plaza por sentido o carril: se juntan las del mismo nombre a menos de 1.5 km.
"""
import gzip
import json
import math
import os
import sqlite3
import struct
import sys

GPKG, DATOS = sys.argv[1], sys.argv[2]
Q = 100000


def punto(b):
    """Punto de un blob GeoPackage: encabezado (con caja opcional) + WKB."""
    caja = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(b[3] >> 1) & 7]
    o = 8 + caja
    return struct.unpack_from("<dd" if b[o] else ">dd", b, o + 5)


def main():
    c = sqlite3.connect(f"file:{GPKG}?mode=ro", uri=True)
    tar = {}
    for sal, ent, t in c.execute("SELECT ID_PLAZA, ID_PLAZA_E, T_AUTO FROM tarifas"):
        if t and float(t) > 0:
            for i in {sal, ent}:
                tar.setdefault(i, []).append(float(t))
    grupos = []
    for i, geom, nombre, adm in c.execute("SELECT ID_PLAZA, geom, NOMBRE, ADMINISTRA FROM plaza_cobro ORDER BY ID_PLAZA"):
        x, y = punto(geom)
        nombre = "" if nombre in (None, "N/D", "N/A") else nombre.strip()
        g = next((g for g in grupos if g["n"] == nombre and g["a"] == adm and math.hypot((g["x"] - x) * math.cos(math.radians(y)), g["y"] - y) * 111.32 < 1.5), None)
        if not g:
            g = {"x": x, "y": y, "n": nombre, "a": adm, "t": []}
            grupos.append(g)
        g["t"] += tar.get(i, [])
    out = {"q": Q, "p": [[round(g["y"] * Q), round(g["x"] * Q), g["n"], g["a"], round(min(g["t"])) if g["t"] else 0, round(max(g["t"])) if g["t"] else 0] for g in grupos]}
    ruta = os.path.join(DATOS, "rnc", "casetas.json.gz")
    with open(ruta, "wb") as f, gzip.GzipFile(fileobj=f, mode="wb", compresslevel=9, mtime=0) as z:
        z.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode())
    print(f"{len(grupos)} casetas, {sum(1 for g in grupos if g['t'])} con tarifa, {os.path.getsize(ruta) / 1024:.0f} KB")


main()
