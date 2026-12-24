type Vec3 = [number, number, number];

export type Gesture = "type" | "rest" | "lounge" | "wave" | "show" | "press" | "grumpy";

/** Onde o boneco pode estar: em pé na estante, no sofá ou na cadeira. */
export const SPOTS = {
  shelf: { at: [-0.85, -0.8], sit: false },
  sofa: { at: [-1.36, 0.1], sit: true },
  desk: { at: [0.9, -0.56], sit: true },
  /** De frente pro interruptor, com ele ao alcance da mão direita. */
  switch: { at: [-0.05, -0.92], sit: false },
  /** Logo depois da porta. */
  entrance: { at: [-0.37, -0.95], sit: false },
} satisfies Record<string, { at: [x: number, z: number]; sit: boolean }>;

export interface Station {
  /** id da seção no DOM; o hero é o ponto de partida. */
  id: string;
  pos: Vec3;
  look: Vec3;
  fov: number;
  /** Fração da tela que o assunto anda pra direita, abrindo espaço pro texto. */
  shift: number;
  /** Força do véu atrás do texto, de 0 a 1. */
  veil: number;
  /** Deslize da câmera enquanto a seção rola. */
  drift?: Vec3;
  spot: keyof typeof SPOTS;
  gesture: Gesture;
  /** Pra onde o boneco aponta, em radianos: PI/2 = mesa, 0 = janela. */
  facing: number;
}

/** Uma parada de câmera por seção, na ordem da página. */
export const STATIONS: Station[] = [
  { id: "hero", pos: [-0.9, 6.0, 9.6], look: [0, 1.0, 0], fov: 29, shift: 0.19, veil: 0.4, spot: "shelf", gesture: "wave", facing: 0.05 },
  { id: "about", pos: [0.75, 1.5, 0.6], look: [-0.85, 1.15, -0.8], fov: 42, shift: 0.22, veil: 1, spot: "shelf", gesture: "rest", facing: 0.85 },
  { id: "stack", pos: [0.75, 1.6, -0.75], look: [-1.9, 1.48, -0.56], fov: 38, shift: 0.21, veil: 1, spot: "shelf", gesture: "show", facing: 1.35 },
  { id: "experience", pos: [0.95, 1.45, 0.95], look: [-1.5, 0.95, -0.05], fov: 40, shift: 0.2, veil: 1, drift: [-0.25, -0.1, -0.5], spot: "sofa", gesture: "lounge", facing: Math.PI / 2 },
  { id: "projects", pos: [-0.5, 3.3, -0.55], look: [1.84, 1.08, -0.55], fov: 15.5, shift: 0, veil: 0, spot: "desk", gesture: "type", facing: Math.PI / 2 },
  { id: "contact", pos: [1.5, 5.4, 9.8], look: [0, 1.0, 0], fov: 29, shift: 0.2, veil: 1, spot: "desk", gesture: "wave", facing: 0.1 },
];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Posição na jornada: 0 = hero, 1 = about... Cada seção soma de 0 a 1 enquanto
 * seu topo sobe da base da tela até a altura do nav (onde o clique do menu para).
 */
export function journey(tops: number[], viewport: number): number {
  return tops.reduce((sum, top) => sum + clamp01((viewport - top) / (viewport - 80)), 0);
}

/** Quanto de uma seção mais alta que a tela já rolou, de 0 a 1. */
export function scrolled(top: number, height: number, viewport: number): number {
  return height > viewport ? clamp01(-top / (height - viewport)) : 0;
}

/** Item ativo de uma seção sticky com `count` passos. */
export function stepOf(progress: number, count: number): number {
  return Math.min(count - 1, Math.floor(progress * count));
}
