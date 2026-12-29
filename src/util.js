/* ------------------------------------------------------------------ */
/* 2. UTILIDADES                                                       */
/* ------------------------------------------------------------------ */
// Fórmula de Haversine: distancia en km sobre la superficie terrestre
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0088;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export const fmtKm = (km) => (km < 1 ? `${Math.round(km * 1000).toLocaleString("es-MX")} m` : `${km.toLocaleString("es-MX", { maximumFractionDigits: km < 10 ? 2 : 1 })} km`);
export const fmtN = (n) => n.toLocaleString("es-MX");
/* Nombres legibles a partir de MAYÚSCULAS: conserva siglas y numerales, deja en minúscula las preposiciones
   y repone los acentos que el catálogo omite en entidades e instituciones */
const SIGLAS = new Set("umf umfh umaps umaa umae umm hgz hgzmf hgr hgrmf hgs hgsz hgsmf hgo hgp caf mcaf cmf cmn cmct uneme uma capa capasits ceaps cessa crit imss issste issemym isssteson ssa dif cij pemex sedena semar inegi unam ipn vih sida sc sapi cv rl clues ii iii iv vi vii viii ix xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii".split(" "));
const MENORES = new Set("de del y e en a al con para por".split(" "));
// palabras de lugares e instituciones que el INEGI escribe con acento (nombres del Marco Geoestadístico)
const ACENTOS = Object.fromEntries(`médica clínica cirugía acámbaro agustín alejandría alemán alpatláhuac américas andrés anáhuac apatzingán ascensión bahía barragán bartolomé benemérito benjamín benítez bolívar bácum bárbara café camarón cancún
  capitán carbón castrejón catalán chocholá ciénega colón comitán copándaro cosalá cristóbal cuauhtémoc cuitláhuac cárdenas córdoba córdova damián domínguez díaz elías enríquez espíritu farías
  fernández fiscalía fortín galván garcía gonzález gutiérrez guzmán gómez huehuetán huépac inés ixtacomitán jerónimo jesús jicayán jiménez joaquín josé julián juárez león limón lucía lázaro
  lópez magón marqués martín martínez maría marín matías mazatán maíz medellín misión murguía mártires médicos méndez mérida méxico múgica nezahualcóyotl nicolás obregón ordóñez pabellón
  paraíso parácuaro pesquería petróleos peñón pinzón potosí procuraduría purísima pátzcuaro pénjamo pérez queréndaro querétaro quintín ramírez rayón república rincón rodríguez román ríos
  sebastián secretaría serdán simón suárez sánchez súchil tamuín tarímbaro tecomán tecámac terán tizapán tomás tonalá torreón túxpam unión valdés villagrán volcán vázquez xicohténcatl
  xicoténcatl yajalón yucatán yurécuaro zitácuaro zoquiápam zúñiga álamo álamos álvarez álvaro ángel ángeles ánimas ávila ñumí úrsulo`.split(/\s+/).map((w) => [w.normalize("NFD").replace(/[\u0300-\u0302\u0304-\u036f]/g, "").normalize("NFC"), w]));
const _titulos = new Map(); // memoria: los mismos nombres se piden miles de veces
export function titleCase(s) {
  if (_titulos.has(s)) return _titulos.get(s);
  let previa = "";
  const r = s.toLowerCase().replace(/[a-záéíóúñü0-9]+/g, (w, i, t) => {
    const inicio = i === 0 || /[(".«/-]$/.test(t.slice(0, i)), antes = previa;
    previa = w;
    if (SIGLAS.has(w)) return w.toUpperCase();
    if (/^['’]/.test(t.slice(i - 1)) && !/(^|\s)[od]['’]$/.test(t.slice(0, i))) return w; // apóstrofo dentro de la palabra (pero O'Horán)
    if (!inicio && t[i + w.length] !== "." && (MENORES.has(w) || (/^(la|las|los|el)$/.test(w) && /^(de|en|a|y|para|con|por)$/.test(antes)))) return w;
    const x = ACENTOS[w] || w.replace(/cion$/, "ción").replace(/(tl|ac)an$/, "$1án").replace(/^horan$/, "horán");
    return x[0].toUpperCase() + x.slice(1);
  });
  _titulos.set(s, r);
  return r;
}
export const uniqSorted = (arr) => [...new Set(arr)].sort((a, b) => a.localeCompare(b, "es"));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fold = (s = "") => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
/* Municipios que el catálogo CLUES (nov. 2026) escribe distinto del Marco Geoestadístico: nombre nuevo → nombre INEGI */
const MUN_INEGI = {
  "QUINTANA ROO||PLAYA DEL CARMEN": "QUINTANA ROO||SOLIDARIDAD", "CHIHUAHUA||VALLE DEL ROSARIO": "CHIHUAHUA||ROSARIO", "GUANAJUATO||SAN JOSE DE ITURBIDE": "GUANAJUATO||SAN JOSE ITURBIDE",
  "OAXACA||MAGDALENA APAZCO": "OAXACA||MAGDALENA APASCO", "OAXACA||HEROICA CIUDAD DE MIAHUATLAN DE PORFIRIO DIAZ": "OAXACA||MIAHUATLAN DE PORFIRIO DIAZ", "YUCATAN||TIXPEUAL": "YUCATAN||TIXPEHUAL",
};
/* "ENTIDAD||MUNICIPIO" sin acentos y con el nombre del INEGI: para cruzar el catálogo con los límites y la población */
export const claveLugar = (k) => { const f = fold(k); return MUN_INEGI[f] || f; };
export const normEntidad = (s = "") => fold(s).replace(/ DE IGNACIO DE LA LLAVE| DE OCAMPO| DE ZARAGOZA/g, "").trim();
/* Horario: grupos "1111100|08:00|16:00" (DOM..SÁB) → 7 días (lunes primero) */
export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export function parseHorario(str) {
  const porDia = DIAS.map(() => []);
  if (!str) return null;
  for (const grp of str.split(";")) {
    const [mask, ini, fin] = grp.split("|");
    if (!ini || !fin) continue;
    [...mask].forEach((b, d) => { if (b === "1") porDia[d].push([ini, fin]); });
  }
  return porDia.some((x) => x.length) ? porDia : null;
}
export const rango = ([a, b]) => (a === "00:00" && (b === "23:59" || b === "24:00") ? "24 horas" : `${a} – ${b}`);
export function abiertoAhora(porDia) {
  if (!porDia) return null;
  const now = new Date();
  const hm = now.toTimeString().slice(0, 5);
  return porDia[now.getDay()].some(([a, b]) => (a <= b ? hm >= a && hm <= b : hm >= a || hm <= b));
}

/* Entidad legible; «Estado de México» para no confundirla con el país */
export const nomEnt = (e) => (fold(e) === "MEXICO" ? "Estado de México" : titleCase(e));
/* Guardar un archivo generado: en Claude usa la capacidad "downloads" (pide confirmación); en un navegador normal, descarga directa */
export async function guardarArchivo(nombre, contenido, tipo = "text/csv") {
  try {
    const dl = window.claude?.use ? await Promise.race([window.claude.use("downloads"), new Promise((r) => setTimeout(() => r(null), 4000))]) : null;
    if (dl) { await dl.save({ filename: nombre, data: new Blob([contenido], { type: tipo }) }); return "guardado"; }
  } catch (e) {
    if (e?.code === "declined") return "cancelado";
  }
  const url = URL.createObjectURL(new Blob([contenido], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return "guardado";
}
export const csvCelda = (v) => { const t = v == null ? "" : String(v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

/* Catálogo cargado por el usuario: se guarda SOLO en este navegador (IndexedDB) */
export const idb = (modo, fn) =>
  new Promise((ok, mal) => {
    let req;
    try { req = indexedDB.open("clues-dashboard", 1); } catch (e) { mal(e); return; }
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onerror = () => mal(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("kv", modo);
      const r = fn(tx.objectStore("kv"));
      tx.oncomplete = () => ok(r?.result);
      tx.onerror = () => mal(tx.error);
    };
  });
export const idbGet = (k) => idb("readonly", (s) => s.get(k)).catch(() => null);
export const idbSet = (k, v) => idb("readwrite", (s) => s.put(v, k));
export const idbDel = (k) => idb("readwrite", (s) => s.delete(k)).catch(() => null);
