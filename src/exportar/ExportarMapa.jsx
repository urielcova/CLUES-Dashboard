/* Pestaña «Mapear»: compone un mapa listo para diapositivas con los filtros activos
   y lo descarga como PNG (alta resolución) o SVG (vector editable). */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, ChevronDown, Copy, Download, ImageDown, Images, Layers, Loader2, MapPinned, Maximize, Minus, Palette, Plus, RotateCcw, Search, Trash2, Upload, X, ZoomIn } from "lucide-react";
import { C } from "../instituciones";
import { ENT_CENTROS, ENT_NOMBRES, capaReferencia, cargarDetalles, claveDeUnidad, entidadesGeo, marcoAgeb, marcoEntidad, marcoLocalidades, marcoMunDetalle, marcoRurales, municipiosGeo, paisesGeo, poblacion, rncCasetas, rncEntidad, rncNacional } from "../datos";
import { GRUPOS_RECURSO, RECURSOS, recursoDe, recursoPorId } from "../recursos";
import { armarTasa, grupoDerecho, medida, necesitaDetalles, pistaDerecho } from "../tasas";
import { fmtN, fold, guardarArchivo, nomEnt, titleCase } from "../util";
import { FORMATOS, FUENTES, componer, tamPuntos, fuentePorId, preparar, seccionesLeyenda } from "./componer";
import { crearZip } from "./zip";
import { METODOS } from "./clasificar";
import { coloresDistintos, GRUPOS_PALETA, PALETAS_CATEGORICAS, PALETAS_SECUENCIALES, rampa } from "./paletas";
import { VistaGrande } from "./VistaGrande";
import { SvgCtx } from "./svgCtx";
import { contarAjustes } from "./cambios";
import { BotonPaleta, Colores, Deslizador, Etq, Insignia, Interruptor, Nota, Opciones, OpcionesLista, Seccion, inputCls } from "./controles";

const DEF = {
  formato: "16x9",
  titulo: null, // null = automático
  subtitulo: null,
  notas: "",
  encuadre: "estudio",
  contar: "unidades", // unidades | hospitales | un recurso (recursos.js)
  municipios: "concentracion",
  medida: "conteo",
  metodo: "cuantiles",
  clases: 5,
  paleta: "azul",
  paletaCat: "institucional",
  numJur: true,
  bordesMun: true,
  colorMar: "#e4eff5",
  colorInset: C.guinda,
  puntos: { ver: false, segun: "igual", // igual | un recurso: el área del punto crece con su cantidad
    tam: null, // null = según cuántas unidades haya
    opacidad: 0.85, color: "nivel", colorUnico: C.guindaDark, formas: true, contorno: true },
  soloSeleccion: false,
  etiquetaSel: "numero",
  colorSel: C.dorado,
  tamSel: 1,
  etiquetas: { entidades: false, municipios: false, jurisdicciones: false, paises: true },
  elementos: { leyenda: true, inset: true, notas: true, norte: true, escala: true, marco: true, paises: true },
  contorno: { modo: "fusionado", grosor: 2.2, color: "#1f2937" },
  margen: 2,
  tamInset: 0.65,
  margenLienzo: 2.4,
  fuenteTitulos: "montserrat",
  fuenteTexto: "montserrat",
  escalaTexto: 1,
  colorTitulo: "#111827",
  alinearTitulo: "izquierda",
  pesoTitulo: 800,
  tituloLeyenda: "Leyenda",
  paletaPersonal: ["#f7fbff", "#6baed6", "#08306b"],
  invertir: false,
  ref: { carreteras: "no", caminos: false, numeros: true, grosorVias: 1, casetas: false, agua: false, locPoligonos: "no", rurales: false, ageb: "no", localidades: false, localidadesN: 12, localidadesRurales: false },
  contornoJur: { ver: false, color: "#111827", grosor: 3 },
  det: { manzanas: "no", calles: "no", nombresCalles: false, agua: false, ferreas: false, salud: "no", radio: 300 },
  cobertura: { ver: false, km: 10, de: "todas", color: "#0284c7", opacidad: 0.3 },
  calor: { ver: false, radioKm: 15, paleta: "ylorrd", opacidad: 0.8, resolucion: 200 },
  logo: { pos: "sup-der", tam: 8 },
  posLeyenda: "panel",
  textosLeyenda: {},
  colorFondo: "#ffffff",
};

/* Carga una fuente de Google Fonts (una sola vez) y espera a que esté lista para el canvas */
const fuentesPedidas = new Set();
function cargarFuente(f) {
  if (!f.google) return Promise.resolve();
  if (!fuentesPedidas.has(f.id)) {
    fuentesPedidas.add(f.id);
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
    document.head.appendChild(l);
  }
  const esperar = () => Promise.all([400, 500, 700, 800].map((w) => document.fonts.load(`${w} 40px "${f.css}"`)));
  // la hoja de estilos tarda un momento en registrar las @font-face
  return new Promise((ok) => setTimeout(ok, 150)).then(esperar).then(() => new Promise((ok) => setTimeout(ok, 300))).then(esperar).catch(() => {});
}
const imagenDe = (src) => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok({ src, img: im, w: im.naturalWidth || 400, h: im.naturalHeight || 200 }); im.onerror = ko; im.src = src; });

const PESTANAS = [["contenido", "Contenido", MapPinned], ["capas", "Capas", Layers], ["diseno", "Diseño", Palette], ["descargar", "Descargar", Download]];
const COLOR_MUN = { ninguno: "Sin color", conteo: "Número total", tasa: "Según sus habitantes", derecho: "Según sus derechohabientes", densidad: "Por cada 1,000 km²", jurisdiccion: "Jurisdicciones sanitarias" };
const lista = (...x) => x.filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase());

/* Mapas listos: punto de partida de lo general a lo específico. Solo cambian qué se muestra, nunca el diseño */
const NINGUNO = ["ninguno", "Ninguno", "Mapa en blanco, para armarlo a tu gusto", { vacio: true }];
const MAPAS = [
  NINGUNO,
  ["conteo", "Cuántas hay", "Unidades en cada municipio", { municipios: "concentracion", medida: "conteo", contar: "unidades" }],
  ["tasa", "Cuántas hay según su población", "Por habitantes o derechohabientes", { municipios: "concentracion", medida: "tasa", contar: "unidades" }],
  ["camas", "Cuántas camas hay", "Camas de hospital por cada mil personas", { municipios: "concentracion", medida: "tasa", contar: "camas", recursos: true }],
  ["medicos", "Cuántos médicos hay", "Médicos por cada mil personas", { municipios: "concentracion", medida: "tasa", contar: "med", recursos: true }],
  ["hospitales", "Dónde están los hospitales", "Puntos más grandes donde hay más camas", { municipios: "ninguno", puntos: true, segun: "camas", recursos: true }],
  ["puntos", "Dónde están", "Un punto por unidad, según su nivel", { municipios: "ninguno", puntos: true }],
  ["cobertura", "Qué zonas quedan lejos", "Área de 10 km alrededor de cada unidad", { municipios: "ninguno", puntos: true, cobertura: true }],
  ["vias", "Por dónde se llega", "Unidades, carreteras y casetas", { municipios: "ninguno", puntos: true, carreteras: "todas", casetas: true }],
  ["jurisdiccion", "Cómo se organizan", "Jurisdicciones sanitarias", { municipios: "jurisdiccion" }],
];
const aplicaVacio = (p) => ({ ...p, municipios: "ninguno", puntos: DEF.puntos, cobertura: DEF.cobertura, calor: DEF.calor, etiquetas: DEF.etiquetas, ref: DEF.ref, contornoJur: DEF.contornoJur, det: DEF.det });
const aplicaMapa = (m) => (p) => (m.vacio ? { ...aplicaVacio(p), medida: DEF.medida, contar: DEF.contar } : {
  ...p, municipios: m.municipios, medida: m.medida || p.medida, contar: m.contar || p.contar,
  puntos: { ...p.puntos, ver: !!m.puntos, ...(m.puntos ? { color: "nivel", tam: null, segun: m.segun || "igual" } : {}) },
  cobertura: { ...p.cobertura, ver: !!m.cobertura, ...(m.cobertura ? { km: 10, de: "todas" } : {}) },
  calor: { ...p.calor, ver: false },
  ref: { ...p.ref, carreteras: m.carreteras || "no", casetas: !!m.casetas, caminos: false },
});
const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const firmaMapa = (o) => JSON.stringify([o.municipios, o.municipios === "concentracion" && [o.medida === "derecho" ? "tasa" : o.medida, o.contar], o.puntos.ver && [o.puntos.color, o.puntos.segun], o.cobertura.ver && [o.cobertura.km, o.cobertura.de], o.calor.ver, o.ref.carreteras, o.ref.casetas, o.ref.caminos]);

export function ExportarMapa({ data, filtrados, selEnt, selMun, selInst, corte, recursos, filtrosTexto, activa, onAjustes }) {
  // Siempre empieza con los valores de fábrica: nada se recuerda entre visitas
  const [o, setO] = useState(DEF);
  const cambia = (k, v) => setO((p) => ({ ...p, [k]: v }));
  const cambiaEn = (grupo, k, v) => setO((p) => ({ ...p, [grupo]: { ...p[grupo], [k]: v } }));

  // Geometrías (se cargan al abrir la pestaña)
  const [geo, setGeo] = useState(null);
  useEffect(() => {
    if (!activa || geo) return;
    Promise.all([entidadesGeo(), municipiosGeo()]).then(([entFC, munFC]) => setGeo({ entFC, munFC }));
  }, [activa, geo]);
  const entCentros = useMemo(() => new Map(ENT_NOMBRES.map((n, i) => [fold(n), ENT_CENTROS[i]])), []);

  // Jurisdicción de cada municipio (la más frecuente entre sus unidades); requiere los detalles
  const [quiereJur, setQuiereJur] = useState(false); // para generar un mapa por jurisdicción
  const necesitaJur = o.municipios === "jurisdiccion" || o.etiquetas.jurisdicciones || o.contornoJur.ver || quiereJur;

  // Capas de referencia (se cargan solo si se piden)
  const necesitaRef = o.ref.agua;
  const [ref, setRef] = useState(null);
  useEffect(() => { if (activa && necesitaRef && !ref) capaReferencia().then(setRef); }, [activa, necesitaRef, ref]);

  // Países vecinos y casetas de cobro
  const [paises, setPaises] = useState(null);
  useEffect(() => { if (activa && o.elementos.paises && !paises) paisesGeo().then(setPaises).catch(() => setPaises([])); }, [activa, o.elementos.paises, paises]);
  const [casetas, setCasetas] = useState(null);
  useEffect(() => { if (activa && o.ref.casetas && !casetas) conCarga(rncCasetas().then(setCasetas)); }, [activa, o.ref.casetas, casetas]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pob, setPob] = useState(null);
  const pideTasa = o.municipios === "concentracion" && (o.medida === "tasa" || o.medida === "derecho");
  const grupo = useMemo(() => grupoDerecho(selInst), [selInst]);
  const baseTasa = o.medida === "derecho" && grupo ? "derecho" : "habitantes"; // sin institución comparable se usan todos los habitantes
  const contar = recursos || !recursoPorId(o.contar) ? o.contar : "unidades"; // mientras llegan los recursos
  const [tipos, setTipos] = useState(null); // tipología de las unidades, para separar el programa IMSS-Bienestar
  const pideDet = pideTasa && necesitaDetalles(grupo, baseTasa);
  useEffect(() => { let vivo = true; if (activa && pideDet) cargarDetalles().then((d) => vivo && setTipos(d)).catch(() => aviso("No se pudo cargar el detalle de las unidades (¿sin internet?)")); return () => { vivo = false; }; }, [activa, pideDet, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const tasa = useMemo(() => (pideTasa ? armarTasa({ pob, grupo, base: baseTasa, contar, det: tipos }) : null), [pideTasa, pob, grupo, baseTasa, contar, tipos, recursos]); // eslint-disable-line react-hooks/exhaustive-deps
  const med = useMemo(() => medida(contar), [contar, recursos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (activa && pideTasa && !pob) poblacion().then(setPob).catch(() => aviso("No se pudo cargar la población (¿sin internet?)")); }, [activa, pideTasa, pob]); // eslint-disable-line react-hooks/exhaustive-deps

  // Marco Geoestadístico (INEGI): localidades, localidades rurales y AGEB, solo si se piden
  const [mLoc, setMLoc] = useState(null);
  const [mRur, setMRur] = useState(null);
  const [mAgeb, setMAgeb] = useState(() => new Map());
  const [cargandoMarco, setCargandoMarco] = useState(0);
  const conCarga = (p) => { setCargandoMarco((n) => n + 1); return p.catch(() => aviso("No se pudo cargar una capa de INEGI (¿sin internet?)")).finally(() => setCargandoMarco((n) => n - 1)); };
  const pideLoc = o.ref.locPoligonos !== "no" || o.ref.localidades;
  useEffect(() => { if (activa && pideLoc && !mLoc) conCarga(marcoLocalidades().then(setMLoc)); }, [activa, pideLoc, mLoc]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (activa && o.ref.rurales && !mRur) conCarga(marcoRurales().then(setMRur)); }, [activa, o.ref.rurales, mRur]); // eslint-disable-line react-hooks/exhaustive-deps
  const entsAgeb = useMemo(() => {
    const nombres = selMun.length ? selMun.map((k) => k.split("||")[0]) : selEnt;
    return [...new Set(nombres.map((n) => ENT_NOMBRES.findIndex((e) => fold(e) === fold(n)) + 1).filter((i) => i > 0))];
  }, [selEnt, selMun]);
  useEffect(() => {
    if (!activa || o.ref.ageb === "no") return;
    for (const e of entsAgeb) if (!mAgeb.has(e)) conCarga(marcoAgeb(e).then((lista) => setMAgeb((m) => new Map(m).set(e, lista))));
  }, [activa, o.ref.ageb, entsAgeb, mAgeb]); // eslint-disable-line react-hooks/exhaustive-deps
  // Límites municipales detallados: para mapas de pocas entidades o de municipios
  const [munDetPorEnt, setMunDetPorEnt] = useState(() => new Map());
  const usaDetalle = entsAgeb.length > 0 && entsAgeb.length <= 3;
  useEffect(() => {
    if (!activa || !usaDetalle) return;
    for (const e of entsAgeb) if (!munDetPorEnt.has(e)) conCarga(marcoMunDetalle(e).then((m) => setMunDetPorEnt((x) => new Map(x).set(e, m))));
  }, [activa, usaDetalle, entsAgeb, munDetPorEnt]); // eslint-disable-line react-hooks/exhaustive-deps
  const munDet = useMemo(() => {
    if (!usaDetalle) return null;
    const m = new Map();
    for (const e of entsAgeb) for (const [k, v] of munDetPorEnt.get(e) || []) m.set(k, v);
    return m;
  }, [usaDetalle, entsAgeb, munDetPorEnt]);
  // Detalle por entidad (manzanas, calles, servicios): solo para 1 a 3 entidades
  const [detPorEnt, setDetPorEnt] = useState(() => new Map()); // "NN|capa" → datos
  const capasDet = [o.det.manzanas !== "no" && "manzanas", o.det.calles !== "no" || o.det.nombresCalles ? "calles" : null, o.det.agua || o.det.ferreas || o.det.salud !== "no" ? "servicios" : null].filter(Boolean);
  useEffect(() => {
    if (!activa || !usaDetalle) return;
    for (const e of entsAgeb) for (const c of capasDet) if (!detPorEnt.has(`${e}|${c}`)) conCarga(marcoEntidad(e, c).then((d) => setDetPorEnt((m) => new Map(m).set(`${e}|${c}`, d))));
  }, [activa, usaDetalle, entsAgeb, capasDet.join(), detPorEnt]); // eslint-disable-line react-hooks/exhaustive-deps
  const det = useMemo(() => {
    if (!usaDetalle || !capasDet.length) return null;
    return new Map(entsAgeb.map((e) => [e, Object.fromEntries(["manzanas", "calles", "servicios"].map((c) => [c, capasDet.includes(c) ? detPorEnt.get(`${e}|${c}`) : null]))]));
  }, [usaDetalle, entsAgeb, capasDet.join(), detPorEnt]); // eslint-disable-line react-hooks/exhaustive-deps
  const marco = useMemo(() => ({ loc: mLoc, rur: mRur, det, ageb: o.ref.ageb !== "no" ? new Map([...mAgeb].filter(([e]) => entsAgeb.includes(e))) : null }), [mLoc, mRur, mAgeb, entsAgeb, o.ref.ageb, det]);

  // Red Nacional de Caminos: red nacional ligera y, con 1 a 3 entidades, su detalle (con enlaces y caminos)
  const pideRnc = o.ref.carreteras !== "no" || (o.ref.caminos && usaDetalle);
  const [rncNac, setRncNac] = useState(null);
  const [rncEnt, setRncEnt] = useState(() => new Map());
  useEffect(() => { if (activa && pideRnc && !rncNac) conCarga(rncNacional().then(setRncNac)); }, [activa, pideRnc, rncNac]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!activa || !pideRnc || !usaDetalle) return;
    for (const e of entsAgeb) if (!rncEnt.has(e)) conCarga(rncEntidad(e).then((l) => setRncEnt((m) => new Map(m).set(e, l))));
  }, [activa, pideRnc, usaDetalle, entsAgeb, rncEnt]); // eslint-disable-line react-hooks/exhaustive-deps
  const rnc = useMemo(() => (pideRnc ? { nac: rncNac, ent: usaDetalle ? new Map([...rncEnt].filter(([e]) => entsAgeb.includes(e))) : null } : null), [pideRnc, rncNac, rncEnt, usaDetalle, entsAgeb]);

  // Logo propio
  const [logo, setLogo] = useState(null);
  const subirLogo = (file) => {
    if (!file) return;
    const lector = new FileReader();
    lector.onload = () => imagenDe(lector.result).then(setLogo).catch(() => aviso("No se pudo leer la imagen"));
    lector.readAsDataURL(file);
  };
  const quitarLogo = () => setLogo(null);
  const [jurPorMun, setJurPorMun] = useState(null);
  const [cargandoJur, setCargandoJur] = useState(false);
  useEffect(() => {
    if (!activa || !geo || !necesitaJur || jurPorMun || cargandoJur) return;
    setCargandoJur(true);
    cargarDetalles().then((pk) => {
      const votos = new Map();
      const colJur = pk.C[1], claveU = claveDeUnidad(geo.munFC);
      for (const u of data) {
        const nombre = pk.jur[colJur[u._i]];
        if (!nombre) continue;
        const k = claveU(u);
        if (!k) continue;
        if (!votos.has(k)) votos.set(k, new Map());
        const v = votos.get(k);
        const cj = `${u.ENTIDAD}||${nombre}`;
        v.set(cj, (v.get(cj) || 0) + 1);
      }
      const m = new Map();
      for (const [k, v] of votos) {
        const [cj] = [...v.entries()].sort((a, b) => b[1] - a[1])[0];
        const [ent, nombre] = cj.split("||");
        m.set(k, { clave: cj, nombre, ent, entCorta: ent.replace(/ DE (ZARAGOZA|OCAMPO|IGNACIO DE LA LLAVE)$/, "") });
      }
      setJurPorMun(m);
    }).finally(() => setCargandoJur(false));
  }, [activa, geo, necesitaJur, jurPorMun, cargandoJur, data]);

  // Establecimientos de interés
  const [selClues, setSelClues] = useState([]);
  const porClues = useMemo(() => new Map(data.map((u) => [u.CLUES, u])), [data]);
  const seleccion = useMemo(() => selClues.map((c) => porClues.get(c)).filter(Boolean), [selClues, porClues]);
  const [busca, setBusca] = useState("");
  const resultados = useMemo(() => {
    const q = fold(busca.trim());
    if (q.length < 2) return [];
    const out = [];
    for (const u of filtrados) {
      if (out.length >= 8) break;
      if (!selClues.includes(u.CLUES) && (u._q ??= fold(`${u.CLUES} ${u["NOMBRE DE LA UNIDAD"]}`)).includes(q)) out.push(u);
    }
    return out;
  }, [busca, filtrados, selClues]);

  // Títulos automáticos
  const ents = useMemo(() => [...new Set(filtrados.map((u) => u.ENTIDAD))], [filtrados]);
  const nombreMed = contar === "unidades" ? "Establecimientos de salud" : med.nombre;
  const recPuntos = o.puntos.ver && recursos ? recursoPorId(o.puntos.segun) : null;
  const que = o.municipios === "jurisdiccion" ? "Jurisdicciones sanitarias y establecimientos de salud" : pideTasa && tasa ? `${nombreMed} ${tasa.unidad}` : o.municipios === "concentracion" && o.medida === "densidad" ? `${nombreMed} por cada 1,000 km²` : o.municipios === "concentracion" ? (contar === "unidades" ? "Concentración de establecimientos de salud" : `${nombreMed} por municipio`) : recPuntos ? `Establecimientos según ${recPuntos.id === "enf" ? "su" : "sus"} ${recPuntos.nombre.toLowerCase()}` : o.calor.ver ? "Densidad de establecimientos de salud" : "Establecimientos de salud";
  const tituloPara = (lugar) => (o.titulo === null ? `${que} · ${lugar}` : `${o.titulo} · ${lugar}`);
  const subtituloPara = (us) => o.subtitulo ?? `${us.length === 1 ? "1 unidad" : `${fmtN(us.length)} unidades`} en operación${(() => {
    if (o.municipios === "concentracion" && med.rec) { if (us.every((u) => (tasa || med).valor(u) === null)) return `, sin datos de ${med.varios}`; const n = us.reduce((s, u) => s + (tasa ? tasa.valor(u) : med.valor(u)), 0); return `, ${fmtN(n)} ${n === 1 ? med.uno : med.varios}`; }
    if (recPuntos && o.municipios !== "concentracion") return `, ${fmtN(us.filter((u) => recursoDe(u, recPuntos.id) > 0).length)} con ${recPuntos.id === "enf" ? "personal de enfermería" : recPuntos.varios}`;
    const n = tasa ? us.filter(tasa.cuenta).length : us.length; // con hospitales o sin las unidades rurales del IMSS, la tasa cuenta menos unidades
    return n === us.length ? "" : `, ${fmtN(n)} ${tasa.hospitales ? (n === 1 ? "hospital" : "hospitales") : "para derechohabientes"}`;
  })()}${filtrosTexto ? ` · ${filtrosTexto}` : ""} · CLUES, corte ${corte}`;
  const lugarActual = selMun.length === 1 ? `${titleCase(selMun[0].split("||")[1])}, ${nomEnt(selMun[0].split("||")[0])}` : selEnt.length === 1 ? nomEnt(selEnt[0]) : selEnt.length > 1 ? `${selEnt.length} entidades` : "México";
  const tituloAuto = `${que} · ${lugarActual}`;
  const subtituloAuto = useMemo(() => subtituloPara(filtrados), [filtrados, filtrosTexto, corte, tasa, med, recPuntos, o.municipios, o.subtitulo]); // eslint-disable-line react-hooks/exhaustive-deps;

  // Encuadre manual (arrastrar y acercar en la vista previa); se reinicia al cambiar el área
  const [vista, setVista] = useState(null);
  useEffect(() => setVista(null), [selEnt, selMun, o.encuadre]);
  // Fuentes: al cambiar, se descargan y se vuelve a dibujar
  const [fuentesV, setFuentesV] = useState(0);
  useEffect(() => {
    let vivo = true;
    Promise.all([cargarFuente(fuentePorId(o.fuenteTitulos)), cargarFuente(fuentePorId(o.fuenteTexto))]).then(() => vivo && setFuentesV((v) => v + 1));
    return () => { vivo = false; };
  }, [o.fuenteTitulos, o.fuenteTexto]);
  const opc = useMemo(() => ({ ...o, ref: { ...o.ref, caminos: o.ref.caminos && usaDetalle }, titulo: o.titulo ?? tituloAuto, subtitulo: o.subtitulo ?? subtituloAuto, vista }), [o, tituloAuto, subtituloAuto, vista, usaDetalle]);

  const g = useMemo(
    () => (geo ? { ...geo, unidades: filtrados, selEnt, selMun, jurPorMun, seleccion, entCentros, corte, filtrosTexto, ref, logo, marco, munDet, rnc, tasa, med, recPuntos, paises, casetas } : null),
    [geo, filtrados, selEnt, selMun, jurPorMun, seleccion, entCentros, corte, filtrosTexto, ref, logo, marco, munDet, rnc, tasa, med, recPuntos, paises, casetas]
  );
  const claves = [o.encuadre, o.municipios, o.medida, o.metodo, o.clases, o.paleta, o.paletaCat, o.numJur, o.soloSeleccion, o.invertir, o.paletaPersonal, o.contornoJur.ver, o.det.salud, o.det.radio, o.contorno.modo, contar, o.puntos.ver, o.puntos.segun];
  const prep = useMemo(() => (g ? preparar(g, opc) : null), [g, ...claves]); // eslint-disable-line react-hooks/exhaustive-deps
  const formato = FORMATOS.find((f) => f.id === o.formato) || FORMATOS[0];

  // Vista previa
  const cajaRef = useRef(null);
  const canvasRef = useRef(null);
  const infoRef = useRef(null);
  const [anchoCaja, setAnchoCaja] = useState(800);
  useEffect(() => {
    const el = cajaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAnchoCaja(Math.max(200, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [activa]);
  const altoMax = typeof window !== "undefined" ? window.innerHeight * (window.innerWidth < 1280 ? 0.36 : 0.74) : 800;
  const esc = Math.min(anchoCaja / formato.w, altoMax / formato.h);
  const cssW = Math.round(formato.w * esc), cssH = Math.round(formato.h * esc);
  useEffect(() => {
    if (!activa || !g || !prep || !canvasRef.current) return;
    const id = requestAnimationFrame(() => {
      const cv = canvasRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
      const ctx = cv.getContext("2d");
      ctx.setTransform((cssW * dpr) / formato.w, 0, 0, (cssH * dpr) / formato.h, 0, 0);
      infoRef.current = componer(ctx, formato.w, formato.h, g, opc, prep);
    });
    return () => cancelAnimationFrame(id);
  }, [activa, g, prep, opc, cssW, cssH, formato, fuentesV]);

  const [grande, setGrande] = useState(false); // vista previa a pantalla completa

  // Exportación
  const [escala, setEscala] = useState(2);
  const [estado, setEstado] = useState("");
  const nombreArchivo = (ext) => `${fold(opc.titulo || "mapa").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "mapa"}.${ext}`;
  const aPng = () =>
    new Promise((ok, ko) => {
      const cv = document.createElement("canvas");
      cv.width = formato.w * escala;
      cv.height = formato.h * escala;
      const ctx = cv.getContext("2d");
      ctx.scale(escala, escala);
      componer(ctx, formato.w, formato.h, g, opc, prep);
      cv.toBlob((b) => (b ? ok(b) : ko(new Error("No se pudo generar la imagen"))), "image/png");
    });
  const aviso = (t) => { setEstado(t); setTimeout(() => setEstado(""), 2600); };
  const descargarPng = async () => { setEstado("Generando…"); try { await guardarArchivo(nombreArchivo("png"), await aPng(), "image/png"); aviso("PNG descargado"); } catch (e) { aviso(String(e.message || e)); } };
  const descargarSvg = async () => {
    setEstado("Generando…");
    const s = new SvgCtx(formato.w, formato.h);
    componer(s, formato.w, formato.h, g, opc, prep);
    await guardarArchivo(nombreArchivo("svg"), s.aTexto(), "image/svg+xml");
    aviso("SVG descargado");
  };
  const copiar = async () => {
    try {
      setEstado("Copiando…");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": aPng() })]);
      aviso("Imagen copiada: pégala en tu presentación");
    } catch { aviso("Tu navegador no permite copiar imágenes; usa «Descargar PNG»"); }
  };

  // --- Arrastrar para mover y rueda para acercar ---
  const arrastre = useRef(null);
  const aDiseno = (e) => { const r = canvasRef.current.getBoundingClientRect(); return [((e.clientX - r.left) * formato.w) / r.width, ((e.clientY - r.top) * formato.h) / r.height]; };
  const enMapa = ([x, y]) => { const m = infoRef.current?.mapa; return m && x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h; };
  const onPointerDown = (e) => {
    const p = aDiseno(e);
    if (!enMapa(p)) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    arrastre.current = { p, v: vista || { dLon: 0, dLat: 0, z: 1 }, pr: infoRef.current.pr };
  };
  const onPointerMove = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const [x, y] = aDiseno(e);
    setVista({ ...a.v, dLon: a.v.dLon - (x - a.p[0]) / (a.pr.k * a.pr.s), dLat: a.v.dLat + (y - a.p[1]) / a.pr.s });
  };
  const onPointerUp = () => { arrastre.current = null; };
  const zoom = (f, punto) => {
    if (!prep || !infoRef.current) return;
    const v = vista || { dLon: 0, dLat: 0, z: 1 };
    const z = Math.min(60, Math.max(0.5, v.z * f));
    const [a, b, c, d] = prep.bbox, bx = (a + c) / 2, by = (b + d) / 2;
    let cx = bx + v.dLon, cy = by + v.dLat;
    if (punto) { const [lon, lat] = infoRef.current.pr.inv(punto[0], punto[1]); cx = lon + (cx - lon) * (v.z / z); cy = lat + (cy - lat) * (v.z / z); }
    setVista({ dLon: cx - bx, dLat: cy - by, z });
  };
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const rueda = (e) => {
      const r = cv.getBoundingClientRect();
      const p = [((e.clientX - r.left) * formato.w) / r.width, ((e.clientY - r.top) * formato.h) / r.height];
      const m = infoRef.current?.mapa;
      if (!m || p[0] < m.x || p[0] > m.x + m.w || p[1] < m.y || p[1] > m.y + m.h) return;
      e.preventDefault();
      zoomRef.current(e.deltaY < 0 ? 1.2 : 1 / 1.2, p);
    };
    cv.addEventListener("wheel", rueda, { passive: false });
    return () => cv.removeEventListener("wheel", rueda);
  });

  // --- Varias diapositivas (ZIP) ---
  const [lote, setLote] = useState(null);
  const cancelarLote = useRef(false);
  const generarLote = async (tipo) => {
    if (!g) return;
    let grupos = [];
    if (tipo === "entidad") {
      const lista = selEnt.length ? selEnt : [...new Set(filtrados.map((u) => u.ENTIDAD))].sort((a, b) => a.localeCompare(b, "es"));
      grupos = lista.map((e) => ({ lugar: nomEnt(e), selEnt: [e], selMun: [], unidades: filtrados.filter((u) => u.ENTIDAD === e) }));
    } else {
      if (!jurPorMun) { aviso("Espera a que carguen las jurisdicciones"); return; }
      const porJur = new Map();
      for (const u of filtrados) {
        const j = jurPorMun.get(claveDeUnidad(g.munFC)(u));
        if (!j) continue;
        if (!porJur.has(j.clave)) porJur.set(j.clave, { j, muns: new Set(), unidades: [] });
        const r = porJur.get(j.clave);
        r.muns.add(`${u.ENTIDAD}||${u.MUNICIPIO}`);
        r.unidades.push(u);
      }
      grupos = [...porJur.values()]
        .sort((a, b) => a.j.ent.localeCompare(b.j.ent, "es") || a.j.nombre.localeCompare(b.j.nombre, "es"))
        .map(({ j, muns, unidades }) => ({ lugar: `Jurisdicción ${titleCase(j.nombre)}, ${nomEnt(j.entCorta)}`, selEnt: [], selMun: [...muns], unidades }));
    }
    grupos = grupos.filter((x) => x.unidades.length);
    if (!grupos.length) return;
    cancelarLote.current = false;
    setLote({ hechos: 0, total: grupos.length });
    const archivos = [];
    for (let i = 0; i < grupos.length; i++) {
      if (cancelarLote.current) { setLote(null); aviso("Cancelado"); return; }
      const x = grupos[i];
      const cl = new Set(x.unidades.map((u) => u.CLUES));
      const g2 = { ...g, unidades: x.unidades, selEnt: x.selEnt, selMun: x.selMun, seleccion: seleccion.filter((u) => cl.has(u.CLUES)) };
      const cves = [...new Set((x.selMun.length ? x.selMun.map((k) => k.split("||")[0]) : x.selEnt).map((n) => ENT_NOMBRES.findIndex((e) => fold(e) === fold(n)) + 1).filter((c) => c > 0))];
      try { const det = new Map(); for (const c of cves) for (const [k, v] of await marcoMunDetalle(c)) det.set(k, v); g2.munDet = det; } catch { /* sin detalle: se usan los límites generales */ }
      if (pideRnc) try { const m = new Map(); for (const c of cves) m.set(c, await rncEntidad(c)); g2.rnc = { nac: rncNac, ent: m }; } catch { /* sin detalle: red nacional */ }
      const o2 = { ...opc, titulo: tituloPara(x.lugar), subtitulo: subtituloPara(x.unidades), vista: null };
      const p2 = preparar(g2, o2);
      const cv = document.createElement("canvas");
      cv.width = formato.w * escala; cv.height = formato.h * escala;
      const ctx = cv.getContext("2d");
      ctx.scale(escala, escala);
      componer(ctx, formato.w, formato.h, g2, o2, p2);
      const b = await new Promise((ok) => cv.toBlob(ok, "image/png"));
      const nombre = `${String(i + 1).padStart(2, "0")}-${fold(x.lugar).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;
      archivos.push({ nombre, datos: new Uint8Array(await b.arrayBuffer()) });
      setLote({ hechos: i + 1, total: grupos.length });
      await new Promise((ok) => setTimeout(ok, 0));
    }
    await guardarArchivo(`mapas-por-${tipo === "entidad" ? "entidad" : "jurisdiccion"}.zip`, crearZip(archivos), "application/zip");
    setLote(null);
    aviso(`${archivos.length} mapas descargados en un ZIP`);
  };

  const descargarComparacion = async () => {
    if (!prep?.saludComp) return;
    const esc = (v) => { const t = v == null ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const filas = [["ENTIDAD", "CVE_MUN", "NOMBRE_INEGI", "TIPO_INEGI", "LATITUD", "LONGITUD", "CLUES_CERCANA", "NOMBRE_CLUES", "DISTANCIA_M", "CON_CLUES"]];
    for (const x of prep.saludComp) filas.push([ENT_NOMBRES[x.ent - 1], String(x.mun).padStart(3, "0"), x.nombre, x.tipo, x.lat.toFixed(6), x.lng.toFixed(6), x.cercana?.CLUES || "", x.cercana?.["NOMBRE DE LA UNIDAD"] || "", Number.isFinite(x.km) ? Math.round(x.km * 1000) : "", x.con ? "SI" : "NO"]);
    await guardarArchivo("servicios_salud_inegi_vs_clues.csv", "\ufeff" + filas.map((f) => f.map(esc).join(",")).join("\n"), "text/csv");
    aviso("CSV descargado");
  };

  // Textos de la leyenda (para editarlos)
  const textosLeyenda = useMemo(() => {
    if (!g || !prep) return [];
    const out = [];
    for (const sct of seccionesLeyenda(g, opc, prep)) { out.push({ t: sct.titulo, titulo: true }); for (const it of sct.items.slice(0, 30)) out.push({ t: it.texto }); }
    return out;
  }, [g, prep, opc]);

  // --- Organización del panel: cuatro pestañas; en cada una, una sola sección abierta a la vez ---
  const [pestana, setPestana] = useState("contenido");
  const [abierta, setAbierta] = useState({ contenido: "listos", capas: "", diseno: "textos", descargar: "archivo" });
  const moverPestana = (e) => {
    const i = PESTANAS.findIndex(([k]) => k === pestana), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PESTANAS.length - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const k = PESTANAS[(j + PESTANAS.length) % PESTANAS.length][0];
    setPestana(k);
    e.currentTarget.querySelector(`[data-k="${k}"]`)?.focus();
  };

  // Color de los municipios: una sola decisión (antes eran dos controles separados)
  const colorMun = o.municipios === "concentracion" ? (pideTasa ? (baseTasa === "derecho" ? "derecho" : "tasa") : o.medida) : o.municipios;
  const notaMedida = tasa && `${med.nombre} ${tasa.corto}${["camas", "med", "enf", "hospitales", "tac", "rm", "mast", "acel"].includes(med.id) ? " es la medida de la OCDE" : med.id === "unidades" ? " es la medida de la OMS" : ""}. ${med.rec ? "Un hospital atiende también a los municipios vecinos: una tasa baja no siempre es falta de atención." : "En municipios con poca población, una sola unidad eleva mucho la tasa."}`;
  const cambiaColorMun = (v) => setO((p) => ({ ...p, ...(v === "ninguno" || v === "jurisdiccion" ? { municipios: v } : { municipios: "concentracion", medida: v }) }));
  // Qué hay activo en cada sección: se muestra en su encabezado
  const en = {
    puntos: o.puntos.ver, interes: seleccion.length > 0, cobertura: o.cobertura.ver, calor: o.calor.ver, salud: usaDetalle && o.det.salud !== "no",
    nombres: o.etiquetas.entidades || o.etiquetas.municipios || o.etiquetas.jurisdicciones || o.ref.localidades,
    vias: o.ref.carreteras !== "no" || (usaDetalle && o.ref.caminos) || o.ref.casetas || (usaDetalle && o.det.ferreas),
    marco: o.ref.locPoligonos !== "no" || o.ref.rurales || o.ref.ageb !== "no",
    calles: usaDetalle && (o.det.manzanas !== "no" || o.det.calles !== "no" || o.det.nombresCalles),
    agua: o.ref.agua || (usaDetalle && o.det.agua),
  };
  // Ajustes hechos en cada sección, y volver a los valores de fábrica (se puede deshacer)
  const num = useMemo(() => contarAjustes(o, DEF, { usaDetalle, elegidos: selClues.length, vista, logo, escala }), [o, usaDetalle, selClues, vista, logo, escala]);
  useEffect(() => onAjustes?.(num.total), [num.total]); // eslint-disable-line react-hooks/exhaustive-deps
  const modificado = !!vista || !!logo || selClues.length > 0 || escala !== 2 || !iguales(o, DEF);
  const abre = (id) => ({ n: num[id], abierta: abierta[pestana] === id, onToggle: () => setAbierta((a) => ({ ...a, [pestana]: a[pestana] === id ? "" : id })) });
  const [previo, setPrevio] = useState(null);
  useEffect(() => { if (modificado) setPrevio(null); }, [modificado]);
  const poner = (x) => { setO(x.o); setVista(x.vista); setLogo(x.logo); setSelClues(x.selClues); setEscala(x.escala); };
  const aFabrica = () => { setPrevio({ o, vista, logo, selClues, escala }); poner({ o: DEF, vista: null, logo: null, selClues: [], escala: 2 }); };
  const cargando = (t) => cargandoMarco > 0 && <p className="flex items-center gap-1.5 text-xs text-neutral-600"><Loader2 className="animate-spin" style={{ width: 13, height: 13 }} /> {t}</p>;
  const pideEntidad = (que) => <Nota>Para {que}, elige en los filtros de 1 a 3 entidades, o municipios.</Nota>;

  const listo = g && prep;
  const mapaListo = useMemo(() => { if (o.municipios === "ninguno" && iguales(aplicaVacio(o), o)) return NINGUNO; const f = firmaMapa(o); return MAPAS.find((m) => !m[3].vacio && firmaMapa(aplicaMapa(m[3])(o)) === f); }, [o]);
  const [grupoPal, setGrupoPal] = useState(() => (o.paleta === "personal" ? "Personalizada" : PALETAS_SECUENCIALES.find((p) => p.id === o.paleta)?.grupo || "General"));

  // En pantallas de una columna la vista previa queda fija arriba: los encabezados se detienen debajo de ella
  const previaRef = useRef(null);
  const [altoPrevia, setAltoPrevia] = useState(0);
  useEffect(() => {
    const el = previaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAltoPrevia(getComputedStyle(el).position === "sticky" && window.innerWidth < 1280 ? el.offsetHeight + 8 : 16));
    ro.observe(el);
    return () => ro.disconnect();
  }, [activa]);
  const btnSec = "flex items-center justify-center gap-1.5 rounded-lg border border-guinda/30 bg-white px-3 py-2 text-sm font-bold text-guinda hover:bg-guinda/5 disabled:opacity-40";

  return (
    <div className="grid gap-4 xl:grid-cols-[390px_minmax(0,1fr)] xl:gap-5" style={{ "--alto-previa": `${altoPrevia}px` }}>
      {/* ----- Panel: qué se ve (contenido), sobre qué (capas), cómo se ve (diseño) y salida ----- */}
      <div className="order-2 min-w-0 xl:order-1 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
        <div className="rounded-xl border border-neutral-200 bg-white">
          <div role="tablist" aria-label="Opciones del mapa" onKeyDown={moverPestana} className="grid grid-cols-4 border-b border-neutral-200 px-1">
            {PESTANAS.map(([k, t, Ic]) => (
              <button key={k} type="button" role="tab" data-k={k} id={`tab-${k}`} aria-controls="panel-mapear" tabIndex={pestana === k ? 0 : -1} aria-selected={pestana === k} onClick={() => setPestana(k)}
                className={`-mb-px flex min-w-0 flex-col items-center gap-1 border-b-[3px] px-0.5 pb-2 pt-2.5 text-xs font-bold transition-colors ${pestana === k ? "border-guinda text-guinda" : "border-transparent text-neutral-600 hover:text-guinda"}`}>
                <span className="relative"><Ic style={{ width: 18, height: 18 }} /><Insignia n={num[`#${k}`]} className="absolute -right-3.5 -top-1.5" /></span>
                {t}
              </button>
            ))}
          </div>
          {(modificado || previo) && (
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 bg-guinda/[0.04] px-4 py-1.5 text-xs">
              <span role="status" className="min-w-0 text-neutral-700">{previo ? "Mapa predeterminado" : num.total ? <><b className="tabular-nums text-neutral-900">{num.total}</b> {num.total === 1 ? "ajuste activo" : "ajustes activos"}</> : mapaListo === NINGUNO ? "Mapa en blanco" : "Mapa modificado"}</span>
              {previo
                ? <button type="button" onClick={() => poner(previo)} className="shrink-0 rounded py-1 font-semibold text-guinda hover:underline">Deshacer</button>
                : <button type="button" onClick={aFabrica} className="flex shrink-0 items-center gap-1.5 rounded py-1 font-semibold text-guinda hover:underline"><RotateCcw style={{ width: 13, height: 13 }} /> Volver al predeterminado</button>}
            </div>
          )}
          <div id="panel-mapear" role="tabpanel" aria-labelledby={`tab-${pestana}`} className="divide-y divide-neutral-200">

        {pestana === "contenido" && (
          <>
            <Seccion titulo="Empieza con un mapa listo" activa={!!mapaListo} estado={mapaListo ? mapaListo[1] : "Combinación propia"} {...abre("listos")}>
              <div role="group" aria-label="Mapas listos" className="grid grid-cols-2 gap-2">
                {MAPAS.filter((x) => recursos || !x[3].recursos).map(([k, t, d, m]) => {
                  const si = mapaListo?.[0] === k;
                  return (
                    <button key={k} type="button" aria-pressed={si} onClick={() => setO(aplicaMapa(m.medida === "tasa" && grupo ? { ...m, medida: "derecho" } : m))} className={`min-w-0 rounded-lg border px-3 py-2.5 text-left transition-colors ${si ? "border-guinda bg-guinda/[0.07]" : "border-neutral-300 hover:border-neutral-500"}`}>
                      <span className={`block text-[13px] font-bold leading-snug ${si ? "text-guindaDark" : "text-neutral-900"}`}>{t}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-neutral-600">{d}</span>
                    </button>
                  );
                })}
              </div>
              <Nota>El mapa usa el lugar y la institución que elijas en los filtros. Lo demás se ajusta en las secciones de abajo.</Nota>
            </Seccion>

            <Seccion titulo="Color de los municipios" activa={o.municipios !== "ninguno"} estado={COLOR_MUN[colorMun]} {...abre("municipios")}>
              {o.municipios === "concentracion" && (
                <label className="block"><Etq>Qué se cuenta</Etq>
                  <select value={contar} onChange={(e) => cambia("contar", e.target.value)} className={inputCls}>
                    <option value="unidades">Unidades</option>
                    <option value="hospitales">Hospitales</option>
                    {recursos && GRUPOS_RECURSO.map((gr) => <optgroup key={gr} label={gr}>{RECURSOS.filter((x) => x.grupo === gr).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}
                  </select>
                </label>
              )}
              <OpcionesLista etiqueta="Color de los municipios" value={colorMun} onChange={cambiaColorMun} opciones={[
                ["conteo", COLOR_MUN.conteo, "Cuántas hay. Resalta los municipios más poblados."],
                ["tasa", COLOR_MUN.tasa, "Para comparar lugares de distinto tamaño. Es la forma usada entre países."],
                ...(grupo ? [["derecho", COLOR_MUN.derecho, `Solo ${grupo.nombre}: a quienes atiende la institución elegida.`]] : []),
                ["densidad", COLOR_MUN.densidad, "Qué tan juntas están en el territorio."],
                ["jurisdiccion", COLOR_MUN.jurisdiccion, "Un color por jurisdicción."],
                ["ninguno", COLOR_MUN.ninguno, "Fondo neutro, por ejemplo para mostrar puntos."],
              ]} />
              {pideTasa && (
                <>
                  <Nota>{notaMedida}</Nota>
                  {baseTasa === "derecho" ? <Nota>{grupo.aviso}</Nota> : !grupo && <Nota>{pistaDerecho(selInst)}</Nota>}
                </>
              )}
              {o.municipios === "concentracion" && med.rec && <Nota>Recursos al cierre de 2025. Solo los reportan las instituciones públicas.</Nota>}
              {o.municipios === "concentracion" && (
                <details className="group rounded-lg border border-neutral-200">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-semibold text-neutral-800">Ajustar colores y rangos <ChevronDown className="text-neutral-500 transition-transform group-open:rotate-180" style={{ width: 15, height: 15 }} /></summary>
                  <div className="space-y-4 px-3 pb-4 pt-1">
                  <div>
                    <Etq>Paleta</Etq>
                    <select value={grupoPal} onChange={(e) => setGrupoPal(e.target.value)} aria-label="Tipo de paleta" className={`${inputCls} mb-1.5`}>{GRUPOS_PALETA.map((gr) => <option key={gr}>{gr}</option>)}</select>
                    {grupoPal === "Padecimiento" && <p className="mb-1.5 text-xs leading-snug text-neutral-600">Colores de los listones de concientización más usados; no son oficiales.</p>}
                    {grupoPal === "Daltonismo" && <p className="mb-1.5 text-xs leading-snug text-neutral-600">Se distinguen con daltonismo y al imprimir en escala de grises.</p>}
                    {grupoPal === "Personalizada" ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {o.paletaPersonal.map((c, i) => (
                        <span key={i} className="relative">
                          <input type="color" value={c} aria-label={`Color ${i + 1}`} onChange={(e) => setO((p) => ({ ...p, paleta: "personal", paletaPersonal: p.paletaPersonal.map((x, k) => (k === i ? e.target.value : x)) }))} className="h-9 w-10 cursor-pointer rounded border border-neutral-200" />
                          {o.paletaPersonal.length > 2 && <button type="button" aria-label="Quitar color" onClick={() => setO((p) => ({ ...p, paletaPersonal: p.paletaPersonal.filter((_, k) => k !== i) }))} className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-neutral-700 text-white"><X style={{ width: 10, height: 10 }} /></button>}
                        </span>
                      ))}
                      {o.paletaPersonal.length < 6 && <button type="button" onClick={() => setO((p) => ({ ...p, paletaPersonal: [...p.paletaPersonal, p.paletaPersonal[p.paletaPersonal.length - 1]] }))} className="grid h-9 w-10 place-items-center rounded border border-dashed border-neutral-300 text-neutral-500 hover:border-guinda hover:text-guinda" aria-label="Agregar color"><Plus style={{ width: 15, height: 15 }} /></button>}
                    </div>
                    <p className="text-[11px] text-neutral-500">Del valor más bajo (izquierda) al más alto (derecha); los tonos intermedios se calculan solos.</p>
                    <BotonPaleta nombre={o.paleta === "personal" ? "Usando paleta personalizada" : "Usar paleta personalizada"} activa={o.paleta === "personal"} onClick={() => cambia("paleta", "personal")} colores={rampa(o.invertir ? [...o.paletaPersonal].reverse() : o.paletaPersonal, o.clases)} />
                  </div>
                    ) : (
                      <div className="max-h-56 space-y-0.5 overflow-y-auto">
                        {PALETAS_SECUENCIALES.filter((p) => p.grupo === grupoPal).map((p) => <BotonPaleta key={p.id} nombre={p.nombre} activa={o.paleta === p.id} onClick={() => cambia("paleta", p.id)} colores={rampa(o.invertir ? [...p.c].reverse() : p.c, o.clases)} />)}
                      </div>
                    )}
                    <div className="mt-2"><Interruptor checked={o.invertir} onChange={(v) => cambia("invertir", v)}>Invertir (oscuro = menos)</Interruptor></div>
                  </div>
                  <Deslizador label="Cuántos colores" value={o.clases} min={3} max={7} step={1} onChange={(v) => cambia("clases", v)} />
                  <label className="block"><Etq>Cómo se reparten los rangos</Etq>
                    <select value={o.metodo} onChange={(e) => cambia("metodo", e.target.value)} className={inputCls}>{METODOS.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
                  </label>
                  </div>
                </details>
              )}
              {o.municipios === "jurisdiccion" && (
                <div>
                  <Etq>Colores</Etq>
                  <div className="space-y-0.5">{PALETAS_CATEGORICAS.map((p) => <BotonPaleta key={p.id} nombre={p.nombre} activa={o.paletaCat === p.id} onClick={() => cambia("paletaCat", p.id)} colores={coloresDistintos(p.c, 8).slice(0, 8)} />)}</div>
                  {!prep?.nacional && <div className="mt-2"><Interruptor checked={o.numJur} onChange={(v) => cambia("numJur", v)}>Número en el mapa y la leyenda</Interruptor></div>}
                  {cargandoJur && <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-600"><Loader2 className="animate-spin" style={{ width: 13, height: 13 }} /> Cargando jurisdicciones…</p>}
                  <p className="mt-2 text-xs leading-snug text-neutral-600">Cada municipio toma la jurisdicción de la mayoría de sus unidades en el catálogo CLUES.</p>
                </div>
              )}
            </Seccion>

            <Seccion titulo="Unidades como puntos" activa={en.puntos} estado={!en.puntos ? "Ocultas" : `${fmtN(prep?.puntos.length ?? 0)}, ${o.puntos.color === "nivel" ? "color por nivel" : o.puntos.color === "institucion" ? "color por institución" : "un solo color"}${recPuntos ? `, tamaño según ${recPuntos.nombre.toLowerCase()}` : ""}`} {...abre("puntos")}>
              <Interruptor checked={o.puntos.ver} onChange={(v) => cambiaEn("puntos", "ver", v)}>Mostrar puntos</Interruptor>
              {o.puntos.ver && (
                <>
                  <div><Etq>Color</Etq><Opciones etiqueta="Color de los puntos" value={o.puntos.color} onChange={(v) => cambiaEn("puntos", "color", v)} opciones={[["nivel", "Por nivel"], ["institucion", "Por institución"], ["unico", "Uno solo"]]} /></div>
                  {o.puntos.color === "unico" && <Colores label="Color" value={o.puntos.colorUnico} onChange={(c) => cambiaEn("puntos", "colorUnico", c)} colores={[C.guindaDark, C.dorado, "#235B4E", "#111827"]} libre />}
                  {recursos && (
                    <label className="block"><Etq>Tamaño según</Etq>
                      <select value={o.puntos.segun} onChange={(e) => setO((p) => ({ ...p, puntos: { ...p.puntos, segun: e.target.value, tam: null } }))} className={inputCls}>
                        <option value="igual">Todos iguales</option>
                        {GRUPOS_RECURSO.map((gr) => <optgroup key={gr} label={gr}>{RECURSOS.filter((x) => x.grupo === gr).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}
                      </select>
                    </label>
                  )}
                  {recPuntos && <Nota>El área de cada punto crece con su cantidad. Solo aparecen las unidades que reportan {recPuntos.id === "enf" ? "personal de enfermería" : `algún ${recPuntos.uno}`.replace(/^algún (cama|ambulancia|incubadora)/, "alguna $1")}.</Nota>}
                  <Deslizador label={recPuntos ? "Tamaño del mayor" : "Tamaño"} value={tamPuntos(o, prep?.puntos.length ?? 0, prep)} min={1} max={recPuntos ? 24 : 12} step={0.5} onChange={(v) => cambiaEn("puntos", "tam", v)} fmt={(v) => (o.puntos.tam == null ? `${v}, automático` : v)} />
                  <Deslizador label="Opacidad" value={o.puntos.opacidad} min={0.2} max={1} step={0.05} onChange={(v) => cambiaEn("puntos", "opacidad", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                  {o.puntos.color === "nivel" && <Interruptor checked={o.puntos.formas} onChange={(v) => cambiaEn("puntos", "formas", v)}>Forma distinta por nivel</Interruptor>}
                  <Interruptor checked={o.puntos.contorno} onChange={(v) => cambiaEn("puntos", "contorno", v)}>Contorno blanco</Interruptor>
                </>
              )}
            </Seccion>

            <Seccion titulo="Establecimientos de interés" activa={en.interes} estado={en.interes ? `${seleccion.length} elegido${seleccion.length > 1 ? "s" : ""}` : "Ninguno"} {...abre("interes")}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" style={{ width: 15, height: 15 }} />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Busca por CLUES o nombre" className={`${inputCls} pl-9`} />
          </div>
          {resultados.length > 0 && (
            <ul className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200">
              {resultados.map((u) => (
                <li key={u.CLUES}>
                  <button type="button" onClick={() => { setSelClues((s) => [...s, u.CLUES]); setBusca(""); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-neutral-50">
                    <Plus className="text-guinda" style={{ width: 14, height: 14, flexShrink: 0 }} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-neutral-800">{titleCase(u["NOMBRE DE LA UNIDAD"])}</span><span className="text-neutral-500">{u.CLUES} · {titleCase(u.MUNICIPIO)}</span></span>
                    {u.LATITUD == null && <span className="text-[10px] text-neutral-400">sin ubicación</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {busca.trim().length >= 2 && !resultados.length && <p className="text-xs text-neutral-500">Sin coincidencias dentro de los filtros activos.</p>}
          {seleccion.length > 0 && (
            <>
              <ol className="space-y-1">
                {seleccion.map((u, i) => (
                  <li key={u.CLUES} className="flex items-center gap-2 rounded-lg bg-neutral-50 px-2 py-1.5 text-xs">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white" style={{ background: o.colorSel }}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{titleCase(u["NOMBRE DE LA UNIDAD"])}</span>
                    {i > 0 && <button type="button" aria-label="Subir" onClick={() => setSelClues((s) => { const c = [...s]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })} className="text-neutral-400 hover:text-guinda"><ArrowUp style={{ width: 14, height: 14 }} /></button>}
                    <button type="button" aria-label="Quitar" onClick={() => setSelClues((s) => s.filter((c) => c !== u.CLUES))} className="text-neutral-400 hover:text-guinda"><X style={{ width: 14, height: 14 }} /></button>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => setSelClues([])} className="flex items-center gap-1 text-xs font-semibold text-guinda hover:underline"><Trash2 style={{ width: 13, height: 13 }} /> Quitar todos</button>
              <div><Etq>Etiqueta en el mapa</Etq><Opciones value={o.etiquetaSel} onChange={(v) => cambia("etiquetaSel", v)} opciones={[["numero", "Número"], ["ninguna", "Sin número"], ["nombre", "Nombre"], ["clues", "CLUES"]]} /></div>
              <Deslizador label="Tamaño del marcador" value={o.tamSel} min={0.5} max={2.5} step={0.1} onChange={(v) => cambia("tamSel", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
              <Colores label="Color de resaltado" value={o.colorSel} onChange={(c) => cambia("colorSel", c)} colores={[C.dorado, C.guinda, "#111827", "#0284c7"]} />
              <Interruptor checked={o.soloSeleccion} onChange={(v) => cambia("soloSeleccion", v)}>Mostrar solo estos establecimientos</Interruptor>
            </>
          )}
          {!seleccion.length && <Nota>Se marcan en el mapa y aparecen en la leyenda.</Nota>}
            </Seccion>

            <Seccion titulo="Áreas de cobertura" activa={en.cobertura} estado={en.cobertura ? `A ${o.cobertura.km} km` : "No"} {...abre("cobertura")}>
              <Interruptor checked={o.cobertura.ver} onChange={(v) => cambiaEn("cobertura", "ver", v)}>Mostrar áreas de cobertura</Interruptor>
              {o.cobertura.ver && (
                <>
                  <Deslizador label="Radio" value={o.cobertura.km} min={1} max={60} step={1} onChange={(v) => cambiaEn("cobertura", "km", v)} fmt={(v) => `${v} km`} />
                  <div><Etq>Alrededor de</Etq><Opciones etiqueta="Alrededor de" value={o.cobertura.de} onChange={(v) => cambiaEn("cobertura", "de", v)} opciones={[["todas", "Todas las unidades"], ["nivel23", "2.º y 3.er nivel"], ["seleccion", "Las de interés"]]} /></div>
                  {o.cobertura.de === "seleccion" && !en.interes && <Nota>Primero elige establecimientos en la sección anterior.</Nota>}
                  <Colores label="Color" value={o.cobertura.color} onChange={(c) => cambiaEn("cobertura", "color", c)} colores={["#0284c7", "#16a34a", C.dorado, C.guinda, "#7c3aed"]} />
                  <Deslizador label="Opacidad" value={o.cobertura.opacidad} min={0.1} max={0.8} step={0.05} onChange={(v) => cambiaEn("cobertura", "opacidad", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                  <Nota>Distancia en línea recta; lo que queda sin color está a más de {o.cobertura.km} km.</Nota>
                </>
              )}
            </Seccion>

            <Seccion titulo="Mapa de calor" activa={en.calor} estado={en.calor ? `Radio de ${o.calor.radioKm} km` : "No"} {...abre("calor")}>
              <Interruptor checked={o.calor.ver} onChange={(v) => cambiaEn("calor", "ver", v)}>Mostrar mapa de calor</Interruptor>
              {o.calor.ver && (
                <>
                  {o.municipios !== "ninguno" && <Nota>Se lee mejor sin color en los municipios. <button type="button" onClick={() => cambiaColorMun("ninguno")} className="font-semibold text-guinda hover:underline">Quitar color</button></Nota>}
                  <Deslizador label="Radio de suavizado" value={o.calor.radioKm} min={2} max={80} step={1} onChange={(v) => cambiaEn("calor", "radioKm", v)} fmt={(v) => `${v} km`} />
                  <Deslizador label="Detalle" value={o.calor.resolucion} min={60} max={300} step={10} onChange={(v) => cambiaEn("calor", "resolucion", v)} />
                  <Deslizador label="Opacidad" value={o.calor.opacidad} min={0.2} max={1} step={0.05} onChange={(v) => cambiaEn("calor", "opacidad", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                  <label className="block"><Etq>Paleta</Etq>
                    <select value={o.calor.paleta} onChange={(e) => cambiaEn("calor", "paleta", e.target.value)} className={inputCls}>
                      {GRUPOS_PALETA.filter((x) => x !== "Personalizada").map((gr) => <optgroup key={gr} label={gr}>{PALETAS_SECUENCIALES.filter((p) => p.grupo === gr).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>)}
                    </select>
                  </label>
                </>
              )}
            </Seccion>

            <Seccion titulo="Servicios de salud de INEGI" activa={en.salud} estado={!en.salud ? "No" : o.det.salud === "comparar" ? "Comparados con CLUES" : "Visibles"} {...abre("salud")}>
              {!usaDetalle ? pideEntidad("comparar los servicios de salud del Marco Geoestadístico con las unidades CLUES") : (
                <div>
                <Opciones value={o.det.salud} onChange={(v) => cambiaEn("det", "salud", v)} opciones={[["no", "No"], ["todos", "Mostrar"], ["comparar", "Comparar con CLUES"]]} />
                {o.det.salud === "comparar" && (
                  <div className="mt-2 space-y-2">
                    <Deslizador label="Distancia máxima a una CLUES" value={o.det.radio} min={50} max={2000} step={50} onChange={(v) => cambiaEn("det", "radio", v)} fmt={(v) => `${v} m`} />
                    {prep?.saludComp && (
                      <>
                        <p className="text-xs text-neutral-700">{fmtN(prep.saludComp.length)} servicios de salud en el área; <b className="text-red-700">{fmtN(prep.saludComp.filter((x) => !x.con).length)} sin unidad CLUES</b> a {o.det.radio} m o menos.</p>
                        <button type="button" onClick={descargarComparacion} className="flex items-center gap-1.5 text-xs font-semibold text-guinda hover:underline"><Download style={{ width: 13, height: 13 }} /> Descargar comparación (CSV)</button>
                      </>
                    )}
                    <p className="text-xs leading-snug text-neutral-600">Compara contra las unidades del filtro activo. Útil para detectar establecimientos sin CLUES o coordenadas por revisar.</p>
                  </div>
                )}
                </div>
              )}
              {cargando("Cargando servicios…")}
            </Seccion>
          </>
        )}

        {pestana === "capas" && (
          <>
            <Seccion titulo="Límites y países vecinos" estado={lista(o.elementos.paises && "países vecinos", o.bordesMun && "municipios", o.contorno.modo !== "no" && !prep?.nacional && "contorno del área", o.contornoJur.ver && "jurisdicciones") || "Ninguno"} activa {...abre("limites")}>
              <Interruptor checked={o.elementos.paises} onChange={(v) => cambiaEn("elementos", "paises", v)}>Países vecinos</Interruptor>
              <Interruptor checked={o.bordesMun} onChange={(v) => cambia("bordesMun", v)}>Límites municipales</Interruptor>
              <Interruptor checked={o.contornoJur.ver} onChange={(v) => cambiaEn("contornoJur", "ver", v)}>Contorno de jurisdicciones sanitarias</Interruptor>
              {o.contornoJur.ver && (
                <div className="space-y-3 border-l-2 border-neutral-200 pl-3">
                  <Deslizador label="Grosor" value={o.contornoJur.grosor} min={1} max={8} step={0.5} onChange={(v) => cambiaEn("contornoJur", "grosor", v)} />
                  <Colores label="Color" value={o.contornoJur.color} onChange={(c) => cambiaEn("contornoJur", "color", c)} colores={["#111827", "#ffffff", C.guindaDark, C.dorado]} />
                  {cargandoJur && <p className="flex items-center gap-1.5 text-xs text-neutral-600"><Loader2 className="animate-spin" style={{ width: 13, height: 13 }} /> Cargando jurisdicciones…</p>}
                </div>
              )}
              <div>
                <Etq>Contorno del área elegida</Etq>
                {prep?.nacional ? <Nota>Se usa cuando filtras entidades o municipios.</Nota> : (
                  <>
                    <Opciones etiqueta="Contorno del área" value={o.contorno.modo} onChange={(v) => cambiaEn("contorno", "modo", v)} opciones={[["fusionado", "Solo el borde"], ["municipios", "Por municipio"], ["no", "Sin contorno"]]} />
                    {o.contorno.modo !== "no" && (
                      <div className="mt-3 space-y-3 border-l-2 border-neutral-200 pl-3">
                        <Deslizador label="Grosor" value={o.contorno.grosor} min={0.5} max={8} step={0.25} onChange={(v) => cambiaEn("contorno", "grosor", v)} />
                        <Colores label="Color" value={o.contorno.color} onChange={(c) => cambiaEn("contorno", "color", c)} colores={["#1f2937", "#6b7280", C.guindaDark, C.dorado, "#ffffff"]} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </Seccion>

            <Seccion titulo="Nombres" activa={en.nombres} estado={lista(o.etiquetas.entidades && "entidades", o.etiquetas.municipios && "municipios", o.etiquetas.jurisdicciones && "jurisdicciones", o.ref.localidades && "localidades", o.elementos.paises && o.etiquetas.paises && "países") || "Ninguno"} {...abre("nombres")}>
              <Interruptor checked={o.etiquetas.entidades} onChange={(v) => cambiaEn("etiquetas", "entidades", v)}>Entidades</Interruptor>
              <Interruptor checked={o.etiquetas.municipios} onChange={(v) => cambiaEn("etiquetas", "municipios", v)}>Municipios</Interruptor>
              {o.etiquetas.municipios && prep?.munsEstudio.length > 160 && <Nota>Aparecen con 160 municipios o menos; ahora hay {fmtN(prep.munsEstudio.length)}.</Nota>}
              <Interruptor checked={o.etiquetas.jurisdicciones} onChange={(v) => cambiaEn("etiquetas", "jurisdicciones", v)}>Jurisdicciones</Interruptor>
              <Interruptor checked={o.ref.localidades} onChange={(v) => cambiaEn("ref", "localidades", v)}>Localidades principales</Interruptor>
              {o.ref.localidades && (
                <div className="space-y-3 border-l-2 border-neutral-200 pl-3">
                  <Deslizador label="Cuántas" value={o.ref.localidadesN} min={3} max={60} step={1} onChange={(v) => cambiaEn("ref", "localidadesN", v)} />
                  <Interruptor checked={o.ref.localidadesRurales} onChange={(v) => cambiaEn("ref", "localidadesRurales", v)}>Incluir rurales</Interruptor>
                </div>
              )}
              {o.elementos.paises && <Interruptor checked={o.etiquetas.paises} onChange={(v) => cambiaEn("etiquetas", "paises", v)}>Países vecinos</Interruptor>}
              <Nota>Los nombres que se encimarían se omiten.</Nota>
            </Seccion>

            <Seccion titulo="Carreteras y caminos" activa={en.vias} estado={lista(o.ref.carreteras === "todas" ? "carreteras" : o.ref.carreteras === "principales" && "cuota y federales", usaDetalle && o.ref.caminos && "caminos", o.ref.casetas && "casetas", usaDetalle && o.det.ferreas && "vías férreas") || "No"} {...abre("vias")}>
              <div><Etq>Carreteras</Etq><Opciones etiqueta="Carreteras" value={o.ref.carreteras} onChange={(v) => cambiaEn("ref", "carreteras", v)} opciones={[["no", "No"], ["principales", "Cuota y federales"], ["todas", "Todas"]]} /></div>
              <Interruptor checked={o.ref.casetas} onChange={(v) => cambiaEn("ref", "casetas", v)}>Casetas de cobro</Interruptor>
              {usaDetalle ? (
                <>
                  <Interruptor checked={o.ref.caminos} onChange={(v) => cambiaEn("ref", "caminos", v)}>Caminos (la mayoría sin pavimento)</Interruptor>
                  <Interruptor checked={o.det.ferreas} onChange={(v) => cambiaEn("det", "ferreas", v)}>Vías férreas</Interruptor>
                </>
              ) : pideEntidad("mostrar caminos y vías férreas")}
              {(o.ref.carreteras !== "no" || (usaDetalle && o.ref.caminos)) && (
                <>
                  <Interruptor checked={o.ref.numeros} onChange={(v) => cambiaEn("ref", "numeros", v)}>Número de carretera</Interruptor>
                  <Deslizador label="Grosor" value={o.ref.grosorVias} min={0.4} max={2.5} step={0.1} onChange={(v) => cambiaEn("ref", "grosorVias", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                </>
              )}
              {cargando("Cargando carreteras…")}
              <Nota>Datos oficiales: Red Nacional de Caminos 2026 (INEGI, SICT e IMT). El color y el grosor dependen del tipo de vía.</Nota>
            </Seccion>

            <Seccion titulo="Localidades y AGEB" activa={en.marco} estado={lista(o.ref.locPoligonos !== "no" && "localidades amanzanadas", o.ref.rurales && "rurales", o.ref.ageb !== "no" && "AGEB") || "No"} {...abre("marco")}>
              <div><Etq>Localidades amanzanadas</Etq><Opciones etiqueta="Localidades amanzanadas" value={o.ref.locPoligonos} onChange={(v) => cambiaEn("ref", "locPoligonos", v)} opciones={[["no", "No"], ["urbanas", "Urbanas"], ["todas", "Urbanas y rurales"]]} /></div>
              <Interruptor checked={o.ref.rurales} onChange={(v) => cambiaEn("ref", "rurales", v)}>Localidades rurales (puntos)</Interruptor>
              <div>
                <Etq>Áreas geoestadísticas básicas (AGEB)</Etq>
                {entsAgeb.length ? <Opciones etiqueta="AGEB" value={o.ref.ageb} onChange={(v) => cambiaEn("ref", "ageb", v)} opciones={[["no", "No"], ["urbanas", "Urbanas"], ["todas", "Urbanas y rurales"]]} /> : <Nota>Para verlas, elige entidades o municipios en los filtros.</Nota>}
              </div>
              {cargando("Cargando localidades…")}
              <Nota>Marco Geoestadístico Integrado 2025 (INEGI).</Nota>
            </Seccion>

            <Seccion titulo="Manzanas y calles" activa={en.calles} estado={lista(usaDetalle && o.det.manzanas !== "no" && "manzanas", usaDetalle && o.det.calles !== "no" && "calles", usaDetalle && o.det.nombresCalles && "nombres de avenidas") || "No"} {...abre("calles")}>
              {!usaDetalle ? pideEntidad("mostrar manzanas y calles") : (
                <>
                  <div><Etq>Manzanas</Etq><Opciones etiqueta="Manzanas" value={o.det.manzanas} onChange={(v) => cambiaEn("det", "manzanas", v)} opciones={[["no", "No"], ["urbanas", "Urbanas"], ["todas", "Urbanas y rurales"]]} /></div>
                  <div><Etq>Calles</Etq><Opciones etiqueta="Calles" value={o.det.calles} onChange={(v) => cambiaEn("det", "calles", v)} opciones={[["no", "No"], ["principales", "Principales"], ["todas", "Todas"]]} /></div>
                  <Interruptor checked={o.det.nombresCalles} onChange={(v) => cambiaEn("det", "nombresCalles", v)}>Nombres de avenidas y bulevares</Interruptor>
                  {cargando("Cargando calles…")}
                  <Nota>Pensado para mapas de un municipio o una localidad. Marco Geoestadístico 2025 (INEGI).</Nota>
                </>
              )}
            </Seccion>

            <Seccion titulo="Ríos y cuerpos de agua" activa={en.agua} estado={lista(o.ref.agua && "ríos y lagos principales", usaDetalle && o.det.agua && "detalle de INEGI") || "No"} {...abre("agua")}>
              <Interruptor checked={o.ref.agua} onChange={(v) => cambiaEn("ref", "agua", v)}>Ríos y lagos principales</Interruptor>
              {usaDetalle ? <Interruptor checked={o.det.agua} onChange={(v) => cambiaEn("det", "agua", v)}>Corrientes y cuerpos de agua a detalle (INEGI)</Interruptor> : pideEntidad("mostrar el detalle de INEGI")}
              {cargando("Cargando agua…")}
              <Nota>Los principales son de Natural Earth, a escala nacional.</Nota>
            </Seccion>
          </>
        )}

        {pestana === "diseno" && (
          <>
            <Seccion titulo="Título y textos" estado={o.titulo !== null || o.subtitulo !== null || o.notas ? "Personalizados" : "Automáticos"} activa={o.titulo !== null || o.subtitulo !== null || !!o.notas} {...abre("textos")}>
              <label className="block"><Etq>Título</Etq><input value={opc.titulo} onChange={(e) => cambia("titulo", e.target.value)} className={inputCls} /></label>
              <label className="block"><Etq>Subtítulo</Etq><input value={opc.subtitulo} onChange={(e) => cambia("subtitulo", e.target.value)} className={inputCls} /></label>
              {(o.titulo !== null || o.subtitulo !== null) && <button type="button" onClick={() => setO((p) => ({ ...p, titulo: null, subtitulo: null }))} className="text-xs font-semibold text-guinda hover:underline">Volver a los textos automáticos</button>}
              <label className="block"><Etq>Nota adicional</Etq><textarea rows={2} value={o.notas} onChange={(e) => cambia("notas", e.target.value)} placeholder="Ej. Elaboración propia con datos de…" className={inputCls} /></label>
            </Seccion>

            <Seccion titulo="Tamaño y encuadre" estado={`${formato.nombre}${vista ? ", encuadre manual" : ""}`} {...abre("tamano")}>
              <label className="block"><Etq>Tamaño</Etq>
                <select value={o.formato} onChange={(e) => cambia("formato", e.target.value)} className={inputCls}>{FORMATOS.map((f) => <option key={f.id} value={f.id}>{f.nombre} ({f.w}×{f.h})</option>)}</select>
              </label>
              <div><Etq>Encuadre</Etq><Opciones etiqueta="Encuadre" value={o.encuadre} onChange={(v) => cambia("encuadre", v)} opciones={[["estudio", "Área filtrada"], ["puntos", "Ajustar a los puntos"]]} /></div>
              <Deslizador label="Margen alrededor del área" value={o.margen} min={0} max={25} step={1} onChange={(v) => cambia("margen", v)} fmt={(v) => `${v}%`} />
              <Deslizador label="Margen de la imagen" value={o.margenLienzo} min={0} max={8} step={0.2} onChange={(v) => cambia("margenLienzo", v)} fmt={(v) => (v === 0 ? "sin margen" : v.toFixed(1))} />
              <Nota>También puedes arrastrar el mapa para moverlo y usar los botones + y − para acercarlo.</Nota>
            </Seccion>

            <Seccion titulo="Leyenda" estado={!o.elementos.leyenda ? "Oculta" : o.posLeyenda === "panel" ? "Fuera del mapa" : "Dentro del mapa"} {...abre("leyenda")}>
              <Interruptor checked={o.elementos.leyenda} onChange={(v) => cambiaEn("elementos", "leyenda", v)}>Mostrar leyenda</Interruptor>
              {o.elementos.leyenda && (
                <>
                  <div><Etq>Posición</Etq><Opciones etiqueta="Posición de la leyenda" value={o.posLeyenda} onChange={(v) => cambia("posLeyenda", v)} opciones={[["panel", "Fuera del mapa"], ["sup-izq", "Arriba izq."], ["sup-der", "Arriba der."], ["inf-izq", "Abajo izq."], ["inf-der", "Abajo der."]]} /></div>
                  <label className="block"><Etq>Encabezado</Etq><input value={o.tituloLeyenda} onChange={(e) => cambia("tituloLeyenda", e.target.value)} className={inputCls} /></label>
                  <div>
                    <Etq>Textos (vacío = automático)</Etq>
            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {textosLeyenda.map(({ t, titulo }, i) => (
                <input key={`${i}-${t}`} value={o.textosLeyenda[t] ?? ""} placeholder={t} onChange={(e) => setO((p) => ({ ...p, textosLeyenda: { ...p.textosLeyenda, [t]: e.target.value } }))}
                  className={`${inputCls} ${titulo ? "font-bold" : "ml-3 w-[calc(100%-0.75rem)] text-xs"}`} />
              ))}
            </div>
            {Object.values(o.textosLeyenda).some(Boolean) && <button type="button" onClick={() => cambia("textosLeyenda", {})} className="mt-2 text-xs font-semibold text-guinda hover:underline">Volver a los textos automáticos</button>}
                  </div>
                </>
              )}
            </Seccion>

            <Seccion titulo="Elementos y fondo" estado={lista(o.elementos.norte && "norte", o.elementos.escala && "escala", o.elementos.marco && "marco", o.elementos.notas && "fuente", o.elementos.inset && "mapa de ubicación") || "Ninguno"} {...abre("elementos")}>
              {[["norte", "Norte"], ["escala", "Escala"], ["marco", "Marco del mapa"], ["notas", "Notas y fuente"], ["inset", "Mapa de ubicación"]].map(([k, t]) => <Interruptor key={k} checked={o.elementos[k]} onChange={(v) => cambiaEn("elementos", k, v)}>{t}</Interruptor>)}
              {o.elementos.inset && (
                <div className="space-y-3 border-l-2 border-neutral-200 pl-3">
                  {prep?.nacional && <Nota>Aparece al filtrar: con entidades, muestra el país; con municipios, su entidad.</Nota>}
                  <Deslizador label="Tamaño" value={o.tamInset} min={0.35} max={1} step={0.05} onChange={(v) => cambia("tamInset", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
                  <Colores label="Color del área" value={o.colorInset} onChange={(c) => cambia("colorInset", c)} colores={[C.guinda, C.dorado, "#235B4E", "#0868ac"]} />
                </div>
              )}
              <div><Etq>Mar</Etq><Opciones etiqueta="Color del mar" value={o.colorMar} onChange={(v) => cambia("colorMar", v)} opciones={[["#e4eff5", "Azul claro"], ["#ffffff", "Blanco"], ["#f3f4f6", "Gris claro"]]} /></div>
              <div><Etq>Fondo de la imagen</Etq><Opciones etiqueta="Fondo de la imagen" value={o.colorFondo} onChange={(v) => cambia("colorFondo", v)} opciones={[["#ffffff", "Blanco"], ["#faf7f2", "Crema"], ["#f3f4f6", "Gris claro"]]} /></div>
            </Seccion>

            <Seccion titulo="Tipografía" estado={o.fuenteTitulos === o.fuenteTexto ? fuentePorId(o.fuenteTitulos).nombre : `${fuentePorId(o.fuenteTitulos).nombre} y ${fuentePorId(o.fuenteTexto).nombre}`} {...abre("tipografia")}>
              {[["fuenteTitulos", "Fuente de los títulos"], ["fuenteTexto", "Fuente del texto"]].map(([k, t]) => (
                <label key={k} className="block"><Etq>{t}</Etq>
                  <select value={o[k]} onChange={(e) => cambia(k, e.target.value)} className={inputCls} style={{ fontFamily: `"${fuentePorId(o[k]).css}"` }}>{FUENTES.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select>
                </label>
              ))}
              <Deslizador label="Tamaño del texto" value={o.escalaTexto} min={0.7} max={1.5} step={0.05} onChange={(v) => cambia("escalaTexto", v)} fmt={(v) => `${Math.round(v * 100)}%`} />
              <div><Etq>Título</Etq><Opciones etiqueta="Alineación del título" value={o.alinearTitulo} onChange={(v) => cambia("alinearTitulo", v)} opciones={[["izquierda", "A la izquierda"], ["centro", "Centrado"]]} /></div>
              <div><Etq>Grosor del título</Etq><Opciones etiqueta="Grosor del título" value={o.pesoTitulo} onChange={(v) => cambia("pesoTitulo", v)} opciones={[[500, "Normal"], [700, "Negrita"], [800, "Extra negrita"]]} /></div>
              <Colores label="Color de títulos" value={o.colorTitulo} onChange={(c) => cambia("colorTitulo", c)} colores={["#111827", C.guindaDark, "#10312B", "#1F5E8C"]} libre />
              <Nota>El PNG incluye la fuente. El SVG solo guarda su nombre: para editarlo, instala la fuente (gratuita en Google Fonts).</Nota>
            </Seccion>

            <Seccion titulo="Logo" activa={!!logo} estado={logo ? "Cargado" : "Sin logo"} {...abre("logo")}>
          {logo ? (
            <>
              <div className="flex items-center gap-3"><img src={logo.src} alt="Logo cargado" className="h-12 max-w-[140px] rounded border border-neutral-200 bg-white object-contain p-1" /><button type="button" onClick={quitarLogo} className="flex items-center gap-1 text-xs font-semibold text-guinda hover:underline"><Trash2 style={{ width: 13, height: 13 }} /> Quitar</button></div>
              <div><Etq>Posición</Etq><Opciones value={o.logo.pos} onChange={(v) => cambiaEn("logo", "pos", v)} opciones={[["sup-izq", "Arriba izq."], ["sup-der", "Arriba der."], ["inf-izq", "Abajo izq."], ["inf-der", "Abajo der."]]} /></div>
              <Deslizador label="Tamaño" value={o.logo.tam} min={4} max={18} step={0.5} onChange={(v) => cambiaEn("logo", "tam", v)} />
            </>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-300 px-3 py-4 text-sm font-semibold text-guinda hover:border-guinda">
              <Upload style={{ width: 16, height: 16 }} /> Subir logo (PNG, JPG o SVG)
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" onChange={(e) => subirLogo(e.target.files?.[0])} />
            </label>
          )}
              <Nota>Usa una imagen con fondo transparente. Se guarda solo en este navegador.</Nota>
            </Seccion>
          </>
        )}

        {pestana === "descargar" && (
          <>
            <Seccion titulo="Este mapa" estado={`${formato.nombre}, ${formato.w * escala}×${formato.h * escala} px`} {...abre("archivo")}>
              <div><Etq>Resolución del PNG</Etq><Opciones etiqueta="Resolución" value={escala} onChange={setEscala} opciones={[[1, "1×"], [2, "2×"], [3, "3×"]]} /></div>
              <button type="button" disabled={!listo} onClick={descargarPng} className="flex w-full items-center justify-center gap-2 rounded-lg bg-guinda px-3 py-2.5 text-sm font-bold text-white hover:bg-guindaDark disabled:opacity-40"><ImageDown style={{ width: 16, height: 16 }} /> Descargar imagen (PNG)</button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!listo} onClick={descargarSvg} className={btnSec}><Download style={{ width: 15, height: 15 }} /> SVG</button>
                <button type="button" disabled={!listo} onClick={copiar} className={btnSec}><Copy style={{ width: 15, height: 15 }} /> Copiar</button>
              </div>
              <Nota>PNG para PowerPoint, Google Slides o Keynote. SVG para editarlo en Illustrator, Inkscape o Figma.</Nota>
            </Seccion>

            <Seccion titulo="Un mapa por cada área" estado="Varias imágenes en un ZIP" {...abre("lote")}>
              <Nota>Mismo estilo para todas; el encuadre se ajusta a cada área.</Nota>
              <button type="button" disabled={!listo || !!lote} onClick={() => generarLote("entidad")} className={`${btnSec} w-full`}><Images style={{ width: 15, height: 15 }} /> Uno por entidad ({fmtN(selEnt.length || ents.length)})</button>
              <button type="button" disabled={!listo || !!lote || !jurPorMun} onClick={() => generarLote("jurisdiccion")} className={`${btnSec} w-full`}><Images style={{ width: 15, height: 15 }} /> Uno por jurisdicción</button>
              {!jurPorMun && <Nota>{cargandoJur ? "Cargando jurisdicciones…" : <button type="button" onClick={() => setQuiereJur(true)} className="font-semibold text-guinda hover:underline">Cargar jurisdicciones para usar esta opción</button>}</Nota>}
          {lote && (
            <div className="space-y-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full bg-guinda transition-all" style={{ width: `${(100 * lote.hechos) / lote.total}%` }} /></div>
              <p className="flex items-center justify-between text-xs text-neutral-600"><span>{lote.hechos} de {lote.total} mapas</span><button type="button" onClick={() => { cancelarLote.current = true; }} className="font-semibold text-guinda hover:underline">Cancelar</button></p>
            </div>
          )}
            </Seccion>
          </>
        )}
          </div>
        </div>
      </div>

      {/* ----- Vista previa: fija arriba en una columna, a la derecha en pantallas anchas ----- */}
      <div ref={previaRef} className="top-0 z-20 order-1 -mx-3 [@media(min-height:560px)]:sticky xl:sticky min-w-0 self-start bg-fondo px-3 pb-2 pt-1 xl:top-4 xl:order-2 xl:mx-0 xl:p-0">
        <div ref={cajaRef} className="rounded-xl bg-neutral-200/70 p-2 sm:p-4">
          {listo ? (
            <div className="mx-auto" style={{ width: cssW }}>
              <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
                style={{ width: cssW, height: cssH, display: "block", touchAction: "none", cursor: arrastre.current ? "grabbing" : "grab" }} className="rounded-sm bg-white shadow-lg" aria-label={`Vista previa: ${opc.titulo}`} role="img" />
            </div>
          ) : (
            <div className="grid h-52 place-items-center text-sm text-neutral-600"><span className="flex items-center gap-2"><Loader2 className="animate-spin" style={{ width: 16, height: 16 }} /> Preparando el mapa…</span></div>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-neutral-300 bg-white">
            <button type="button" aria-label="Acercar" disabled={!listo} onClick={() => zoom(1.25)} className="grid h-9 w-9 place-items-center rounded-l-lg text-guinda hover:bg-guinda/5"><Plus style={{ width: 16, height: 16 }} /></button>
            <button type="button" aria-label="Alejar" disabled={!listo} onClick={() => zoom(1 / 1.25)} className="grid h-9 w-9 place-items-center border-l border-neutral-200 text-guinda hover:bg-guinda/5"><Minus style={{ width: 16, height: 16 }} /></button>
            <button type="button" aria-label="Encuadre automático" title="Encuadre automático" disabled={!vista} onClick={() => setVista(null)} className="flex h-9 items-center gap-1.5 rounded-r-lg border-l border-neutral-200 px-2.5 text-xs font-semibold text-guinda hover:bg-guinda/5 disabled:text-neutral-400"><Maximize style={{ width: 14, height: 14 }} /> <span className="hidden sm:inline xl:hidden 2xl:inline">Encuadre automático</span></button>
          </div>
          <button type="button" disabled={!listo} onClick={() => setGrande(true)} aria-label="Ver en grande" title="Ver la lámina en grande antes de descargarla" className={`${btnSec} h-9 px-2.5 py-0`}><ZoomIn style={{ width: 16, height: 16 }} /> <span className="hidden min-[375px]:inline sm:hidden">Ampliar</span><span className="hidden sm:inline">Ver en grande</span></button>
          <p role="status" className={estado ? "order-last w-full text-xs font-semibold leading-tight text-guinda" : "sr-only"}>{estado}</p>
          <button type="button" disabled={!listo} onClick={copiar} className={`${btnSec} ml-auto hidden h-9 py-0 md:flex`}><Copy style={{ width: 15, height: 15 }} /> Copiar</button>
          <button type="button" disabled={!listo} onClick={descargarSvg} className={`${btnSec} hidden h-9 py-0 md:flex`}><Download style={{ width: 15, height: 15 }} /> SVG</button>
          <button type="button" disabled={!listo} onClick={descargarPng} className="ml-auto md:ml-0 flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-guinda px-3 text-sm font-bold text-white hover:bg-guindaDark disabled:opacity-40"><ImageDown style={{ width: 15, height: 15 }} /> Descargar PNG</button>
        </div>
      </div>
      {grande && listo && createPortal(
        <VistaGrande formato={formato} escala={escala} g={g} opc={opc} prep={prep} fuentesV={fuentesV} estado={estado} onDescargar={descargarPng} onClose={() => setGrande(false)} />,
        document.querySelector(".clues-root") || document.body
      )}
    </div>
  );
}
