// UI language. The Korean text is the key, so the code reads as before; `Key` makes a missing translation a compile error.
// What is written into notes (section headings, relation types …) is a file format: see NOTE_TEXT in parse.ts, not this table.

const EN = {
  // dashboard
  "## {0} 섹션에서 형식이 맞지 않는 줄 {1}개를 건너뛰었습니다. 노트 내용은 그대로입니다.": "Skipped {1} line(s) in “## {0}” that don't match the format. The note is unchanged.",
  "이 블록은 InBooks 책 노트(속성 inbooks: book)에서만 동작합니다.": "This block only works in an InBooks book note (property inbooks: book).",
  "이전 구조(책 폴더 + 여러 파일)의 책입니다. 새 구조(책 = 노트 1개)로 변환하면 모든 입력과 수정을 이 화면에서 할 수 있습니다.": "This book uses the old structure (a folder with several files). Convert it to a single note to edit everything here.",
  "새 구조로 변환": "Convert to one note",
  "상태: {0} (눌러서 변경)": "Status: {0} (click to change)",
  "출판": "Published", "시작": "Started", "완료": "Finished",
  "책 정보 편집 (저자·상태·날짜)": "Edit book info (author, status, dates)",
  "인물": "Characters", "관계": "Relationship", "사건": "Events", "명문장": "Quotes", "줄거리": "Plot", "서평": "Review", "요약": "Summary", "관계도": "Relationship graph",
  "줄거리 편집": "Edit plot", "줄거리 쓰기": "Write plot", "서평 편집": "Edit review", "서평 쓰기": "Write review", "요약 편집": "Edit summary", "요약 쓰기": "Write summary",
  "전체 보기": "Show all", "★ 핵심만 {0}": "★ Key only {0}", "핵심 사건만 보기": "Show key events only", "핵심 사건": "Key event",
  "한두 줄로 이 책을 요약해 두세요.": "Sum up this book in a line or two.",
  "＋ 줄거리 쓰기": "+ Write plot", "＋ 사건 기록": "+ Add event", "＋ 명문장 저장": "+ Save quote", "＋ 서평 쓰기": "+ Write review",
  "사건 {0}": "Events {0}", "명문장 {0}": "Quotes {0}", "관계 {0}": "Relationships {0}",
  "노트에 직접 쓴 제목(## {0}) 아래의 글은 줄거리에 보이지 않습니다.": "Text under headings typed in the note (## {0}) is not shown in the plot.",
  "줄거리에 포함": "Include in plot",
  "줄거리를 적어 두면 나중에 이야기를 빠르게 떠올릴 수 있습니다.": "Write down the plot to recall the story quickly later.",
  "인물을 추가하면 관계도가 그려집니다.": "Add characters to draw the relationship graph.",
  "첫 인물 추가": "Add first character",
  "{0} 인물 관계도: 인물 {1}명, 관계 {2}개": "Relationship graph of {0}: {1} characters, {2} relationships",
  "인물 연결: 두 인물을 차례로 누르세요": "Connect: click two characters in turn",
  "기본 배치로 되돌리기": "Reset layout",
  "{0} 관계만 보기": "Show only: {0}",
  "끌어서 이동 · 두 손가락으로 확대 · 인물이나 관계선을 탭하면 정보": "Drag to move · pinch to zoom · tap a character or line for details",
  "드래그로 이동 · 휠로 확대 · 인물이나 관계선을 클릭하면 정보 · 인물을 더블클릭하면 편집": "Drag to move · scroll to zoom · click a character or line for details · double-click a character to edit",
  "{0} → 연결할 인물을 누르세요": "{0} → click the character to connect",
  "연결할 첫 번째 인물을 누르세요": "Click the first character to connect",
  "‘{0} – {1}’ 관계({2})를 삭제할까요?": "Delete the relationship “{0} – {1}” ({2})?",
  "{0} 편집": "Edit {0}", "관계 삭제": "Delete relationship", "관계 변경": "Change relationship", "{0}와의 관계 삭제": "Delete relationship with {0}",
  "관계 추가": "Add relationship", "인물 편집": "Edit character", "인물 추가": "Add character",
  "관계에 적힌 ‘{0}’이(가) 인물 목록에 없어 관계도에 나오지 않습니다.": "“{0}” appears in a relationship but is not a character, so it is missing from the graph.",
  "아직 인물이 없습니다.": "No characters yet.",
  "이름 · 별칭으로 찾기": "Search by name or alias", "인물 찾기": "Search characters", "찾는 인물이 없습니다.": "No matching characters.",
  "첫 등장 p.{0}": "First seen p.{0}",
  " 연결된 관계 {0}개도 함께 삭제됩니다.": " Its {0} relationship(s) will be deleted too.",
  "‘{0}’을(를) 삭제할까요?{1}": "Delete “{0}”?{1}",
  "편집": "Edit", "삭제": "Delete",
  "아직 기록한 사건이 없습니다.": "No events yet.", "첫 사건 기록": "Add first event", "사건 ‘{0}’을(를) 삭제할까요?": "Delete the event “{0}”?",
  "아직 저장한 명문장이 없습니다.": "No quotes yet.", "첫 명문장 저장": "Save first quote", "이 명문장을 삭제할까요?": "Delete this quote?",
  "다 읽었다면 별점과 서평을 남겨 보세요.": "Finished reading? Leave a rating and a review.",
  "별점 없음": "Not rated",
  // forms
  "저장 후 계속 추가": "Save and add another", "저장": "Save", "취소": "Cancel", "확인": "Confirm",
  "저장하지 않은 내용이 있습니다. 저장하지 않고 닫을까요?": "You have unsaved changes. Close without saving?",
  "저장하지 않고 닫기": "Close without saving", "계속 작성": "Keep editing",
  "저장했습니다. 이어서 추가하세요.": "Saved. Add the next one.",
  "{0}을(를) 입력하세요.": "Enter: {0}", "{0}에 다음 문자는 쓸 수 없습니다: {1}": "{0} can't contain these characters: {1}",
  "책 정보: {0}": "Book info: {0}", "볼트 최상위": "vault root", "새 책 만들기 — {0}": "New book — {0}", "새 책 만들기": "New book",
  "제목": "Title", "저자": "Author", "상태": "Status", "출판일": "Published", "독서 시작일": "Started reading", "완료일": "Finished reading",
  "완료일이 독서 시작일보다 빠릅니다.": "The finish date is before the start date.",
  "인물 편집: {0}": "Edit character: {0}", "이름": "Name", "아바타": "Avatar", "별칭 (쉼표로 구분)": "Aliases (comma-separated)",
  "한 줄 소개": "One-line description", "첫 등장 페이지": "First appearance (page)", "아바타 {0}": "Avatar {0}",
  "남": "Male", "여": "Female", "존재": "Being", "어린이": "Child", "청소년": "Teen", "청년": "Young adult", "중년": "Middle-aged", "노년": "Senior", "그림": "Drawing", "이모지": "Emoji",
  "별점": "Rating", "별 {0}개": "{0} star(s)",
  "관계 설정": "Set relationship",
  "이미 ‘{0}{1}’ 관계가 있습니다. 저장하면 이 관계로 바뀝니다 (두 인물 사이 관계는 1개).": "They already have a relationship: “{0}{1}”. Saving replaces it (one relationship per pair).",
  "인물 A": "Character A", "인물 B": "Character B", "방향": "Direction", "서로 (A ↔ B)": "Mutual (A ↔ B)", "한쪽 (A → B)": "One-way (A → B)", "한쪽 (B → A)": "One-way (B → A)",
  "설명": "Description", "인물을 선택하세요.": "Choose the characters.", "서로 다른 두 인물을 선택하세요.": "Choose two different characters.",
  "사건 편집": "Edit event", "사건 추가": "Add event", "페이지 / 챕터": "Page / chapter", "핵심 사건 ★": "Key event ★", "관련 인물": "Characters involved", "제목을 입력하세요.": "Enter a title.",
  "명문장 편집": "Edit quote", "명문장 저장": "Save quote", "문장": "Quote", "페이지": "Page", "페이지 (선택)": "Page (optional)", "말한 인물": "Speaker", "말한 인물 (선택)": "Speaker (optional)",
  "내 생각": "My thoughts", "내 생각 (선택)": "My thoughts (optional)", "문장을 입력하세요.": "Enter the quote.",
  "서평: {0}": "Review: {0}", "선택 안 함": "None", "책을 선택하세요": "Choose a book", "별칭": "Aliases",
  // statuses, relationship types
  "읽을 예정": "To read", "독서중": "Reading", "완독": "Finished", "중단": "Dropped",
  "가족": "Family", "연인/배우자": "Lover/spouse", "친구": "Friend", "동료": "Colleague", "주종": "Master/servant", "라이벌": "Rival", "적대": "Enemy", "기타": "Other",
  // book list
  "InBooks 책 목록": "InBooks library", "제목 · 저자로 찾기": "Search by title or author", "책 찾기": "Search books", "정렬": "Sort", "새 책": "New book", "전체": "All",
  "최근 수정순": "Recently edited", "제목순": "Title", "별점순": "Rating", "완료일순": "Date finished",
  "조건에 맞는 책이 없습니다.": "No matching books.", "아직 책이 없습니다. ‘새 책’을 눌러 시작하세요.": "No books yet. Click “New book” to start.",
  "완료 {0}": "Finished {0}", "수정 {0}": "Edited {0}",
  // commands, menus, notices
  "InBooks: 책 목록": "InBooks: Library", "책 목록 보기": "Show library", "InBooks: 새 책 만들기": "InBooks: New book", "책 대시보드 열기": "Open book dashboard",
  "이전 구조의 책 모두 변환 (책 = 노트 1개)": "Convert all old-structure books (one note per book)",
  "선택한 텍스트를 명문장으로 저장": "Save selection as quote", "InBooks 명문장으로 저장": "Save as InBooks quote",
  "이전 구조의 책입니다. 대시보드에서 ‘새 구조로 변환’을 먼저 누르세요.": "This book uses the old structure. Click “Convert to one note” in its dashboard first.",
  "먼저 ‘새 책 만들기’로 책을 만드세요.": "Create a book with “New book” first.",
  "관계를 만들려면 인물이 2명 이상 필요합니다.": "A relationship needs at least two characters.",
  "요약: {0}": "Summary: {0}", "줄거리: {0}": "Plot: {0}", "줄거리 (마크다운)": "Plot (Markdown)",
  "‘{0}’을(를) 노트 1개로 변환할까요? 인물 노트의 메모는 ‘인물 메모’ 섹션으로 옮겨지고, 이전 폴더는 InBooks 파일만 있을 때 휴지통으로 이동합니다.": "Convert “{0}” to a single note? Memos in character notes move to a “인물 메모” section, and the old folder goes to the trash only if it holds nothing but InBooks files.",
  "변환 완료: {0}": "Converted: {0}", "변환 완료: {0}\n이전 폴더에 다른 파일이 있어 폴더는 그대로 두었습니다.": "Converted: {0}\nThe old folder has other files, so it was left in place.",
  "변환 실패: {0}": "Conversion failed: {0}", "변환": "Convert", "변환할 이전 구조의 책이 없습니다.": "There are no old-structure books to convert.",
  "이전 구조의 책 {0}권을 노트 1개씩으로 변환할까요?": "Convert {0} old-structure book(s) to one note each?",
  "‘{0}’ 변환 실패: {1}": "Failed to convert “{0}”: {1}", "{0}/{1}권 변환 완료": "Converted {0} of {1} books",
  // settings
  "책 저장 폴더": "Book folder", "새 책 노트가 이 폴더에 만들어집니다. 이미 만든 책은 옮겨지지 않습니다.": "New book notes are created here. Existing books are not moved.",
  "명령어와 리본 이름은 플러그인을 껐다 켜면 바뀝니다. 새 책 노트의 섹션 제목도 이 언어로 만들어지고, 이미 만든 책은 원래 언어를 유지합니다.": "Command and ribbon names change after turning the plugin off and on. New book notes get section headings in this language; existing books keep theirs.",
  "책 노트를 열 때 속성 접기": "Fold properties when opening a book note", "책 정보는 대시보드에 이미 보이므로 노트 위쪽의 속성 영역을 접어 둡니다.": "The dashboard already shows the book info, so the properties at the top of the note start folded.",
  "자동 (Obsidian 언어)": "Automatic (Obsidian language)",
  // errors
  "창을 연 뒤에 노트 내용이 바뀌어 저장하지 않았습니다. 쓴 글을 복사해 두고 창을 다시 열어 주세요.": "Not saved: the note changed after this form was opened. Copy your text and open the form again.",
  "노트 내용이 그사이 바뀌었습니다. 화면을 새로 보고 다시 시도하세요.": "The note changed in the meantime. Check it and try again.",
  "이미 있는 인물입니다: {0}": "This character already exists: {0}", "이미 있는 책입니다: {0}": "This book already exists: {0}", "이미 있는 파일입니다: {0}": "This file already exists: {0}",
  "이대로 저장하면 다른 내용이 가려집니다. 코드 블록(```)이 닫혔는지 확인하세요.": "Saving this would hide other content. Check that every code block (```) is closed.",
  "저장하면 다시 읽을 수 없는 기호가 있습니다. 확인할 칸: {0}": "Some symbols could not be read back after saving. Check: {0}",
};
export type Key = keyof typeof EN;

let english = false;
/** `setting` is "ko", "en" or "auto" (follow Obsidian's language). */
export function setLanguage(setting: string, app: string) { english = (setting === "auto" ? app : setting) !== "ko"; }

export type Lang = "ko" | "en";
export const uiLang = (): Lang => (english ? "en" : "ko");

/** Text in the current language; {0}, {1} … are replaced by `args`. */
export const tr = (key: Key, ...args: (string | number)[]) => (english ? EN[key] : key).replace(/\{(\d)\}/g, (_, i: string) => String(args[Number(i)]));

export const translations: Readonly<Record<string, string>> = EN;
