/* Lugar de los nombres en el mapa interactivo: no pisan otros nombres, puntos, grupos ni controles, y no quedan
   cortados en la orilla. Coordenadas del contenedor del mapa; las cajas son [x0, y0, x1, y1]. */
const LADOS = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];

export function colocador(map, puntos) {
  const { x: W, y: H } = map.getSize();
  const cajas = puntos?.obstaculos?.() || [];
  const cont = map.getContainer(), o = cont.getBoundingClientRect();
  const controles = [...cont.querySelectorAll(".leaflet-control"), ...[...(cont.parentElement?.parentElement || cont).querySelectorAll("button,[data-tapa]")].filter((b) => !cont.contains(b))];
  for (const e of controles) {
    const r = e.getBoundingClientRect();
    if (r.width && r.right > o.left && r.left < o.right && r.bottom > o.top && r.top < o.bottom) cajas.push([r.left - o.left - 3, r.top - o.top - 3, r.right - o.left + 3, r.bottom - o.top + 3]);
  }
  const libre = (r) => {
    const toca = r[2] > 0 && r[0] < W && r[3] > 0 && r[1] < H;
    if (toca && (r[0] < 3 || r[1] < 3 || r[2] > W - 3 || r[3] > H - 3)) return false;
    for (const q of cajas) if (r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) return false;
    return true;
  };
  return {
    libre,
    ocupar: (r) => cajas.push(r),
    /* Centro libre más cercano a (x, y) para un nombre de w × h, a lo más a «lejos» píxeles; o null */
    lugar(x, y, w, h, lejos = 24) {
      for (let d = 0; d <= lejos; d += 8)
        for (const [i, [a, b]] of LADOS.entries()) {
          if (!d !== !i) continue;
          const cx = x + a * (d + (b ? w / 4 : w / 2)), cy = y + b * (d + h / 4), r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          if (libre(r)) { cajas.push(r); return [cx, cy]; }
        }
      return null;
    },
  };
}
