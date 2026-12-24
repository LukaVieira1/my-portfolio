import * as THREE from "three";
import { assert } from "../../lib/assert";
import type { Gesture } from "./stations";

const { clamp, damp, lerp } = THREE.MathUtils;
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Altura do osso do quadril, em metros. */
const HIP = { sit: 0.595, stand: 0.808, walk: 0.775 };
const ANKLE = 0.101;
const STEP = 0.23;

/** Estado do corpo, escrito pelo <Avatar>. */
export interface Body {
  sit: number;
  stride: number;
  phase: number;
  gesture: Gesture;
}

/** Pulso relativo ao tronco sentado (frente = +z), direção dos dedos e da palma. x é o do braço esquerdo. */
const HANDS = {
  type: { at: v(0.1, 0.835, 0.25), fingers: v(-0.12, -0.12, 1), palm: v(0, -1, 0), curl: 0.28 },
  lap: { at: v(0.125, 0.672, 0.2), fingers: v(-0.35, -0.3, 1), palm: v(0, -1, -0.3), curl: 0.22 },
  thigh: { at: v(0.175, 0.665, 0.13), fingers: v(-0.1, -0.42, 1), palm: v(0, -1, -0.2), curl: 0.12 },
  drape: { at: v(0.6, 1.0, -0.2), fingers: v(1, -0.3, 0.3), palm: v(0, -1, 0.1), curl: 0.2 },
  hang: { at: v(0.265, 0.585, 0.03), fingers: v(-0.05, -1, 0.12), palm: v(-1, 0, -0.3), curl: 0.3 },
  wave: { at: v(0.4, 1.36, 0.14), fingers: v(0.08, 1, 0.1), palm: v(0, -0.1, 1), curl: 0.04 },
  press: { at: v(0.2, 0.89, 0.36), fingers: v(0, 0.35, 1), palm: v(0, -1, 0.35), curl: 0.12 },
  hips: { at: v(0.21, 0.79, 0.03), fingers: v(-0.75, -0.45, 0.6), palm: v(-0.6, 0, -0.8), curl: 0.35 },
  show: { at: v(0.58, 1.16, 0.2), fingers: v(1, 0.12, 0.3), palm: v(-0.1, 0.55, 1), curl: 0.1 },
};

/** Rotação que leva y até `dir`, com z virado pra `pole`. */
function basis(dir: V, pole: V) {
  const y = dir.clone().normalize();
  const z = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/** IK de dois ossos: articulação do meio e a direção em que ela dobra. Puxa `end` pro alcance. */
function joint(root: V, end: V, hint: V, a: number, b: number) {
  const dir = end.clone().sub(root);
  const reach = Math.min(dir.length(), a + b - 0.002);
  dir.normalize();
  end.copy(root).addScaledVector(dir, reach);
  const along = (a ** 2 - b ** 2 + reach ** 2) / (2 * reach);
  const out = Math.sqrt(Math.max(0, a ** 2 - along ** 2));
  const pole = hint.clone().addScaledVector(dir, -hint.dot(dir)).normalize();
  return { mid: root.clone().addScaledVector(dir, along).addScaledVector(pole, out), pole };
}

/**
 * Esqueleto Mixamo dirigido por código: cada osso recebe uma rotação no espaço do corpo,
 * relativa à pose original do arquivo. `scene` precisa chegar sem pai, na pose original.
 */
export function createRig(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const bone = (name: string) => {
    const b = scene.getObjectByName(`mixamorig${name}`);
    assert(b != null, `missing bone: ${name}`);
    return b;
  };
  const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  scene.traverse((b) => rest.set(b, b.getWorldQuaternion(new THREE.Quaternion())));

  /** Rotação atual no espaço do corpo, sem depender de matrizes já atualizadas. */
  const spin = (b: THREE.Object3D): THREE.Quaternion =>
    b === scene || !b.parent ? new THREE.Quaternion() : spin(b.parent).multiply(b.quaternion);
  const turn = (b: THREE.Object3D, r: THREE.Quaternion) => {
    const home = rest.get(b);
    assert(home != null && b.parent != null, "bone outside the rig");
    b.quaternion.copy(spin(b.parent).invert().multiply(r).multiply(home));
  };

  const root = bone("Hips");
  const [chest, upper, neck, head] = ["Spine1", "Spine2", "Neck", "Head"].map(bone);

  /** `pole` é pra onde a articulação do meio dobra: os membros quase retos do arquivo não dizem. */
  const limb = (top: THREE.Object3D, mid: THREE.Object3D, end: THREE.Object3D, pole: V) => {
    const [a, b, c] = [at(top), at(mid), at(end)];
    return {
      top, mid, end,
      a: a.distanceTo(b),
      b: b.distanceTo(c),
      restTop: basis(b.clone().sub(a), pole).invert(),
      restMid: basis(c.clone().sub(b), pole).invert(),
    };
  };
  const bendLimb = (l: ReturnType<typeof limb>, from: V, to: V, hint: V) => {
    const { mid, pole } = joint(from, to, hint, l.a, l.b);
    const lower = to.clone().sub(mid);
    turn(l.top, basis(mid.clone().sub(from), pole).multiply(l.restTop));
    const r = basis(lower, pole).multiply(l.restMid);
    turn(l.mid, r);
    return { dir: lower.normalize(), r };
  };

  const arms = ([1, -1] as const).map((side) => {
    const s = side === 1 ? "Left" : "Right";
    const hand = bone(`${s}Hand`);
    const fingersDir = at(bone(`${s}HandMiddle1`)).sub(at(hand)).normalize();
    const across = at(bone(`${s}HandIndex1`)).sub(at(bone(`${s}HandPinky1`)));
    const palm = fingersDir.clone().cross(across).multiplyScalar(side).normalize();
    const hinge = fingersDir.clone().cross(palm).normalize();
    const fingers = ["Index", "Middle", "Ring", "Pinky"].flatMap((name, i) =>
      [1, 2, 3].map((k) => {
        const f = i + 1;
        const b = bone(`${s}Hand${name}${k}`);
        const home = rest.get(b);
        assert(home != null, "bone outside the rig");
        return { b, f, home: b.quaternion.clone(), axis: hinge.clone().applyQuaternion(home.clone().invert()) };
      }),
    );
    const { at: spot, fingers: dir, palm: face, curl } = HANDS.hang;
    return {
      side, hand, fingers,
      limb: limb(bone(`${s}Arm`), bone(`${s}ForeArm`), hand, v(0, 0, -1)),
      restHand: basis(fingersDir, palm).invert(),
      now: { at: spot.clone(), dir: dir.clone(), palm: face.clone(), curl },
    };
  });

  const legs = ([1, -1] as const).map((side) => {
    const s = side === 1 ? "Left" : "Right";
    return { side, foot: bone(`${s}Foot`), limb: limb(bone(`${s}UpLeg`), bone(`${s}Leg`), bone(`${s}Foot`), v(0, 0, 1)) };
  });

  let face: THREE.Mesh | undefined;
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    // testar clique contra a malha com esqueleto é caro; o <Avatar> tem uma cápsula pra isso
    o.raycast = () => {};
    if (o.morphTargetInfluences) face = o;
  });

  const gaze = { x: 0, y: 0 };
  let lean = 0;
  let slouch = 0;
  const euler = (x: number, y: number, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));

  const local = (p: V) => (scene.parent ? scene.parent.worldToLocal(p) : p);

  /** `viewer` é a câmera, no espaço do mundo: parado e sem digitar, ele olha pra ela. */
  return function pose(body: Body, t: number, pointer: { x: number; y: number }, viewer: V, delta: number) {
    const { sit, stride, phase, gesture } = body;
    const typing = gesture === "type";
    const grumpy = gesture === "grumpy";
    const lounge = gesture === "lounge" && sit > 0.5;
    const calm = 1 - stride;
    const hip = lerp(lerp(HIP.stand, HIP.walk, stride), HIP.sit, sit) + Math.abs(Math.cos(phase)) * stride * 0.025;
    // peso passando de uma perna pra outra
    const sway = Math.sin(t * 0.55) * 0.012 * calm * (1 - sit);
    root.position.set(sway, hip, 0);

    // largado no sofá: a bacia inclina junto e as costas encontram o encosto
    slouch = damp(slouch, lounge ? 1 : 0, 4, delta);
    turn(root, euler(-0.2 * slouch, 0));
    lean = damp(lean, typing ? 0.07 : lounge ? -0.26 : grumpy ? 0.1 : sit > 0.5 ? -0.16 : 0.02 + stride * 0.05, 4, delta);
    const breath = Math.sin(t * 1.5) * 0.008;
    const twist = Math.sin(phase) * stride * 0.1;
    turn(chest, euler(lean * 0.6, twist * 0.5, -sway));
    turn(upper, euler(lean - breath, twist, -sway * 0.5));

    const free = !typing && gesture !== "press" && stride < 0.1;
    const eye = local(viewer.clone()).sub(local(at(head)));
    const up = Math.atan2(eye.y, Math.hypot(eye.x, eye.z));
    gaze.y = damp(gaze.y, free ? clamp(Math.atan2(eye.x, eye.z), -0.8, 0.8) + pointer.x * 0.15 : 0, 4, delta);
    gaze.x = damp(gaze.x, free ? clamp(-up, -0.45, 0.2) - pointer.y * 0.08 : 0.03, 4, delta);
    const tilt = Math.sin(t * 0.7) * 0.02 + slouch * 0.05;
    // balança a cabeça, inconformado
    const no = grumpy ? Math.sin(t * 7) * 0.13 * Math.max(0, Math.sin(t * 1.6)) : 0;
    turn(neck, euler(gaze.x * 0.4 + lean * 0.5, gaze.y * 0.4, tilt * 0.5));
    turn(head, euler(gaze.x + (grumpy ? 0.08 : 0), gaze.y + no, tilt));

    scene.updateMatrixWorld(true);

    for (const { side, hand, limb: l, restHand, fingers, now } of arms) {
      const lifted = side === -1 && (gesture === "wave" || gesture === "show" || gesture === "press");
      const relaxed = lounge ? (side === 1 ? "drape" : "thigh") : grumpy ? "hips" : sit > 0.5 ? "lap" : "hang";
      const goal = HANDS[typing || lifted ? (gesture as "type" | "wave" | "show" | "press") : relaxed];
      const k = 1 - Math.exp(-6 * delta);
      now.at.lerp(goal.at, k);
      now.dir.lerp(goal.fingers, k);
      now.palm.lerp(goal.palm, k);
      now.curl = lerp(now.curl, goal.curl, k);

      const waving = lifted && gesture === "wave" ? Math.sin(t * 6.5) : 0;
      const wrist = now.at.clone();
      wrist.x = (wrist.x + waving * 0.045) * side;
      wrist.y += hip - HIP.sit + breath * 0.5;
      wrist.z -= Math.sin(phase) * side * stride * 0.2;
      const dir = v((now.dir.x + waving * 0.3) * side, now.dir.y, now.dir.z);
      const palm = v(now.palm.x * side, now.palm.y, now.palm.z);

      const fore = bendLimb(l, local(at(l.top)), wrist, grumpy ? v(side, -0.1, -0.35) : v(side * 0.55, -1, lifted ? -0.2 : -1));
      const handTurn = basis(dir, palm).multiply(restHand);
      // metade da torção do pulso vai pro antebraço, senão a pele torce toda num ponto só
      const gap = handTurn.clone().multiply(fore.r.clone().invert());
      const angle = 2 * Math.atan2(v(gap.x, gap.y, gap.z).dot(fore.dir), gap.w);
      const half = Math.atan2(Math.sin(angle), Math.cos(angle)) / 2;
      turn(l.mid, new THREE.Quaternion().setFromAxisAngle(fore.dir, half).multiply(fore.r));
      turn(hand, handTurn);

      for (const { b, f, home, axis } of fingers) {
        const tap = typing ? Math.max(0, Math.sin(t * 11 + f * 2.1 + side * 1.4) * Math.sin(t * 2.3 + side + f)) * 0.22 : 0;
        b.quaternion.copy(home).multiply(new THREE.Quaternion().setFromAxisAngle(axis, now.curl + f * 0.02 + tap));
      }
    }

    for (const { side, foot, limb: l } of legs) {
      const swing = phase + (side === 1 ? 0 : Math.PI);
      const reach = Math.sin(swing) * stride;
      const ankle = v(
        side * (lerp(0.1, 0.13, sit) + slouch * 0.06),
        ANKLE + Math.max(0, Math.cos(swing)) * stride * 0.07 + Math.max(0, -reach) * 0.07,
        lerp(side * 0.02, 0.36 + side * (0.03 + slouch * 0.07), sit) + reach * STEP,
      );
      bendLimb(l, local(at(l.top)), ankle, v(side * (0.12 + slouch * 0.3), 0.25, 1));
      turn(foot, euler(-reach * 0.4, side * (0.06 + slouch * 0.2)));
    }

    if (face?.morphTargetInfluences) {
      const [, smile] = face.morphTargetInfluences;
      const wink = (t % 4.3) / 0.16;
      // bravo: olhos apertados e o sorriso ao contrário
      face.morphTargetInfluences[0] = Math.max(wink < 1 ? Math.sin(wink * Math.PI) : 0, grumpy ? 0.3 : 0);
      face.morphTargetInfluences[1] = damp(smile, grumpy ? -0.9 : typing || stride > 0.5 ? 0.05 : 0.5, 3, delta);
    }
  };
}
