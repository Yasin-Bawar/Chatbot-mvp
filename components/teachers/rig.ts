import * as THREE from "three";

/**
 * How every 3D teacher moves: breathing, blinking, looking, listening,
 * thinking, talking with the hands, pointing at the board and celebrating.
 * Each character (character.ts, humans.ts) only builds its own body and face.
 */

export type Mood = "idle" | "hello" | "listening" | "thinking" | "speaking" | "happy";
/** Where the board is, seen by the student. */
export type BoardSide = "right" | "up";

export interface Frame {
  t: number;
  dt: number;
  mood: Mood;
  /** Mouth opening, 0–1. */
  mouth: number;
  /** The teacher is writing or showing something. */
  pointing: boolean;
  board: BoardSide;
  /** Where the student's finger or mouse is, −1…1 (0,0 = straight ahead). */
  look: { x: number; y: number };
  calm: boolean;
}

export interface Character {
  root: THREE.Group;
  /** From the floor to the top of the head, for the camera. */
  height: number;
  update: (f: Frame) => void;
  dispose: () => void;
}

/**
 * `twist` turns the hand around the forearm: 0 = the back of a hanging hand faces
 * the student, π/2 = thumb forward (relaxed), π = palm to the student when raised.
 * `curl` closes the fingers.
 */
export type Pose = { out: number; fwd: number; bend: number; side: number; twist: number; curl: number };

export const damp = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { g: c.getContext("2d")!, texture };
}

export interface Arm {
  s: 1 | -1;
  shoulder: THREE.Object3D;
  elbow: THREE.Object3D;
  hand: THREE.Object3D;
  /** Finger joints, index finger first; each has a second joint as its first child. */
  fingers?: THREE.Object3D[];
  pose: Pose;
}

export interface Rig {
  root: THREE.Group;
  body: THREE.Object3D;
  neck: THREE.Object3D;
  shadow: THREE.Object3D;
  /** The arm on the student's right: the side of the board. */
  right: Arm;
  left: Arm;
  pointer: THREE.Object3D;
  /** How far the arms hang from the body. */
  rest?: number;
  /** Turns the "hand to the ear / chin" poses to fit longer arms. */
  reach?: { listen: Pose; think: Pose };
}

export interface Face {
  open: number;
  blink: number;
  gaze: { x: number; y: number };
  mood: Mood;
}

export const restPose = (rest = 0.22): Pose => ({ out: rest, fwd: 0.05, bend: 0.3, side: 0, twist: 1.25, curl: 0.32 });

/** Moves the body; returns what the face should show. */
export function animate(rig: Rig): (f: Frame) => Face {
  const { root, body, neck, shadow, right, left, pointer } = rig;
  const neckY = neck.position.y;
  const face: Face = { open: 0, blink: 0, gaze: { x: 0, y: 0 }, mood: "idle" };
  const gaze = face.gaze;
  let nextBlink = 1.5;
  const setArm = (a: Arm, to: Pose, speed: number, dt: number) => {
    const p = a.pose;
    p.out = damp(p.out, to.out, speed, dt);
    p.fwd = damp(p.fwd, to.fwd, speed, dt);
    p.bend = damp(p.bend, to.bend, speed, dt);
    p.side = damp(p.side, to.side, speed, dt);
    a.shoulder.rotation.set(-p.fwd, 0, a.s * p.out);
    a.elbow.rotation.set(-p.bend, 0, a.s * p.side);
    p.twist = damp(p.twist, to.twist, speed, dt);
    p.curl = damp(p.curl, to.curl, speed, dt);
    a.hand.rotation.y = a.s * p.twist;
    a.fingers?.forEach((joint, i) => {
      // While holding the stick, the index finger lies along it.
      const c = i === 0 && p.curl > 0.6 ? 0.6 - (p.curl - 0.6) * 0.5 : p.curl + i * 0.03;
      joint.rotation.x = c;
      joint.children[0].rotation.x = c * 1.15;
    });
  };

  let hop = 0;
  let show = 0;
  let lastMood: Mood = "idle";

  return (f) => {
    const { t, dt, mood } = f;
    const move = f.calm ? 0.25 : 1;
    if (mood === "happy" && lastMood !== "happy" && !f.calm) hop = 1;
    lastMood = face.mood = mood;

    const open = (face.open = damp(face.open, f.mouth, 26, dt));
    nextBlink -= dt;
    if (nextBlink < 0) nextBlink = 2.2 + Math.random() * 2.8;
    face.blink = nextBlink < 0.14 ? 1 - Math.abs(nextBlink - 0.07) / 0.07 : 0;

    // Where it looks: at the student, up while thinking, at the board while writing.
    const glance = f.pointing && Math.sin(t * 1.3) > -0.25;
    const toBoard = f.board === "right" ? { x: 0.95, y: 0.15 } : { x: 0.2, y: 1 };
    const aim = glance ? toBoard : mood === "thinking" ? { x: -0.55, y: 0.8 } : f.look;
    gaze.x = damp(gaze.x, aim.x, 7, dt);
    gaze.y = damp(gaze.y, aim.y, 7, dt);

    hop = Math.max(0, hop - dt * 1.7);
    const jump = Math.sin(hop * Math.PI) * 0.16;
    const breathe = Math.sin(t * 1.9) * 0.012 * move;
    root.position.y = jump;
    shadow.position.y = 0.004 - jump;
    body.scale.set(1 - breathe * 0.4, 1 + breathe, 1 - breathe * 0.4);
    body.rotation.z = Math.sin(t * 0.8) * 0.016 * move;
    root.rotation.y = damp(root.rotation.y, f.pointing && f.board === "right" ? 0.34 : gaze.x * 0.1, 4, dt);

    const nod = mood === "speaking" ? Math.sin(t * 5.2) * 0.035 * move + open * 0.045 : mood === "listening" ? Math.max(0, Math.sin(t * 1.6)) * 0.07 * move : 0;
    neck.position.y = neckY + breathe * 0.8;
    neck.rotation.x = damp(neck.rotation.x, -gaze.y * 0.24 + nod, 9, dt);
    neck.rotation.y = damp(neck.rotation.y, gaze.x * 0.42, 6, dt);
    neck.rotation.z = damp(neck.rotation.z, (mood === "listening" ? -0.13 : mood === "thinking" ? 0.09 : 0) + Math.sin(t * 0.9) * 0.022 * move, 5, dt);

    const talk = mood === "speaking";
    const a = Math.sin(t * 2.3);
    const b = Math.sin(t * 1.7 + 1.4);
    let r = restPose(rig.rest);
    let l = restPose(rig.rest);
    if (talk) {
      r = { out: 0.42 + a * 0.14 * move, fwd: 0.35 + b * 0.1 * move, bend: 1.45 + a * 0.3 * move, side: 0.35, twist: 2.35, curl: 0.22 };
      l = { out: 0.38 + b * 0.14 * move, fwd: 0.3 - a * 0.1 * move, bend: 1.3 + b * 0.35 * move, side: 0.3, twist: 2.35, curl: 0.22 };
    }
    if (mood === "listening") l = rig.reach?.listen ?? { out: 1.22, fwd: 0.2, bend: 0.1, side: 2.12, twist: 2.9, curl: 0.35 };
    if (mood === "thinking") r = rig.reach?.think ?? { out: 0.3, fwd: 0.95, bend: 1.75, side: -0.55, twist: 2.5, curl: 0.75 };
    if (mood === "hello") r = { out: 2.05, fwd: 0.12, bend: 0, side: 0.42 + Math.sin(t * 8) * 0.34 * move, twist: Math.PI, curl: 0.06 };
    if (mood === "happy") {
      r = { out: 2.35, fwd: 0.1, bend: 0, side: 0.25 + a * 0.15, twist: Math.PI, curl: 0.06 };
      l = { out: 2.35, fwd: 0.1, bend: 0, side: 0.25 + b * 0.15, twist: Math.PI, curl: 0.06 };
    }
    if (f.pointing)
      r =
        f.board === "right"
          ? { out: 1.72 + a * 0.08 * move, fwd: 0.1, bend: 0.05, side: 0.08 + b * 0.1 * move, twist: 2.8, curl: 1.45 }
          : { out: 2.55 + a * 0.1 * move, fwd: 0.15, bend: 0.05, side: 0.1 + b * 0.1 * move, twist: 2.8, curl: 1.45 };
    setArm(right, r, 7, dt);
    setArm(left, l, 7, dt);
    show = damp(show, f.pointing ? 1 : 0, 9, dt);
    pointer.scale.setScalar(Math.max(0.001, show));
    pointer.visible = show > 0.03;
    return face;
  };
}

/** The wooden stick, held in the hand on the board's side. */
export function pointerStick(keep: <T extends { dispose: () => void }>(x: T) => T, length = 0.62): THREE.Group {
  const stick = new THREE.Group();
  const wood = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.017, length, 12)), keep(new THREE.MeshStandardMaterial({ color: "#8a5a2b", roughness: 0.6 })));
  wood.position.y = -0.07 - length / 2;
  const tip = new THREE.Mesh(keep(new THREE.SphereGeometry(0.026, 14, 10)), keep(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 })));
  tip.position.y = -0.08 - length;
  stick.add(wood, tip);
  stick.scale.setScalar(0.001);
  return stick;
}

/** A soft round shadow under the feet. */
export function floorShadow(keep: <T extends { dispose: () => void }>(x: T) => T, w = 1.7, d = 0.95): THREE.Mesh {
  const { g, texture } = canvas(128, 128);
  keep(texture);
  const shade = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  shade.addColorStop(0, "rgba(30,27,75,.38)");
  shade.addColorStop(1, "rgba(30,27,75,0)");
  g.fillStyle = shade;
  g.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(w, d)),
    keep(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })),
  );
  mesh.position.set(0, 0.004, 0.04);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
