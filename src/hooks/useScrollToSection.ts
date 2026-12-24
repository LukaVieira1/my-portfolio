/** Rola até o meio do trecho `index` de uma seção sticky com `count` passos. */
export function scrollToStep(id: string, index: number, count: number) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY;
  const travel = el.offsetHeight - window.innerHeight;
  window.scrollTo({ top: top + ((index + 0.5) / count) * travel, behavior: "smooth" });
}

/** Seção pra onde um clique está levando; o escritório vai direto pra ela em vez de parar nas do caminho. */
export const jump: { id: string | null } = { id: null };

// rolar com a mão interrompe o salto na hora
for (const type of ["wheel", "touchmove"]) window.addEventListener(type, () => void (jump.id = null), { passive: true });

export function useScrollToSection() {
  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      jump.id = id;
      const navHeight = 80;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navHeight;

      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth",
      });
    }
  };

  return scrollToSection;
}
