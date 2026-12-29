# 작업 안내 (새 세션이 자동으로 읽는 파일)

폰 브라우저용 1인 액션 RPG (Phaser + TypeScript + Vite). 게임 설명은 `README.md`, 설계는 `docs/DESIGN.md`, 진행 기록은 `docs/PLAN-v0.3.md`.

## 브랜치
- 기준은 `main`. 작업 시작 전에 `origin/main` 최신 내용을 받아서 합친다.
- `main`에 푸시하면 테스트 → 빌드 → 공개 사이트 배포가 자동으로 돈다. 사용자가 합쳐 달라고 할 때만 `main`에 올린다.
- 작업이 끝났는데 `main`에 합치지 않았으면 그 사실을 사용자에게 알린다.

## 코드 위치
- 메뉴: `src/ui/menu/`, NPC 대화창(상점 · 대장간 · 의뢰 게시판 등): `src/ui/npc/`
- 몬스터: `src/entities/enemies/` (지역별), 보스: `src/entities/` 바로 아래
- 플레이어 동작: `src/entities/player/`
- 월드: `src/scenes/world/` (전투 · 출구 · 함정 · 전리품 · 맵 · 등장)
- 게임 규칙: `src/systems/`, 수치 · 목록: `src/data/`

## 공개하면 안 되는 그림
- 새 그림(Cute Fantasy)은 재배포 금지라 비공개 저장소 `bhg0927/hg-rpg-art` 에만 둔다. **이 저장소에 커밋하지 않는다** (`src/art/cute/` 는 .gitignore).
- 받는 법 · 고치는 법 · 배포 연결은 `docs/ART.md`. 파일이 없으면 예전 그림(LPC)으로 돌아가므로 테스트와 빌드는 그대로 된다.

## 확인
푸시 전에 `npm test` 와 `npm run build` 를 통과시킨다.
