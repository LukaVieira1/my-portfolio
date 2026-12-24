import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Block, Rod, type Vec3 } from "./Block";
import { MAT, ROOM } from "./kit";
import { lightSwitch } from "../../lib/lightSwitch";

const T = 0.12;
const { w: W, d: D, h: H } = ROOM;

type Hole = [u0: number, u1: number, v0: number, v1: number];

/** Frame local de cada parede: x = da esquerda pra direita visto de dentro, y = altura, z = pra dentro do quarto. */
const FRAMES = {
  north: { position: [-W / 2, 0, -D / 2], rotation: [0, 0, 0], length: W, ext: T },
  south: { position: [W / 2, 0, D / 2], rotation: [0, Math.PI, 0], length: W, ext: T },
  east: { position: [W / 2, 0, -D / 2], rotation: [0, -Math.PI / 2, 0], length: D, ext: 0 },
  west: { position: [-W / 2, 0, D / 2], rotation: [0, Math.PI / 2, 0], length: D, ext: 0 },
} satisfies Record<string, { position: Vec3; rotation: Vec3; length: number; ext: number }>;

export function OnWall({ side, children }: { side: keyof typeof FRAMES; children: ReactNode }) {
  const { position, rotation } = FRAMES[side];
  return (
    <group position={position} rotation={rotation}>
      {children}
    </group>
  );
}

function useWallGeometry(side: keyof typeof FRAMES, hole?: Hole) {
  return useMemo(() => {
    const { length, ext } = FRAMES[side];
    const shape = new THREE.Shape();
    shape.moveTo(-ext, 0).lineTo(length + ext, 0).lineTo(length + ext, H).lineTo(-ext, H).closePath();
    if (hole) {
      const [u0, u1, v0, v1] = hole;
      shape.holes.push(
        new THREE.Path().moveTo(u0, v0).lineTo(u0, v1).lineTo(u1, v1).lineTo(u1, v0).closePath(),
      );
    }
    return new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false }).translate(0, 0, -T);
  }, [side, hole]);
}

const WINDOW: Hole = [1.31, 2.82, 0.95, 2.05];

function Skirting({ u0, u1 }: { u0: number; u1: number }) {
  return <Block s={[u1 - u0, 0.075, 0.015]} position={[(u0 + u1) / 2, 0.0375, 0.0075]} m={MAT.mahogany} />;
}

function Shutter({ u, side }: { u: number; side: 1 | -1 }) {
  return (
    <group position={[u, 1.48, -T]} rotation={[0, side * 1.15, 0]}>
      <group position={[side * 0.17, 0, 0]}>
        {[-0.16, 0.16].map((x) => (
          <Block key={x} s={[0.04, 0.98, 0.03]} position={[x, 0, 0]} m={MAT.frameWood} />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <Block key={i} s={[0.29, 0.045, 0.008]} position={[0, -0.45 + i * 0.06, 0]} rotation={[0.6, 0, 0]} m={MAT.frameWood} />
        ))}
      </group>
    </group>
  );
}

function Window() {
  const [u0, u1, v0, v1] = WINDOW;
  const u = (u0 + u1) / 2;
  const v = (v0 + v1) / 2;
  return (
    <>
      {[v0 - 0.03, v1 + 0.03].map((y) => (
        <Block key={y} s={[1.69, 0.1, 0.045]} position={[u, y, 0.02]} m={MAT.frameWood} />
      ))}
      {[u0 - 0.04, u1 + 0.04].map((x) => (
        <Block key={x} s={[0.1, 1.26, 0.045]} position={[x, v, 0.02]} m={MAT.frameWood} />
      ))}
      {[u0 + 0.4, u1 - 0.4].map((x, i) => (
        <group key={x} position={[x, v, i ? -0.03 : -0.06]}>
          {[-0.51, 0.51].map((y) => (
            <Block key={y} s={[0.8, 0.08, 0.03]} position={[0, y, 0]} m={MAT.frameWood} />
          ))}
          {[-0.37, 0.37].map((dx) => (
            <Block key={dx} s={[0.06, 1.1, 0.03]} position={[dx, 0, 0]} m={MAT.frameWood} />
          ))}
        </group>
      ))}
      <Shutter u={u0} side={1} />
      <Shutter u={u1} side={-1} />
    </>
  );
}

function Door() {
  return (
    <group position={[1.677, 0, 0]}>
      <Block s={[0.74, 2.13, 0.03]} position={[0, 1.065, 0.005]} m={MAT.mahogany} />
      {[-0.4, 0.4].map((x) => (
        <Block key={x} s={[0.07, 2.2, 0.04]} position={[x, 1.1, 0.012]} m={MAT.mahogany} />
      ))}
      <Block s={[0.87, 0.07, 0.04]} position={[0, 2.165, 0.012]} m={MAT.mahogany} />
      <Block s={[0.035, 0.2, 0.01]} position={[0.31, 1.02, 0.025]} m={MAT.chrome} />
      <Block s={[0.12, 0.018, 0.018]} position={[0.26, 1.06, 0.06]} r={0.008} m={MAT.chrome} />
      {/* interruptor: a área de clique é bem maior que a peça, que de longe some */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          lightSwitch.press?.();
        }}
        onPointerOver={() => void (document.body.style.cursor = "pointer")}
        onPointerOut={() => void (document.body.style.cursor = "")}
      >
        <Block s={[0.075, 0.12, 0.01]} position={[0.52, 1.13, 0.005]} m={MAT.white} />
        <mesh position={[0.56, 1.13, 0.03]} visible={false}>
          <planeGeometry args={[0.24, 0.32]} />
          <meshBasicMaterial />
        </mesh>
      </group>
    </group>
  );
}

function TrackLight() {
  return (
    <group position={[-0.07, H, 0.02]}>
      <Block s={[0.035, 0.03, 1.53]} position={[0, -0.015, 0]} m={MAT.black} />
      {[-0.56, -0.08, 0.32, 0.7].map((z, i) => (
        <group key={z} position={[0, -0.09, z]} rotation={[0, i * 0.5 - 0.6, 0.55 * (i % 2 ? 1 : -1)]}>
          <Rod a={0.045} h={0.12} m={MAT.black} />
          <Rod a={0.038} h={0.004} position={[0, -0.061, 0]} m={MAT.lamp} />
        </group>
      ))}
    </group>
  );
}

export function Shell() {
  const north = useWallGeometry("north");
  const east = useWallGeometry("east");
  const west = useWallGeometry("west");
  const south = useWallGeometry("south", WINDOW);
  const southRef = useRef<THREE.Group>(null);
  const ceilingRef = useRef<THREE.Group>(null);

  // corte de casa de boneca: some o que está entre a câmera e o quarto
  useFrame(({ camera }) => {
    if (southRef.current) southRef.current.visible = camera.position.z < D / 2;
    if (ceilingRef.current) ceilingRef.current.visible = camera.position.y < H;
  });

  return (
    <>
      <Block s={[W + 2 * T, 0.14, D + 2 * T]} position={[0, -0.072, 0]} m={MAT.shell} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={MAT.floor}>
        <planeGeometry args={[W, D]} />
      </mesh>

      <OnWall side="north">
        <mesh geometry={north} material={MAT.wall} receiveShadow castShadow />
        <Skirting u0={0.5} u1={1.24} />
        <Skirting u0={2.11} u1={W} />
        <Door />
      </OnWall>
      <OnWall side="east">
        <mesh geometry={east} material={MAT.wall} receiveShadow castShadow />
        <Skirting u0={0} u1={D} />
        {/* suporte de TV vazio */}
        <Block s={[0.05, 0.16, 0.03]} position={[1.3, 2.13, 0.015]} m={MAT.black} />
        <Block s={[0.16, 0.035, 0.06]} position={[1.23, 2.13, 0.05]} m={MAT.black} />
      </OnWall>
      <OnWall side="west">
        <mesh geometry={west} material={[MAT.bark, MAT.wall]} receiveShadow castShadow />
      </OnWall>
      <OnWall side="south">
        <mesh geometry={south} material={MAT.shadowOnly} castShadow />
        <group ref={southRef} name="cutaway">
          <mesh geometry={south} material={MAT.wall} receiveShadow />
          <Skirting u0={0} u1={W} />
          <Window />
        </group>
      </OnWall>

      <Block s={[W + 2 * T, T, D + 2 * T]} position={[0, H + T / 2, 0]} m={MAT.shadowOnly} />
      <group ref={ceilingRef} name="cutaway">
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H - 0.001, 0]} material={MAT.wall}>
          <planeGeometry args={[W, D]} />
        </mesh>
        <TrackLight />
      </group>
    </>
  );
}
