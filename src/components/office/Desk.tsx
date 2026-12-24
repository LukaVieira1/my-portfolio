import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Block, Rod, type Vec3 } from "./Block";
import { MAT, codeScreen, offScreen, projectWindow, ultrawideScreen } from "./kit";
import { SCREEN, WINDOW, dockAt, dockX, genie } from "./genie";
import { useTheme } from "../../contexts/ThemeContext";
import { coreStacksOf } from "../../lib/coreStack";
import { assert } from "../../lib/assert";
import type { IProject } from "../../types";

const TOP = 0.76;

/** Curva 1500R: as bordas vêm na direção de quem olha. */
function bend<T extends THREE.BufferGeometry>(geometry: T): T {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) ** 2 / 3);
  geometry.computeVertexNormals();
  return geometry;
}

function Laptop({ on, ...group }: { on?: boolean; position: Vec3; rotation: Vec3 }) {
  const body = on ? MAT.plastic : MAT.alu;
  return (
    <group {...group}>
      <Block s={[0.32, 0.014, 0.22]} r={0.006} m={body} />
      <mesh position={[0, 0.0085, -0.03]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.keycaps}>
        <planeGeometry args={[0.28, 0.105]} />
      </mesh>
      <group position={[0, 0.005, -0.108]} rotation={[-0.3, 0, 0]}>
        <Block s={[0.32, 0.21, 0.008]} r={0.004} position={[0, 0.105, 0]} m={body} />
        <mesh position={[0, 0.108, 0.0045]} material={on ? codeScreen : offScreen}>
          <planeGeometry args={[0.305, 0.19]} />
        </mesh>
      </group>
    </group>
  );
}

/** Braço articulado preso no fundo da mesa. */
function MonitorArm({ u, h, reach = 0 }: { u: number; h: number; reach?: number }) {
  return (
    <group position={[u, TOP, 0.1]}>
      <Rod a={0.018} h={h} position={[0, h / 2, 0]} m={MAT.black} />
      <Block s={[0.1, 0.02, 0.1]} position={[0, 0.01, 0]} m={MAT.black} />
      <Block s={[0.04, 0.04, 0.14 + reach]} position={[0, h, 0.05 + reach / 2]} m={MAT.black} />
    </group>
  );
}

function Pc() {
  return (
    <group position={[0.3, 0, 0.44]}>
      <Block s={[0.22, 0.45, 0.42]} position={[0, 0.235, 0]} r={0.008} m={MAT.black} />
      {[0.12, 0.24, 0.36].map((y) => (
        <mesh key={y} position={[0, y, 0.212]} material={MAT.redGlow}>
          <torusGeometry args={[0.044, 0.004, 6, 28]} />
        </mesh>
      ))}
    </group>
  );
}

function Mic() {
  return (
    <group position={[0.44, TOP, 0.33]}>
      {[0, 2.1, 4.2].map((a) => (
        <Rod key={a} a={0.004} h={0.11} position={[Math.sin(a) * 0.035, 0.04, Math.cos(a) * 0.035]} rotation={[Math.cos(a) * -0.7, 0, Math.sin(a) * 0.7]} m={MAT.black} />
      ))}
      <group position={[0, 0.14, 0]} rotation={[0.3, 0.5, -1.05]}>
        <Rod a={0.026} h={0.13} m={MAT.black} />
        <mesh rotation={[Math.PI / 2, 0, 0]} material={MAT.redGlow}>
          <torusGeometry args={[0.028, 0.004, 6, 24]} />
        </mesh>
      </group>
    </group>
  );
}

/** Coordenadas na parede leste: x = da esquerda pra direita, z = distância da parede. */
export function Desk() {
  return (
    <>
      <Block s={[2.66, 0.045, 0.69]} position={[1.41, TOP - 0.0225, 0.345]} r={0.004} m={MAT.joinery} />
      {[0.1025, 2.7175].map((u) => (
        <Block key={u} s={[0.045, TOP - 0.045, 0.69]} position={[u, (TOP - 0.045) / 2, 0.345]} m={MAT.joinery} />
      ))}
      <Block s={[2.57, 0.34, 0.02]} position={[1.41, 0.545, 0.2]} m={MAT.joineryDark} />
      <Pc />
      <Mic />

      {/* estação principal */}
      <Block s={[0.8, 0.004, 0.31]} position={[0.93, TOP + 0.002, 0.52]} m={MAT.pad} />
      <Block s={[0.31, 0.022, 0.12]} position={[0.86, TOP + 0.013, 0.53]} r={0.005} m={MAT.plastic} />
      <mesh position={[0.86, TOP + 0.0245, 0.53]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.keycaps}>
        <planeGeometry args={[0.3, 0.11]} />
      </mesh>
      <Block s={[0.062, 0.034, 0.105]} position={[1.16, TOP + 0.018, 0.53]} r={0.016} m={MAT.black} />
      <Block s={[0.58, 0.018, 0.26]} position={[0.89, TOP + 0.075, 0.24]} m={MAT.joineryDark} />
      {[0.609, 1.171].map((u) => (
        <Block key={u} s={[0.018, 0.066, 0.26]} position={[u, TOP + 0.033, 0.24]} m={MAT.joineryDark} />
      ))}
      <group position={[0.9, 0.97, 0.27]} rotation={[-0.22, 0, 0]}>
        <Block s={[0.38, 0.25, 0.01]} r={0.004} m={MAT.alu} />
        <mesh position={[0, 0.008, 0.0055]} material={offScreen}>
          <planeGeometry args={[0.365, 0.225]} />
        </mesh>
      </group>
      <Block s={[0.05, 0.025, 0.045]} position={[1.13, TOP + 0.097, 0.28]} r={0.012} m={MAT.white} />
      <MonitorArm u={0.55} h={0.42} />
      <Laptop position={[0.18, 1.06, 0.3]} rotation={[0.42, 0.35, 0.05]} />
      <MonitorArm u={0.24} h={0.26} reach={0.08} />
      <Laptop on position={[1.45, 0.99, 0.29]} rotation={[0.5, -0.25, -0.26]} />
      <MonitorArm u={1.42} h={0.18} reach={0.08} />
      <Block s={[0.12, 0.012, 0.2]} position={[0.17, TOP + 0.006, 0.42]} rotation={[0, 0.1, 0]} m={MAT.white} />

      {/* meio da mesa */}
      <Block s={[0.05, 0.02, 0.15]} position={[1.4, TOP + 0.01, 0.5]} r={0.008} m={MAT.white} />
      <mesh position={[1.65, TOP + 0.006, 0.46]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.white} castShadow>
        <torusGeometry args={[0.065, 0.005, 8, 40]} />
      </mesh>
      {[MAT.red, MAT.white, MAT.black, MAT.white, MAT.suede].map((m, i) => (
        <Block key={i} s={[0.24 - i * 0.008, 0.022, 0.18]} position={[1.86, TOP + 0.011 + i * 0.023, 0.2]} rotation={[0, i * 0.05 - 0.1, 0]} m={m} />
      ))}

      {/* segunda estação */}
      <Block s={[0.8, 0.004, 0.32]} position={[2.27, TOP + 0.002, 0.5]} m={MAT.pad} />
      <Block s={[0.43, 0.02, 0.13]} position={[2.26, TOP + 0.012, 0.44]} r={0.005} m={MAT.black} />
      <mesh position={[2.26, TOP + 0.0225, 0.44]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.keycaps}>
        <planeGeometry args={[0.41, 0.115]} />
      </mesh>
      <Block s={[0.062, 0.034, 0.105]} position={[2.56, TOP + 0.018, 0.56]} r={0.016} m={MAT.black} />
      <Block s={[0.54, 0.32, 0.03]} position={[2.29, 1.12, 0.2]} r={0.008} m={MAT.black} />
      <mesh position={[2.29, 1.125, 0.2165]} material={offScreen}>
        <planeGeometry args={[0.525, 0.295]} />
      </mesh>
      <Rod a={0.018} h={0.26} position={[2.29, 0.89, 0.17]} m={MAT.black} />
      <Block s={[0.22, 0.012, 0.18]} position={[2.29, TOP + 0.006, 0.18]} m={MAT.black} />
      <Laptop position={[2.6, TOP + 0.012, 0.2]} rotation={[0, -0.55, 0]} />
    </>
  );
}

const MINIMIZE = 0.5;
const RESTORE = 0.6;

/** Abre o projeto ativo enquanto o boneco trabalha; pra trocar, a janela desce pro Dock e a próxima sobe do ícone dela. */
function ProjectWindow({ projects, index, working }: { projects: IProject[]; index: number; working: MutableRefObject<boolean> }) {
  const { theme } = useTheme();
  const mesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null);
  const next = useRef<{ key: string; draw: () => THREE.MeshBasicMaterial } | null>(null);
  const drawn = useRef({ key: "", title: "", icon: 0 });
  const closed = useRef(1);
  const geometry = useMemo(() => new THREE.PlaneGeometry(WINDOW.w, WINDOW.h, 40, 32).translate(0, WINDOW.y, 0), []);
  const flat = useMemo(() => geometry.attributes.position.clone(), [geometry]);

  const project = projects[index];
  const { title, image: src } = project;
  assert(typeof src === "string" && src.length > 0, `missing image: ${title}`);
  const stacks = coreStacksOf(project).join(" · ");
  const tag = `${String(index + 1).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")}`;
  const key = `${title} ${theme}`;

  useEffect(() => {
    let stale = false;
    const image = new Image();
    image.src = src;
    // print que falhar só deixa a janela fechada; a legenda da seção continua na página
    Promise.all([image.decode(), document.fonts.ready]).then(
      () => {
        if (!stale) next.current = { key, draw: () => projectWindow({ title, tag, stacks, image }, theme) };
      },
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [key, src, title, tag, stacks, theme]);

  useFrame((_, delta) => {
    if (!mesh.current) return;

    // se só o tema mudou, a janela troca de cor aberta mesmo
    const same = drawn.current.title === title;
    if (next.current?.key === key && drawn.current.key !== key && (same || (closed.current === 1 && working.current))) {
      if (drawn.current.key) {
        mesh.current.material.map?.dispose();
        mesh.current.material.dispose();
      }
      mesh.current.material = next.current.draw();
      drawn.current = { key, title, icon: dockX(index, projects.length) };
      return; // o upload da textura come este frame; a animação começa no próximo
    }

    const open = working.current && same;
    const goal = open ? 0 : 1;
    if (closed.current === goal) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = still ? 1 : Math.min(delta, 1 / 30) / (open ? RESTORE : MINIMIZE);
    closed.current = THREE.MathUtils.clamp(closed.current + (open ? -step : step), 0, 1);

    const position = mesh.current.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const [x, y] = genie(flat.getX(i), flat.getY(i), closed.current, drawn.current.icon);
      position.setXYZ(i, x, y, x ** 2 / 3);
    }
    position.needsUpdate = true;
    mesh.current.visible = closed.current < 1;
  });

  return <mesh ref={mesh} name="window" geometry={geometry} position-z={0.0185} visible={false} frustumCulled={false} />;
}

/** `onPick` recebe o projeto cujo ícone do Dock foi clicado; o resto da tela deixa o clique passar. */
export function Ultrawide({ onPick, ...props }: { projects: IProject[]; index: number; working: MutableRefObject<boolean>; onPick?: (index: number) => void }) {
  const { theme } = useTheme();
  const titles = props.projects.map((p) => p.title).join("\n");
  const screen = useMemo(() => ultrawideScreen(theme, titles.split("\n")), [theme, titles]);
  const glass = useMemo(() => bend(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h, 40, 1)), []);
  const case_ = useMemo(() => bend(new THREE.BoxGeometry(0.825, 0.36, 0.03, 40, 1, 1)), []);
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || !e.uv) return;
    const index = dockAt((e.uv.x - 0.5) * SCREEN.w, (e.uv.y - 0.5) * SCREEN.h, props.projects.length);
    if (index < 0) return;
    e.stopPropagation();
    onPick(index);
  };
  return (
    <group position={[0.895, 1.235, 0.205]}>
      <mesh geometry={case_} material={MAT.black} castShadow />
      <mesh geometry={glass} material={screen} position={[0, 0, 0.0165]} onClick={pick} />
      <ProjectWindow {...props} />
      <Block s={[0.05, 0.045, 0.045]} position={[0, 0.2, 0]} r={0.01} m={MAT.black} />
    </group>
  );
}
