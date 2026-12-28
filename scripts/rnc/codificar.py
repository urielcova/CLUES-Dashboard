"""Codifica la Red Nacional de Caminos (RNC) 2026 de INEGI, SICT e IMT al formato compacto del tablero.

Fuente: https://www.inegi.org.mx/programas/rnc/ → Descargas → RNC 2026 (794551207567_gpk.zip, GeoPackage).
Coordenadas geográficas ITRF2008 (equivalentes a WGS 84 a esta escala).

Uso:  pip install pyogrio shapely numpy
      python3 scripts/rnc/codificar.py <rnc2026.gpkg> <carpeta_datos_del_repo>

Salidas (gzip):
  rnc/nacional.json.gz   carreteras y vialidades urbanas principales, simplificadas (~100 m)
  rnc/ent/NN.json.gz     por entidad: carreteras, enlaces y caminos con detalle (~6 m; caminos ~15 m)
Formato: {q, clases, g:[[x0,y0,dx,dy,...]], c:[clase], e:[entidad] (solo nacional), d:[número], n:[nombre] (solo por entidad)}
Clases:  0 cuota · 1 federal libre · 2 estatal, municipal u otra · 3 vialidad urbana principal · 4 enlace · 5 camino
"""
import gzip
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pyogrio
import shapely

GPKG, DATOS = sys.argv[1], sys.argv[2]
CLASES = ["Cuota", "Federal libre", "Estatal, municipal u otra", "Vialidad urbana principal", "Enlace", "Camino"]
URBANAS = ("Periférico", "Viaducto", "Eje vial", "Circunvalación", "Boulevard", "Calzada", "Avenida", "Calle", "Prolongación", "Circuito")


def leer(where):
    # sin GeoPandas: geometría en WKB + atributos
    meta, _, geom, campos = pyogrio.raw.read(GPKG, layer="red_vial", where=where, columns=["TIPO_VIAL", "NOMBRE", "CODIGO", "PEAJE", "ADMINISTRA", "ESCALA_VIS"])
    return shapely.from_wkb(geom), dict(zip(meta["fields"], campos))


def entidades():
    e = json.load(gzip.open(os.path.join(DATOS, "entidades.json.gz")))
    geoms = []
    for rs in e["g"]:
        ps = []
        for f in rs:
            pts = np.cumsum(np.array(f, dtype=float).reshape(-1, 2), axis=0) / e["q"]
            ps.append(shapely.Polygon(pts))
        geoms.append(shapely.union_all([shapely.make_valid(p) for p in ps]))
    return geoms


def asignar_entidad(geoms, ents):
    """Entidad que contiene el punto medio de cada tramo (o la más cercana, p. ej. en la costa)."""
    medio = shapely.line_interpolate_point(geoms, 0.5, normalized=True)
    arbol = shapely.STRtree(ents)
    out = np.zeros(len(geoms), dtype=int)
    i, j = arbol.query(medio, predicate="within")
    out[i] = j + 1
    falta = np.flatnonzero(out == 0)
    if len(falta):
        out[falta] = arbol.nearest(medio[falta]) + 1
    return out


def codificar(linea, q):
    xy = np.round(shapely.get_coordinates(linea) * q).astype(int)
    if len(xy) > 1:
        xy = xy[np.r_[True, np.any(np.diff(xy, axis=0) != 0, axis=1)]]
    if len(xy) < 2:
        return None
    d = np.diff(xy, axis=0, prepend=np.zeros((1, 2), dtype=int))
    return d.ravel().tolist()


def unir(geoms, claves, tol, q, minimo=0.0):
    """Une los tramos contiguos con la misma clave, simplifica y codifica → [(clave, anillo)]"""
    orden = np.argsort(claves, kind="stable")
    k = claves[orden]
    cortes = np.flatnonzero(np.r_[True, k[1:] != k[:-1], True])
    out = []
    for a, b in zip(cortes[:-1], cortes[1:]):
        m = shapely.line_merge(shapely.multilinestrings(geoms[orden[a:b]]))
        ls = shapely.simplify(shapely.get_parts(m), tol)
        for l in ls[shapely.length(ls) >= minimo]:
            c = codificar(l, q)
            if c:
                out.append((k[a], c))
    return out


def guardar(nombre, obj):
    ruta = os.path.join(DATOS, "rnc", nombre)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with gzip.open(ruta + ".tmp", "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(ruta + ".tmp", ruta)
    return os.path.getsize(ruta) / 1024


def limpio(v):
    return "" if v in (None, "N/D", "N/A") else str(v).strip()


def procesar_entidad(args):
    e, geoms, claves, cam = args
    q = 100000
    filas = unir(geoms, claves, 0.00006, q) if len(geoms) else []
    out = {"q": q, "clases": CLASES, "g": [], "c": [], "d": [], "n": []}
    for k, c in filas:
        cl, num, nom = k.split("|", 2)
        out["g"].append(c); out["c"].append(int(cl)); out["d"].append(num); out["n"].append(nom)
    for _, c in unir(cam, np.zeros(len(cam), dtype=int), 0.00015, q) if len(cam) else []:
        out["g"].append(c); out["c"].append(5); out["d"].append(""); out["n"].append("")
    kb = guardar(f"ent/{e:02d}.json.gz", out)
    return f"{e:02d} {kb:6.0f} KB  tramos={len(out['g'])}"


def main():
    ents = entidades()
    activo = "ESTATUS='Habilitado' AND CONDICION<>'En construcción - cerrado'"
    lista = ",".join(f"'{t}'" for t in URBANAS)
    g, a = leer(f"{activo} AND (TIPO_VIAL IN ('Carretera','Enlace') OR (ESCALA_VIS<=2 AND TIPO_VIAL IN ({lista})))")
    t = a["TIPO_VIAL"]
    clase = np.where(t == "Enlace", 4, np.where(t != "Carretera", 3, np.where(a["PEAJE"] == "Si", 0, np.where(a["ADMINISTRA"] == "Federal", 1, 2))))
    num = np.array([limpio(v) if c < 3 else "" for v, c in zip(a["CODIGO"], clase)], dtype=object)
    nom = np.array([limpio(v) if c < 4 else "" for v, c in zip(a["NOMBRE"], clase)], dtype=object)
    ent = asignar_entidad(g, ents)
    km = shapely.length(g)
    print("tramos", len(g), {CLASES[c]: int((clase == c).sum()) for c in range(5)}, flush=True)

    # Nacional: sin enlaces ni nombres, simplificado
    s = clase < 4
    claves = np.array([f"{e}|{c}|{n}" for e, c, n in zip(ent[s], clase[s], num[s])])
    filas = unir(g[s], claves, 0.0009, 1000, 0.002)
    nac = {"q": 1000, "clases": CLASES, "g": [], "c": [], "e": [], "d": []}
    for k, c in filas:
        e, cl, n = k.split("|", 2)
        nac["g"].append(c); nac["c"].append(int(cl)); nac["e"].append(int(e)); nac["d"].append(n)
    nac["fuente"] = "INEGI, SICT, IMT. Red Nacional de Caminos 2026"
    print(f"nacional {guardar('nacional.json.gz', nac):.0f} KB  tramos={len(nac['g'])}", flush=True)
    del km

    # Caminos: solo por entidad
    gc, _ = leer(f"{activo} AND TIPO_VIAL='Camino'")
    ec = asignar_entidad(gc, ents)
    print("caminos", len(gc), flush=True)
    claves = np.array([f"{c}|{n}|{m}" for c, n, m in zip(clase, num, nom)])
    tareas = ((e, g[ent == e], claves[ent == e], gc[ec == e]) for e in range(1, 33))
    with ProcessPoolExecutor(max(1, min(4, os.cpu_count() or 1))) as ex:
        for r in ex.map(procesar_entidad, tareas):
            print(r, flush=True)


if __name__ == "__main__":
    main()
