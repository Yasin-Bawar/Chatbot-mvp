"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { PARTS } from "@/lib/visuals/parts";
import type { SimType } from "@/lib/visuals/types";
import { createStage, NoWebGLError, type Label, type Stage } from "../stage";
import { VisualError } from "../VisualError";
import type { SimProps } from "./types";

/** What a 3D experiment builds on the stage. */
export interface Model {
  /** Called every frame with the newest sliders. */
  update: (now: SimProps, dt: number, time: number) => void;
  /** Things that can be tapped: the part is in `userData.part` of the object or of a parent. */
  pick?: THREE.Object3D[];
  /** The same for a place that has no object of its own. */
  tap?: (ray: THREE.Raycaster) => string | null;
}
export type Build = (stage: Stage, first: SimProps) => Model;

/** A 3D experiment: the stage, its model, and taps on its parts. */
export function Stage3D({ now, build }: { now: SimProps; build: Build }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });
  const [status, setStatus] = useState<"ready" | "nowebgl" | "error">("ready");

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let stage: Stage | undefined;
    try {
      stage = createStage(mount);
      const model = build(stage, latest.current);
      stage.onFrame((dt, time) => model.update(latest.current, dt, time));
      stage.onTap((ray) => {
        const hit = model.pick?.length ? ray.intersectObjects(model.pick, true)[0] : undefined;
        let o: THREE.Object3D | null = hit?.object ?? null;
        while (o && !o.userData.part) o = o.parent;
        const id = (o?.userData.part as string | undefined) ?? model.tap?.(ray);
        if (id) latest.current.pick(id);
      });
    } catch (err) {
      console.error("[3d]", err);
      queueMicrotask(() => setStatus(err instanceof NoWebGLError ? "nowebgl" : "error"));
    }
    return () => stage?.dispose();
  }, [build]);

  if (status !== "ready") return <VisualError kind={status} />;
  return <div ref={mountRef} className="visual-stage" />;
}

/** Looks at the middle from `direction`, far enough to see everything within `radius`; again when the screen turns. */
export function fitCamera(stage: Stage, radius: number, direction: [number, number, number], near = 0.5) {
  const { camera, controls } = stage;
  let aspect = 0;
  const fit = () => {
    if (Math.abs(camera.aspect - aspect) < 0.15 * aspect) return;
    aspect = camera.aspect;
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect * 0.94);
    camera.position.copy(controls.target).add(new THREE.Vector3(...direction).setLength(distance));
    camera.far = Math.max(200, distance * 6);
    camera.updateProjectionMatrix();
    controls.minDistance = radius * near;
    controls.maxDistance = distance * 2;
    controls.update();
  };
  fit();
  stage.onFrame(fit);
}

/** Soft light for a model on a light page. */
export function studioLight(stage: Stage, strength = 1) {
  stage.scene.add(new THREE.HemisphereLight(0xffffff, 0xdbe4f0, 1.5 * strength));
  const key = new THREE.DirectionalLight(0xffffff, 1.9 * strength);
  key.position.set(-3, 4, 5);
  stage.camera.add(key);
}

/** Writes a label again only when its words changed. */
export function setLabel(label: Label, text: string) {
  if (label.el.textContent === text) return;
  label.el.textContent = text;
  label.size = undefined;
}

/** Names on the parts: shown with the names, or when the part is pointed out. */
export function partLabels(stage: Stage, type: SimType, at: Record<string, THREE.Vector3>) {
  const labels = new Map<string, Label>();
  for (const part of PARTS[type] ?? []) {
    if (at[part.id]) labels.set(part.id, stage.addLabel(part.fa, at[part.id], { className: "visual-label-part" }));
  }
  return {
    labels,
    update(now: SimProps, hidden?: (id: string) => boolean) {
      for (const [id, label] of labels) {
        const on = now.sel.includes(id);
        label.visible = (now.names || on) && !(hidden?.(id) && !on);
        if ((label.el.dataset.on === "true") !== on) {
          label.el.dataset.on = String(on);
          label.priority = on ? 5 : 0;
        }
      }
    },
  };
}

/** The pointed-out parts breathe, and the others step back. */
export function emphasize(parts: Map<string, THREE.Object3D[]>) {
  const materials = [...parts].flatMap(([id, objects]) =>
    objects.flatMap((o) => {
      const found: { id: string; material: THREE.Material; base: number }[] = [];
      o.traverse((x) => {
        const material = (x as THREE.Mesh).material as THREE.Material | undefined;
        if (!material || Array.isArray(material)) return;
        found.push({ id, material, base: material.opacity });
        material.transparent = true;
      });
      return found;
    }),
  );
  return (sel: string[], dt: number, time: number) => {
    const some = sel.some((id) => parts.has(id));
    const k = Math.min(1, dt * 7);
    for (const m of materials) {
      const goal = some && !sel.includes(m.id) ? m.base * 0.22 : m.base;
      m.material.opacity += (goal - m.material.opacity) * k;
      // Solid things keep hiding what is behind them.
      m.material.depthWrite = m.material.opacity > 0.9;
    }
    const pulse = 1 + 0.035 * (1 + Math.sin(time * 4));
    for (const [id, objects] of parts) {
      for (const o of objects) {
        const base = (o.userData.scale ??= o.scale.clone()) as THREE.Vector3;
        o.scale.copy(base).multiplyScalar(some && sel.includes(id) ? pulse : 1);
      }
    }
  };
}

/** A picture drawn by code, used as the skin of a planet or a cell. */
export function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The Earth's real picture from space on a globe; longitudes as in latLonToVector. */
export function earthMaterial(stage: Stage, options: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0x3f6ea8, roughness: 0.85, metalness: 0, ...options });
  new THREE.TextureLoader().load("/textures/earth-2k.jpg", (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
    material.map = texture;
    material.color.set(0xffffff);
    material.needsUpdate = true;
  });
  return material;
}
/** Turns a three.js sphere so that longitude 0 is at +z, as in latLonToVector. */
export const EARTH_TURN = -Math.PI / 2;

export function stars(stage: Stage, radius = 90) {
  const n = 900;
  const pos = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) v.randomDirection().multiplyScalar(radius).toArray(pos, i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  stage.scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xcbd5e1, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.75 })));
}

/** The glow around the sun. */
export function glow(color: string, size: number): THREE.Sprite {
  const map = paint(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, color);
    g.addColorStop(0.35, `${color}88`);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  sprite.scale.setScalar(size);
  return sprite;
}

export function circleLine(radius: number, color: string, opacity = 0.35): THREE.LineLoop {
  const pts = Array.from({ length: 160 }, (_, i) => {
    const a = (i / 160) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
  });
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}
