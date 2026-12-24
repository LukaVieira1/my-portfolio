import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Html, PerformanceMonitor } from "@react-three/drei";
import { useTranslation } from "react-i18next";
import * as THREE from "three";
import { useTheme } from "../../contexts/ThemeContext";
import { jump, scrollToStep, useScrollToSection } from "../../hooks/useScrollToSection";
import { Avatar } from "./Avatar";
import type { Vec3 } from "./Block";
import { Chair } from "./Chair";
import { Desk, Ultrawide } from "./Desk";
import { ROOM } from "./kit";
import light from "./lightmap.json";
import { lightUp, unwrap } from "./lightmap";
import { lightSwitch } from "../../lib/lightSwitch";
import { Books, Lounge } from "./Lounge";
import { OnWall, Shell } from "./Shell";
import { SPOTS, STATIONS, journey, scrolled, stepOf } from "./stations";
import type { IProject } from "../../types";

const { damp, lerp, smoothstep } = THREE.MathUtils;
const PROJECTS = STATIONS.findIndex((s) => s.id === "projects");

const UP = new THREE.Vector3(0, 1, 0);
/** De onde a câmera acompanha o boneco indo até o interruptor. */
const FOLLOW = { eye: new THREE.Vector3(1.5, 1.6, 0.45), height: 1.2, fov: 42 };
/** Abertura: de perto e de frente pra porta, por onde ele entra. */
const INTRO = { eye: new THREE.Vector3(0.35, 1.65, 3.5), look: new THREE.Vector3(-0.3, 1.15, -1.3), fov: 40 };
/** Segundos que a câmera leva pra soltar a abertura e recuar. */
const PULL_BACK = 2;
/** Os textos só entram com a câmera quase no lugar (ms), senão passam por cima do quarto. */
const TEXT_AFTER = 1200;
/** Se o quarto demorar mais que isso (ms), os textos não esperam por ele. */
const PATIENCE = 3000;
const POSES = STATIONS.map(({ pos, look, drift = [0, 0, 0] }) => ({
  eye: new THREE.Vector3(...pos),
  look: new THREE.Vector3(...look),
  drift: new THREE.Vector3(...drift),
}));

/** Lê o scroll do DOM, move a câmera e publica --veil / --between pro véu do CSS. */
function Rig({ steps, intro, onStation, onHeading, onStep }: { steps: number; intro: boolean; onStation: (i: number) => void; onHeading: (i: number) => void; onStep: (i: number) => void }) {
  const root = useThree((s) => s.gl.domElement);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const turn = useMemo(() => new THREE.Quaternion(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const page = useRef({ y: 0, still: 0 });
  const now = useRef({ fov: STATIONS[0].fov, shift: intro ? 0 : STATIONS[0].shift, spread: intro ? 0 : 1, since: intro ? 0 : Infinity, first: true });

  // prioridade negativa: roda antes das etiquetas, que senão ficam um frame atrás da câmera
  useFrame(({ camera, size, pointer }, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    const rects = STATIONS.slice(1).map((s) => document.getElementById(s.id)?.getBoundingClientRect());
    const vh = window.innerHeight;
    const s = journey(rects.map((r) => r?.top ?? Infinity), vh);
    // o salto acaba quando a página para
    page.current.still = jump.id && window.scrollY === page.current.y ? page.current.still + delta : 0;
    page.current.y = window.scrollY;
    if (page.current.still > 0.3) jump.id = null;
    const target = STATIONS.findIndex((x) => x.id === jump.id);
    // onde a cena deve estar: a rolagem, ou direto o destino do clique
    const goal = target < 0 ? s : target;
    onHeading(Math.round(goal));
    // navegar pelo menu vale mais que assistir à troca de luz
    const busy = jump.id ? null : lightSwitch.focus;
    const stop = STATIONS[Math.round(goal)];
    // de fora do quarto já dá pra ver ele indo e voltando: a câmera fica onde está
    const focus = stop.pos[2] > ROOM.d / 2 ? null : busy;
    const wide = size.width > size.height;
    // no celular o texto fica por cima do quarto: some enquanto ele cuida da luz
    const alone = busy !== null && !wide && stop.veil > 0.4;
    STATIONS.forEach((x, k) => document.getElementById(x.id)?.classList.toggle("passing", alone || (target >= 0 && k !== target)));

    const i = Math.min(Math.floor(goal), STATIONS.length - 2);
    const t = smoothstep(goal - i, 0, 1);
    const from = STATIONS[i];
    const to = STATIONS[i + 1];

    eye.lerpVectors(POSES[i].eye, POSES[i + 1].eye, t);
    // interpola o alvo, não a rotação: a câmera nunca olha pra fora do quarto no caminho
    look.lerpVectors(POSES[i].look, POSES[i + 1].look, t);
    if (focus) {
      eye.copy(FOLLOW.eye);
      look.set(focus.x, FOLLOW.height, focus.z);
    }
    if (intro) {
      eye.copy(INTRO.eye);
      look.copy(INTRO.look);
    }
    turn.setFromRotationMatrix(matrix.lookAt(eye, look, UP));
    const here = rects[i - 1];
    if (here && !focus) eye.addScaledVector(POSES[i].drift, scrolled(here.top, here.height, vh) * (1 - t));

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    now.current.since = intro ? 0 : now.current.since + delta;
    const speed = now.current.first || still ? 1e4 : 5 * smoothstep(intro ? PULL_BACK : now.current.since, 0, PULL_BACK);
    now.current.first = false;
    if (!still) {
      const far = eye.y > 2.5 ? 0.35 : 0.05;
      eye.x += pointer.x * far;
      eye.y += pointer.y * far * 0.5;
    }

    cam.position.set(
      damp(cam.position.x, eye.x, speed, delta),
      damp(cam.position.y, eye.y, speed, delta),
      damp(cam.position.z, eye.z, speed, delta),
    );
    cam.quaternion.slerp(turn, 1 - Math.exp(-speed * delta));
    now.current.fov = damp(now.current.fov, intro ? INTRO.fov : focus ? FOLLOW.fov : lerp(from.fov, to.fov, t), speed, delta);
    now.current.shift = damp(now.current.shift, intro ? 0 : lerp(from.shift, to.shift, t), speed, delta);
    now.current.spread = damp(now.current.spread, intro ? 0 : 1, speed, delta);

    // retrato: abre o fov pra caber a mesma largura e sobe o assunto em vez de empurrar pro lado.
    // na abertura não: a porta enche a tela em pé
    const aspect = size.width / size.height;
    const half = Math.tan((now.current.fov * Math.PI) / 360) * lerp(1, Math.max(1, 1.15 / aspect), now.current.spread);
    cam.fov = (Math.atan(half) * 360) / Math.PI;
    cam.setViewOffset(
      size.width,
      size.height,
      wide ? -now.current.shift * size.width : 0,
      wide ? 0 : 0.15 * now.current.spread * size.height,
      size.width,
      size.height,
    );

    const layer = root.closest<HTMLElement>("[data-office]");
    layer?.style.setProperty("--veil", (alone ? 0 : lerp(from.veil, to.veil, t) * smoothstep(now.current.since, 0, PULL_BACK)).toFixed(3));
    layer?.style.setProperty("--between", (Math.abs(s - Math.round(s)) * 2).toFixed(3));
    onStation(Math.round(s));
    const projects = rects[PROJECTS - 1];
    if (projects) onStep(stepOf(scrolled(projects.top, projects.height, vh), steps));
  }, -1);
  return null;
}

/** Objeto clicável que leva à seção; no hero ganha uma etiqueta (botão de verdade, acessível por teclado). */
function Hotspot({ id, label, at, show, onClick, children }: { id: string; label: string; at: Vec3; show: boolean; onClick?: () => void; children?: ReactNode }) {
  const go = useScrollToSection();
  const cursor = (c: string) => () => void (document.body.style.cursor = c);
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        (onClick ?? (() => go(id)))();
      }}
      onPointerOver={cursor("pointer")}
      onPointerOut={cursor("")}
    >
      {children}
      {show && (
        <Html position={at} center zIndexRange={[5, 0]}>
          <button
            type="button"
            onClick={(e) => {
              // senão o clique também atinge o objeto 3D atrás da etiqueta
              e.stopPropagation();
              go(id);
            }}
            aria-label={label}
            className="flex min-h-7 min-w-7 cursor-pointer justify-center items-center gap-2 whitespace-nowrap rounded-full border border-text-primary/10 bg-background/90 p-1.5 font-mono text-[11px] text-text-primary shadow-lg md:px-3 transition-colors hover:border-primary hover:text-primary md:text-xs"
          >
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span className="hidden md:inline">{label}</span>
          </button>
        </Html>
      )}
    </group>
  );
}

/** Só o sol (ou a lua) é calculado ao vivo, pra dar sombra em quem se mexe; o resto da luz está no lightmap. */
function Sun() {
  const night = useTheme().theme === "dark";
  return (
    <directionalLight
      castShadow
      position={[0.6, 5.2, 6]}
      color={night ? "#8fb0ff" : "#fff1da"}
      intensity={night ? 0.42 : 3.2}
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-left={-3.2}
      shadow-camera-right={3.2}
      shadow-camera-top={3.2}
      shadow-camera-bottom={-3.2}
      shadow-camera-far={14}
    />
  );
}

const LIGHTS = ["/office/light-day.webp", "/office/light-night.webp"];
useLoader.preload(THREE.TextureLoader, LIGHTS);

/** Tudo que não se mexe: recebe a luz calculada por `yarn bake` e ilumina o boneco e as cadeiras pelo reflexo. */
function Still({ children }: { children: ReactNode }) {
  const { gl, scene } = useThree();
  const { theme } = useTheme();
  const root = useRef<THREE.Group>(null);
  const [day, night] = useLoader(THREE.TextureLoader, LIGHTS);
  const relight = useRef<ReturnType<typeof lightUp> | null>(null);
  const probes = useRef<Record<"light" | "dark", THREE.WebGLRenderTarget> | null>(null);

  useLayoutEffect(() => {
    if (!root.current) return;
    if (import.meta.env.DEV) Object.assign(window, { officeStill: root.current });
    const { meshes, signature } = unwrap(root.current);
    // mapa de outra arrumação sairia embaralhado: sem ele o quarto fica escuro, mas inteiro
    if (signature === light.signature) relight.current = lightUp(meshes);
    else console.error("Os móveis mudaram: rode `yarn bake` pra recalcular a luz.");
  }, []);

  // foto 360° do próprio quarto, de dia e de noite: é ela que ilumina o que se mexe.
  // as duas ficam prontas na abertura, pra troca de tema não engasgar
  useLayoutEffect(() => {
    if (!root.current) return;
    const room = root.current;
    room.traverse((o) => {
      if (o.name === "cutaway") o.visible = true;
    });
    const pmrem = new THREE.PMREMGenerator(gl);
    const photo = (map: THREE.Texture, intensity: number) => {
      relight.current?.(map, intensity);
      return pmrem.fromScene(room as unknown as THREE.Scene, 0, 0.05, 20, { position: new THREE.Vector3(0.1, 1.4, 0.1) });
    };
    const shots = { light: photo(day, light.day), dark: photo(night, light.night) };
    pmrem.dispose();
    probes.current = shots;
    return () => {
      shots.light.dispose();
      shots.dark.dispose();
    };
  }, [day, night, gl, scene]);

  useLayoutEffect(() => {
    if (!probes.current) return;
    if (theme === "dark") relight.current?.(night, light.night);
    else relight.current?.(day, light.day);
    scene.environment = probes.current[theme].texture;
    // compensa a exposição de quem é fotografado contra a parede clara
    scene.environmentIntensity = theme === "dark" ? 1.5 : 1.25;
  }, [theme, day, night, gl, scene]);

  return <group ref={root}>{children}</group>;
}

interface SceneProps {
  projects: IProject[];
  /** Enquanto ele entra, a câmera fica na porta e as etiquetas não aparecem. */
  intro: boolean;
  onReveal: () => void;
}

function Office({ projects, intro, onReveal }: SceneProps) {
  const { t } = useTranslation();
  const [station, setStation] = useState(0);
  const [heading, setHeading] = useState(0);
  const [step, setStep] = useState(0);
  const working = useRef(false);
  const [entered, setEntered] = useState(false);
  const hero = station === 0 && !intro;
  const enter = () => {
    setEntered(true);
    setTimeout(onReveal, TEXT_AFTER);
  };
  const { link, githubLink } = projects[step];
  const openProject = () => window.open(link || githubLink, "_blank", "noopener");
  const pickProject = (i: number) => scrollToStep("projects", i, projects.length);
  return (
    <>
      <Rig steps={projects.length} intro={intro && !entered} onStation={setStation} onHeading={setHeading} onStep={setStep} />
      <Sun />
      <Still>
      <Shell />
      <OnWall side="west">
        <Lounge />
        <Hotspot id="stack" label={t("stack.title")} at={[1.35, 2.15, 0.2]} show={hero}>
          <Books />
        </Hotspot>
      </OnWall>
      <OnWall side="east">
        <Desk />
        <Hotspot id="projects" label={t("header.nav.projects")} at={[0.7, 1.62, 0.2]} show={hero} onClick={station === PROJECTS ? openProject : undefined}>
          <Ultrawide projects={projects} index={step} working={working} onPick={station === PROJECTS ? pickProject : undefined} />
        </Hotspot>
        <Hotspot id="experience" label={t("header.nav.experience")} at={[1.75, 1.2, 0.3]} show={hero} />
      </OnWall>
      {/* a cadeira vaga do lado é o convite pra conversar */}
      <Hotspot id="contact" label={t("header.nav.contact")} at={[1.0, 1.25, 0.85]} show={hero}>
        <group position={[1.12, 0, 0.82]} rotation={[0, 1.2, 0]}>
          <Chair />
        </group>
      </Hotspot>
      </Still>
      <Hotspot id="about" label={t("header.nav.about")} at={[SPOTS.shelf.at[0], 1.95, SPOTS.shelf.at[1]]} show={hero}>
        <Avatar station={heading} working={working} onEntered={enter} />
      </Hotspot>
    </>
  );
}

/** Sem WebGL (ou se a cena falhar), o portfólio continua inteiro, só sem o escritório atrás. */
class Optional extends Component<{ children: ReactNode; onFail: () => void }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Avisa quando o quarto já foi desenhado: o primeiro quadro é o pesado, então espera os seguintes. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 4) onReady();
  });
  return null;
}

export function OfficeScene(props: SceneProps) {
  return (
    <Optional onFail={props.onReveal}>
      <Office3D {...props} />
    </Optional>
  );
}

function Office3D(props: SceneProps) {
  const [ready, setReady] = useState(false);
  const { onReveal } = props;
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(onReveal, PATIENCE);
    return () => clearTimeout(timer);
    // onReveal só chama setState: a primeira versão serve pra sempre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const [sharpness, setSharpness] = useState(1.6);
  return (
    <div className={`fixed inset-0 z-0 transition-opacity duration-700 ${ready ? "" : "opacity-0"}`} data-office>
      <Canvas
        shadows="percentage"
        dpr={[1, sharpness]}
        camera={{ position: STATIONS[0].pos, fov: STATIONS[0].fov, near: 0.05, far: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ setEvents }) =>
          // o padrão usa offsetX/Y, que muda de origem sobre as etiquetas e fazia a câmera pular
          setEvents({
            compute: (event, state) => {
              state.pointer.set((event.clientX / state.size.width) * 2 - 1, 1 - (event.clientY / state.size.height) * 2);
              state.raycaster.setFromCamera(state.pointer, state.camera);
            },
          })
        }
      >
        {/* aparelho que não sustenta 50 quadros por segundo desenha com menos nitidez, em até dois passos */}
        <PerformanceMonitor bounds={() => [50, Infinity]} onDecline={() => setSharpness((s) => Math.max(1, s - 0.3))} />
        <Suspense fallback={null}>
          <Office {...props} />
          <Ready onReady={() => setReady(true)} />
        </Suspense>
      </Canvas>
      <div className="office-veil" aria-hidden />
    </div>
  );
}
