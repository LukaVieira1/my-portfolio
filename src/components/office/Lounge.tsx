import { useLayoutEffect, useMemo, useRef } from "react";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { Block, Cushion, Rod } from "./Block";
import { MAT, seeded, spine } from "./kit";
import { CORE_STACKS } from "../../lib/coreStack";

const DEPTH = 0.2;
const T = 0.022;
/** Topo das quatro prateleiras. */
const SHELF = [1.2, 1.6, 2.0, 2.4];
const DIVIDERS = [
  [0.575, 1.185, 1.79],
  [0.775, 1.6],
  [0.565, 1.175, 1.795],
];

function Bookcase() {
  return (
    <>
      {SHELF.map((y) => (
        <Block key={y} s={[2.38, T, DEPTH]} position={[1.205, y - T / 2, DEPTH / 2]} m={MAT.joinery} />
      ))}
      {[0.02, 2.385].map((u) => (
        <Block key={u} s={[T, 1.2 + T, DEPTH]} position={[u, 1.8 - T / 2, DEPTH / 2]} m={MAT.joinery} />
      ))}
      {DIVIDERS.flatMap((row, i) =>
        row.map((u) => (
          <Block key={`${i}-${u}`} s={[T, 0.4 - T, DEPTH]} position={[u, SHELF[i] + (0.4 - T) / 2, DEPTH / 2]} m={MAT.joinery} />
        )),
      )}
      {/* armário */}
      <Block s={[0.49, 2.37, 0.5]} position={[2.64, 1.265, 0.25]} m={MAT.joinery} />
      <Block s={[0.49, 0.08, 0.47]} position={[2.64, 0.04, 0.235]} m={MAT.joineryDark} />
      <Block s={[0.02, 0.17, 0.015]} position={[2.42, 1.0, 0.507]} m={MAT.black} />
    </>
  );
}

const SPINES: [bg: string, fg: string][] = [
  ["#f2efe9", "#1f7f9c"],
  ["#1b1e23", "#f2efe9"],
  ["#2f6fb7", "#ffffff"],
  ["#c8442b", "#ffffff"],
];

/** Os livros reais da estante, com as core stacks na lombada. */
export function Books() {
  const spines = useMemo(() => CORE_STACKS.map((name, i) => spine(name, ...SPINES[i])), []);
  return (
    <>
      {spines.map((m, i) => {
        const h = 0.25 - (i % 3) * 0.012;
        return (
          <Block
            key={i}
            s={[0.044, h, 0.15]}
            position={[1.638 + i * 0.046, SHELF[1] + h / 2, 0.095]}
            m={[MAT.white, MAT.white, MAT.white, MAT.white, m, MAT.white]}
          />
        );
      })}
      <Rod a={0.017} h={0.27} position={[1.87, SHELF[1] + 0.135, 0.11]} m={MAT.red} />
    </>
  );
}

function Props() {
  const photo = useLoader(THREE.TextureLoader, "/profile-pic.jpeg");
  const picture = useMemo(() => {
    photo.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: photo, roughness: 0.5 });
  }, [photo]);
  const [s0, s1, s2] = SHELF;
  return (
    <>
      {/* porta-retrato */}
      <group position={[0.19, s0 + 0.13, 0.11]} rotation={[-0.12, 0.2, 0]}>
        <Block s={[0.21, 0.26, 0.02]} m={MAT.gold} />
        <mesh position={[0, 0, 0.0105]} material={picture}>
          <planeGeometry args={[0.16, 0.2]} />
        </mesh>
      </group>
      {/* controle, placas e caixa de teclado */}
      <Block s={[0.07, 0.12, 0.06]} position={[1.25, s0 + 0.06, 0.1]} r={0.028} m={MAT.black} />
      <Block s={[0.07, 0.012, 0.04]} position={[1.36, s0 + 0.006, 0.14]} m={MAT.gold} />
      <Block s={[0.07, 0.012, 0.04]} position={[1.44, s0 + 0.006, 0.12]} m={MAT.leaf} />
      <group position={[1.66, s0 + 0.08, 0.12]} rotation={[-0.08, -0.15, 0]}>
        <Block s={[0.25, 0.16, 0.05]} m={MAT.black} />
        <mesh position={[0, -0.01, 0.026]} material={MAT.keycaps}>
          <planeGeometry args={[0.17, 0.07]} />
        </mesh>
      </group>

      {/* caixas de notebook/celular e rádio */}
      <Block s={[0.34, 0.23, 0.06]} position={[0.21, s1 + 0.115, 0.13]} m={MAT.white} />
      <Block s={[0.1, 0.17, 0.03]} position={[0.26, s1 + 0.085, 0.18]} m={MAT.black} />
      <Block s={[0.055, 0.11, 0.035]} position={[0.46, s1 + 0.055, 0.12]} r={0.008} m={MAT.black} />
      <Rod a={0.005} h={0.15} position={[0.445, s1 + 0.18, 0.12]} m={MAT.black} />

      {/* carrinho */}
      <group position={[0.93, s1, 0.12]} rotation={[0, 0.25, 0]}>
        <Block s={[0.16, 0.03, 0.065]} position={[0, 0.028, 0]} r={0.012} m={MAT.white} />
        <Block s={[0.085, 0.028, 0.056]} position={[-0.005, 0.052, 0]} r={0.012} m={MAT.black} />
        {[-0.05, 0.05].map((x) => (
          <Rod key={x} a={0.014} h={0.068} position={[x, 0.014, 0]} rotation={[Math.PI / 2, 0, 0]} m={MAT.black} />
        ))}
      </group>
      {/* bonequinho */}
      <group position={[1.17, s1, 0.13]}>
        <Block s={[0.045, 0.055, 0.03]} position={[0, 0.03, 0]} r={0.01} m={MAT.black} />
        <Block s={[0.062, 0.055, 0.055]} position={[0, 0.084, 0]} r={0.022} m={MAT.suede} />
        <Block s={[0.066, 0.025, 0.06]} position={[0, 0.107, -0.003]} r={0.012} m={MAT.black} />
      </group>
      <group position={[1.43, s1 + 0.055, 0.11]} rotation={[-0.15, 0, 0]}>
        <Block s={[0.15, 0.11, 0.02]} m={MAT.wood} />
      </group>

      {/* caixas de headset e mouse */}
      <Block s={[0.23, 0.24, 0.1]} position={[1.32, s2 + 0.12, 0.1]} rotation={[0, 0.12, 0]} m={MAT.black} />
      <mesh position={[1.335, s2 + 0.13, 0.153]} rotation={[0, 0.12, 0]} material={MAT.alu}>
        <torusGeometry args={[0.055, 0.012, 10, 30, 4.4]} />
      </mesh>
      <Block s={[0.16, 0.18, 0.07]} position={[1.54, s2 + 0.09, 0.13]} m={MAT.alu} />
      <Block s={[0.13, 0.24, 0.1]} position={[1.71, s2 + 0.12, 0.09]} m={MAT.red} />

      {/* ar-condicionado */}
      <Block s={[0.76, 0.27, 0.2]} position={[1.47, 2.56, 0.1]} r={0.035} m={MAT.white} />
      <Block s={[0.7, 0.03, 0.01]} position={[1.47, 2.455, 0.196]} m={MAT.black} />
    </>
  );
}

const COLUMNS = 5;
const SOFA_W = 2.0;
const ARM = 0.15;

function Sofa() {
  const inner = SOFA_W - ARM * 2;
  return (
    <group position={[1.17, 0, 0]}>
      <Block s={[SOFA_W - 0.1, 0.2, 0.84]} position={[0, 0.16, 0.5]} r={0.02} m={MAT.suede} />
      <Cushion s={[inner - 0.02, 0.13, 0.05]} position={[0, 0.17, 0.925]} r={0.022} puff={0.008} m={MAT.suede} />
      <Cushion s={[inner + 0.02, 0.19, 0.36]} position={[0, 0.355, 0.765]} r={0.055} puff={0.03} seams={COLUMNS} tufts m={MAT.suede} />
      <Cushion s={[inner + 0.02, 0.19, 0.36]} position={[0, 0.355, 0.435]} r={0.055} puff={0.03} seams={COLUMNS} tufts m={MAT.suede} />
      {/* encosto: a mesma almofada, de pé */}
      <Cushion s={[inner + 0.02, 0.17, 0.56]} position={[0, 0.65, 0.225]} rotation={[Math.PI / 2 - 0.24, 0, 0]} r={0.055} puff={0.03} seams={COLUMNS} tufts m={MAT.suede} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (SOFA_W - ARM) * 0.5, 0, 0.5]}>
          <Cushion s={[ARM, 0.48, 0.92]} position={[0, 0.3, 0]} r={0.055} puff={0.012} m={MAT.suede} />
          <Block s={[ARM - 0.02, 0.06, 0.08]} position={[0, 0.03, 0.36]} m={MAT.black} />
        </group>
      ))}
      <Cushion s={[0.42, 0.045, 0.42]} position={[-0.7, 0.63, 0.47]} rotation={[0.95, 0.55, 0.1]} r={0.022} puff={0.06} m={MAT.suedeDark} />
      <Cushion s={[0.42, 0.045, 0.42]} position={[0.68, 0.63, 0.5]} rotation={[0.9, -0.6, 0.55]} r={0.022} puff={0.06} m={MAT.suedeDark} />
    </group>
  );
}

function Guitar() {
  return (
    <group position={[2.28, 0.1, 0.22]} rotation={[-0.16, 0.5, 0.06]}>
      <Rod a={0.15} h={0.08} position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]} n={32} m={MAT.wood} />
      <Rod a={0.115} h={0.08} position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} n={32} m={MAT.wood} />
      <Rod a={0.04} h={0.004} position={[0, 0.29, 0.041]} rotation={[Math.PI / 2, 0, 0]} m={MAT.black} />
      <Block s={[0.045, 0.45, 0.02]} position={[0, 0.66, 0.04]} m={MAT.mahogany} />
      <Block s={[0.06, 0.13, 0.018]} position={[0, 0.94, 0.03]} m={MAT.mahogany} />
    </group>
  );
}

const LEAVES = 230;

/** Jiboia: folhas em coração instanciadas ao longo de ramos que caem da prateleira. */
function Plant() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const leaf = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.03, 0.035, 0.065, 0.01, 0.045, -0.035);
    s.bezierCurveTo(0.035, -0.065, 0.012, -0.08, 0, -0.105);
    s.bezierCurveTo(-0.012, -0.08, -0.035, -0.065, -0.045, -0.035);
    s.bezierCurveTo(-0.065, 0.01, -0.03, 0.035, 0, 0);
    const g = new THREE.ShapeGeometry(s, 6);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.11 + 0.5, (p.getY(i) + 0.105) / 0.13);
    for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.45 - p.getY(i) ** 2 * 3);
    g.computeVertexNormals();
    return g;
  }, []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const rnd = seeded(21);
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < LEAVES; i++) {
      const crown = i < 60;
      const drop = crown ? rnd() * 0.12 : rnd() ** 1.25 * 1.62;
      const strand = Math.floor(rnd() * 7) / 6 - 0.5;
      const spread = crown ? 0.34 : 0.3 - drop * 0.06;
      o.position.set(
        strand * spread + Math.sin(drop * 5 + strand * 9) * 0.03 + drop * 0.05,
        (crown ? 0.26 : 0.16) - drop,
        0.12 + (crown ? rnd() * 0.12 : 0.07 + rnd() * 0.07),
      );
      o.rotation.set(-0.35 + rnd() * 0.6, (rnd() - 0.5) * 1.7, (rnd() - 0.5) * 1.5);
      o.scale.setScalar(0.6 + rnd() * 0.45);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, color.setHSL(0.2 + rnd() * 0.05, 0.5, 0.55 + rnd() * 0.35));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  return (
    <group position={[2.13, SHELF[2], 0]}>
      <Rod a={0.085} b={0.06} h={0.13} position={[0, 0.065, 0.1]} m={MAT.pot} />
      <instancedMesh ref={ref} args={[leaf, MAT.leaf, LEAVES]} castShadow frustumCulled={false} />
    </group>
  );
}

/** Coordenadas na parede oeste: x = da esquerda pra direita, z = distância da parede. */
export function Lounge() {
  return (
    <>
      <Bookcase />
      <Props />
      <Sofa />
      <Guitar />
      <Plant />
    </>
  );
}
