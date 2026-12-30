// Built-in avatars, drawn in code (own work, no third-party license). id: "builtin:<gender>-<age>-0<variant>"
// 남/여 are drawn faces, or person emoji ("builtin:<gender>-<age>-e<variant>", variant index VARIANTS and up); 존재 ("other") is a non-human being shown as a face emoji (age × variant just picks one of 30).

export const GENDERS = [["male", "남"], ["female", "여"], ["other", "존재"]] as const;
export const AGES = [["child", "어린이"], ["teen", "청소년"], ["young", "청년"], ["middle", "중년"], ["senior", "노년"]] as const;
export type Gender = (typeof GENDERS)[number][0];
export type Age = (typeof AGES)[number][0];
export const VARIANTS = 6;

export const avatarId = (g: Gender, a: Age, v: number) => `builtin:${g}-${a}-${v < VARIANTS || g === "other" ? "0" : "e"}${v % VARIANTS + 1}`;

export function parseAvatarId(id: unknown): { g: Gender; a: Age; v: number } {
  const m = typeof id === "string" ? id.match(/^builtin:(\w+)-(\w+)-([0e])(\d)$/) : null;
  const g = GENDERS.find(x => x[0] === m?.[1])?.[0] ?? "other";
  const a = AGES.find(x => x[0] === m?.[2])?.[0] ?? "young";
  const v = m ? Math.min(Math.max(Number(m[4]) - 1, 0), VARIANTS - 1) + (m[3] === "e" && g !== "other" ? VARIANTS : 0) : 0;
  return { g, a, v };
}

type Hair = "part" | "crop" | "spiky" | "curly" | "longM" | "long" | "wavy" | "bob" | "ponytail" | "bun"
  | "curlyLong" | "undercut" | "beanie" | "bald" | "perm" | "bowl" | "pigtails" | "receding";
type Cloth = "tee" | "collar" | "vneck" | "sweater" | "hoodie" | "suit" | "dress" | "overalls" | "uniform" | "cardigan";
type Acc = "glasses" | "earrings" | "freckles" | "beard" | "headband" | "pin" | "tie";
interface Look { hair: Hair; hc: number; skin: number; cloth: Cloth; color: string; acc?: Acc[]; extra?: string }

const BG = ["#dbe7f5", "#f6e2d6", "#e0efdc", "#efe3f5", "#f7efd2", "#dcefef"];
const SKIN = [["#fbe1cc", "#edc4a5"], ["#f5cfab", "#e3b089"], ["#dba370", "#c3864f"], ["#a96d47", "#8d5636"], ["#714832", "#5a3725"]];
const HAIR = ["#2b2220", "#5a3825", "#8a5a32", "#c99a5b", "#a8452c", "#e4c78c", "#6b5b95"];
const GRAY = ["#d9d9d9", "#bdbdbd", "#efefef"];

// Six looks per gender. Variants 1–3 keep the skin/hair mood of the original three avatars.
const LOOKS: Record<Exclude<Gender, "other">, Look[]> = {
  male: [
    { hair: "part", hc: 0, skin: 1, cloth: "collar", color: "#4f6d9a" },
    { hair: "crop", hc: 2, skin: 2, cloth: "tee", color: "#3f7f74" },
    { hair: "curly", hc: 0, skin: 4, cloth: "hoodie", color: "#5c5f8f" },
    { hair: "spiky", hc: 1, skin: 0, cloth: "sweater", color: "#b5544a", acc: ["glasses"] },
    { hair: "longM", hc: 4, skin: 1, cloth: "tee", color: "#5e7d4a", acc: ["beard"] },
    { hair: "part", hc: 0, skin: 3, cloth: "suit", color: "#33384a", acc: ["tie"], extra: "#c0392b" },
  ],
  female: [
    { hair: "long", hc: 0, skin: 1, cloth: "vneck", color: "#c2627f" },
    { hair: "ponytail", hc: 2, skin: 2, cloth: "tee", color: "#d08a4e", acc: ["pin"], extra: "#f07a8c" },
    { hair: "curlyLong", hc: 0, skin: 4, cloth: "sweater", color: "#8a67b0", acc: ["earrings"] },
    { hair: "bob", hc: 4, skin: 0, cloth: "collar", color: "#4f7fa8", acc: ["freckles"] },
    { hair: "bun", hc: 0, skin: 2, cloth: "hoodie", color: "#5aa58a", acc: ["glasses"] },
    { hair: "wavy", hc: 5, skin: 3, cloth: "dress", color: "#e0a03c", acc: ["headband"], extra: "#e84a5f" },
  ],
};

// Hair and clothes per age, so each age has its own silhouette. 청년 is the look itself.
const STYLES: Record<Exclude<Gender, "other">, Partial<Record<Age, { hair: Hair[]; cloth: Cloth[] }>>> = {
  male: {
    child: { hair: ["bowl", "crop", "curly", "spiky", "bowl", "crop"], cloth: ["overalls", "tee", "overalls", "tee", "overalls", "tee"] },
    teen: { hair: ["undercut", "beanie", "curly", "spiky", "longM", "undercut"], cloth: ["uniform", "hoodie", "hoodie", "uniform", "hoodie", "uniform"] },
    middle: { hair: ["receding", "crop", "crop", "part", "receding", "part"], cloth: ["suit", "collar", "sweater", "collar", "collar", "suit"] },
    senior: { hair: ["bald", "crop", "perm", "receding", "longM", "bald"], cloth: ["cardigan", "collar", "cardigan", "sweater", "cardigan", "suit"] },
  },
  female: {
    child: { hair: ["pigtails", "ponytail", "pigtails", "bob", "pigtails", "wavy"], cloth: ["overalls", "tee", "tee", "overalls", "overalls", "dress"] },
    teen: { hair: ["long", "ponytail", "curlyLong", "bob", "bun", "wavy"], cloth: ["uniform", "hoodie", "hoodie", "uniform", "hoodie", "uniform"] },
    middle: { hair: ["bob", "perm", "perm", "bob", "bun", "longM"], cloth: ["suit", "vneck", "sweater", "collar", "suit", "dress"] },
    senior: { hair: ["bun", "perm", "perm", "bob", "bun", "perm"], cloth: ["cardigan", "cardigan", "sweater", "cardigan", "cardigan", "dress"] },
  },
};

/** 남/여 as emoji: six per gender and age. */
export const PEOPLE: Record<Exclude<Gender, "other">, Record<Age, string[]>> = {
  male: {
    child: ["👦", "👦🏻", "👦🏼", "👦🏽", "👦🏾", "👦🏿"],
    teen: ["👨🏻‍🎓", "👨🏽‍🎓", "👨🏿‍🎓", "👱🏻‍♂️", "👨🏼‍🎤", "👨🏻‍💻"],
    young: ["👨🏻", "👨🏽", "👨🏿", "👨🏻‍🦱", "👨🏼‍🦰", "👨🏽‍🍳"],
    middle: ["🧔🏻", "🧔🏽", "🧔🏿", "👨🏻‍💼", "👨🏽‍🏫", "👨🏼‍🦲"],
    senior: ["👴", "👴🏻", "👴🏽", "👴🏿", "👨🏻‍🦳", "👨🏽‍🦳"],
  },
  female: {
    child: ["👧", "👧🏻", "👧🏼", "👧🏽", "👧🏾", "👧🏿"],
    teen: ["👩🏻‍🎓", "👩🏽‍🎓", "👩🏿‍🎓", "👱🏻‍♀️", "👩🏼‍🎤", "👩🏻‍💻"],
    young: ["👩🏻", "👩🏽", "👩🏿", "👩🏻‍🦱", "👩🏼‍🦰", "👩🏽‍🍳"],
    middle: ["👩🏻‍💼", "👩🏽‍💼", "👩🏿‍💼", "👩🏻‍🏫", "👩🏽‍⚕️", "🧕🏼"],
    senior: ["👵", "👵🏻", "👵🏽", "👵🏿", "👩🏻‍🦳", "👩🏽‍🦳"],
  },
};

/** 존재: the being's strongest trait as a face — 6 per row (기쁨 · 분노 · 슬픔/두려움 · 생각/냉소 · 신비/기묘), 30 in all. */
export const BEINGS = [
  "😀", "😊", "😂", "🥰", "😎", "🤩",
  "😠", "😡", "🤬", "😤", "😈", "👿",
  "😢", "😭", "😱", "😨", "😰", "🥺",
  "🤔", "🧐", "🤨", "😏", "🙄", "😶",
  "😇", "👻", "💀", "🤡", "🤖", "👽",
];
const BEING_BG = [["#fff8d6", "#ffe38a"], ["#ffe1dc", "#ff9f8f"], ["#e0efff", "#9cc4f0"], ["#ecebe6", "#c9c5b8"], ["#efe6ff", "#c2a8f0"]];

function emojiSvg(emoji: string, [c1, c2]: string[]) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><radialGradient id="b" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>`
    + `<circle cx="32" cy="32" r="32" fill="url(#b)"/>`
    + `<text x="32" y="34" font-size="36" text-anchor="middle" dominant-baseline="central" font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">${emoji}</text></svg>`;
}

const f = (n: number) => +n.toFixed(1);
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

export function avatarSvg(id: unknown): string {
  const { g, a, v } = parseAvatarId(id);
  if (g === "other") {
    const row = AGES.findIndex(x => x[0] === a);
    return emojiSvg(BEINGS[row * VARIANTS + v], BEING_BG[row]);
  }
  if (v >= VARIANTS) return emojiSvg(PEOPLE[g][a][v - VARIANTS], ["#ffffff", BG[v - VARIANTS]]);
  const look = LOOKS[g][v];
  const child = a === "child", teen = a === "teen", young = child || teen, senior = a === "senior", middle = a === "middle";
  const acc = new Set(look.acc ?? []);
  if (young) acc.delete("beard");
  if (child) { acc.delete("glasses"); acc.delete("earrings"); }
  if (senior && v % 2 === 0) acc.add("glasses"); // reading glasses
  if (senior || middle) { acc.delete("pin"); acc.delete("headband"); acc.delete("freckles"); }
  if (g === "male" && senior && (v === 1 || v === 5)) acc.add("beard");
  if (g === "female" && (middle || senior)) acc.add("earrings");
  const style = STYLES[g][a];
  const hairStyle = style?.hair[v] ?? look.hair, cloth = style?.cloth[v] ?? look.cloth;
  if (g === "male" && middle && cloth === "suit") acc.add("tie");

  // child: big round low-set head; teen: slim; middle: broad jaw; senior: long, thin and slightly stooped
  const [rx, ry, cy, sw, jaw, chin] = { child: [16.5, 14.8, 31, 14, 0.7, 0.62], teen: [12, 13.2, 28, 18, 0.5, 0.42], young: [12.2, 13.8, 27, 23, 0.55, 0.45], middle: [13.4, 14, 27, 26, 0.85, 0.66], senior: [12.2, 14.6, 30, 21, 0.62, 0.4] }[a];
  const cx = 32;
  const [skin, shade] = SKIN[look.skin];
  const hair = senior ? GRAY[v % 3] : middle ? mix(HAIR[look.hc], "#9a9a9a", 0.25) : HAIR[look.hc];
  const hairDark = mix(hair, "#000000", 0.25);
  const brow = senior ? mix(hair, "#8a8a8a", 0.35) : look.hc === 3 || look.hc === 5 ? "#a87b3c" : hairDark;
  const neckY = cy + ry - 3, sy = cy + ry + 3; // neck top, shoulder top
  const L = f(cx - rx - 0.8), R = f(cx + rx + 0.8), top = f(cy - ry * 1.5);
  const back: string[] = [], front: string[] = [];
  const path = (to: string[], d: string, fill: string, extra = "") => to.push(`<path d="${d}" fill="${fill}"${extra}/>`);
  const circle = (to: string[], x: number, y: number, r: number, fill: string, extra = "") => to.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`);
  const ring = (n: number, from: number, to: number, rr: number, dx: number, dy: number, cr: number, layer: string[]) => {
    for (let i = 0; i < n; i++) {
      const t = (from + ((to - from) * i) / (n - 1)) * Math.PI / 180;
      circle(layer, cx + (rx + dx) * Math.cos(t), cy - 1 + (ry + dy) * Math.sin(t), cr * rr, hair);
    }
  };
  const swept = () => path(front, `M${L} ${cy + 2}C${f(L - 0.5)} ${top} ${f(R + 0.5)} ${top} ${R} ${cy + 2}L${f(cx + rx - 0.8)} ${f(cy - ry * 0.25)}Q${f(cx + rx * 0.2)} ${f(cy - ry * 0.95)} ${f(cx - rx * 0.8)} ${f(cy - ry * 0.12)}Q${f(cx - rx + 0.5)} ${f(cy + 1)} ${f(cx - rx + 0.2)} ${cy + 3}Z`, hair);
  const pulledBack = () => path(front, `M${L} ${cy + 1}C${L} ${top} ${R} ${top} ${R} ${cy + 1}L${f(cx + rx - 0.6)} ${f(cy - ry * 0.3)}Q${cx} ${f(cy - ry * 0.95)} ${f(cx - rx + 0.6)} ${f(cy - ry * 0.3)}Z`, hair);
  const cropCap = (t = cy - ry * 1.38) => path(front, `M${f(L + 0.3)} ${cy - 1}C${f(L + 0.3)} ${f(t)} ${f(R - 0.3)} ${f(t)} ${f(R - 0.3)} ${cy - 1}L${f(cx + rx - 1)} ${f(cy - ry * 0.42)}Q${cx} ${f(cy - ry * 0.78)} ${f(cx - rx + 1)} ${f(cy - ry * 0.42)}Z`, hair);
  const longBack = (len: number) => path(back, `M${f(cx - rx - 3)} ${f(cy - 2)}Q${f(cx - rx - 4)} ${f(cy + ry * (1 + len))} ${f(cx - rx + 2)} ${f(cy + ry * (0.6 + len))}H${f(cx + rx - 2)}Q${f(cx + rx + 4)} ${f(cy + ry * (1 + len))} ${f(cx + rx + 3)} ${f(cy - 2)}Z`, hair);

  switch (hairStyle) {
    case "part":
      path(front, `M${L} ${cy}C${L} ${top} ${R} ${top} ${R} ${cy}L${f(cx + rx - 1.2)} ${f(cy - ry * 0.35)}Q${f(cx + rx * 0.45)} ${f(cy - ry * 0.9)} ${f(cx - rx * 0.25)} ${f(cy - ry * 0.5)}Q${f(cx - rx * 0.75)} ${f(cy - ry * 0.45)} ${f(cx - rx + 1)} ${f(cy - ry * 0.1)}Z`, hair);
      break;
    case "crop":
      cropCap();
      if (child) front.push(`<path d="M${cx} ${f(cy - ry * 1.05)}q-1 -5 3.5 -6M${cx} ${f(cy - ry * 1.05)}q0 -3 -4 -4" stroke="${hair}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`); // cowlick
      break;
    case "bowl":
      path(front, `M${f(L - 1)} ${cy + 1}C${f(L - 1.5)} ${top} ${f(R + 1.5)} ${top} ${f(R + 1)} ${cy + 1}L${f(cx + rx - 1)} ${f(cy - ry * 0.28)}Q${cx} ${f(cy - ry * 0.42)} ${f(cx - rx + 1)} ${f(cy - ry * 0.28)}Z`, hair);
      break;
    case "pigtails":
      for (const s of [-1, 1]) {
        const x = cx + s * (rx + 4.5), y = cy - ry * 0.35;
        if (look.hair === "curlyLong") circle(back, x + s, y - 1, 7, hair);
        else path(back, `M${f(x - s * 4)} ${f(y - 3)}Q${f(x + s * 7)} ${f(y - 3)} ${f(x + s * 4)} ${f(y + 15)}Q${f(x - s * 2)} ${f(y + 11)} ${f(x - s * 4)} ${f(y + 3)}Z`, hair);
        circle(front, x - s * 3.6, y - 1, 2.2, look.extra ?? "#f07a8c");
      }
      swept();
      break;
    case "receding": // high M-shaped hairline
      path(front, `M${L} ${cy + 1}C${f(L - 0.3)} ${f(top + 1)} ${f(R + 0.3)} ${f(top + 1)} ${R} ${cy + 1}L${f(cx + rx - 1.4)} ${f(cy - ry * 0.3)}Q${f(cx + rx * 0.75)} ${f(cy - ry * 0.98)} ${f(cx + rx * 0.4)} ${f(cy - ry * 0.88)}L${cx} ${f(cy - ry * 0.66)}L${f(cx - rx * 0.4)} ${f(cy - ry * 0.88)}Q${f(cx - rx * 0.75)} ${f(cy - ry * 0.98)} ${f(cx - rx + 1.4)} ${f(cy - ry * 0.3)}Z`, hair);
      break;
    case "spiky": {
      const pts: string[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = Math.PI + (Math.PI * i) / 10, r = i % 2 ? 1.28 : 1.06;
        pts.push(`${f(cx + (rx + 0.8) * r * Math.cos(t))} ${f(cy - 1 + ry * r * Math.sin(t))}`);
      }
      path(front, `M${L} ${cy}L${pts.join("L")}L${R} ${cy}L${f(cx + rx - 1)} ${f(cy - ry * 0.4)}Q${cx} ${f(cy - ry * 0.7)} ${f(cx - rx + 1)} ${f(cy - ry * 0.4)}Z`, hair);
      break;
    }
    case "curly": cropCap(cy - ry * 1.3); ring(9, 195, 345, 1, 0.3, 0.6, 3.8, front); break;
    case "perm": cropCap(cy - ry * 1.3); ring(11, 170, 370, 1, 1.2, 0.8, 3.6, front); break;
    case "longM":
      longBack(-0.05);
      path(front, `M${L} ${cy + 2}C${L} ${top} ${R} ${top} ${R} ${cy + 2}Q${f(cx + rx * 0.5)} ${f(cy - ry * 0.7)} ${cx} ${f(cy - ry * 0.82)}Q${f(cx - rx * 0.5)} ${f(cy - ry * 0.7)} ${L} ${cy + 2}Z`, hair);
      break;
    case "long": longBack(g === "female" ? 1.25 : 0.45); swept(); break;
    case "wavy": {
      const y0 = cy - 2, y1 = cy + ry * 2.1, lx = cx - rx - 3, rx2 = cx + rx + 3;
      path(back, `M${f(lx)} ${f(y0)}Q${f(lx - 4)} ${f(y0 + 8)} ${f(lx)} ${f(y0 + 14)}Q${f(lx + 3)} ${f(y0 + 20)} ${f(lx - 2)} ${f(y1)}H${f(rx2 + 2)}Q${f(rx2 - 3)} ${f(y0 + 20)} ${f(rx2)} ${f(y0 + 14)}Q${f(rx2 + 4)} ${f(y0 + 8)} ${f(rx2)} ${f(y0)}Z`, hair);
      swept();
      break;
    }
    case "bob":
      back.push(`<rect x="${f(cx - rx - 3)}" y="${f(cy - ry * 0.4)}" width="${f(2 * rx + 6)}" height="${f(ry * 1.25)}" rx="7" fill="${hair}"/>`);
      path(front, `M${L} ${cy + 2}C${L} ${top} ${R} ${top} ${R} ${cy + 2}L${f(cx + rx - 0.4)} ${f(cy - ry * 0.3)}Q${cx} ${f(cy - ry * 0.2)} ${f(cx - rx + 0.4)} ${f(cy - ry * 0.3)}Z`, hair);
      break;
    case "ponytail":
      path(back, `M${f(cx + rx * 0.4)} ${f(cy - ry * 0.85)}Q${f(cx + rx + 10)} ${f(cy - ry * 0.6)} ${f(cx + rx + 4)} ${f(cy + ry * 0.8)}Q${f(cx + rx + 1)} ${cy} ${f(cx + rx * 0.6)} ${f(cy - ry * 0.4)}Z`, hair);
      pulledBack();
      circle(front, cx + rx * 0.62, cy - ry * 0.78, 2, look.extra ?? "#f07a8c");
      break;
    case "bun":
      circle(back, cx, cy - ry - 2.5, child ? 4.5 : 5.2, hair);
      pulledBack();
      break;
    case "curlyLong":
      back.push(`<ellipse cx="${cx}" cy="${f(cy + 4)}" rx="${f(rx + 6)}" ry="${f(ry + 7)}" fill="${hair}"/>`);
      for (let i = 0; i < 12; i++) {
        const t = ((140 + 260 * i / 11) * Math.PI) / 180;
        circle(back, cx + (rx + 6) * Math.cos(t), cy + 4 + (ry + 7) * Math.sin(t), 4.4, hair);
      }
      pulledBack();
      ring(7, 205, 335, 1, -1.5, -1.2, 3.2, front);
      break;
    case "undercut":
      path(front, `M${f(L + 0.4)} ${cy - 1}C${f(L + 0.4)} ${top} ${R} ${top} ${R} ${cy - 2}L${f(cx + rx - 1)} ${f(cy - ry * 0.45)}Q${f(cx + rx * 0.1)} ${f(cy - ry * 0.6)} ${f(cx - rx * 0.55)} ${f(cy + ry * 0.02)}Q${f(cx - rx * 0.9)} ${f(cy - ry * 0.25)} ${f(cx - rx + 0.6)} ${f(cy - ry * 0.35)}Z`, hair);
      break;
    case "beanie": {
      const hat = look.extra ?? "#d0663f";
      back.push(`<rect x="${f(cx - rx - 1.5)}" y="${f(cy - ry * 0.3)}" width="${f(2 * rx + 3)}" height="${f(ry * 0.9)}" rx="5" fill="${hair}"/>`);
      path(front, `M${f(L - 0.6)} ${f(cy - ry * 0.3)}C${f(L - 0.6)} ${f(cy - ry * 1.7)} ${f(R + 0.6)} ${f(cy - ry * 1.7)} ${f(R + 0.6)} ${f(cy - ry * 0.3)}Z`, hat);
      front.push(`<rect x="${f(L - 1.2)}" y="${f(cy - ry * 0.48)}" width="${f(R - L + 2.4)}" height="5" rx="2.5" fill="${mix(hat, "#000000", 0.18)}"/>`);
      circle(front, cx, cy - ry * 1.32, 3.2, mix(hat, "#ffffff", 0.35));
      break;
    }
    case "bald":
      for (const s of [-1, 1]) path(front, `M${f(cx + s * (rx + 0.8))} ${cy + 1}Q${f(cx + s * (rx + 0.8))} ${f(cy - ry * 0.55)} ${f(cx + s * rx * 0.55)} ${f(cy - ry * 0.75)}Q${f(cx + s * rx * 0.8)} ${f(cy - ry * 0.3)} ${f(cx + s * (rx - 1.5))} ${cy + 1}Z`, hair);
      break;
  }

  const p: string[] = [`<circle cx="32" cy="32" r="32" fill="${BG[v]}"/>`, ...back];

  // body + clothes
  const c = look.color, cDark = mix(c, "#000000", 0.22), body = `M${cx - sw} 66C${cx - sw} ${sy + 6} ${f(cx - sw * 0.55)} ${sy} ${cx} ${sy}C${f(cx + sw * 0.55)} ${sy} ${cx + sw} ${sy + 6} ${cx + sw} 66Z`;
  if (cloth === "hoodie") path(p, `M${cx - 11} ${f(sy + 1)}Q${cx} ${f(sy - 7)} ${cx + 11} ${f(sy + 1)}Z`, cDark);
  path(p, body, c);
  p.push(`<rect x="${cx - 4}" y="${f(neckY)}" width="8" height="${f(sy - neckY + 3)}" rx="3" fill="${skin}"/>`);
  path(p, `M${cx - 4} ${f(neckY + 1)}H${cx + 4}V${f(neckY + 3.5)}Q${cx} ${f(neckY + 5.5)} ${cx - 4} ${f(neckY + 3.5)}Z`, shade);
  switch (cloth) {
    case "tee": p.push(`<path d="M${cx - 5} ${f(sy - 0.3)}Q${cx} ${f(sy + 4)} ${cx + 5} ${f(sy - 0.3)}" stroke="${cDark}" stroke-width="1.6" fill="none"/>`); break;
    case "collar": path(p, `M${cx - 5.5} ${f(sy - 0.8)}L${cx - 1.5} ${f(sy + 4)}L${cx} ${f(sy + 1)}L${cx + 1.5} ${f(sy + 4)}L${cx + 5.5} ${f(sy - 0.8)}Z`, "#ffffff", ` opacity=".9"`); break;
    case "vneck": path(p, `M${cx - 5} ${f(sy - 0.5)}L${cx} ${f(sy + 5)}L${cx + 5} ${f(sy - 0.5)}Z`, skin); break;
    case "sweater":
      path(p, `M${cx - 5} ${f(sy - 0.5)}L${cx} ${f(sy + 5)}L${cx + 5} ${f(sy - 0.5)}Z`, skin);
      p.push(`<path d="M${cx - 5.8} ${f(sy - 0.8)}L${cx} ${f(sy + 6)}L${cx + 5.8} ${f(sy - 0.8)}" stroke="${cDark}" stroke-width="1.8" fill="none" stroke-linejoin="round"/>`);
      break;
    case "hoodie": p.push(`<path d="M${cx - 3} ${f(sy + 1)}v8M${cx + 3} ${f(sy + 1)}v8" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity=".85"/>`); break;
    case "suit":
      path(p, `M${cx - 5} ${f(sy - 0.6)}L${cx} ${f(sy + 12)}L${cx + 5} ${f(sy - 0.6)}Z`, "#f4f4f4");
      p.push(`<path d="M${cx - 5.5} ${f(sy - 0.6)}L${cx - 1} ${f(sy + 12)}M${cx + 5.5} ${f(sy - 0.6)}L${cx + 1} ${f(sy + 12)}" stroke="${mix(c, "#ffffff", 0.25)}" stroke-width="1.4"/>`);
      if (acc.has("tie")) path(p, `M${cx - 1.6} ${f(sy + 1)}H${cx + 1.6}L${cx + 2.2} ${f(sy + 9)}L${cx} ${f(sy + 11.5)}L${cx - 2.2} ${f(sy + 9)}Z`, look.extra ?? "#c0392b");
      break;
    case "overalls":
      path(p, body, "#fff4d8");
      p.push(`<path d="M${cx - 8} ${f(sy)}V66M${cx + 8} ${f(sy)}V66" stroke="${c}" stroke-width="4"/><rect x="${cx - 9}" y="${f(sy + 7)}" width="18" height="20" rx="2" fill="${c}"/>`);
      for (const s of [-1, 1]) circle(p, cx + s * 7.5, sy + 9, 1.3, "#ffd75e");
      break;
    case "uniform": // school blazer
      path(p, body, "#2f3e63");
      path(p, `M${cx - 6} ${f(sy - 0.8)}L${cx} ${f(sy + 13)}L${cx + 6} ${f(sy - 0.8)}Z`, "#ffffff");
      if (g === "female") path(p, `M${cx} ${f(sy + 4)}l-5 -2.6v5.4zl5 -2.6v5.4z`, c);
      else path(p, `M${cx - 1.6} ${f(sy + 2)}H${cx + 1.6}L${cx + 2} ${f(sy + 9)}L${cx} ${f(sy + 11.5)}L${cx - 2} ${f(sy + 9)}Z`, c);
      p.push(`<rect x="${cx + 8}" y="${f(sy + 7)}" width="4" height="4.6" rx="1" fill="#f2c14e"/>`);
      break;
    case "cardigan":
      path(p, `M${cx - 6} ${f(sy - 0.6)}L${cx} ${f(sy + 14)}L${cx + 6} ${f(sy - 0.6)}Z`, "#f3ead9");
      p.push(`<path d="M${cx - 6.4} ${f(sy - 0.6)}L${cx} ${f(sy + 13)}L${cx + 6.4} ${f(sy - 0.6)}M${cx} ${f(sy + 13)}V66" stroke="${cDark}" stroke-width="2" fill="none"/>`);
      break;
    case "dress":
      path(p, `M${cx - 6} ${f(sy - 0.5)}Q${cx} ${f(sy + 6)} ${cx + 6} ${f(sy - 0.5)}Z`, skin);
      for (let i = -2; i <= 2; i++) circle(p, cx + i * 2, sy + 3.4 - Math.abs(i) * 0.9, 0.8, "#fff7e0");
      break;
  }

  // ears + face
  circle(p, cx - rx + 0.3, cy + 2, 2.6, shade);
  circle(p, cx + rx - 0.3, cy + 2, 2.6, shade);
  p.push(`<path d="M${f(cx - rx)} ${cy}C${f(cx - rx)} ${f(cy - ry * 1.33)} ${f(cx + rx)} ${f(cy - ry * 1.33)} ${f(cx + rx)} ${cy}C${f(cx + rx)} ${f(cy + ry * jaw)} ${f(cx + rx * chin)} ${f(cy + ry)} ${cx} ${f(cy + ry)}C${f(cx - rx * chin)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ry * jaw)} ${f(cx - rx)} ${cy}Z" fill="${skin}"/>`, ...front);
  if (acc.has("headband")) p.push(`<path d="M${f(cx - rx + 0.2)} ${f(cy - ry * 0.35)}Q${cx} ${f(cy - ry * 1.25)} ${f(cx + rx - 0.2)} ${f(cy - ry * 0.35)}" stroke="${look.extra ?? "#e84a5f"}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`);
  if (acc.has("pin") && hairStyle !== "ponytail") circle(p, cx + rx * 0.7, cy - ry * 0.7, 2.4, look.extra ?? "#f07a8c");

  if (middle && g === "male") for (const s of [-1, 1]) path(p, `M${f(cx + s * (rx + 0.8))} ${cy + 1}V${f(cy - 5)}L${f(cx + s * (rx - 1.6))} ${f(cy - 4)}V${cy}Z`, "#c9c9c9"); // greying temples

  const ey = f(cy + (child ? 3 : 1.5)), ex = f(rx * 0.42), my = f(cy + ry * 0.52);
  const by = f(ey - (child ? 5.6 : 4.2)), bw = child ? 0.9 : senior ? 2.2 : middle && g === "male" ? 1.8 : 1.3;
  p.push(`<path d="M${f(cx - ex - 2.2)} ${by}q2.2 -1.3 4.4 0M${f(cx + ex - 2.2)} ${by}q2.2 -1.3 4.4 0" stroke="${brow}" stroke-width="${bw}" fill="none" stroke-linecap="round"/>`);
  const erx = child ? 2.3 : teen ? 1.6 : 1.3, ery = child ? 2.9 : teen ? 2 : 1.7;
  for (const s of [-1, 1]) {
    const x = f(cx + s * ex);
    if (senior && v % 3 !== 0) p.push(`<path d="M${f(x - 2.2)} ${f(ey + 0.6)}q2.2 -2.6 4.4 0" stroke="#2a2421" stroke-width="1.4" fill="none" stroke-linecap="round"/>`); // smiling eyes
    else p.push(`<ellipse cx="${x}" cy="${ey}" rx="${erx}" ry="${ery}" fill="#2a2421"/><circle cx="${f(x + 0.6)}" cy="${f(ey - ery * 0.4)}" r="${child ? 0.9 : 0.45}" fill="#fff"/>`);
  }
  p.push(`<path d="M${cx} ${f(ey + 2.6)}q1.1 2 -.7 2.6" stroke="${shade}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);
  if (young || g === "female") for (const s of [-1, 1]) p.push(`<ellipse cx="${f(cx + s * rx * 0.62)}" cy="${f(ey + 4)}" rx="${child ? 3 : 2.2}" ry="${child ? 2 : 1.4}" fill="#f28b82" opacity="${child ? 0.6 : 0.35}"/>`);
  if (teen && v % 3 === 0) for (const [dx, dy] of [[-5.8, 5], [-4.2, 6.4], [6, 5.6]]) circle(p, cx + dx, ey + dy, 0.6, "#d9604f", ` opacity=".75"`); // acne
  if (teen && v === 4) p.push(`<rect x="${f(cx + 4)}" y="${f(ey + 3.6)}" width="5.4" height="2.2" rx="1" fill="#f7dfb8" stroke="#d9a878" stroke-width=".4" transform="rotate(-18 ${cx + 6.7} ${f(ey + 4.7)})"/>`); // plaster
  if (acc.has("freckles")) for (const s of [-1, 1]) for (const [dx, dy] of [[0, 0], [1.6, 0.8], [-1.4, 1]]) circle(p, cx + s * (rx * 0.55 + dx), ey + 3.4 + dy, 0.45, shade);

  // beard (before the mouth so the mouth stays visible)
  if (acc.has("beard") || (g === "male" && middle && v === 2))
    path(p, `M${f(cx - rx + 0.8)} ${f(cy + 1)}Q${f(cx - rx + 1)} ${f(cy + ry + 1.5)} ${cx} ${f(cy + ry + 2)}Q${f(cx + rx - 1)} ${f(cy + ry + 1.5)} ${f(cx + rx - 0.8)} ${f(cy + 1)}Q${f(cx + rx * 0.5)} ${f(my - 1)} ${cx} ${f(my - 2.5)}Q${f(cx - rx * 0.5)} ${f(my - 1)} ${f(cx - rx + 0.8)} ${f(cy + 1)}Z`, hair);
  const smile = v % 3 === 2 || child, lip = g === "female" && middle ? "#c0394b" : "#8a3b33";
  if (smile) path(p, `M${cx - 3.4} ${my}Q${cx} ${f(my + (child ? 6.5 : 4.2))} ${cx + 3.4} ${my}Z`, lip);
  if (child) p.push(`<rect x="${v % 2 ? cx - 1.9 : cx + 0.2}" y="${my}" width="1.7" height="1.6" fill="#fff"/>`); // one front tooth
  if (!smile) p.push(`<path d="M${cx - 3.2} ${my}Q${cx} ${f(my + 2.6)} ${cx + 3.2} ${my}" stroke="${lip}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`);
  if (g === "male" && (middle || senior) && (v === 0 || v === 3))
    p.push(`<path d="M${cx - 4.5} ${f(my - 1.2)}Q${cx} ${f(my - 3.6)} ${cx + 4.5} ${f(my - 1.2)}" stroke="${hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`);
  // wrinkles: middle gets smile lines and tired eyes; senior adds forehead lines and crow's feet
  const line = (d: string, w: number, o: number) => p.push(`<path d="${d}" stroke="${mix(shade, "#5a3020", 0.25)}" stroke-width="${w}" fill="none" stroke-linecap="round" opacity="${o}"/>`);
  if (middle || senior) {
    line(`M${f(cx - ex - 1.2)} ${f(my - 3.4)}q-2 1.8 -1.2 4.4M${f(cx + ex + 1.2)} ${f(my - 3.4)}q2 1.8 1.2 4.4`, senior ? 1.1 : 0.9, 0.8);
    line(`M${f(cx - ex - 1.8)} ${f(ey + 3)}q1.8 1 3.6 0M${f(cx + ex - 1.8)} ${f(ey + 3)}q1.8 1 3.6 0`, 0.7, senior ? 0.8 : 0.6);
  }
  if (senior) {
    if (hairStyle !== "bob") line(`M${cx - 5} ${f(cy - ry * 0.52)}q5 -1.2 10 0M${cx - 3.6} ${f(cy - ry * 0.66)}q3.6 -1 7.2 0`, 0.8, 0.8);
    for (const s of [-1, 1]) line(`M${f(cx + s * (ex + 3.6))} ${f(ey - 0.6)}l${s * 2} -1.2M${f(cx + s * (ex + 3.6))} ${f(ey + 0.6)}l${s * 2} .8`, 0.7, 0.8);
  }
  if (acc.has("glasses")) {
    const round = v % 2 === 0;
    p.push(`<g stroke="#3f3f3f" stroke-width="1.1" fill="#ffffff" fill-opacity=".15">${[-1, 1].map(s => round
      ? `<circle cx="${f(cx + s * ex)}" cy="${ey}" r="3.5"/>`
      : `<rect x="${f(cx + s * ex - 3.5)}" y="${f(ey - 2.8)}" width="7" height="5.6" rx="2"/>`).join("")}<path d="M${f(cx - ex + 3.5)} ${ey}H${f(cx + ex - 3.5)}" fill="none"/></g>`);
  }
  if (acc.has("earrings")) for (const s of [-1, 1]) circle(p, cx + s * (rx - 0.3), cy + 5.6, 1.3, "#f2c14e");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#c)">${p.join("")}</g></svg>`;
}

export const avatarUri = (id: unknown) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(avatarSvg(id));
