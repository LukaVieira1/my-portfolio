import * as THREE from "three";
import { assert } from "../../lib/assert";
import { DOCK, SCREEN, WINDOW, dockX } from "./genie";

/** Medidas do scan LiDAR, em metros. Centro do piso = origem; mesa em +x, sofá em -x, janela em +z. */
export const ROOM = { w: 4.093, d: 2.887, h: 2.78 };

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvasTexture(w: number, h: number, draw: Draw, srgb = true) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  assert(ctx != null, "2d context unavailable");
  draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** PRNG com seed: o quarto sai igual em todo load. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const std = (color: string, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** Camurça: o brilho aveludado aparece de raspão, nas curvas. */
const velvet = (color: string, sheen: string) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.95,
    sheen: 0.3,
    sheenRoughness: 0.45,
    sheenColor: sheen,
    bumpMap: suedeNap,
    bumpScale: 0.5,
  });

const repeat = <T extends THREE.Texture>(texture: T, x: number, y = x) => {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(x, y);
  return texture;
};

/** Ruído em várias escalas, sem emenda ao repetir. Cinza médio = plano. */
const grain = (size: number, seed: number, octaves: [cells: number, alpha: number][]) =>
  canvasTexture(
    size,
    size,
    (c) => {
      const rnd = seeded(seed);
      c.fillStyle = "#808080";
      c.fillRect(0, 0, size, size);
      for (const [cells, alpha] of octaves) {
        const small = document.createElement("canvas");
        // uma célula a mais de cada lado, repetida, pra interpolação fechar na borda
        small.width = small.height = cells + 2;
        const s = small.getContext("2d");
        assert(s != null, "2d context unavailable");
        const noise = Array.from({ length: cells * cells }, () => Math.floor(rnd() * 256));
        for (let y = 0; y < cells + 2; y++)
          for (let x = 0; x < cells + 2; x++) {
            const g = noise[((y + cells - 1) % cells) * cells + ((x + cells - 1) % cells)];
            s.fillStyle = `rgb(${g},${g},${g})`;
            s.fillRect(x, y, 1, 1);
          }
        c.globalAlpha = alpha;
        const cell = size / cells;
        c.drawImage(small, -cell, -cell, size + 2 * cell, size + 2 * cell);
      }
    },
    false,
  );

const TILE = 0.605;
/** Três por três peças de porcelanato: cada uma com um tom e veios sutis; o rejunte afunda no relevo. */
const TILES = 3;
const floorArt = (color: boolean) => {
  const t = repeat(
    canvasTexture(
      1536,
      1536,
      (c, w) => {
        const rnd = seeded(5);
        const cell = w / TILES;
        c.fillStyle = color ? "#8d8577" : "#4a4a4a";
        c.fillRect(0, 0, w, w);
        for (let i = 0; i < TILES * TILES; i++) {
          const x = (i % TILES) * cell + 2;
          const y = Math.floor(i / TILES) * cell + 2;
          const tone = rnd() * 7;
          c.save();
          c.beginPath();
          c.roundRect(x, y, cell - 4, cell - 4, 3);
          c.clip();
          c.fillStyle = color ? `rgb(${224 + tone},${213 + tone},${192 + tone})` : "#808080";
          c.fillRect(x, y, cell, cell);
          for (let k = 0; color && k < 26; k++) {
            c.strokeStyle = `rgba(${rnd() > 0.5 ? "255,250,240" : "165,148,124"},${0.02 + rnd() * 0.04})`;
            c.lineWidth = 4 + rnd() * 26;
            c.beginPath();
            const [px, py] = [x + rnd() * cell, y + rnd() * cell];
            c.moveTo(px, py);
            c.bezierCurveTo(px + rnd() * 160, py + rnd() * 90, px + rnd() * 260, py - rnd() * 90, px + rnd() * 400, py + rnd() * 160);
            c.stroke();
          }
          c.restore();
        }
      },
      color,
    ),
    ROOM.w / TILE / TILES,
    ROOM.d / TILE / TILES,
  );
  t.offset.set(-0.68 / TILE / TILES, -0.225 / TILE / TILES);
  return t;
};

/** Papel de parede texturizado atrás da estante: fibras verticais em relevo. */
const bark = repeat(
  canvasTexture(
    1024,
    1024,
    (c, w, h) => {
      const rnd = seeded(7);
      c.fillStyle = "#777";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        const v = rnd() > 0.5 ? 210 : 25;
        c.strokeStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.4})`;
        c.lineWidth = 1 + rnd() * 5;
        const x0 = rnd() * w;
        const y0 = rnd() * h;
        const path = Array.from({ length: 8 }, () => [(rnd() - 0.5) * 18, 14 + rnd() * 30]);
        // desenha também deslocado pra fechar a emenda
        for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, -h]]) {
          let [x, y] = [x0 + dx, y0 + dy];
          c.beginPath();
          c.moveTo(x, y);
          for (const [px, py] of path) c.lineTo((x += px), (y += py));
          c.stroke();
        }
      }
    },
    false,
  ),
  0.8,
);

const plaster = repeat(grain(512, 3, [[6, 0.35], [40, 0.3], [170, 0.35]]), 1.2);
const suedeNap = repeat(grain(512, 9, [[5, 0.6], [14, 0.45], [120, 0.35], [256, 0.3]]), 2.2);
const pores = repeat(grain(256, 13, [[30, 0.4], [128, 0.5]]), 6);
const leafArt = canvasTexture(128, 128, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#a9c04a");
  g.addColorStop(1, "#cfdc7c");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "rgba(240,245,190,0.75)";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(w / 2, 0);
  c.lineTo(w / 2, h);
  c.stroke();
  c.lineWidth = 1;
  for (let i = 1; i < 7; i++)
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(w / 2, i * 16);
      c.quadraticCurveTo(w / 2 + side * 30, i * 16 + 4, w / 2 + side * 60, i * 16 + 26);
      c.stroke();
    }
});

const keycaps = canvasTexture(512, 192, (c, w, h) => {
  c.fillStyle = "#15171a";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#3a3e44";
  for (let r = 0; r < 5; r++)
    for (let k = 0; k < 15; k++) c.fillRect(6 + k * 33.5, 6 + r * 37, 28, 31);
  c.fillStyle = "#e86a33";
  c.fillRect(6, 6, 28, 31);
});

export const MAT = {
  wall: std("#e9e2d6", 0.95, 0, { bumpMap: plaster, bumpScale: 0.6 }),
  shell: std("#c9cdd1", 0.9),
  floor: new THREE.MeshStandardMaterial({ map: floorArt(true), bumpMap: floorArt(false), bumpScale: 1.5, roughness: 0.3 }),
  bark: new THREE.MeshStandardMaterial({
    color: "#5a5654",
    roughness: 0.85,
    bumpMap: bark,
    bumpScale: 5,
  }),
  joinery: std("#4a4d52", 0.55, 0, { bumpMap: pores, bumpScale: 0.15 }),
  joineryDark: std("#33373c", 0.7),
  mahogany: std("#561d13", 0.42),
  frameWood: std("#3a1511", 0.5),
  suede: velvet("#8c5444", "#d09a88"),
  suedeDark: velvet("#824b3c", "#c89080"),
  black: std("#17191c", 0.55),
  plastic: std("#26292d", 0.5),
  pad: std("#101113", 0.95),
  leather: std("#17181a", 0.45, 0, { bumpMap: pores, bumpScale: 0.5 }),
  mesh: new THREE.MeshStandardMaterial({
    color: "#1a1c1f",
    roughness: 0.9,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  }),
  chrome: std("#c9ccd0", 0.18, 1),
  alu: std("#8d9196", 0.35, 0.8),
  white: std("#f1efea", 0.45),
  keycaps: new THREE.MeshStandardMaterial({ map: keycaps, roughness: 0.7 }),
  red: std("#c22026", 0.55),
  wood: std("#b9773a", 0.6),
  gold: std("#8a7550", 0.5, 0.3),
  pot: std("#8a3f24", 0.8),
  leaf: new THREE.MeshStandardMaterial({
    color: "#c2cc5c",
    map: leafArt,
    roughness: 0.5,
    side: THREE.DoubleSide,
  }),
  shadowOnly: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  redGlow: new THREE.MeshBasicMaterial({ color: "#ff3b22", toneMapped: false }),
  lamp: new THREE.MeshBasicMaterial({ color: "#ffe2b8", toneMapped: false }),
};

function drawCode(c: CanvasRenderingContext2D, x: number, y: number, w: number, rows: number, step: number, seed: number) {
  const rnd = seeded(seed);
  const palette = ["#e86a33", "#7fb4d6", "#9aa8b5", "#c7d36f", "#edf1f5"];
  for (let r = 0; r < rows; r++) {
    let cx = x + Math.floor(rnd() * 4) * step;
    while (cx < x + w * (0.3 + rnd() * 0.5)) {
      const len = step * (1 + rnd() * 5);
      c.fillStyle = palette[Math.floor(rnd() * palette.length)];
      c.fillRect(cx, y + r * step * 1.5, Math.min(len, x + w - cx), step * 0.55);
      cx += len + step * 0.7;
    }
  }
}

const screen = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false });

export const codeScreen = screen(
  canvasTexture(512, 320, (c, w, h) => {
    c.fillStyle = "#121a2b";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#1b2740";
    c.fillRect(0, 0, w * 0.2, h);
    drawCode(c, w * 0.24, 20, w * 0.7, 21, 9, 3);
  }),
);
export const offScreen = std("#0b0d11", 0.12);

const ICONS = ["#e86a33", "#7a4fd0", "#2f6fb7", "#1f9d8a", "#d64562", "#c79a2b", "#57ab5a", "#64748b"];

/** Ultrawide: editor à esquerda, este portfólio à direita e um Dock com um ícone por projeto. */
export function ultrawideScreen(theme: "dark" | "light", titles: string[]) {
  const dark = theme === "dark";
  return screen(
    canvasTexture(2048, 880, (c, w, h) => {
      c.fillStyle = dark ? "#0f1419" : "#e9eef2";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#171d24";
      c.fillRect(0, 0, w * 0.4, h);
      drawCode(c, 50, 50, w * 0.36, 32, 16, 11);
      c.fillStyle = dark ? "#e86a33" : "#c73e1d";
      c.font = "500 30px 'IBM Plex Mono', monospace";
      c.fillText("luka-vieira.dev", w * 0.45, 90);
      c.fillRect(w * 0.45, h - 170, 150, 8);
      c.fillStyle = dark ? "#edf1f5" : "#1a2332";
      c.font = "800 170px Syne, sans-serif";
      c.fillText("Luka", w * 0.445, h - 420);
      c.fillText("Vieira.", w * 0.445, h - 250);

      const px = w / SCREEN.w;
      const icon = DOCK.icon * px;
      const cy = h / 2 - DOCK.y * px;
      const shelf = (titles.length * DOCK.step + 0.008) * px;
      c.fillStyle = dark ? "rgba(70,84,99,0.95)" : "rgba(255,255,255,0.95)";
      c.beginPath();
      c.roundRect((w - shelf) / 2, cy - icon * 0.66, shelf, icon * 1.32, icon * 0.36);
      c.fill();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `800 ${icon * 0.55}px Syne, sans-serif`;
      titles.forEach((title, i) => {
        const cx = w / 2 + dockX(i, titles.length) * px;
        c.fillStyle = ICONS[i % ICONS.length];
        c.beginPath();
        c.roundRect(cx - icon / 2, cy - icon / 2, icon, icon, icon * 0.26);
        c.fill();
        c.fillStyle = "#ffffff";
        c.fillText(title[0], cx, cy + 2);
      });
    }),
  );
}

/** Janela aberta no ultrawide: ficha à esquerda, print à direita. */
export function projectWindow(
  { title, tag, stacks, image }: { title: string; tag: string; stacks: string; image: HTMLImageElement },
  theme: "dark" | "light",
) {
  const dark = theme === "dark";
  return screen(
    canvasTexture(1920, Math.round((1920 * WINDOW.h) / WINDOW.w), (c, w, h) => {
      const bar = 44;
      const split = w * 0.33;
      c.fillStyle = dark ? "#171d24" : "#f4f7f9";
      c.fillRect(0, 0, w, h);
      c.fillStyle = dark ? "#24303c" : "#d5dde5";
      c.fillRect(0, 0, w, bar);
      ["#e5534b", "#e0a33a", "#57ab5a"].forEach((color, i) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(28 + i * 30, bar / 2, 9, 0, Math.PI * 2);
        c.fill();
      });

      const text = split - 100;
      c.fillStyle = dark ? "#e86a33" : "#c73e1d";
      c.font = "500 28px 'IBM Plex Mono', monospace";
      c.fillText(tag, 50, h * 0.36, text);
      c.fillText(stacks, 50, h * 0.67, text);
      c.fillStyle = dark ? "#edf1f5" : "#1a2332";
      let size = 100;
      do c.font = `800 ${(size -= 4)}px Syne, sans-serif`;
      while (c.measureText(title).width > text && size > 40);
      c.fillText(title, 50, h * 0.54, text);

      // paisagem preenche a área a partir do topo; retrato (app mobile) aparece inteiro
      const [aw, ah] = [w - split, h - bar];
      const { naturalWidth: iw, naturalHeight: ih } = image;
      const scale = iw > ih ? Math.max(aw / iw, ah / ih) : Math.min(aw / iw, ah / ih);
      const [dw, dh] = [iw * scale, ih * scale];
      c.fillStyle = dark ? "#0f1419" : "#d5dde5";
      c.fillRect(split, bar, aw, ah);
      c.beginPath();
      c.rect(split, bar, aw, ah);
      c.clip();
      c.drawImage(image, split + (aw - dw) / 2, bar, dw, dh);
    }),
  );
}

/** Lombada de livro com o texto de baixo pra cima. */
export function spine(text: string, bg: string, fg: string) {
  return new THREE.MeshStandardMaterial({
    roughness: 0.6,
    map: canvasTexture(96, 512, (c, w, h) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = fg;
      c.fillRect(0, 30, w, 5);
      c.fillRect(0, h - 35, w, 5);
      c.translate(w / 2, h / 2);
      c.rotate(-Math.PI / 2);
      c.font = "700 62px 'Helvetica Neue', Arial, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 0, 4, h - 90);
    }),
  });
}
