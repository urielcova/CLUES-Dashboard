import TAILWIND_CSS from "virtual:tailwind";

/* ------------------------------------------------------------------ */
/* 6. ESTILOS INCLUIDOS (Tailwind compilado + Leaflet 1.9.4 + propios) */
/* ------------------------------------------------------------------ */
export const CUSTOM_CSS = `
.clues-root{font-family:Montserrat,system-ui,sans-serif}
.clues-pin svg{width:100%;height:100%;filter:drop-shadow(0 3px 3px rgba(60,20,35,.35));transition:transform .15s}
.clues-pin:hover svg{transform:translateY(-2px) scale(1.06)}
.clues-pin--pulse{position:relative}
.clues-pin--pulse::before{content:"";position:absolute;left:50%;bottom:-6px;width:34px;height:14px;margin-left:-17px;border-radius:50%;background:rgba(188,149,92,.55);animation:cluesPulse 1.6s ease-out infinite}
@keyframes cluesPulse{0%{transform:scale(.4);opacity:1}100%{transform:scale(2.2);opacity:0}}
.clues-popup .leaflet-popup-content-wrapper{padding:0;border-radius:12px;overflow:hidden;box-shadow:0 12px 30px -8px rgba(60,20,35,.35)}
.clues-popup .leaflet-popup-content{margin:0;font-family:Montserrat,system-ui,sans-serif;line-height:1.35}
.clues-popup .leaflet-popup-content p{margin:0}
.clues-popup a.leaflet-popup-close-button{color:#fff!important;top:4px!important;right:4px!important}
.clues-picking.leaflet-container,.clues-picking .leaflet-interactive{cursor:crosshair!important}
.clues-fadein{animation:cluesFade .45s ease-out}
@keyframes cluesFade{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.leaflet-container{font-family:Montserrat,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.clues-root .leaflet-control-attribution{font-size:10px!important;line-height:1.4!important;padding:0 5px!important}
.clues-root .leaflet-control-attribution a{font-size:10px!important}
/* créditos y escala nunca comparten renglón */
.clues-root .leaflet-control-attribution{text-align:right}
@media (min-width:640px){.clues-root .leaflet-bottom.leaflet-right{max-width:calc(100% - 140px)}}
@media (max-width:639px){.clues-root .leaflet-bottom.leaflet-left{bottom:46px}}
.clues-oscuro input[type=range]{-webkit-appearance:none;appearance:none;height:20px;background:transparent;cursor:pointer}
.clues-oscuro input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(to right,#E9CF9F var(--p,0%),rgba(255,255,255,.28) var(--p,0%))}
.clues-oscuro input[type=range]::-moz-range-track{height:4px;border-radius:4px;background:linear-gradient(to right,#E9CF9F var(--p,0%),rgba(255,255,255,.28) var(--p,0%))}
.clues-oscuro input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#E9CF9F}
.clues-oscuro input[type=range]::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#E9CF9F}
.clues-root .leaflet-bar a{width:32px;height:32px;line-height:32px}
.clues-points{position:absolute;left:0;top:0}
.clues-ctrl a{display:flex!important;align-items:center;justify-content:center;width:34px!important;height:34px!important;color:#9F2241!important;background:#fff}
.clues-ctrl a:hover{background:#fbf3ef}
.clues-ctrl .clues-ctrl-gmaps{color:#BC955C!important}
.clues-root .leaflet-control-layers{border-radius:10px;font-size:13px}
.clues-root .leaflet-control-layers-toggle{width:36px!important;height:36px!important;background-size:20px 20px!important;background-position:center!important;background-repeat:no-repeat!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239F2241' stroke-width='2' stroke-linejoin='round'%3E%3Cpath d='m12 2 10 5-10 5L2 7z'/%3E%3Cpath d='m2 12 10 5 10-5M2 17l10 5 10-5'/%3E%3C/svg%3E")!important}
.clues-root .leaflet-control-layers[data-n]:not(.leaflet-control-layers-expanded)::after{content:attr(data-n);position:absolute;top:-6px;right:-6px;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:#9F2241;color:#fff;font:700 10px/16px Montserrat,sans-serif;text-align:center}
.clues-root .leaflet-control-layers-expanded{padding:8px 12px 8px 8px}
.clues-root .leaflet-control-scale-line{border-color:#6B1C35;color:#6B1C35;background:rgba(255,255,255,.8);font-size:10.5px}
.clues-lbl{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font-family:Montserrat,system-ui,sans-serif;pointer-events:none;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 2px #fff}
.clues-lbl-pais{font-size:10px;font-weight:500;letter-spacing:.14em;color:#857b6b;text-shadow:none}
.clues-capa-nota{display:block;margin:1px 0 3px 21px;font-size:11px;color:#525252}
.clues-capa-nota i{display:inline-block;width:12px;height:3px;border-radius:2px;margin:0 3px 3px 4px;vertical-align:middle}
.clues-lbl-ent{font-size:12px;font-weight:700;color:#5d5048}
.clues-lbl-mun{font-size:10.5px;font-weight:600;color:#6b5d52}
.clues-lbl-ciudad{font-size:12.5px;font-weight:700;color:#3f3530}
.clues-lbl-loc{font-size:10.5px;font-weight:600;color:#5d5048}
.clues-root svg.lucide{flex-shrink:0}
.clues-gmaps{color:#6B1C35!important;text-decoration:none!important}
.clues-popup button[data-accion]{cursor:pointer;border:0}
.clues-fade{animation:cluesFadeIn .2s ease-out}
.clues-sheet{animation:cluesUp .28s cubic-bezier(.2,.8,.2,1)}
@keyframes cluesFadeIn{from{opacity:0}to{opacity:1}}
@keyframes cluesUp{from{transform:translateY(24px);opacity:.4}to{transform:none;opacity:1}}
.clues-root select,.clues-root input{font-size:16px}
/* Foco de teclado visible en todos los controles; sobre el panel guinda, en dorado */
.clues-root :is(button,a,summary,select,input,[tabindex]):focus-visible{outline:2px solid #9F2241;outline-offset:2px}
.clues-oscuro :is(button,summary,input):focus-visible{outline-color:#E9CF9F}
.clues-root ::selection{background:#E9CF9F;color:#3B0F1D}
@media (prefers-reduced-motion:reduce){.clues-root *,.clues-root *::before,.clues-root *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
/* Pantallas muy angostas (celulares plegables cerrados, 280–359 px): todo un poco más compacto */
@media (max-width:359px){html{font-size:14.5px}.clues-root select,.clues-root input{font-size:16px}}
@media (min-width:640px){.clues-root select,.clues-root input{font-size:14px}}
`;
export const EMBEDDED_CSS = TAILWIND_CSS + CUSTOM_CSS;
