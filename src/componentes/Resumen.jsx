import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Database, MapPinOff, Presentation, UploadCloud } from "lucide-react";
import { CALIDAD, cargarDetalles, municipiosGeo, poblacion } from "../datos";
import { C, NivelIcono } from "../instituciones";
import { NIVELES } from "../mapa/capaPuntos";
import { armarTasa, grupoDerecho, necesitaDetalles, pistaDerecho } from "../tasas";
import { fmtN, fold, nomEnt, titleCase } from "../util";

const fmt1 = (x) => { if (x > 0 && x < 0.1) return x.toLocaleString("es-MX", { maximumSignificantDigits: 2 }); const d = x < 1 ? 2 : x < 100 ? 1 : 0; return x.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d }); }; // tasas
const pct = (n, total) => (!total ? "0%" : n && n / total < 0.001 ? "<0.1%" : `${((n / total) * 100).toLocaleString("es-MX", { maximumFractionDigits: 1 })}%`);

const Panel = ({ titulo, ayuda, extra, children }) => (
  <section className="min-w-0 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div><h2 className="text-[15px] font-bold text-neutral-900">{titulo}</h2>{ayuda && <p className="mt-0.5 text-xs text-neutral-600">{ayuda}</p>}</div>
      {extra}
    </div>
    {children}
  </section>
);

/* Barra con nombre y valor a la vista; al tocarla se agrega o quita ese filtro */
function Fila({ nombre, valor, detalle, ancho, referencia, activa, atenuada, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-pressed={activa} className={`block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-neutral-100 ${activa ? "bg-guinda/[0.07]" : ""}`}>
        <span className="flex items-baseline gap-3 text-[13px] leading-snug">
          <span className={`min-w-0 flex-1 ${activa ? "font-bold text-guindaDark" : "font-medium text-neutral-800"}`}>{nombre}</span>
          <span className="shrink-0 font-bold tabular-nums text-neutral-900">{valor}</span>
          <span className="w-[5.6rem] shrink-0 text-right text-xs tabular-nums text-neutral-600">{detalle}</span>
        </span>
        <span className="relative mt-1 block h-2 rounded-sm bg-neutral-100" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${Math.max(ancho > 0 ? 0.6 : 0, ancho * 100)}%`, background: atenuada ? "#c9b3ba" : C.guinda }} />
          {referencia != null && <span className="absolute -inset-y-0.5 w-0.5 bg-neutral-800" style={{ left: `${Math.min(100, referencia * 100)}%` }} />}
        </span>
      </button>
    </li>
  );
}

export function Resumen({ filtrados, sinInst, sinLugar, cuenta, cuentaNivel, ambito, corte, corteLocal, selEnt, setSelEnt, selMun, setSelMun, selInst, setSelInst, selNiv, setSelNiv, onLimpiar, onRevisar, onMapear, onCatalogo, tarjetaUbicacion }) {
  const total = filtrados.length;
  const alternar = (set) => (v) => set((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]));
  const [pob, setPob] = useState(null);
  const [claveDe, setClaveDe] = useState(null); // "ENTIDAD||MUNICIPIO" sin acentos → [CVEGEO]
  useEffect(() => {
    let vivo = true;
    Promise.all([poblacion(), municipiosGeo()])
      .then(([p, m]) => { if (!vivo) return; setPob(p); 
        // nombre → claves: los municipios homónimos (Oaxaca) comparten fila, así que se suma su población
        const claves = new Map();
        for (const f of m.features) { const k = fold(`${f.properties.ent}||${f.properties.mun}`); claves.set(k, [...(claves.get(k) || []), f.properties.key]); }
        setClaveDe(claves); })
      .catch(() => {}); // sin población: se muestran solo los conteos
    return () => { vivo = false; };
  }, []);

  // ¿Quién las opera? (sin aplicar el propio filtro de institución, para poder comparar y sumar otras)
  const [todasInst, setTodasInst] = useState(false);
  const inst = useMemo(() => {
    const m = new Map();
    for (const u of sinInst) m.set(u["NOMBRE DE LA INSTITUCION"], (m.get(u["NOMBRE DE LA INSTITUCION"]) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [sinInst]);
  const instVis = todasInst ? inst : inst.filter(([n], i) => i < 7 || selInst.includes(n));

  // ¿Dónde están? Entidades; con entidades o municipios elegidos, sus municipios
  const porMun = selEnt.length > 0 || selMun.length > 0;
  const [orden, setOrden] = useState("unidades"); // unidades | hab | der | hosp-hab | hosp-der
  const grupo = useMemo(() => grupoDerecho(selInst), [selInst]);
  const porTasa = orden !== "unidades" && !!pob;
  const hospitales = orden.startsWith("hosp"), base = orden.endsWith("der") && grupo ? "derecho" : "habitantes";
  const ordenReal = !porTasa ? "unidades" : `${hospitales ? "hosp-" : ""}${base === "derecho" ? "der" : "hab"}`;
  const [det, setDet] = useState(null); // tipología, para separar el programa IMSS-Bienestar del IMSS
  const pideDet = necesitaDetalles(grupo, base);
  useEffect(() => {
    if (!pideDet) return;
    let vivo = true;
    cargarDetalles().then((d) => vivo && setDet(d)).catch(() => vivo && setOrden("unidades"));
    return () => { vivo = false; };
  }, [pideDet, corte]);
  const tasa = useMemo(() => armarTasa({ pob, grupo, base, hospitales, det }), [pob, grupo, base, hospitales, det]);
  const [todosLug, setTodosLug] = useState(false);
  useEffect(() => setTodosLug(false), [porMun]);
  const lugares = useMemo(() => {
    const m = new Map();
    for (const u of sinLugar) {
      const k = porMun ? `${u.ENTIDAD}||${u.MUNICIPIO}` : u.ENTIDAD;
      const x = m.get(k) || [0, 0]; // unidades del filtro, unidades que cuentan para la tasa
      x[0]++; if (tasa?.cuenta(u)) x[1]++;
      m.set(k, x);
    }
    return [...m].map(([k, [n, nt]]) => {
      const h = !tasa ? null : porMun ? (claveDe?.get(fold(k)) || []).reduce((s, c) => s + (tasa.mun.get(c) || 0), 0) : tasa.ent.get(fold(k));
      const aprox = porMun && !!tasa && (claveDe?.get(fold(k)) || []).some((c) => tasa.aprox.has(c));
      return { k, n, nt, aprox: aprox && nt > 0, tasa: !tasa ? null : !nt ? 0 : h ? (nt / h) * tasa.por : null };
    });
  }, [sinLugar, porMun, tasa, claveDe]);
  const listaLug = useMemo(() => [...lugares].sort((a, b) => (porTasa ? (b.tasa ?? -1) - (a.tasa ?? -1) : b.n - a.n) || a.k.localeCompare(b.k, "es")), [lugares, porTasa]);
  const maxLug = Math.max(1e-9, ...listaLug.map((x) => (porTasa ? x.tasa || 0 : x.n)));
  const selLug = porMun ? selMun : selEnt;
  const lugVis = todosLug ? listaLug : listaLug.filter((x, i) => i < 10 || selLug.includes(x.k));
  // Referencia: tasa de todas las entidades juntas, con los mismos filtros (solo al comparar entidades)
  const media = porTasa && !porMun && tasa ? (lugares.reduce((s, x) => s + x.nt, 0) / tasa.total) * tasa.por : null;
  const programa = porTasa && tasa?.der?.id === "imss" ? lugares.reduce((s, x) => s + x.n, 0) - sinLugar.filter((u) => !tasa.programa(u)).length : 0;

  const conf = cuenta.q[0] + cuenta.q[3], rev = cuenta.q[1] + cuenta.q[2] + cuenta.q[6], sin = cuenta.q[4] + cuenta.q[5];
  const btnVer = "-ml-2 mt-2 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-guinda hover:bg-guinda/5";

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-8">
          <div>
            <p className="text-[2.75rem] font-extrabold leading-none tracking-tight tabular-nums text-guindaDark" aria-live="polite">{fmtN(total)}</p>
            <h1 className="mt-1.5 text-[15px] font-medium text-neutral-700">{total === 1 ? "establecimiento" : "establecimientos"} {ambito}</h1>
            <button type="button" onClick={onCatalogo} className="mt-2 inline-flex items-center gap-1.5 rounded-lg py-1 text-[13px] font-semibold text-guinda hover:underline">
              <Database style={{ width: 14, height: 14 }} /> Corte {corte}{corteLocal ? ", cargado aquí" : ""}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Filtrar por nivel de atención">
            {NIVELES.map((n) => {
              const activo = selNiv.includes(n);
              return (
                <button key={n} type="button" onClick={() => alternar(setSelNiv)(n)} aria-pressed={activo}
                  className={`min-w-0 rounded-lg border px-1.5 py-2.5 text-left transition-colors min-[360px]:px-2.5 sm:px-3 ${activo ? "border-guinda bg-guinda/[0.07]" : "border-neutral-200 hover:border-neutral-400"}`}>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-neutral-700 min-[360px]:gap-1.5 min-[360px]:text-xs"><NivelIcono nivel={n} size={13} /> {titleCase(n)}</span>
                  <span className="mt-1 block text-base font-bold tabular-nums min-[360px]:text-xl leading-tight text-neutral-900">{fmtN(cuentaNivel[n])}</span>
                  <span className="block text-xs tabular-nums text-neutral-600">{pct(cuentaNivel[n], NIVELES.reduce((s, x) => s + cuentaNivel[x], 0))}</span>
                </button>
              );
            })}
          </div>
        </div>
        <details className="group mt-4 text-[13px]">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded font-semibold text-guinda hover:underline"><ChevronRight className="transition-transform group-open:rotate-90" style={{ width: 14, height: 14 }} /> Qué es una CLUES y qué significa cada nivel</summary>
          <div className="mt-2 max-w-[75ch] space-y-1.5 leading-relaxed text-neutral-700">
            <p>La CLUES es la clave única que la Secretaría de Salud asigna a cada establecimiento de salud del país, público o privado.</p>
            {[["PRIMER NIVEL", "consulta general, prevención y vacunación, como centros de salud, unidades de medicina familiar y consultorios."], ["SEGUNDO NIVEL", "hospitalización, urgencias, cirugía y especialidades básicas, como los hospitales generales."], ["TERCER NIVEL", "alta especialidad para padecimientos complejos, como los institutos nacionales."]].map(([n, t]) => (
              <p key={n} className="flex items-start gap-2"><span className="mt-1 shrink-0"><NivelIcono nivel={n} size={12} /></span><span><b className="text-neutral-900">{titleCase(n)}:</b> {t}</span></p>
            ))}
          </div>
        </details>
        {total === 0 && <p className="mt-4 rounded-lg bg-neutral-100 px-3 py-2.5 text-[13px] text-neutral-700">Ninguna unidad cumple todos los filtros a la vez. Quita alguno o <button type="button" onClick={onLimpiar} className="font-semibold text-guinda underline">empieza de nuevo</button>.</p>}
        {total > 0 && (
          <div className="mt-5 border-t border-neutral-200 pt-4">
            <p className="text-[13px] text-neutral-700"><b className="text-neutral-900">{pct(conf, total)}</b> tiene ubicación verificada en el mapa</p>
            <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
              {[[conf, "#0A8F84"], [rev, C.dorado], [sin, "#a3a3a3"]].map(([n, c]) => (n ? <span key={c} style={{ width: `${(n / total) * 100}%`, background: c }} /> : null))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-700">
              {[[conf, "#0A8F84", "verificadas", [0, 3]], [rev, C.dorado, "por revisar", [1, 2, 6]], [sin, "#a3a3a3", "sin ubicación confiable", [4, 5]]].map(([n, c, t, q]) => (
                <span key={t} className="flex items-center gap-1.5" title={q.map((k) => `${CALIDAD[k].t}: ${fmtN(cuenta.q[k])}`).join("\n")}><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} /><b className="tabular-nums text-neutral-900">{fmtN(n)}</b> {t}</span>
              ))}
              {sin > 0 && <button type="button" onClick={onRevisar} className="flex items-center gap-1 rounded-lg py-1 font-semibold text-guinda hover:underline"><MapPinOff style={{ width: 13, height: 13 }} /> Revisar las que no aparecen en el mapa</button>}
            </div>
          </div>
        )}
      </section>

      <div className="lg:hidden">{tarjetaUbicacion}</div>

      {(inst.length > 0 || listaLug.length > 0) && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel titulo="Quién las opera" ayuda="Toca una institución para ver solo sus unidades" extra={selInst.length > 0 && <button type="button" onClick={() => setSelInst([])} className="text-[13px] font-semibold text-guinda hover:underline">Quitar selección</button>}>
            <ul className="-mx-2 space-y-0.5">
              {instVis.map(([n, c]) => (
                <Fila key={n} nombre={titleCase(n)} valor={fmtN(c)} detalle={pct(c, sinInst.length)} ancho={c / inst[0][1]} activa={selInst.includes(n)} atenuada={selInst.length > 0 && !selInst.includes(n)} onClick={() => alternar(setSelInst)(n)} />
              ))}
            </ul>
            {inst.length > 7 && <button type="button" onClick={() => setTodasInst((v) => !v)} aria-expanded={todasInst} className={btnVer}>{todasInst ? "Ver menos" : `Ver las ${inst.length} instituciones`}</button>}
          </Panel>

          <Panel titulo={porMun ? "Dónde están, por municipio" : "Dónde están, por entidad"} ayuda={porMun ? "Toca un municipio para ver solo sus unidades" : "Toca una entidad para ver sus municipios"} extra={pob && (
            <label className="flex w-full flex-col gap-1 text-[13px] text-neutral-700 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
              <span className="shrink-0">Comparar por</span>
              <select value={ordenReal} onChange={(e) => setOrden(e.target.value)} className="w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 font-medium sm:w-auto text-neutral-900 sm:max-w-[19rem]">
                <option value="unidades">Número de unidades</option>
                <optgroup label="Unidades por 10 mil (OMS)">
                  <option value="hab">Unidades por 10 mil habitantes</option>
                  {grupo && <option value="der">Unidades por 10 mil derechohabientes</option>}
                </optgroup>
                <optgroup label="Hospitales por millón (OCDE)">
                  <option value="hosp-hab">Hospitales por millón de habitantes</option>
                  {grupo && <option value="hosp-der">Hospitales por millón de derechohabientes</option>}
                </optgroup>
              </select>
            </label>
          )}>
            <ul className="-mx-2 space-y-0.5">
              {lugVis.map((x) => {
                const [e, m] = x.k.split("||");
                const v = porTasa ? x.tasa || 0 : x.n;
                return (
                  <Fila key={x.k} nombre={m ? `${titleCase(m)}${selEnt.length === 1 ? "" : `, ${nomEnt(e)}`}` : nomEnt(e)}
                    valor={porTasa ? (x.tasa == null ? "Sin dato" : `${x.aprox ? "≈" : ""}${fmt1(x.tasa)}`) : fmtN(x.n)}
                    detalle={porTasa ? `${fmtN(x.nt)} ${hospitales ? "hosp." : "unid."}` : !tasa ? "" : x.tasa == null ? "sin dato" : `${x.aprox ? "≈" : ""}${fmt1(x.tasa)} por 10 mil`}
                    ancho={v / maxLug} referencia={media != null ? media / maxLug : null}
                    activa={selLug.includes(x.k)} atenuada={selLug.length > 0 && !selLug.includes(x.k) && porMun && selMun.length > 0}
                    onClick={() => (m ? alternar(setSelMun)(x.k) : alternar(setSelEnt)(e))} />
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-x-5">
              {listaLug.length > lugVis.length || todosLug ? <button type="button" onClick={() => setTodosLug((v) => !v)} aria-expanded={todosLug} className={btnVer}>{todosLug ? "Ver menos" : porMun ? `Ver los ${fmtN(listaLug.length)} municipios` : `Ver las ${listaLug.length} entidades`}</button> : null}
            </div>
            {pob && <p className="mt-2 text-xs leading-relaxed text-neutral-600">
              {media != null && <>La línea oscura marca el promedio nacional: {fmt1(media)}. </>}
              {tasa ? `${tasa.que} del filtro ${tasa.unidad}, con datos de la Encuesta Intercensal 2025 (INEGI).` : "Calculando la tasa…"}{lugVis.some((x) => x.aprox) && " ≈ indica una estimación de menor precisión."}{porTasa && porMun && " En municipios con poca población, una sola unidad eleva mucho la tasa."}
              {porTasa && tasa?.der && <> {tasa.der.aviso}{programa > 0 && ` Aquí son ${fmtN(programa)}.`}</>}
              {porTasa && !grupo && selInst.length > 0 && <> {pistaDerecho(selInst)}</>}
            </p>}
          </Panel>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {[[onMapear, Presentation, "Crear un mapa para presentación con esta selección"], [onCatalogo, UploadCloud, "Cargar un catálogo nuevo de la DGIS y revisar los cambios"]].map(([f, Ic, t]) => (
          <button key={t} type="button" onClick={f} className="flex items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-left text-sm font-semibold text-guinda transition-colors hover:border-guinda/50 hover:bg-guinda/[0.03]">
            <Ic className="shrink-0" style={{ width: 17, height: 17 }} /><span className="flex-1">{t}</span><ChevronRight style={{ width: 17, height: 17 }} />
          </button>
        ))}
      </div>
    </div>
  );
}
