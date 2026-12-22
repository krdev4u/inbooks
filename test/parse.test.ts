import assert from "node:assert/strict";
import {
  NEW_BOOK_BODY, appendItem, formatCharacter, formatEvent, formatQuote, formatRelation, getSection,
  parseCharacters, parseEvents, parseQuotes, parseRelations, replaceItem, setSection,
} from "../src/parse";
import { AGES, GENDERS, VARIANTS, avatarId, avatarSvg, parseAvatarId } from "../src/avatars";

// ── sections ──
let md = `---\ntitle: 책\n---\n${NEW_BOOK_BODY}\n## 내 메모\n손으로 쓴 메모\n`;
md = setSection(md, "줄거리", "첫 문단\n\n\n둘째 문단");
assert.equal(getSection(md, "줄거리"), "첫 문단\n\n둘째 문단");
assert.ok(md.includes("```inbooks\n```"), "dashboard block kept");
assert.ok(md.includes("## 내 메모\n손으로 쓴 메모"), "unknown section kept");

const c1 = formatCharacter({ name: "한서윤", aliases: ["서윤", "윤"], firstPage: "3", summary: "주인공", avatar: "builtin:female-young-01" });
const c2 = formatCharacter({ name: "박 사장", aliases: [], firstPage: "", summary: "", avatar: "builtin:male-middle-01" });
md = appendItem(md, "인물", c1);
md = appendItem(md, "인물", c2);
md = appendItem(md, "인물", "- 손으로 쓴 이상한 줄");
assert.equal(getSection(md, "인물"), `${c1}\n${c2}\n- 손으로 쓴 이상한 줄`);
const chars = parseCharacters(getSection(md, "인물"));
assert.equal(chars.skipped, 1);
assert.deepEqual(chars.items.map(c => c.name), ["한서윤", "박 사장"]);
assert.deepEqual(chars.items[0], { raw: c1, name: "한서윤", aliases: ["서윤", "윤"], firstPage: "3", summary: "주인공", avatar: "builtin:female-young-01" });
assert.equal(chars.items[1].avatar, "builtin:male-middle-01");

// replace / delete an item, others untouched
const c1b = formatCharacter({ ...chars.items[0], summary: "서점 주인" });
md = replaceItem(md, "인물", c1, c1b)!;
assert.equal(getSection(md, "인물"), `${c1b}\n${c2}\n- 손으로 쓴 이상한 줄`);
assert.equal(replaceItem(md, "인물", c1, null), null, "stale raw is refused");
md = replaceItem(md, "인물", c2, null)!;
assert.equal(getSection(md, "인물"), `${c1b}\n- 손으로 쓴 이상한 줄`);

// relations
const r = formatRelation({ a: "한서윤", b: "강도윤", type: "lover", note: "첫사랑 (고교)" });
assert.equal(r, "- 한서윤 ↔ 강도윤: 연인/배우자 (첫사랑 (고교))");
assert.deepEqual(parseRelations(r).items[0], { raw: r, a: "한서윤", b: "강도윤", type: "lover", note: "첫사랑 (고교)" });
assert.equal(parseRelations("- 가 ↔ 나: 모르는관계").items[0].type, "other");

// events
const e1 = formatEvent({ loc: "45", key: true, title: "재개발 통보", desc: "매입\n의사", people: ["박 사장", "정옥"] });
assert.equal(e1, "- p.45 ★ **재개발 통보** — 매입 의사 (인물: 박 사장, 정옥)");
const ev = parseEvents([e1, "- 3장 **손으로 쓴 사건** — 메모 [[한서윤]]", "- 틀린 줄", formatEvent({ loc: "", key: false, title: "위치 없음", desc: "", people: [] })].join("\n"));
assert.equal(ev.skipped, 1);
assert.deepEqual(ev.items.map(e => e.loc), ["3장", "p.45", ""]);
assert.deepEqual(ev.items[1], { raw: e1, loc: "p.45", key: true, title: "재개발 통보", desc: "매입 의사", people: ["박 사장", "정옥"] });
assert.deepEqual(ev.items[0].people, ["한서윤"], "old [[links]] still count as people");

// quotes: multi-line, thought, blocks keep their raw text
const q1 = formatQuote({ text: "첫 줄\n둘째 줄", page: "12", speaker: "", thought: "" });
const q2 = formatQuote({ text: "둘째 문장", page: "312", speaker: "정옥", thought: "공감" });
md = appendItem(md, "명문장", q2, true);
md = appendItem(md, "명문장", q1, true);
md = appendItem(md, "명문장", "> 페이지 없는 인용", true);
const qs = parseQuotes(getSection(md, "명문장"));
assert.equal(qs.skipped, 1);
assert.deepEqual(qs.items.map(q => ({ ...q, raw: undefined })), [
  { raw: undefined, text: "첫 줄\n둘째 줄", page: "12", speaker: "", thought: "" },
  { raw: undefined, text: "둘째 문장", page: "312", speaker: "정옥", thought: "공감" },
]);
assert.equal(qs.items[1].raw, q2);
md = replaceItem(md, "명문장", q2, null)!;
assert.equal(getSection(md, "명문장"), `${q1}\n\n> 페이지 없는 인용`);
assert.equal(parseQuotes("> 글\n> — p.5, [[옛 링크]]").items[0].speaker, "옛 링크");

// section order: a missing section is inserted in place, not at the end
let m2 = "```inbooks\n```\n\n## 줄거리\n\n줄\n\n## 서평\n\n좋음\n";
m2 = appendItem(m2, "사건", e1);
assert.ok(m2.indexOf("## 사건") > m2.indexOf("## 줄거리") && m2.indexOf("## 사건") < m2.indexOf("## 서평"));
assert.equal(getSection(m2, "서평"), "좋음");

// ── avatars: every one distinct, ids round-trip, bad ids fall back ──
const svgs = new Set<string>();
for (const [g] of GENDERS) for (const [a] of AGES) for (let v = 0; v < VARIANTS; v++) {
  assert.deepEqual(parseAvatarId(avatarId(g, a, v)), { g, a, v });
  svgs.add(avatarSvg(avatarId(g, a, v)));
}
assert.equal(svgs.size, GENDERS.length * AGES.length * VARIANTS);
assert.deepEqual(parseAvatarId("nope"), { g: "other", a: "young", v: 0 });
console.log("ok");
