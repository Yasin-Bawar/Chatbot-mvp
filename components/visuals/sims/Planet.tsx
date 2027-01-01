"use client";

import { useRef } from "react";
import * as THREE from "three";
import { latLonToVector, vectorToLatLon } from "@/lib/visuals/geo";
import {
  EARTH_RADIUS,
  evaporation,
  fallsAs,
  inside,
  LAYERS,
  meanHeat,
  quakeEffect,
  quakeEnergy,
  quakeIntensity,
  volcano,
  warning,
  ZONES,
  zoneAt,
} from "@/lib/visuals/nature";
import { partOf } from "@/lib/visuals/parts";
import { fmt } from "../format";
import type { Stage } from "../stage";
import { arrow, seeded, text, useAnimatedCanvas } from "./canvas";
import { circleLine, EARTH_TURN, earthMaterial, emphasize, fitCamera, partLabels, setLabel, Stage3D, studioLight, type Model } from "./stage3d";
import { tagger, tapped, type Zone } from "./tags";
import type { Readout, SimProps } from "./types";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ---------- layers of the Earth ---------- */

export function layersReadouts(p: Record<string, number>): Readout[] {
  const at = inside(p.depth);
  return [
    { label: "طبقه", value: partOf("layers", at.id)!.fa, tone: "accent" },
    { label: "گرمی (حدود)", value: fmt(Math.round(at.heat / 50) * 50 || 15, 0), unit: "°C", tone: at.heat > 1000 ? "warn" : undefined },
    { label: "حالت", value: at.state },
  ];
}

const LAYER_COLORS: Record<string, number> = { crust: 0x8a5a34, mantle: 0xe2622b, outer_core: 0xfbae3c, inner_core: 0xfff0b3 };
/** On the picture the crust is thicker than in reality, or nobody could see it. */
const EDGES: [number, number][] = [
  [0, 1],
  [35, 0.955],
  [2890, 0.55],
  [5150, 0.24],
  [EARTH_RADIUS, 0],
];
function onPicture(depth: number): number {
  const i = Math.max(1, EDGES.findIndex(([d]) => depth <= d));
  const [d0, r0] = EDGES[i - 1];
  const [d1, r1] = EDGES[i];
  return r0 + ((r1 - r0) * (depth - d0)) / (d1 - d0);
}

function buildLayers(stage: Stage): Model {
  studioLight(stage, 0.9);
  const earth = new THREE.Group();
  stage.scene.add(earth);
  const parts = new Map<string, THREE.Object3D[]>();
  const add = (id: string, o: THREE.Object3D) => {
    o.userData.part = id;
    parts.set(id, [...(parts.get(id) ?? []), o]);
    earth.add(o);
  };
  // A quarter is cut out at the front; the photo keeps its place on the rest.
  const open = (r: number, material: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 96, 64, Math.PI * 0.75, Math.PI * 1.5), material);
  const photo = earthMaterial(stage);
  const shell = open(1, photo);
  const uv = shell.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * 0.75 + 0.375 + 0.3) % 1.0001);
  add("crust", shell);
  const faces = [-Math.PI / 4, (-3 * Math.PI) / 4];
  LAYERS.forEach((layer, i) => {
    const [outer, inner] = [EDGES[i][1], EDGES[i + 1][1]];
    const color = LAYER_COLORS[layer.id];
    for (const turn of faces) {
      const face = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 72, 1, -Math.PI / 2, Math.PI),
        new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide, emissive: color, emissiveIntensity: i ? 0.28 : 0 }),
      );
      face.rotation.y = turn;
      add(layer.id, face);
    }
  });
  // The cores are round: they stand out of the cut.
  add("outer_core", open(EDGES[2][1], new THREE.MeshStandardMaterial({ color: LAYER_COLORS.outer_core, emissive: 0xfbae3c, emissiveIntensity: 0.3 })));
  add("inner_core", new THREE.Mesh(new THREE.SphereGeometry(EDGES[3][1], 40, 28), new THREE.MeshStandardMaterial({ color: LAYER_COLORS.inner_core, emissive: 0xffe08a, emissiveIntensity: 0.5 })));

  const left = v(-Math.SQRT1_2, 0, Math.SQRT1_2);
  const right = v(Math.SQRT1_2, 0, Math.SQRT1_2);
  const on = (r: number, angle: number) => left.clone().multiplyScalar(r * Math.cos(angle)).add(v(0, r * Math.sin(angle), 0));
  const names = partLabels(stage, "layers", {
    crust: on(1.02, 0.95),
    mantle: on(0.76, 0.5),
    outer_core: on(0.42, -0.55),
    inner_core: v(0, 0, 0.26),
  });
  const drill = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), new THREE.MeshBasicMaterial({ color: 0x2563eb }));
  const way = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 8), new THREE.MeshBasicMaterial({ color: 0x2563eb }));
  way.quaternion.setFromUnitVectors(v(0, 1, 0), right);
  earth.add(drill, way);
  const depth = stage.addLabel("", v(0, 0, 0), { className: "visual-label-size", priority: 4, lift: 20 });
  fitCamera(stage, 1.16, [0.1, 0.42, 1]);
  const light = emphasize(parts);
  return {
    pick: [earth],
    update(now, dt, time) {
      light(now.sel, dt, time);
      names.update(now);
      const r = onPicture(now.p.depth);
      drill.position.copy(right).multiplyScalar(r).add(v(-0.012, 0.01, 0.02));
      way.position.copy(right).multiplyScalar((1.06 + r) / 2);
      way.scale.y = Math.max(0.01, 1.06 - r);
      depth.position.copy(drill.position);
      depth.visible = now.p.depth > 0;
      setLabel(depth, `${fmt(now.p.depth, 0)} km`);
    },
  };
}
export const LayersCanvas = (now: SimProps) => <Stage3D now={now} build={buildLayers} />;

/* ---------- climate zones ---------- */

export function climateReadouts(p: Record<string, number>): Readout[] {
  return [
    { label: "منطقه", value: partOf("climate", zoneAt(p.lat).id)!.fa, tone: "accent" },
    { label: "آفتابِ چاشت", value: fmt(90 - Math.abs(p.lat), 0), unit: "°" },
    { label: "اوسط گرمی (حدود)", value: fmt(meanHeat(p.lat), 0), unit: "°C", tone: "warn" },
  ];
}

function buildClimate(stage: Stage): Model {
  const { scene } = stage;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdbe4f0, 1.6));
  const light = new THREE.DirectionalLight(0xfff6e5, 1.8);
  light.position.set(5, 0.5, 2);
  scene.add(light);
  const earth = new THREE.Group();
  earth.rotation.y = -0.95; // Afghanistan in front
  scene.add(earth);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), earthMaterial(stage));
  ball.rotation.y = EARTH_TURN;
  earth.add(ball);
  const bands = ZONES.map((z) => {
    const top = ((90 - z.to) * Math.PI) / 180;
    const band = new THREE.Mesh(
      new THREE.SphereGeometry(1.004, 96, 32, 0, Math.PI * 2, top, ((z.to - z.from) * Math.PI) / 180),
      new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.58, depthWrite: false }),
    );
    earth.add(band);
    return { id: z.id as string, band: band.material };
  });
  const parallel = (lat: number, color: string, opacity: number) => {
    const ring = circleLine(Math.cos((lat * Math.PI) / 180) * 1.008, color, opacity);
    ring.position.y = Math.sin((lat * Math.PI) / 180) * 1.008;
    return ring;
  };
  for (const lat of [66.5, 23.5, 0, -23.5, -66.5]) earth.add(parallel(lat, lat ? "#ffffff" : "#dc2626", lat ? 0.9 : 1));
  const here = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), new THREE.MeshBasicMaterial({ color: 0x1d4ed8 }));
  earth.add(here);
  let ring = parallel(0, "#1d4ed8", 1);
  earth.add(ring);

  const front = (lat: number, lon: number, r = 1.02) => v(...latLonToVector(lat, lon, r)).applyAxisAngle(v(0, 1, 0), earth.rotation.y);
  const names = partLabels(stage, "climate", {
    polar_north: front(80, 62),
    temperate_north: front(48, 34),
    tropical: front(12, 40),
    temperate_south: front(-42, 48),
    polar_south: front(-74, 56),
  });
  stage.addLabel("خط استوا", front(0, 88), { className: "visual-label-line" });
  const place = stage.addLabel("", v(0, 0, 0), { className: "visual-label-size", priority: 4, lift: 18 });

  // Straight rays at the equator, slanted ones near the poles.
  for (const lat of [72, 45, 18, -8, -34, -62]) {
    const y = Math.sin((lat * Math.PI) / 180);
    const x = Math.cos((lat * Math.PI) / 180);
    scene.add(new THREE.ArrowHelper(v(-1, 0, 0), v(x + 0.62, y, 0), 0.5, 0xf59e0b, 0.1, 0.06));
  }
  stage.controls.target.set(0.16, 0, 0);
  fitCamera(stage, 1.32, [0.16, 0.2, 1]);
  const spot = v(0, 0, 0);
  let lat = NaN;
  return {
    tap(ray) {
      const hit = ray.intersectObject(ball)[0];
      if (!hit) return null;
      earth.worldToLocal(spot.copy(hit.point));
      return zoneAt(vectorToLatLon(spot.x, spot.y, spot.z).lat).id;
    },
    update(now, dt) {
      names.update(now);
      for (const b of bands) {
        const goal = now.sel.length === 0 ? 0.58 : now.sel.includes(b.id) ? 0.74 : 0.08;
        b.band.opacity += (goal - b.band.opacity) * Math.min(1, dt * 7);
      }
      if (now.p.lat !== lat) {
        lat = now.p.lat;
        here.position.set(...latLonToVector(lat, 66, 1.01));
        earth.remove(ring);
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
        ring = parallel(lat, "#1d4ed8", 1);
        earth.add(ring);
        setLabel(place, `${fmt(Math.abs(lat), 0)}° ${lat > 0 ? "شمال" : lat < 0 ? "جنوب" : ""}${lat === 34 ? " (افغانستان)" : ""}`);
      }
      place.position.copy(front(lat, 66));
    },
  };
}
export const ClimateCanvas = (now: SimProps) => <Stage3D now={now} build={buildClimate} />;

/* ---------- drawn scenes ---------- */

function Scene({ now, draw }: { now: SimProps; draw: (ctx: CanvasRenderingContext2D, w: number, h: number, dt: number, time: number, zones: Zone[]) => void }) {
  const zones = useRef<Zone[]>([]);
  const ref = useAnimatedCanvas((ctx, w, h, dt, time) => draw(ctx, w, h, dt, time, zones.current));
  return (
    <canvas
      ref={ref}
      onClick={(e) => {
        const id = tapped(zones.current, e);
        if (id) now.pick(id);
      }}
    />
  );
}

const path = (ctx: CanvasRenderingContext2D, pts: [number, number][], smooth = false) => {
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) {
    if (smooth && i < pts.length - 1) {
      ctx.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    } else ctx.lineTo(...pts[i]);
  }
};
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [dx, dy, r] of [
    [-46, 6, 22],
    [-18, -10, 30],
    [18, -14, 34],
    [48, 4, 24],
    [0, 12, 30],
    [26, 12, 24],
    [-30, 14, 20],
  ]) {
    ctx.moveTo(x + dx * s + r * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, 7);
  }
  ctx.fill();
}

/* ---------- water cycle ---------- */

export function watercycleReadouts(p: Record<string, number>): Readout[] {
  return [
    { label: "تبخیر", value: fmt(evaporation(p.heat) * 100, 0), unit: "٪", tone: "accent" },
    { label: "می‌بارد", value: fallsAs(p.heat) },
  ];
}

export function WatercycleCanvas(now: SimProps) {
  const t = useRef(0);
  return (
    <Scene
      now={now}
      draw={(ctx, w, h, dt, time, zones) => {
        if (now.playing) t.current += dt;
        const c = t.current;
        const { heat } = now.p;
        const wet = evaporation(heat);
        const snow = fallsAs(heat) === "برف";
        const s = Math.min(w / 640, h / 440);
        const sea = h * 0.7;
        const sky = ctx.createLinearGradient(0, 0, 0, sea);
        sky.addColorStop(0, snow ? "#a9bfd6" : "#6fb7ea");
        sky.addColorStop(1, snow ? "#e6edf5" : "#dff1fb");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        // The sun is on the side of the sea (left).
        const sun = { x: w * 0.13, y: h * 0.14 };
        const g = ctx.createRadialGradient(sun.x, sun.y, 8 * s, sun.x, sun.y, 80 * s);
        g.addColorStop(0, "#fff3b0");
        g.addColorStop(0.35, "#fbbf24");
        g.addColorStop(0.4, `rgba(251,191,36,${0.15 + 0.4 * wet})`);
        g.addColorStop(1, "rgba(251,191,36,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, sun.x + 90 * s, sun.y + 90 * s);

        // Mountains with snow (the Hindu Kush), then hills and the ground.
        const peak = (x: number, y: number, half: number, color: string, cap: number) => {
          path(ctx, [[x - half, sea + 20], [x, y], [x + half, sea + 20]]);
          ctx.fillStyle = color;
          ctx.fill();
          const k = cap;
          path(ctx, [
            [x - half * k, y + (sea + 20 - y) * k],
            [x, y],
            [x + half * k, y + (sea + 20 - y) * k],
            [x + half * k * 0.45, y + (sea + 20 - y) * k * 0.8],
            [x + half * k * 0.1, y + (sea + 20 - y) * k * 1.06],
            [x - half * k * 0.4, y + (sea + 20 - y) * k * 0.82],
          ]);
          ctx.fillStyle = "#fff";
          ctx.fill();
        };
        const cap = Math.min(0.6, Math.max(0.16, 0.42 - heat * 0.008));
        peak(w * 0.95, h * 0.3, w * 0.25, "#8594a8", cap);
        peak(w * 0.78, h * 0.24, w * 0.24, "#6b7b91", cap);
        const landX = w * 0.44;
        path(ctx, [[landX, h], [landX - 30 * s, sea + 30 * s], [landX + 30 * s, sea + 4 * s], [w * 0.62, sea - 22 * s], [w * 0.8, sea - 30 * s], [w, sea - 44 * s], [w, h]], true);
        ctx.fillStyle = "#7cb35a";
        ctx.fill();
        path(ctx, [[landX + 6 * s, h], [landX - 6 * s, sea + 60 * s], [w * 0.7, sea + 34 * s], [w, sea + 22 * s], [w, h]], true);
        ctx.fillStyle = "#a8794c";
        ctx.fill();
        // Water under the ground.
        path(ctx, [[landX, h], [landX + 2 * s, sea + 96 * s], [w * 0.7, sea + 74 * s], [w, sea + 66 * s], [w, h]], true);
        ctx.fillStyle = "#5b9bd5";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 12]);
        ctx.lineDashOffset = c * 9;
        ctx.beginPath();
        ctx.moveTo(w, sea + 84 * s);
        ctx.quadraticCurveTo(w * 0.7, sea + 88 * s, landX, sea + 108 * s);
        ctx.stroke();
        ctx.setLineDash([]);

        // The sea and the river.
        const wave = (y: number, color: string, speed: number) => {
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= landX + 24 * s; x += 8) ctx.lineTo(x, y + Math.sin(x / 26 + c * speed) * 2.6);
          ctx.lineTo(landX + 6 * s, h);
          ctx.fillStyle = color;
          ctx.fill();
        };
        wave(sea + 10 * s, "#3b82c4", 1.2);
        wave(sea + 26 * s, "#2b6cb0", 0.8);
        const river: [number, number][] = [[w * 0.77, h * 0.5], [w * 0.72, sea - 40 * s], [w * 0.64, sea - 14 * s], [w * 0.54, sea + 2 * s], [landX - 6 * s, sea + 16 * s]];
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        path(ctx, river, true);
        ctx.strokeStyle = "#4a9fe0";
        ctx.lineWidth = 11 * s;
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 2.5 * s;
        ctx.setLineDash([12 * s, 16 * s]);
        ctx.lineDashOffset = -c * 34;
        path(ctx, river, true);
        ctx.stroke();
        ctx.setLineDash([]);

        // Vapour rises, more of it when it is hot.
        ctx.lineWidth = 3 * s;
        for (let i = 0; i < 14; i++) {
          if (seeded(i + 3) > 0.12 + wet) continue;
          const k = (c * (0.1 + 0.08 * wet) + seeded(i)) % 1;
          const x = w * (0.06 + 0.33 * seeded(i + 20)) + k * 26 * s;
          const y = sea - k * (sea - h * 0.3);
          ctx.strokeStyle = `rgba(255,255,255,${0.9 * Math.sin(Math.PI * k)})`;
          ctx.beginPath();
          for (let j = 0; j <= 10; j++) ctx.lineTo(x + Math.sin(j * 0.9 + c * 2 + i) * 5 * s, y - j * 4 * s);
          ctx.stroke();
        }
        const size = s * (0.75 + 0.5 * wet);
        const cx = w * 0.42 + Math.sin(c * 0.25) * 8;
        cloud(ctx, cx, h * 0.19, size * 0.95, "#ffffff");
        const rain = { x: w * 0.72 + Math.sin(c * 0.2) * 6, y: h * 0.17 };
        cloud(ctx, rain.x, rain.y, size * 1.25, snow ? "#dbe4ee" : "#a9b8ca");
        arrow(ctx, cx + 72 * s, h * 0.13, rain.x - 86 * s, h * 0.13, "rgba(71,85,105,0.55)", 2.5);
        for (let i = 0; i < 46; i++) {
          if (seeded(i + 60) > 0.15 + wet) continue;
          const k = (c * (snow ? 0.22 : 0.85) + seeded(i + 8)) % 1;
          const x = rain.x + (seeded(i + 33) - 0.5) * 130 * s;
          const y = rain.y + 28 * s + k * (sea - 30 * s - rain.y - 28 * s);
          if (snow) {
            ctx.fillStyle = "#fff";
            ctx.beginPath();
            ctx.arc(x + Math.sin(c * 2 + i) * 6, y, 2.6, 0, 7);
            ctx.fill();
          } else {
            ctx.strokeStyle = "#2f7fd0";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - 2, y + 9);
            ctx.stroke();
          }
        }

        const tag = tagger(ctx, "watercycle", now, zones, time);
        tag("evaporation", w * 0.17, h * 0.52, { x: w * 0.2, y: h * 0.58, r: 54 * s });
        tag("condensation", cx, h * 0.19 + 50 * s, { x: cx, y: h * 0.19, r: 54 * s });
        tag("precipitation", rain.x, h * 0.41, { x: rain.x, y: h * 0.36, r: 54 * s });
        tag("runoff", w * 0.6, sea - 38 * s, { x: w * 0.6, y: sea - 8 * s, r: 42 * s });
        tag("groundwater", w * 0.74, sea + 98 * s, { x: w * 0.74, y: sea + 96 * s, r: 42 * s });
      }}
    />
  );
}

/* ---------- volcano ---------- */

export function volcanoReadouts(p: Record<string, number>): Readout[] {
  const state = volcano(p.pressure, p.thick > 0.5);
  return [{ label: "حالت", value: state.fa, tone: state.erupts ? "warn" : "accent" }];
}

export function VolcanoCanvas(now: SimProps) {
  const t = useRef({ c: 0, flow: 0 });
  return (
    <Scene
      now={now}
      draw={(ctx, w, h, dt, time, zones) => {
        const { pressure } = now.p;
        const thick = now.p.thick > 0.5;
        const { erupts } = volcano(pressure, thick);
        const state = t.current;
        if (now.playing) {
          state.c += dt;
          state.flow = Math.min(1, Math.max(0, state.flow + (erupts && !thick ? dt / 7 : -dt / 3)));
        }
        const c = state.c;
        const power = erupts ? 0.4 + (0.6 * (pressure - 60)) / 40 : 0;
        const s = Math.min(w / 620, h / 480);
        const cx = w / 2;
        const ground = h * 0.66;
        const top = ground - (thick ? 250 : 205) * s;
        const half = (thick ? 190 : 265) * s;
        const shake = erupts && now.playing ? Math.sin(time * 50) * 1.3 * power : 0;
        ctx.save();
        ctx.translate(shake, 0);

        const sky = ctx.createLinearGradient(0, 0, 0, ground);
        sky.addColorStop(0, erupts ? "#5d5f6e" : "#7dbdea");
        sky.addColorStop(1, erupts ? "#f3b48b" : "#e4f3fb");
        ctx.fillStyle = sky;
        ctx.fillRect(-4, 0, w + 8, ground + 2);
        // Under the ground.
        [
          ["#8b6b4d", 0],
          ["#74573d", 0.33],
          ["#5d4431", 0.66],
        ].forEach(([color, k]) => {
          ctx.fillStyle = color as string;
          ctx.fillRect(-4, ground + (h - ground) * (k as number), w + 8, h);
        });

        const slope = (side: number): [number, number][] => [
          [cx + side * 26 * s, top],
          [cx + side * (half * 0.32), top + (ground - top) * 0.42],
          [cx + side * (half * 0.62), top + (ground - top) * 0.78],
          [cx + side * half, ground + 2],
        ];
        // The mountain, cut open: layers of old lava and ash.
        for (let k = 0; k < 6; k++) {
          const q = k / 6;
          ctx.beginPath();
          const pts = [...slope(-1).reverse(), ...slope(1)].map(([x, y]): [number, number] => [cx + (x - cx) * (1 - q * 0.86), y + (ground - y) * q * 0.55]);
          pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.fillStyle = k % 2 ? "#8d7766" : "#6b5547";
          ctx.fill();
        }
        // Magma: the chamber, the pipe and the crater.
        const heat = ctx.createLinearGradient(0, top, 0, h);
        heat.addColorStop(0, "#ff7a1a");
        heat.addColorStop(1, "#e0301e");
        const chamber = { x: cx, y: ground + (h - ground) * 0.56, rx: 118 * s + 12 * s * Math.sin(c * 2) * (pressure / 100), ry: (h - ground) * 0.3 };
        ctx.fillStyle = heat;
        ctx.beginPath();
        ctx.ellipse(chamber.x, chamber.y, chamber.rx, chamber.ry, 0, 0, 7);
        ctx.fill();
        const rise = Math.min(1, pressure / 60);
        const level = chamber.y - (chamber.y - top) * rise;
        ctx.fillStyle = "#3b2a20";
        ctx.fillRect(cx - 12 * s, top, 24 * s, chamber.y - top);
        ctx.fillStyle = heat;
        ctx.fillRect(cx - 11 * s, level, 22 * s, chamber.y - level);
        for (let i = 0; i < 12; i++) {
          const k = (c * (0.15 + pressure / 260) + seeded(i)) % 1;
          ctx.fillStyle = "rgba(255, 226, 130, 0.8)";
          ctx.beginPath();
          ctx.arc(cx + (seeded(i + 5) - 0.5) * 13 * s, chamber.y - (chamber.y - level) * k, 2.6 * s, 0, 7);
          ctx.fill();
        }

        // Runny lava flows down; thick lava explodes into ash.
        if (state.flow > 0) {
          for (const side of [-1, 1]) {
            const pts = slope(side);
            ctx.beginPath();
            ctx.moveTo(cx, top + 2);
            const reach = state.flow * 3;
            pts.forEach(([x, y], i) => {
              if (i > reach + 1) return;
              const k = Math.min(1, reach + 1 - i);
              const [px, py] = pts[Math.max(0, i - 1)];
              ctx.lineTo(px + (x - px) * k, py + (y - py) * k);
            });
            ctx.strokeStyle = "#e8401c";
            ctx.lineWidth = 13 * s;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
            ctx.strokeStyle = "#ffb02e";
            ctx.lineWidth = 4.5 * s;
            ctx.setLineDash([16 * s, 12 * s]);
            ctx.lineDashOffset = -c * 24;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        const puffs = thick ? 46 : 16;
        for (let i = 0; i < puffs; i++) {
          const k = (c * (thick ? 0.16 : 0.1) + seeded(i + 70)) % 1;
          const strength = erupts ? power : pressure > 30 ? 0.16 : 0.05;
          const y = top - k * (top + 30) * (thick && erupts ? 1 : 0.6);
          const wide = (thick && erupts ? 120 : 46) * s * k ** 1.4;
          ctx.globalAlpha = (1 - k) * Math.min(1, strength * (thick ? 1.1 : 0.7));
          ctx.fillStyle = thick ? "#3f3f46" : "#9ca3af";
          ctx.beginPath();
          ctx.arc(cx + (seeded(i + 40) - 0.5) * 2 * wide, y, (9 + 32 * k) * s, 0, 7);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (erupts) {
          for (let i = 0; i < 34; i++) {
            const k = (c * 0.55 + seeded(i + 15)) % 1;
            const a = (seeded(i + 25) - 0.5) * (thick ? 1.3 : 0.9);
            const speed = (170 + 190 * seeded(i + 35)) * s * (0.5 + power * 0.6);
            const x = cx + Math.sin(a) * speed * k * 1.3;
            const y = top - Math.cos(a) * speed * k * 1.5 + 330 * s * k * k;
            if (y > ground) continue;
            ctx.fillStyle = k < 0.45 ? "#ffd34d" : "#f0521d";
            ctx.beginPath();
            ctx.arc(x, y, (3.6 - 2 * k) * s + 1, 0, 7);
            ctx.fill();
          }
          const glow = ctx.createRadialGradient(cx, top, 4, cx, top, 90 * s);
          glow.addColorStop(0, "rgba(255, 190, 70, 0.8)");
          glow.addColorStop(1, "rgba(255, 120, 30, 0)");
          ctx.fillStyle = glow;
          ctx.fillRect(cx - 90 * s, top - 90 * s, 180 * s, 180 * s);
        }
        // Houses show how big it is.
        for (const [x, k] of [
          [0.07, 1],
          [0.12, 0.8],
          [0.91, 1],
        ]) {
          const hx = w * x;
          const a = 17 * s * k;
          ctx.fillStyle = "#e8d6b8";
          ctx.fillRect(hx - a, ground - a * 1.2, a * 2, a * 1.2);
          ctx.fillStyle = "#a8552f";
          path(ctx, [[hx - a * 1.25, ground - a * 1.2], [hx, ground - a * 2.1], [hx + a * 1.25, ground - a * 1.2]]);
          ctx.fill();
        }
        ctx.restore();

        const tag = tagger(ctx, "volcano", now, zones, time);
        tag("chamber", chamber.x, chamber.y, { x: chamber.x, y: chamber.y, r: 70 * s });
        tag("vent", cx + 62 * s, ground - 60 * s, { x: cx, y: ground - 60 * s, r: 30 * s });
        tag("crater", cx - 74 * s, top - 2, { x: cx, y: top, r: 30 * s });
        tag("layers", cx - half * 0.5, ground - 26 * s, { x: cx - half * 0.45, y: ground - 46 * s, r: 40 * s });
        if (!thick) tag("lava", cx + half * 0.72, ground - 62 * s, { x: cx + half * 0.5, y: ground - 62 * s, r: 36 * s });
        tag("ash", cx + 108 * s, Math.max(24, top - 62 * s), { x: cx + 10 * s, y: Math.max(40, top - 70 * s), r: 46 * s });
      }}
    />
  );
}

/* ---------- earthquake ---------- */

const TOWN = 60; // km from the epicentre to the town on the right

export function earthquakeReadouts(p: Record<string, number>): Readout[] {
  const strength = quakeIntensity(p.magnitude, p.depth);
  const effect = quakeEffect(strength);
  const energy = quakeEnergy(p.magnitude);
  return [
    { label: "در سطح زمین", value: effect.fa, tone: effect.level > 1 ? "warn" : "accent" },
    { label: "قدرت نسبت به ۵", value: energy >= 1 ? `${fmt(energy, energy < 10 ? 1 : 0)}×` : `${fmt(energy, 3)}×` },
    { label: "فاصله P تا S", value: fmt(warning(p.depth, TOWN), 0), unit: "ثانیه" },
  ];
}

export function EarthquakeCanvas(now: SimProps) {
  const { run } = now;
  const t = useRef({ c: 0, run, trace: [] as number[] });
  return (
    <Scene
      now={now}
      draw={(ctx, w, h, dt, time, zones) => {
        const state = t.current;
        if (state.run !== run) {
          state.run = run;
          state.c = 0;
          state.trace = [];
        }
        if (now.playing) state.c += dt;
        const { magnitude, depth } = now.p;
        const level = quakeIntensity(magnitude, depth);
        const s = Math.min(w / 640, h / 460);
        const ground = h * 0.42;
        const cx = w * 0.42;
        const bottom = h - 26;
        const fy = ground + 26 * s + ((bottom - ground - 46 * s) * Math.sqrt(depth / 250));
        // It repeats: the waves need about 5 seconds to cross the picture.
        const beat = state.c % 7.5;
        const reach = (speed: number) => Math.max(0, beat - 0.5) * speed * Math.max(w, h) * 0.11;
        const [rp, rs] = [reach(1.7), reach(1)];
        const arrives = (x: number) => rs > Math.hypot(x - cx, fy - ground);
        const swing = (x: number) => (arrives(x) && beat < 6.3 ? Math.sin(time * 24 + x * 0.05) * Math.max(0, level - 3) * 0.85 * Math.exp(-(rs - Math.hypot(x - cx, fy - ground)) / (w * 0.35)) : 0);

        const sky = ctx.createLinearGradient(0, 0, 0, ground);
        sky.addColorStop(0, "#9ccbed");
        sky.addColorStop(1, "#eef7fd");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        path(ctx, [[0, ground], [w * 0.1, ground - 70 * s], [w * 0.2, ground - 34 * s], [w * 0.32, ground - 96 * s], [w * 0.47, ground - 30 * s], [w * 0.6, ground]]);
        ctx.fillStyle = "#b9c7d6";
        ctx.fill();
        // Rock layers, broken and shifted along the fault.
        const slip = Math.min(1, beat * 3) * 9 * s;
        const rocks = ["#a9835c", "#94704d", "#7f5e40", "#6b4e35", "#574030"];
        const fault = (y: number) => cx + 30 * s - ((y - ground) / (h - ground)) * 62 * s;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(side < 0 ? 0 : w, 0);
          ctx.lineTo(fault(0), 0);
          ctx.lineTo(fault(h), h);
          ctx.lineTo(side < 0 ? 0 : w, h);
          ctx.clip();
          rocks.forEach((color, i) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(-10, h);
            for (let x = -10; x <= w + 10; x += 14) ctx.lineTo(x, ground + (i * (h - ground)) / 5 + (i ? Math.sin(x / 90 + i) * 5 * s + side * slip : 0) + (i ? 0 : swing(x) * 0.5));
            ctx.lineTo(w + 10, h);
            ctx.fill();
          });
          ctx.restore();
        }
        ctx.fillStyle = "#6fae45";
        ctx.beginPath();
        ctx.moveTo(0, ground + 7);
        for (let x = 0; x <= w; x += 8) ctx.lineTo(x, ground - 3 + swing(x) * 0.5);
        for (let x = w; x >= 0; x -= 8) ctx.lineTo(x, ground + 6 + swing(x) * 0.5);
        ctx.fill();
        ctx.strokeStyle = "#2b1d12";
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.moveTo(fault(ground), ground);
        ctx.lineTo(fault(h), h);
        ctx.stroke();
        ctx.setLineDash([]);

        // P waves run ahead; S waves are slower and stronger.
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, ground, w, h - ground);
        ctx.clip();
        const fx = fault(fy);
        for (const [r, color, width] of [
          [rp, "#fde047", 2.5],
          [rs, "#ef4444", 5],
        ] as const) {
          for (let k = 0; k < 3; k++) {
            const q = r - k * 20 * s;
            if (q <= 2) continue;
            ctx.globalAlpha = Math.max(0, (1 - q / (w * 0.95)) * (1 - k * 0.28));
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(fx, fy, q, 0, 7);
            ctx.stroke();
          }
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        const burst = 9 + 5 * Math.sin(time * 6);
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const r = (i % 2 ? 0.5 : 1) * (11 + burst * 0.5) * s;
          ctx.lineTo(fx + Math.cos(a) * r, fy + Math.sin(a) * r);
        }
        ctx.fill();
        ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, ground);
        ctx.stroke();
        ctx.setLineDash([]);

        // The town: walls lean with the ground, weak houses crack.
        [
          [0.08, 1, 1],
          [0.17, 1.5, 2],
          [0.58, 1, 1],
          [0.66, 2.4, 3],
          [0.76, 1.2, 1],
          [0.86, 1.7, 2],
          [0.94, 1, 1],
        ].forEach(([x, tall, floors], i) => {
          const hx = w * x;
          const a = 17 * s;
          const lean = swing(hx) * 0.012;
          const broken = level > 7.5 && arrives(hx) && floors === 1;
          ctx.save();
          ctx.translate(hx, ground - 2);
          ctx.transform(1, 0, lean * 5, broken ? 0.72 : 1, 0, 0);
          ctx.fillStyle = ["#e9d8ba", "#d9c3a0", "#cfd8e3"][i % 3];
          ctx.fillRect(-a, -a * 1.6 * tall, a * 2, a * 1.6 * tall);
          ctx.fillStyle = "#5b7690";
          for (let f = 0; f < floors; f++) for (const dx of [-0.55, 0.15]) ctx.fillRect(a * dx, -a * (0.75 + f * 1.3) - a * 0.35, a * 0.42, a * 0.5);
          ctx.fillStyle = "#9a4f2d";
          if (floors === 1) {
            path(ctx, [[-a * 1.2, -a * 1.6 * tall], [0, -a * 2.5 * tall], [a * 1.2, -a * 1.6 * tall]]);
            ctx.fill();
          }
          if (level > 6 && arrives(hx)) {
            ctx.strokeStyle = "#3f2a1c";
            ctx.lineWidth = 1.8;
            path(ctx, [[-a * 0.3, 0], [a * 0.1, -a * 0.5], [-a * 0.2, -a * 0.9], [a * 0.3, -a * 1.5]]);
            ctx.stroke();
          }
          ctx.restore();
        });

        // The seismograph at the town on the right.
        const wide = Math.max(128, 176 * s);
        const box = { x: w - wide - 10, y: 10, w: wide, h: Math.max(50, 62 * s) };
        const station = w * 0.86;
        const away = Math.hypot(station - fx, fy - ground);
        const p = rp > away ? 0.18 * Math.exp(-(rp - away) / (w * 0.5)) : 0;
        const q = rs > away ? Math.exp(-(rs - away) / (w * 0.35)) : 0;
        if (now.playing) {
          state.trace.push(Math.sin(time * 46) * (p + q) * Math.min(1, (level - 1) / 7) + (seeded(time * 60) - 0.5) * 0.02);
          if (state.trace.length > 170) state.trace.shift();
        }
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, 8);
        ctx.fill();
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        state.trace.forEach((y, i) => ctx.lineTo(box.x + 6 + (i / 170) * (box.w - 12), box.y + box.h * 0.64 - y * box.h * 0.32));
        ctx.stroke();
        text(ctx, "زلزله‌سنج", box.x + box.w - 34, box.y + 10, { size: 11, color: "#64748b" });

        const tag = tagger(ctx, "earthquake", now, zones, time);
        tag("epicenter", fx, ground - 22 * s, { x: fx, y: ground, r: 28 });
        tag("focus", fx - 74 * s, fy, { x: fx, y: fy, r: 32 });
        tag("fault", fault(h - 20) + 52, h - 22, { x: fault(h * 0.86), y: h * 0.86, r: 30 });
        tag("waves", w * 0.78, ground + 46 * s, { x: w * 0.72, y: ground + 70 * s, r: 52 * s });
        if (now.names) {
          text(ctx, "P", w - 54, h - 18, { size: 13, weight: 800, color: "#fde047" });
          text(ctx, "S", w - 24, h - 18, { size: 13, weight: 800, color: "#fca5a5" });
        }
      }}
    />
  );
}
