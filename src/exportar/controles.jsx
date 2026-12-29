/* Controles del panel de «Mapear» */
import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";

export const inputCls = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 outline-none focus:border-guinda focus:ring-2 focus:ring-guinda/20";

/* Número de ajustes hechos (nada si no hay) */
export const Insignia = ({ n, className = "" }) => (n > 0 ? <span title={n === 1 ? "1 ajuste activo" : `${n} ajustes activos`} className={`grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-guinda px-1 text-[10px] font-bold leading-none tabular-nums text-white ${className}`}>{n}</span> : null);

/* Renglón desplegable: el estado (qué está activo) se lee sin abrirlo */
export function Seccion({ titulo, estado, activa = false, n = 0, abierta, onToggle, children }) {
  const ref = useRef(null), previa = useRef(abierta);
  useEffect(() => {
    // al abrir una se cierra la anterior: que el encabezado tocado no se salga de la pantalla
    if (abierta && !previa.current) ref.current?.scrollIntoView({ block: "nearest" });
    previa.current = abierta;
  }, [abierta]);
  return (
    <section>
      <button ref={ref} type="button" aria-expanded={abierta} onClick={onToggle} className="flex w-full scroll-mb-24 scroll-mt-[var(--alto-previa,1rem)] items-center gap-3 px-4 py-3 text-left hover:bg-neutral-50">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-neutral-900">{titulo}</span>
          {estado && <span className={`mt-0.5 block text-xs leading-snug ${activa ? "font-semibold text-guinda" : "text-neutral-600"}`}>{estado}</span>}
        </span>
        <Insignia n={n} />
        <ChevronDown className={`shrink-0 text-neutral-500 transition-transform ${abierta ? "rotate-180" : ""}`} style={{ width: 16, height: 16 }} />
      </button>
      {abierta && <div className="space-y-4 px-4 pb-5 pt-1">{children}</div>}
    </section>
  );
}
export const Etq = ({ children }) => <span className="mb-1.5 block text-[13px] font-semibold text-neutral-700">{children}</span>;
export const Nota = ({ children }) => <p className="text-xs leading-snug text-neutral-600">{children}</p>;

/* Elegir una opción (radio con flechas del teclado, nativo) */
export function Opciones({ value, onChange, opciones, etiqueta }) {
  const nombre = useRef(`op${Math.random().toString(36).slice(2)}`).current;
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={etiqueta}>
      {opciones.map(([v, t]) => (
        <label key={v} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-guinda ${value === v ? "border-guinda bg-guinda text-white" : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500"}`}>
          <input type="radio" name={nombre} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
          {t}
        </label>
      ))}
    </div>
  );
}
/* Lista de opciones con una explicación breve cada una */
export function OpcionesLista({ value, onChange, opciones, etiqueta }) {
  const nombre = useRef(`ol${Math.random().toString(36).slice(2)}`).current;
  return (
    <div role="radiogroup" aria-label={etiqueta} className="space-y-0.5">
      {opciones.map(([v, t, d]) => (
        <label key={v} className={`flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 ${value === v ? "bg-guinda/[0.07]" : "hover:bg-neutral-50"}`}>
          <input type="radio" name={nombre} checked={value === v} onChange={() => onChange(v)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#9F2241]" />
          <span className="min-w-0"><span className={`block text-[13px] leading-snug ${value === v ? "font-bold text-guindaDark" : "font-medium text-neutral-800"}`}>{t}</span>{d && <span className="block text-xs leading-snug text-neutral-600">{d}</span>}</span>
        </label>
      ))}
    </div>
  );
}
export function Interruptor({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-neutral-800">
      <span>{children}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] shrink-0 accent-[#9F2241]" />
    </label>
  );
}
export function Deslizador({ label, value, min, max, step, onChange, fmt = (v) => v }) {
  return (
    <label className="block text-sm text-neutral-800">
      <span className="flex justify-between gap-3"><span>{label}</span><span className="shrink-0 tabular-nums text-neutral-600">{fmt(value)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-1 w-full accent-[#9F2241]" />
    </label>
  );
}
export function Colores({ label, value, onChange, colores, libre = false }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-neutral-800">
      <span>{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        {colores.map((c) => <button key={c} type="button" aria-label={`${label}: ${c}`} aria-pressed={value === c} onClick={() => onChange(c)} className={`h-6 w-6 rounded-full ring-2 ring-offset-2 ${value === c ? "ring-guinda" : "ring-transparent"}`} style={{ background: c, boxShadow: value === c ? undefined : "0 0 0 1px #d4d4d4" }} />)}
        {libre && <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-8 cursor-pointer rounded border border-neutral-300" aria-label={`${label}: otro color`} />}
      </span>
    </div>
  );
}
export const Muestra = ({ colores }) => (
  <span className="flex h-3.5 shrink-0 overflow-hidden rounded-sm ring-1 ring-black/10">{colores.map((c, i) => <span key={i} className="w-3.5" style={{ background: c }} />)}</span>
);
export function BotonPaleta({ nombre, colores, activa, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activa} className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${activa ? "bg-guinda/[0.07] font-bold text-guindaDark" : "text-neutral-800 hover:bg-neutral-50"}`}>
      {nombre}<Muestra colores={colores} />
    </button>
  );
}
