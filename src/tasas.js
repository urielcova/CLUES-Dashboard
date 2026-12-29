import { R, recursoDe, recursoPorId } from "./recursos";

/* Tasas de establecimientos y de sus recursos. Unidades de medida según el uso internacional:
   - todas las unidades: por cada 10 mil personas (OMS, densidad de establecimientos de salud)
   - hospitales: por cada millón de personas (OCDE, Health Statistics)
   - camas, médicos y enfermería: por cada mil; tomógrafos, resonancias y mastógrafos: por cada millón (OCDE)
   Todas se definen con la población total. Con una institución de seguridad social también se puede dividir
   entre sus derechohabientes (Encuesta Intercensal 2025), que es a quienes atiende. */
const IMSS = "INSTITUTO MEXICANO DEL SEGURO SOCIAL";
const ISSSTE = "INSTITUTO DE SEGURIDAD Y SERVICIOS SOCIALES DE LOS TRABAJADORES DEL ESTADO";
const ESTATALES = "SERVICIOS MEDICOS ESTATALES";
const PDM = ["PETROLEOS MEXICANOS", "SECRETARIA DE LA DEFENSA NACIONAL", "SECRETARIA DE MARINA"];

const GRUPOS = {
  imss: { nombre: "derechohabientes del IMSS", aviso: "No cuenta las unidades rurales, brigadas y móviles del antiguo programa IMSS-Bienestar (integrado al IMSS en julio de 2025), porque atienden sobre todo a personas sin seguridad social." },
  issste: { nombre: "derechohabientes del ISSSTE", aviso: "INEGI suma a los afiliados de institutos estatales como ISSEMYM o ISSSTESON. Donde existen, agrega «Servicios Médicos Estatales» al filtro de institución para contar también sus unidades." },
  pdm: { nombre: "derechohabientes de Pemex, Defensa y Marina", aviso: "INEGI reporta juntas a estas tres instituciones." },
};

/* Grupo de derechohabientes que corresponde a las instituciones elegidas, o null si no hay una población comparable */
export function grupoDerecho(selInst) {
  const s = new Set(selInst);
  const id = s.size === 1 && s.has(IMSS) ? "imss"
    : s.has(ISSSTE) && (s.size === 1 || (s.size === 2 && s.has(ESTATALES))) ? "issste"
    : s.size === 3 && PDM.every((x) => s.has(x)) ? "pdm" : null;
  return id && { id, ...GRUPOS[id] };
}
/* Qué falta en los filtros para poder usar derechohabientes */
export const pistaDerecho = (selInst) =>
  selInst.some((x) => PDM.includes(x)) ? "Para dividir entre derechohabientes, elige juntas Pemex, Defensa y Marina: INEGI las reporta en un solo dato."
    : "Para dividir entre derechohabientes, elige solo el IMSS o solo el ISSSTE en el filtro de institución.";

/* Tipologías del antiguo programa IMSS-Bienestar (IMSS-Coplamar), integrado al régimen ordinario del IMSS el 1 de julio de 2025 */
const PROGRAMA = new Set(["UNIDAD MÉDICA RURAL", "HOSPITAL RURAL", "BRIGADAS DE SALUD", "UNIDAD MEDICA MOVIL", "CENTRO DE ATENCIÓN RURAL OBSTÉTRICA"]);
export const esDelPrograma = (det) => (u) => u["NOMBRE DE LA INSTITUCION"] === IMSS && PROGRAMA.has(det.tip[det.C[2][u._i]]);
export const esHospital = (u) => /^DE HOSPITALIZACI/.test(u["NOMBRE TIPO ESTABLECIMIENTO"]);

/* Qué se cuenta: "unidades", "hospitales" o el id de un recurso (recursos.js). valor(u) es lo que suma cada unidad; null = no lo reporta */
export const ESCALA = { 1000: ["mil", "por mil"], 10000: ["10 mil", "por 10 mil"], 100000: ["100 mil", "por 100 mil"], 1000000: ["millón de", "por millón"] };
export function medida(contar) {
  const rec = recursoPorId(contar);
  if (rec) return { ...rec, rec, valor: (u) => recursoDe(u, rec.id) };
  const hosp = contar === "hospitales";
  return {
    id: hosp ? "hospitales" : "unidades", nombre: hosp ? "Hospitales" : "Unidades", uno: hosp ? "hospital" : "unidad", varios: hosp ? "hospitales" : "unidades",
    por: hosp ? 1e6 : 1e4, rec: null, valor: hosp ? (u) => (esHospital(u) ? 1 : 0) : () => 1,
  };
}

/* Reúne población, unidad de medida y cuánto suma cada unidad. null mientras falte algún dato.
   base: "habitantes" | "derecho"; det: detalles del catálogo, solo necesarios para el IMSS */
export const necesitaDetalles = (grupo, base) => base === "derecho" && grupo?.id === "imss";
export function armarTasa({ pob, grupo, base, contar, det }) {
  const der = base === "derecho" && grupo ? grupo : null, m = medida(contar);
  if (!pob || (necesitaDetalles(grupo, base) && !det) || (m.rec && !R)) return null;
  const programa = der?.id === "imss" ? esDelPrograma(det) : () => false;
  const personas = der ? der.nombre : "habitantes", [largo, corto] = ESCALA[m.por];
  return {
    ...(der ? pob.der[der.id] : pob), // mun, ent, aprox, total
    der, personas, programa, medida: m, hospitales: m.id === "hospitales", rec: m.rec,
    por: m.por,
    unidad: `por cada ${largo} ${personas}`,
    corto,
    cortoP: `${corto}${m.por === 1e6 ? " de" : ""} ${der ? "derechohabientes" : "habitantes"}`,
    que: m.nombre,
    valor: (u) => (programa(u) ? 0 : m.valor(u)),
    cuenta: (u) => !programa(u) && m.valor(u) > 0,
  };
}
