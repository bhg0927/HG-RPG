"""서리 곰 · 늙은 외눈 곰 · 눈여우: 받은 그림 없이, 입체로 빚어 도트로 찍는다 (sculpt.py 가 도구, bear.py · fox.py 가 짐승).

python3 art/beasts/build.py [폴더]   (Pillow · numpy 필요, 3분쯤) → public/assets/lpc/{bear,oldbear,fox}.png · {bear,fox}-face.png
폴더를 주면 게임에 넣지 않고 거기에 둔다. 한 줄에 10칸. 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서.
  곰 0~3째 줄: 걷기 다섯 · 내리찍기 다섯(일어섬, 치켜듦 둘, 내리찍음 둘)   / 4~7째 줄: 쓰러짐 다섯 · 달리기 다섯
  여우 0~3째 줄: 걷기 다섯 · 덮치기 다섯(웅크림 둘, 뛰어듦 둘, 내려섬)      / 4~7째 줄: 쓰러짐 다섯 · 꼬리 흔들기 다섯
"""
import sys
from multiprocessing import Pool
from pathlib import Path
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import bear, fox
from bake import lay, save

VIEWS = 'up', 'left', 'down', 'right'
jobs = lambda acts, flag: [(n, i, v, flag) for pair in acts for v in VIEWS for n in pair for i in range(5)]
BEAR, FOX = (('walk', 'hit'), ('die', 'run')), (('walk', 'hit'), ('die', 'wag'))

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    def put(name, rows):
        im = lay(rows); im.save(out / f'{name}.png') if out else save(im, f'{name}.png')
    with Pool() as pool:
        for name, shot, js in (('bear', bear.shot, jobs(BEAR, False)), ('oldbear', bear.shot, jobs(BEAR, True)), ('fox', fox.shot, jobs(FOX, True))):
            pics = pool.map(shot, js, 1); put(name, [pics[i:i + 10] for i in range(0, 80, 10)])
            if name == 'bear': put('bear-face', [[pics[20][12:62, 16:66]]])
    put('fox-face', [[fox.shot(('walk', 0, 'down', False))[10:38, 18:46]]])
