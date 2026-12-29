"""Población y derechohabientes por entidad y municipio para las tasas de establecimientos.

Fuente: INEGI, Encuesta Intercensal 2025, principales resultados (datos abiertos, CSV):
https://www.inegi.org.mx/programas/eic/2025/  →  conjunto_de_datos_eic2025_105_csv.zip

Uso:  python3 scripts/poblacion/codificar.py <conjunto_de_datos_eic2025_105_csv.zip> <carpeta_datos_del_repo>

POBTOT es la población en viviendas particulares habitadas (no incluye viviendas colectivas) y es una estimación:
«cv» lista los municipios con coeficiente de variación de 15% o más (precisión moderada o baja según INEGI).

Derechohabientes = población afiliada (PDER_SS) × porcentaje afiliado a la institución. INEGI agrupa ISSSTE con los
institutos estatales, y Pemex con Defensa y Marina. Su CV se aproxima combinando el de ambos datos (raíz de la suma de
cuadrados). «MI» (muestra insuficiente) se guarda como null.
Salida: poblacion.json.gz {anio, fuente, e: {entidad: habitantes}, p: {CVEGEO: habitantes}, cv: [CVEGEO],
                           der: {imss | issste | pdm: {t: total, e: {entidad: n}, p: {CVEGEO: n}, cv: [CVEGEO]}}}
"""
import csv, gzip, io, json, math, os, sys, zipfile

ZIP, DATOS = sys.argv[1], sys.argv[2]
DERECHO = {"imss": "PCN_PDER_IMSS", "issste": "PCN_PDER_ISTE", "pdm": "PCN_PAFIL_PDOM"}


def num(x):
    return None if x.strip() in ("MI", "") else float(x)


def main():
    claves = json.loads(gzip.open(os.path.join(DATOS, "municipios.json.gz")).read())["k"]
    z = zipfile.ZipFile(ZIP)
    nombre = next(n for n in z.namelist() if n.startswith("conjunto_de_datos/") and n.endswith(".csv"))
    valor, cv, der, dcv = {}, {}, {g: {} for g in DERECHO}, {g: {} for g in DERECHO}
    for r in csv.DictReader(io.TextIOWrapper(z.open(nombre), encoding="latin-1")):
        if r["CVE_LOC"] != "0000" or r["CVE_MUN"] == "997":  # solo totales de país, entidad y municipio
            continue
        k = r["CVE_ENT"] + r["CVE_MUN"]
        if r["ESTIMADOR"] == "Valor":
            valor[k] = int(r["POBTOT"])
            for g, c in DERECHO.items():
                a, b = num(r["PDER_SS"]), num(r[c])
                der[g][k] = None if a is None or b is None else round(a * b / 100)
        elif r["ESTIMADOR"] == "Coeficiente de variación":
            cv[k] = float(r["POBTOT"])
            for g, c in DERECHO.items():
                dcv[g][k] = math.hypot(num(r["PDER_SS"]) or 0, num(r[c]) or 0)
    mun = {k: v for k, v in valor.items() if k[2:] != "000"}
    ent = {k[:2]: v for k, v in valor.items() if k[2:] == "000" and k != "00000"}
    assert set(mun) == set(claves), "los municipios no coinciden con el Marco Geoestadístico"
    assert sum(mun.values()) == sum(ent.values()) == valor["00000"], "los totales no cuadran"
    out = {"anio": 2025, "fuente": "INEGI, Encuesta Intercensal 2025", "e": ent, "p": {k: mun[k] for k in claves}, "cv": [k for k in claves if cv[k] >= 15]}
    out["der"] = {}
    for g in DERECHO:
        d = der[g]
        t = d["00000"]
        assert abs(sum(d[k] or 0 for k in claves) - t) < t * 0.002, f"los derechohabientes ({g}) no cuadran"  # solo redondeo
        out["der"][g] = {"t": t, "e": {k: d[k + "000"] for k in ent}, "p": {k: d[k] for k in claves}, "cv": [k for k in claves if d[k] and dcv[g][k] >= 15]}
        print(g, t, "sin dato:", sum(d[k] is None for k in claves), "CV >= 15%:", len(out["der"][g]["cv"]))
    ruta = os.path.join(DATOS, "poblacion.json.gz")
    with open(ruta, "wb") as f:
        f.write(gzip.compress(json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0))
    print("total", valor["00000"], "municipios", len(mun), "con CV >= 15%:", len(out["cv"]), "KB", os.path.getsize(ruta) // 1024)


main()
