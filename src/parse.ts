// Pure parsing/formatting of a book note (no obsidian import, so it is testable in node).
//
// A book is one markdown note:
//   ---frontmatter---
//   ```inbooks```            dashboard
//   ## 줄거리 / ## 인물 / ## 관계 / ## 사건 / ## 명문장 / ## 서평      (or the English headings in NOTE_TEXT)
// Every list item keeps its raw text so edits replace exactly that text and nothing else.

import { Key, Lang, tr, uiLang } from "./i18n";

export const SECTIONS = ["줄거리", "인물", "관계", "사건", "명문장", "서평"] as const;
export type Section = (typeof SECTIONS)[number];

/** Words written into notes. This is the file format: changing one makes existing notes unreadable. The code names sections in Korean. */
const NOTE_TEXT: Record<Lang, Record<Section | "people" | "thought", string>> = {
  ko: { 줄거리: "줄거리", 인물: "인물", 관계: "관계", 사건: "사건", 명문장: "명문장", 서평: "서평", people: "인물", thought: "내 생각" },
  en: { 줄거리: "Plot", 인물: "Characters", 관계: "Relationships", 사건: "Events", 명문장: "Quotes", 서평: "Review", people: "Characters", thought: "My thoughts" },
};
export const heading = (name: Section, lang: Lang) => NOTE_TEXT[lang][name];

export interface Item { raw: string }
export interface Character extends Item { name: string; aliases: string[]; /** "INTJ" … or "" */ mbti: string; firstPage: string; summary: string; avatar: string }
export interface Relation extends Item { a: string; b: string; type: string; note: string; /** one-way: a → b */ dir: boolean }
export interface BookEvent extends Item { loc: string; key: boolean; title: string; desc: string; people: string[] }
export interface Quote extends Item { text: string; page: string; speaker: string; thought: string }
export interface Parsed<T> { items: T[]; skipped: number }

/** `label` (Korean) and `en` are also what is written into notes. */
export const REL_TYPES: Record<string, { label: Key; en: string; color: string }> = {
  family: { label: "가족", en: "Family", color: "#e67e22" },
  lover: { label: "연인/배우자", en: "Lover/spouse", color: "#e84393" },
  friend: { label: "친구", en: "Friend", color: "#27ae60" },
  colleague: { label: "동료", en: "Colleague", color: "#2980b9" },
  master: { label: "주종", en: "Master/servant", color: "#8e44ad" },
  rival: { label: "라이벌", en: "Rival", color: "#d4ac0d" },
  enemy: { label: "적대", en: "Enemy", color: "#c0392b" },
  other: { label: "기타", en: "Other", color: "#7f8c8d" },
};

/** Not allowed in a book title (it becomes a file name). */
export const BAD_FILE = /[\\/:*?"<>|#^[\]]/;
/** Not allowed in a character name (would break the 인물/관계/사건 line formats). */
export const BAD_NAME = /[\\/:*?"<>|#^[\]()↔→←,%]/;

const LINK = /\[\[([^\]|#]+)[^\]]*\]\]/g;
export const linksIn = (s: string) => [...s.matchAll(LINK)].map(m => m[1].trim());
export const oneLine = (s: string) => s.replace(/\s*\r?\n\s*/g, " ").trim();

/** First number in a location like "p.85" or "3장"; unknown locations sort last. */
export function pageNum(loc: string): number {
  const m = loc.match(/\d+/);
  return m ? Number(m[0]) : Infinity;
}
/** Story order: every number counts ("1부 2장" < "1부 10장"); locations without a number come last. */
export function compareLoc(a: string, b: string): number {
  const x = (a.match(/\d+/g) ?? []).map(Number), y = (b.match(/\d+/g) ?? []).map(Number);
  if (!x.length || !y.length) return Number(!x.length) - Number(!y.length);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d) return d;
  }
  return 0;
}
/** "85" -> "p.85"; anything else (e.g. "3장") is kept as typed. */
export const normLoc = (loc: string) => (/^\d+$/.test(loc.trim()) ? `p.${loc.trim()}` : oneLine(loc));

// ── sections ─────────────────────────────────────────

const lines = (md: string) => md.split(/\r?\n/);

/** Texts of all "## x" headings outside code fences. */
function headings(ls: string[]): string[] {
  let fence = false;
  return ls.flatMap(l => {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    const h = fence ? null : l.match(/^##\s+(.+?)\s*$/);
    return h ? [h[1]] : [];
  });
}

/**
 * The language a note is written in: the one with more section headings (Korean on a tie), or the UI language if it has none.
 * Only that language's headings are sections, so a hand-written "## Review" in a Korean note stays the user's own.
 */
export function noteLang(md: string | string[]): Lang {
  const found = headings(typeof md === "string" ? lines(md) : md);
  const count = (lang: Lang) => SECTIONS.filter(s => found.includes(heading(s, lang))).length;
  const ko = count("ko"), en = count("en");
  return ko || en ? (en > ko ? "en" : "ko") : uiLang();
}

/** [start, end) line range of a section's content (after its heading), or null. Headings inside code fences don't count. */
function sectionRange(ls: string[], section: Section): [number, number] | null {
  const name = heading(section, noteLang(ls));
  let fence = false, start = -1;
  for (let i = 0; i < ls.length; i++) {
    if (/^\s*(```|~~~)/.test(ls[i])) fence = !fence;
    if (fence) continue;
    const h = ls[i].match(/^##\s+(.+?)\s*$/);
    if (!h) continue;
    if (start >= 0) return [start, i];
    if (h[1] === name) start = i + 1;
  }
  return start >= 0 ? [start, ls.length] : null;
}

export function getSection(md: string, name: Section): string {
  const ls = lines(md), r = sectionRange(ls, name);
  return r ? ls.slice(r[0], r[1]).join("\n").trim() : "";
}

/** Make sure `## name` exists (inserted in SECTIONS order) and return the lines plus its range. */
function ensureSection(md: string, name: Section): { ls: string[]; r: [number, number] } {
  let ls = lines(md);
  let r = sectionRange(ls, name);
  if (r) return { ls, r };
  const later = SECTIONS.slice(SECTIONS.indexOf(name) + 1).map(n => sectionRange(ls, n)).find(Boolean);
  const at = later ? later[0] - 1 : ls.length;
  const before = ls.slice(0, at), after = ls.slice(at);
  while (before.length && !before[before.length - 1].trim()) before.pop();
  ls = [...before, "", `## ${heading(name, noteLang(ls))}`, "", ...after];
  r = sectionRange(ls, name)!;
  return { ls, r };
}

/** Put `body` back as the section content: one blank line after the heading and before the next one; only the section's own blank runs are collapsed. */
function rebuild(ls: string[], r: [number, number], body: string[]): string {
  const out: string[] = [];
  for (const l of body) if (l.trim() || (out.length && out[out.length - 1].trim())) out.push(l);
  while (out.length && !out[out.length - 1].trim()) out.pop();
  const after = ls.slice(r[1]);
  const res = [...ls.slice(0, r[0]), ""];
  if (out.length) res.push(...out, "");
  return [...res, ...after].join("\n");
}

/** "## x" typed inside free text would start a new section and hide everything below it, so it becomes "### x". */
function demote(text: string): string {
  let fence = false;
  return lines(text).map(l => {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    return fence ? l : l.replace(/^##(?=\s)/, "###");
  }).join("\n");
}

export function setSection(md: string, name: Section, content: string): string {
  const { ls, r } = ensureSection(md, name);
  return rebuild(ls, r, content.trim() ? lines(demote(content.trim())) : []);
}

/** setSection for text typed in a modal that showed `opened`. Null if the section changed meanwhile; throws if the text would swallow other sections. */
export function saveText(md: string, name: Section, text: string, opened: string): string | null {
  if (getSection(md, name) !== opened.trim()) return null;
  const out = setSection(md, name, text), squash = (s: string) => s.replace(/\s+/g, "");
  if (squash(getSection(out, name)) !== squash(demote(text)) || SECTIONS.some(s => s !== name && getSection(md, s) !== getSection(out, s)))
    throw new Error(tr("이대로 저장하면 다른 내용이 가려집니다. 코드 블록(```)이 닫혔는지 확인하세요."));
  return out;
}

/** Line numbers of "## x" headings typed by hand between the plot and the next InBooks section: their text is not shown as plot. */
function plotStrays(ls: string[]): number[] {
  const r = sectionRange(ls, "줄거리"), found: number[] = [];
  if (!r) return found;
  const lang = noteLang(ls);
  let fence = false;
  for (let i = r[1]; i < ls.length; i++) {
    if (/^\s*(```|~~~)/.test(ls[i])) fence = !fence;
    const h = fence ? null : ls[i].match(/^##\s+(.+?)\s*$/);
    if (h && SECTIONS.some(s => heading(s, lang) === h[1])) break;
    if (h) found.push(i);
  }
  return found;
}
export const strayHeadings = (md: string) => { const ls = lines(md); return plotStrays(ls).map(i => ls[i].replace(/^##\s+/, "").trim()); };
/** Makes those headings "### x", so the text under them becomes part of the plot. */
export function absorbStrays(md: string): string {
  const ls = lines(md);
  for (const i of plotStrays(ls)) ls[i] = `#${ls[i]}`;
  return ls.join("\n");
}

/** `raw` if it reads back as `want`; otherwise throws, so nothing is saved that the dashboard could not show. */
function readable<T extends Item>(raw: string, parse: (s: string) => Parsed<T>, want: Omit<T, "raw">, labels: Partial<Record<keyof T, Key>>): string {
  const { items, skipped } = parse(raw);
  const got = items.length === 1 && !skipped ? items[0] : null;
  const keys = Object.keys(labels) as (keyof T)[];
  const bad = keys.filter(k => !got || JSON.stringify(got[k]) !== JSON.stringify((want as T)[k]));
  if (bad.length) throw new Error(tr("저장하면 다시 읽을 수 없는 기호가 있습니다. 확인할 칸: {0}", bad.map(k => tr(labels[k]!)).join(", ")));
  return raw;
}

export function appendItem(md: string, name: Section, raw: string, blankBetween = false): string {
  const { ls, r } = ensureSection(md, name);
  const body = ls.slice(r[0], r[1]);
  while (body.length && !body[body.length - 1].trim()) body.pop();
  while (body.length && !body[0].trim()) body.shift();
  if (body.length && blankBetween) body.push("");
  body.push(...lines(raw));
  return rebuild(ls, r, body);
}

/** Replace (or delete with null) the exact raw text of one item in a section. Returns null if it is no longer there. */
export function replaceItem(md: string, name: Section, raw: string, next: string | null): string | null {
  const ls = lines(md), r = sectionRange(ls, name);
  if (!r) return null;
  const want = lines(raw), body = ls.slice(r[0], r[1]);
  const at = body.findIndex((_, i) => want.every((w, j) => body[i + j] === w));
  if (at < 0) return null;
  let n = want.length;
  if (next === null && !body[at + n]?.trim() && (at === 0 || !body[at - 1]?.trim())) n++; // don't leave a double blank line
  body.splice(at, n, ...(next === null ? [] : lines(next)));
  return rebuild(ls, r, body);
}

// ── 인물 ─────────────────────────────────────────────
export const MBTI = ["ISTJ", "ISFJ", "INFJ", "INTJ", "ISTP", "ISFP", "INFP", "INTP", "ESTP", "ESFP", "ENFP", "ENTP", "ESTJ", "ESFJ", "ENFJ", "ENTJ"];
// - **한서윤** (서윤, 윤) INFJ p.3 — 소개 %%female-young-01%%
const CHAR = /^\s*[-*]\s+\*\*(.+?)\*\*\s*(?:\(((?:[^()]|\([^()]*\))*)\))?\s*(?:([EI][NS][TF][JP])\b)?\s*(?:p\.\s*(.+?))?\s*(?:—\s*(.*?))?\s*(?:%%\s*([\w-]+)\s*%%)?\s*$/i;

export function parseCharacters(section: string): Parsed<Character> {
  const items: Character[] = [];
  let skipped = 0;
  for (const line of lines(section)) {
    if (!/^\s*[-*]\s+/.test(line)) continue;
    const m = line.match(CHAR);
    if (!m) { skipped++; continue; }
    items.push({
      raw: line, name: m[1].trim(), aliases: (m[2] ?? "").split(",").map(s => s.trim()).filter(Boolean),
      mbti: (m[3] ?? "").toUpperCase(), firstPage: m[4] ?? "", summary: (m[5] ?? "").trim(), avatar: m[6] ? `builtin:${m[6]}` : "",
    });
  }
  return { items, skipped };
}

export function formatCharacter(c: Omit<Character, "raw">): string {
  const parts = [`- **${c.name}**`];
  if (c.aliases.length) parts.push(`(${c.aliases.join(", ")})`);
  if (c.mbti) parts.push(c.mbti);
  if (c.firstPage) parts.push(`p.${oneLine(c.firstPage).replace(/^p\.\s*/, "")}`);
  if (c.summary) parts.push(`— ${oneLine(c.summary).replace(/%%/g, "")}`);
  if (c.avatar) parts.push(`%%${c.avatar.replace(/^builtin:/, "")}%%`);
  return parts.join(" ");
}

/** formatCharacter for user input: throws if it would not read back the same. */
export function encodeCharacter(c: Omit<Character, "raw">): string {
  const want = { ...c, firstPage: oneLine(c.firstPage).replace(/^p\.\s*/, ""), summary: oneLine(c.summary).replace(/%%/g, "").trim() };
  return readable(formatCharacter(want), parseCharacters, want, { name: "이름", aliases: "별칭", firstPage: "첫 등장 페이지", summary: "한 줄 소개" });
}

// ── 관계 ─────────────────────────────────────────────
// - 한서윤 ↔ 강도윤: 연인/배우자 (첫사랑)      one-way: - 강도윤 → 정옥: 기타 (짝사랑)
const REL = /^\s*[-*]\s+(.+?)\s*([↔→←])\s*(.+?)\s*:\s*([^(]+?)\s*(?:\((.*)\))?\s*$/;

export function parseRelations(section: string): Parsed<Relation> {
  const items: Relation[] = [];
  let skipped = 0;
  for (const line of lines(section)) {
    if (!/^\s*[-*]\s+/.test(line)) continue;
    const m = line.match(REL);
    if (!m) { skipped++; continue; }
    const type = Object.keys(REL_TYPES).find(k => [REL_TYPES[k].label.toLowerCase(), REL_TYPES[k].en.toLowerCase()].includes(m[4].trim().toLowerCase())) ?? "other";
    const [a, b] = m[2] === "←" ? [m[3], m[1]] : [m[1], m[3]];
    items.push({ raw: line, a, b, type, note: (m[5] ?? "").trim(), dir: m[2] !== "↔" });
  }
  return { items, skipped };
}

export const formatRelation = (r: Omit<Relation, "raw">, lang: Lang = "ko") =>
  `- ${r.a} ${r.dir ? "→" : "↔"} ${r.b}: ${(REL_TYPES[r.type] ?? REL_TYPES.other)[lang === "en" ? "en" : "label"]}${r.note ? ` (${oneLine(r.note)})` : ""}`;

// ── 사건 ─────────────────────────────────────────────
// - p.45 ★ **재개발 통보** — 설명 (인물: 박 사장, 정옥)
const EVENT = /^\s*[-*]\s+(.*?)\s*(★\s*)?\*\*(.+?)\*\*\s*(?:—\s*(.*))?$/;
const PEOPLE = /\s*\((?:인물|Characters):\s*([^)]*)\)\s*$/;

export function parseEvents(section: string): Parsed<BookEvent> {
  const items: BookEvent[] = [];
  let skipped = 0;
  for (const line of lines(section)) {
    if (!/^\s*[-*]\s+/.test(line)) continue;
    const m = line.match(EVENT);
    if (!m) { skipped++; continue; }
    let rest = (m[4] ?? "").trim();
    const p = rest.match(PEOPLE);
    const people = p ? p[1].split(",").map(s => s.trim()).filter(Boolean) : linksIn(rest);
    if (p) rest = rest.replace(PEOPLE, "").trim();
    items.push({ raw: line, loc: m[1].trim(), key: !!m[2], title: m[3].trim(), desc: rest, people });
  }
  items.sort((a, b) => compareLoc(a.loc, b.loc));
  return { items, skipped };
}

export function formatEvent(e: Omit<BookEvent, "raw">, lang: Lang = "ko"): string {
  const head = [normLoc(e.loc), e.key ? "★" : "", `**${oneLine(e.title).replace(/\*\*/g, "")}**`].filter(Boolean).join(" ");
  const rest = [oneLine(e.desc), e.people.length ? `(${NOTE_TEXT[lang].people}: ${e.people.join(", ")})` : ""].filter(Boolean).join(" ");
  return `- ${head}${rest ? ` — ${rest}` : ""}`;
}

/** formatEvent for user input: throws if it would not read back the same. */
export function encodeEvent(e: Omit<BookEvent, "raw">, lang: Lang = "ko"): string {
  const desc = oneLine(e.desc);
  const want = { ...e, loc: normLoc(e.loc), title: oneLine(e.title).replace(/\*\*/g, "").trim(), desc, people: e.people.length ? e.people : linksIn(desc) };
  return readable(formatEvent({ ...want, people: e.people }, lang), parseEvents, want, { loc: "페이지 / 챕터", title: "제목", desc: "설명", people: "관련 인물" });
}

// ── 명문장 ───────────────────────────────────────────
// > 문장
// > — p.58, 정옥
// 내 생각: ...
// A quote without a page is written "— p.?" (page ""), so it can't be confused with a line of dialogue.
const ATTR = /^>\s*—\s*p\.\s*([^,]+?)\s*(?:,\s*(.*))?$/;

/** Line starts in a thought that would end the quote or its section; stored with a Markdown backslash. */
const SPECIAL = /^([ \t]*)(?=>|#|---|```|~~~)/gm;
const ESCAPED = /^(\s*)\\(?=>|#|---|```|~~~)/;
/** A comma separates page and speaker, so "12, 13" is stored as "12·13". */
const normPage = (p: string) => oneLine(p).replace(/^p\.\s*/, "").replace(/\s*,\s*/g, "·");

export function parseQuotes(section: string): Parsed<Quote> {
  type Draft = { start: number; end: number; lines: string[]; page: string; speaker: string; thought: string[]; closed: boolean };
  const ls = lines(section), drafts: Draft[] = [];
  let cur: Draft | null = null, inQuote = false;
  ls.forEach((line, i) => {
    if (line.startsWith(">")) {
      if (!inQuote || !cur || cur.closed) drafts.push((cur = { start: i, end: i, lines: [], page: "", speaker: "", thought: [], closed: false }));
      const a = line.match(ATTR);
      if (a) {
        cur.page = a[1];
        const who = (a[2] ?? "").trim();
        cur.speaker = linksIn(who)[0] ?? who;
        cur.closed = true;
      } else cur.lines.push(line.replace(/^>\s?/, ""));
      cur.end = i;
      inQuote = true;
    } else {
      inQuote = false;
      if (!cur) return;
      if (!line.trim()) { if (cur.thought.length) cur.thought.push(""); }
      else if (!/^(#|---)/.test(line.trim())) {
        cur.thought.push((cur.thought.length ? line : line.replace(/^(?:내 생각|My thoughts):\s*/, "")).replace(ESCAPED, "$1"));
        cur.end = i;
      }
    }
  });
  const items = drafts.filter(d => d.page).map(d => ({
    raw: ls.slice(d.start, d.end + 1).join("\n"),
    text: d.lines.join("\n").trim(), page: d.page === "?" ? "" : d.page, speaker: d.speaker, thought: d.thought.join("\n").trim(),
  }));
  items.sort((a, b) => compareLoc(a.page, b.page));
  return { items, skipped: drafts.length - items.length };
}

export function formatQuote(q: Omit<Quote, "raw">, lang: Lang = "ko"): string {
  const body = q.text.trim().split(/\r?\n/).map(l => `> ${l}`.trimEnd());
  body.push(`> — p.${normPage(q.page) || "?"}${q.speaker ? `, ${q.speaker}` : ""}`);
  if (q.thought.trim()) body.push("", `${NOTE_TEXT[lang].thought}: ${q.thought.trim().replace(SPECIAL, "$1\\")}`);
  return body.join("\n");
}

/** formatQuote for user input: throws if it would not read back the same. */
export function encodeQuote(q: Omit<Quote, "raw">, lang: Lang = "ko"): string {
  const page = normPage(q.page);
  const want = { ...q, page: page === "?" ? "" : page, text: lines(q.text.trim()).map(l => l.trimEnd()).join("\n"), thought: lines(q.thought.trim()).map(l => l.trim() ? l : "").join("\n") };
  return readable(formatQuote(want, lang), parseQuotes, want, { text: "문장", page: "페이지", speaker: "말한 인물", thought: "내 생각" });
}

// ── whole book ───────────────────────────────────────

/** A character by name, or by an alias that only one character has. */
export function findCharacter<C extends Pick<Character, "name" | "aliases">>(chars: C[], name: string): C | undefined {
  const byAlias = chars.filter(c => c.aliases.includes(name));
  return chars.find(c => c.name === name) ?? (byAlias.length === 1 ? byAlias[0] : undefined);
}

/** All lists of a note. Aliases written in relations, events and quotes are read as the character's name (`raw` stays as written). */
export function parseBook(md: string) {
  const chars = parseCharacters(getSection(md, "인물")), rels = parseRelations(getSection(md, "관계"));
  const events = parseEvents(getSection(md, "사건")), quotes = parseQuotes(getSection(md, "명문장"));
  const real = (n: string) => findCharacter(chars.items, n)?.name ?? n;
  for (const r of rels.items) { r.a = real(r.a); r.b = real(r.b); }
  for (const e of events.items) e.people = [...new Set(e.people.map(real))];
  for (const q of quotes.items) q.speaker = real(q.speaker);
  return { chars, rels, events, quotes, plot: getSection(md, "줄거리"), review: getSection(md, "서평"), strays: strayHeadings(md), lang: noteLang(md) };
}

/** Names used in relations that are not characters. */
export const unknownNames = (chars: Character[], rels: Relation[]) =>
  [...new Set(rels.flatMap(r => [r.a, r.b]))].filter(n => !chars.some(c => c.name === n));

/** Does a character's name or alias contain the search text? Spaces and case don't matter. */
export function matchesName(c: Pick<Character, "name" | "aliases">, query: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  return [c.name, ...c.aliases].some(n => norm(n).includes(norm(query)));
}

/** Template body for a new book note. */
export const newBookBody = (lang: Lang) => ["```inbooks", "```", "", ...SECTIONS.flatMap(s => [`## ${heading(s, lang)}`, ""])].join("\n");
