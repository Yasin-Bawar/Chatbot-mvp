"use client";

import { Pause, Play, Tags } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { buildMolecule, elementInfo, type Vec3 } from "@/lib/visuals/molecules";
import { noteAct } from "@/lib/visuals/acts";
import type { Cue, MoleculeSpec } from "@/lib/visuals/types";
import { createStage, NoWebGLError, type Label, type Stage } from "./stage";
import { VisualError } from "./VisualError";

const UP = new THREE.Vector3(0, 1, 0);

/** A cylinder from a to b (two halves, each in its atom's colour). */
function addBond(
  group: THREE.Group,
  a: THREE.Vector3,
  b: THREE.Vector3,
  colorA: string,
  colorB: string,
  radius: number,
  opacity = 1,
) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  for (const [from, to, color] of [
    [a, mid, colorA],
    [mid, b, colorB],
  ] as const) {
    const dir = to.clone().sub(from);
    const length = dir.length();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 16, 1),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, transparent: opacity < 1, opacity }),
    );
    mesh.position.copy(from).add(dir.multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
    group.add(mesh);
  }
}

/** A direction perpendicular to the bond, in the plane of a neighbouring atom when possible. */
function sideways(a: Vec3, b: Vec3, neighbor: Vec3 | null): THREE.Vector3 {
  const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  let ref = neighbor ? new THREE.Vector3(neighbor[0] - a[0], neighbor[1] - a[1], neighbor[2] - a[2]) : new THREE.Vector3(0, 0, 1);
  if (Math.abs(ref.clone().normalize().dot(axis)) > 0.95) ref = new THREE.Vector3(1, 0, 0);
  if (Math.abs(ref.clone().normalize().dot(axis)) > 0.95) ref = new THREE.Vector3(0, 1, 0);
  return ref.sub(axis.clone().multiplyScalar(ref.dot(axis))).normalize();
}

export default function Molecule({ spec }: { spec: MoleculeSpec & { cue?: Cue } }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [labels, setLabels] = useState(true);
  const [spinning, setSpinning] = useState(spec.cue?.spin ?? true);
  const [status, setStatus] = useState<"ready" | "nowebgl" | "error">("ready");
  // Pointing at an atom must not build the molecule again.
  const same = JSON.stringify([spec.preset, spec.title, spec.formula, spec.atoms, spec.bonds]);
  const molecule = useMemo(() => {
    const [preset, title, formula, atoms, bonds] = JSON.parse(same);
    return buildMolecule({ preset: preset ?? undefined, title, formula: formula ?? undefined, atoms, bonds });
  }, [same]);
  const balls = useRef<{ el: string; mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial> }[]>([]);
  const pointed = useRef(spec.point);

  const [shown, setShown] = useState(spec);
  if (shown !== spec) {
    setShown(spec);
    if (spec.cue?.spin !== undefined) setSpinning(spec.cue.spin);
  }

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let stage: Stage;
    try {
      stage = createStage(mount);
    } catch (err) {
      queueMicrotask(() => setStatus(err instanceof NoWebGLError ? "nowebgl" : "error"));
      return;
    }
    stageRef.current = stage;
    const { scene, camera, controls } = stage;

    // Soft studio light for a light page: ambient + one key light + a weak fill.
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-3, 4, 5);
    camera.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(4, -2, 2);
    camera.add(fill);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.6;

    let time = 0;
    stage.onFrame((dt) => {
      time += dt;
      // The atoms the teacher talks about breathe; the others step back.
      const pulse = 1 + 0.07 * (1 + Math.sin(time * 4));
      const some = pointed.current.length > 0;
      for (const { el, mesh } of balls.current) {
        const on = pointed.current.includes(el);
        mesh.scale.setScalar(on ? pulse : 1);
        mesh.material.opacity += ((some && !on ? 0.35 : 1) - mesh.material.opacity) * Math.min(1, dt * 6);
      }
    });
    stage.onTap((ray) => {
      const hit = ray.intersectObjects(balls.current.map((b) => b.mesh), false)[0];
      const ball = balls.current.find((b) => b.mesh === hit?.object);
      if (ball) noteAct("atom", `tapped an atom of ${ball.el}`);
    });
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  // The molecule itself; a new one takes the place of the old one on the same stage.
  useEffect(() => {
    const stage = stageRef.current;
    const mount = mountRef.current;
    if (!stage || !mount || !molecule) return;
    const { scene, camera, controls } = stage;
    const group = new THREE.Group();
    scene.add(group);
    const names: Label[] = [];
    const crystal = molecule.crystal;
    const ballScale = crystal ? 1.35 : 1;
    const positions = molecule.atoms.map((a) => new THREE.Vector3(...a.pos));

    balls.current = molecule.atoms.map((atom, i) => {
      const info = elementInfo(atom.el);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(info.ball * ballScale, 40, 28),
        new THREE.MeshStandardMaterial({ color: info.color, roughness: 0.32, metalness: 0.06, transparent: true }),
      );
      mesh.position.copy(positions[i]);
      group.add(mesh);
      return { el: atom.el, mesh };
    });

    const neighbors = molecule.atoms.map(() => [] as number[]);
    for (const [i, j] of molecule.bonds) {
      neighbors[i].push(j);
      neighbors[j].push(i);
    }
    for (const [i, j, order] of molecule.bonds) {
      const ca = elementInfo(molecule.atoms[i].el).color;
      const cb = elementInfo(molecule.atoms[j].el).color;
      if (crystal) {
        addBond(group, positions[i], positions[j], "#94a3b8", "#94a3b8", 0.035, 0.6);
        continue;
      }
      const a = positions[i];
      const b = positions[j];
      if (order <= 1) {
        addBond(group, a, b, ca, cb, 0.075);
        continue;
      }
      const other = neighbors[i].find((k) => k !== j) ?? neighbors[j].find((k) => k !== i);
      const side = sideways(molecule.atoms[i].pos, molecule.atoms[j].pos, other !== undefined ? molecule.atoms[other].pos : null);
      const offsets = order === 2 ? [-0.075, 0.075] : [-0.115, 0, 0.115];
      for (const o of offsets) {
        const shift = side.clone().multiplyScalar(o);
        addBond(group, a.clone().add(shift), b.clone().add(shift), ca, cb, 0.05);
      }
    }

    if (!crystal) molecule.atoms.forEach((atom, i) => names.push(stage.addLabel(atom.el, positions[i], { className: "visual-label-atom" })));

    // Fit the camera to the molecule.
    const radius = Math.max(1, ...positions.map((p) => p.length())) + 0.6;
    const portrait = mount.clientWidth < mount.clientHeight;
    const distance = (radius / Math.tan((camera.fov * Math.PI) / 360)) * (portrait ? 1.35 : 1.05);
    camera.position.set(distance * 0.35, distance * 0.25, distance);
    camera.lookAt(0, 0, 0);
    controls.minDistance = radius * 1.2;
    controls.maxDistance = distance * 2.5;

    return () => {
      for (const n of names) stage.removeLabel(n);
      balls.current = [];
      scene.remove(group);
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    };
  }, [molecule]);

  useEffect(() => {
    // An element this molecule does not have would only fade everything.
    pointed.current = spec.point.filter((el) => molecule?.atoms.some((a) => a.el === el));
  }, [spec, molecule]);
  useEffect(() => {
    stageRef.current?.setLabelsVisible(labels);
  }, [labels]);
  useEffect(() => {
    if (stageRef.current) stageRef.current.controls.autoRotate = spinning;
  }, [spinning]);

  if (!molecule) return <VisualError kind="error" />;
  if (status !== "ready") return <VisualError kind={status} />;

  const elements = [...new Set(molecule.atoms.map((a) => a.el))];

  return (
    // A soft grey "studio" so white hydrogen atoms still stand out.
    <div className="relative h-full w-full bg-[#eef1f5]">
      <div ref={mountRef} className="visual-stage" />
      <div className="visual-legend">
        {elements.map((el) => {
          const info = elementInfo(el);
          return (
            <span key={el} className="visual-legend-item">
              <span className="visual-legend-dot" style={{ background: info.color }} />
              <b dir="ltr">{el}</b>
              {info.name && <span>{info.name}</span>}
            </span>
          );
        })}
      </div>
      <div className="visual-tools">
        <button
          type="button"
          onClick={() => setSpinning((s) => !s)}
          className="visual-icon-btn"
          aria-pressed={spinning}
          aria-label={spinning ? "توقف چرخش" : "چرخش"}
        >
          {spinning ? <Pause /> : <Play />}
        </button>
        {!molecule.crystal && (
          <button
            type="button"
            onClick={() => setLabels((l) => !l)}
            className="visual-icon-btn"
            data-active={labels ? "true" : undefined}
            aria-pressed={labels}
            aria-label="نام اتوم‌ها"
          >
            <Tags />
          </button>
        )}
      </div>
    </div>
  );
}
