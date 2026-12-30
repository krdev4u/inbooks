import assert from "node:assert/strict";
import {
  MBTI, absorbStrays, appendItem, compareLoc, encodeCharacter, encodeEvent, encodeQuote, formatCharacter, formatEvent, formatQuote, formatRelation, getSection,
  matchesName, newBookBody, noteLang, parseBook, parseCharacters, parseEvents, parseQuotes, parseRelations, replaceItem, saveText, setSection, strayHeadings, unknownNames,
} from "../src/parse";
import { AGES, GENDERS, VARIANTS, avatarId, avatarSvg, parseAvatarId } from "../src/avatars";

const NEW_BOOK_BODY = newBookBody("ko");

// ── sections ──
let md = `---\ntitle: 책\n---\n${NEW_BOOK_BODY}\n## 내 메모\n손으로 쓴 메모\n`;
md = setSection(md, "줄거리", "첫 문단\n\n\n둘째 문단");
assert.equal(getSection(md, "줄거리"), "첫 문단\n\n둘째 문단");
assert.ok(md.includes("```inbooks\n```"), "dashboard block kept");
assert.ok(md.includes("## 내 메모\n손으로 쓴 메모"), "unknown section kept");

const c1 = formatCharacter({ name: "한서윤", aliases: ["서윤", "윤"], mbti: "INFJ", firstPage: "3", summary: "주인공", avatar: "builtin:female-young-01" });
const c2 = formatCharacter({ name: "박 사장", aliases: [], mbti: "", firstPage: "", summary: "", avatar: "builtin:male-middle-01" });
md = appendItem(md, "인물", c1);
md = appendItem(md, "인물", c2);
md = appendItem(md, "인물", "- 손으로 쓴 이상한 줄");
assert.equal(getSection(md, "인물"), `${c1}\n${c2}\n- 손으로 쓴 이상한 줄`);
const chars = parseCharacters(getSection(md, "인물"));
assert.equal(chars.skipped, 1);
assert.deepEqual(chars.items.map(c => c.name), ["한서윤", "박 사장"]);
assert.deepEqual(chars.items[0], { raw: c1, name: "한서윤", aliases: ["서윤", "윤"], mbti: "INFJ", firstPage: "3", summary: "주인공", avatar: "builtin:female-young-01" });
assert.equal(chars.items[1].avatar, "builtin:male-middle-01");

// replace / delete an item, others untouched
const c1b = formatCharacter({ ...chars.items[0], summary: "서점 주인" });
md = replaceItem(md, "인물", c1, c1b)!;
assert.equal(getSection(md, "인물"), `${c1b}\n${c2}\n- 손으로 쓴 이상한 줄`);
assert.equal(replaceItem(md, "인물", c1, null), null, "stale raw is refused");
md = replaceItem(md, "인물", c2, null)!;
assert.equal(getSection(md, "인물"), `${c1b}\n- 손으로 쓴 이상한 줄`);

// relations
const r = formatRelation({ a: "한서윤", b: "강도윤", type: "lover", note: "첫사랑 (고교)", dir: false });
assert.equal(r, "- 한서윤 ↔ 강도윤: 연인/배우자 (첫사랑 (고교))");
assert.deepEqual(parseRelations(r).items[0], { raw: r, a: "한서윤", b: "강도윤", type: "lover", note: "첫사랑 (고교)", dir: false });
assert.equal(parseRelations("- 가 ↔ 나: 모르는관계").items[0].type, "other");

const oneWay = formatRelation({ a: "가", b: "나", type: "other", note: "A → B", dir: true });
assert.equal(oneWay, "- 가 → 나: 기타 (A → B)");
for (const line of [oneWay, "- 나 ← 가: 기타 (A → B)"])
  assert.deepEqual(parseRelations(line).items[0], { raw: line, a: "가", b: "나", type: "other", note: "A → B", dir: true });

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

// ── what is typed reads back the same, or is refused ──
const person = (o: object) => parseCharacters(encodeCharacter({ name: "가", aliases: [], mbti: "", firstPage: "", summary: "", avatar: "builtin:male-young-01", ...o })).items[0];
assert.equal(person({ firstPage: "3장 초반", summary: "소개" }).firstPage, "3장 초반");
assert.equal(person({ firstPage: "3장 초반", summary: "소개" }).summary, "소개");
assert.deepEqual(person({ aliases: ["윤(애칭)", "서윤"], firstPage: "p.3" }).aliases, ["윤(애칭)", "서윤"]);
for (const mbti of MBTI) assert.equal(person({ mbti }).mbti, mbti);
assert.equal(person({ summary: "INTJ 같은 사람" }).mbti, "", "only the slot before the page counts");
assert.deepEqual(parseCharacters("- **가** p.3 — 소개\n- **나** intj").items.map(c => [c.mbti, c.firstPage]), [["", "3"], ["INTJ", ""]], "older lines still read; typed in lowercase works");
assert.throws(() => person({ aliases: ["윤("] }), /별칭/);
assert.throws(() => person({ firstPage: "3 — 4" }), /첫 등장 페이지/);

const quote = (o: object) => parseQuotes(encodeQuote({ text: "문장", page: "1", speaker: "", thought: "", ...o })).items[0];
assert.deepEqual([quote({ page: "12, 13" }).page, quote({ page: "12, 13" }).speaker], ["12·13", ""]);
assert.deepEqual([quote({ page: "", speaker: "정옥" }).page, quote({ page: "", speaker: "정옥" }).speaker], ["", "정옥"]);
assert.equal(quote({ page: "", text: "— 안녕.\n— 잘 가." }).text, "— 안녕.\n— 잘 가.");
const thought = "첫 문단\n\n> 인용\n## 제목\n---\n```\n내 생각: 끝";
assert.equal(quote({ thought }).thought, thought);
const withThought = appendItem(NEW_BOOK_BODY, "명문장", encodeQuote({ text: "문장", page: "1", speaker: "", thought }), true);
assert.equal(parseQuotes(getSection(setSection(withThought, "서평", "좋음"), "명문장")).items[0].thought, thought);
assert.throws(() => quote({ text: "앞\n— p.3\n뒤" }), /문장/);

const event = (o: object) => parseEvents(encodeEvent({ loc: "45", key: false, title: "사건", desc: "", people: [], ...o })).items[0];
assert.deepEqual(event({ desc: "[[가]]를 만남" }).people, ["가"], "a link in the description is allowed");
assert.throws(() => event({ desc: "끝 (인물: 나)" }), /설명/);

// free text: headings can't hide text or other sections, stale or section-swallowing text is refused
let free = appendItem(NEW_BOOK_BODY, "인물", c1);
free = saveText(free, "줄거리", "도입\n\n## 1부\n본문\n\n## 인물\n설명\n\n```\n## 코드\n```", "")!;
assert.equal(getSection(free, "줄거리"), "도입\n\n### 1부\n본문\n\n### 인물\n설명\n\n```\n## 코드\n```");
assert.equal(parseCharacters(getSection(free, "인물")).items.length, 1);
assert.equal(saveText(free, "줄거리", "새 글", "예전 글"), null);
assert.throws(() => saveText(free, "줄거리", "```\n안 닫힘", getSection(free, "줄거리")), /코드 블록/);

// story order
assert.deepEqual(["", "1부 10장", "p.45", "1부 2장", "3장", "1부"].sort(compareLoc), ["1부", "1부 2장", "1부 10장", "3장", "p.45", ""]);

// aliases count as the character, unless two people share one; raw text stays as written
const whole = parseBook(["## 인물", "- **한서윤** (서윤, 선생)", "- **강도윤** (도윤, 선생)", "## 관계", "- 서윤 ↔ 도윤: 친구", "- 선생 ↔ 한서윤: 동료",
  "## 사건", "- p.1 **만남** — (인물: 서윤, 한서윤)", "## 명문장", "> 글", "> — p.2, 도윤"].join("\n"));
assert.deepEqual([whole.rels.items[0].a, whole.rels.items[0].b, whole.rels.items[0].raw], ["한서윤", "강도윤", "- 서윤 ↔ 도윤: 친구"]);
assert.deepEqual(whole.events.items[0].people, ["한서윤"]);
assert.equal(whole.quotes.items[0].speaker, "강도윤");
assert.deepEqual(unknownNames(whole.chars.items, whole.rels.items), ["선생"]);
assert.ok(matchesName(whole.chars.items[0], "서 윤") && !matchesName(whole.chars.items[0], "도윤"));

// hand-written ## headings after the plot are found and folded into it; other sections stay
const cut = "## 줄거리\n도입\n\n## 1부\n본문\n```\n## 코드\n```\n## 2부\n끝\n\n## 인물\n- **가**\n\n## 서평\n좋음\n\n## 내 메모\n메모";
assert.deepEqual(strayHeadings(cut), ["1부", "2부"]);
const joined = absorbStrays(cut);
assert.equal(getSection(joined, "줄거리"), "도입\n\n### 1부\n본문\n```\n## 코드\n```\n### 2부\n끝");
assert.deepEqual(strayHeadings(joined), []);
assert.ok(joined.endsWith("## 내 메모\n메모"));

// ── note language: English notes are written and read in English, Korean ones stay Korean ──
let en = newBookBody("en");
assert.equal(noteLang(en), "en");
assert.ok(!/[가-힣]/.test(en));
const enRel = formatRelation({ a: "Ann", b: "Bob", type: "lover", note: "first love", dir: false }, "en");
const enEvent = encodeEvent({ loc: "3", key: true, title: "Meeting", desc: "At the shop", people: ["Ann", "Bob"] }, "en");
const enQuote = encodeQuote({ text: "Hello.", page: "5", speaker: "Ann", thought: "Nice" }, "en");
en = appendItem(appendItem(appendItem(en, "관계", enRel), "사건", enEvent), "명문장", enQuote, true);
en = setSection(en, "서평", "Good");
assert.ok(!/[가-힣]/.test(en), "nothing Korean is written");
const enBook = parseBook(en);
assert.equal(enBook.rels.items[0].type, "lover");
assert.deepEqual([enBook.events.items[0].desc, enBook.events.items[0].people], ["At the shop", ["Ann", "Bob"]]);
assert.deepEqual([enBook.quotes.items[0].thought, enBook.review], ["Nice", "Good"]);
for (const type of ["family", "lover", "friend", "colleague", "master", "rival", "enemy", "other"]) for (const lang of ["ko", "en"] as const)
  assert.equal(parseRelations(formatRelation({ a: "A", b: "B", type, note: "", dir: false }, lang)).items[0].type, type);
const own = "## Review\nmine\n" + setSection(NEW_BOOK_BODY, "서평", "좋음") + "\n## Plot\nmine";
assert.equal(noteLang(own), "ko", "own English headings don't turn a Korean note English");
assert.equal(getSection(own, "서평"), "좋음");
assert.ok(setSection(own, "서평", "새 글").startsWith("## Review\nmine\n"));
assert.ok(appendItem("## Plot\n\nx\n", "사건", enEvent).includes("## Events"), "a missing section is added in the note's language");

// ── avatars: every one distinct, ids round-trip, bad ids fall back ──
const svgs = new Set<string>();
for (const [g] of GENDERS) for (const [a] of AGES) for (let v = 0; v < (g === "other" ? 1 : 2) * VARIANTS; v++) {
  assert.deepEqual(parseAvatarId(avatarId(g, a, v)), { g, a, v });
  svgs.add(avatarSvg(avatarId(g, a, v)));
}
assert.equal(svgs.size, (2 * 2 + 1) * AGES.length * VARIANTS);
assert.equal(avatarId("female", "teen", VARIANTS), "builtin:female-teen-e1");
assert.equal(avatarId("other", "teen", VARIANTS + 2), "builtin:other-teen-03", "존재 has no emoji style of its own");
assert.deepEqual(parseAvatarId("nope"), { g: "other", a: "young", v: 0 });
console.log("ok");
