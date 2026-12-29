import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Filter, RotateCcw, X, Crosshair, Database, Search, AlertTriangle, Loader2, Navigation, MousePointerClick, MapPinOff, ChevronDown, ChevronRight, Route, Map as MapIcon, Target, FileText, ShieldCheck, Download, UploadCloud, Home, List as ListIcon, Presentation } from "lucide-react";
import CREDITOS from "./creditos.json";
import { ExportarMapa } from "./exportar/ExportarMapa";
import { Cabecera, PieInstituciones } from "./componentes/Cabecera";
import { CatalogoPanel } from "./componentes/CatalogoPanel";
import { FichaUnidad } from "./componentes/FichaUnidad";
import { Resumen } from "./componentes/Resumen";
import { MultiSelect, UnidadCard, resumenSel } from "./componentes/ui";
import { CALIDAD, FILTRO_CALIDAD, cargarDetalles, detalleDe } from "./datos";
import { FiltroRecursos } from "./componentes/Recursos";
import { RECURSOS, SERVICIOS, SIN_FILTRO_RECURSOS, cargarRecursos, filaDe, nFiltroRecursos, pasaRecursos, recursoDe, servicioPorId, textoMin, valorDe } from "./recursos";
import { EMBEDDED_CSS } from "./estilos";
import { C, InstBadge, NivelIcono, PAGE, instInfo } from "./instituciones";
import { MapaClues } from "./mapa/MapaClues";
import { NIVELES } from "./mapa/capaPuntos";
import { fijarOrigen, urlComoLlegar, urlVerEnMaps } from "./mapa/leaflet";
import { fmtKm, fmtN, fold, guardarArchivo, haversineKm, nomEnt, titleCase, uniqSorted } from "./util";

const SOMBRA = { activa: true, color: "#1f2937", opacidad: 0.4 }; // valores de fábrica del sombreado

export function Dashboard({ data, L, leafletStatus, catalogo, onAplicarCatalogo, onVolverPublicado }) {
  // Filtros de selección múltiple (arreglos vacíos = sin filtro)
  const [selEnt, setSelEnt] = useState([]);
  const [selMun, setSelMun] = useState([]); // claves "ENTIDAD||MUNICIPIO"
  const [selInst, setSelInst] = useState([]);
  const [selNiv, setSelNiv] = useState([]);
  const [selCal, setSelCal] = useState([]);
  // Recursos (cierre 2025): se descargan cuando el tablero ya está en pantalla
  const [recursos, setRecursos] = useState(null);
  const [selRec, setSelRec] = useState(SIN_FILTRO_RECURSOS);
  useEffect(() => { const t = setTimeout(() => cargarRecursos().then(setRecursos).catch(() => {}), 60); return () => clearTimeout(t); }, []);
  const pasaRec = useMemo(() => pasaRecursos(selRec), [selRec, recursos]); // eslint-disable-line react-hooks/exhaustive-deps
  const nRec = nFiltroRecursos(selRec);
  const [texto, setTexto] = useState("");
  const [cp, setCp] = useState("");
  const [cpMsg, setCpMsg] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(fold(texto.trim())), 250); return () => clearTimeout(t); }, [texto]);

  const [geo, setGeo] = useState({ status: "idle", msg: "" });
  const [userPos, setUserPos] = useState(null);
  const [pickMode, setPickMode] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [ampliado, setAmpliado] = useState(false);
  const [avisoCalles, setAvisoCalles] = useState(true);
  const [sombra, setSombra] = useState(SOMBRA);
  // Las versiones anteriores recordaban ajustes entre visitas; ahora siempre se empieza con los de fábrica
  useEffect(() => { try { for (const k of Object.keys(localStorage)) if (k === "clues-sombra" || k.startsWith("clues-exportar")) localStorage.removeItem(k); } catch { /* sin almacenamiento */ } }, []);
  const [nAjustes, setNAjustes] = useState(0); // en «Mapear»
  const [nCapas, setNCapas] = useState(0); // capas extra del mapa interactivo
  const [panelSombra, setPanelSombra] = useState(false);
  const [panelCatalogo, setPanelCatalogo] = useState(false);
  const [popupAbierto, setPopupAbierto] = useState(false);
  // Zona del mapa: los puntos se cargan solo al tocar "Ver CLUES en esta zona"
  const [zona, setZona] = useState(null);
  const [vistaMapa, setVistaMapa] = useState(null);
  const zonaAuto = useRef(false);
  const onVista = useCallback((b) => {
    const v = { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() };
    setVistaMapa(v);
    if (zonaAuto.current) { zonaAuto.current = false; setZona(v); setSeguir(true); }
  }, []);
  const resumenRef = useRef(null);
  const listaRef = useRef(null);
  const filtrosRef = useRef(null);
  useEffect(() => {
    if (!ampliado) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && !document.fullscreenElement && setAmpliado(false);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [ampliado]);
  // Pantalla completa REAL (API Fullscreen) con respaldo CSS donde el navegador no la permite (p. ej. iPhone)
  useEffect(() => {
    const onFs = () => { if (!(document.fullscreenElement || document.webkitFullscreenElement)) setAmpliado(false); };
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("webkitfullscreenchange", onFs);
    return () => { document.removeEventListener("fullscreenchange", onFs); document.removeEventListener("webkitfullscreenchange", onFs); };
  }, []);
  const alternarPantallaCompleta = () => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* */ } setAmpliado(false); return; }
    if (ampliado) { setAmpliado(false); return; }
    setAmpliado(true);
    const el = mapaRef.current;
    const req = el && (el.requestFullscreen || el.webkitRequestFullscreen);
    if (req) { try { const p = req.call(el, { navigationUI: "hide" }); p?.catch?.(() => {}); } catch { /* el visor no lo permite: queda el modo ampliado */ } }
  };
  const mapInst = useRef(null);
  const [focus, setFocus] = useState(null);
  const [tilesOk, setTilesOk] = useState(null); // null: aún no se sabe · true: cargó el mapa de calles · false: no disponible
  const [motivoSinCalles, setMotivoSinCalles] = useState("");
  const onTilesStatus = (ok, motivo = "") => { setTilesOk(ok); setMotivoSinCalles(ok ? "" : motivo); };
  const [exportando, setExportando] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [visibles, setVisibles] = useState(PAGE);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(true);
  // Pestañas: resumen · filtros (solo celular) · mapa · lista
  const [vistaSel, setVistaSel] = useState("resumen");
  const irA = (v) => { setVistaSel(v); window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" }); };
  const moverPestana = (e) => {
    const orden = ["resumen", "mapa", "lista", "exportar"], i = orden.indexOf(e.target.dataset?.k);
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: 3 }[e.key];
    if (i < 0 || j === undefined) return;
    e.preventDefault();
    const k = orden[(j + 4) % 4];
    irA(k);
    e.currentTarget.querySelector(`[data-k="${k}"]`)?.focus();
  };
  const mapaRef = useRef(null);
  const cercanaRef = useRef(null);
  const esMovil = () => window.matchMedia?.("(max-width: 1023px)").matches;
  const verMapa = () => { if (!document.querySelector("section.fixed")) irA("mapa"); };

  const munKey = (d) => `${d.ENTIDAD}||${d.MUNICIPIO}`;
  const setE = useMemo(() => new Set(selEnt), [selEnt]);
  const setM = useMemo(() => new Set(selMun), [selMun]);
  const setI = useMemo(() => new Set(selInst), [selInst]);
  const setN = useMemo(() => new Set(selNiv), [selNiv]);
  const calidadesSel = useMemo(() => new Set(selCal.flatMap((k) => FILTRO_CALIDAD[k])), [selCal]);

  const optEntidades = useMemo(() => uniqSorted(data.map((d) => d.ENTIDAD)).map((e) => ({ value: e, label: nomEnt(e) })), [data]);
  const optMunicipios = useMemo(() => {
    const m = new Map();
    for (const d of data) if (!setE.size || setE.has(d.ENTIDAD)) m.set(munKey(d), d);
    return [...m.entries()]
      .sort((a, b) => a[1].ENTIDAD.localeCompare(b[1].ENTIDAD, "es") || a[1].MUNICIPIO.localeCompare(b[1].MUNICIPIO, "es"))
      .map(([k, d]) => ({ value: k, label: titleCase(d.MUNICIPIO), sub: setE.size === 1 ? "" : nomEnt(d.ENTIDAD) }));
  }, [data, setE]);
  const optInstituciones = useMemo(
    () =>
      uniqSorted(data.filter((d) => (!setE.size || setE.has(d.ENTIDAD)) && (!setM.size || setM.has(munKey(d)))).map((d) => d["NOMBRE DE LA INSTITUCION"]))
        .map((i) => ({ value: i, label: titleCase(i), sub: instInfo(i).sigla })),
    [data, setE, setM]
  );
  const optCalidad = [
    { value: "verificada", label: "Verificada (INEGI)" },
    { value: "revisar", label: "Por revisar" },
    { value: "excluida", label: "Fuera de entidad / sin coordenadas" },
  ];
  // Depurar selecciones que dejan de existir al cambiar la entidad
  useEffect(() => {
    if (!selMun.length) return;
    const ok = new Set(optMunicipios.map((o) => o.value));
    const keep = selMun.filter((k) => ok.has(k));
    if (keep.length !== selMun.length) setSelMun(keep);
  }, [optMunicipios]); // eslint-disable-line
  useEffect(() => {
    if (!selInst.length) return;
    const ok = new Set(optInstituciones.map((o) => o.value));
    const keep = selInst.filter((k) => ok.has(k));
    if (keep.length !== selInst.length) setSelInst(keep);
  }, [optInstituciones]); // eslint-disable-line

  const filtrados = useMemo(
    () =>
      data.filter(
        (d) =>
          (!setE.size || setE.has(d.ENTIDAD)) &&
          (!setM.size || setM.has(munKey(d))) &&
          (!setI.size || setI.has(d["NOMBRE DE LA INSTITUCION"])) &&
          (!setN.size || setN.has(d["NIVEL ATENCION"])) &&
          (!calidadesSel.size || calidadesSel.has(d._calidad)) &&
          (!pasaRec || pasaRec(d)) &&
          (!q || (d._q ??= fold(`${d.CLUES} ${d["NOMBRE DE LA UNIDAD"]}`)).includes(q))
      ),
    [data, setE, setM, setI, setN, calidadesSel, pasaRec, q]
  );
  useEffect(() => setVisibles(PAGE), [filtrados]);
  // Filtros activos como etiquetas (cada una se quita con ×) y «Más filtros» plegable
  const [masFiltros, setMasFiltros] = useState(false);
  useEffect(() => { if (selCal.length > 0) setMasFiltros(true); }, [selCal.length]);
  const textosRec = [
    ...Object.entries(selRec.min).filter(([, v]) => v).map(([id, v]) => ["min", id, textoMin(id, v)]),
    ...Object.entries(selRec.con).filter(([, v]) => v).map(([id, v]) => ["con", id, `${v > 0 ? "Con" : "Sin"} ${servicioPorId(id).nombre.toLowerCase()}`]),
  ];
  const chipsFiltros = [
    ...(texto.trim() ? [{ k: "q", t: `«${texto.trim()}»`, quitar: () => setTexto("") }] : []),
    ...selEnt.map((e) => ({ k: `e${e}`, t: nomEnt(e), quitar: () => setSelEnt((a) => a.filter((x) => x !== e)) })),
    ...selMun.map((m) => ({ k: `m${m}`, t: titleCase(m.split("||")[1]), quitar: () => setSelMun((a) => a.filter((x) => x !== m)) })),
    ...selInst.map((i) => ({ k: `i${i}`, t: titleCase(i), quitar: () => setSelInst((a) => a.filter((x) => x !== i)) })),
    ...selNiv.map((n) => ({ k: `n${n}`, t: titleCase(n), quitar: () => setSelNiv((a) => a.filter((x) => x !== n)) })),
    ...selCal.map((c) => ({ k: `c${c}`, t: optCalidad.find((x) => x.value === c)?.label || c, quitar: () => setSelCal((a) => a.filter((x) => x !== c)) })),
    ...textosRec.map(([k, id, t]) => ({ k: `r${k}${id}`, t, quitar: () => setSelRec((a) => ({ ...a, [k]: { ...a[k], [id]: 0 } })) })),
  ];
  const filtrosTexto = [
    selInst.length ? (selInst.length <= 2 ? selInst.map((i) => titleCase(i)).join(", ") : `${selInst.length} instituciones`) : "",
    selNiv.length && selNiv.length < 3 ? selNiv.map((n) => titleCase(n)).join(" y ") : "",
    ...textosRec.map(([, , t]) => t.replace(/^(Con|Sin) /, (x) => x.toLowerCase())),
    texto.trim() ? `búsqueda «${texto.trim()}»` : "",
  ].filter(Boolean).join(" · ");

  // Distancias (Haversine) desde la ubicación del usuario
  const distancias = useMemo(() => {
    const m = new Map();
    if (!userPos) return m;
    for (const u of data) if (u.LATITUD != null) m.set(u.CLUES, haversineKm(userPos.lat, userPos.lng, u.LATITUD, u.LONGITUD));
    return m;
  }, [userPos, data]);
  // La más cercana SIEMPRE se busca dentro de los filtros activos
  const ranking = useMemo(() => {
    if (!userPos) return [];
    // solo unidades con ubicación confiable (verificada, otro municipio de la misma entidad o corregida)
    const universo = filtrados.filter((u) => u._cercana);
    const top = [];
    for (const u of universo) {
      const km = distancias.get(u.CLUES);
      if (top.length < 4 || km < top[top.length - 1].km) {
        top.push({ u, km });
        top.sort((a, b) => a.km - b.km);
        if (top.length > 4) top.pop();
      }
    }
    return top;
  }, [userPos, filtrados, distancias]);
  const nearest = ranking[0] || null;

  useEffect(() => { fijarOrigen(userPos); }, [userPos]);
  const porClues = useMemo(() => new Map(data.map((u) => [u.CLUES, u])), [data]);
  const abrirFicha = (clues) => { const u = typeof clues === "string" ? porClues.get(clues) : clues; if (u) setDetalle(u); };

  useEffect(() => {
    if (nearest) {
      zonaAuto.current = true;
      const bounds = [[userPos.lat, userPos.lng], ...ranking.map((r) => [r.u.LATITUD, r.u.LONGITUD])];
      setFocus({ u: nearest.u, zoom: 15, nearest: true, bounds, n: Date.now() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearest?.u.CLUES, userPos]);

  const aplicarUbicacion = (lat, lng, fuente, prec = null) => {
    zonaAuto.current = true;
    setUserPos({ lat, lng, fuente, prec });
    setCpMsg("");
    setGeo({ status: "ok", msg: "" });
    setPickMode(false);
    verMapa();
  };
  // quita la unidad más cercana, tu ubicación y las distancias; filtros, zona y encuadre se quedan como están
  const quitarUbicacion = () => { mapInst.current?.closePopup(); setUserPos(null); setPickMode(false); setCpMsg(""); setGeo({ status: "idle", msg: "" }); };
  const ubicacionNoDisponible = (msg) => {
    setGeo({ status: "error", msg });
    setPickMode(true); // alternativa inmediata: marcar en el mapa
    verMapa();
  };
  const buscarCercana = () => {
    if (!filtrados.some((u) => u._cercana)) {
      setGeo({ status: "error", msg: "No hay unidades con ubicación confiable en los filtros actuales." });
      return;
    }
    setGeo({ status: "loading", msg: "" });
    let permitido = true;
    try { permitido = document.featurePolicy ? document.featurePolicy.allowsFeature("geolocation") : true; } catch { /* navegador sin featurePolicy */ }
    if (!("geolocation" in navigator) || !permitido) {
      ubicacionNoDisponible("Este visor no permite leer la ubicación del dispositivo. Toca el mapa donde estás o usa el centro del mapa.");
      return;
    }
    let resuelto = false;
    const guard = setTimeout(() => { if (!resuelto) { resuelto = true; ubicacionNoDisponible("El navegador no respondió a la solicitud de ubicación. Toca el mapa donde estás o usa el centro del mapa."); } }, 8000);
    navigator.geolocation.getCurrentPosition(
      (p) => { if (resuelto) return; resuelto = true; clearTimeout(guard); aplicarUbicacion(p.coords.latitude, p.coords.longitude, "gps", p.coords.accuracy); },
      (err) => {
        if (resuelto) return;
        resuelto = true; clearTimeout(guard);
        ubicacionNoDisponible(err.code === 1 ? "El permiso de ubicación fue denegado o este visor no lo permite. Toca el mapa donde estás o usa el centro del mapa." : "No fue posible determinar la ubicación. Toca el mapa donde estás o usa el centro del mapa.");
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 0 }
    );
  };
  // Ubicación aproximada por código postal: centroide de las unidades verificadas con ese C.P.
  const ubicarPorCP = async (e) => {
    e?.preventDefault();
    const v = cp.trim();
    if (!/^\d{5}$/.test(v)) { setCpMsg("Escribe un código postal de 5 dígitos."); return; }
    setCpMsg("Buscando…");
    const pk = await cargarDetalles();
    const cps = pk.C[10];
    // exacto; si no hay unidades con ese C.P., se aproxima con los C.P. vecinos (mismos 4 y luego 3 primeros dígitos)
    for (const largo of [5, 4, 3]) {
      const pre = v.slice(0, largo);
      let sLa = 0, sLo = 0, n = 0;
      for (const u of data) if (u._calidad === 0 && cps[u._i] && cps[u._i].startsWith(pre)) { sLa += u.LATITUD; sLo += u.LONGITUD; n++; }
      if (n) {
        aplicarUbicacion(sLa / n, sLo / n, "cp");
        setCpMsg(largo === 5 ? "" : `Sin unidades con el C.P. ${v}; se usó la zona de los C.P. ${pre}${"x".repeat(5 - largo)}.`);
        return;
      }
    }
    setCpMsg(`No se encontró el C.P. ${v}. Marca tu ubicación en el mapa.`);
  };
  const usarCentroMapa = () => {
    const c = mapInst.current?.getCenter();
    if (c) aplicarUbicacion(c.lat, c.lng, "centro");
  };

  const limpiar = () => { setSelEnt([]); setSelMun([]); setSelInst([]); setSelNiv([]); setSelCal([]); setSelRec(SIN_FILTRO_RECURSOS); setTexto(""); };
  const enfocar = (u, { popup = true } = {}) => {
    if (u.LATITUD == null) return;
    zonaAuto.current = true;
    setFocus({ u, zoom: tilesOk !== false ? 16 : 15, nearest: nearest?.u.CLUES === u.CLUES, popup, n: Date.now() });
    verMapa();
  };
  // Clic en una tarjeta: abre la ficha y centra el mapa detrás
  const seleccionar = (u) => {
    setDetalle(u);
    if (u.LATITUD != null) zonaAuto.current = true;
    if (u.LATITUD != null) setFocus({ u, zoom: tilesOk !== false ? 16 : 15, nearest: nearest?.u.CLUES === u.CLUES, popup: false, n: Date.now() });
  };
  const activarSeleccion = () => { if (!pickMode) verMapa(); setPickMode((v) => !v); };
  const nFiltros = selEnt.length + selMun.length + selInst.length + selNiv.length + selCal.length + nRec + (texto ? 1 : 0);

  const hayFiltros = nFiltros > 0;
  const nMapa = (userPos ? 1 : 0) + (zona ? 1 : 0) + nCapas + (Object.keys(SOMBRA).some((k) => sombra[k] !== SOMBRA[k]) ? 1 : 0);
  const [esMovilAhora, setEsMovilAhora] = useState(() => esMovil());
  useEffect(() => { const f = () => setEsMovilAhora(esMovil()); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const vista = !esMovilAhora && vistaSel === "filtros" ? "resumen" : vistaSel;
  const vistaMain = vista === "filtros" ? "resumen" : vista;
  const fichaEl = detalle && (
    <FichaUnidad
      u={detalle}
      userPos={userPos}
      km={distancias.get(detalle.CLUES)}
      esCercana={nearest?.u.CLUES === detalle.CLUES}
      onClose={() => setDetalle(null)}
      onVerMapa={() => { const u = detalle; setDetalle(null); enfocar(u); }}
    />
  );

  // ---------- Exportación CSV de los registros filtrados ----------
  const exportarCSV = async () => {
    setExportando(true);
    setExportMsg("");
    try {
      const [pk, rec] = await Promise.all([cargarDetalles(), cargarRecursos().catch(() => null)]);
      const col = [
        "CLUES", "NOMBRE DE LA INSTITUCION", "NOMBRE DE LA UNIDAD", "ENTIDAD", "MUNICIPIO", "LOCALIDAD", "NIVEL ATENCION",
        "TIPO DE ESTABLECIMIENTO", "TIPOLOGIA", "SUBTIPOLOGIA", "ESTRATO", "JURISDICCION", "DOMICILIO", "CODIGO POSTAL", "TELEFONO",
        "LATITUD", "LONGITUD", "CALIDAD DE LA UBICACION", ...(userPos ? ["DISTANCIA KM"] : []), "GOOGLE MAPS",
        ...(rec ? [...RECURSOS.map((r) => `${r.nombre.toUpperCase()} 2025`), ...SERVICIOS.map((s) => `CON ${s.nombre.toUpperCase()} 2025`)] : []),
      ];
      const colRec = (i) => [...RECURSOS.map((r) => valorDe(r.id, i)), ...SERVICIOS.map((s) => ({ true: "SI", false: "NO" })[s.fn(i)])]; // vacío = no lo reporta
      const q = (v) => { const t = v == null ? "" : String(v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const filas = [col.join(",")];
      for (const u of listaFiltros) {
        const d = detalleDe(pk, u._i);
        const dom = [[d.tipoVialidad, d.vialidad].filter(Boolean).join(" ") + (d.numExt ? ` ${d.numExt}` : "") + (d.numInt ? ` INT. ${d.numInt}` : ""), [d.tipoAsentamiento, d.asentamiento].filter(Boolean).join(" ")].filter((x) => x && x.trim()).join(", ");
        const km = distancias.get(u.CLUES);
        filas.push([
          u.CLUES, u["NOMBRE DE LA INSTITUCION"], u["NOMBRE DE LA UNIDAD"], u.ENTIDAD, u.MUNICIPIO, d.localidad, u["NIVEL ATENCION"],
          u["NOMBRE TIPO ESTABLECIMIENTO"], d.tipologia, d.subtipologia, d.estrato, d.jurisdiccion, dom, d.cp,
          d.telefono ? d.telefono + (d.extension ? ` EXT ${d.extension}` : "") : "",
          u._latReg ?? "", u._lngReg ?? "", CALIDAD[u._calidad].t,
          ...(userPos ? [km != null ? km.toFixed(2) : ""] : []),
          u.LATITUD != null ? urlVerEnMaps(u) : "",
          ...(rec ? colRec(filaDe(u)) : []),
        ].map(q).join(","));
      }
      const csv = "\ufeff" + filas.join("\r\n");
      const nombre = `CLUES_filtrado_${new Date().toISOString().slice(0, 10)}.csv`;
      const r = await guardarArchivo(nombre, csv);
      setExportMsg(r === "cancelado" ? "Descarga cancelada." : `Listo: ${fmtN(listaFiltros.length)} registros en ${nombre}.`);
    } catch (e) {
      setExportMsg(`No se pudo exportar: ${e?.message || e}`);
    } finally {
      setExportando(false);
    }
  };
  const cuenta = useMemo(() => {
    const c = { "PRIMER NIVEL": 0, "SEGUNDO NIVEL": 0, "TERCER NIVEL": 0, sinCoord: 0, q: [0, 0, 0, 0, 0, 0, 0], cercanas: 0 };
    for (const d of filtrados) { c[d["NIVEL ATENCION"]]++; if (d.LATITUD == null) c.sinCoord++; c.q[d._calidad]++; if (d._cercana) c.cercanas++; }
    return c;
  }, [filtrados]);
  // Conteos «sin su propio filtro»: así cada gráfica del resumen deja comparar y sumar otras opciones
  const pasaSalvo = (d, salvo) =>
    (salvo === "lugar" || ((!setE.size || setE.has(d.ENTIDAD)) && (!setM.size || setM.has(munKey(d))))) &&
    (salvo === "inst" || !setI.size || setI.has(d["NOMBRE DE LA INSTITUCION"])) &&
    (salvo === "nivel" || !setN.size || setN.has(d["NIVEL ATENCION"])) &&
    (!calidadesSel.size || calidadesSel.has(d._calidad)) &&
    (!pasaRec || pasaRec(d)) &&
    (!q || (d._q ??= fold(`${d.CLUES} ${d["NOMBRE DE LA UNIDAD"]}`)).includes(q));
  const depsFaceta = [data, setE, setM, setI, setN, calidadesSel, pasaRec, q];
  const cuentaNivel = useMemo(() => {
    const c = { "PRIMER NIVEL": 0, "SEGUNDO NIVEL": 0, "TERCER NIVEL": 0 };
    for (const d of data) if (pasaSalvo(d, "nivel")) c[d["NIVEL ATENCION"]]++;
    return c;
  }, depsFaceta); // eslint-disable-line
  const sinInst = useMemo(() => (setI.size ? data.filter((d) => pasaSalvo(d, "inst")) : filtrados), [filtrados]); // eslint-disable-line
  // Lugares: con municipios elegidos se comparan con los demás de sus entidades
  const sinLugar = useMemo(() => {
    if (!setM.size) return filtrados;
    const ents = setE.size ? setE : new Set(selMun.map((k) => k.split("||")[0]));
    return data.filter((d) => ents.has(d.ENTIDAD) && pasaSalvo(d, "lugar"));
  }, [filtrados]); // eslint-disable-line
  // Unidades por opción en los selectores, con los demás filtros aplicados
  const conN = (opts, arr, clave) => { const m = new Map(); for (const d of arr) { const k = clave(d); m.set(k, (m.get(k) || 0) + 1); } return opts.map((o) => ({ ...o, n: m.get(o.value) || 0 })); };
  const paraLugar = useMemo(() => (setE.size || setM.size ? data.filter((d) => pasaSalvo(d, "lugar")) : filtrados), [filtrados]); // eslint-disable-line
  const optEntN = useMemo(() => conN(optEntidades, paraLugar, (d) => d.ENTIDAD), [optEntidades, paraLugar]);
  const optMunN = useMemo(() => conN(optMunicipios, paraLugar, munKey), [optMunicipios, paraLugar]);
  // el mapa termina donde acaba la pantalla (o la barra inferior), mida lo que mida lo que tiene encima
  const cajaMapa = useRef(null);
  const [sobreMapa, setSobreMapa] = useState(200);
  useLayoutEffect(() => {
    if (vistaMain !== "mapa" || ampliado || !cajaMapa.current) return;
    const y = Math.round(cajaMapa.current.getBoundingClientRect().top + window.scrollY);
    if (Math.abs(y - sobreMapa) > 1) setSobreMapa(y);
  });
  const optInstN = useMemo(() => conN(optInstituciones, sinInst, (d) => d["NOMBRE DE LA INSTITUCION"]), [optInstituciones, sinInst]);
  const ambito = selMun.length
    ? `en ${resumenSel(selMun.map((k) => titleCase(k.split("||")[1])), "municipios")}${selEnt.length === 1 ? `, ${nomEnt(selEnt[0])}` : ""}`
    : selEnt.length
    ? `en ${resumenSel(selEnt.map(nomEnt), "entidades")}`
    : "en todo el país";

  const dentroDe = (z, u) => u.LATITUD != null && u.LATITUD >= z.s && u.LATITUD <= z.n && u.LONGITUD >= z.w && u.LONGITUD <= z.e;
  const enZona = useMemo(() => (zona ? filtrados.filter((u) => dentroDe(zona, u)) : []), [zona, filtrados]);
  const enVista = useMemo(() => (vistaMapa ? filtrados.reduce((n, u) => n + (dentroDe(vistaMapa, u) ? 1 : 0), 0) : 0), [vistaMapa, filtrados]);
  const zonaVieja = zona && vistaMapa && ["s", "w", "n", "e"].some((k) => Math.abs(zona[k] - vistaMapa[k]) > 1e-6);
  const geoKey = selEnt.join("|") + "#" + selMun.join("|");
  useEffect(() => { setZona(null); setSeguir(false); }, [geoKey]);
  const LIMITE_ZONA = 2500;
  const [seguir, setSeguir] = useState(false); // tras la primera carga, la zona sigue al mapa mientras no haya demasiadas unidades
  const verZona = () => { if (vistaMapa) { setZona(vistaMapa); setSeguir(true); } };
  useEffect(() => { if (seguir && vistaMapa && zonaVieja && enVista <= LIMITE_ZONA) setZona(vistaMapa); }, [seguir, vistaMapa, zonaVieja, enVista]); // eslint-disable-line
  const ocultarZona = () => { setZona(null); setSeguir(false); };
  // Orden de la lista: cercanía o clave, o el recurso elegido (sin dato, al final)
  const [ordenLista, setOrdenLista] = useState("");
  const ordenar = (arr) => (ordenLista && recursos ? arr.map((u) => [u, recursoDe(u, ordenLista) ?? -1]).sort((a, b) => b[1] - a[1]).map(([u]) => u) : userPos ? [...arr].sort((a, b) => (distancias.get(a.CLUES) ?? 1e9) - (distancias.get(b.CLUES) ?? 1e9)) : arr);
  const listaFiltros = useMemo(() => ordenar(filtrados), [filtrados, userPos, distancias, ordenLista, recursos]); // eslint-disable-line
  const lista = useMemo(() => (zona ? ordenar(enZona) : listaFiltros), [zona, enZona, listaFiltros]); // eslint-disable-line

  const tarjetaUbicacion = (
          <div className="rounded-xl border border-neutral-200 bg-white p-3 sm:p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 lg:block">
            <button
              onClick={buscarCercana}
              disabled={geo.status === "loading"}
              className="flex w-full min-w-0 items-center justify-center gap-2.5 rounded-xl bg-dorado px-3 py-3.5 text-center text-sm font-bold leading-tight text-tinta transition hover:brightness-105 active:scale-[0.98] disabled:opacity-70"
            >
              {geo.status === "loading" ? <Loader2 className="h-5 w-5 animate-spin" style={{ width: 20, height: 20 }} /> : <LocateFixed className="h-5 w-5" style={{ width: 20, height: 20 }} />}
              {geo.status === "loading" ? "Obteniendo ubicación…" : "Encontrar la más cercana"}
            </button>
            <button
              onClick={activarSeleccion}
              aria-label="Marcar mi ubicación en el mapa"
              className={`flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition lg:mt-2.5 lg:w-full lg:px-4 ${
                pickMode ? "border-guinda bg-guinda text-white" : "border-guinda/30 text-guinda hover:bg-guinda/5"
              }`}
            >
              <MousePointerClick className="h-4 w-4" style={{ width: 16, height: 16 }} />
              <span className="hidden lg:inline">{pickMode ? "Haz clic en el mapa…" : "Marcar mi ubicación en el mapa"}</span>
            </button>
            </div>
            <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-snug text-neutral-600 sm:mt-3">
              <Filter className="mt-px shrink-0 text-dorado" style={{ width: 12, height: 12 }} />
              Busca entre las {fmtN(cuenta.cercanas)} unidades de tus filtros con ubicación confiable.
            </p>
            <form onSubmit={ubicarPorCP} className="mt-2.5 flex gap-2">
              <input
                value={cp}
                onChange={(e) => setCp(e.target.value.replace(/\D/g, "").slice(0, 5))}
                inputMode="numeric"
                placeholder="o tu código postal"
                aria-label="Código postal"
                className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-dorado focus:ring-2 focus:ring-dorado/40"
              />
              <button type="submit" className="rounded-lg border border-guinda/30 px-3 py-2 text-sm font-semibold text-guinda hover:bg-guinda/5">Ubicar</button>
            </form>
            {userPos && (
              <button onClick={quitarUbicacion} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-guinda hover:bg-guinda/5">
                <X style={{ width: 15, height: 15 }} /> Quitar mi ubicación
              </button>
            )}
            {cpMsg && <p className="mt-1.5 text-[11px] text-neutral-600">{cpMsg}</p>}
            {geo.status === "error" && (
              <div className="mt-3 rounded-xl border border-guinda/30 bg-guinda/[0.06] p-3 text-xs text-neutral-700">
                <p className="flex items-center gap-1.5 font-semibold text-guinda"><AlertTriangle style={{ width: 16, height: 16 }} /> Ubicación no disponible</p>
                <p className="mt-1">{geo.msg}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={() => { setPickMode(true); verMapa(); }} className="rounded-lg bg-guinda px-2.5 py-1.5 font-semibold text-white">Marcar en el mapa</button>
                  <button onClick={usarCentroMapa} className="rounded-lg border border-guinda/30 px-2.5 py-1.5 font-semibold text-guinda">Usar el centro del mapa</button>
                </div>
                <p className="mt-2 text-[11px] text-neutral-500">También puedes escribir tu código postal arriba.</p>
              </div>
            )}
          </div>
  );

  return (
    <div className="clues-root min-h-screen bg-fondo pb-24 text-neutral-800 lg:pb-0">
      <style>{EMBEDDED_CSS}</style>

      {/* ===== HEADER ===== */}
      <Cabecera catalogo={catalogo} total={data.length} selInst={selInst} setSelInst={setSelInst} instituciones={optInstN} onActualizar={() => setPanelCatalogo(true)} />

      <div className="mx-auto grid max-w-[1500px] grid-cols-[minmax(0,1fr)] gap-4 px-3 py-4 sm:gap-5 sm:px-4 sm:py-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:px-5">
        {/* ===== SIDEBAR / FILTROS ===== */}
        <aside className={`${vista === "filtros" ? "" : "hidden"} min-w-0 space-y-4 lg:sticky lg:top-4 lg:z-[1100] lg:block lg:self-start`}>
          <div ref={filtrosRef} className="clues-oscuro relative scroll-mt-3 rounded-xl bg-guindaDark">
            <div className="flex items-center gap-2 rounded-t-xl px-4 py-3 text-white sm:px-5 sm:py-3.5" style={{ background: "rgba(0,0,0,0.12)", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
              <button onClick={() => setFiltrosAbiertos((v) => !v)} className="flex flex-1 items-center gap-2 text-left lg:pointer-events-none">
                <Filter className="h-4 w-4 text-dorado" style={{ width: 16, height: 16 }} />
                <h2 className="text-[15px] font-bold">Filtros</h2>
                {nFiltros > 0 && <span className="rounded-full bg-dorado px-1.5 text-[11px] font-bold text-tinta">{nFiltros}</span>}
                <span className="ml-1 text-xs font-normal text-white/80 lg:hidden">{fmtN(filtrados.length)} unidades</span>
              </button>
              {hayFiltros && (
                <button onClick={limpiar} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-white/80 transition hover:bg-white/10 hover:text-white">
                  <RotateCcw className="h-3.5 w-3.5" style={{ width: 14, height: 14 }} /> Limpiar
                </button>
              )}
            </div>
            <div className="space-y-4 px-4 py-4 sm:px-5 sm:py-5">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-white/85">Buscar CLUES o nombre</span>
                <span className="relative block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-guinda" style={{ width: 16, height: 16 }} />
                  <input
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    placeholder="Ej. DFIMS000575, Siglo XXI"
                    className="w-full rounded-lg border border-white/15 bg-white/95 py-2.5 pl-9 pr-8 text-sm font-medium text-neutral-800 shadow-sm outline-none placeholder:text-neutral-400 focus:ring-2 focus:ring-dorado/60"
                  />
                  {texto && (
                    <button onClick={() => setTexto("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-guinda" aria-label="Borrar búsqueda">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </span>
              </label>
              {chipsFiltros.length > 0 && (
                <div className="flex flex-wrap gap-1.5 lg:hidden" aria-label="Filtros activos">
                  {chipsFiltros.map((c) => (
                    <span key={c.k} className="inline-flex max-w-full items-center gap-1 rounded-full bg-white/15 py-1 pl-2.5 pr-1 text-[11.5px] font-semibold text-white">
                      <span className="truncate">{c.t}</span>
                      <button type="button" onClick={c.quitar} aria-label={`Quitar filtro ${c.t}`} className="grid h-4 w-4 shrink-0 place-items-center rounded-full hover:bg-white/25"><X style={{ width: 11, height: 11 }} /></button>
                    </span>
                  ))}
                </div>
              )}
              <MultiSelect label="Entidad" options={optEntN} selected={selEnt} onChange={setSelEnt} placeholder="Todas las entidades" buscar />
              <MultiSelect label="Municipio" options={optMunN} selected={selMun} onChange={setSelMun} placeholder={selEnt.length === 1 ? `Todos los de ${nomEnt(selEnt[0])}` : "Todos los municipios"} buscar />
              <MultiSelect label="Institución" options={optInstN} selected={selInst} onChange={setSelInst} placeholder="Todas las instituciones" buscar />
              <div role="group" aria-label="Nivel de atención">
                <span className="mb-1.5 block text-[13px] font-semibold text-white/85">Nivel de atención</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {NIVELES.map((n) => {
                    const si = selNiv.includes(n);
                    return (
                      <button key={n} type="button" aria-pressed={si} onClick={() => setSelNiv((a) => (si ? a.filter((x) => x !== n) : [...a, n]))} className={`flex min-w-0 items-center justify-center gap-1 rounded-lg px-1 py-2.5 text-xs font-semibold ${si ? "bg-[#E9CF9F] text-tinta ring-2 ring-dorado" : "bg-white/95 text-neutral-700 hover:bg-white"}`}>
                        <NivelIcono nivel={n} size={12} /> {titleCase(n.replace(" NIVEL", ""))}
                      </button>
                    );
                  })}
                </div>
              </div>
              {recursos && (
                <details className="group rounded-xl bg-white/5 ring-1 ring-white/10">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-semibold text-white/90">
                    <span>Recursos: camas, personal y equipo{nRec > 0 && <span className="ml-1.5 rounded-full bg-dorado px-1.5 py-0.5 text-[10px] text-tinta">{nRec}</span>}</span>
                    <ChevronDown className="shrink-0 transition group-open:rotate-180" style={{ width: 16, height: 16 }} />
                  </summary>
                  <div className="px-3 pb-4 pt-1.5"><FiltroRecursos valor={selRec} onChange={setSelRec} /></div>
                </details>
              )}
              <details open={masFiltros} onToggle={(e) => setMasFiltros(e.currentTarget.open)} className="group rounded-xl bg-white/5 ring-1 ring-white/10">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-semibold text-white/90">
                  <span>Más filtros{selCal.length > 0 && <span className="ml-1.5 rounded-full bg-dorado px-1.5 py-0.5 text-[10px] text-tinta">{selCal.length}</span>}</span>
                  <ChevronDown className="transition group-open:rotate-180" style={{ width: 16, height: 16 }} />
                </summary>
                <div className="space-y-4 px-3 pb-3.5 pt-1">
                  <MultiSelect label="Calidad de la ubicación" options={optCalidad} selected={selCal} onChange={setSelCal} placeholder="Todas" />
                </div>
              </details>
              <p className="border-t border-white/10 pt-3 text-xs text-white/80">
                <span className="font-semibold text-[#E9CF9F]">{fmtN(filtrados.length)}</span> de {fmtN(data.length)} establecimientos coinciden.
              </p>
              <button
                onClick={exportarCSV}
                disabled={!filtrados.length || exportando}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/20 disabled:opacity-50"
              >
                {exportando ? <Loader2 className="animate-spin" style={{ width: 16, height: 16 }} /> : <Download style={{ width: 16, height: 16 }} />}
                Exportar {fmtN(filtrados.length)} registros (.csv)
              </button>
              {exportMsg && <p className="text-[11px] leading-snug text-white/80">{exportMsg}</p>}
            </div>
          </div>

          <div className="hidden lg:block">{tarjetaUbicacion}</div>
          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+56px)] z-10 -mx-3 grid grid-cols-2 gap-2 border-t border-neutral-200 bg-fondo px-3 py-2.5 sm:-mx-4 sm:px-4 lg:hidden">
            <button onClick={() => irA("lista")} className="flex items-center justify-center gap-1.5 rounded-xl border border-guinda/30 bg-white px-3 py-3 text-sm font-bold text-guinda">
              <ListIcon style={{ width: 17, height: 17 }} /> Ver lista
            </button>
            <button onClick={() => irA("mapa")} className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-sm font-bold text-white" style={{ background: C.guinda }}>
              <MapIcon style={{ width: 17, height: 17 }} /> Ver en el mapa
            </button>
          </div>
        </aside>

        {/* ===== CONTENIDO PRINCIPAL ===== */}
        <main className={`${vista === "filtros" ? "hidden lg:block" : ""} min-w-0 lg:space-y-4`}>
          {/* --- Pestañas (computadora) --- */}
          <div className="hidden gap-1 rounded-xl bg-white p-1 border border-neutral-200 lg:flex" role="tablist" aria-label="Secciones" onKeyDown={moverPestana}>
            {[["resumen", "Resumen", Home, ""], ["mapa", "Mapa", MapIcon, zona ? <>{fmtN(enZona.length)}<span className="hidden xl:inline"> en la zona</span></> : ""], ["lista", "Lista", ListIcon, fmtN(lista.length)], ["exportar", "Mapear", Presentation, ""]].map(([k, t, Ic, extra]) => (
              <button key={k} role="tab" data-k={k} tabIndex={vistaMain === k ? 0 : -1} aria-selected={vistaMain === k} onClick={() => irA(k)} className="flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors" style={vistaMain === k ? { background: C.guinda, color: "#fff" } : { color: C.guinda }}>
                <Ic style={{ width: 17, height: 17 }} /> {t}
                {(k === "mapa" ? nMapa : k === "exportar" ? nAjustes : 0) > 0 && <span title="Ajustes activos" className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${vistaMain === k ? "bg-dorado text-tinta" : "bg-guinda text-white"}`}>{k === "mapa" ? nMapa : nAjustes}</span>}
                {extra && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={vistaMain === k ? { background: "rgba(255,255,255,0.2)" } : { background: "#f4ebe7" }}>{extra}</span>}
              </button>
            ))}
          </div>

          {/* --- De lo general a lo específico: dónde estás y qué está filtrado, en todas las vistas --- */}
          {(hayFiltros || userPos) && (
            <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-[13px] sm:px-4 lg:mb-0">
              <nav aria-label="Lugar elegido" className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                {[
                  ["Todo el país", selEnt.length + selMun.length > 0 ? () => { setSelMun([]); setSelEnt([]); } : null],
                  ...(selEnt.length ? [[resumenSel(selEnt.map(nomEnt), "entidades"), selMun.length ? () => setSelMun([]) : null]] : []),
                  ...(selMun.length ? [[resumenSel(selMun.map((m) => titleCase(m.split("||")[1])), "municipios"), null]] : []),
                ].map(([t, f], i) => (
                  <span key={i} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 && <ChevronRight aria-hidden="true" className="shrink-0 text-neutral-400" style={{ width: 14, height: 14 }} />}
                    {f ? <button type="button" onClick={f} className="rounded font-semibold text-guinda underline-offset-2 hover:underline">{t}</button> : <b aria-current="location" className="text-neutral-900">{t}</b>}
                  </span>
                ))}
              </nav>
              {chipsFiltros.filter((c) => !/^[em]/.test(c.k)).map((c) => (
                <span key={c.k} className="inline-flex max-w-full items-center gap-1 rounded-full bg-guinda/[0.08] py-0.5 pl-2.5 pr-1 text-xs font-semibold text-guindaDark">
                  <span className="truncate">{c.t}</span>
                  <button type="button" onClick={c.quitar} aria-label={`Quitar filtro ${c.t}`} className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-guinda/15"><X style={{ width: 12, height: 12 }} /></button>
                </span>
              ))}
              {userPos && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-dorado/20 py-0.5 pl-2 pr-1 text-xs font-semibold text-guindaDark">
                  <LocateFixed className="shrink-0" style={{ width: 13, height: 13 }} /> Cerca de mí
                  <button type="button" onClick={quitarUbicacion} aria-label="Quitar mi ubicación y la unidad más cercana" title="Quitar mi ubicación y la unidad más cercana" className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-guinda/15"><X style={{ width: 12, height: 12 }} /></button>
                </span>
              )}
              {hayFiltros && <span className="ml-auto flex items-center gap-3 text-xs">
                {vista !== "resumen" && <span className="tabular-nums text-neutral-600">{fmtN(filtrados.length)} unidades</span>}
                <button type="button" onClick={() => irA("filtros")} className="font-semibold text-guinda hover:underline lg:hidden">Cambiar</button>
                <button type="button" onClick={limpiar} className="font-semibold text-guinda hover:underline">Quitar filtros</button>
              </span>}
            </div>
          )}

          <div className={vistaMain === "resumen" ? "space-y-4" : "hidden"}>
          <Resumen
            filtrados={filtrados} sinInst={sinInst} sinLugar={sinLugar} enPais={paraLugar} recursos={recursos} cuenta={cuenta} cuentaNivel={cuentaNivel} ambito={ambito}
            corte={catalogo.corte} corteLocal={catalogo.fuente === "navegador"}
            selEnt={selEnt} setSelEnt={setSelEnt} selMun={selMun} setSelMun={setSelMun} selInst={selInst} setSelInst={setSelInst} selNiv={selNiv} setSelNiv={setSelNiv}
            onLimpiar={limpiar} onRevisar={() => { setSelCal(["excluida"]); irA("lista"); }} onMapear={() => irA("exportar")} onCatalogo={() => setPanelCatalogo(true)}
            tarjetaUbicacion={tarjetaUbicacion}
          />

          {/* --- Tarjeta CLUES más cercana --- */}
          {nearest && (
            <section ref={cercanaRef} className="clues-fadein scroll-mt-3 overflow-hidden rounded-2xl border-2 border-dorado bg-white shadow-[0_10px_30px_-10px_rgba(188,149,92,0.6)]">
              <div className="flex items-center gap-2 bg-dorado px-5 py-2.5 text-sm font-bold text-tinta">
                <Navigation style={{ width: 16, height: 16 }} /> CLUES más cercana {hayFiltros ? "(según tus filtros)" : "a tu ubicación"}
                <span className="ml-auto hidden text-xs font-medium text-tinta/80 sm:inline">
                  {({ gps: "Ubicación del dispositivo", centro: "Centro del mapa", cp: `Código postal ${cp}`, mapa: "Ubicación marcada en el mapa" })[userPos.fuente]} · {userPos.lat.toFixed(4)}, {userPos.lng.toFixed(4)}
                </span>
                <button onClick={quitarUbicacion} className="ml-auto flex shrink-0 items-center gap-1 rounded-lg border border-tinta/30 px-2 py-1 text-xs hover:bg-white/25 sm:ml-2">
                  <X style={{ width: 13, height: 13 }} /> Quitar
                </button>
              </div>
              <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-5 sm:p-5">
                <div className="flex items-start gap-4">
                  <InstBadge nombre={nearest.u["NOMBRE DE LA INSTITUCION"]} size={52} />
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-doradoOscuro">{nearest.u.CLUES}</p>
                    <p className="text-base font-bold leading-snug text-neutral-900 sm:text-lg">{titleCase(nearest.u["NOMBRE DE LA UNIDAD"])}</p>
                    <p className="text-sm text-guinda">{titleCase(nearest.u["NOMBRE DE LA INSTITUCION"])}</p>
                    <p className="text-xs text-neutral-500">{titleCase(nearest.u.MUNICIPIO)}, {nomEnt(nearest.u.ENTIDAD)} · {titleCase(nearest.u["NIVEL ATENCION"])}</p>
                  </div>
                </div>
                <div className="flex items-baseline justify-center gap-2 rounded-xl bg-fondo px-6 py-2.5 text-center sm:block sm:py-3">
                  <p className="text-3xl font-extrabold tabular-nums text-guinda">{fmtKm(nearest.km)}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">en línea recta</p>
                </div>
              </div>
              {(userPos.fuente === "cp" || (userPos.prec && userPos.prec > 1000)) && (
                <p className="mx-4 mb-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:mx-5">
                  <AlertTriangle className="mt-px shrink-0" style={{ width: 14, height: 14 }} />
                  {userPos.fuente === "cp"
                    ? "Ubicación aproximada (centro de tu código postal). Para mayor exactitud, toca tu ubicación en el mapa."
                    : `Tu dispositivo reporta una precisión baja (± ${fmtKm(userPos.prec / 1000)}). Para mayor exactitud, toca tu ubicación en el mapa.`}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:flex sm:px-5">
                <button onClick={() => abrirFicha(nearest.u)} className="flex items-center justify-center gap-1.5 rounded-xl bg-guinda px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">
                  <FileText style={{ width: 16, height: 16 }} /> Ver ficha
                </button>
                <a href={urlComoLlegar(nearest.u, userPos)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-tinta hover:brightness-105" style={{ background: C.dorado }}>
                  <Route style={{ width: 16, height: 16 }} /> Cómo llegar en Google Maps
                </a>
              </div>
              {ranking.length > 1 && (
                <div className="flex flex-wrap gap-2 border-t border-neutral-100 px-5 py-3 text-xs">
                  <span className="font-semibold text-neutral-500">Siguientes:</span>
                  {ranking.slice(1, 4).map((r) => (
                    <button key={r.u.CLUES} onClick={() => seleccionar(r.u)} className="rounded-full bg-guinda/[0.06] px-2.5 py-1 text-guinda hover:bg-guinda/10" title={titleCase(r.u["NOMBRE DE LA UNIDAD"])}>
                      {r.u.CLUES} · {fmtKm(r.km)}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          </div>

          {/* --- Mapa --- */}
          <section
            ref={mapaRef}
            style={ampliado ? { position: "fixed", inset: 0, width: "100vw", height: "100dvh", zIndex: 2500 } : undefined}
            className={ampliado ? "flex flex-col bg-white" : vistaMain === "mapa" ? "overflow-hidden rounded-xl border border-neutral-200 bg-white" : "hidden"}
          >
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-neutral-100 px-4 py-2 text-[11px] text-neutral-600 sm:gap-x-5 sm:px-5 sm:py-3 sm:text-xs">
              <span className={`${ampliado ? "flex w-full" : "hidden sm:flex"} items-center gap-2 text-sm font-semibold text-guinda`}>
                Mapa de establecimientos
                {ampliado && (
                  <button onClick={alternarPantallaCompleta} className="ml-auto flex items-center gap-1 rounded-full bg-guinda px-3 py-1 text-xs font-bold text-white sm:hidden">
                    <X style={{ width: 14, height: 14 }} /> Cerrar
                  </button>
                )}
              </span>
              {NIVELES.map((k) => (
                <span key={k} className="flex items-center gap-1.5 font-medium text-neutral-700"><NivelIcono nivel={k} size={13} /> {titleCase(k)}</span>
              ))}
              <span className="flex items-center gap-1.5"><NivelIcono nivel="PRIMER NIVEL" size={13} hueco /> Coordenada genérica</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-dorado ring-2 ring-guindaDark/40" /> Más cercano</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-white bg-sky-600 ring-1 ring-sky-600" /> Tu ubicación</span>
              
            </div>
            <div ref={cajaMapa} className={ampliado ? "relative min-h-0 flex-1" : "relative min-h-[360px]"} style={ampliado ? undefined : { height: `calc(100dvh - ${sobreMapa + (esMovilAhora ? 66 : 20)}px)` }}>
              {ampliado && (
                <button onClick={alternarPantallaCompleta} className="absolute left-16 top-3 z-[650] hidden items-center gap-1 rounded-full bg-guinda px-3 py-1.5 text-xs font-bold text-white shadow-lg sm:flex">
                  <X style={{ width: 14, height: 14 }} /> Salir de pantalla completa
                </button>
              )}
              {L && !popupAbierto && (
                <div className="absolute right-3 z-[650]" style={{ top: 58 }}>
                  <button
                    onClick={() => setPanelSombra((v) => !v)}
                    title="Sombreado fuera de los filtros"
                    aria-expanded={panelSombra}
                    className="ml-auto flex items-center gap-1.5 rounded-[10px] border-2 border-black/20 bg-white px-2.5 py-1.5 text-xs font-bold text-guinda shadow-sm hover:bg-[#fbf3ef]"
                    style={{ backgroundClip: "padding-box" }}
                  >
                    <span className="inline-block h-3.5 w-3.5 rounded-sm border border-black/20" style={{ background: sombra.activa ? sombra.color : "transparent", opacity: sombra.activa ? Math.max(0.35, sombra.opacidad) : 1 }} />
                    Sombreado
                  </button>
                  {panelSombra && (
                    <div className="mt-1.5 w-60 rounded-xl bg-white p-3 text-xs text-neutral-700 shadow-xl ring-1 ring-black/10">
                      <label className="flex cursor-pointer items-center justify-between gap-2 font-semibold text-neutral-800">
                        Sombrear fuera del filtro
                        <input type="checkbox" checked={sombra.activa} onChange={(e) => setSombra((s) => ({ ...s, activa: e.target.checked }))} style={{ accentColor: C.guinda, width: 16, height: 16 }} />
                      </label>
                      {!selEnt.length && !selMun.length && (
                        <p className="mt-1.5 text-[11px] leading-snug text-neutral-500">Elige una o más entidades o municipios para ver el sombreado.</p>
                      )}
                      <p className="mt-3 font-semibold text-neutral-800">Color</p>
                      <div className="mt-1.5 flex gap-2">
                        {[["#1f2937", "Gris oscuro"], ["#000000", "Negro"], ["#ffffff", "Blanco"], [C.guindaDark, "Guinda"], ["#1e3a8a", "Azul"]].map(([c, n]) => (
                          <button
                            key={c}
                            onClick={() => setSombra((s) => ({ ...s, color: c, activa: true }))}
                            title={n}
                            aria-label={n}
                            className="h-7 w-7 rounded-full border"
                            style={{ background: c, borderColor: "#d4d4d4", boxShadow: sombra.color === c ? `0 0 0 2px #fff, 0 0 0 4px ${C.dorado}` : "none" }}
                          />
                        ))}
                      </div>
                      <p className="mt-3 flex items-center justify-between font-semibold text-neutral-800">
                        Opacidad <span className="tabular-nums text-guinda">{Math.round(sombra.opacidad * 100)}%</span>
                      </p>
                      <input
                        type="range" min="5" max="90" step="5"
                        value={Math.round(sombra.opacidad * 100)}
                        onChange={(e) => setSombra((s) => ({ ...s, opacidad: Number(e.target.value) / 100, activa: true }))}
                        className="mt-1 w-full"
                        style={{ accentColor: C.guinda }}
                        aria-label="Opacidad del sombreado"
                      />
                      <button onClick={() => setSombra(SOMBRA)} className="mt-2 text-[11px] font-semibold text-neutral-500 underline">Restablecer</button>
                    </div>
                  )}
                </div>
              )}
              {/* Avisos y botones de la parte baja: una sola pila, para que nunca se encimen entre sí ni con la escala o los créditos */}
              <div className="pointer-events-none absolute inset-x-0 bottom-[76px] z-[650] flex flex-col items-center gap-2 px-3 sm:bottom-10">
                {tilesOk === false && motivoSinCalles !== "manual" && avisoCalles && !pickMode && !nearest && !popupAbierto && (
                  <div className="pointer-events-auto flex max-w-md items-start gap-2 rounded-xl bg-white/95 px-3 py-2 text-[11.5px] leading-snug text-neutral-700 shadow-lg ring-1 ring-black/5">
                      <MapIcon className="mt-0.5 shrink-0 text-guinda" style={{ width: 16, height: 16 }} />
                      <span>
                        <b className="text-guinda">
                          {motivoSinCalles === "csp" ? "El visor de Claude bloquea las imágenes del mapa de calles." : motivoSinCalles === "offline" ? "Sin conexión a internet: no se pudo cargar el mapa de calles." : "No se pudo cargar el mapa de calles."}
                        </b>{" "}
                        Se muestra el mapa base del INEGI; al acercarte aparecen localidades y calles.
                        {motivoSinCalles === "csp" && " Abierto como archivo HTML en Chrome o Safari sí muestra calles y satélite."}
                      </span>
                      <button onClick={() => setAvisoCalles(false)} className="shrink-0 rounded p-0.5 text-neutral-400 hover:text-guinda" aria-label="Ocultar aviso"><X style={{ width: 14, height: 14 }} /></button>
                  </div>
                )}
                {L && !pickMode && !popupAbierto && (filtrados.length > 0 || !nearest) && (
                  <div data-tapa className={`pointer-events-auto w-full max-w-sm rounded-xl bg-white p-2 shadow-lg ring-1 ring-black/10 lg:w-auto ${filtrados.length ? "" : "lg:hidden"}`}>
                    {!zona && enVista > LIMITE_ZONA && <p className="pb-1.5 text-center text-xs leading-snug text-neutral-600">Acércate a tu zona para ver el detalle</p>}
                    <div className="flex items-stretch gap-2">
                      {!nearest && !ampliado && (
                        <button type="button" onClick={buscarCercana} className="flex min-h-[46px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-guinda/30 px-2 text-[13px] font-bold leading-tight text-guinda hover:bg-guinda/5 lg:hidden">
                          {geo.status === "loading" ? <Loader2 className="shrink-0 animate-spin" style={{ width: 17, height: 17 }} /> : <LocateFixed className="shrink-0" style={{ width: 17, height: 17 }} />} Cerca de mí
                        </button>
                      )}
                      {filtrados.length > 0 && (!zona || (zonaVieja && enVista > LIMITE_ZONA) ? (
                        <button type="button" onClick={verZona} disabled={!enVista} className="flex min-h-[46px] min-w-0 flex-1 flex-col items-center justify-center rounded-lg bg-guinda px-3 text-[13px] font-bold leading-tight text-white hover:bg-guindaDark disabled:opacity-60 lg:px-8">
                          {zona ? "Cargar esta vista" : "Ver CLUES aquí"}
                          <span className="mt-0.5 text-[11px] font-medium tabular-nums text-white/90">{fmtN(enVista)} {enVista === 1 ? "unidad" : "unidades"}</span>
                        </button>
                      ) : (
                        <div className="flex min-h-[46px] min-w-0 flex-1 items-center gap-1 rounded-lg bg-guinda/[0.07] pl-3 text-guindaDark">
                          <p className="min-w-0 flex-1 text-[13px] font-bold leading-tight tabular-nums">{fmtN(enZona.length)}<span className="block whitespace-nowrap text-[11px] font-medium">CLUES aquí</span></p>
                          <button type="button" onClick={ocultarZona} className="grid h-11 w-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-guinda/10 hover:text-guinda" aria-label="Ocultar CLUES del mapa" title="Ocultar CLUES del mapa"><X style={{ width: 16, height: 16 }} /></button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {nearest && !pickMode && !popupAbierto && (
                  <div className="pointer-events-auto flex w-full max-w-lg flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl p-3 shadow-2xl sm:flex-nowrap ring-1 ring-black/5" style={{ background: "rgba(255,255,255,0.97)" }}>
                    <InstBadge nombre={nearest.u["NOMBRE DE LA INSTITUCION"]} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-doradoOscuro">La más cercana, a {fmtKm(nearest.km)}</p>
                      <p className="text-sm font-bold leading-snug text-neutral-900 sm:truncate">{titleCase(nearest.u["NOMBRE DE LA UNIDAD"])}</p>
                    </div>
                    <span className="order-1 h-0 w-full sm:hidden" />
                    <button onClick={() => abrirFicha(nearest.u)} className="order-1 flex-1 shrink-0 rounded-lg border border-guinda/30 px-2.5 py-2 text-xs sm:order-none sm:flex-none font-bold text-guinda">Ficha</button>
                    <a href={urlComoLlegar(nearest.u, userPos)} target="_blank" rel="noopener noreferrer" className="order-1 flex-1 shrink-0 rounded-lg px-2.5 py-2 text-center text-xs font-bold text-tinta sm:order-none sm:flex-none" style={{ background: C.dorado }}>Cómo llegar</a>
                    <button onClick={quitarUbicacion} aria-label="Quitar mi ubicación y la unidad más cercana" title="Quitar" className="-ml-1 -mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-guinda"><X style={{ width: 17, height: 17 }} /></button>
                  </div>
                )}
                {pickMode && (
                  <div className="flex justify-center">
                    <p className="pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg sm:text-sm" style={{ background: C.guinda }}>
                      <Crosshair style={{ width: 16, height: 16 }} /> <span>Toca el mapa donde estás</span>
                      <button onClick={usarCentroMapa} className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] hover:bg-white/30 sm:text-xs"><Target className="mr-1 inline" style={{ width: 12, height: 12 }} />Usar centro</button>
                      <button onClick={() => setPickMode(false)} className="rounded-full p-0.5 hover:bg-white/20" aria-label="Cancelar"><X style={{ width: 16, height: 16 }} /></button>
                    </p>
                  </div>
                )}
              </div>
              {ampliado && fichaEl}
              {L ? (
                <MapaClues
                  L={L}
                  filtrados={filtrados}
                  puntosZona={enZona}
                  geoKey={geoKey}
                  onVista={onVista}
                  visible={ampliado || vistaMain === "mapa"}
                  nearest={nearest}
                  userPos={userPos}
                  distancias={distancias}
                  focus={focus}
                  pickMode={pickMode}
                  onPick={(lat, lng) => aplicarUbicacion(lat, lng, "mapa")}
                  entidades={selEnt}
                  tilesOk={tilesOk}
                  onTilesStatus={onTilesStatus}
                  onDetalle={abrirFicha}
                  onPopup={setPopupAbierto}
                  municipios={selMun}
                  onMapReady={(m) => (mapInst.current = m)}
                  onLocate={buscarCercana}
                  ampliado={ampliado}
                  onAmpliar={alternarPantallaCompleta}
                  sombra={sombra}
                  onCapas={setNCapas}
                />
              ) : (
                <div className="grid h-full place-items-center bg-fondo text-sm text-neutral-500">
                  {leafletStatus === "error" ? (
                    <p className="flex items-center gap-2 text-guinda"><AlertTriangle className="h-4 w-4" style={{ width: 16, height: 16 }} /> No fue posible cargar la biblioteca del mapa (Leaflet).</p>
                  ) : (
                    <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin text-dorado" style={{ width: 16, height: 16 }} /> Cargando mapa…</p>
                  )}
                </div>
              )}
              {L && !filtrados.length && (
                <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center">
                  <p className="rounded-xl bg-white/95 px-4 py-3 text-sm font-medium text-neutral-600 shadow">Sin establecimientos para esta combinación de filtros.</p>
                </div>
              )}
            </div>
            <p className="border-t border-neutral-100 px-4 py-2 text-[11px] text-neutral-500 sm:px-5">
              {zona ? `${fmtN(enZona.length)} puntos en la zona mostrada` : "Sin puntos: toca «Ver CLUES en esta zona»"}{cuenta.sinCoord ? ` · ${fmtN(cuenta.sinCoord)} unidades sin ubicación confiable (fuera de su entidad o sin coordenadas) aparecen solo en la lista` : ""}. Límites: Marco Geoestadístico INEGI 2025.
              {tilesOk === false && " Mapa base INEGI: límites, localidades, manzanas y calles del Marco Geoestadístico 2025 (al acercarte); carreteras y caminos de la Red Nacional de Caminos 2026; lagos y ríos de Natural Earth."}
            </p>
          </section>

          {/* --- Resultados --- */}
          <section ref={listaRef} className={vistaMain === "lista" ? "" : "hidden"}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="hidden text-[15px] font-bold text-neutral-900 sm:block">Establecimientos</h2>
              <span className="hidden flex-1 sm:block" />
              <label className="flex items-center gap-2 text-[13px] text-neutral-700"><span className="sr-only sm:not-sr-only">Ordenar por</span>
                <select value={ordenLista} onChange={(e) => { setOrdenLista(e.target.value); setVisibles(PAGE); }} aria-label="Ordenar por" className="min-w-0 max-w-[11rem] rounded-lg border border-neutral-300 bg-white px-2 py-1.5 font-medium text-neutral-900">
                  <option value="">{userPos ? "Cercanía" : "Clave CLUES"}</option>
                  {recursos && [["camas", "Más camas"], ["cons", "Más consultorios"], ["med", "Más médicos"], ["enf", "Más enfermería"], ["quir", "Más quirófanos"]].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </label>
              <button onClick={() => { irA("mapa"); buscarCercana(); }} className="ml-auto flex items-center gap-1.5 rounded-lg border border-guinda/30 bg-white px-3 py-2 text-[13px] font-semibold text-guinda sm:ml-0 lg:hidden">
                <LocateFixed style={{ width: 16, height: 16 }} /> Cerca de mí
              </button>
              <span className="w-full text-xs text-neutral-600 sm:w-auto sm:text-right">
                {fmtN(Math.min(visibles, lista.length))} de {fmtN(lista.length)}{zona ? " en la zona del mapa" : ""}
                {zona && <button onClick={ocultarZona} className="ml-2 font-semibold text-guinda underline">ver todas</button>}
              </span>
            </div>
            {!lista.length && (
              <div className="rounded-xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
                <p className="font-semibold text-neutral-900">Ningún establecimiento coincide con estos filtros.</p>
                <p className="mt-1">Quita alguno o empieza de nuevo.</p>
                <button type="button" onClick={() => { limpiar(); ocultarZona(); }} className="mt-3 rounded-lg bg-guinda px-3 py-2 text-sm font-semibold text-white">Limpiar filtros</button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {lista.slice(0, visibles).map((u) => (
                <UnidadCard key={u.CLUES} u={u} activa={nearest?.u.CLUES === u.CLUES} distancia={distancias.get(u.CLUES)} onClick={() => seleccionar(u)} />
              ))}
            </div>
            {visibles < lista.length && (
              <button
                onClick={() => setVisibles((v) => v + PAGE * 2)}
                className="mx-auto mt-4 flex items-center gap-1.5 rounded-full border border-guinda/30 bg-white px-5 py-2 text-sm font-semibold text-guinda shadow-sm hover:bg-guinda/5"
              >
                <ChevronDown className="h-4 w-4" style={{ width: 16, height: 16 }} /> Mostrar más ({fmtN(lista.length - visibles)} restantes)
              </button>
            )}
          </section>

          <section className={vistaMain === "exportar" ? "" : "hidden"} aria-label="Exportar mapa para presentación">
            <ExportarMapa data={data} filtrados={filtrados} selEnt={selEnt} selMun={selMun} selInst={selInst} corte={catalogo.corte} recursos={recursos} filtrosTexto={filtrosTexto} activa={vistaMain === "exportar"} onAjustes={setNAjustes} />
          </section>

          {vistaMain !== "mapa" && <PieInstituciones selInst={selInst} setSelInst={setSelInst} instituciones={optInstN} />}
          <footer className={`${vistaMain === "mapa" ? "hidden" : ""} pb-4 pt-2 text-[11px] leading-relaxed text-neutral-500`}>
            Fuentes: Secretaría de Salud (DGIS), catálogo CLUES, <span className="font-medium">{catalogo.archivo}</span>, y Recursos en Salud, cierre 2025. Incluye las {fmtN(data.length)} unidades con estatus “En operación” y nivel de atención primero, segundo o tercero.
            Distancias calculadas con la fórmula de Haversine (línea recta, radio terrestre 6,371 km).
            <span className="mt-2 block text-[10px]">
              Creado por {CREDITOS.autores.map((a, i) => <span key={a.nombre}>{i > 0 && " y "}<a href={a.url} target="_blank" rel="noopener noreferrer" title={a.rol} className="underline-offset-2 hover:text-guinda hover:underline">{a.nombre}{a.cuenta && ` (${a.cuenta})`}</a></span>)}. <a href={CREDITOS.licencia.url} target="_blank" rel="noopener noreferrer" title={`${CREDITOS.licencia.nombre}: uso no comercial`} className="underline-offset-2 hover:text-guinda hover:underline">Licencia</a>
            </span>
          </footer>
        </main>
      </div>

      {!ampliado && fichaEl}

      {panelCatalogo && (
        <CatalogoPanel
          catalogo={catalogo}
          data={data}
          onAplicar={onAplicarCatalogo}
          onVolverPublicado={async () => { setPanelCatalogo(false); await onVolverPublicado(); }}
          onClose={() => setPanelCatalogo(false)}
        />
      )}

      {/* --- Navegación inferior (celular) --- */}
      {!ampliado && !detalle && !panelCatalogo && (
        <>
          <nav className="fixed inset-x-0 bottom-0 z-[1500] border-t border-neutral-200 bg-white/95 backdrop-blur lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-label="Navegación principal">
            <div className="mx-auto grid max-w-lg grid-cols-5 px-1">
              {[
                ["Resumen", Home, "resumen", 0],
                ["Filtros", Filter, "filtros", nFiltros],
                ["Mapa", MapIcon, "mapa", nMapa],
                ["Lista", ListIcon, "lista", 0],
                ["Mapear", Presentation, "exportar", nAjustes],
              ].map(([t, Ic, k, badge]) => (
                <button key={t} onClick={() => irA(k)} aria-current={vista === k ? "page" : undefined} className="relative flex min-w-0 flex-col items-center gap-0.5 pb-2 pt-2 text-[10.5px] font-semibold" style={{ color: vista === k ? C.guinda : "#737373" }}>
                  <span className={`absolute inset-x-3 top-0 h-0.5 rounded-full ${vista === k ? "bg-guinda" : "bg-transparent"}`} />
                  <span className="relative"><Ic style={{ width: 22, height: 22 }} />
                    {badge > 0 && <span className="absolute -right-2.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white" style={{ background: C.guinda }}>{badge}<span className="sr-only">{k === "filtros" ? (badge === 1 ? " filtro activo" : " filtros activos") : badge === 1 ? " ajuste activo" : " ajustes activos"}</span></span>}
                  </span>
                  <span className="max-w-full truncate">{t}</span>
                </button>
              ))}
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
