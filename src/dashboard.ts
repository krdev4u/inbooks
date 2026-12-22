import cytoscape from "cytoscape";
import { MarkdownRenderChild, MarkdownRenderer, Platform, TAbstractFile, debounce } from "obsidian";
import { avatarUri } from "./avatars";
import { Book, Character, REL_TYPES } from "./data";
import type InBooksPlugin from "./main";
import { ConfirmModal } from "./modals";

const TABS = [["graph", "관계도"], ["characters", "인물"], ["events", "사건"], ["quotes", "문장"]] as const;
type Tab = (typeof TABS)[number][0];

/** Renders the ```inbooks``` block: the whole book dashboard. */
export class Dashboard extends MarkdownRenderChild {
  private tab: Tab = "graph";
  private cy: cytoscape.Core | null = null;
  private ro: ResizeObserver | null = null;
  private refresh = debounce(() => this.render(), 300, true);

  constructor(el: HTMLElement, private plugin: InBooksPlugin, private sourcePath: string) { super(el); }

  onload() {
    const { app } = this.plugin;
    const touch = (f: TAbstractFile, old?: string) => {
      const b = this.book();
      if (b && (f.path.startsWith(b.folder + "/") || old?.startsWith(b.folder + "/"))) this.refresh();
    };
    this.registerEvent(app.metadataCache.on("changed", f => touch(f)));
    this.registerEvent(app.vault.on("delete", f => touch(f)));
    this.registerEvent(app.vault.on("rename", (f, old) => touch(f, old)));
    this.render();
  }
  onunload() { this.teardown(); }

  private teardown() { this.ro?.disconnect(); this.ro = null; this.cy?.destroy(); this.cy = null; }
  private book() { return this.plugin.store.bookOf(this.plugin.app.vault.getAbstractFileByPath(this.sourcePath)); }

  private async render() {
    this.teardown();
    const el = this.containerEl;
    el.empty();
    el.addClass("inbooks-dashboard");
    const book = this.book();
    if (!book) { el.createDiv({ cls: "inbooks-empty", text: "이 블록은 InBooks 책 폴더 안의 노트에서만 동작합니다." }); return; }
    const chars = this.plugin.store.characters(book);

    const actions = el.createDiv("inbooks-actions");
    const act = (text: string, fn: () => void) => { actions.createEl("button", { text }).onclick = fn; };
    act("+ 인물", () => this.plugin.addCharacter(book));
    act("+ 관계", () => this.plugin.addRelation(book));
    act("+ 사건", () => this.plugin.addEvent(book));
    act("+ 문장", () => this.plugin.addQuote(book));

    const tabs = el.createDiv({ cls: "inbooks-tabs", attr: { role: "tablist" } });
    for (const [k, label] of TABS) {
      const b = tabs.createEl("button", { text: label, attr: { role: "tab", "aria-selected": String(k === this.tab) } });
      b.toggleClass("is-active", k === this.tab);
      b.onclick = () => { this.tab = k; this.render(); };
    }
    const panel = el.createDiv("inbooks-panel");
    if (this.tab === "graph") this.graph(panel, book, chars);
    else if (this.tab === "characters") this.characters(panel, book, chars);
    else if (this.tab === "events") await this.events(panel, book, chars);
    else await this.quotes(panel, book);
  }

  private open(path: string) { this.plugin.app.workspace.openLinkText(path, this.sourcePath); }

  private graph(panel: HTMLElement, book: Book, chars: Character[]) {
    if (!chars.length) { panel.createDiv({ cls: "inbooks-empty", text: "인물을 추가하면 관계도가 그려집니다." }); return; }
    const store = this.plugin.store;
    const edges: cytoscape.ElementDefinition[] = [];
    for (const c of chars) c.relations.forEach((r, i) => {
      const target = store.resolve(r.to, c.file.path);
      if (!target || !chars.some(o => o.file === target)) return;
      const t = REL_TYPES[r.type] ?? REL_TYPES.other;
      edges.push({ data: { id: `${c.file.path}#${i}`, source: c.file.path, target: target.path, label: r.note ? `${t.label}: ${r.note}` : t.label, color: t.color } });
    });
    const box = panel.createDiv({ cls: "inbooks-graph", attr: { "aria-label": `${book.title} 인물 관계도` } });
    panel.createDiv({ cls: "inbooks-hint", text: Platform.isMobile
      ? "끌어서 이동 · 두 손가락으로 확대/축소 · 인물을 탭하면 정보가 보입니다."
      : "드래그로 이동 · 휠로 확대/축소 · 인물을 클릭하면 정보, 더블클릭하면 노트가 열립니다." });
    const info = panel.createDiv("inbooks-info");
    const css = getComputedStyle(document.body);
    const v = (n: string) => css.getPropertyValue(n).trim() || undefined;
    const cy = (this.cy = cytoscape({
      container: box,
      elements: [...chars.map(c => ({ data: { id: c.file.path, label: c.name, img: avatarUri(c.avatar) } })), ...edges],
      style: [
        { selector: "node", style: {
          width: 56, height: 56, "background-image": "data(img)", "background-fit": "cover", "background-color": v("--background-secondary"),
          label: "data(label)", "text-valign": "bottom", "text-margin-y": 6, "font-size": 12, color: v("--text-normal"),
          "border-width": 2, "border-color": v("--background-modifier-border"),
        } },
        { selector: "edge", style: {
          width: 2.5, "line-color": "data(color)", "curve-style": "bezier", label: "data(label)", "font-size": 10, color: v("--text-muted"),
          "text-background-color": v("--background-primary"), "text-background-opacity": 1, "text-background-padding": "2px",
        } },
      ],
      layout: { name: "preset" },
      minZoom: 0.2, maxZoom: 3,
    }));
    cy.on("dbltap", "node", e => this.open(e.target.id()));
    // Tap shows details with a big "open" button: works with touch, where double-tap is awkward.
    cy.on("tap", e => {
      const c = e.target !== cy && e.target.isNode() ? chars.find(c => c.file.path === e.target.id()) : undefined;
      this.showInfo(info, c, chars);
    });
    // Lay out once the box has a real size (code blocks render before they are attached).
    let laidOut = false;
    this.ro = new ResizeObserver(() => {
      cy.resize();
      if (laidOut || !box.clientWidth) return;
      laidOut = true;
      cy.layout(chars.length > 2 ? { name: "cose", animate: false, nodeRepulsion: () => 12000, idealEdgeLength: () => 140, padding: 30 } : { name: "circle", padding: 60 }).run();
    });
    this.ro.observe(box);
  }

  private showInfo(info: HTMLElement, c: Character | undefined, chars: Character[]) {
    info.empty();
    if (!c) return;
    const store = this.plugin.store;
    info.createEl("img", { attr: { src: avatarUri(c.avatar), alt: "" } });
    const body = info.createDiv("inbooks-card-body");
    body.createDiv({ cls: "inbooks-name", text: c.name });
    if (c.summary) body.createDiv({ text: c.summary });
    const rels = chars.flatMap(o => o.relations
      .filter(r => (o === c || store.resolve(r.to, o.file.path) === c.file))
      .map(r => {
        const other = o === c ? store.resolve(r.to, o.file.path)?.basename : o.name;
        return `${(REL_TYPES[r.type] ?? REL_TYPES.other).label} · ${other ?? r.to}${r.note ? ` (${r.note})` : ""}`;
      }));
    for (const r of rels) body.createDiv({ cls: "inbooks-muted", text: r });
    body.createEl("button", { text: "노트 열기", cls: "mod-cta" }).onclick = () => this.open(c.file.path);
  }

  private characters(panel: HTMLElement, book: Book, chars: Character[]) {
    if (!chars.length) { panel.createDiv({ cls: "inbooks-empty", text: "아직 인물이 없습니다. ‘+ 인물’로 추가하세요." }); return; }
    const grid = panel.createDiv("inbooks-cards");
    for (const c of chars) {
      const card = grid.createDiv("inbooks-card");
      card.createEl("img", { attr: { src: avatarUri(c.avatar), alt: c.name } });
      const body = card.createDiv("inbooks-card-body");
      const name = body.createEl("a", { cls: "inbooks-name", text: c.name, href: "#" });
      name.onclick = e => { e.preventDefault(); this.open(c.file.path); };
      if (c.aliases.length) body.createDiv({ cls: "inbooks-muted", text: c.aliases.join(", ") });
      if (c.summary) body.createDiv({ text: c.summary });
      if (c.firstPage) body.createDiv({ cls: "inbooks-muted", text: `첫 등장 p.${c.firstPage}` });
      const btns = body.createDiv("inbooks-card-actions");
      btns.createEl("button", { text: "편집" }).onclick = () => this.plugin.editCharacter(book, c);
      btns.createEl("button", { text: "삭제", cls: "mod-warning" }).onclick = () => {
        const n = this.plugin.store.incoming(book, c).length + c.relations.length;
        new ConfirmModal(this.plugin.app, `‘${c.name}’을(를) 삭제할까요?${n ? ` 연결된 관계 ${n}개도 함께 삭제됩니다.` : ""} (노트는 휴지통으로 이동)`,
          () => this.plugin.store.deleteCharacter(book, c)).open();
      };
    }
  }

  private skippedNote(panel: HTMLElement, n: number, file: string) {
    if (n) panel.createDiv({ cls: "inbooks-warn", text: `${file}에서 형식이 맞지 않는 항목 ${n}개를 건너뛰었습니다 (파일 내용은 그대로입니다).` });
  }

  private async events(panel: HTMLElement, book: Book, chars: Character[]) {
    const { items, skipped } = await this.plugin.store.events(book);
    this.skippedNote(panel, skipped, "events.md");
    if (!items.length) { panel.createDiv({ cls: "inbooks-empty", text: "아직 사건이 없습니다. ‘+ 사건’으로 추가하세요." }); return; }
    const src = this.plugin.store.eventsPath(book);
    const list = panel.createEl("ol", "inbooks-timeline");
    for (const e of items) {
      const li = list.createEl("li");
      li.toggleClass("is-key", e.key);
      li.createSpan({ cls: "inbooks-loc", text: e.loc || "—" });
      const body = li.createDiv("inbooks-event-body");
      body.createDiv({ cls: "inbooks-event-title", text: (e.key ? "★ " : "") + e.title });
      if (e.rest) await MarkdownRenderer.render(this.plugin.app, e.rest, body.createDiv("inbooks-muted"), src, this);
      const avatars = body.createDiv("inbooks-avatars");
      for (const l of e.links) {
        const f = this.plugin.store.resolve(l, src);
        const c = chars.find(c => c.file === f);
        if (c) avatars.createEl("img", { attr: { src: avatarUri(c.avatar), alt: c.name, title: c.name } });
      }
    }
  }

  private async quotes(panel: HTMLElement, book: Book) {
    const { items, skipped } = await this.plugin.store.quotes(book);
    this.skippedNote(panel, skipped, "quotes.md");
    if (!items.length) { panel.createDiv({ cls: "inbooks-empty", text: "아직 저장한 문장이 없습니다. ‘+ 문장’으로 추가하세요." }); return; }
    for (const q of items) {
      const card = panel.createDiv("inbooks-quote");
      card.createEl("blockquote", { text: q.text });
      card.createDiv({ cls: "inbooks-muted", text: `p.${q.page}${q.speaker ? ` · ${q.speaker}` : ""}` });
      if (q.thought) card.createDiv({ cls: "inbooks-thought", text: q.thought });
    }
  }
}
