"use client";

import { useRef } from "react";
import * as THREE from "three";
import { NEED_FA, photosynthesis } from "@/lib/visuals/nature";
import { fmt } from "../format";
import type { Stage } from "../stage";
import { C, seeded, text, useAnimatedCanvas } from "./canvas";
import { emphasize, fitCamera, partLabels, Stage3D, studioLight, type Model } from "./stage3d";
import { tagger, tapped, type Zone } from "./tags";
import type { Readout, SimProps } from "./types";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const skin = (color: number, opacity = 1, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, transparent: opacity < 1, opacity, ...extra });
const tube = (pts: THREE.Vector3[], r: number, material: THREE.Material, closed = false) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), pts.length * 6, r, 10, closed), material);

/* ---------- the cell ---------- */

export function cellReadouts(p: Record<string, number>): Readout[] {
  return [{ label: "حجره", value: p.plant > 0.5 ? "نباتی" : "حیوانی", tone: "accent" }];
}

/** One kind of cell: its parts by name, and where their labels go. */
function cellModel(plant: boolean) {
  const group = new THREE.Group();
  const parts = new Map<string, THREE.Object3D[]>();
  const at: Record<string, THREE.Vector3> = {};
  const add = (id: string, o: THREE.Object3D, label?: THREE.Vector3) => {
    o.userData.part = id;
    parts.set(id, [...(parts.get(id) ?? []), o]);
    group.add(o);
    if (label) at[id] = label;
  };
  const dots: THREE.Vector3[] = [];

  if (plant) {
    const outline = (w: number, h: number, r: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w + r, -h);
      s.lineTo(w - r, -h);
      s.quadraticCurveTo(w, -h, w, -h + r);
      s.lineTo(w, h - r);
      s.quadraticCurveTo(w, h, w - r, h);
      s.lineTo(-w + r, h);
      s.quadraticCurveTo(-w, h, -w, h - r);
      s.lineTo(-w, -h + r);
      s.quadraticCurveTo(-w, -h, -w + r, -h);
      return s;
    };
    const frame = (w: number, h: number, thick: number, depth: number, color: number) => {
      const s = outline(w, h, 0.34);
      s.holes.push(outline(w - thick, h - thick, 0.28) as unknown as THREE.Path);
      const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 16 });
      g.translate(0, 0, -depth);
      return new THREE.Mesh(g, skin(color));
    };
    add("wall", frame(2.05, 1.45, 0.13, 1, 0x65a30d), v(1.2, 1.5, 0.05));
    add("membrane", frame(1.9, 1.3, 0.05, 0.94, 0xfacc15), v(-1.3, 1.18, 0.05));
    const back = new THREE.Mesh(new THREE.ShapeGeometry(outline(1.86, 1.26, 0.28), 16), skin(0xecfccb, 1, { side: THREE.DoubleSide }));
    back.position.z = -0.95;
    add("cytoplasm", back, v(-0.72, 0.16, -0.1));
  } else {
    // A bowl: the front of the cell is cut away.
    const bowl = (r: number, color: number, side: THREE.Side) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 72, 40, 0, Math.PI * 2, 0, Math.PI / 2), skin(color, 1, { side }));
      m.rotation.x = -Math.PI / 2;
      m.scale.set(1.12, 0.62, 1);
      return m;
    };
    const membrane = new THREE.Group();
    membrane.add(bowl(1.75, 0xf59e9e, THREE.FrontSide));
    for (const [r, t, color] of [
      [1.755, 0.045, 0xf87171],
      [1.66, 0.045, 0xfca5a5],
    ]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, 120), skin(color));
      rim.scale.x = 1.12;
      membrane.add(rim);
    }
    add("membrane", membrane, v(1.35, 1.32, 0.05));
    add("cytoplasm", bowl(1.64, 0xffe4e6, THREE.BackSide), v(0.25, -1.28, 0));
  }

  // The nucleus with its little core, open at the front.
  const nucleus = new THREE.Group();
  const core = plant ? v(-1.15, 0.58, -0.3) : v(-0.35, 0.1, -0.15);
  const nr = plant ? 0.46 : 0.58;
  nucleus.position.copy(core);
  nucleus.add(
    new THREE.Mesh(new THREE.SphereGeometry(nr, 48, 32, Math.PI * 0.82, Math.PI * 1.36), skin(0x8b5cf6, 1, { side: THREE.DoubleSide })),
    new THREE.Mesh(new THREE.SphereGeometry(nr * 0.94, 40, 28), skin(0xddd6fe, 0.55)),
    new THREE.Mesh(new THREE.SphereGeometry(nr * 0.36, 28, 20), skin(0x5b21b6)),
  );
  // Threads of DNA.
  for (let i = 0; i < 4; i++) {
    const pts = Array.from({ length: 7 }, (_, k) => v(seeded(i * 9 + k) - 0.5, seeded(i * 9 + k + 50) - 0.5, seeded(i * 9 + k + 90) - 0.5).multiplyScalar(nr * 1.25));
    nucleus.add(tube(pts, 0.014, skin(0x7c3aed)));
  }
  add("nucleus", nucleus, core.clone().add(v(0, 0, nr + 0.04)));

  // Folded ways around the nucleus.
  const er = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const r = nr + 0.14 + k * 0.115;
    const from = plant ? -1.15 : -0.95;
    const pts = Array.from({ length: 16 }, (_, i) => {
      const a = from + (i / 15) * (plant ? 1.5 : 1.75);
      const wave = r + Math.sin(i * 1.9 + k) * 0.022;
      const q = v(core.x + Math.cos(a) * wave, core.y + Math.sin(a) * wave, core.z + 0.02);
      if (i % 2 && k % 2 === 0) dots.push(q.clone().add(v(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.05)));
      return q;
    });
    const sheet = tube(pts, 0.034, skin(0x38bdf8));
    sheet.scale.z = 1;
    er.add(sheet);
  }
  add("er", er, plant ? v(-0.42, 0.72, 0.05) : v(0.6, 0.16, 0.05));

  const golgi = new THREE.Group();
  const gAt = plant ? v(1.35, -0.92, -0.2) : v(0.95, -0.66, -0.15);
  for (let k = 0; k < 5; k++) {
    const half = 0.34 - Math.abs(k - 1.5) * 0.045;
    const pts = [-1, -0.5, 0, 0.5, 1].map((x) => v(x * half, k * 0.075 - x * x * 0.09, 0));
    golgi.add(tube(pts, 0.03, skin(0xec4899)));
    for (const side of [-1, 1]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), skin(0xf472b6));
      ball.position.set(side * (half + 0.05), k * 0.075 - 0.09, 0);
      golgi.add(ball);
    }
  }
  golgi.position.copy(gAt);
  golgi.rotation.z = plant ? 0 : 0.5;
  add("golgi", golgi, gAt.clone().add(v(0, plant ? 0.3 : -0.28, 0.1)));

  const mito = (x: number, y: number, z: number, turn: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.3, 10, 24), skin(0xf97316));
    const folds = tube(
      Array.from({ length: 11 }, (_, i) => v((i % 2 ? 1 : -1) * 0.072, -0.18 + i * 0.036, 0.118)),
      0.014,
      skin(0xfed7aa),
    );
    g.add(body, folds);
    g.position.set(x, y, z);
    g.rotation.z = turn;
    return g;
  };
  const mitos: [number, number, number, number][] = plant
    ? [
        [-1.5, -0.25, -0.2, 0.3],
        [0.1, 1.02, -0.25, 1.5],
        [-0.55, -1.02, -0.2, 1.3],
      ]
    : [
        [0.35, 1.0, -0.1, 1.1],
        [-1.2, -0.62, -0.1, 0.5],
        [1.35, 0.35, -0.1, -0.35],
        [-1.1, 0.95, -0.15, -0.7],
      ];
  mitos.forEach((m, i) => add("mitochondria", mito(...m), i === 0 ? v(m[0], m[1] + (plant ? -0.36 : 0.26), 0.1) : undefined));

  if (plant) {
    const vacuole = new THREE.Mesh(new THREE.SphereGeometry(0.72, 48, 32), skin(0x7dd3fc, 0.72, { roughness: 0.15 }));
    vacuole.scale.set(1.25, 0.9, 0.55);
    vacuole.position.set(0.55, 0.02, -0.35);
    add("vacuole", vacuole, v(0.55, 0.02, 0.1));
    const green = (x: number, y: number, turn: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 20), skin(0x22c55e, 0.85));
      body.scale.set(1.25, 0.68, 0.6);
      g.add(body);
      for (const dx of [-0.14, 0, 0.14])
        for (let k = 0; k < 3; k++) {
          const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 20), skin(0x166534));
          coin.position.set(dx, -0.04 + k * 0.035, 0.13);
          g.add(coin);
        }
      g.position.set(x, y, -0.15);
      g.rotation.z = turn;
      return g;
    };
    [
      [1.45, 0.82, -0.5],
      [-1.5, -0.88, 0.5],
      [0.35, -1.0, 0.1],
      [0.85, 0.98, 0.15],
      [1.62, 0.1, 1.5],
    ].forEach(([x, y, t], i) => add("chloroplast", green(x, y, t), i === 0 ? v(1.45, 0.58, 0.12) : undefined));
  } else {
    [
      [-0.35, -0.95],
      [0.2, -0.62],
      [-1.55, 0.25],
    ].forEach(([x, y], i) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 28, 20), skin(0x10b981));
      ball.position.set(x, y, -0.05);
      add("lysosome", ball, i === 0 ? v(x, y - 0.24, 0.1) : undefined);
    });
    const centriole = new THREE.Group();
    for (const turn of [0, Math.PI / 2]) {
      const barrel = new THREE.Group();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), skin(0xeab308));
        rod.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
        barrel.add(rod);
      }
      barrel.rotation.z = turn;
      barrel.position.set(turn ? 0.17 : 0, turn ? 0.08 : 0, 0);
      centriole.add(barrel);
    }
    centriole.position.set(0.98, 0.82, 0);
    add("centriole", centriole, v(1.05, 0.58, 0.1));
  }

  for (let i = 0; i < 70; i++) {
    const a = seeded(i + 11) * Math.PI * 2;
    const d = Math.sqrt(seeded(i + 120));
    const q = plant ? v((seeded(i) - 0.5) * 3.5, (seeded(i + 40) - 0.5) * 2.3, -0.35) : v(Math.cos(a) * d * 1.6, Math.sin(a) * d * 1.45, -0.3 - 0.35 * (1 - d));
    if (q.distanceTo(core) > nr + 0.12) dots.push(q);
  }
  const grains = new THREE.InstancedMesh(new THREE.SphereGeometry(0.027, 10, 8), skin(0x1d4ed8), dots.length);
  const m = new THREE.Matrix4();
  dots.forEach((q, i) => grains.setMatrixAt(i, m.makeTranslation(q.x, q.y, q.z)));
  add("ribosome", grains, plant ? v(-0.55, -0.55, 0) : v(-0.75, -1.05, 0));
  return { group, at, parts, light: emphasize(parts) };
}

function buildCell(stage: Stage, first: SimProps): Model {
  studioLight(stage);
  const kinds = [false, true].map((plant) => {
    const cell = cellModel(plant);
    stage.scene.add(cell.group);
    return { ...cell, names: partLabels(stage, "cell", cell.at) };
  });
  fitCamera(stage, 2.15, [0.18, 0.14, 1]);
  stage.controls.minAzimuthAngle = -1.25;
  stage.controls.maxAzimuthAngle = 1.25;
  let shown = first.p.plant > 0.5 ? 1 : 0;
  return {
    pick: kinds.map((k) => k.group),
    update(now, dt, time) {
      shown = now.p.plant > 0.5 ? 1 : 0;
      kinds.forEach((kind, i) => {
        kind.group.visible = i === shown;
        kind.names.update(now, () => i !== shown);
        if (i !== shown) for (const label of kind.names.labels.values()) label.visible = false;
      });
      const kind = kinds[shown];
      kind.light(now.sel, dt, time);
      // The cell is alive: its parts drift a little.
      if (now.playing) kind.group.rotation.set(Math.sin(time * 0.5) * 0.05, Math.sin(time * 0.35) * 0.16, 0);
      for (const [id, label] of kind.names.labels) label.position.copy(kind.at[id]).applyEuler(kind.group.rotation);
    },
  };
}
export const CellCanvas = (now: SimProps) => <Stage3D now={now} build={buildCell} />;

/* ---------- the flower ---------- */

export function flowerReadouts(p: Record<string, number>): Readout[] {
  return [{ label: "گل", value: p.open < 15 ? "غنچه" : p.open < 75 ? "در حال باز شدن" : "باز", tone: "accent" }];
}

/** A petal or a leaf: wide in the middle, hollow like a spoon. Its foot is at the origin. */
function petal(length: number, width: number, hollow: number, curl: number, material: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1, 14, 22);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 2;
    const t = pos.getY(i) + 0.5;
    const w = width * (0.16 + 0.84 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.03)) ** 0.75);
    pos.setXYZ(i, (x * w) / 2, t * length, -hollow * (1 - x * x) * Math.sin(Math.PI * t) + curl * t * t);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function buildFlower(stage: Stage): Model {
  studioLight(stage);
  const flower = new THREE.Group();
  flower.position.y = -0.95;
  stage.scene.add(flower);
  const parts = new Map<string, THREE.Object3D[]>();
  const add = (id: string, o: THREE.Object3D, parent: THREE.Object3D = flower) => {
    o.userData.part = id;
    parts.set(id, [...(parts.get(id) ?? []), o]);
    parent.add(o);
    return o;
  };
  const green = skin(0x4d9f45);
  flower.add(tube([v(0.1, -1.5, 0), v(-0.03, -0.8, 0), v(0, 0, 0)], 0.055, green));
  const leaf = petal(1, 0.5, 0.08, 0.25, skin(0x4d9f45, 1, { side: THREE.DoubleSide }));
  leaf.position.set(-0.02, -1.15, 0);
  leaf.rotation.set(0.3, 0, 1.05);
  flower.add(leaf);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), green);
  cup.scale.y = 0.7;
  cup.position.y = 0.1;
  flower.add(cup);

  const turning: { pivot: THREE.Group; shut: number; wide: number }[] = [];
  const whorl = (id: string, n: number, offset: number, out: number, shut: number, wide: number, make: () => THREE.Mesh) => {
    for (let i = 0; i < n; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = offset + (i / n) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.08, out);
      const o = make();
      add(id, o, pivot);
      arm.add(pivot);
      flower.add(arm);
      // Every second petal lies a little further out, so they do not cut through each other.
      turning.push({ pivot, shut: shut + (i % 2) * 0.09, wide: wide + (i % 2) * 0.07 });
    }
  };
  const pink = () => {
    const m = skin(0xffffff, 1, { side: THREE.DoubleSide, vertexColors: true });
    const o = petal(1.55, 1, 0.13, 0.16, m);
    const pos = o.geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const [foot, tip] = [new THREE.Color(0xfde68a), new THREE.Color(0xf0569b)];
    for (let i = 0; i < pos.count; i++) foot.clone().lerp(tip, Math.min(1, pos.getY(i) * 1.1)).toArray(colors, i * 3);
    o.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return o;
  };
  whorl("petal", 6, Math.PI / 6, 0.12, -0.12, 0.98, pink);
  whorl("sepal", 6, 0, 0.19, 0.06, 1.95, () => petal(0.8, 0.4, 0.07, 0.06, skin(0x3f8f3a, 1, { side: THREE.DoubleSide })));

  // The female part in the middle; its ovary is clear, so the ovules can be seen.
  const ovary = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 24), skin(0x86c64f, 0.5));
  ovary.scale.set(0.95, 1.35, 0.95);
  ovary.position.y = 0.32;
  add("ovary", ovary);
  for (let i = 0; i < 6; i++) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), skin(0xfff7d6));
    o.position.set((i % 2 ? 1 : -1) * 0.065, 0.18 + Math.floor(i / 2) * 0.115, 0.05);
    add("ovule", o);
  }
  const style = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.62, 16), skin(0xa3d977));
  style.position.y = 0.88;
  add("style", style);
  const stigma = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 16), skin(0xd9f99d));
  stigma.scale.y = 0.6;
  stigma.position.y = 1.22;
  add("stigma", stigma);

  const anthers: THREE.Vector3[] = [];
  const male: { arm: THREE.Group; a: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const arm = new THREE.Group();
    arm.rotation.y = a;
    const lean = new THREE.Group();
    lean.position.set(0, 0.15, 0.12);
    const rod = tube([v(0, 0, 0), v(0, 0.4, 0.02), v(0, 0.78, 0.05)], 0.02, skin(0xfef3c7));
    add("stamen", rod, lean);
    const sac = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.1, 8, 16), skin(0xf59e0b));
    sac.position.set(0, 0.82, 0.05);
    sac.rotation.z = Math.PI / 2;
    add("anther", sac, lean);
    arm.add(lean);
    flower.add(arm);
    male.push({ arm: lean, a });
    anthers.push(v(0, 0, 0));
  }

  // A bee carries pollen from the anthers to the stigma.
  const bee = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), skin(0xfbbf24));
  body.scale.set(1.5, 1, 1);
  const stripes = [-0.05, 0.04].map((x) => {
    const s = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.014, 8, 24), skin(0x1f2937));
    s.position.x = x;
    s.rotation.y = Math.PI / 2;
    return s;
  });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), skin(0x1f2937));
  head.position.x = 0.17;
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), skin(0xe0f2fe, 0.75, { side: THREE.DoubleSide }));
    wing.scale.x = 0.6;
    wing.position.set(0, 0.12, side * 0.08);
    wing.rotation.x = side * 0.9;
    return wing;
  });
  const load = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), skin(0xfde047));
  load.position.set(0, -0.1, 0);
  bee.add(body, ...stripes, head, ...wings, load);
  flower.add(bee);
  const grains = Array.from({ length: 10 }, (_, i) => {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), skin(0xfacc15));
    const a = i * 2.4;
    g.position.set(Math.cos(a) * 0.05 * (1 + (i % 3) * 0.3), 1.285, Math.sin(a) * 0.05 * (1 + (i % 3) * 0.3));
    flower.add(g);
    return g;
  });

  const at = {
    petal: v(-1.15, 0.55, 0.5),
    sepal: v(0.5, -0.24, 0.5),
    anther: v(0.62, 1.02, 0.1),
    stamen: v(-0.42, 0.55, 0.5),
    stigma: v(0, 1.48, 0),
    style: v(0.02, 0.88, 0.1),
    ovary: v(0, 0.42, 0.25),
    ovule: v(0, 0.14, 0.25),
  } as Record<string, THREE.Vector3>;
  const spots = Object.fromEntries(Object.entries(at).map(([id, q]) => [id, q.clone().add(flower.position)]));
  const names = partLabels(stage, "flower", at);
  const light = emphasize(parts);
  fitCamera(stage, 1.9, [0, 0.55, 1]);
  let open = 0;
  let flight = 0;
  const target = new THREE.Vector3();
  return {
    pick: [flower],
    update(now, dt, time) {
      open += (now.p.open / 100 - open) * Math.min(1, dt * 3);
      for (const t of turning) t.pivot.rotation.x = t.shut + (t.wide - t.shut) * open;
      for (const m of male) m.arm.rotation.x = 0.06 + 0.42 * open;
      light(now.sel, dt, time);
      // In a bud only the outside can be seen.
      const bud = open < 0.45;
      names.update(now, (id) => bud && id !== "sepal" && id !== "petal");
      for (const [id, label] of names.labels) label.position.copy(spots[id]);
      const petalLabel = names.labels.get("petal");
      if (petalLabel && bud) petalLabel.position.set(0, 0.5, 0.35);
      const sepalLabel = names.labels.get("sepal");
      if (sepalLabel && bud) sepalLabel.position.set(0.16, -0.42, 0.3);

      bee.visible = open > 0.7;
      if (now.playing) flight = (flight + dt / 9) % 1;
      const step = flight * 6;
      const k = Math.floor(step);
      const f = Math.min(1, (step - k) * 1.8);
      const spot = (i: number) => {
        if (i % 2) return target.set(-0.16, 1.43, 0).clone();
        const a = male[(i * 2) % 6].a;
        return target.set(Math.sin(a) * 0.62 - 0.12, 1.16, Math.cos(a) * 0.62).clone();
      };
      const from = spot(k);
      const to = spot((k + 1) % 6);
      bee.position.lerpVectors(from, to, f * f * (3 - 2 * f));
      bee.position.y += Math.sin(Math.PI * f) * 0.28 + Math.sin(time * 9) * 0.012;
      if (Math.abs(to.x - from.x) > 0.05) bee.rotation.y = to.x > from.x ? 0 : Math.PI;
      wings.forEach((wing, i) => (wing.rotation.x = (i ? 1 : -1) * (0.9 + Math.sin(time * 55) * 0.5)));
      load.visible = k % 2 === 0 ? f > 0 : f < 0.05 || k % 2 === 1;
      grains.forEach((g, i) => (g.visible = bee.visible && i < 3 + flight * 8));
    },
  };
}
export const FlowerCanvas = (now: SimProps) => <Stage3D now={now} build={buildFlower} />;

/* ---------- photosynthesis ---------- */

export function photosynthesisReadouts(p: Record<string, number>): Readout[] {
  const { rate, limit } = photosynthesis(p.light, p.co2, p.water);
  return [
    { label: "سرعت", value: fmt(rate, 0), unit: "٪", tone: "accent" },
    { label: "کمبود", value: limit ? NEED_FA[limit] : "ندارد", tone: limit ? "warn" : undefined },
  ];
}

export function PhotosynthesisCanvas(now: SimProps) {
  const { p, playing, pick } = now;
  const zones = useRef<Zone[]>([]);
  const clock = useRef({ t: 0, made: 0 });
  const ref = useAnimatedCanvas((ctx, w, h, dt, time) => {
    const { rate } = photosynthesis(p.light, p.co2, p.water);
    const c = clock.current;
    if (playing) {
      c.t += dt;
      c.made += (dt * rate) / 100;
    }
    const sun = p.light / 100;
    const ground = h * 0.74;
    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, `hsl(205, ${30 + 55 * sun}%, ${22 + 58 * sun}%)`);
    sky.addColorStop(1, `hsl(200, ${25 + 50 * sun}%, ${32 + 60 * sun}%)`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, ground);
    const soil = ctx.createLinearGradient(0, ground, 0, h);
    soil.addColorStop(0, "#8a5a34");
    soil.addColorStop(1, "#5b3a20");
    ctx.fillStyle = soil;
    ctx.fillRect(0, ground, w, h - ground);
    ctx.fillStyle = "#6fae45";
    ctx.fillRect(0, ground - 5, w, 9);

    const s = Math.min(w / 620, h / 520);
    const cx = w * 0.52;
    const leafY = ground - 205 * s;
    const sunAt = { x: w * 0.14, y: h * 0.15 };
    // The sun and its rays towards the leaves.
    const leaf = { x: cx - 78 * s, y: leafY + 30 * s };
    ctx.save();
    ctx.globalAlpha = sun;
    const shine = ctx.createRadialGradient(sunAt.x, sunAt.y, 10 * s, sunAt.x, sunAt.y, 95 * s);
    shine.addColorStop(0, "#fff3b0");
    shine.addColorStop(0.36, "#fbbf24");
    shine.addColorStop(0.4, "rgba(251,191,36,0.4)");
    shine.addColorStop(1, "rgba(251,191,36,0)");
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, sunAt.x + 100 * s, sunAt.y + 100 * s);
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 3 * s;
    ctx.setLineDash([12 * s, 12 * s]);
    ctx.lineDashOffset = -c.t * 40;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sunAt.x + 48 * s, sunAt.y + 30 * s + i * 14 * s);
      ctx.lineTo(leaf.x - 10 * s, leaf.y - 20 * s + i * 20 * s);
      ctx.stroke();
    }
    ctx.restore();

    // Roots, stem and leaves.
    const wilt = p.water < 25 ? (25 - p.water) / 25 : 0;
    ctx.strokeStyle = "#c99a6b";
    ctx.lineCap = "round";
    for (let i = -2; i <= 2; i++) {
      ctx.lineWidth = (5 - Math.abs(i)) * s;
      ctx.beginPath();
      ctx.moveTo(cx, ground);
      ctx.quadraticCurveTo(cx + i * 20 * s, ground + 34 * s, cx + i * 42 * s, ground + (88 - Math.abs(i) * 16) * s);
      ctx.stroke();
    }
    const green = wilt > 0.3 ? "#a3a33a" : "#3f9142";
    ctx.strokeStyle = green;
    ctx.lineWidth = 11 * s;
    ctx.beginPath();
    ctx.moveTo(cx, ground);
    ctx.quadraticCurveTo(cx - 6 * s, ground - 130 * s, cx, ground - 262 * s);
    ctx.stroke();
    const blade = (x: number, y: number, size: number, turn: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn + (turn > Math.PI / 2 || turn < -Math.PI / 2 ? -wilt * 0.7 : wilt * 0.7));
      const g = ctx.createLinearGradient(0, -size * 0.3, 0, size * 0.3);
      g.addColorStop(0, wilt > 0.3 ? "#c8c455" : "#7ccf5a");
      g.addColorStop(1, green);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * 0.25, -size * 0.42, size * 0.75, -size * 0.36, size, 0);
      ctx.bezierCurveTo(size * 0.75, size * 0.36, size * 0.25, size * 0.42, 0, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(size * 0.05, 0);
      ctx.lineTo(size * 0.9, 0);
      for (const k of [0.3, 0.5, 0.7]) {
        ctx.moveTo(size * k, 0);
        ctx.lineTo(size * (k + 0.13), -size * 0.17);
        ctx.moveTo(size * k, 0);
        ctx.lineTo(size * (k + 0.13), size * 0.17);
      }
      ctx.stroke();
      ctx.restore();
    };
    blade(cx, ground - 90 * s, 120 * s, -0.35);
    blade(cx, ground - 130 * s, 135 * s, Math.PI + 0.3);
    blade(cx, ground - 190 * s, 150 * s, -0.5);
    blade(cx, ground - 222 * s, 145 * s, Math.PI + 0.45);
    blade(cx, ground - 258 * s, 95 * s, -1.3);

    /** Small balls that move along a line, as many as there is of the thing. */
    const flow = (n: number, from: [number, number], to: [number, number], color: string, name: string, amount: number, spread: number) => {
      for (let i = 0; i < n; i++) {
        if (seeded(i * 7 + name.length) > amount) continue;
        const t = (c.t * 0.16 + seeded(i + n)) % 1;
        const off = (seeded(i * 3 + 5) - 0.5) * spread * s;
        const x = from[0] + (to[0] - from[0]) * t + off * (1 - t * 0.7);
        const y = from[1] + (to[1] - from[1]) * t + off * 0.6;
        ctx.globalAlpha = Math.min(1, t * 6, (1 - t) * 6);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 12 * s + 3, 0, 7);
        ctx.fill();
        text(ctx, name, x, y + 0.5, { size: Math.max(9, 10 * s + 2), weight: 800, color: "#fff" });
        ctx.globalAlpha = 1;
      }
    };
    flow(9, [w * 0.97, h * 0.2], [cx + 110 * s, leafY + 20 * s], "#475569", "CO₂", p.co2 / 100, 90);
    flow(8, [cx, ground + 80 * s], [cx, ground - 200 * s], "#2563eb", "H₂O", p.water / 100, 36);
    flow(10, [cx - 70 * s, leafY - 20 * s], [w * 0.34, h * 0.02], "#16a34a", "O₂", rate / 100, 110);

    // Water in the soil.
    ctx.fillStyle = "rgba(59, 130, 246, 0.45)";
    for (let i = 0; i < p.water * 0.6; i++) {
      ctx.beginPath();
      ctx.arc(seeded(i + 31) * w, ground + 18 + seeded(i + 77) * (h - ground - 26), 2.2, 0, 7);
      ctx.fill();
    }
    // Food fills a jar.
    const jar = { x: w * 0.84, y: ground - 12, w: 52 * s + 12, h: 74 * s + 12 };
    const level = (c.made * 0.06) % 1.001;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.roundRect(jar.x - jar.w / 2, jar.y - jar.h, jar.w, jar.h, 9);
    ctx.fill();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.roundRect(jar.x - jar.w / 2 + 4, jar.y - 4 - (jar.h - 12) * level, jar.w - 8, (jar.h - 12) * level, 6);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(jar.x - jar.w / 2, jar.y - jar.h, jar.w, jar.h, 9);
    ctx.stroke();

    const tag = tagger(ctx, "photosynthesis", now, zones.current, time);
    tag("light", sunAt.x + 6, sunAt.y + 62 * s, { ...sunAt, r: 46 * s });
    tag("co2", w - 60, h * 0.33, { x: w * 0.88, y: h * 0.23, r: 50 * s });
    tag("oxygen", w * 0.36, 22, { x: w * 0.38, y: h * 0.1, r: 44 * s });
    tag("leaf", cx + 104 * s, ground - 150 * s, { x: cx + 74 * s, y: ground - 196 * s, r: 60 * s });
    tag("water", cx, ground + 104 * s, { x: cx, y: ground + 50 * s, r: 50 * s });
    tag("glucose", jar.x, jar.y - jar.h - 14, { x: jar.x, y: jar.y - jar.h / 2, r: 42 * s });
    if (rate < 1) text(ctx, "بدون این، ترکیب ضیایی نمی‌شود", w / 2, h * 0.5, { size: 14, weight: 700, color: C.text, bg: "rgba(255,255,255,0.9)" });
  });
  return (
    <canvas
      ref={ref}
      onClick={(e) => {
        const id = tapped(zones.current, e);
        if (id) pick(id);
      }}
    />
  );
}
