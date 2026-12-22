import cytoscape from "cytoscape";
import { MarkdownRenderChild, MarkdownRenderer, Platform, TAbstractFile, debounce, setIcon } from "obsidian";
import { avatarUri } from "./avatars";
import { Book, Character, Layout, REL_TYPES, Relation, STATUS } from "./data";
import type InBooksPlugin from "./main";
import { ConfirmModal, stars } from "./modals";
import { BookEvent, Parsed, Quote } from "./parse";

const TABS = [["overview", "요약"], ["plot", "줄거리"], ["events", "사건"], ["quotes", "명문장"], ["review", "서평"], ["characters", "인물"]] as const;
type Tab = (typeof TABS)[number][0];

/** Resolve a CSS variable to a concrete rgb() string (theme vars may hold var()/calc() that cytoscape can't parse). */
function cssColor(name: string): string {
  const probe = document.body.createDiv();
  probe.style.color = `var(${name})`;
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

/** Markdown → one plain line for previews. */
const plain = (md: string) => md.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b ?? a).replace(/[*_`#>~]+/g, "").replace(/\s+/g, " ").trim();

const relLabel = (r: Relation) => `${(REL_TYPES[r.type] ?? REL_TYPES.other).label}${r.note ? ` · ${r.note}` : ""}`;

const iconButton = (el: HTMLElement, icon: string, label: string, cls = "clickable-icon") => {
  const b = el.createEl("button", { cls, attr: { "aria-label": label } });
  setIcon(b, icon);
  return b;
};

/** Renders the ```inbooks``` block: the whole book dashboard. */
export class Dashboard extends MarkdownRenderChild {
  private tab: Tab = "overview";
  private highlight: (ids: string[] | null) => void = () => {};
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
  private open(path: string) { this.plugin.app.workspace.openLinkText(path, this.sourcePath); }

  private gen = 0;
  private async render() {
    const gen = ++this.gen;
    const book = this.book();
    const store = this.plugin.store;
    const data = book && await Promise.all([store.events(book), store.quotes(book), store.review(book), store.layout(book), store.plot(book)]);
    if (gen !== this.gen) return; // a newer render started meanwhile
    // Build off-DOM, then swap in one go so re-renders don't flicker.
    const el = createDiv();
    if (!book || !data) el.createDiv({ cls: "inbooks-empty", text: "이 블록은 InBooks 책 폴더 안의 노트에서만 동작합니다." });
    else this.dashboard(el, book, store.characters(book), ...data);
    this.teardown();
    this.containerEl.empty();
    this.containerEl.addClass("inbooks-dashboard");
    this.containerEl.append(...Array.from(el.childNodes));
    this.afterAttach?.();
    this.afterAttach = null;
  }
  private afterAttach: (() => void) | null = null;

  private dashboard(el: HTMLElement, book: Book, chars: Character[], events: Parsed<BookEvent>, quotes: Parsed<Quote>, review: string, layout: Layout, plot: string) {
    // header: author, status, rating (the note title already shows the book title)
    const head = el.createDiv("inbooks-header");
    const meta = head.createDiv("inbooks-meta");
    if (book.author) meta.createSpan({ text: book.author });
    // tap the status to move it along: 독서중 → 완독 → 중단 → 독서중
    const keys = Object.keys(STATUS), cur = STATUS[book.status] ? book.status : "reading";
    const pill = meta.createEl("button", { cls: `inbooks-pill is-${cur}`, text: STATUS[cur], attr: { "aria-label": `상태: ${STATUS[cur]} (눌러서 변경)` } });
    pill.onclick = () => this.plugin.store.setStatus(book, keys[(keys.indexOf(cur) + 1) % keys.length]);
    const dates = [["출판", book.published], ["시작", book.started], ["완료", book.finished]].filter(([, d]) => d);
    if (dates.length) meta.createSpan({ cls: "inbooks-dates", text: dates.map(([k, d]) => `${k} ${d}`).join(" · ") });
    iconButton(meta, "pencil", "책 정보 편집 (저자·상태·날짜)").onclick = () => this.plugin.editBook(book);
    stars(head.createDiv("inbooks-rating"), book.rating, n => this.plugin.store.setRating(book, n === book.rating ? 0 : n));

    // tabs (with counts) + the actions that fit the current tab
    const relCount = chars.reduce((n, c) => n + c.relations.length, 0);
    const count: Partial<Record<Tab, number>> = { characters: chars.length, events: events.items.length, quotes: quotes.items.length };
    const bar = el.createDiv("inbooks-bar");
    const tabs = bar.createDiv({ cls: "inbooks-tabs", attr: { role: "tablist" } });
    for (const [k, label] of TABS) {
      const b = tabs.createEl("button", { cls: "inbooks-tab", attr: { role: "tab", "aria-selected": String(k === this.tab) } });
      b.createSpan({ text: label });
      if (count[k]) b.createSpan({ cls: "inbooks-count", text: String(count[k]) });
      b.toggleClass("is-active", k === this.tab);
      b.onclick = () => { this.tab = k; this.render(); };
    }
    const actions = bar.createDiv("inbooks-actions");
    const act = (icon: string, text: string, fn: () => void) => {
      const b = actions.createEl("button", { cls: "inbooks-action" });
      setIcon(b.createSpan(), icon);
      b.createSpan({ text });
      b.onclick = fn;
    };
    const p = this.plugin;
    if (this.tab === "overview" || this.tab === "characters") act("user-plus", "인물", () => p.addCharacter(book));
    if (this.tab === "overview") act("link", "관계", () => p.addRelation(book));
    if (this.tab === "plot") act("pencil", plot.trim() ? "줄거리 편집" : "줄거리 쓰기", () => p.writePlot(book));
    if (this.tab === "events") act("flag", "사건", () => p.addEvent(book));
    if (this.tab === "quotes") act("quote", "명문장", () => p.addQuote(book));
    if (this.tab === "review") act("pencil", review.trim() || book.rating ? "서평 편집" : "서평 쓰기", () => p.writeReview(book));

    const panel = el.createDiv("inbooks-panel");
    if (this.tab === "overview") this.overview(panel, book, chars, relCount, layout, events.items, quotes.items, review, plot);
    else if (this.tab === "plot") this.plot(panel, book, plot);
    else if (this.tab === "characters") this.characters(panel, book, chars);
    else if (this.tab === "events") this.events(panel, book, chars, events);
    else if (this.tab === "quotes") this.quotes(panel, book, quotes);
    else this.review(panel, book, review);
  }

  private empty(panel: HTMLElement, icon: string, text: string, button: string, fn: () => void) {
    const box = panel.createDiv("inbooks-empty");
    setIcon(box.createDiv("inbooks-empty-icon"), icon);
    box.createDiv({ text });
    box.createEl("button", { cls: "mod-cta", text: button }).onclick = fn;
  }

  /** A titled block on the overview page, with an optional "전체 보기" link to its tab. */
  private section(panel: HTMLElement, title: string, tab: Tab | null, cls = "") {
    const box = panel.createDiv(`inbooks-section ${cls}`);
    const head = box.createDiv("inbooks-mini-head");
    head.createSpan({ text: title });
    if (tab) head.createEl("button", { cls: "inbooks-link", text: "전체 보기" }).onclick = () => { this.tab = tab; this.render(); };
    return box;
  }

  // ── 요약 (overview): 요약 > 줄거리 > 관계도 > 사건 > 명문장 > 서평 ──
  private overview(panel: HTMLElement, book: Book, chars: Character[], relCount: number, saved: Layout,
    events: BookEvent[], quotes: Quote[], review: string, plot: string) {
    const p = this.plugin;
    const sum = panel.createDiv("inbooks-summary-box");
    sum.createDiv({ cls: "inbooks-summary-label", text: "요약" });
    if (book.summary) sum.createDiv({ cls: "inbooks-summary-text", text: book.summary });
    else sum.createDiv({ cls: "inbooks-summary-text is-empty", text: "한두 줄로 이 책을 요약해 두세요." });
    iconButton(sum, "pencil", book.summary ? "요약 편집" : "요약 쓰기", "clickable-icon inbooks-summary-edit").onclick = () => p.writeSummary(book);

    const pl = this.section(panel, "줄거리", plot.trim() ? "plot" : null);
    if (plot.trim()) pl.createDiv({ cls: "inbooks-plot-preview", text: plain(plot) });
    else pl.createEl("button", { cls: "inbooks-mini-empty", text: "＋ 줄거리 쓰기" }).onclick = () => p.writePlot(book);

    this.graph(this.section(panel, "관계도", "characters", "inbooks-graph-section"), book, chars, relCount, saved);

    const ev = this.section(panel, events.length ? `사건 ${events.length}` : "사건", events.length ? "events" : null);
    if (!events.length) ev.createEl("button", { cls: "inbooks-mini-empty", text: "＋ 사건 기록" }).onclick = () => p.addEvent(book);
    const src = p.store.eventsPath(book);
    let active: HTMLElement | null = null;
    for (const e of events) {
      // tapping an event highlights its people in the graph
      const people = e.links.map(l => chars.find(c => c.file === p.store.resolve(l, src))).filter((c): c is Character => !!c);
      const row = ev.createEl("button", { cls: "inbooks-mini-event" + (e.key ? " is-key" : "") });
      row.createSpan({ cls: "inbooks-loc", text: e.loc || "—" });
      if (e.key) setIcon(row.createSpan({ cls: "inbooks-key", attr: { "aria-label": "핵심 사건" } }), "star");
      row.createSpan({ cls: "inbooks-mini-title", text: e.title });
      const av = row.createSpan("inbooks-mini-people");
      for (const c of people) av.createEl("img", { attr: { src: avatarUri(c.avatar), alt: c.name, title: c.name } });
      row.onclick = () => {
        const on = active !== row;
        active?.removeClass("is-active");
        active = on ? row : null;
        row.toggleClass("is-active", on);
        this.highlight(on ? people.map(c => c.file.path) : null);
      };
    }

    const qs = this.section(panel, quotes.length ? `명문장 ${quotes.length}` : "명문장", quotes.length ? "quotes" : null);
    if (!quotes.length) qs.createEl("button", { cls: "inbooks-mini-empty", text: "＋ 명문장 저장" }).onclick = () => p.addQuote(book);
    for (const q of quotes) {
      const row = qs.createDiv("inbooks-mini-event inbooks-mini-quote");
      row.createSpan({ cls: "inbooks-loc", text: `p.${q.page}` });
      row.createSpan({ cls: "inbooks-mini-title", text: plain(q.text) });
      if (q.speaker) row.createSpan({ cls: "inbooks-sub inbooks-mini-who", text: q.speaker });
    }

    const rv = this.section(panel, "서평", review.trim() || book.rating ? "review" : null);
    if (!review.trim() && !book.rating) rv.createEl("button", { cls: "inbooks-mini-empty", text: "＋ 서평 쓰기" }).onclick = () => p.writeReview(book);
    else {
      const row = rv.createDiv("inbooks-mini-event inbooks-mini-review");
      stars(row, book.rating, n => p.store.setRating(book, n === book.rating ? 0 : n));
      if (review.trim()) row.createSpan({ cls: "inbooks-mini-title", text: plain(review) });
    }
  }

  // ── 줄거리 ────────────────────────────────────────────
  private plot(panel: HTMLElement, book: Book, text: string) {
    if (!text.trim()) return this.empty(panel, "book-open", "줄거리를 적어 두면 나중에 이야기를 빠르게 떠올릴 수 있습니다.", "줄거리 쓰기", () => this.plugin.writePlot(book));
    MarkdownRenderer.render(this.plugin.app, text, panel.createDiv("inbooks-review-body"), this.plugin.store.plotPath(book), this);
  }

  // ── 관계도 ─────────────────────────────────────────────
  private graph(panel: HTMLElement, book: Book, chars: Character[], relCount: number, saved: Layout) {
    this.highlight = () => {};
    if (!chars.length) return this.empty(panel, "users", "인물을 추가하면 관계도가 그려집니다.", "첫 인물 추가", () => this.plugin.addCharacter(book));
    const store = this.plugin.store;
    const edges: cytoscape.ElementDefinition[] = [];
    const rels = new Map<string, { owner: Character; rel: Relation; other: Character }>();
    const used = new Set<string>();
    for (const c of chars) c.relations.forEach((r, i) => {
      const target = store.resolve(r.to, c.file.path);
      const other = chars.find(o => o.file === target);
      if (!other) return;
      const type = REL_TYPES[r.type] ? r.type : "other";
      const id = `${c.file.path}#${i}`;
      used.add(type);
      rels.set(id, { owner: c, rel: r, other });
      edges.push({ data: { id, source: c.file.path, target: other.file.path, label: relLabel(r), color: REL_TYPES[type].color } });
    });

    const wrap = panel.createDiv("inbooks-graph-wrap");
    const box = wrap.createDiv({ cls: "inbooks-graph", attr: { role: "img", "aria-label": `${book.title} 인물 관계도: 인물 ${chars.length}명, 관계 ${relCount}개` } });
    const tools = wrap.createDiv("inbooks-graph-tools");
    const linkBtn = iconButton(tools, "link", "인물 연결: 두 인물을 차례로 누르세요");
    const fitBtn = iconButton(tools, "maximize", "전체 보기");
    const relayoutBtn = iconButton(tools, "layout-grid", "기본 배치로 되돌리기");
    if (used.size) {
      const legend = wrap.createDiv("inbooks-legend");
      for (const t of used) {
        const item = legend.createSpan("inbooks-legend-item");
        item.createSpan({ cls: "inbooks-swatch" }).style.background = REL_TYPES[t].color;
        item.createSpan({ text: REL_TYPES[t].label });
      }
    }
    const status = wrap.createDiv({ cls: "inbooks-graph-status", attr: { "aria-live": "polite" } });
    panel.createDiv({ cls: "inbooks-hint", text: Platform.isMobile
      ? "끌어서 이동 · 두 손가락으로 확대 · 인물이나 관계선을 탭하면 정보"
      : "드래그로 이동 · 휠로 확대 · 인물이나 관계선을 클릭하면 정보 · 더블클릭하면 노트 열기" });
    const info = panel.createDiv("inbooks-info");

    const c = { text: cssColor("--text-normal"), bg: cssColor("--background-primary"), accent: cssColor("--interactive-accent") };

    // Created once the box is in the DOM with a real size (code blocks render detached).
    this.afterAttach = () => {
      const cy = (this.cy = cytoscape({
        container: box,
        elements: [
          ...chars.map(ch => ({ data: { id: ch.file.path, label: ch.name, img: avatarUri(ch.avatar) }, position: saved[ch.name] && { ...saved[ch.name] } })),
          ...edges,
        ],
        style: [
          { selector: "node", style: {
            width: 60, height: 60, "background-image": "data(img)", "background-fit": "cover", "background-color": c.bg,
            "border-width": 3, "border-color": c.bg,
            label: "data(label)", "text-valign": "bottom", "text-margin-y": 7, "font-size": 12, "font-weight": 600, color: c.text,
            "text-background-color": c.bg, "text-background-opacity": 0.85, "text-background-padding": "3px", "text-background-shape": "roundrectangle",
            "underlay-color": c.accent, "underlay-padding": 0, "underlay-opacity": 0, "underlay-shape": "ellipse",
          } as cytoscape.Css.Node },
          { selector: "node:selected", style: { "underlay-padding": 5, "underlay-opacity": 0.5 } as cytoscape.Css.Node },
          { selector: "edge", style: {
            width: 2.5, "line-color": "data(color)", "curve-style": "bezier", "control-point-step-size": 48,
            label: "data(label)", "font-size": 10, "font-weight": 600, color: "data(color)", "text-events": "yes",
            "text-background-color": c.bg, "text-background-opacity": 1, "text-background-padding": "3px", "text-background-shape": "roundrectangle",
          } },
          { selector: "edge:selected", style: { width: 5 } },
          { selector: ".faded", style: { opacity: 0.15 } },
          { selector: ".source", style: { "underlay-padding": 6, "underlay-opacity": 0.8 } as cytoscape.Css.Node },
        ],
        layout: { name: "preset" },
        minZoom: 0.3, maxZoom: 2.5,
      }));

      // fit everything, but never so small that faces and names become unreadable (phones)
      const fit = () => {
        cy.fit(undefined, 40);
        const bb = cy.nodes().boundingBox();
        if (cy.zoom() < 0.6) cy.zoom({ level: 0.6, position: { x: (bb.x1 + bb.x2) / 2, y: (bb.y1 + bb.y2) / 2 } });
      };
      const save = () => {
        const pos: Layout = {};
        cy.nodes().forEach(n => { pos[n.data("label")] = { x: Math.round(n.position("x")), y: Math.round(n.position("y")) }; });
        Object.assign(saved, pos);
        store.saveLayout(book, saved);
      };
      // Deterministic: start from a circle in story order (no randomness), so the same data always gives the same picture.
      const layout = (reset: boolean) => {
        const placed = reset ? cy.collection() : cy.nodes().filter(n => !!saved[n.data("label")]);
        if (placed.length === cy.nodes().length) { fit(); return; }
        const fresh = cy.nodes().not(placed), R = 60 + 30 * cy.nodes().length, side = 150 * Math.sqrt(cy.nodes().length);
        const center = placed.length ? placed.boundingBox() : { x1: 0, y1: 0, w: 0, h: 0 };
        fresh.forEach((n, i) => {
          const a = (2 * Math.PI * i) / fresh.length - Math.PI / 2;
          n.position({ x: center.x1 + center.w / 2 + R * Math.cos(a), y: center.y1 + center.h / 2 + R * Math.sin(a) });
        });
        placed.lock();
        const opts = chars.length > 2
          ? { name: "cose", animate: false, randomize: false, boundingBox: { x1: 0, y1: 0, w: 1.4 * side, h: side }, // fixed box: same result on any screen size
             nodeDimensionsIncludeLabels: true, idealEdgeLength: () => 130, nodeRepulsion: () => 9000, padding: 40 }
          : { name: "preset", padding: 80 };
        const l = cy.layout(opts as cytoscape.LayoutOptions);
        l.one("layoutstop", () => { placed.unlock(); fit(); save(); });
        l.run();
      };
      this.highlight = ids => {
        cy.elements().removeClass("faded");
        info.empty();
        if (!ids) return;
        const nodes = cy.nodes().filter(n => ids.includes(n.id()));
        cy.elements().not(nodes.union(nodes.edgesWith(nodes))).addClass("faded");
      };
      const focus = (id: string | null) => {
        cy.elements().removeClass("faded");
        const el = id ? cy.getElementById(id) : null;
        if (el?.isNode()) cy.elements().not(el.closedNeighborhood()).addClass("faded");
        if (el?.isEdge()) cy.elements().not(el.union(el.connectedNodes())).addClass("faded");
        const rel = id ? rels.get(id) : undefined;
        if (rel) this.showRelation(info, book, rel.owner, rel.rel, rel.other);
        else this.showInfo(info, book, chars.find(ch => ch.file.path === id), chars);
      };

      // Connect mode: tap one person, then another, to open "add relation" with both filled in.
      let connecting = false, from: string | null = null;
      const setConnect = (on: boolean, src: string | null = null) => {
        connecting = on; from = src;
        cy.nodes().removeClass("source");
        if (src) cy.getElementById(src).addClass("source");
        linkBtn.toggleClass("is-active", on);
        status.setText(!on ? "" : src ? `${cy.getElementById(src).data("label")} → 연결할 인물을 누르세요` : "연결할 첫 번째 인물을 누르세요");
      };
      const byId = (id: string) => chars.find(ch => ch.file.path === id);
      linkBtn.onclick = () => setConnect(!connecting);

      cy.on("tap", e => {
        const id = e.target !== cy ? (e.target.id() as string) : null;
        if (!connecting) return focus(id);
        if (!id || !e.target.isNode()) return setConnect(true);
        if (!from || from === id) return setConnect(true, id);
        const a = byId(from), b = byId(id);
        setConnect(false);
        this.plugin.addRelation(book, a, b);
      });
      cy.on("dbltap", "node", e => this.open(e.target.id()));
      cy.on("dragfree", "node", save);
      fitBtn.onclick = () => cy.animate({ fit: { eles: cy.elements(), padding: 40 }, duration: 250 });
      relayoutBtn.onclick = () => layout(true);

      let ready = false;
      this.ro = new ResizeObserver(() => {
        cy.resize();
        if (!ready && box.clientWidth) { ready = true; layout(false); }
      });
      this.ro.observe(box);
    };
  }

  private deleteRelation(owner: Character, rel: Relation, other: string) {
    new ConfirmModal(this.plugin.app, `‘${owner.name} – ${other}’ 관계(${relLabel(rel)})를 삭제할까요?`,
      () => this.plugin.store.removeRelation(owner, rel)).open();
  }

  private showRelation(info: HTMLElement, book: Book, owner: Character, rel: Relation, other: Character) {
    info.empty();
    const t = REL_TYPES[rel.type] ?? REL_TYPES.other;
    const pair = info.createDiv("inbooks-pair");
    for (const ch of [owner, other]) {
      const p = pair.createEl("a", { cls: "inbooks-person", href: "#" });
      p.createEl("img", { attr: { src: avatarUri(ch.avatar), alt: "" } });
      p.createSpan({ text: ch.name });
      p.onclick = e => { e.preventDefault(); this.open(ch.file.path); };
      if (ch === owner) pair.createSpan({ cls: "inbooks-pair-rel", text: relLabel(rel) }).style.borderColor = t.color;
    }
    const btns = info.createDiv("inbooks-info-actions");
    btns.createEl("button", { cls: "mod-warning", text: "관계 삭제" }).onclick = () => this.deleteRelation(owner, rel, other.name);
    btns.createEl("button", { text: "관계 변경" }).onclick = () => this.plugin.addRelation(book, owner, other);
  }

  private showInfo(info: HTMLElement, book: Book, c: Character | undefined, chars: Character[]) {
    info.empty();
    if (!c) return;
    const store = this.plugin.store;
    info.createEl("img", { cls: "inbooks-avatar", attr: { src: avatarUri(c.avatar), alt: "" } });
    const body = info.createDiv("inbooks-info-body");
    body.createDiv({ cls: "inbooks-name", text: c.name });
    if (c.summary) body.createDiv({ cls: "inbooks-summary", text: c.summary });
    const list = body.createDiv("inbooks-rels");
    for (const o of chars) for (const r of o.relations) {
      const mine = o === c;
      if (!mine && store.resolve(r.to, o.file.path) !== c.file) continue;
      const otherName = mine ? store.resolve(r.to, o.file.path)?.basename ?? r.to.replace(/^\[\[|\]\]$/g, "") : o.name;
      const row = list.createDiv("inbooks-rel");
      row.createSpan({ cls: "inbooks-swatch" }).style.background = (REL_TYPES[r.type] ?? REL_TYPES.other).color;
      row.createSpan({ text: `${relLabel(r)} · ${otherName}` });
      iconButton(row, "x", `${otherName}와의 관계 삭제`, "clickable-icon inbooks-rel-del").onclick = () => this.deleteRelation(o, r, mine ? otherName : c.name);
    }
    const btns = info.createDiv("inbooks-info-actions");
    btns.createEl("button", { text: "관계 추가" }).onclick = () => this.plugin.addRelation(book, c);
    btns.createEl("button", { cls: "mod-cta", text: "노트 열기" }).onclick = () => this.open(c.file.path);
  }

  // ── 인물 ──────────────────────────────────────────────
  private characters(panel: HTMLElement, book: Book, chars: Character[]) {
    if (!chars.length) return this.empty(panel, "users", "아직 인물이 없습니다.", "첫 인물 추가", () => this.plugin.addCharacter(book));
    const store = this.plugin.store;
    const grid = panel.createDiv("inbooks-cards");
    for (const c of chars) {
      const card = grid.createDiv("inbooks-card");
      card.createEl("img", { cls: "inbooks-avatar", attr: { src: avatarUri(c.avatar), alt: "" } });
      const body = card.createDiv("inbooks-card-body");
      const name = body.createEl("a", { cls: "inbooks-name", text: c.name, href: "#" });
      name.onclick = e => { e.preventDefault(); this.open(c.file.path); };
      if (c.aliases.length) body.createDiv({ cls: "inbooks-sub", text: c.aliases.join(" · ") });
      if (c.summary) body.createDiv({ cls: "inbooks-summary", text: c.summary });
      const rels = c.relations.length + store.incoming(book, c).length;
      const facts = [c.firstPage && `첫 등장 p.${c.firstPage}`, rels && `관계 ${rels}`].filter(Boolean).join(" · ");
      if (facts) body.createDiv({ cls: "inbooks-sub", text: facts });

      const btns = card.createDiv("inbooks-card-actions");
      iconButton(btns, "pencil", "편집").onclick = () => this.plugin.editCharacter(book, c);
      iconButton(btns, "trash-2", "삭제").onclick = () => {
        new ConfirmModal(this.plugin.app, `‘${c.name}’을(를) 삭제할까요?${rels ? ` 연결된 관계 ${rels}개도 함께 삭제됩니다.` : ""} 노트는 휴지통으로 이동합니다.`,
          () => store.deleteCharacter(book, c)).open();
      };
    }
  }

  private skipped(panel: HTMLElement, n: number, file: string) {
    if (n) panel.createDiv({ cls: "inbooks-warn", text: `${file}에서 형식이 맞지 않는 항목 ${n}개를 건너뛰었습니다. 파일 내용은 그대로입니다.` });
  }

  // ── 사건 ──────────────────────────────────────────────
  private events(panel: HTMLElement, book: Book, chars: Character[], { items, skipped }: Parsed<BookEvent>) {
    this.skipped(panel, skipped, "events.md");
    if (!items.length) return this.empty(panel, "flag", "아직 기록한 사건이 없습니다.", "첫 사건 기록", () => this.plugin.addEvent(book));
    const src = this.plugin.store.eventsPath(book);
    const list = panel.createEl("ol", "inbooks-timeline");
    for (const e of items) {
      const li = list.createEl("li", { cls: e.key ? "is-key" : "" });
      const head = li.createDiv("inbooks-event-head");
      head.createSpan({ cls: "inbooks-loc", text: e.loc || "—" });
      head.createSpan({ cls: "inbooks-event-title", text: e.title });
      if (e.key) setIcon(head.createSpan({ cls: "inbooks-key", attr: { "aria-label": "핵심 사건" } }), "star");
      const desc = e.rest.replace(/\s*\[\[[^\]]+\]\]/g, "").trim(); // linked people are shown as avatars
      if (desc) MarkdownRenderer.render(this.plugin.app, desc, li.createDiv("inbooks-event-desc"), src, this);
      const people = e.links.map(l => chars.find(c => c.file === this.plugin.store.resolve(l, src))).filter((c): c is Character => !!c);
      if (people.length) {
        const row = li.createDiv("inbooks-people");
        for (const c of people) {
          const chip = row.createEl("a", { cls: "inbooks-person", href: "#" });
          chip.createEl("img", { attr: { src: avatarUri(c.avatar), alt: "" } });
          chip.createSpan({ text: c.name });
          chip.onclick = ev => { ev.preventDefault(); this.open(c.file.path); };
        }
      }
    }
  }

  // ── 문장 ──────────────────────────────────────────────
  private quotes(panel: HTMLElement, book: Book, { items, skipped }: Parsed<Quote>) {
    this.skipped(panel, skipped, "quotes.md");
    if (!items.length) return this.empty(panel, "quote", "아직 저장한 명문장이 없습니다.", "첫 명문장 저장", () => this.plugin.addQuote(book));
    const list = panel.createDiv("inbooks-quotes");
    for (const q of items) {
      const card = list.createEl("figure", "inbooks-quote");
      card.createEl("blockquote", { text: q.text });
      const cap = card.createEl("figcaption");
      cap.createSpan({ cls: "inbooks-loc", text: `p.${q.page}` });
      if (q.speaker) cap.createSpan({ text: q.speaker });
      if (q.thought) card.createDiv({ cls: "inbooks-thought", text: q.thought });
    }
  }

  // ── 서평 ──────────────────────────────────────────────
  private review(panel: HTMLElement, book: Book, text: string) {
    if (!text.trim() && !book.rating) return this.empty(panel, "pencil", "다 읽었다면 별점과 서평을 남겨 보세요.", "서평 쓰기", () => this.plugin.writeReview(book));
    const box = panel.createDiv("inbooks-review");
    const top = box.createDiv("inbooks-review-score");
    stars(top, book.rating, n => this.plugin.store.setRating(book, n === book.rating ? 0 : n));
    top.createSpan({ cls: "inbooks-sub", text: book.rating ? `${book.rating} / 5` : "별점 없음" });
    if (text.trim()) MarkdownRenderer.render(this.plugin.app, text, box.createDiv("inbooks-review-body"), this.plugin.store.reviewPath(book), this);
  }
}
