/**
 * Só desenvolvimento (`yarn bake`): calcula a luz indireta do escritório por path tracing na GPU.
 * Nada do site importa este arquivo, então ele não entra no build.
 */
import * as THREE from "three";
import { FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH, shaderIntersectFunction, shaderStructs } from "three-mesh-bvh";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { assert } from "../../lib/assert";
import { ROOM } from "./kit";
import { ATLAS, unwrap } from "./lightmap";

const BLOCK = 128;
/** Cada passada soma mais uma rebatida, lendo a luz que a anterior deixou nas superfícies. */
const BOUNCES = 5;
const DRAFT = 14;

interface Mood {
  sky: string;
  sun: string;
  lamp: string;
  screen: string;
  fans: string;
}
/** Cor × intensidade de cada fonte, em rgb linear. */
const MOODS: Record<"day" | "night", Mood> = {
  day: { sky: "vec3(16.0, 16.2, 16.2)", sun: "vec3(3.2, 2.85, 2.3)", lamp: "vec3(2.6, 2.3, 1.9)", screen: "vec3(0.7, 0.8, 1.0)", fans: "vec3(0.02, 0.002, 0.001)" },
  night: { sky: "vec3(0.5, 0.75, 1.5)", sun: "vec3(0.12, 0.2, 0.42)", lamp: "vec3(4.6, 3.35, 2.1)", screen: "vec3(1.7, 2.2, 3.2)", fans: "vec3(0.3, 0.028, 0.012)" },
};

/** Cor média de um material, contando a textura. */
function albedo(m: THREE.Material) {
  const color = new THREE.Color(0, 0, 0);
  if (!(m instanceof THREE.MeshStandardMaterial)) return color;
  color.copy(m.color).multiplyScalar(1 - m.metalness * 0.4);
  if (m.map) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d");
    assert(ctx != null, "2d context unavailable");
    ctx.drawImage(m.map.image as CanvasImageSource, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    color.multiply(new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace));
  }
  return color;
}

function soup(root: THREE.Object3D) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (source: THREE.BufferGeometry, matrix: THREE.Matrix4, materials: THREE.Material | THREE.Material[]) => {
    const flat = source.index ? source.toNonIndexed() : source;
    const g = new THREE.BufferGeometry().setAttribute("position", flat.attributes.position.clone()).applyMatrix4(matrix);
    const n = g.attributes.position.count;
    const color = new Float32Array(n * 4);
    const spot = new Float32Array(n * 4).fill(-1);
    const uv1 = flat.attributes.uv1;
    for (let i = 0; uv1 && i < n; i++) spot.set([uv1.getX(i), uv1.getY(i)], i * 4);
    const list = [materials].flat();
    const groups = list.length > 1 && flat.groups.length ? flat.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const { start, count, materialIndex = 0 } of groups) {
      const { r, g: green, b } = albedo(list[materialIndex]);
      for (let i = start; i < Math.min(n, start + count); i++) color.set([r, green, b, 1], i * 4);
    }
    parts.push(g.setAttribute("color", new THREE.BufferAttribute(color, 4)).setAttribute("spot", new THREE.BufferAttribute(spot, 4)));
  };
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name === "window") return;
    if (o instanceof THREE.InstancedMesh) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        add(o.geometry, m.premultiply(o.matrixWorld), o.material);
      }
    } else add(o.geometry, o.matrixWorld, o.material);
  });
  return mergeGeometries(parts);
}

const fragment = ({ sky, sun, lamp, screen, fans }: Mood) => /* glsl */ `
precision highp float; precision highp int; precision highp isampler2D; precision highp usampler2D;
${shaderStructs}
${shaderIntersectFunction}
uniform BVH bvh; uniform sampler2D tint, spots, cache, places, normals; uniform uint frame;
out vec4 outColor;
uint seed;
float rnd(){ seed=seed*747796405u+2891336453u; uint w=((seed>>((seed>>28u)+4u))^seed)*277803737u; return float((w>>22u)^w)/4294967295.0; }
const vec3 ROOM=vec3(${ROOM.w / 2}, ${ROOM.h.toFixed(3)}, ${ROOM.d / 2});
const vec3 SUN=normalize(vec3(0.6,5.2,6.0));

bool blocked(vec3 o, vec3 d, float far){
  uvec4 f; vec3 n,b; float s,t;
  return bvhIntersectFirstHit(bvh,o,d,f,n,b,s,t) && t<far;
}
vec3 towards(vec3 p, vec3 n, vec3 q, vec3 face, float lobe, vec3 power){
  vec3 d=q-p; float r=length(d); d/=r;
  float c=dot(n,d), e=dot(face,-d);
  if(c<=0.0||e<=0.0||blocked(p,d,r-0.012)) return vec3(0);
  return power*c*pow(e,lobe)/(r*r);
}
/* luz direta das fontes suaves; o sol fica de fora porque o site o desenha ao vivo */
vec3 direct(vec3 p, vec3 n){
  vec3 e=vec3(0);
  vec3 q=vec3(-0.0185+(rnd()-0.5)*1.46, 1.5+(rnd()-0.5)*1.06, ROOM.z+0.13);
  e+=towards(p,n,q,vec3(0,0,-1),1.0,${sky}*1.55);
  float zs[4]=float[4](-0.56,-0.08,0.32,0.7);
  int i=int(rnd()*3.999);
  float a=float(i)*0.5-0.6, tilt=0.55*(i%2==1?1.0:-1.0);
  vec3 down=vec3(sin(tilt)*cos(a), -cos(tilt), -sin(tilt)*sin(a));
  vec3 at=vec3(-0.07, ROOM.y-0.09, zs[i]+0.02)+down*0.075+(vec3(rnd(),rnd(),rnd())-0.5)*0.06;
  e+=towards(p,n,at,down,1.0,${lamp}*4.0);
  e+=towards(p,n,vec3(1.80,1.235+(rnd()-0.5)*0.33,-0.5485+(rnd()-0.5)*0.8),vec3(-1,0,0),1.0,${screen}*0.268);
  e+=towards(p,n,vec3(1.35,0.235+(rnd()-0.5)*0.3,-1.1435),vec3(-1,0,0),1.0,${fans});
  return e;
}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec4 place=texelFetch(places,px,0);
  if(place.w<0.5) discard;
  vec3 p=place.xyz, n=normalize(texelFetch(normals,px,0).xyz);
  if(abs(p.x)>ROOM.x+0.004||abs(p.z)>ROOM.z+0.004||p.y<-0.004||p.y>ROOM.y+0.004){
    outColor=vec4((${sky}*0.13+${lamp}*0.1)*(0.75+0.25*n.y),1); return;
  }
  seed=uint(px.x)*1973u+uint(px.y)*9277u+frame*26699u; rnd();
  vec3 o=p+n*0.0015, sum=direct(o,n);
  float r1=rnd()*6.2831853, z=1.0-2.0*rnd();
  vec3 d=normalize(n+vec3(sqrt(1.0-z*z)*cos(r1),sqrt(1.0-z*z)*sin(r1),z)*0.999);
  uvec4 f; vec3 fn,b; float side,t;
  if(bvhIntersectFirstHit(bvh,o,d,f,fn,b,side,t)){
    /* começou dentro de outra peça: amostra inválida, preenchida depois pelos vizinhos */
    if(side<0.0&&t<0.05){ outColor=vec4(0); return; }
    vec2 uv=textureSampleBarycoord(spots,b,f.xyz).xy;
    vec4 known=uv.x<0.0?vec4(0):texelFetch(cache,ivec2(uv*float(${ATLAS})),0);
    vec3 e=known.a>0.0?known.rgb/known.a:vec3(0);
    vec3 hn=dot(fn,d)>0.0?-fn:fn;
    float c=dot(hn,SUN);
    if(c>0.0&&!blocked(o+d*t+hn*0.0015,SUN,100.0)) e+=${sun}*c;
    sum+=textureSampleBarycoord(tint,b,f.xyz).rgb*e;
  }
  outColor=vec4(min(sum,vec3(40)),1);
}`;

function target(count = 1) {
  return new THREE.WebGLRenderTarget(ATLAS, ATLAS, { type: THREE.FloatType, count, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
}

const nextFrame = () => new Promise((done) => setTimeout(done));

export async function bake(root: THREE.Object3D, samples: number) {
  const { meshes, signature, height } = unwrap(root);
  assert(height <= ATLAS, `atlas cheio: ${height} de ${ATLAS}; aumente TEXEL`);

  const gl = new THREE.WebGLRenderer();
  gl.setPixelRatio(1);
  gl.setSize(ATLAS, ATLAS);
  gl.autoClear = false;
  const camera = new THREE.Camera();
  const draw = (scene: THREE.Object3D, to: THREE.WebGLRenderTarget) => {
    gl.setRenderTarget(to);
    gl.render(scene, camera);
  };

  // posição e normal de cada texel
  const buffer = target(2);
  gl.setClearColor(0, 0);
  gl.setRenderTarget(buffer);
  gl.clear();
  const spread = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexShader: `in vec2 uv1; out vec3 p, n; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; n=mat3(modelMatrix)*normal; gl_Position=vec4(uv1*2.-1.,0,1); }`,
    fragmentShader: `layout(location=0) out vec4 a; layout(location=1) out vec4 b; in vec3 p, n; void main(){ a=vec4(p,1); b=vec4(normalize(n),1); }`,
  });
  for (const mesh of meshes) {
    const copy = new THREE.Mesh(mesh.geometry, spread);
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(mesh.matrixWorld);
    copy.matrixWorldNeedsUpdate = true;
    copy.frustumCulled = false;
    draw(copy, buffer);
  }

  const world = soup(root);
  const bvh = new MeshBVH(world, { strategy: SAH, maxLeafTris: 1 });
  const struct = new MeshBVHUniformStruct();
  struct.updateFrom(bvh);
  const tint = new FloatVertexAttributeTexture();
  tint.updateFrom(world.attributes.color as THREE.BufferAttribute);
  const spots = new FloatVertexAttributeTexture();
  spots.updateFrom(world.attributes.spot as THREE.BufferAttribute);

  const read = (from: THREE.WebGLRenderTarget, index = 0) => {
    const out = new Float32Array(ATLAS * ATLAS * 4);
    gl.readRenderTargetPixels(from, 0, 0, ATLAS, ATLAS, out, undefined, index);
    return out;
  };
  const places = read(buffer, 0);
  const normals = read(buffer, 1);

  const result: Record<string, { url: string; max: number }> = {};
  for (const mood of ["day", "night"] as const) {
    let sum = target();
    let cache = target();
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { bvh: { value: struct }, tint: { value: tint }, spots: { value: spots }, cache: { value: null as THREE.Texture | null }, places: { value: buffer.textures[0] }, normals: { value: buffer.textures[1] }, frame: { value: 0 } },
      vertexShader: `void main(){ gl_Position=vec4(position.xy,0,1); }`,
      fragmentShader: fragment(MOODS[mood]),
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const pixel = new Float32Array(4);
    let seed = 0;
    for (let pass = 0; pass <= BOUNCES; pass++) {
      const last = pass === BOUNCES;
      [sum, cache] = [cache, sum];
      sum.scissorTest = false;
      gl.setRenderTarget(sum);
      gl.clear();
      sum.scissorTest = true;
      material.uniforms.cache.value = cache.texture;
      for (let i = 0; i < (last ? samples : DRAFT); i++) {
        material.uniforms.frame.value = ++seed;
        // blocos pequenos: um desenho longo demais derruba o contexto de vídeo
        for (let y = 0; y < height; y += BLOCK) {
          sum.scissor.set(0, y, ATLAS, BLOCK);
          draw(quad, sum);
        }
        gl.readRenderTargetPixels(sum, 0, 0, 1, 1, pixel);
        if (i % 4 === 3) await nextFrame();
      }
    }
    assert(!gl.getContext().isContextLost(), "a GPU derrubou o cálculo: rode com menos amostras");
    result[mood] = encode(read(sum), places, normals, samples);
  }
  return { signature, ...result };
}

/** Média das amostras, suaviza sem atravessar quinas, preenche as bordas e grava em 8 bits sRGB. */
function encode(sum: Float32Array, places: Float32Array, normals: Float32Array, samples: number) {
  const n = ATLAS * ATLAS;
  let color = new Float32Array(n * 3);
  let ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const count = sum[i * 4 + 3];
    if (count < samples * 0.4) continue;
    ok[i] = 1;
    for (let c = 0; c < 3; c++) color[i * 3 + c] = sum[i * 4 + c] / count;
  }

  const around = (radius: number, weigh: (i: number, j: number) => number, keep: boolean, step = 1) => {
    const next = color.slice();
    const seen = ok.slice();
    for (let y = 0; y < ATLAS; y++)
      for (let x = 0; x < ATLAS; x++) {
        const i = y * ATLAS + x;
        if (keep !== !!ok[i]) continue;
        let total = 0;
        const acc = [0, 0, 0];
        for (let dy = -radius; dy <= radius; dy++)
          for (let dx = -radius; dx <= radius; dx++) {
            const [qx, qy] = [x + dx * step, y + dy * step];
            if (qx < 0 || qy < 0 || qx >= ATLAS || qy >= ATLAS) continue;
            const j = qy * ATLAS + qx;
            if (!ok[j]) continue;
            const w = weigh(i, j);
            total += w;
            for (let c = 0; c < 3; c++) acc[c] += color[j * 3 + c] * w;
          }
        if (!total) continue;
        seen[i] = 1;
        for (let c = 0; c < 3; c++) next[i * 3 + c] = acc[c] / total;
      }
    color = next;
    ok = seen;
  };
  const near = (flat: number, spread: number) => (i: number, j: number) => {
    let d = 0;
    let facing = 0;
    for (let c = 0; c < 3; c++) {
      d += (places[i * 4 + c] - places[j * 4 + c]) ** 2;
      facing += normals[i * 4 + c] * normals[j * 4 + c];
    }
    return facing > flat ? Math.exp(-d / spread) : 0;
  };
  around(3, near(0.8, 0.0003), true);
  // superfícies planas aguentam um desfoque maior, que tira a granulação das paredes
  around(2, near(0.999, 0.004), true, 2);
  around(2, near(0.999, 0.008), true, 4);
  // texel enterrado em outra peça: pega a luz do vizinho mais próximo na mesma face
  for (let i = 0; i < 12; i++) around(1, () => 1, false);

  const sorted = Array.from(color).filter((v) => v > 0).sort((p, q) => p - q);
  const max = sorted[Math.floor(sorted.length * 0.9995)];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext("2d");
  assert(ctx != null, "2d context unavailable");
  const image = ctx.createImageData(ATLAS, ATLAS);
  const texel = new THREE.Color();
  for (let i = 0; i < n; i++) {
    texel.setRGB(...([0, 1, 2].map((c) => Math.min(1, color[i * 3 + c] / max)) as [number, number, number])).convertLinearToSRGB();
    // meio nível de ruído evita degraus nos degradês das paredes
    const dither = Math.random();
    image.data.set([...texel.toArray().map((v) => Math.floor(v * 255 + dither)), 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return { url: canvas.toDataURL("image/webp", 0.92), max: +max.toFixed(3) };
}
