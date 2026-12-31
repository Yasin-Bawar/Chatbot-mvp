import * as THREE from "three";
import { animate, canvas, floorShadow, pointerStick, restPose, type Arm, type Character, type Face, type Pose } from "./rig";

/**
 * Five human teachers in five drawing styles, built from smooth surfaces in
 * code (nothing to download). They are invented people, not portraits.
 *
 * A head is a rounded shape `at(yaw, pitch, out)`: the same function places the
 * skin, hair, beard, scarf and the drawn face, so everything fits any head.
 */

export type HumanId = "ahmad" | "navid" | "baba" | "zahra" | "maryam";
type Style = "soft" | "comic" | "toy" | "paper" | "natural";

interface Look {
  style: Style;
  skin: string;
  /** Head: half width, height and depth, how narrow the jaw is, cheek fullness. */
  head: { w: number; h: number; d: number; jaw: number; cheek: number };
  /** Height of the shoulders, length of the neck, half width of the shoulders. */
  shoulder: number;
  neck: number;
  wide: number;
  /** Lengths: upper arm, forearm; and hand size. */
  arm: [number, number];
  hand: number;
  belly: number;
  hair?: { color: string; cut: "short" | "wave" };
  beard?: { color: string; long: number };
  mustache?: string;
  brows: string;
  eyes: { kind: "ball" | "drawn" | "dots"; size: number; gap: number; iris: string; lashes?: boolean };
  glasses?: string;
  cap?: string;
  scarf?: string;
  /** Shirt or tunic; null = the subject's colour. */
  cloth: string | null;
  vest: boolean;
  dress: boolean;
  lips?: string;
}

const LOOKS: Record<HumanId, Look> = {
  // Soft 3D cartoon: a young teacher in a white tunic and waistcoat.
  ahmad: {
    style: "soft", skin: "#e8b48c", head: { w: 0.4, h: 0.45, d: 0.4, jaw: 0.2, cheek: 0.03 },
    shoulder: 1.36, neck: 0.13, wide: 0.32, arm: [0.35, 0.31], hand: 1, belly: 0,
    hair: { color: "#2b1b14", cut: "wave" }, beard: { color: "#38251b", long: 0 }, mustache: "#38251b", brows: "#2b1b14",
    eyes: { kind: "ball", size: 0.1, gap: 0.152, iris: "#6b4022" }, cloth: "#f6f3ec", vest: true, dress: false,
  },
  // Comic book: black outlines and flat shadows.
  navid: {
    style: "comic", skin: "#f0bd94", head: { w: 0.37, h: 0.46, d: 0.38, jaw: 0.3, cheek: 0 },
    shoulder: 1.4, neck: 0.14, wide: 0.33, arm: [0.37, 0.33], hand: 1.05, belly: 0,
    hair: { color: "#27344d", cut: "wave" }, brows: "#111827",
    eyes: { kind: "drawn", size: 1, gap: 0.15, iris: "#1e3a8a" }, glasses: "#111827", cloth: "#fdf6e3", vest: true, dress: false,
  },
  // Toy figure: a big-headed grandfather with a white beard and an embroidered cap.
  baba: {
    style: "toy", skin: "#eeb68f", head: { w: 0.56, h: 0.52, d: 0.52, jaw: -0.02, cheek: 0.05 },
    shoulder: 1.02, neck: 0.05, wide: 0.27, arm: [0.24, 0.21], hand: 1.12, belly: 0.06,
    hair: { color: "#f3f1ec", cut: "short" }, beard: { color: "#fbfaf6", long: 0.2 }, mustache: "#fbfaf6", brows: "#f3f1ec",
    eyes: { kind: "dots", size: 1, gap: 0.2, iris: "#1c1917" }, glasses: "#b45309", cap: "#fffaf0", cloth: "#dfe7ea", vest: true, dress: false,
  },
  // Folded paper: flat facets, a teacher in a long dress and scarf.
  zahra: {
    style: "paper", skin: "#e9b791", head: { w: 0.38, h: 0.45, d: 0.38, jaw: 0.24, cheek: 0.02 },
    shoulder: 1.33, neck: 0.12, wide: 0.275, arm: [0.34, 0.3], hand: 0.92, belly: 0,
    brows: "#4a2c1d", eyes: { kind: "drawn", size: 0.92, gap: 0.15, iris: "#5b3a1e", lashes: true },
    scarf: "#efb04f", cloth: null, vest: false, dress: true, lips: "#c2554f",
  },
  // Natural: true-to-life proportions, white scarf like the school uniform.
  maryam: {
    style: "natural", skin: "#dfa981", head: { w: 0.262, h: 0.345, d: 0.3, jaw: 0.25, cheek: 0.012 },
    shoulder: 1.68, neck: 0.16, wide: 0.29, arm: [0.42, 0.37], hand: 0.86, belly: 0,
    brows: "#3a2418", eyes: { kind: "ball", size: 0.05, gap: 0.103, iris: "#5a3820", lashes: true },
    scarf: "#f5f3ee", cloth: null, vest: false, dress: true, lips: "#b9605a",
  },
};

const PI = Math.PI;
const mix = THREE.MathUtils.lerp;
const ease = THREE.MathUtils.smoothstep;

/** A surface from a formula; u and v run 0…1, v upwards, so its outside faces out. */
function surface(nu: number, nv: number, point: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = point(i / nu, j / nv);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        index.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Join the seam of closed shapes, so no line shows at the back.
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1);
    const b = a + nu;
    if (Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) > 1e-4) continue;
    const m = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z);
    n.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
}

export function createHuman(id: HumanId, color: string, chest: string): Character {
  const L = LOOKS[id];
  const { style } = L;
  const root = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x);
  const paper = style === "paper";
  /** Fewer facets for the folded-paper style. */
  const n = (smooth: number) => (paper ? Math.max(5, Math.round(smooth / 4.4)) : smooth);

  /* ---- materials ---- */
  let steps: THREE.DataTexture | null = null;
  if (style === "comic") {
    steps = keep(new THREE.DataTexture(new Uint8Array([120, 205, 255]), 3, 1, THREE.RedFormat));
    steps.minFilter = steps.magFilter = THREE.NearestFilter;
    steps.needsUpdate = true;
  }
  const mat = (c: string, kind: "skin" | "cloth" | "hair" | "hard" = "cloth"): THREE.Material => {
    if (style === "comic") return keep(new THREE.MeshToonMaterial({ color: c, gradientMap: steps, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.42, toneMapped: false }));
    if (paper) return keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, flatShading: true, side: THREE.DoubleSide }));
    if (style === "toy")
      return keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22, side: THREE.DoubleSide }));
    return keep(
      new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: kind === "skin" ? 0.55 : kind === "hair" ? 0.62 : kind === "hard" ? 0.3 : 0.88,
        sheen: kind === "skin" ? 0.35 : kind === "cloth" ? 0.5 : 0,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color(kind === "skin" ? "#ff9d7a" : c),
        side: THREE.DoubleSide,
      }),
    );
  };
  const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
  const skin = mat(L.skin, "skin");
  const cloth = mat(L.cloth ?? color);
  const accent = mat(color);
  const darkCloth = mat(L.dress ? "#2b2d3a" : L.cloth ? shade(L.cloth, 0.93) : "#2b2d3a");
  const shoe = mat("#3b2a20", "hard");
  const gold = mat("#d8a23a", "hard");

  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, n(28), n(20));
  const pill = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, n(8), n(20));

  /* ---- body: rings from the hem to the neck ---- */
  const body = new THREE.Group();
  root.add(body);
  const S = L.shoulder;
  const hem = L.dress ? 0.13 : S * 0.36;
  const rings: [y: number, rx: number, rz: number][] = L.dress
    ? [
        [hem, L.wide * 1.3, L.wide * 1.12], [S * 0.3, L.wide * 1.12, L.wide * 0.92], [S * 0.52, L.wide * 0.92, L.wide * 0.72],
        [S * 0.68, L.wide * 0.8, L.wide * 0.6], [S * 0.86, L.wide * 0.92, L.wide * 0.64], [S * 0.97, L.wide * 0.86, L.wide * 0.55], [S + 0.05, L.wide * 0.42, L.wide * 0.4],
      ]
    : [
        [hem, L.wide * 1.02 + L.belly, L.wide * 0.8 + L.belly], [S * 0.5, L.wide * 0.97 + L.belly * 1.5, L.wide * 0.76 + L.belly * 1.7],
        [S * 0.66, L.wide * 0.94 + L.belly, L.wide * 0.68 + L.belly * 1.4], [S * 0.84, L.wide * 1.02, L.wide * 0.68], [S * 0.96, L.wide * 0.94, L.wide * 0.57], [S + 0.05, L.wide * 0.42, L.wide * 0.42],
      ];
  const curve = new THREE.CatmullRomCurve3(rings.map(([y, rx, rz]) => new THREE.Vector3(rx, y, rz)));
  /** A point on the body: a = angle from the front, v = 0 hem … 1 neck. */
  const torso = (a: number, v: number, out = 0) => {
    const p = curve.getPoint(v);
    const fold = L.dress ? Math.sin(a * 9) * 0.012 * (1 - ease(v, 0.1, 0.55)) : 0;
    return new THREE.Vector3(Math.sin(a) * (p.x + out + fold), p.y, Math.cos(a) * (p.z + out + fold));
  };
  add(body, surface(n(56), n(30), (u, v) => torso((u - 0.5) * 2 * PI, v)), cloth);
  add(body, new THREE.CylinderGeometry(L.wide * 0.36, L.wide * 0.4, 0.05, n(28)), cloth, 0, S + 0.06, 0).scale.z = 0.95;
  if (L.vest) {
    const gap = 0.36;
    add(body, surface(n(52), n(24), (u, v) => torso(gap + u * (2 * PI - gap * 2), mix(0.2, 0.93, v), 0.024)), accent);
    for (const s of [-1, 1]) {
      const edge = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => torso(s * gap, mix(0.2, 0.93, i / 11), 0.026)));
      add(body, new THREE.TubeGeometry(edge, n(28), 0.011, n(8)), style === "comic" ? mat(shade(color, 0.6)) : gold);
      add(body, surface(6, 2, (u, v) => torso(s * (0.72 + (u - 0.5) * 0.42), 0.36 + v * 0.02, 0.03)), mat(shade(color, 0.68)));
    }
  }
  // Buttons, and the subject's sign on a badge.
  if (!L.dress) for (let i = 0; i < 4; i++) add(body, ball(0.014), mat("#a8a29e", "hard")).position.copy(torso(0, 0.5 + i * 0.125, 0.006));
  const badge = new THREE.Group();
  badge.position.copy(torso(-0.72, L.dress ? 0.55 : style === "toy" ? 0.45 : 0.72, L.dress ? 0.025 : 0.035));
  badge.rotation.y = -0.55;
  body.add(badge);
  const tag = canvas(256, 256);
  keep(tag.texture);
  tag.g.fillStyle = "#fffaf0";
  tag.g.fillRect(0, 0, 256, 256);
  tag.g.fillStyle = color;
  tag.g.textAlign = "center";
  tag.g.textBaseline = "middle";
  let size = 140;
  do tag.g.font = `900 ${size}px "Vazirmatn Variable", Vazirmatn, sans-serif`;
  while (tag.g.measureText(chest).width > 205 && (size -= 6) > 30);
  tag.g.fillText(chest, 128, 138);
  add(badge, new THREE.CylinderGeometry(0.082, 0.082, 0.016, n(36)), gold).rotation.x = PI / 2;
  add(badge, new THREE.CircleGeometry(0.072, n(36)), keep(new THREE.MeshBasicMaterial({ map: tag.texture, toneMapped: false })), 0, 0, 0.0095);

  /* ---- legs and shoes ---- */
  for (const s of [-1, 1]) {
    const x = s * L.wide * 0.42;
    if (!L.dress) add(root, new THREE.CylinderGeometry(0.105, 0.088, hem + 0.12, n(20)), darkCloth, x, hem / 2 + 0.05, 0);
    add(root, ball(0.1), shoe, x, 0.055, 0.07).scale.set(0.95, 0.6, 1.65);
  }

  /* ---- head ---- */
  const neck = new THREE.Group();
  neck.position.y = S + 0.05;
  root.add(neck);
  const H = L.head;
  const throat = Math.min(0.11, H.w * 0.42);
  add(neck, new THREE.CylinderGeometry(throat * 0.92, throat * 1.08, L.neck + 0.2, n(22)), skin, 0, L.neck / 2, -0.01);
  const head = new THREE.Group();
  head.position.y = L.neck + H.h * 0.86;
  neck.add(head);

  /** A point on the head. yaw 0 = the nose, pitch 0 = the eyes; `out` lifts it off the skin. */
  const at = (yaw: number, pitch: number, out = 0) => {
    const c = Math.cos(pitch);
    const x = Math.sin(yaw) * c;
    const y = Math.sin(pitch);
    const z = Math.cos(yaw) * c;
    const low = Math.max(0, -y);
    const front = Math.max(0, z);
    const cheek = H.cheek * Math.exp(-((y + 0.38) ** 2) / 0.05) * Math.exp(-((Math.abs(x) - 0.55) ** 2) / 0.09) * front;
    const w = H.w * (1 - H.jaw * low ** 1.4) + cheek + out;
    const d = H.d * (1 - 0.2 * low ** 2 * (1 - front) - 0.05 * front ** 3) + cheek + out;
    // The nose is part of the face: a bridge, a round tip and two soft sides.
    let nose = 0;
    if (style === "soft" || style === "natural") {
      const bump = (dx: number, wx: number, y0: number, wy: number) => Math.exp(-((dx / wx) ** 2) - ((y - y0) / wy) ** 2);
      const bridge = Math.exp(-((x / 0.1) ** 2)) * ease(y, -0.3, -0.16) * (1 - ease(y, -0.14, 0.2)) * 0.13;
      nose = (bridge + bump(x, 0.12, -0.21, 0.09) * 0.16 + bump(Math.abs(x) - 0.13, 0.06, -0.24, 0.06) * 0.07) * front * H.w;
    }
    return new THREE.Vector3(x * w, y * (H.h * (y < 0 ? 0.98 : 1) + out), z * d + nose + 0.045 * low ** 2 * front * (H.h / 0.45));
  };
  const place = (mesh: THREE.Object3D, yaw: number, pitch: number, out = 0) => {
    mesh.position.copy(at(yaw, pitch, out));
    return mesh;
  };
  const wrap = (from: number, to: number, bottom: (yaw: number) => number, top: (yaw: number) => number, out: (yaw: number, v: number) => number, nu = 60, nv = 22) =>
    surface(n(nu), n(nv), (u, v) => {
      const yaw = mix(from, to, u);
      return at(yaw, mix(bottom(yaw), top(yaw), v), out(yaw, v));
    });

  add(
    head,
    surface(n(150), n(110), (u, v) => {
      const k = u * 2 - 1; // more points at the front, where the nose is
      return at(paper ? k * PI : Math.sign(k) * Math.abs(k) ** 1.5 * PI, mix(-PI / 2, PI / 2, v));
    }),
    skin,
  );
  if (!L.scarf)
    for (const s of [-1, 1]) {
      const ear = place(add(head, ball(H.h * 0.17), skin), s * 1.52, -0.06, 0.005);
      ear.scale.set(0.42, 1, 0.68);
      ear.rotation.y = s * -0.3;
    }
  if (style === "toy") place(add(head, ball(H.w * 0.17), mat(shade(L.skin, 0.93), "skin")), 0, -0.19, H.w * 0.05).scale.set(1.08, 0.88, 1);
  if (paper) {
    const nose = place(add(head, new THREE.ConeGeometry(H.w * 0.15, H.h * 0.34, 4), skin), 0, -0.11, 0);
    nose.scale.z = 0.95;
    nose.rotation.x = -0.12;
  }

  /* ---- hair, beard, cap ---- */
  if (L.hair) {
    const wave = L.hair.cut === "wave";
    const line = (yaw: number) => {
      const a = Math.abs(yaw);
      if (a < 1.05) return 0.6 + Math.cos(yaw * 3) * 0.05 - ease(a, 0.75, 1.05) * 0.2 + (wave ? Math.sin(yaw * 2.2 + 0.6) * 0.06 : 0);
      return a < 1.5 ? mix(0.4, -0.12, (a - 1.05) / 0.45) : mix(-0.12, -0.62, ease(a, 1.5, 2.3));
    };
    const thick = H.h * (wave ? 0.13 : 0.085);
    add(
      head,
      wrap(-PI, PI, line, () => PI / 2, (yaw, v) => {
        const tuft = wave ? Math.exp(-((yaw - 0.35) ** 2) / 0.5) * Math.sin(Math.min(1, v * 1.5) * PI) * H.h * 0.17 : 0;
        const strands = paper || style === "toy" ? 0 : Math.sin(yaw * 26 + v * 5) * H.h * 0.006;
        return -0.012 + (thick + strands) * Math.min(1, v * 5) + tuft;
      }, 120, 26),
      mat(L.hair.color, "hair"),
    );
  }
  if (L.beard) {
    const { long } = L.beard;
    const top = (yaw: number) => {
      const a = Math.abs(yaw);
      if (a < 0.34) return -0.66;
      return a < 0.85 ? mix(-0.66, -0.46, (a - 0.34) / 0.51) : mix(-0.46, 0.06, ease(a, 0.85, 1.42));
    };
    const g = wrap(-1.48, 1.48, () => -1.32, top, (yaw, v) => -0.008 + Math.sin(Math.min(1, (1 - v) * 1.7 + 0.03) * PI * 0.5) * Math.min(1, (1 - v) * 6) * H.h * (0.055 + long * 0.35) * (1 - 0.35 * ease(Math.abs(yaw), 0.8, 1.48)), 70, 18);
    if (long) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const down = ease(-p.getY(i), H.h * 0.45, H.h * 0.95) * Math.max(0, 1 - Math.abs(p.getX(i)) / (H.w * 0.8));
        p.setY(i, p.getY(i) - down * long * 1.15);
        p.setZ(i, p.getZ(i) + down * long * 0.42);
      }
      g.computeVertexNormals();
    }
    add(head, g, mat(L.beard.color, "hair"));
  }
  if (L.mustache) {
    const m = mat(L.mustache, "hair");
    for (const s of [-1, 1]) {
      const half = place(add(head, ball(H.w * 0.2), m), s * 0.19, -0.345, 0.004);
      half.scale.set(1.1, 0.3 + (L.beard?.long ? 0.16 : 0), 0.42);
      half.rotation.set(0, s * 0.3, s * -0.24);
    }
  }
  if (L.cap) {
    const cap = new THREE.Group();
    cap.position.set(0, H.h * 0.5, -0.03);
    cap.rotation.x = -0.12;
    head.add(cap);
    const r = H.w * 0.93;
    const band = canvas(1024, 96);
    keep(band.texture);
    band.g.fillStyle = L.cap;
    band.g.fillRect(0, 0, 1024, 96);
    for (let i = 0; i < 16; i++)
      for (const [k, c] of [[36, color], [24, "#d8a23a"], [12, L.cap]] as const) {
        band.g.fillStyle = c;
        band.g.beginPath();
        band.g.moveTo(i * 64 + 32, 48 - k);
        band.g.lineTo(i * 64 + 32 + k * 0.8, 48);
        band.g.lineTo(i * 64 + 32, 48 + k);
        band.g.lineTo(i * 64 + 32 - k * 0.8, 48);
        band.g.fill();
      }
    add(cap, new THREE.CylinderGeometry(r * 0.94, r, 0.2, 56, 1, true), keep(new THREE.MeshPhysicalMaterial({ map: band.texture, roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide })), 0, 0.1, 0);
    add(cap, new THREE.SphereGeometry(r * 0.94, 48, 12, 0, PI * 2, 0, PI / 2), mat(L.cap), 0, 0.2, 0).scale.y = 0.22;
  }

  /* ---- headscarf: around the face, then over the shoulders ---- */
  if (L.scarf) {
    const m = mat(L.scarf);
    const edge = (a: number) => {
      const up = Math.sin(a);
      return up > 0 ? mix(0.96, 0.8, up) : mix(0.96, 1.16, -up);
    };
    const hood = (a: number, v: number, extra = 0) => {
      const th = mix(edge(a), PI, v);
      const dir = new THREE.Vector3(Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a), Math.cos(th));
      const roll = Math.sin(Math.min(1, v * 9) * PI * 0.5);
      const p = at(Math.atan2(dir.x, dir.z), Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)), 0.006 + H.w * 0.13 * roll + extra + Math.sin(a * 7 + v * 6) * H.w * 0.012 * v);
      return p;
    };
    add(head, surface(n(72), n(26), (u, v) => hood((0.5 - u) * 2 * PI, 1 - v)), m);
    // The soft fold that frames the face.
    const rim = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => hood((i / 40) * 2 * PI, 0.02, H.w * 0.01)), true);
    add(head, new THREE.TubeGeometry(rim, paper ? 22 : 90, H.w * 0.062, n(12), true), m);
    const drop = L.neck + H.h * 0.13;
    add(
      neck,
      surface(n(72), paper ? 7 : 40, (u, v) => {
        const a = (u - 0.5) * 2 * PI;
        const k = 1 - v;
        // Gathered folds around the neck, falling to a point at the front.
        const wrap = Math.sin(k * 21 + Math.cos(a - 0.7) * 2.2) * 0.017 * (1 - ease(k, 0.35, 0.8));
        const hang = Math.sin(a * 10 + 0.6) * 0.012 * ease(k, 0.5, 1);
        const rx = mix(H.w * 0.68, L.wide * 1.3, ease(k, 0.02, 0.78)) + wrap + hang;
        const rz = mix(H.d * 0.7, L.wide * 0.9, ease(k, 0.02, 0.86)) + wrap + hang;
        const y = drop - k * (drop + S * (0.13 + 0.11 * Math.max(0, Math.cos(a)) ** 3));
        return new THREE.Vector3(Math.sin(a) * rx, y, Math.cos(a) * rz + 0.012);
      }),
      m,
    );
  }

  /* ---- glasses ---- */
  const rims = L.glasses ? mat(L.glasses, "hard") : null;
  const eyeYaw = Math.asin(Math.min(0.9, L.eyes.gap / H.w));
  const eyeAt = (s: number, out = 0) => at(s * eyeYaw, 0.02, out);
  if (rims) {
    const m = rims;
    const r = style === "toy" ? 0.135 : 0.115;
    for (const s of [-1, 1]) {
      const ring = add(head, new THREE.TorusGeometry(r, 0.013, 10, 40), m);
      ring.position.copy(eyeAt(s, 0.045));
      ring.position.x = s * L.eyes.gap * 1.02;
      ring.rotation.y = s * 0.2;
      const side = eyeAt(s, 0.045);
      const arm = new THREE.LineCurve3(new THREE.Vector3(s * (L.eyes.gap + r), side.y + 0.02, side.z - 0.04), at(s * 1.5, 0.06, 0.02));
      add(head, new THREE.TubeGeometry(arm, 4, 0.011, 8), m);
    }
    const z = eyeAt(1, 0.052).z;
    const bridge = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-L.eyes.gap + r, 0.03, z), new THREE.Vector3(0, 0.07, z + 0.03), new THREE.Vector3(L.eyes.gap - r, 0.03, z));
    add(head, new THREE.TubeGeometry(bridge, 12, 0.011, 8), m);
  }

  /* ---- eyes with lids (soft and natural styles) ---- */
  const lids: { upper: THREE.Object3D; lower: THREE.Object3D; ball: THREE.Object3D }[] = [];
  if (L.eyes.kind === "ball") {
    const r = L.eyes.size;
    const eye = canvas(256, 256);
    keep(eye.texture);
    const g = eye.g;
    g.fillStyle = "#fdfcf9";
    g.fillRect(0, 0, 256, 256);
    // The middle of the texture faces forward after the turn below.
    const iris = style === "natural" ? 25 : 29;
    const ring = g.createRadialGradient(128, 128, 4, 128, 128, iris);
    ring.addColorStop(0, shade(L.eyes.iris, 1.5));
    ring.addColorStop(0.75, L.eyes.iris);
    ring.addColorStop(1, shade(L.eyes.iris, 0.45));
    const disc = (radius: number, fill: string | CanvasGradient, x = 128, y = 128) => {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(x, y, radius / 2, radius, 0, 0, PI * 2); // a sphere's texture is twice as wide as tall
      g.fill();
    };
    disc(iris, ring);
    disc(iris * 0.52, "#120d0a");
    disc(iris * 0.24, "#ffffff", 123, 118);
    const white = keep(new THREE.MeshPhysicalMaterial({ map: eye.texture, roughness: 0.12, clearcoat: 1 }));
    const lash = mat("#1f1512", "hair");
    for (const s of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.copy(eyeAt(s, -r * 0.7));
      socket.rotation.y = s * 0.13;
      head.add(socket);
      const globe = new THREE.Group();
      socket.add(globe);
      add(globe, new THREE.SphereGeometry(r, 36, 26), white).rotation.y = -PI / 2;
      const lid = (upper: boolean) => {
        const g2 = new THREE.Group();
        socket.add(g2);
        add(g2, new THREE.SphereGeometry(r * 1.07, 32, 16, 0, PI * 2, 0, PI / 2), skin).rotation.x = upper ? 0 : PI;
        if (upper) add(g2, new THREE.TorusGeometry(r * 1.075, r * (L.eyes.lashes ? 0.1 : 0.06), 8, 32, PI), lash).rotation.x = PI / 2;
        return g2;
      };
      lids.push({ upper: lid(true), lower: lid(false), ball: globe });
    }
  }

  /* ---- eyebrows ---- */
  const brows: THREE.Object3D[] = [];
  if (L.eyes.kind !== "drawn") {
    const m = mat(L.brows, "hair");
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      const width = eyeYaw * (style === "toy" ? 0.5 : 0.6);
      const points = Array.from({ length: 8 }, (_, i) => {
        const k = i / 7;
        const height = style === "natural" ? 0.27 : style === "toy" ? 0.36 : 0.36;
        return at(s * (eyeYaw - width + k * width * 2.1), height + Math.sin(k * PI * 0.85 + 0.2) * 0.07 - k * 0.05, 0.004);
      });
      const centre = points[3].clone();
      add(pivot, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => p.sub(centre))), 18, H.w * (style === "natural" ? 0.034 : style === "toy" ? 0.06 : 0.056), 8), m).scale.y = style === "natural" ? 0.8 : 1;
      pivot.position.copy(centre);
      head.add(pivot);
      brows.push(pivot);
    }
  }
  const browY = brows.map((b) => b.position.y);

  /* ---- the drawn part of the face: mouth, cheeks, and drawn eyes ---- */
  const FACE = 512;
  const YAW = 0.98;
  const LOW = -0.98;
  const HIGH = 0.62;
  const face = canvas(FACE, FACE);
  keep(face.texture);
  const ink = keep(new THREE.MeshBasicMaterial({ map: face.texture, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  const mask = add(head, surface(40, 40, (u, v) => at(mix(-YAW, YAW, u), mix(LOW, HIGH, v), 0.0045)), ink);
  mask.renderOrder = 2;
  const px = (yaw: number) => ((yaw + YAW) / (2 * YAW)) * FACE;
  const py = (pitch: number) => (1 - (pitch - LOW) / (HIGH - LOW)) * FACE;
  const lip = L.lips ?? shade(L.skin, 0.42);
  const outline = style === "comic" ? "#141414" : shade(L.skin, 0.4);

  const drawFace = (f: Face) => {
    const { g } = face;
    const { open, blink, gaze, mood } = f;
    const glad = mood === "happy" || mood === "hello";
    g.clearRect(0, 0, FACE, FACE);
    g.lineCap = g.lineJoin = "round";
    // Cheeks
    for (const s of [-1, 1]) {
      const x = px(s * 0.62);
      const y = py(-0.36);
      const blush = g.createRadialGradient(x, y, 2, x, y, 58);
      const strong = (style === "natural" ? 0.14 : style === "toy" ? 0.42 : 0.26) * (glad ? 1.5 : 1);
      blush.addColorStop(0, `rgba(235,96,84,${strong})`);
      blush.addColorStop(1, "rgba(235,96,84,0)");
      g.fillStyle = blush;
      g.fillRect(x - 60, y - 60, 120, 120);
    }
    // Eyes
    if (L.eyes.kind !== "ball")
      for (const s of [-1, 1]) {
        const x = px(s * eyeYaw);
        const y = py(0.02);
        const k = L.eyes.size;
        if (glad) {
          g.strokeStyle = L.eyes.kind === "dots" ? L.eyes.iris : "#141414";
          g.lineWidth = 11 * k;
          g.beginPath();
          g.arc(x, y + 18, 30 * k, PI * 1.13, PI * 1.87);
          g.stroke();
        } else if (L.eyes.kind === "dots") {
          g.fillStyle = L.eyes.iris;
          g.beginPath();
          g.ellipse(x + gaze.x * 9, y - gaze.y * 9, 17, Math.max(3, 24 * (1 - blink)), 0, 0, PI * 2);
          g.fill();
          if (blink < 0.4) {
            g.fillStyle = "#fff";
            g.beginPath();
            g.arc(x + gaze.x * 9 - 6, y - gaze.y * 9 - 9, 5.5, 0, PI * 2);
            g.fill();
          }
        } else {
          const w = 38 * k;
          const h = Math.max(2, (mood === "listening" ? 37 : mood === "thinking" ? 27 : 33) * k * (1 - blink));
          g.save();
          g.beginPath();
          g.ellipse(x, y, w, h, 0, 0, PI * 2);
          g.fillStyle = "#ffffff";
          g.fill();
          g.clip();
          const ix = x + gaze.x * 13;
          const iy = y - gaze.y * 11 + 2;
          g.fillStyle = L.eyes.iris;
          g.beginPath();
          g.ellipse(ix, iy, 21 * k, 26 * k, 0, 0, PI * 2);
          g.fill();
          g.fillStyle = "#0b0b0b";
          g.beginPath();
          g.ellipse(ix, iy, 11 * k, 15 * k, 0, 0, PI * 2);
          g.fill();
          g.fillStyle = "#fff";
          g.beginPath();
          g.arc(ix - 7 * k, iy - 11 * k, 6.5 * k, 0, PI * 2);
          g.fill();
          g.restore();
          g.strokeStyle = outline;
          g.lineWidth = 5 * k;
          g.beginPath();
          g.ellipse(x, y, w, h, 0, PI, PI * 2);
          g.stroke();
          g.lineWidth = 9 * k;
          g.beginPath();
          g.ellipse(x, y, w, h, 0, PI * 1.12, PI * 1.88);
          g.stroke();
          if (L.eyes.lashes) {
            g.lineWidth = 5;
            g.beginPath();
            g.moveTo(x + s * w * 0.9, y - h * 0.42);
            g.lineTo(x + s * (w + 11), y - h * 0.42 - 11);
            g.stroke();
          }
        }
        if (L.eyes.kind === "drawn") {
          const lift = mood === "listening" ? 13 : mood === "thinking" ? (s > 0 ? 17 : -5) : glad ? 9 : open * 7;
          g.strokeStyle = L.brows;
          g.lineWidth = L.eyes.lashes ? 10 : 15;
          g.beginPath();
          g.moveTo(x - s * 34, y - 58 - lift + 5);
          g.quadraticCurveTo(x + s * 6, y - 78 - lift, x + s * 42, y - 56 - lift);
          g.stroke();
        }
      }
    if (style === "comic") {
      g.strokeStyle = outline;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(FACE / 2 + 5, py(-0.03));
      g.quadraticCurveTo(FACE / 2 + 27, py(-0.22), FACE / 2 + 17, py(-0.26));
      g.quadraticCurveTo(FACE / 2 + 2, py(-0.3), FACE / 2 - 12, py(-0.25));
      g.stroke();
    }
    // Mouth
    const x = FACE / 2;
    const y = py(style === "toy" ? -0.5 : -0.52);
    const wide = (style === "natural" ? 47 : style === "toy" ? 34 : 46) * (glad ? 1.14 : 1);
    const talk = Math.max(open, glad ? 0.36 : 0);
    const w = wide * (1 - (glad ? 0 : talk * 0.24));
    const h = talk * (style === "natural" ? 34 : 46);
    const smile = glad ? 19 : mood === "thinking" ? 1 : 10;
    if (talk > 0.07) {
      const shape = new Path2D();
      shape.moveTo(x - w, y - smile * 0.5);
      shape.quadraticCurveTo(x, y - (glad ? -4 : h * 0.55), x + w, y - smile * 0.5);
      shape.bezierCurveTo(x + w * 0.8, y + h * 1.35 + smile * 0.5, x - w * 0.8, y + h * 1.35 + smile * 0.5, x - w, y - smile * 0.5);
      g.fillStyle = "#5b1a1f";
      g.fill(shape);
      g.save();
      g.clip(shape);
      g.fillStyle = "#fffdf8";
      g.beginPath();
      g.ellipse(x, y - h * 0.2 - 2, w * 0.86, 5 + h * 0.2, 0, 0, PI * 2);
      g.fill();
      g.fillStyle = "#e0766f";
      g.beginPath();
      g.ellipse(x, y + h * 1.12 + smile * 0.3, w * 0.62, h * 0.52, 0, 0, PI * 2);
      g.fill();
      g.restore();
      g.strokeStyle = style === "comic" ? outline : lip;
      g.lineWidth = L.lips ? 9 : 6;
      g.stroke(shape);
    } else {
      g.strokeStyle = style === "comic" ? outline : lip;
      g.lineWidth = L.lips ? 13 : 9;
      g.beginPath();
      g.moveTo(x - w * 0.82, y - smile * 0.35);
      g.quadraticCurveTo(x, y + smile, x + w * 0.82, y - smile * 0.35 - (mood === "thinking" ? 6 : 0));
      g.stroke();
      if (L.lips) {
        g.strokeStyle = shade(L.lips, 0.62);
        g.lineWidth = 3;
        g.stroke();
      }
    }
    face.texture.needsUpdate = true;

    // Lids, eyeballs and eyebrows that are real shapes.
    for (const { upper, lower, ball: globe } of lids) {
      const lift = mood === "listening" ? 0.68 : mood === "thinking" ? 0.42 : glad ? 0.68 : 0.54;
      upper.rotation.x = mix(-lift, 0.3, blink);
      lower.rotation.x = mix(glad ? 0.3 : 0.56, 0.3, blink);
      globe.rotation.set(-gaze.y * 0.36, gaze.x * 0.45, 0);
    }
    brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      const up = mood === "listening" ? 0.09 : mood === "thinking" ? (s > 0 ? 0.12 : -0.05) : glad ? 0.12 : open * 0.05;
      b.position.y = browY[i] + up * H.h;
      b.rotation.z = mood === "thinking" ? s * 0.1 : 0;
    });
  };

  /* ---- arms ---- */
  const sleeve = L.vest ? cloth : accent;
  // A lighter palm and fingernails show which side of the hand you see.
  const palmSkin = mat(`#${new THREE.Color(L.skin).lerp(new THREE.Color("#ffc4b0"), 0.55).getHexString()}`, "skin");
  const nail = mat("#ffe3d6", "hard");
  const arm = (s: 1 | -1): Arm => {
    const [a, b] = L.arm;
    const thick = L.style === "natural" ? 0.072 : style === "toy" ? 0.092 : 0.083;
    const shoulder = new THREE.Group();
    shoulder.position.set(s * (L.wide * 0.92 - 0.01), S * 0.955, 0);
    root.add(shoulder);
    add(shoulder, ball(thick * 1.13), sleeve);
    const limb = (parent: THREE.Object3D, length: number, r0: number, r1: number, m: THREE.Material) =>
      add(parent, new THREE.CylinderGeometry(r0, r1, length, n(22)), m, 0, -length / 2, 0);
    limb(shoulder, a, thick * 1.08, thick * 0.94, sleeve);
    const elbow = new THREE.Group();
    elbow.position.y = -a;
    shoulder.add(elbow);
    add(elbow, ball(thick * 0.95), sleeve);
    limb(elbow, b * 0.94, thick * 0.94, thick * (L.dress ? 0.95 : 0.86), sleeve);
    const hand = new THREE.Group();
    hand.position.y = -b;
    hand.scale.setScalar(L.hand * 1.18);
    elbow.add(hand);
    add(hand, new THREE.TorusGeometry((thick * 0.8) / L.hand, 0.013, n(8), n(24)), L.vest ? mat(shade(L.cloth ?? color, 0.86)) : mat(shade(color, 0.72)), 0, 0.02, 0).rotation.x = PI / 2;
    add(hand, pill(0.032, 0.05), skin, 0, -0.005, 0);
    const palm = add(hand, ball(0.068), skin, 0, -0.075, 0);
    palm.scale.set(0.95, 1.12, 0.5);
    add(hand, ball(0.055), palmSkin, 0, -0.078, -0.016).scale.set(0.92, 1.12, 0.45);
    // The palm faces −z while the arm hangs, with the thumb towards the body.
    const fingers = [0.062, 0.076, 0.07, 0.05].map((long, i) => {
      const joint = new THREE.Group();
      joint.position.set(-s * (0.044 - i * 0.03), -0.125, 0);
      joint.rotation.z = -s * (0.1 - i * 0.065);
      hand.add(joint);
      const tip = new THREE.Group();
      tip.position.y = -long * 0.62;
      joint.add(tip);
      add(joint, pill(0.0165, long * 0.62), skin, 0, -long * 0.31, 0);
      add(tip, pill(0.0155, long * 0.5), skin, 0, -long * 0.25, 0);
      add(tip, ball(0.0105), nail, 0, -long * 0.46, 0.0115).scale.set(0.95, 1.25, 0.5);
      return joint;
    });
    const thumb = add(hand, pill(0.0195, 0.052), skin, -s * 0.07, -0.08, -0.016);
    thumb.rotation.set(0.35, 0, -s * 0.62);
    return { s, shoulder, elbow, hand, fingers, pose: restPose(0.14) };
  };
  const right = arm(1);
  const left = arm(-1);
  const pointer = pointerStick(keep, style === "toy" ? 0.5 : 0.6);
  pointer.position.set(-0.03, -0.03, -0.03);
  right.hand.add(pointer);
  const shadow = floorShadow(keep, 1.5, 0.85);
  root.add(shadow);

  /* ---- black outlines of the comic style ---- */
  if (style === "comic") {
    const ink2 = keep(new THREE.MeshBasicMaterial({ color: "#141414", toneMapped: false }));
    const seam = (v: number, out: number, from = -PI, to = PI) =>
      add(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => torso(mix(from, to, i / 39), v, out))), 80, 0.007, 6), ink2);
    const line = keep(new THREE.MeshBasicMaterial({ color: "#141414", side: THREE.BackSide, toneMapped: false }));
    line.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normalize(normal) * 0.011;");
    };
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && o !== mask && o !== shadow && !(o.material as THREE.Material & { map?: unknown }).map) meshes.push(o);
    });
    seam(0.003, 0.002);
    seam(0.2, 0.026, 0.36, 2 * PI - 0.36);
    for (const m of meshes) {
      m.geometry.computeBoundingSphere();
      if (!m.geometry.attributes.normal || m.material === rims || (m.geometry.boundingSphere?.radius ?? 1) < 0.03) continue;
      const hull = new THREE.Mesh(m.geometry, line);
      m.add(hull);
    }
  }

  const toy = style === "toy";
  const think: Pose = toy ? { out: 0.35, fwd: 1.15, bend: 1.2, side: -0.5, twist: 2.5, curl: 0.75 } : { out: 0.16, fwd: 0.72, bend: 2.0, side: -0.42, twist: 2.5, curl: 0.75 };
  const step = animate({ root, body, neck, shadow, right, left, pointer, rest: L.dress ? 0.17 : 0.14, think });

  return {
    root,
    height: head.position.y + neck.position.y + H.h + (L.cap ? 0.12 : 0.06),
    update(frame) {
      drawFace(step(frame));
    },
    dispose() {
      trash.forEach((x) => x.dispose());
    },
  };
}
