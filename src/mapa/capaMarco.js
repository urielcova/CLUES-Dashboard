/* Mapa base INEGI: Marco Geoestadístico Integrado 2025 dibujado en canvas.
   z ≥ 8  localidades amanzanadas (polígonos) y nombres de localidades
   z ≥ 9  agua de las entidades visibles (datos por entidad)
   Carreteras: Red Nacional de Caminos 2026 (INEGI, SICT, IMT). Todo el país desde z 5; con detalle, enlaces y
   caminos por entidad desde z 10; número de carretera desde z 8.
   z ≥ 11 vialidades principales; z ≥ 13 todas las calles; z ≥ 14 manzanas
   El grosor de cada vialidad depende de su tipo (autopista → andador).
   Se usa cuando se elige «INEGI (Marco Geoestadístico)» o cuando no cargan las teselas externas.
   Modos (fijarModo): base = lo anterior sin carreteras; vias = Red Nacional de Caminos; casetas = casetas de cobro.
   «vias» y «casetas» son capas que también se pueden poner sobre OpenStreetMap, satélite o Google. */
import { marcoEntidad, marcoLocalidades, rncCasetas, rncEntidad, rncNacional } from "../datos";
import { colocador } from "./rotulos";

const PADM = 0.15;
const ZOOM_CASETAS = 7;
const merc = (lng, lat) => [((lng + 180) / 360) * 256, (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * 256];
// Convierte anillos/líneas [[lng,lat],...] a Float32Array intercalado en Mercator zoom 0, con su caja
function indexar(lista, campo) {
  return lista.map((f) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    const partes = f[campo].map((r) => {
      const out = new Float32Array(r.length * 2);
      r.forEach(([lng, lat], i) => { const [x, y] = merc(lng, lat); out[i * 2] = x; out[i * 2 + 1] = y; if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; });
      return out;
    });
    return { ...f, partes, bb: [a, b, c, d] };
  });
}
/* Red Nacional de Caminos, por clase: [ancho base px, relleno, borde, zoom mínimo] */
export const VIAS_RNC = [
  [8, "#e8833a", "#a9541a", 5], // cuota
  [6.6, "#f4b66a", "#c4833c", 5], // federal libre
  [4.2, "#f3cf88", "#c9a95c", 7], // estatal, municipal u otra
  [4, "#fdeebf", "#cdb98a", 10], // vialidad urbana principal
  [3.4, "#f4c98f", "#c4833c", 12], // enlace
  [1.6, "#a08466", null, 11], // camino (punteado)
];
const escalaRnc = (z) => (z <= 5 ? 0.18 : z === 6 ? 0.22 : z === 7 ? 0.27 : z === 8 ? 0.32 : z === 9 ? 0.37 : z === 10 ? 0.42 : z === 11 ? 0.48 : z === 12 ? 0.58 : escalaVia(z));
/* Jerarquía de vialidades (TIPOVIAL del Marco Geoestadístico): [ancho base px, relleno, borde, zoom mínimo, punteada] */
const JERARQUIA = [
  [/^(Autopista|Carretera)$/, 7, "#f4b66a", "#c4833c", 11],
  [/^(Periférico|Viaducto|Eje Vial|Libramiento|Circunvalación)$/, 6, "#fbe08f", "#c9a95c", 11],
  [/^(Boulevard|Calzada|Avenida)$/, 5, "#fdeebf", "#cdb98a", 11],
  [/^(Calle|Prolongación|Ampliación|Circuito|Continuación|Diagonal|Cerrada|Privada|Retorno|Callejón|Pasaje)$/, 3, "#ffffff", "#d3c9bb", 13],
  [/^(Andador|Peatonal)$/, 1.4, "#ffffff", null, 15, true],
];
const nivelVia = (t) => { for (let i = 0; i < JERARQUIA.length; i++) if (JERARQUIA[i][0].test(t)) return i; return 3; };
const escalaVia = (z) => (z >= 18 ? 2.6 : z >= 17 ? 2 : z >= 16 ? 1.5 : z >= 15 ? 1.15 : z >= 14 ? 0.85 : z >= 13 ? 0.65 : z >= 12 ? 0.5 : 0.4);
const PRINC = /^(Avenida|Boulevard|Calzada|Carretera|Periférico|Viaducto|Eje Vial|Circunvalación|Libramiento|Autopista)$/;

export function crearCapaMarco(L, entidadesVisibles, capaPuntos) {
  return L.Layer.extend({
    initialize() { this._modo = { base: false, vias: false, casetas: false }; this._loc = null; this._rnc = null; this._cas = null; this._rncEnt = new Map(); this._ent = new Map(); this._pidiendo = new Set(); },
    // cambiar solo mientras la capa no está en el mapa (la atribución depende del modo)
    fijarModo(m) { this._modo = m; },
    getAttribution() {
      const { base, vias, casetas } = this._modo;
      return [base && "Mapa base: INEGI, Marco Geoestadístico 2025; países &copy; OpenStreetMap", (vias || casetas) && "Red Nacional de Caminos 2026 (INEGI, SICT, IMT)"].filter(Boolean).join(" | ");
    },
    /* Caseta bajo el cursor (punto del contenedor), o null */
    caseta(pt, tol) {
      if (!this._map || !this._modo.casetas || !this._cas || this._map.getZoom() < ZOOM_CASETAS) return null;
      let mejor = null, d = tol + 7;
      for (const k of this._cas) { const p = this._map.latLngToContainerPoint([k.lat, k.lng]), h = Math.hypot(p.x - pt.x, p.y - pt.y); if (h < d) { d = h; mejor = k; } }
      return mejor;
    },
    onAdd(map) {
      this._map = map;
      if (!map.getPane("marco")) { map.createPane("marco").style.zIndex = 360; map.getPane("marco").style.pointerEvents = "none"; }
      map.getPane("marco").style.zIndex = this._modo.base ? 360 : 385; // como capa extra va sobre los límites municipales, que tacharían los números
      const c = (this._canvas = L.DomUtil.create("canvas", "leaflet-zoom-animated"));
      c.style.pointerEvents = "none";
      map.getPane("marco").appendChild(c);
      // los nombres van en su propio lienzo: se reacomodan cuando cambian los puntos, sin volver a dibujar calles
      this._rot = L.DomUtil.create("canvas", "leaflet-zoom-animated", map.getPane("marco"));
      this._rot.style.pointerEvents = "none";
      map.on("clues:puntos", this._rotular, this);
      map.on("moveend zoomend resize viewreset", this._reset, this);
      map.on("zoomanim", this._animar, this);
      this._reset();
    },
    onRemove(map) {
      L.DomUtil.remove(this._canvas); L.DomUtil.remove(this._rot);
      map.off("clues:puntos", this._rotular, this);
      map.off("moveend zoomend resize viewreset", this._reset, this);
      map.off("zoomanim", this._animar, this);
    },
    _animar(e) {
      const map = this._map;
      const scale = map.getZoomScale(e.zoom, this._zoom);
      const half = map.getSize().multiplyBy(0.5 + PADM);
      const tl = half.multiplyBy(-scale).add(map.project(this._center, e.zoom)).subtract(map._getNewPixelOrigin(e.center, e.zoom));
      L.DomUtil.setTransform(this._canvas, tl, scale); L.DomUtil.setTransform(this._rot, tl, scale);
    },
    _cargar() {
      const z = this._map.getZoom(), { base, vias, casetas } = this._modo;
      if (base && z >= 8 && !this._loc && !this._pidiendo.has("loc")) {
        this._pidiendo.add("loc");
        marcoLocalidades().then((l) => { this._loc = indexar(l, "anillos"); this._redraw(); }).catch(() => this._pidiendo.delete("loc"));
      }
      if (casetas && !this._cas && !this._pidiendo.has("cas")) {
        this._pidiendo.add("cas");
        rncCasetas().then((k) => { this._cas = k; this._redraw(); }).catch(() => this._pidiendo.delete("cas"));
      }
      if (vias && !this._rnc && !this._pidiendo.has("rnc")) {
        this._pidiendo.add("rnc");
        rncNacional().then((r) => { this._rnc = indexar(r, "lineas"); this._redraw(); }).catch(() => this._pidiendo.delete("rnc"));
      }
      if (vias && z >= 10)
        for (const e of entidadesVisibles(this._map.getBounds()).slice(0, 4)) {
          const k = `rnc${e}`;
          if (this._pidiendo.has(k)) continue;
          this._pidiendo.add(k);
          rncEntidad(e).then((r) => { this._rncEnt.set(e, indexar(r, "lineas")); this._redraw(); }).catch(() => this._pidiendo.delete(k));
        }
      if (base && z >= 9)
        for (const e of entidadesVisibles(this._map.getBounds()).slice(0, z >= 12 ? 3 : 4))
          for (const capa of ["servicios", ...(z >= 11 ? ["calles"] : []), ...(z >= 14 ? ["manzanas"] : [])]) {
            const k = `${e}|${capa}`;
            if (this._ent.has(k) || this._pidiendo.has(k)) continue;
            this._pidiendo.add(k);
            marcoEntidad(e, capa).then((d) => {
              const v = capa === "servicios"
                ? { lineas: indexar(d.lineas, "lineas"), agua: indexar(d.agua, "anillos") }
                : capa === "calles" ? indexar(d, "lineas").map((c) => ({ ...c, nivel: nivelVia(c.tipo) }))
                : indexar(d, "anillos");
              this._ent.set(k, v);
              this._redraw();
            }).catch(() => this._pidiendo.delete(k));
          }
    },
    _reset() {
      const map = this._map;
      if (!map) return;
      const size = map.getSize();
      const pad = (this._pad = size.multiplyBy(PADM).round());
      const W = size.x + pad.x * 2, H = size.y + pad.y * 2, dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [this._canvas, this._rot]) {
        L.DomUtil.setPosition(c, map.containerPointToLayerPoint([-pad.x, -pad.y]));
        if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + "px"; c.style.height = H + "px"; }
      }
      this._dpr = dpr; this._W = W; this._H = H; this._center = map.getCenter(); this._zoom = map.getZoom();
      this._cargar();
      this._redraw();
    },
    _redraw() {
      const map = this._map;
      if (!map || !this._pad) return;
      const ctx = this._canvas.getContext("2d");
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.clearRect(0, 0, this._W, this._H);
      const z = map.getZoom(), k = Math.pow(2, z), modo = this._modo;
      const o = map.getPixelBounds().min;
      const ox = o.x - this._pad.x, oy = o.y - this._pad.y;
      // caja visible en Mercator zoom 0
      const vb = [ox / k, oy / k, (ox + this._W) / k, (oy + this._H) / k];
      const ve = (bb) => bb[2] >= vb[0] && bb[0] <= vb[2] && bb[3] >= vb[1] && bb[1] <= vb[3];
      const tol = 0.5 / k; // medio píxel
      const trazar = (partes, cerrar) => {
        for (const p of partes) {
          let lx = p[0], ly = p[1];
          ctx.moveTo(lx * k - ox, ly * k - oy);
          for (let i = 2; i < p.length; i += 2) {
            const x = p[i], y = p[i + 1];
            if (Math.abs(x - lx) < tol && Math.abs(y - ly) < tol) continue;
            ctx.lineTo(x * k - ox, y * k - oy); lx = x; ly = y;
          }
          const u = p.length - 2;
          if (!cerrar && (p[u] !== lx || p[u + 1] !== ly)) ctx.lineTo(p[u] * k - ox, p[u + 1] * k - oy); // el extremo siempre: si no, los tramos cortos dejan huecos
          if (cerrar) ctx.lineTo(p[0] * k - ox, p[1] * k - oy); // closePath() es muy lento en trazos con miles de anillos
        }
      };
      const capa = (lista, filtro, cerrar) => { ctx.beginPath(); for (const f of lista) if (ve(f.bb) && (!filtro || filtro(f))) trazar(f.partes, cerrar); };
      const det = (nombre) => this._detalle(nombre);

      // 1) Localidades amanzanadas
      if (modo.base && this._loc && z >= 8) {
        capa(this._loc, (l) => !l.urbana, true); ctx.fillStyle = "#ece4d6"; ctx.fill();
        capa(this._loc, (l) => l.urbana, true); ctx.fillStyle = "#e3d8c7"; ctx.fill();
      }
      // 2) Agua (z ≥ 9: cuerpos y corrientes del Marco)
      if (z >= 9)
        for (const sv of det("servicios")) {
          capa(sv.agua, null, true); ctx.fillStyle = "#b9d7e6"; ctx.fill();
          if (z >= 11) {
            capa(sv.lineas, (l) => l.clase === "Corriente de Agua" || l.clase === "Canal", false);
            ctx.strokeStyle = "#8fbcd9"; ctx.lineWidth = z >= 15 ? 2 : 1.1; ctx.lineCap = "round"; ctx.stroke();
          }
        }
      // 3) Manzanas (z ≥ 14)
      if (z >= 14)
        for (const m of det("manzanas")) {
          capa(m, null, true); ctx.fillStyle = "#d9cfbf"; ctx.fill();
          if (z >= 16) { ctx.strokeStyle = "#cbbfad"; ctx.lineWidth = 0.6; ctx.stroke(); }
        }
      // 4) Vías férreas del Marco (z ≥ 11)
      const ev = escalaVia(z);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      if (z >= 11)
        for (const sv of det("servicios")) {
          capa(sv.lineas, (l) => l.clase === "Vía Férrea", false);
          ctx.setLineDash([6, 4]); ctx.strokeStyle = "#57534e"; ctx.lineWidth = Math.max(1, 1.4 * ev); ctx.stroke(); ctx.setLineDash([]);
        }
      // 5) Vialidades por jerarquía: primero bordes, luego rellenos; de menor a mayor
      const calles = det("calles");
      if (calles.length) {
        const niveles = JERARQUIA.map((j, n) => n).filter((n) => z >= JERARQUIA[n][4] && !(n === 0 && modo.vias && this._rnc)).reverse(); // las carreteras las dibuja la RNC
        for (const n of niveles) {
          const [, ancho, , borde] = JERARQUIA[n];
          if (!borde || z < 14) continue;
          ctx.beginPath();
          for (const c of calles) for (const f of c) if (f.nivel === n && ve(f.bb)) trazar(f.partes, false);
          ctx.strokeStyle = borde; ctx.lineWidth = ancho * ev + 1.6; ctx.stroke();
        }
        for (const n of niveles) {
          const [, ancho, relleno, , , punteada] = JERARQUIA[n];
          ctx.beginPath();
          for (const c of calles) for (const f of c) if (f.nivel === n && ve(f.bb)) trazar(f.partes, false);
          if (punteada) ctx.setLineDash([3, 3]);
          ctx.strokeStyle = z < 14 && relleno === "#ffffff" ? "#f8f4ee" : relleno;
          ctx.lineWidth = Math.max(z < 13 ? 1.2 : 0.8, ancho * ev); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      // 5b) Red Nacional de Caminos: el detalle de cada entidad cargada sustituye a la red nacional ligera
      const vias = [];
      if (modo.vias && this._rnc) for (const f of this._rnc) if (ve(f.bb) && !(z >= 10 && this._rncEnt.has(f.ent))) vias.push(f);
      if (modo.vias && z >= 10) for (const l of this._rncEnt.values()) for (const f of l) if (ve(f.bb)) vias.push(f);
      const conCalles = z >= 11 && calles.length > 0; // las vialidades urbanas ya vienen con las calles del Marco
      const er = escalaRnc(z);
      const orden = [5, 4, 3, 2, 1, 0].filter((c) => z >= VIAS_RNC[c][3] && !(c === 3 && conCalles));
      for (const pasada of ["borde", "relleno"])
        for (const c of orden) {
          const [ancho, relleno, borde] = VIAS_RNC[c];
          if (pasada === "borde" && (!borde || z < 10)) continue;
          ctx.beginPath();
          for (const f of vias) if (f.clase === c) trazar(f.partes, false);
          if (c === 5) ctx.setLineDash([4, 3]);
          ctx.strokeStyle = pasada === "borde" ? borde : relleno;
          ctx.lineWidth = pasada === "borde" ? ancho * er + 1.4 : Math.max(c === 5 ? 0.9 : 0.8, ancho * er);
          ctx.stroke(); ctx.setLineDash([]);
        }
      this._viasVis = vias;
      this._rotular();
    },
    _detalle(nombre) { return !this._modo.base ? [] : [...this._ent.entries()].filter(([kk]) => kk.endsWith(`|${nombre}`)).map(([, v]) => v); },
    /* Casetas, nombres y números de carretera, alrededor de los puntos y controles */
    _rotular() {
      const map = this._map;
      if (!map || !this._pad || map.getZoom() !== this._zoom) return;
      const ctx = this._rot.getContext("2d"), z = this._zoom, k = Math.pow(2, z), modo = this._modo, vias = this._viasVis || [];
      const { x: px, y: py } = this._pad, o = map.getPixelBounds().min, ox = o.x, oy = o.y, W = this._W - px, H = this._H - py;
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      ctx.clearRect(0, 0, this._W, this._H);
      ctx.translate(px, py); // desde aquí, coordenadas del contenedor
      const vb = [(ox - px) / k, (oy - py) / k, (ox + W) / k, (oy + H) / k];
      const ve = (bb) => bb[2] >= vb[0] && bb[0] <= vb[2] && bb[3] >= vb[1] && bb[1] <= vb[3];
      const fuera = (x, y) => x < -px || y < -py || x > W || y > H;
      const lugares = colocador(map, capaPuntos());
      // 5c) Casetas de cobro
      const cas = [];
      if (modo.casetas && this._cas && z >= ZOOM_CASETAS) {
        const r = z >= 11 ? 8 : z >= 9 ? 6 : 4;
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 ${Math.round(r * 1.5)}px Montserrat, system-ui, sans-serif`;
        for (const c of this._cas) {
          const [mx, my] = merc(c.lng, c.lat), x = mx * k - ox, y = my * k - oy;
          if (fuera(x, y)) continue;
          if (cas.some((q) => Math.abs(q[0] - x) < 1.7 * r && Math.abs(q[1] - y) < 1.7 * r)) continue; // mismo cruce
          ctx.fillStyle = "#ffffff"; ctx.fillRect(x - r, y - r, r * 2, r * 2);
          ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = 1.6; ctx.strokeRect(x - r, y - r, r * 2, r * 2);
          if (r > 4) { ctx.fillStyle = "#7c2d12"; ctx.fillText("$", x, y + 0.5); }
          cas.push([x, y]); lugares.ocupar([x - r - 1, y - r - 1, x + r + 1, y + r + 1]);
        }
      }
      // 6) Nombres (sin encimarse): vialidades principales a z ≥ 15, localidades a z 8–14
      const rotulo = (txt, sitios, px, peso, color, lejos) => {
        ctx.font = `${peso} ${px}px Montserrat, system-ui, sans-serif`;
        const w = ctx.measureText(txt).width + 6;
        let p = null;
        for (const [x, y] of sitios) if (!fuera(x, y) && (p = lugares.lugar(x, y, w, px * 1.6, lejos))) break;
        if (!p) return;
        const [x, y] = p;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineJoin = "round"; ctx.strokeText(txt, x, y);
        ctx.fillStyle = color; ctx.fillText(txt, x, y);
      };
      if (z >= 15) {
        const vistos = new Set();
        for (const c of this._detalle("calles"))
          for (const f of c) {
            if (!f.nombre || !ve(f.bb) || vistos.has(f.nombre)) continue;
            const p = f.partes[0], m = p.length / 2 - 1;
            rotulo(f.nombre, [0.5, 0.3, 0.7, 0.15, 0.85].map((t) => { const i = Math.round(m * t) * 2; return [p[i] * k - ox, p[i + 1] * k - oy]; }), 11, 600, "#6b5b45", 0);
            vistos.add(f.nombre);
          }
      }
      if (modo.base && this._loc && z >= 8 && z < 15) {
        const minArea = z < 9 ? 20 : z < 10 ? 5 : z < 11 ? 1 : z < 12 ? 0.3 : 0;
        const cand = this._loc.filter((l) => l.area >= minArea && ve(l.bb)).sort((a, b) => b.area - a.area).slice(0, 250);
        for (const l of cand) {
          const [x, y] = merc(l.lng, l.lat);
          const grande = l.area >= 20;
          rotulo(l.nombre, [[x * k - ox, y * k - oy]], grande ? 13 : 11, grande ? 700 : 600, grande ? "#3f3530" : "#5d5048", grande ? 40 : 16);
        }
      }
      // 7) Número de carretera (z ≥ 8; antes, los nombres de ciudades los dibuja otra capa), separados entre sí
      if (z >= 8) {
        const puestosNum = new Map();
        for (const cl of z >= 10 ? [0, 1, 2] : [0, 1])
          for (const f of vias) {
            if (f.clase !== cl || !f.num) continue;
            const p = f.partes[0], m = Math.floor(p.length / 4) * 2;
            const x = p[m] * k - ox, y = p[m + 1] * k - oy;
            if (fuera(x, y)) continue;
            const previos = puestosNum.get(f.num) || [];
            if (previos.some(([a, b]) => Math.hypot(a - x, b - y) < 260)) continue;
            ctx.font = "700 10px Montserrat, system-ui, sans-serif";
            const w = ctx.measureText(f.num).width / 2 + 4, r = [x - w - 2, y - 9, x + w + 2, y + 9];
            if (!lugares.libre(r)) continue;
            lugares.ocupar(r); puestosNum.set(f.num, [...previos, [x, y]]);
            ctx.fillStyle = "#ffffff"; ctx.fillRect(x - w, y - 7, w * 2, 14);
            ctx.strokeStyle = VIAS_RNC[cl][2]; ctx.lineWidth = 1.2; ctx.strokeRect(x - w, y - 7, w * 2, 14);
            ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#3f3530"; ctx.fillText(f.num, x, y + 0.5);
          }
      }
    },
  });
}
