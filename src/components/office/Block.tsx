import { useMemo } from "react";
import type { MeshProps } from "@react-three/fiber";
import * as THREE from "three";
import type { Material } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Vec3 = [number, number, number];

/** Caixa com sombra; `r` arredonda as quinas. Sem `r`, ganha só um chanfro fino, que pega a luz como quina real. */
export function Block({
  s,
  m,
  r,
  ...rest
}: { s: Vec3; m: Material | Material[]; r?: number } & MeshProps) {
  const [w, h, d] = s;
  const rounded = useMemo(
    () =>
      r ? new RoundedBoxGeometry(w, h, d, 4, r)
      : Math.min(w, h, d) > 0.01 && !Array.isArray(m) ? new RoundedBoxGeometry(w, h, d, 1, 0.002)
      : null,
    [w, h, d, r, m],
  );
  return (
    <mesh castShadow receiveShadow material={m} geometry={rounded ?? undefined} {...rest}>
      {!rounded && <boxGeometry args={s} />}
    </mesh>
  );
}

/** Cilindro com sombra, em pé no eixo y. */
export function Rod({
  a,
  b = a,
  h,
  m,
  n = 20,
  ...rest
}: { a: number; b?: number; h: number; m: Material; n?: number } & MeshProps) {
  return (
    <mesh castShadow receiveShadow material={m} {...rest}>
      <cylinderGeometry args={[a, b, h, n]} />
    </mesh>
  );
}

const wave = (x: number, y: number, z: number) =>
  Math.sin(x * 23 + y * 11) * Math.sin(z * 19 - x * 7) + 0.6 * Math.sin(x * 41 - z * 29 + y * 37) + 0.4 * Math.sin(y * 53 + z * 47);

/**
 * Almofada: caixa inflada com quinas macias, tecido levemente amassado e costuras que afundam.
 * `seams` divide a largura em gomos; `tufts` marca os botões no meio da face de cima (+y).
 */
export function Cushion({ s, m, r, puff, seams = 1, tufts = false, ...rest }: { s: Vec3; m: Material; r: number; puff: number; seams?: number; tufts?: boolean } & MeshProps) {
  const [w, h, d] = s;
  const geometry = useMemo(() => {
    const n = (size: number) => Math.max(4, Math.round(size / 0.028));
    const box = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d));
    box.deleteAttribute("uv");
    box.deleteAttribute("normal");
    const g = mergeVertices(box);
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    const core = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      uv.set([v.x + v.y * 0.3, v.z + v.y], i * 2);
      core.set(
        THREE.MathUtils.clamp(v.x, r - w / 2, w / 2 - r),
        THREE.MathUtils.clamp(v.y, r - h / 2, h / 2 - r),
        THREE.MathUtils.clamp(v.z, r - d / 2, d / 2 - r),
      );
      const out = v.clone().sub(core).normalize();
      const [fx, fy, fz] = [(2 * v.x) / w, (2 * v.y) / h, (2 * v.z) / d];
      // infla no meio da face e zera nas bordas
      let bulge = puff * Math.sqrt(Math.max(0, (1 - fx ** 2 * out.y ** 2) * (1 - fz ** 2 * out.y ** 2) * (1 - fy ** 2 * (1 - out.y ** 2))));
      const cell = ((v.x / w + 0.5) * seams) % 1;
      const toSeam = (Math.min(cell, 1 - cell) * w) / seams;
      if (seams > 1 && Math.abs(fx) < 0.97) {
        bulge -= 0.02 * Math.exp(-((toSeam / 0.02) ** 2)) * Math.max(0.35, out.y);
        if (tufts) bulge -= 0.026 * Math.exp(-(toSeam ** 2 + v.z ** 2) / 0.003) * Math.max(0, out.y);
      }
      v.copy(core).addScaledVector(out, r + bulge + wave(v.x, v.y, v.z) * 0.0018);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }, [w, h, d, r, puff, seams, tufts]);
  return <mesh castShadow receiveShadow geometry={geometry} material={m} {...rest} />;
}
