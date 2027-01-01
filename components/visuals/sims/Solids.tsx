"use client";

import * as THREE from "three";
import { solid, type SolidType } from "@/lib/visuals/shapes";
import { fmt } from "../format";
import type { Label, Stage } from "../stage";
import { fitCamera, setLabel, Stage3D, studioLight, type Build, type Model } from "./stage3d";
import type { Readout, SimProps } from "./types";

/**
 * Cube, box, cylinder, cone, pyramid and sphere. "unfold" opens the surface flat,
 * so that students see which pieces the area is made of.
 */

export function solidReadouts(type: SolidType, p: Record<string, number>): Readout[] {
  const s = solid(type, p);
  return [
    { label: "حجم", value: fmt(s.volume), unit: "cm³", tone: "accent" },
    { label: "مساحت سطح", value: fmt(s.surface), unit: "cm²" },
    ...(s.slant ? [{ label: "مایل l", value: fmt(s.slant), unit: "cm" }] : []),
  ];
}

type P = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** One flat or rolled piece of the surface: rows of points, and its outline. */
interface Face {
  part: "base" | "side";
  color: number;
  rows: P[][];
  edges: P[][];
}
interface Mark {
  text: string;
  at: P;
  /** The line that is being measured. */
  line?: [P, P];
}
interface Shape {
  faces: Face[];
  marks: Mark[];
  /** Turns the opened net towards the student. */
  turn: number;
  middle: P;
}

const BASE = 0xfbbf24;
const SIDE = 0x6366f1;
const PAIRS = [0x6366f1, 0x34d399, 0xfbbf24] as const;

const quad = (part: Face["part"], color: number, a: P, b: P, c: P, d: P): Face => ({ part, color, rows: [[a, b], [d, c]], edges: [[a, b, c, d, a]] });
function disc(part: Face["part"], color: number, middle: P, x: P, y: P, r: number): Face {
  const ring = Array.from({ length: 65 }, (_, i) => {
    const t = (i / 64) * Math.PI * 2;
    return middle.clone().addScaledVector(x, Math.cos(t) * r).addScaledVector(y, Math.sin(t) * r);
  });
  return { part, color, rows: [ring.map(() => middle.clone()), ring], edges: [ring] };
}
const X = v(1, 0, 0);

function boxShape(a: number, b: number, c: number, t: number, names: [string, string, string], pairs: boolean): Shape {
  const q = (t * Math.PI) / 2;
  const [sin, cos] = [Math.sin(q), Math.cos(q)];
  const [x, z] = [a / 2, b / 2];
  const color = (i: 0 | 1 | 2) => (pairs ? PAIRS[i] : SIDE);
  const side = (p1: P, p2: P, out: P, i: 0 | 1 | 2) => {
    const d = out.clone().multiplyScalar(sin * c).add(v(0, cos * c, 0));
    return quad("side", color(i), p1, p2, p2.clone().add(d), p1.clone().add(d));
  };
  // The lid hangs on the back wall.
  const hinge = v(0, cos * c, -z - sin * c);
  const lid = v(0, Math.sin(2 * q) * b, Math.cos(2 * q) * b);
  const l1 = hinge.clone().add(v(-x, 0, 0));
  const l2 = hinge.clone().add(v(x, 0, 0));
  return {
    faces: [
      quad("base", color(2), v(-x, 0, -z), v(x, 0, -z), v(x, 0, z), v(-x, 0, z)),
      side(v(-x, 0, z), v(x, 0, z), v(0, 0, 1), 0),
      side(v(-x, 0, -z), v(x, 0, -z), v(0, 0, -1), 0),
      side(v(x, 0, -z), v(x, 0, z), v(1, 0, 0), 1),
      side(v(-x, 0, -z), v(-x, 0, z), v(-1, 0, 0), 1),
      quad("base", color(2), l1, l2, l2.clone().add(lid), l1.clone().add(lid)),
    ],
    marks:
      t < 0.02
        ? [
            { text: names[0], at: v(0, -0.06 * c, z + 0.04 * a) },
            { text: names[1], at: v(x + 0.06 * a, 0, 0) },
            { text: names[2], at: v(x, c / 2, z) },
          ]
        : [],
    turn: t * 1.15,
    middle: v(0, (c / 2) * (1 - t), (-t * b) / 2),
  };
}

function shapeOf(type: SolidType, p: Record<string, number>, t: number): Shape {
  const say = (name: string, value: number) => `${name} = ${fmt(value)}`;
  if (type === "cube") return boxShape(p.a, p.a, p.a, t, [say("a", p.a), say("a", p.a), say("a", p.a)], false);
  if (type === "box") return boxShape(p.a, p.b, p.c, t, [say("a", p.a), say("b", p.b), say("c", p.c)], true);

  const { r, h } = p;
  if (type === "cylinder") {
    // The wall unrolls: its bend gets weaker, its length stays 2πr.
    const bend = Math.max(1e-4, (1 - t) / r);
    const wall = (y: number) =>
      Array.from({ length: 73 }, (_, i) => {
        const s = (i / 72 - 0.5) * 2 * Math.PI * r;
        return v(Math.sin(bend * s) / bend, y, r - (1 - Math.cos(bend * s)) / bend);
      });
    const q = (t * Math.PI) / 2;
    const low = wall(0);
    const high = wall(h);
    const down = v(0, -Math.sin(q), -Math.cos(q));
    const up = v(0, Math.sin(q), -Math.cos(q));
    return {
      faces: [
        { part: "side", color: SIDE, rows: [low, high], edges: [low, high, [low[0], high[0]], [low[72], high[72]]] },
        disc("base", BASE, v(0, 0, r).addScaledVector(down, r), X, down, r),
        disc("base", BASE, v(0, h, r).addScaledVector(up, r), X, up, r),
      ],
      marks:
        t < 0.02
          ? [
              { text: say("r", r), at: v(r / 2, h, 0), line: [v(0, h, 0), v(r, h, 0)] },
              { text: say("h", h), at: v(-r, h / 2, 0), line: [v(-r, 0, 0), v(-r, h, 0)] },
            ]
          : t > 0.98
            ? [
                { text: `2πr = ${fmt(2 * Math.PI * r)}`, at: v(r * 1.9, 0, r), line: [low[0], low[72]] },
                { text: say("h", h), at: v(-Math.PI * r, h / 2, r), line: [low[0], high[0]] },
                { text: "πr²", at: v(0, h + r, r) },
              ]
            : [],
      turn: 0,
      middle: v(0, h / 2, r * t),
    };
  }
  if (type === "cone") {
    const l = Math.hypot(r, h);
    const top = v(0, h, 0);
    const front = v(0, -h / l, r / l);
    const out = v(0, r / l, h / l);
    const narrow = Math.asin(r / l);
    const open = narrow + (Math.PI / 2 - narrow) * t;
    const axis = front.clone().multiplyScalar(Math.cos(open)).addScaledVector(out, -Math.sin(open));
    const across = front.clone().addScaledVector(axis, -Math.cos(open)).divideScalar(Math.sin(open));
    const reach = (Math.PI * r) / (l * Math.sin(open));
    const rim = Array.from({ length: 73 }, (_, i) => {
      const f = (i / 72 - 0.5) * 2 * reach;
      return top
        .clone()
        .addScaledVector(axis, l * Math.cos(open))
        .addScaledVector(across, l * Math.sin(open) * Math.cos(f))
        .addScaledVector(X, l * Math.sin(open) * Math.sin(f));
    });
    const hinge = top.clone().addScaledVector(front, l);
    const q = (Math.PI - Math.atan2(h, r)) * t;
    const dir = v(0, -Math.sin(q), -Math.cos(q));
    return {
      faces: [
        { part: "side", color: SIDE, rows: [rim.map(() => top.clone()), rim], edges: [rim, [top, rim[0]], [top, rim[72]]] },
        disc("base", BASE, hinge.clone().addScaledVector(dir, r), X, dir, r),
      ],
      marks:
        t < 0.02
          ? [
              { text: say("r", r), at: v(r / 2, 0, 0), line: [v(0, 0, 0), v(r, 0, 0)] },
              { text: say("h", h), at: v(0, h * 0.45, 0), line: [v(0, 0, 0), top] },
              { text: say("l", l), at: v(r * 0.55, h * 0.5, 0), line: [v(r, 0, 0), top] },
            ]
          : t > 0.98
            ? [
                { text: say("l", l), at: top.clone().lerp(rim[0], 0.55), line: [top, rim[0]] },
                { text: "πrl", at: top.clone().lerp(hinge, 0.6) },
                { text: "πr²", at: hinge.clone().addScaledVector(dir, r) },
              ]
            : [],
      turn: t * Math.atan2(r, h),
      middle: v(0, (h / 2) * (1 - t), 0),
    };
  }
  // Pyramid on a square.
  const a = p.a;
  const l = Math.hypot(a / 2, h);
  const q = (Math.PI - Math.atan2(h, a / 2)) * (1 - t);
  const faces = [0, 1, 2, 3].map((i): Face => {
    const turn = (i * Math.PI) / 2;
    const away = v(Math.sin(turn), 0, Math.cos(turn));
    const along = v(Math.cos(turn), 0, -Math.sin(turn));
    const mid = away.clone().multiplyScalar(a / 2);
    const tip = mid.clone().addScaledVector(away, l * Math.cos(q)).add(v(0, l * Math.sin(q), 0));
    const p1 = mid.clone().addScaledVector(along, -a / 2);
    const p2 = mid.clone().addScaledVector(along, a / 2);
    return { part: "side", color: SIDE, rows: [[p1, p2], [tip, tip.clone()]], edges: [[p1, p2, tip, p1]] };
  });
  const s = a / 2;
  return {
    faces: [quad("base", BASE, v(-s, 0, -s), v(s, 0, -s), v(s, 0, s), v(-s, 0, s)), ...faces],
    marks:
      t < 0.02
        ? [
            { text: say("a", a), at: v(0, 0, s), line: [v(-s, 0, s), v(s, 0, s)] },
            { text: say("h", h), at: v(0, h * 0.45, 0), line: [v(0, 0, 0), v(0, h, 0)] },
            { text: say("l", l), at: v(s / 2, h / 2, 0), line: [v(s, 0, 0), v(0, h, 0)] },
          ]
        : t > 0.98
          ? [
              { text: "a²", at: v(0, 0, 0) },
              { text: say("l", l), at: v(0, 0, s + l / 2), line: [v(0, 0, s), v(0, 0, s + l)] },
            ]
          : [],
    turn: t * 1.15,
    middle: v(0, (h / 2) * (1 - t), 0),
  };
}

function geometryOf(rows: P[][]): THREE.BufferGeometry {
  const cols = rows[0].length;
  const pos = rows.flat().flatMap((q) => [q.x, q.y, q.z]);
  const index: number[] = [];
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const k = j * cols + i;
      index.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const INK = new THREE.Color(0x1e293b);

function clear(group: THREE.Group) {
  for (const child of [...group.children]) {
    group.remove(child);
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material)?.dispose();
  }
}

function build(type: Exclude<SolidType, "sphere">): Build {
  return (stage: Stage): Model => {
    studioLight(stage);
    const holder = new THREE.Group();
    const group = new THREE.Group();
    holder.add(group);
    stage.scene.add(holder);
    fitCamera(stage, 1.36, [0.35, 0.42, 1]);
    const marks: Label[] = [];
    let drawn = "";
    let size = 1;
    const at = new THREE.Vector3();
    return {
      pick: [group],
      update(now, dt) {
        const t = (now.p.unfold ?? 0) / 100;
        const key = JSON.stringify([now.p, now.sel]);
        if (key !== drawn) {
          drawn = key;
          clear(group);
          const shape = shapeOf(type, now.p, t);
          const some = now.sel.length > 0;
          for (const f of shape.faces) {
            const on = now.sel.includes(f.part);
            const mesh = new THREE.Mesh(
              geometryOf(f.rows),
              new THREE.MeshStandardMaterial({
                color: f.color,
                roughness: 0.55,
                side: THREE.DoubleSide,
                transparent: true,
                // Closed solids are a little clear, so that r and h inside can be seen.
                opacity: some && !on ? 0.12 : t < 0.02 && !on ? 0.62 : 0.95,
                depthWrite: t >= 0.02,
              }),
            );
            mesh.userData.part = f.part;
            group.add(mesh);
            for (const e of f.edges) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(e), new THREE.LineBasicMaterial({ color: INK })));
          }
          const line = new THREE.LineBasicMaterial({ color: 0xdc2626, depthTest: false });
          for (const m of shape.marks) if (m.line) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(m.line), line.clone()));
          line.dispose();
          // Everything keeps its real proportions and fills the picture.
          const box = new THREE.Box3();
          for (const child of group.children) {
            const { geometry } = child as THREE.Mesh;
            geometry.computeBoundingBox();
            box.union(geometry.boundingBox!);
          }
          const span = box.getSize(at).length() / 2 || 1;
          size = 1.3 / span;
          shape.marks.forEach((m, i) => {
            marks[i] ??= stage.addLabel("", v(0, 0, 0), { className: "visual-label-size", priority: 3 - i });
            setLabel(marks[i], m.text);
            marks[i].el.dataset.x = `${m.at.x},${m.at.y},${m.at.z}`;
          });
          marks.forEach((m, i) => (m.visible = i < shape.marks.length));
          box.getCenter(at);
          group.position.copy(at).negate();
          holder.userData.turn = shape.turn;
        }
        const k = Math.min(1, dt * 8);
        const s = holder.scale.x + (size - holder.scale.x) * k;
        holder.scale.setScalar(s);
        holder.rotation.x += ((holder.userData.turn as number) - holder.rotation.x) * k;
        holder.updateMatrixWorld(true);
        for (const m of marks) {
          if (!m.visible) continue;
          const [x, y, z] = m.el.dataset.x!.split(",").map(Number);
          m.position.copy(group.localToWorld(at.set(x, y, z)));
        }
      },
    };
  };
}

function buildSphere(stage: Stage): Model {
  studioLight(stage);
  const group = new THREE.Group();
  stage.scene.add(group);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshStandardMaterial({ color: SIDE, roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false }));
  const lines = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, k) => v(Math.cos((k / 96) * Math.PI * 2), 0, Math.sin((k / 96) * Math.PI * 2)))),
      new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: i ? 0.35 : 0.9 }),
    );
    if (i) ring.rotation.set(Math.PI / 2, 0, ((i - 1) * Math.PI) / 2);
    lines.add(ring);
  }
  const radius = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v(0, 0, 0), v(1, 0, 0)]), new THREE.LineBasicMaterial({ color: 0xdc2626, depthTest: false }));
  const tin = new THREE.Group();
  tin.add(
    new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2, 64, 1, true), new THREE.MeshStandardMaterial({ color: BASE, side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false })),
    ...[-1, 1].map((y) => {
      const ring = lines.children[0].clone() as THREE.LineLoop;
      ring.position.y = y;
      return ring;
    }),
  );
  group.add(ball, lines, radius, tin);
  const r = stage.addLabel("", v(0.5, 0, 0), { className: "visual-label-size", priority: 3 });
  const share = stage.addLabel("حجم کره = ۲/۳ حجم استوانه", v(0, 1.25, 0), { priority: 2 });
  fitCamera(stage, 1.36, [0.35, 0.35, 1]);
  return {
    update(now, dt) {
      const inTin = now.p.box > 0.5;
      // The slider changes the size on screen, but never so much that it leaves the picture.
      const size = (inTin ? 0.55 : 0.6) + 0.45 * (now.p.r / 6);
      const s = group.scale.x + (size - group.scale.x) * Math.min(1, dt * 8);
      group.scale.setScalar(s);
      tin.visible = inTin;
      share.visible = inTin;
      share.position.set(0, s * 1.18, 0);
      r.position.set(s / 2, 0, 0);
      setLabel(r, `r = ${fmt(now.p.r)}`);
    },
  };
}

const BUILDS: Record<SolidType, Build> = {
  cube: build("cube"),
  box: build("box"),
  cylinder: build("cylinder"),
  cone: build("cone"),
  pyramid: build("pyramid"),
  sphere: buildSphere,
};
export const solidCanvas = (type: SolidType) => {
  const Solid = (now: SimProps) => <Stage3D now={now} build={BUILDS[type]} />;
  return Solid;
};
