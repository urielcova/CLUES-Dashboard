# Dashboard CLUES MX

Tablero interactivo del Catálogo de Clave Única de Establecimientos de Salud (CLUES, DGIS) con mapa OpenStreetMap: 38,738 unidades **en operación** de primer, segundo y tercer nivel de atención (corte noviembre de 2026), con las camas, consultorios, personal, equipo y servicios que reportan las instituciones públicas (cierre 2025).

**Sitio:** https://urielcova.github.io/CLUES-Dashboard/

## Qué incluye
- Filtros múltiples (entidad, municipio, institución, nivel, calidad de coordenada) con número de unidades por opción, y una ruta del lugar elegido (país, entidad, municipio) en todas las vistas y exportación a CSV.
- Mapa con botón «Ver CLUES en esta zona», mapa base INEGI (Marco Geoestadístico: localidades, manzanas y calles al acercarse; países vecinos), capas extra de carreteras y caminos y de casetas de cobro sobre cualquier mapa base (Red Nacional de Caminos), sombreado fuera del filtro y «Encontrar CLUES más cercana». Los nombres se acomodan alrededor de los puntos y los grupos que se encimarían se juntan. «Cerca de mí» marca la unidad más cercana y se quita con su ✕ sin perder los filtros.
- Encabezado con los logotipos de las instituciones públicas (al pie en celular): un clic filtra por institución.
- **Recursos** (cierre 2025) en todo el tablero: panel «Con qué cuentan» en el Resumen (totales, tasas y comparación con el país), comparación por entidad o municipio de 15 recursos, filtros con deslizadores (camas, consultorios, quirófanos, médicos y enfermería desde un mínimo) y con o sin 27 servicios y equipos, cifras en popups y tarjetas, orden de la lista y columnas en el CSV.
- Ficha por unidad con su pestaña de recursos (desglose por especialidad) e indicaciones en Google Maps.
- Panel **Catálogo** para revisar y cargar un archivo nuevo (clic o arrastrar).
- Pestaña **Mapear** (también en la barra inferior del celular) para presentaciones con los filtros activos. Se organiza en cuatro pestañas: *Contenido* (mapas listos para empezar y qué se muestra), *Capas* (sobre qué), *Diseño* (cómo se ve) y *Descargar*; cada sección indica en su encabezado qué tiene activo. Se puede partir de un mapa listo o de «Ninguno» (en blanco), y «Volver al predeterminado» regresa a los valores de fábrica (con opción de deshacer). «Ver en grande» muestra la lámina completa, tal como se descarga, para acercarla y revisarla antes de exportar. Incluye formatos 16:9, 4:3, cuadrado, vertical y carta; concentración por municipio de unidades, hospitales o cualquier recurso (número total, según habitantes o derechohabientes, o por 1,000 km²; cuantiles / Jenks / intervalos iguales) o jurisdicciones sanitarias; 19 fuentes, tamaño y color del texto; paletas generales, institucionales, por padecimiento, aptas para daltonismo y personalizadas (con opción de invertir); tamaño (fijo o según un recurso, como las camas), color y forma de los puntos; establecimientos de interés; leyenda, mapa de ubicación, norte, escala y fuente. Capas de referencia (países vecinos, carreteras y caminos, casetas de cobro, ríos, zonas urbanas, localidades), contorno de jurisdicciones, áreas de cobertura por distancia y mapa de calor; logo propio; leyenda al lado o dentro del mapa con textos editables; encuadre manual (arrastrar y acercar). Descarga en PNG (hasta 3×) o SVG editable, o copia directa al portapapeles. También genera un ZIP con un mapa por entidad o por jurisdicción. La lámina se compone sola para que nada se encime ni se recorte: nombres con guía, escala y norte en la esquina libre, y panel que ajusta su altura.
- **Siempre empieza de fábrica**: los filtros y ajustes no se recuerdan entre visitas (solo se conserva un catálogo cargado por la persona). Las pestañas y secciones muestran con un número cuántos filtros o ajustes están activos (`src/exportar/cambios.js`).
- **Jurisdicciones**: cada una lleva un color que no se repite dentro de la entidad, las vecinas contrastan entre sí (también con daltonismo) y un número la relaciona con la leyenda (`colorearZonas` en `src/exportar/paletas.js`). A nivel nacional son más de 200, así que los colores sí se repiten, pero no entre vecinas.
- **Entidades que colindan**: al elegir varias, siempre se dibuja la línea que las separa, con el color del contorno del área.
- **Mapa de ubicación**: al filtrar entidades muestra su lugar en el país; al filtrar municipios, su lugar dentro de la entidad, con el nombre de esta.
- **Espacios de la lámina**: todas las separaciones entre título, mapa, leyenda, notas y logo salen de la tabla `ESPACIO` de `src/exportar/componer.js`; no se escriben distancias sueltas.
- A nivel país, el mapa interactivo usa un mapa base propio con los nombres en español (INEGI; países vecinos de OpenStreetMap, solo de referencia). Al acercarse aparecen las calles de OpenStreetMap.

## Archivos
| Ruta | Contenido |
|---|---|
| `src/main.jsx`, `src/App.jsx` | Punto de entrada y carga del catálogo (publicado o subido) |
| `src/Dashboard.jsx` | Tablero: filtros, resumen, mapa, lista y exportación |
| `src/mapa/` | Mapa Leaflet (`MapaClues.jsx`), capa de puntos en canvas y popups |
| `src/exportar/` | Pestaña «Mapear»: panel (`ExportarMapa.jsx`, `controles.jsx`), vista previa a pantalla completa (`VistaGrande.jsx`), composición (`componer.js`), paletas, clasificación y salida SVG |
| `src/componentes/` | Controles (`ui.jsx`), ficha de la unidad y panel de catálogo |
| `src/datos.js`, `src/util.js` | Lectura de los datos comprimidos y utilidades (distancias, horarios, CSV, IndexedDB) |
| `src/instituciones.jsx`, `src/estilos.js` | Instituciones, colores, logos y estilos propios |
| `src/recursos.js` | Recursos en Salud: lectura, definición de cada recurso y servicio, filtros y sumas |
| `src/catalogo.worker.js` | Procesador de catálogos nuevos (Web Worker) |
| `src/index.template.html` | Plantilla del cargador: descarga datos y código en paralelo; lo demás solo bajo demanda |
| `src/logos.json`, `src/estilos.css`, `tailwind.config.js` | Logotipos institucionales y estilos (Tailwind CSS 3) |
| `src/logos-vector.json` | Logotipos en vectores para fondos oscuros, tomados de la Cartilla Nacional de Salud 2026 |
| `datos/*.gz` | Catálogo, detalles, límites INEGI, referencia y lector de Excel (gzip binario) |
| `scripts/catalogo/procesar.mjs` | Publica un catálogo CLUES nuevo a partir del Excel de la DGIS (uso en el propio archivo) |
| `datos/recursos.json.gz`, `datos/recursos_detalle.json.gz` | Recursos por unidad: totales, equipo y servicios (el primero) y desglose por especialidad (el segundo, solo al abrir una ficha) |
| `scripts/recursos/codificar.py` | Genera los recursos a partir de los datos abiertos de la DGIS y comprueba los totales (criterios y uso en el propio archivo) |
| `scripts/recursos/equivalencias.csv` | Unidades que cambiaron de clave CLUES después del cierre 2025 (casi todas de Yucatán, al pasar a IMSS-Bienestar) |
| `datos/marco/` | Marco Geoestadístico 2025: localidades amanzanadas, localidades rurales puntuales, y por entidad AGEB (`ageb/NN`) y municipios detallados (`mun/NN`); se cargan solo al usarse |
| `scripts/marco/codificar.py` | Convierte los SHAPE del Marco Geoestadístico al formato del tablero (pasos en el propio archivo) |
| `scripts/marco/centros.py` | Corrige los centros de municipios que caen fuera de su territorio (posición de los nombres) |
| `datos/rnc/` | Red Nacional de Caminos 2026: red nacional ligera (`nacional`) y detalle por entidad con enlaces y caminos (`ent/NN`) y casetas de cobro (`casetas`) |
| `scripts/rnc/codificar.py` | Convierte el GeoPackage de la RNC al formato del tablero (liga de descarga y uso en el propio archivo) |
| `scripts/rnc/casetas.py` | Extrae las casetas de cobro y su tarifa por automóvil del mismo GeoPackage |
| `datos/paises.json.gz` | Países vecinos (OpenStreetMap), simplificados |
| `scripts/paises/codificar.py` | Genera los países vecinos (liga de descarga y uso en el propio archivo) |
| `datos/poblacion.json.gz` | Población y derechohabientes por entidad y municipio de la Encuesta Intercensal 2025, para las tasas |
| `src/tasas.js` | Cómo se calculan las tasas: unidades de medida, población de referencia y qué unidades cuentan |
| `scripts/poblacion/codificar.py` | Genera la población y los derechohabientes a partir de los datos abiertos de la Encuesta Intercensal 2025 (liga de descarga y uso en el propio archivo) |
| `scripts/logos/extraer.py` | Extrae esos logotipos de la portada de la Cartilla (uso en el propio archivo) |
| `scripts/build.mjs` | Compilación |
| `index.html`, `app.js`, `leaflet.js` | **Generados** por la compilación; GitHub Pages los publica desde la raíz |

La versión de un solo archivo (sin internet) se publica automáticamente en [Releases → ultima](https://github.com/urielcova/CLUES-Dashboard/releases/tag/ultima) en cada cambio a `main`.

## Compilar
Requiere Node.js 18 o posterior.

```bash
npm install
npm run build     # genera app.js, leaflet.js, index.html y dist/Dashboard_CLUES_archivo_unico.html
npm run serve     # http://localhost:8080
```

- Sube siempre `app.js`, `leaflet.js` e `index.html` junto con tus cambios en `src/` o `datos/`; GitHub Actions comprueba que estén al día.
- La versión de caché (`V` en `index.html`) se calcula sola a partir del contenido; ya no hay que cambiarla a mano.

## Tasas

| Qué se cuenta | Medida | Referencia internacional |
| --- | --- | --- |
| Todas las unidades | por cada 10 mil personas | OMS, densidad de establecimientos de salud (SARA) |
| Hospitales (tipo «de hospitalización») | por cada millón de personas | OCDE, Health Statistics |
| Camas de hospital, médicos, personal de enfermería | por cada mil personas | OCDE, Health Statistics |
| Tomógrafos, resonancias, mastógrafos, aceleradores lineales | por cada millón de personas | OCDE, Health Statistics |
| Consultorios | por cada mil personas | — |
| Quirófanos, cuidados intensivos, ambulancias, odontólogos y otro equipo | por cada 100 mil personas | — |

Las medidas se definen con la **población total**, que es la que sirve para comparar con otros países. Al elegir IMSS, ISSSTE o las tres instituciones Pemex, Defensa y Marina, también se pueden dividir entre sus **derechohabientes**; es una adaptación al sistema mexicano, no un indicador de la OCDE.

- Derechohabientes = población afiliada × porcentaje afiliado a la institución, Encuesta Intercensal 2025. Es lo que declara la población, no el padrón de cada instituto.
- IMSS: no se cuentan las unidades rurales, brigadas y móviles del antiguo programa IMSS-Bienestar, integrado al régimen ordinario del IMSS el 1 de julio de 2025 (unidades médicas rurales, hospitales rurales, brigadas, unidades móviles y centros rurales obstétricos), porque atienden sobre todo a personas sin seguridad social.
- ISSSTE: INEGI suma a los afiliados de institutos estatales (ISSEMYM, ISSSTESON…). Para contar también sus unidades, agrega «Servicios Médicos Estatales» al filtro.
- Pemex, Defensa y Marina: INEGI los reporta en un solo dato.
- La precisión (≈) de los derechohabientes se aproxima combinando los coeficientes de variación de los dos datos.

## Recursos: qué significan
- Los reportan solo las **instituciones públicas**: 21,621 de las 38,738 unidades. Las privadas y la Cruz Roja no están en el registro; por eso las tasas miden la oferta pública y no son directamente comparables con las nacionales de otros países, que incluyen al sector privado.
- Un dato que falta se muestra como «no reporta» o «s/d», nunca como cero. En el cierre 2025, 1,260 unidades no reportaron personal.
- **Camas** son las censables (hospitalización); urgencias, terapia intensiva y recuperación van como «no censables». **Médicos** son generales y especialistas en contacto con pacientes: no incluye odontólogos, personal en formación ni labores administrativas.
- Laboratorio clínico: el archivo sectorial no trae el dato del IMSS ni del ISSSTE, así que aparece «sin dato»; el de la Secretaría de Salud e IMSS-Bienestar se toma de su propia base.
- Los datos se enlazan por clave CLUES y no cambian al cargar un catálogo nuevo. De las unidades que cambiaron de clave, 165 se enlazaron por nombre y municipio.

## Fuentes
- DGIS, Catálogo CLUES (Secretaría de Salud), noviembre de 2026.
- DGIS, Recursos en Salud, sectorial y Secretaría de Salud, cierre 2025.
- INEGI, Marco Geoestadístico Integrado, Encuesta Intercensal 2025 (límites estatales y municipales, localidades y AGEB).
- INEGI, Encuesta Intercensal 2025, principales resultados (población en viviendas particulares habitadas; es una estimación, y se marcan con ≈ los municipios con coeficiente de variación de 15% o más) y población afiliada a servicios de salud.
- INEGI, SICT e IMT, Red Nacional de Caminos 2026 (carreteras, enlaces, caminos y casetas de cobro).
- Natural Earth (ríos y lagos a escala nacional).
- © colaboradores de OpenStreetMap, licencia ODbL (mapa de calles y países vecinos; estos últimos vía [geo-maps](https://github.com/simonepri/geo-maps)).

## Créditos
Proyecto personal e independiente, hecho a partir de fuentes abiertas. Creado por [urielcovaa](https://github.com/urielcova) (idea, dirección y revisión) y [Claude](https://claude.com/claude-code) (diseño y programación, inteligencia artificial de Anthropic). Los nombres del pie de página, `app.js` e `index.html` salen de `src/creditos.json`.

## Licencia
El código se publica con la licencia [PolyForm Noncommercial 1.0.0](LICENSE). Este resumen es solo una guía; lo que vale es el texto de la licencia.

- **Se puede** usar, copiar, modificar y compartir con fines no comerciales. Incluye el uso por instituciones de gobierno, de salud pública, educativas y de investigación pública, y por organizaciones de beneficencia.
- **Al compartirlo**, con o sin cambios, hay que incluir la licencia (o su liga) y las líneas «Required Notice» con el nombre del autor.
- **No se puede** usar con fines comerciales sin permiso. Para pedirlo, abre un [issue](https://github.com/urielcova/CLUES-Dashboard/issues).
- **Los mapas y tablas que descargues** se pueden usar en presentaciones, informes y publicaciones, citando las fuentes que aparecen en ellos.

La licencia no cubre lo que pertenece a otros: los datos de `datos/` conservan los términos de sus fuentes (DGIS, INEGI, SICT, IMT, Natural Earth y OpenStreetMap, ODbL); los nombres y logotipos son de sus instituciones y se usan solo para identificarlas; y React, Leaflet y Lucide conservan sus propias licencias (MIT, BSD-2-Clause e ISC). Este tablero es un proyecto personal, no una publicación oficial de esas instituciones.
