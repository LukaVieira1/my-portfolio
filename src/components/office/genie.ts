/** Tela do ultrawide e janela do projeto, em metros, com o centro da tela na origem. */
export const SCREEN = { w: 0.8, h: 0.335 };
export const WINDOW = { w: 0.785, h: 0.272, y: 0.025 };
/** Dock no rodapé da tela: centro vertical, lado e passo dos ícones. */
export const DOCK = { y: -0.143, icon: 0.024, step: 0.031 };

export const dockX = (index: number, count: number) => (index - (count - 1) / 2) * DOCK.step;

/** Ícone do Dock sob um ponto da tela, ou -1. */
export function dockAt(x: number, y: number, count: number): number {
  const index = Math.round(x / DOCK.step + (count - 1) / 2);
  return Math.abs(y - DOCK.y) < DOCK.step / 2 && index >= 0 && index < count ? index : -1;
}

const smooth = (a: number, b: number, n: number) => {
  const t = Math.min(1, Math.max(0, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Efeito gênio do macOS para um ponto da janela. `p` vai de 0 (aberta) a 1 (no Dock):
 * primeiro a base afunila até o ícone, depois a janela escorre pelo funil.
 */
export function genie(x: number, y: number, p: number, iconX: number): [x: number, y: number] {
  const top = WINDOW.y + WINDOW.h / 2;
  const pinch = smooth(0, 0.5, p);
  const slide = smooth(0.2, 1, p);
  const down = Math.max(DOCK.y, y - slide * (top - DOCK.y));
  const neck = DOCK.icon / WINDOW.w;
  const funnel = neck + (1 - neck) * smooth(DOCK.y, top, down);
  const width = 1 + (funnel - 1) * pinch;
  return [(iconX * (1 - width)) / (1 - neck) + x * width, down];
}
