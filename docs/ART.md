# 비공개 그림 (Cute Fantasy)

변경 초원의 새 그림은 Kenmi 의 [Cute Fantasy RPG](https://kenmi-art.itch.io/cute-fantasy-rpg) 무료판이다.
안내문(read_me)의 조건: 비상업 이용 가능, 수정 가능, **재배포 금지(수정본도)**, 그래서 그림은 공개 저장소에 두지 않는다.

| 무엇 | 어디 |
| --- | --- |
| 게임 코드 | 이 저장소 (공개) |
| 원본 · 굽는 도구 · 구운 그림 | `bhg0927/hg-rpg-art` (비공개)의 `source/` · `tools/build.py` · `pack/` |
| 빌드할 때 두는 자리 | `src/art/cute/` (.gitignore) |

파일이 없으면 `HAS_CUTE`(src/scenes/cute.ts)가 거짓이 되어 예전 그림(LPC)으로 돌아간다. 닭 · 돼지는 보통 슬라임으로 나온다.

## 개발할 때
1. 비공개 저장소를 받는다.
2. `pack/` 안의 파일을 `src/art/cute/` 로 복사한다.
3. 그림을 고치려면 `tools/build.py` 를 고치고 `python3 tools/build.py` (Pillow 필요) 뒤 다시 복사한다.

## 배포
`.github/workflows/deploy.yml` 이 읽기 전용 배포 키로 비공개 저장소의 `pack/` 을 가져와 합친다. 만료는 없다.
- 공개키: 비공개 저장소 Settings → Deploy keys (쓰기 권한 끔)
- 개인키: 이 저장소 Settings → Secrets and variables → Actions 의 `ART_DEPLOY_KEY`

열쇠가 없거나 받기에 실패하면 경고만 남기고 예전 그림으로 배포한다.

## 코드
- `src/scenes/cute.ts`: 불러오기, 쓸지 정하기(`isCute`), 예전 그림 다듬기(`soften`)
- `src/scenes/lpcOpenCute.ts`: 초원의 바닥 · 나무 · 소품
- `src/scenes/lpc.ts` 의 `SKINS`: `cute-` 로 시작하는 사람 · 몬스터
- `src/data/variants.ts` 의 `look`: 새 그림에만 있는 모습 (들닭 · 들돼지 · 대장 닭)
