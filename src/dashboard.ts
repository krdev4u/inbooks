import cytoscape from "cytoscape";
import { MarkdownRenderChild, MarkdownRenderer, Menu, Platform, debounce, setIcon } from "obsidian";
import { avatarUri } from "./avatars";
import { Book, BookData, Character, Layout, REL_TYPES, Relation, STATUS, statusOf } from "./data";
import type InBooksPlugin from "./main";
import { ConfirmModal, report, stars } from "./modals";
import { BookEvent, Parsed, Quote, Section, heading, matchesName, unknownNames } from "./parse";
import { Lang, tr } from "./i18n";

const SKIP_NOTE = (n: number, sec: string) => tr("## {0} 섹션에서 형식이 맞지 않는 줄 {1}개를 건너뛰었습니다. 노트 내용은 그대로입니다.", sec, n);

const TABS = [["overview", "요약"], ["plot", "줄거리"], ["events", "사건"], ["quotes", "명문장"], ["review", "서평"], ["characters", "인물"]] as const;
type Tab = (typeof TABS)[number][0];

/** Resolve a CSS variable to a concrete rgb() string (theme vars may hold var()/calc() that cytoscape can't parse). */
function cssColor(name: string): string {
  const probe = activeDocument.body.createDiv();
  probe.style.color = `var(${name})`;
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}

/** Markdown → one plain line for previews. */
const plain = (md: string) => md.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a: string, b?: string) => b ?? a).replace(/[*_`#>~]+/g, "").replace(/\s+/g, " ").trim();

const relLabel = (r: Relation) => `${tr((REL_TYPES[r.type] ?? REL_TYPES.other).label)}${r.note ? ` · ${r.note}` : ""}`;

const contentKey = (md: string, frontmatter: object) => JSON.stringify(frontmatter) + md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");

const iconButton = (el: HTMLElement, icon: string, label: string, cls = "clickable-icon") => {
  const b = el.createEl("button", { cls, attr: { "aria-label": label } });
  setIcon(b, icon);
  return b;
};

/** Renders the ```inbooks``` block: the whole book dashboard. */
export class Dashboard extends MarkdownRenderChild {
  private tab: Tab = "overview";
  private keyOnly = false;
  private relFilter = new Set<string>(); // relation types shown in the graph; empty = all
  private query = ""; // character search
  private highlight: (ids: string[] | null) => void = () => {};
  private cy: cytoscape.Core | null = null;
  private ro: ResizeObserver | null = null;
  private refresh = debounce(() => this.render(), 300, true);

  /** What is on screen, without the layout, and the layouts this dashboard saved itself. */
  private shown = "";
  private ownLayouts = new Set<unknown>();

  constructor(el: HTMLElement, private plugin: InBooksPlugin, private sourcePath: string) { super(el); }

  onload() {
    // everything lives in this one note, so only its own changes matter
    this.registerEvent(this.plugin.app.metadataCache.on("changed", (f, md, cache) => {
      if (f.path !== this.sourcePath) return;
      // Moving someone in the graph only saves the layout: redrawing would reset the zoom and close the info panel.
      const { layout, ...rest } = cache.frontmatter ?? {};
      if (this.ownLayouts.has(layout) && contentKey(md, rest) === this.shown) return;
      this.refresh();
    }));
    report(this.render());
  }
  onunload() { this.teardown(); }

  private teardown() { this.ro?.disconnect(); this.ro = null; this.cy?.destroy(); this.cy = null; }
  private book() { return this.plugin.store.bookOf(this.plugin.app.vault.getAbstractFileByPath(this.sourcePath)); }

  private gen = 0;
  private async render() {
    const gen = ++this.gen;
    const book = this.book();
    const data = book && !book.legacy ? await this.plugin.store.load(book) : null;
    const md = book ? await this.plugin.app.vault.cachedRead(book.file) : "";
    if (gen !== this.gen) return; // a newer render started meanwhile
    const { layout: _, ...rest } = (book && this.plugin.app.metadataCache.getFileCache(book.file)?.frontmatter) ?? {};
    this.shown = contentKey(md, rest);
    // Build off-DOM, then swap in one go so re-renders don't flicker.
    const el = createDiv();
    if (book?.legacy) this.legacy(el, book);
    else if (!data) el.createDiv({ cls: "inbooks-empty", text: tr("이 블록은 InBooks 책 노트(속성 inbooks: book)에서만 동작합니다.") });
    else this.dashboard(el, data);
    this.teardown();
    this.containerEl.empty();
    this.containerEl.addClass("inbooks-dashboard");
    this.containerEl.append(...Array.from(el.childNodes));
    this.afterAttach?.();
    this.afterAttach = null;
  }
  private afterAttach: (() => void) | null = null;

  /** Book in the old folder structure: offer the one-note conversion. */
  private legacy(el: HTMLElement, book: Book) {
    const box = el.createDiv("inbooks-empty");
    setIcon(box.createDiv("inbooks-empty-icon"), "folder-input");
    box.createDiv({ text: tr("이전 구조(책 폴더 + 여러 파일)의 책입니다. 새 구조(책 = 노트 1개)로 변환하면 모든 입력과 수정을 이 화면에서 할 수 있습니다.") });
    box.createEl("button", { cls: "mod-cta", text: tr("새 구조로 변환") }).onclick = () => this.plugin.migrate(book);
  }

  private dashboard(el: HTMLElement, data: BookData) {
    const { book, chars: { items: chars }, events, quotes, review, plot } = data;
    // header: author, status, rating (the note title already shows the book title)
    const head = el.createDiv("inbooks-header");
    const meta = head.createDiv("inbooks-meta");
    if (book.author) meta.createSpan({ text: book.author });
    const cur = statusOf(book);
    const pill = meta.createEl("button", { cls: `inbooks-pill is-${cur}`, text: tr(STATUS[cur]), attr: { "aria-label": tr("상태: {0} (눌러서 변경)", tr(STATUS[cur])), "aria-haspopup": "menu" } });
    pill.onclick = () => {
      const menu = new Menu(), at = pill.getBoundingClientRect(); // at the badge, so it also works from the keyboard
      for (const [k, label] of Object.entries(STATUS))
        menu.addItem(i => i.setTitle(tr(label)).setChecked(k === cur).onClick(() => { if (k !== cur) report(this.plugin.store.setStatus(book, k)); }));
      menu.showAtPosition({ x: at.left, y: at.bottom + 4 }, pill.doc);
    };
    const dates = [[tr("출판"), book.published], [tr("시작"), book.started], [tr("완료"), book.finished]].filter(([, d]) => d);
    if (dates.length) meta.createSpan({ cls: "inbooks-dates", text: dates.map(([k, d]) => `${k} ${d}`).join(" · ") });
    iconButton(meta, "pencil", tr("책 정보 편집 (저자·상태·날짜)")).onclick = () => this.plugin.editBook(book);
    stars(head.createDiv("inbooks-rating"), book.rating, n => report(this.plugin.store.setRating(book, n === book.rating ? 0 : n)));

    // tabs (with counts) + the actions that fit the current tab
    const count: Partial<Record<Tab, number>> = { characters: chars.length, events: events.items.length, quotes: quotes.items.length };
    const bar = el.createDiv("inbooks-bar");
    const tabs = bar.createDiv({ cls: "inbooks-tabs", attr: { role: "tablist" } });
    for (const [k, label] of TABS) {
      const b = tabs.createEl("button", { cls: "inbooks-tab", attr: { role: "tab", "aria-selected": String(k === this.tab) } });
      b.createSpan({ text: tr(label) });
      if (count[k]) b.createSpan({ cls: "inbooks-count", text: String(count[k]) });
      b.toggleClass("is-active", k === this.tab);
      b.onclick = () => { this.tab = k; report(this.render()); };
    }
    const actions = bar.createDiv("inbooks-actions");
    const act = (icon: string, text: string, fn: () => unknown) => {
      const b = actions.createEl("button", { cls: "inbooks-action" });
      setIcon(b.createSpan(), icon);
      b.createSpan({ text });
      b.onclick = () => report(fn());
    };
    const p = this.plugin;
    if (this.tab === "overview" || this.tab === "characters") act("user-plus", tr("인물"), () => p.addCharacter(book));
    if (this.tab === "overview" || this.tab === "characters") act("link", tr("관계"), () => p.addRelation(book));
    if (this.tab === "plot") act("pencil", plot.trim() ? tr("줄거리 편집") : tr("줄거리 쓰기"), () => p.writePlot(book));
    if (this.tab === "events") act("flag", tr("사건"), () => p.addEvent(book));
    if (this.tab === "quotes") act("quote", tr("명문장"), () => p.addQuote(book));
    if (this.tab === "review") act("pencil", review.trim() || book.rating ? tr("서평 편집") : tr("서평 쓰기"), () => p.writeReview(book));

    const panel = el.createDiv("inbooks-panel");
    if (this.tab === "overview") this.overview(panel, data);
    else if (this.tab === "plot") this.plot(panel, data);
    else if (this.tab === "characters") this.characters(panel, data);
    else if (this.tab === "events") this.events(panel, book, chars, events, data.lang);
    else if (this.tab === "quotes") this.quotes(panel, book, quotes, data.lang);
    else this.review(panel, book, review);
  }

  private empty(panel: HTMLElement, icon: string, text: string, button: string, fn: () => unknown) {
    const box = panel.createDiv("inbooks-empty");
    setIcon(box.createDiv("inbooks-empty-icon"), icon);
    box.createDiv({ text });
    box.createEl("button", { cls: "mod-cta", text: button }).onclick = () => report(fn());
  }

  /** A titled block on the overview page, with an optional "전체 보기" link to its tab. */
  private section(panel: HTMLElement, title: string, tab: Tab | null, cls = "") {
    const box = panel.createDiv(`inbooks-section ${cls}`);
    const head = box.createDiv("inbooks-mini-head");
    head.createSpan({ text: title });
    if (tab) head.createEl("button", { cls: "inbooks-link", text: tr("전체 보기") }).onclick = () => { this.tab = tab; report(this.render()); };
    return box;
  }

  /** "핵심만" button for a list of events; hides rows in place, because a redraw would reset the graph. */
  private keyToggle(parent: HTMLElement, list: HTMLElement, events: BookEvent[], changed = () => {}) {
    const n = events.filter(e => e.key).length;
    if (!n || n === events.length) return null; // nothing to filter
    const b = parent.createEl("button", { cls: "inbooks-key-only", text: tr("★ 핵심만 {0}", n), attr: { "aria-label": tr("핵심 사건만 보기") } });
    const apply = () => {
      list.toggleClass("is-key-only", this.keyOnly);
      b.toggleClass("is-active", this.keyOnly);
      b.setAttribute("aria-pressed", String(this.keyOnly));
    };
    apply();
    b.onclick = () => { this.keyOnly = !this.keyOnly; apply(); changed(); };
    return b;
  }

  // ── 요약 (overview): 요약 > 줄거리 > 관계도 > 사건 > 명문장 > 서평 ──
  private overview(panel: HTMLElement, data: BookData) {
    const { book, chars: { items: chars }, events: { items: events }, quotes: { items: quotes }, review, plot } = data;
    const p = this.plugin;
    const sum = panel.createDiv("inbooks-summary-box");
    sum.createDiv({ cls: "inbooks-summary-label", text: tr("요약") });
    if (book.summary) sum.createDiv({ cls: "inbooks-summary-text", text: book.summary });
    else sum.createDiv({ cls: "inbooks-summary-text is-empty", text: tr("한두 줄로 이 책을 요약해 두세요.") });
    iconButton(sum, "pencil", book.summary ? tr("요약 편집") : tr("요약 쓰기"), "clickable-icon inbooks-summary-edit").onclick = () => p.writeSummary(book);

    const pl = this.section(panel, tr("줄거리"), plot.trim() ? "plot" : null);
    if (plot.trim()) pl.createDiv({ cls: "inbooks-plot-preview", text: plain(plot) });
    else pl.createEl("button", { cls: "inbooks-mini-empty", text: tr("＋ 줄거리 쓰기") }).onclick = () => report(p.writePlot(book));

    this.graph(this.section(panel, tr("관계도"), "characters", "inbooks-graph-section"), data);

    const ev = this.section(panel, events.length ? tr("사건 {0}", events.length) : tr("사건"), events.length ? "events" : null);
    if (!events.length) ev.createEl("button", { cls: "inbooks-mini-empty", text: tr("＋ 사건 기록") }).onclick = () => report(p.addEvent(book));
    let active: HTMLElement | null = null;
    const evHead = ev.firstElementChild as HTMLElement, all = evHead.lastElementChild; // [title, 핵심만, 전체 보기]
    const toggle = this.keyToggle(evHead, ev, events, () => {
      if (!this.keyOnly || !active || active.hasClass("is-key")) return;
      active.removeClass("is-active"); // its row is hidden now, so drop its highlight too
      active = null;
      this.highlight(null);
    });
    if (toggle) evHead.insertBefore(toggle, all);
    for (const e of events) {
      // tapping an event highlights its people in the graph
      const people = peopleOf(e, chars);
      const row = ev.createEl("button", { cls: "inbooks-mini-event" + (e.key ? " is-key" : "") });
      row.createSpan({ cls: "inbooks-loc", text: e.loc || "—" });
      if (e.key) setIcon(row.createSpan({ cls: "inbooks-key", attr: { "aria-label": tr("핵심 사건") } }), "star");
      row.createSpan({ cls: "inbooks-mini-title", text: e.title });
      const av = row.createSpan("inbooks-mini-people");
      for (const c of people) av.createEl("img", { attr: { src: avatarUri(c.avatar), alt: c.name, title: c.name } });
      row.onclick = () => {
        const on = active !== row;
        active?.removeClass("is-active");
        active = on ? row : null;
        row.toggleClass("is-active", on);
        this.highlight(on ? people.map(c => c.name) : null);
      };
    }

    const qs = this.section(panel, quotes.length ? tr("명문장 {0}", quotes.length) : tr("명문장"), quotes.length ? "quotes" : null);
    if (!quotes.length) qs.createEl("button", { cls: "inbooks-mini-empty", text: tr("＋ 명문장 저장") }).onclick = () => report(p.addQuote(book));
    for (const q of quotes) {
      // tapping a quote unfolds all of it
      const row = qs.createEl("button", { cls: "inbooks-mini-event inbooks-mini-quote", attr: { "aria-expanded": "false" } });
      row.createSpan({ cls: "inbooks-loc", text: q.page ? `p.${q.page}` : "—" });
      row.createSpan({ cls: "inbooks-mini-title", text: plain(q.text) });
      if (q.speaker) row.createSpan({ cls: "inbooks-sub inbooks-mini-who", text: q.speaker });
      const full = qs.createDiv("inbooks-mini-detail");
      full.createDiv({ cls: "inbooks-mini-full", text: q.text });
      if (q.thought) full.createDiv({ cls: "inbooks-thought", text: q.thought });
      full.hide();
      row.onclick = () => {
        const open = !row.hasClass("is-open");
        row.toggleClass("is-open", open);
        row.setAttribute("aria-expanded", String(open));
        full.toggle(open);
      };
    }

    const rv = this.section(panel, tr("서평"), review.trim() || book.rating ? "review" : null);
    if (!review.trim() && !book.rating) rv.createEl("button", { cls: "inbooks-mini-empty", text: tr("＋ 서평 쓰기") }).onclick = () => report(p.writeReview(book));
    else {
      const row = rv.createDiv("inbooks-mini-event inbooks-mini-review");
      stars(row, book.rating, n => report(p.store.setRating(book, n === book.rating ? 0 : n)));
      if (review.trim()) row.createSpan({ cls: "inbooks-mini-title", text: plain(review) });
    }
  }

  // ── 줄거리 ────────────────────────────────────────────
  private plot(panel: HTMLElement, { book, plot: text, strays }: BookData) {
    if (strays.length) this.warn(panel, tr("노트에 직접 쓴 제목(## {0}) 아래의 글은 줄거리에 보이지 않습니다.", strays.join(", ## ")),
      tr("줄거리에 포함"), () => report(this.plugin.store.absorbStrays(book)));
    if (!text.trim()) return this.empty(panel, "book-open", tr("줄거리를 적어 두면 나중에 이야기를 빠르게 떠올릴 수 있습니다."), tr("줄거리 쓰기"), () => this.plugin.writePlot(book));
    report(MarkdownRenderer.render(this.plugin.app, text, panel.createDiv("inbooks-review-body"), this.sourcePath, this));
  }

  // ── 관계도 ─────────────────────────────────────────────
  private graph(panel: HTMLElement, data: BookData) {
    const { book, chars: { items: chars }, rels: { items: allRels } } = data;
    this.highlight = () => {};
    this.unknown(panel, data);
    if (!chars.length) return this.empty(panel, "users", tr("인물을 추가하면 관계도가 그려집니다."), tr("첫 인물 추가"), () => this.plugin.addCharacter(book));
    const store = this.plugin.store;
    const saved: Layout = { ...book.layout };
    const byName = (n: string) => chars.find(c => c.name === n);
    const edges: cytoscape.ElementDefinition[] = [];
    const rels = new Map<string, Relation>();
    const used = new Set<string>();
    allRels.forEach((r, i) => {
      if (!byName(r.a) || !byName(r.b) || r.a === r.b) return; // not (yet) a character: unknown() offers to add them
      const id = `rel-${i}`;
      used.add(r.type);
      rels.set(id, r);
      edges.push({ data: { id, source: r.a, target: r.b, label: relLabel(r), color: REL_TYPES[r.type].color, type: r.type, dir: r.dir, mbti: !!chars.find(c => c.name === r.b)?.mbti } });
    });
    const relCount = rels.size;

    const wrap = panel.createDiv("inbooks-graph-wrap");
    const box = wrap.createDiv({ cls: "inbooks-graph", attr: { role: "img", "aria-label": tr("{0} 인물 관계도: 인물 {1}명, 관계 {2}개", book.title, chars.length, relCount) } });
    const tools = wrap.createDiv("inbooks-graph-tools");
    const linkBtn = iconButton(tools, "link", tr("인물 연결: 두 인물을 차례로 누르세요"));
    const fitBtn = iconButton(tools, "maximize", tr("전체 보기"));
    const relayoutBtn = iconButton(tools, "layout-grid", tr("기본 배치로 되돌리기"));
    const legendItems: [string, HTMLElement][] = [];
    if (used.size) {
      const legend = wrap.createDiv("inbooks-legend");
      for (const t of used) {
        const item = legend.createEl("button", { cls: "inbooks-legend-item", attr: { "aria-label": tr("{0} 관계만 보기", tr(REL_TYPES[t].label)) } });
        legendItems.push([t, item]);
        item.createSpan({ cls: "inbooks-swatch" }).style.background = REL_TYPES[t].color;
        item.createSpan({ text: tr(REL_TYPES[t].label) });
      }
    }
    const status = wrap.createDiv({ cls: "inbooks-graph-status", attr: { "aria-live": "polite" } });
    panel.createDiv({ cls: "inbooks-hint", text: Platform.isMobile
      ? tr("끌어서 이동 · 두 손가락으로 확대 · 인물이나 관계선을 탭하면 정보")
      : tr("드래그로 이동 · 휠로 확대 · 인물이나 관계선을 클릭하면 정보 · 인물을 더블클릭하면 편집") });
    const info = panel.createDiv("inbooks-info");

    const c = { text: cssColor("--text-normal"), bg: cssColor("--background-primary"), accent: cssColor("--interactive-accent") };

    // Created once the box is in the DOM with a real size (code blocks render detached).
    this.afterAttach = () => {
      const cy = (this.cy = cytoscape({
        container: box,
        elements: [
          ...chars.map(ch => ({ data: { id: ch.name, label: ch.mbti ? `${ch.name}\n(${ch.mbti})` : ch.name, img: avatarUri(ch.avatar) }, position: saved[ch.name] && { ...saved[ch.name] } })),
          ...edges,
        ],
        style: [
          { selector: "node", style: {
            width: 60, height: 60, "background-image": "data(img)", "background-fit": "cover", "background-color": c.bg,
            "border-width": 3, "border-color": c.bg,
            label: "data(label)", "text-wrap": "wrap", "text-valign": "bottom", "text-margin-y": 7, "font-size": 12, "font-weight": 600, color: c.text,
            "text-background-color": c.bg, "text-background-opacity": 0.85, "text-background-padding": "3px", "text-background-shape": "roundrectangle",
            "underlay-color": c.accent, "underlay-padding": 0, "underlay-opacity": 0, "underlay-shape": "ellipse",
          } as cytoscape.Css.Node },
          { selector: "node:selected", style: { "underlay-padding": 5, "underlay-opacity": 0.5 } as cytoscape.Css.Node },
          { selector: "edge", style: {
            width: 2.5, "line-color": "data(color)", "curve-style": "bezier", "control-point-step-size": 48,
            label: "data(label)", "font-size": 10, "font-weight": 600, color: "data(color)", "text-events": "yes",
            "text-background-color": c.bg, "text-background-opacity": 1, "text-background-padding": "3px", "text-background-shape": "roundrectangle",
          } },
          { selector: "edge[?dir]", style: { "target-arrow-shape": "triangle", "target-arrow-color": "data(color)", "arrow-scale": 1.3, "target-distance-from-node": 26 } }, // clear of the name under the face,
          { selector: "edge[?dir][?mbti]", style: { "target-distance-from-node": 40 } }, // … and of the MBTI line
          { selector: ".off", style: { display: "none" } },
          { selector: ".unrelated", style: { opacity: 0.25 } },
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
        cy.nodes().forEach(n => { pos[n.id()] = { x: Math.round(n.position("x")), y: Math.round(n.position("y")) }; });
        Object.assign(saved, pos);
        book.layout = { ...saved }; // not redrawn, so keep this copy current (renaming a character writes it back)
        this.ownLayouts.add(JSON.stringify(saved));
        report(store.saveLayout(book, saved));
      };
      // Deterministic: start from a circle in story order (no randomness), so the same data always gives the same picture.
      const layout = (reset: boolean) => {
        const placed = reset ? cy.collection() : cy.nodes().filter(n => !!saved[n.id()]);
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
        const l = cy.layout(opts);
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
      /** Visible relations of a person and the people at the other end. */
      const near = (n: cytoscape.NodeSingular) => { const e = n.connectedEdges().not(".off"); return e.union(e.connectedNodes()); };
      const focus = (id: string | null) => {
        cy.elements().removeClass("faded");
        const el = id ? cy.getElementById(id) : null;
        if (el?.isNode()) cy.elements().not(el.union(near(el))).addClass("faded");
        if (el?.isEdge()) cy.elements().not(el.union(el.connectedNodes())).addClass("faded");
        const rel = id ? rels.get(id) : undefined;
        if (rel) this.showRelation(info, book, rel, chars);
        else this.showInfo(info, data, id ? byName(id) : undefined);
      };

      // Legend: tap types to show only those; people without such a relation fade back.
      const filterTypes = () => {
        const on = this.relFilter;
        cy.elements().removeClass("off unrelated");
        if (on.size) {
          cy.edges().filter(e => !on.has(e.data("type") as string)).addClass("off");
          cy.nodes().filter(n => !n.connectedEdges().not(".off").length).addClass("unrelated");
        }
        for (const [t, item] of legendItems) {
          item.toggleClass("is-off", on.size > 0 && !on.has(t));
          item.setAttribute("aria-pressed", String(on.has(t)));
        }
      };
      for (const t of this.relFilter) if (!used.has(t)) this.relFilter.delete(t);
      for (const [t, item] of legendItems) item.onclick = () => {
        if (!this.relFilter.delete(t)) this.relFilter.add(t);
        filterTypes();
        cy.elements().unselect();
        focus(null);
      };
      filterTypes();

      // Connect mode: tap one person, then another, to open "add relation" with both filled in.
      let connecting = false, from: string | null = null;
      const setConnect = (on: boolean, src: string | null = null) => {
        connecting = on; from = src;
        cy.nodes().removeClass("source");
        if (src) cy.getElementById(src).addClass("source");
        linkBtn.toggleClass("is-active", on);
        status.setText(!on ? "" : src ? tr("{0} → 연결할 인물을 누르세요", src) : tr("연결할 첫 번째 인물을 누르세요"));
      };
      linkBtn.onclick = () => setConnect(!connecting);

      cy.on("tap", e => {
        const hit = e.target === cy ? null : e.target as cytoscape.SingularElementArgument;
        const id = hit?.id() ?? null;
        if (!connecting) return focus(id);
        if (!id || !hit?.isNode()) return setConnect(true);
        if (!from || from === id) return setConnect(true, id);
        const a = from;
        setConnect(false);
        report(this.plugin.addRelation(book, a, id));
      });
      cy.on("dbltap", "node", e => { const ch = byName((e.target as cytoscape.NodeSingular).id()); if (ch) this.plugin.editCharacter(book, ch); });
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

  private deleteRelation(book: Book, r: Relation) {
    new ConfirmModal(this.plugin.app, tr("‘{0} – {1}’ 관계({2})를 삭제할까요?", r.a, r.b, relLabel(r)),
      () => report(this.plugin.store.removeRelation(book, r))).open();
  }

  private showRelation(info: HTMLElement, book: Book, rel: Relation, chars: Character[]) {
    info.empty();
    const pair = info.createDiv("inbooks-pair");
    for (const name of [rel.a, rel.b]) {
      const ch = chars.find(c => c.name === name)!;
      const p = pair.createEl("button", { cls: "inbooks-person", attr: { "aria-label": tr("{0} 편집", name) } });
      p.createEl("img", { attr: { src: avatarUri(ch.avatar), alt: "" } });
      p.createSpan({ text: name });
      p.onclick = () => this.plugin.editCharacter(book, ch);
      if (name === rel.a) pair.createSpan({ cls: "inbooks-pair-rel", text: `${relLabel(rel)}${rel.dir ? " →" : ""}` }).style.borderColor = REL_TYPES[rel.type].color;
    }
    const btns = info.createDiv("inbooks-info-actions");
    btns.createEl("button", { cls: "mod-warning", text: tr("관계 삭제") }).onclick = () => this.deleteRelation(book, rel);
    btns.createEl("button", { text: tr("관계 변경") }).onclick = () => report(this.plugin.addRelation(book, rel.a, rel.b));
  }

  private showInfo(info: HTMLElement, data: BookData, c: Character | undefined) {
    const { book, rels: { items: rels } } = data;
    info.empty();
    if (!c) return;
    info.createEl("img", { cls: "inbooks-avatar", attr: { src: avatarUri(c.avatar), alt: "" } });
    const body = info.createDiv("inbooks-info-body");
    body.createDiv({ cls: "inbooks-name", text: c.name });
    if (c.mbti) body.createDiv({ cls: "inbooks-sub", text: c.mbti });
    if (c.summary) body.createDiv({ cls: "inbooks-summary", text: c.summary });
    const list = body.createDiv("inbooks-rels");
    for (const r of rels) {
      if (r.a !== c.name && r.b !== c.name) continue;
      const other = r.a === c.name ? r.b : r.a;
      const row = list.createDiv("inbooks-rel");
      row.createSpan({ cls: "inbooks-swatch" }).style.background = REL_TYPES[r.type].color;
      row.createSpan({ text: `${relLabel(r)} ${!r.dir ? "·" : r.a === c.name ? "→" : "←"} ${other}` });
      iconButton(row, "x", tr("{0}와의 관계 삭제", other), "clickable-icon inbooks-rel-del").onclick = () => this.deleteRelation(book, r);
    }
    this.appearances(body, c, data, true);
    const btns = info.createDiv("inbooks-info-actions");
    btns.createEl("button", { text: tr("관계 추가") }).onclick = () => report(this.plugin.addRelation(book, c.name));
    btns.createEl("button", { cls: "mod-cta", text: tr("인물 편집") }).onclick = () => this.plugin.editCharacter(book, c);
  }

  /** Foldable list of the events and quotes a character is in. */
  private appearances(el: HTMLElement, c: Character, data: BookData, open: boolean) {
    const events = data.events.items.filter(e => e.people.includes(c.name)), quotes = data.quotes.items.filter(q => q.speaker === c.name);
    if (!events.length && !quotes.length) return;
    const box = el.createEl("details", "inbooks-appear");
    box.open = open;
    box.createEl("summary", { text: [events.length && tr("사건 {0}", events.length), quotes.length && tr("명문장 {0}", quotes.length)].filter(Boolean).join(" · ") });
    const list = box.createDiv("inbooks-appear-list");
    const row = (loc: string, text: string, cls = "") => {
      const r = list.createDiv(`inbooks-appear-row ${cls}`);
      r.createSpan({ cls: "inbooks-loc", text: loc || "—" });
      r.createSpan({ text });
    };
    for (const e of events) row(e.loc, `${e.key ? "★ " : ""}${e.title}`);
    for (const q of quotes) row(q.page && `p.${q.page}`, plain(q.text), "is-quote");
  }

  private warn(panel: HTMLElement, text: string, button: string, fn: () => unknown) {
    const box = panel.createDiv("inbooks-warn");
    box.createSpan({ text });
    box.createEl("button", { text: button }).onclick = () => report(fn());
  }
  /** Relations naming someone who is not a character are not drawn: say so and offer to add them. */
  private unknown(panel: HTMLElement, { book, chars, rels }: BookData) {
    for (const n of unknownNames(chars.items, rels.items))
      this.warn(panel, tr("관계에 적힌 ‘{0}’이(가) 인물 목록에 없어 관계도에 나오지 않습니다.", n), tr("인물 추가"), () => this.plugin.addCharacter(book, n));
  }

  // ── 인물 ──────────────────────────────────────────────
  private characters(panel: HTMLElement, data: BookData) {
    const { book, chars, rels } = data;
    this.skipped(panel, chars.skipped, "인물", data.lang);
    this.skipped(panel, rels.skipped, "관계", data.lang);
    this.unknown(panel, data);
    if (!chars.items.length) return this.empty(panel, "users", tr("아직 인물이 없습니다."), tr("첫 인물 추가"), () => this.plugin.addCharacter(book));
    const search = panel.createEl("input", { cls: "inbooks-search", type: "search", value: this.query, placeholder: tr("이름 · 별칭으로 찾기"), attr: { "aria-label": tr("인물 찾기") } });
    const grid = panel.createDiv("inbooks-cards"), cards: [Character, HTMLElement][] = [];
    const none = panel.createDiv({ cls: "inbooks-sub", text: tr("찾는 인물이 없습니다.") });
    const filter = () => {
      let hits = 0;
      for (const [c, card] of cards) { const hit = matchesName(c, this.query); card.toggle(hit); hits += Number(hit); }
      none.toggle(!hits);
    };
    search.oninput = () => { this.query = search.value; filter(); };
    for (const c of chars.items) {
      const card = grid.createDiv("inbooks-card");
      cards.push([c, card]);
      card.createEl("img", { cls: "inbooks-avatar", attr: { src: avatarUri(c.avatar), alt: "" } });
      const body = card.createDiv("inbooks-card-body");
      body.createDiv({ cls: "inbooks-name", text: c.name });
      if (c.aliases.length) body.createDiv({ cls: "inbooks-sub", text: c.aliases.join(" · ") });
      if (c.summary) body.createDiv({ cls: "inbooks-summary", text: c.summary });
      const n = rels.items.filter(r => r.a === c.name || r.b === c.name).length;
      const facts = [c.mbti, c.firstPage && tr("첫 등장 p.{0}", c.firstPage), n && tr("관계 {0}", n)].filter(Boolean).join(" · ");
      if (facts) body.createDiv({ cls: "inbooks-sub", text: facts });
      this.appearances(body, c, data, false);
      this.editDelete(card.createDiv("inbooks-card-actions"), () => this.plugin.editCharacter(book, c),
        tr("‘{0}’을(를) 삭제할까요?{1}", c.name, n ? tr(" 연결된 관계 {0}개도 함께 삭제됩니다.", n) : ""), () => this.plugin.store.deleteCharacter(book, c));
    }
    filter();
  }

  /** ✏️ / 🗑 buttons; delete asks first. */
  private editDelete(el: HTMLElement, edit: () => unknown, confirm: string, del: () => Promise<unknown>) {
    iconButton(el, "pencil", tr("편집")).onclick = () => report(edit());
    iconButton(el, "trash-2", tr("삭제")).onclick = () => new ConfirmModal(this.plugin.app, confirm, del).open();
  }

  private skipped(panel: HTMLElement, n: number, sec: Section, lang: Lang) {
    if (n) panel.createDiv({ cls: "inbooks-warn", text: SKIP_NOTE(n, heading(sec, lang)) });
  }

  // ── 사건 ──────────────────────────────────────────────
  private events(panel: HTMLElement, book: Book, chars: Character[], { items, skipped }: Parsed<BookEvent>, lang: Lang) {
    this.skipped(panel, skipped, "사건", lang);
    if (!items.length) return this.empty(panel, "flag", tr("아직 기록한 사건이 없습니다."), tr("첫 사건 기록"), () => this.plugin.addEvent(book));
    const filter = panel.createDiv("inbooks-filter");
    const list = panel.createEl("ol", "inbooks-timeline");
    this.keyToggle(filter, list, items);
    for (const e of items) {
      const li = list.createEl("li", { cls: e.key ? "is-key" : "" });
      const head = li.createDiv("inbooks-event-head");
      head.createSpan({ cls: "inbooks-loc", text: e.loc || "—" });
      head.createSpan({ cls: "inbooks-event-title", text: e.title });
      if (e.key) setIcon(head.createSpan({ cls: "inbooks-key", attr: { "aria-label": tr("핵심 사건") } }), "star");
      this.editDelete(head.createDiv("inbooks-item-actions"), () => this.plugin.editEvent(book, e),
        tr("사건 ‘{0}’을(를) 삭제할까요?", e.title), () => this.plugin.store.deleteEvent(book, e));
      if (e.desc) report(MarkdownRenderer.render(this.plugin.app, e.desc, li.createDiv("inbooks-event-desc"), this.sourcePath, this));
      const people = peopleOf(e, chars);
      if (people.length) {
        const row = li.createDiv("inbooks-people");
        for (const c of people) {
          const chip = row.createEl("button", { cls: "inbooks-person", attr: { "aria-label": tr("{0} 편집", c.name) } });
          chip.createEl("img", { attr: { src: avatarUri(c.avatar), alt: "" } });
          chip.createSpan({ text: c.name });
          chip.onclick = () => this.plugin.editCharacter(book, c);
        }
      }
    }
  }

  // ── 명문장 ────────────────────────────────────────────
  private quotes(panel: HTMLElement, book: Book, { items, skipped }: Parsed<Quote>, lang: Lang) {
    this.skipped(panel, skipped, "명문장", lang);
    if (!items.length) return this.empty(panel, "quote", tr("아직 저장한 명문장이 없습니다."), tr("첫 명문장 저장"), () => this.plugin.addQuote(book));
    const list = panel.createDiv("inbooks-quotes");
    for (const q of items) {
      const card = list.createEl("figure", "inbooks-quote");
      card.createEl("blockquote", { text: q.text });
      const cap = card.createEl("figcaption");
      cap.createSpan({ cls: "inbooks-loc", text: q.page ? `p.${q.page}` : "—" });
      if (q.speaker) cap.createSpan({ text: q.speaker });
      this.editDelete(cap.createDiv("inbooks-item-actions"), () => this.plugin.editQuote(book, q),
        tr("이 명문장을 삭제할까요?"), () => this.plugin.store.deleteQuote(book, q));
      if (q.thought) card.createDiv({ cls: "inbooks-thought", text: q.thought });
    }
  }

  // ── 서평 ──────────────────────────────────────────────
  private review(panel: HTMLElement, book: Book, text: string) {
    if (!text.trim() && !book.rating) return this.empty(panel, "pencil", tr("다 읽었다면 별점과 서평을 남겨 보세요."), tr("서평 쓰기"), () => this.plugin.writeReview(book));
    const box = panel.createDiv("inbooks-review");
    const top = box.createDiv("inbooks-review-score");
    stars(top, book.rating, n => report(this.plugin.store.setRating(book, n === book.rating ? 0 : n)));
    top.createSpan({ cls: "inbooks-sub", text: book.rating ? `${book.rating} / 5` : tr("별점 없음") });
    if (text.trim()) report(MarkdownRenderer.render(this.plugin.app, text, box.createDiv("inbooks-review-body"), this.sourcePath, this));
  }
}

/** The characters an event names, in character order. */
const peopleOf = (e: BookEvent, chars: Character[]) => chars.filter(c => e.people.includes(c.name));
