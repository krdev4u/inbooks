import { App, Editor, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, SettingDefinitionControl, TFolder, moment, normalizePath, requireApiVersion } from "obsidian";
import { Dashboard } from "./dashboard";
import { Book, BookEvent, Character, Quote, Store } from "./data";
import { LIBRARY, Library } from "./library";
import { BookModal, BookSuggest, CharacterModal, ConfirmModal, EventModal, Form, QuoteModal, RelationModal, ReviewModal, TextModal, report } from "./modals";
import { setLanguage, tr } from "./i18n";

interface Settings { rootFolder: string; /** avatar given to the last new character */ lastAvatar: string; language: "auto" | "ko" | "en"; foldProperties: boolean }
const DEFAULTS: Settings = { rootFolder: "InBooks", lastAvatar: "", language: "auto", foldProperties: false };

export default class InBooksPlugin extends Plugin {
  settings: Settings = { ...DEFAULTS };
  store = new Store(this.app, () => this.settings.rootFolder);

  async onload() {
    const { rootFolder, lastAvatar, language, foldProperties } = { ...DEFAULTS, ...((await this.loadData()) as Partial<Settings> | null) }; // drops 0.2.0's per-device positions
    this.settings = { rootFolder, lastAvatar, language, foldProperties };
    this.applyLanguage();
    this.addSettingTab(new InBooksSettings(this.app, this));
    this.registerMarkdownCodeBlockProcessor("inbooks", (_src, el, ctx) => ctx.addChild(new Dashboard(el, this, ctx.sourcePath)));

    this.registerView(LIBRARY, leaf => new Library(leaf, this));
    this.addRibbonIcon("library", tr("InBooks: 책 목록"), () => this.openLibrary());
    this.addCommand({ id: "open-library", name: tr("책 목록 보기"), callback: () => this.openLibrary() });
    this.addRibbonIcon("book-open", tr("InBooks: 새 책 만들기"), () => this.newBook());
    this.addCommand({ id: "new-book", name: tr("새 책 만들기"), callback: () => this.newBook() });
    // Right-click a folder inside the root folder (InBooks) → new book note in that folder.
    // On an old-style book folder (or inside one) the new book goes next to it, never inside it.
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof TFolder)) return;
      const root = normalizePath(this.settings.rootFolder || "/");
      if (root !== "/" && file.path !== root && !file.path.startsWith(root + "/")) return; // only inside the InBooks folder
      const book = this.store.bookOf(file);
      const parent = book ? book.file.parent?.parent?.path ?? "/" : file.path;
      menu.addItem(i => i.setTitle(tr("InBooks: 새 책 만들기")).setIcon("book-plus").onClick(() => this.newBook(parent || "/")));
    }));
    this.addCommand({ id: "edit-book", name: tr("책 정보 편집 (저자·상태·날짜)"), callback: () => this.withBook(b => this.editBook(b)) });
    this.addCommand({ id: "open-book", name: tr("책 대시보드 열기"), callback: () => this.pickBook(b => this.app.workspace.getLeaf().openFile(b.file)) });
    this.addCommand({ id: "add-character", name: tr("인물 추가"), callback: () => this.withBook(b => this.addCharacter(b)) });
    this.addCommand({ id: "add-relation", name: tr("관계 추가"), callback: () => this.withBook(b => this.addRelation(b)) });
    this.addCommand({ id: "add-event", name: tr("사건 추가"), callback: () => this.withBook(b => this.addEvent(b)) });
    this.addCommand({ id: "write-plot", name: tr("줄거리 쓰기"), callback: () => this.withBook(b => this.writePlot(b)) });
    this.addCommand({ id: "write-summary", name: tr("요약 쓰기"), callback: () => this.withBook(b => this.writeSummary(b)) });
    this.addCommand({ id: "write-review", name: tr("서평 쓰기"), callback: () => this.withBook(b => this.writeReview(b)) });
    this.addCommand({ id: "migrate-all", name: tr("이전 구조의 책 모두 변환 (책 = 노트 1개)"), callback: () => this.migrateAll() });
    this.addCommand({ id: "add-quote", name: tr("명문장 저장"), callback: () => this.withBook(b => this.addQuote(b)) });
    this.addCommand({
      id: "save-selection-quote", name: tr("선택한 텍스트를 명문장으로 저장"),
      editorCallback: (ed: Editor) => this.withBook(b => this.addQuote(b, ed.getSelection())),
    });
    // Optional: book notes open with their properties folded (the dashboard shows and edits all of them); a click unfolds.
    this.registerEvent(this.app.workspace.on("file-open", f => { if (f && this.store.bookOf(f)) this.foldProperties(); }));
    this.app.workspace.onLayoutReady(() => { if (this.store.bookOf(this.app.workspace.getActiveFile())) this.foldProperties(); });
    // Also in the editor's context menu (long-press menu on mobile).
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, ed) => {
      const text = ed.getSelection();
      if (text) menu.addItem(i => i.setTitle(tr("InBooks 명문장으로 저장")).setIcon("quote").onClick(() => this.withBook(b => this.addQuote(b, text))));
    }));
  }

  /** Show the open book list, or open one in a new tab. */
  private async openLibrary() {
    const { workspace } = this.app;
    const leaf = workspace.getLeavesOfType(LIBRARY)[0] ?? workspace.getLeaf("tab");
    await leaf.setViewState({ type: LIBRARY, active: true });
    workspace.setActiveLeaf(leaf, { focus: true });
  }

  /** Use the book of the active note, else ask which book. Old-style books must be converted first. */
  withBook(fn: (b: Book) => unknown) {
    const run = (b: Book) => (b.legacy ? new Notice(tr("이전 구조의 책입니다. 대시보드에서 ‘새 구조로 변환’을 먼저 누르세요.")) : report(fn(b)));
    const b = this.store.bookOf(this.app.workspace.getActiveFile());
    if (b) return run(b);
    this.pickBook(run);
  }
  /** Always ask which book, even inside a book note. */
  private pickBook(fn: (b: Book) => unknown) {
    const books = this.store.books();
    if (!books.length) return new Notice(tr("먼저 ‘새 책 만들기’로 책을 만드세요."));
    new BookSuggest(this.app, books, b => report(fn(b))).open();
  }

  newBook(parent?: string) { new BookModal(this.app, this.store, f => report(this.app.workspace.getLeaf().openFile(f)), undefined, parent).open(); }
  editBook(b: Book) { new BookModal(this.app, this.store, () => {}, b).open(); }
  /** `next` opens a new form with fresh data, for 저장 후 계속 추가. */
  private openAdd(form: Form, next: () => unknown) { form.again = () => report(next()); form.open(); }
  addCharacter(b: Book, name = "") {
    const form = new CharacterModal(this.app, this.store, b, undefined, this.settings.lastAvatar, id => { this.settings.lastAvatar = id; void this.saveSettings(); });
    form.name = name;
    this.openAdd(form, () => this.addCharacter(b));
  }
  editCharacter(b: Book, c: Character) { new CharacterModal(this.app, this.store, b, c).open(); }
  async addRelation(b: Book, from?: string, to?: string) {
    const d = await this.store.load(b);
    if (d.chars.items.length < 2) return new Notice(tr("관계를 만들려면 인물이 2명 이상 필요합니다."));
    const form = new RelationModal(this.app, this.store, b, d.chars.items, d.rels.items, from, to);
    if (to) form.open(); // one given pair (graph): nothing to continue with
    else this.openAdd(form, () => this.addRelation(b, form.from)); // the next relation starts from the same person
  }
  writeSummary(b: Book) {
    new TextModal(this.app, tr("요약: {0}", b.title), tr("한두 줄로 이 책을 요약해 두세요."), b.summary, v => this.store.setSummary(b, v, b.summary)).open();
  }
  // plot and review are read again on opening, so the modal never starts from an outdated screen
  async writePlot(b: Book) {
    const { plot } = await this.store.load(b);
    new TextModal(this.app, tr("줄거리: {0}", b.title), tr("줄거리 (마크다운)"), plot, v => this.store.setPlot(b, v, plot), true).open();
  }
  async writeReview(b: Book) { const { review } = await this.store.load(b); new ReviewModal(this.app, this.store, b, b.rating, review).open(); }
  async addEvent(b: Book) { this.openAdd(new EventModal(this.app, this.store, b, (await this.store.load(b)).chars.items), () => this.addEvent(b)); }
  async editEvent(b: Book, e: BookEvent) { new EventModal(this.app, this.store, b, (await this.store.load(b)).chars.items, e).open(); }
  async addQuote(b: Book, text = "") { this.openAdd(new QuoteModal(this.app, this.store, b, (await this.store.load(b)).chars.items, text), () => this.addQuote(b)); }
  async editQuote(b: Book, q: Quote) { new QuoteModal(this.app, this.store, b, (await this.store.load(b)).chars.items, "", q).open(); }
  /** moment follows the language chosen in Obsidian. */
  applyLanguage() { setLanguage(this.settings.language, moment.locale()); }
  saveSettings() { return this.saveData(this.settings); }

  // shortcut: no public API folds properties, so this clicks Obsidian's own fold heading; if that DOM changes, notes just open unfolded.
  private foldProperties() {
    if (!this.settings.foldProperties) return;
    window.setTimeout(() => {
      // editing and reading mode each have their own properties box
      this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl.querySelectorAll(".metadata-container:not(.is-collapsed)")
        .forEach(box => box.querySelector<HTMLElement>(".metadata-properties-heading")?.click());
    }, 100);
  }

  /** Old folder-per-book → one note; opens the new note. */
  migrate(b: Book) {
    new ConfirmModal(this.app, tr("‘{0}’을(를) 노트 1개로 변환할까요? 인물 노트의 메모는 ‘인물 메모’ 섹션으로 옮겨지고, 이전 폴더는 InBooks 파일만 있을 때 휴지통으로 이동합니다.", b.title), async () => {
      try {
        const { file, trashed } = await this.store.migrate(b);
        new Notice(trashed ? tr("변환 완료: {0}", file.path) : tr("변환 완료: {0}\n이전 폴더에 다른 파일이 있어 폴더는 그대로 두었습니다.", file.path));
        await this.app.workspace.getLeaf().openFile(file);
      } catch (e) { new Notice(tr("변환 실패: {0}", e instanceof Error ? e.message : String(e))); }
    }, tr("변환")).open();
  }
  migrateAll() {
    const old = this.store.books().filter(b => b.legacy);
    if (!old.length) return new Notice(tr("변환할 이전 구조의 책이 없습니다."));
    new ConfirmModal(this.app, tr("이전 구조의 책 {0}권을 노트 1개씩으로 변환할까요?", old.length), async () => {
      let ok = 0;
      for (const b of old) {
        try { await this.store.migrate(b); ok++; }
        catch (e) { new Notice(tr("‘{0}’ 변환 실패: {1}", b.title, e instanceof Error ? e.message : String(e))); }
      }
      new Notice(tr("{0}/{1}권 변환 완료", ok, old.length));
    }, tr("변환")).open();
  }
}

type SettingKey = "language" | "rootFolder" | "foldProperties";

class InBooksSettings extends PluginSettingTab {
  constructor(app: App, private plugin: InBooksPlugin) { super(app, plugin); }

  /** Obsidian 1.13+ draws the tab from this and finds the settings in its search. */
  getSettingDefinitions(): SettingDefinitionControl<SettingKey>[] {
    return [
      {
        name: "언어 / Language",
        desc: tr("명령어와 리본 이름은 플러그인을 껐다 켜면 바뀝니다. 새 책 노트의 섹션 제목도 이 언어로 만들어지고, 이미 만든 책은 원래 언어를 유지합니다."),
        control: { type: "dropdown", key: "language", options: { auto: tr("자동 (Obsidian 언어)"), ko: "한국어", en: "English" } },
      },
      {
        name: tr("책 저장 폴더"),
        desc: tr("새 책 노트가 이 폴더에 만들어집니다. 이미 만든 책은 옮겨지지 않습니다."),
        control: { type: "text", key: "rootFolder", placeholder: "InBooks" },
      },
      {
        name: tr("책 노트를 열 때 속성 접기"),
        desc: tr("책 정보는 대시보드에 이미 보이므로 노트 위쪽의 속성 영역을 접어 둡니다."),
        control: { type: "toggle", key: "foldProperties" },
      },
    ];
  }

  async setControlValue(key: SettingKey, value: unknown) {
    const s = this.plugin.settings;
    if (key === "language") s.language = value as Settings["language"];
    else if (key === "rootFolder") s.rootFolder = (value as string).trim();
    else s.foldProperties = value as boolean;
    if (key === "language") this.plugin.applyLanguage();
    await this.plugin.saveSettings();
    if (key !== "language") return;
    // show the tab in the new language
    if (requireApiVersion("1.13.0")) this.update(); else this.display();
  }

  /** Obsidian before 1.13: draws the same definitions. */
  display() {
    this.containerEl.empty();
    for (const { name, desc, control: c } of this.getSettingDefinitions()) {
      const row = new Setting(this.containerEl).setName(name).setDesc(desc ?? "");
      const value = this.plugin.settings[c.key], set = (v: unknown) => this.setControlValue(c.key, v);
      if (c.type === "dropdown") row.addDropdown(d => d.addOptions(c.options).setValue(value as string).onChange(set));
      else if (c.type === "text") row.addText(t => t.setPlaceholder(c.placeholder ?? "").setValue(value as string).onChange(set));
      else if (c.type === "toggle") row.addToggle(t => t.setValue(value as boolean).onChange(set));
    }
  }
}
