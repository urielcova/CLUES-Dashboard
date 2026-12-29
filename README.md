# Dashboard CLUES MX

Tablero interactivo del Catálogo de Clave Única de Establecimientos de Salud (CLUES, DGIS) con mapa OpenStreetMap: 38,526 unidades **en operación** de primer, segundo y tercer nivel de atención.

**Sitio:** https://urielcova.github.io/CLUES-Dashboard/

## Qué incluye
- Filtros múltiples (entidad, municipio, institución, nivel, calidad de coordenada) con número de unidades por opción, y una ruta del lugar elegido (país, entidad, municipio) en todas las vistas y exportación a CSV.
- Mapa con botón «Ver CLUES en esta zona», mapa base INEGI (Marco Geoestadístico: localidades, manzanas y calles al acercarse; países vecinos), capas extra de carreteras y caminos y de casetas de cobro sobre cualquier mapa base (Red Nacional de Caminos), sombreado fuera del filtro y «Encontrar CLUES más cercana».
- Ficha por unidad con indicaciones en Google Maps.
- Panel **Catálogo** para revisar y cargar un archivo nuevo (clic o arrastrar).
- Pestaña **Mapear** (también en la barra inferior del celular) para presentaciones con los filtros activos. Se organiza en cuatro pestañas: *Contenido* (mapas listos para empezar y qué se muestra), *Capas* (sobre qué), *Diseño* (cómo se ve) y *Descargar*; cada sección indica en su encabezado qué tiene activo. Incluye formatos 16:9, 4:3, cuadrado, vertical y carta; concentración de unidades por municipio (conteo, según habitantes o derechohabientes, o por 1,000 km²; cuantiles / Jenks / intervalos iguales) o jurisdicciones sanitarias; 19 fuentes, tamaño y color del texto; paletas generales, institucionales, por padecimiento, aptas para daltonismo y personalizadas (con opción de invertir); tamaño, color y forma de los puntos; establecimientos de interés; leyenda, mapa de ubicación, norte, escala y fuente. Capas de referencia (países vecinos, carreteras y caminos, casetas de cobro, ríos, zonas urbanas, localidades), contorno de jurisdicciones, áreas de cobertura por distancia y mapa de calor; logo propio; leyenda al lado o dentro del mapa con textos editables; encuadre manual (arrastrar y acercar). Descarga en PNG (hasta 3×) o SVG editable, o copia directa al portapapeles. También genera un ZIP con un mapa por entidad o por jurisdicción.

## Archivos
| Ruta | Contenido |
|---|---|
| `src/main.jsx`, `src/App.jsx` | Punto de entrada y carga del catálogo (publicado o subido) |
| `src/Dashboard.jsx` | Tablero: filtros, resumen, mapa, lista y exportación |
| `src/mapa/` | Mapa Leaflet (`MapaClues.jsx`), capa de puntos en canvas y popups |
| `src/exportar/` | Pestaña «Mapear»: panel (`ExportarMapa.jsx`, `controles.jsx`), composición (`componer.js`), paletas, clasificación y salida SVG |
| `src/componentes/` | Controles (`ui.jsx`), ficha de la unidad y panel de catálogo |
| `src/datos.js`, `src/util.js` | Lectura de los datos comprimidos y utilidades (distancias, horarios, CSV, IndexedDB) |
| `src/instituciones.jsx`, `src/estilos.js` | Instituciones, colores, logos y estilos propios |
| `src/catalogo.worker.js` | Procesador de catálogos nuevos (Web Worker) |
| `src/index.template.html` | Plantilla del cargador: descarga datos y código en paralelo; `detalles` y `xlsx` solo bajo demanda |
| `src/logos.json`, `src/estilos.css`, `tailwind.config.js` | Logotipos institucionales y estilos (Tailwind CSS 3) |
| `datos/*.gz` | Catálogo, detalles, límites INEGI, referencia y lector de Excel (gzip binario) |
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

Ambas medidas se definen con la **población total**, que es la que sirve para comparar con otros países. Al elegir IMSS, ISSSTE o las tres instituciones Pemex, Defensa y Marina, también se pueden dividir entre sus **derechohabientes**; es una adaptación al sistema mexicano, no un indicador de la OCDE.

- Derechohabientes = población afiliada × porcentaje afiliado a la institución, Encuesta Intercensal 2025. Es lo que declara la población, no el padrón de cada instituto.
- IMSS: no se cuentan las unidades del programa IMSS-Bienestar que el catálogo registra dentro del IMSS (unidades médicas rurales, hospitales rurales, brigadas, unidades móviles y centros rurales obstétricos), porque atienden sobre todo a personas sin seguridad social.
- ISSSTE: INEGI suma a los afiliados de institutos estatales (ISSEMYM, ISSSTESON…). Para contar también sus unidades, agrega «Servicios Médicos Estatales» al filtro.
- Pemex, Defensa y Marina: INEGI los reporta en un solo dato.
- La precisión (≈) de los derechohabientes se aproxima combinando los coeficientes de variación de los dos datos.

## Fuentes
- DGIS, Catálogo CLUES (Secretaría de Salud).
- INEGI, Marco Geoestadístico Integrado, Encuesta Intercensal 2025 (límites estatales y municipales, localidades y AGEB).
- INEGI, Encuesta Intercensal 2025, principales resultados (población en viviendas particulares habitadas; es una estimación, y se marcan con ≈ los municipios con coeficiente de variación de 15% o más) y población afiliada a servicios de salud.
- INEGI, SICT e IMT, Red Nacional de Caminos 2026 (carreteras, enlaces, caminos y casetas de cobro).
- Natural Earth (ríos y lagos a escala nacional).
- © colaboradores de OpenStreetMap, licencia ODbL (mapa de calles y países vecinos; estos últimos vía [geo-maps](https://github.com/simonepri/geo-maps)).
