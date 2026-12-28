# Dashboard CLUES MX

Tablero interactivo del Catálogo de Clave Única de Establecimientos de Salud (CLUES, DGIS) con mapa OpenStreetMap: 38,526 unidades **en operación** de primer, segundo y tercer nivel de atención.

**Sitio:** https://urielcova.github.io/CLUES-Dashboard/

## Qué incluye
- Filtros múltiples (entidad, municipio, institución, nivel, calidad de coordenada) y exportación a CSV.
- Mapa con botón «Ver CLUES en esta zona», mapa base INEGI (Marco Geoestadístico: localidades, manzanas y calles al acercarse; Red Nacional de Caminos: carreteras y caminos con grosor por tipo), sombreado fuera del filtro y «Encontrar CLUES más cercana».
- Ficha por unidad con indicaciones en Google Maps.
- Panel **Catálogo** para revisar y cargar un archivo nuevo (clic o arrastrar).
- Pestaña **Mapear** (también en la barra inferior del celular) para presentaciones con los filtros activos: formatos 16:9, 4:3, cuadrado, vertical y carta; concentración de unidades por municipio (conteo o densidad, cuantiles / Jenks / intervalos iguales) o jurisdicciones sanitarias; 19 fuentes, tamaño y color del texto; paletas generales, institucionales, por padecimiento, aptas para daltonismo y personalizadas (con opción de invertir); tamaño, color y forma de los puntos; establecimientos de interés numerados; leyenda, mapa de ubicación, norte, escala y fuente. Capas de referencia (carreteras, ríos, zonas urbanas, localidades), contorno de jurisdicciones, áreas de cobertura por distancia y mapa de calor; logo propio; leyenda al lado o dentro del mapa con textos editables; encuadre manual (arrastrar y acercar). Descarga en PNG (hasta 3×) o SVG editable, o copia directa al portapapeles. También genera un ZIP con un mapa por entidad o por jurisdicción.

## Archivos
| Ruta | Contenido |
|---|---|
| `src/main.jsx`, `src/App.jsx` | Punto de entrada y carga del catálogo (publicado o subido) |
| `src/Dashboard.jsx` | Tablero: filtros, resumen, mapa, lista y exportación |
| `src/mapa/` | Mapa Leaflet (`MapaClues.jsx`), capa de puntos en canvas y popups |
| `src/exportar/` | Pestaña «Exportar mapa»: composición (`componer.js`), paletas, clasificación y salida SVG |
| `src/componentes/` | Controles (`ui.jsx`), ficha de la unidad y panel de catálogo |
| `src/datos.js`, `src/util.js` | Lectura de los datos comprimidos y utilidades (distancias, horarios, CSV, IndexedDB) |
| `src/instituciones.jsx`, `src/estilos.js` | Instituciones, colores, logos y estilos propios |
| `src/catalogo.worker.js` | Procesador de catálogos nuevos (Web Worker) |
| `src/index.template.html` | Plantilla del cargador: descarga datos y código en paralelo; `detalles` y `xlsx` solo bajo demanda |
| `src/logos.json`, `src/estilos.css`, `tailwind.config.js` | Logotipos institucionales y estilos (Tailwind CSS 3) |
| `datos/*.gz` | Catálogo, detalles, límites INEGI, referencia y lector de Excel (gzip binario) |
| `datos/marco/` | Marco Geoestadístico 2025: localidades amanzanadas, localidades rurales puntuales, y por entidad AGEB (`ageb/NN`) y municipios detallados (`mun/NN`); se cargan solo al usarse |
| `scripts/marco/codificar.py` | Convierte los SHAPE del Marco Geoestadístico al formato del tablero (pasos en el propio archivo) |
| `datos/rnc/` | Red Nacional de Caminos 2026: red nacional ligera (`nacional`) y detalle por entidad con enlaces y caminos (`ent/NN`) |
| `scripts/rnc/codificar.py` | Convierte el GeoPackage de la RNC al formato del tablero (liga de descarga y uso en el propio archivo) |
| `datos/poblacion.json.gz` | Población municipal del Censo 2020, para las tasas por 10 mil habitantes (los municipios creados después se reconstruyen por localidad) |
| `scripts/poblacion/codificar.py` | Genera la población municipal a partir del ITER 2020 (liga de descarga y uso en el propio archivo) |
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

## Fuentes
- DGIS, Catálogo CLUES (Secretaría de Salud).
- INEGI, Marco Geoestadístico Integrado, Encuesta Intercensal 2025 (límites estatales y municipales, localidades y AGEB).
- INEGI, Censo de Población y Vivienda 2020 (población municipal).
- INEGI, SICT e IMT, Red Nacional de Caminos 2026 (carreteras, enlaces y caminos).
- Natural Earth (ríos y lagos a escala nacional).
- © colaboradores de OpenStreetMap; CARTO.
