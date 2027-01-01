"use client";

import * as THREE from "three";
import { clock, dayLength, dayPart, eclipse, EARTH_SHADOW, KABUL, LUNAR_MONTH, moonPhase, noonSun, PLANETS, seasonOf, solarDate, SUN_DISC } from "@/lib/visuals/space";
import { latLonToVector } from "@/lib/visuals/geo";
import { toFaDigits } from "@/lib/persian";
import { fmt } from "../format";
import type { Stage } from "../stage";
import { seeded, text, useAnimatedCanvas } from "./canvas";
import { circleLine, EARTH_TURN, earthMaterial, fitCamera, glow, paint, partLabels, Stage3D, stars, type Model } from "./stage3d";
import type { Readout, SimProps } from "./types";

const UP = new THREE.Vector3(0, 1, 0);
const KABUL_AT = new THREE.Vector3(...latLonToVector(KABUL.lat, KABUL.lon));

/** A small red pin on a globe. */
function pin(at: THREE.Vector3, size = 0.035): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  mesh.position.copy(at);
  return mesh;
}

/* ---------- solar system ---------- */

export function solarReadouts(p: Record<string, number>, sel: string[]): Readout[] {
  const planet = PLANETS.find((x) => x.id === sel[0]);
  if (!planet) return [{ label: "سیاره‌ها", value: "۸" }];
  return [
    { label: "یک دور", value: planet.days < 700 ? fmt(planet.days) : fmt(planet.days / 365.25, 0), unit: planet.days < 700 ? "روز" : "سال", tone: "accent" },
    { label: "قطر", value: fmt(planet.diameter), unit: "km" },
    { label: "فاصله", value: fmt(planet.distance), unit: "ملیون km" },
    { label: "مهتاب‌ها", value: planet.moons },
  ];
}

/** Simple skins: stripes for the gas planets, spots for the rocky ones. */
function planetSkin(id: string, color: string): THREE.Texture {
  return paint(512, 256, (ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 256);
    const base = new THREE.Color(color);
    const shade = (k: number) => `#${base.clone().offsetHSL(0, 0, k).getHexString()}`;
    if (id === "jupiter" || id === "saturn" || id === "neptune" || id === "uranus" || id === "venus") {
      const strength = id === "jupiter" ? 0.13 : id === "saturn" ? 0.07 : 0.035;
      for (let y = 0; y < 256; y += 4) {
        ctx.fillStyle = shade((seeded(Math.floor(y / 18) + id.length) - 0.5) * 2 * strength + (seeded(y) - 0.5) * 0.02);
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin((x / 512) * Math.PI * 4 + y) * 2);
        ctx.lineTo(512, y + 7);
        ctx.lineTo(0, y + 7);
        ctx.fill();
      }
      if (id === "jupiter") {
        ctx.fillStyle = "#b4532a";
        ctx.beginPath();
        ctx.ellipse(330, 166, 30, 15, 0, 0, 7);
        ctx.fill();
      }
    } else {
      for (let i = 0; i < 260; i++) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = shade((seeded(i) - 0.55) * 0.3);
        ctx.beginPath();
        ctx.arc(seeded(i + 300) * 512, seeded(i + 600) * 256, 3 + seeded(i + 900) * 17, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (id === "mars") {
        ctx.fillStyle = "#fff7ed";
        ctx.fillRect(0, 0, 512, 12);
        ctx.fillRect(0, 246, 512, 10);
      }
    }
  });
}

function buildSolar(stage: Stage): Model {
  const { scene, camera, controls } = stage;
  stars(stage);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  scene.add(new THREE.PointLight(0xfff4e0, 3.2, 0, 0));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.7, 48, 32), new THREE.MeshBasicMaterial({ color: 0xffc53d }));
  sun.userData.part = "sun";
  sun.add(glow("#ffb020", 8));
  scene.add(sun);
  fitCamera(stage, 16.5, [0, 0.62, 1], 0.06);

  const at: Record<string, THREE.Vector3> = { sun: new THREE.Vector3(0, 2.3, 0) };
  const planets = PLANETS.map((planet, i) => {
    const pivot = new THREE.Group();
    pivot.userData.part = planet.id;
    const material = planet.id === "earth" ? earthMaterial(stage) : new THREE.MeshStandardMaterial({ map: planetSkin(planet.id, planet.color), roughness: 0.9 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(planet.size, 40, 28), material);
    pivot.add(ball);
    if (planet.id === "saturn") {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(planet.size * 1.35, planet.size * 2.25, 96, 1),
        new THREE.MeshBasicMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          map: paint(256, 256, (ctx) => {
            for (let r = 72; r < 128; r++) {
              ctx.strokeStyle = `rgba(232,213,170,${r > 104 && r < 109 ? 0.05 : 0.35 + seeded(r) * 0.5})`;
              ctx.beginPath();
              ctx.arc(128, 128, r, 0, 7);
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          }),
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      pivot.add(ring);
      pivot.rotation.x = 0.45;
    }
    // Easier to tap than a small ball.
    const area = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.75, planet.size * 1.2), 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    pivot.add(area);
    const orbit = circleLine(planet.orbit, planet.color, 0.4);
    scene.add(pivot, orbit);
    at[planet.id] = new THREE.Vector3();
    return { planet, pivot, ball, orbit, angle: seeded(i + 4) * Math.PI * 2 };
  });
  const names = partLabels(stage, "solar", at);

  const middle = new THREE.Vector3();
  const step = new THREE.Vector3();
  let near = "";
  let flight = 0;
  return {
    pick: [sun, ...planets.map((x) => x.pivot)],
    update(now, dt) {
      const days = now.playing ? dt * now.p.speed : 0;
      sun.rotation.y += dt * 0.1;
      for (const x of planets) {
        x.angle -= (days / x.planet.days) * Math.PI * 2;
        x.pivot.position.set(Math.cos(x.angle) * x.planet.orbit, 0, Math.sin(x.angle) * x.planet.orbit);
        x.ball.rotation.y += dt * 0.5;
        names.labels.get(x.planet.id)!.position.copy(x.pivot.position).addScaledVector(UP, x.planet.size + 0.55);
        (x.orbit.material as THREE.LineBasicMaterial).opacity = now.sel.includes(x.planet.id) ? 1 : 0.4;
      }
      names.update(now);
      // One planet pointed out: the camera flies to it and goes along.
      const one = now.sel.length === 1 ? planets.find((x) => x.planet.id === now.sel[0]) : undefined;
      const id = one?.planet.id ?? "";
      if (id !== near) {
        near = id;
        flight = 1.4;
      }
      middle.copy(one ? one.pivot.position : step.set(0, 0, 0));
      if (flight > 0 || one) {
        const k = flight > 0 ? Math.min(1, dt * 4) : 1;
        step.copy(middle).sub(controls.target).multiplyScalar(k);
        controls.target.add(step);
        camera.position.add(step);
        if (flight > 0) {
          const far = one ? Math.max(5, one.planet.size * 8) : 34 / Math.min(1, camera.aspect);
          const offset = camera.position.clone().sub(controls.target);
          camera.position.copy(controls.target).add(offset.setLength(offset.length() + (far - offset.length()) * k));
          flight -= dt;
        }
      }
    },
  };
}
export const SolarCanvas = (now: SimProps) => <Stage3D now={now} build={buildSolar} />;

/* ---------- day and night ---------- */

const NEW_YORK = { lat: 40.7, lon: -74 };

export function daynightReadouts(p: Record<string, number>): Readout[] {
  const part = dayPart(p.hour);
  return [
    { label: "کابل", value: toFaDigits(clock(p.hour)), unit: part.fa, tone: part.id === "day" ? "accent" : undefined },
    { label: "نیویارک", value: toFaDigits(clock(p.hour - 9.5)), unit: dayPart(p.hour - 9.5).fa },
  ];
}

function buildDaynight(stage: Stage): Model {
  const { scene } = stage;
  stars(stage);
  scene.add(new THREE.AmbientLight(0x8fa8d8, 0.28));
  const light = new THREE.DirectionalLight(0xfff6e5, 3.4);
  light.position.set(5, 0, 0);
  scene.add(light);
  const earth = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), earthMaterial(stage));
  ball.rotation.y = EARTH_TURN;
  earth.add(ball, pin(KABUL_AT), pin(new THREE.Vector3(...latLonToVector(NEW_YORK.lat, NEW_YORK.lon)), 0.028));
  scene.add(earth);
  const axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -1.3, 0), new THREE.Vector3(0, 1.3, 0)]), new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.6 }));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffc53d }));
  sun.position.set(2.15, 0, 0);
  sun.add(glow("#ffb020", 1.5));
  scene.add(axis, sun);
  // Rays from the sun to the Earth.
  for (const y of [-0.5, 0, 0.5]) {
    const ray = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1.8, y * 0.5, y), 0.5, 0xfbbf24, 0.12, 0.07);
    scene.add(ray);
  }
  const kabul = stage.addLabel("کابل", new THREE.Vector3(), { lift: 18, priority: 2 });
  const york = stage.addLabel("نیویارک", new THREE.Vector3(), { lift: 16, priority: 1 });
  stage.addLabel("آفتاب", new THREE.Vector3(2.15, 0.42, 0));
  stage.controls.target.set(0.45, 0, 0);
  fitCamera(stage, 1.85, [0.05, 1.25, 1]);

  const spot = new THREE.Vector3();
  const facing = (at: THREE.Vector3) => at.dot(spot.copy(stage.camera.position)) > 1.02;
  return {
    update(now) {
      // At noon Kabul faces the sun (+x).
      earth.rotation.y = Math.PI / 2 - (KABUL.lon * Math.PI) / 180 + ((now.p.hour - 12) / 24) * Math.PI * 2;
      kabul.position.copy(KABUL_AT).applyAxisAngle(UP, earth.rotation.y);
      york.position.set(...latLonToVector(NEW_YORK.lat, NEW_YORK.lon)).applyAxisAngle(UP, earth.rotation.y);
      kabul.visible = facing(kabul.position);
      york.visible = facing(york.position);
    },
  };
}

/** What someone in Kabul sees: the sun climbs, and night falls. */
function KabulSky({ hour }: { hour: number }) {
  const t = (hour - 6) / 12; // 0 sunrise, 1 sunset
  const height = Math.sin(Math.PI * t);
  const sky = height > 0.25 ? "#7cc4f5" : height > -0.12 ? "#f4a46a" : "#0f1b3d";
  return (
    <svg viewBox="0 0 120 70" className="sim-inset" aria-hidden>
      <rect width="120" height="70" fill={sky} style={{ transition: "fill 0.5s" }} />
      {height <= -0.12 && [12, 34, 55, 78, 99, 110, 66].map((x, i) => <circle key={x} cx={x} cy={8 + ((i * 13) % 26)} r="0.9" fill="#fff" />)}
      <circle cx={112 - 104 * t} cy={52 - 42 * height} r="7" fill="#ffd34d" />
      <path d="M0 70V54l16-12 12 8 18-16 16 15 14-10 20 14 24-9v26z" fill={height > -0.12 ? "#64748b" : "#1e293b"} />
      <path d="M0 70V62h120v8z" fill={height > -0.12 ? "#3f6b4b" : "#14231a"} />
      <text x="60" y="68" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#fff">
        آسمان کابل
      </text>
    </svg>
  );
}
export const DaynightCanvas = (now: SimProps) => (
  <>
    <Stage3D now={now} build={buildDaynight} />
    <KabulSky hour={now.p.hour} />
  </>
);

/* ---------- seasons ---------- */

export function seasonsReadouts(p: Record<string, number>): Readout[] {
  const date = solarDate(p.day);
  return [
    { label: "تاریخ", value: `${toFaDigits(date.day)} ${date.month}` },
    { label: "در افغانستان", value: p.tilt < 1 ? "بدون فصل" : seasonOf(p.day), tone: "accent" },
    { label: "طول روز", value: fmt(dayLength(p.day, p.tilt)), unit: "ساعت" },
    { label: "آفتابِ چاشت", value: fmt(noonSun(p.day, p.tilt), 0), unit: "°" },
  ];
}

const ORBIT = 5;
const onOrbit = (day: number) => {
  const w = ((day - 1) / 365.25) * Math.PI * 2;
  return new THREE.Vector3(-ORBIT * Math.sin(w), 0, -ORBIT * Math.cos(w));
};

function buildSeasons(stage: Stage): Model {
  const { scene } = stage;
  stars(stage);
  scene.add(new THREE.AmbientLight(0x9db4e0, 0.35));
  scene.add(new THREE.PointLight(0xfff4e0, 3.4, 0, 0));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.75, 40, 28), new THREE.MeshBasicMaterial({ color: 0xffc53d }));
  sun.add(glow("#ffb020", 4));
  scene.add(sun, circleLine(ORBIT, "#93c5fd", 0.5));
  // The axis keeps pointing the same way all year: that is what makes the seasons.
  const axis = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1.05, 64, 40), earthMaterial(stage));
  const turning = new THREE.Group();
  ball.rotation.y = EARTH_TURN;
  turning.add(ball, pin(KABUL_AT.clone().multiplyScalar(1.05), 0.06));
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.1, 8), new THREE.MeshBasicMaterial({ color: 0xf87171 }));
  const equator = circleLine(1.07, "#fde68a", 0.9);
  axis.add(turning, rod, equator);
  scene.add(axis);
  for (const [day, name] of [
    [1, "آغاز بهار"],
    [94, "آغاز تابستان"],
    [187, "آغاز خزان"],
    [277, "آغاز زمستان"],
  ] as const) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0x93c5fd }));
    dot.position.copy(onOrbit(day));
    scene.add(dot);
    stage.addLabel(name, onOrbit(day).multiplyScalar(1.3), { className: "visual-label-today" });
  }
  const earthName = stage.addLabel("زمین", new THREE.Vector3(), { priority: 3 });
  fitCamera(stage, 7.4, [0, 0.72, 1], 0.3);
  return {
    update(now, dt) {
      axis.position.copy(onOrbit(now.p.day));
      axis.rotation.z = (-now.p.tilt * Math.PI) / 180;
      turning.rotation.y += dt * 1.2;
      earthName.position.copy(axis.position).addScaledVector(UP, 1.75);
    },
  };
}
export const SeasonsCanvas = (now: SimProps) => <Stage3D now={now} build={buildSeasons} />;

/* ---------- the moon ---------- */

export function moonReadouts(p: Record<string, number>): Readout[] {
  const phase = moonPhase(p.day);
  return [
    { label: "شکل", value: phase.fa, tone: "accent" },
    { label: "روشن", value: fmt(phase.lit * 100, 0), unit: "٪" },
    { label: "روز", value: fmt(p.day, 1), unit: `از ${fmt(LUNAR_MONTH)}` },
  ];
}

const CRATERS = Array.from({ length: 26 }, (_, i) => {
  const a = seeded(i + 1) * Math.PI * 2;
  const d = Math.sqrt(seeded(i + 50)) * 0.88;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.04 + seeded(i + 90) * 0.13 };
});

/** The moon as we see it: `angle` 0 is a new moon, π a full moon. */
export function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, light = "#f1efe6") {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  // The lit side: half a circle, and the edge of the shadow as half an ellipse.
  const grows = angle <= Math.PI;
  const k = Math.cos(angle);
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x, y, r + 0.5, -Math.PI / 2, Math.PI / 2, !grows);
  ctx.ellipse(x, y, Math.abs(k) * r, r + 0.5, 0, Math.PI / 2, -Math.PI / 2, grows ? k > 0 : k < 0);
  ctx.fill();
  ctx.fillStyle = "rgba(71, 85, 105, 0.22)";
  for (const c of CRATERS) {
    ctx.beginPath();
    ctx.arc(x + c.x * r, y + c.y * r, c.r * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function night(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#e2e8f0";
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.25 + seeded(i) * 0.5;
    ctx.fillRect(seeded(i + 200) * w, seeded(i + 400) * h, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
}

/** A ball lit from the right. */
function ballLit(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(2, 6, 23, 0.68)";
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
}

const LIGHT = "#f8fafc";
const SOFT = "#94a3b8";

export function MoonCanvas({ p, names }: SimProps) {
  const ref = useAnimatedCanvas((ctx, w, h) => {
    night(ctx, w, h);
    const { angle, fa } = moonPhase(p.day);
    const tall = h > w * 0.9;
    // Left (or top): from above. Right (or bottom): what we see.
    const ox = tall ? w / 2 - 14 : w * 0.34;
    const oy = tall ? h * 0.3 : h / 2;
    const orbit = tall ? Math.min(w * 0.34, h * 0.2) : Math.min(w * 0.22, h * 0.36);
    const sunX = ox + orbit * 1.55;
    const beam = ctx.createLinearGradient(sunX, 0, ox - orbit * 1.3, 0);
    beam.addColorStop(0, "rgba(251, 191, 36, 0.28)");
    beam.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(ox - orbit * 1.3, oy - orbit * 1.15, orbit * 2.85, orbit * 2.3);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const y = oy + i * orbit * 0.42;
      ctx.beginPath();
      ctx.moveTo(sunX, y);
      ctx.lineTo(sunX - 20, y);
      ctx.moveTo(sunX - 14, y - 4);
      ctx.lineTo(sunX - 20, y);
      ctx.lineTo(sunX - 14, y + 4);
      ctx.stroke();
    }
    text(ctx, "نور آفتاب", sunX - 4, oy - orbit * 1.06, { size: 12.5, color: "#fcd34d" });
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ox, oy, orbit, 0, Math.PI * 2);
    ctx.stroke();
    // Seen from above (north) the moon goes round anticlockwise; new moon is on the side of the sun.
    const mx = ox + Math.cos(angle) * orbit;
    const my = oy - Math.sin(angle) * orbit;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.setLineDash([]);
    ballLit(ctx, ox, oy, orbit * 0.2, "#3b82f6");
    ballLit(ctx, mx, my, orbit * 0.11, "#e7e5dc");
    if (names) {
      text(ctx, "زمین", ox, oy + orbit * 0.2 + 14, { size: 12.5, color: LIGHT });
      text(ctx, "مهتاب", mx, my + (my < oy ? -1 : 1) * (orbit * 0.11 + 13), { size: 12.5, color: LIGHT });
    }
    text(ctx, "از بالا", ox, tall ? oy + orbit + 26 : h - 22, { size: 12.5, color: SOFT });

    const sx = tall ? w / 2 : w * 0.78;
    const sy = tall ? h * 0.75 : h / 2;
    const r = tall ? Math.min(w * 0.24, h * 0.14) : Math.min(w * 0.14, h * 0.27);
    const halo = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.7);
    halo.addColorStop(0, `rgba(241, 239, 230, ${0.25 * moonPhase(p.day).lit})`);
    halo.addColorStop(1, "rgba(241, 239, 230, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - r * 2, sy - r * 2, r * 4, r * 4);
    drawMoon(ctx, sx, sy, r, angle);
    if (names) text(ctx, fa, sx, sy - r - 20, { size: 16, weight: 800, color: LIGHT });
    text(ctx, "از زمین این طور می‌بینیم", sx, tall ? sy + r + 20 : h - 22, { size: 12.5, color: SOFT });
  });
  return <canvas ref={ref} />;
}

/* ---------- eclipses ---------- */

export function eclipseReadouts(p: Record<string, number>): Readout[] {
  const e = eclipse(p.lunar > 0.5, p.pos);
  return [
    { label: p.lunar > 0.5 ? "خسوف (مهتاب‌گرفتگی)" : "کسوف (آفتاب‌گرفتگی)", value: e.fa, tone: e.part > 0 ? "accent" : undefined },
    { label: "پوشیده", value: fmt(e.part * 100, 0), unit: "٪" },
  ];
}

export function EclipseCanvas({ p, names }: SimProps) {
  const lunar = p.lunar > 0.5;
  const ref = useAnimatedCanvas((ctx, w, h) => {
    night(ctx, w, h);
    const { part } = eclipse(lunar, p.pos);
    // Top: the sun, the Earth and the moon in a line.
    const y = h * 0.29;
    const unit = Math.min(h * 0.032, w * 0.02);
    const sun = { x: w * 0.9, r: unit * 4.6 };
    const earth = { x: w * (lunar ? 0.42 : 0.26), r: unit * 2.2 };
    const moon = { x: lunar ? w * 0.17 : w * 0.45, y: y - p.pos * unit * 0.95, r: unit * 0.85 };
    const blocker = lunar ? { ...earth, y } : moon;
    // The dark shadow (a cone) and the half shadow around it, behind what stands in the light.
    const end = lunar ? 0 : earth.x - earth.r * 0.4;
    const grow = (edge: number, side: number) => {
      const x0 = blocker.x;
      const y0 = blocker.y + side * blocker.r;
      const sy = y + edge * sun.r;
      return y0 + ((y0 - sy) / (x0 - sun.x)) * (end - x0);
    };
    const shade = (edge: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(blocker.x, blocker.y - blocker.r);
      ctx.lineTo(end, grow(-edge, -1));
      ctx.lineTo(end, grow(edge, 1));
      ctx.lineTo(blocker.x, blocker.y + blocker.r);
      ctx.fill();
    };
    const beam = ctx.createLinearGradient(sun.x, 0, 0, 0);
    beam.addColorStop(0, "rgba(251, 191, 36, 0.34)");
    beam.addColorStop(1, "rgba(251, 191, 36, 0.05)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(sun.x, y - sun.r);
    ctx.lineTo(0, y - earth.r * 3.4);
    ctx.lineTo(0, y + earth.r * 3.4);
    ctx.lineTo(sun.x, y + sun.r);
    ctx.fill();
    shade(-1, "rgba(15, 23, 42, 0.45)");
    shade(lunar ? 0.35 : 0.12, "rgba(2, 6, 23, 0.85)");
    const g = ctx.createRadialGradient(sun.x, y, sun.r * 0.3, sun.x, y, sun.r * 1.5);
    g.addColorStop(0, "#fff3c4");
    g.addColorStop(0.6, "#fbbf24");
    g.addColorStop(0.68, "rgba(251, 191, 36, 0.35)");
    g.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sun.x - sun.r * 1.5, y - sun.r * 1.5, sun.r * 3, sun.r * 3);
    ballLit(ctx, earth.x, y, earth.r, "#3b82f6");
    if (!lunar && part > 0) {
      // Where the moon's shadow falls, people see the eclipse.
      ctx.fillStyle = "rgba(2, 6, 23, 0.9)";
      ctx.beginPath();
      ctx.ellipse(earth.x + earth.r * 0.9, y + (moon.y - y) * 1.15, unit * 0.18, unit * 0.5, 0, 0, 7);
      ctx.fill();
    }
    if (lunar && part > 0.5) {
      ctx.fillStyle = "#a8452c";
      ctx.beginPath();
      ctx.arc(moon.x, moon.y, moon.r, 0, 7);
      ctx.fill();
    } else ballLit(ctx, moon.x, moon.y, moon.r, "#e7e5dc");
    if (names) {
      text(ctx, "آفتاب", sun.x, y + sun.r + 18, { size: 12.5, color: "#fcd34d" });
      text(ctx, "زمین", earth.x, y + earth.r + 15, { size: 12.5, color: LIGHT });
      text(ctx, "مهتاب", moon.x, moon.y + (p.pos > 0 ? -1 : 1) * (moon.r + 13), { size: 12.5, color: LIGHT });
    }

    // Bottom: what we see in the sky.
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.55);
    ctx.lineTo(w * 0.94, h * 0.55);
    ctx.stroke();
    const sx = w / 2;
    const sy = h * 0.77;
    const r = Math.min(h * 0.13, w * 0.12);
    text(ctx, lunar ? "مهتاب در آسمان" : "آفتاب در آسمان", Math.min(w - 64, sx + r * 4.2), h * 0.6, { size: 12.5, color: SOFT });
    if (lunar) {
      ctx.save();
      drawMoon(ctx, sx, sy, r, Math.PI);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, 7);
      ctx.clip();
      // The Earth's shadow is round and a little red.
      const s = ctx.createRadialGradient(sx + p.pos * r, sy, r * EARTH_SHADOW * 0.5, sx + p.pos * r, sy, r * EARTH_SHADOW);
      s.addColorStop(0, "rgba(140, 45, 20, 0.86)");
      s.addColorStop(0.9, "rgba(70, 24, 16, 0.92)");
      s.addColorStop(1, "rgba(30, 20, 24, 0.55)");
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.arc(sx + p.pos * r, sy, r * EARTH_SHADOW, 0, 7);
      ctx.fill();
      ctx.restore();
    } else {
      const shine = ctx.createRadialGradient(sx, sy, r * 0.9, sx, sy, r * 2.3);
      const total = part > 0.985;
      shine.addColorStop(0, total ? "rgba(226, 232, 240, 0.95)" : "rgba(251, 191, 36, 0.5)");
      shine.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = shine;
      ctx.fillRect(sx - r * 2.4, sy - r * 2.4, r * 4.8, r * 4.8);
      ctx.fillStyle = "#ffd34d";
      ctx.beginPath();
      ctx.arc(sx, sy, r * SUN_DISC, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#0b1120";
      ctx.beginPath();
      ctx.arc(sx + p.pos * r, sy, r, 0, 7);
      ctx.fill();
    }
    if (!lunar) text(ctx, "هیچ وقت مستقیم به آفتاب نگاه نکن!", sx, h - 16, { size: 12.5, color: "#fca5a5" });
  });
  return <canvas ref={ref} />;
}
