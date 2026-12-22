# InBooks

소설을 읽으며 **등장인물 · 관계 그래프 · 주요 사건 · 좋은 문장(페이지 번호 포함)** 을 기록하는 Obsidian 플러그인입니다.
모든 데이터는 일반 마크다운 파일로 저장되어 플러그인 없이도 읽을 수 있습니다.

## 설치 (Windows)
```
build.bat "C:\path\to\vault"
```
빌드 후 `<vault>\.obsidian\plugins\inbooks` 에 설치됩니다. Obsidian 설정 → 커뮤니티 플러그인에서 **InBooks** 를 켜세요.
경로 없이 실행하면 `dist\inbooks` 와 `dist\inbooks.zip` 만 만듭니다. (Node.js 필요)

## 사용
- 리본 아이콘 / 커맨드 **새 책 만들기** → 책 폴더와 대시보드 노트 생성
- 대시보드: [관계도][인물][사건][문장] 탭, `+ 인물 / + 관계 / + 사건 / + 문장`
- 인물 아바타: 성별 3 × 연령대 5 × 변형 3 = 45개 내장 SVG (직접 제작)
- 커맨드: 인물 추가, 관계 추가, 사건 추가, 좋은 문장 저장, 선택한 텍스트를 문장으로 저장

자세한 요구사항은 [prd.md](prd.md) 참고.

## 개발
```
npm install
npm test
npm run dev     # watch 빌드
```
