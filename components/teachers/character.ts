import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * «چراغ», the 3D teacher: a small robot with a lamp on its head. Built from
 * simple shapes in code, so there is nothing to download. It is not a person
 * on purpose: it suits every student and never looks like a real teacher.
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
  update: (f: Frame) => void;
  dispose: () => void;
}

type Pose = { out: number; fwd: number; bend: number; side: number };

const CREAM = "#f7f1e6";
const BRASS = "#d8a23a";
const DARK = "#1d2140";
const GLOW = "#ffd98a";

const damp = (from: number, to: number, speed: number, dt: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { g: c.getContext("2d")!, texture };
}

/** A band of diamonds, like the embroidery on Afghan waistcoats. */
function embroidery(color: string) {
  const { g, texture } = canvas(128, 64);
  g.fillStyle = "#fff7e0";
  g.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 2; i++) {
    const x = i * 64 + 32;
    for (const [r, c] of [[30, color], [20, BRASS], [10, "#fff7e0"]] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x, 32 - r);
      g.lineTo(x + r, 32);
      g.lineTo(x, 32 + r);
      g.lineTo(x - r, 32);
      g.fill();
    }
  }
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function sign(text: string, color: string) {
  const { g, texture } = canvas(256, 256);
  g.fillStyle = "#fffaf0";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = 132;
  do g.font = `900 ${size}px "Vazirmatn Variable", Vazirmatn, sans-serif`;
  while (g.measureText(text).width > 190 && (size -= 6) > 30);
  g.fillText(text, 128, 138);
  return texture;
}

export function createCharacter(color: string, chest: string): Character {
  const root = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x);

  const mat = (c: string, roughness = 0.45, metalness = 0) => keep(new THREE.MeshStandardMaterial({ color: c, roughness, metalness }));
  const cream = keep(new THREE.MeshPhysicalMaterial({ color: CREAM, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
  const vest = mat(color, 0.75);
  const vestDark = mat(new THREE.Color(color).multiplyScalar(0.62).getStyle(), 0.8);
  const brass = mat(BRASS, 0.28, 0.75);
  const dark = mat(DARK, 0.35);
  const trimTexture = keep(embroidery(color));
  const trim = keep(new THREE.MeshStandardMaterial({ map: trimTexture, roughness: 0.8 }));

  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  /* ---- legs ---- */
  for (const s of [-1, 1]) {
    add(root, new THREE.CapsuleGeometry(0.115, 0.16, 6, 16), dark, s * 0.2, 0.27, 0);
    add(root, new THREE.SphereGeometry(0.175, 24, 16), brass, s * 0.21, 0.09, 0.07).scale.set(0.95, 0.55, 1.35);
  }

  /* ---- body ---- */
  const body = new THREE.Group();
  body.position.y = 0.36;
  root.add(body);
  const outline = (grow: number) =>
    [
      [0.02, 0], [0.3, 0.02], [0.46, 0.14], [0.52, 0.34], [0.5, 0.56], [0.41, 0.77], [0.27, 0.89], [0.15, 0.94],
    ].map(([r, y]) => new THREE.Vector2(r + (r > 0.1 ? grow : 0), y));
  const smooth = (points: THREE.Vector2[]) => new THREE.SplineCurve(points).getPoints(36);
  add(body, new THREE.LatheGeometry(smooth(outline(0)), 56), cream);
  // The waistcoat: open at the front (the gap faces +z).
  const gap = 0.52;
  const cloth = smooth(outline(0.022).slice(1, 7));
  const coat = add(body, new THREE.LatheGeometry(cloth, 56, gap, Math.PI * 2 - gap * 2), vest);
  (coat.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  const band = (y0: number, y1: number, grow: number) => {
    const at = (y: number) => {
      const p = cloth.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
      return new THREE.Vector2(p.x + grow, y);
    };
    const g = new THREE.LatheGeometry([at(y0), at((y0 + y1) / 2), at(y1)], 56, gap, Math.PI * 2 - gap * 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 11);
    return add(body, g, trim);
  };
  trim.side = THREE.DoubleSide;
  band(0.09, 0.19, 0.012);
  // Waistcoat edges down the front.
  for (const s of [-1, 1]) {
    const edge = new THREE.CatmullRomCurve3(cloth.map((p) => new THREE.Vector3(Math.sin(gap) * p.x * s, p.y, Math.cos(gap) * p.x)));
    add(body, new THREE.TubeGeometry(edge, 30, 0.021, 8), brass);
  }
  add(body, new THREE.TorusGeometry(0.2, 0.05, 12, 40), vestDark, 0, 0.92, 0).rotation.x = Math.PI / 2;
  // The subject's sign, like a badge.
  const badge = new THREE.Group();
  badge.position.set(0, 0.43, 0.515);
  badge.rotation.x = -0.02;
  body.add(badge);
  add(badge, new THREE.CylinderGeometry(0.172, 0.172, 0.04, 40), brass).rotation.x = Math.PI / 2;
  const signTexture = keep(sign(chest, color));
  add(badge, new THREE.CircleGeometry(0.15, 40), keep(new THREE.MeshBasicMaterial({ map: signTexture, toneMapped: false })), 0, 0, 0.0215);

  /* ---- head ---- */
  const neck = new THREE.Group();
  neck.position.y = 1.32;
  root.add(neck);
  add(neck, new THREE.CylinderGeometry(0.1, 0.13, 0.16, 24), dark, 0, 0.0, 0);
  const head = new THREE.Group();
  head.position.y = 0.44;
  neck.add(head);
  add(head, new RoundedBoxGeometry(1.06, 0.8, 0.76, 8, 0.3), cream);
  add(head, new RoundedBoxGeometry(0.9, 0.63, 0.12, 6, 0.058), dark, 0, -0.005, 0.34);
  for (const s of [-1, 1]) {
    const ear = add(head, new THREE.CylinderGeometry(0.15, 0.17, 0.09, 32), brass, s * 0.55, 0, 0);
    ear.rotation.z = Math.PI / 2;
    add(head, new THREE.SphereGeometry(0.085, 20, 14), vest, s * 0.6, 0, 0);
  }

  // The face is drawn on a screen.
  const FW = 384;
  const FH = 264;
  const face = canvas(FW, FH);
  keep(face.texture);
  const screen = new THREE.PlaneGeometry(0.84, 0.578, 12, 1);
  add(head, screen, keep(new THREE.MeshBasicMaterial({ map: face.texture, transparent: true, toneMapped: false })), 0, -0.005, 0.403);

  /* ---- the lamp ---- */
  const lamp = new THREE.Group();
  lamp.position.y = 0.39;
  head.add(lamp);
  add(lamp, new THREE.CylinderGeometry(0.2, 0.25, 0.09, 36), brass, 0, 0.03, 0);
  add(lamp, new THREE.TorusGeometry(0.19, 0.022, 10, 36), brass, 0, 0.085, 0).rotation.x = Math.PI / 2;
  const glassShape = smooth([[0.14, 0], [0.2, 0.09], [0.19, 0.2], [0.11, 0.31], [0.085, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)));
  const glass = keep(
    new THREE.MeshPhysicalMaterial({ color: "#fff6df", transparent: true, opacity: 0.16, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  );
  add(lamp, new THREE.LatheGeometry(glassShape, 40), glass, 0, 0.09, 0).renderOrder = 3;
  add(lamp, new THREE.CylinderGeometry(0.095, 0.095, 0.03, 28), brass, 0, 0.455, 0);
  const flameShape = (k: number) => smooth([[0, 0], [0.055, 0.045], [0.06, 0.1], [0.03, 0.17], [0, 0.235]].map(([x, y]) => new THREE.Vector2(x * k, y * k)));
  const flameOuter = add(lamp, new THREE.LatheGeometry(flameShape(1.15), 24), keep(new THREE.MeshBasicMaterial({ color: "#ff8a1f", transparent: true, opacity: 0.95, toneMapped: false })), 0, 0.11, 0);
  const flameInner = add(lamp, new THREE.LatheGeometry(flameShape(0.7), 20), keep(new THREE.MeshBasicMaterial({ color: "#fff0a8", toneMapped: false })), 0, 0.12, 0);
  flameInner.renderOrder = 1;
  const light = new THREE.PointLight("#ffbf62", 1.2, 4, 1.6);
  light.position.set(0, 0.25, 0.25);
  lamp.add(light);
  const halo = canvas(128, 128);
  keep(halo.texture);
  const glow = halo.g.createRadialGradient(64, 64, 4, 64, 64, 64);
  glow.addColorStop(0, "rgba(255,196,92,.75)");
  glow.addColorStop(0.4, "rgba(255,190,90,.22)");
  glow.addColorStop(1, "rgba(255,190,90,0)");
  halo.g.fillStyle = glow;
  halo.g.fillRect(0, 0, 128, 128);
  const aura = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: halo.texture, toneMapped: false, transparent: true, depthWrite: false })));
  aura.position.set(0, 0.22, 0);
  aura.scale.setScalar(1.15);
  lamp.add(aura);

  /* ---- arms ---- */
  const arm = (s: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.45, 1.08, 0.02);
    root.add(shoulder);
    add(shoulder, new THREE.SphereGeometry(0.125, 24, 18), vest);
    add(shoulder, new THREE.CapsuleGeometry(0.08, 0.22, 6, 18), vest, 0, -0.17, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    shoulder.add(elbow);
    add(elbow, new THREE.SphereGeometry(0.084, 20, 14), brass);
    add(elbow, new THREE.CapsuleGeometry(0.069, 0.17, 6, 18), cream, 0, -0.14, 0);
    const hand = new THREE.Group();
    hand.position.y = -0.31;
    elbow.add(hand);
    add(hand, new THREE.TorusGeometry(0.066, 0.024, 10, 24), brass, 0, 0.03, 0).rotation.x = Math.PI / 2;
    add(hand, new THREE.SphereGeometry(0.092, 22, 16), cream, 0, -0.045, 0).scale.set(1, 1.05, 0.72);
    for (let i = -1; i <= 1; i++) {
      const finger = add(hand, new THREE.CapsuleGeometry(0.027, 0.075, 4, 12), cream, i * 0.05, -0.145, 0);
      finger.rotation.z = i * 0.14;
    }
    const thumb = add(hand, new THREE.CapsuleGeometry(0.027, 0.055, 4, 12), cream, -s * 0.095, -0.05, 0.02);
    thumb.rotation.z = -s * 0.9;
    return { s, shoulder, elbow, hand, pose: { out: 0.2, fwd: 0, bend: 0.25, side: 0 } as Pose };
  };
  const right = arm(1); // on the student's right: the side of the board
  const left = arm(-1);
  // A pointer that appears when it teaches on the board.
  const pointer = new THREE.Group();
  add(pointer, new THREE.CylinderGeometry(0.012, 0.017, 0.62, 12), mat("#8a5a2b", 0.6), 0, -0.38, 0);
  add(pointer, new THREE.SphereGeometry(0.026, 14, 10), mat("#ffffff", 0.6), 0, -0.7, 0);
  right.hand.add(pointer);
  pointer.scale.setScalar(0.001);

  /* ---- soft shadow on the floor ---- */
  const sh = canvas(128, 128);
  keep(sh.texture);
  const shade = sh.g.createRadialGradient(64, 64, 6, 64, 64, 62);
  shade.addColorStop(0, "rgba(30,27,75,.38)");
  shade.addColorStop(1, "rgba(30,27,75,0)");
  sh.g.fillStyle = shade;
  sh.g.fillRect(0, 0, 128, 128);
  const shadow = add(root, new THREE.PlaneGeometry(1.7, 0.95), keep(new THREE.MeshBasicMaterial({ map: sh.texture, transparent: true, depthWrite: false })), 0, 0.004, 0.04);
  shadow.rotation.x = -Math.PI / 2;

  /* ---- the face ---- */
  let open = 0;
  let nextBlink = 1.5;
  let blink = 0;
  const gaze = { x: 0, y: 0 };
  const drawFace = (f: Frame) => {
    const { g } = face;
    g.clearRect(0, 0, FW, FH);
    g.fillStyle = DARK;
    g.beginPath();
    g.roundRect(0, 0, FW, FH, 60);
    g.fill();
    g.strokeStyle = g.fillStyle = GLOW;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.shadowColor = "rgba(255,190,80,.8)";
    g.shadowBlur = 16;
    const ex = gaze.x * 20;
    const ey = gaze.y * -13;
    for (const s of [-1, 1]) {
      const x = FW / 2 + s * 78 + ex;
      const y = 104 + ey;
      if (f.mood === "happy" || f.mood === "hello") {
        g.lineWidth = 15;
        g.beginPath();
        g.arc(x, y + 16, 27, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      } else {
        const tall = f.mood === "listening" ? 37 : f.mood === "thinking" ? 24 : 32;
        const h = Math.max(4, tall * (1 - blink));
        g.beginPath();
        g.ellipse(x, y, 21, h, 0, 0, Math.PI * 2);
        g.fill();
        if (h > 14) {
          g.save();
          g.shadowBlur = 0;
          g.fillStyle = "#fffdf4";
          g.beginPath();
          g.arc(x - 7, y - h * 0.38, 6, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
      // Eyebrows show what it feels.
      const lift = f.mood === "listening" ? 10 : f.mood === "thinking" ? (s > 0 ? 13 : -3) : f.mood === "speaking" ? open * 6 : 2;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x - 20, y - 48 - lift + (s > 0 ? 0 : 5));
      g.quadraticCurveTo(x, y - 60 - lift, x + 20, y - 48 - lift + (s > 0 ? 5 : 0));
      g.stroke();
    }
    // Mouth
    const mx = FW / 2 + ex * 0.6;
    const my = 194 + ey * 0.5;
    if (open > 0.08) {
      const w = 40 - open * 9;
      const h = 7 + open * 27;
      g.beginPath();
      g.ellipse(mx, my, w, h, 0, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = "#7a2b35";
      g.beginPath();
      g.ellipse(mx, my + 1, w - 8, Math.max(1, h - 7), 0, 0, Math.PI * 2);
      g.fill();
      if (h > 16) {
        g.fillStyle = "#f08a86";
        g.save();
        g.clip();
        g.beginPath();
        g.ellipse(mx, my + h * 0.72, w * 0.55, h * 0.45, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    } else {
      g.lineWidth = 11;
      g.beginPath();
      if (f.mood === "thinking") {
        g.moveTo(mx - 20, my + 5);
        g.lineTo(mx + 20, my - 2);
      } else {
        const r = f.mood === "happy" || f.mood === "hello" ? 40 : 31;
        g.arc(mx, my - r * 0.55, r, Math.PI * 0.2, Math.PI * 0.8);
      }
      g.stroke();
    }
    // Cheeks
    g.shadowBlur = 0;
    g.fillStyle = f.mood === "happy" || f.mood === "hello" ? "rgba(255,132,120,.5)" : "rgba(255,132,120,.22)";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(FW / 2 + s * 134 + ex * 0.4, 158 + ey * 0.4, 24, 14, 0, 0, Math.PI * 2);
      g.fill();
    }
    face.texture.needsUpdate = true;
  };

  const setArm = (a: typeof right, to: Pose, speed: number, dt: number) => {
    const p = a.pose;
    p.out = damp(p.out, to.out, speed, dt);
    p.fwd = damp(p.fwd, to.fwd, speed, dt);
    p.bend = damp(p.bend, to.bend, speed, dt);
    p.side = damp(p.side, to.side, speed, dt);
    a.shoulder.rotation.set(-p.fwd, 0, a.s * p.out);
    a.elbow.rotation.set(-p.bend, 0, a.s * p.side);
  };

  let hop = 0;
  let show = 0;
  let lastMood: Mood = "idle";

  return {
    root,
    update(f) {
      const { t, dt, mood } = f;
      const move = f.calm ? 0.25 : 1;
      if (mood === "happy" && lastMood !== "happy" && !f.calm) hop = 1;
      lastMood = mood;

      open = damp(open, f.mouth, 26, dt);
      nextBlink -= dt;
      if (nextBlink < 0) nextBlink = 2.2 + Math.random() * 2.8;
      blink = nextBlink < 0.14 ? 1 - Math.abs(nextBlink - 0.07) / 0.07 : 0;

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
      neck.position.y = 1.32 + breathe * 0.8;
      neck.rotation.x = damp(neck.rotation.x, -gaze.y * 0.24 + nod, 9, dt);
      neck.rotation.y = damp(neck.rotation.y, gaze.x * 0.42, 6, dt);
      neck.rotation.z = damp(neck.rotation.z, (mood === "listening" ? -0.13 : mood === "thinking" ? 0.09 : 0) + Math.sin(t * 0.9) * 0.022 * move, 5, dt);

      const talk = mood === "speaking";
      const a = Math.sin(t * 2.3);
      const b = Math.sin(t * 1.7 + 1.4);
      let r: Pose = { out: 0.22, fwd: 0.05, bend: 0.3, side: 0 };
      let l: Pose = { out: 0.22, fwd: 0.05, bend: 0.3, side: 0 };
      if (talk) {
        r = { out: 0.42 + a * 0.14 * move, fwd: 0.35 + b * 0.1 * move, bend: 1.45 + a * 0.3 * move, side: 0.35 };
        l = { out: 0.38 + b * 0.14 * move, fwd: 0.3 - a * 0.1 * move, bend: 1.3 + b * 0.35 * move, side: 0.3 };
      }
      if (mood === "listening") l = { out: 1.22, fwd: 0.2, bend: 0.1, side: 2.12 };
      if (mood === "thinking") r = { out: 0.3, fwd: 0.95, bend: 1.75, side: -0.55 };
      if (mood === "hello") r = { out: 2.05, fwd: 0.12, bend: 0, side: 0.42 + Math.sin(t * 8) * 0.34 * move };
      if (mood === "happy") {
        r = { out: 2.35, fwd: 0.1, bend: 0, side: 0.25 + a * 0.15 };
        l = { out: 2.35, fwd: 0.1, bend: 0, side: 0.25 + b * 0.15 };
      }
      if (f.pointing)
        r =
          f.board === "right"
            ? { out: 1.72 + a * 0.08 * move, fwd: 0.1, bend: 0.05, side: 0.08 + b * 0.1 * move }
            : { out: 2.55 + a * 0.1 * move, fwd: 0.15, bend: 0.05, side: 0.1 + b * 0.1 * move };
      setArm(right, r, 7, dt);
      setArm(left, l, 7, dt);
      show = damp(show, f.pointing ? 1 : 0, 9, dt);
      pointer.scale.setScalar(Math.max(0.001, show));
      pointer.visible = show > 0.03;

      // The flame flickers, and grows with the voice.
      const flicker = 1 + (Math.sin(t * 11) * 0.05 + Math.sin(t * 17.3) * 0.04) * move;
      const strength = 1 + open * 0.38 + (mood === "listening" ? 0.12 : 0);
      flameOuter.scale.set(flicker, flicker * strength, flicker);
      flameInner.scale.set(1, (2 - flicker) * strength, 1);
      light.intensity = 1.1 * flicker * strength;
      aura.scale.setScalar(1.12 * (0.94 + strength * 0.08) * flicker);
      (aura.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.72 * strength);

      drawFace(f);
    },
    dispose() {
      trash.forEach((x) => x.dispose());
    },
  };
}
