// Candidate target drawings for the Levin demos, 2026-12-05.
// Each animal is a chain of circles along a spine, so the body tapers
// smoothly and the outline follows it. Run: node art/targets/candidates/build.mjs

import { writeFileSync } from "node:fs";

const VIEW = 128;
const OUT = new URL("./", import.meta.url);

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c.join(",")})`;
const n2 = (v) => Number(v.toFixed(2));

function ramp(stops) {
  const parsed = stops.map(([t, c]) => [t, hex(c)]);
  return (t) => {
    for (let i = 1; i < parsed.length; i += 1) {
      if (t <= parsed[i][0]) {
        const [t0, c0] = parsed[i - 1];
        const [t1, c1] = parsed[i];
        return mix(c0, c1, (t - t0) / (t1 - t0));
      }
    }
    return parsed.at(-1)[1];
  };
}

const flat = (c) => () => hex(c);

function catmullRom(p0, p1, p2, p3, u) {
  return [0, 1, 2].map((k) => {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  });
}

/** Points are [x, y, radius]. Returns samples with arc-length position t in 0..1. */
function chain(points, step = 0.7) {
  const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  const raw = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const length = Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
    const count = Math.max(1, Math.ceil(length / step));
    for (let k = 0; k < count; k += 1) raw.push(catmullRom(at(i - 1), at(i), at(i + 1), at(i + 2), k / count));
  }
  raw.push([...points.at(-1)]);
  let total = 0;
  const travelled = [0];
  for (let i = 1; i < raw.length; i += 1) {
    total += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    travelled.push(total);
  }
  return raw.map(([x, y, r], i) => ({ x, y, r: Math.max(0.3, r), t: total ? travelled[i] / total : 0 }));
}

const circles = (samples, colour, grow = 0) => samples
  .map(({ x, y, r, t }) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r + grow)}" fill="${rgb(colour(t))}"/>`)
  .join("");

/** A fan of toes at the end of a limb, pointing along heading (radians). */
function toes(x, y, heading, { count = 5, spread = 2.0, length = 6, r0 = 1.1, r1 = 1.6 } = {}) {
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const angle = heading + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread);
    parts.push(chain([[x, y, r0], [x + Math.cos(angle) * length, y + Math.sin(angle) * length, r1]]));
  }
  return parts;
}

const heading = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** Normal offset from a sample on a chain, used to place spots and gut branches. */
function offsetFrom(samples, t, across) {
  const i = Math.min(samples.length - 2, Math.max(1, Math.round(t * (samples.length - 1))));
  const a = samples[i - 1], b = samples[i + 1], s = samples[i];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
  return { x: s.x + nx * across * s.r, y: s.y + ny * across * s.r, r: s.r, nx, ny, tx: (b.x - a.x) / length, ty: (b.y - a.y) / length };
}

function svg(title, layers) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" width="${VIEW}" height="${VIEW}">
<title>${title}</title>
${layers.join("\n")}
</svg>
`;
}

function gecko() {
  const dark = "#0a5c3e";
  const skin = ramp([[0, "#bef264"], [0.2, "#84cc16"], [0.5, "#22c55e"], [0.8, "#10b981"], [1, "#0d9488"]]);
  const limb = flat("#4ac24f");
  const spine = chain([
    [57, 10.5, 4.4], [57, 18.5, 8.8], [58, 26, 8.2], [60, 33.5, 6.3], [63, 43, 8.6], [66, 56, 10.4],
    [66, 68, 9.2], [64, 78, 7.4], [62, 88, 5.6], [63, 99, 4.6], [70, 109, 3.8], [82, 114, 3.0],
    [94, 110, 2.4], [100, 100, 1.9], [97, 91.5, 1.4], [90.5, 90.5, 1.0], [87.5, 95, 0.8],
  ]);
  const limbs = [
    [[57, 43, 3.9], [44, 41.5, 3.3], [35.5, 33, 2.8]],
    [[69, 43, 3.9], [82, 38.5, 3.3], [90, 27, 2.8]],
    [[58, 76, 4.1], [45, 76.5, 3.5], [37, 87.5, 3.0]],
    [[71, 77, 4.1], [85, 80.5, 3.5], [95, 73, 3.0]],
  ];
  const legChains = limbs.map((points) => chain(points));
  const toeChains = limbs.flatMap((points) => {
    const [, elbow, hand] = points;
    return toes(hand[0], hand[1], heading(elbow, hand), { length: 6.2 });
  });
  const under = [...legChains, ...toeChains];

  const spots = [];
  for (let t = 0.2; t < 0.9; t += 0.045) {
    const side = Math.round(t / 0.045) % 2 ? 1 : -1;
    const p = offsetFrom(spine, t, 0.42 * side);
    const size = Math.max(0.9, p.r * 0.24);
    spots.push(`<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="${n2(size)}" fill="${Math.round(t / 0.045) % 3 ? "#fde047" : "#fb923c"}"/>`);
  }
  const stripe = [];
  for (let t = 0.17; t < 0.86; t += 0.004) {
    const p = offsetFrom(spine, t, 0);
    stripe.push(`<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="${n2(Math.max(0.4, p.r * 0.13))}" fill="#15803d"/>`);
  }
  const eye = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="5" fill="${dark}"/><circle cx="${cx}" cy="${cy}" r="4" fill="#fde047"/><ellipse cx="${cx}" cy="${cy}" rx="1.5" ry="3.3" fill="#0b1b2b"/><circle cx="${cx - 1.3}" cy="${cy - 1.6}" r="0.9" fill="#ffffff"/>`;

  return svg("Gecko, seen from above", [
    `<g id="outline">${under.map((s) => circles(s, flat(dark), 1.4)).join("")}${circles(spine, flat(dark), 1.5)}</g>`,
    `<g id="limbs">${under.map((s) => circles(s, limb)).join("")}</g>`,
    `<g id="body">${circles(spine, skin)}</g>`,
    `<g id="belly-light" opacity="0.28">${circles(spine.filter((s) => s.t > 0.03 && s.t < 0.62).map((s) => ({ ...s, x: s.x - s.r * 0.22, y: s.y - s.r * 0.1, r: s.r * 0.44 })), flat("#ecfccb"))}</g>`,
    `<g id="stripe" opacity="0.45">${stripe.join("")}</g>`,
    `<g id="spots">${spots.join("")}</g>`,
    `<g id="face">${eye(48.9, 18.2)}${eye(65.1, 18.2)}<circle cx="55.3" cy="8.6" r="0.7" fill="${dark}"/><circle cx="58.7" cy="8.6" r="0.7" fill="${dark}"/></g>`,
  ]);
}

function axolotl() {
  const dark = "#9d174d";
  const skin = ramp([[0, "#fce7f3"], [0.3, "#fbcfe8"], [0.65, "#f9a8d4"], [1, "#f472b6"]]);
  const spine = chain([
    [64, 15, 9.5], [64, 23, 13.2], [64, 31, 12], [64, 39, 8.8], [64, 52, 10.2], [65, 66, 9.6],
    [66, 78, 7.6], [68, 90, 5.6], [74, 102, 4.3], [84, 110, 3.1], [94, 111.5, 2.1], [101, 108, 1.2],
  ]);
  const fin = spine.filter((s) => s.t > 0.5).map((s) => ({ ...s, r: s.r + 2.2 + 3.2 * Math.sin(Math.PI * Math.min(1, (s.t - 0.5) / 0.5)) }));
  const limbs = [
    [[57, 46, 3.6], [45, 50, 3.1], [38, 44, 2.7]],
    [[71, 46, 3.6], [83, 50, 3.1], [90, 44, 2.7]],
    [[59, 75, 3.7], [47, 82, 3.2], [40, 78, 2.8]],
    [[73, 75, 3.7], [85, 81, 3.2], [92, 77, 2.8]],
  ];
  const legChains = limbs.map((points) => chain(points));
  const toeChains = limbs.flatMap((points) => {
    const [, elbow, hand] = points;
    return toes(hand[0], hand[1], heading(elbow, hand), { count: 4, spread: 1.7, length: 4.6, r0: 1.0, r1: 1.3 });
  });

  const stalks = [];
  const filaments = [];
  for (const side of [-1, 1]) {
    const root = [64 + side * 11, 29];
    for (const [dx, dy] of [[19, -15], [23, -1], [18, 13]]) {
      const tip = [root[0] + side * dx, root[1] + dy];
      const bend = [root[0] + side * dx * 0.55, root[1] + dy * 0.5 - 2];
      const stalk = chain([[...root, 2.5], [...bend, 2.1], [...tip, 1.3]]);
      stalks.push(stalk);
      for (let t = 0.22; t <= 1; t += 0.13) {
        for (const across of [-1, 1]) {
          const p = offsetFrom(stalk, t, 0);
          const reach = 4.6 - 1.6 * t;
          const fx = p.x + (p.nx * across * 0.9 + p.tx * 0.45) * reach;
          const fy = p.y + (p.ny * across * 0.9 + p.ty * 0.45) * reach;
          filaments.push(chain([[p.x, p.y, 1.0], [fx, fy, 0.9]]));
        }
      }
    }
  }

  const under = [...legChains, ...toeChains, ...stalks, ...filaments];
  const freckles = [];
  for (let t = 0.3; t < 0.8; t += 0.06) {
    const side = Math.round(t / 0.06) % 2 ? 1 : -1;
    const p = offsetFrom(spine, t, 0.45 * side);
    freckles.push(`<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="${n2(Math.max(0.6, p.r * 0.12))}" fill="#db2777" fill-opacity="0.55"/>`);
  }
  const ridge = [];
  for (let t = 0.3; t < 0.97; t += 0.004) {
    const p = offsetFrom(spine, t, 0);
    ridge.push(`<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="${n2(Math.max(0.45, p.r * 0.14))}" fill="#ec4899"/>`);
  }
  const eye = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="2.9" fill="#0b1b2b"/><circle cx="${cx - 0.9}" cy="${cy - 1}" r="0.95" fill="#ffffff"/>`;

  return svg("Axolotl, seen from above", [
    `<g id="outline">${under.map((s) => circles(s, flat(dark), 1.3)).join("")}${circles(fin, flat(dark), 1.2)}${circles(spine, flat(dark), 1.5)}</g>`,
    `<g id="gills">${filaments.map((s) => circles(s, flat("#ec4899"))).join("")}${stalks.map((s) => circles(s, flat("#f9a8d4"))).join("")}</g>`,
    `<g id="limbs">${[...legChains, ...toeChains].map((s) => circles(s, flat("#f9a8d4"))).join("")}</g>`,
    `<g id="fin">${circles(fin, flat("#fbcfe8"))}</g>`,
    `<g id="body">${circles(spine, skin)}</g>`,
    `<g id="head-light" opacity="0.4">${circles(spine.filter((s) => s.t < 0.5).map((s) => ({ ...s, x: s.x - s.r * 0.2, y: s.y - s.r * 0.12, r: s.r * 0.5 })), flat("#ffffff"))}</g>`,
    `<g id="ridge" opacity="0.55">${ridge.join("")}</g>`,
    `<g id="freckles">${freckles.join("")}</g>`,
    `<g id="face">${eye(54.5, 19)}${eye(73.5, 19)}<path d="M56.5 27.5 Q64 32.5 71.5 27.5" fill="none" stroke="${dark}" stroke-width="1.5" stroke-linecap="round"/><circle cx="50.5" cy="25.5" r="2.4" fill="#f472b6" fill-opacity="0.55"/><circle cx="77.5" cy="25.5" r="2.4" fill="#f472b6" fill-opacity="0.55"/></g>`,
  ]);
}

function planarian() {
  const dark = "#0b3a66";
  const skin = ramp([[0, "#99f6e4"], [0.12, "#5eead4"], [0.55, "#22b8cf"], [1, "#0066cc"]]);
  const spine = chain([
    [64, 10.5, 4.4], [64, 19, 9.6], [64, 29, 10.4], [63.5, 45, 13.2], [62.5, 61, 13.8], [63, 77, 12.6],
    [66.5, 91, 9.8], [73, 103, 6.8], [81, 111.5, 4.3], [88, 116, 2.4],
  ]);
  const auricles = [-1, 1].map((side) => chain([[64 + side * 5, 20, 5.4], [64 + side * 13, 21.5, 3.6], [64 + side * 19.5, 24.5, 1.5]]));

  // Three-branched gut: one trunk forward of the pharynx, two behind it, each with side pockets.
  const gutColour = "#075985";
  const trunk = chain([[64, 30, 1.5], [63.6, 44, 1.7], [63, 55, 1.6]]);
  const branches = [-1, 1].map((side) => chain([
    [63 + side * 2.2, 56, 1.4], [62.6 + side * 6.2, 66, 1.5], [63.4 + side * 6.4, 78, 1.4],
    [66.5 + side * 4.6, 90, 1.2], [73 + side * 2.6, 101, 1.0], [80 + side * 1.2, 109, 0.8],
  ]));
  const pockets = [];
  for (let t = 0.08; t < 1; t += 0.16) {
    for (const across of [-1, 1]) {
      const p = offsetFrom(trunk, t, 0);
      pockets.push(chain([[p.x, p.y, 1.0], [p.x + (p.nx * across * 0.95 + p.ty * 0.3) * 5.4, p.y + (p.ny * across * 0.95 + p.ty * 0.3) * 5.4, 0.8]]));
    }
  }
  branches.forEach((branch, index) => {
    const outward = index === 0 ? 1 : -1;
    for (let t = 0.06; t < 0.92; t += 0.12) {
      const p = offsetFrom(branch, t, 0);
      const reach = 4.4 * (1 - 0.55 * t);
      pockets.push(chain([[p.x, p.y, 0.95], [p.x + (p.nx * outward * 0.95 + p.tx * 0.3) * reach, p.y + (p.ny * outward * 0.95 + p.ty * 0.3) * reach, 0.75]]));
    }
  });
  const gut = [trunk, ...branches, ...pockets];

  const speckles = [];
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 46; i += 1) {
    const p = offsetFrom(spine, 0.14 + random() * 0.8, (random() * 2 - 1) * 0.78);
    speckles.push(`<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="${n2(0.45 + random() * 0.4)}" fill="#0b3a66" fill-opacity="0.4"/>`);
  }
  const eye = (cx, cy, inward) => `<ellipse cx="${cx}" cy="${cy}" rx="3.5" ry="4.2" fill="${dark}"/><ellipse cx="${cx}" cy="${cy}" rx="2.7" ry="3.4" fill="#ffffff"/><circle cx="${cx + inward * 0.9}" cy="${cy + 0.5}" r="1.7" fill="#0b1b2b"/>`;

  return svg("Planarian, seen from above, redrawn with its gut", [
    `<g id="outline">${auricles.map((s) => circles(s, flat(dark), 1.4)).join("")}${circles(spine, flat(dark), 1.5)}</g>`,
    `<g id="auricles">${auricles.map((s) => circles(s, flat("#5eead4"))).join("")}</g>`,
    `<g id="body">${circles(spine, skin)}</g>`,
    `<g id="margin-light" opacity="0.3">${circles(spine.filter((s) => s.t > 0.05 && s.t < 0.8).map((s) => ({ ...s, x: s.x - s.r * 0.3, y: s.y - s.r * 0.05, r: s.r * 0.42 })), flat("#ecfeff"))}</g>`,
    `<g id="gut" opacity="0.5">${gut.map((s) => circles(s, flat(gutColour))).join("")}</g>`,
    `<g id="speckles">${speckles.join("")}</g>`,
    `<g id="pharynx"><ellipse cx="63" cy="66" rx="3.5" ry="7.4" fill="${dark}"/><ellipse cx="63" cy="66" rx="2.6" ry="6.4" fill="#ff6b35"/><ellipse cx="62.3" cy="64" rx="0.9" ry="2.6" fill="#ffd0b5" fill-opacity="0.8"/></g>`,
    `<g id="eyes">${eye(59.2, 19.5, 1)}${eye(68.8, 19.5, -1)}</g>`,
  ]);
}

const mirrored = (content) => `<g transform="translate(${VIEW},0) scale(-1,1)">${content}</g>`;
const dot = (x, y, r, fill, extra = "") => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${fill}"${extra}/>`;

function cubicPoint([p0, p1, p2, p3], u) {
  const v = 1 - u;
  return [0, 1].map((k) => v * v * v * p0[k] + 3 * v * v * u * p1[k] + 3 * v * u * u * p2[k] + u * u * u * p3[k]);
}

const closedPath = (segments) => `M${segments[0][0].join(" ")} ${segments.map(([, a, b, c]) => `C${a.join(" ")} ${b.join(" ")} ${c.join(" ")}`).join(" ")} Z`;

function butterfly() {
  const border = "#6d28d9";
  const fore = [
    [[66, 42], [76, 24], [98, 10], [113, 16]],
    [[113, 16], [121, 21], [117, 42], [106, 54]],
    [[106, 54], [94, 60], [78, 58], [66, 54]],
  ];
  const hind = [
    [[66, 52], [82, 53], [101, 57], [105, 70]],
    [[105, 70], [108, 85], [99, 101], [86, 103]],
    [[86, 103], [76, 103], [68, 91], [66, 76]],
  ];
  const wing = (id, segments, root, veinsAt, spot) => {
    const veins = veinsAt.map(([segment, u]) => {
      const [x, y] = cubicPoint(segments[segment], u);
      return `<path d="M${root.join(" ")} L${n2(x)} ${n2(y)}" stroke="#9a3412" stroke-width="0.9" stroke-opacity="0.75"/>`;
    }).join("");
    const pearls = [];
    for (let u = 0.08; u < 0.97; u += 0.148) {
      const [x, y] = cubicPoint(segments[1], u);
      const towards = Math.atan2(root[1] - y, root[0] - x);
      pearls.push(dot(x + Math.cos(towards) * 2.7, y + Math.sin(towards) * 2.7, 1.3, "#fef3c7"));
    }
    const [sx, sy, size] = spot;
    const eyespot = dot(sx, sy, size, "#1e1b4b") + dot(sx, sy, size * 0.76, "#38bdf8") + dot(sx, sy, size * 0.4, "#1e1b4b") + dot(sx - size * 0.3, sy - size * 0.32, size * 0.17, "#ffffff");
    const d = closedPath(segments);
    return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="url(#wing)"/>` +
      `<g clip-path="url(#${id})">${veins}<path d="${d}" fill="none" stroke="${border}" stroke-width="10"/>${pearls.join("")}${eyespot}</g>` +
      `<path d="${d}" fill="none" stroke="#4c1d95" stroke-width="1.2" stroke-linejoin="round"/>`;
  };
  const wings =
    wing("hind", hind, [66, 62], [[0, 0.7], [1, 0.1], [1, 0.35], [1, 0.6], [1, 0.85], [2, 0.3], [2, 0.6]], [90, 79, 5.4]) +
    wing("fore", fore, [66, 48], [[0, 0.5], [0, 0.8], [1, 0.15], [1, 0.4], [1, 0.65], [1, 0.9], [2, 0.3]], [98, 33, 6.2]);
  const feeler = chain([[62.6, 28, 0.85], [56.5, 18.5, 0.75], [49, 11.5, 0.75]], 0.4);
  const feelers = circles(feeler, flat("#fde68a")) + dot(49, 11.5, 1.7, "#fde68a");
  const body = chain([[64, 29.5, 3.5], [64, 36, 3.0], [64, 44, 4.7], [64, 54, 4.0], [64, 66, 3.2], [64, 78, 2.4], [64, 88, 1.4]]);
  const bands = [];
  for (let y = 58; y < 86; y += 5) bands.push(`<path d="M${n2(64 - 3.4 + (y - 58) * 0.06)} ${y} L${n2(64 + 3.4 - (y - 58) * 0.06)} ${y}" stroke="#fde68a" stroke-width="1" stroke-opacity="0.7" stroke-linecap="round"/>`);

  return svg("Butterfly, wings spread", [
    `<defs><radialGradient id="wing" gradientUnits="userSpaceOnUse" cx="66" cy="52" r="54"><stop offset="0" stop-color="#fde047"/><stop offset="0.5" stop-color="#fb923c"/><stop offset="1" stop-color="#ea580c"/></radialGradient></defs>`,
    `<g transform="translate(0,6)">`,
    `<g id="wings-right">${wings}</g>`,
    `<g id="wings-left">${mirrored(wings.replaceAll('id="hind"', 'id="hind-left"').replaceAll('id="fore"', 'id="fore-left"').replaceAll("url(#hind)", "url(#hind-left)").replaceAll("url(#fore)", "url(#fore-left)"))}</g>`,
    `<g id="feelers">${feelers}${mirrored(feelers)}</g>`,
    `<g id="body">${circles(body, flat("#451a03"), 1.2)}${circles(body, ramp([[0, "#b45309"], [0.35, "#92400e"], [1, "#78350f"]]))}${bands.join("")}${dot(62.3, 28.6, 0.9, "#0b1b2b")}${dot(65.7, 28.6, 0.9, "#0b1b2b")}</g>`,
    `</g>`,
  ]);
}

function starfish() {
  const dark = "#9a3412";
  const skin = ramp([[0, "#fdba74"], [0.4, "#fb923c"], [1, "#ea580c"]]);
  const centre = [64, 67];
  const arms = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + [0, 0.05, -0.04, 0.06, -0.05][i];
    const bend = [0.14, -0.12, 0.1, -0.14, 0.12][i];
    const length = [50, 47, 49, 48, 50][i];
    const point = (distance, swing) => [centre[0] + Math.cos(angle + swing) * distance, centre[1] + Math.sin(angle + swing) * distance];
    arms.push(chain([
      [...centre, 13.5], [...point(length * 0.3, 0), 10.8], [...point(length * 0.62, bend), 7.4],
      [...point(length * 0.86, bend * 1.6), 4.8], [...point(length, bend * 2.2), 3],
    ]));
  }
  const bumps = [];
  for (const arm of arms) {
    for (let t = 0.2; t < 0.97; t += 0.085) {
      const p = offsetFrom(arm, t, 0);
      bumps.push(dot(p.x, p.y, Math.max(0.75, p.r * 0.2), "#ffedd5"));
    }
    for (let t = 0.24; t < 0.78; t += 0.085) {
      for (const across of [-0.55, 0.55]) {
        const p = offsetFrom(arm, t, across);
        bumps.push(dot(p.x, p.y, Math.max(0.55, p.r * 0.11), "#fed7aa"));
      }
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + Math.PI / 5;
    bumps.push(dot(centre[0] + Math.cos(angle) * 5.5, centre[1] + Math.sin(angle) * 5.5, 1.3, "#ffedd5"));
  }
  bumps.push(dot(centre[0], centre[1], 1.9, "#fff7ed"));

  return svg("Starfish", [
    `<g id="outline">${arms.map((arm) => circles(arm, flat(dark), 1.6)).join("")}</g>`,
    `<g id="arms">${arms.map((arm) => circles(arm, skin)).join("")}</g>`,
    `<g id="ridge-light" opacity="0.3">${arms.map((arm) => circles(arm.map((s) => ({ ...s, r: s.r * 0.55 })), flat("#ffedd5"))).join("")}</g>`,
    `<g id="edge-shade" opacity="0.22">${arms.map((arm) => circles(arm.filter((s) => s.t > 0.2).map((s) => ({ ...s, x: s.x + s.r * 0.5, y: s.y + s.r * 0.5, r: s.r * 0.32 })), flat("#9a3412"))).join("")}</g>`,
    `<g id="bumps">${bumps.join("")}</g>`,
  ]);
}

function octopus() {
  const dark = "#86198f";
  const skin = ramp([[0, "#f5d0fe"], [0.5, "#e879f9"], [1, "#c026d3"]]);
  const armSkin = ramp([[0, "#d946ef"], [1, "#a21caf"]]);
  const right = [
    [[72, 58, 6.2], [88, 59, 5.2], [102, 49, 4.1], [108, 35, 3.1], [102, 26.5, 2.3], [96, 31, 1.5]],
    [[73, 63, 6.2], [88, 74, 5.2], [102, 84, 4], [113, 82, 3], [116, 73, 2.2], [111, 69, 1.5]],
    [[70, 67, 6], [78, 84, 5], [84, 100, 3.9], [94, 110, 2.9], [103, 106, 2.1], [101, 99, 1.4]],
    [[66.5, 69, 5.6], [69, 86, 4.7], [67, 102, 3.7], [71, 114, 2.7], [78, 116, 2], [80, 111, 1.4]],
  ];
  const left = right.map((arm, index) => arm.map(([x, y, r], j) => [128 - x + (index === 3 ? -2 - j * 1.6 : 0) + (index === 0 && j > 2 ? 3 : 0), y + (index === 1 ? j * 0.8 : 0) + (index === 0 && j > 2 ? 4 : 0), r]));
  const arms = [...right, ...left].map((points) => chain(points));
  const mantle = chain([[64, 17, 13.5], [64, 28, 19.5], [64, 41, 19], [64, 53, 15.5], [64, 63, 12]]);
  const suckers = [];
  arms.forEach((arm, index) => {
    const inner = index < 4 ? 1 : -1;
    for (let t = 0.2; t < 0.96; t += 0.09) {
      const p = offsetFrom(arm, t, 0.38 * inner);
      suckers.push(dot(p.x, p.y, Math.max(0.6, p.r * 0.27), "#fdf4ff"));
    }
  });
  const freckles = [[56, 22, 2.2], [70, 20, 1.6], [75, 30, 2.4], [52, 33, 1.7], [63, 31, 1.4], [79, 41, 1.5], [49, 43, 1.3]]
    .map(([x, y, r]) => dot(x, y, r, "#a21caf")).join("");
  const eye = (cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="5" ry="4.6" fill="${dark}"/><ellipse cx="${cx}" cy="${cy}" rx="4" ry="3.6" fill="#ffffff"/><ellipse cx="${cx}" cy="${cy + 0.3}" rx="2.6" ry="1.5" fill="#0b1b2b"/><circle cx="${cx - 1.4}" cy="${cy - 1.2}" r="0.8" fill="#ffffff"/>`;

  return svg("Octopus", [
    `<g id="outline">${arms.map((arm) => circles(arm, flat(dark), 1.4)).join("")}${circles(mantle, flat(dark), 1.6)}</g>`,
    `<g id="arms">${arms.map((arm) => circles(arm, armSkin)).join("")}</g>`,
    `<g id="suckers">${suckers.join("")}</g>`,
    `<g id="mantle">${circles(mantle, skin)}</g>`,
    `<g id="mantle-light" opacity="0.35">${circles(mantle.filter((s) => s.t < 0.6).map((s) => ({ ...s, x: s.x - s.r * 0.28, y: s.y - s.r * 0.2, r: s.r * 0.42 })), flat("#ffffff"))}</g>`,
    `<g id="freckles" opacity="0.45">${freckles}</g>`,
    `<g id="eyes">${eye(54.5, 50)}${eye(73.5, 50)}</g>`,
  ]);
}

function fish() {
  const dark = "#1d4ed8";
  const body = chain([[19, 64, 4.6], [29, 63, 10.8], [43, 62, 16.4], [59, 62, 18.4], [75, 63.5, 14.8], [89, 65, 8.8], [100, 65.5, 5.4]]);
  const fins = {
    tail: "M98 65.5 C104 58 112 46 122 41 C119 54 115 60 110 65.5 C115 71 119 78 122 91 C112 86 104 74 98 65.5 Z",
    dorsal: "M48 47 C54 30 70 25 84 33 C81 41 81 46 83 51 Z",
    anal: "M65 79 C69 93 82 97 91 88 C87 82 87 76 89 72 Z",
    pelvic: "M46 78 C44 89 51 95 58 92 C56 86 56 82 58 79 Z",
  };
  const finPaths = Object.values(fins);
  const rays = [
    "M100 65.5 L119 45", "M101 65.5 L115 53", "M100 65.5 L119 87", "M101 65.5 L115 78",
    "M56 45 L62 30", "M64 45 L71 29", "M72 46 L79 31", "M72 81 L77 93", "M79 80 L86 91", "M50 80 L50 91",
  ];
  const stripes = [
    "M14 55.5 C38 49 72 52 106 61", "M14 62 C38 57.5 72 59.5 106 64.5",
    "M14 68.5 C38 66 72 67 106 68", "M14 75 C38 74.5 72 74.5 106 71.5",
  ];
  const clip = `<clipPath id="fish-body">${body.map(({ x, y, r }) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}"/>`).join("")}</clipPath>`;

  return svg("Zebrafish, seen from the side", [
    `<defs>${clip}<linearGradient id="fish-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d97706" stop-opacity="0.55"/><stop offset="0.5" stop-color="#fde68a" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.5"/></linearGradient></defs>`,
    `<g id="outline">${finPaths.map((d) => `<path d="${d}" fill="${dark}" stroke="${dark}" stroke-width="2.6" stroke-linejoin="round"/>`).join("")}${circles(body, flat(dark), 1.6)}</g>`,
    `<g id="fins">${finPaths.map((d) => `<path d="${d}" fill="#fbbf24"/>`).join("")}${rays.map((d) => `<path d="${d}" stroke="#b45309" stroke-width="0.9" stroke-opacity="0.7" stroke-linecap="round"/>`).join("")}</g>`,
    `<g id="body">${circles(body, flat("#fde68a"))}</g>`,
    `<g clip-path="url(#fish-body)"><rect x="10" y="40" width="100" height="48" fill="url(#fish-shade)"/>${stripes.map((d) => `<path d="${d}" fill="none" stroke="#2563eb" stroke-width="3.3"/>`).join("")}<path d="M39 49 C44 57 44 69 39 78" fill="none" stroke="#1e3a8a" stroke-width="1.3" stroke-opacity="0.6"/><ellipse cx="22" cy="64" rx="13" ry="16" fill="#fde68a" fill-opacity="0.92"/></g>`,
    `<g id="pectoral"><path d="M41 67 C48 70 54 77 52 86 C45 84 39 76 39 69 Z" fill="#fcd34d" stroke="#b45309" stroke-width="0.9" stroke-linejoin="round"/></g>`,
    `<g id="face"><circle cx="28" cy="59.5" r="5.2" fill="${dark}"/><circle cx="28" cy="59.5" r="4.2" fill="#ffffff"/><circle cx="27.2" cy="59.7" r="2.4" fill="#0b1b2b"/><circle cx="26.3" cy="58.6" r="0.85" fill="#ffffff"/><path d="M15.5 66.5 Q18.5 68.5 21.5 67" fill="none" stroke="#b45309" stroke-width="1.1" stroke-linecap="round"/></g>`,
  ]);
}

function sunflower() {
  const centre = [64, 48];
  const stem = chain([[64, 72, 2.7], [63, 90, 2.9], [65, 106, 3.1], [64, 120, 3.3]]);
  const leaves = [
    ["M63 97 C52 84 37 84 29 93 C38 104 52 105 63 99 Z", "M62 98 C52 93 42 92 33 93"],
    ["M65 108 C76 95 91 95 99 103 C90 114 76 115 65 110 Z", "M66 109 C76 104 86 103 95 103"],
  ];
  const ring = (count, turn, rx, ry, reach, fill) => Array.from({ length: count }, (_, k) =>
    `<ellipse cx="${centre[0]}" cy="${centre[1] - reach}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="#b45309" stroke-width="0.8" transform="rotate(${n2((k + turn) * 360 / count)} ${centre.join(" ")})"/>`).join("");
  const seeds = [];
  for (let n = 1; n <= 118; n += 1) {
    const radius = 1.3 * Math.sqrt(n);
    const angle = n * 2.39996323;
    const fill = n < 16 ? "#a3e635" : n % 3 === 0 ? "#fbbf24" : "#d97706";
    seeds.push(dot(centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius, n < 16 ? 0.7 : 0.78, fill));
  }

  return svg("Sunflower", [
    `<g id="outline">${circles(stem, flat("#166534"), 1.3)}${leaves.map(([d]) => `<path d="${d}" fill="#166534" stroke="#166534" stroke-width="2.4" stroke-linejoin="round"/>`).join("")}</g>`,
    `<g id="stem">${circles(stem, ramp([[0, "#4ade80"], [1, "#16a34a"]]))}${leaves.map(([d, rib]) => `<path d="${d}" fill="#22c55e"/><path d="${rib}" fill="none" stroke="#15803d" stroke-width="1.1" stroke-linecap="round"/>`).join("")}</g>`,
    `<g id="petals-back">${ring(17, 0.5, 5.4, 12, 24.5, "#f59e0b")}</g>`,
    `<g id="petals-front">${ring(17, 0, 5.2, 11.5, 23, "#fde047")}</g>`,
    `<g id="disc"><circle cx="${centre[0]}" cy="${centre[1]}" r="15.6" fill="#92400e"/><circle cx="${centre[0]}" cy="${centre[1]}" r="14.4" fill="#5b2a0a"/>${seeds.join("")}</g>`,
  ]);
}

for (const [name, draw] of Object.entries({
  gecko, axolotl, "planarian-redrawn": planarian, butterfly, starfish, octopus, zebrafish: fish, sunflower,
})) {
  writeFileSync(new URL(`${name}.svg`, OUT), draw());
}
