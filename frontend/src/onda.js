// Onda de Material al tocar. Se pinta en una capa aparte del tamaño del control, así no toca lo que
// dibuja React ni recorta insignias.
const TOCABLES = "button, .btn, .navbar-links a, a.menu-item";

export default function activarOnda() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  addEventListener(
    "pointerdown",
    (e) => {
      const el = e.target.closest?.(TOCABLES);
      if (!el || el.disabled) return;
      const r = el.getBoundingClientRect();
      const capa = document.createElement("span");
      const circulo = document.createElement("i");
      const estilo = getComputedStyle(el);
      const lado = Math.hypot(r.width, r.height) * 2;
      capa.className = "onda";
      Object.assign(capa.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: estilo.borderRadius, color: estilo.color });
      Object.assign(circulo.style, { width: `${lado}px`, height: `${lado}px`, left: `${e.clientX - r.left - lado / 2}px`, top: `${e.clientY - r.top - lado / 2}px` });
      capa.append(circulo);
      document.body.append(capa);
      circulo.animate([{ transform: "scale(0)", opacity: 0.22 }, { transform: "scale(1)", opacity: 0 }], { duration: 450, easing: "ease-out" }).onfinish = () => capa.remove();
      setTimeout(() => capa.remove(), 600);
    },
    { passive: true },
  );
}
