/* Recursos en Salud, cierre 2025 (DGIS): camas, consultorios, personal, equipo y servicios de cada unidad pública.
   Los datos no dependen del catálogo CLUES: se enlazan por clave, así siguen sirviendo al cargar un catálogo nuevo.
   null = la unidad no reporta ese dato (nunca se muestra como cero). */
import { blob, gunzipB64 } from "./datos";

let _promesa = null, _detalle = null;
export let R = null; // recursos ya cargados; null mientras tanto
export const cargarRecursos = () =>
  (_promesa ??= gunzipB64(blob("d-rec")).then((D) => {
    const fila = new Map(D.clues.map((c, i) => [c, i]));
    for (const [nueva, vieja] of Object.entries(D.eq)) fila.set(nueva, fila.get(vieja)); // unidades que cambiaron de clave
    const bit = Object.fromEntries(D.areas.map((a, b) => [a, 1 << b]));
    return (R = { corte: D.corte, fila, eq: D.eq, n: D.n, si: D.si, nd: D.nd, bit });
  }).catch((e) => { _promesa = null; throw e; }));

/* Renglón de recursos de la unidad (undefined si no reporta) y valor de un recurso (null si no hay dato) */
export const filaDe = (u) => {
  if (!R) return undefined;
  const f = (u._fr ??= R.fila.get(u.CLUES) ?? -1); // se recuerda en la unidad: se consulta miles de veces
  return f < 0 ? undefined : f;
};
export const valorDe = (id, i) => { const v = i === undefined ? -1 : R.n[id][i]; return v < 0 ? null : v; };
export const recursoDe = (u, id) => valorDe(id, filaDe(u));
export const areaDe = (a, i) => (i === undefined || R.nd[i] & R.bit[a] ? null : (R.si[i] & R.bit[a]) !== 0);

/* Desglose por especialidad de una unidad: grupo → [[nombre, cantidad], …] de mayor a menor */
export async function desgloseDe(i) {
  const D = await (_detalle ??= gunzipB64(blob("d-rec-det")).catch((e) => { _detalle = null; throw e; }));
  const plano = D.grupos.flatMap(([g, ns]) => ns.map((n) => [g, n]));
  const out = {}, f = D.d[i];
  for (let k = 0, j = 0; k < f.length; k += 2) { j += f[k]; const [g, n] = plano[j]; (out[g] ??= []).push([n, f[k + 1]]); }
  for (const g in out) out[g].sort((a, b) => b[1] - a[1]);
  return out;
}

/* Recursos que se pueden comparar. por: a cuántas personas se refiere su tasa. Camas, médicos y enfermería por mil, y equipo
   por millón, son las medidas de la OCDE; lo demás va por 100 mil, como en los reportes de la Secretaría de Salud. */
export const RECURSOS = [
  { id: "camas", grupo: "Infraestructura", nombre: "Camas de hospital", uno: "cama", varios: "camas", por: 1e3 },
  { id: "cons", grupo: "Infraestructura", nombre: "Consultorios", uno: "consultorio", varios: "consultorios", por: 1e3 },
  { id: "quir", grupo: "Infraestructura", nombre: "Quirófanos", uno: "quirófano", varios: "quirófanos", por: 1e5 },
  { id: "camasUci", grupo: "Infraestructura", nombre: "Camas de cuidados intensivos", uno: "cama de cuidados intensivos", varios: "camas de cuidados intensivos", por: 1e5 },
  { id: "amb", grupo: "Infraestructura", nombre: "Ambulancias", uno: "ambulancia", varios: "ambulancias", por: 1e5 },
  { id: "med", grupo: "Personal", nombre: "Médicos", uno: "médico", varios: "médicos", por: 1e3 },
  { id: "enf", grupo: "Personal", nombre: "Personal de enfermería", uno: "persona de enfermería", varios: "de enfermería", por: 1e3 },
  { id: "odo", grupo: "Personal", nombre: "Odontólogos", uno: "odontólogo", varios: "odontólogos", por: 1e5 },
  { id: "tac", grupo: "Equipo", nombre: "Tomógrafos", uno: "tomógrafo", varios: "tomógrafos", por: 1e6 },
  { id: "rm", grupo: "Equipo", nombre: "Equipos de resonancia magnética", uno: "equipo de resonancia", varios: "equipos de resonancia", por: 1e6 },
  { id: "mast", grupo: "Equipo", nombre: "Mastógrafos", uno: "mastógrafo", varios: "mastógrafos", por: 1e6 },
  { id: "acel", grupo: "Equipo", nombre: "Aceleradores lineales", uno: "acelerador lineal", varios: "aceleradores lineales", por: 1e6 },
  { id: "us", grupo: "Equipo", nombre: "Equipos de ultrasonido", uno: "ultrasonido", varios: "ultrasonidos", por: 1e5 },
  { id: "hemo", grupo: "Equipo", nombre: "Equipos de hemodiálisis", uno: "equipo de hemodiálisis", varios: "equipos de hemodiálisis", por: 1e5 },
  { id: "incub", grupo: "Equipo", nombre: "Incubadoras", uno: "incubadora", varios: "incubadoras", por: 1e5 },
];
export const recursoPorId = (id) => RECURSOS.find((r) => r.id === id) || null;
export const GRUPOS_RECURSO = ["Infraestructura", "Personal", "Equipo"];
/* Los cuatro que resumen a una unidad (popup, tarjeta, ficha y resumen) */
export const PRINCIPALES = [["camas", "Camas", "camas"], ["cons", "Consultorios", "consultorios"], ["med", "Médicos", "médicos"], ["enf", "Enfermería", "de enfermería"]];

/* Con qué cuenta una unidad: true, false o null (sin dato). Cuenta el área declarada o, si aplica, el equipo registrado */
const oAlguno = (area, id) => (i) => { const a = areaDe(area, i), n = valorDe(id, i); return a || n > 0 ? true : a === null && n === null ? null : false; };
const tiene = (id) => (i) => { const n = valorDe(id, i); return n === null ? null : n > 0; };
const area = (a) => (i) => areaDe(a, i);
export const SERVICIOS = [
  ["urg", "Urgencias", "Atención", area("urg")],
  ["hosp", "Hospitalización", "Atención", oAlguno("hosp", "camas")],
  ["quir", "Quirófano", "Atención", tiene("quir")],
  ["toco", "Atención de partos", "Atención", oAlguno("toco", "expul")],
  ["neo", "Neonatología y cunero", "Atención", area("neo")],
  ["uci", "Cuidados intensivos", "Atención", oAlguno("uci", "camasUci")],
  ["ucin", "Cuidados intensivos neonatales", "Atención", area("ucin")],
  ["rehab", "Rehabilitación", "Atención", area("rehab")],
  ["cirAmb", "Cirugía ambulatoria", "Atención", area("cirAmb")],
  ["dialisis", "Hemodiálisis", "Atención", oAlguno("dialisis", "hemo")],
  ["quimio", "Quimioterapia", "Atención", area("quimio")],
  ["radio", "Radioterapia", "Atención", oAlguno("radio", "acel")],
  ["quem", "Unidad de quemados", "Atención", area("quem")],
  ["tac", "Tomógrafo", "Diagnóstico y equipo", tiene("tac")],
  ["rm", "Resonancia magnética", "Diagnóstico y equipo", tiene("rm")],
  ["mast", "Mastógrafo", "Diagnóstico y equipo", tiene("mast")],
  ["us", "Ultrasonido", "Diagnóstico y equipo", tiene("us")],
  ["ecg", "Electrocardiógrafo", "Diagnóstico y equipo", tiene("ecg")],
  ["incub", "Incubadora", "Diagnóstico y equipo", tiene("incub")],
  ["lab", "Laboratorio clínico", "Diagnóstico y equipo", area("lab")],
  ["sangre", "Banco de sangre", "Diagnóstico y equipo", area("sangre")],
  ["amb", "Ambulancia", "Diagnóstico y equipo", tiene("amb")],
  ["ece", "Expediente electrónico", "Conexión y servicios básicos", area("ece")],
  ["telemed", "Telemedicina", "Conexión y servicios básicos", area("telemed")],
  ["internet", "Internet", "Conexión y servicios básicos", area("internet")],
  ["agua", "Agua potable", "Conexión y servicios básicos", area("agua")],
  ["drenaje", "Drenaje", "Conexión y servicios básicos", area("drenaje")],
].map(([id, nombre, grupo, fn]) => ({ id, nombre, grupo, fn }));
export const servicioPorId = (id) => SERVICIOS.find((s) => s.id === id);

/* Filtro de recursos: min = { camas: 30, … }, con = { tac: 1 (con) | -1 (sin) }. «Sin» exige que la unidad lo haya reportado */
export const RECURSOS_FILTRO = ["camas", "cons", "quir", "med", "enf"];
export const PASOS = { camas: [0, 1, 10, 30, 60, 100, 200, 300, 500], cons: [0, 1, 2, 3, 5, 10, 20, 30, 50, 100], quir: [0, 1, 2, 3, 4, 6, 8, 12, 16], med: [0, 1, 2, 5, 10, 25, 50, 100, 200, 400], enf: [0, 1, 2, 5, 10, 25, 50, 100, 200, 400, 800] };
export const SIN_FILTRO_RECURSOS = { min: {}, con: {} };
export const nFiltroRecursos = (f) => Object.values(f.min).filter(Boolean).length + Object.values(f.con).filter(Boolean).length;
export const textoMin = (id, v) => { const r = recursoPorId(id); return id === "enf" ? `${v} o más de enfermería` : `${v} ${v === 1 ? r.uno : r.varios} o más`; };
export function pasaRecursos(f) {
  const min = Object.entries(f.min).filter(([, v]) => v > 0), con = Object.entries(f.con).filter(([, v]) => v).map(([id, v]) => [servicioPorId(id).fn, v > 0]);
  if ((!min.length && !con.length) || !R) return null;
  return (u) => {
    const i = filaDe(u);
    return i !== undefined && min.every(([id, v]) => R.n[id][i] >= v) && con.every(([fn, v]) => fn(i) === v);
  };
}

/* Suma de un recurso en un grupo de unidades: { n: total, con: unidades que lo reportan } */
export function sumar(us, id) {
  let n = 0, con = 0;
  for (const u of us) { const v = recursoDe(u, id); if (v !== null) { n += v; con++; } }
  return { n, con };
}
