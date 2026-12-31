import * as THREE from "three";
import { DARI_RIVER, greatCircle, latLonToVector, pointInPolygons, resolveCountry, vectorToLatLon } from "@/lib/visuals/geo";
import { EMPIRE_BY_ID, frameFor, nameFor, seatFor, timelineOf, type Empire } from "@/lib/visuals/history";
import type { GlobeSpec } from "@/lib/visuals/types";
import { COUNTRIES, COUNTRY_BY_NAME, faName, flagStyle, type CountryInfo } from "./flags";
import {
  countryCentre,
  loadEmpire,
  loadProvinces,
  loadRivers,
  loadWorld,
  polygonsOf,
  unpackRings,
  type EmpireMaps,
  type Province,
  type Ring,
  type River,
  type WorldMap,
} from "./map-data";
import { boundsOf, MAIN, OTHER, paintBase, paintLines, paintShapes, sketchShape, WORLD, type Box, type Shape, type View } from "./map-paint";
import { createStage, easeInOut, type Label, type Stage } from "./stage";

/**
 * The 3D Earth behind components/visuals/Globe.tsx. It is built once; every later
 * change of the spec (the teacher moves the map, changes the year, adds an empire)
 * goes through `update`, which only redraws what is different.
 */

export interface GlobeEvents {
  onReady: () => void;
  onError: () => void;
  /** The student picked a country in "countries" mode (null: closed). */
  onPick: (country: CountryInfo | null) => void;
  /** The student tapped a country. */
  /** `what`: the country (and the province or old empire) under the finger, for the teacher. */
  onTap: (what: string) => void;
}

export interface GlobeEngine {
  update: (spec: GlobeSpec) => void;
  setYear: (year: number | null) => void;
  setView: (view: View) => void;
  setLabels: (on: boolean) => void;
  showCountries: (on: boolean) => void;
  pick: (name: string | null) => void;
  home: () => void;
  dispose: () => void;
}

/** Camera distance for zoom 1 (the whole Earth) to 5 (a few provinces). */
const DISTANCE = [3.1, 3.1, 2.35, 1.8, 1.42, 1.26];
const DURAND_YEAR = 1893;
const FADE_MS = 650;

const vec = (lat: number, lon: number, r = 1) => new THREE.Vector3(...latLonToVector(lat, lon, r));

function atmosphere(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vNormal; varying vec3 vView;
      void main() { vNormal = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vNormal; varying vec3 vView;
      void main() { float rim = 1.0 - max(dot(vNormal, vView), 0.0); float glow = pow(rim, 3.0); gl_FragColor = vec4(0.45, 0.7, 1.0, 1.0) * glow * 0.6; }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1.03, 64, 48), material);
}

function stars(): THREE.Points {
  const count = 600;
  const positions = new Float32Array(count * 3);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1;
    const t = rand() * Math.PI * 2;
    const r = 30 + rand() * 30;
    const s = Math.sqrt(1 - z * z);
    positions.set([r * s * Math.cos(t), r * z, r * s * Math.sin(t)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.45, depthWrite: false }),
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // the map look still works without the photo
    img.src = src;
  });
}

/** A piece of a sphere that covers a box of the map (same turn as the Earth). */
function patchGeometry(box: Box, radius: number): THREE.SphereGeometry {
  const rad = Math.PI / 180;
  const wide = box.e - box.w;
  const high = box.n - box.s;
  return new THREE.SphereGeometry(
    radius,
    Math.max(8, Math.ceil(wide)),
    Math.max(8, Math.ceil(high)),
    (box.w + 180) * rad,
    wide * rad,
    (90 - box.n) * rad,
    high * rad,
  );
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose?.();
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
      const map = (m as THREE.MeshStandardMaterial).map;
      const bump = (m as THREE.MeshStandardMaterial).bumpMap;
      map?.dispose();
      bump?.dispose();
      m.dispose();
    }
  });
  root.removeFromParent();
}

/** Things that belong together and are replaced together. */
class Group {
  readonly root = new THREE.Group();
  private labels: Label[] = [];
  constructor(private readonly stage: Stage) {
    stage.scene.add(this.root);
  }
  label(...args: Parameters<Stage["addLabel"]>): Label {
    const label = this.stage.addLabel(...args);
    this.labels.push(label);
    return label;
  }
  clear() {
    for (const child of [...this.root.children]) disposeTree(child);
    for (const l of this.labels) this.stage.removeLabel(l);
    this.labels = [];
  }
}

/** Does an empire exist in this year? (Only asked when the map shows several, one after the other.) */
const exists = (e: Empire, year: number) => year >= e.years[0] && year <= e.years[1];

/** Throws NoWebGLError when the device cannot draw 3D. */
export function createGlobe(mount: HTMLDivElement, events: GlobeEvents, first: GlobeSpec): GlobeEngine {
  const stage = createStage(mount);
  const { scene, camera, controls, renderer } = stage;
  let spec = first;
  let year = first.year;
  let view: View = first.view;
  let countriesOn = first.countries;
  let disposed = false;

  controls.minDistance = 1.15;
  controls.maxDistance = 5;
  controls.rotateSpeed = 0.45;
  scene.add(stars());
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-2.5, 2, 3);
  camera.add(sun);

  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), material);
  // three.js puts longitude −180° at −x; turn the map to match latLonToVector.
  earth.rotation.y = -Math.PI / 2;
  scene.add(earth);
  scene.add(atmosphere());

  // Relief: mountains such as the Hindu Kush catch the light.
  let relief: THREE.Texture | null = null;
  new THREE.TextureLoader().load("/textures/earth-relief-2k.jpg", (texture) => {
    if (disposed) return texture.dispose();
    relief = texture;
    material.bumpMap = texture;
    material.bumpScale = 3;
    material.needsUpdate = true;
    addRelief();
  });

  const big = Math.min(window.screen.width, window.screen.height) >= 700 && renderer.capabilities.maxTextureSize >= 4096;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textureOf = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  };
  const canvasFor = (box: Box, pixelsPerDegree: number, limit: number) => {
    const k = Math.min(pixelsPerDegree, limit / (box.e - box.w), limit / (box.n - box.s));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((box.e - box.w) * k);
    canvas.height = Math.round((box.n - box.s) * k);
    return { canvas, k };
  };

  // ---------------------------------------------------------------- the camera
  const tan = () => Math.tan((camera.fov * Math.PI) / 360);
  const portrait = () => mount.clientWidth < mount.clientHeight;
  const distanceOf = (zoom: number) => {
    const z = Math.min(5, Math.max(1, zoom));
    const i = Math.floor(z);
    const d = DISTANCE[i] + ((DISTANCE[i + 1] ?? DISTANCE[i]) - DISTANCE[i]) * (z - i);
    return d * (portrait() ? 1 + 0.3 * Math.min(1, d - 1) : 1);
  };
  /** Pixels under the year slider. */
  const covered = () => (timelineOf(spec) ? 62 : 0);
  /** The place and distance from which these shapes fill the picture. */
  const fit = (rings: readonly Ring[]): { lat: number; lon: number; distance: number } | null => {
    const box = boundsOf(rings, 0);
    if (!box) return null;
    const lat = Math.max(-60, Math.min(60, (box.s + box.n) / 2));
    const lon = (box.w + box.e) / 2;
    const [sin, cos] = [Math.sin((lat * Math.PI) / 180), Math.cos((lat * Math.PI) / 180)];
    let distance = 1.24;
    const tall = (0.86 * (mount.clientHeight - covered())) / Math.max(1, mount.clientHeight);
    for (const ring of rings) {
      for (const [x0, y0] of ring.points) {
        const a = (y0 * Math.PI) / 180;
        const b = ((x0 - lon) * Math.PI) / 180;
        const near = sin * Math.sin(a) + cos * Math.cos(a) * Math.cos(b);
        if (near < 0.35) return { lat, lon, distance: 3.2 }; // wider than one side of the Earth
        const x = Math.abs(Math.cos(a) * Math.sin(b)) / (tan() * camera.aspect * 0.86);
        const y = Math.abs(cos * Math.sin(a) - sin * Math.cos(a) * Math.cos(b)) / (tan() * tall);
        distance = Math.max(distance, near + Math.max(x, y));
      }
    }
    return { lat, lon, distance: Math.min(3.3, distance) };
  };

  let target: { lat: number; lon: number; distance: number } | null = null;
  // Flights are timed by the clock (not by frames), so slow phones arrive on time too.
  let flight: { from: THREE.Vector3; to: THREE.Vector3; start: number } | null = null;
  const fly = (to: THREE.Vector3) => {
    controls.autoRotate = false;
    flight = { from: camera.position.clone(), to, start: performance.now() };
  };
  const home = () => {
    if (target) fly(vec(target.lat, target.lon, target.distance));
    else flight = { from: camera.position.clone(), to: camera.position.clone().setLength(distanceOf(spec.zoom)), start: performance.now() };
  };
  const stopAuto = () => {
    controls.autoRotate = false;
    flight = null;
  };
  controls.addEventListener("start", stopAuto);
  stage.onFrame(() => {
    if (!flight) return;
    const t = Math.min(1, (performance.now() - flight.start) / 1800);
    const k = easeInOut(t);
    const fromDir = flight.from.clone().normalize();
    const toDir = flight.to.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(fromDir, toDir);
    const dir = fromDir.applyQuaternion(new THREE.Quaternion().slerp(q, k));
    camera.position.copy(dir.multiplyScalar(flight.from.length() + (flight.to.length() - flight.from.length()) * k));
    camera.lookAt(0, 0, 0);
    if (t >= 1) flight = null;
  });

  // Start a little to the west of the target; the camera flies in when the map is ready.
  const start = spec.focus ?? (spec.markers[0] ? spec.markers[0] : spec.empires.length || spec.areas.length ? { lat: 34, lon: 66 } : null);
  camera.position.copy(start ? vec(start.lat * 0.6 + 8, start.lon - 70, 4.2) : vec(18, 40, distanceOf(spec.zoom) + 0.4));
  camera.lookAt(0, 0, 0);
  controls.autoRotate = !start;
  controls.autoRotateSpeed = 0.5;

  // ------------------------------------------------------------- the map itself
  let world: WorldMap | null = null;
  let rivers: River[] = [];
  let photo: HTMLImageElement | null = null;
  const empires = new Map<string, EmpireMaps & { shapes: Ring[][] }>();
  let provinces: (Province & { shape: Ring[] })[] = [];
  let highlighted = new Map<string, string>();
  let selected = -1;
  let base: { canvas: HTMLCanvasElement; texture: THREE.Texture } | null = null;
  let detail: { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>; canvas: HTMLCanvasElement; box: Box; k: number } | null = null;

  /** Old states are on the map, so today's countries are only a background. */
  const past = () => spec.empires.length > 0;
  const paint = () => {
    if (!world || !base) return;
    const map = { view, borders: spec.borders, highlighted, selected, rivers, photo };
    paintBase(base.canvas, WORLD, base.canvas.width / 2048, world, map);
    base.texture.needsUpdate = true;
    if (detail) {
      paintBase(detail.canvas, detail.box, detail.k * 0.05, world, map);
      detail.mesh.material.map!.needsUpdate = true;
    }
  };
  function addRelief() {
    if (!relief || !detail || detail.mesh.material.bumpMap) return;
    const { box } = detail;
    const piece = relief.clone();
    piece.wrapS = THREE.RepeatWrapping;
    piece.repeat.set((box.e - box.w) / 360, (box.n - box.s) / 180);
    piece.offset.set((box.w + 180) / 360, (box.s + 90) / 180);
    detail.mesh.material.bumpMap = piece;
    detail.mesh.material.bumpScale = 3;
    detail.mesh.material.needsUpdate = true;
  }
  /** Close views get their own sharper piece of the map. */
  const placeDetail = () => {
    let box: Box | null = null;
    if (target && target.distance < 2.5) {
      const reach = (t: number) => {
        // The angle at which the edge of the picture touches the Earth.
        let angle = 0;
        while (angle < 1 && Math.sin(angle) < t * (target!.distance - Math.cos(angle))) angle += 0.02;
        return (angle * 180) / Math.PI;
      };
      const high = Math.min(34, reach(tan()) * 1.25);
      const wide = Math.min(52, (reach(tan() * camera.aspect) * 1.2) / Math.cos((target.lat * Math.PI) / 180));
      box = { w: target.lon - wide, e: target.lon + wide, s: Math.max(-90, target.lat - high), n: Math.min(90, target.lat + high) };
    }
    if (detail) {
      disposeTree(detail.mesh);
      detail = null;
    }
    if (!box) return;
    const { canvas, k } = canvasFor(box, 48, big ? 3072 : 1536);
    const mesh = new THREE.Mesh(
      patchGeometry(box, 1.0006),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, map: textureOf(canvas) }),
    );
    mesh.rotation.y = -Math.PI / 2;
    scene.add(mesh);
    detail = { mesh, canvas, box, k };
    addRelief();
  };

  // ------------------------------------------- old empires and the teacher's areas
  const areaLabels = new Group(stage);
  type Layer = { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; start: number; going: boolean };
  let layers: Layer[] = [];
  stage.onFrame(() => {
    layers = layers.filter((l) => {
      const t = Math.min(1, (performance.now() - l.start) / FADE_MS);
      l.mesh.material.opacity = l.going ? 1 - t : t;
      if (l.going && t >= 1) disposeTree(l.mesh);
      return !(l.going && t >= 1);
    });
  });
  const addLayer = (box: Box, draw: (canvas: HTMLCanvasElement, unit: number) => void) => {
    const { canvas, k } = canvasFor(box, 60, big ? 4096 : 2048);
    // Lines keep the same width on screen: thin on small areas, thicker on world empires.
    draw(canvas, k * Math.min(0.16, Math.max(0.045, (box.e - box.w) / 900)));
    const mesh = new THREE.Mesh(
      patchGeometry(box, 1.0014),
      new THREE.MeshBasicMaterial({ map: textureOf(canvas), transparent: true, opacity: 0, depthWrite: false }),
    );
    mesh.rotation.y = -Math.PI / 2;
    mesh.renderOrder = 1;
    scene.add(mesh);
    layers.push({ mesh, start: performance.now(), going: false });
  };

  /** The empires of the current year, each with the map that is valid then. */
  const shownEmpires = () =>
    spec.empires.flatMap((e) => {
      const empire = EMPIRE_BY_ID.get(e.id);
      const maps = empires.get(e.id);
      if (!empire || !maps) return [];
      const at = e.year ?? year ?? empire.peak;
      if (spec.empires.length > 1 && e.year === undefined && !exists(empire, at)) return [];
      const frame = frameFor(maps.frames, at);
      return [{ empire, at, frame, rings: maps.shapes[maps.frames.indexOf(frame)], color: e.color ?? empire.color, name: e.label ?? nameFor(empire, at) }];
    });

  let layerKey = "";
  const drawLayers = () => {
    if (!world) return;
    const shown = shownEmpires();
    const key = JSON.stringify([shown.map((s) => [s.empire.id, s.frame.from, seatFor(s.empire, s.at).fa, s.color, s.name]), spec.areas, spec.provinces, view]);
    if (key === layerKey) return;
    layerKey = key;
    for (const l of layers) {
      if (l.going) continue;
      l.going = true;
      l.start = performance.now();
    }
    areaLabels.clear();

    const shapes: Shape[] = [];
    for (const s of shown) {
      shapes.push({ color: s.color, rings: s.rings, modern: s.at >= DURAND_YEAR });
      const [lat, lon] = nameSpot(s.frame.label, seatFor(s.empire, s.at), s.rings);
      const name = areaLabels.label(s.name, vec(lat, lon, 1.02), { className: "visual-label-empire", surface: true, priority: 6 });
      name.el.style.background = s.color;
      const seat = seatFor(s.empire, s.at);
      if (!spec.markers.some((m) => Math.hypot(m.lat - seat.lat, m.lon - seat.lon) < 0.6)) {
        areaLabels.root.add(...pin(seat.lat, seat.lon, "#1e293b"));
        areaLabels.label(`★ ${seat.fa}`, vec(seat.lat, seat.lon, 1.006), { className: "visual-label-marker", surface: true, priority: 5.5, lift: 19 });
      }
    }
    for (const [i, area] of spec.areas.entries()) {
      const color = area.color ?? AREA_COLORS[i % AREA_COLORS.length];
      let rings: Ring[] = [];
      if (area.countries.length) {
        const names = new Set(area.countries.map((c) => resolveCountry(c, world!.names)).filter((c): c is string => Boolean(c)));
        rings = world.names.flatMap((n, k) => (names.has(n) ? world!.rings[k] : []));
        if (rings.length) {
          const both = names.has("Afghanistan") !== names.has("Pakistan");
          shapes.push({ color, rings, edge: world.edgeOf(names), dashed: both ? world.durand : [] });
        }
      }
      const mine = provinces.filter((p) => area.provinces.includes(p.name));
      if (mine.length) {
        const more = mine.flatMap((p) => p.shape);
        shapes.push({ color, rings: more, merge: true });
        rings = [...rings, ...more];
      }
      if (area.points.length) {
        const sketch = sketchShape(area.points, color, area.water);
        shapes.push(sketch);
        rings = [...rings, ...sketch.rings];
      }
      if (!rings.length) continue;
      const at =
        mine.length === 1 && rings.length === mine[0].shape.length ? { lat: mine[0].label[0], lon: mine[0].label[1] } : countryCentre(area.provinces.length > 1 ? [wrapping(rings)] : rings);
      const name = areaLabels.label(area.label, vec(at.lat, at.lon, 1.02), { className: "visual-label-empire", surface: true, priority: 5 });
      name.el.style.background = color;
    }
    if (shapes.length) {
      const box = boundsOf(shapes.flatMap((s) => s.rings));
      if (box) addLayer(box, (canvas, unit) => paintShapes(canvas, box, unit, world!, view, shapes));
    }
    if (spec.provinces && provinces.length) {
      const rings = provinces.flatMap((p) => p.shape);
      const box = boundsOf(rings, 0.5)!;
      addLayer(box, (canvas, unit) => paintLines(canvas, box, unit, world!, view, rings));
      for (const p of provinces) {
        const size = p.shape.reduce((a, r) => a + (r.e - r.w) * (r.n - r.s), 0);
        areaLabels.label(p.fa, vec(p.label[0], p.label[1], 1.012), { className: "visual-label-province", surface: true, priority: p.name === "Kabul" ? 2 : 1 + Math.min(0.9, size / 20) });
      }
    }
  };

  // ------------------------------------------------- pins, routes, arrows and names
  const things = new Group(stage);
  const pulses: { ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; phase: number }[] = [];
  const travellers: { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }[] = [];
  const growing: { tube: THREE.Mesh; head: THREE.Mesh; curve: THREE.CatmullRomCurve3; start: number; count: number }[] = [];
  const dated: { year: number; parts: THREE.Object3D[]; label: Label }[] = [];

  function pin(lat: number, lon: number, color: string): THREE.Mesh[] {
    const p = vec(lat, lon, 1.003);
    const edge = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    edge.position.copy(p);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }));
    dot.position.copy(vec(lat, lon, 1.0075));
    edge.userData.pin = dot.userData.pin = true;
    return [edge, dot];
  }
  const arcOf = (points: [number, number][], lift: number) => {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < points.length - 1; s++) {
      greatCircle(points[s], points[s + 1], 24).forEach(([x, y, z], k) => {
        if (s > 0 && k === 0) return;
        pts.push(new THREE.Vector3(x, y, z).multiplyScalar(1.004 + lift * Math.sin(Math.PI * (k / 24))));
      });
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  let highlightLabels: Label[] = [];
  let durandLabel: Label | null = null;
  let thingsKey = "";
  const drawThings = () => {
    if (!world) return;
    const key = JSON.stringify([spec.markers, spec.routes, spec.arrows, spec.highlight, spec.rivers, past(), spec.borders]);
    if (key === thingsKey) return;
    thingsKey = key;
    things.clear();
    pulses.length = travellers.length = growing.length = dated.length = 0;
    highlightLabels = [];
    durandLabel = null;

    // Pins: a dark dot with a white edge and a pulsing ring, with a label.
    spec.markers.forEach((m, i) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.016, 0.02, 32),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.position.copy(vec(m.lat, m.lon, 1.004));
      ring.lookAt(vec(m.lat, m.lon, 2));
      pulses.push({ ring, phase: i * 0.7 });
      const parts = [...pin(m.lat, m.lon, m.color ?? "#1e293b"), ring];
      things.root.add(...parts);
      const label = things.label(m.label, vec(m.lat, m.lon, 1.006), { className: "visual-label-marker", surface: true, priority: 3, lift: 19 });
      if (m.year !== undefined) dated.push({ year: m.year, parts, label });
    });

    const thin = target ? sizeAt(target.distance) : 1;
    // Routes: arcs with a travelling light.
    spec.routes.forEach((route, i) => {
      const curve = arcOf(route.points, 0.035);
      things.root.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, curve.points.length * 2, 0.0045 * thin, 8, false),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(route.color ?? "#f59e0b"), transparent: true, opacity: 0.9 }),
        ),
      );
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.012 * thin, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      things.root.add(light);
      travellers.push({ mesh: light, curve, offset: i * 0.33 });
      if (route.label) {
        things.label(route.label, curve.getPoint(0.5).multiplyScalar(1.03), { className: "visual-label-route", surface: true, priority: 2 });
      }
    });

    // Arrows grow from their start to their end, so the direction is clear.
    spec.arrows.forEach((arrow, i) => {
      const color = new THREE.Color(arrow.color ?? "#dc2626");
      const curve = arcOf(arrow.points, 0);
      const segments = Math.min(240, curve.points.length * 2);
      const thick = 0.0075 * thin;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, thick, 10, false), new THREE.MeshBasicMaterial({ color }));
      const head = new THREE.Mesh(new THREE.ConeGeometry(thick * 3, thick * 8, 18), new THREE.MeshBasicMaterial({ color }));
      tube.geometry.setDrawRange(0, 0);
      things.root.add(tube, head);
      growing.push({ tube, head, curve, start: performance.now() + 900 + i * 500, count: segments * 10 * 6 });
      if (arrow.label) {
        things.label(arrow.label, curve.getPoint(0.5).multiplyScalar(1.03), { className: "visual-label-route", surface: true, priority: 2 });
      }
    });

    for (const h of spec.highlight) {
      const name = resolveCountry(h.name, world.names);
      if (!name) continue;
      const c = countryCentre(world.rings[world.names.indexOf(name)]);
      highlightLabels.push(
        things.label(h.label?.trim() || faName(name), vec(c.lat, c.lon, 1.02), {
          className: past() ? "visual-label-today" : "visual-label-country",
          surface: true,
          priority: past() ? 1 : 3.5,
        }),
      );
    }
    if (spec.rivers) {
      const longestOf = (r: River) => r.lines.reduce((a, b) => (b.length > a.length ? b : a), r.lines[0]);
      for (const [name, fa] of Object.entries(DARI_RIVER)) {
        const parts = rivers.filter((r) => r.name === name).map(longestOf);
        if (!parts.length) continue;
        const longest = parts.reduce((a, b) => (b.length > a.length ? b : a));
        const [lat, lon] = longest[Math.floor(longest.length / 2)];
        things.label(fa, vec(lat, lon, 1.02), { className: "visual-label-river", surface: true, priority: 1 });
      }
    }
    if (world.durand[0] && (spec.borders === "today" || (spec.borders === "faded" && past()))) {
      const line = world.durand[0];
      const [lon, lat] = line[Math.round(line.length * 0.42)];
      durandLabel = things.label("خط دیورند", vec(lat, lon, 1.006), { className: "visual-label-line", surface: true, priority: 2.5 });
      durandLabel.maxDistance = portrait() ? 2.4 : 2.1;
    }
  };
  /** Pins and lines keep about the same size on screen when the camera comes close. */
  const sizeAt = (distance: number) => Math.min(1, Math.max(0.12, (distance - 1) / 1.35));
  stage.onFrame((_dt, time) => {
    const size = sizeAt(camera.position.length());
    for (const group of [things.root, areaLabels.root]) {
      for (const o of group.children) if (o.userData.pin) o.scale.setScalar(size);
    }
    for (const { ring, phase } of pulses) {
      const s = 1 + ((time * 0.9 + phase) % 1) * 1.6;
      ring.scale.setScalar(s * size);
      ring.material.opacity = 0.85 * (1 - (s - 1) / 1.6);
    }
    for (const t of travellers) t.mesh.position.copy(t.curve.getPoint((time * 0.18 + t.offset) % 1));
    for (const g of growing) {
      const t = easeInOut(Math.min(1, Math.max(0, (performance.now() - g.start) / 1600)));
      const steps = g.count / 60;
      g.tube.geometry.setDrawRange(0, Math.floor(t * steps) * 60);
      const at = Math.max(0.001, Math.floor(t * steps) / steps);
      g.head.visible = t > 0.01;
      g.head.position.copy(g.curve.getPointAt(at));
      // Along the ground, never into it.
      const up = g.head.position.clone().normalize();
      const ahead = g.curve.getTangentAt(at);
      ahead.addScaledVector(up, -ahead.dot(up)).normalize();
      g.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ahead);
    }
  });

  /** What depends on the year: borders, dated pins, and names that did not exist yet. */
  const showYear = () => {
    drawLayers();
    for (const d of dated) {
      const on = year === null || d.year <= year;
      d.label.visible = on;
      for (const p of d.parts) p.visible = on;
    }
    if (durandLabel) durandLabel.visible = year === null || !past() || year >= DURAND_YEAR;
  };

  // ------------------------------------------------ countries mode, taps and picking
  let flagLabels: Label[] | null = null;
  const pick = (name: string | null, flyTo: boolean) => {
    selected = name && world ? world.names.indexOf(name) : -1;
    paint();
    const info = name ? (COUNTRY_BY_NAME.get(name) ?? null) : null;
    events.onPick(info);
    if (info && flyTo) fly(vec(info.lat, info.lon, Math.min(3.1, Math.max(1.7, camera.position.length()))));
  };
  const showCountries = (on: boolean) => {
    countriesOn = on;
    if (!world) return;
    if (on && !flagLabels) {
      flagLabels = COUNTRIES.map((c) => {
        const label = stage.addLabel(faName(c.name), vec(c.lat, c.lon, 1.015), {
          className: "visual-label-flag",
          surface: true,
          // Bigger countries win when labels overlap; zoom in to see the small ones.
          priority: 1 + 0.99 * (1 - c.rank / COUNTRIES.length),
        });
        if (c.flag !== null) {
          const flag = document.createElement("span");
          flag.className = "flag";
          Object.assign(flag.style, flagStyle(c.flag, 18));
          label.el.prepend(flag);
        }
        return label;
      });
    }
    for (const l of flagLabels ?? []) l.visible = on;
    for (const l of highlightLabels) l.visible = !on;
    if (!on && selected >= 0) pick(null, false);
  };

  const tapLabel = stage.addLabel("", new THREE.Vector3(), { className: "visual-label-tap", surface: true, priority: 9 });
  tapLabel.visible = false;
  let tapTimer = 0;
  const raycaster = new THREE.Raycaster();
  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY, t: performance.now() });
  const onUp = (e: PointerEvent) => {
    if (!world || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 500) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(earth)[0];
    if (!hit) return;
    const { lat, lon } = vectorToLatLon(hit.point.x, hit.point.y, hit.point.z);
    const country = world.countries.find((c) => pointInPolygons(lon, lat, polygonsOf(c.geometry)));
    if (!country) return;
    const name = country.properties.name;
    const inRings = (rings: readonly Ring[]) => pointInPolygons(lon, lat, [rings.map((r) => r.points)]);
    const province = spec.provinces || spec.areas.some((a) => a.provinces.length) ? provinces.find((p) => inRings(p.shape)) : undefined;
    const old = spec.empires.filter((e) => {
      const maps = empires.get(e.id);
      const at = e.year ?? year;
      return maps && at !== null && inRings(maps.shapes[maps.frames.indexOf(frameFor(maps.frames, at))]);
    });
    events.onTap(
      [province && `the province of ${province.name}`, ...old.map((e) => `inside the ${EMPIRE_BY_ID.get(e.id)!.en} of ${e.year ?? year}`), `${name} today`, `at ${lat.toFixed(1)}, ${lon.toFixed(1)}`]
        .filter(Boolean)
        .join(", "),
    );
    if (countriesOn) {
      pick(name, false);
      return;
    }
    tapLabel.el.textContent = province ? `ولایت ${province.fa}` : past() ? `امروز: ${faName(name)}` : faName(name);
    tapLabel.size = undefined;
    tapLabel.position.copy(hit.point).multiplyScalar(1.03);
    tapLabel.visible = true;
    window.clearTimeout(tapTimer);
    tapTimer = window.setTimeout(() => (tapLabel.visible = false), 2500);
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);

  // ------------------------------------------------------------- applying a spec
  const placeTarget = () => {
    if (spec.focus) target = { ...spec.focus, distance: distanceOf(spec.zoom) };
    else if (spec.empires.length || spec.areas.length) {
      // Every map of the shown empires, so that the picture stays still while the years go by.
      const rings = spec.empires.flatMap((e) => {
        const maps = empires.get(e.id);
        if (!maps) return [];
        return e.year !== undefined ? maps.shapes[maps.frames.indexOf(frameFor(maps.frames, e.year))] : maps.shapes.flat();
      });
      for (const area of spec.areas) {
        for (const c of area.countries) {
          const name = resolveCountry(c, world!.names);
          if (name) rings.push(...world!.rings[world!.names.indexOf(name)]);
        }
        rings.push(...provinces.filter((p) => area.provinces.includes(p.name)).flatMap((p) => p.shape));
        if (area.points.length) rings.push(...sketchShape(area.points, MAIN, true).rings);
      }
      if (spec.provinces) rings.push(...provinces.flatMap((p) => p.shape));
      target = fit(rings);
    } else if (spec.provinces) target = fit(provinces.flatMap((p) => p.shape));
    else if (spec.highlight.length || spec.markers.length + spec.routes.length + spec.arrows.length > 1) {
      const rings = spec.highlight.flatMap((h) => {
        const name = resolveCountry(h.name, world!.names);
        return name ? world!.rings[world!.names.indexOf(name)] : [];
      });
      const spots = [...spec.markers.map((m) => [m.lat, m.lon] as [number, number]), ...spec.routes.flatMap((r) => r.points), ...spec.arrows.flatMap((a) => a.points)];
      target = fit([...rings, ...spots.map(([lat, lon]) => spotRing(lat, lon))]);
    } else if (spec.markers[0]) target = { lat: spec.markers[0].lat, lon: spec.markers[0].lon, distance: distanceOf(spec.zoom) };
    else target = null;
  };

  let turn = 0;
  let baseKey = "";
  let targetKey = "";
  const apply = async () => {
    const mine = ++turn;
    const wanted = spec;
    const missing = wanted.empires.filter((e) => !empires.has(e.id));
    const needProvinces = !provinces.length && (wanted.provinces || wanted.areas.some((a) => a.provinces.length));
    if (missing.length || needProvinces) {
      await Promise.all([
        ...missing.map(async (e) => {
          const maps = await loadEmpire(e.id);
          empires.set(e.id, { ...maps, shapes: maps.frames.map((f) => unpackRings(f.rings)) });
        }),
        needProvinces ? loadProvinces().then((all) => (provinces = all.map((p) => ({ ...p, shape: unpackRings(p.rings) })))) : null,
      ]).catch((err) => console.error("map file failed", err)); // the rest of the map still works
    }
    if (disposed || mine !== turn || !world) return;

    stage.setCovered(covered());
    placeTarget();
    const nextTarget = JSON.stringify(target ?? spec.zoom);
    const moved = nextTarget !== targetKey;
    targetKey = nextTarget;

    highlighted = new Map();
    if (!past()) {
      spec.highlight.forEach((h, i) => {
        const name = resolveCountry(h.name, world!.names);
        if (name) highlighted.set(name, h.color ?? (i === 0 ? MAIN : OTHER));
      });
    }
    const nextBase = JSON.stringify([[...highlighted], spec.borders, view]);
    if (moved) placeDetail();
    if (moved || nextBase !== baseKey) paint();
    baseKey = nextBase;

    drawThings();
    showYear();
    if (countriesOn) showCountries(true);
    if (moved) home();
  };

  void (async () => {
    try {
      [world, rivers, photo] = await Promise.all([loadWorld(), loadRivers(), loadImage("/textures/earth-2k.jpg")]);
      if (disposed) return;
      const canvas = document.createElement("canvas");
      canvas.width = big ? 4096 : 2048;
      canvas.height = canvas.width / 2;
      base = { canvas, texture: textureOf(canvas) };
      material.map = base.texture;
      material.needsUpdate = true;
      await apply();
      if (!disposed) events.onReady();
    } catch (err) {
      console.error("globe map failed", err);
      if (!disposed) events.onError();
    }
  })();

  return {
    update(next) {
      if (next === spec) return;
      spec = next;
      year = next.year;
      view = next.view;
      countriesOn = next.countries;
      if (world) void apply();
    },
    setYear(next) {
      if (next === year) return;
      year = next;
      showYear();
    },
    setView(next) {
      if (next === view) return;
      view = next;
      baseKey = "";
      paint();
      drawLayers();
    },
    setLabels: stage.setLabelsVisible,
    showCountries,
    pick: (name) => pick(name, Boolean(name)),
    home,
    dispose() {
      disposed = true;
      window.clearTimeout(tapTimer);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.removeEventListener("start", stopAuto);
      stage.dispose();
    },
  };
}

/** Where to write the name of an empire: away from its capital, but inside its borders. */
function nameSpot([lat, lon]: [number, number], seat: { lat: number; lon: number }, rings: Ring[]): [number, number] {
  const box = boundsOf(rings, 0)!;
  const away = Math.min(9, (box.n - box.s) * 0.2);
  if (Math.hypot(lat - seat.lat, (lon - seat.lon) * 0.45) >= away) return [lat, lon];
  const polygons = [rings.map((r) => r.points)];
  let best: [number, number] = [lat, lon];
  let bestCost = Infinity;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spot: [number, number] = [seat.lat + Math.sin(a) * away, seat.lon + Math.cos(a) * away * 1.8];
    if (!pointInPolygons(spot[1], spot[0], polygons)) continue;
    const cost = Math.hypot(spot[0] - lat, (spot[1] - lon) * 0.6);
    if (cost < bestCost) {
      bestCost = cost;
      best = spot;
    }
  }
  return best;
}

/** Some room around a single place, so that the camera keeps a little distance from it. */
function spotRing(lat: number, lon: number): Ring {
  const [w, e, s, n] = [lon - 2, lon + 2, Math.max(-88, lat - 1.6), Math.min(88, lat + 1.6)];
  return { w, e, s, n, points: [[w, s], [e, s], [e, n], [w, n]] };
}

/** Colours for areas without one of their own. */
export const AREA_COLORS = ["#0d9488", "#7c3aed", "#d97706", "#2563eb", "#be123c", "#65a30d"];

/** One ring around several, to find the middle of a group of provinces. */
function wrapping(rings: Ring[]): Ring {
  const box = boundsOf(rings, 0)!;
  return { ...box, points: [[box.w, box.s], [box.e, box.s], [box.e, box.n], [box.w, box.n]] };
}
