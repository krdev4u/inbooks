import { App, TAbstractFile, TFile, TFolder, normalizePath } from "obsidian";
import { BookEvent, Parsed, Quote, formatEvent, formatQuote, pageNum, parseEvents, parseQuotes } from "./parse";

export interface Book { file: TFile; folder: string; title: string; author: string; status: string; rating: number; summary: string; published: string; started: string; finished: string }
export type BookInfo = Pick<Book, "author" | "status" | "published" | "started" | "finished">;
export interface Relation { to: string; type: string; note?: string }
export interface Character {
  file: TFile; name: string; aliases: string[]; avatar: string; gender: string; age: string;
  summary: string; firstPage: string; relations: Relation[];
}
/** Graph node positions by character name. */
export type Layout = Record<string, { x: number; y: number }>;
export type CharacterInput = Omit<Character, "file" | "relations">;

export const REL_TYPES: Record<string, { label: string; color: string }> = {
  family: { label: "가족", color: "#e67e22" },
  lover: { label: "연인/배우자", color: "#e84393" },
  friend: { label: "친구", color: "#27ae60" },
  colleague: { label: "동료", color: "#2980b9" },
  master: { label: "주종", color: "#8e44ad" },
  rival: { label: "라이벌", color: "#d4ac0d" },
  enemy: { label: "적대", color: "#c0392b" },
  other: { label: "기타", color: "#7f8c8d" },
};

export const STATUS: Record<string, string> = { reading: "독서중", finished: "완독", dropped: "중단" };

const str = (v: unknown) => (v == null ? "" : String(v));
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** YAML may hand back a Date; keep dates as YYYY-MM-DD strings. */
const date = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : str(v));

/** Writes book info; empty dates are removed rather than stored blank. */
function setInfo(fm: any, info: BookInfo) {
  fm.author = info.author;
  fm.status = info.status;
  if (info.status === "finished" && !info.finished) info = { ...info, finished: today() };
  for (const k of ["published", "started", "finished"] as const) {
    if (info[k]) fm[k] = info[k]; else delete fm[k];
  }
}

export class Store {
  constructor(private app: App, private root: () => string) {}

  private fm(f: TFile) { return this.app.metadataCache.getFileCache(f)?.frontmatter; }

  books(): Book[] {
    return this.app.vault.getMarkdownFiles()
      .filter(f => this.fm(f)?.inbooks === "book")
      .map(f => {
        const fm = this.fm(f)!;
        const rating = Math.round(Number(fm.rating));
        return { file: f, folder: f.parent?.path ?? "", title: str(fm.title) || f.basename, author: str(fm.author), status: str(fm.status), rating: rating >= 1 && rating <= 5 ? rating : 0, summary: str(fm.summary),
          published: date(fm.published), started: date(fm.started), finished: date(fm.finished) };
      });
  }

  /** The book whose folder contains `file` (nearest ancestor wins). */
  bookOf(file: TAbstractFile | null): Book | null {
    if (!file) return null;
    const books = this.books();
    for (let dir: TFolder | null = file instanceof TFolder ? file : file.parent; dir; dir = dir.parent) {
      const b = books.find(b => b.folder === dir!.path);
      if (b) return b;
    }
    return null;
  }

  characters(book: Book): Character[] {
    const prefix = `${book.folder}/characters/`;
    return this.app.vault.getMarkdownFiles()
      .filter(f => f.path.startsWith(prefix) && this.fm(f)?.inbooks === "character")
      .map(f => {
        const fm = this.fm(f)!;
        return {
          file: f, name: f.basename,
          aliases: Array.isArray(fm.aliases) ? fm.aliases.map(str) : [],
          avatar: str(fm.avatar), gender: str(fm.gender), age: str(fm.age),
          summary: str(fm.summary), firstPage: str(fm.firstPage),
          relations: Array.isArray(fm.relations) ? fm.relations.filter((r: any) => r && r.to).map((r: any) => ({ to: str(r.to), type: str(r.type) || "other", note: str(r.note) })) : [],
        };
      })
      .sort((a, b) => pageNum(a.firstPage) - pageNum(b.firstPage) || a.name.localeCompare(b.name, "ko")); // story order
  }

  /** Character file a relation/event link points at, resolved like Obsidian does. */
  resolve(link: string, from: string): TFile | null {
    return this.app.metadataCache.getFirstLinkpathDest(link.replace(/^\[\[|\]\]$/g, "").split("|")[0], from);
  }

  eventsPath = (b: Book) => `${b.folder}/events.md`;
  reviewPath = (b: Book) => `${b.folder}/review.md`;
  plotPath = (b: Book) => `${b.folder}/plot.md`;
  layoutPath = (b: Book) => `${b.folder}/layout.json`;
  quotesPath = (b: Book) => `${b.folder}/quotes.md`;

  private async read(path: string) {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFile ? this.app.vault.cachedRead(f) : "";
  }
  /** Stored in the book folder (not plugin data) so it syncs with the vault and every device shows the same graph. */
  async layout(b: Book): Promise<Layout> {
    try {
      const j = JSON.parse(await this.app.vault.adapter.read(this.layoutPath(b)));
      return j && typeof j === "object" && !Array.isArray(j) ? j : {};
    } catch { return {}; }
  }
  saveLayout(b: Book, pos: Layout) { return this.app.vault.adapter.write(this.layoutPath(b), JSON.stringify(pos, null, 1)); }

  review(b: Book) { return this.read(this.reviewPath(b)); }
  plot(b: Book) { return this.read(this.plotPath(b)); }
  async events(b: Book): Promise<Parsed<BookEvent>> { return parseEvents(await this.read(this.eventsPath(b))); }
  async quotes(b: Book): Promise<Parsed<Quote>> { return parseQuotes(await this.read(this.quotesPath(b))); }

  /** Append-only, so hand-written content in the file is never rewritten. */
  private async append(path: string, header: string, block: string) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await this.app.vault.process(f, s => `${s.replace(/\s*$/, "")}\n\n${block}\n`);
    else await this.app.vault.create(path, `${header}\n\n${block}\n`);
  }
  addEvent(b: Book, e: Parameters<typeof formatEvent>[0]) { return this.append(this.eventsPath(b), "# 사건", formatEvent(e)); }
  addQuote(b: Book, q: Quote) { return this.append(this.quotesPath(b), "# 명문장", formatQuote(q)); }

  setSummary(b: Book, text: string) {
    return this.app.fileManager.processFrontMatter(b.file, fm => { if (text.trim()) fm.summary = text.trim(); else delete fm.summary; });
  }

  setInfo(b: Book, info: BookInfo) { return this.app.fileManager.processFrontMatter(b.file, fm => setInfo(fm, info)); }

  setStatus(b: Book, status: string) {
    return this.app.fileManager.processFrontMatter(b.file, fm => {
      fm.status = status;
      if (status === "finished" && !fm.finished) fm.finished = today();
    });
  }

  /** 0 clears the rating. */
  setRating(b: Book, rating: number) {
    return this.app.fileManager.processFrontMatter(b.file, fm => { if (rating) fm.rating = rating; else delete fm.rating; });
  }

  /** The review modal shows the whole current file, so replacing it loses nothing the user did not see. */
  async saveReview(b: Book, rating: number, text: string) {
    await this.setRating(b, rating);
    await this.writeWhole(this.reviewPath(b), text);
  }
  savePlot(b: Book, text: string) { return this.writeWhole(this.plotPath(b), text); }

  /** Replace a whole file; only used by modals that showed the whole current content first. */
  private async writeWhole(path: string, text: string) {
    const body = text.trim() ? text.trim() + "\n" : "";
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await this.app.vault.modify(f, body);
    else if (body) await this.app.vault.create(path, body);
  }

  /** `parent` = folder to create the book in; defaults to the root folder setting. */
  async createBook(title: string, info: BookInfo, parent?: string): Promise<TFile> {
    const root = normalizePath(parent ?? (this.root() || "/"));
    const folder = normalizePath(root === "/" ? title : `${root}/${title}`);
    if (this.app.vault.getAbstractFileByPath(folder)) throw new Error(`이미 있는 폴더입니다: ${folder}`);
    if (root !== "/" && !this.app.vault.getAbstractFileByPath(root)) await this.app.vault.createFolder(root);
    await this.app.vault.createFolder(folder);
    await this.app.vault.createFolder(`${folder}/characters`);
    const file = await this.app.vault.create(`${folder}/${title}.md`, "```inbooks\n```\n");
    await this.app.fileManager.processFrontMatter(file, fm => {
      Object.assign(fm, { inbooks: "book", title });
      setInfo(fm, info);
    });
    await this.app.vault.create(`${folder}/events.md`, "# 사건\n");
    await this.app.vault.create(`${folder}/quotes.md`, "# 명문장\n");
    return file;
  }

  async saveCharacter(b: Book, c: CharacterInput, existing?: Character): Promise<TFile> {
    const path = `${b.folder}/characters/${c.name}.md`;
    const clash = this.app.vault.getAbstractFileByPath(path);
    if (clash && clash !== existing?.file) throw new Error(`이미 있는 인물입니다: ${c.name}`);
    let file = existing?.file;
    if (!file) file = await this.app.vault.create(path, "");
    else if (file.path !== path) await this.app.fileManager.renameFile(file, path); // also updates [[links]]
    await this.app.fileManager.processFrontMatter(file, fm => {
      fm.inbooks = "character";
      fm.aliases = c.aliases;
      fm.avatar = c.avatar;
      fm.gender = c.gender;
      fm.age = c.age;
      fm.summary = c.summary;
      fm.firstPage = c.firstPage;
      fm.relations ??= [];
    });
    return file;
  }

  /** Relations between `a` and `b`, in either direction. */
  between(a: Character, b: Character): { owner: Character; rel: Relation }[] {
    const pick = (o: Character, other: Character) => o.relations.filter(r => this.resolve(r.to, o.file.path) === other.file).map(rel => ({ owner: o, rel }));
    return [...pick(a, b), ...pick(b, a)];
  }

  /** One relation per pair: replaces any existing relation between `from` and `to` (either direction). */
  async setRelation(from: Character, to: Character, type: string, note: string) {
    const drop = (owner: Character, other: Character) => (list: unknown) =>
      (Array.isArray(list) ? list : []).filter((r: any) => !(r && this.resolve(str(r.to), owner.file.path) === other.file));
    if (to.relations.some(r => this.resolve(r.to, to.file.path) === from.file))
      await this.app.fileManager.processFrontMatter(to.file, fm => { fm.relations = drop(to, from)(fm.relations); });
    await this.app.fileManager.processFrontMatter(from.file, fm => {
      const rel: Relation = { to: `[[${to.name}]]`, type };
      if (note) rel.note = note;
      fm.relations = [...drop(from, to)(fm.relations), rel];
    });
  }

  /** Removes one matching relation from `owner`'s note. */
  async removeRelation(owner: Character, rel: Relation) {
    await this.app.fileManager.processFrontMatter(owner.file, fm => {
      const list: any[] = Array.isArray(fm.relations) ? fm.relations : [];
      const i = list.findIndex(r => r && str(r.to) === rel.to && (str(r.type) || "other") === rel.type && str(r.note) === (rel.note ?? ""));
      if (i >= 0) list.splice(i, 1);
      fm.relations = list;
    });
  }

  /** Relations in other characters that point at `c`. */
  incoming(b: Book, c: Character) {
    return this.characters(b).filter(o => o.file !== c.file && o.relations.some(r => this.resolve(r.to, o.file.path) === c.file));
  }

  async deleteCharacter(b: Book, c: Character) {
    for (const o of this.incoming(b, c)) {
      await this.app.fileManager.processFrontMatter(o.file, fm => {
        fm.relations = (fm.relations ?? []).filter((r: any) => this.resolve(str(r?.to), o.file.path) !== c.file);
      });
    }
    await this.app.fileManager.trashFile(c.file);
  }
}
