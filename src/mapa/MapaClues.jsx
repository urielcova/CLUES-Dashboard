import { useEffect, useMemo, useRef, useState } from "react";
import { ENT_CENTROS, ENT_NOMBRES, capaReferencia, entidadesGeo, municipiosGeo, paisesGeo } from "../datos";
import { C, OSM_TILES, instInfo } from "../instituciones";
import { colocador } from "./rotulos";
import { ZOOM_SIN_GRUPOS, crearCapaPuntos } from "./capaPuntos";
import { VIAS_RNC, crearCapaMarco } from "./capaMarco";
import { ICO_EXPAND, ICO_GMAPS, ICO_LOCATE, makePin, popupHtml, popupOpts } from "./leaflet";
import { claveLugar, esc, fmtN, fold, titleCase, normEntidad } from "../util";

// Países vecinos: nombre, desde qué zoom y lugares posibles (el primero que esté libre)
const PAISES_LBL = [
  ["Estados Unidos de América", 0, [[33.4, -98.5], [31.6, -99.2], [35.5, -98.5], [38, -98], [41, -98]]],
  ["Guatemala", 4, [[15.5, -90.4], [14.9, -90.6]]], ["Honduras", 4, [[14.8, -86.7]]], ["Cuba", 5, [[21.6, -78.6]]],
  ["Belice", 5, [[17.1, -88.5]]], ["Nicaragua", 5, [[12.8, -85.1]]], ["El Salvador", 6, [[13.7, -88.9]]],
];

export function MapaClues({ L, filtrados, nearest, userPos, distancias, focus, pickMode, onPick, entidades = [], municipios = [], onTilesStatus, tilesOk, onDetalle, onMapReady, onLocate, ampliado, onAmpliar, onPopup, sombra, puntosZona = [], geoKey = "", onVista, onCapas, visible = true }) {
  const [entFC, setEntFC] = useState(null);
  const [munFC, setMunFC] = useState(null);
  const [zoom, setZoom] = useState(5);
  const [vista, setVista] = useState(0);
  // A nivel país, «Calles» muestra nuestro mapa base: OpenStreetMap trae los nombres dibujados en la imagen, varios en inglés
  const [enCalles, setEnCalles] = useState(true);
  const pais = enCalles && zoom < 6, propio = tilesOk === false || pais;
  const [capas, setCapas] = useState({ vias: false, casetas: false }); // Red Nacional de Caminos, encima de cualquier mapa base
  const pendiente = useRef(null); // acción a ejecutar cuando el mapa vuelva a ser visible
  const setEntF = useMemo(() => new Set(entidades.map((e) => fold(e))), [entidades]);
  const setMunF = useMemo(() => new Set(municipios.map(claveLugar)), [municipios]);
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const lyr = useRef({});
  const live = useRef({});
  live.current = { pickMode, onPick, distancias, onDetalle, userPos, onLocate, onAmpliar, ampliado, onVista, onPopup };

  useEffect(() => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    const map = L.map(elRef.current, { center: [23.6, -102.5], zoom: 5, minZoom: 4, maxZoom: 18, worldCopyJump: true, zoomSnap: 0.5 });
    mapRef.current = map;

    // Fondo vectorial (entidades INEGI) SIEMPRE visible, debajo de las teselas (si OSM carga, lo cubre)
    map.createPane("fondo").style.zIndex = 150;
    map.createPane("limites").style.zIndex = 380; // municipios y resaltado: encima de las teselas, debajo de los puntos
    map.getPane("limites").style.pointerEvents = "none";
    const vec = L.canvas({ padding: 0.3, pane: "limites" });
    const base = L.layerGroup().addTo(map);
    const limites = L.layerGroup().addTo(map);
    const resaltado = L.layerGroup().addTo(map);
    map.createPane("etiquetas").style.zIndex = 390;
    map.getPane("etiquetas").style.pointerEvents = "none";
    const etiquetas = L.layerGroup().addTo(map);
    const fondoCanvas = L.canvas({ padding: 0.3, pane: "fondo" });
    entidadesGeo().then((fc) => {
      L.geoJSON(fc, { pane: "fondo", renderer: fondoCanvas, interactive: false, style: { color: "#bfae9f", weight: 1.2, opacity: 1, fillColor: "#f5f1ea", fillOpacity: 1 } }).addTo(base);
      setEntFC(fc);
      // cajas de cada entidad (para saber qué detalle por entidad cargar en el mapa base INEGI)
      lyr.current.cajasEnt = fc.features.map((f, i) => {
        let a = 180, b = 90, c = -180, d = -90;
        for (const p of f.geometry.coordinates) for (const r of p) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
        return [i + 1, a, b, c, d];
      });
    });
    // Países vecinos (OpenStreetMap), debajo de las entidades: solo si no hay mapa de calles
    map.createPane("paises").style.zIndex = 140;
    lyr.current.cargarPaises = () => paisesGeo().then((ps) => {
      L.polygon(ps.map((p) => p.anillos.map((r) => [r.map(([x, y]) => [y, x])])).flat(), { pane: "paises", renderer: L.canvas({ padding: 0.3, pane: "paises" }), interactive: false, color: "#cbc3b4", weight: 1, fillColor: "#e9e4da", fillOpacity: 1, smoothFactor: 1 }).addTo(base);
    });
    // Referencias para orientarse sin mapa de calles: lagos y ríos (Natural Earth)
    lyr.current.cargarReferencia = () => capaReferencia().then((R) => {
        const opt = { pane: "fondo", renderer: fondoCanvas, interactive: false };
        // las localidades vienen del Marco Geoestadístico y las carreteras de la Red Nacional de Caminos (capaMarco)
        L.geoJSON(R.lagos, { ...opt, style: { color: "#9cc3d8", weight: 0.8, fillColor: "#b9d7e6", fillOpacity: 1 } }).addTo(base);
        L.geoJSON(R.rios, { ...opt, style: { color: "#9cc3d8", weight: 1.2 } }).addTo(base);
      });
    // Diagnóstico: ¿el visor bloquea las imágenes del mapa por política de seguridad (CSP)?
    const onCSP = (e) => { if (/cartocdn|openstreetmap|arcgisonline|googleapis/.test(e.blockedURI || "")) onTilesStatus(false, "csp"); };
    document.addEventListener("securitypolicyviolation", onCSP);
    map.on("zoomend", () => setZoom(map.getZoom()));
    map.on("moveend", () => { setVista((v) => v + 1); live.current.onVista?.(map.getBounds()); });
    setTimeout(() => live.current.onVista?.(map.getBounds()), 80);

    // ---- Mapas base (selector arriba a la derecha). Las capas nunca se quitan solas: si un visor
    //      bloquea las imágenes externas, debajo queda el fondo INEGI.
    const attrOSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
    const optT = { updateWhenIdle: coarse, keepBuffer: coarse ? 1 : 2, maxZoom: 19 };
    const calles = L.tileLayer(OSM_TILES, { ...optT, attribution: attrOSM }); // «Calles» = OpenStreetMap (CARTO exige API key)
    const satImg = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { ...optT, attribution: "Imágenes &copy; Esri, Maxar, Earthstar Geographics" });
    const satRef = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", optT);
    const satelite = L.layerGroup([satImg, satRef]);
    const soloInegi = L.layerGroup();
    // Google Maps (Map Tiles API). Clave restringida por referrer a urielcova.github.io
    const GOOGLE_KEY = "AIzaSyAPkjJ2v-NpklMxCeV8gMK1ciGvfB4Li-s";
    const capaGoogle = (mapType, layerTypes) => {
      const ly = L.tileLayer("data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", { ...optT, attribution: "&copy; Google" });
      let pedida = false;
      ly.on("add", () => {
        if (pedida) return; pedida = true;
        fetch("https://tile.googleapis.com/v1/createSession?key=" + GOOGLE_KEY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mapType, language: "es-MX", region: "MX", ...(layerTypes ? { layerTypes } : {}) }) })
          .then((r) => r.json()).then((d) => { if (!d.session) throw 0; ly.setUrl("https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=" + d.session + "&key=" + GOOGLE_KEY); })
          .catch(() => { pedida = false; });
      });
      return ly;
    };
    const gCalles = capaGoogle("roadmap"), gSat = capaGoogle("satellite", ["layerRoadmap"]);
    let cargadas = 0, tDet = 0;
    const vigilar = () => {
      cargadas = 0;
      clearTimeout(tDet);
      tDet = setTimeout(() => { if (!cargadas) onTilesStatus(false, navigator.onLine === false ? "offline" : "red"); }, 7000);
    };
    [calles, satImg, gCalles, gSat].forEach((t) => t.on("tileload", () => { if (!cargadas++) onTilesStatus(true); }));
    calles.addTo(map);
    vigilar();
    // Capas extra: gobiernan a capaMarco (que dibuja); aquí solo se guarda si están activas
    const capaVias = L.layerGroup(), capaCasetas = L.layerGroup();
    lyr.current.capaVias = capaVias;
    capaVias.on("add remove", (e) => { lyr.current.viasAuto = false; setCapas((c) => ({ ...c, vias: e.type === "add" })); });
    capaCasetas.on("add remove", (e) => setCapas((c) => ({ ...c, casetas: e.type === "add" })));
    L.control.layers({ "Calles (OpenStreetMap)": calles, "Satélite (Esri)": satelite, "Google Calles": gCalles, "Google Satélite": gSat, "INEGI (Marco Geoestadístico)": soloInegi }, {
      [`Carreteras y caminos<span class="clues-capa-nota">${[[0, "cuota"], [1, "federal"], [2, "estatal"], [5, "camino"]].map(([c, t]) => `<i style="background:${VIAS_RNC[c][1]}"></i>${t}`).join(" ")}</span>`]: capaVias,
      "Casetas de cobro": capaCasetas,
    }, { position: "topright", collapsed: true }).addTo(map);
    lyr.current.calles = calles;
    map.on("baselayerchange", (e) => { setEnCalles(e.layer === calles); if (e.layer === soloInegi) { clearTimeout(tDet); onTilesStatus(false, "manual"); } else vigilar(); });
    L.control.scale({ imperial: false, position: "bottomleft", maxWidth: 110 }).addTo(map);

    // ---- Controles de orientación: mi ubicación, ampliar y Google Maps
    const Botones = L.Control.extend({
      options: { position: "topleft" },
      onAdd() {
        const box = L.DomUtil.create("div", "leaflet-bar clues-ctrl");
        const mk = (html, title, fn) => {
          const a = L.DomUtil.create("a", "", box);
          a.href = "#";
          a.title = title;
          a.setAttribute("role", "button");
          a.setAttribute("aria-label", title);
          a.innerHTML = html;
          L.DomEvent.on(a, "click", (ev) => { L.DomEvent.preventDefault(ev); fn(); });
          return a;
        };
        mk(ICO_LOCATE, "Mi ubicación: encontrar la CLUES más cercana", () => live.current.onLocate?.());
        mk(ICO_EXPAND, "Ampliar / reducir el mapa", () => live.current.onAmpliar?.());
        const g = L.DomUtil.create("a", "clues-ctrl-gmaps", box);
        g.title = "Ver esta zona en Google Maps";
        g.setAttribute("aria-label", g.title);
        g.target = "_blank";
        g.rel = "noopener noreferrer";
        g.innerHTML = ICO_GMAPS;
        const sync = () => { const c = map.getCenter(); g.href = `https://www.google.com/maps/@${c.lat.toFixed(5)},${c.lng.toFixed(5)},${Math.round(map.getZoom())}z`; };
        sync();
        map.on("moveend", sync);
        L.DomEvent.disableClickPropagation(box);
        return box;
      },
    });
    new Botones().addTo(map);

    const Puntos = crearCapaPuntos(L);
    const puntos = new Puntos().addTo(map);

    const tol = coarse ? 12 : 5;
    map.on("click", (e) => {
      const p = live.current;
      if (p.pickMode) { p.onPick(e.latlng.lat, e.latlng.lng); return; }
      const h = puntos.hit(e.containerPoint, tol);
      if (!h) {
        const k = lyr.current.marco?.caseta(e.containerPoint, tol);
        if (k) {
          const pesos = (n) => `$${fmtN(n)}`;
          L.popup(popupOpts()).setLatLng([k.lat, k.lng]).setContent(`<div class="bg-guinda px-3.5 py-2 text-[13px] font-bold text-white" style="padding-right:30px">Caseta de cobro${k.nombre ? `: ${esc(k.nombre)}` : ""}</div><div class="px-3.5 py-2.5 text-[12.5px] text-neutral-800">${k.max ? `<b>${k.min === k.max ? pesos(k.max) : `De ${pesos(k.min)} a ${pesos(k.max)}`}</b> por automóvil<br>` : ""}Opera: ${esc(k.adm)}<div style="margin-top:6px;font-size:11px;color:#666">Tarifa registrada en la Red Nacional de Caminos 2026; puede haber cambiado.</div></div>`).openOn(map);
        }
        return;
      }
      if (h.tipo === "punto") {
        const u = h.u;
        L.popup(popupOpts()).setLatLng([u.LATITUD, u.LONGITUD]).setContent(popupHtml(u, p.distancias.get(u.CLUES))).openOn(map);
        return;
      }
      // Grupo: acercar a sus unidades; si todas comparten el mismo punto, listarlas
      const { g, rows } = h;
      const mismoPunto = g.nN - g.s < 0.0002 && g.e - g.w < 0.0002;
      if (mismoPunto || map.getZoom() >= map.getMaxZoom() - 1) {
        const items = rows.slice(0, 12).map((u) => `<li style="margin:0 0 6px"><button type="button" data-accion="detalle" data-clues="${esc(u.CLUES)}" style="all:unset;cursor:pointer;color:#9F2241;font-weight:600">${esc(titleCase(u["NOMBRE DE LA UNIDAD"]))}</button><br><span style="font-size:11px;color:#777">${esc(u.CLUES)} · ${esc(instInfo(u["NOMBRE DE LA INSTITUCION"]).sigla)}</span></li>`).join("");
        L.popup(popupOpts()).setLatLng(e.latlng).setContent(`<div class="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white bg-guinda" style="padding-right:30px">${fmtN(rows.length)} unidades en este punto</div><ul style="list-style:none;margin:0;padding:10px 14px;max-height:220px;overflow:auto;font-size:12.5px">${items}</ul>${rows.length > 12 ? `<p style="padding:0 14px 10px;font-size:11px;color:#777">y ${fmtN(rows.length - 12)} más; usa los filtros o la lista.</p>` : ""}`).openOn(map);
      } else {
        map.fitBounds([[g.s, g.w], [g.nN, g.e]], { padding: [50, 50], maxZoom: Math.min(map.getZoom() + 4, ZOOM_SIN_GRUPOS + 1), animate: true });
      }
    });
    if (!coarse) {
      let raf = 0;
      map.on("mousemove", (e) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const over = !live.current.pickMode && (puntos.hit(e.containerPoint, tol) || lyr.current.marco?.caseta(e.containerPoint, tol));
          map.getContainer().style.cursor = live.current.pickMode ? "crosshair" : over ? "pointer" : "";
        });
      });
    }

    // Botón "Ver detalles" dentro de los popups del mapa
    map.on("popupclose", () => live.current.onPopup?.(false));
    map.on("popupopen", (e) => {
      live.current.onPopup?.(true);
      const el = e.popup.getElement();
      el?.querySelectorAll("[data-accion=detalle]").forEach((b) =>
        b.addEventListener("click", () => { map.closePopup(); live.current.onDetalle(b.dataset.clues); })
      );
    });
    onMapReady?.(map);

    // Máscara: sombrea lo que queda fuera de las entidades / municipios filtrados
    map.createPane("mascara").style.zIndex = 370;
    map.getPane("mascara").style.pointerEvents = "none";
    const mascara = L.layerGroup().addTo(map);
    lyr.current = { ...lyr.current, mascara, vecMascara: L.canvas({ padding: 0.5, pane: "mascara" }), base, limites, resaltado, etiquetas, vec, puntos, extra: L.layerGroup().addTo(map), iconNearest: makePin(L, C.dorado, C.guindaDark, coarse ? 34 : 40, true) };
    const t = setTimeout(() => map.invalidateSize(), 50);
    return () => { clearTimeout(t); clearTimeout(tDet); document.removeEventListener("securitypolicyviolation", onCSP); map.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L]);

  // Mapa base INEGI (Marco Geoestadístico): localidades, manzanas, calles y agua, cuando no hay teselas externas
  useEffect(() => {
    const map = mapRef.current;
    if (!L || !map) return;
    const base = tilesOk === false, modo = { base, ...capas };
    const { marco: previa } = lyr.current;
    if (previa && map.hasLayer(previa)) map.removeLayer(previa);
    if (base || capas.vias || capas.casetas) {
      if (!lyr.current.marco) {
        const Capa = crearCapaMarco(L, (b) => (lyr.current.cajasEnt || [])
          .filter(([, a, s, c, n]) => c >= b.getWest() && a <= b.getEast() && n >= b.getSouth() && s <= b.getNorth())
          .map(([e, a, s, c, n]) => [e, (Math.min(c, b.getEast()) - Math.max(a, b.getWest())) * (Math.min(n, b.getNorth()) - Math.max(s, b.getSouth()))])
          .sort((x, y) => y[1] - x[1]).map(([e]) => e), () => lyr.current.puntos);
        lyr.current.marco = new Capa();
      }
      lyr.current.marco.fijarModo(modo);
      lyr.current.marco.addTo(map);
    }
  }, [L, tilesOk, capas]);
  // En el mapa base INEGI las carreteras se activan solas; al volver a un mapa con calles se quitan, salvo que se hayan pedido
  useEffect(() => {
    const map = mapRef.current, { capaVias } = lyr.current;
    if (!map || !capaVias) return;
    if (tilesOk === false && !map.hasLayer(capaVias)) { capaVias.addTo(map); lyr.current.viasAuto = true; }
    else if (tilesOk === true && lyr.current.viasAuto) map.removeLayer(capaVias);
  }, [L, tilesOk]);
  // Cuántas capas extra pidió la persona (las que el mapa INEGI enciende solo no cuentan)
  useEffect(() => {
    const n = (capas.vias && !lyr.current.viasAuto) + capas.casetas, b = mapRef.current?.getContainer().querySelector(".leaflet-control-layers");
    if (b) { if (n) b.dataset.n = n; else delete b.dataset.n; }
    onCapas?.(+n);
  }, [L, capas, tilesOk]); // eslint-disable-line react-hooks/exhaustive-deps

  // Municipios INEGI: se cargan al elegir una entidad o al acercarse (zoom ≥ 8)
  const verMunicipios = setEntF.size > 0 || setMunF.size > 0 || zoom >= 8;
  const [localidades, setLocalidades] = useState(null);
  useEffect(() => {
    if (!propio || localidades) return;
    if (!lyr.current.refHecha && lyr.current.cargarReferencia) { lyr.current.refHecha = true; lyr.current.cargarReferencia(); lyr.current.cargarPaises().catch(() => {}); }
    capaReferencia().then((R) => setLocalidades(R.localidades));
  }, [propio, localidades]);
  useEffect(() => { lyr.current.calles?.setOpacity(pais ? 0 : 1); }, [L, pais]);

  // Etiquetas propias (solo cuando no hay mapa de calles): entidades a zoom bajo, municipios visibles a zoom ≥ 9
  useEffect(() => {
    const { etiquetas } = lyr.current;
    const map = mapRef.current;
    if (!etiquetas || !map) return;
    const poner = () => {
      etiquetas.clearLayers();
      const z = map.getZoom();
      if (!propio || z >= 8) return; // desde zoom 8 los nombres los dibuja el mapa base INEGI (capaMarco)
      const lugares = colocador(map, lyr.current.puntos), b = map.getBounds().pad(0.1);
      const lbl = (lat, lng, txt, cls, ancho, lejos) => {
        if (!b.contains([lat, lng])) return false;
        const p = map.latLngToContainerPoint([lat, lng]), c = lugares.lugar(p.x, p.y, txt.length * ancho + 8, 16, lejos);
        if (c) L.marker(map.containerPointToLatLng(c), { pane: "etiquetas", interactive: false, keyboard: false, icon: L.divIcon({ className: "", html: `<span class="${cls}">${esc(txt)}</span>`, iconSize: [0, 0] }) }).addTo(etiquetas);
        return !!c;
      };
      if (z < 7) {
        // nombre corto; a nivel país solo en su lugar. Si dos chocan queda la entidad más extensa (las demás aparecen al acercarse)
        const area = (i) => { const c = lyr.current.cajasEnt?.[i]; return c ? (c[3] - c[1]) * (c[4] - c[2]) : 0; };
        for (const i of ENT_CENTROS.map((_, k) => k).sort((a, b) => area(b) - area(a)))
          lbl(...ENT_CENTROS[i], ENT_NOMBRES[i] === "MEXICO" ? "Edo. de México" : titleCase(normEntidad(ENT_NOMBRES[i])), "clues-lbl clues-lbl-ent", 7.4, z < 6 ? 0 : 32);
        for (const [txt, desde, lugaresP] of PAISES_LBL) if (z >= desde) lugaresP.some(([la, lo]) => lbl(la, lo, txt.toLocaleUpperCase("es"), "clues-lbl clues-lbl-pais", 8.6, 0));
      } else if (localidades) {
        // Localidades (centro de sus unidades CLUES verificadas), por importancia
        let n = 0;
        for (const [la, lo, unidades, nombre, ent] of localidades) {
          if (unidades < 25 || n > 180) break; // vienen ordenadas de mayor a menor
          if (setEntF.size && !setEntF.has(fold(ent))) continue;
          const grande = unidades >= 60;
          if (lbl(la, lo, titleCase(nombre), `clues-lbl ${grande ? "clues-lbl-ciudad" : "clues-lbl-loc"}`, grande ? 7.6 : 6.6, grande ? 32 : 16)) n++;
        }
      }
    };
    poner();
    map.on("clues:puntos", poner);
    return () => map.off("clues:puntos", poner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, propio, zoom, vista, localidades, setEntF, entFC]);
  useEffect(() => { if (verMunicipios && !munFC) municipiosGeo().then(setMunFC); }, [verMunicipios, munFC]);

  // Sombreado fuera del área filtrada: un polígono del mundo con "huecos" en la zona seleccionada
  useEffect(() => {
    const { mascara, vecMascara } = lyr.current;
    if (!mascara) return;
    mascara.clearLayers();
    if (!sombra?.activa || (!setEntF.size && !setMunF.size)) return;
    let feats = null;
    if (setMunF.size) {
      if (!munFC) return; // se vuelve a ejecutar cuando carguen los municipios
      feats = munFC.features.filter((x) => setMunF.has(claveLugar(`${x.properties.ent}||${x.properties.mun}`)));
    } else {
      if (!entFC) return;
      feats = entFC.features.filter((x) => setEntF.has(fold(x.properties.ent)));
    }
    if (!feats.length) return;
    const huecos = [];
    for (const f of feats) for (const poly of f.geometry.coordinates) huecos.push(poly[0].map(([lng, lat]) => [lat, lng]));
    const mundo = [[-85, -540], [85, -540], [85, 540], [-85, 540]];
    L.polygon([mundo, ...huecos], {
      renderer: vecMascara, pane: "mascara", interactive: false, stroke: false,
      fillColor: sombra.color, fillOpacity: sombra.opacidad, fillRule: "evenodd", smoothFactor: 0.5,
    }).addTo(mascara);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, entFC, munFC, setEntF, setMunF, sombra?.activa, sombra?.color, sombra?.opacidad]);

  // Límites municipales y resaltado de entidad / municipio elegidos
  useEffect(() => {
    const { limites, resaltado, vec } = lyr.current;
    if (!limites) return;
    limites.eachLayer((l) => limites.removeLayer(l));
    resaltado.clearLayers();
    const eq = (a, b) => fold(a || "") === fold(b || "");
    if (munFC && verMunicipios) {
      // capas cacheadas: una por entidad (se construyen la primera vez y se reutilizan)
      const cache = (lyr.current.munCache ??= new Map());
      const estilo = { color: !propio ? C.guindaDark : "#b3a294", weight: 0.8, opacity: !propio ? 0.45 : 0.9, fill: false, dashArray: !propio ? null : "3 3" };
      const ents = setEntF.size ? [...setEntF] : [...new Set(munFC.features.map((f) => fold(f.properties.ent || "")))];
      for (const ent of ents) {
        let capa = cache.get(ent);
        if (!capa) {
          capa = L.geoJSON({ type: "FeatureCollection", features: munFC.features.filter((f) => fold(f.properties.ent || "") === ent) }, { renderer: vec, interactive: false, style: estilo });
          cache.set(ent, capa);
        } else capa.setStyle(estilo);
        capa.addTo(limites);
      }
    }
    if (entFC && setEntF.size) {
      const f = entFC.features.filter((x) => setEntF.has(fold(x.properties.ent)));
      L.geoJSON({ type: "FeatureCollection", features: f }, { renderer: vec, interactive: false, style: { color: C.dorado, weight: 2.5, fillColor: C.dorado, fillOpacity: setMunF.size ? 0.04 : 0.1 } }).addTo(resaltado);
    }
    if (munFC && setMunF.size) {
      const f = munFC.features.filter((x) => setMunF.has(claveLugar(`${x.properties.ent}||${x.properties.mun}`)));
      L.geoJSON({ type: "FeatureCollection", features: f }, { renderer: vec, interactive: false, style: { color: C.guinda, weight: 2.5, dashArray: "6 4", fillColor: C.dorado, fillOpacity: 0.16 } }).addTo(resaltado);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, entFC, munFC, setEntF, setMunF, verMunicipios, propio]);

  // Puntos: solo los de la zona que el usuario pidió ver ("Ver CLUES en esta zona")
  useEffect(() => { lyr.current.puntos?.setRows(puntosZona); }, [L, puntosZona]);

  // Reencuadre al cambiar el filtro geográfico (entidades / municipios)
  const geoPrevio = useRef(geoKey);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || geoPrevio.current === geoKey) return;
    geoPrevio.current = geoKey;
    if (!map.getSize().x) pendiente.current = () => reencuadrar();
    reencuadrar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, geoKey, filtrados]);
  function reencuadrar() {
    const map = mapRef.current;
    if (!map || !map.getSize().x) return;
    if (!geoKey) { map.setView([23.6, -102.5], 5, { animate: true }); return; }
    let s = 90, w = 180, nN = -90, e = -180, k = 0;
    for (const u of filtrados) {
      if (u.LATITUD == null) continue;
      k++;
      if (u.LATITUD < s) s = u.LATITUD; if (u.LATITUD > nN) nN = u.LATITUD;
      if (u.LONGITUD < w) w = u.LONGITUD; if (u.LONGITUD > e) e = u.LONGITUD;
    }
    if (!k) return;
    if (k === 1) map.setView([s, w], 15, { animate: true });
    else map.fitBounds([[s, w], [nN, e]], { padding: [30, 30], maxZoom: 15, animate: true });
  }

  // Ubicación del usuario, línea y pin dorado de la más cercana
  useEffect(() => {
    const { extra, iconNearest } = lyr.current;
    if (!extra) return;
    extra.clearLayers();
    lyr.current.nearestMarker = null;
    if (!userPos) return;
    if (userPos.prec && userPos.prec > 30) L.circle([userPos.lat, userPos.lng], { radius: userPos.prec, color: "#0284c7", weight: 1, opacity: 0.5, fillColor: "#0284c7", fillOpacity: 0.07, interactive: false }).addTo(extra);
    L.circleMarker([userPos.lat, userPos.lng], { radius: 16, weight: 0, fillColor: "#0284c7", fillOpacity: 0.18, interactive: false }).addTo(extra);
    L.circleMarker([userPos.lat, userPos.lng], { radius: 7, color: "#fff", weight: 3, fillColor: "#0284c7", fillOpacity: 1, interactive: false }).addTo(extra);
    if (nearest) {
      L.polyline([[userPos.lat, userPos.lng], [nearest.u.LATITUD, nearest.u.LONGITUD]], { color: C.dorado, weight: 3, dashArray: "8 8", interactive: false }).addTo(extra);
      lyr.current.nearestMarker = L.marker([nearest.u.LATITUD, nearest.u.LONGITUD], { icon: iconNearest, zIndexOffset: 1000 })
        .bindPopup(popupHtml(nearest.u, nearest.km, true), popupOpts())
        .addTo(extra);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, userPos, nearest?.u.CLUES]);

  // Enfoque en una unidad (más cercana o clic en la lista)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    if (!map.getSize().x) { pendiente.current = () => setFocusInterno({ ...focus, n: Date.now() }); return; }
    aplicarFoco(focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  const [focusInterno, setFocusInterno] = useState(null);
  useEffect(() => { if (focusInterno) aplicarFoco(focusInterno); }, [focusInterno]); // eslint-disable-line
  function aplicarFoco(focus) {
    const map = mapRef.current;
    const destino = L.latLng(focus.u.LATITUD, focus.u.LONGITUD);
    const abrir = () => {
      if (focus.popup === false) return;
      if (focus.nearest && lyr.current.nearestMarker) lyr.current.nearestMarker.openPopup();
      else L.popup(popupOpts()).setLatLng([focus.u.LATITUD, focus.u.LONGITUD]).setContent(popupHtml(focus.u, live.current.distancias.get(focus.u.CLUES))).openOn(map);
    };
    // tu ubicación + las unidades más cercanas, todas a la vista; o solo la unidad
    const b = focus.bounds && L.latLngBounds(focus.bounds);
    const z = b ? Math.min(16, map.getBoundsZoom(b, false, L.point(120, 60 + Math.min(170, map.getSize().y * 0.3)))) : focus.zoom;
    if (map.getZoom() !== z || map.getCenter().distanceTo(b ? b.getCenter() : destino) > 2) {
      map.once("moveend", abrir); // antes de mover: un salto largo avisa «moveend» en el acto, sin animación
      if (b) map.fitBounds(b, { paddingTopLeft: [60, 60], paddingBottomRight: [60, Math.min(170, map.getSize().y * 0.3)], maxZoom: 16, animate: true }); // abajo va la tarjeta
      else map.setView(destino, z, { animate: true });
    } else {
      live.current.onVista?.(map.getBounds()); // sin movimiento no hay "moveend": avisar la vista igual
      abrir();
    }
  }

  // Al ampliar, reducir o cambiar de pestaña, Leaflet debe recalcular el tamaño y ejecutar lo pendiente
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !visible) return;
    const t = setTimeout(() => {
      const antes = map.getSize(); // tamaño previo: 0×0 si el mapa se creó con la pestaña oculta
      map.invalidateSize({ pan: false });
      const p = pendiente.current;
      pendiente.current = null;
      if (p) p();
      else if (!antes.x || !antes.y) map.fitBounds([[14.5, -118.4], [32.7, -86.7]], { animate: false }); // primer encuadre real: todo México
      else live.current.onVista?.(map.getBounds());
    }, 60);
    return () => clearTimeout(t);
  }, [ampliado, visible]);

  // Cursor de selección
  useEffect(() => { if (mapRef.current) mapRef.current.getContainer().style.cursor = pickMode ? "crosshair" : ""; }, [pickMode]);

  return <div ref={elRef} role="region" aria-label="Mapa de establecimientos de salud. Usa las flechas para moverte y + o − para acercar; los mismos datos están en la pestaña Lista." className="h-full w-full" style={{ background: "#cddfe8" }} />;
}
