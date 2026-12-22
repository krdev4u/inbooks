// Pure parsers/formatters for events.md and quotes.md (no obsidian import, so they are testable in node).

export interface BookEvent { loc: string; key: boolean; title: string; rest: string; links: string[] }
export interface Quote { text: string; page: string; speaker: string; thought: string }
export interface Parsed<T> { items: T[]; skipped: number }

const LINK = /\[\[([^\]|#]+)[^\]]*\]\]/g;
export const linksIn = (s: string) => [...s.matchAll(LINK)].map(m => m[1].trim());

/** First number in a location like "p.85" or "3장"; unknown locations sort last. */
export function pageNum(loc: string): number {
  const m = loc.match(/\d+/);
  return m ? Number(m[0]) : Infinity;
}

/** "85" -> "p.85"; anything else (e.g. "3장") is kept as typed. */
export const normLoc = (loc: string) => (/^\d+$/.test(loc.trim()) ? `p.${loc.trim()}` : oneLine(loc));
export const oneLine = (s: string) => s.replace(/\s*\r?\n\s*/g, " ").trim();

// - p.85 ★ **title** — rest with [[links]]
const EVENT = /^\s*[-*]\s+(.*?)\s*(★\s*)?\*\*(.+?)\*\*\s*(?:—\s*(.*))?$/;

export function parseEvents(md: string): Parsed<BookEvent> {
  const items: BookEvent[] = [];
  let skipped = 0;
  for (const line of md.split(/\r?\n/)) {
    if (!/^\s*[-*]\s+/.test(line)) continue;
    const m = line.match(EVENT);
    if (!m) { skipped++; continue; }
    const rest = (m[4] ?? "").trim();
    items.push({ loc: m[1].trim(), key: !!m[2], title: m[3].trim(), rest, links: linksIn(rest) });
  }
  items.sort((a, b) => pageNum(a.loc) - pageNum(b.loc));
  return { items, skipped };
}

export function formatEvent(e: { loc: string; key: boolean; title: string; desc: string; links: string[] }): string {
  const rest = [oneLine(e.desc), ...e.links.map(l => `[[${l}]]`)].filter(Boolean).join(" ");
  const head = [normLoc(e.loc), e.key ? "★" : "", `**${oneLine(e.title).replace(/\*\*/g, "")}**`].filter(Boolean).join(" ");
  return `- ${head}${rest ? ` — ${rest}` : ""}`;
}

// > text...
// > — p.312, [[speaker]]
// 내 생각: ...
const ATTR = /^>\s*—\s*p\.\s*([^,]+?)\s*(?:,\s*(.*))?$/;

export function parseQuotes(md: string): Parsed<Quote> {
  type Draft = { lines: string[]; page: string; speaker: string; thought: string[]; closed: boolean };
  const drafts: Draft[] = [];
  let cur: Draft | null = null;
  let inQuote = false;
  for (const line of md.split(/\r?\n/)) {
    if (line.startsWith(">")) {
      if (!inQuote || !cur || cur.closed) drafts.push((cur = { lines: [], page: "", speaker: "", thought: [], closed: false }));
      const a = line.match(ATTR);
      if (a) {
        cur.page = a[1];
        const who = a[2] ?? "";
        cur.speaker = linksIn(who)[0] ?? who.trim();
        cur.closed = true;
      } else cur.lines.push(line.replace(/^>\s?/, ""));
      inQuote = true;
    } else {
      inQuote = false;
      if (cur && line.trim() && !/^(#|---)/.test(line.trim())) cur.thought.push(line.replace(/^내 생각:\s*/, ""));
    }
  }
  const items = drafts.filter(d => d.page).map(d => ({
    text: d.lines.join("\n").trim(), page: d.page, speaker: d.speaker, thought: d.thought.join("\n").trim(),
  }));
  items.sort((a, b) => pageNum(a.page) - pageNum(b.page));
  return { items, skipped: drafts.length - items.length };
}

export function formatQuote(q: Quote): string {
  const body = q.text.trim().split(/\r?\n/).map(l => `> ${l}`.trimEnd());
  body.push(`> — p.${oneLine(q.page)}${q.speaker ? `, [[${q.speaker}]]` : ""}`);
  if (q.thought.trim()) body.push("", `내 생각: ${q.thought.trim()}`);
  return body.join("\n");
}

/** Characters not allowed in file names / wiki links. */
export const BAD_NAME = /[\\/:*?"<>|#^[\]]/;
