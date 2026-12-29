/* Tasas de establecimientos. Unidades de medida según el uso internacional:
   - todas las unidades: por cada 10 mil personas (OMS, densidad de establecimientos de salud)
   - hospitales: por cada millón de personas (OCDE, Health Statistics)
   Ambas se definen con la población total. Con una institución de seguridad social también se puede dividir
   entre sus derechohabientes (Encuesta Intercensal 2025), que es a quienes atiende. */
const IMSS = "INSTITUTO MEXICANO DEL SEGURO SOCIAL";
const ISSSTE = "INSTITUTO DE SEGURIDAD Y SERVICIOS SOCIALES DE LOS TRABAJADORES DEL ESTADO";
const ESTATALES = "SERVICIOS MEDICOS ESTATALES";
const PDM = ["PETROLEOS MEXICANOS", "SECRETARIA DE LA DEFENSA NACIONAL", "SECRETARIA DE MARINA"];

const GRUPOS = {
  imss: { nombre: "derechohabientes del IMSS", aviso: "No cuenta las unidades del programa IMSS-Bienestar (rurales, brigadas y móviles), porque atienden sobre todo a personas sin seguridad social." },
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

/* Tipologías del programa IMSS-Bienestar que el catálogo registra dentro del IMSS */
const PROGRAMA = new Set(["UNIDAD MÉDICA RURAL", "HOSPITAL RURAL", "BRIGADAS DE SALUD", "UNIDAD MEDICA MOVIL", "CENTRO DE ATENCIÓN RURAL OBSTÉTRICA"]);
export const esDelPrograma = (det) => (u) => u["NOMBRE DE LA INSTITUCION"] === IMSS && PROGRAMA.has(det.tip[det.C[2][u._i]]);
export const esHospital = (u) => /^DE HOSPITALIZACI/.test(u["NOMBRE TIPO ESTABLECIMIENTO"]);

/* Reúne población, unidad de medida y qué unidades cuentan. null mientras falte algún dato.
   base: "habitantes" | "derecho"; det: detalles del catálogo, solo necesarios para el IMSS */
export const necesitaDetalles = (grupo, base) => base === "derecho" && grupo?.id === "imss";
export function armarTasa({ pob, grupo, base, hospitales, det }) {
  const der = base === "derecho" && grupo ? grupo : null;
  if (!pob || (necesitaDetalles(grupo, base) && !det)) return null;
  const programa = der?.id === "imss" ? esDelPrograma(det) : () => false;
  const personas = der ? der.nombre : "habitantes";
  return {
    ...(der ? pob.der[der.id] : pob), // mun, ent, aprox, total
    der, personas, programa, hospitales: !!hospitales,
    por: hospitales ? 1e6 : 1e4,
    unidad: `por cada ${hospitales ? "millón de" : "10 mil"} ${personas}`,
    corto: hospitales ? "por millón" : "por 10 mil",
    que: hospitales ? "Hospitales" : "Unidades",
    cuenta: (u) => (!hospitales || esHospital(u)) && !programa(u),
  };
}
