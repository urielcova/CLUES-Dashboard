/** Configuración de Tailwind CSS 3 (colores institucionales y tipografía del tablero) */
module.exports = {
  content: ["./src/**/*.{js,jsx}", "!./src/catalogo.worker.js"],
  theme: {
    extend: {
      colors: { guinda: "#9F2241", guindaDark: "#6B1C35", dorado: "#BC955C", doradoOscuro: "#80602C", tinta: "#3B0F1D", fondo: "#F4F6F8" },
      fontFamily: { sans: ["Montserrat", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
