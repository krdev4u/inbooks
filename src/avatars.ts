// Built-in avatars, drawn in code (own work, no third-party license). id: "builtin:<gender>-<age>-0<variant>"

export const GENDERS = [["male", "남"], ["female", "여"], ["other", "기타"]] as const;
export const AGES = [["child", "어린이"], ["teen", "청소년"], ["young", "청년"], ["middle", "중년"], ["senior", "노년"]] as const;
export type Gender = (typeof GENDERS)[number][0];
export type Age = (typeof AGES)[number][0];
export const VARIANTS = 3;

export const avatarId = (g: Gender, a: Age, v: number) => `builtin:${g}-${a}-0${v + 1}`;

export function parseAvatarId(id: unknown): { g: Gender; a: Age; v: number } {
  const m = typeof id === "string" ? id.match(/^builtin:(\w+)-(\w+)-0(\d)$/) : null;
  const g = GENDERS.find(x => x[0] === m?.[1])?.[0] ?? "other";
  const a = AGES.find(x => x[0] === m?.[2])?.[0] ?? "young";
  const v = m ? Math.min(Math.max(Number(m[3]) - 1, 0), VARIANTS - 1) : 0;
  return { g, a, v };
}

const BG = ["#cfe3f7", "#f7dccf", "#d8f0d2"];
const SKIN = ["#f5d0a9", "#e0ac69", "#8d5524"];
const HAIR = ["#2b1d14", "#7a4a24", "#c9a15b"];
const GRAY = ["#d6d6d6", "#bcbcbc", "#ececec"];
const MID = ["#4a4a4a", "#5e4632", "#a08455"]; // slightly graying
const SHIRT = { male: "#4a6fa5", female: "#c0587a", other: "#5aa58a" };

export function avatarSvg(id: unknown): string {
  const { g, a, v } = parseAvatarId(id);
  const small = a === "child" || a === "teen";
  const r = a === "child" ? 15 : small ? 14 : 13;
  const cx = 32, cy = a === "child" ? 30 : 28;
  const hair = a === "senior" ? GRAY[v] : a === "middle" ? MID[v] : HAIR[v];
  const skin = SKIN[v];
  const sw = a === "child" ? 15 : 20; // shoulder half-width
  const p: string[] = [];

  p.push(`<circle cx="32" cy="32" r="32" fill="${BG[v]}"/>`);
  p.push(`<path d="M${32 - sw} 66 Q${32 - sw} ${cy + r + 4} 32 ${cy + r + 4} Q${32 + sw} ${cy + r + 4} ${32 + sw} 66Z" fill="${SHIRT[g]}"/>`);
  p.push(`<rect x="28" y="${cy + r - 4}" width="8" height="8" fill="${skin}"/>`);

  // hair behind the head
  const longHair = g === "female" || (g === "other" && v !== 1);
  if (longHair) {
    const len = g === "female" ? (v === 2 ? r * 1.1 : r * 1.8) : r * 1.2;
    p.push(`<rect x="${cx - r - 2}" y="${cy - r * 0.5}" width="${2 * r + 4}" height="${len}" rx="7" fill="${hair}"/>`);
  }
  if (!(g === "male" && a === "senior" && v === 0)) // bald grandpa
    p.push(`<ellipse cx="${cx}" cy="${cy - r * 0.3}" rx="${r + 1.5}" ry="${r * 0.85}" fill="${hair}"/>`);

  p.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${skin}"/>`);

  // fringe over the forehead
  const fy = cy - r * (g === "male" ? 0.35 : 0.2);
  if (!(g === "male" && a === "senior" && v === 0))
    p.push(`<path d="M${cx - r} ${fy} A${r} ${r} 0 0 1 ${cx + r} ${fy} Q${cx + r * 0.3} ${cy - r * 0.55} ${cx - r} ${fy}Z" fill="${hair}"/>`);
  if (g === "female" && a !== "senior" && v === 1) // ponytail bow
    p.push(`<circle cx="${cx + r * 0.75}" cy="${cy - r * 0.8}" r="3" fill="#e84a5f"/>`);

  // face
  const er = a === "child" ? 2 : 1.6;
  const ey = cy + 1;
  p.push(`<circle cx="${cx - r * 0.38}" cy="${ey}" r="${er}" fill="#2d2d2d"/><circle cx="${cx + r * 0.38}" cy="${ey}" r="${er}" fill="#2d2d2d"/>`);
  if (small || g === "female")
    p.push(`<circle cx="${cx - r * 0.6}" cy="${ey + 4}" r="2.2" fill="#ff8a8a" opacity=".4"/><circle cx="${cx + r * 0.6}" cy="${ey + 4}" r="2.2" fill="#ff8a8a" opacity=".4"/>`);
  const my = cy + r * 0.45;
  p.push(`<path d="M${cx - 4} ${my} Q${cx} ${my + (v === 2 ? 2 : 3.5)} ${cx + 4} ${my}" stroke="#7a3b2e" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);

  if (g === "male" && (a === "middle" || a === "senior") && v !== 2) // mustache
    p.push(`<path d="M${cx - 5} ${my - 0.5} Q${cx} ${my - 3.5} ${cx + 5} ${my - 0.5}" stroke="${hair}" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  if (a === "senior" && v !== 1 || a === "middle" && v === 1) { // glasses
    const gx = r * 0.38;
    p.push(`<g stroke="#444" stroke-width="1" fill="none"><circle cx="${cx - gx}" cy="${ey}" r="3.6"/><circle cx="${cx + gx}" cy="${ey}" r="3.6"/><path d="M${cx - gx + 3.6} ${ey}H${cx + gx - 3.6}"/></g>`);
  }
  if (a === "middle" || a === "senior") // smile lines
    p.push(`<path d="M${cx - 7} ${my - 3} q-1 3 1 5 M${cx + 7} ${my - 3} q1 3 -1 5" stroke="#00000030" stroke-width="1" fill="none"/>`);
  if (a === "senior") // forehead wrinkle
    p.push(`<path d="M${cx - 4} ${cy - r * 0.55}h8" stroke="#00000030" stroke-width="1"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#c)">${p.join("")}</g></svg>`;
}

export const avatarUri = (id: unknown) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(avatarSvg(id));
