import { ItemView, Keymap, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import { Book, SORTS, STATUS, Sort, pickBooks, statusOf } from "./data";
import type InBooksPlugin from "./main";
import { Key, tr } from "./i18n";

export const LIBRARY = "inbooks-library";

/** All books in one tab: filter by status, search, sort, click to open. */
export class Library extends ItemView {
  private status = ""; // "" = all
  private query = "";
  private sort: Sort = "modified";
  private chips!: HTMLElement;
  private list!: HTMLElement;

  constructor(leaf: WorkspaceLeaf, private plugin: InBooksPlugin) { super(leaf); }
  getViewType() { return LIBRARY; }
  getDisplayText() { return tr("InBooks 책 목록"); }
  getIcon() { return "library"; }

  async onOpen() {
    const el = this.contentEl;
    el.empty();
    el.addClass("inbooks-library");
    const bar = el.createDiv("inbooks-library-bar");
    const search = bar.createEl("input", { type: "search", placeholder: tr("제목 · 저자로 찾기"), attr: { "aria-label": tr("책 찾기") } });
    search.oninput = () => { this.query = search.value; this.draw(); };
    const sort = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": tr("정렬") } });
    for (const [k, label] of Object.entries(SORTS)) sort.createEl("option", { value: k, text: tr(label) });
    sort.value = this.sort;
    sort.onchange = () => { this.sort = sort.value as Sort; this.draw(); };
    bar.createEl("button", { cls: "mod-cta", text: tr("새 책") }).onclick = () => this.plugin.newBook();
    this.chips = el.createDiv("inbooks-toggles");
    this.list = el.createDiv("inbooks-library-list");

    const redraw = debounce(() => this.draw(), 300, true);
    const { metadataCache, vault } = this.app;
    this.registerEvent(metadataCache.on("changed", redraw));
    this.registerEvent(metadataCache.on("resolved", redraw)); // the cache is still filling when Obsidian starts
    this.registerEvent(vault.on("rename", redraw));
    this.registerEvent(vault.on("delete", redraw));
    this.draw();
  }

  /** Only the chips and the list: the search box keeps its focus. */
  private draw() {
    const books = this.plugin.store.books();
    this.chips.empty();
    for (const [k, label] of [["", "전체"], ...Object.entries(STATUS)] as [string, Key][]) {
      const n = k ? books.filter(b => statusOf(b) === k).length : books.length;
      const b = this.chips.createEl("button", { text: `${tr(label)} ${n}`, attr: { "aria-pressed": String(this.status === k) } });
      b.toggleClass("is-active", this.status === k);
      b.onclick = () => { this.status = k; this.draw(); };
    }
    this.list.empty();
    const shown = pickBooks(books, this.status, this.query, this.sort);
    if (!shown.length) this.list.createDiv({ cls: "inbooks-empty", text: books.length ? tr("조건에 맞는 책이 없습니다.") : tr("아직 책이 없습니다. ‘새 책’을 눌러 시작하세요.") });
    for (const b of shown) this.card(b);
  }

  private card(b: Book) {
    const card = this.list.createEl("button", "inbooks-book");
    card.onclick = e => this.app.workspace.getLeaf(Keymap.isModEvent(e)).openFile(b.file);
    const head = card.createDiv("inbooks-book-head");
    head.createSpan({ cls: "inbooks-book-title", text: b.title });
    const st = statusOf(b);
    head.createSpan({ cls: `inbooks-pill is-${st}`, text: tr(STATUS[st]) });
    if (b.author) card.createDiv({ cls: "inbooks-sub", text: b.author });
    if (b.rating) {
      const stars = card.createDiv({ cls: "inbooks-book-stars", attr: { role: "img", "aria-label": tr("별 {0}개", b.rating) } });
      for (let i = 0; i < b.rating; i++) setIcon(stars.createSpan(), "star");
    }
    if (b.summary) card.createDiv({ cls: "inbooks-summary", text: b.summary });
    const day = window.moment(b.modified).format("YYYY-MM-DD");
    card.createDiv({ cls: "inbooks-sub inbooks-book-foot", text: [b.finished && tr("완료 {0}", b.finished), tr("수정 {0}", day)].filter(Boolean).join(" · ") });
  }
}
