import { App, Editor, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, TFolder, normalizePath } from "obsidian";
import { Dashboard } from "./dashboard";
import { Book, BookEvent, Character, Quote, Store } from "./data";
import { BookModal, BookSuggest, CharacterModal, ConfirmModal, EventModal, Form, QuoteModal, RelationModal, ReviewModal, TextModal } from "./modals";

interface Settings { rootFolder: string; /** avatar given to the last new character */ lastAvatar: string }
const DEFAULTS: Settings = { rootFolder: "InBooks", lastAvatar: "" };

export default class InBooksPlugin extends Plugin {
  settings: Settings = { ...DEFAULTS };
  store = new Store(this.app, () => this.settings.rootFolder);

  async onload() {
    const { rootFolder, lastAvatar } = { ...DEFAULTS, ...(await this.loadData()) }; // drops 0.2.0's per-device positions
    this.settings = { rootFolder, lastAvatar };
    this.addSettingTab(new InBooksSettings(this.app, this));
    this.registerMarkdownCodeBlockProcessor("inbooks", (_src, el, ctx) => ctx.addChild(new Dashboard(el, this, ctx.sourcePath)));

    this.addRibbonIcon("book-open", "InBooks: 새 책 만들기", () => this.newBook());
    this.addCommand({ id: "new-book", name: "새 책 만들기", callback: () => this.newBook() });
    // Right-click a folder inside the root folder (InBooks) → new book note in that folder.
    // On an old-style book folder (or inside one) the new book goes next to it, never inside it.
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof TFolder)) return;
      const root = normalizePath(this.settings.rootFolder || "/");
      if (root !== "/" && file.path !== root && !file.path.startsWith(root + "/")) return; // only inside the InBooks folder
      const book = this.store.bookOf(file);
      const parent = book ? book.file.parent?.parent?.path ?? "/" : file.path;
      menu.addItem(i => i.setTitle("InBooks: 새 책 만들기").setIcon("book-plus").onClick(() => this.newBook(parent || "/")));
    }));
    this.addCommand({ id: "edit-book", name: "책 정보 편집 (저자·상태·날짜)", callback: () => this.withBook(b => this.editBook(b)) });
    this.addCommand({ id: "open-book", name: "책 대시보드 열기", callback: () => this.pickBook(b => this.app.workspace.getLeaf().openFile(b.file)) });
    this.addCommand({ id: "add-character", name: "인물 추가", callback: () => this.withBook(b => this.addCharacter(b)) });
    this.addCommand({ id: "add-relation", name: "관계 추가", callback: () => this.withBook(b => this.addRelation(b)) });
    this.addCommand({ id: "add-event", name: "사건 추가", callback: () => this.withBook(b => this.addEvent(b)) });
    this.addCommand({ id: "write-plot", name: "줄거리 쓰기", callback: () => this.withBook(b => this.writePlot(b)) });
    this.addCommand({ id: "write-summary", name: "요약 쓰기", callback: () => this.withBook(b => this.writeSummary(b)) });
    this.addCommand({ id: "write-review", name: "서평 쓰기", callback: () => this.withBook(b => this.writeReview(b)) });
    this.addCommand({ id: "migrate-all", name: "이전 구조의 책 모두 변환 (책 = 노트 1개)", callback: () => this.migrateAll() });
    this.addCommand({ id: "add-quote", name: "명문장 저장", callback: () => this.withBook(b => this.addQuote(b)) });
    this.addCommand({
      id: "save-selection-quote", name: "선택한 텍스트를 명문장으로 저장",
      editorCallback: (ed: Editor) => this.withBook(b => this.addQuote(b, ed.getSelection())),
    });
    // Book notes open with their properties folded (the dashboard shows and edits all of them); a click unfolds.
    this.registerEvent(this.app.workspace.on("file-open", f => { if (f && this.store.bookOf(f)) this.foldProperties(); }));
    this.app.workspace.onLayoutReady(() => { if (this.store.bookOf(this.app.workspace.getActiveFile())) this.foldProperties(); });
    // Also in the editor's context menu (long-press menu on mobile).
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, ed) => {
      const text = ed.getSelection();
      if (text) menu.addItem(i => i.setTitle("InBooks 명문장으로 저장").setIcon("quote").onClick(() => this.withBook(b => this.addQuote(b, text))));
    }));
  }

  /** Use the book of the active note, else ask which book. Old-style books must be converted first. */
  withBook(fn: (b: Book) => void) {
    const run = (b: Book) => (b.legacy ? new Notice("이전 구조의 책입니다. 대시보드에서 ‘새 구조로 변환’을 먼저 누르세요.") : fn(b));
    const b = this.store.bookOf(this.app.workspace.getActiveFile());
    if (b) return run(b);
    this.pickBook(run);
  }
  /** Always ask which book, even inside a book note. */
  private pickBook(fn: (b: Book) => void) {
    const books = this.store.books();
    if (!books.length) return new Notice("먼저 ‘새 책 만들기’로 책을 만드세요.");
    new BookSuggest(this.app, books, fn).open();
  }

  newBook(parent?: string) { new BookModal(this.app, this.store, f => this.app.workspace.getLeaf().openFile(f), undefined, parent).open(); }
  editBook(b: Book) { new BookModal(this.app, this.store, () => {}, b).open(); }
  /** `next` opens a new form with fresh data, for 저장 후 계속 추가. */
  private openAdd(form: Form, next: () => void) { form.again = next; form.open(); }
  addCharacter(b: Book) {
    this.openAdd(new CharacterModal(this.app, this.store, b, undefined, this.settings.lastAvatar, id => { this.settings.lastAvatar = id; void this.saveSettings(); }),
      () => this.addCharacter(b));
  }
  editCharacter(b: Book, c: Character) { new CharacterModal(this.app, this.store, b, c).open(); }
  async addRelation(b: Book, from?: string, to?: string) {
    const d = await this.store.load(b);
    if (d.chars.items.length < 2) return new Notice("관계를 만들려면 인물이 2명 이상 필요합니다.");
    const form = new RelationModal(this.app, this.store, b, d.chars.items, d.rels.items, from, to);
    if (to) form.open(); // one given pair (graph): nothing to continue with
    else this.openAdd(form, () => this.addRelation(b, form.from)); // the next relation starts from the same person
  }
  writeSummary(b: Book) {
    new TextModal(this.app, `요약: ${b.title}`, "한두 줄로 이 책을 요약해 두세요.", b.summary, v => this.store.setSummary(b, v, b.summary)).open();
  }
  // plot and review are read again on opening, so the modal never starts from an outdated screen
  async writePlot(b: Book) {
    const { plot } = await this.store.load(b);
    new TextModal(this.app, `줄거리: ${b.title}`, "줄거리 (마크다운)", plot, v => this.store.setPlot(b, v, plot), true).open();
  }
  async writeReview(b: Book) { const { review } = await this.store.load(b); new ReviewModal(this.app, this.store, b, b.rating, review).open(); }
  async addEvent(b: Book) { this.openAdd(new EventModal(this.app, this.store, b, (await this.store.load(b)).chars.items), () => this.addEvent(b)); }
  async editEvent(b: Book, e: BookEvent) { new EventModal(this.app, this.store, b, (await this.store.load(b)).chars.items, e).open(); }
  async addQuote(b: Book, text = "") { this.openAdd(new QuoteModal(this.app, this.store, b, (await this.store.load(b)).chars.items, text), () => this.addQuote(b)); }
  async editQuote(b: Book, q: Quote) { new QuoteModal(this.app, this.store, b, (await this.store.load(b)).chars.items, "", q).open(); }
  saveSettings() { return this.saveData(this.settings); }

  // shortcut: no public API folds properties, so this clicks Obsidian's own fold heading; if that DOM changes, notes just open unfolded.
  private foldProperties() {
    window.setTimeout(() => {
      // editing and reading mode each have their own properties box
      this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl.querySelectorAll(".metadata-container:not(.is-collapsed)")
        .forEach(box => box.querySelector<HTMLElement>(".metadata-properties-heading")?.click());
    }, 100);
  }

  /** Old folder-per-book → one note; opens the new note. */
  migrate(b: Book) {
    new ConfirmModal(this.app, `‘${b.title}’을(를) 노트 1개로 변환할까요? 인물 노트의 메모는 ‘인물 메모’ 섹션으로 옮겨지고, 이전 폴더는 InBooks 파일만 있을 때 휴지통으로 이동합니다.`, async () => {
      try {
        const { file, trashed } = await this.store.migrate(b);
        new Notice(trashed ? `변환 완료: ${file.path}` : `변환 완료: ${file.path}\n이전 폴더에 다른 파일이 있어 폴더는 그대로 두었습니다.`);
        await this.app.workspace.getLeaf().openFile(file);
      } catch (e) { new Notice(`변환 실패: ${e instanceof Error ? e.message : e}`); }
    }, "변환").open();
  }
  migrateAll() {
    const old = this.store.books().filter(b => b.legacy);
    if (!old.length) return new Notice("변환할 이전 구조의 책이 없습니다.");
    new ConfirmModal(this.app, `이전 구조의 책 ${old.length}권을 노트 1개씩으로 변환할까요?`, async () => {
      let ok = 0;
      for (const b of old) {
        try { await this.store.migrate(b); ok++; }
        catch (e) { new Notice(`‘${b.title}’ 변환 실패: ${e instanceof Error ? e.message : e}`); }
      }
      new Notice(`${ok}/${old.length}권 변환 완료`);
    }, "변환").open();
  }
}

class InBooksSettings extends PluginSettingTab {
  constructor(app: App, private plugin: InBooksPlugin) { super(app, plugin); }
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("책 저장 폴더")
      .setDesc("새 책 노트가 이 폴더에 만들어집니다. 이미 만든 책은 옮겨지지 않습니다.")
      .addText(t => t.setPlaceholder("InBooks").setValue(this.plugin.settings.rootFolder).onChange(async v => {
        this.plugin.settings.rootFolder = v.trim();
        await this.plugin.saveSettings();
      }));
  }
}
