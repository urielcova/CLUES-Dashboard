import { useEffect, useState } from "react";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { PASOS, PRINCIPALES, R, RECURSOS_FILTRO, SERVICIOS, areaDe, desgloseDe, filaDe, recursoPorId, textoMin, valorDe } from "../recursos";
import { fmtN } from "../util";

const GRUPOS_SERVICIO = [...new Set(SERVICIOS.map((s) => s.grupo))];

/* ---------- Filtro (panel guinda): deslizadores «desde» y opciones con / sin ---------- */
export function FiltroRecursos({ valor, onChange }) {
  const min = (id, v) => onChange({ ...valor, min: { ...valor.min, [id]: v } });
  const con = (id) => { const s = valor.con[id] || 0; onChange({ ...valor, con: { ...valor.con, [id]: s === 0 ? 1 : s === 1 ? -1 : 0 } }); };
  return (
    <div className="space-y-5">
      <div className="space-y-3.5">
        {RECURSOS_FILTRO.map((id) => {
          const pasos = PASOS[id], v = valor.min[id] || 0, r = recursoPorId(id);
          return (
            <label key={id} className="block text-[13px] text-white/90">
              <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{r.nombre}</span><span className={`tabular-nums ${v ? "font-bold text-[#E9CF9F]" : "text-white/70"}`}>{v ? `${fmtN(v)} o más` : "Todas"}</span></span>
              <input type="range" min={0} max={pasos.length - 1} step={1} value={Math.max(0, pasos.indexOf(v))} onChange={(e) => min(id, pasos[+e.target.value])} aria-valuetext={v ? textoMin(id, v) : "Sin mínimo"} className="mt-1 w-full" style={{ "--p": `${(Math.max(0, pasos.indexOf(v)) / (pasos.length - 1)) * 100}%` }} />
            </label>
          );
        })}
      </div>
      <div>
        <p className="text-[13px] font-semibold text-white/90">Con qué cuenta</p>
        <p className="mb-2.5 mt-0.5 text-xs leading-snug text-white/75">Toca una vez para las que lo tienen y dos para las que no.</p>
        <div className="divide-y divide-white/10">
          {GRUPOS_SERVICIO.map((g, k) => (
            <details key={g} open={k === 0 || undefined} className="group/g">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-2 text-[13px] text-white/90">
                <span>{g}{(() => { const n = SERVICIOS.filter((s) => s.grupo === g && valor.con[s.id]).length; return n > 0 && <span className="ml-1.5 rounded-full bg-dorado px-1.5 py-0.5 text-[10px] font-semibold text-tinta">{n}</span>; })()}</span>
                <ChevronDown className="shrink-0 transition group-open/g:rotate-180" style={{ width: 14, height: 14 }} />
              </summary>
              <div role="group" aria-label={g} className="flex flex-wrap gap-1.5 pb-3 pt-0.5">
                {SERVICIOS.filter((s) => s.grupo === g).map((s) => {
                  const e = valor.con[s.id] || 0;
                  return (
                    <button key={s.id} type="button" onClick={() => con(s.id)} aria-label={`${s.nombre}: ${e === 1 ? "con" : e === -1 ? "sin" : "sin filtrar"}`}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold ${e === 1 ? "bg-[#E9CF9F] text-tinta" : e === -1 ? "bg-white text-guindaDark" : "bg-white/10 text-white hover:bg-white/20"}`}>
                      {e === 1 && <Check style={{ width: 12, height: 12 }} />}{e === -1 && <X style={{ width: 12, height: 12 }} />}{e === -1 ? `Sin ${s.nombre.toLowerCase()}` : s.nombre}
                    </button>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      </div>
      <p className="text-xs leading-snug text-white/75">Datos al cierre de 2025. Al usar este filtro solo quedan unidades públicas: las privadas y la Cruz Roja no reportan sus recursos.</p>
    </div>
  );
}

/* ---------- Tarjeta de la lista: una línea ---------- */
export function LineaRecursos({ u }) {
  const i = filaDe(u);
  if (i === undefined) return null;
  const xs = PRINCIPALES.map(([id, , t]) => [valorDe(id, i), recursoPorId(id), t]).filter(([v]) => v > 0);
  if (!xs.length) return null;
  return <span className="mt-1 block text-xs tabular-nums text-neutral-700">{xs.map(([v, r, t], k) => <span key={r.id}>{k > 0 && ", "}<b className="font-semibold text-neutral-900">{fmtN(v)}</b> {v === 1 && r.id !== "enf" ? r.uno : t}</span>)}</span>;
}

/* ---------- Pestaña «Recursos» de la ficha: resumen, con qué cuenta y desglose ---------- */
const Cifra = ({ t, v, nota }) => (
  <div className="min-w-0 rounded-lg border border-neutral-200 px-3 py-2.5">
    <p className="text-xl font-bold leading-tight tabular-nums text-guindaDark">{v === null ? "s/d" : fmtN(v)}</p>
    <p className="text-[13px] font-medium text-neutral-800">{t}</p>
    {nota && <p className="text-xs leading-snug text-neutral-600">{nota}</p>}
  </div>
);
function Desglose({ titulo, total, items }) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 text-sm">
        <span className="min-w-0 flex-1 font-semibold text-neutral-800">{titulo}</span>
        <span className="font-bold tabular-nums text-neutral-900">{fmtN(total)}</span>
        <ChevronDown className="shrink-0 text-neutral-500 transition-transform group-open:rotate-180" style={{ width: 16, height: 16 }} />
      </summary>
      <ul className="grid gap-x-6 pb-3 sm:grid-cols-2">
        {items.map(([n, v]) => <li key={n} className="flex justify-between gap-3 border-b border-neutral-100 py-1 text-[13px] text-neutral-700"><span className="min-w-0">{n}</span><span className="tabular-nums text-neutral-900">{fmtN(v)}</span></li>)}
      </ul>
    </details>
  );
}
const DESGLOSES = [["cons", "Consultorios por especialidad"], ["camas", "Camas de hospital por especialidad"], ["otrasCamas", "Otras camas (no censables)"], ["med", "Médicos y odontólogos por especialidad"], ["formacion", "Médicos en formación"], ["medOtras", "Médicos en otras labores"], ["enf", "Personal de enfermería"], ["enfOtras", "Enfermería en otras labores"], ["prof", "Otros profesionales"], ["tec", "Personal técnico"], ["otro", "Personal administrativo y de apoyo"]];
const EQUIPO = [["quir", "Quirófanos"], ["expul", "Salas de expulsión"], ["amb", "Ambulancias"], ["tac", "Tomógrafos"], ["rm", "Resonancia magnética"], ["mast", "Mastógrafos"], ["us", "Ultrasonidos"], ["hemo", "Hemodiálisis"], ["acel", "Aceleradores lineales"], ["incub", "Incubadoras"], ["calor", "Cunas de calor radiante"], ["cunas", "Cunas de recién nacido"], ["ecg", "Electrocardiógrafos"], ["eeg", "Electroencefalógrafos"], ["lito", "Litotriptores"]];

export function FichaRecursos({ u }) {
  const i = filaDe(u);
  const [d, setD] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    setD(null); setError(false);
    if (i !== undefined) desgloseDe(i).then((x) => vivo && setD(x)).catch(() => vivo && setError(true));
    return () => { vivo = false; };
  }, [i]);
  if (!R) return <p className="flex items-center gap-2 py-8 text-sm text-neutral-600"><Loader2 className="animate-spin text-dorado" style={{ width: 16, height: 16 }} /> Cargando recursos…</p>;
  if (i === undefined) {
    const priv = /PRIVADOS|CRUZ ROJA/.test(u["NOMBRE DE LA INSTITUCION"]);
    return (
      <div className="space-y-2 py-4 text-sm leading-relaxed text-neutral-700">
        <p className="font-semibold text-neutral-900">Esta unidad no reporta sus recursos.</p>
        <p>{priv ? "La Secretaría de Salud solo publica camas, consultorios, personal y equipo de las instituciones públicas; las privadas y la Cruz Roja no están en ese registro." : "No aparece en el registro de recursos al cierre de 2025. Puede haber abierto después o haber cambiado de clave."}</p>
      </div>
    );
  }
  const v = (id) => valorDe(id, i), personal = v("med") !== null;
  const equipo = EQUIPO.map(([id, t]) => [t, v(id)]).filter(([, n]) => n > 0);
  const esp = personal ? v("med") - v("gen") : 0;
  const estado = SERVICIOS.map((s) => [s, s.fn(i)]);
  const agua = ["red", "pozo"].filter((a) => areaDe(a, i)).map((a) => (a === "red" ? "red municipal" : "pozo o cisterna"));
  return (
    <div className="space-y-5">
      <div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Cifra t="Camas" v={v("camas")} nota={v("otrasCamas") > 0 ? `y ${fmtN(v("otrasCamas"))} no censables` : null} />
          <Cifra t="Consultorios" v={v("cons")} />
          <Cifra t="Médicos" v={v("med")} nota={esp > 0 ? `${fmtN(esp)} especialistas` : null} />
          <Cifra t="Enfermería" v={v("enf")} />
        </div>
        {!personal && <p className="mt-2 text-xs text-neutral-600">s/d: la unidad no reportó personal.</p>}
      </div>

      {equipo.length > 0 && (
        <section>
          <h4 className="mb-1 text-sm font-bold text-neutral-900">Instalaciones y equipo</h4>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {equipo.map(([t, n]) => <li key={t} className="flex justify-between gap-3 border-b border-neutral-100 py-1.5 text-sm text-neutral-800"><span>{t}</span><b className="tabular-nums">{fmtN(n)}</b></li>)}
          </ul>
        </section>
      )}

      <section>
        <h4 className="mb-1.5 text-sm font-bold text-neutral-900">Con qué cuenta</h4>
        <div className="flex flex-wrap gap-1.5">
          {estado.filter(([, e]) => e).map(([s]) => <span key={s.id} className="inline-flex items-center gap-1 rounded-full bg-guinda/[0.08] px-2.5 py-1 text-xs font-semibold text-guindaDark"><Check style={{ width: 12, height: 12 }} />{s.nombre}</span>)}
          {!estado.some(([, e]) => e) && <span className="text-sm text-neutral-600">No declara ninguno de los servicios del registro.</span>}
        </div>
        {agua.length > 0 && <p className="mt-2 text-xs text-neutral-600">Agua de {agua.join(" y ")}.</p>}
        <details className="group mt-2 text-xs text-neutral-600">
          <summary className="cursor-pointer list-none font-semibold text-guinda hover:underline"><span className="group-open:hidden">Ver qué no tiene o no reporta</span><span className="hidden group-open:inline">Ocultar lo que no tiene</span></summary>
          {[[false, "No tiene"], [null, "Sin dato"]].map(([k, t]) => { const xs = estado.filter(([, e]) => e === k); return xs.length > 0 && <p key={t} className="mt-1.5 leading-relaxed"><b className="text-neutral-800">{t}:</b> {xs.map(([s]) => s.nombre.toLowerCase()).join(", ")}.</p>; })}
        </details>
      </section>

      <section>
        <h4 className="text-sm font-bold text-neutral-900">Desglose</h4>
        {error ? <p className="py-2 text-sm text-neutral-600">No se pudo cargar el desglose. Revisa tu conexión y vuelve a abrir la ficha.</p>
          : !d ? <p className="flex items-center gap-2 py-3 text-sm text-neutral-600"><Loader2 className="animate-spin text-dorado" style={{ width: 15, height: 15 }} /> Cargando desglose…</p>
          : <div className="divide-y divide-neutral-200">{DESGLOSES.filter(([g]) => d[g]).map(([g, t]) => <Desglose key={g} titulo={t} total={d[g].reduce((s, [, n]) => s + n, 0)} items={d[g]} />)}{!Object.keys(d).length && <p className="py-2 text-sm text-neutral-600">Sin camas, consultorios ni personal reportados.</p>}</div>}
      </section>

      <p className="text-xs leading-relaxed text-neutral-600">
        Fuente: Secretaría de Salud (DGIS), Recursos en Salud, cierre {R.corte}. Son datos de cierre de año y no siguen los cambios del catálogo.
        {R.eq[u.CLUES] && ` En ese registro la unidad tenía la clave ${R.eq[u.CLUES]}.`}
      </p>
    </div>
  );
}
