# InBooks

Track characters, relationships, key events, and favorite quotes from the novels you read. Each book is one plain Markdown note with a dashboard: summary, plot, relationship graph, event timeline, quotes, and review.

![InBooks dashboard: summary, plot, and character relationship graph](docs/dashboard.png)

[한국어 설명](#한국어)

## Features

- **Summary**: the whole book on one screen, from the summary and plot to the relationship graph, events, quotes, and review. Click an event to highlight its characters in the graph.
- **Characters**: name, aliases, one-line description, first appearance, optional MBTI, and a built-in avatar.
- **Relationship graph**: drag characters to arrange them, connect two of them with the link button, and click the legend to show only some types. A relationship can be mutual or one-way. The layout is saved in the note.
- **Events**: a timeline in page order. Mark key events and show only those.
- **Quotes**: the quote with an optional page, speaker, and your own thoughts. You can also select text in any note and choose **Save as InBooks quote** from the context menu.
- **Review**: a rating of 1 to 5 stars and free text.
- **Library**: all your books in one tab. Filter by status, search by title or author, and sort.

InBooks works on desktop and mobile. It is offline: it makes no network requests and collects no data.

## Install

Open **Settings → Community plugins → Browse**, search for **InBooks**, then install and enable it.

Until InBooks is listed there, use [BRAT](https://github.com/TfTHacker/obsidian42-brat): run **Add beta plugin** and enter `krdev4u/inbooks`.

## Get started

1. Run the command **InBooks: New book**, or click the book icon in the ribbon.
2. Fill in the dashboard at the top of the new note. Each tab has buttons to add, edit, and delete.
3. The same actions are in the command palette. They apply to the book you have open, or ask you to choose one.

## How your data is stored

Each book is one Markdown note in the `InBooks` folder (you can change the folder in the settings), so it stays readable without the plugin.

~~~~markdown
---
inbooks: book
author: Jane Doe
status: reading   # planned | reading | finished | dropped
rating: 4
summary: One or two lines
started: 2026-11-02
---
```inbooks
```
## Plot
Free text
## Characters
- **Ann Lee** (Annie) INFJ p.3 — One-line description %%female-young-01%%
## Relationships
- Ann Lee ↔ Bob Park: Friend (since school)
- Grace → Ann Lee: Family (grandmother)
## Events
- p.45 ★ **The notice** — Description (Characters: Bob Park, Grace)
## Quotes
> The quote.
> — p.58, Grace

My thoughts: ...
## Review
Free text
~~~~

You can edit the note by hand. InBooks changes only the lines you edit in the dashboard and leaves your own sections alone.

## Language

The interface follows Obsidian's language: Korean, or English for every other language. You can change it in the settings. A new book note gets its section headings in that language, and existing notes keep theirs. Both kinds work side by side. Keep the section headings as they are, because InBooks finds your data by them.

## License

MIT. The avatars are original work under the same license. InBooks includes [Cytoscape.js](https://js.cytoscape.org) (MIT, © The Cytoscape Consortium).

---

# 한국어

소설을 읽으며 **등장인물 · 관계도 · 요약 · 줄거리 · 주요 사건 · 명문장 · 서평**을 기록하는 Obsidian 플러그인입니다.
몇 달 뒤 다시 열어도 줄거리를 금방 떠올릴 수 있게 돕습니다. 모든 데이터는 일반 마크다운 파일이라 플러그인 없이도 읽을 수 있습니다.

## 기능
| 탭 | 하는 일 |
|---|---|
| **요약** | 한 화면에 요약 → 줄거리 → 관계도 → 사건(한 줄씩) → 명문장(한 줄씩, 누르면 전체 문장) → 서평. 사건 줄을 누르면 관계도에서 그 인물들이 강조됩니다 |
| **줄거리** | 긴 줄거리를 마크다운으로 기록 |
| **사건** | 페이지 순 타임라인, ★ 핵심 사건 강조, **핵심만** 보기, 관련 인물 표시. ✏️ 수정 · 🗑 삭제 |
| **명문장** | 좋은 문장을 페이지 번호(선택) · 말한 인물 · 내 생각과 함께 저장. ✏️ 수정 · 🗑 삭제 |
| **서평** | 별점 1~5개와 서평 |
| **인물** | 이름 · 별칭 · MBTI(선택) · 한 줄 소개 · 첫 등장 페이지. 아바타는 남/여(연령대 5 × 6종 = 60개 그림) 또는 **존재**(사람이 아닌 존재: 그 존재를 대표하는 표정 이모지 30개 — 기쁨 · 분노 · 슬픔/두려움 · 생각/냉소 · 신비) 중 클릭으로 선택 |

- **책 목록**: 리본의 책장 아이콘 또는 커맨드 **책 목록 보기**. 상태별로 거르고, 제목·저자로 찾고, 최근 수정·제목·별점·완료일 순으로 정렬합니다.
- **관계도**: 이름 아래 괄호 안에 MBTI가 보입니다(입력한 인물만). 인물을 누르면 정보와 그 인물이 나온 사건·명문장, 관계선을 누르면 변경/삭제, 🔗 연결 버튼 → 두 인물을 차례로 누르면 관계 설정. 두 인물 사이 관계는 1개이고, 짝사랑처럼 한쪽 방향이면 화살표로 표시합니다. 범례를 누르면 그 관계만 보입니다. 옮긴 배치는 책 노트에 저장되어 모든 기기에서 같게 보입니다.
- **책 정보**: 상단에 저자 · 상태 · 출판일/독서 시작일/완료일 · 별점. ✏️로 편집, 상태 배지를 누르면 읽을 예정 · 독서중 · 완독 · 중단 중에서 고릅니다.

인물 · 관계 · 사건 · 명문장은 **저장 후 계속 추가**(Ctrl/Cmd+Shift+Enter)로 여러 개를 이어서 입력할 수 있습니다.

노트에서 텍스트를 선택하고 우클릭(모바일은 길게 누르기) → **InBooks 명문장으로 저장**으로 바로 저장할 수 있습니다.

## 설치
Obsidian 설정 → 커뮤니티 플러그인 → 탐색에서 **InBooks**를 찾아 설치하고 켜세요. 아직 목록에 없다면 아래 방법을 쓰세요.

**PC (Windows) 직접 빌드** — Node.js 필요
```
build.bat "C:\path\to\vault"
```
`<vault>\.obsidian\plugins\inbooks`에 설치됩니다. Obsidian 설정 → 커뮤니티 플러그인에서 **InBooks**를 켜세요.
경로 없이 실행하면 `dist\inbooks`와 `dist\inbooks.zip`만 만듭니다.

**iPhone / Android / 기타**
- **BRAT (추천)**: 커뮤니티 플러그인 *Obsidian42 - BRAT* 설치 → `Add Beta plugin` → `krdev4u/inbooks` 입력 → InBooks 켜기. 새 버전은 BRAT이 업데이트합니다.
- **동기화**: PC에 설치한 볼트를 Obsidian Sync / iCloud 등으로 동기화하면 플러그인도 함께 옮겨집니다 (Sync는 "설치된 커뮤니티 플러그인" 동기화를 켜야 함).

## 시작하기
1. 리본의 📖 아이콘, 커맨드 **새 책 만들기**, 또는 파일 탐색기에서 `InBooks` 폴더(또는 그 안의 폴더) **우클릭 → InBooks: 새 책 만들기** (InBooks 밖에서는 메뉴가 나오지 않습니다)
2. 생성된 책 노트의 대시보드에서 요약 · 줄거리를 적고 `+ 인물`, `+ 관계`, `+ 사건`, `+ 명문장`, `서평 쓰기`
3. 커맨드 팔레트에서도 같은 기능을 쓸 수 있습니다. 지금 열린 노트가 속한 책을 자동으로 찾고, 없으면 책을 고르게 합니다.

## 저장 형식
책 1권 = 노트 1개입니다.
```
InBooks/
├── 책1.md
├── 책2.md
└── 책3.md
```
~~~~markdown
---
inbooks: book
author: 김하늘
status: reading            # planned(읽을 예정) | reading(독서중) | finished(완독) | dropped(중단)
rating: 4
summary: 한두 줄 요약
published: 2021-03-15
started: 2026-11-02
finished: 2026-12-18
layout: '{"한서윤":{"x":0,"y":0}}'   # 관계도 배치 (플러그인이 관리)
---
```inbooks
```
## 줄거리
자유롭게 쓴 줄거리
## 인물
- **한서윤** (서윤, 윤) INFJ p.3 — 한 줄 소개 %%female-young-01%%
## 관계
- 한서윤 ↔ 강도윤: 연인/배우자 (첫사랑)
- 정옥 → 한서윤: 가족 (할머니)
## 사건
- p.45 ★ **재개발 통보** — 설명 (인물: 박 사장, 정옥)
## 명문장
> 오래된 책은 먼저 읽은 사람의 시간을 함께 건네준다.
> — p.58, 정옥

내 생각: ...
## 서평
서평 본문
~~~~
- 섹션 제목과 관계 종류는 책을 만들 때의 앱 언어(한국어 또는 영어)로 저장되고, 그 뒤 언어를 바꿔도 유지됩니다. 두 언어의 노트를 함께 쓸 수 있습니다. 섹션 제목은 고치지 마세요.
- 모든 입력·수정·삭제는 대시보드 탭에서 합니다. 노트 본문을 직접 고쳐도 형식만 맞으면 탭에 반영됩니다.
- 플러그인은 고치려는 그 줄만 바꿉니다. 직접 추가한 다른 섹션(예: `## 내 메모`)이나 형식이 다른 줄은 건드리지 않습니다.
- 관계·사건·명문장에 별칭을 적어도 그 인물로 연결됩니다(두 인물이 같은 별칭을 쓰면 제외).
- 페이지 없이 저장한 명문장은 `— p.?`로 적힙니다. 줄거리·서평 입력 창에 쓴 `## 제목`은 섹션과 섞이지 않게 `### 제목`으로 저장됩니다.
- `%%...%%`는 아바타 ID입니다. 읽기 모드에서는 보이지 않습니다.

### 0.7 이하에서 만든 책 (책 폴더 구조)
대시보드에 **새 구조로 변환** 버튼이 나옵니다(여러 권은 커맨드 **이전 구조의 책 모두 변환**). 폴더 옆에 노트 1개가 만들어지고, 인물 노트의 메모는 `## 인물 메모`, 책 노트에 쓴 메모는 `## 메모` 섹션으로 옮겨집니다. 이전 폴더에 InBooks 파일만 있으면 휴지통으로 이동하고, 다른 파일이 있으면 그대로 둡니다.

자세한 사양은 [prd.md](prd.md)를 보세요.

## 개발
```
npm install
npm test        # 파서·아바타·저장·입력 창 테스트
npm run dev     # watch 빌드
```

### 릴리스
```
npm version minor        # package.json + manifest.json 버전 올리고 태그 생성
git push --follow-tags   # GitHub Actions가 테스트·빌드 후 릴리스 생성
```

## 라이선스
MIT. 아바타는 직접 제작한 SVG로, 같은 라이선스를 따릅니다. 관계도는 [Cytoscape.js](https://js.cytoscape.org)(MIT, © The Cytoscape Consortium)를 사용합니다.
