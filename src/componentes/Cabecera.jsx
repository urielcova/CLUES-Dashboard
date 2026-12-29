import { Hospital } from "lucide-react";
import { INSTITUCIONES, LOGOS_CABECERA, LogoVector } from "../instituciones";
import { fmtN, titleCase } from "../util";

/* Encabezado: título, corte del catálogo y logotipos de las instituciones públicas, que además filtran */
const NOMBRE = Object.fromEntries(Object.entries(INSTITUCIONES).map(([n, i]) => [i.sigla, n]));
const ALTO = { SSA: 22, "IMSS-BIENESTAR": 28, IMSS: 27, ISSSTE: 28, PEMEX: 28, SEDENA: 21, SEMAR: 21, DIF: 19 }; // misma presencia a la vista
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const corteLargo = (c) => { const m = /^(\d{4})-(\d{2})$/.exec(c || ""); return m ? `${MESES[m[2] - 1]} de ${m[1]}` : c || "sin fecha"; };

function Logos({ selInst, setSelInst, instituciones, className }) {
  const cuantas = new Map(instituciones.map((x) => [x.value, x.n]));
  return (
    <div role="group" aria-label="Ver solo las unidades de una institución" className={className}>
      {LOGOS_CABECERA.map((s) => {
        const nombre = NOMBRE[s], activa = selInst.includes(nombre), n = cuantas.get(nombre) || 0;
        return (
          <button
            key={s}
            disabled={!n && !activa}
            aria-pressed={activa}
            aria-label={titleCase(nombre)}
            title={`${titleCase(nombre)}: ${fmtN(n)} unidades`}
            onClick={() => setSelInst((a) => (activa ? a.filter((x) => x !== nombre) : [...a, nombre]))}
            className={`relative flex min-h-10 shrink-0 items-center justify-center transition-opacity ${selInst.length && !activa ? "opacity-45 hover:opacity-90" : "opacity-90 hover:opacity-100"} disabled:cursor-default disabled:opacity-25`}
          >
            <LogoVector sigla={s} alto={`calc(${ALTO[s]}px * var(--esc))`} />
            {activa && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#E6D28A]" />}
          </button>
        );
      })}
    </div>
  );
}

export function Cabecera({ catalogo, total, onActualizar, ...logos }) {
  return (
    <header className="text-white" style={{ background: "linear-gradient(100deg, #4A0F24 0%, #6B1C35 45%, #7E1F3C 100%)" }}>
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-8 px-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3 py-2.5 sm:gap-3.5 sm:py-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#E6D28A]/70 text-[#E6D28A] sm:h-11 sm:w-11">
            <Hospital style={{ width: 21, height: 21 }} strokeWidth={1.5} />
          </span>
          <div className="min-w-0 leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight sm:text-[19px]">
              <span className="min-[400px]:hidden">Directorio CLUES</span><span className="hidden min-[400px]:inline">Directorio de Establecimientos de Salud</span>
            </h1>
            <p className="mt-0.5 text-[11px] text-white/80 sm:mt-1 sm:text-[13px]">
              <span className="hidden sm:inline">{fmtN(total)} unidades en operación, </span>{corteLargo(catalogo.corte)}
              <button onClick={onActualizar} className="ml-2 font-semibold text-[#E6D28A] underline decoration-[#E6D28A]/50 underline-offset-2 hover:decoration-[#E6D28A]">Actualizar</button>
            </p>
          </div>
        </div>
        <Logos {...logos} className="[--esc:0.7] min-[860px]:[--esc:0.86] hidden w-full items-center justify-between border-t border-white/15 py-1.5 sm:flex min-[1320px]:w-auto min-[1320px]:gap-6 min-[1320px]:border-0 min-[1500px]:gap-7" />
      </div>
      <div className="h-1 bg-dorado" />
    </header>
  );
}

/* En celular los logotipos van al pie, donde sí caben */
export function PieInstituciones(props) {
  return (
    <div className="mt-2 rounded-xl px-4 pb-4 pt-3 text-white sm:hidden" style={{ background: "linear-gradient(120deg, #4A0F24, #6B1C35)" }}>
      <p className="text-xs text-white/85">Toca una institución para ver solo sus unidades</p>
      <Logos {...props} className="[--esc:0.92] mt-1 grid grid-cols-2 gap-x-4 gap-y-1" />
    </div>
  );
}
