import WORKER_SRC from "./catalogo.worker.js";
import { C } from "./instituciones";
import { fold, parseHorario } from "./util";

/* Decodifica la base empaquetada (gzip + base64) → arreglo de registros con las columnas originales */
// Los bloques de datos pueden venir en <script type="text/plain" id="..."> (versión HTML: no se analizan como JS)
// En GitHub Pages, index.html define window.__cluesDatos(id) → Promise<Uint8Array> (gzip binario, descarga bajo demanda)
export const blob = (id) => window.__cluesDatos?.(id) || document.getElementById(id)?.textContent.trim() || "";
export const aBytes = (b64) => {
  const s = atob(b64);
  const bin = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
  return bin;
};
export async function gunzipB64(entrada) {
  const v = await entrada;
  const bin = typeof v === "string" ? aBytes(v) : v;
  return JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}

/* Calidad de la coordenada, validada contra el Marco Geoestadístico INEGI 2025 (entidad y municipio declarados) */
export const CALIDAD = {
  0: { t: "Verificada", d: "La coordenada cae dentro de su municipio declarado.", c: "#15803d", mapa: true, cercana: true },
  1: { t: "Otro municipio", d: "La coordenada cae en otro municipio de la misma entidad.", c: "#b45309", mapa: true, cercana: true },
  2: { t: "Coordenada genérica", d: "Varias unidades comparten exactamente esta coordenada; probablemente es un punto de referencia, no el domicilio.", c: "#b45309", mapa: true, cercana: false },
  3: { t: "Corregida", d: "Se corrigió el signo de la longitud registrada (venía positiva).", c: "#1d4ed8", mapa: true, cercana: true },
  4: { t: "Fuera de su entidad", d: "La coordenada registrada cae fuera de la entidad declarada.", c: "#b91c1c", mapa: false, cercana: false },
  5: { t: "Sin coordenadas", d: "La unidad no tiene coordenadas registradas.", c: "#6b7280", mapa: false, cercana: false },
  6: { t: "Entidad registrada inconsistente", d: "La coordenada y el código postal del domicilio coinciden entre sí, pero no con la entidad registrada en el catálogo.", c: "#b45309", mapa: true, cercana: true },
};
export const FILTRO_CALIDAD = { verificada: [0, 3], revisar: [1, 2, 6], excluida: [4, 5] };

export let _packActual = null; // empaque del catálogo en uso (para comparar contra uno nuevo)
export const cargarBase = async () => construirBase(await gunzipB64(blob("d-base")));
export function construirBase(pack) {
  _packActual = pack;
  const { I, E, M, V, T, C: [cl, nom, ii, mm, vv, tt, la, lo, qq, ff] } = pack;
  const out = new Array(cl.length);
  for (let k = 0; k < cl.length; k++) {
    const latR = la[k] == null ? null : la[k] / 1e5, lngR = lo[k] == null ? null : lo[k] / 1e5;
    const q = qq[k];
    const enMapa = CALIDAD[q].mapa && latR != null;
    const lat = enMapa ? latR : null, lng = enMapa ? lngR : null;
    out[k] = {
      CLUES: cl[k],
      "NOMBRE DE LA INSTITUCION": I[ii[k]],
      "NOMBRE DE LA UNIDAD": nom[k],
      ENTIDAD: E[M[mm[k]][0]],
      MUNICIPIO: M[mm[k]][1],
      "NIVEL ATENCION": V[vv[k]],
      "NOMBRE TIPO ESTABLECIMIENTO": T[tt[k]],
      LATITUD: lat,
      LONGITUD: lng,
      _latReg: latR,
      _lngReg: lngR,
      _calidad: q,
      _cae: ff[k], // índice de la entidad donde cae la coordenada registrada (-1: fuera de México)
      _cercana: CALIDAD[q].cercana && lat != null,
      _i: k,
      _nv: vv[k],
      // proyección Web Mercator a zoom 0 (256 px), precalculada una sola vez
      _px: lng == null ? null : ((lng + 180) / 360) * 256,
      _py: lat == null ? null : (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * 256,
    };
  }
  return out;
}

/* Geometrías INEGI (Marco Geoestadístico 2025): anillos con coordenadas enteras en delta */
export const decodeRings = (rings, q) =>
  rings.map((f) => {
    const out = [];
    let x = f[0], y = f[1];
    out.push([x / q, y / q]);
    for (let i = 2; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; out.push([x / q, y / q]); }
    return [out];
  });
export let _entGeo = null, _munGeo = null, _ref = null;
export const decodeLines = (lines, q) =>
  lines.map((f) => {
    const out = [];
    let x = f[0], y = f[1];
    out.push([x / q, y / q]);
    for (let i = 2; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; out.push([x / q, y / q]); }
    return out;
  });
/* Capa de referencia (Natural Earth 1:10m, dominio público) + localidades a partir de la base CLUES */
export const capaReferencia = () =>
  (_ref ??= gunzipB64(blob("d-ref")).then((B) => {
    const fcL = (lst) => ({ type: "FeatureCollection", features: lst.map((parts) => ({ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: decodeLines(parts, B.q) } })) });
    const fcP = (lst) => ({ type: "FeatureCollection", features: lst.map((parts) => ({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: decodeLines(parts, B.q).map((r) => [r]) } })) });
    return {
      lagos: fcP(B.l),
      rios: fcL(B.v),
      localidades: B.p.map(([la, lo, n, nombre, ent]) => [la / B.q, lo / B.q, n, nombre, ent]),
    };
  }));
export const entidadesGeo = () =>
  (_entGeo ??= gunzipB64(blob("d-ent")).then((E) => ({
    type: "FeatureCollection",
    features: E.g.map((r, i) => ({ type: "Feature", properties: { ent: E.n[i] }, geometry: { type: "MultiPolygon", coordinates: decodeRings(r, E.q) } })),
  })));
export const municipiosGeo = () =>
  (_munGeo ??= gunzipB64(blob("d-mun")).then((Mg) => ({
    type: "FeatureCollection",
    features: Mg.g.map((r, i) => ({
      type: "Feature",
      properties: { key: Mg.k[i], mun: Mg.nm[i], ent: ENT_NOMBRES[Mg.e[i] - 1], lat: Mg.c[i][0] / 1e3, lng: Mg.c[i][1] / 1e3 },
      geometry: { type: "MultiPolygon", coordinates: decodeRings(r, Mg.q) },
    })),
  })));

/* Población (Encuesta Intercensal 2025, INEGI) para tasas: mun = CVEGEO → habitantes, ent = nombre sin acentos → habitantes,
   aprox = municipios cuya estimación tiene coeficiente de variación de 15% o más; der = lo mismo con derechohabientes */
const porEntidad = (e) => new Map(Object.entries(e).map(([k, n]) => [fold(ENT_NOMBRES[+k - 1]), n]));
let _pob = null;
export const poblacion = () =>
  (_pob ??= gunzipB64(blob("d-pob")).then((P) => ({
    mun: new Map(Object.entries(P.p)),
    aprox: new Set(P.cv),
    ent: porEntidad(P.e),
    der: Object.fromEntries(Object.entries(P.der).map(([g, d]) => [g, { mun: new Map(Object.entries(d.p)), ent: porEntidad(d.e), aprox: new Set(d.cv), total: d.t }])),
    total: Object.values(P.e).reduce((s, n) => s + n, 0),
  })).catch((e) => { _pob = null; throw e; }));

/* Marco Geoestadístico Integrado, Encuesta Intercensal 2025 (INEGI): capas que se cargan solo al pedirlas */
let _mLoc = null, _mRur = null;
const _mAgeb = new Map();
const anillosDe = (g, q) => g.map((rs) => rs.map((f) => { const out = []; let x = f[0], y = f[1]; out.push([x / q, y / q]); for (let i = 2; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; out.push([x / q, y / q]); } return out; }));
export const marcoLocalidades = () =>
  (_mLoc ??= gunzipB64(blob("m-loc")).then((L) => {
    const r = anillosDe(L.g, L.q);
    return L.n.map((nombre, i) => ({ nombre, urbana: L.a[i] === 1, ent: L.e[i], mun: L.m[i], area: L.ar[i] / 100, lat: L.c[i][0] / L.q, lng: L.c[i][1] / L.q, anillos: r[i] }));
  }));
export const marcoRurales = () =>
  (_mRur ??= gunzipB64(blob("m-rur")).then((R) => {
    const out = [];
    let k = 0, j = 0;
    for (const [ent, n] of R.e) {
      let y = R.p[k++], x = R.p[k++];
      out.push([y / R.q, x / R.q, ent, R.m[j++]]);
      for (let i = 1; i < n; i++) { y += R.p[k++]; x += R.p[k++]; out.push([y / R.q, x / R.q, ent, R.m[j++]]); }
    }
    return out;
  }));
const _mMun = new Map();
/* Municipios con más detalle (≈35 m) para mapas estatales y municipales: clave CVEGEO → geometría */
export const marcoMunDetalle = (cveEnt) => {
  const id = String(cveEnt).padStart(2, "0");
  if (!_mMun.has(id))
    _mMun.set(id, gunzipB64(blob(`m-mun-${id}`)).then((M) => { const r = anillosDe(M.g, M.q); return new Map(M.k.map((k, i) => [k, { type: "MultiPolygon", coordinates: r[i].map((a) => [a]) }])); }).catch((e) => { _mMun.delete(id); throw e; }));
  return _mMun.get(id);
};
/* Países de América sin México (© colaboradores de OpenStreetMap): contexto para que el país no parezca una isla */
let _paises = null;
export const paisesGeo = () =>
  (_paises ??= gunzipB64(blob("d-pai")).then((P) => P.n.map((nombre, i) => {
    const anillos = decodeLines(P.g[i], P.q);
    let a = 180, b = 90, c = -180, d = -90;
    for (const r of anillos) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
    return { nombre, anillos, bb: [a, b, c, d] };
  })).catch((e) => { _paises = null; throw e; }));

/* Clave INEGI (CVEGEO) del municipio de una unidad. El catálogo solo trae el nombre y Oaxaca tiene dos «San Juan
   Mixtepec» y dos «San Pedro Mixtepec»: en esos casos decide la coordenada registrada (sin coordenada, null). */
let _claveUnidad = null;
export function claveDeUnidad(munFC) {
  if (_claveUnidad) return _claveUnidad;
  const porNombre = new Map();
  for (const f of munFC.features) { const k = fold(`${f.properties.ent}||${f.properties.mun}`); porNombre.set(k, [...(porNombre.get(k) || []), f]); }
  const cache = new Map(); // "ENTIDAD||MUNICIPIO" tal como viene en el catálogo → municipios INEGI
  const dentro = (f, x, y) => {
    let si = false;
    for (const p of f.geometry.coordinates) for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) si = !si;
    return si;
  };
  return (_claveUnidad = (u) => {
    const k = `${u.ENTIDAD}||${u.MUNICIPIO}`;
    let fs = cache.get(k);
    if (!fs) cache.set(k, (fs = porNombre.get(fold(k)) || []));
    if (fs.length < 2) return fs[0]?.properties.key ?? null;
    if (u._latReg == null) return null;
    const f = fs.find((x) => dentro(x, u._lngReg, u._latReg))
      || [...fs].sort((a, b) => Math.hypot(a.properties.lat - u._latReg, a.properties.lng - u._lngReg) - Math.hypot(b.properties.lat - u._latReg, b.properties.lng - u._lngReg))[0];
    return f.properties.key;
  });
}

/* Red Nacional de Caminos 2026 (INEGI, SICT, IMT). Clases: 0 cuota · 1 federal libre · 2 estatal, municipal u otra
   · 3 vialidad urbana principal · 4 enlace · 5 camino. La red nacional es ligera; el detalle va por entidad. */
let _rnc = null;
const _rncEnt = new Map();
const viasDe = (R, ent) => { const g = lineasDe(R.g.map((f) => [f]), R.q); return R.c.map((clase, i) => ({ clase, num: R.d[i], nombre: R.n?.[i] || "", ent: ent || R.e[i], lineas: g[i] })); };
export const rncNacional = () => (_rnc ??= gunzipB64(blob("r-nac")).then((R) => viasDe(R)).catch((e) => { _rnc = null; throw e; }));
let _casetas = null;
export const rncCasetas = () =>
  (_casetas ??= gunzipB64(blob("r-cas")).then((K) => K.p.map(([la, lo, nombre, adm, min, max]) => ({ lat: la / K.q, lng: lo / K.q, nombre, adm, min, max }))).catch((e) => { _casetas = null; throw e; }));
export const rncEntidad = (cveEnt) => {
  const id = String(cveEnt).padStart(2, "0");
  if (!_rncEnt.has(id)) _rncEnt.set(id, gunzipB64(blob(`r-ent-${id}`)).then((R) => viasDe(R, +cveEnt)).catch((e) => { _rncEnt.delete(id); throw e; }));
  return _rncEnt.get(id);
};
/* Detalle por entidad (Marco Geoestadístico completo): manzanas, calles y servicios (agua, carreteras locales, salud) */
const _mEnt = new Map();
const lineasDe = (g, q) => g.map((ls) => ls.map((f) => { const out = []; let x = f[0], y = f[1]; out.push([x / q, y / q]); for (let i = 2; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; out.push([x / q, y / q]); } return out; }));
export const marcoEntidad = (cveEnt, capa) => {
  const id = `m-ent-${String(cveEnt).padStart(2, "0")}-${capa}`;
  if (!_mEnt.has(id))
    _mEnt.set(id, gunzipB64(blob(id)).then((D) => {
      if (capa === "manzanas") { const r = lineasDe(D.g, D.q); return D.m.map((m, i) => ({ mun: m, urbana: D.u[i] === 1, anillos: r[i] })); }
      if (capa === "calles") { const r = lineasDe(D.g, D.q); return D.m.map((m, i) => ({ mun: m, tipo: D.tipos[D.t[i]], nombre: D.n[i], lineas: r[i] })); }
      const li = lineasDe(D.lineas.g, D.lineas.q), ag = lineasDe(D.agua.g, D.agua.q);
      return {
        lineas: D.lineas.m.map((m, i) => ({ mun: m, clase: D.lineas.clases[D.lineas.c[i]], lineas: li[i] })),
        agua: D.agua.m.map((m, i) => ({ mun: m, anillos: ag[i] })),
        salud: D.salud.m.map((m, i) => ({ mun: m, lat: D.salud.p[i][0] / D.salud.q, lng: D.salud.p[i][1] / D.salud.q, nombre: D.salud.n[i], tipo: D.salud.t[i] })),
      };
    }).catch((e) => { _mEnt.delete(id); throw e; }));
  return _mEnt.get(id);
};
export const marcoAgeb = (cveEnt) => {
  const id = String(cveEnt).padStart(2, "0");
  if (!_mAgeb.has(id))
    _mAgeb.set(id, gunzipB64(blob(`m-ageb-${id}`)).then((A) => { const r = anillosDe(A.g, A.q); return A.u.map((u, i) => ({ urbana: u === 1, mun: A.m[i], anillos: r[i] })); }).catch((e) => { _mAgeb.delete(id); throw e; }));
  return _mAgeb.get(id);
};

/* Detalles (dirección, teléfono, tipología, horarios, servicios): se descomprimen la primera vez que se abre una ficha */
export let _detallesPromesa = null;
export const fijarDetalles = (p) => { _detallesPromesa = p; };
export const cargarDetalles = () => (_detallesPromesa ??= gunzipB64(blob("d-detalles")));
export const noEsp = (v) => (v && !/^NO ESPECIFICADO$/i.test(v) ? v : "");
export function detalleDe(pk, i) {
  const c = pk.C;
  const g = (col) => c[col][i];
  return {
    localidad: pk.loc[g(0)],
    jurisdiccion: pk.jur[g(1)],
    tipologia: pk.tip[g(2)],
    subtipologia: pk.sub[g(3)],
    tipoVialidad: noEsp(pk.vt[g(4)]),
    vialidad: g(5),
    numExt: g(6),
    numInt: g(7),
    tipoAsentamiento: noEsp(pk.at[g(8)]),
    asentamiento: g(9),
    cp: g(10),
    telefono: g(11),
    extension: g(12),
    inicioOperacion: g(13),
    estrato: pk.est[g(14)],
    institucionAdm: noEsp(pk.adm[g(15)]),
    horario: parseHorario(pk.hor[g(16)]),
    servicios: g(17).map((k) => { const [area, servicio, horario] = pk.srv[k].split("|"); return { area, servicio, horario }; }),
  };
}
export const META_PUBLICADO = { archivo: "ESTABLECIMIENTO_SALUD_202609.xlsx", corte: "2026-09", fuente: "publicado" };
export const XLSX_CDN = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
export async function crearWorkerCatalogo() {
  // Lector de Excel (SheetJS): incluido comprimido en la versión HTML (funciona sin internet); si no, desde cdnjs
  const gz = window.__cluesDatos ? await window.__cluesDatos("w-xlsx-gz").catch(() => null) : document.getElementById("w-xlsx-gz")?.textContent.trim();
  let pre = `importScripts(${JSON.stringify(XLSX_CDN)});`;
  if (gz && (gz.byteLength || gz.length) > 1000) {
    const bin = typeof gz === "string" ? aBytes(gz) : gz;
    pre = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  return new Worker(URL.createObjectURL(new Blob([pre, "\n;\n", WORKER_SRC], { type: "text/javascript" })));
}
export async function geometriaParaValidar() {
  const [ent, mun] = await Promise.all([entidadesGeo(), municipiosGeo()]);
  const conv = (f) => {
    const r = f.geometry.coordinates.map((p) => p[0]);
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const ring of r) for (const [x, y] of ring) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
    return { b: [a, b, c, d], r };
  };
  return { ent: ent.features.map(conv), mun: mun.features.map((f) => ({ ...conv(f), k: f.properties.key })) };
}
/* Marco Geoestadístico INEGI 2025 (00ent / 00mun), reproyectado a WGS84 y simplificado (~200 m) */
export const ENT_CENTROS = [[22.006, -102.362], [30.586, -115.111], [25.936, -112.06], [18.84, -90.36], [27.295, -102.044], [19.141, -103.913], [16.485, -92.473], [28.809, -106.469], [19.278, -99.14], [24.924, -104.913], [20.905, -101.013], [17.668, -99.922], [20.48, -98.887], [20.581, -103.613], [19.356, -99.645], [19.207, -101.878], [18.743, -99.075], [21.804, -104.841], [25.573, -99.969], [16.961, -96.43], [19.006, -97.9], [20.855, -99.846], [19.591, -88.127], [22.585, -100.417], [25.001, -107.509], [29.696, -110.8], [17.938, -92.594], [24.291, -98.641], [19.429, -98.169], [19.393, -96.419], [20.747, -88.921], [23.289, -102.661]];
export const ENT_NOMBRES = ["AGUASCALIENTES", "BAJA CALIFORNIA", "BAJA CALIFORNIA SUR", "CAMPECHE", "COAHUILA DE ZARAGOZA", "COLIMA", "CHIAPAS", "CHIHUAHUA", "CIUDAD DE MEXICO", "DURANGO", "GUANAJUATO", "GUERRERO", "HIDALGO", "JALISCO", "MEXICO", "MICHOACAN DE OCAMPO", "MORELOS", "NAYARIT", "NUEVO LEON", "OAXACA", "PUEBLA", "QUERETARO", "QUINTANA ROO", "SAN LUIS POTOSI", "SINALOA", "SONORA", "TABASCO", "TAMAULIPAS", "TLAXCALA", "VERACRUZ DE IGNACIO DE LA LLAVE", "YUCATAN", "ZACATECAS"];
