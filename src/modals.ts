import { App, DropdownComponent, FuzzySuggestModal, Modal, Notice, Setting, TFile, TextAreaComponent, TextComponent, setIcon } from "obsidian";
import { AGES, Age, BEINGS, GENDERS, Gender, VARIANTS, avatarId, avatarUri, parseAvatarId } from "./avatars";
import { Book, BookEvent, BookInfo, Character, Quote, REL_TYPES, Relation, STATUS, Store, statusOf, today } from "./data";
import { BAD_FILE, BAD_NAME, MBTI } from "./parse";
import { Key, tr } from "./i18n";

/** Run an action; a failure (e.g. the note changed meanwhile) is shown instead of thrown away. */
export const report = (p: unknown) => { Promise.resolve(p).catch(e => new Notice(e instanceof Error ? e.message : String(e))); };

/** Base form: subclasses fill `fields`, implement submit(); errors are shown and keep the modal open. */
export abstract class Form extends Modal {
  private initial = "";
  private closing = false; // saved, or the user chose to discard
  private saving = false;
  /** Set for "add" forms: opens the next empty one, and shows the 저장 후 계속 추가 button. */
  again?: () => void;
  constructor(app: App, private heading: string) { super(app); }
  abstract fields(el: HTMLElement): void;
  abstract submit(): Promise<void>;

  onOpen() {
    this.titleEl.setText(this.heading);
    this.contentEl.addClass("inbooks-form");
    this.fields(this.contentEl);
    const buttons = new Setting(this.contentEl);
    if (this.again) {
      buttons.addButton(b => b.setButtonText(tr("저장 후 계속 추가")).setTooltip("Ctrl/Cmd+Shift+Enter").onClick(() => void this.save(true)));
      this.scope.register(["Mod", "Shift"], "Enter", () => { void this.save(true); return false; });
    }
    buttons.addButton(b => b.setButtonText(tr("저장")).setCta().onClick(() => void this.save()));
    // Enter saves; in a textarea (newline) or on a button (press it) Enter keeps its normal job, Ctrl/Cmd+Enter saves.
    this.scope.register([], "Enter", e => {
      // by tag name: instanceof fails in popout windows, which have their own element classes
      if (["TEXTAREA", "BUTTON"].includes((e.target as HTMLElement | null)?.tagName ?? "")) return true;
      void this.save();
      return false;
    });
    this.scope.register(["Mod"], "Enter", () => { void this.save(); return false; });
    this.contentEl.querySelector<HTMLElement>("input, textarea, select")?.focus();
    this.initial = this.snapshot();
  }
  /** Everything the user can change: field values and which buttons/toggles are on. */
  private snapshot() {
    return JSON.stringify([...this.contentEl.querySelectorAll<HTMLElement>("input, textarea, select, button, .checkbox-container")]
      .map((e: HTMLElement) => (e as HTMLInputElement).value || /\bis-(active|on|enabled)\b/.test(e.className)));
  }
  /** Esc, the × and a click outside all come here: ask before throwing away typed text. */
  close() {
    if (this.closing || this.snapshot() === this.initial) return super.close();
    new ConfirmModal(this.app, tr("저장하지 않은 내용이 있습니다. 저장하지 않고 닫을까요?"), () => { this.closing = true; super.close(); }, tr("저장하지 않고 닫기"), tr("계속 작성")).open();
  }
  onClose() { this.contentEl.empty(); }

  private async save(more = false) {
    if (this.saving) return; // a second Enter must not save twice
    this.saving = true;
    try {
      await this.submit();
      this.closing = true;
      this.close();
      if (more) { new Notice(tr("저장했습니다. 이어서 추가하세요.")); this.again?.(); }
    }
    catch (e) { new Notice(e instanceof Error ? e.message : String(e)); }
    finally { this.saving = false; }
  }

  protected text(el: HTMLElement, name: string, value: string, set: (v: string) => void, area = false) {
    const s = new Setting(el).setName(name);
    let field!: TextComponent | TextAreaComponent;
    if (area) s.addTextArea(t => { field = t.setValue(value).onChange(set); }).settingEl.addClass("inbooks-wide");
    else s.addText(t => { field = t.setValue(value).onChange(set); });
    return field;
  }
  protected select(el: HTMLElement, name: string, opts: Record<string, string>, value: string, set: (v: string) => void) {
    let field!: DropdownComponent;
    new Setting(el).setName(name).addDropdown(d => { field = d.addOptions(opts).setValue(value).onChange(set); });
    return field;
  }
}

const checkName = (n: string, what: string, bad: RegExp, chars: string) => {
  if (!n) throw new Error(tr("{0}을(를) 입력하세요.", what));
  if (bad.test(n)) throw new Error(tr("{0}에 다음 문자는 쓸 수 없습니다: {1}", what, chars));
};

const DATES = [["published", "출판일"], ["started", "독서 시작일"], ["finished", "완료일"]] as const;

/** New book (no `book`) or edit the info of an existing one. */
export class BookModal extends Form {
  title = "";
  info: BookInfo;
  constructor(app: App, private store: Store, private done: (f: TFile) => void, private book?: Book, private parent?: string) {
    super(app, book ? tr("책 정보: {0}", book.title) : parent ? tr("새 책 만들기 — {0}", parent === "/" ? tr("볼트 최상위") : parent) : tr("새 책 만들기"));
    this.info = book
      ? { author: book.author, status: statusOf(book), published: book.published, started: book.started, finished: book.finished }
      : { author: "", status: "reading", published: "", started: today(), finished: "" };
  }
  fields(el: HTMLElement) {
    if (!this.book) this.text(el, tr("제목"), "", v => (this.title = v.trim()));
    this.text(el, tr("저자"), this.info.author, v => (this.info.author = v.trim()));
    this.select(el, tr("상태"), Object.fromEntries(Object.entries(STATUS).map(([k, label]) => [k, tr(label)])), this.info.status, v => {
      this.info.status = v;
      if (this.book || !startField) return;
      // a new book starts today, unless it is only planned
      if (v === "planned" && this.info.started === today()) startField.setValue((this.info.started = ""));
      else if (v !== "planned" && !this.info.started) startField.setValue((this.info.started = today()));
    });
    let startField: TextComponent | undefined;
    for (const [k, label] of DATES)
      new Setting(el).setName(tr(label)).addText(t => { t.inputEl.type = "date"; t.setValue(this.info[k]).onChange(v => (this.info[k] = v)); if (k === "started") startField = t; });
  }
  async submit() {
    const { started, finished } = this.info;
    if (started && finished && finished < started) throw new Error(tr("완료일이 독서 시작일보다 빠릅니다."));
    if (this.book) { await this.store.setInfo(this.book, this.info); return; }
    checkName(this.title, tr("제목"), BAD_FILE, `\\ / : * ? " < > | # ^ [ ]`);
    this.done(await this.store.createBook(this.title, this.info, this.parent));
  }
}

export class CharacterModal extends Form {
  name: string; aliases: string; mbti: string; summary: string; firstPage: string; g: Gender; a: Age; v: number;
  private gallery!: HTMLElement;
  private ageRow!: HTMLElement;
  private styleRow!: HTMLElement;

  constructor(app: App, private store: Store, private book: Book, private existing?: Character, lastAvatar = "", private picked: (avatar: string) => void = () => {}) {
    super(app, existing ? tr("인물 편집: {0}", existing.name) : tr("인물 추가"));
    // a new character starts in the group picked last time, on the next face so people don't all look alike
    const last = parseAvatarId(lastAvatar || avatarId("male", "young", VARIANTS - 1));
    const av = existing ? parseAvatarId(existing.avatar) : { ...last, v: (last.v >= VARIANTS ? VARIANTS : 0) + (last.v + 1) % VARIANTS };
    this.name = existing?.name ?? "";
    this.aliases = existing?.aliases.join(", ") ?? "";
    this.mbti = existing?.mbti ?? "";
    this.summary = existing?.summary ?? "";
    this.firstPage = existing?.firstPage ?? "";
    ({ g: this.g, a: this.a, v: this.v } = av);
  }

  fields(el: HTMLElement) {
    this.text(el, tr("이름"), this.name, v => (this.name = v.trim()));
    el.createDiv({ cls: "inbooks-label", text: tr("아바타") });
    const toggles = <K extends string>(items: readonly (readonly [K, Key])[], get: () => K, set: (k: K) => void) => {
      const row = el.createDiv("inbooks-toggles");
      for (const [k, label] of items) {
        const b = row.createEl("button", { text: tr(label) });
        b.toggleClass("is-active", get() === k);
        b.onclick = () => { set(k); row.querySelectorAll("button").forEach(x => x.removeClass("is-active")); b.addClass("is-active"); this.drawGallery(); };
      }
      return row;
    };
    toggles(GENDERS, () => this.g, k => (this.g = k));
    this.ageRow = toggles(AGES, () => this.a, k => (this.a = k));
    this.styleRow = toggles([["drawn", "그림"], ["emoji", "이모지"]] as const, () => (this.v < VARIANTS ? "drawn" : "emoji"), k => (this.v = (this.v % VARIANTS) + (k === "emoji" ? VARIANTS : 0)));
    this.gallery = el.createDiv("inbooks-gallery");
    this.drawGallery();
    this.text(el, tr("별칭 (쉼표로 구분)"), this.aliases, v => (this.aliases = v));
    this.select(el, "MBTI", { "": tr("선택 안 함"), ...Object.fromEntries(MBTI.map(t => [t, t])) }, this.mbti, v => (this.mbti = v));
    this.text(el, tr("한 줄 소개"), this.summary, v => (this.summary = v.trim()));
    this.text(el, tr("첫 등장 페이지"), this.firstPage, v => (this.firstPage = v.trim()));
  }

  private drawGallery() {
    this.gallery.empty();
    // 존재 has no age: all 30 emoji are shown at once (the age row is hidden)
    const being = this.g === "other";
    this.ageRow.toggle(!being);
    this.styleRow.toggle(!being);
    const base = this.v < VARIANTS ? 0 : VARIANTS; // drawn or emoji; kept while 존재 is shown
    this.gallery.toggleClass("is-beings", being);
    const picks = being
      ? BEINGS.map((e, i) => ({ a: AGES[Math.floor(i / VARIANTS)][0], v: base + i % VARIANTS, label: e }))
      : Array.from({ length: VARIANTS }, (_, v) => ({ a: this.a, v: base + v, label: tr("아바타 {0}", v + 1) }));
    for (const p of picks) {
      const b = this.gallery.createEl("button", { cls: "inbooks-avatar-pick", attr: { "aria-label": p.label } });
      b.createEl("img", { attr: { src: avatarUri(avatarId(this.g, p.a, p.v)), alt: "" } });
      b.toggleClass("is-active", this.a === p.a && this.v === p.v);
      b.onclick = () => { this.a = p.a; this.v = p.v; this.drawGallery(); };
    }
  }

  async submit() {
    checkName(this.name, tr("이름"), BAD_NAME, `\\ / : * ? " < > | # ^ [ ] ( ) ↔ → ← , %`);
    await this.store.saveCharacter(this.book, {
      name: this.name,
      aliases: this.aliases.split(",").map(s => s.trim()).filter(Boolean),
      mbti: this.mbti, avatar: avatarId(this.g, this.a, this.v), summary: this.summary, firstPage: this.firstPage,
    }, this.existing);
    if (!this.existing) this.picked(avatarId(this.g, this.a, this.v));
  }
}

/** Five clickable stars; `pick(n)` gets 1–5. */
export function stars(el: HTMLElement, value: number, pick: (n: number) => void) {
  const row = el.createDiv({ cls: "inbooks-stars", attr: { role: "radiogroup", "aria-label": tr("별점") } });
  for (let n = 1; n <= 5; n++) {
    const b = row.createEl("button", { cls: "inbooks-star", attr: { role: "radio", "aria-checked": String(n === value), "aria-label": tr("별 {0}개", n) } });
    b.toggleClass("is-on", n <= value);
    setIcon(b, "star");
    b.onclick = () => pick(n);
  }
  return row;
}

const charOpts = (cs: Character[]) => Object.fromEntries(cs.map(c => [c.name, c.name]));

export class RelationModal extends Form {
  from: string; to: string; type = "friend"; note = "";
  /** both ways, A → B or B → A */
  dir: "both" | "to" | "back" = "both";
  private hint!: HTMLElement;
  private typeField!: DropdownComponent;
  private noteField!: { setValue(v: string): unknown };
  private dirField!: DropdownComponent;
  private loaded: string | undefined; // the values filled in from an existing relation
  constructor(app: App, private store: Store, private book: Book, private chars: Character[], private rels: Relation[], from?: string, to?: string) {
    super(app, tr("관계 설정"));
    this.from = from ?? chars[0]?.name ?? "";
    // default to someone not related yet, so adding a relation doesn't start by changing one
    const others = chars.filter(c => c.name !== this.from).map(c => c.name);
    this.to = to ?? others.find(n => !rels.some(r => (r.a === this.from && r.b === n) || (r.a === n && r.b === this.from))) ?? others[0] ?? "";
    // Opening on an existing pair edits that relation.
    const cur = this.existing();
    if (cur) { this.type = cur.type; this.note = cur.note; this.dir = this.dirOf(cur); this.loaded = this.values(); }
  }
  private existing() {
    const { from: a, to: b } = this;
    return a !== b ? this.rels.find(r => (r.a === a && r.b === b) || (r.a === b && r.b === a)) : undefined;
  }
  /** The pair changed: show its relation, or clear one filled in from the previous pair (not what the user typed). */
  private pairChanged() {
    const cur = this.existing(), untouched = this.loaded === this.values();
    if (cur) this.fill(cur.type, cur.note, this.dirOf(cur));
    else if (untouched) this.fill("friend", "", "both");
    this.loaded = cur && this.values();
    this.updateHint();
  }
  private dirOf(r: Relation) { return !r.dir ? "both" : r.a === this.from ? "to" : "back"; }
  private values() { return JSON.stringify([this.type, this.note, this.dir]); }
  private fill(type: string, note: string, dir: RelationModal["dir"]) {
    this.type = type; this.note = note; this.dir = dir;
    this.typeField.setValue(type); this.noteField.setValue(note); this.dirField.setValue(dir);
  }
  private updateHint() {
    const cur = this.existing();
    this.hint.setText(cur ? tr("이미 ‘{0}{1}’ 관계가 있습니다. 저장하면 이 관계로 바뀝니다 (두 인물 사이 관계는 1개).", tr(REL_TYPES[cur.type].label), cur.note ? ` · ${cur.note}` : "") : "");
  }
  fields(el: HTMLElement) {
    this.select(el, tr("인물 A"), charOpts(this.chars), this.from, v => { this.from = v; this.pairChanged(); });
    this.select(el, tr("인물 B"), charOpts(this.chars), this.to, v => { this.to = v; this.pairChanged(); });
    this.hint = el.createDiv({ cls: "inbooks-hint-box", attr: { "aria-live": "polite" } });
    this.typeField = this.select(el, tr("관계"), Object.fromEntries(Object.entries(REL_TYPES).map(([k, t]) => [k, tr(t.label)])), this.type, v => (this.type = v));
    this.dirField = this.select(el, tr("방향"), { both: tr("서로 (A ↔ B)"), to: tr("한쪽 (A → B)"), back: tr("한쪽 (B → A)") }, this.dir, v => (this.dir = v as RelationModal["dir"]));
    this.noteField = this.text(el, tr("설명"), this.note, v => (this.note = v.trim()));
    this.updateHint();
  }
  async submit() {
    if (!this.from || !this.to) throw new Error(tr("인물을 선택하세요."));
    if (this.from === this.to) throw new Error(tr("서로 다른 두 인물을 선택하세요."));
    const [a, b] = this.dir === "back" ? [this.to, this.from] : [this.from, this.to];
    await this.store.setRelation(this.book, a, b, this.type, this.note, this.dir !== "both");
  }
}

/** Toggleable avatar chips for picking related characters. */
function charChips(el: HTMLElement, chars: Character[], picked: Set<string>) {
  const row = el.createDiv("inbooks-chips");
  for (const c of chars) {
    const b = row.createEl("button", { cls: "inbooks-chip" });
    b.createEl("img", { attr: { src: avatarUri(c.avatar), alt: "" } });
    b.createSpan({ text: c.name });
    b.toggleClass("is-active", picked.has(c.name));
    b.onclick = () => { picked.has(c.name) ? picked.delete(c.name) : picked.add(c.name); b.toggleClass("is-active", picked.has(c.name)); };
  }
}

export class EventModal extends Form {
  loc: string; title: string; desc: string; key: boolean; picked: Set<string>;
  constructor(app: App, private store: Store, private book: Book, private chars: Character[], private old?: BookEvent) {
    super(app, old ? tr("사건 편집") : tr("사건 추가"));
    this.loc = old?.loc ?? ""; this.title = old?.title ?? ""; this.desc = old?.desc ?? ""; this.key = old?.key ?? false;
    this.picked = new Set(old?.people ?? []);
  }
  fields(el: HTMLElement) {
    this.text(el, tr("페이지 / 챕터"), this.loc, v => (this.loc = v.trim()));
    this.text(el, tr("제목"), this.title, v => (this.title = v.trim()));
    new Setting(el).setName(tr("핵심 사건 ★")).addToggle(t => t.setValue(this.key).onChange(v => (this.key = v)));
    this.text(el, tr("설명"), this.desc, v => (this.desc = v), true);
    if (this.chars.length) { el.createDiv({ cls: "inbooks-label", text: tr("관련 인물") }); charChips(el, this.chars, this.picked); }
  }
  async submit() {
    if (!this.title) throw new Error(tr("제목을 입력하세요."));
    // keep people that are no longer characters (typed by hand) in their original order
    const people = [...this.picked].sort((a, b) => this.order(a) - this.order(b));
    await this.store.saveEvent(this.book, { loc: this.loc, key: this.key, title: this.title, desc: this.desc, people }, this.old);
  }
  private order(n: string) { const i = this.chars.findIndex(c => c.name === n); return i < 0 ? -1 : i; }
}

export class QuoteModal extends Form {
  text_: string; page: string; speaker: string; thought: string;
  constructor(app: App, private store: Store, private book: Book, private chars: Character[], quote = "", private old?: Quote) {
    super(app, old ? tr("명문장 편집") : tr("명문장 저장"));
    this.text_ = old?.text ?? quote; this.page = old?.page ?? ""; this.speaker = old?.speaker ?? ""; this.thought = old?.thought ?? "";
  }
  fields(el: HTMLElement) {
    this.text(el, tr("문장"), this.text_, v => (this.text_ = v), true);
    this.text(el, tr("페이지 (선택)"), this.page, v => (this.page = v.trim()));
    const names = this.chars.map(c => c.name);
    if (this.speaker && !names.includes(this.speaker)) names.push(this.speaker);
    this.select(el, tr("말한 인물 (선택)"), { "": "—", ...Object.fromEntries(names.map(n => [n, n])) }, this.speaker, v => (this.speaker = v));
    this.text(el, tr("내 생각 (선택)"), this.thought, v => (this.thought = v), true);
  }
  async submit() {
    if (!this.text_.trim()) throw new Error(tr("문장을 입력하세요."));
    await this.store.saveQuote(this.book, { text: this.text_, page: this.page, speaker: this.speaker, thought: this.thought }, this.old);
  }
}

export class ReviewModal extends Form {
  constructor(app: App, private store: Store, private book: Book, private rating: number, private review: string, private opened = review) { super(app, tr("서평: {0}", book.title)); }
  fields(el: HTMLElement) {
    el.createDiv({ cls: "inbooks-label", text: tr("별점") });
    const wrap = el.createDiv("inbooks-review-stars");
    const draw = () => {
      wrap.empty();
      stars(wrap, this.rating, n => { this.rating = n === this.rating ? 0 : n; draw(); });
      wrap.createSpan({ cls: "inbooks-sub", text: this.rating ? `${this.rating} / 5` : tr("선택 안 함") });
    };
    draw();
    this.text(el, tr("서평"), this.review, v => (this.review = v), true);
    el.querySelector("textarea")?.addClass("inbooks-review-text");
  }
  async submit() { await this.store.saveReview(this.book, this.rating, this.review, this.opened); }
}

/** One big text field: used for the book summary and the plot. */
export class TextModal extends Form {
  constructor(app: App, heading: string, private label: string, private value: string, private onSave: (v: string) => Promise<void>, private tall = false) { super(app, heading); }
  fields(el: HTMLElement) {
    this.text(el, this.label, this.value, v => (this.value = v), true);
    if (this.tall) el.querySelector("textarea")?.addClass("inbooks-review-text");
  }
  async submit() { await this.onSave(this.value); }
}

export class ConfirmModal extends Modal {
  constructor(app: App, private msg: string, private ok: () => unknown, private okText = tr("삭제"), private cancelText = tr("취소")) { super(app); }
  onOpen() {
    this.titleEl.setText(tr("확인"));
    this.contentEl.createEl("p", { text: this.msg });
    new Setting(this.contentEl)
      .addButton(b => b.setButtonText(this.cancelText).onClick(() => this.close()))
      .addButton(b => {
        b.setButtonText(this.okText).onClick(() => { this.close(); report(this.ok()); });
        b.buttonEl.addClass("mod-warning"); // setWarning() is deprecated, its successor needs Obsidian 1.13
      });
  }
  onClose() { this.contentEl.empty(); }
}

export class BookSuggest extends FuzzySuggestModal<Book> {
  constructor(app: App, private books: Book[], private pick: (b: Book) => void) {
    super(app);
    this.setPlaceholder(tr("책을 선택하세요"));
    const reading = (b: Book) => Number(statusOf(b) === "reading");
    this.books = [...books].sort((a, b) => reading(b) - reading(a)); // books being read first, else by title
  }
  getItems() { return this.books; }
  getItemText(b: Book) { return b.author ? `${b.title} — ${b.author}` : b.title; }
  onChooseItem(b: Book) { this.pick(b); }
}
