# 비공개 그림 (Cute Fantasy)

변경 초원 · 변경 요새 · 초소 지하 · 검은 숲 · 늑대 굴 · 광산 · 무쇠 채굴장 · 안개 늪 · 히드라의 둥지 · 잿불 화산 · 용의 둥지 · 시련의 굴의 새 그림은 Kenmi 의 [Cute Fantasy RPG](https://kenmi-art.itch.io/cute-fantasy-rpg) 무료판이다.
안내문(read_me)의 조건: 비상업 이용 가능, 수정 가능, **재배포 금지(수정본도)**, 그래서 그림은 공개 저장소에 두지 않는다.

| 무엇 | 어디 |
| --- | --- |
| 게임 코드 | 이 저장소 (공개) |
| 원본 · 굽는 도구 · 구운 그림 | `bhg0927/hg-rpg-art` (비공개)의 `source/` · `tools/build.py` · `pack/` |
| 빌드할 때 두는 자리 | `src/art/cute/` (.gitignore) |

파일이 있으면 예전 몬스터 · 용병 그림은 미리 받지 않는다 (새 그림을 받지 못했을 때만 그 자리에서 받는다). 파일이 없으면 `HAS_CUTE`(src/scenes/cute.ts)가 거짓이 되어 예전 그림(LPC)으로 돌아간다. 닭 · 돼지는 보통 슬라임으로 나온다.

## 개발할 때
1. 비공개 저장소를 받는다.
2. `pack/` 안의 파일을 `src/art/cute/` 로 복사한다.
3. 그림을 고치려면 `tools/build.py` 를 고치고 `python3 tools/build.py` (Pillow 필요) 뒤 다시 복사한다.

## 배포
`.github/workflows/deploy.yml` 이 읽기 전용 토큰으로 비공개 저장소의 `pack/` 을 가져와 합친다.
- 토큰: GitHub Settings → Developer settings → Fine-grained tokens. 저장소는 `hg-rpg-art` 하나, 권한은 Contents: Read-only
- 두는 곳: 이 저장소 Settings → Secrets and variables → Actions 의 `ART_TOKEN`
- 토큰이 만료되면 새로 만들어 같은 이름으로 바꿔 넣는다

토큰이 없거나 받기에 실패하면 경고만 남기고 예전 그림으로 배포한다.

## 코드
- `src/scenes/cute.ts`: 불러오기, 쓸지 정하기(`isCute`), 예전 그림 다듬기(`soften`)
- `src/scenes/lpcOpenCute.ts`: 초원의 바닥 · 나무 · 소품
- `src/scenes/lpcDungeonCute.ts`: 초소 지하의 바닥 · 벽 (무료판에 없어 코드로 직접 그린다)
- `src/scenes/lpcOpenForestCute.ts`: 검은 숲의 나무 · 버섯 · 밤빛, 늑대 굴
- `src/scenes/lpcSwampCute.ts`: 안개 늪과 히드라의 둥지 (바닥 조각을 늪 색으로 물들이고 널빤지 다리 · 독 웅덩이는 직접 그림)
- `src/ui/parts.ts` 의 `face()`: 메뉴 얼굴. 새 그림을 쓰면 `pack/portraits.png` (칸의 순서는 `FACES`), 아니면 `assets/lpc/portraits.png`
- 사람의 큰 얼굴(대화창 · 이야기 · 용병 목록)은 `pack/busts.png` 가 따로 있다. 그림 저장소의 `tools/busts.py` 가 그리고, 순서는 `parts.ts` 의 `BUSTS`. 표정(보통 · 기쁨 · 슬픔 · 놀람)은 네 줄씩 아래로 이어지고, 대사의 `mood` 로 고른다
- `src/entities/Folk.ts`: 구해 온 사람 (`npc.png` 의 5~14째 줄) 과 사냥개 (`dog.png`)
- `src/scenes/lpcDeepCute.ts`: 시련의 굴 · 봉인의 균열 (바위는 광산 조각에 깊이별 색을 입히고, 판돌 · 화로 · 계단 · 봉인진은 코드로 그림)
- `src/scenes/lpcVolcanoCute.ts`: 잿불 화산과 용의 둥지 (용암 · 돌다리 · 흑요석 · 불 · 금화 더미를 모두 코드로 그림)
- `src/scenes/lpcMineCute.ts`: 광산의 바닥 · 벽(직접 그림)과 다듬은 소품
- `cute.ts` 의 `CUTE_REGION`: 그 지역에 들어갈 때만 올리는 큰 몬스터 그림 (`regionArt.ts`)
- `cute.ts` 의 `softSheet`: 새 그림이 없는 몬스터의 예전 그림을 다듬는다
- `src/scenes/lpcTownCute.ts`: 요새의 바닥 · 나무 (집 · 소품 · 주민은 `lpcTown.ts` 의 `TownDecor`)
- `src/scenes/lpc.ts` 의 `SKINS`: `cute-` 로 시작하는 사람 · 몬스터
- `src/data/variants.ts` 의 `look`: 새 그림에만 있는 모습 (들닭 · 들돼지 · 대장 닭)

## 코드로 그린 그림
첫 화면(`src/ui/titleArt.ts`), 지역 · 세계 지도(`src/ui/mapArt.ts`)는 코드로 직접 그린다. 앱 아이콘(`public/icons`)은 직접 그린 주인공 큰 얼굴로 만들었다. 셋 다 받은 그림을 쓰지 않아 이 저장소에 두어도 된다.

## 만들어 받은 그림
| 무엇 | 어디 | 굽기 | 게임에 |
| --- | --- | --- | --- |
| 서리뿔 큰사슴 | `art/stag/` | `python3 art/stag/build.py` → `public/assets/lpc/stag.png` · `stag-face.png` | 들어감 (`lpc.ts` 의 `SKINS.stag`) |
| 얼어붙은 부단장 | `art/knight/` | `python3 art/knight/build.py` → `public/assets/lpc/vice.png` · `vice-face.png` | 들어감 (`SKINS.vice`) |
| 서리 곰 · 늙은 외눈 곰 · 눈여우 · 거대 늑대 · 달빛 늑대 · 골렘 · 바위 거인 셋 · 흑요 드래곤 (받지 않고 코드로 그림) | `art/beasts/` | `python3 art/beasts/build.py` → `public/assets/lpc/{bear,oldbear,fox,bigwolf,moonwolf,golem,giant,crystalgiant,lavagiant,dragon}.png` · `{이름}-face.png` (이름을 주면 그것만) (폴더를 주면 거기에 미리 보기) | 들어감 (`SKINS.bear` · `SKINS.fox`) |
| 이름 없는 겨울 (받지 않고 코드로 그림) | `art/nameless/` | `python3 art/nameless/build.py` → `public/assets/lpc/nameless.png` · `nameless-face.png` (곰과 같은 도구 `art/beasts/sculpt.py`) | 들어감 (`SKINS.nameless`) |
| 단장 · 하랄 · 호수의 네 사람 (받지 않고 코드로 그림) | `art/people/` | `python3 art/people/build.py` → `public/assets/lpc/winter-busts.png` (얼굴) · `merc-lancer.png` · `winter-folk.png` (몸) | 들어감 (`parts.ts` 의 `WINTER_BUSTS` · `SKINS['merc-lancer']` · `Folk.ts`) |
| 고개 소품 (화톳불 · 얼음 · 석상 · 수레) | `art/pass/` | `python3 art/pass/build.py` → `public/assets/winter.png` · `winter.json` | 들어감 (`src/scenes/lpcPass.ts`) |
| 겨울 보스방 셋의 꾸밈 (고목 · 돌무더기 · 망루 탑 · 종 · 깃발 · 성벽 · 얼음 기둥 · 왕좌, 받지 않고 코드로 그림) | `art/rooms/` | `python3 art/rooms/build.py` → `public/assets/winter-rooms.png` · `winter-rooms.json` | 들어감 (놓는 자리와 바닥은 `src/scenes/winterRooms.ts`) |

제미나이로 만든 그림(`*.webp`, 자주색 배경)을 게임이 읽는 한 벌(`*.png`)로 굽는다. 줄 · 칸의 순서는 각 `build.py` 맨 위에, 함께 쓰는 것은 `art/bake.py` 에 있다. Cute Fantasy 그림이 섞이지 않아 이 저장소에 둔다.
