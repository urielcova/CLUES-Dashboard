"""Población por entidad y municipio para las tasas por 10 mil habitantes.

Fuente: INEGI, Encuesta Intercensal 2025, principales resultados (datos abiertos, CSV):
https://www.inegi.org.mx/programas/eic/2025/  →  conjunto_de_datos_eic2025_105_csv.zip

Uso:  python3 scripts/poblacion/codificar.py <conjunto_de_datos_eic2025_105_csv.zip> <carpeta_datos_del_repo>

POBTOT es la población en viviendas particulares habitadas (no incluye viviendas colectivas) y es una estimación:
«cv» lista los municipios con coeficiente de variación de 15% o más (precisión moderada o baja según INEGI).
Salida: poblacion.json.gz {anio, fuente, e: {entidad: habitantes}, p: {CVEGEO: habitantes}, cv: [CVEGEO]}
"""
import csv, gzip, io, json, os, sys, zipfile

ZIP, DATOS = sys.argv[1], sys.argv[2]


def main():
    claves = json.loads(gzip.open(os.path.join(DATOS, "municipios.json.gz")).read())["k"]
    z = zipfile.ZipFile(ZIP)
    nombre = next(n for n in z.namelist() if n.startswith("conjunto_de_datos/") and n.endswith(".csv"))
    valor, cv = {}, {}
    for r in csv.DictReader(io.TextIOWrapper(z.open(nombre), encoding="latin-1")):
        if r["CVE_LOC"] != "0000" or r["CVE_MUN"] == "997":  # solo totales de país, entidad y municipio
            continue
        k = r["CVE_ENT"] + r["CVE_MUN"]
        if r["ESTIMADOR"] == "Valor":
            valor[k] = int(r["POBTOT"])
        elif r["ESTIMADOR"] == "Coeficiente de variación":
            cv[k] = float(r["POBTOT"])
    mun = {k: v for k, v in valor.items() if k[2:] != "000"}
    ent = {k[:2]: v for k, v in valor.items() if k[2:] == "000" and k != "00000"}
    assert set(mun) == set(claves), "los municipios no coinciden con el Marco Geoestadístico"
    assert sum(mun.values()) == sum(ent.values()) == valor["00000"], "los totales no cuadran"
    out = {"anio": 2025, "fuente": "INEGI, Encuesta Intercensal 2025", "e": ent, "p": {k: mun[k] for k in claves}, "cv": [k for k in claves if cv[k] >= 15]}
    ruta = os.path.join(DATOS, "poblacion.json.gz")
    with open(ruta, "wb") as f:
        f.write(gzip.compress(json.dumps(out, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0))
    print("total", valor["00000"], "municipios", len(mun), "con CV >= 15%:", len(out["cv"]), "KB", os.path.getsize(ruta) // 1024)


main()
