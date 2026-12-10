/* Mapa base INEGI: Marco Geoestadístico Integrado 2025 dibujado en canvas.
   z ≥ 8  localidades amanzanadas (polígonos) y nombres de localidades
   z ≥ 9  carreteras, caminos y agua de las entidades visibles (datos por entidad)
   z ≥ 11 vialidades principales; z ≥ 13 todas las calles; z ≥ 14 manzanas
   El grosor de cada vialidad depende de su tipo (autopista → andador).
   Se usa cuando se elige «INEGI (Marco Geoestadístico)» o cuando no cargan las teselas externas. */
import { marcoEntidad, marcoLocalidades } from "../datos";

const PADM = 0.15;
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

export function crearCapaMarco(L, entidadesVisibles) {
  return L.Layer.extend({
    initialize() { this._loc = null; this._ent = new Map(); this._pidiendo = new Set(); },
    getAttribution() { return "Mapa base: INEGI, Marco Geoestadístico 2025"; },
    onAdd(map) {
      this._map = map;
      if (!map.getPane("marco")) { map.createPane("marco").style.zIndex = 360; map.getPane("marco").style.pointerEvents = "none"; }
      const c = (this._canvas = L.DomUtil.create("canvas", "leaflet-zoom-animated"));
      c.style.pointerEvents = "none";
      map.getPane("marco").appendChild(c);
      map.on("moveend zoomend resize viewreset", this._reset, this);
      map.on("zoomanim", this._animar, this);
      this._reset();
    },
    onRemove(map) {
      L.DomUtil.remove(this._canvas);
      map.off("moveend zoomend resize viewreset", this._reset, this);
      map.off("zoomanim", this._animar, this);
    },
    _animar(e) {
      const map = this._map;
      const scale = map.getZoomScale(e.zoom, this._zoom);
      const half = map.getSize().multiplyBy(0.5 + PADM);
      const tl = half.multiplyBy(-scale).add(map.project(this._center, e.zoom)).subtract(map._getNewPixelOrigin(e.center, e.zoom));
      L.DomUtil.setTransform(this._canvas, tl, scale);
    },
    _cargar() {
      const z = this._map.getZoom();
      if (z >= 8 && !this._loc && !this._pidiendo.has("loc")) {
        this._pidiendo.add("loc");
        marcoLocalidades().then((l) => { this._loc = indexar(l, "anillos"); this._redraw(); }).catch(() => this._pidiendo.delete("loc"));
      }
      if (z >= 9)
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
      const c = this._canvas;
      L.DomUtil.setPosition(c, map.containerPointToLayerPoint([-pad.x, -pad.y]));
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + "px"; c.style.height = H + "px"; }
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
      const z = map.getZoom(), k = Math.pow(2, z);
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
          if (cerrar) ctx.closePath();
        }
      };
      const capa = (lista, filtro, cerrar) => { ctx.beginPath(); for (const f of lista) if (ve(f.bb) && (!filtro || filtro(f))) trazar(f.partes, cerrar); };
      const det = (nombre) => [...this._ent.entries()].filter(([kk]) => kk.endsWith(`|${nombre}`)).map(([, v]) => v);

      // 1) Localidades amanzanadas
      if (this._loc && z >= 8) {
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
      // 4) Caminos y vías férreas (z ≥ 11), carreteras del Marco (z ≥ 9)
      const ev = escalaVia(z);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const sv of det("servicios")) {
        if (z >= 11) {
          capa(sv.lineas, (l) => l.clase === "Camino", false);
          ctx.setLineDash([4, 3]); ctx.strokeStyle = "#a08466"; ctx.lineWidth = Math.max(1, 1.6 * ev); ctx.stroke(); ctx.setLineDash([]);
          capa(sv.lineas, (l) => l.clase === "Vía Férrea", false);
          ctx.setLineDash([6, 4]); ctx.strokeStyle = "#57534e"; ctx.lineWidth = Math.max(1, 1.4 * ev); ctx.stroke(); ctx.setLineDash([]);
        }
        if (z < 12) continue; // a escala regional son tramos sueltos (el Marco solo trae los cercanos a localidades)
        capa(sv.lineas, (l) => l.clase === "Carretera", false);
        ctx.strokeStyle = "#c4833c"; ctx.lineWidth = Math.max(1.6, 7 * ev) + 1.5; ctx.stroke();
        ctx.strokeStyle = "#f4b66a"; ctx.lineWidth = Math.max(1.2, 7 * ev); ctx.stroke();
      }
      // 5) Vialidades por jerarquía: primero bordes, luego rellenos; de menor a mayor
      const calles = det("calles");
      if (calles.length) {
        const niveles = JERARQUIA.map((j, n) => n).filter((n) => z >= JERARQUIA[n][4]).reverse();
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
      // 6) Nombres (sin encimarse): vialidades principales a z ≥ 15, localidades a z 8–14
      const puestos = [];
      const libre = (r) => !puestos.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
      const rotulo = (txt, x, y, px, peso, color) => {
        ctx.font = `${peso} ${px}px Montserrat, system-ui, sans-serif`;
        const w = ctx.measureText(txt).width;
        const r = [x - w / 2 - 3, y - px, x + w / 2 + 3, y + px];
        if (r[2] < 0 || r[0] > this._W || r[3] < 0 || r[1] > this._H || !libre(r)) return;
        puestos.push(r);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineJoin = "round"; ctx.strokeText(txt, x, y);
        ctx.fillStyle = color; ctx.fillText(txt, x, y);
      };
      if (z >= 15) {
        const vistos = new Set();
        for (const c of det("calles"))
          for (const f of c) {
            if (!f.nombre || !ve(f.bb) || vistos.has(f.nombre)) continue;
            const p = f.partes[0], m = Math.floor(p.length / 4) * 2;
            rotulo(f.nombre, p[m] * k - ox, p[m + 1] * k - oy, 11, 600, "#6b5b45");
            vistos.add(f.nombre);
          }
      }
      if (this._loc && z >= 8 && z < 15) {
        const minArea = z < 9 ? 20 : z < 10 ? 5 : z < 11 ? 1 : z < 12 ? 0.3 : 0;
        const cand = this._loc.filter((l) => l.area >= minArea && ve(l.bb)).sort((a, b) => b.area - a.area).slice(0, 250);
        for (const l of cand) {
          const [x, y] = merc(l.lng, l.lat);
          const grande = l.area >= 20;
          rotulo(l.nombre, x * k - ox, y * k - oy, grande ? 13 : 11, grande ? 700 : 600, grande ? "#3f3530" : "#5d5048");
        }
      }
    },
  });
}
