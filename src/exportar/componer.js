/* Composición del mapa para presentaciones: el mismo dibujo sirve para la vista previa (canvas),
   el PNG de alta resolución y el SVG (vía SvgCtx). Proyección: equirectangular con corrección
   cos(latitud central) — coordenadas WGS 84 (EPSG:4326). */
import { C, INST_COLOR, NIVEL_COLOR, instInfo, trazarForma } from "../instituciones";
import { claveDeUnidad } from "../datos";
import { filaDe, recursoDe } from "../recursos";
import { claveLugar, fold, nomEnt, titleCase, fmtN } from "../util";
import { claseDe, clasificar } from "./clasificar";
import { colorearZonas, esOscuro, paletaCat, paletaSec, rampa } from "./paletas";

/* Fuentes disponibles (Google Fonts, licencia libre; las de sistema no se descargan) */
export const FUENTES = [
  { id: "montserrat", nombre: "Montserrat", css: "Montserrat", google: "Montserrat:wght@400;500;600;700;800" },
  { id: "noto", nombre: "Noto Sans", css: "Noto Sans", google: "Noto+Sans:wght@400;500;600;700;800" },
  { id: "open", nombre: "Open Sans", css: "Open Sans", google: "Open+Sans:wght@400;500;600;700;800" },
  { id: "roboto", nombre: "Roboto", css: "Roboto", google: "Roboto:wght@400;500;700;900" },
  { id: "lato", nombre: "Lato", css: "Lato", google: "Lato:wght@400;700;900" },
  { id: "source", nombre: "Source Sans 3", css: "Source Sans 3", google: "Source+Sans+3:wght@400;500;600;700;800" },
  { id: "inter", nombre: "Inter", css: "Inter", google: "Inter:wght@400;500;600;700;800" },
  { id: "poppins", nombre: "Poppins", css: "Poppins", google: "Poppins:wght@400;500;600;700;800" },
  { id: "nunito", nombre: "Nunito Sans", css: "Nunito Sans", google: "Nunito+Sans:wght@400;600;700;800" },
  { id: "plex", nombre: "IBM Plex Sans", css: "IBM Plex Sans", google: "IBM+Plex+Sans:wght@400;500;600;700" },
  { id: "barlow", nombre: "Barlow", css: "Barlow", google: "Barlow:wght@400;500;600;700;800" },
  { id: "oswald", nombre: "Oswald (condensada)", css: "Oswald", google: "Oswald:wght@400;500;600;700" },
  { id: "merriweather", nombre: "Merriweather (serif)", css: "Merriweather", google: "Merriweather:wght@400;700;900" },
  { id: "lora", nombre: "Lora (serif)", css: "Lora", google: "Lora:wght@400;500;600;700" },
  { id: "playfair", nombre: "Playfair Display (serif)", css: "Playfair Display", google: "Playfair+Display:wght@400;600;700;800" },
  { id: "robotoslab", nombre: "Roboto Slab", css: "Roboto Slab", google: "Roboto+Slab:wght@400;500;700;800" },
  { id: "arial", nombre: "Arial / Helvetica (sistema)", css: "Arial", google: null },
  { id: "georgia", nombre: "Georgia (sistema)", css: "Georgia", google: null },
  { id: "verdana", nombre: "Verdana (sistema)", css: "Verdana", google: null },
];
export const fuentePorId = (id) => FUENTES.find((f) => f.id === id) || FUENTES[0];
const pila = (f) => `"${f.css}", ${/serif\)|Georgia|Slab/.test(f.nombre) ? "Georgia, serif" : "system-ui, sans-serif"}`;
// Se fijan al inicio de cada composición (la composición es síncrona)
let FAM_T = pila(FUENTES[0]), FAM_X = pila(FUENTES[0]), ESC_T = 1, COLOR_T = "#111827";
const fuente = (px, peso = 400) => `${peso} ${Math.round(px * ESC_T * 10) / 10}px ${FAM_X}`;
const fuenteT = (px, peso = 800) => `${peso} ${Math.round(px * ESC_T * 10) / 10}px ${FAM_T}`;
export const MEXICO_BBOX = [-118.6, 14.3, -86.5, 32.9];
const GRIS_FUERA = "#d3d5d7";
const CREMA = "#f7f4ef";
const PAIS = "#e9e4da", PAIS_BORDE = "#cbc3b4"; // países vecinos: más cálido que «sin unidades» y que las entidades fuera del área

export const FORMATOS = [
  { id: "16x9", nombre: "Diapositiva 16:9", w: 1920, h: 1080 },
  { id: "4x3", nombre: "Diapositiva 4:3", w: 1600, h: 1200 },
  { id: "1x1", nombre: "Cuadrado 1:1", w: 1500, h: 1500 },
  { id: "4x5", nombre: "Vertical 4:5", w: 1200, h: 1500 },
  { id: "9x16", nombre: "Vertical 9:16", w: 1080, h: 1920 },
  { id: "carta-h", nombre: "Carta horizontal", w: 2200, h: 1700 },
  { id: "carta-v", nombre: "Carta vertical", w: 1700, h: 2200 },
];

/* ---------------- Preparación (pesada; se memoriza fuera del dibujo) ---------------- */
const bboxDe = (features) => {
  let a = 180, b = 90, c = -180, d = -90;
  for (const f of features) for (const p of f.geometry.coordinates) for (const r of p) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return a <= c ? [a, b, c, d] : MEXICO_BBOX;
};
const areaKm2 = (f) => {
  let t = 0;
  for (const p of f.geometry.coordinates)
    for (const r of p) {
      let s = 0, lat = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) { s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); lat += r[i][1]; }
      t += Math.abs(s / 2) * 111.32 * 111.32 * Math.cos(((lat / r.length) * Math.PI) / 180);
    }
  return t;
};
export const claveMun = (ent, mun) => claveLugar(`${ent}||${mun}`);

export function preparar(g, o) {
  const { entFC, munFC, unidades, selEnt, selMun, jurPorMun, seleccion } = g;
  const setEnt = new Set(selEnt.map((e) => fold(e)));
  const setMun = new Set(selMun.map(claveLugar));
  let munsEstudio = munFC.features.filter((f) =>
    setMun.size ? setMun.has(claveMun(f.properties.ent, f.properties.mun)) : setEnt.size ? setEnt.has(fold(f.properties.ent)) : true
  );
  // Límites con más detalle (Marco Geoestadístico ≈35 m) cuando ya se cargaron para estas entidades
  if (g.munDet?.size) munsEstudio = munsEstudio.map((f) => (g.munDet.has(f.properties.key) ? { ...f, geometry: g.munDet.get(f.properties.key) } : f));
  const entsConMun = new Set(munsEstudio.map((f) => fold(f.properties.ent)));
  const entEstudio = entFC.features.filter((f) => (setEnt.size || setMun.size ? entsConMun.has(fold(f.properties.ent)) : true));
  const nacional = !setEnt.size && !setMun.size;

  // puntos dibujables
  const conCoord = unidades.filter((u) => u.LATITUD != null);
  const claveSel = new Set(seleccion.map((u) => u.CLUES));
  // tamaño según un recurso: solo las unidades que lo tienen, las mayores primero para que no tapen a las demás
  const rec = g.recPuntos, valorPunto = rec ? new Map() : null;
  let puntos = o.soloSeleccion ? conCoord.filter((u) => claveSel.has(u.CLUES)) : conCoord;
  if (rec) {
    for (const u of puntos) { const v = recursoDe(u, rec.id); if (v > 0) valorPunto.set(u, v); }
    puntos = puntos.filter((u) => valorPunto.has(u)).sort((a, b) => valorPunto.get(b) - valorPunto.get(a));
  }
  const maxPunto = rec && puntos.length ? valorPunto.get(puntos[0]) : 0;

  // encuadre
  let bbox;
  if (o.encuadre === "puntos" && puntos.length) {
    let a = 180, b = 90, c = -180, d = -90;
    for (const u of puntos) { if (u.LONGITUD < a) a = u.LONGITUD; if (u.LATITUD < b) b = u.LATITUD; if (u.LONGITUD > c) c = u.LONGITUD; if (u.LATITUD > d) d = u.LATITUD; }
    const m = Math.max(0.05, (c - a) * 0.04, (d - b) * 0.04);
    bbox = [a - m, b - m, c + m, d + m];
  } else bbox = nacional ? MEXICO_BBOX : bboxDe(munsEstudio);

  // conteo por municipio (con todas las unidades filtradas, tengan o no coordenadas)
  const conteo = new Map(), claveU = claveDeUnidad(munFC), concentra = o.municipios === "concentracion";
  const med = concentra && g.med, valorU = concentra ? g.tasa?.valor || med.valor : () => 1;
  const sinDato = med?.rec ? new Set() : null; // municipios donde ninguna unidad reporta el recurso
  for (const u of unidades) {
    const v = valorU(u), k = claveU(u);
    if (v === null) { if (!conteo.has(k)) sinDato.add(k); continue; }
    sinDato?.delete(k);
    conteo.set(k, (conteo.get(k) || 0) + v);
  }

  const relleno = new Map(); // CVEGEO → color
  const leyendaMun = [];
  let tituloMun = "";
  if (o.municipios === "concentracion") {
    const valor = new Map();
    const tasa = g.tasa; // ver src/tasas.js; NaN = municipio sin dato de población
    const continua = tasa || o.medida === "densidad";
    for (const f of munsEstudio) {
      const k = f.properties.key;
      const n = conteo.get(k) || 0;
      const hab = tasa ? tasa.mun.get(k) : 0;
      valor.set(k, sinDato && (sinDato.has(k) || !conteo.size) ? null : tasa ? (!n ? 0 : hab ? (n / hab) * tasa.por : NaN) : o.medida === "densidad" ? (n ? (n / Math.max(areaKm2(f), 1)) * 1000 : 0) : n);
    }
    const positivos = [...valor.values()].filter((v) => v > 0);
    const cortes = clasificar(positivos, o.clases, o.metodo);
    const nCl = Math.max(1, cortes.length - 1), salta = o.invertir ? 0 : 1; // se omite el tono más claro, que se confunde con «sin unidades»
    const colores = rampa(paletaSec(o.paleta, o.paletaPersonal, o.invertir).c, nCl + salta).slice(salta);
    const exactos = o.metodo !== "iguales" && new Set(positivos).size <= o.clases;
    for (const [k, v] of valor) relleno.set(k, v === null || Number.isNaN(v) ? "#c9c9c9" : v > 0 && cortes.length ? colores[claseDe(v, cortes)] : "#f2f2f2");
    const dec = continua ? (cortes[1] < 1 ? 2 : cortes[1] < 10 ? 1 : 0) : 0;
    const fmt = (x) => x.toLocaleString("es-MX", { maximumFractionDigits: dec, minimumFractionDigits: dec });
    for (let i = 0; i < cortes.length - 1; i++) {
      const lo = i === 0 ? cortes[0] : continua ? cortes[i] : Math.floor(cortes[i]) + 1;
      const hi = cortes[i + 1];
      leyendaMun.push({ color: colores[i], texto: exactos || lo >= hi ? fmt(hi) : `${fmt(lo)} – ${fmt(hi)}` });
    }
    if ([...valor.values()].some((v) => v === 0)) leyendaMun.push({ color: "#f2f2f2", texto: med.rec ? `Sin ${med.id === "enf" ? "personal de enfermería" : med.varios}` : med.id === "hospitales" ? "Sin hospitales" : tasa?.der?.id === "imss" ? "Sin unidades para derechohabientes" : "Sin unidades", borde: true });
    if ([...valor.values()].includes(null)) leyendaMun.push({ color: "#c9c9c9", texto: "Ninguna unidad lo reporta" });
    if ([...valor.values()].some(Number.isNaN)) leyendaMun.push({ color: "#c9c9c9", texto: tasa?.der ? "Sin dato de derechohabientes" : "Sin dato de población" });
    tituloMun = tasa ? `${tasa.que} ${tasa.unidad}` : `${med.nombre} por ${o.medida === "densidad" ? "1,000 km²" : "municipio"}`;
  }
  // Límites entre jurisdicciones: segmentos que separan municipios de jurisdicciones distintas
  // (los límites INEGI comparten vértices exactos, así que los segmentos internos se repiten)
  let segJur = null;
  const vecinas = new Map(); // clave de jurisdicción → claves de las que colindan con ella
  if ((o.contornoJur?.ver || o.municipios === "jurisdiccion") && jurPorMun) {
    const vistos = new Map(); // clave del segmento → jurisdicción
    const borde = new Map();
    for (const f of munsEstudio) {
      const j = jurPorMun.get(f.properties.key)?.clave || "?";
      for (const p of f.geometry.coordinates)
        for (const r of p)
          for (let i = 0; i < r.length; i++) {
            const a = r[i], b = r[(i + 1) % r.length];
            if (a[0] === b[0] && a[1] === b[1]) continue;
            const ka = `${a[0]},${a[1]}`, kb = `${b[0]},${b[1]}`;
            const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`, otra = vistos.get(k);
            if (otra === undefined) { vistos.set(k, j); borde.set(k, [a, b]); }
            else if (otra === j) borde.delete(k); // interno a la misma jurisdicción
            else for (const [x, y] of [[j, otra], [otra, j]]) { if (!vecinas.has(x)) vecinas.set(x, new Set()); vecinas.get(x).add(y); }
          }
    }
    segJur = [...borde.values()];
  }

  const jurs = [];
  if (o.municipios === "jurisdiccion") {
    const orden = new Map();
    for (const f of munsEstudio) {
      const j = jurPorMun?.get(f.properties.key);
      if (j && !orden.has(j.clave)) orden.set(j.clave, { ...j, lat: 0, lng: 0, n: 0, muns: [] });
      if (j) { const r = orden.get(j.clave); r.lat += f.properties.lat; r.lng += f.properties.lng; r.n++; r.muns.push(f); }
    }
    const lista = [...orden.values()].sort((a, b) => a.ent.localeCompare(b.ent, "es") || a.nombre.localeCompare(b.nombre, "es"));
    const indice = new Map(lista.map((j, i) => [j.clave, i]));
    const colores = colorearZonas(paletaCat(o.paletaCat).c, lista.map((j) => new Set([...(vecinas.get(j.clave) || [])].map((k) => indice.get(k)).filter((i) => i !== undefined))));
    // con muchas zonas el color no basta: cada una lleva un número que se repite en la leyenda
    const numerar = o.numJur !== false && !nacional && lista.length > 1 && lista.length < 100;
    lista.forEach((j, i) => { j.color = colores[i]; j.lat /= j.n; j.lng /= j.n; if (numerar) { j.num = i + 1; j.lugares = puntosInteriores(j.muns); } delete j.muns; jurs.push(j); });
    const color = new Map(lista.map((j) => [j.clave, j.color]));
    for (const f of munsEstudio) {
      const k = f.properties.key;
      const j = jurPorMun?.get(k);
      relleno.set(k, j ? color.get(j.clave) : "#e5e5e5");
    }
    const variasEnt = new Set(lista.map((j) => j.ent)).size > 1;
    for (const j of lista) leyendaMun.push({ color: j.color, num: j.num, texto: titleCase(j.nombre) + (variasEnt ? ` (${titleCase(j.entCorta)})` : "") });
    tituloMun = "Jurisdicción sanitaria";
  }

  // Borde exterior del área (para el contorno fusionado): segmentos que no comparten dos polígonos
  // y separación entre entidades elegidas que colindan: segmentos compartidos por municipios de entidades distintas
  let bordeArea = null, bordeEnt = null;
  const modoContorno = o.contorno?.modo ?? "fusionado";
  if (!nacional && (modoContorno === "fusionado" || entEstudio.length > 1)) {
    const cuenta = new Map();
    const base = munsEstudio; // comparten vértices exactos (también los detallados), así que las divisiones internas se cancelan
    for (const f of base)
      for (const p of f.geometry.coordinates)
        for (const r of p)
          for (let i = 0; i < r.length; i++) {
            const a = r[i], b = r[(i + 1) % r.length];
            if (a[0] === b[0] && a[1] === b[1]) continue;
            const ka = `${a[0]},${a[1]}`, kb = `${b[0]},${b[1]}`;
            const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
            const c = cuenta.get(k);
            if (!c) cuenta.set(k, [1, a, b, f.properties.ent]); else { c[0]++; if (c[3] !== f.properties.ent) c[4] = true; }
          }
    const lados = [...cuenta.values()];
    if (modoContorno === "fusionado") bordeArea = lados.filter((c) => c[0] === 1).map((c) => [c[1], c[2]]);
    bordeEnt = lados.filter((c) => c[4]).map((c) => [c[1], c[2]]);
  }

  // Servicios de salud del Marco Geoestadístico: ¿hay una unidad CLUES a ≤ radio metros?
  let saludComp = null;
  if (o.det?.salud && o.det.salud !== "no" && g.marco?.det) {
    const enEst = new Set(munsEstudio.map((f) => f.properties.key));
    const celda = 0.01, rejilla = new Map();
    for (const u of g.unidades) {
      if (u.LATITUD == null) continue;
      const k = `${Math.floor(u.LATITUD / celda)},${Math.floor(u.LONGITUD / celda)}`;
      if (!rejilla.has(k)) rejilla.set(k, []);
      rejilla.get(k).push(u);
    }
    const radio = (o.det.radio || 300) / 1000;
    saludComp = [];
    for (const [ent, d] of g.marco.det)
      for (const sv of d.servicios?.salud || []) {
        if (!enEst.has(`${String(ent).padStart(2, "0")}${String(sv.mun).padStart(3, "0")}`)) continue;
        let mejor = Infinity, cercana = null;
        const ci = Math.floor(sv.lat / celda), cj = Math.floor(sv.lng / celda);
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++)
            for (const u of rejilla.get(`${ci + a},${cj + b}`) || []) {
              const dy = (u.LATITUD - sv.lat) * 111.32, dx = (u.LONGITUD - sv.lng) * 111.32 * Math.cos((sv.lat * Math.PI) / 180);
              const dk = Math.hypot(dx, dy);
              if (dk < mejor) { mejor = dk; cercana = u; }
            }
        saludComp.push({ ...sv, ent, con: mejor <= radio, km: mejor, cercana });
      }
  }

  return { munsEstudio, entEstudio, nacional, puntos, valorPunto, maxPunto, bbox, relleno, leyendaMun, tituloMun, jurs, conteo, setEnt, setMun, segJur, saludComp, bordeArea, bordeEnt };
}

/* ---------------- Utilidades de dibujo ---------------- */
function envolver(ctx, texto, ancho) {
  const out = [];
  for (const parrafo of String(texto).split("\n")) {
    let linea = "";
    for (const p of parrafo.split(/\s+/)) {
      const prueba = linea ? `${linea} ${p}` : p;
      if (ctx.measureText(prueba).width > ancho && linea) { out.push(linea); linea = p; } else linea = prueba;
    }
    out.push(linea);
  }
  return out;
}
/* Igual, pero sin dejar una palabra sola en el último renglón: reparte el texto en los mismos renglones, lo más parejo posible */
function envolverParejo(ctx, texto, ancho) {
  const base = envolver(ctx, texto, ancho);
  if (base.length < 2 || String(texto).includes("\n")) return base;
  let a = ancho * 0.4, b = ancho;
  for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (envolver(ctx, texto, m).length > base.length) a = m; else b = m; }
  return envolver(ctx, texto, b);
}
function textoHalo(ctx, t, x, y, px, color = "#1f2937", halo = "rgba(255,255,255,0.9)") {
  ctx.lineWidth = Math.max(2, px * 0.28);
  ctx.strokeStyle = halo;
  ctx.lineJoin = "round";
  ctx.strokeText(t, x, y);
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
}
function trazarFeatures(ctx, features, pr) {
  ctx.beginPath();
  for (const f of features)
    for (const p of f.geometry.coordinates)
      for (const r of p) {
        for (let i = 0; i < r.length; i++) { const [x, y] = pr(r[i][0], r[i][1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.closePath();
      }
}
/* Encuadre manual: desplazamiento (grados) y acercamiento sobre el encuadre automático */
export function aplicarVista(bbox, v) {
  if (!v || (!v.dLon && !v.dLat && (v.z || 1) === 1)) return bbox;
  const [a, b, c, d] = bbox, z = v.z || 1;
  const cx = (a + c) / 2 + (v.dLon || 0), cy = (b + d) / 2 + (v.dLat || 0);
  const hw = (c - a) / 2 / z, hh = (d - b) / 2 / z;
  return [cx - hw, cy - hh, cx + hw, cy + hh];
}
function proyector(bbox, rect, ajustar = true) {
  const [a, b, c, d] = bbox;
  const k = Math.cos((((b + d) / 2) * Math.PI) / 180);
  const bw = (c - a) * k, bh = d - b;
  const s = ajustar ? Math.min(rect.w / bw, rect.h / bh) : rect.w / bw;
  const ox = rect.x + (rect.w - bw * s) / 2, oy = rect.y + (rect.h - bh * s) / 2;
  const pr = (lon, lat) => [ox + (lon - a) * k * s, oy + (d - lat) * s];
  pr.s = s; pr.k = k;
  pr.inv = (x, y) => [a + (x - ox) / (k * s), d - (y - oy) / s];
  return pr;
}
const nivelIdx = (u) => u._nv ?? ["PRIMER NIVEL", "SEGUNDO NIVEL", "TERCER NIVEL"].indexOf(u["NIVEL ATENCION"]);
const colorPunto = (u, o) =>
  o.puntos.color === "nivel" ? NIVEL_COLOR[u["NIVEL ATENCION"]] || "#6b7280" : o.puntos.color === "institucion" ? INST_COLOR[instInfo(u["NOMBRE DE LA INSTITUCION"]).sigla] || "#6B7280" : o.puntos.colorUnico;

/* Puntos dentro de una zona, del más al menos holgado: [lng, lat, holgura en grados] */
function puntosInteriores(features) {
  const anillos = [];
  let a = 180, b = 90, c = -180, d = -90;
  for (const f of features) for (const p of f.geometry.coordinates) {
    const paso = Math.max(1, Math.floor(p[0].length / 90)), r = p[0].filter((_, i) => i % paso === 0), k = [180, 90, -180, -90];
    for (const [x, y] of r) { k[0] = Math.min(k[0], x); k[1] = Math.min(k[1], y); k[2] = Math.max(k[2], x); k[3] = Math.max(k[3], y); }
    anillos.push([k, r]);
    a = Math.min(a, k[0]); b = Math.min(b, k[1]); c = Math.max(c, k[2]); d = Math.max(d, k[3]);
  }
  const N = 26, dentro = [], fuera = [], cos = Math.cos((((b + d) / 2) * Math.PI) / 180);
  for (let i = -1; i <= N; i++) for (let j = -1; j <= N; j++) {
    const x = a + ((i + 0.5) / N) * (c - a), y = b + ((j + 0.5) / N) * (d - b);
    const si = anillos.some(([k, r]) => {
      if (x < k[0] || x > k[2] || y < k[1] || y > k[3]) return false;
      let s = false;
      for (let m = 0, n = r.length - 1; m < r.length; n = m++) if (r[m][1] > y !== r[n][1] > y && x < ((r[n][0] - r[m][0]) * (y - r[m][1])) / (r[n][1] - r[m][1]) + r[m][0]) s = !s;
      return s;
    });
    (si ? dentro : fuera).push([x, y]);
  }
  for (const p of dentro) p.push(Math.sqrt(fuera.reduce((m, q) => Math.min(m, ((q[0] - p[0]) * cos) ** 2 + (q[1] - p[1]) ** 2), Infinity)));
  return dentro.sort((p, q) => q[2] - p[2]);
}

/* ---------------- Composición ---------------- */
/* Regla única de separación de la lámina, en unidades de diseño (u = 1 % del lado menor).
   Todo espacio entre dos objetos sale de aquí: no se escriben distancias sueltas al dibujar.
   Crecen con el tamaño del texto (sep), y orilla y bloques son mínimos aunque el margen de la imagen sea 0. */
const ESPACIO = {
  orilla: 2, // texto o logo ↔ borde de la imagen
  subtitulo: 1, // título ↔ subtítulo
  encabezado: 2.8, // título o subtítulo ↔ mapa y panel
  bloques: 2.4, // mapa ↔ panel, logo ↔ lo que tenga junto, mapa de ubicación ↔ leyenda
  tituloLeyenda: 2.6, // «Leyenda» ↔ su primer apartado
  rotulo: 0.9, // nombre del apartado ↔ sus renglones
  apartados: 2.3, // entre apartados de la leyenda
  columnas: 1.2, // entre columnas de la leyenda
  notas: 3, // leyenda ↔ notas y fuente
};
const sep = (k, u) => ESPACIO[k] * u * ESC_T;

export function componer(ctx, W, H, g, o, prep) {
  FAM_T = pila(fuentePorId(o.fuenteTitulos));
  FAM_X = pila(fuentePorId(o.fuenteTexto));
  ESC_T = o.escalaTexto || 1;
  COLOR_T = o.colorTitulo || "#111827";
  if (o.elementos.leyenda && !seccionesLeyenda(g, o, prep).length) o = { ...o, elementos: { ...o.elementos, leyenda: false } }; // sin nada que explicar, no queda un título suelto
  const u = Math.min(W, H) / 100; // unidad de diseño
  const m = (o.margenLienzo ?? 2.4) * u; // margen del lienzo
  const mt = Math.max(m, ESPACIO.orilla * u); // los textos y el logo nunca tocan la orilla
  const entre = Math.max(m, ESPACIO.bloques * u);
  const horizontal = W / H >= 1.15;
  ctx.save();
  ctx.fillStyle = o.colorFondo || "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Logo propio (esquina del lienzo)
  let logo = null;
  if (g.logo && o.logo?.pos) {
    const lh = (o.logo.tam || 8) * u, lw = (lh * g.logo.w) / g.logo.h;
    const der = o.logo.pos.endsWith("der"), arriba = o.logo.pos.startsWith("sup");
    logo = { x: der ? W - mt - lw : mt, y: arriba ? mt : H - mt - lh, w: lw, h: lh, der, arriba };
  }
  const xl = mt + (logo && logo.arriba && !logo.der ? logo.w + entre : 0);
  const xr = W - mt - (logo && logo.arriba && logo.der ? logo.w + entre : 0);

  // Título
  let top = o.titulo || o.subtitulo ? mt : m;
  if (o.titulo) {
    let pxT = 4.4 * u;
    ctx.font = fuenteT(pxT, o.pesoTitulo || 800);
    const cabe = (xr - xl) / ctx.measureText(o.titulo).width;
    if (cabe < 1 && !o.titulo.includes("\n")) { pxT *= Math.max(cabe * 0.995, 0.8); ctx.font = fuenteT(pxT, o.pesoTitulo || 800); }
    const renglon = pxT * 1.18 * ESC_T;
    ctx.textBaseline = "top";
    ctx.textAlign = o.alinearTitulo === "centro" ? "center" : "left";
    ctx.fillStyle = COLOR_T;
    const lt = envolverParejo(ctx, o.titulo, xr - xl);
    const xt = o.alinearTitulo === "centro" ? (xl + xr) / 2 : xl;
    lt.forEach((l, i) => ctx.fillText(l, xt, top + i * renglon));
    top += lt.length * renglon + (o.subtitulo ? sep("subtitulo", u) : 0);
  }
  if (o.subtitulo) {
    ctx.font = fuente(2.4 * u, 500);
    ctx.fillStyle = "#4b5563";
    ctx.textBaseline = "top";
    ctx.textAlign = o.alinearTitulo === "centro" ? "center" : "left";
    const ls = envolverParejo(ctx, o.subtitulo, xr - xl);
    ls.forEach((l, i) => ctx.fillText(l, o.alinearTitulo === "centro" ? (xl + xr) / 2 : xl, top + i * 3 * u * ESC_T));
    top += ls.length * 3 * u * ESC_T;
    ctx.textAlign = "left";
  }
  if (o.titulo || o.subtitulo) top += ESPACIO.encabezado * u * Math.max(1, ESC_T);
  if (logo && logo.arriba) top = Math.max(top, logo.y + logo.h + entre);
  const bottom = logo && !logo.arriba ? logo.y - entre : H - m;

  const leyendaEnMapa = o.elementos.leyenda && o.posLeyenda && o.posLeyenda !== "panel";
  const hayPanel = (o.elementos.leyenda && !leyendaEnMapa) || (o.elementos.inset && !prep.nacional) || o.elementos.notas;
  let mapa, panel;
  if (!hayPanel) mapa = { x: m, y: top, w: W - 2 * m, h: bottom - top };
  else if (horizontal) {
    const pw = Math.max(W * 0.28, 36 * u);
    const yp = Math.max(top, mt);
    mapa = { x: m, y: top, w: W - pw - mt - entre - m, h: bottom - top };
    panel = { x: W - pw - mt, y: yp, w: pw, h: Math.min(bottom, H - mt) - yp, tipo: "lateral" };
  } else {
    // el panel de abajo crece hasta que su contenido cabe con letra legible, sin pasar de la mitad del espacio
    let ph = leyendaEnMapa ? 12 * u : Math.max(H * (W / H > 0.9 ? 0.27 : 0.3), 30 * u);
    const tope = (bottom - top) * 0.48;
    while (ph < tope && ajustePanel(ctx, { x: mt, y: 0, w: W - 2 * mt, h: ph, tipo: "inferior" }, u, g, o, prep, !leyendaEnMapa) > 1) ph += 2 * u;
    const yp = Math.min(bottom, H - mt) - ph;
    mapa = { x: m, y: top, w: W - 2 * m, h: yp - entre - top };
    panel = { x: mt, y: yp, w: W - 2 * mt, h: ph, tipo: "inferior" };
  }

  const pr = dibujarMapa(ctx, mapa, u, g, o, prep, leyendaEnMapa ? o.posLeyenda : null);
  if (leyendaEnMapa) dibujarLeyendaEnMapa(ctx, mapa, u, g, o, prep);
  const completo = !panel || dibujarPanel(ctx, panel, u, g, o, prep, !leyendaEnMapa);
  if (logo) {
    if (ctx.drawImage) ctx.drawImage(g.logo.img, logo.x, logo.y, logo.w, logo.h);
    else if (ctx.imagen) ctx.imagen(g.logo.src, logo.x, logo.y, logo.w, logo.h);
  }
  ctx.restore();
  return { mapa, pr, completo };
}

function dibujarMapa(ctx, R, u, g, o, prep, esquinaLeyenda) {
  const bbox = aplicarVista(prep.bbox, o.vista);
  const mg = Math.min(0.4, Math.max(0, (o.margen ?? 2) / 100)); // margen alrededor del área dentro del marco
  const encuadre = (x0, y0, x1, y1) => proyector(bbox, { x: x0 + (x1 - x0) * mg, y: y0 + (y1 - y0) * mg, w: (x1 - x0) * (1 - 2 * mg), h: (y1 - y0) * (1 - 2 * mg) });
  let pr = encuadre(R.x, R.y, R.x + R.w, R.y + R.h);
  // Área de estudio (vértices espaciados y unidades): sirve para saber qué taparía un recuadro
  const muestra = [];
  for (const f of prep.nacional ? g.entFC.features : prep.munsEstudio)
    for (const pol of f.geometry.coordinates) { const a = pol[0], n = Math.max(1, Math.floor(a.length / 60)); for (let i = 0; i < a.length; i += n) muestra.push(a[i]); }
  if (o.puntos.ver) for (const p of prep.puntos) muestra.push([p.LONGITUD, p.LATITUD]);
  const tapa = (c, pry) => { let n = 0; for (const [lng, lat] of muestra) { const [x, y] = pry(lng, lat); if (x > c[0] && x < c[2] && y > c[1] && y < c[3]) n++; } return n; };
  if (esquinaLeyenda) {
    // si la leyenda taparía el área, el mapa se recorre al espacio libre a un lado, o arriba o abajo de ella
    const c = cajaLeyenda(ctx, R, u, g, o, prep), caja = [c.x, c.y, c.x + c.w, c.y + c.h];
    if (tapa(caja, pr)) {
      const izq = esquinaLeyenda.endsWith("izq"), sup = esquinaLeyenda.startsWith("sup");
      const lado = encuadre(izq ? caja[2] : R.x, R.y, izq ? R.x + R.w : caja[0], R.y + R.h);
      const alto = encuadre(R.x, sup ? caja[3] : R.y, R.x + R.w, sup ? R.y + R.h : caja[1]);
      pr = lado.s >= alto.s ? lado : alto;
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(R.x, R.y, R.w, R.h);
  ctx.clip();
  ctx.fillStyle = o.colorMar;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.lineJoin = "round";

  // 0) Países vecinos: México se dibuja encima, así que en la frontera manda el trazo de INEGI
  const conPaises = o.elementos.paises !== false && g.paises?.length > 0;
  if (conPaises) dibujarPaises(ctx, R, u, g, pr);

  // 1) México fuera del área de estudio (gris)
  trazarFeatures(ctx, g.entFC.features, pr);
  ctx.fillStyle = prep.nacional ? CREMA : GRIS_FUERA;
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 0.18 * u;
  ctx.stroke();

  // 2) Municipios del área de estudio
  const lw = Math.max(0.35, (prep.nacional ? 0.05 : 0.1) * u);
  if (o.municipios === "ninguno") {
    trazarFeatures(ctx, prep.munsEstudio, pr);
    ctx.fillStyle = CREMA;
    ctx.fill();
    if (o.bordesMun) { ctx.strokeStyle = "#d8cdbf"; ctx.lineWidth = lw; ctx.stroke(); }
  } else {
    const porColor = new Map();
    for (const f of prep.munsEstudio) {
      const c = prep.relleno.get(f.properties.key) || "#f2f2f2";
      if (!porColor.has(c)) porColor.set(c, []);
      porColor.get(c).push(f);
    }
    for (const [c, fs] of porColor) { trazarFeatures(ctx, fs, pr); ctx.fillStyle = c; ctx.fill(); }
    if (o.bordesMun) { trazarFeatures(ctx, prep.munsEstudio, pr); ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = lw; ctx.stroke(); }
  }

  // 2b) Marco Geoestadístico (INEGI): AGEB y localidades; Natural Earth: ríos y lagos
  const ref = o.ref || {};
  const mz = g.marco || {};
  const enEstudio = prep.nacional ? null : new Set(prep.munsEstudio.map((f) => f.properties.key));
  const claveLoc = (e, m) => `${String(e).padStart(2, "0")}${String(m).padStart(3, "0")}`;
  const [ba, bb, bc, bd] = bbox;
  const visible = (lat, lng, mg = 0.3) => lng >= ba - mg && lng <= bc + mg && lat >= bb - mg && lat <= bd + mg;
  if (ref.ageb && ref.ageb !== "no" && mz.ageb) {
    ctx.beginPath();
    for (const [ent, lista] of mz.ageb)
      for (const a of lista) {
        if (ref.ageb === "urbanas" && !a.urbana) continue;
        if (enEstudio && !enEstudio.has(claveLoc(ent, a.mun))) continue;
        trazarAnillos(ctx, a.anillos, pr, false);
      }
    ctx.strokeStyle = ref.ageb === "urbanas" ? "rgba(55,65,81,0.55)" : "rgba(55,65,81,0.4)";
    ctx.lineWidth = 0.07 * u;
    ctx.stroke();
  }
  if (ref.locPoligonos && ref.locPoligonos !== "no" && mz.loc) {
    for (const urb of ref.locPoligonos === "todas" ? [false, true] : [true]) {
      ctx.beginPath();
      const kmPx = pr.s / 111.32; // px por km
      for (const l of mz.loc) {
        if (l.urbana !== urb || !visible(l.lat, l.lng)) continue;
        if (enEstudio && !enEstudio.has(claveLoc(l.ent, l.mun))) continue;
        const lado = Math.sqrt(l.area) * kmPx;
        if (lado < 1.5) { const [x, y] = pr(l.lng, l.lat); const t = Math.max(0.7, lado); ctx.rect(x - t / 2, y - t / 2, t, t); continue; }
        trazarAnillos(ctx, l.anillos, pr, true);
      }
      ctx.globalAlpha = urb ? 0.6 : 0.45;
      ctx.fillStyle = urb ? "#7c6f64" : "#a8998a";
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (ref.rurales && mz.rur) {
    const r = 0.16 * u;
    ctx.beginPath();
    for (const [la, lo, e, m] of mz.rur) {
      if (enEstudio && !enEstudio.has(claveLoc(e, m))) continue;
      if (lo < ba || lo > bc || la < bb || la > bd) continue;
      const [x, y] = pr(lo, la);
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = "#57534e";
    ctx.fill();
  }
  // 2c) Detalle por entidad (Marco Geoestadístico completo): manzanas, agua, calles, vías férreas
  const det = o.det || {};
  if (mz.det) {
    const dentro = (ent, mun) => !enEstudio || enEstudio.has(claveLoc(ent, mun));
    if (det.manzanas && det.manzanas !== "no") {
      ctx.beginPath();
      for (const [ent, d] of mz.det) for (const m of d.manzanas || []) if ((det.manzanas === "todas" || m.urbana) && dentro(ent, m.mun)) trazarAnillos(ctx, m.anillos, pr, true, 0.5);
      ctx.fillStyle = "#d6cdbf"; ctx.fill();
      if (pr.s > 2000) { ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 0.05 * u; ctx.stroke(); }
    }
    if (det.agua) {
      ctx.beginPath();
      for (const [ent, d] of mz.det) for (const a of d.servicios?.agua || []) if (dentro(ent, a.mun)) trazarAnillos(ctx, a.anillos, pr, true, 0.5);
      ctx.fillStyle = "#a9cde3"; ctx.fill();
      ctx.beginPath();
      for (const [ent, d] of mz.det) for (const l of d.servicios?.lineas || []) if ((l.clase === "Corriente de Agua" || l.clase === "Canal") && dentro(ent, l.mun)) trazarAnillos(ctx, l.lineas, pr, false, 0.5, true);
      ctx.strokeStyle = "#6fa8d0"; ctx.lineWidth = 0.1 * u; ctx.lineCap = "round"; ctx.stroke();
    }
    if (det.calles && det.calles !== "no") {
      const PRINC = /^(Avenida|Boulevard|Calzada|Carretera|Periférico|Viaducto|Eje Vial|Circunvalación|Libramiento|Autopista)$/;
      for (const princ of det.calles === "todas" ? [false, true] : [true]) {
        ctx.beginPath();
        for (const [ent, d] of mz.det) for (const c of d.calles || []) if (PRINC.test(c.tipo) === princ && dentro(ent, c.mun)) trazarAnillos(ctx, c.lineas, pr, false, 0.5, true);
        ctx.strokeStyle = princ ? "#7a6e63" : "#b7aea3"; ctx.lineWidth = (princ ? 0.16 : 0.06) * u; ctx.lineCap = "round"; ctx.stroke();
      }
    }
    if (det.ferreas) {
      ctx.beginPath();
      for (const [ent, d] of mz.det) for (const l of d.servicios?.lineas || []) if (l.clase === "Vía Férrea" && dentro(ent, l.mun)) trazarAnillos(ctx, l.lineas, pr, false, 0.5, true);
      ctx.setLineDash([0.9 * u, 0.5 * u]); ctx.strokeStyle = "#1f2937"; ctx.lineWidth = 0.12 * u; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (g.ref) {
    if (ref.agua) {
      trazarFeatures(ctx, g.ref.lagos.features, pr);
      ctx.fillStyle = "#a9cde3"; ctx.fill();
      trazarLineas(ctx, g.ref.rios.features, pr);
      ctx.strokeStyle = "#7fb3d5"; ctx.lineWidth = 0.16 * u; ctx.lineCap = "round"; ctx.stroke();
    }
  }
  // 2d) Red Nacional de Caminos (INEGI, SICT, IMT): grosor por tipo; el detalle por entidad sustituye a la red ligera
  const vias = viasVisibles(g, o, bbox, prep.nacional);
  if (vias.length) {
    const gv = (o.ref.grosorVias || 1) * (prep.nacional ? 0.55 : 1); // a escala nacional, más finas para no tapar los municipios
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const dibujar = (clases, casco) => {
      for (const c of clases) {
        const [color, ancho] = VIAS[c];
        ctx.beginPath();
        for (const v of vias) if (v.clase === c) trazarAnillos(ctx, v.lineas, pr, false, 0.5, true);
        if (c === 5) ctx.setLineDash([0.45 * u, 0.35 * u]);
        ctx.strokeStyle = casco ? "rgba(255,255,255,0.9)" : color;
        ctx.lineWidth = (ancho * gv + (casco ? 0.16 : 0)) * u;
        ctx.stroke(); ctx.setLineDash([]);
      }
    };
    if (o.ref.caminos) { // los caminos solo dentro del área de estudio
      ctx.save(); trazarFeatures(ctx, prep.munsEstudio, pr); ctx.clip(); dibujar([5], false); ctx.restore();
    }
    dibujar(prep.nacional ? [1, 0] : [4, 3, 2, 1, 0], true);
    dibujar([4, 3, 2, 1, 0], false);
  }

  // 2e) Casetas de cobro (Red Nacional de Caminos): cuadro blanco con «$»; a escala nacional, solo el cuadro
  const casetas = [];
  if (o.ref?.casetas && g.casetas) {
    const r = (prep.nacional ? 0.32 : 0.72) * u;
    for (const k of g.casetas) { const [x, y] = pr(k.lng, k.lat); if (x > R.x && x < R.x + R.w && y > R.y && y < R.y + R.h && !casetas.some((c) => Math.abs(c[0] - x) < 1.7 * r && Math.abs(c[1] - y) < 1.7 * r)) casetas.push([x, y, r]); } // las de un mismo cruce se dibujan una vez
    ctx.beginPath();
    for (const [x, y] of casetas) ctx.rect(x - r, y - r, 2 * r, 2 * r);
    ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.strokeStyle = CASETA; ctx.lineWidth = r * 0.32; ctx.stroke();
    if (!prep.nacional) { ctx.font = `800 ${r * 1.45}px ${FAM_X}`; ctx.fillStyle = CASETA; ctx.textAlign = "center"; ctx.textBaseline = "middle"; for (const [x, y] of casetas) ctx.fillText("$", x, y + r * 0.06); }
  }

  // 3) Límites estatales y contorno del área de estudio
  const trazarLados = (lados) => { ctx.beginPath(); for (const [a, b] of lados) { const p = pr(a[0], a[1]), q = pr(b[0], b[1]); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); } };
  if (!prep.nacional) {
    // jurisdicciones coloreadas: línea blanca más gruesa que la de los municipios (debajo del contorno)
    if (prep.segJur && !o.contornoJur?.ver) { trazarLados(prep.segJur); ctx.lineCap = "round"; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.32 * u; ctx.stroke(); }
    trazarFeatures(ctx, prep.entEstudio, pr);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 0.35 * u;
    ctx.stroke();
    // Contorno del área de estudio: fusionado (solo el borde exterior), por municipio o ninguno
    const co = o.contorno || {};
    if (co.modo !== "no") {
      ctx.strokeStyle = co.color || "#1f2937";
      ctx.lineWidth = (co.grosor ?? 2.2) * 0.1 * u;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      if (co.modo === "municipios") { trazarFeatures(ctx, prep.munsEstudio, pr); ctx.stroke(); }
      else if (prep.bordeArea) {
        trazarLados(prep.bordeArea);
        ctx.stroke();
      }
    }
    // Entidades que colindan: siempre se ve su separación, con el color del contorno y un filo claro para que resalte sobre tonos oscuros
    if (prep.bordeEnt?.length) {
      const g0 = (co.grosor ?? 2.2) * 0.1 * u, ancho = co.modo === "no" ? 0.16 * u : co.modo === "municipios" ? g0 * 1.9 : g0 * 0.85;
      const color = (co.modo !== "no" && co.color) || "#1f2937";
      trazarLados(prep.bordeEnt);
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      for (const [c, w] of [[esOscuro(color) ? "rgba(255,255,255,0.9)" : "rgba(31,41,55,0.55)", ancho + 0.28 * u], [color, ancho]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); }
    }
  } else {
    trazarFeatures(ctx, g.entFC.features, pr);
    ctx.strokeStyle = o.municipios === "ninguno" ? "#b9ab9b" : "#4b5563";
    ctx.lineWidth = 0.12 * u;
    ctx.stroke();
  }

  // 3b) Contorno de jurisdicciones sanitarias
  if (prep.segJur && o.contornoJur?.ver) {
    trazarLados(prep.segJur);
    ctx.lineCap = "round";
    ctx.strokeStyle = o.contornoJur.color || "#111827";
    ctx.lineWidth = (o.contornoJur.grosor || 3) * 0.1 * u;
    ctx.stroke();
  }

  // 3c) Mapa de calor (densidad de unidades), recortado al área de estudio
  if (o.calor?.ver && prep.puntos.length) dibujarCalor(ctx, R, u, g, o, prep, pr);

  // 3d) Áreas de cobertura (círculos de X km alrededor de las unidades)
  if (o.cobertura?.ver) {
    const base = o.cobertura.de === "seleccion" ? g.seleccion.filter((p) => p.LATITUD != null) : o.cobertura.de === "nivel23" ? prep.puntos.filter((p) => nivelIdx(p) >= 1) : prep.puntos;
    const rpx = (o.cobertura.km * pr.s) / 111.32;
    ctx.beginPath();
    for (const p of base) { const [x, y] = pr(p.LONGITUD, p.LATITUD); ctx.moveTo(x + rpx, y); ctx.arc(x, y, rpx, 0, Math.PI * 2); }
    ctx.globalAlpha = o.cobertura.opacidad ?? 0.3;
    ctx.fillStyle = o.cobertura.color || "#0284c7";
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 4) Puntos
  const seleccion = g.seleccion;
  const claveSel = new Set(seleccion.map((x) => x.CLUES));
  const radioPunto = (p) => radioRecurso(o, prep, prep.valorPunto.get(p)) * u;
  if (o.puntos.ver) {
    const r = tamPuntos(o, prep.puntos.length) * u * 0.11;
    const grupos = new Map();
    if (!prep.valorPunto) for (const p of prep.puntos) {
      if (claveSel.has(p.CLUES)) continue;
      const nv = o.puntos.formas && o.puntos.color === "nivel" ? nivelIdx(p) : 0;
      const k = `${colorPunto(p, o)}|${nv}`;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(p);
    }
    // orden: primer nivel abajo, tercer nivel arriba
    const orden = [...grupos.keys()].sort((a, b) => a.split("|")[1] - b.split("|")[1]);
    ctx.globalAlpha = o.puntos.opacidad;
    for (const k of orden) {
      const [color, nv] = k.split("|");
      ctx.beginPath();
      for (const p of grupos.get(k)) { const [x, y] = pr(p.LONGITUD, p.LATITUD); trazarForma(ctx, +nv, x, y, nv === "0" ? r : r * 0.92); }
      if (o.puntos.contorno) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(0.5, r * 0.55); ctx.stroke(); }
      ctx.fillStyle = color;
      ctx.fill();
    }
    // tamaño según un recurso: círculos de uno en uno, de mayor a menor
    if (prep.valorPunto) for (const p of prep.puntos) {
      if (claveSel.has(p.CLUES)) continue;
      const [x, y] = pr(p.LONGITUD, p.LATITUD);
      ctx.beginPath(); ctx.arc(x, y, radioPunto(p), 0, Math.PI * 2);
      ctx.fillStyle = colorPunto(p, o); ctx.fill();
      if (o.puntos.contorno) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.14 * u; ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }

  // 5) Etiquetas: se colocan sin encimarse entre sí ni sobre los puntos y marcadores.
  //    Cada nombre prueba su posición y varias alternativas alrededor; si ninguna está libre, se omite.
  const ocupado = [];
  const choca = (c) => ocupado.some((q) => c[0] < q[2] && c[2] > q[0] && c[1] < q[3] && c[3] > q[1]);
  const ocupar = (c) => { ocupado.push(c); };
  // norte, escala y leyenda van encima del mapa: ningún nombre debe quedar debajo. Norte y escala usan la esquina que menos tape
  const cLey = esquinaLeyenda ? cajaLeyenda(ctx, R, u, g, o, prep) : null;
  if (cLey) ocupar([cLey.x, cLey.y, cLey.x + cLey.w, cLey.y + cLey.h]);
  const esquina = (cajas) => {
    const libres = cajas.filter((k) => !choca(k.c));
    const v = (libres.length ? libres : cajas).map((k) => [tapa(k.c, pr), k]);
    return v.reduce((x, y) => (y[0] < x[0] ? y : x))[1];
  };
  const norte = o.elementos.norte ? esquina([cajaNorte(R, u, "der"), cajaNorte(R, u, "izq")]) : null;
  if (norte) ocupar(norte.c);
  const escala = o.elementos.escala ? esquina([0, 1, 0.5, 0.25, 0.75, [0, 1], [1, 1], [0.5, 1]].map((t) => cajaEscala(ctx, R, u, pr, ...[t].flat()))) : null;
  if (escala) ocupar(escala.c);
  const dentroMapa = (c) => c[0] >= R.x && c[2] <= R.x + R.w && c[1] >= R.y && c[3] <= R.y + R.h;
  if (o.puntos.ver) {
    const rp = tamPuntos(o, prep.puntos.length) * u * 0.11 + 0.15 * u;
    for (const p of prep.puntos) { const [x, y] = pr(p.LONGITUD, p.LATITUD), rr = prep.valorPunto ? radioPunto(p) + 0.15 * u : rp; ocupar([x - rr, y - rr, x + rr, y + rr]); }
  }
  const rsSel = Math.max(1.7 * u, tamPuntos(o, prep.puntos.length) * u * 0.24) * (o.tamSel || 1) * (o.etiquetaSel === "numero" ? 1 : 0.8);
  // los marcadores vecinos se separan lo justo para no encimarse; una guía los une con su lugar exacto
  const marcSel = seleccion.map((p, i) => { if (p.LATITUD == null) return null; const [x, y] = pr(p.LONGITUD, p.LATITUD); return { p, i, x0: x, y0: y, x, y }; }).filter(Boolean);
  const aire = rsSel * 2.45;
  for (let vuelta = 0, mueve = true; mueve && vuelta < 120; vuelta++) {
    mueve = false;
    for (let i = 0; i < marcSel.length; i++) for (let j = i + 1; j < marcSel.length; j++) {
      const a = marcSel[i], b = marcSel[j];
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= aire - 0.01) continue;
      if (d < 0.01) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); d = 1; }
      const k = (aire - Math.min(d, aire)) / 2 + 0.05; mueve = true;
      a.x -= (dx / d) * k; a.y -= (dy / d) * k; b.x += (dx / d) * k; b.y += (dy / d) * k;
    }
    for (const a of marcSel) if (a.x0 > R.x && a.x0 < R.x + R.w && a.y0 > R.y && a.y0 < R.y + R.h) { a.x = Math.min(R.x + R.w - rsSel * 1.2, Math.max(R.x + rsSel * 1.2, a.x)); a.y = Math.min(R.y + R.h - rsSel * 1.2, Math.max(R.y + rsSel * 1.2, a.y)); }
  }
  for (const { x, y } of marcSel) ocupar([x - rsSel, y - rsSel, x + rsSel, y + rsSel]);
  // guías y nombres ya puestos: ninguna guía cruza un nombre ni al revés
  const guias = [], nombres = [];
  const cruzaCaja = ([x0, y0, x1, y1], c) => {
    let a = 0, b = 1;
    for (const [p, d, lo, hi] of [[x0, x1 - x0, c[0], c[2]], [y0, y1 - y0, c[1], c[3]]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
      const t0 = (lo - p) / d, t1 = (hi - p) / d;
      a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
      if (a > b) return false;
    }
    return true;
  };
  const puntaGuia = (c, x, y) => [x, y, Math.max(c[0], Math.min(x, c[2])), Math.max(c[1], Math.min(y, c[3]))];
  const nombrar = (n) => { ocupar(n.c); nombres.push(n.c); if (n.guia) guias.push(n.guia); };
  /* Lugar libre más cercano para un nombre alrededor de (x, y). Si queda lejos, se une con una guía */
  const buscarLugar = (t, x, y, px, r0, rMax) => {
    const w = ctx.measureText(t).width, h = px * 1.3 * ESC_T;
    for (let r = r0; r <= rMax; r += Math.max(0.7 * u, r * 0.12))
      for (const gr of [0, 180, -90, 90, -35, 35, -145, 145, -62, 62, -118, 118]) {
        const cx = Math.cos((gr * Math.PI) / 180), sy = Math.sin((gr * Math.PI) / 180);
        const al = cx > 0.3 ? "left" : cx < -0.3 ? "right" : "center";
        const lx = x + cx * r, ly = y + sy * (r + (al === "center" ? h * 0.35 : 0));
        const x0 = al === "left" ? lx : al === "right" ? lx - w : lx - w / 2;
        const c = [x0 - 0.35 * u, ly - h / 2, x0 + w + 0.35 * u, ly + h / 2];
        if (!dentroMapa(c) || choca(c) || guias.some((q) => cruzaCaja(q, c))) continue;
        const guia = r > r0 + 1.4 * u ? puntaGuia(c, x, y) : null;
        if (guia && nombres.some((q) => cruzaCaja(guia, q))) continue;
        return { t, lx, ly, al, c, guia };
      }
    return null;
  };
  const trazarGuia = ([x0, y0, x1, y1]) => {
    for (const [color, lw] of [["rgba(255,255,255,0.9)", 0.34], ["#374151", 0.12]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = color; ctx.lineWidth = lw * u; ctx.stroke(); }
  };
  // nombres de los establecimientos de interés (se reservan primero: tienen prioridad)
  const nombresSel = [];
  if (o.etiquetaSel === "nombre" || o.etiquetaSel === "clues") {
    ctx.font = fuente(1.55 * u, 700);
    for (const { p, x, y } of marcSel) {
      const n = buscarLugar(o.etiquetaSel === "clues" ? p.CLUES : titleCase(p["NOMBRE DE LA UNIDAD"]), x, y, 1.55 * u, rsSel * 1.5, Math.max(R.w, R.h) * 0.6);
      if (n) { nombrar(n); nombresSel.push(n); }
    }
  }
  const colocar = (t, x, y, px, peso, color) => {
    ctx.font = fuente(px, peso);
    const w = ctx.measureText(t).width, h = px * 1.25 * ESC_T;
    const d = h * 0.95;
    for (const [dx, dy] of [[0, 0], [0, -d], [0, d], [w / 2 + 0.6 * u, 0], [-w / 2 - 0.6 * u, 0], [0, -2 * d], [0, 2 * d]]) {
      const c = [x + dx - w / 2 - 0.3 * u, y + dy - h / 2, x + dx + w / 2 + 0.3 * u, y + dy + h / 2];
      if (!dentroMapa(c) || choca(c) || guias.some((q) => cruzaCaja(q, c))) continue;
      ocupar(c); nombres.push(c);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      textoHalo(ctx, t, x + dx, y + dy, px, color);
      return true;
    }
    return false;
  };
  // jurisdicciones (más importantes) antes que municipios
  const conNombre = new Set();
  if (o.etiquetas.jurisdicciones && prep.jurs.length)
    for (const j of prep.jurs) { const [x, y] = pr(j.lng, j.lat); if (colocar(titleCase(j.nombre), x, y, 1.6 * u, 700, "#111827")) conNombre.add(j); }
  // número de cada jurisdicción: dentro de ella, donde haya más espacio libre; si no cabe, al lado con una guía
  for (const j of prep.jurs) {
    if (!j.num || !j.lugares.length || conNombre.has(j)) continue;
    const t = String(j.num), px = 1.9 * u, pinta = (x, y, al) => { ctx.textAlign = al; ctx.textBaseline = "middle"; textoHalo(ctx, t, x, y, px, "#111827"); };
    ctx.font = fuente(px, 800);
    const mw = ctx.measureText(t).width / 2 + 0.3 * u, mh = px * 0.6 * ESC_T;
    const cabe = j.lugares.some(([lng, lat, r]) => {
      if (r * pr.s < mh) return false;
      const [x, y] = pr(lng, lat), c = [x - mw, y - mh, x + mw, y + mh];
      if (!dentroMapa(c) || choca(c)) return false;
      ocupar(c); nombres.push(c); pinta(x, y, "center");
      return true;
    });
    if (cabe) continue;
    const [x, y] = pr(j.lugares[0][0], j.lugares[0][1]);
    if (x < R.x || x > R.x + R.w || y < R.y || y > R.y + R.h) continue;
    const l = buscarLugar(t, x, y, px, 0.8 * u, 14 * u);
    if (!l) continue;
    l.guia ||= puntaGuia(l.c, x, y); // fuera de su lugar siempre lleva guía: si no, parecería de la zona vecina
    trazarGuia(l.guia);
    nombrar(l); pinta(l.lx, l.ly, l.al);
  }
  if (o.etiquetas.entidades)
    for (const f of g.entFC.features) {
      const c = g.entCentros.get(fold(f.properties.ent));
      if (!c) continue;
      const [x, y] = pr(c[1], c[0]);
      colocar(titleCase(f.properties.ent).toUpperCase(), x, y, (prep.nacional ? 1.45 : 2) * u, 700, "#4b5563");
    }
  // localidades principales (Marco Geoestadístico: las de mayor superficie amanzanada)
  if (ref.localidades && mz.loc) {
    const cand = mz.loc
      .filter((l) => (ref.localidadesRurales || l.urbana) && l.lng >= ba && l.lng <= bc && l.lat >= bb && l.lat <= bd && (!enEstudio || enEstudio.has(claveLoc(l.ent, l.mun))))
      .sort((x, y) => y.area - x.area);
    const fs = 1.45 * u, nLoc = ref.localidadesN || 12;
    let n = 0;
    for (const l of cand.slice(0, nLoc * 6)) {
      if (n >= nLoc) break;
      const [x, y] = pr(l.lng, l.lat);
      ctx.font = fuente(fs, 600);
      // si una unidad ya ocupa el lugar exacto, no se dibuja el punto negro: el nombre va junto a ella
      const punto = [x - 0.55 * u, y - 0.55 * u, x + 0.55 * u, y + 0.55 * u], libre = dentroMapa(punto) && !choca(punto);
      const lugar = buscarLugar(l.nombre, x, y, fs, 0.95 * u, (n < 8 ? 13 : 7) * u);
      if (!lugar) continue;
      if (lugar.guia) trazarGuia(lugar.guia);
      if (libre) {
        ocupar(punto);
        ctx.beginPath(); ctx.arc(x, y, 0.45 * u, 0, Math.PI * 2);
        ctx.fillStyle = "#111827"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.16 * u; ctx.stroke();
      }
      nombrar(lugar);
      ctx.textAlign = lugar.al; ctx.textBaseline = "middle";
      textoHalo(ctx, l.nombre, lugar.lx, lugar.ly, fs, "#111827");
      n++;
    }
  }
  if (o.etiquetas.municipios && prep.munsEstudio.length <= 160)
    for (const f of [...prep.munsEstudio].sort((a, b) => areaKm2(b) - areaKm2(a))) {
      const [x, y] = pr(f.properties.lng, f.properties.lat);
      colocar(titleCase(f.properties.mun), x, y, 1.25 * u, 500, "#374151");
    }
  // nombres de vialidades principales (Marco Geoestadístico)
  if (mz.det && det.nombresCalles) {
    const vistos = new Set();
    let n = 0;
    for (const [ent, d] of mz.det)
      for (const c of d.calles || []) {
        if (n > 60) break;
        if (!c.nombre || (enEstudio && !enEstudio.has(claveLoc(ent, c.mun)))) continue;
        const k = c.nombre.toLowerCase();
        if (vistos.has(k)) continue;
        const l = c.lineas[0];
        if (!l || l.length < 2) continue;
        const m = l[Math.floor(l.length / 2)];
        const [x, y] = pr(m[0], m[1]);
        if (colocar(c.nombre, x, y, 1.2 * u, 600, "#57534e")) { vistos.add(k); n++; }
      }
  }
  // países vecinos: nombre centrado en el tramo despejado más ancho de lo que se alcanza a ver
  if (conPaises && o.etiquetas.paises !== false) nombresPaises(ctx, R, u, g, pr, ocupado);
  // números de carretera: al final, para que los nombres de lugares tengan prioridad
  if (o.ref?.numeros && vias.length) {
    const previos = new Map(), todos = [];
    const px = 1.05 * u;
    const aire = (prep.nacional ? 9 : 6) * u; // distancia mínima entre dos números cualesquiera
    for (const cl of prep.nacional ? [0, 1] : [0, 1, 2])
      for (const v of vias) {
        if (v.clase !== cl || !v.num) continue;
        const l = v.lineas[0], m = l[Math.floor(l.length / 2)];
        const [x, y] = pr(m[0], m[1]);
        if (todos.some(([a, b]) => Math.hypot(a - x, b - y) < aire)) continue;
        const antes = previos.get(v.num) || [];
        if (antes.some(([a, b]) => Math.hypot(a - x, b - y) < 26 * u)) continue;
        ctx.font = fuente(px, 700);
        const w = ctx.measureText(v.num).width / 2 + 0.45 * u, h = px * ESC_T * 0.78;
        const c = [x - w - 0.2 * u, y - h - 0.2 * u, x + w + 0.2 * u, y + h + 0.2 * u];
        if (!dentroMapa(c) || choca(c)) continue;
        ocupar(c); todos.push([x, y]); previos.set(v.num, [...antes, [x, y]]);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(x - w, y - h, w * 2, h * 2);
        ctx.strokeStyle = VIAS[cl][0]; ctx.lineWidth = 0.12 * u; ctx.strokeRect(x - w, y - h, w * 2, h * 2);
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1f2937"; ctx.fillText(v.num, x, y);
      }
  }
  if (prep.saludComp) {
    const r = Math.max(0.7 * u, tamPuntos(o, prep.puntos.length) * u * 0.13);
    for (const con of [true, false]) {
      if (o.det.salud === "comparar" ? false : !con) continue;
      ctx.beginPath();
      for (const sv of prep.saludComp) {
        if (o.det.salud === "comparar" && sv.con !== con) continue;
        const [x, y] = pr(sv.lng, sv.lat);
        // cruz de servicio de salud
        const a = r, b = r * 0.38;
        ctx.moveTo(x - b, y - a); ctx.lineTo(x + b, y - a); ctx.lineTo(x + b, y - b); ctx.lineTo(x + a, y - b); ctx.lineTo(x + a, y + b); ctx.lineTo(x + b, y + b);
        ctx.lineTo(x + b, y + a); ctx.lineTo(x - b, y + a); ctx.lineTo(x - b, y + b); ctx.lineTo(x - a, y + b); ctx.lineTo(x - a, y - b); ctx.lineTo(x - b, y - b); ctx.closePath();
      }
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = r * 0.35; ctx.stroke();
      ctx.fillStyle = o.det.salud !== "comparar" ? "#7c3aed" : con ? "#15803d" : "#dc2626"; ctx.fill();
    }
  }

  // 6) Establecimientos seleccionados (encima de todo)
  if (seleccion.length) {
    const rs = rsSel;
    for (const { x, y, x0, y0 } of marcSel) if (Math.hypot(x - x0, y - y0) > rs * 0.35) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.45 * u; ctx.stroke();
      ctx.strokeStyle = "#111827"; ctx.lineWidth = 0.18 * u; ctx.stroke();
      ctx.beginPath(); ctx.arc(x0, y0, 0.32 * u, 0, Math.PI * 2); ctx.fillStyle = "#111827"; ctx.fill();
    }
    for (const n of nombresSel) if (n.guia) trazarGuia(n.guia);
    for (const { i, x, y } of marcSel) {
      ctx.beginPath();
      ctx.arc(x, y, rs, 0, Math.PI * 2);
      ctx.fillStyle = o.colorSel;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = rs * 0.28;
      ctx.stroke();
      ctx.textBaseline = "middle";
      if (o.etiquetaSel === "numero") {
        ctx.font = fuente(rs * 1.15, 800);
        ctx.textAlign = "center";
        ctx.fillStyle = esOscuro(o.colorSel) ? "#ffffff" : "#111827";
        ctx.fillText(String(i + 1), x, y + rs * 0.05);
      }
    }
  }
  ctx.font = fuente(1.55 * u, 700);
  for (const n of nombresSel) { ctx.textAlign = n.al; ctx.textBaseline = "middle"; textoHalo(ctx, n.t, n.lx, n.ly, 1.55 * u, "#111827"); }
  ctx.restore();

  // 7) Marco, norte y escala
  if (o.elementos.marco) { ctx.strokeStyle = "#111827"; ctx.lineWidth = 0.14 * u; ctx.strokeRect(R.x, R.y, R.w, R.h); }
  if (norte) dibujarNorte(ctx, norte.x, R.y + 1.8 * u, u);
  if (escala) dibujarEscala(ctx, u, escala);
  return pr;
}

/* Traza anillos omitiendo vértices a menos de «tol» px del anterior (a escala nacional hay millones bajo un píxel) */
function trazarAnillos(ctx, anillos, pr, cerrar, tol = 0.6, abierta = false) {
  const t2 = tol * tol;
  for (const r of anillos) {
    let [px, py] = pr(r[0][0], r[0][1]);
    const [x0, y0] = [px, py];
    ctx.moveTo(px, py);
    for (let i = 1; i < r.length; i++) {
      const [x, y] = pr(r[i][0], r[i][1]);
      if ((x - px) * (x - px) + (y - py) * (y - py) < t2) continue;
      ctx.lineTo(x, y); px = x; py = y;
    }
    if (abierta && !cerrar) { const f = pr(r[r.length - 1][0], r[r.length - 1][1]); if (f[0] !== px || f[1] !== py) ctx.lineTo(f[0], f[1]); } // el extremo siempre: si no, los tramos cortos dejan huecos
    if (cerrar || !abierta) ctx.lineTo(x0, y0); // closePath() es muy lento en trazos con miles de anillos
  }
}
const CASETA = "#7c2d12";
/* Red Nacional de Caminos, por clase: [color, grosor en unidades de diseño, texto de la leyenda] */
const VIAS = [
  ["#c2410c", 0.34, "Carretera de cuota"],
  ["#e07b28", 0.26, "Carretera federal libre"],
  ["#d9a441", 0.17, "Carretera estatal, municipal u otra"],
  ["#a8a29e", 0.13, "Vialidad urbana principal"],
  ["#d9a441", 0.1, "Enlace"],
  ["#92735a", 0.07, "Camino"],
];
function viasVisibles(g, o, bbox, nacional) {
  const r = o.ref || {}, R = g.rnc;
  if (!R || (!r.caminos && (!r.carreteras || r.carreteras === "no"))) return [];
  const clases = new Set([...(r.carreteras === "principales" ? [0, 1] : r.carreteras === "todas" ? (nacional ? [0, 1, 2] : [0, 1, 2, 3, 4]) : []), ...(r.caminos ? [5] : [])]);
  const [a, b, c, d] = bbox;
  const ve = (v) => {
    if (!v.bb) { let x0 = 180, y0 = 90, x1 = -180, y1 = -90; for (const l of v.lineas) for (const [x, y] of l) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } v.bb = [x0, y0, x1, y1]; }
    const mx = (c - a) * 0.6, my = (d - b) * 0.6; // margen: el marco puede mostrar más que el área
    return v.bb[2] >= a - mx && v.bb[0] <= c + mx && v.bb[3] >= b - my && v.bb[1] <= d + my;
  };
  const out = [];
  for (const v of R.nac || []) if (clases.has(v.clase) && !R.ent?.has(v.ent) && ve(v)) out.push(v);
  for (const l of R.ent?.values() || []) for (const v of l) if (clases.has(v.clase) && ve(v)) out.push(v);
  return out;
}
/* Países vecinos (OpenStreetMap), omitiendo lo que queda fuera del recuadro */
function paisesVisibles(g, pr, R) {
  const [a, d] = pr.inv(R.x, R.y), [c, b] = pr.inv(R.x + R.w, R.y + R.h);
  return (g.paises || []).filter((p) => p.bb[2] >= a && p.bb[0] <= c && p.bb[3] >= b && p.bb[1] <= d);
}
function dibujarPaises(ctx, R, u, g, pr, borde = true) {
  ctx.beginPath();
  for (const p of paisesVisibles(g, pr, R)) trazarAnillos(ctx, p.anillos, pr, true, 0.5);
  ctx.fillStyle = PAIS; ctx.fill();
  if (borde) { ctx.strokeStyle = PAIS_BORDE; ctx.lineWidth = 0.12 * u; ctx.stroke(); }
}
/* Nombre de cada país donde sí cabe, como en un mapamundi: mayúsculas finas y espaciadas, solo de referencia.
   Se recorre el recuadro por renglones y se busca el tramo del país (puede salirse un poco al mar, nunca a otro país
   ni a México) sin chocar con lo ya dibujado. Los países chicos usan una letra menor */
const NOMBRE_LARGO = { "Estados Unidos": "Estados Unidos de América" };
const espaciado = (t) => [...t.toLocaleUpperCase("es")].join("\u200A");
function nombresPaises(ctx, R, u, g, pr, ocupado) {
  const zonas = [...paisesVisibles(g, pr, R).map((p) => ({ nombre: p.nombre, anillos: p.anillos })), { nombre: null, anillos: g.entFC.features.flatMap((f) => f.geometry.coordinates.flat()) }];
  for (const z of zonas) z.xy = z.anillos.map((r) => r.map(([x, y]) => pr(x, y)));
  const cruces = (z, y) => { // tramos [x0, x1] del renglón dentro del territorio
    const xs = [];
    for (const r of z.xy) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y) xs.push(((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]);
    xs.sort((a, b) => a - b);
    const t = [];
    for (let i = 0; i + 1 < xs.length; i += 2) t.push([Math.max(R.x, xs[i]), Math.min(R.x + R.w, xs[i + 1])]);
    return t.filter(([a, b]) => b > a);
  };
  const porTam = new Map(); // los renglones dependen del tamaño de la letra
  const renglonesDe = (px) => {
    if (!porTam.has(px)) {
      const alto = px * 1.3 * ESC_T, filas = Math.min(80, Math.floor(R.h / alto)), rs = [];
      for (let i = 0; i < filas; i++) { const y = R.y + alto * (i + 0.75); if (y + alto / 2 < R.y + R.h) rs.push([y, zonas.map((z) => [y - alto * 0.4, y, y + alto * 0.4].map((yy) => cruces(z, yy)))]); }
      porTam.set(px, rs);
    }
    return porTam.get(px);
  };
  const intentar = (n, texto, px, minimo) => {
    const alto = px * 1.3 * ESC_T;
    ctx.font = fuente(px, 500);
    const w = ctx.measureText(texto).width + 1.2 * u, cand = [];
    for (const [y, porZona] of renglonesDe(px))
      for (const [a, b] of porZona[n][1]) {
        const cx = (a + b) / 2, holgura = (b - a) / w;
        if (holgura < minimo) continue;
        const c = [cx - w / 2, y - alto / 2, cx + w / 2, y + alto / 2];
        if (c[0] < R.x || c[2] > R.x + R.w) continue;
        if (porZona.some((tres, m) => m !== n && tres.some((ts) => ts.some(([p, q]) => p < c[2] && q > c[0])))) continue;
        if (ocupado.some((q) => c[0] < q[2] && c[2] > q[0] && c[1] < q[3] && c[3] > q[1])) continue;
        cand.push({ h: Math.min(holgura, 1.4), cx, y, c });
      }
    if (!cand.length) return false;
    // de los lugares posibles, el más holgado también hacia arriba y hacia abajo
    for (const k of cand) k.p = k.h + 0.12 * cand.filter((q) => Math.abs(q.y - k.y) < alto * 3.5 && Math.abs(q.cx - k.cx) < w * 1.5).length;
    const mejor = cand.reduce((a, b) => (b.p > a.p + 0.01 ? b : a));
    ocupado.push(mejor.c);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#857b6b";
    ctx.fillText(texto, mejor.cx, mejor.y);
    return true;
  };
  zonas.forEach((z, n) => {
    if (!z.nombre) return;
    const largo = NOMBRE_LARGO[z.nombre], corto = espaciado(z.nombre);
    if (largo && intentar(n, espaciado(largo), 1.25 * u, 1)) return;
    [1.25, 1.05, 0.9].some((k) => intentar(n, corto, k * u, 0.45));
  });
}
function trazarLineas(ctx, features, pr) {
  ctx.beginPath();
  for (const f of features)
    for (const l of f.geometry.coordinates)
      for (let i = 0; i < l.length; i++) { const [x, y] = pr(l[i][0], l[i][1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
}

/* Densidad de kernel gaussiano sobre una cuadrícula en pantalla; se dibuja como celdas (vector en el SVG) */
function dibujarCalor(ctx, R, u, g, o, prep, pr) {
  const cel = Math.max(2, R.w / (o.calor.resolucion || 200));
  const nx = Math.ceil(R.w / cel), ny = Math.ceil(R.h / cel);
  let grid = new Float32Array(nx * ny);
  for (const p of prep.puntos) {
    const [x, y] = pr(p.LONGITUD, p.LATITUD);
    const i = Math.floor((x - R.x) / cel), j = Math.floor((y - R.y) / cel);
    if (i >= 0 && j >= 0 && i < nx && j < ny) grid[j * nx + i]++;
  }
  const sigma = Math.max(0.7, ((o.calor.radioKm || 10) * pr.s) / 111.32 / cel);
  const rad = Math.ceil(sigma * 3), ker = [];
  for (let k = -rad; k <= rad; k++) ker.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const borrar = (src, horiz) => {
    const out = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        let s = 0;
        for (let k = -rad; k <= rad; k++) {
          const ii = horiz ? i + k : i, jj = horiz ? j : j + k;
          if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) s += src[jj * nx + ii] * ker[k + rad];
        }
        out[j * nx + i] = s;
      }
    return out;
  };
  grid = borrar(borrar(grid, true), false);
  let max = 0;
  for (const v of grid) if (v > max) max = v;
  if (!max) return;
  const niveles = 9;
  const colores = rampa(paletaSec(o.calor.paleta || "ylorrd").c, niveles);
  const porNivel = Array.from({ length: niveles }, () => []);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const t = Math.sqrt(grid[j * nx + i] / max); // raíz: resalta también densidades medias
      if (t < 0.12) continue;
      porNivel[Math.min(niveles - 1, Math.floor(t * niveles))].push([i, j]);
    }
  ctx.save();
  trazarFeatures(ctx, prep.nacional ? g.entFC.features : prep.munsEstudio, pr);
  ctx.clip();
  ctx.globalAlpha = o.calor.opacidad ?? 0.8;
  porNivel.forEach((celdas, n) => {
    if (!celdas.length) return;
    ctx.beginPath();
    for (const [i, j] of celdas) ctx.rect(R.x + i * cel, R.y + j * cel, cel + 0.4, cel + 0.4);
    ctx.fillStyle = colores[n];
    ctx.fill();
  });
  ctx.restore();
}

function dibujarNorte(ctx, x, y, u) {
  const h = 6.5 * u, w = 2.2 * u;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = fuente(2.6 * u, 600);
  textoHalo(ctx, "N", x, y, 2.6 * u, "#111827");
  const t = y + 3.2 * u;
  ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x - w, t + h); ctx.lineTo(x, t + h * 0.72); ctx.closePath();
  ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.strokeStyle = "#111827"; ctx.lineWidth = 0.15 * u; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x + w, t + h); ctx.lineTo(x, t + h * 0.72); ctx.closePath();
  ctx.fillStyle = "#111827"; ctx.fill(); ctx.stroke();
}

/* Medidas de la escala gráfica (las usa quien la dibuja y quien reserva su lugar) */
function medidasEscala(ctx, R, u, pr) {
  const kmPorPx = 111.32 / pr.s;
  const objetivo = R.w * 0.24 * kmPorPx;
  const p10 = 10 ** Math.floor(Math.log10(objetivo));
  const total = [1, 2, 2.5, 5, 10].map((f) => f * p10).filter((v) => v <= objetivo).pop() || p10;
  const fmtKm = (v) => v.toLocaleString("es-MX", { maximumFractionDigits: 1 });
  ctx.font = fuente(1.5 * u, 500);
  const medio = (t) => ctx.measureText(t).width / 2;
  const ancho = total / kmPorPx, izq = medio("0"), der = medio(fmtKm(total)), km = ctx.measureText(" km").width;
  return { total, ancho, fmtKm, tramos: total / p10 === 2.5 || total / p10 === 5 ? 5 : 4, izq, der, w: izq + ancho + der + km + 2 * u, h: (1.5 * ESC_T + 0.5 + 0.75 + 1.8) * u };
}
function cajaEscala(ctx, R, u, pr, lado, arriba) { // lado: 0 izquierda … 1 derecha
  const e = medidasEscala(ctx, R, u, pr);
  const x = R.x + 1.2 * u + lado * (R.w - e.w - 2.4 * u), y = arriba ? R.y + 1.2 * u : R.y + R.h - e.h - 1.2 * u;
  return { ...e, x, y, c: [x, y, x + e.w, y + e.h] };
}
const cajaNorte = (R, u, lado) => { const x = lado === "izq" ? R.x + 4 * u : R.x + R.w - 4 * u; return { x, c: [x - 3 * u, R.y + 0.6 * u, x + 3 * u, R.y + 12.4 * u] }; };

function dibujarEscala(ctx, u, e) {
  const x0 = e.x + u + e.izq, y0 = e.y + e.h - 1.65 * u, alto = 0.75 * u;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(e.x, e.y, e.w, e.h);
  for (let i = 0; i < e.tramos; i++) {
    ctx.fillStyle = i % 2 ? "#ffffff" : "#111827";
    ctx.fillRect(x0 + (e.ancho / e.tramos) * i, y0, e.ancho / e.tramos, alto);
  }
  ctx.strokeStyle = "#111827"; ctx.lineWidth = 0.12 * u; ctx.strokeRect(x0, y0, e.ancho, alto);
  ctx.font = fuente(1.5 * u, 500); ctx.fillStyle = "#111827"; ctx.textBaseline = "bottom"; ctx.textAlign = "center";
  const marca = (f) => ctx.fillText(e.fmtKm(e.total * f), x0 + e.ancho * f, y0 - 0.4 * u);
  const w = (t) => ctx.measureText(t).width;
  marca(0);
  if (e.tramos % 2 === 0 && w(e.fmtKm(e.total / 2)) + w(e.fmtKm(e.total)) + 2 * u < e.ancho) marca(0.5);
  ctx.textAlign = "left";
  ctx.fillText(`${e.fmtKm(e.total)} km`, x0 + e.ancho - e.der, y0 - 0.4 * u);
}

/* Extensión sin los islotes lejanos (menos del 2 % de la parte principal): achicarían el mapa de ubicación */
function bboxPrincipal(features) {
  const cajas = features.map((f) => {
    const ps = f.geometry.coordinates.map((p) => { const b = bboxDe([{ geometry: { coordinates: [p] } }]); return { b, a: (b[2] - b[0]) * (b[3] - b[1]) }; });
    const mayor = Math.max(...ps.map((p) => p.a));
    return ps.filter((p) => p.a >= mayor * 0.02).map((p) => p.b);
  }).flat();
  return cajas.length ? cajas.reduce((m, b) => [Math.min(m[0], b[0]), Math.min(m[1], b[1]), Math.max(m[2], b[2]), Math.max(m[3], b[3])]) : MEXICO_BBOX;
}
/* Mapa de ubicación: con entidades, su lugar en el país; con municipios, su lugar dentro de la entidad (en el país no se distinguirían) */
function dibujarInset(ctx, R, u, g, o, prep) {
  const porMun = prep.setMun.size > 0;
  const pr = proyector(porMun ? bboxPrincipal([...prep.entEstudio, ...prep.munsEstudio]) : MEXICO_BBOX, { x: R.x + u, y: R.y + u, w: R.w - 2 * u, h: R.h - 2 * u });
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
  ctx.lineJoin = "round";
  if (o.elementos.paises !== false && g.paises) dibujarPaises(ctx, R, u, g, pr, false);
  trazarFeatures(ctx, g.entFC.features, pr);
  ctx.fillStyle = porMun ? "#eceef0" : GRIS_FUERA; ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = (porMun ? 0.14 : 0.08) * u; ctx.stroke();
  if (porMun) {
    const ents = new Set(prep.entEstudio.map((f) => fold(f.properties.ent)));
    const muns = g.munFC.features.filter((f) => ents.has(fold(f.properties.ent)));
    trazarFeatures(ctx, muns, pr);
    ctx.fillStyle = GRIS_FUERA; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = (muns.length > 250 ? 0.04 : 0.07) * u; ctx.stroke();
    trazarFeatures(ctx, prep.entEstudio, pr);
    ctx.strokeStyle = "#8b929c"; ctx.lineWidth = 0.12 * u; ctx.stroke();
  }
  trazarFeatures(ctx, porMun ? prep.munsEstudio : prep.entEstudio, pr);
  ctx.fillStyle = o.colorInset; ctx.fill();
  // Sin recuadro negro: lo que se vería diminuto se señala con un círculo del mismo color
  const caja = (fs) => { const [a, b, c, d] = bboxPrincipal(fs), [x0, y0] = pr(a, d), [x1, y1] = pr(c, b); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, lado: Math.max(x1 - x0, y1 - y0) }; };
  const marcar = ({ x, y, lado }) => {
    ctx.beginPath(); ctx.arc(x, y, Math.max(lado / 2 + 0.6 * u, 1.1 * u), 0, Math.PI * 2);
    ctx.strokeStyle = o.colorInset; ctx.lineWidth = 0.22 * u; ctx.stroke();
  };
  const area = caja(porMun ? prep.munsEstudio : prep.entEstudio);
  if (area.lado < 2.2 * u) marcar(area);
  else if (porMun && prep.munsEstudio.length <= 12) for (const f of prep.munsEstudio) { const k = caja([f]); if (k.lado < u) marcar(k); }
  // Nombre de la entidad, en la esquina que no tape su territorio
  if (porMun && prep.entEstudio.length === 1) {
    const t = nomEnt(prep.entEstudio[0].properties.ent), px = 1.35 * u;
    ctx.font = fuente(px, 600);
    const w = ctx.measureText(t).width, h = px * ESC_T, mg = 0.8 * u, vert = [];
    for (const f of prep.entEstudio) for (const p of f.geometry.coordinates) for (const v of p[0]) vert.push(pr(v[0], v[1]));
    for (const [der, abajo] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = der ? R.x + R.w - mg - w : R.x + mg, y = abajo ? R.y + R.h - mg - h : R.y + mg, m = 0.4 * u;
      if (w > R.w - 2 * mg || vert.some(([a, b]) => a > x - m && a < x + w + m && b > y - m && b < y + h + m)) continue;
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      textoHalo(ctx, t, x, y, px, "#4b5563");
      break;
    }
  }
  ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 0.1 * u; ctx.strokeRect(R.x, R.y, R.w, R.h);
  ctx.restore();
}

/* Leyenda + mapa de ubicación + notas */
/* Panel: si la leyenda o las notas no caben, se reducen poco a poco el texto y el mapa de ubicación; nada se recorta ni se encima */
const AJUSTES = [[1, 1], [0.93, 1], [0.87, 0.9], [0.82, 0.8], [0.76, 0.7], [0.7, 0.6], [0.64, 0.55], [0.58, 0.5], [0.52, 0.45], [0.46, 0.4], [0.41, 0.35], [0.37, 0.3], [0.33, 0.25]]; // [texto, mapa de ubicación]
// índice del primer ajuste con el que todo cabe (AJUSTES.length si ninguno)
function ajustePanel(ctx, P, u, g, o, prep, conLeyenda) {
  const base = ESC_T;
  let i = 0;
  for (; i < AJUSTES.length; i++) {
    ESC_T = base * AJUSTES[i][0];
    if (panelInterno(medidor(ctx, true), P, u, g, o, prep, conLeyenda, AJUSTES[i][1]).completo) break;
  }
  ESC_T = base;
  return i;
}
function dibujarPanel(ctx, P, u, g, o, prep, conLeyenda) {
  const base = ESC_T, i = ajustePanel(ctx, P, u, g, o, prep, conLeyenda), a = AJUSTES[Math.min(i, AJUSTES.length - 1)];
  ESC_T = base * a[0];
  panelInterno(ctx, P, u, g, o, prep, conLeyenda, a[1]);
  ESC_T = base;
  return i < AJUSTES.length;
}

function panelInterno(ctx, P, u, g, o, prep, conLeyenda, escInset = 1) {
  let completo = true;
  const lateral = P.tipo === "lateral";
  let colL, colR;
  if (lateral) colL = colR = { x: P.x, w: P.w };
  else { colL = { x: P.x, w: P.w * 0.56 }; colR = { x: P.x + P.w * 0.6, w: P.w * 0.4 }; }

  const abajoSolo = !lateral && !conLeyenda; // sin leyenda: notas a la izquierda y mapa de ubicación a la derecha
  if (abajoSolo) { colL = { x: P.x, w: P.w * 0.7 }; colR = { x: P.x + P.w * 0.74, w: P.w * 0.26 }; }

  // Mapa de ubicación
  let yR = P.y;
  if (o.elementos.inset && !prep.nacional) {
    // es solo referencia: ocupa una parte del panel (65 % del ancho por defecto)
    let w = colR.w * Math.min(1, Math.max(0.35, o.tamInset ?? 0.65)) * escInset;
    if (abajoSolo) w = Math.min(colR.w, P.h / 0.62);
    const h = w * 0.62;
    dibujarInset(ctx, { x: abajoSolo ? P.x + P.w - w : colR.x, y: yR, w, h }, u, g, o, prep);
    yR += h + ESPACIO.bloques * u;
  }
  let y = lateral ? yR : P.y;
  if (abajoSolo) { colR = colL; yR = P.y; }
  const limite = P.y + P.h;

  // Notas (abajo de la columna derecha / del panel lateral): se miden primero para reservar espacio
  const fs = 1.6 * u;
  ctx.font = fuente(fs, 400);
  const notas = o.elementos.notas ? notasTexto(g, o, prep) : [];
  const lineasNotas = [];
  for (const [t, negrita] of notas) {
    ctx.font = fuente(negrita ? fs * 1.15 : fs, negrita ? 700 : 400);
    for (const l of envolver(ctx, t, colR.w)) lineasNotas.push([l, negrita]);
    lineasNotas.push(["", false, true]);
  }
  const altoLinea = (l) => (l[2] ? fs * 0.55 : fs * 1.35) * ESC_T;
  const altoNotas = lineasNotas.reduce((t, l) => t + altoLinea(l), 0);
  const limiteLeyenda = lateral ? limite - altoNotas - (altoNotas ? sep("notas", u) : 0) : limite;

  if (o.elementos.leyenda && conLeyenda) completo = dibujarLeyenda(ctx, colL, y, limiteLeyenda, u, g, o, prep, lateral ? (colL.w > 30 * u ? 2 : 1) : 3).completo;

  if (lineasNotas.length) {
    let yn = lateral ? limite - altoNotas : yR;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const ln of lineasNotas) {
      const [l, negrita] = ln;
      ctx.font = fuente(negrita ? fs * 1.15 : fs, negrita ? 700 : 400);
      ctx.fillStyle = negrita ? "#111827" : "#374151";
      if (l && yn + fs * ESC_T > limite) { completo = false; break; }
      if (l) ctx.fillText(l, colR.x, yn);
      yn += altoLinea(ln);
    }
  }
  return { completo };
}

/* Leyenda en una columna (x, w) desde y hasta limite; devuelve la altura final */
function dibujarLeyenda(ctx, colL, y, limiteLeyenda, u, g, o, prep, maxCols) {
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = fuenteT(3.4 * u, 800);
  ctx.fillStyle = COLOR_T;
  if (o.tituloLeyenda !== "") { ctx.fillText(o.tituloLeyenda ?? "Leyenda", colL.x, y); y += 3.4 * u * ESC_T + sep("tituloLeyenda", u); }
  const secciones = seccionesLeyenda(g, o, prep, true);
  const fl = 2 * u, paso = 3.1 * u * ESC_T, cuadro = 2.3 * u * Math.min(ESC_T, 1.2);
  // Reparto de una sección en c columnas: cada texto usa los renglones que necesite
  const repartir = (items, c) => {
    const ancho = colL.w / c, porCol = Math.ceil(items.length / c), pos = [];
    let alto = 0, yy = 0;
    ctx.font = fuente(fl, 400);
    items.forEach((it, i) => {
      if (i % porCol === 0) yy = 0;
      const sangria = it.sinMarca ? 0 : cuadro * (it.gradiente ? 2.4 : 1) + u;
      const lineas = envolver(ctx, it.texto, ancho - sangria - ESPACIO.columnas * u);
      if (c > 1 && lineas.some((l) => ctx.measureText(l).width > ancho - sangria - ESPACIO.columnas * u)) alto = Infinity; // una palabra no cabe: esta división no sirve
      pos.push({ it, dx: Math.floor(i / porCol) * ancho, dy: yy, sangria, lineas });
      yy += paso + (lineas.length - 1) * fl * 1.2 * ESC_T;
      alto = Math.max(alto, yy);
    });
    return { pos, alto };
  };
  const altoTam = (s) => Math.max(paso, s.tamanos[0].r * 2 * u);
  const altoTitulo = (s) => { ctx.font = fuente(fl * 1.12, 700); return envolver(ctx, s.titulo, colL.w).length * fl * 1.4 * ESC_T + sep("rotulo", u); };
  // ¿cabe todo en una columna? si no, las secciones largas usan las columnas disponibles
  const unaCol = secciones.reduce((t, s) => t + altoTitulo(s) + (s.tamanos ? altoTam(s) : repartir(s.items, 1).alto) + sep("apartados", u), 0) <= limiteLeyenda - y + sep("apartados", u);
  let completo = true;
  for (const s of secciones) {
    const titulo = altoTitulo(s);
    if (y + titulo + (s.tamanos ? altoTam(s) : paso) > limiteLeyenda) { completo = false; break; }
    ctx.font = fuente(fl * 1.12, 700);
    ctx.fillStyle = "#1f2937";
    ctx.textBaseline = "top";
    for (const l of envolver(ctx, s.titulo, colL.w)) { ctx.fillText(l, colL.x, y); y += fl * 1.4 * ESC_T; }
    y += sep("rotulo", u);
    if (s.tamanos) { // círculos a la misma escala que en el mapa, de mayor a menor
      const alto = altoTam(s);
      let x = colL.x;
      ctx.font = fuente(fl, 400); ctx.textBaseline = "middle"; ctx.textAlign = "left";
      for (const t of s.tamanos) {
        const r = t.r * u;
        ctx.beginPath(); ctx.arc(x + r, y + alto / 2, r, 0, Math.PI * 2); ctx.fillStyle = "#9ca3af"; ctx.fill();
        ctx.fillStyle = "#1f2937"; ctx.fillText(t.texto, x + 2 * r + 0.7 * u, y + alto / 2);
        x += 2 * r + ctx.measureText(t.texto).width + 2.4 * u;
      }
      ctx.textBaseline = "top";
      y += alto + sep("apartados", u);
      continue;
    }
    // las columnas necesarias, o ninguna de más si no ahorran espacio
    const espacio = limiteLeyenda - y;
    let items = s.items, mejor = repartir(items, unaCol || items.length <= 3 ? 1 : maxCols);
    if (mejor.alto === Infinity) mejor = repartir(items, 1);
    for (let c = 1; c <= maxCols && mejor.alto > espacio; c++) { const k = repartir(items, c); if (k.alto < mejor.alto) mejor = k; }
    if (mejor.alto > espacio + 0.6 * u) { // último recurso: resumir
      completo = false;
      if (ctx.bastaSaber === true) break;
      for (let n = s.items.length - 1; n > 0; n--) { items = [...s.items.slice(0, n), { texto: `y ${s.items.length - n} más`, sinMarca: true }]; mejor = repartir(items, maxCols); if (mejor.alto === Infinity) mejor = repartir(items, 1); if (mejor.alto <= espacio) break; }
    }
    for (const { it, dx, dy, sangria, lineas } of mejor.pos) {
      const cx = colL.x + dx, cy = y + dy;
      if (!it.sinMarca) dibujarMarca(ctx, it, cx, cy, cuadro, u);
      ctx.font = fuente(fl, 400);
      ctx.fillStyle = "#1f2937";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      lineas.forEach((l, k) => ctx.fillText(l, cx + sangria, cy + cuadro / 2 + k * fl * 1.2 * ESC_T));
      ctx.textBaseline = "top";
    }
    y += mejor.alto + sep("apartados", u);
  }
  return { y, completo };
}

/* Contexto que solo mide (para calcular la altura de la leyenda antes de dibujarla) */
function medidor(real, basta = false) {
  const st = { font: real.font, bastaSaber: basta }; // basta: solo interesa si cabe, no cómo se resumiría
  return new Proxy({}, {
    get(_, k) {
      if (k === "measureText") return (t) => { const f = real.font; real.font = st.font; const r = real.measureText(t); real.font = f; return r; };
      if (k in st) return st[k];
      return () => {};
    },
    set(_, k, v) { st[k] = v; return true; },
  });
}

/* Caja de la leyenda dentro del mapa y escala de texto con la que cabe completa */
function cajaLeyenda(ctx, R, u, g, o, prep) {
  const w = Math.min(Math.max(R.w * 0.34, 36 * u), R.w * 0.6), pad = 1.6 * u;
  const base = ESC_T;
  let alto = 0, esc = base;
  for (const f of [1, 0.92, 0.85, 0.78, 0.7, 0.64]) {
    ESC_T = base * f;
    const r = dibujarLeyenda(medidor(ctx), { x: 0, w: w - 2 * pad }, 0, R.h * 0.7, u, g, o, prep, 1);
    alto = r.y + pad; esc = ESC_T;
    if (r.completo) break;
  }
  ESC_T = base;
  const h = Math.min(alto + pad, R.h - 2 * u);
  const pos = o.posLeyenda;
  const x = pos.endsWith("izq") ? R.x + 1.2 * u : R.x + R.w - w - 1.2 * u;
  const y = pos.startsWith("sup") ? R.y + 1.2 * u : R.y + R.h - h - 1.2 * u;
  return { x, y, w, h, pad, esc };
}
function dibujarLeyendaEnMapa(ctx, R, u, g, o, prep) {
  const { x, y, w, h, pad, esc } = cajaLeyenda(ctx, R, u, g, o, prep);
  const base = ESC_T;
  ESC_T = esc;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#d1d5db"; ctx.lineWidth = 0.1 * u; ctx.strokeRect(x, y, w, h);
  dibujarLeyenda(ctx, { x: x + pad, w: w - 2 * pad }, y + pad, y + h - pad * 0.5, u, g, o, prep, 1);
  ctx.restore();
  ESC_T = base;
}

function dibujarMarca(ctx, it, x, y, s, u) {
  if (it.caseta) {
    const r = s * 0.36, cx = x + s / 2, cy = y + s / 2;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    ctx.strokeStyle = CASETA; ctx.lineWidth = r * 0.28; ctx.strokeRect(cx - r, cy - r, 2 * r, 2 * r);
    if (it.caseta === "$") { ctx.font = `800 ${r * 1.45}px ${FAM_X}`; ctx.fillStyle = CASETA; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("$", cx, cy + r * 0.06); ctx.textAlign = "left"; }
    return;
  }
  if (it.linea) {
    ctx.beginPath(); ctx.moveTo(x, y + s / 2); ctx.lineTo(x + s * 1.15, y + s / 2);
    ctx.lineCap = "round";
    if (it.casco) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = it.grosor * 1.8; ctx.stroke(); }
    ctx.strokeStyle = it.linea; ctx.lineWidth = it.grosor; ctx.stroke();
    return;
  }
  if (it.gradiente) {
    const n = it.gradiente.length, cw = (s * 2.4) / n;
    it.gradiente.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x + i * cw, y + s * 0.15, cw + 0.3, s * 0.7); });
    return;
  }
  if (it.cruz) {
    const cx = x + s / 2, cy = y + s / 2, a = s * 0.36, b = a * 0.38;
    ctx.beginPath();
    ctx.moveTo(cx - b, cy - a); ctx.lineTo(cx + b, cy - a); ctx.lineTo(cx + b, cy - b); ctx.lineTo(cx + a, cy - b); ctx.lineTo(cx + a, cy + b); ctx.lineTo(cx + b, cy + b);
    ctx.lineTo(cx + b, cy + a); ctx.lineTo(cx - b, cy + a); ctx.lineTo(cx - b, cy + b); ctx.lineTo(cx - a, cy + b); ctx.lineTo(cx - a, cy - b); ctx.lineTo(cx - b, cy - b); ctx.closePath();
    ctx.fillStyle = it.cruz; ctx.fill();
    return;
  }
  if (it.punto) {
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = it.punto; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.1 * u; ctx.stroke();
    return;
  }
  if (it.alpha != null) {
    ctx.globalAlpha = it.alpha; ctx.fillStyle = it.color; ctx.fillRect(x, y + s * 0.1, s * 1.15, s * 0.8); ctx.globalAlpha = 1;
    return;
  }
  if (it.forma != null) {
    ctx.beginPath();
    const r = s * 0.34;
    trazarForma(ctx, it.forma, x + s / 2, y + s / 2, it.forma === 0 ? r : r * 0.92);
    ctx.fillStyle = it.color; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.12 * u; ctx.stroke();
    return;
  }
  if (it.numero != null) {
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = it.color; ctx.fill();
    ctx.font = fuente(s * 0.6, 800); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = esOscuro(it.color) ? "#ffffff" : "#111827";
    ctx.fillText(String(it.numero), x + s / 2, y + s / 2 + s * 0.03);
    ctx.textAlign = "left";
    return;
  }
  ctx.fillStyle = it.color;
  ctx.fillRect(x, y + s * 0.1, s * 1.15, s * 0.8);
  if (it.borde) { ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 0.1 * u; ctx.strokeRect(x, y + s * 0.1, s * 1.15, s * 0.8); }
  if (it.num) {
    ctx.font = `800 ${s * 0.6}px ${FAM_X}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = esOscuro(it.color) ? "#ffffff" : "#111827";
    ctx.fillText(String(it.num), x + s * 0.575, y + s * 0.52);
    ctx.textAlign = "left";
  }
}

export function seccionesLeyenda(g, o, prep, conTextos = false) {
  const sec = [];
  if (prep.leyendaMun.length) sec.push({ titulo: prep.tituloMun, items: prep.leyendaMun });
  const u = 1;
  const extra = [];
  if (prep.segJur && o.contornoJur?.ver) extra.push({ linea: o.contornoJur.color || "#111827", grosor: Math.max(1, (o.contornoJur.grosor || 3) * 0.6), texto: "Límite de jurisdicción sanitaria" });
  if (o.ref) {
    const mz = g.marco || {};
    if (mz.loc && o.ref.locPoligonos === "urbanas") extra.push({ color: "#7c6f64", alpha: 0.6, texto: "Localidades urbanas" });
    if (mz.loc && o.ref.locPoligonos === "todas") { extra.push({ color: "#7c6f64", alpha: 0.6, texto: "Localidades urbanas" }); extra.push({ color: "#a8998a", alpha: 0.45, texto: "Localidades rurales amanzanadas" }); }
    if (mz.rur && o.ref.rurales) extra.push({ punto: "#57534e", texto: "Localidades rurales (puntuales)" });
    if (mz.ageb && o.ref.ageb && o.ref.ageb !== "no") extra.push({ linea: "#6b7280", grosor: 1, texto: o.ref.ageb === "urbanas" ? "AGEB urbanas" : "AGEB urbanas y rurales" });
    if (mz.loc && o.ref.localidades) extra.push({ punto: "#111827", texto: "Localidades principales" });
    const d = o.det || {};
    if (mz.det) {
      if (d.manzanas && d.manzanas !== "no") extra.push({ color: "#d6cdbf", texto: "Manzanas" });
      if (d.calles && d.calles !== "no") extra.push({ linea: "#7a6e63", grosor: 2, texto: d.calles === "todas" ? "Calles y vialidades principales" : "Vialidades principales" });
      if (d.ferreas) extra.push({ linea: "#1f2937", grosor: 1.5, texto: "Vías férreas" });
      if (d.agua) extra.push({ linea: "#6fa8d0", grosor: 2, texto: "Corrientes y cuerpos de agua (INEGI)" });
    }
  }
  if (g.ref && o.ref) {
    if (o.ref.agua) extra.push({ linea: "#7fb3d5", grosor: 2.5, texto: "Ríos y cuerpos de agua" });
  }
  // solo los tipos de vía que de verdad aparecen en el encuadre
  const clasesVia = new Set(viasVisibles(g, o, aplicarVista(prep.bbox, o.vista), prep.nacional).map((v) => v.clase));
  const itemsVia = [0, 1, 2, 3, 5].filter((c) => clasesVia.has(c)).map((c) => ({ linea: VIAS[c][0], grosor: Math.max(1.2, VIAS[c][1] * 11), texto: VIAS[c][2] }));
  if (o.ref?.casetas && g.casetas) itemsVia.push({ caseta: prep.nacional ? "□" : "$", texto: "Caseta de cobro" });
  if (itemsVia.length) sec.push({ titulo: "Red Nacional de Caminos", items: itemsVia });
  if (prep.saludComp) {
    if (o.det.salud === "comparar") {
      const sin = prep.saludComp.filter((x) => !x.con).length;
      sec.push({ titulo: `Servicios de salud del Marco Geoestadístico (${fmtN(prep.saludComp.length)})`, items: [
        { cruz: "#15803d", texto: `Con unidad CLUES a ${o.det.radio || 300} m o menos (${fmtN(prep.saludComp.length - sin)})` },
        { cruz: "#dc2626", texto: `Sin unidad CLUES cercana (${fmtN(sin)})` },
      ] });
    } else extra.push({ cruz: "#7c3aed", texto: `Servicios de salud del Marco Geoestadístico (${fmtN(prep.saludComp.length)})` });
  }
  if (o.calor?.ver && prep.puntos.length) extra.push({ gradiente: rampa(paletaSec(o.calor.paleta || "ylorrd").c, 6).slice(1), texto: "Densidad de unidades (baja → alta)" });
  if (o.cobertura?.ver) extra.push({ color: o.cobertura.color || "#0284c7", alpha: Math.max(0.25, o.cobertura.opacidad ?? 0.3), texto: `A ${o.cobertura.km} km o menos de ${o.cobertura.de === "seleccion" ? "un establecimiento de interés" : o.cobertura.de === "nivel23" ? "una unidad de 2.º o 3.er nivel" : "una unidad"}` });
  void u;
  if (extra.length) sec.push({ titulo: "Otras capas", items: extra });
  if (o.puntos.ver && prep.puntos.length) {
    const n = (f) => fmtN(prep.puntos.filter(f).length);
    if (o.puntos.color === "nivel") {
      sec.push({
        titulo: "Establecimientos por nivel de atención",
        items: ["PRIMER NIVEL", "SEGUNDO NIVEL", "TERCER NIVEL"]
          .map((nv, i) => ({ nv, i, c: prep.puntos.filter((p) => p["NIVEL ATENCION"] === nv).length }))
          .filter((x) => x.c)
          .map(({ nv, i, c }) => ({ color: NIVEL_COLOR[nv], forma: o.puntos.formas && !prep.valorPunto ? i : 0, texto: `${titleCase(nv)} (${fmtN(c)})` })),
      });
    } else if (o.puntos.color === "institucion") {
      const cuenta = new Map();
      for (const p of prep.puntos) { const s = instInfo(p["NOMBRE DE LA INSTITUCION"]).sigla; cuenta.set(s, (cuenta.get(s) || 0) + 1); }
      sec.push({
        titulo: "Establecimientos por institución",
        items: [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([s, c]) => ({ color: INST_COLOR[s] || "#6B7280", forma: 0, texto: `${s} (${fmtN(c)})` })),
      });
    } else {
      sec.push({ titulo: "Establecimientos de salud", items: [{ color: o.puntos.colorUnico, forma: 0, texto: `Unidades en operación (${n(() => true)})` }] });
    }
  }
  if (o.puntos.ver && prep.valorPunto && prep.puntos.length) {
    const m = prep.maxPunto, vs = [...new Set([m, redondo(m / 3), redondo(m / 15)])].filter((v) => v >= 1);
    sec.push({ titulo: `${g.recPuntos.nombre} por unidad`, items: [], tamanos: vs.map((v) => ({ r: radioRecurso(o, prep, v), texto: fmtN(v) })) });
  }
  if (g.seleccion.length) {
    sec.push({
      titulo: "Establecimientos de interés",
      items: g.seleccion.map((p, i) => ({
        color: o.colorSel,
        numero: o.etiquetaSel === "numero" ? i + 1 : null,
        forma: o.etiquetaSel === "numero" ? null : 0,
        texto: `${titleCase(p["NOMBRE DE LA UNIDAD"])} · ${p.CLUES}`,
      })),
    });
  }
  if (!conTextos || !o.textosLeyenda) return sec;
  const tx = (t) => (o.textosLeyenda[t] != null && o.textosLeyenda[t] !== "" ? o.textosLeyenda[t] : t);
  return sec.map((s) => ({ ...s, titulo: tx(s.titulo), items: s.items.map((it) => ({ ...it, texto: tx(it.texto) })) }));
}

/* Radio (en unidades del lienzo) de un punto cuyo tamaño depende de un recurso: el área es proporcional a la cantidad */
const radioRecurso = (o, prep, v) => Math.max(0.28, tamPuntos(o, prep.puntos.length, prep) * 0.24 * Math.sqrt(v / prep.maxPunto));
const redondo = (x) => { const p = 10 ** Math.floor(Math.log10(x)), k = x / p; return (k >= 5 ? 5 : k >= 2 ? 2 : 1) * p; };
/* Tamaño de los puntos: el elegido o, en automático, mayor cuanto menos unidades hay */
export const tamPuntos = (o, n, prep) => o.puntos.tam ?? (prep?.valorPunto ? (n > 600 ? 8 : n > 150 ? 11 : 13) : null) ?? (n > 15000 ? 1.5 : n > 5000 ? 2.5 : n > 1500 ? 3 : n > 300 ? 4.5 : n > 60 ? 6 : 8);

function notasTexto(g, o, prep) {
  const out = [], conTasa = o.municipios === "concentracion" && !!g.tasa;
  const recursos = (o.municipios === "concentracion" && g.med?.rec) || prep.valorPunto;
  const ents = [...new Set(prep.munsEstudio.map((f) => nomEnt(f.properties.ent)))].sort((a, b) => a.localeCompare(b, "es"));
  const nMun = `${fmtN(prep.munsEstudio.length)} municipio${prep.munsEstudio.length === 1 ? "" : "s"}`;
  out.push([`Área de estudio: ${prep.nacional ? "República Mexicana" : `${ents.length === 1 ? ents[0] : `${ents.length} entidades`} · ${nMun}`}`, true]);
  const sinUbic = g.unidades.filter((x) => x.LATITUD == null).length;
  out.push([`Establecimientos mostrados: ${fmtN(prep.puntos.length)}${o.soloSeleccion ? "" : prep.valorPunto ? ` con ${g.recPuntos.id === "enf" ? "personal de enfermería" : g.recPuntos.varios}, de ${fmtN(g.unidades.length)}` : sinUbic ? ` (${fmtN(sinUbic)} sin ubicación confiable)` : ""}`, false]);
  const otroMun = prep.puntos.filter((u) => u._calidad === 1).length;
  if (otroMun && (o.puntos.ver || o.cobertura?.ver)) out.push([`${otroMun === 1 ? "1 unidad tiene" : `${fmtN(otroMun)} unidades tienen`} su coordenada en un municipio distinto al registrado.`, false]);
  const aprox = conTasa ? prep.munsEstudio.filter((f) => prep.conteo.get(f.properties.key) && g.tasa.aprox.has(f.properties.key)).length : 0;
  if (conTasa && (g.tasa.hospitales || g.tasa.der)) out.push([g.tasa.hospitales ? "Hospitales: establecimientos registrados como «de hospitalización»." : "Derechohabientes: personas que declararon estar afiliadas a la institución.", false]);
  const programa = conTasa ? g.unidades.filter(g.tasa.programa).length : 0;
  if (programa) out.push([`La tasa no cuenta ${fmtN(programa)} ${programa === 1 ? "unidad" : "unidades"} rurales, brigadas y móviles del IMSS (antes programa IMSS-Bienestar), que atienden sobre todo a personas sin seguridad social.`, false]);
  if (conTasa && g.tasa.der?.id === "issste") out.push(["Los derechohabientes incluyen a los de institutos estatales de seguridad social (por ejemplo, ISSEMYM).", false]);
  if (recursos) out.push([`Recursos al cierre de 2025: solo los reportan las instituciones públicas (${fmtN(g.unidades.filter((x) => filaDe(x) !== undefined).length)} de las ${fmtN(g.unidades.length)} unidades del mapa).`, false]);
  if (aprox) out.push([`En ${fmtN(aprox)} municipio${aprox === 1 ? "" : "s"}, ${g.tasa?.der ? "el número de derechohabientes" : "la población"} es una estimación de menor precisión (CV de 15% o más).`, false]);
  if (!prep.nacional && ents.length > 1 && ents.length <= 12) out.push([`Entidades: ${ents.join(", ")}`, false]);
  if (g.filtrosTexto && !(o.subtitulo || "").includes(g.filtrosTexto)) out.push([`Filtros: ${g.filtrosTexto}`, false]);
  if (o.notas) out.push([o.notas, false]);
  const ne = `${viasVisibles(g, o, aplicarVista(prep.bbox, o.vista), prep.nacional).length || (o.ref?.casetas && g.casetas) ? "; INEGI, SICT e IMT, Red Nacional de Caminos 2026" : ""}${o.ref?.agua ? "; Natural Earth (ríos y lagos)" : ""}${o.elementos.paises !== false && g.paises ? "; © colaboradores de OpenStreetMap (países vecinos)" : ""}`;
  if (prep.saludComp && o.det.salud === "comparar") out.push([`Comparación: servicios de salud del Marco Geoestadístico contra unidades CLUES del filtro, a ${o.det.radio || 300} m en línea recta.`, false]);
  out.push([`Fuente: DGIS, Catálogo CLUES (corte ${g.corte})${recursos ? ", y Recursos en Salud, cierre 2025" : ""}; INEGI, Marco Geoestadístico Integrado${conTasa ? (g.tasa.der ? " y población afiliada" : " y población") : ""}, Encuesta Intercensal 2025${ne}. SRC: EPSG:4326 – WGS 84.`, false]);
  return out;
}

export { C };
