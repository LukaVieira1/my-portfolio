import * as THREE from "three";
import { assert } from "../../lib/assert";
import { ROOM } from "./kit";

/** Lado do atlas em texels e tamanho de um texel na cena, em metros. */
export const ATLAS = 1024;
const TEXEL = 0.0152;
const PAD = 2;
const INSIDE = new THREE.Box3(new THREE.Vector3(-ROOM.w / 2, 0, -ROOM.d / 2), new THREE.Vector3(ROOM.w / 2, ROOM.h, ROOM.d / 2)).expandByScalar(0.004);

// quem tem lightmap já traz a luz difusa pronta: do ambiente fica só o reflexo, e mais fraco onde é escuro
const CHUNK = "lights_fragment_maps";
const patched = THREE.ShaderChunk[CHUNK].replace("iblIrradiance += getIBLIrradiance( geometryNormal );", `#ifdef USE_LIGHTMAP
    // o relevo fino (bump) não cabe no lightmap: escurece ou clareia conforme pra onde ele aponta no quarto
    float relief = dot( getIBLIrradiance( geometryNormal ), vec3( 1.0 ) ) / max( 0.001, dot( getIBLIrradiance( nonPerturbedNormal ), vec3( 1.0 ) ) );
    irradiance *= clamp( pow( relief, 1.5 ), 0.4, 1.6 );
  #else
    iblIrradiance += getIBLIrradiance( geometryNormal );
  #endif`,
).replace(
  "radiance += iblRadiance;",
  "#ifdef USE_LIGHTMAP\niblRadiance *= min( 1.0, dot( irradiance, vec3( 0.25 ) ) );\n#endif\nradiance += iblRadiance;",
);
assert(patched.split("USE_LIGHTMAP").length >= 4, "three mudou o shader de luz: revisar o patch do lightmap");
THREE.ShaderChunk[CHUNK] = patched;

const isLit = (o: THREE.Object3D): o is THREE.Mesh =>
  o instanceof THREE.Mesh &&
  !(o instanceof THREE.InstancedMesh) &&
  [o.material].flat().every((m) => m instanceof THREE.MeshStandardMaterial);

/**
 * Dá a cada malha parada um pedaço do atlas: um retângulo por lado da peça, projetado de frente.
 * O arranjo depende só da geometria, então o site e o `yarn bake` chegam ao mesmo resultado.
 */
export function unwrap(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (isLit(o)) meshes.push(o);
  });

  const tiles: { uv: Float32Array; corners: [i: number, u: number, v: number][]; w: number; h: number }[] = [];
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (const mesh of meshes) {
    const source = mesh.geometry;
    const ready = done.get(source);
    if (ready) {
      mesh.geometry = ready;
      continue;
    }
    const g = source.index ? source.toNonIndexed() : source;
    done.set(source, g);
    mesh.geometry = g;
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    const sides = Array.from({ length: 6 }, () => [] as [number, number, number][]);
    const faced = Array.from({ length: 6 }, () => false);
    for (let i = 0; i < p.count; i += 3) {
      const corners = [a, b, c].map((q, k) => q.fromBufferAttribute(p, i + k));
      n.crossVectors(b.clone().sub(a), c.clone().sub(a));
      const size = n.toArray().map(Math.abs);
      const axis = size.indexOf(Math.max(...size));
      const at = axis * 2 + (n.getComponent(axis) < 0 ? 1 : 0);
      corners.forEach((q, k) => sides[at].push([i + k, q.getComponent((axis + 1) % 3), q.getComponent((axis + 2) % 3)]));
      // face virada pra dentro do quarto: testa um ponto logo à frente dela
      const front = a.add(b).add(c).divideScalar(3).addScaledVector(n.normalize(), 0.01);
      faced[at] ||= INSIDE.containsPoint(front.applyMatrix4(mesh.matrixWorld));
    }
    for (const [at, corners] of sides.entries()) {
      if (!corners.length) continue;
      const [u0, v0, u1, v1] = corners.reduce(
        ([x0, y0, x1, y1], [, u, v]) => [Math.min(x0, u), Math.min(y0, v), Math.max(x1, u), Math.max(y1, v)],
        [Infinity, Infinity, -Infinity, -Infinity],
      );
      // o lado de fora do quarto recebe luz uniforme: basta um punhado de texels
      const texel = faced[at] ? TEXEL : 0.2;
      const [w, h] = [u1 - u0, v1 - v0].map((d) => Math.ceil(d / texel - 1e-4) + 1 + PAD * 2);
      tiles.push({ uv, w, h, corners: corners.map(([i, u, v]) => [i, (u - u0) / texel, (v - v0) / texel]) });
    }
    g.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
  }

  // prateleiras: do mais alto pro mais baixo, da esquerda pra direita
  let [x, y, row] = [0, 0, 0];
  let signature = 0;
  for (const { uv, corners, w, h } of tiles.sort((s, t) => t.h - s.h || t.w - s.w)) {
    if (x + w > ATLAS) [x, y, row] = [0, y + row, 0];
    row = Math.max(row, h);
    for (const [i, u, v] of corners) uv.set([(x + PAD + 0.5 + u) / ATLAS, (y + PAD + 0.5 + v) / ATLAS], i * 2);
    signature = (Math.imul(signature, 31) + w * 1031 + h) | 0;
    x += w;
  }
  return { meshes, signature, height: y + row };
}

/** Troca os materiais por cópias que leem o lightmap; devolve como mudar de mapa (dia/noite). */
export function lightUp(meshes: THREE.Mesh[]) {
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const copy = (m: THREE.Material) => {
    let lit = copies.get(m);
    if (!lit) copies.set(m, (lit = m.clone() as THREE.MeshStandardMaterial));
    return lit;
  };
  for (const mesh of meshes) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
  return (map: THREE.Texture, intensity: number) => {
    map.channel = 1;
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    for (const m of copies.values()) {
      // só a primeira vez muda o shader; trocar um mapa pelo outro é de graça
      if (!m.lightMap) m.needsUpdate = true;
      m.lightMap = map;
      m.lightMapIntensity = intensity;
    }
  };
}
