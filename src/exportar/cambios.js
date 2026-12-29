/* Cuántos ajustes ha hecho la persona en cada sección de «Mapear», respecto de los valores de fábrica.
   Los que dependen de algo apagado (por ejemplo, el color de puntos ocultos) no cuentan. */
const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export const SECCIONES = {
  contenido: ["municipios", "puntos", "interes", "cobertura", "calor", "salud"],
  capas: ["limites", "nombres", "vias", "marco", "calles", "agua"],
  diseno: ["textos", "tamano", "leyenda", "elementos", "tipografia", "logo"],
  descargar: ["archivo"],
};

export function contarAjustes(o, def, { usaDetalle, elegidos = 0, vista = null, logo = null, escala = 2 }) {
  const n = (...claves) => claves.filter((k) => !igual(o[k], def[k])).length;
  const en = (grupo, ...claves) => claves.filter((k) => !igual(o[grupo][k], def[grupo][k])).length;
  const si = (condicion, total) => (condicion ? total : 0);
  const r = {
    municipios: o.municipios === "ninguno" ? 0
      : o.municipios === "jurisdiccion" ? 1 + n("paletaCat", "numJur")
      : (n("medida", "contar") > 0) + (n("paleta") > 0 || (o.paleta === "personal" && n("paletaPersonal") > 0)) + n("invertir", "clases", "metodo"),
    puntos: si(o.puntos.ver, 1 + en("puntos", "segun", "tam", "opacidad", "color", "formas", "contorno")),
    interes: elegidos + si(elegidos > 0, n("etiquetaSel", "tamSel", "colorSel", "soloSeleccion")),
    cobertura: si(o.cobertura.ver, 1 + en("cobertura", "km", "de", "color", "opacidad")),
    calor: si(o.calor.ver, 1 + en("calor", "radioKm", "resolucion", "opacidad", "paleta")),
    salud: si(usaDetalle, en("det", "salud") + si(o.det.salud === "comparar", en("det", "radio"))),
    limites: en("elementos", "paises") + n("bordesMun") + en("contornoJur", "ver") + si(o.contornoJur.ver, en("contornoJur", "color", "grosor")) + en("contorno", "modo", "grosor", "color"),
    nombres: en("etiquetas", "entidades", "municipios", "jurisdicciones", "paises") + en("ref", "localidades") + si(o.ref.localidades, en("ref", "localidadesN", "localidadesRurales")),
    vias: en("ref", "carreteras", "casetas") + si(o.ref.carreteras !== "no" || o.ref.caminos, en("ref", "numeros", "grosorVias")) + si(usaDetalle, en("ref", "caminos") + en("det", "ferreas")),
    marco: en("ref", "locPoligonos", "rurales", "ageb"),
    calles: si(usaDetalle, en("det", "manzanas", "calles", "nombresCalles")),
    agua: en("ref", "agua") + si(usaDetalle, en("det", "agua")),
    textos: n("titulo", "subtitulo", "notas"),
    tamano: n("formato", "encuadre", "margen", "margenLienzo") + si(vista, 1),
    leyenda: en("elementos", "leyenda") + si(o.elementos.leyenda, n("posLeyenda", "tituloLeyenda") + si(Object.values(o.textosLeyenda).some(Boolean), 1)),
    elementos: en("elementos", "norte", "escala", "marco", "notas", "inset") + si(o.elementos.inset, n("tamInset", "colorInset")) + n("colorMar", "colorFondo"),
    tipografia: n("fuenteTitulos", "fuenteTexto", "escalaTexto", "alinearTitulo", "pesoTitulo", "colorTitulo"),
    logo: si(logo, 1 + en("logo", "pos", "tam")),
    archivo: si(escala !== 2, 1),
  };
  for (const [pestana, ids] of Object.entries(SECCIONES)) r[`#${pestana}`] = ids.reduce((s, id) => s + r[id], 0);
  r.total = Object.keys(SECCIONES).reduce((s, p) => s + r[`#${p}`], 0);
  return r;
}
