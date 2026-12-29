#!/usr/bin/env python3
"""Extrae en vectores los logotipos institucionales de la portada de la Cartilla Nacional de Salud.

Fuente: Cartilla Nacional de Salud, adolescentes de 10 a 19 años, 2026 (Secretaría de Salud), página 1.
Uso:    pdftocairo -svg -f 1 -l 1 cartilla.pdf portada.svg
        python3 -I scripts/logos/extraer.py portada.svg      → escribe src/logos-vector.json

Salida: por institución, ancho y alto (en décimas de punto) y sus trazos «t»: [dorado, relleno par-impar, d].
Se omiten el lema y el nombre largo que acompañan a cada logotipo, ilegibles al tamaño del encabezado; el
nombre completo se da como texto. El Escudo Nacional no se extrae: su uso está reservado por ley a las autoridades.
"""
import json, os, re, sys
import xml.etree.ElementTree as ET

NS, HREF = "{http://www.w3.org/2000/svg}", "{http://www.w3.org/1999/xlink}href"
raiz = ET.parse(sys.argv[1]).getroot()
NUM = r"-?[\d.]+(?:e-?\d+)?"

def matriz(s):
    if not s: return (1, 0, 0, 1, 0, 0)
    v = [float(x) for x in re.findall(NUM, s)]
    return tuple(v) if s.startswith("matrix") else (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)

def por(m, n):
    return (m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5])

def aplicar(d, m):
    tk, i, out = re.findall(r"[MLCZ]|" + NUM, d), 0, []
    while i < len(tk):
        c = tk[i]; i += 1
        n = {"M": 2, "L": 2, "C": 6, "Z": 0}[c]
        v = [float(x) for x in tk[i:i+n]]; i += n
        out.append((c, [(m[0]*v[k]+m[2]*v[k+1]+m[4], m[1]*v[k]+m[3]*v[k+1]+m[5]) for k in range(0, n, 2)]))
    return out

letras = {g.get("id"): "".join(p.get("d") for p in g.iter(NS + "path")) for g in raiz.iter(NS + "g") if (g.get("id") or "").startswith("glyph")}
trazos = []  # (caja, dorado, órdenes, relleno par-impar)
def recorrer(e, m, relleno):
    if e.tag in (NS + "defs", NS + "clipPath", NS + "mask"): return
    m, relleno = por(m, matriz(e.get("transform"))), e.get("fill") or relleno
    d = None
    if e.tag == NS + "path" and relleno != "none": d = e.get("d")
    elif e.tag == NS + "use" and letras.get(e.get(HREF)[1:]):
        d, m = letras[e.get(HREF)[1:]], por(m, (1, 0, 0, 1, float(e.get("x") or 0), float(e.get("y") or 0)))
    if d:
        o = aplicar(d, m)
        xs, ys = [p[0] for _, q in o for p in q], [p[1] for _, q in o for p in q]
        if xs:
            rgb = [float(x) for x in re.findall(r"[\d.]+", relleno or "0")]
            trazos.append(((min(xs), min(ys), max(xs), max(ys)), len(rgb) == 3 and rgb[2] < 80, o, e.get("fill-rule") == "evenodd"))
    for h in e: recorrer(h, m, relleno)
recorrer(raiz, (1, 0, 0, 1, 0, 0), None)

# franja vertical de cada logotipo (puntos de la página) y qué trazos conserva la versión compacta
blanco = lambda c, o: not o
LOGOS = {
    "SSA": (52, 73, blanco), "SEDENA": (76, 97, blanco), "SEMAR": (99, 120, blanco),
    "IMSS": (122, 143, lambda c, o: not (c[0] > 50 and c[1] > 136.4)),
    "ISSSTE": (146, 167, lambda c, o: not o or c[0] < 48),
    "IMSS-BIENESTAR": (170, 191, lambda c, o: True),
    "PEMEX": (194, 219, lambda c, o: not o and c[0] < 74.4),
    "DIF": (222, 246, blanco),
}
sal = {}
for k, (y0, y1, vale) in LOGOS.items():
    g = [t for t in trazos if t[0][0] > 30 and t[0][2] < 90 and t[0][1] > y0 and t[0][3] < y1 and vale(t[0], t[1])]
    x0, yy0 = min(t[0][0] for t in g), min(t[0][1] for t in g)
    x1, yy1 = max(t[0][2] for t in g), max(t[0][3] for t in g)
    emblema = 48 if k == "ISSSTE" else None  # sin su nombre largo, la palabra se centra junto al emblema
    dy = 0
    if emblema:
        letra = [t[0] for t in g if t[0][0] > emblema]
        dy = (yy0 + yy1) / 2 - (min(c[1] for c in letra) + max(c[3] for c in letra)) / 2
    partes = {}  # los trazos par-impar van sueltos: juntos, sus traslapes se volverían huecos
    for i, (c, o, orden, par) in enumerate(g):
        m = dy if emblema and c[0] > emblema else 0
        partes.setdefault((o, i if par else -1), []).extend(op + " ".join(f"{round((x-x0)*100)/10:g} {round((y+m-yy0)*100)/10:g}" for x, y in q) for op, q in orden)
    sal[k] = {"w": round((x1-x0)*10, 1), "h": round((yy1-yy0)*10, 1), "t": [[int(o), int(i >= 0), "".join(v)] for (o, i), v in partes.items()]}
    print(f"{k:15} {sal[k]['w']:6} × {sal[k]['h']:6}  {len(g):3} trazos")
destino = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "logos-vector.json")
json.dump(sal, open(destino, "w"), separators=(",", ":"))
print(os.path.getsize(destino) // 1024, "KB")
