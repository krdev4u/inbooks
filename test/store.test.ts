import assert from "node:assert/strict";
import { TFile } from "obsidian";
import * as stub from "./obsidian-stub";
import { Book, Store, pickBooks, today } from "../src/data";
import { setLanguage, tr, translations } from "../src/i18n";
import { BookSuggest, CharacterModal, Form, RelationModal } from "../src/modals";
import { getSection, newBookBody, parseQuotes } from "../src/parse";

let md = "", fm: any = {};
const app: any = {
  vault: { process: async (_: unknown, fn: (s: string) => string) => { md = fn(md); } },
  fileManager: { processFrontMatter: async (_: unknown, fn: (f: any) => void) => fn(fm) },
};
const store = new Store(app, () => "InBooks");
const book = { file: new (TFile as any)("책.md"), title: "책", layout: {}, status: "reading", summary: "" } as unknown as Book;
const reset = () => { md = newBookBody("ko"); fm = {}; };

async function main() {
  // stale free text is refused and nothing is written
  reset();
  await store.setPlot(book, "내 글", "");
  assert.equal(getSection(md, "줄거리"), "내 글");
  await assert.rejects(store.setPlot(book, "늦은 글", ""), /저장하지 않았습니다/);
  assert.equal(getSection(md, "줄거리"), "내 글");
  await store.saveReview(book, 4, "좋음", "");
  await assert.rejects(store.saveReview(book, 1, "늦은 서평", ""), /저장하지 않았습니다/);
  assert.equal(getSection(md, "서평"), "좋음");
  assert.equal(fm.rating, 4, "rating untouched when the review is refused");
  fm.summary = "다른 기기에서 쓴 요약";
  await assert.rejects(store.setSummary(book, "x", ""), /저장하지 않았습니다/);
  assert.equal(fm.summary, "다른 기기에서 쓴 요약");
  await store.setSummary(book, "새 요약", "다른 기기에서 쓴 요약");
  assert.equal(fm.summary, "새 요약");

  // status: a mistaken 완독 leaves no date behind, a date from another day stays
  reset();
  await store.setStatus(book, "finished");
  assert.equal(fm.finished, today());
  await store.setStatus(book, "reading");
  assert.equal("finished" in fm, false);
  fm = { status: "finished", finished: "2020-01-02" };
  await store.setStatus(book, "reading");
  assert.equal(fm.finished, "2020-01-02");

  // 읽을 예정 → 독서중 fills in the start date, going back the same day removes it
  fm = { status: "planned" };
  await store.setStatus(book, "reading");
  assert.equal(fm.started, today());
  await store.setStatus(book, "planned");
  assert.equal("started" in fm, false);

  // a one-way relation replaces the pair's relation, whichever way it was written
  reset();
  await store.setRelation(book, "가", "나", "friend", "");
  await store.setRelation(book, "나", "가", "other", "짝사랑", true);
  assert.equal(getSection(md, "관계"), "- 나 → 가: 기타 (짝사랑)");

  // a quote without a page; an unreadable character is refused without touching the note
  reset();
  await store.saveQuote(book, { text: "문장", page: "", speaker: "", thought: "" });
  assert.equal(parseQuotes(getSection(md, "명문장")).items[0].page, "");
  const before = md;
  await assert.rejects(store.saveCharacter(book, { name: "가", aliases: ["윤("], mbti: "", firstPage: "", summary: "", avatar: "" }), /별칭/);
  assert.equal(md, before);

  // form: closing with changes asks, unchanged or saved doesn't, a second Enter doesn't save again
  let saves = 0, release = () => {};
  class TestForm extends Form {
    fields() {}
    submit() { saves++; return new Promise<void>(r => (release = r)); }
  }
  const open = () => { const f: any = new TestForm(app, "t"); f.controls = [{ value: "", className: "" }]; f.open(); stub.opened.length = 0; return f; };
  let f = open();
  f.close();
  assert.ok(f.closed && !stub.opened.length, "unchanged: closes at once");
  f = open();
  f.controls[0].value = "긴 글";
  f.close();
  assert.ok(!f.closed && stub.opened.length === 1, "changed: asks first");
  (stub.opened[0] as any).ok();
  assert.ok(f.closed, "discard confirmed");
  f = open();
  f.controls[0].value = "긴 글";
  const first = f.save();
  await f.save();
  assert.equal(saves, 1);
  release();
  await first;
  assert.ok(f.closed && !stub.opened.length, "saved: closes without asking");

  // 저장 후 계속 추가: the next form opens only after a successful save
  let next = 0;
  f = open(); f.again = () => next++;
  f.submit = async () => { throw new Error("제목을 입력하세요."); };
  await f.save(true);
  assert.ok(!f.closed, "failed save keeps this form");
  assert.equal(next, 0);
  f.submit = async () => {};
  await f.save(true);
  assert.ok(f.closed);
  assert.equal(next, 1);
  f = open(); f.again = () => next++;
  f.submit = async () => {};
  await f.save();
  assert.equal(next, 1, "plain save does not continue");

  // relation: choosing a pair loads its relation; leaving it clears what was loaded but not what was typed
  const people = ["가", "나", "다"].map(name => ({ name })) as any;
  const rel: any = new RelationModal(app, store, book, people, [{ raw: "", a: "나", b: "가", type: "enemy", note: "원수", dir: true }], "가", "다");
  rel.open();
  assert.equal(rel.type, "friend");
  rel.to = "나"; rel.pairChanged();
  assert.deepEqual([rel.type, rel.note, rel.dir], ["enemy", "원수", "back"]);
  rel.to = "다"; rel.pairChanged();
  assert.deepEqual([rel.type, rel.note, rel.dir], ["friend", "", "both"]);
  rel.note = "직접 씀"; rel.from = "나"; rel.pairChanged();
  assert.equal(rel.note, "직접 씀");

  const related: any = new RelationModal(app, store, book, people, [{ raw: "", a: "나", b: "가", type: "enemy", note: "", dir: false }], "가");
  assert.deepEqual([related.to, related.type], ["다", "friend"], "adding starts with someone not related yet");

  // new character: a person by default, then the last group with the next face; editing keeps the avatar
  const look = (...a: any[]) => { const c = new (CharacterModal as any)(app, store, book, ...a); return [c.g, c.a, c.v]; };
  assert.deepEqual(look(), ["male", "young", 0]);
  assert.deepEqual(look(undefined, "builtin:female-senior-06"), ["female", "senior", 0]);
  assert.deepEqual(look(undefined, "builtin:female-senior-e6"), ["female", "senior", 6], "the emoji style is kept");
  assert.deepEqual(look({ name: "가", aliases: [], avatar: "builtin:other-teen-03" }, "builtin:male-young-01"), ["other", "teen", 2]);

  // book list: reading first (also when the status is missing), order otherwise kept
  const books = [["a", "finished"], ["b", "reading"], ["c", "dropped"], ["d", ""]].map(([title, status]) => ({ title, status })) as Book[];
  assert.deepEqual(new BookSuggest(app, books, () => {}).getItems().map(b => b.title), ["b", "d", "a", "c"]);

  // book list
  const shelf = [["나", "finished", 3, "2026-01-01", 1], ["가", "", 5, "", 2], ["다", "finished", 5, "2026-02-01", 3]]
    .map(([title, status, rating, finished, modified]) => ({ title, status, rating, finished, modified, author: title === "나" ? "김 하늘" : "" })) as Book[];
  const titles = (...a: [string, string, any]) => pickBooks(shelf, ...a).map(b => b.title).join("");
  assert.equal(titles("", "", "title"), "가나다");
  assert.equal(titles("", "", "modified"), "다가나");
  assert.equal(titles("", "", "rating"), "가다나");
  assert.equal(titles("", "", "finished"), "다나가");
  assert.equal(titles("reading", "", "title"), "가", "no status counts as reading");
  assert.equal(titles("finished", "김하", "title"), "나");

  // language: every translation keeps its placeholders; what goes into the note stays Korean
  const slots = (s: string) => [...s.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join();
  for (const [ko, en] of Object.entries(translations)) assert.equal(slots(en), slots(ko), ko);
  setLanguage("auto", "ko");
  assert.equal(tr("사건 {0}", 3), "사건 3");
  setLanguage("auto", "en");
  assert.equal(tr("사건 {0}", 3), "Events 3");
  reset();
  await store.setRelation(book, "가", "나", "friend", "");
  assert.equal(getSection(md, "관계"), "- 가 ↔ 나: 친구");
  // an English note stays English whatever the UI language is
  md = newBookBody("en");
  setLanguage("ko", "en");
  await store.setRelation(book, "Ann", "Bob", "friend", "");
  await store.saveEvent(book, { loc: "1", key: false, title: "Met", desc: "", people: ["Ann"] });
  await store.saveQuote(book, { text: "Hi", page: "2", speaker: "Ann", thought: "Good" });
  await store.saveCharacter(book, { name: "Ann", aliases: [], mbti: "", firstPage: "", summary: "", avatar: "" });
  await store.saveCharacter(book, { name: "Anna", aliases: [], mbti: "", firstPage: "", summary: "", avatar: "" }, { name: "Ann", raw: "- **Ann**" } as any);
  assert.equal(getSection(md, "관계"), "- Anna ↔ Bob: Friend");
  assert.ok(md.includes("(Characters: Anna)") && md.includes("My thoughts: Good") && !/[가-힣]/.test(md));
  assert.equal(tr("저장"), "저장");
  console.log("store ok");
}
main().catch(e => { console.error(e); process.exit(1); });
