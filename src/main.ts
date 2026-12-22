import { App, Editor, Notice, Plugin, PluginSettingTab, Setting } from "obsidian";
import { Dashboard } from "./dashboard";
import { Book, Character, Store } from "./data";
import { BookModal, BookSuggest, CharacterModal, EventModal, QuoteModal, RelationModal, ReviewModal } from "./modals";

interface Settings {
  rootFolder: string;
  /** Graph node positions by character note path. */
  positions: Record<string, { x: number; y: number }>;
}
const DEFAULTS: Settings = { rootFolder: "InBooks", positions: {} };

export default class InBooksPlugin extends Plugin {
  settings: Settings = { ...DEFAULTS };
  store = new Store(this.app, () => this.settings.rootFolder);

  async onload() {
    this.settings = { ...DEFAULTS, positions: {}, ...(await this.loadData()) };
    this.addSettingTab(new InBooksSettings(this.app, this));
    this.registerMarkdownCodeBlockProcessor("inbooks", (_src, el, ctx) => ctx.addChild(new Dashboard(el, this, ctx.sourcePath)));

    this.addRibbonIcon("book-open", "InBooks: 새 책 만들기", () => this.newBook());
    this.addCommand({ id: "new-book", name: "새 책 만들기", callback: () => this.newBook() });
    this.addCommand({ id: "open-book", name: "책 대시보드 열기", callback: () => this.withBook(b => this.app.workspace.getLeaf().openFile(b.file)) });
    this.addCommand({ id: "add-character", name: "인물 추가", callback: () => this.withBook(b => this.addCharacter(b)) });
    this.addCommand({ id: "add-relation", name: "관계 추가", callback: () => this.withBook(b => this.addRelation(b)) });
    this.addCommand({ id: "add-event", name: "사건 추가", callback: () => this.withBook(b => this.addEvent(b)) });
    this.addCommand({ id: "write-review", name: "서평 쓰기", callback: () => this.withBook(b => this.writeReview(b)) });
    this.addCommand({ id: "add-quote", name: "좋은 문장 저장", callback: () => this.withBook(b => this.addQuote(b)) });
    this.addCommand({
      id: "save-selection-quote", name: "선택한 텍스트를 문장으로 저장",
      editorCallback: (ed: Editor) => this.withBook(b => this.addQuote(b, ed.getSelection())),
    });
    // Also in the editor's context menu (long-press menu on mobile).
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, ed) => {
      const text = ed.getSelection();
      if (text) menu.addItem(i => i.setTitle("InBooks 문장으로 저장").setIcon("quote").onClick(() => this.withBook(b => this.addQuote(b, text))));
    }));
  }

  /** Use the book of the active note, else ask which book. */
  withBook(fn: (b: Book) => void) {
    const b = this.store.bookOf(this.app.workspace.getActiveFile());
    if (b) return fn(b);
    const books = this.store.books();
    if (!books.length) return new Notice("먼저 ‘새 책 만들기’로 책을 만드세요.");
    new BookSuggest(this.app, books, fn).open();
  }

  newBook() { new BookModal(this.app, this.store, f => this.app.workspace.getLeaf().openFile(f)).open(); }
  addCharacter(b: Book) { new CharacterModal(this.app, this.store, b).open(); }
  editCharacter(b: Book, c: Character) { new CharacterModal(this.app, this.store, b, c).open(); }
  addRelation(b: Book, from?: Character, to?: Character) {
    const chars = this.store.characters(b);
    if (chars.length < 2) return new Notice("관계를 만들려면 인물이 2명 이상 필요합니다.");
    new RelationModal(this.app, this.store, chars, from, to).open();
  }
  async writeReview(b: Book) { new ReviewModal(this.app, this.store, b, b.rating, await this.store.review(b)).open(); }
  saveSettings() { return this.saveData(this.settings); }
  addEvent(b: Book) { new EventModal(this.app, this.store, b, this.store.characters(b)).open(); }
  addQuote(b: Book, text = "") { new QuoteModal(this.app, this.store, b, this.store.characters(b), text).open(); }
}

class InBooksSettings extends PluginSettingTab {
  constructor(app: App, private plugin: InBooksPlugin) { super(app, plugin); }
  display() {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("책 저장 폴더")
      .setDesc("새 책을 만들 때 이 폴더 아래에 책 폴더가 생깁니다. 이미 만든 책은 옮겨지지 않습니다.")
      .addText(t => t.setPlaceholder("InBooks").setValue(this.plugin.settings.rootFolder).onChange(async v => {
        this.plugin.settings.rootFolder = v.trim();
        await this.plugin.saveSettings();
      }));
  }
}
