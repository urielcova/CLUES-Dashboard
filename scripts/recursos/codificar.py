#!/usr/bin/env python3
"""Recursos en Salud, cierre 2025 (DGIS) → datos/recursos.json.gz y datos/recursos_detalle.json.gz

Descarga: http://www.dgis.salud.gob.mx/contenidos/basesdedatos/da_recursos_gobmx.html
  · Recursos en Salud, sectorial 2025   (BD ABIERTOS SECTORIAL 2025.csv: todas las instituciones públicas)
  · Recursos, Secretaría de Salud 2025  (Recursos Secretaria de Salud 2025.csv: solo se usa «laboratorio»)

Uso:  python3 -I scripts/recursos/codificar.py <sectorial.csv> <ssa.csv>
      (necesita datos/catalogo.json.gz ya actualizado, para enlazar las unidades que cambiaron de clave)

Criterios
  · Un dato vacío es «sin información», nunca cero (se guarda como -1).
  · Si una unidad no reporta a ninguna persona en ningún grupo, su personal se toma como «no reportado»
    (así lo indican las notas del cierre: 1,262 establecimientos).
  · «Médicos» no incluye odontólogos, que van aparte: es la definición que se usa entre países (OCDE).
  · «Camas» son las censables (área de hospitalización); las demás van como «otras camas».
  · Laboratorio: el sectorial trae «No» en todo el IMSS y vacío en el ISSSTE, así que ahí se toma como sin dato;
    para la Secretaría de Salud e IMSS-Bienestar se usa la base propia, que sí lo reporta.
  · Unidades que cambiaron de clave CLUES después del cierre: se enlazan por entidad, municipio y nombre idénticos
    (scripts/recursos/equivalencias.csv).
"""
import csv, gzip, json, os, re, sys, unicodedata
from collections import Counter, defaultdict

AQUI = os.path.dirname(os.path.abspath(__file__))
DATOS = os.path.join(AQUI, "..", "..", "datos")


def leer(ruta):
    with open(ruta, encoding="latin-1", newline="") as f:
        r = csv.reader(f)
        enc = next(r)
        return enc, [x for x in r if any(x)]


num = lambda x: -1 if not x.strip() else max(0, int(float(x)))
fold = lambda s: re.sub(r"\s+", " ", "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).upper()).strip()

# columnas (posición en el CSV sectorial)
TOTALES = {
    "camas": 87, "otrasCamas": 113, "camasUci": 115, "camasUrg": 123, "cons": 48, "quir": 44, "expul": 45, "cunas": 46, "amb": 47,
    "formacion": 176, "medOtras": 181, "enf": 187, "enfOtras": 192, "prof": 196, "tec": 205, "otro": 223,
    "acel": 128, "calor": 129, "incub": 130, "mast": 131, "rm": 132, "tac": 133, "hemo": 134, "us": 135, "lito": 136, "ecg": 137, "eeg": 138,
}
PERSONAL = ["med", "gen", "odo", "formacion", "medOtras", "enf", "enfOtras", "prof", "tec", "otro"]
AREAS = {
    "agua": 14, "red": 15, "pozo": 16, "drenaje": 19, "internet": 22, "telemed": 25, "ece": 26, "hosp": 27, "quirArea": 28, "uci": 29, "ucin": 30, "interm": 31,
    "coron": 32, "rehab": 33, "cirAmb": 34, "dialisis": 35, "radio": 36, "quimio": 37, "quem": 38, "lab": 39, "urg": 40, "toco": 41, "neo": 42, "sangre": 43,
}
GRUPOS = [("cons", 49, 86), ("camas", 88, 112), ("otrasCamas", 114, 127), ("med", 140, 175), ("formacion", 177, 180), ("medOtras", 182, 186),
          ("enf", 188, 191), ("enfOtras", 193, 195), ("prof", 197, 204), ("tec", 206, 222), ("otro", 224, 228)]
NOMBRES = {
    57: "Cirugía general y reconstructiva", 53: "Cirugía maxilofacial", 63: "Ginecoobstetricia", 84: "Urgencias", 85: "Valoración", 86: "Otras especialidades",
    88: "Aislados", 92: "Cirugía general y reconstructiva", 95: "Ginecoobstetricia", 112: "Otras especialidades",
    114: "Recuperación posquirúrgica", 115: "Cuidados intensivos", 116: "Cuidados intermedios", 117: "Cuidados coronarios", 118: "Recuperación de cirugía ambulatoria", 119: "Radioterapia",
    120: "Quimioterapia", 121: "Quemados", 122: "Trasplante de médula ósea", 123: "Urgencias", 124: "Observación y curaciones", 125: "Labor de parto", 126: "Recuperación posparto", 127: "Otras áreas",
    140: "Medicina general", 141: "Medicina familiar", 142: "Pediatría", 143: "Ginecoobstetricia", 144: "Cirugía", 145: "Medicina interna", 146: "Oftalmología", 147: "Otorrinolaringología", 148: "Traumatología",
    149: "Dermatología", 150: "Anestesiología", 151: "Psiquiatría", 152: "Odontología", 153: "Odontología de especialidad", 154: "Endocrinología", 155: "Gastroenterología", 156: "Cardiología", 157: "Rehabilitación",
    158: "Urología", 159: "Cirugía plástica y reconstructiva", 160: "Neumología", 161: "Neurología", 162: "Oncología", 163: "Hematología", 164: "Urgencias", 165: "Ortopedia", 166: "Proctología", 167: "Angiología",
    168: "Nefrología", 169: "Reumatología", 170: "Infectología", 171: "Geriatría", 172: "Genética", 173: "Alergología", 174: "Radiología", 175: "Otras especialidades",
    177: "Pasantes de medicina", 178: "Pasantes de odontología", 179: "Internos de pregrado", 180: "Residentes",
    182: "Labores administrativas", 183: "Enseñanza e investigación", 184: "Epidemiología", 185: "Anatomía patológica", 186: "Otras actividades",
    188: "Enfermería general", 189: "Enfermería especialista", 190: "Pasantes de enfermería", 191: "Auxiliares de enfermería",
    193: "Labores administrativas", 194: "Enseñanza e investigación", 195: "Otras actividades",
    197: "Química", 198: "Trabajo social", 199: "Biología", 200: "Farmacobiología", 201: "Nutrición", 202: "Psicología", 203: "Ingeniería biomédica", 204: "Otras profesiones",
    206: "Odontología", 207: "Trabajo social", 208: "Electromedicina", 209: "Laboratorio", 210: "Estadística", 211: "Atención primaria", 212: "Rehabilitación física", 213: "Anestesiología", 214: "Radiología",
    215: "Dietética", 216: "Promoción de la salud", 217: "Histopatología", 218: "Citotecnología", 219: "Banco de sangre", 220: "Inhaloterapia", 221: "Partería", 222: "Otro personal técnico",
    224: "Administración", 225: "Archivo clínico", 226: "Conservación y mantenimiento", 227: "Intendencia y lavandería", 228: "Otro personal",
}


def nombre(i, enc):
    if i in NOMBRES:
        return NOMBRES[i]
    t = re.sub(r"^(consultorios|camas) de ", "", enc[i].strip(), flags=re.I).lower()
    return t[0].upper() + t[1:]


def main(sectorial, ssa):
    enc, filas = leer(sectorial)
    assert len(enc) == 229 and enc[48].strip() == "TOTAL DE CONSULTORIOS" and enc[223].strip().startswith("Total otro personal"), "cambió la estructura del archivo"
    # dos unidades del ISSSTE vienen repetidas, una vez con todo en cero: queda el renglón con datos
    por = {}
    peso = lambda r: sum(max(0, num(r[i])) for i in TOTALES.values())
    for r in filas:
        k = r[1].strip()
        if k not in por or peso(r) > peso(por[k]):
            por[k] = r
    clues = sorted(por)
    es2, b2 = leer(ssa)
    lab = {r[0].strip(): r[es2.index("C1707")].strip() for r in b2}

    n = {k: [] for k in [*TOTALES, "med", "gen", "odo"]}
    si, nd, det = [], [], []
    ids = [i for _, a, b in GRUPOS for i in range(a, b + 1)]
    sin_personal = 0
    for k in clues:
        r = por[k]
        v = {c: num(r[i]) for c, i in TOTALES.items()}
        # un consultorio negativo (-1) en una unidad del ISSSTE: el total declarado lo restaba
        v["cons"] += sum(1 for i in range(49, 87) if r[i].strip().startswith("-"))
        odo = max(0, num(r[152])) + max(0, num(r[153]))
        v["med"], v["odo"], v["gen"] = num(r[139]) - odo, odo, max(0, num(r[140])) + max(0, num(r[141]))
        if sum(max(0, v[c]) for c in PERSONAL if c != "gen") == 0:
            sin_personal += 1
            for c in PERSONAL:
                v[c] = -1
        for c in n:
            n[c].append(v[c])
        s = x = 0
        for b, (a, i) in enumerate(AREAS.items()):
            t = r[i].strip().upper()
            if a == "lab":
                t = {"1": "SI", "0": "NO"}.get(lab.get(k, ""), "" if r[3].strip().startswith("INSTITUTO") else t)
            if t in ("SI", "1"):
                s |= 1 << b
            elif t not in ("NO", "0"):
                x |= 1 << b
        si.append(s)
        nd.append(x)
        fila, previo = [], 0
        for j, i in enumerate(ids):
            q = num(r[i])
            if q > 0:
                fila += [j - previo, q]
                previo = j
        det.append(fila)

    # ---- unidades que cambiaron de clave después del cierre 2025 ----
    P = json.load(gzip.open(os.path.join(DATOS, "catalogo.json.gz")))
    C, reportan = P["C"], set(clues)
    lugar = lambda i: (fold(P["E"][P["M"][C[3][i]][0]]), fold(P["M"][C[3][i]][1]), fold(C[1][i]).replace("´", "'"))
    actuales = set(C[0])
    nuevas = defaultdict(list)
    for i, k in enumerate(C[0]):
        if k not in reportan and "PRIVADOS" not in P["I"][C[2][i]]:
            nuevas[lugar(i)].append(k)
    huerfanas = defaultdict(list)
    for k in clues:
        if k not in actuales:
            r = por[k]
            huerfanas[(fold(r[5]), fold(r[7]), fold(r[10]).replace("´", "'"))].append(k)
    eq = {nuevas[q][0]: v[0] for q, v in huerfanas.items() if len(v) == 1 and len(nuevas.get(q, [])) == 1}
    with open(os.path.join(AQUI, "equivalencias.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["CLUES_ACTUAL", "CLUES_CIERRE_2025", "NOMBRE"])
        for a, b in sorted(eq.items()):
            w.writerow([a, b, por[b][10].strip()])

    def guardar(f, x):
        ruta = os.path.join(DATOS, f)
        with open(ruta, "wb") as a, gzip.GzipFile(fileobj=a, mode="wb", compresslevel=9, mtime=0, filename="") as g:
            g.write(json.dumps(x, ensure_ascii=False, separators=(",", ":")).encode())
        return os.path.getsize(ruta) // 1024

    kb = guardar("recursos.json.gz", {"corte": "2025", "clues": clues, "eq": eq, "n": n, "areas": list(AREAS), "si": si, "nd": nd})
    kb2 = guardar("recursos_detalle.json.gz", {"grupos": [[g, [nombre(i, enc) for i in range(a, b + 1)]] for g, a, b in GRUPOS], "d": det})

    # ---- comprobación contra el archivo original ----
    for c, i in TOTALES.items():
        orig = sum(max(0, num(r[i])) for r in filas)
        assert abs(sum(max(0, x) for x in n[c]) - orig) <= 1, (c, orig)
    suma = lambda c: sum(max(0, x) for x in n[c])
    assert suma("med") + suma("odo") == sum(num(r[139]) for r in filas)
    print(f"{len(clues):,} unidades; {sin_personal:,} no reportan personal; {len(eq)} cambiaron de clave; {kb} KB + {kb2} KB")
    print({c: suma(c) for c in n})
    con = sum(1 for k in C[0] if k in reportan or k in eq)
    print(f"catálogo actual con recursos: {con:,} de {len(C[0]):,}")
    print(Counter(k[2:5] for k in eq), Counter(k[2:5] for k in eq.values()))
    for g, a, b in GRUPOS:
        print(g, [nombre(i, enc) for i in range(a, b + 1)])


main(sys.argv[1], sys.argv[2])
