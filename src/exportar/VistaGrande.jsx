/* Vista previa a pantalla completa: muestra la lámina tal como se descarga y permite acercarla y recorrerla
   (pellizco, rueda, doble toque, arrastre o teclado) antes de exportar. No cambia el encuadre del mapa. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ImageDown, Loader2, Minus, Plus, X } from "lucide-react";
import { componer } from "./componer";

const MAX = 8, MAX_PX = 16e6; // zoom máximo sobre «ver completa» y tope de memoria del lienzo (celulares)

export function VistaGrande({ formato, escala, g, opc, prep, fuentesV, estado, onDescargar, onClose }) {
  const caja = useRef(null), lienzo = useRef(null), cerrar = useRef(null);
  const [listo, setListo] = useState(false);
  const [zoom, setZoom] = useState(1);
  const t = useRef({ x: 0, y: 0, z: 1 }); // desplazamiento en px y zoom; 1 = lámina completa
  const dedos = useRef(new Map());
  const toque = useRef({ t: 0, x: 0, y: 0, movio: false });

  // tamaño de la lámina completa dentro del recuadro
  const base = () => { const r = caja.current.getBoundingClientRect(), e = Math.min((r.width - 24) / formato.w, (r.height - 24) / formato.h); return { W: r.width, H: r.height, w: formato.w * e, h: formato.h * e }; };
  const poner = (n) => {
    const b = base(), z = Math.min(MAX, Math.max(1, n.z)), w = b.w * z, h = b.h * z;
    // centrada si cabe; si no, la orilla de la lámina no se separa de la del recuadro
    const eje = (v, lado, caben) => (lado + 24 <= caben ? (caben - lado) / 2 : Math.min(12, Math.max(caben - lado - 12, v)));
    t.current = { z, x: eje(n.x, w, b.W), y: eje(n.y, h, b.H) };
    // de las copias reducidas, la menor que aún llena la pantalla (una reducción grande de golpe rompe el texto)
    const cs = [...lienzo.current.children], px = w * (window.devicePixelRatio || 1);
    const ver = cs.reduce((m, c, i) => (i && c.width >= px ? i : m), 0);
    cs.forEach((c, i) => { c.style.visibility = i === ver ? "visible" : "hidden"; });
    Object.assign(lienzo.current.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${t.current.x}px,${t.current.y}px)` });
    setZoom(z);
  };
  const acercar = (f, px, py) => {
    const r = caja.current.getBoundingClientRect(), { x, y, z } = t.current, z2 = Math.min(MAX, Math.max(1, z * f)), k = z2 / z;
    const cx = px == null ? r.width / 2 : px - r.left, cy = py == null ? r.height / 2 : py - r.top;
    poner({ z: z2, x: cx - (cx - x) * k, y: cy - (cy - y) * k });
  };
  const mover = (dx, dy) => poner({ ...t.current, x: t.current.x + dx, y: t.current.y + dy });
  const acciones = useRef(null);
  acciones.current = { acercar, mover, poner, onClose };

  // la lámina se compone una sola vez, a la resolución de descarga
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const [cv, ...menores] = lienzo.current.children, e = Math.min(escala, Math.sqrt(MAX_PX / (formato.w * formato.h)));
      cv.width = Math.round(formato.w * e); cv.height = Math.round(formato.h * e);
      const ctx = cv.getContext("2d");
      ctx.scale(cv.width / formato.w, cv.height / formato.h);
      componer(ctx, formato.w, formato.h, g, opc, prep);
      menores.reduce((antes, c) => {
        c.width = Math.round(antes.width / 2); c.height = Math.round(antes.height / 2);
        const x = c.getContext("2d");
        x.imageSmoothingQuality = "high";
        x.drawImage(antes, 0, 0, c.width, c.height);
        return c;
      }, cv);
      acciones.current.poner(t.current);
      setListo(true);
    });
    return () => cancelAnimationFrame(id);
  }, [formato, escala, g, opc, prep, fuentesV]);
  useLayoutEffect(() => {
    poner({ x: 0, y: 0, z: 1 });
    const ro = new ResizeObserver(() => acciones.current.poner(t.current));
    ro.observe(caja.current);
    return () => ro.disconnect();
  }, [formato]); // eslint-disable-line react-hooks/exhaustive-deps

  // teclado, rueda y botón «atrás» del celular (cierra la vista en vez de salir del tablero)
  useEffect(() => {
    const previo = document.activeElement, el = caja.current, flujo = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    cerrar.current?.focus({ preventScroll: true });
    let atras = false;
    window.history.pushState({ vistaGrande: true }, "");
    const alVolver = () => { atras = true; acciones.current.onClose(); };
    const tecla = (e) => {
      const a = acciones.current;
      const f = { Escape: () => a.onClose(), "+": () => a.acercar(1.4), "=": () => a.acercar(1.4), "-": () => a.acercar(1 / 1.4), 0: () => a.poner({ x: 0, y: 0, z: 1 }), ArrowLeft: () => a.mover(80, 0), ArrowRight: () => a.mover(-80, 0), ArrowUp: () => a.mover(0, 80), ArrowDown: () => a.mover(0, -80) }[e.key];
      if (f && !e.ctrlKey && !e.metaKey) { e.preventDefault(); f(); return; }
      if (e.key !== "Tab") return;
      const b = [...el.closest("[role=dialog]").querySelectorAll("button:not(:disabled)")], i = b.indexOf(document.activeElement);
      e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length]?.focus();
    };
    const rueda = (e) => { e.preventDefault(); acciones.current.acercar(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), e.clientX, e.clientY); };
    window.addEventListener("popstate", alVolver); window.addEventListener("keydown", tecla);
    el.addEventListener("wheel", rueda, { passive: false });
    return () => {
      window.removeEventListener("popstate", alVolver); window.removeEventListener("keydown", tecla); el.removeEventListener("wheel", rueda);
      document.documentElement.style.overflow = flujo;
      if (!atras) window.history.back();
      previo?.focus?.({ preventScroll: true });
    };
  }, []);

  const abajo = (e) => {
    caja.current.setPointerCapture(e.pointerId);
    dedos.current.set(e.pointerId, [e.clientX, e.clientY]);
    toque.current.movio = dedos.current.size > 1;
  };
  const mueve = (e) => {
    const d = dedos.current, antes = d.get(e.pointerId);
    if (!antes) return;
    const otro = [...d].find(([id]) => id !== e.pointerId)?.[1], ahora = [e.clientX, e.clientY];
    if (Math.hypot(ahora[0] - antes[0], ahora[1] - antes[1]) > 3) toque.current.movio = true;
    if (otro) { // dos dedos: el punto medio manda el desplazamiento y su distancia el zoom
      const m0 = [(antes[0] + otro[0]) / 2, (antes[1] + otro[1]) / 2], m1 = [(ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2];
      const k = Math.hypot(ahora[0] - otro[0], ahora[1] - otro[1]) / Math.max(1, Math.hypot(antes[0] - otro[0], antes[1] - otro[1]));
      acercar(k, m0[0], m0[1]);
      mover(m1[0] - m0[0], m1[1] - m0[1]);
    } else mover(ahora[0] - antes[0], ahora[1] - antes[1]);
    d.set(e.pointerId, ahora);
  };
  const arriba = (e) => {
    dedos.current.delete(e.pointerId);
    const q = toque.current;
    if (q.movio || e.type === "pointercancel") return;
    if (e.timeStamp - q.t < 320 && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 30) { // doble toque: acerca ahí, o vuelve a la lámina completa
      if (t.current.z > 1.05) poner({ x: 0, y: 0, z: 1 }); else acercar(3, e.clientX, e.clientY);
      q.t = 0;
    } else Object.assign(q, { t: e.timeStamp, x: e.clientX, y: e.clientY });
  };

  const btn = "grid h-10 w-10 place-items-center text-white hover:bg-white/10 disabled:text-white/35";
  return (
    <div role="dialog" aria-modal="true" aria-label="Vista previa en grande" className="clues-oscuro fixed inset-0 z-[3000] flex flex-col bg-[#241a1e] text-white">
      <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
        <p className="min-w-0 flex-1 text-sm font-semibold leading-tight">Así se descarga <span className="hidden font-normal text-white/75 sm:inline">({formato.nombre})</span>
          <span className="hidden text-xs font-normal text-white/75 [@media(pointer:coarse)]:block">Pellizca o toca dos veces para acercar</span>
        </p>
        <button ref={cerrar} type="button" onClick={onClose} className="flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold hover:bg-white/10"><X style={{ width: 17, height: 17 }} /> Cerrar</button>
      </div>
      <div ref={caja} onPointerDown={abajo} onPointerMove={mueve} onPointerUp={arriba} onPointerCancel={arriba} className="relative min-h-0 flex-1 overflow-hidden" style={{ touchAction: "none", cursor: zoom > 1 ? "grab" : "zoom-in" }}>
        <div ref={lienzo} role="img" aria-label={opc.titulo} className="absolute left-0 top-0 bg-white" style={{ transformOrigin: "0 0" }}>
          {[1, 2, 4, 8].map((n) => <canvas key={n} className="absolute inset-0 h-full w-full max-w-none" />)}
        </div>
        {!listo && <p className="absolute inset-0 grid place-items-center text-sm"><span className="flex items-center gap-2 text-neutral-700"><Loader2 className="animate-spin" style={{ width: 16, height: 16 }} /> Preparando…</span></p>}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 10px)" }}>
        <div className="flex items-center rounded-lg border border-white/25">
          <button type="button" aria-label="Alejar" disabled={zoom <= 1} onClick={() => acercar(1 / 1.5)} className={btn}><Minus style={{ width: 17, height: 17 }} /></button>
          <button type="button" title="Ver la lámina completa" aria-label={`Zoom ${Math.round(zoom * 100)} %. Ver la lámina completa`} onClick={() => poner({ x: 0, y: 0, z: 1 })} className="h-10 w-16 border-x border-white/25 text-[13px] font-semibold tabular-nums hover:bg-white/10">{Math.round(zoom * 100)} %</button>
          <button type="button" aria-label="Acercar" disabled={zoom >= MAX} onClick={() => acercar(1.5)} className={btn}><Plus style={{ width: 17, height: 17 }} /></button>
        </div>
        <button type="button" onClick={onDescargar} className="flex h-10 min-w-0 items-center gap-1.5 rounded-lg bg-dorado px-3.5 text-sm font-bold leading-tight text-tinta hover:brightness-105"><ImageDown className="shrink-0" style={{ width: 16, height: 16 }} /> {estado || "Descargar PNG"}</button>
        <span role="status" className="sr-only">{estado}</span>
      </div>
    </div>
  );
}
