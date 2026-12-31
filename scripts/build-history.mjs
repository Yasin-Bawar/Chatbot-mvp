/**
 * Builds the old borders and Afghanistan's provinces for the globe. Run once; the
 * outputs are committed, so the app itself never needs this script.
 *
 *   node scripts/build-history.mjs <cliopatria.geojson> <ne_10m_admin_1_states_provinces.geojson>
 *
 * - public/data/history/<id>.json: the maps of each empire in lib/visuals/history.ts,
 *   from Cliopatria (https://github.com/Seshat-Global-History-Databank/cliopatria,
 *   CC BY 4.0), simplified and rounded to 0.01°.
 * - public/data/provinces.json: the 34 provinces of Afghanistan, from Natural Earth
 *   (public domain), with Dari names and centres.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import polylabel from "polylabel";
import { EMPIRES } from "../lib/visuals/history.ts";
import { PROVINCES } from "../lib/visuals/provinces.ts";

const [, , clioPath, provincePath] = process.argv;
if (!clioPath || !provincePath) throw new Error("usage: node scripts/build-history.mjs <cliopatria.geojson> <admin1.geojson>");

/**
 * id → [name in Cliopatria, the years whose maps we keep, names to add to it?]
 * (several entries: one state after the other).
 */
const SOURCES = {
  achaemenid: [["Achaemenid Empire", [-550, -540, -525, -490, -400, -335]]],
  alexander: [["Macedonian Empire", [-336, -333, -323]]],
  seleucid: [["Seleucid Empire", [-318, -300, -270, -240, -200, -150, -100]]],
  maurya: [["Maurya Empire", [-318, -300, -260, -230, -190]]],
  bactria: [["Greco-Bactrian Kingdom", [-247, -200, -168, -150, -130]]],
  parthian: [["Parthian Empire", [-239, -160, -130, -90, 1, 100, 200]]],
  kushan: [["Kushan Empire", [30, 60, 100, 120, 140, 200]]],
  sasanian: [["Sasanian Empire", [226, 260, 350, 480, 570, 620, 640]]],
  hephthalite: [["Hephthalites", [440, 460, 500, 530, 550]]],
  kabulshahi: [["Turk Shahis", [670, 700, 740, 800, 860]]],
  umayyad: [["Umayyad Caliphate", [661, 680, 705, 720, 740]]],
  abbasid: [["Abbasid Caliphate", [750, 786, 830, 870, 900, 930]]],
  saffarid: [["Saffarid Dynasty", [862, 872, 876, 898]]],
  samanid: [["Samanid Empire", [888, 905, 930, 965, 985]]],
  ghaznavid: [["Ghaznavid Empire", [977, 985, 1010, 1020, 1030, 1036, 1045, 1100, 1160]]],
  seljuk: [["Great Seljuk Empire", [1040, 1060, 1075, 1090, 1120, 1150, 1190]]],
  ghurid: [["Ghurid Dynasty", [1152, 1180, 1190, 1195, 1203, 1207]]],
  khwarazm: [["Khwarezmid Dynasty", [1100, 1195]], ["Khwarezmid Empire", [1204, 1212, 1218, 1225]]],
  mongol: [["Mongol Empire", [1206, 1218, 1222, 1230, 1242, 1260, 1285]]],
  kart: [["Kartids", [1345, 1360, 1380]]],
  timurid: [["Timurid Empire", [1375, 1390, 1398, 1405, 1420, 1460, 1480, 1505]]],
  mughal: [["Mughal Empire", [1530, 1560, 1590, 1640, 1690, 1710, 1740, 1760, 1800]]],
  safavid: [["Safavid Dynasty", [1502, 1512, 1560, 1590, 1620, 1700, 1730]]],
  hotak: [["Hotaki Dynasty", [1715, 1719, 1722, 1728, 1735]]],
  afsharid: [["Afsharid Iran", [1736, 1740, 1744, 1750]]],
  durrani: [["Durrani Empire", [1752, 1757, 1762, 1765, 1772, 1792, 1798, 1810, 1820, 1822]]],
  sikh: [["Sikh Empire", [1799, 1810, 1820, 1830, 1840, 1847]]],
  afghanistan: [["Emirate of Afghanistan", [1828, 1835]], ["Durrani Dynasty", [1840]], ["Emirate of Afghanistan", [1857, 1885, 1900, 1920]], ["Kingdom of Afghanistan", [1930, 1960]]],
  egypt: [["Old Kingdom of Egypt", [-2500]], ["Middle Kingdom of Egypt", [-1800]], ["New Kingdom of Egypt", [-1500, -1400, -1200, -1050]]],
  indus: [["Indus Valley Civilization", [-2600, -2300, -1900]]],
  babylon: [["Babylonia", [-1750, -1400, -1000]], ["Neo-Babylonian Empire", [-600, -570]]],
  assyria: [["Neo-Assyrian Empire", [-900, -800, -730, -670, -610]]],
  greece: [["Greek City-States", [-700, -450, -350]]],
  rome: [["Roman Republic", [-450, -300, -260, -200, -140, -100, -50]], ["Roman Empire", [-20, 50, 117, 200, 270, 350]]],
  byzantine: [["Eastern Roman Empire", [400, 500, 560, 600]], ["Byzantine Empire", [650, 750, 900, 1025, 1100, 1180, 1280, 1400]]],
  han: [["Han Dynasty", [-200, -100, 1, 91, 200]]],
  tang: [["Tang Dynasty", [630, 661, 700, 750, 800, 880]]],
  qing: [["Qing Dynasty", [1650, 1700, 1760, 1805, 1870, 1900]]],
  ottoman: [["Ottoman Empire", [1310, 1360, 1400, 1455, 1515, 1522, 1570, 1683, 1720, 1800, 1840, 1880, 1912, 1920]]],
  spain: [["(Spanish Empire)", [1520, 1550, 1600, 1700, 1800, 1830, 1880]]],
  napoleon: [["First French Empire", [1805, 1808, 1811, 1814]]],
  russia: [["Russian Empire", [1721, 1760, 1800, 1830, 1860, 1880, 1900, 1914]]],
  british: [["(British Empire)", [1710, 1760, 1790, 1820, 1860, 1890, 1900]], ["(British Empire)", [1912, 1921], ["Commonwealth of Australia"]], ["(British Empire)", [1950, 1970]]],
  japan: [["Empire of Japan", [1870, 1900, 1912, 1935, 1943]]],
  germany: [["Nazi Germany", [1937, 1938, 1939, 1941, 1943]]],
  soviet: [["Union of Soviet Socialist Republics", [1922, 1935, 1950]]],
  inca: [["Inca Empire", [1445, 1470, 1500, 1530]]],
};

// Natural Earth's spelling → ours. (Panjshir and Daykundi are mislabelled there; `gn_name` is right.)
const PROVINCE_NAME = { Hirat: "Herat", Paktya: "Paktia", Hilmand: "Helmand", "Sari Pul": "Sar-e Pol" };

const polygonsOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

/** Longitudes made continuous across ±180°. */
function unwrap(ring) {
  const out = [];
  let offset = 0;
  let prev = ring[0][0];
  for (const [lon, lat] of ring) {
    if (lon - prev > 180) offset -= 360;
    else if (prev - lon > 180) offset += 360;
    prev = lon;
    out.push([lon + offset, lat]);
  }
  return out;
}

/** Square degrees, corrected for latitude. */
function area(ring) {
  let a = 0;
  let lat = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    lat += ring[i][1];
  }
  return Math.abs(a / 2) * Math.cos(((lat / ring.length) * Math.PI) / 180);
}

/** Douglas–Peucker on an open line. */
function simplifyLine(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = points[i];
      const d = len ? Math.abs(dy * (x - ax) - dx * (y - ay)) / len : Math.hypot(x - ax, y - ay);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** A closed ring, simplified in two halves so that it cannot collapse. */
function simplifyRing(ring, tolerance) {
  const open = ring.slice(0, -1);
  let far = 0;
  let best = -1;
  open.forEach(([x, y], i) => {
    const d = Math.hypot(x - open[0][0], y - open[0][1]);
    if (d > best) {
      best = d;
      far = i;
    }
  });
  const first = simplifyLine(open.slice(0, far + 1), tolerance);
  const second = simplifyLine([...open.slice(far), open[0]], tolerance);
  return [...first, ...second.slice(1, -1)];
}

const flat = (ring) => ring.flatMap(([lon, lat]) => [Math.round(lon * 100), Math.round(lat * 100)]);

function shape(geometry, tolerance, minArea) {
  let main = null;
  let mainArea = -1;
  const rings = [];
  for (const polygon of polygonsOf(geometry)) {
    const all = polygon.map(unwrap);
    const size = area(all[0]);
    if (size > mainArea) {
      mainArea = size;
      main = all;
    }
    if (size < minArea) continue;
    all.forEach((ring, i) => {
      if (i > 0 && area(ring) < minArea) return;
      const simple = simplifyRing(ring, tolerance);
      if (simple.length >= 3) rings.push(flat(simple));
    });
  }
  if (!rings.length && main) rings.push(flat(simplifyRing(main[0], tolerance / 4)));
  const [lon, lat] = polylabel(main, 0.2);
  return { rings, label: [Math.round(lat * 100) / 100, Math.round((((lon + 540) % 360) - 180) * 100) / 100], total: mainArea };
}

const clio = JSON.parse(readFileSync(clioPath, "utf8")).features;
mkdirSync("public/data/history", { recursive: true });
const missing = [];
for (const empire of EMPIRES) {
  const frames = [];
  for (const [name, years, extra = []] of SOURCES[empire.id]) {
    for (const year of years) {
      const find = (n) => clio.find((x) => x.properties.Name === n && x.properties.FromYear <= year && year <= x.properties.ToYear);
      const f = find(name);
      if (!f) {
        missing.push(`${empire.id}: no map of ${name} in ${year}`);
        continue;
      }
      const big = f.properties.Area > 6e6;
      const { rings, label } = shape(f.geometry, big ? 0.12 : 0.05, big ? 0.3 : 0.03);
      for (const more of extra) rings.push(...shape(find(more).geometry, 0.12, 0.3).rings);
      frames.push({ from: year, to: f.properties.ToYear, label: empire.labelAt ?? label, rings });
    }
  }
  const text = JSON.stringify({ id: empire.id, frames });
  writeFileSync(`public/data/history/${empire.id}.json`, text);
  console.log(empire.id.padEnd(13), `${frames.length} maps`, `${(text.length / 1024).toFixed(0)} KB`);
}
if (missing.length) throw new Error(missing.join("\n"));

const provinces = JSON.parse(readFileSync(provincePath, "utf8"))
  .features.filter((f) => f.properties.adm0_a3 === "AFG")
  .map((f) => {
    const given = f.properties.name;
    const name = given === "Parwan" || given === "Uruzgan" ? f.properties.gn_name.replace("Wilayat-e ", "") : (PROVINCE_NAME[given] ?? given);
    const [fa, centre] = PROVINCES[name];
    const { rings, label } = shape(f.geometry, 0.008, 0.001);
    return { name, fa, centre, label, rings };
  });
if (provinces.length !== 34 || new Set(provinces.map((p) => p.name)).size !== 34) throw new Error("expected 34 different provinces");
writeFileSync("public/data/provinces.json", JSON.stringify(provinces));
console.log("provinces", `${(JSON.stringify(provinces).length / 1024).toFixed(0)} KB`);
