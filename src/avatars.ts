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

// Per variant: background, skin [base, shade], hair by age group, clothes by gender.
const BG = ["#dbe7f5", "#f6e2d6", "#e0efdc"];
const SKIN = [["#f7d7bc", "#e9bc98"], ["#e2ac7f", "#c88f62"], ["#9c6845", "#7e5034"]];
const HAIR = {
  young: ["#2e2420", "#7b4b2a", "#d1a560"],
  middle: ["#4b4440", "#6a5240", "#a58a5e"],
  senior: ["#d9d9d9", "#c2c2c2", "#efefef"],
};
const CLOTH = { male: ["#4f6d9a", "#3f7f74", "#5c5f8f"], female: ["#c2627f", "#d08a4e", "#8a67b0"], other: ["#5f9e86", "#c7a24a", "#6d8fb5"] };

const f = (n: number) => +n.toFixed(1);

export function avatarSvg(id: unknown): string {
  const { g, a, v } = parseAvatarId(id);
  const child = a === "child", teen = a === "teen", senior = a === "senior";
  const rx = child ? 13.5 : teen ? 12.6 : 12.2, ry = child ? 13.5 : teen ? 13.6 : 13.8;
  const cx = 32, cy = child ? 29 : 27;
  const [skin, shade] = SKIN[v];
  const hair = (senior ? HAIR.senior : a === "middle" ? HAIR.middle : HAIR.young)[v];
  const brow = senior ? "#9a9a9a" : hair === "#d1a560" ? "#a87b3c" : hair;
  const cloth = CLOTH[g][v];
  const sw = child ? 17 : teen ? 20 : 23; // shoulder half-width
  const neckY = cy + ry - 3, sy = cy + ry + 3; // neck top, shoulder top
  const p: string[] = [`<circle cx="32" cy="32" r="32" fill="${BG[v]}"/>`];
  const path = (d: string, fill: string, extra = "") => p.push(`<path d="${d}" fill="${fill}"${extra}/>`);

  // long hair falls behind the shoulders
  const long = g === "female" && !senior ? (v === 2 ? 0.55 : 1.25) : g === "other" && v !== 1 ? 0.45 : 0;
  if (long) path(`M${f(cx - rx - 3)} ${f(cy - 2)}Q${f(cx - rx - 4)} ${f(cy + ry * (1 + long))} ${f(cx - rx + 2)} ${f(cy + ry * (0.6 + long))}H${f(cx + rx - 2)}Q${f(cx + rx + 4)} ${f(cy + ry * (1 + long))} ${f(cx + rx + 3)} ${f(cy - 2)}Z`, hair);

  // body, neck, collar
  path(`M${cx - sw} 66C${cx - sw} ${sy + 6} ${f(cx - sw * 0.55)} ${sy} ${cx} ${sy}C${f(cx + sw * 0.55)} ${sy} ${cx + sw} ${sy + 6} ${cx + sw} 66Z`, cloth);
  p.push(`<rect x="${cx - 4}" y="${f(neckY)}" width="8" height="${f(sy - neckY + 3)}" rx="3" fill="${skin}"/>`);
  path(`M${cx - 4} ${f(neckY + 1)}H${cx + 4}V${f(neckY + 3.5)}Q${cx} ${f(neckY + 5.5)} ${cx - 4} ${f(neckY + 3.5)}Z`, shade);
  if (g === "female") path(`M${cx - 5} ${f(sy - 0.5)}L${cx} ${f(sy + 5)}L${cx + 5} ${f(sy - 0.5)}Z`, skin);
  else path(`M${cx - 5.5} ${f(sy - 0.8)}L${cx - 1.5} ${f(sy + 4)}L${cx} ${f(sy + 1)}L${cx + 1.5} ${f(sy + 4)}L${cx + 5.5} ${f(sy - 0.8)}Z`, "#ffffff", ` opacity=".85"`);

  // ears + face
  p.push(`<circle cx="${f(cx - rx + 0.3)}" cy="${cy + 2}" r="2.6" fill="${shade}"/><circle cx="${f(cx + rx - 0.3)}" cy="${cy + 2}" r="2.6" fill="${shade}"/>`);
  p.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${skin}"/>`);

  // hair on top
  const top = f(cy - ry * 1.5), L = f(cx - rx - 0.8), R = f(cx + rx + 0.8);
  if (g === "male" && senior && v === 0) { // bald with side hair
    path(`M${L} ${cy + 1}Q${L} ${f(cy - ry * 0.55)} ${f(cx - rx * 0.55)} ${f(cy - ry * 0.75)}Q${f(cx - rx * 0.8)} ${f(cy - ry * 0.3)} ${f(cx - rx + 1.5)} ${cy + 1}Z`, hair);
    path(`M${R} ${cy + 1}Q${R} ${f(cy - ry * 0.55)} ${f(cx + rx * 0.55)} ${f(cy - ry * 0.75)}Q${f(cx + rx * 0.8)} ${f(cy - ry * 0.3)} ${f(cx + rx - 1.5)} ${cy + 1}Z`, hair);
  } else if (g === "male") { // short with a side part
    const fringe = v === 1 ? 0.62 : 0.5;
    path(`M${L} ${cy}C${L} ${top} ${R} ${top} ${R} ${cy}L${f(cx + rx - 1.2)} ${f(cy - ry * 0.35)}Q${f(cx + rx * 0.45)} ${f(cy - ry * 0.9)} ${f(cx - rx * 0.25)} ${f(cy - ry * fringe)}Q${f(cx - rx * 0.75)} ${f(cy - ry * 0.45)} ${f(cx - rx + 1)} ${f(cy - ry * 0.1)}Z`, hair);
  } else { // swept fringe (female / other)
    path(`M${L} ${cy + 2}C${f(L - 0.5)} ${top} ${f(R + 0.5)} ${top} ${R} ${cy + 2}L${f(cx + rx - 0.8)} ${f(cy - ry * 0.25)}Q${f(cx + rx * 0.2)} ${f(cy - ry * 0.95)} ${f(cx - rx * 0.8)} ${f(cy - ry * 0.12)}Q${f(cx - rx + 0.5)} ${f(cy + 1)} ${f(cx - rx + 0.2)} ${cy + 3}Z`, hair);
    if (g === "female" && senior) p.push(`<circle cx="${cx}" cy="${f(cy - ry - 2.5)}" r="5" fill="${hair}"/>`); // bun
    if (g === "female" && !senior && v === 1) p.push(`<circle cx="${f(cx + rx * 0.7)}" cy="${f(cy - ry * 0.7)}" r="2.4" fill="#f07a8c"/>`); // hair pin
  }

  // face details
  const ey = f(cy + 1.5), ex = f(rx * 0.42), my = f(cy + ry * 0.52);
  p.push(`<path d="M${f(cx - ex - 2.2)} ${f(ey - 4.2)}q2.2 -1.3 4.4 0M${f(cx + ex - 2.2)} ${f(ey - 4.2)}q2.2 -1.3 4.4 0" stroke="${brow}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`);
  const erx = child ? 1.6 : 1.3, ery = child ? 2 : 1.7;
  for (const s of [-1, 1]) p.push(`<ellipse cx="${f(cx + s * ex)}" cy="${ey}" rx="${erx}" ry="${ery}" fill="#2a2421"/><circle cx="${f(cx + s * ex + 0.5)}" cy="${f(ey - 0.6)}" r=".45" fill="#fff"/>`);
  p.push(`<path d="M${cx} ${f(ey + 2.6)}q1.1 2 -.7 2.6" stroke="${shade}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);
  if (child || teen || g === "female") for (const s of [-1, 1]) p.push(`<ellipse cx="${f(cx + s * rx * 0.62)}" cy="${f(ey + 4)}" rx="2.2" ry="1.4" fill="#f28b82" opacity=".35"/>`);
  if (v === 2) path(`M${cx - 3.4} ${my}Q${cx} ${f(my + 4.2)} ${cx + 3.4} ${my}Z`, "#8a3b33");
  else p.push(`<path d="M${cx - 3.2} ${my}Q${cx} ${f(my + 2.6)} ${cx + 3.2} ${my}" stroke="#8a3b33" stroke-width="1.3" fill="none" stroke-linecap="round"/>`);

  // age cues
  if (g === "male" && (a === "middle" || senior) && v !== 2)
    p.push(`<path d="M${cx - 4.5} ${f(my - 1.2)}Q${cx} ${f(my - 3.6)} ${cx + 4.5} ${f(my - 1.2)}" stroke="${hair}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`);
  if (a === "middle" || senior)
    p.push(`<path d="M${f(cx - ex - 3)} ${f(my - 3)}q-.6 1.8 .6 3M${f(cx + ex + 3)} ${f(my - 3)}q.6 1.8 -.6 3" stroke="${shade}" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".7"/>`);
  if ((senior && v !== 1) || (a === "middle" && v === 1))
    p.push(`<g stroke="#4a4a4a" stroke-width="1.1" fill="#ffffff" fill-opacity=".15"><rect x="${f(cx - ex - 3.4)}" y="${f(ey - 2.8)}" width="6.8" height="5.6" rx="2.2"/><rect x="${f(cx + ex - 3.4)}" y="${f(ey - 2.8)}" width="6.8" height="5.6" rx="2.2"/><path d="M${f(cx - ex + 3.4)} ${ey}H${f(cx + ex - 3.4)}" fill="none"/></g>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#c)">${p.join("")}</g></svg>`;
}

export const avatarUri = (id: unknown) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(avatarSvg(id));
