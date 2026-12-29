import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, ChevronRight, Database, MapPinOff, Presentation, UploadCloud } from "lucide-react";
import { CALIDAD, cargarDetalles, municipiosGeo, poblacion } from "../datos";
import { C, NivelIcono } from "../instituciones";
import { NIVELES } from "../mapa/capaPuntos";
import { GRUPOS_RECURSO, PRINCIPALES, RECURSOS, filaDe } from "../recursos";
import { ESCALA, armarTasa, grupoDerecho, medida, necesitaDetalles, pistaDerecho } from "../tasas";
import { claveLugar, fmtN, fold, nomEnt, titleCase } from "../util";

const fmt1 = (x) => { if (x > 0 && x < 0.1) return x.toLocaleString("es-MX", { maximumSignificantDigits: 2 }); const d = x < 1 ? 2 : x < 100 ? 1 : 0; return x.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d }); }; // tasas
const pct = (n, total) => (!total ? "0%" : n && n / total < 0.001 ? "<0.1%" : `${((n / total) * 100).toLocaleString("es-MX", { maximumFractionDigits: 1 })}%`);

const Panel = ({ id, titulo, ayuda, extra, children }) => (
  <section id={id} className="scroll-mt-3 min-w-0 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div><h2 className="text-[15px] font-bold text-neutral-900">{titulo}</h2>{ayuda && <p className="mt-0.5 text-xs text-neutral-600">{ayuda}</p>}</div>
      {extra}
    </div>
    {children}
  </section>
);

/* Un recurso: total, tasa y, con un lugar elegido, la del país para comparar */
function Recurso({ t, c, grande, activa, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activa} className={`flex min-w-0 flex-col rounded-lg border px-3 py-2.5 text-left transition-colors ${activa ? "border-guinda bg-guinda/[0.07]" : "border-neutral-200 hover:border-neutral-400"}`}>
      <span className={`font-semibold leading-snug text-neutral-700 ${grande ? "text-[13px]" : "text-xs"}`}>{t}</span>
      <span className={`font-bold leading-tight tabular-nums text-neutral-900 ${grande ? "mt-0.5 text-2xl" : "text-lg"}`}>{fmtN(c.n)}</span>
      {c.tasa != null && <span className="mt-0.5 text-xs leading-snug tabular-nums text-neutral-700"><b className="text-neutral-900">{fmt1(c.tasa)}</b> {c.t.cortoP}{c.pais != null && <span className="block text-neutral-600">país: {fmt1(c.pais)}</span>}</span>}
    </button>
  );
}

/* Barra con nombre y valor a la vista; al tocarla se agrega o quita ese filtro */
function Fila({ nombre, valor, detalle, ancho, referencia, activa, atenuada, onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-pressed={activa} className={`block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-neutral-100 ${activa ? "bg-guinda/[0.07]" : ""}`}>
        <span className="flex items-baseline gap-3 text-[13px] leading-snug">
          <span className={`min-w-0 flex-1 ${activa ? "font-bold text-guindaDark" : "font-medium text-neutral-800"}`}>{nombre}</span>
          <span className="shrink-0 font-bold tabular-nums text-neutral-900">{valor}</span>
          <span className="w-[5.6rem] shrink-0 sm:w-28 text-right text-xs tabular-nums text-neutral-600">{detalle}</span>
        </span>
        <span className="relative mt-1 block h-2 rounded-sm bg-neutral-100" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${Math.max(ancho > 0 ? 0.6 : 0, ancho * 100)}%`, background: atenuada ? "#c9b3ba" : C.guinda }} />
          {referencia != null && <span className="absolute -inset-y-0.5 w-0.5 bg-neutral-800" style={{ left: `${Math.min(100, referencia * 100)}%` }} />}
        </span>
      </button>
    </li>
  );
}

export function Resumen({ filtrados, sinInst, sinLugar, enPais, recursos, cuenta, cuentaNivel, ambito, corte, corteLocal, selEnt, setSelEnt, selMun, setSelMun, selInst, setSelInst, selNiv, setSelNiv, onLimpiar, onRevisar, onMapear, onCatalogo, tarjetaUbicacion }) {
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
        for (const f of m.features) { const k = claveLugar(`${f.properties.ent}||${f.properties.mun}`); claves.set(k, [...(claves.get(k) || []), f.properties.key]); }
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
  const [contar, setContar] = useState("unidades"); // unidades | hospitales | un recurso (recursos.js)
  const [modo, setModo] = useState("total"); // total | hab | der
  const [menos, setMenos] = useState(false); // ordenar de menos a más
  const grupo = useMemo(() => grupoDerecho(selInst), [selInst]);
  const porTasa = modo !== "total" && !!pob;
  const base = modo === "der" && grupo ? "derecho" : "habitantes";
  const m = useMemo(() => medida(contar), [contar]);
  const [det, setDet] = useState(null); // tipología, para separar las unidades rurales del IMSS
  const pideDet = grupo?.id === "imss" && (necesitaDetalles(grupo, base) || !!recursos);
  useEffect(() => {
    if (!pideDet) return;
    let vivo = true;
    cargarDetalles().then((d) => vivo && setDet(d)).catch(() => vivo && setModo("total"));
    return () => { vivo = false; };
  }, [pideDet, corte]);
  const tasa = useMemo(() => armarTasa({ pob, grupo, base, contar, det }), [pob, grupo, base, contar, det, recursos]); // eslint-disable-line react-hooks/exhaustive-deps
  const [todosLug, setTodosLug] = useState(false);
  useEffect(() => setTodosLug(false), [porMun, contar]);
  const lugares = useMemo(() => {
    const por = new Map();
    for (const u of sinLugar) {
      const k = porMun ? `${u.ENTIDAD}||${u.MUNICIPIO}` : u.ENTIDAD;
      const x = por.get(k) || [0, 0, 0], v = m.valor(u); // total, lo que cuenta para la tasa, unidades con dato
      if (v !== null) { x[0] += v; x[1] += tasa ? tasa.valor(u) || 0 : 0; x[2]++; }
      por.set(k, x);
    }
    return [...por].map(([k, [n, nt, con]]) => {
      const claves = porMun ? claveDe?.get(claveLugar(k)) || [] : [];
      const h = !tasa ? null : porMun ? claves.reduce((s, c) => s + (tasa.mun.get(c) || 0), 0) : tasa.ent.get(fold(k));
      const aprox = porMun && !!tasa && claves.some((c) => tasa.aprox.has(c));
      return { k, n: con ? n : null, nt, aprox: aprox && nt > 0, tasa: !tasa || !con ? null : !nt ? 0 : h ? (nt / h) * tasa.por : null };
    });
  }, [sinLugar, porMun, tasa, m, claveDe, recursos]); // eslint-disable-line react-hooks/exhaustive-deps
  const valorDeLugar = (x) => (porTasa ? x.tasa : x.n);
  const listaLug = useMemo(() => [...lugares].sort((a, b) => {
    const va = valorDeLugar(a), vb = valorDeLugar(b);
    if (va == null || vb == null) return (va == null) - (vb == null) || a.k.localeCompare(b.k, "es"); // sin dato, al final
    return (menos ? va - vb : vb - va) || a.k.localeCompare(b.k, "es");
  }), [lugares, porTasa, menos]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxLug = Math.max(1e-9, ...listaLug.map((x) => valorDeLugar(x) || 0));
  const selLug = porMun ? selMun : selEnt;
  const lugVis = todosLug ? listaLug : listaLug.filter((x, i) => i < 10 || selLug.includes(x.k));
  // Referencia: tasa de todas las entidades juntas, con los mismos filtros (solo al comparar entidades)
  const media = porTasa && !porMun && tasa ? (lugares.reduce((s, x) => s + x.nt, 0) / tasa.total) * tasa.por : null;
  const programa = porTasa && tasa?.der?.id === "imss" ? sinLugar.filter(tasa.programa).length : 0;

  // Con qué cuentan: total, tasa y la misma tasa en todo el país (con los demás filtros iguales)
  const conRec = useMemo(() => (recursos ? filtrados.reduce((n, u) => n + (filaDe(u) !== undefined), 0) : 0), [filtrados, recursos]);
  const cifras = useMemo(() => {
    if (!recursos || !conRec) return null;
    const baseR = grupo && (grupo.id !== "imss" || det) ? "derecho" : "habitantes";
    return new Map(RECURSOS.map(({ id }) => {
      const med = medida(id), t = armarTasa({ pob, grupo, base: baseR, contar: id, det });
      const suma = (us) => us.reduce((s, u) => s + (t ? t.valor(u) : 0), 0);
      const n = filtrados.reduce((s, u) => s + med.valor(u), 0);
      const personas = !t ? 0 : selMun.length ? selMun.reduce((s, k) => s + (claveDe?.get(claveLugar(k)) || []).reduce((q, c) => q + (t.mun.get(c) || 0), 0), 0) : selEnt.length ? selEnt.reduce((s, e) => s + (t.ent.get(fold(e)) || 0), 0) : t.total;
      return [id, { n, t, tasa: personas ? (suma(filtrados) / personas) * t.por : null, pais: t && porMun ? (suma(enPais) / t.total) * t.por : null }];
    }));
  }, [filtrados, enPais, recursos, conRec, pob, grupo, det, claveDe]); // eslint-disable-line react-hooks/exhaustive-deps
  const compararRec = (id) => { setContar(id); setModo((x) => (x === "total" ? (grupo ? "der" : "hab") : x)); document.getElementById("resumen-lugares")?.scrollIntoView({ block: "start", behavior: "smooth" }); };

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

      {cifras && (
        <Panel titulo="Con qué cuentan" ayuda={`Recursos ${ambito} al cierre de 2025. Toca uno para compararlo por ${porMun ? "municipio" : "entidad"}`}>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {PRINCIPALES.map(([id, t]) => <Recurso key={id} t={id === "camas" ? "Camas de hospital" : t} c={cifras.get(id)} grande activa={contar === id} onClick={() => compararRec(id)} />)}
          </div>
          <details className="group mt-3">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-[13px] font-semibold text-guinda hover:underline"><ChevronRight className="transition-transform group-open:rotate-90" style={{ width: 14, height: 14 }} /> Quirófanos, ambulancias, tomógrafos y otros equipos</summary>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              {RECURSOS.filter((x) => !PRINCIPALES.some(([id]) => id === x.id)).map((x) => <Recurso key={x.id} t={x.nombre} c={cifras.get(x.id)} activa={contar === x.id} onClick={() => compararRec(x.id)} />)}
            </div>
          </details>
          <p className="mt-3 text-xs leading-relaxed text-neutral-600">
            Lo {conRec === 1 ? "reporta 1 unidad" : `reportan ${fmtN(conRec)} unidades`} de {fmtN(total)}{conRec < total ? "; las privadas y la Cruz Roja no publican este dato" : ""}. Las camas son las de hospitalización; los médicos no incluyen odontólogos ni personal en formación.
            {cifras.get("camas").t?.der && ` Las tasas son por ${cifras.get("camas").t.personas}.${cifras.get("camas").t.der.id === "imss" ? " No cuentan las unidades rurales, que atienden sobre todo a personas sin seguridad social." : ""}`}
          </p>
        </Panel>
      )}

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

          <Panel id="resumen-lugares" titulo={porMun ? "Dónde están, por municipio" : "Dónde están, por entidad"} ayuda={porMun ? "Toca un municipio para ver solo sus unidades" : "Toca una entidad para ver sus municipios"}>
            {pob && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-neutral-700">
                <select value={contar} onChange={(e) => setContar(e.target.value)} aria-label="Qué comparar" className="min-w-0 max-w-full flex-1 basis-full min-[420px]:basis-48 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 font-medium text-neutral-900">
                  <option value="unidades">Unidades</option>
                  <option value="hospitales">Hospitales</option>
                  {recursos && GRUPOS_RECURSO.map((g) => <optgroup key={g} label={g}>{RECURSOS.filter((x) => x.grupo === g).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>)}
                </select>
                <select value={modo === "der" && !grupo ? "hab" : modo} onChange={(e) => setModo(e.target.value)} aria-label="Cómo comparar" className="min-w-0 max-w-full flex-1 basis-full min-[420px]:basis-48 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 font-medium text-neutral-900">
                  <option value="total">Número total</option>
                  <option value="hab">{`P${ESCALA[m.por][1].slice(1)}${m.por === 1e6 ? " de" : ""} habitantes`}</option>
                  {grupo && <option value="der">{`P${ESCALA[m.por][1].slice(1)}${m.por === 1e6 ? " de" : ""} derechohabientes`}</option>}
                </select>
                <button type="button" onClick={() => setMenos((v) => !v)} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-300 px-2.5 py-1.5 font-medium text-neutral-900 hover:border-neutral-500"><ArrowDownUp style={{ width: 14, height: 14 }} className="text-guinda" /> {menos ? "Menos primero" : "Más primero"}</button>
              </div>
            )}
            {tasa && (
              <p className="mb-1.5 flex items-end gap-3 border-b border-neutral-200 pb-1.5 text-xs leading-snug text-neutral-600">
                <span className="min-w-0 flex-1"><b className="font-semibold text-neutral-900">{m.nombre}</b>{porTasa ? ` ${tasa.unidad}` : ", número total"}</span>
                <span className="w-[5.6rem] shrink-0 text-right sm:w-28">{porTasa ? "Número total" : `Tasa ${tasa.cortoP}`}</span>
              </p>
            )}
            <ul className="-mx-2 space-y-0.5">
              {lugVis.map((x) => {
                const [e, mun] = x.k.split("||");
                const v = valorDeLugar(x) || 0, tasaTx = x.tasa == null ? "sin dato" : `${x.aprox ? "≈" : ""}${fmt1(x.tasa)}`;
                return (
                  <Fila key={x.k} nombre={mun ? `${titleCase(mun)}${selEnt.length === 1 ? "" : `, ${nomEnt(e)}`}` : nomEnt(e)}
                    valor={x.n == null ? "No reporta" : porTasa ? tasaTx : fmtN(x.n)}
                    detalle={x.n == null ? "" : porTasa ? `${fmtN(x.nt)}${m.rec ? "" : m.id === "hospitales" ? " hosp." : " unid."}` : !tasa ? "" : x.tasa == null ? tasaTx : tasaTx}
                    ancho={v / maxLug} referencia={media != null ? media / maxLug : null}
                    activa={selLug.includes(x.k)} atenuada={selLug.length > 0 && !selLug.includes(x.k) && porMun && selMun.length > 0}
                    onClick={() => (mun ? alternar(setSelMun)(x.k) : alternar(setSelEnt)(e))} />
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-x-5">
              {listaLug.length > lugVis.length || todosLug ? <button type="button" onClick={() => setTodosLug((v) => !v)} aria-expanded={todosLug} className={btnVer}>{todosLug ? "Ver menos" : porMun ? `Ver los ${fmtN(listaLug.length)} municipios` : `Ver las ${listaLug.length} entidades`}</button> : null}
            </div>
            {pob && <p className="mt-2 text-xs leading-relaxed text-neutral-600">
              {media != null && <>La línea oscura marca el promedio nacional: {fmt1(media)}. </>}
              {tasa ? `${tasa.que} ${tasa.unidad}, con la población de la Encuesta Intercensal 2025 (INEGI)${m.rec ? " y los recursos al cierre de 2025" : ""}.` : "Calculando la tasa…"}{lugVis.some((x) => x.aprox) && " ≈ indica una estimación de menor precisión."}{porTasa && porMun && (m.rec ? " Un hospital atiende también a los municipios vecinos: una tasa baja no siempre es falta de atención." : " En municipios con poca población, una sola unidad eleva mucho la tasa.")}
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
