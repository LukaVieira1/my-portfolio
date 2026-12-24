import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useTranslation } from "react-i18next";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Chair } from "./Chair";
import { canvasTexture } from "./kit";
import { door } from "./door";
import { createRig, type Body } from "./rig";
import { SPOTS, STATIONS, type Station } from "./stations";
import { useTheme } from "../../contexts/ThemeContext";
import { lightSwitch } from "../../lib/lightSwitch";
import { jump } from "../../hooks/useScrollToSection";

const { damp, lerp } = THREE.MathUtils;

const MODEL = "/office/avatar.glb";
// baixa durante a abertura, antes de o quarto ser montado
useLoader.preload(GLTFLoader, MODEL);

const WALK_SPEED = 1.5;
/** Num salto pelo menu ele aperta o passo, pra chegar junto com a câmera. */
const HURRY = 1.6;

/** Sombra difusa de contato: o que se mexe não entra no lightmap do piso. */
const contact = new THREE.MeshBasicMaterial({
  color: "#000",
  transparent: true,
  depthWrite: false,
  opacity: 0.5,
  alphaMap: canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, "#888");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }, false),
});

function Contact({ size }: { size: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.004} material={contact} raycast={() => null}>
      <planeGeometry args={[size, size]} />
    </mesh>
  );
}

const side = new THREE.Vector3();
const spotOnScreen = new THREE.Vector3();

/** Gira pelo lado mais curto. */
function turnTo(from: number, to: number, speed: number, delta: number) {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * (1 - Math.exp(-speed * delta));
}

/** Cadeira vazia espera virada pro quarto; ele chega, senta e só então gira pra mesa. */
const CHAIR_OPEN = -Math.PI / 2;
/** Vazia, fica afastada pro encosto não entrar na mesa; rola até aqui conforme gira pro monitor. */
const CHAIR_IN = 1.18;
/** Distância entre onde ele para de pé e o assento, pra não atravessar o móvel. */
const STAND_OFF = 0.36;

const ERRAND = { spot: "switch", facing: Math.PI, gesture: "press" } satisfies Pick<Station, "spot" | "facing" | "gesture">;
/** Na abertura do site ele entra pela porta; até o quarto terminar de surgir, espera do lado de fora. */
const ENTRY = { spot: "entrance", facing: 0, gesture: "rest" } satisfies Pick<Station, "spot" | "facing" | "gesture">;
const HALLWAY = -2.35;
const KNOCK = 0.5;
/** Segundos entre a mão chegar, a luz mudar e ele ir embora. */
const FLIP = 0.28;
const RELEASE = 0.8;
/** Pedidos com menos de GAP segundos entre si são insistência; no quarto seguido ele para e encara por SULK segundos. */
const GAP = 4;
const PATIENCE = 4;
const SULK = 3.5;
/** Largura máxima do balão em px, a mesma do .grumble no CSS. */
const BALLOON = 168;

/** Anda até o lugar da estação, senta ou fica em pé, e avisa em `working` quando está na mesa de frente pro monitor. */
export function Avatar({ station, working, onEntered }: { station: number; working: MutableRefObject<boolean>; onEntered: () => void }) {
  const { t } = useTranslation();
  const { toggleTheme } = useTheme();
  const grumbles = t("office.grumbles", { returnObjects: true }) as string[];
  const [grumble, setGrumble] = useState(-1);
  const balloon = useRef<THREE.Group>(null);
  const light = useRef({ pending: 0, held: 0, flipped: false, last: -Infinity, streak: 0, sulk: 0 });
  const typing = STATIONS[station].gesture === "type";
  const person = useRef<THREE.Group>(null);
  const chair = useRef<THREE.Group>(null);
  // o Luka em desenho: gerado no Tripo a partir de fotos, com esqueleto Mixamo
  const { scene } = useLoader(GLTFLoader, MODEL);
  const pose = useMemo(() => createRig(scene), [scene]);
  const head = useMemo(() => scene.getObjectByName("mixamorigHead"), [scene]);
  const hurry = useRef(1);
  const onChair = useRef(false);
  const entry = useRef({ inside: window.matchMedia("(prefers-reduced-motion: reduce)").matches, wait: 0 });
  const start = useMemo<[number, number, number]>(() => (entry.current.inside ? [SPOTS.shelf.at[0], 0, SPOTS.shelf.at[1]] : [SPOTS.entrance.at[0], 0, HALLWAY]), []);
  const body = useMemo<Body>(() => ({ sit: 0, stride: 0, phase: 0, gesture: "wave" }), []);

  useEffect(() => {
    lightSwitch.press = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return toggleTheme();
      const l = light.current;
      const now = performance.now() / 1000;
      l.streak = now - l.last < GAP ? l.streak + 1 : 1;
      l.last = now;
      // dois toques se anulam: não acumula fila de quem clica sem parar
      l.pending = l.pending < 2 ? l.pending + 1 : 1;
      if (l.streak < PATIENCE) return;
      // larga o que estava fazendo; o pedido que sobrar ele atende depois da bronca
      l.pending %= 2;
      l.held = 0;
      l.flipped = false;
      l.sulk = SULK;
      hurry.current = HURRY;
      setGrumble(l.streak - PATIENCE);
    };
    return () => {
      lightSwitch.press = lightSwitch.focus = null;
    };
    // toggleTheme só chama setState com função: a primeira versão serve pra sempre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(({ camera, clock, pointer, size }, delta) => {
    if (!person.current || !chair.current) return;
    const l = light.current;
    const errand = l.pending > 0 || l.held > 0 || l.sulk > 0;
    // bravo, para onde estiver (levanta antes, se for o caso) e encara quem está vendo
    const arriving = !entry.current.inside;
    const angry = l.sulk > 0 && body.sit < 0.05 && !arriving;
    const { spot, facing: home, gesture } = arriving ? ENTRY : errand ? ERRAND : STATIONS[station];
    const { position, rotation } = person.current;
    const seat = chair.current.rotation;
    const { at, sit } = SPOTS[spot];
    const facing = angry ? Math.atan2(camera.position.x - position.x, camera.position.z - position.z) : home;
    const seatX = spot === "desk" ? chair.current.position.x : at[0];
    // os dois assentos olham ao longo de x: a cadeira vazia pra -x, o sofá pra +x
    const front = !sit ? 0 : spot === "desk" ? -STAND_OFF : STAND_OFF;
    const dx = angry ? 0 : seatX + front * (1 - body.sit) - position.x;
    const dz = angry ? 0 : at[1] - position.z;
    const left = Math.hypot(dx, dz);
    const walking = left > 0.01;
    if (arriving) {
      // os primeiros quadros são lentos: conta no máximo um passo normal de cada
      entry.current.wait += Math.min(delta, 0.05);
      entry.current.inside = !walking;
      if (!walking) onEntered();
    }
    const ajar = arriving && entry.current.wait > KNOCK;
    door.open = damp(door.open, ajar ? 1 : 0, 5, Math.min(delta, 0.05));
    const blocked = arriving && door.open < 0.75;
    lightSwitch.focus = errand && !arriving ? { x: position.x, z: position.z } : null;

    if (jump.id) hurry.current = HURRY;
    const pace = hurry.current;

    // levanta antes de sair andando
    const rising = walking && body.sit >= 0.35;
    if (walking && !rising && !blocked) {
      const step = Math.min(left, WALK_SPEED * pace * delta);
      position.x += (dx / left) * step;
      position.z += (dz / left) * step;
      body.phase += step * 5;
    }
    body.stride = damp(body.stride, walking && !rising && !blocked ? 1 : 0, 10, delta);
    // a mão já sobe nos últimos passos até o interruptor
    body.gesture = walking && !(errand && left < 0.4) ? "rest" : angry ? "grumpy" : gesture;

    if (errand && !arriving && !angry && !walking && Math.cos(rotation.y - facing) > 0.95) {
      l.held += delta;
      if (l.held > FLIP && !l.flipped) {
        l.flipped = true;
        l.pending--;
        toggleTheme();
      }
      if (l.held > RELEASE) {
        l.held = 0;
        l.flipped = false;
      }
    }
    if (angry) {
      l.sulk -= delta;
      if (l.sulk <= 0) setGrumble(-1);
    }

    const atDesk = spot === "desk" && !walking;
    if (atDesk) onChair.current = true;
    else if (!rising) onChair.current = false;
    // pra sair da mesa, gira junto com a cadeira até ficar de costas pro monitor e só então levanta
    const swivel = rising && onChair.current;
    const settled = atDesk && body.sit > 0.9;
    seat.y = damp(seat.y, settled ? facing : CHAIR_OPEN, (swivel ? 6 : 3.5) * pace, delta);
    chair.current.position.x = lerp(SPOTS.desk.at[0], CHAIR_IN, (Math.sin(seat.y) + 1) / 2);

    const heading = rising ? rotation.y : left > 0.25 ? Math.atan2(dx, dz) : spot === "desk" ? seat.y : facing;
    rotation.y = settled || swivel ? seat.y : turnTo(rotation.y, heading, 9 * pace, delta);
    const before = body.sit;
    if (swivel && seat.y - CHAIR_OPEN > 0.45) position.x = chair.current.position.x;
    else {
      // só senta depois de virar as costas pro assento
      const turned = Math.cos(rotation.y - heading) > 0.9;
      body.sit = damp(body.sit, !walking && sit && turned ? 1 : 0, 5 * pace, delta);
    }
    if (!walking && sit) position.x = (spot === "desk" ? chair.current.position.x : at[0]) + front * (1 - body.sit);
    // ao levantar, sai pra frente do assento
    else {
      position.x += Math.sin(rotation.y) * STAND_OFF * (before - body.sit);
      position.z += Math.cos(rotation.y) * STAND_OFF * (before - body.sit);
    }

    // o projeto continua aberto no monitor se ele levantar pra mexer na luz
    working.current = typing && (working.current || (settled && Math.abs(seat.y - facing) < 0.25));
    // chegou e se ajeitou: volta ao passo normal
    if (!jump.id && !errand && !walking && (!sit || body.sit > 0.98)) hurry.current = 1;
    pose(body, clock.elapsedTime, pointer, camera.position, delta);

    // balão do lado da cabeça; em tela estreita não cabe, então vai por cima
    if (balloon.current && head) {
      const beside = head.getWorldPosition(balloon.current.position).add(side.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(0.17));
      if (size.width < size.height) beside.y += 0.34;
    }
  });

  return (
    <>
      <group ref={chair} position={[SPOTS.desk.at[0], 0, SPOTS.desk.at[1]]} rotation={[0, CHAIR_OPEN, 0]}>
        <Chair mesh />
        <Contact size={0.95} />
      </group>
      <group ref={person} position={start}>
        <primitive object={scene} />
        <Contact size={0.75} />
        {/* digitando ele fica na frente do monitor: o clique tem que passar */}
        {!typing && (
          <mesh position-y={0.9} visible={false}>
            <capsuleGeometry args={[0.3, 1.2, 4, 8]} />
          </mesh>
        )}
      </group>
      <group ref={balloon}>
        {grumble >= 0 && (
          <Html
            zIndexRange={[7, 6]}
            style={{ pointerEvents: "none" }}
            // nunca sai da tela, nem pela direita nem por baixo
            calculatePosition={(el, camera, { width, height }) => {
              const { x, y } = spotOnScreen.setFromMatrixPosition(el.matrixWorld).project(camera);
              return [Math.min(((x + 1) / 2) * width, width - BALLOON - 8), Math.min(((1 - y) / 2) * height, height - 24)];
            }}
          >
            <p key={grumble} className="grumble" aria-hidden>
              {grumbles[grumble % grumbles.length]}
            </p>
          </Html>
        )}
      </group>
    </>
  );
}
