import { App, TAbstractFile, TFile, TFolder, normalizePath } from "obsidian";
import {
  BookEvent, Character, Parsed, Quote, Relation, absorbStrays, appendItem, encodeCharacter, encodeEvent, encodeQuote, formatCharacter, formatEvent,
  formatQuote, formatRelation, getSection, linksIn, newBookBody, noteLang, pageNum, parseBook, parseCharacters, parseEvents, parseQuotes, parseRelations,
  replaceItem, saveText, setSection,
} from "./parse";

import { Key, Lang, tr, uiLang } from "./i18n";

export { REL_TYPES } from "./parse";
export type { BookEvent, Character, Quote, Relation } from "./parse";

/** Graph node positions by character name. */
export type Layout = Record<string, { x: number; y: number }>;
export interface Book {
  file: TFile; title: string; author: string; status: string; rating: number; summary: string;
  published: string; started: string; finished: string; layout: Layout;
  /** last change of the note (ms) */
  modified: number;
  /** Old folder-per-book structure (≤ 0.7): only "convert" is offered. */
  legacy: boolean;
}
export type BookInfo = Pick<Book, "author" | "status" | "published" | "started" | "finished">;
export interface BookData {
  book: Book; chars: Parsed<Character>; rels: Parsed<Relation>; events: Parsed<BookEvent>; quotes: Parsed<Quote>; plot: string; review: string;
  /** "## x" headings that cut the plot short */
  strays: string[];
  /** language of the note's headings */
  lang: Lang;
}
export type CharacterInput = Omit<Character, "raw">;
export type EventInput = Omit<BookEvent, "raw">;
export type QuoteInput = Omit<Quote, "raw">;

export const STATUS: Record<string, Key> = { planned: "읽을 예정", reading: "독서중", finished: "완독", dropped: "중단" };

/** Missing or unknown statuses count as being read. */
export const statusOf = (b: Pick<Book, "status">) => (STATUS[b.status] ? b.status : "reading");

export const SORTS = { modified: "최근 수정순", title: "제목순", rating: "별점순", finished: "완료일순" } as const;
export type Sort = keyof typeof SORTS;
/** The book list: filter by status ("" = all) and title/author, then sort. Ties keep title order. */
export function pickBooks(books: Book[], status: string, query: string, sort: Sort): Book[] {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const by: Record<Sort, (a: Book, b: Book) => number> = {
    title: () => 0, modified: (a, b) => b.modified - a.modified, rating: (a, b) => b.rating - a.rating,
    finished: (a, b) => b.finished.localeCompare(a.finished),
  };
  return books.filter(b => (!status || statusOf(b) === status) && norm(b.title + "\n" + b.author).includes(norm(query)))
    .sort((a, b) => a.title.localeCompare(b.title, "ko")).sort(by[sort]);
}

const CHANGED: Key = "창을 연 뒤에 노트 내용이 바뀌어 저장하지 않았습니다. 쓴 글을 복사해 두고 창을 다시 열어 주세요.";
type Front = Record<string, unknown>;
/** Frontmatter value as text; a list (e.g. several authors) is joined. */
const str = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) ? v.map(str).join(", ") : "";
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** YAML may hand back a Date; keep dates as YYYY-MM-DD strings. */
const date = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : str(v));
function parseLayout(v: unknown): Layout {
  try {
    const j: unknown = typeof v === "string" ? JSON.parse(v) : v;
    return j && typeof j === "object" && !Array.isArray(j) ? j as Layout : {};
  } catch { return {}; }
}

/** Writes book info; empty dates are removed rather than stored blank. */
function writeInfo(fm: Front, info: BookInfo) {
  fm.author = info.author;
  fm.status = info.status;
  if (info.status === "finished" && !info.finished) info = { ...info, finished: today() };
  for (const k of ["published", "started", "finished"] as const) {
    if (info[k]) fm[k] = info[k]; else delete fm[k];
  }
}

export class Store {
  constructor(private app: App, private root: () => string) {}

  private fm(f: TFile): Front | undefined { return this.app.metadataCache.getFileCache(f)?.frontmatter; }

  /** Legacy books live in "<title>/<title>.md" next to characters/, events.md … */
  private isLegacy(f: TFile) {
    const dir = f.parent;
    return !!dir && dir.name === f.basename && dir.children.some(c => c.name === "characters" || c.name === "events.md");
  }

  books(): Book[] {
    return this.app.vault.getMarkdownFiles()
      .filter(f => this.fm(f)?.inbooks === "book")
      .map(f => {
        const fm = this.fm(f)!;
        const rating = Math.round(Number(fm.rating));
        return {
          file: f, title: f.basename, author: str(fm.author), status: str(fm.status),
          rating: rating >= 1 && rating <= 5 ? rating : 0, summary: str(fm.summary),
          published: date(fm.published), started: date(fm.started), finished: date(fm.finished),
          layout: parseLayout(fm.layout), modified: f.stat.mtime, legacy: this.isLegacy(f),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title, "ko"));
  }

  /** The book a file belongs to: the book note itself, or (legacy) any file in its folder. */
  bookOf(file: TAbstractFile | null): Book | null {
    if (!file) return null;
    const books = this.books();
    return books.find(b => b.file === file) ?? books.find(b => b.legacy && file.path.startsWith(b.file.parent!.path + "/")) ?? null;
  }

  async load(book: Book): Promise<BookData> {
    return { book, ...parseBook(await this.app.vault.cachedRead(book.file)) };
  }

  /** Edit the note body atomically; `fn` returns null when what the user acted on is gone (changed meanwhile). */
  private async edit(b: Book, fn: (md: string) => string | null, message: Key = "노트 내용이 그사이 바뀌었습니다. 화면을 새로 보고 다시 시도하세요.") {
    let stale = false;
    await this.app.vault.process(b.file, md => {
      const next = fn(md);
      if (next === null) { stale = true; return md; }
      return next;
    });
    if (stale) throw new Error(tr(message));
  }
  private front(b: Book, fn: (fm: Front) => void) { return this.app.fileManager.processFrontMatter(b.file, fn); }

  // ── book info (frontmatter) ──
  setInfo(b: Book, info: BookInfo) { return this.front(b, fm => writeInfo(fm, info)); }
  setStatus(b: Book, status: string) {
    return this.front(b, fm => {
      // leaving 완독 the same day undoes the date it filled in; an older date is the user's record and stays
      if (fm.status === "finished" && status !== "finished" && date(fm.finished) === today()) delete fm.finished;
      // the same for a start date when a book goes back to 읽을 예정
      if (status === "planned" && date(fm.started) === today()) delete fm.started;
      if (fm.status === "planned" && status === "reading" && !fm.started) fm.started = today();
      fm.status = status;
      if (status === "finished" && !fm.finished) fm.finished = today();
    });
  }
  /** 0 clears the rating. */
  setRating(b: Book, rating: number) { return this.front(b, fm => { if (rating) fm.rating = rating; else delete fm.rating; }); }
  setSummary(b: Book, text: string, opened: string) {
    return this.front(b, fm => {
      if (str(fm.summary).trim() !== opened.trim()) throw new Error(tr(CHANGED));
      if (text.trim()) fm.summary = text.trim(); else delete fm.summary;
    });
  }
  saveLayout(b: Book, layout: Layout) { return this.front(b, fm => { fm.layout = JSON.stringify(layout); }); }

  // ── free-text sections (`opened` = what the modal showed; if the note differs by now, nothing is overwritten) ──
  setPlot(b: Book, text: string, opened: string) { return this.edit(b, md => saveText(md, "줄거리", text, opened), CHANGED); }
  absorbStrays(b: Book) { return this.edit(b, absorbStrays); }
  async saveReview(b: Book, rating: number, text: string, opened: string) {
    await this.edit(b, md => saveText(md, "서평", text, opened), CHANGED);
    await this.setRating(b, rating);
  }

  // ── 인물 ──
  async saveCharacter(b: Book, c: CharacterInput, old?: Character) {
    const renamed = old && old.name !== c.name ? old.name : null;
    await this.edit(b, md => {
      if (parseCharacters(getSection(md, "인물")).items.some(x => x.name === c.name && x.raw !== old?.raw))
        throw new Error(tr("이미 있는 인물입니다: {0}", c.name));
      let out: string | null = old ? replaceItem(md, "인물", old.raw, encodeCharacter(c)) : appendItem(md, "인물", encodeCharacter(c));
      if (out && renamed) out = renameEverywhere(out, renamed, c.name);
      return out;
    });
    if (renamed && b.layout[renamed]) {
      const { [renamed]: pos, ...rest } = b.layout;
      await this.saveLayout(b, { ...rest, [c.name]: pos });
    }
  }

  /** Removes the character and every relation involving them; mentions in events/quotes stay as text. */
  deleteCharacter(b: Book, c: Character) {
    return this.edit(b, md => {
      let out = replaceItem(md, "인물", c.raw, null);
      for (const r of parseBook(md).rels.items)
        if (out && (r.a === c.name || r.b === c.name)) out = replaceItem(out, "관계", r.raw, null);
      return out;
    });
  }

  // ── 관계: one per pair ──
  setRelation(b: Book, a: string, c: string, type: string, note: string, dir = false) {
    return this.edit(b, md => {
      let out = md;
      for (const r of parseBook(md).rels.items)
        if ((r.a === a && r.b === c) || (r.a === c && r.b === a)) out = replaceItem(out, "관계", r.raw, null) ?? out;
      return appendItem(out, "관계", formatRelation({ a, b: c, type, note, dir }, noteLang(md)));
    });
  }
  removeRelation(b: Book, r: Relation) { return this.edit(b, md => replaceItem(md, "관계", r.raw, null)); }

  // ── 사건 / 명문장 ──
  saveEvent(b: Book, e: EventInput, old?: BookEvent) {
    return this.edit(b, md => (old ? replaceItem(md, "사건", old.raw, encodeEvent(e, noteLang(md))) : appendItem(md, "사건", encodeEvent(e, noteLang(md)))));
  }
  deleteEvent(b: Book, e: BookEvent) { return this.edit(b, md => replaceItem(md, "사건", e.raw, null)); }
  saveQuote(b: Book, q: QuoteInput, old?: Quote) {
    return this.edit(b, md => (old ? replaceItem(md, "명문장", old.raw, encodeQuote(q, noteLang(md))) : appendItem(md, "명문장", encodeQuote(q, noteLang(md)), true)));
  }
  deleteQuote(b: Book, q: Quote) { return this.edit(b, md => replaceItem(md, "명문장", q.raw, null)); }

  // ── create / convert ──
  /** `parent` = folder to create the book in; defaults to the root folder setting. */
  async createBook(title: string, info: BookInfo, parent?: string): Promise<TFile> {
    const root = normalizePath(parent ?? (this.root() || "/"));
    const path = normalizePath(root === "/" ? `${title}.md` : `${root}/${title}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) throw new Error(tr("이미 있는 책입니다: {0}", path));
    if (root !== "/" && !this.app.vault.getAbstractFileByPath(root)) await this.app.vault.createFolder(root);
    const file = await this.app.vault.create(path, newBookBody(uiLang()));
    await this.app.fileManager.processFrontMatter(file, (fm: Front) => { fm.inbooks = "book"; writeInfo(fm, info); });
    return file;
  }

  /**
   * Converts a legacy book folder into one note next to the folder. Character-note memos go to "## 인물 메모",
   * anything else written in the old book note to "## 메모". The old folder goes to the trash only when it holds
   * nothing but InBooks files; otherwise it is left in place.
   */
  async migrate(b: Book): Promise<{ file: TFile; trashed: boolean }> {
    const { vault, metadataCache } = this.app;
    const dir = b.file.parent!;
    const parent = dir.parent?.path ?? "/";
    const path = normalizePath(parent === "/" ? `${b.title}.md` : `${parent}/${b.title}.md`);
    if (vault.getAbstractFileByPath(path)) throw new Error(tr("이미 있는 파일입니다: {0}", path));
    const read = async (name: string) => {
      const f = vault.getAbstractFileByPath(`${dir.path}/${name}`);
      return f instanceof TFile ? vault.read(f) : "";
    };
    const bodyOf = (md: string) => md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
    const dropH1 = (md: string) => md.replace(/^\s*#\s[^\n]*\n?/, "").trim();

    // characters + relations (one per pair, first wins)
    const charFiles = vault.getMarkdownFiles().filter(f => f.path.startsWith(`${dir.path}/characters/`) && this.fm(f)?.inbooks === "character");
    const chars: string[] = [], rels: string[] = [], memos: string[] = [], pairs = new Set<string>();
    const first = (f: TFile) => pageNum(str(this.fm(f)!.firstPage));
    // story order (first appearance), as the old character list showed them
    for (const f of charFiles.sort((x, y) => first(x) - first(y) || x.basename.localeCompare(y.basename, "ko"))) {
      const fm = this.fm(f)!;
      chars.push(formatCharacter({
        name: f.basename, aliases: Array.isArray(fm.aliases) ? fm.aliases.map(str) : [], firstPage: str(fm.firstPage),
        mbti: "", summary: str(fm.summary), avatar: str(fm.avatar),
      }));
      for (const r of (Array.isArray(fm.relations) ? fm.relations : []) as (Front | null)[]) {
        const to = metadataCache.getFirstLinkpathDest(str(r?.to).replace(/^\[\[|\]\]$/g, "").split("|")[0], f.path)?.basename;
        const key = [f.basename, to].sort().join("\u0000");
        if (!to || pairs.has(key)) continue;
        pairs.add(key);
        rels.push(formatRelation({ a: f.basename, b: to, type: str(r?.type) || "other", note: str(r?.note), dir: false }));
      }
      const memo = bodyOf(await vault.read(f));
      if (memo) memos.push(`### ${f.basename}\n\n${memo}`);
    }

    // events: old "… — desc [[A]] [[B]]" → "… — desc (인물: A, B)"; unknown lines kept as they are
    const events = dropH1(await read("events.md")).split("\n").map(line => {
      const m = line.match(/^(\s*[-*]\s+.*?\*\*.+?\*\*)\s*(?:—\s*(.*))?$/);
      if (!m || !m[2] || /\(인물:/.test(m[2])) return line;
      const people = linksIn(m[2]);
      const desc = m[2].replace(/\s*\[\[[^\]]+\]\]/g, "").trim();
      return `${m[1]}${desc || people.length ? " —" : ""}${desc ? ` ${desc}` : ""}${people.length ? ` (인물: ${people.join(", ")})` : ""}`;
    }).join("\n");
    // quotes: speaker links become plain names
    const quotes = dropH1(await read("quotes.md")).replace(/^(>\s*—\s*p\.[^,\n]*,\s*)\[\[([^\]|]+)[^\]]*\]\]/gm, "$1$2");

    let md = newBookBody("ko"); // the old structure was only ever written in Korean
    md = setSection(md, "줄거리", await read("plot.md"));
    md = setSection(md, "인물", chars.join("\n"));
    md = setSection(md, "관계", rels.join("\n"));
    md = setSection(md, "사건", events);
    md = setSection(md, "명문장", quotes);
    md = setSection(md, "서평", await read("review.md"));
    if (memos.length) md += `\n## 인물 메모\n\n${memos.join("\n\n")}\n`;
    const extra = bodyOf(await vault.read(b.file)).replace(/```inbooks\s*\n```/g, "").trim();
    if (extra) md += `\n## 메모\n\n${extra}\n`;

    let layout: Layout = {};
    try { layout = parseLayout(JSON.parse(await vault.adapter.read(`${dir.path}/layout.json`))); } catch { /* no layout yet */ }
    const oldFm = { ...(this.fm(b.file) ?? {}) };
    const file = await vault.create(path, md);
    await this.app.fileManager.processFrontMatter(file, (fm: Front) => {
      Object.assign(fm, oldFm);
      delete fm.layout;
      if (Object.keys(layout).length) fm.layout = JSON.stringify(layout);
    });

    // trash the old folder only if everything in it is ours
    const known = new Set([b.file.path, ...["events.md", "quotes.md", "plot.md", "review.md", "layout.json"].map(n => `${dir.path}/${n}`), ...charFiles.map(f => f.path)]);
    const all: TAbstractFile[] = [];
    const walk = (f: TAbstractFile) => { all.push(f); if (f instanceof TFolder) f.children.forEach(walk); };
    dir.children.forEach(walk);
    const onlyOurs = all.every(f => (f instanceof TFolder ? f.path === `${dir.path}/characters` : known.has(f.path)));
    if (onlyOurs) await this.app.fileManager.trashFile(dir);
    return { file, trashed: onlyOurs };
  }
}

/** After a rename: update 관계 lines, 사건 people and 명문장 speakers that use the old name. */
function renameEverywhere(md: string, from: string, to: string): string {
  let out = md;
  const lang = noteLang(md);
  const swap = (n: string) => (n === from ? to : n);
  for (const r of parseRelations(getSection(out, "관계")).items)
    if (r.a === from || r.b === from) out = replaceItem(out, "관계", r.raw, formatRelation({ ...r, a: swap(r.a), b: swap(r.b) }, lang)) ?? out;
  for (const e of parseEvents(getSection(out, "사건")).items)
    if (e.people.includes(from)) out = replaceItem(out, "사건", e.raw, formatEvent({ ...e, people: e.people.map(swap) }, lang)) ?? out;
  for (const q of parseQuotes(getSection(out, "명문장")).items)
    if (q.speaker === from) out = replaceItem(out, "명문장", q.raw, formatQuote({ ...q, speaker: to }, lang)) ?? out;
  return out;
}
