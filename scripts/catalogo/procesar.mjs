// Convierte un catálogo CLUES de la DGIS al formato del tablero, con el mismo procesador que usa el botón «Cargar catálogo».
// Descarga: http://gobi.salud.gob.mx/Bases_Clues.html  →  ESTABLECIMIENTO_SALUD_AAAAMM.xlsx
//
// Uso:  node scripts/catalogo/procesar.mjs <ESTABLECIMIENTO_SALUD_AAAAMM.xlsx>
// Escribe datos/catalogo.json.gz y datos/detalles.json.gz, y resume altas, bajas y cambios.
// Después: actualiza META_PUBLICADO en src/datos.js y ejecuta npm run build.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import vm from "node:vm";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const datos = (f) => join(raiz, "datos", f);
const json = (f) => JSON.parse(gunzipSync(readFileSync(datos(f))));
const archivo = process.argv[2];

// límites municipales y estatales (igual que geometriaParaValidar en src/datos.js)
const conv = (anillos, q) => {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  const r = anillos.map((f) => {
    const out = [];
    let x = 0, y = 0;
    for (let i = 0; i < f.length; i += 2) {
      x += f[i]; y += f[i + 1];
      const p = [x / q, y / q];
      a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]);
      out.push(p);
    }
    return out;
  });
  return { b: [a, b, c, d], r };
};
const E = json("entidades.json.gz"), M = json("municipios.json.gz"), P = json("catalogo.json.gz");
const geo = { ent: E.g.map((g) => conv(g, E.q)), mun: M.g.map((g, i) => ({ ...conv(g, M.q), k: M.k[i] })) };
const actual = {
  cl: P.C[0], nom: P.C[1], inst: P.C[2].map((i) => P.I[i]), ent: P.C[3].map((m) => P.E[P.M[m][0]]), mun: P.C[3].map((m) => P.M[m][1]),
  niv: P.C[4], la: P.C[6], lo: P.C[7],
};

let res = null;
const self = { postMessage: (m) => { if (m.tipo === "paso") console.log(`${m.n}/5 ${m.texto}`); else res = m; } };
const ctx = vm.createContext({ self, Uint8Array, ArrayBuffer, TextDecoder, ReadableStream, DecompressionStream });
vm.runInContext(readFileSync(join(raiz, "src", "catalogo.worker.js"), "utf8"), ctx);
await self.onmessage({ data: { buf: new Uint8Array(readFileSync(archivo)), nombre: basename(archivo).replace(/^[0-9a-f]{8}-/, ""), geo, actual } });
if (res?.tipo !== "listo") throw new Error(res?.texto || "sin resultado");

const guardar = (f, x) => writeFileSync(datos(f), gzipSync(JSON.stringify(x), { level: 9 }));
guardar("catalogo.json.gz", res.pack);
guardar("detalles.json.gz", res.det);
const { altas, bajas, cambios } = res.reporte;
const tipos = {};
for (const c of cambios) for (const [t] of c.dif) tipos[t] = (tipos[t] || 0) + 1;
console.log(JSON.stringify({ ...res.meta, altas: altas.length, bajas: bajas.length, cambios: cambios.length, tipos }, null, 1));
