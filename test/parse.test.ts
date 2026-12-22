import assert from "node:assert/strict";
import { formatEvent, formatQuote, parseEvents, parseQuotes } from "../src/parse";
import { AGES, GENDERS, VARIANTS, avatarId, avatarSvg, parseAvatarId } from "../src/avatars";

// events round-trip + hand-written lines
const ev = [
  "# 사건", "",
  formatEvent({ loc: "410", key: false, title: "소냐에게 고백", desc: "", links: ["라스콜니코프", "소냐"] }),
  formatEvent({ loc: "85", key: true, title: "노파 살해", desc: "도끼로\n살해", links: ["라스콜니코프"] }),
  "- 3장 **손으로 쓴 사건** — 메모",
  "- 형식이 틀린 줄",
].join("\n");
const e = parseEvents(ev);
assert.equal(e.skipped, 1);
assert.deepEqual(e.items.map(x => x.loc), ["3장", "p.85", "p.410"]);
assert.equal(e.items[1].key, true);
assert.equal(e.items[1].title, "노파 살해");
assert.equal(e.items[1].rest, "도끼로 살해 [[라스콜니코프]]");
assert.deepEqual(e.items[2].links, ["라스콜니코프", "소냐"]);

// quotes round-trip, multi-line, missing page skipped
const qs = [
  "# 좋은 문장", "",
  formatQuote({ text: "둘째 문장", page: "312", speaker: "라스콜니코프", thought: "공감" }), "",
  formatQuote({ text: "첫 줄\n둘째 줄", page: "12", speaker: "", thought: "" }), "",
  "> 페이지 없는 인용",
].join("\n");
const q = parseQuotes(qs);
assert.equal(q.skipped, 1);
assert.deepEqual(q.items, [
  { text: "첫 줄\n둘째 줄", page: "12", speaker: "", thought: "" },
  { text: "둘째 문장", page: "312", speaker: "라스콜니코프", thought: "공감" },
]);

// every avatar distinct, ids round-trip, bad ids fall back
const svgs = new Set<string>();
for (const [g] of GENDERS) for (const [a] of AGES) for (let v = 0; v < VARIANTS; v++) {
  assert.deepEqual(parseAvatarId(avatarId(g, a, v)), { g, a, v });
  svgs.add(avatarSvg(avatarId(g, a, v)));
}
assert.equal(svgs.size, GENDERS.length * AGES.length * VARIANTS);
assert.deepEqual(parseAvatarId("nope"), { g: "other", a: "young", v: 0 });
console.log("ok");
